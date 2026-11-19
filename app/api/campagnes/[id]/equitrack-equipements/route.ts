import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { listAvailableEquipment } from "@/lib/integrations/equitrackClient";

// GET /api/campagnes/[id]/equitrack-equipements - Liste les équipements EquiTrack disponibles
// pour le service de cette campagne (proxy vers l'API d'intégration EquiTrack).
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.prestataires.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: id },
      select: { service: { select: { id_service: true, nom: true } } }
    });

    if (!campagne) {
      throw new AppError("Campagne non trouvée", 404);
    }
    if (!campagne.service?.id_service) {
      throw new AppError("Cette campagne n'a pas de service associé", 400);
    }

    const equipements = await listAvailableEquipment(campagne.service.id_service);

    return NextResponse.json({ data: equipements });
  } catch (error) {
    return handleApiError(error);
  }
}
