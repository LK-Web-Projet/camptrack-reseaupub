import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError } from "@/lib/utils/errorHandler";
import { listerRegroupements } from "@/lib/business/regroupementPrestataire";

// GET /api/prestataires/[id]/regroupements - Campagnes où la prestation peut (ou non) rejoindre la supervision
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requirePermission(request, "paiements.ecriture");
    if (!authCheck.ok) return authCheck.response;
    const { id } = await params;
    return NextResponse.json(await listerRegroupements(prisma, id));
  } catch (error) {
    return handleApiError(error);
  }
}
