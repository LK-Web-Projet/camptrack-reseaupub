import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { validerLot } from "@/lib/business/lotPaiementService";
import { prendreVerrouLot, libererVerrouLot } from "@/lib/business/lotPaiement";

// POST /api/paiements/lots/[id]/valider - Le paiement a été fait dans l'app tierce : tous les paiements
// du lot sont réglés d'un coup (un lot enregistré dans Proforma, imputé à une ligne du budget).
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requirePermission(request, "paiements.lots_validation");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const { cashRegisterId, ligneBudgetId, reference_operateur, note } = body as {
      cashRegisterId?: unknown;
      ligneBudgetId?: unknown;
      reference_operateur?: unknown;
      note?: unknown;
    };

    if (typeof cashRegisterId !== "number" || !Number.isInteger(cashRegisterId)) {
      throw new AppError("Choisissez une caisse", 400);
    }
    if (ligneBudgetId !== undefined && (typeof ligneBudgetId !== "string" || !ligneBudgetId.trim())) {
      throw new AppError("Ligne de budget invalide", 400);
    }
    const comptableEmail = authCheck.user!.email as string | undefined;
    if (!comptableEmail) throw new AppError("Votre compte n'a pas d'email : Proforma en a besoin pour enregistrer le paiement", 400);
    if (reference_operateur !== undefined && typeof reference_operateur !== "string") {
      throw new AppError("Référence invalide", 400);
    }
    if (note !== undefined && typeof note !== "string") throw new AppError("Note invalide", 400);

    // Double-clic ou deux validateurs : la dépense Finance n'est pas annulable
    const cle = `lot:${id}`;
    if (!prendreVerrouLot(cle)) {
      throw new AppError("Ce lot est déjà en cours de validation. Patientez puis rechargez.", 409);
    }

    try {
      const lot = await validerLot({
        idLot: id,
        cashRegisterId,
        ligneBudgetId: typeof ligneBudgetId === "string" ? ligneBudgetId.trim() : undefined,
        comptableEmail,
        referenceOperateur: reference_operateur,
        note,
        userId: authCheck.user!.id_user,
      });

      await prisma.auditLog
        .create({
          data: {
            user_id: authCheck.user!.id_user,
            action: "LOT_PAIEMENT_VALIDE",
            ressource: "PAIEMENT",
            details: { id_lot: lot.id_lot, reference: lot.reference, montant_total: lot.montant_total, cash_journal_entry_id: lot.cash_journal_entry_id },
          },
        })
        .catch(() => {});

      return NextResponse.json({ lot, message: `Lot ${lot.reference} marqué payé` });
    } finally {
      libererVerrouLot(cle);
    }
  } catch (error) {
    return handleApiError(error);
  }
}
