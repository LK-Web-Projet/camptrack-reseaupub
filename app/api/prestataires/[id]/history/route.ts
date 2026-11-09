import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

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
        created_at: true,
        updated_at: true,
        service: {
          select: {
            id_service: true,
            nom: true,
            description: true,
          },
        },
        services_secondaires: {
          select: { service: { select: { nom: true } } },
        },
        photos: {
          select: {
            id_photo: true,
            url: true,
            description: true,
            created_at: true,
          },
          orderBy: { created_at: "desc" },
        },
        fichiers: {
          select: {
            id_fichier: true,
            url: true,
            nom: true,
            type: true,
            created_at: true,
          },
          orderBy: { created_at: "desc" },
        },
        affectations: {
          select: {
            date_creation: true,
            date_fin: true,
            status: true,
            image_affiche: true,
            date_desinstallation: true,
            campagne: {
              select: {
                id_campagne: true,
                nom_campagne: true,
                service: { select: { nom: true } },
                date_debut: true,
                date_fin: true,
                status: true,
              },
            },
            paiement: {
              select: {
                id_paiement: true,
                paiement_base: true,
                paiement_final: true,
                date_paiement: true,
                sanction_montant: true,
                type: true,
                statut: true,
                transactions: {
                  select: {
                    id_transaction: true,
                    montant: true,
                    date_transaction: true,
                    moyen_paiement: true,
                    reference: true,
                    note: true,
                  },
                  orderBy: { date_transaction: "desc" },
                },
              },
            },
          },
          orderBy: { date_creation: "desc" },
        },
        incidents: {
          select: {
            id_incident: true,
            date_incident: true,
            commentaire: true,
            created_at: true,
            type_incident: {
              select: {
                nom: true,
                description: true,
              },
            },
            photos: {
              select: {
                id_photo: true,
                url: true,
              },
            },
          },
          orderBy: { date_incident: "desc" },
        },
        dommages: {
          select: {
            id_materiels_case: true,
            nom_materiel: true,
            etat: true,
            description: true,
            montant_penalite: true,
            penalite_appliquer: true,
            photo_url: true,
            preuve_media: true,
            date_creation: true,
            campagne: {
              select: {
                nom_campagne: true,
              },
            },
          },
          orderBy: { date_creation: "desc" },
        },
        appels: {
          select: {
            id_appel: true,
            date_appel: true,
            duree_minutes: true,
            direction: true,
            motif: true,
            commentaire: true,
          },
          orderBy: { date_appel: "desc" },
        },
      },
    });

    if (!prestataire) {
      throw new AppError("Prestataire non trouvé", 404);
    }

    return NextResponse.json({ prestataire });
  } catch (error) {
    return handleApiError(error);
  }
}
