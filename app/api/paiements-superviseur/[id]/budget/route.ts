import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { getProforma, listLignesBudget } from "@/lib/integrations/proformaClient";
import { resoudreProformaRacine } from "@/lib/business/paiementSuperviseur";

// GET /api/paiements-superviseur/[id]/budget - Proforma de la campagne MÈRE (racine des
// renouvellements) et lignes de son budget, pour l'écran de règlement. Même logique que
// /api/paiements/lots/[id]/budget : proxy serveur, la clé PROFORMA_API_KEY ne quitte pas le serveur.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requirePermission(request, "paiements.lecture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const paiement = await prisma.paiementSuperviseur.findUnique({
      where: { id_paiement_superviseur: id },
      select: { id_campagne: true },
    });
    if (!paiement) throw new AppError("Paiement superviseur non trouvé", 404);

    const proformaId = await resoudreProformaRacine(prisma, paiement.id_campagne);
    if (!proformaId) {
      return NextResponse.json({ proforma: null, aBudget: false, budgets: [], lignes: [] });
    }

    const [budget, proforma] = await Promise.all([
      listLignesBudget(proformaId),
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
