import { prisma } from "@/lib/prisma";

// Rétro-remplit Video.id_campagne/id_lieu (dénormalisés pour les stats par campagne/lieu) sur les
// vidéos déjà existantes créées avant l'ajout de ces colonnes. Idempotent (ne traite que
// `id_campagne IS NULL`) — appelé une fois par démarrage via instrumentation.ts, comme
// backfillLieuxDepuisArrets. Les nouvelles vidéos sont déjà remplies directement par la route de
// création (voir app/api/campagnes/[id]/rapports-journaliers/[rapportId]/videos/route.ts).
export async function backfillVideoCampagneLieu(): Promise<void> {
  try {
    const videosSansCampagne = await prisma.video.findMany({
      where: { id_campagne: null },
      select: { id_video: true, id_rapport_journalier: true, id_arret: true },
    });
    if (videosSansCampagne.length === 0) return;

    let miseAJour = 0;
    for (const v of videosSansCampagne) {
      // Les vidéos indépendantes (page dédiée) ont toujours id_campagne rempli dès la création, donc ne
      // peuvent pas apparaître ici — garde défensive pour le typage (id_rapport_journalier optionnel).
      if (!v.id_rapport_journalier) continue;

      const rapport = await prisma.rapports_journaliers.findUnique({
        where: { id_rapport_journalier: v.id_rapport_journalier },
        select: { id_campagne: true },
      });
      if (!rapport) continue;

      let idLieu: string | null = null;
      if (v.id_arret) {
        const arret = await prisma.rapport_journalier_arrets.findUnique({
          where: { id_arret: v.id_arret },
          select: { id_lieu: true },
        });
        idLieu = arret?.id_lieu ?? null;
      }

      await prisma.video.update({
        where: { id_video: v.id_video },
        data: { id_campagne: rapport.id_campagne, id_lieu: idLieu },
      });
      miseAJour++;
    }

    if (miseAJour > 0) {
      console.log(`[backfillVideoCampagneLieu] ${miseAJour} vidéo(s) mise(s) à jour.`);
    }
  } catch (error) {
    // Best-effort : ce backfill ne doit jamais empêcher le serveur de démarrer.
    console.error("[backfillVideoCampagneLieu] échec (non bloquant) :", error);
  }
}
