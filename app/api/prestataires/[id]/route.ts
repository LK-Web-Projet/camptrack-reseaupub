import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { prestataireUpdateSchema, validateData } from "@/lib/validation/prestataireSchemas";
import { validateDonnees } from "@/lib/validation/champsDynamiquesSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { Prisma, TypePanneau } from "@prisma/client";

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
  // Champs personnalisés du service (champs_prestataire) — voir PUT.
  donnees?: Record<string, unknown> | null;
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
        donnees: true,
        created_at: true,
        updated_at: true,
        photos: true,
        fichiers: true,
        service: {
          select: {
            id_service: true,
            nom: true,
            description: true,
            necessite_vehicule: true
          }
        },
        affectations: {
          select: {
            campagne: {
              select: {
                id_campagne: true,
                nom_campagne: true,
                date_debut: true,
                date_fin: true,
                status: true
              }
            },
            date_creation: true,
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

    const DELAI_PASSIF_JOURS = 90;
    const derniereAff = prestataire.affectations?.[0];
    const enCampagne = derniereAff?.campagne?.status === "EN_COURS";

    let dateDerniereActivite: Date;
    if (derniereAff) {
      dateDerniereActivite = derniereAff.campagne?.date_fin
        ? new Date(derniereAff.campagne.date_fin)
        : new Date(derniereAff.date_creation);
    } else {
      dateDerniereActivite = new Date(prestataire.created_at);
    }

    const diffMs = Date.now() - dateDerniereActivite.getTime();
    const joursInactivite = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    const estActif = enCampagne || joursInactivite <= DELAI_PASSIF_JOURS;

    const prestataireEnrichi = {
      ...prestataire,
      statut_activite: (estActif ? "ACTIF" : "PASSIF") as "ACTIF" | "PASSIF",
      jours_inactivite: enCampagne ? 0 : joursInactivite,
      derniere_campagne_date: derniereAff?.campagne?.date_fin || derniereAff?.date_creation || null,
      derniere_campagne_nom: derniereAff?.campagne?.nom_campagne || null,
    };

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
    const authCheck = await requireAdmin(request);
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
      where: { id_prestataire: prestataireId }
    });

    if (!existingPrestataire) {
      throw new AppError("Prestataire non trouvé", 404);
    }

    // Service cible (celui envoyé s'il change, sinon celui déjà en place) — charge sa config
    // véhicule + champs personnalisés actifs dans tous les cas, pour valider `donnees`.
    const targetServiceId = data.id_service || existingPrestataire.id_service;
    const targetService = await prisma.service.findUnique({
      where: { id_service: targetServiceId },
      include: { champs_prestataire: { where: { actif: true } } },
    });
    if (!targetService) {
      throw new AppError("Service non trouvé", 404);
    }
    const necessiteVehicule = targetService.necessite_vehicule;
    const serviceChanging = !!data.id_service && data.id_service !== existingPrestataire.id_service;

    // Fusion superficielle des champs personnalisés (une modification partielle ne doit pas effacer
    // les autres valeurs déjà saisies) — sauf si le service change : dans ce cas on repart de zéro,
    // les anciennes valeurs ne correspondant plus forcément aux champs du nouveau service.
    const donneesBase = serviceChanging ? {} : ((existingPrestataire.donnees as Record<string, unknown> | null) ?? {});
    const donneesFusionnees = { ...donneesBase, ...(data.donnees ?? {}) };
    const donneesValidation = validateDonnees(targetService.champs_prestataire, donneesFusionnees);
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
        // Champs personnalisés du service (toujours réécrit : gère aussi bien la fusion partielle
        // que la réinitialisation au changement de service)
        donnees: donneesValidation.data as Prisma.InputJsonValue,
        // Gestion des photos (suppression et ajout)
        ...((body.deletedPhotoIds || body.addedPhotos) && {
          photos: {
            ...(body.deletedPhotoIds && { deleteMany: { id_photo: { in: body.deletedPhotoIds } } }),
            ...(body.addedPhotos && { create: body.addedPhotos.map((url: string) => ({ url })) })
          }
        }),
        // Gestion des fichiers (suppression et ajout)
        ...((body.deletedFileIds || body.addedFiles) && {
          fichiers: {
            ...(body.deletedFileIds && { deleteMany: { id_fichier: { in: body.deletedFileIds } } }),
            ...(body.addedFiles && {
              create: body.addedFiles.map((file: { url: string, nom: string, type: string }) => ({
                url: file.url,
                nom: file.nom,
                type: file.type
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
        donnees: true,
        created_at: true,
        updated_at: true,
        service: {
          select: {
            nom: true,
            necessite_vehicule: true
          }
        },
        photos: true // Retourner les photos mises à jour
      }
    });

    return NextResponse.json({
      message: "Prestataire modifié avec succès",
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
    const authCheck = await requireAdmin(request);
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