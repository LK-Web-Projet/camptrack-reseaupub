import { NextRequest, NextResponse } from "next/server";
import { requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { construireRapportCampagne, origineRequete } from "@/lib/business/rapportCampagne";

export const dynamic = "force-dynamic";

/**
 * GET /api/rapports/campagne/[id]
 * Retourne les données agrégées d'une campagne pour la génération du rapport PDF client.
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const authCheck = await requireCampagneLecture(request, id, ROLES.statistiques.lecture);
        if (!authCheck.ok) return authCheck.response;

        const reportData = await construireRapportCampagne(id, origineRequete(request));
        return NextResponse.json({ reportData });
    } catch (error) {
        return handleApiError(error);
    }
}
