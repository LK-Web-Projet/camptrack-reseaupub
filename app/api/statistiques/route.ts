import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { handleApiError } from "@/lib/utils/errorHandler";
import { ROLES } from "@/lib/permissions";
import { conditionPrestataireActif, conditionPrestatairePassif } from "@/lib/business/statutActivite";

// GET /api/statistiques - Obtenir les statistiques globales
export async function GET(request: NextRequest) {
    try {
        const authCheck = await requireRoles(request, ROLES.statistiques.lecture);
        if (!authCheck.ok) return authCheck.response;

        const [
            usersCount,
            clientsCount,
            campagnesCount,
            prestatairesCount,
            lieuxCount,
            servicesCount,
            campagnesByStatus,
            campagnesByType,
            campagnesSansProformaCount,
            prestatairesDisponibles,
            prestatairesIndisponibles,
            prestatairesActifs,
            prestatairesPassifs,
            prestatairesParService
        ] = await prisma.$transaction([
            prisma.user.count(),
            prisma.client.count(),
            prisma.campagne.count(),
            prisma.prestataire.count(),
            prisma.lieu.count(),
            prisma.service.count(),
            prisma.campagne.groupBy({
                by: ['status'],
                orderBy: { status: 'asc' },
                _count: {
                    status: true
                }
            }),
            prisma.campagne.groupBy({
                by: ['type_campagne'],
                orderBy: { type_campagne: 'asc' },
                _count: {
                    type_campagne: true
                }
            }),
            prisma.campagne.count({
                where: { OR: [{ id_proforma: null }, { id_proforma: "" }] }
            }),
            prisma.prestataire.count({
                where: { disponible: true }
            }),
            prisma.prestataire.count({
                where: { disponible: false }
            }),
            prisma.prestataire.count({
                where: conditionPrestataireActif()
            }),
            prisma.prestataire.count({
                where: conditionPrestatairePassif()
            }),
            prisma.service.findMany({
                select: {
                    id_service: true,
                    nom: true,
                    _count: { select: { prestataires: true } }
                },
                orderBy: { nom: 'asc' }
            })
        ]);

        // Formatage des données pour le frontend
        const stats = {
            counts: {
                users: usersCount,
                clients: clientsCount,
                campagnes: campagnesCount,
                prestataires: prestatairesCount,
                lieux: lieuxCount,
                services: servicesCount
            },
            campagnes: {
                parStatus: (campagnesByStatus as any[]).reduce((acc: Record<string, number>, curr: any) => {
                    acc[curr.status] = curr._count?.status ?? 0;
                    return acc;
                }, {} as Record<string, number>),
                parType: (campagnesByType as any[]).reduce((acc: Record<string, number>, curr: any) => {
                    if (curr.type_campagne) {
                        acc[curr.type_campagne] = curr._count?.type_campagne ?? 0;
                    }
                    return acc;
                }, {} as Record<string, number>),
                sansProforma: campagnesSansProformaCount
            },
            prestataires: {
                total: prestatairesCount,
                disponibles: prestatairesDisponibles,
                indisponibles: prestatairesIndisponibles,
                actifs: prestatairesActifs,
                passifs: prestatairesPassifs,
                parService: (prestatairesParService as Array<{ id_service: string; nom: string; _count: { prestataires: number } }>)
                    .map((s) => ({ id_service: s.id_service, nom: s.nom, total: s._count.prestataires }))
                    .filter((s) => s.total > 0)
                    .sort((a, b) => b.total - a.total)
            }
        };

        return NextResponse.json(stats);

    } catch (error) {
        return handleApiError(error);
    }
}
