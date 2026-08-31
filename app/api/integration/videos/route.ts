import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyIntegrationKey } from "@/lib/integrationAuth";
import { StatutAnalyseVideo } from "@prisma/client";

const STATUTS_VALIDES = ["EN_ATTENTE", "EN_COURS", "TERMINEE", "ECHEC"] as const;

// GET /api/integration/videos?statut=EN_ATTENTE — pour le service IA externe : découvre les vidéos
// à analyser (pas d'appel sortant CampTrack -> service IA, le service IA vient interroger cette liste).
export async function GET(request: NextRequest) {
  const authError = verifyIntegrationKey(request, "CAMPTRACK_VIDEO_INTEGRATION_API_KEY");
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
        contexte: true,
        nom_fichier: true,
        date_capture: true,
        created_at: true,
        rapport_journalier: {
          select: {
            id_campagne: true,
            date_rapport: true,
            campagnes: { select: { nom_campagne: true, service: { select: { nom: true } } } },
          },
        },
        arret: { select: { lieu_nom: true } },
      },
      orderBy: { created_at: "asc" },
    });

    return NextResponse.json({
      data: videos.map((v) => ({
        id: v.id_video,
        url: v.url_cloudinary,
        contexte: v.contexte,
        nom_fichier: v.nom_fichier,
        date_capture: v.date_capture,
        created_at: v.created_at,
        campagne_nom: v.rapport_journalier.campagnes.nom_campagne,
        service_nom: v.rapport_journalier.campagnes.service.nom,
        date_rapport: v.rapport_journalier.date_rapport,
        lieu_nom: v.arret?.lieu_nom ?? null,
      })),
    });
  } catch (error) {
    console.error("Erreur API intégration - liste vidéos:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
