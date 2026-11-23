import { NextRequest, NextResponse } from "next/server";
import { requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { origineRequete } from "@/lib/business/rapportCampagne";
import { construireRapportGlobal } from "@/lib/business/rapportCampagneGlobal";

export const dynamic = "force-dynamic";

/**
 * GET /api/rapports/campagne/[id]/global
 * Rapport client global d'une campagne d'origine (services sans véhicule) : la campagne et tous
 * ses renouvellements réunis. Même droit que le rapport client d'une période.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        const authCheck = await requireCampagneLecture(request, id, ROLES.statistiques.lecture);
        if (!authCheck.ok) return authCheck.response;

        const reportData = await construireRapportGlobal(id, origineRequete(request), authCheck.user);
        return NextResponse.json({ reportData });
    } catch (error) {
        return handleApiError(error);
    }
}
