import { prisma } from "@/lib/prisma";

// Relie tous les arrêts de rapports journaliers à la table Lieu : crée un Lieu (type "CARREFOUR",
// ville "Cotonou") pour chaque nom d'arrêt distinct qui n'a pas encore de Lieu correspondant, puis
// relie chaque arrêt existant à son Lieu. Idempotent par construction (chaque étape ne traite que ce
// qui n'est pas déjà fait) — appelé une fois par démarrage du serveur via instrumentation.ts ; après le
// premier démarrage qui fait le vrai travail, les démarrages suivants ne trouvent plus rien à faire.
export async function backfillLieuxDepuisArrets(): Promise<void> {
  try {
    const arretsSansLieu = await prisma.rapport_journalier_arrets.findMany({
      where: { id_lieu: null },
      select: { id_arret: true, lieu_nom: true },
    });

    if (arretsSansLieu.length === 0) return;

    const nomsDistincts = Array.from(
      new Set(arretsSansLieu.map((a) => a.lieu_nom.trim()).filter(Boolean))
    );
    if (nomsDistincts.length === 0) return;

    const lieuxExistants = await prisma.lieu.findMany({
      select: { id_lieu: true, nom: true },
    });
    const lieuIdParNomNormalise = new Map(
      lieuxExistants.map((l) => [l.nom.trim().toLowerCase(), l.id_lieu])
    );

    const nomsManquants = nomsDistincts.filter(
      (nom) => !lieuIdParNomNormalise.has(nom.toLowerCase())
    );

    if (nomsManquants.length > 0) {
      await prisma.lieu.createMany({
        data: nomsManquants.map((nom) => ({ nom, ville: "Cotonou", type: "CARREFOUR" })),
      });
      const nouveauxLieux = await prisma.lieu.findMany({
        where: { nom: { in: nomsManquants } },
        select: { id_lieu: true, nom: true },
      });
      for (const l of nouveauxLieux) {
        lieuIdParNomNormalise.set(l.nom.trim().toLowerCase(), l.id_lieu);
      }
      console.log(`[backfillLieuxDepuisArrets] ${nomsManquants.length} lieu(x) créé(s) depuis les arrêts existants.`);
    }

    let relies = 0;
    for (const arret of arretsSansLieu) {
      const idLieu = lieuIdParNomNormalise.get(arret.lieu_nom.trim().toLowerCase());
      if (!idLieu) continue;
      await prisma.rapport_journalier_arrets.update({
        where: { id_arret: arret.id_arret },
        data: { id_lieu: idLieu },
      });
      relies++;
    }

    if (relies > 0) {
      console.log(`[backfillLieuxDepuisArrets] ${relies} arrêt(s) relié(s) à leur lieu.`);
    }
  } catch (error) {
    // Best-effort : ce backfill ne doit jamais empêcher le serveur de démarrer.
    console.error("[backfillLieuxDepuisArrets] échec (non bloquant) :", error);
  }
}
