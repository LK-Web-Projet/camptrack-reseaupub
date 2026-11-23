import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { estRestreintASesCampagnes, peutVoirCampagne } from "@/lib/rbac/perimetreCampagnes";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { materielsCaseUpdateSchema, validateData } from "@/lib/validation/materielsCaseSchemas";
import { getConfigurationPaiement } from "@/lib/services/paiementConfig";
import {
  exigerPaiementModifiable,
  penaliteSelonEtat,
  supprimerVerificationMateriel,
  synchroniserPaiementVerification,
  trouverPaiementVerification
} from "@/lib/business/verificationMateriel";

// GET /api/materiels-cases/[id] - Récupérer un état de matériel spécifique
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.materiels_cases.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;

    const materiels_case = await prisma.materielsCase.findUnique({
      where: { id_materiels_case: id },
      include: {
        campagne: {
          select: {
            id_campagne: true,
            nom_campagne: true,
            date_debut: true,
            date_fin: true,
            status: true,
            client: {
              select: {
                id_client: true,
                nom: true,
                type_client: true
              }
            }
          }
        },
        prestataire: {
          select: {
            id_prestataire: true,
            nom: true,
            prenom: true,
            contact: true,
            type_panneau: true,
            plaque: true,
            marque: true,
            modele: true
          }
        }
      }
    });

    if (!materiels_case) {
      throw new AppError("État de matériel non trouvé", 404);
    }

    // Superviseur (rôle restreint) : seulement les vérifications de ses campagnes
    if (
      estRestreintASesCampagnes(authCheck.user) &&
      !(materiels_case.id_campagne && (await peutVoirCampagne(authCheck.user, materiels_case.id_campagne)))
    ) {
      throw new AppError("Accès refusé - Cette campagne ne fait pas partie de vos campagnes", 403);
    }

    return NextResponse.json({ materiels_case });

  } catch (error) {
    return handleApiError(error);
  }
}

