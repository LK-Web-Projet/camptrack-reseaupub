import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCampagneEcriture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { apercuAnnulation } from "@/lib/business/annulationCampagne";

// GET /api/campagnes/[id]/annulation — ce que ferait l'annulation de la campagne (affectations,
// prestataires libérés, paiements annulés ou conservés, blocages), sans rien modifier. Sert à la
// fenêtre de confirmation avant de passer la campagne en « Annulée ».
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authCheck = await requireCampagneEcriture(request, id, ROLES.campagnes.modification);
    if (!authCheck.ok) return authCheck.response;

    return NextResponse.json(await apercuAnnulation(prisma, id));
  } catch (error) {
    return handleApiError(error);
  }
}
