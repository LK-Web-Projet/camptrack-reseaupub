import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { getProforma, listLignesBudget } from "@/lib/integrations/proformaClient";

// GET /api/paiements/lots/[id]/budget - Proforma de la campagne du lot et lignes de son budget, pour
// l'écran de validation. Proxy serveur : la clé PROFORMA_API_KEY ne quitte pas le serveur.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requirePermission(request, "paiements.lots_validation");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const lot = await prisma.lotPaiement.findUnique({
      where: { id_lot: id },
      select: { campagne: { select: { id_proforma: true } } },
    });
    if (!lot) throw new AppError("Lot non trouvé", 404);

    const proformaId = lot.campagne.id_proforma;
    if (!proformaId) {
      return NextResponse.json({ proforma: null, aBudget: false, budgets: [], lignes: [] });
    }

    const [budget, proforma] = await Promise.all([
      listLignesBudget(proformaId),
      // Le numéro n'est qu'un affichage : son absence ne bloque pas la validation
      getProforma(proformaId).catch(() => null) as Promise<{ numero?: string } | null>,
    ]);

    return NextResponse.json({
      proforma: { id: proformaId, numero: proforma?.numero ?? null },
      aBudget: budget.aBudget,
      budgets: budget.budgets,
      lignes: budget.lignes,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