// PUT /api/materiels-cases/[id] - Modifier un état de matériel
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.materiels_cases.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json();

    // Valider les données d'entrée
    const validation = validateData(materielsCaseUpdateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    // Vérifier que l'enregistrement existe
    const existingRecord = await prisma.materielsCase.findUnique({
      where: { id_materiels_case: id }
    });

    if (!existingRecord) {
      throw new AppError("État de matériel non trouvé", 404);
    }

    // Rôle restreint (superviseur) : seulement sur la campagne qu'il supervise (avant ET après
    // modification). Les autres rôles qui ont materiels_cases.ecriture passent.
    if (estRestreintASesCampagnes(authCheck.user)) {
      const campagneIds = [...new Set([existingRecord.id_campagne, validation.data.id_campagne ?? existingRecord.id_campagne])];
      if (campagneIds.some((c) => !c)) {
        throw new AppError("Accès refusé", 403);
      }
      const camps = await prisma.campagne.findMany({
        where: { id_campagne: { in: campagneIds as string[] } },
        select: { id_superviseur: true }
      });
      if (camps.length !== campagneIds.length || camps.some((c) => c.id_superviseur !== authCheck.user.id_user)) {
        throw new AppError("Accès refusé - Vous n'êtes pas le superviseur de cette campagne", 403);
      }
    }

    // Vérifier les relations si fournies
    if (validation.data.id_campagne !== undefined) {
      const campagne = await prisma.campagne.findUnique({
        where: { id_campagne: validation.data.id_campagne }
      });
      if (!campagne) {
        throw new AppError("Campagne non trouvée", 404);
      }
    }

    if (validation.data.id_prestataire !== undefined) {
      const prestataire = await prisma.prestataire.findUnique({
        where: { id_prestataire: validation.data.id_prestataire }
      });
      if (!prestataire) {
        throw new AppError("Prestataire non trouvé", 404);
      }
    }

    const finalIdCampagne = validation.data.id_campagne ?? existingRecord.id_campagne;
    const finalIdPrestataire = validation.data.id_prestataire ?? existingRecord.id_prestataire;
    const paireChange =
      finalIdCampagne !== existingRecord.id_campagne || finalIdPrestataire !== existingRecord.id_prestataire;

    // Paiement déjà engagé (versement, lot, facture) : modification refusée, sur l'ancienne paire
    // campagne/prestataire comme sur la nouvelle.
    if (existingRecord.id_campagne && existingRecord.id_prestataire) {
      await exigerPaiementModifiable(prisma, existingRecord.id_campagne, existingRecord.id_prestataire, "modifier cette vérification");
    }
    if (paireChange && finalIdCampagne && finalIdPrestataire) {
      await exigerPaiementModifiable(prisma, finalIdCampagne, finalIdPrestataire, "déplacer cette vérification");
    }

    // Configuration de paiement de la campagne finale : base d'un paiement à créer, et montant de
    // pénalité par défaut. Résolue AVANT la mise à jour pour bloquer franchement si elle manque.
    let configPaiement: { montant_base: number; montant_penalite: number } | null = null;
    let isRenouvellement = false;
    if (finalIdCampagne) {
      const campagneForConfig = await prisma.campagne.findUnique({
        where: { id_campagne: finalIdCampagne },
        select: { id_service: true, id_campagne_parent: true, client: { select: { type_client: true } } }
      });
      if (campagneForConfig) {
        isRenouvellement = !!campagneForConfig.id_campagne_parent;
        const paiementExistant = finalIdPrestataire
          ? await trouverPaiementVerification(prisma, finalIdCampagne, finalIdPrestataire)
          : null;
        const etatChange = validation.data.etat !== undefined && validation.data.etat !== existingRecord.etat;
        if (!paiementExistant || etatChange) {
          configPaiement = await getConfigurationPaiement(campagneForConfig.id_service, campagneForConfig.client.type_client);
        }
      }
    }

    // Changement d'état sans pénalité explicite : la pénalité suit l'état (MAUVAIS → montant du
    // matériel configuré ou de la configuration globale ; BON/MOYEN → aucune pénalité). Avant, passer
    // une ligne de MAUVAIS à BON laissait la pénalité appliquée.
    const data: Record<string, unknown> = { ...validation.data };
    if (
      validation.data.etat !== undefined &&
      validation.data.etat !== existingRecord.etat &&
      validation.data.montant_penalite === undefined &&
      validation.data.penalite_appliquer === undefined
    ) {
      let montantConfigure: number | null = configPaiement?.montant_penalite ?? null;
      if (existingRecord.id_materiel_service) {
        const materiel = await prisma.materiels_service.findUnique({
          where: { id_materiel_service: existingRecord.id_materiel_service },
          select: { montant_penalite: true }
        });
        if (materiel) montantConfigure = materiel.montant_penalite;
      }
      Object.assign(data, penaliteSelonEtat(validation.data.etat, montantConfigure));
    }

    // Mise à jour + recalcul du (des) paiement(s) concerné(s) dans une seule transaction
    const updatedRecord = await prisma.$transaction(async (tx) => {
      const maj = await tx.materielsCase.update({
        where: { id_materiels_case: id },
        data,
        include: {
          campagne: { select: { id_campagne: true, nom_campagne: true } },
          prestataire: { select: { id_prestataire: true, nom: true, prenom: true, contact: true } }
        }
      });

      if (maj.id_campagne && maj.id_prestataire) {
        const affectation = await tx.prestataireCampagne.findUnique({
          where: { id_campagne_id_prestataire: { id_campagne: maj.id_campagne, id_prestataire: maj.id_prestataire } },
          select: { id_campagne: true }
        });
        if (affectation) {
          await synchroniserPaiementVerification(tx, maj.id_campagne, maj.id_prestataire, {
            creation: configPaiement
              ? { paiement_base: configPaiement.montant_base, type: isRenouvellement ? "RENOUVELLEMENT" : "INSTALLATION" }
              : undefined
          });
        }
      }

      // La ligne a quitté son ancienne paire : l'ancien paiement perd cette pénalité
      if (paireChange && existingRecord.id_campagne && existingRecord.id_prestataire) {
        await synchroniserPaiementVerification(tx, existingRecord.id_campagne, existingRecord.id_prestataire, { supprimerSiVide: true });
      }

      return maj;
    });

    return NextResponse.json({
      message: "État de matériel modifié avec succès",
      materiels_case: updatedRecord
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/materiels-cases/[id] - Supprimer un état de matériel
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.materiels_cases.suppression);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;

    const existingRecord = await prisma.materielsCase.findUnique({
      where: { id_materiels_case: id },
      select: { id_campagne: true, id_prestataire: true }
    });

    if (!existingRecord) {
      throw new AppError("État de matériel non trouvé", 404);
    }

    // Rôle restreint (superviseur), si la matrice lui donne ce droit : seulement sur ses campagnes
    if (estRestreintASesCampagnes(authCheck.user)) {
      const camp = existingRecord.id_campagne
        ? await prisma.campagne.findUnique({ where: { id_campagne: existingRecord.id_campagne }, select: { id_superviseur: true } })
        : null;
      if (!camp || camp.id_superviseur !== authCheck.user.id_user) {
        throw new AppError("Accès refusé - Vous n'êtes pas le superviseur de cette campagne", 403);
      }
    }

    // Ligne rattachée à une affectation : suppression + recalcul (ou suppression) du paiement,
    // refusée si le paiement est déjà engagé. Sinon, simple suppression.
    if (existingRecord.id_campagne && existingRecord.id_prestataire) {
      await supprimerVerificationMateriel({
        id_campagne: existingRecord.id_campagne,
        id_prestataire: existingRecord.id_prestataire,
        id_materiels_case: id
      });
    } else {
      await prisma.materielsCase.delete({ where: { id_materiels_case: id } });
    }

    return NextResponse.json({
      message: "État de matériel supprimé avec succès"
    });

  } catch (error) {
    return handleApiError(error);
  }
}


