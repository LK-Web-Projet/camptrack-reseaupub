import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import {
    verrouillerPaiement,
    deverrouillerPaiement,
} from "@/lib/business/paiement";
import { executerTentative, interpreterTentative } from "@/lib/business/tentativePaiement";

// POST /api/paiements/detail/[id]/tentatives/[idTentative]/reprendre - Rejoue EXACTEMENT la même
// demande qu'au premier essai : jamais de nouveau calcul de montant, caisse, proforma, ligne, email.
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; idTentative: string }> }
) {
    try {
        const authCheck = await requireRoles(request, ROLES.paiements.ecriture);
        if (!authCheck.ok) return authCheck.response;

        const { id, idTentative } = await params;
        const tentative = await prisma.tentativePaiement.findUnique({ where: { id_tentative: idTentative } });
        if (!tentative || tentative.id_paiement !== id) {
            throw new AppError("Tentative non trouvée", 404);
        }

        const action = interpreterTentative(tentative);
        if (action.action === "deja_enregistree") {
            const transaction = action.id_transaction
                ? await prisma.transaction.findUnique({ where: { id_transaction: action.id_transaction } })
                : null;
            return NextResponse.json({ message: "Transaction déjà enregistrée", transaction, etatTentative: "ENREGISTREE" }, { status: 200 });
        }
        if (action.action === "refusee_ou_annulee") {
            throw new AppError(action.motif ?? "Ce paiement a été refusé ou annulé", action.statut === "ANNULEE" ? 409 : 400);
        }

        // Garde-fou local en plus de la base/Proforma : évite des appels inutiles en cas de double-clic.
        if (!verrouillerPaiement(id)) {
            throw new AppError("Une transaction est déjà en cours d'enregistrement pour ce paiement. Patientez puis rechargez.", 409);
        }
        try {
            const resultat = await executerTentative(tentative, authCheck.user.id_user);
            return NextResponse.json(
                {
                    message: resultat.dejaFinalisee ? "Transaction déjà enregistrée" : "Transaction ajoutée avec succès",
                    paiement: "updatedPaiement" in resultat ? resultat.updatedPaiement : undefined,
                    transaction: resultat.transaction,
                    etatTentative: "ENREGISTREE",
                },
                { status: resultat.dejaFinalisee ? 200 : 201 }
            );
        } finally {
            deverrouillerPaiement(id);
        }
    } catch (error) {
        if (error instanceof AppError) {
            const { id, idTentative } = await params;
            const t = await prisma.tentativePaiement.findUnique({ where: { id_tentative: idTentative }, select: { statut: true, id_paiement: true } }).catch(() => null);
            const etatTentative = t && t.id_paiement === id ? t.statut : null;
            if (error.statusCode >= 500) console.error("🔴 API Error (serveur):", error.message);
            return NextResponse.json({ error: error.message, etatTentative }, { status: error.statusCode });
        }
        return handleApiError(error);
    }
}
