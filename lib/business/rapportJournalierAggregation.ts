import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";

/**
 * Calcule le rapport global d'une campagne à déploiement journalier en agrégeant
 * tous ses RapportJournalier à la demande (rien n'est persisté — même principe que
 * le rapport tricycle existant dans /api/rapports/campagne/[id]).
 */
export async function buildRapportFinal(id_campagne: string) {
  const campagne = await prisma.campagne.findUnique({
    where: { id_campagne },
    include: {
      service: {
        include: {
          champs_rapport: { where: { actif: true }, orderBy: { ordre: "asc" } },
        },
      },
    },
  });

  if (!campagne) throw new AppError("Campagne non trouvée", 404);
  if (!["DEPLOIEMENT_JOURNALIER", "VISITE_PONCTUELLE"].includes(campagne.service.mode_rapport)) {
    throw new AppError(
      "Cette campagne n'utilise pas le mode de rapport journalier — voir /api/rapports/campagne/[id]",
      409
    );
  }

  const rapports = await prisma.rapports_journaliers.findMany({
    where: { id_campagne },
    include: {
      rapport_journalier_arrets: { orderBy: { ordre: "asc" } },
      users: { select: { nom: true, prenom: true } },
    },
    orderBy: [{ date_rapport: "asc" }, { created_at: "asc" }],
  });

  const joursDistincts = new Set(rapports.map((r) => isoJour(r.date_rapport)));
  const dureeTotaleHeures = rapports.reduce((sum, r) => sum + dureeHeures(r.heure_debut, r.heure_fin), 0);
  const totalArrets = rapports.reduce((sum, r) => sum + r.rapport_journalier_arrets.length, 0);
  const totalPhotos = rapports.reduce(
    (sum, r) => sum + r.rapport_journalier_arrets.reduce((s, a) => s + (Array.isArray(a.urls) ? (a.urls as unknown[]).length : 0), 0),
    0
  );
  const commentaires = rapports
    .filter((r) => r.commentaire && r.commentaire.trim().length > 0)
    .map((r) => ({
      date: isoJour(r.date_rapport),
      commentaire: r.commentaire as string,
      auteur: `${r.users.prenom} ${r.users.nom}`,
    }));

  const champs = campagne.service.champs_rapport.map((champ) => ({
    cle: champ.cle,
    label: champ.label,
    unite: champ.unite,
    type_champ: champ.type_champ,
    agregation: champ.agregation,
    valeur: agregerChamp(champ, rapports),
  }));

  return {
    campagne: {
      id_campagne: campagne.id_campagne,
      nom_campagne: campagne.nom_campagne,
      date_debut: campagne.date_debut,
      date_fin: campagne.date_fin,
    },
    service: { id_service: campagne.service.id_service, nom: campagne.service.nom },
    kpis: {
      totalJours: joursDistincts.size,
      totalRapports: rapports.length,
      dureeTotaleHeures: Math.round(dureeTotaleHeures * 100) / 100,
      totalArrets,
      totalPhotos,
    },
    commentaires,
    champs,
    rapports: rapports.map((r) => ({
      id_rapport_journalier: r.id_rapport_journalier,
      date_rapport: r.date_rapport,
      heure_debut: r.heure_debut,
      heure_fin: r.heure_fin,
      duree_heures: Math.round(dureeHeures(r.heure_debut, r.heure_fin) * 100) / 100,
      itineraire: r.itineraire,
      donnees: r.donnees,
      commentaire: r.commentaire,
      auteur: `${r.users.prenom} ${r.users.nom}`,
      arrets: r.rapport_journalier_arrets.map((a) => ({
        lieu_nom: a.lieu_nom,
        urls: Array.isArray(a.urls) ? (a.urls as string[]) : [],
      })),
    })),
  };
}

function isoJour(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function dureeHeures(debut: Date | null, fin: Date | null): number {
  if (!debut || !fin) return 0;
  const ms = fin.getTime() - debut.getTime();
  return ms > 0 ? ms / (1000 * 60 * 60) : 0;
}

interface ChampActif {
  cle: string;
  type_champ: string;
  agregation: string | null;
}

interface RapportAvecDonnees {
  date_rapport: Date;
  donnees: unknown;
}

interface ValeurBrute {
  date: string;
  valeur: unknown;
}

function collecterValeursBrutes(cle: string, rapports: RapportAvecDonnees[]): ValeurBrute[] {
  const out: ValeurBrute[] = [];
  for (const r of rapports) {
    const donnees = (r.donnees ?? {}) as Record<string, unknown>;
    if (donnees[cle] === undefined || donnees[cle] === null) continue;
    out.push({ date: isoJour(r.date_rapport), valeur: donnees[cle] });
  }
  return out;
}

// Agrégation en 2 étapes pour NOMBRE/BOOLEEN : total par jour d'abord, puis combinaison
// des totaux-par-jour selon le ModeAgregation choisi. Évite qu'une MOYENNE soit biaisée
// si plusieurs rapports existent le même jour (ex: deux équipes).
function totauxParJour(valeurs: ValeurBrute[], estBooleen: boolean): number[] {
  const parJour = new Map<string, number>();
  for (const { date, valeur } of valeurs) {
    const n = estBooleen ? (valeur ? 1 : 0) : Number(valeur);
    parJour.set(date, (parJour.get(date) ?? 0) + n);
  }
  return Array.from(parJour.values());
}

function agregerChamp(champ: ChampActif, rapports: RapportAvecDonnees[]): unknown {
  const brutes = collecterValeursBrutes(champ.cle, rapports);
  if (brutes.length === 0) return null;

  if (champ.type_champ === "LISTE_CHOIX") {
    const repartition: Record<string, number> = {};
    for (const { valeur } of brutes) {
      const cle = String(valeur);
      repartition[cle] = (repartition[cle] ?? 0) + 1;
    }
    return repartition;
  }

  if (champ.type_champ === "TEXTE") {
    return brutes; // liste chronologique { date, valeur } — pas de synthèse numérique pertinente
  }

  if (champ.type_champ === "HEURE") {
    // "HH:mm" : seule DERNIERE_VALEUR a un sens univoque, sinon liste chronologique
    return champ.agregation === "DERNIERE_VALEUR" ? brutes[brutes.length - 1].valeur : brutes;
  }

  // NOMBRE / BOOLEEN
  const totaux = totauxParJour(brutes, champ.type_champ === "BOOLEEN");
  switch (champ.agregation) {
    case "SOMME":
      return totaux.reduce((s, v) => s + v, 0);
    case "MOYENNE":
      return totaux.reduce((s, v) => s + v, 0) / totaux.length;
    case "MAX":
      return Math.max(...totaux);
    case "DERNIERE_VALEUR":
      return brutes[brutes.length - 1].valeur;
    default:
      return null; // pas d'agrégation configurée pour ce champ — exclu des totaux
  }
}
