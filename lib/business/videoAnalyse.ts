import type { PrismaClient, Video } from "@prisma/client";
import { AppError } from "@/lib/utils/errorHandler";
import { deleteObject } from "@/lib/storage";

const STATUTS_ANNULABLES = ["EN_ATTENTE", "EN_COURS"] as const;

/**
 * Annule une analyse encore EN_ATTENTE/EN_COURS côté CampTrack : fenêtre sûre tant que le worker IA
 * externe n'a pas encore poussé de résultat (voir POST /api/integration/videos/[id]/analyse, qui
 * ignore désormais tout résultat reçu pour une vidéo ANNULEE — voir ce fichier). Si le worker a déjà
 * commencé le traitement, il continue de son côté (pas de mécanisme d'interruption), mais son résultat
 * tardif n'écrasera plus ce statut.
 */
export async function annulerAnalyse(prisma: PrismaClient, id_video: string): Promise<Video> {
  const video = await prisma.video.findUnique({ where: { id_video } });
  if (!video) throw new AppError("Vidéo non trouvée", 404);
  if (!STATUTS_ANNULABLES.includes(video.statut_analyse as typeof STATUTS_ANNULABLES[number])) {
    throw new AppError("Cette analyse n'est plus annulable (déjà terminée, en échec ou annulée).", 409);
  }

  const [videoAnnulee] = await prisma.$transaction([
    prisma.video.update({ where: { id_video }, data: { statut_analyse: "ANNULEE" } }),
    prisma.analyseVideo.updateMany({
      where: { id_video, statut: { in: ["EN_ATTENTE", "EN_COURS"] } },
      data: { statut: "ANNULEE" },
    }),
  ]);
  return videoAnnulee;
}

/** Archive/désarchive manuellement une vidéo — réversible, sans effet sur statut_analyse. */
export async function archiverVideo(prisma: PrismaClient, id_video: string, archiver: boolean): Promise<Video> {
  const video = await prisma.video.findUnique({ where: { id_video } });
  if (!video) throw new AppError("Vidéo non trouvée", 404);

  return prisma.video.update({
    where: { id_video },
    data: { archivee: archiver, archivee_le: archiver ? new Date() : null },
  });
}

/**
 * Supprime définitivement une vidéo (et son historique d'analyses, en cascade côté base). Best-effort
 * sur le nettoyage des objets R2 : une vidéo doit rester supprimable même si le bucket est
 * temporairement indisponible (voir getVideoLectureUrl, même logique de tolérance).
 */
export async function supprimerVideo(prisma: PrismaClient, id_video: string): Promise<void> {
  const video = await prisma.video.findUnique({
    where: { id_video },
    include: { analyses: { select: { cle_video_annotee: true, cle_vignette: true, cle_detections: true } } },
  });
  if (!video) throw new AppError("Vidéo non trouvée", 404);

  const cles = [
    video.cle_stockage,
    ...video.analyses.flatMap((a) => [a.cle_video_annotee, a.cle_vignette, a.cle_detections]),
  ].filter((cle): cle is string => !!cle);

  await Promise.allSettled(
    cles.map((cle) =>
      deleteObject(cle).catch((error) =>
        console.error(`[VIDEO] Suppression de l'objet R2 ${cle} impossible (nettoyage best-effort) :`, error instanceof Error ? error.message : error)
      )
    )
  );

  await prisma.video.delete({ where: { id_video } });
}
