import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles, requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { ROLES } from "@/lib/permissions";
import { lotOuvertDuPaiement } from "@/lib/business/lotPaiementService";

// GET /api/paiements/[id] - Détails d'un paiement avec transactions
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authCheck = await requireRoles(request, ROLES.paiements.lecture);
        if (!authCheck.ok) return authCheck.response;

        const { id } = await params;

        const paiement = await prisma.paiementPrestataire.findUnique({
            where: { id_paiement: id },
            include: {
                transactions: {
                    orderBy: { created_at: "desc" },
                },
                affectation: {
                    select: {
                        id_campagne: true,
                        id_prestataire: true,
                        campagne: {
                            select: {
                                nom_campagne: true,
                                client: {
                                    select: { nom: true, entreprise: true },
                                },
                            },
                        },
                        prestataire: {
                            select: {
                                nom: true,
                                prenom: true,
                                contact: true,
                            },
                        },
                    },
                },
            },
        });

        if (!paiement) {
            throw new AppError("Paiement non trouvé", 404);
        }

        return NextResponse.json(paiement);
    } catch (error) {
        return handleApiError(error);
    }
}

// DELETE /api/paiements/[id] - Annuler (supprimer) un paiement EN_ATTENTE
export async function DELETE(
        request: NextRequest,
        { params }: { params: Promise<{ id: string }> }
) {
        try {
            const authCheck = await requirePermission(request, "paiements.suppression");
            if (!authCheck.ok) return authCheck.response;

            const { id } = await params;

            const paiement = await prisma.paiementPrestataire.findUnique({ where: { id_paiement: id } });
            if (!paiement) throw new AppError("Paiement non trouvé", 404);

            if (paiement.statut !== "EN_ATTENTE") {
                throw new AppError("Impossible d'annuler un paiement déjà traité", 400);
            }

            const lotOuvert = await lotOuvertDuPaiement(id);
            if (lotOuvert) {
                throw new AppError(`Ce paiement fait partie du paiement groupé ${lotOuvert} en attente : annulez d'abord ce lot.`, 409);
            }

            await prisma.paiementPrestataire.delete({ where: { id_paiement: id } });

            return NextResponse.json({ message: "Paiement annulé et supprimé" });
        } catch (error) {
            return handleApiError(error);
        }
}
