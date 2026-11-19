import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { getVideoLectureUrl } from "@/lib/business/videoLecture";
import { estRestreintASesCampagnes, peutVoirCampagne } from "@/lib/rbac/perimetreCampagnes";

// GET /api/videos/[id] — détail d'une vidéo pour la page résultats : statut, métadonnées, et
// l'historique complet de ses analyses (une vidéo peut être analysée plusieurs fois, voir
// CAMPRACK_ANALYSE_VIDEO.md §2.2) avec, pour chacune, ses comptages normalisés (ComptageVideo).
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const video = await prisma.video.findUnique({
      where: { id_video: id },
      include: {
        campagne: { select: { id_campagne: true, nom_campagne: true } },
        lieu: { select: { id_lieu: true, nom: true, ville: true } },
        arret: { select: { id_arret: true, lieu_nom: true } },
        analyses: {
          orderBy: { created_at: "desc" },
          include: { comptages: { orderBy: { periode_debut: "asc" } } },
        },
      },
    });
    if (!video) throw new AppError("Vidéo non trouvée", 404);
    // Superviseur (rôle restreint) : seulement les vidéos de ses campagnes
    if (estRestreintASesCampagnes(authCheck.user) && !(video.id_campagne && (await peutVoirCampagne(authCheck.user, video.id_campagne)))) {
      throw new AppError("Accès refusé - Cette vidéo ne fait pas partie de vos campagnes", 403);
    }

    const url_lecture = await getVideoLectureUrl(video);

    return NextResponse.json({ video: { ...video, url_lecture } });
  } catch (error) {
    return handleApiError(error);
  }
}
