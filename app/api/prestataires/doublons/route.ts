import { NextRequest, NextResponse } from "next/server";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { detecterDoublons } from "@/lib/business/doublonsPrestataires";

// GET /api/prestataires/doublons — fiches qui partagent le même téléphone dans la même famille de
// services (candidates à une fusion, à confirmer par un humain).
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.prestataires.fusion);
    if (!authCheck.ok) return authCheck.response;

    const groupes = await detecterDoublons();
    return NextResponse.json({
      groupes,
      total_groupes: groupes.length,
      total_fiches: groupes.reduce((n, g) => n + g.fiches.length, 0),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
