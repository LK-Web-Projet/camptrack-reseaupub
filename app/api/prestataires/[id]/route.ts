import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { reconcilierApresLien } from "@/lib/business/cumulRoles";
import { requirePermission, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { prestataireUpdateSchema, validateData, versDateExpiration, type FichierPrestataireInput } from "@/lib/validation/prestataireSchemas";
import { validateDonnees } from "@/lib/validation/champsDynamiquesSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { verifierLienSuperviseur } from "@/lib/business/lienSuperviseur";
import { Prisma, TypePanneau } from "@prisma/client";
import { conditionPrestataireActif, enrichirStatutActivite } from "@/lib/business/statutActivite";
import { preparerServicesPrestataire, verifierAffectationsCouvertes, filtrerDonnees, champsOrigine, regrouperDonnees, repartirDonnees } from "@/lib/business/servicesPrestataire";
import { verifierAbsenceDoublon } from "@/lib/business/doublonsPrestataires";
import { normaliserTelephone, normaliserNomComplet } from "@/lib/business/reglesDoublons";

interface PrestataireUpdateInput {
  id_service?: string;
  nom?: string;
  prenom?: string;
  contact?: string;
  disponible?: boolean;
  type_panneau?: TypePanneau | null;
  couleur?: string | null;
  marque?: string | null;
  modele?: string | null;
  plaque?: string | null;
  id_verification?: string | null;
  contrat_valide?: boolean | null;
  equipe_gps?: boolean | null;
  etat_vehicule?: number | null;
  score?: number | null;
  // PAIEMENT MOMO
  numero_momo?: string | null;
  nom_compte_momo?: string | null;
  // Compte superviseur de la même personne (null ou vide = retirer le lien)
  id_utilisateur?: string | null;
  // Champs personnalisés du service (champs_prestataire) — voir PUT.
  donnees?: Record<string, unknown> | null;
  services_secondaires?: string[];
  confirmer_doublon?: boolean;
  // Documents
  addedFiles?: FichierPrestataireInput[];
  deletedFileIds?: string[];
  updatedFiles?: { id_fichier: string; date_expiration?: string | null }[];
}

// GET /api/prestataires/[id] - Détails d'un prestataire
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.prestataires.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const prestataireId = id;

    const prestataire = await prisma.prestataire.findUnique({
      where: { id_prestataire: prestataireId },
      select: {
        id_prestataire: true,
        nom: true,
        prenom: true,
        contact: true,
        disponible: true,
        // CHAMPS VÉHICULE INTÉGRÉS
        type_panneau: true,
        couleur: true,
        marque: true,
        modele: true,
        plaque: true,
        id_verification: true,
        contrat_valide: true,
        equipe_gps: true,
        etat_vehicule: true,
        score: true,
        numero_momo: true,
        nom_compte_momo: true,
        utilisateur: { select: { id_user: true, nom: true, prenom: true } },
        donnees: true,
        created_at: true,
        updated_at: true,
        photos: true,
        fichiers: true,
        service: {
          select: {
            id_service: true,
            code: true,
            famille: true,
            nom: true,
            description: true,
            necessite_vehicule: true
          }
        },
        services_secondaires: {
          select: { service: { select: { id_service: true, code: true, famille: true, nom: true } } },
          orderBy: { created_at: 'asc' }
        },
        affectations: {
          select: {
            campagne: {
              select: {
                id_campagne: true,
                nom_campagne: true,
                service: { select: { id_service: true, code: true, nom: true } },
                date_debut: true,
                date_fin: true,
                status: true
              }
            },
            date_creation: true,
            date_fin: true,
            status: true,
            image_affiche: true
          },
          orderBy: { date_creation: 'desc' }
        },
        dommages: {
          select: {
            id_materiels_case: true,
            etat: true,
            description: true,
            montant_penalite: true,
            penalite_appliquer: true,
            date_creation: true,
            photo_url: true,
            preuve_media: true,
            campagne: {
              select: {
                nom_campagne: true
              }
            }
          },
          orderBy: { date_creation: 'desc' }
        },
        _count: {
          select: {
            affectations: true,
            dommages: true
          }
        }
      }
    });

    if (!prestataire) {
      throw new AppError("Prestataire non trouvé", 404);
    }

    const estActif = (await prisma.prestataire.count({
      where: { AND: [{ id_prestataire: prestataireId }, conditionPrestataireActif()] }
    })) > 0;
    const prestataireEnrichi = enrichirStatutActivite(prestataire, estActif);

    return NextResponse.json({ prestataire: prestataireEnrichi });

  } catch (error) {
    return handleApiError(error);
  }
}

