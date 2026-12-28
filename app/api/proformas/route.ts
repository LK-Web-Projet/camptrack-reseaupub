import { NextRequest, NextResponse } from "next/server";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { listProformasDisponibles } from "@/lib/integrations/proformaClient";
import { marquerPropositionsExistantes } from "@/lib/business/propositionsProforma";
import { prisma } from "@/lib/prisma";

// GET /api/proformas - Liste des proformas validées (proxy vers l'app proforma)
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;

    const data = await listProformasDisponibles();
    // Campagnes proposées par Proforma déjà créées (ou à planifier) dans CampTrack : marquées.
    return NextResponse.json(await marquerPropositionsExistantes(prisma, data));
  } catch (error) {
    return handleApiError(error);
  }
}
