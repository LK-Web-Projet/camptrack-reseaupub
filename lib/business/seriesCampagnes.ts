import type { Prisma, PrismaClient } from "@prisma/client";

/**
 * Séries de campagnes : une campagne d'origine (id_campagne_parent null) et tous ses renouvellements,
 * y compris les renouvellements de renouvellements. Utilisé par l'écran Désinstallation pour regrouper
 * une campagne et ses renouvellements (décision du 2026-12-07).
 */

export interface NoeudCampagne {
  id_campagne: string;
  id_campagne_parent: string | null;
  nom_campagne: string;
  date_debut: Date;
}

export interface InfoSerie {
  /** Campagne d'origine de la série. */
  id_origine: string;
  nom_origine: string;
  /** 0 = campagne d'origine, 1 = premier renouvellement… (ordre des dates de début dans la série). */
  rang: number;
}

/**
 * Calcule, pour chaque campagne connue, sa campagne d'origine et son rang dans la série.
 * `noeuds` doit contenir toute la série (origine comprise) pour que les rangs soient justes.
 * Une boucle dans les liens parent (donnée corrompue) est coupée : la campagne où elle est détectée
 * sert d'origine.
 */
export function calculerSeries(noeuds: NoeudCampagne[]): Map<string, InfoSerie> {
  const parId = new Map(noeuds.map((n) => [n.id_campagne, n]));

  const origineDe = (id: string): string => {
    let courant = id;
    const vus = new Set<string>([courant]);
    for (;;) {
      const parent = parId.get(courant)?.id_campagne_parent;
      if (!parent || vus.has(parent) || !parId.has(parent)) return courant;
      courant = parent;
      vus.add(courant);
    }
  };

  const membres = new Map<string, NoeudCampagne[]>();
  for (const n of noeuds) {
    const origine = origineDe(n.id_campagne);
    if (!membres.has(origine)) membres.set(origine, []);
    membres.get(origine)!.push(n);
  }

  const resultat = new Map<string, InfoSerie>();
  for (const [id_origine, liste] of membres) {
    const origine = parId.get(id_origine)!;
    // L'origine reste en tête même si une date de début a été mal saisie.
    const renouvellements = liste
      .filter((n) => n.id_campagne !== id_origine)
      .sort((a, b) => a.date_debut.getTime() - b.date_debut.getTime() || a.id_campagne.localeCompare(b.id_campagne));
    [origine, ...renouvellements].forEach((n, rang) => {
      resultat.set(n.id_campagne, { id_origine, nom_origine: origine.nom_campagne, rang });
    });
  }
  return resultat;
}

type ClientLecture = PrismaClient | Prisma.TransactionClient;

const SELECT_NOEUD = { id_campagne: true, id_campagne_parent: true, nom_campagne: true, date_debut: true } as const;

/**
 * Charge les séries complètes des campagnes données (remontée jusqu'aux origines, puis descente vers
 * tous les renouvellements) et calcule origine + rang de chaque campagne.
 */
export async function chargerSeries(client: ClientLecture, ids: string[]): Promise<Map<string, InfoSerie>> {
  const connus = new Map<string, NoeudCampagne>();

  // 1. Remonter, niveau par niveau, jusqu'aux campagnes d'origine
  let aCharger = [...new Set(ids)];
  while (aCharger.length > 0) {
    const lus = await client.campagne.findMany({ where: { id_campagne: { in: aCharger } }, select: SELECT_NOEUD });
    for (const c of lus) connus.set(c.id_campagne, c);
    aCharger = [...new Set(lus.map((c) => c.id_campagne_parent).filter((p): p is string => !!p && !connus.has(p)))];
  }

  // 2. Redescendre depuis les origines pour avoir tous les renouvellements (rangs justes)
  const origines = [...connus.values()].filter((c) => !c.id_campagne_parent || !connus.has(c.id_campagne_parent));
  let niveau = origines.map((c) => c.id_campagne);
  while (niveau.length > 0) {
    const enfants = await client.campagne.findMany({
      where: { id_campagne_parent: { in: niveau }, id_campagne: { notIn: [...connus.keys()] } },
      select: SELECT_NOEUD,
    });
    for (const c of enfants) connus.set(c.id_campagne, c);
    niveau = enfants.map((c) => c.id_campagne);
  }

  return calculerSeries([...connus.values()]);
}
