import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyIntegrationKeyAsync } from "@/lib/integrationAuth";
import { validateStrict } from "@/lib/validation/schemas";
import { analyseVideoResultSchema } from "@/lib/validation/videoSchemas";
import { objectExists } from "@/lib/storage";

interface StatistiqueInput {
  periode_debut: string;
  periode_fin: string;
  details: Prisma.InputJsonValue;
}

interface AnalyseResultInput {
  statut: "TERMINEE" | "ECHEC";
  modele?: string | null;
  version_modele?: string | null;
  date_debut?: string | null;
  date_fin?: string | null;
  resume?: Prisma.InputJsonValue | null;
  precision_estimee?: number | null;
  erreur?: string | null;
  cle_video_annotee?: string | null;
  statistiques: StatistiqueInput[];
}

// POST /api/integration/videos/[id]/analyse — le service IA externe pousse le résultat d'une analyse
// (comptage par catégorie, TERMINEE ou ECHEC). Crée l'historique AnalyseVideo(+StatistiqueVideo) et met
// à jour Video.statut_analyse en conséquence.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await verifyIntegrationKeyAsync(request, {
    requiredPermission: "videos.analyse",
    envVarName: "CAMPTRACK_VIDEO_INTEGRATION_API_KEY",
  });
  if (authError) return authError;

  const { id } = await params;

  try {
    const video = await prisma.video.findUnique({ where: { id_video: id } });
    if (!video) {
      return NextResponse.json({ error: "Vidéo non trouvée" }, { status: 404 });
    }

    // L'analyse a été annulée côté CampTrack (voir DELETE /api/videos/[id]/analyser) après que le
    // worker a déjà pris le job en charge : son résultat arrive quand même, mais ne doit pas ressusciter
    // un statut que l'utilisateur a explicitement annulé.
    if (video.statut_analyse === "ANNULEE") {
      return NextResponse.json({ message: "Analyse annulée côté CampTrack, résultat ignoré", ignore: true }, { status: 200 });
    }

    const body = await request.json();
    const v = validateStrict(analyseVideoResultSchema, body);
    if (!v.success) {
      return NextResponse.json({ error: v.error }, { status: 400 });
    }
    const { statut, modele, version_modele, date_debut, date_fin, resume, precision_estimee, erreur, cle_video_annotee, statistiques } = v.data as AnalyseResultInput;

    if (cle_video_annotee && !cle_video_annotee.startsWith(`analyses/${id}/`)) {
      return NextResponse.json({ error: "La clé de la vidéo annotée doit commencer par analyses/{id_video}/" }, { status: 400 });
    }

    const analyse = await prisma.$transaction(async (tx) => {
      // Complète en place l'analyse EN_ATTENTE/EN_COURS déjà créée par le clic "Analyser"
      // (POST /api/videos/[id]/analyser) plutôt que d'en créer une nouvelle — sinon cette dernière reste
      // orpheline, bloquée à EN_ATTENTE pour toujours, pendant qu'une analyse TERMINEE séparée apparaît.
      // Filet de sécurité : si aucune analyse en attente n'existe (ex. résultat poussé sans déclenchement
      // préalable via l'UI), on en crée une directement.
      const analyseEnAttente = await tx.analyseVideo.findFirst({
        where: { id_video: id, statut: { in: ["EN_ATTENTE", "EN_COURS"] } },
        orderBy: { created_at: "desc" },
      });

      const cleValide = cle_video_annotee && cle_video_annotee.startsWith(`analyses/${id}/`) ? cle_video_annotee : null;
      if (cle_video_annotee && !cleValide) {
        throw new Error("cle_video_annotee invalide");
      }

      const donnees = {
        statut,
        modele: modele || null,
        version_modele: version_modele || null,
        date_debut: date_debut ? new Date(date_debut) : null,
        date_fin: date_fin ? new Date(date_fin) : null,
        resume: resume ?? undefined,
        precision_estimee: precision_estimee ?? null,
        erreur: erreur || null,
        cle_video_annotee: cleValide,
      };

      const analyseFinale = analyseEnAttente
        ? await tx.analyseVideo.update({ where: { id_analyse: analyseEnAttente.id_analyse }, data: donnees })
        : await tx.analyseVideo.create({ data: { id_video: id, ...donnees } });

      if (cleValide && !(await objectExists(cleValide))) {
        console.warn(`[VIDEO] Analyse terminée mais la vidéo annotée n'existe pas encore dans R2: ${cleValide}`);
      }

      if (statistiques.length > 0) {
        await tx.statistiqueVideo.createMany({
          data: statistiques.map((s) => ({
            id_analyse: analyseFinale.id_analyse,
            periode_debut: new Date(s.periode_debut),
            periode_fin: new Date(s.periode_fin),
            details: s.details,
          })),
        });
      }

      await tx.video.update({
        where: { id_video: id },
        data: { statut_analyse: statut },
      });

      if (statut === "TERMINEE" && cleValide) {
        await tx.analyseVideo.update({
          where: { id_analyse: analyseFinale.id_analyse },
          data: { cle_video_annotee: cleValide },
        });
      }

      return analyseFinale;
    });

    return NextResponse.json({ data: analyse }, { status: 201 });
  } catch (error) {
    console.error("Erreur API intégration - résultat analyse vidéo:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
