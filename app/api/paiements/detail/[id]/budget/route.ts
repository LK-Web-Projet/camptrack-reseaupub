import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { getProforma, listLignesBudget } from "@/lib/integrations/proformaClient";

// GET /api/paiements/detail/[id]/budget - Proforma de la campagne du paiement et lignes de son budget,
// pour l'écran d'ajout de transaction. Même permission que l'ajout de transaction (paiements.ecriture).
// Même forme de réponse que app/api/paiements/lots/[id]/budget/route.ts (paiement groupé).
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireRoles(request, ROLES.paiements.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const paiement = await prisma.paiementPrestataire.findUnique({
      where: { id_paiement: id },
      select: { affectation: { select: { campagne: { select: { id_proforma: true } } } } },
    });
    if (!paiement) throw new AppError("Paiement non trouvé", 404);

    const proformaId = paiement.affectation.campagne.id_proforma;
    if (!proformaId) {
      return NextResponse.json({ proforma: null, aBudget: false, budgets: [], lignes: [] });
    }

    const [budget, proforma] = await Promise.all([
      listLignesBudget(proformaId),
      // Le numéro n'est qu'un affichage : son absence ne bloque pas l'ajout de la transaction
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
