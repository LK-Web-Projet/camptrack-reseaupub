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
                // Tentative à vérifier (anti-double-paiement) : bloque l'ajout d'une nouvelle transaction
                tentatives: {
                    where: { statut: "EN_ATTENTE" },
                    select: { id_tentative: true, donnees_proforma: true, motif: true, created_at: true },
                    take: 1,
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

            await prisma.$transaction(async (tx) => {
                await tx.$queryRaw`SELECT id_paiement FROM paiements_prestataire WHERE id_paiement = ${id} FOR UPDATE`;

                const paiement = await tx.paiementPrestataire.findUnique({ where: { id_paiement: id } });
                if (!paiement) throw new AppError("Paiement non trouvé", 404);

                if (paiement.statut !== "EN_ATTENTE") {
                    throw new AppError("Impossible d'annuler un paiement déjà traité", 400);
                }

                const lotOuvert = await lotOuvertDuPaiement(id);
                if (lotOuvert) {
                    throw new AppError(`Ce paiement fait partie du paiement groupé ${lotOuvert} en attente : annulez d'abord ce lot.`, 409);
                }

                const tentativeEnAttente = await tx.tentativePaiement.findFirst({ where: { id_paiement: id, statut: "EN_ATTENTE" } });
                if (tentativeEnAttente) {
                    const montant = (tentativeEnAttente.donnees_proforma as { montant?: number } | null)?.montant;
                    throw new AppError(`Un paiement de ${montant ?? "?"} est à vérifier : reprenez-le d'abord.`, 409);
                }

                await tx.paiementPrestataire.delete({ where: { id_paiement: id } });
            }, { timeout: 15_000, maxWait: 10_000 });

            return NextResponse.json({ message: "Paiement annulé et supprimé" });
        } catch (error) {
            return handleApiError(error);
        }
}