// PUT /api/prestataires/[id] - Modifier un prestataire
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requirePermission(request, "prestataires.modification");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const prestataireId = id;

    const body = await request.json();

    const validation = validateData<PrestataireUpdateInput>(prestataireUpdateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const data = validation.data;

    const existingPrestataire = await prisma.prestataire.findUnique({
      where: { id_prestataire: prestataireId },
      include: { services_secondaires: { select: { id_service: true } } }
    });

    if (!existingPrestataire) {
      throw new AppError("Prestataire non trouvé", 404);
    }

    // Le compte MoMo reçoit les paiements : le changer demande un droit à part. Seul un vrai changement
    // est contrôlé (le formulaire renvoie toujours la valeur en place).
    const normaliser = (v: string | null | undefined) => (v ?? "").trim();
    const momoModifie =
      (data.numero_momo !== undefined && normaliser(data.numero_momo) !== normaliser(existingPrestataire.numero_momo)) ||
      (data.nom_compte_momo !== undefined && normaliser(data.nom_compte_momo) !== normaliser(existingPrestataire.nom_compte_momo));
    const ctx = authCheck.roleContext;
    if (momoModifie && !(ctx?.isAdmin || ctx?.hasPermission("prestataires.modification_momo"))) {
      throw new AppError("Vous n'avez pas le droit de modifier le compte MoMo d'un prestataire", 403);
    }

    // Lien vers le compte superviseur : contrôlé seulement s'il change (un superviseur désactivé depuis
    // ne doit pas bloquer la modification de la fiche).
    const nouveauLien = data.id_utilisateur === undefined ? undefined : data.id_utilisateur || null;
    const lienModifie = nouveauLien !== undefined && nouveauLien !== existingPrestataire.id_utilisateur;
    if (lienModifie && nouveauLien) await verifierLienSuperviseur(prisma, nouveauLien, prestataireId);

    // Service principal cible (celui envoyé s'il change, sinon celui en place) et services secondaires
    // cibles (liste envoyée = remplacement complet, sinon ceux en place). Si le nouveau principal était
    // un service secondaire, il quitte la liste des secondaires.
    const targetServiceId = data.id_service || existingPrestataire.id_service;
    const secondairesModifies = data.services_secondaires !== undefined;
    const idsSecondairesCibles = (secondairesModifies
      ? data.services_secondaires!
      : existingPrestataire.services_secondaires.map((s) => s.id_service)
    ).filter((id) => id !== targetServiceId);
    const { principal: targetService, champs } = await preparerServicesPrestataire(
      prisma, targetServiceId, idsSecondairesCibles
    );
    const necessiteVehicule = targetService.necessite_vehicule;
    const serviceChanging = !!data.id_service && data.id_service !== existingPrestataire.id_service;

    // Doublons : seuls les critères qui changent sont contrôlés, pour ne pas bloquer la modification d'une
    // fiche qui avait déjà un homonyme accepté. Un changement de famille de services contrôle tout.
    const existingService = await prisma.service.findUnique({
      where: { id_service: existingPrestataire.id_service },
      select: { famille: true },
    });
    const familleChange = existingService?.famille !== targetService.famille;
    const nouveauContact = data.contact ?? existingPrestataire.contact;
    const nouveauNom = data.nom ?? existingPrestataire.nom;
    const nouveauPrenom = data.prenom ?? existingPrestataire.prenom;
    const telephoneChange = normaliserTelephone(nouveauContact) !== normaliserTelephone(existingPrestataire.contact);
    const nomChange = normaliserNomComplet(nouveauNom, nouveauPrenom) !== normaliserNomComplet(existingPrestataire.nom, existingPrestataire.prenom);
    if (familleChange || telephoneChange || nomChange) {
      await verifierAbsenceDoublon(prisma, {
        contact: familleChange || telephoneChange ? nouveauContact : null,
        nom: familleChange || nomChange ? nouveauNom : null,
        prenom: familleChange || nomChange ? nouveauPrenom : null,
        famille: targetService.famille,
        exclure: prestataireId,
      }, data.confirmer_doublon === true);
    }

    // Pas de retrait d'un service sur lequel le prestataire a une affectation en cours.
    if (serviceChanging || secondairesModifies) {
      await verifierAffectationsCouvertes(prisma, prestataireId, [targetServiceId, ...idsSecondairesCibles]);
    }

    // Fusion superficielle des champs personnalisés (une modification partielle ne doit pas effacer les
    // autres valeurs déjà saisies). Les valeurs de champs qui n'existent plus sur aucun des services du
    // prestataire (service retiré ou changé) sont écartées.
    // Une information commune à plusieurs services compte comme un seul champ (voir repartirDonnees).
    const donneesBase = filtrerDonnees(existingPrestataire.donnees as Record<string, unknown> | null, champsOrigine(champs));
    const donneesSaisies = regrouperDonnees(champs, data.donnees);
    const donneesFusionnees = { ...regrouperDonnees(champs, donneesBase), ...donneesSaisies };
    const donneesValidation = validateDonnees(champs, donneesFusionnees);
    if (!donneesValidation.success) {
      throw new AppError(donneesValidation.error, 400);
    }

    // Vérifier l'unicité de la plaque si modifiée (uniquement pertinent si véhicule requis)
    if (necessiteVehicule && data.plaque && data.plaque !== existingPrestataire.plaque) {
      const plaqueExistante = await prisma.prestataire.findFirst({
        where: {
          plaque: data.plaque,
          id_prestataire: { not: prestataireId }
        }
      });
      if (plaqueExistante) {
        throw new AppError("Un autre prestataire avec cette plaque existe déjà", 409);
      }
    }

    const updatedPrestataire = await prisma.prestataire.update({
      where: { id_prestataire: prestataireId },
      data: {
        ...(data.nom && { nom: data.nom }),
        ...(data.prenom && { prenom: data.prenom }),
        ...(data.contact && { contact: data.contact }),
        ...(data.disponible !== undefined && { disponible: data.disponible }),
        ...(data.id_service && { service: { connect: { id_service: data.id_service } } }),
        // CHAMPS VÉHICULE INTÉGRÉS — ignorés si le service cible n'a pas besoin de véhicule
        ...(necessiteVehicule && data.type_panneau && { type_panneau: data.type_panneau }),
        ...(necessiteVehicule && data.couleur && { couleur: data.couleur }),
        ...(necessiteVehicule && data.marque && { marque: data.marque }),
        ...(necessiteVehicule && data.modele && { modele: data.modele }),
        ...(necessiteVehicule && data.plaque && { plaque: data.plaque }),
        ...(data.id_verification && { id_verification: data.id_verification }),
        ...(data.contrat_valide !== undefined && { contrat_valide: data.contrat_valide }),
        ...(necessiteVehicule && data.equipe_gps !== undefined && { equipe_gps: data.equipe_gps }),
        ...(necessiteVehicule && data.etat_vehicule !== undefined && { etat_vehicule: data.etat_vehicule }),
        ...(data.score !== undefined && { score: data.score }),
        // CHAMPS PAIEMENT MOMO
        ...(data.numero_momo !== undefined && { numero_momo: data.numero_momo || null }),
        ...(data.nom_compte_momo !== undefined && { nom_compte_momo: data.nom_compte_momo || null }),
        ...(lienModifie && {
          utilisateur: nouveauLien ? { connect: { id_user: nouveauLien } } : { disconnect: true }
        }),
        // Champs personnalisés du service (toujours réécrit : gère aussi bien la fusion partielle
        // que la réinitialisation au changement de service)
        donnees: repartirDonnees(champs, donneesBase, donneesValidation.data, Object.keys(donneesSaisies)) as Prisma.InputJsonValue,
        // Services secondaires : liste complète réécrite si envoyée ou si le principal a changé
        ...((secondairesModifies || serviceChanging) && {
          services_secondaires: {
            deleteMany: {},
            create: [...new Set(idsSecondairesCibles)].map((id) => ({ id_service: id }))
          }
        }),
        // Gestion des photos (suppression et ajout)
        ...((body.deletedPhotoIds || body.addedPhotos) && {
          photos: {
            ...(body.deletedPhotoIds && { deleteMany: { id_photo: { in: body.deletedPhotoIds } } }),
            ...(body.addedPhotos && { create: body.addedPhotos.map((url: string) => ({ url })) })
          }
        }),
        // Gestion des fichiers (suppression, ajout, et date d'expiration des documents existants).
        // updateMany filtré par prestataire : un id_fichier d'un autre prestataire ne modifie rien.
        ...((data.deletedFileIds || data.addedFiles || data.updatedFiles) && {
          fichiers: {
            ...(data.deletedFileIds && { deleteMany: { id_fichier: { in: data.deletedFileIds } } }),
            ...(data.addedFiles && {
              create: data.addedFiles.map((file) => ({
                url: file.url,
                nom: file.nom,
                type: file.type || null,
                date_expiration: versDateExpiration(file.date_expiration),
              }))
            }),
            ...(data.updatedFiles && data.updatedFiles.length > 0 && {
              updateMany: data.updatedFiles
                .filter((f) => !data.deletedFileIds?.includes(f.id_fichier))
                .map((f) => ({
                  where: { id_fichier: f.id_fichier },
                  data: { date_expiration: versDateExpiration(f.date_expiration) },
                }))
            })
          }
        })
      },
      select: {
        id_prestataire: true,
        nom: true,
        prenom: true,
        contact: true,
        disponible: true,
        type_panneau: true,
        couleur: true,
        marque: true,
        modele: true,
        plaque: true,
        id_verification: true,
        contrat_valide: true,
        equipe_gps: true,
        etat_vehicule: true,
        score: true,
        numero_momo: true,
        nom_compte_momo: true,
        utilisateur: { select: { id_user: true, nom: true, prenom: true } },
        donnees: true,
        created_at: true,
        updated_at: true,
        service: {
          select: {
            nom: true,
            necessite_vehicule: true
          }
        },
        services_secondaires: {
          select: { service: { select: { id_service: true, code: true, nom: true } } }
        },
        photos: true // Retourner les photos mises à jour
      }
    });

    // Le lien décide de ce qui est payé à cette personne : paiements des campagnes non terminées mis en
    // accord, et trace gardée de chaque changement
    let avertissements: string[] = [];
    if (lienModifie) {
      avertissements = await reconcilierApresLien(prisma, prestataireId, existingPrestataire.id_utilisateur);
      await prisma.auditLog
        .create({
          data: {
            user_id: authCheck.user!.id_user,
            action: "PRESTATAIRE_LIEN_SUPERVISEUR",
            ressource: `prestataire:${prestataireId}`,
            details: { ancien: existingPrestataire.id_utilisateur, nouveau: nouveauLien },
          },
        })
        .catch((e: unknown) => console.error("[PRESTATAIRE] Échec de l'audit du lien superviseur", e));
    }

    return NextResponse.json({
      message: "Prestataire modifié avec succès",
      ...(avertissements.length > 0 && { avertissements: [...new Set(avertissements)] }),
      prestataire: updatedPrestataire
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/prestataires/[id] - Supprimer un prestataire
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requirePermission(request, "prestataires.suppression");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const prestataireId = id;

    const existingPrestataire = await prisma.prestataire.findUnique({
      where: { id_prestataire: prestataireId }
    });

    if (!existingPrestataire) {
      throw new AppError("Prestataire non trouvé", 404);
    }

    // Vérifier si le prestataire a des affectations en cours
    const affectationsEnCours = await prisma.prestataireCampagne.count({
      where: {
        id_prestataire: prestataireId,
        status: { in: ["ACTIF", "INACTIF"] }
      }
    });

    if (affectationsEnCours > 0) {
      throw new AppError(
        "Impossible de supprimer ce prestataire car il a des affectations en cours",
        400
      );
    }

    await prisma.prestataire.delete({
      where: { id_prestataire: prestataireId }
    });

    return NextResponse.json({
      message: "Prestataire supprimé avec succès"
    });

  } catch (error) {
    return handleApiError(error);
  }
}