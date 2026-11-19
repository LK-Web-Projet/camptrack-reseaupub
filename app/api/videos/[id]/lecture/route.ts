import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { getPresignedReadUrl } from "@/lib/storage";
import { getVideoLectureUrl } from "@/lib/business/videoLecture";
import { estRestreintASesCampagnes, peutVoirCampagne } from "@/lib/rbac/perimetreCampagnes";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const version = searchParams.get("version");

    const auth = await requireAuth(request);
    if (!auth.ok || !auth.user) {
      return auth.response ?? NextResponse.json({ error: "Non authentifié" }, { status: 401 });
    }

    const isAdmin = auth.user.type_user === "ADMIN";
    if (version === "originale" && !isAdmin) {
      return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    }

    const video = await prisma.video.findUnique({
      where: { id_video: id },
      include: {
        analyses: {
          orderBy: { created_at: "desc" },
          select: {
            id_analyse: true,
            statut: true,
            cle_video_annotee: true,
            created_at: true,
          },
        },
      },
    });

    if (!video) {
      return NextResponse.json({ error: "Vidéo non trouvée" }, { status: 404 });
    }
    // Superviseur (rôle restreint) : seulement les vidéos de ses campagnes
    if (estRestreintASesCampagnes(auth.user) && !(video.id_campagne && (await peutVoirCampagne(auth.user, video.id_campagne)))) {
      return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    }

    const derniereAnalyseTerminee = [...video.analyses]
      .filter((a) => a.statut === "TERMINEE" && !!a.cle_video_annotee)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];

    if (version === "originale") {
      if (!isAdmin) {
        return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
      }
      const originalUrl = video.url_cloudinary ?? (video.cle_stockage ? await getPresignedReadUrl(video.cle_stockage) : null);
      return NextResponse.json({
        url: originalUrl,
        type: "originale",
      });
    }

    if (derniereAnalyseTerminee?.cle_video_annotee) {
      const url = await getPresignedReadUrl(derniereAnalyseTerminee.cle_video_annotee);
      return NextResponse.json({ url, type: "annotee" });
    }

    if (isAdmin) {
      const originalUrl = video.url_cloudinary ?? (video.cle_stockage ? await getPresignedReadUrl(video.cle_stockage) : null);
      return NextResponse.json({
        url: originalUrl,
        type: "originale",
      });
    }

    return NextResponse.json({
      url: null,
      type: null,
      message: "Vidéo disponible après analyse",
    }, { status: 200 });
  } catch (error) {
    console.error("Erreur lecture vidéo:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
