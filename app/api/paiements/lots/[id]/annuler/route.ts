import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { prendreVerrouLot, libererVerrouLot } from "@/lib/business/lotPaiement";

// POST /api/paiements/lots/[id]/annuler - Le paiement n'a pas été fait : le lot est annulé et ses
// paiements redeviennent disponibles (nouveau lot ou paiement à l'unité). Le lot reste dans l'historique.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requirePermission(request, "paiements.lots_validation");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const motif = typeof body?.motif === "string" ? body.motif.trim() : "";

    // Pas d'annulation pendant une validation en cours sur le même lot
    const cle = `lot:${id}`;
    if (!prendreVerrouLot(cle)) {
      throw new AppError("Ce lot est en cours de validation. Patientez puis rechargez.", 409);
    }

    try {
      const lot = await prisma.lotPaiement.findUnique({ where: { id_lot: id } });
      if (!lot) throw new AppError("Lot non trouvé", 404);
      if (lot.statut !== "EN_ATTENTE") {
        throw new AppError(lot.statut === "PAYE" ? "Un lot payé ne peut pas être annulé" : "Ce lot est déjà annulé", 400);
      }
      if (lot.cash_journal_entry_id) {
        throw new AppError(
          `Une dépense de caisse existe pour ce lot (écriture n°${lot.cash_journal_entry_id}) : contactez un administrateur.`,
          409
        );
      }

      const annule = await prisma.lotPaiement.update({
        where: { id_lot: id },
        data: {
          statut: "ANNULE",
          annule_par: authCheck.user!.id_user,
          annule_le: new Date(),
          motif_annulation: motif || null,
        },
      });

      await prisma.auditLog
        .create({
          data: {
            user_id: authCheck.user!.id_user,
            action: "LOT_PAIEMENT_ANNULE",
            ressource: "PAIEMENT",
            details: { id_lot: id, reference: lot.reference, motif },
          },
        })
        .catch(() => {});

      return NextResponse.json({ lot: annule, message: `Lot ${lot.reference} annulé` });
    } finally {
      libererVerrouLot(cle);
    }
  } catch (error) {
    return handleApiError(error);
  }
}
