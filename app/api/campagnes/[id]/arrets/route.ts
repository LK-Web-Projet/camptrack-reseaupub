import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// GET /api/campagnes/[id]/arrets — liste tous les arrêts de tous les rapports journaliers d'une
// campagne (toutes dates confondues), pour le sélecteur d'arrêt de la page dédiée vidéos : l'utilisateur
// y choisit un arrêt existant sans naviguer dans le rapport journalier dont il provient.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.rapports_journaliers.lecture);
    if (!authCheck.ok) return authCheck.response;

    const campagne = await prisma.campagne.findUnique({ where: { id_campagne: id } });
    if (!campagne) throw new AppError("Campagne non trouvée", 404);

    const arrets = await prisma.rapport_journalier_arrets.findMany({
      where: { rapports_journaliers: { id_campagne: id } },
      select: {
        id_arret: true,
        lieu_nom: true,
        id_lieu: true,
        lieu: { select: { nom: true, ville: true } },
        rapports_journaliers: { select: { date_rapport: true } },
      },
      orderBy: { rapports_journaliers: { date_rapport: "desc" } },
    });

    return NextResponse.json({ arrets });
  } catch (error) {
    return handleApiError(error);
  }
}
