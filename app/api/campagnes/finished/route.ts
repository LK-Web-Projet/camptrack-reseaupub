import { NextRequest, NextResponse } from "next/server";
import { getCampaignsForUninstallation } from "@/lib/business/uninstallation";
import { filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";

export async function GET(request: NextRequest) {
    try {
        const authCheck = await requireRoles(request, ROLES.desinstallation.lecture);
        if (!authCheck.ok) return authCheck.response;

        const campagnes = await getCampaignsForUninstallation(filtreCampagnesVisibles(authCheck.user));
        return NextResponse.json({ campagnes });
    } catch (error) {
        console.error("Erreur lors de la récupération des campagnes terminées:", error);
        return NextResponse.json(
            { message: "Erreur lors de la récupération des campagnes" },
            { status: 500 }
        );
    }
}
