import { prisma } from "@/lib/prisma";
import { toTitleCase, reformaterItineraireLibre } from "@/lib/utils/itineraireFormat";

// Met en Casse de Titre les Lieu.nom/ville et rapport_journalier_arrets.lieu_nom existants, et
// reformate les anciens itinéraires texte libre (rapports_journaliers.itineraire) au nouveau format
// "📍 ... → ... 🚩". Idempotent par construction (ne retouche que ce qui n'est pas déjà au bon format) —
// appelé une fois par démarrage du serveur via instrumentation.ts, après backfillLieuxDepuisArrets (pour
// normaliser aussi les lieux qu'il vient de créer) et avant backfillVideoCampagneLieu.
export async function normaliserCasseLieuxEtItineraires(): Promise<void> {
  try {
    const lieux = await prisma.lieu.findMany({
      select: { id_lieu: true, nom: true, ville: true },
    });

    let lieuxNormalises = 0;
    for (const lieu of lieux) {
      const nom = toTitleCase(lieu.nom);
      const ville = toTitleCase(lieu.ville);
      if (nom === lieu.nom && ville === lieu.ville) continue;
      await prisma.lieu.update({
        where: { id_lieu: lieu.id_lieu },
        data: { nom, ville },
      });
      lieuxNormalises++;
    }
    if (lieuxNormalises > 0) {
      console.log(`[normaliserCasseLieuxEtItineraires] ${lieuxNormalises} lieu(x) normalisé(s) en Casse de Titre.`);
    }

    const arrets = await prisma.rapport_journalier_arrets.findMany({
      select: { id_arret: true, lieu_nom: true },
    });

    let arretsNormalises = 0;
    for (const arret of arrets) {
      const lieuNom = toTitleCase(arret.lieu_nom);
      if (lieuNom === arret.lieu_nom) continue;
      await prisma.rapport_journalier_arrets.update({
        where: { id_arret: arret.id_arret },
        data: { lieu_nom: lieuNom },
      });
      arretsNormalises++;
    }
    if (arretsNormalises > 0) {
      console.log(`[normaliserCasseLieuxEtItineraires] ${arretsNormalises} arrêt(s) normalisé(s) en Casse de Titre.`);
    }

    const rapports = await prisma.rapports_journaliers.findMany({
      where: { itineraire: { not: null } },
      select: { id_rapport_journalier: true, itineraire: true },
    });

    let itinerairesReformates = 0;
    for (const rapport of rapports) {
      if (!rapport.itineraire) continue;
      const nouvelItineraire = reformaterItineraireLibre(rapport.itineraire);
      if (!nouvelItineraire) continue;
      await prisma.rapports_journaliers.update({
        where: { id_rapport_journalier: rapport.id_rapport_journalier },
        data: { itineraire: nouvelItineraire },
      });
      itinerairesReformates++;
    }
    if (itinerairesReformates > 0) {
      console.log(`[normaliserCasseLieuxEtItineraires] ${itinerairesReformates} itinéraire(s) reformaté(s).`);
    }
  } catch (error) {
    // Best-effort : ce backfill ne doit jamais empêcher le serveur de démarrer.
    console.error("[normaliserCasseLieuxEtItineraires] échec (non bloquant) :", error);
  }
}
