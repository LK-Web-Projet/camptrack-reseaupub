import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { estRestreintASesCampagnes, peutVoirCampagne } from "@/lib/rbac/perimetreCampagnes";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { materielsCaseUpdateSchema, validateData } from "@/lib/validation/materielsCaseSchemas";
import { getConfigurationPaiement } from "@/lib/services/paiementConfig";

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

    // Si un nouveau paiement devra être créé après la mise à jour (aucun paiement existant
    // pour cette affectation), on valide la configuration de paiement AVANT de modifier
    // l'enregistrement, pour bloquer franchement sans laisser d'état incohérent.
    const finalIdCampagne = validation.data.id_campagne ?? existingRecord.id_campagne;
    const finalIdPrestataire = validation.data.id_prestataire ?? existingRecord.id_prestataire;
    let configPaiement: { montant_base: number } | null = null;
    let isRenouvellement = false;

    if (finalIdCampagne && finalIdPrestataire) {
      const existingPaiementCheck = await prisma.paiementPrestataire.findFirst({
        where: { id_campagne: finalIdCampagne, id_prestataire: finalIdPrestataire }
      });

      if (!existingPaiementCheck) {
        const campagneForConfig = await prisma.campagne.findUnique({
          where: { id_campagne: finalIdCampagne },
          select: { id_service: true, id_campagne_parent: true, client: { select: { type_client: true } } }
        });
        if (campagneForConfig) {
          configPaiement = await getConfigurationPaiement(
            campagneForConfig.id_service,
            campagneForConfig.client.type_client
          );
          isRenouvellement = !!campagneForConfig.id_campagne_parent;
        }
      }
    }

    // Mettre à jour l'enregistrement
    const updatedRecord = await prisma.materielsCase.update({
      where: { id_materiels_case: id },
      data: validation.data,
      include: {
        campagne: {
          select: {
            id_campagne: true,
            nom_campagne: true
          }
        },
        prestataire: {
          select: {
            id_prestataire: true,
            nom: true,
            prenom: true,
            contact: true
          }
        }
      }
    });

    // Après mise à jour, recalculer les pénalités et mettre à jour/créer le paiement lié
    const id_campagne = updatedRecord.id_campagne;
    const id_prestataire = updatedRecord.id_prestataire;

    if (id_campagne && id_prestataire) {
      try {
        const penalitesAgg = await prisma.materielsCase.aggregate({
          where: {
            id_campagne: id_campagne,
            id_prestataire: id_prestataire,
            penalite_appliquer: true
          },
          _sum: { montant_penalite: true }
        });

        const totalPenalites = penalitesAgg._sum.montant_penalite ?? 0;

        const existingPaiement = await prisma.paiementPrestataire.findFirst({
          where: {
            id_campagne: id_campagne,
            id_prestataire: id_prestataire
          }
        });

        if (existingPaiement) {
          const nouveauFinal = Math.max(0, existingPaiement.paiement_base - totalPenalites);
          await prisma.paiementPrestataire.update({
            where: { id_paiement: existingPaiement.id_paiement },
            data: { sanction_montant: totalPenalites, paiement_final: nouveauFinal }
          });
        } else {
          // configPaiement a été résolu plus haut (avant la mise à jour) puisqu'aucun
          // paiement n'existait encore pour cette affectation.
          const paiementBase = configPaiement?.montant_base ?? 0;
          const paiementFinal = Math.max(0, paiementBase - totalPenalites);

          await prisma.paiementPrestataire.create({
            data: {
              id_campagne,
              id_prestataire,
              paiement_base: paiementBase,
              paiement_final: paiementFinal,
              sanction_montant: totalPenalites,
              statut_paiement: false,
              type: isRenouvellement ? "RENOUVELLEMENT" : "INSTALLATION"
            }
          });
        }
      } catch (err) {
        // Log and continue
         
        console.error('Erreur lors de la mise à jour du paiement après modification MaterielsCase:', err);
      }
    }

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

    // Vérifier que l'enregistrement existe
    const existingRecord = await prisma.materielsCase.findUnique({
      where: { id_materiels_case: id }
    });

    if (!existingRecord) {
      throw new AppError("État de matériel non trouvé", 404);
    }

    // Supprimer l'enregistrement
    await prisma.materielsCase.delete({
      where: { id_materiels_case: id }
    });

    return NextResponse.json({
      message: "État de matériel supprimé avec succès"
    });

  } catch (error) {
    return handleApiError(error);
  }
}


