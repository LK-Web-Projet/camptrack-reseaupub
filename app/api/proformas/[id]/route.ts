import { NextRequest, NextResponse } from "next/server";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { getProforma } from "@/lib/integrations/proformaClient";

// GET /api/proformas/[id] - Détail d'une proforma (proxy vers l'app proforma)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const data = await getProforma(id);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
