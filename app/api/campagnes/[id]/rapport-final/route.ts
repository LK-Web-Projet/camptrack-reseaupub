import { NextRequest, NextResponse } from "next/server";
import { requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { buildRapportFinal } from "@/lib/business/rapportJournalierAggregation";

// GET /api/campagnes/[id]/rapport-final - Rapport global agrégé d'une campagne à déploiement
// journalier (calculé à la demande, rien n'est persisté). Complémentaire au rapport existant
// /api/rapports/campagne/[id] (celui-ci reste dédié au modèle installation/paiement prestataire).
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.rapports_journaliers.rapports);
    if (!authCheck.ok) return authCheck.response;

    const rapportFinal = await buildRapportFinal(id);

    return NextResponse.json({ rapportFinal });
  } catch (error) {
    return handleApiError(error);
  }
}
