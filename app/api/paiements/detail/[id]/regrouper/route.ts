import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError } from "@/lib/utils/errorHandler";
import { regrouperAvecSupervision } from "@/lib/business/cumulRoles";

// POST /api/paiements/detail/[id]/regrouper - Ajoute la prestation d'un superviseur aussi prestataire à son
// paiement de supervision en attente, et supprime ce paiement séparé. Vaut aussi pour une campagne terminée.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requirePermission(request, "paiements.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const { montant_total, ...details } = await regrouperAvecSupervision(prisma, id);

    await prisma.auditLog
      .create({
        data: {
          user_id: authCheck.user!.id_user,
          action: "PAIEMENT_REGROUPE_SUPERVISION",
          ressource: "PAIEMENT",
          details: { id_paiement: id, montant_total, ...details },
        },
      })
      .catch((e: unknown) => console.error("[PAIEMENT] Échec de l'audit du regroupement", e));

    return NextResponse.json({ message: "Prestation regroupée avec la supervision", montant_total });
  } catch (error) {
    return handleApiError(error);
  }
}
