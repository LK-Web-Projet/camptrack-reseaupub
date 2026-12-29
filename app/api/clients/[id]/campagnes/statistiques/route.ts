import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { Prisma } from "@prisma/client";
import { filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes";

/**
 * GET /api/clients/[id]/campagnes/statistiques
 * Obtenir les statistiques des campagnes pour un client spécifique
 * 
 * Query params optionnels:
 * - dateDebut: Date de début (ISO string)
 * - dateFin: Date de fin (ISO string)
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authCheck = await requireRoles(request, ROLES.statistiques.lecture);
        if (!authCheck.ok) return authCheck.response;

        const { id: clientId } = await params;
        const { searchParams } = new URL(request.url);
        const dateDebut = searchParams.get('dateDebut');
        const dateFin = searchParams.get('dateFin');

        // Vérifier que le client existe
        const client = await prisma.client.findUnique({
            where: { id_client: clientId },
            select: {
                id_client: true,
                nom: true,
                prenom: true,
                entreprise: true
            }
        });

        if (!client) {
            throw new AppError("Client non trouvé", 404);
        }

        // Construction du filtre
        const where: Prisma.CampagneWhereInput = { id_client: clientId };
        if (dateDebut || dateFin) {
            where.date_debut = {};
            if (dateDebut) where.date_debut.gte = new Date(dateDebut);
            if (dateFin) where.date_debut.lte = new Date(dateFin);
        }

        // Superviseur (rôle restreint) : uniquement ses campagnes, actuelles ou passées
        where.AND = [filtreCampagnesVisibles(authCheck.user)];

        // Agrégation des statistiques
        const [
            campagnesParStatus,
            campagnesParType,
            totalCampagnes,
            campagnesActives,
            totalPrestataires
        ] = await prisma.$transaction([
            // Grouper par status
            prisma.campagne.groupBy({
                by: ['status'],
                where,
                _count: {
                    id_campagne: true
                },
                orderBy: {
                    _count: {
                        id_campagne: 'desc'
                    }
                }
            }),
            // Grouper par type
            prisma.campagne.groupBy({
                by: ['type_campagne'],
                where,
                _count: {
                    id_campagne: true
                },
                orderBy: {
                    _count: {
                        id_campagne: 'desc'
                    }
                }
            }),
            // Total des campagnes
            prisma.campagne.count({ where }),
            // Campagnes actives (EN_COURS)
            prisma.campagne.count({
                where: {
                    ...where,
                    status: 'EN_COURS'
                }
            }),
            // Total des affectations de prestataires
            prisma.prestataireCampagne.count({
                where: {
                    // Même périmètre que les campagnes (superviseur restreint), sans le filtre de dates
                    campagne: {
                        id_client: clientId,
                        AND: [filtreCampagnesVisibles(authCheck.user)]
                    }
                }
            })
        ]);

        // Formatage des statistiques
        const statistiques = {
            client: {
                id: client.id_client,
                nom: client.nom,
                prenom: client.prenom,
                entreprise: client.entreprise
            },
            campagnes: {
                total: totalCampagnes,
                actives: campagnesActives,
                parStatus: {
                    PLANIFIEE: 0,
                    EN_COURS: 0,
                    TERMINEE: 0,
                    ANNULEE: 0
                },
                parType: {
                    MASSE: 0,
                    PROXIMITE: 0,
                    NON_SPECIFIE: 0
                }
            },
            prestataires: {
                totalAffectations: totalPrestataires
            }
        };

        // Remplir les statistiques par status
        campagnesParStatus.forEach(stat => {
            if (stat._count && typeof stat._count === 'object') {
                const count = stat._count as { id_campagne: number };
                statistiques.campagnes.parStatus[stat.status] = count.id_campagne;
            }
        });

        // Remplir les statistiques par type
        campagnesParType.forEach(stat => {
            if (stat._count && typeof stat._count === 'object') {
                const count = stat._count as { id_campagne: number };
                if (stat.type_campagne) {
                    statistiques.campagnes.parType[stat.type_campagne] = count.id_campagne;
                } else {
                    statistiques.campagnes.parType.NON_SPECIFIE = count.id_campagne;
                }
            }
        });

        return NextResponse.json(statistiques, {
            headers: {
                // Chiffres propres à l'utilisateur connecté (un superviseur ne voit que ses
                // campagnes) : aucun cache ne doit les garder ni les servir à un autre.
                'Cache-Control': 'private, no-store'
            }
        });

    } catch (error) {
        return handleApiError(error);
    }
}
