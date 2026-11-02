import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyIntegrationKeyAsync } from "@/lib/integrationAuth";
import { StatutAnalyseVideo } from "@prisma/client";
import { getVideoLectureUrl } from "@/lib/business/videoLecture";

const STATUTS_VALIDES = ["EN_ATTENTE", "EN_COURS", "TERMINEE", "ECHEC"] as const;

// GET /api/integration/videos?statut=EN_ATTENTE — pour le service IA externe : découvre les vidéos
// à analyser (pas d'appel sortant CampTrack -> service IA, le service IA vient interroger cette liste).
// S'appuie sur les champs dénormalisés de Video (id_campagne/id_lieu) plutôt que sur
// rapport_journalier, devenu optionnel depuis la page dédiée vidéos (upload indépendant du rapport).
export async function GET(request: NextRequest) {
  const authError = await verifyIntegrationKeyAsync(request, {
    requiredPermission: "videos.lecture",
    envVarName: "CAMPTRACK_VIDEO_INTEGRATION_API_KEY",
  });
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const statutParam = searchParams.get("statut") ?? "EN_ATTENTE";
  if (!STATUTS_VALIDES.includes(statutParam as typeof STATUTS_VALIDES[number])) {
    return NextResponse.json({ error: `Statut invalide. Statuts valides: ${STATUTS_VALIDES.join(", ")}` }, { status: 400 });
  }

  try {
    const videos = await prisma.video.findMany({
      where: { statut_analyse: statutParam as StatutAnalyseVideo },
      select: {
        id_video: true,
        url_cloudinary: true,
        cle_stockage: true,
        contexte: true,
        nom_fichier: true,
        date_capture: true,
        created_at: true,
        campagne: { select: { nom_campagne: true, service: { select: { nom: true } } } },
        rapport_journalier: { select: { date_rapport: true } },
        arret: { select: { lieu_nom: true } },
        lieu: { select: { nom: true } },
      },
      orderBy: { created_at: "asc" },
    });

    const data = await Promise.all(
      videos.map(async (v) => ({
        id: v.id_video,
        url: await getVideoLectureUrl(v),
        contexte: v.contexte,
        nom_fichier: v.nom_fichier,
        date_capture: v.date_capture,
        created_at: v.created_at,
        campagne_nom: v.campagne?.nom_campagne ?? null,
        service_nom: v.campagne?.service.nom ?? null,
        date_rapport: v.rapport_journalier?.date_rapport ?? null,
        lieu_nom: v.arret?.lieu_nom ?? v.lieu?.nom ?? null,
      }))
    );

    return NextResponse.json({ data });
  } catch (error) {
    console.error("Erreur API intégration - liste vidéos:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
