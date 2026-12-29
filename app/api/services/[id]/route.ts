import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { reconcilierCumulsDuService } from "@/lib/business/cumulRoles";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions"; 
import { serviceUpdateSchema, validateData } from "@/lib/validation/serviceSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { normaliserFamille } from "@/lib/business/familleService";
import { appliquerTarifAuxPaiementsEnAttente } from "@/lib/business/paiementSuperviseur";

// GET /api/services/[id] - Récupérer un service spécifique
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> } 
) {
  try {
    const authCheck = await requireRoles(request, ROLES.services.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params; 
    const serviceId = id;

    const service = await prisma.service.findUnique({
      where: { id_service: serviceId },
      select: {
        id_service: true,
        code: true,
        famille: true,
        nom: true,
        description: true,
        image_couverture: true,
        mode_rapport: true,
        mot_renouvellement: true,
        necessite_vehicule: true,
        tarif_journalier_superviseur: true,
        created_at: true,
        champs_rapport: {
          orderBy: { ordre: 'asc' },
          select: {
            id_champ_rapport: true,
            cle: true,
            label: true,
            type_champ: true,
            unite: true,
            obligatoire: true,
            ordre: true,
            options: true,
            agregation: true,
            actif: true
          }
        },
        champs_prestataire: {
          orderBy: { ordre: 'asc' },
          select: {
            id_champ_prestataire: true,
            cle: true,
            label: true,
            type_champ: true,
            unite: true,
            obligatoire: true,
            ordre: true,
            options: true,
            actif: true
          }
        },
        materiels_service: {
          orderBy: { ordre: 'asc' },
          select: {
            id_materiel_service: true,
            nom_materiel: true,
            montant_penalite: true,
            ordre: true,
            actif: true
          }
        },
        prestataires: {
          select: {
            id_prestataire: true,
            nom: true,
            prenom: true,
            contact: true,
            disponible: true,
            created_at: true
          },
          orderBy: { created_at: 'desc' }
        },
        campagnes: {
          select: {
            id_campagne: true,
            nom_campagne: true,
            date_debut: true,
            date_fin: true,
            status: true,
            client: {
              select: {
                nom: true,
                prenom: true,
                entreprise: true
              }
            }
          },
          orderBy: { date_debut: 'desc' }
        }
      }
    });

    if (!service) {
      throw new AppError("Service non trouvé", 404);
    }

    return NextResponse.json({ service });

  } catch (error) {
    return handleApiError(error);
  }
}

// PUT /api/services/[id] - Modifier un service
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> } 
) {
  try {
    const authCheck = await requireRoles(request, ROLES.services.modification);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params; 
    const serviceId = id;

    const body = await request.json();
    
    // Validation des données
    const validation = validateData(serviceUpdateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    // Vérifier que le service existe
    const existingService = await prisma.service.findUnique({
      where: { id_service: serviceId }
    });

    if (!existingService) {
      throw new AppError("Service non trouvé", 404);
    }

    // Préparer les données de mise à jour
    const updateData = { ...validation.data };

    // Changement de famille : refusé tant que des services secondaires reposent sur l'ancienne famille
    // (sinon un prestataire se retrouverait avec un service secondaire incompatible).
    if (updateData.famille !== undefined) {
      updateData.famille = normaliserFamille(updateData.famille);
      if (updateData.famille !== existingService.famille) {
        const liens = await prisma.prestataireServiceSecondaire.count({
          where: {
            OR: [
              { id_service: serviceId },
              { prestataire: { id_service: serviceId } }
            ]
          }
        });
        if (liens > 0) {
          throw new AppError(
            `Impossible de changer la famille : ${liens} service(s) secondaire(s) de prestataires dépendent de ce service. Retirez-les d'abord.`,
            409
          );
        }
      }
    }
    
    // Si le nom est modifié, vérifier qu'il n'existe pas déjà
    if (updateData.nom && updateData.nom !== existingService.nom) {
      const serviceExists = await prisma.service.findFirst({
        where: { 
          nom: {
            equals: updateData.nom,
            mode: 'insensitive'
          },
          NOT: { id_service: serviceId }
        }
      });
      
      if (serviceExists) {
        throw new AppError("Un service avec ce nom existe déjà", 409);
      }
    }

    // Mettre à jour le service
    const updatedService = await prisma.service.update({
      where: { id_service: serviceId },
      data: updateData,
      select: {
        id_service: true,
        code: true,
        famille: true,
        nom: true,
        description: true,
        image_couverture: true,
        mode_rapport: true,
        mot_renouvellement: true,
        necessite_vehicule: true,
        tarif_journalier_superviseur: true,
        created_at: true
      }
    });

    // Tarif superviseur modifié : les paiements superviseur pas encore payés de ses campagnes suivent
    // le nouveau tarif (ceux déjà payés, annulés ou facturés ne bougent pas).
    let paiementsSuperviseur: { mis_a_jour: number; factures_ignores: number } | null = null;
    if (
      updateData.tarif_journalier_superviseur !== undefined &&
      updateData.tarif_journalier_superviseur !== existingService.tarif_journalier_superviseur
    ) {
      paiementsSuperviseur = await appliquerTarifAuxPaiementsEnAttente(
        prisma,
        serviceId,
        updatedService.tarif_journalier_superviseur
      );
    }
    // Le paiement unique d'un superviseur qui participe ne concerne que les services sans véhicule
    if (updatedService.necessite_vehicule !== existingService.necessite_vehicule) {
      await reconcilierCumulsDuService(prisma, serviceId);
    }

    return NextResponse.json({
      message: "Service modifié avec succès",
      service: updatedService,
      paiementsSuperviseur
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/services/[id] - Supprimer un service
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> } 
) {
  try {
    const authCheck = await requireRoles(request, ROLES.services.suppression);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params; 
    const serviceId = id;

    // Vérifier que le service existe
    const existingService = await prisma.service.findUnique({
      where: { id_service: serviceId },
      include: {
        _count: {
          select: {
            campagnes: true,
            prestataires: true,
            prestataires_secondaires: true
          }
        }
      }
    });

    if (!existingService) {
      throw new AppError("Service non trouvé", 404);
    }

    // Vérifier si le service est utilisé dans des campagnes ou prestataires
    if (
      existingService._count.campagnes > 0 ||
      existingService._count.prestataires > 0 ||
      existingService._count.prestataires_secondaires > 0
    ) {
      throw new AppError(
        "Impossible de supprimer ce service car il est utilisé dans des campagnes ou par des prestataires",
        400
      );
    }

    // Supprimer le service
    await prisma.service.delete({
      where: { id_service: serviceId }
    });

    return NextResponse.json({
      message: "Service supprimé avec succès"
    });

  } catch (error) {
    return handleApiError(error);
  }
}