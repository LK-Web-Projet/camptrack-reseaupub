import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { parsePagination } from "@/lib/utils/errorHandler";
import { getVideoLectureUrl } from "@/lib/business/videoLecture";
import { StatutAnalyseVideo, type Prisma } from "@prisma/client";
import { estRestreintASesCampagnes, filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes";

const STATUTS_ANALYSE_VALIDES = Object.values(StatutAnalyseVideo);

// GET /api/videos — galerie de la page dédiée vidéos. Filtres optionnels : id_campagne, id_lieu,
// statut_analyse. Toutes les vidéos, quel que soit leur circuit de création (ancien Cloudinary/rapport
// journalier ou nouveau R2/page dédiée) — la consolidation demandée se fait ici, une seule liste.
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const { page, limit, skip } = parsePagination(searchParams.get("page"), searchParams.get("limit"));
    const id_campagne = searchParams.get("id_campagne") || undefined;
    const id_lieu = searchParams.get("id_lieu") || undefined;
    // Par défaut, la galerie ne montre que les vidéos non archivées — ?archivee=true bascule sur
    // l'onglet "Archivées" de la page.
    const archivee = searchParams.get("archivee") === "true";
    const statutParam = searchParams.get("statut_analyse");
    if (statutParam && !STATUTS_ANALYSE_VALIDES.includes(statutParam as StatutAnalyseVideo)) {
      return NextResponse.json(
        { message: `statut_analyse invalide. Valeurs valides: ${STATUTS_ANALYSE_VALIDES.join(", ")}` },
        { status: 400 }
      );
    }

    const where: Prisma.VideoWhereInput = {
      statut_upload: "TERMINE", // une vidéo en cours d'envoi n'a pas sa place dans la galerie
      archivee,
      ...(id_campagne ? { id_campagne } : {}),
      ...(id_lieu ? { id_lieu } : {}),
      ...(statutParam ? { statut_analyse: statutParam as StatutAnalyseVideo } : {}),
      // Superviseur (rôle restreint) : vidéos de ses campagnes uniquement
      ...(estRestreintASesCampagnes(authCheck.user) ? { campagne: { is: filtreCampagnesVisibles(authCheck.user) } } : {}),
    };

    const [total, videos] = await Promise.all([
      prisma.video.count({ where }),
      prisma.video.findMany({
        where,
        select: {
          id_video: true,
          nom_fichier: true,
          contexte: true,
          statut_analyse: true,
          archivee: true,
          duree_secondes: true,
          taille_octets: true,
          date_capture: true,
          created_at: true,
          url_cloudinary: true,
          cle_stockage: true,
          campagne: { select: { id_campagne: true, nom_campagne: true } },
          lieu: { select: { id_lieu: true, nom: true, ville: true } },
          arret: { select: { id_arret: true, lieu_nom: true } },
        },
        orderBy: { created_at: "desc" },
        skip,
        take: limit,
      }),
    ]);

    const videosAvecLecture = await Promise.all(
      videos.map(async ({ url_cloudinary, cle_stockage, ...v }) => ({
        ...v,
        url_lecture: await getVideoLectureUrl({ url_cloudinary, cle_stockage }),
      }))
    );

    return NextResponse.json({
      videos: videosAvecLecture,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error("Erreur liste vidéos:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
