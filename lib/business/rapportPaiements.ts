/**
 * Rapport d'état des paiements, toutes campagnes, pour une période donnée — même esprit que le
 * suivi tenu à la main (Excel) pour les paiements MoMo : une ligne par campagne, regroupée sous sa
 * campagne mère (les renouvellements "Jour N" / "Vague N" sont les campagnes filles, voir
 * lib/business/renewal.ts), avec sous-total par groupe et total général.
 *
 * Ce que l'app sait dire, fiablement :
 * - nb de prestataires assignés à CETTE campagne (affectation = celui qui a travaillé sur cette
 *   période, décision validée avec l'utilisateur le 2026-11-30 : pas de pointage journalier séparé,
 *   l'assignation EST la preuve de travail) ;
 * - combien sont payés (tous leurs paiements non annulés sont au statut PAYE) ;
 * - montant réellement versé aux prestataires DANS LA PÉRIODE demandée (date des transactions) ;
 * - le ou les paiements du superviseur de cette campagne : dû = période de travail qui croise la
 *   période demandée, payé = réglé avec une date de paiement dans la période ;
 * - le badge (Payé / Partiel / En attente) reflète la situation réelle à ce jour.
 * Les campagnes annulées sont exclues.
 *
 * Ce que l'app ne sait PAS dire (hors-scope de ce module) : un décompte jour par jour à l'intérieur
 * d'une même campagne (pas de table de présence) — c'est pour ça que le regroupement se fait au
 * niveau de la campagne (mère + filles), pas en dessous.
 */

import type { PrismaClient, StatutPaiement } from "@prisma/client";

export type StatutLigneRapport = "PAYE" | "PARTIEL" | "EN_ATTENTE";

export interface AffectationRapportData {
  /** Statut de l'affectation elle-même — une affectation ANNULE ne compte pas comme "a travaillé". */
  status: string | null;
  paiements: { statut: StatutPaiement }[];
}

export interface PaiementSuperviseurRapportData {
  montant_total: number;
  statut: StatutPaiement;
  /** Sa période de travail croise la période du rapport → compte dans "À payer sup.". Absent = oui. */
  dans_periode?: boolean;
  /** Réglé (PAYE) avec une date de paiement dans la période du rapport → compte dans "Payé sup.". Absent = oui. */
  paye_dans_periode?: boolean;
}

export interface CampagneRapportData {
  id_campagne: string;
  nom_campagne: string;
  id_campagne_parent: string | null;
  date_debut: Date;
  superviseur: { id_user: string; nom: string; prenom: string } | null;
  affectations: AffectationRapportData[];
  /** Somme des transactions de cette campagne DÉJÀ restreinte à la période (filtrage fait en requête). */
  montant_paye_prestataires: number;
  paiements_superviseur: PaiementSuperviseurRapportData[];
}

export interface LigneRapportPaiement {
  id_campagne: string;
  /** Nom complet de CETTE campagne (inclut "(Jour N)" / "(Vague N)" pour une fille) — la colonne "Motif". */
  nom_campagne: string;
  est_racine: boolean;
  nb_prestataires: number;
  nb_payes: number;
  nb_restants: number;
  superviseur: { id_user: string; nom: string; prenom: string } | null;
  montant_a_payer_superviseur: number;
  montant_paye_superviseur: number;
  montant_paye_prestataires: number;
  total: number;
  statut: StatutLigneRapport;
}

export interface SousTotal {
  nb_prestataires: number;
  nb_payes: number;
  nb_restants: number;
  montant_a_payer_superviseur: number;
  montant_paye_superviseur: number;
  montant_paye_prestataires: number;
  total: number;
}

export interface GroupeRapportPaiement {
  id_campagne_racine: string;
  nom_campagne: string;
  lignes: LigneRapportPaiement[];
  sous_total: SousTotal;
}

export interface RapportPaiements {
  periode: { debut: string; fin: string };
  groupes: GroupeRapportPaiement[];
  total_general: SousTotal;
}

const SOUS_TOTAL_VIDE: SousTotal = {
  nb_prestataires: 0,
  nb_payes: 0,
  nb_restants: 0,
  montant_a_payer_superviseur: 0,
  montant_paye_superviseur: 0,
  montant_paye_prestataires: 0,
  total: 0,
};

function additionner(a: SousTotal, b: Omit<SousTotal, "total">): SousTotal {
  return {
    nb_prestataires: a.nb_prestataires + b.nb_prestataires,
    nb_payes: a.nb_payes + b.nb_payes,
    nb_restants: a.nb_restants + b.nb_restants,
    montant_a_payer_superviseur: a.montant_a_payer_superviseur + b.montant_a_payer_superviseur,
    montant_paye_superviseur: a.montant_paye_superviseur + b.montant_paye_superviseur,
    montant_paye_prestataires: a.montant_paye_prestataires + b.montant_paye_prestataires,
    total: a.total + b.montant_paye_superviseur + b.montant_paye_prestataires,
  };
}

/** "Campagne X (Jour 2)" → "Campagne X" — même règle que lib/business/renewal.ts à la création du nom. */
export function nomRacine(nomCampagne: string): string {
  return nomCampagne.replace(/\s*\([^()]+\s\d+\)$/, "");
}

/**
 * Le badge reflète la situation réelle à ce jour (tous paiements confondus), pas seulement la
 * période : un superviseur réglé juste avant la période n'apparaît pas "Partiel".
 */
function statutLigne(params: {
  nbPrestataires: number;
  nbPayes: number;
  nbRestants: number;
  nbPaiementsSup: number;
  supRegle: boolean;
  montantPayeSup: number;
  montantPayePrestataires: number;
}): StatutLigneRapport {
  const { nbPrestataires, nbPayes, nbRestants, nbPaiementsSup, supRegle, montantPayeSup, montantPayePrestataires } = params;
  // Rien à payer du tout (ni prestataire actif, ni paiement superviseur) : pas "Payé" par défaut.
  if (nbPrestataires === 0 && nbPaiementsSup === 0) return "EN_ATTENTE";
  if (nbRestants === 0 && supRegle) return "PAYE";
  if (nbPayes > 0 || montantPayePrestataires > 0 || montantPayeSup > 0) return "PARTIEL";
  return "EN_ATTENTE";
}

/** Une campagne (ligne du rapport) à partir des données brutes chargées depuis Prisma. */
export function construireLigneRapport(c: CampagneRapportData): LigneRapportPaiement {
  const actives = c.affectations.filter((a) => a.status !== "ANNULE");
  const nbPrestataires = actives.length;
  // Payé = au moins un paiement non annulé, et tous les paiements non annulés sont PAYE.
  const nbPayes = actives.filter((a) => {
    const nonAnnules = a.paiements.filter((p) => p.statut !== "ANNULE");
    return nonAnnules.length > 0 && nonAnnules.every((p) => p.statut === "PAYE");
  }).length;
  const nbRestants = nbPrestataires - nbPayes;

  const supNonAnnules = c.paiements_superviseur.filter((p) => p.statut !== "ANNULE");
  const supRegle = supNonAnnules.every((p) => p.statut === "PAYE");
  const montantAPayerSuperviseur = supNonAnnules.reduce(
    (s, p) => (p.dans_periode !== false ? s + p.montant_total : s),
    0
  );
  const montantPayeSuperviseur = supNonAnnules.reduce(
    (s, p) => (p.statut === "PAYE" && p.paye_dans_periode !== false ? s + p.montant_total : s),
    0
  );

  const montantPayePrestataires = c.montant_paye_prestataires;
  const total = montantPayeSuperviseur + montantPayePrestataires;

  return {
    id_campagne: c.id_campagne,
    nom_campagne: c.nom_campagne,
    est_racine: c.id_campagne_parent === null,
    nb_prestataires: nbPrestataires,
    nb_payes: nbPayes,
    nb_restants: nbRestants,
    superviseur: c.superviseur,
    montant_a_payer_superviseur: montantAPayerSuperviseur,
    montant_paye_superviseur: montantPayeSuperviseur,
    montant_paye_prestataires: montantPayePrestataires,
    total,
    statut: statutLigne({
      nbPrestataires,
      nbPayes,
      nbRestants,
      nbPaiementsSup: supNonAnnules.length,
      supRegle,
      montantPayeSup: montantPayeSuperviseur,
      montantPayePrestataires,
    }),
  };
}

/**
 * Regroupe des campagnes (mères + filles, déjà filtrées sur la période) sous leur campagne racine,
 * triées par date de début, avec sous-total par groupe et total général.
 */
export function construireRapportPaiements(
  campagnes: CampagneRapportData[],
  periode: { debut: string; fin: string },
  /** Nom des campagnes racines qui n'ont elles-mêmes aucune ligne dans `campagnes` (hors période). */
  nomsRacinesHorsPeriode: Map<string, string> = new Map()
): RapportPaiements {
  const parRacine = new Map<string, CampagneRapportData[]>();
  for (const c of campagnes) {
    const racine = c.id_campagne_parent ?? c.id_campagne;
    const groupe = parRacine.get(racine);
    if (groupe) groupe.push(c);
    else parRacine.set(racine, [c]);
  }

  const groupes: GroupeRapportPaiement[] = [...parRacine.entries()]
    .map(([idRacine, membres]) => {
      const tries = [...membres].sort((a, b) => a.date_debut.getTime() - b.date_debut.getTime());
      const toutesLesLignes = tries.map(construireLigneRapport);
      const sousTotal = toutesLesLignes.reduce(
        (acc, l) => additionner(acc, l),
        SOUS_TOTAL_VIDE
      );
      const racine = tries.find((c) => c.id_campagne_parent === null);
      const nomGroupe = racine ? nomRacine(racine.nom_campagne) : nomsRacinesHorsPeriode.get(idRacine) ?? nomRacine(tries[0].nom_campagne);
      // La mère sans aucune activité propre (tout se passe dans ses renouvellements "Jour N") ne
      // s'affiche pas comme une ligne à zéro : le sous-total du groupe suffit à la représenter.
      const lignes =
        toutesLesLignes.length > 1
          ? toutesLesLignes.filter(
              (l) =>
                !(
                  l.est_racine &&
                  l.nb_prestataires === 0 &&
                  l.montant_a_payer_superviseur === 0 &&
                  l.montant_paye_prestataires === 0
                )
            )
          : toutesLesLignes;
      return {
        id_campagne_racine: idRacine,
        nom_campagne: nomGroupe,
        lignes,
        sous_total: sousTotal,
      };
    })
    .sort((a, b) => a.nom_campagne.localeCompare(b.nom_campagne, "fr"));

  const totalGeneral = groupes.reduce((acc, g) => additionner(acc, g.sous_total), SOUS_TOTAL_VIDE);

  return { periode, groupes, total_general: totalGeneral };
}

/**
 * Charge les campagnes actives sur la période (mères ET filles, même si la mère est hors période :
 * il faut son nom pour l'en-tête du groupe) avec tout ce qu'il faut pour construireRapportPaiements.
 * Les transactions et les versements au superviseur ne sont comptés que s'ils tombent dans la période.
 */
export async function chargerDonneesRapportPaiements(
  prisma: PrismaClient,
  periodeDebut: Date,
  periodeFin: Date
): Promise<{ campagnes: CampagneRapportData[]; nomsRacinesHorsPeriode: Map<string, string> }> {
  const enPeriode = await prisma.campagne.findMany({
    where: {
      date_debut: { lte: periodeFin },
      date_fin: { gte: periodeDebut },
      status: { not: "ANNULEE" },
    },
    select: {
      id_campagne: true,
      nom_campagne: true,
      id_campagne_parent: true,
      date_debut: true,
      superviseur: { select: { id_user: true, nom: true, prenom: true } },
      affectations: {
        select: {
          status: true,
          paiement: { select: { statut: true, transactions: { where: { date_transaction: { gte: periodeDebut, lte: periodeFin } }, select: { montant: true } } } },
        },
      },
      paiements_superviseur: {
        select: { montant_total: true, statut: true, date_debut: true, date_fin: true, date_paiement: true, updated_at: true },
      },
    },
    orderBy: { date_debut: "asc" },
  });

  const campagnes: CampagneRapportData[] = enPeriode.map((c) => ({
    id_campagne: c.id_campagne,
    nom_campagne: c.nom_campagne,
    id_campagne_parent: c.id_campagne_parent,
    date_debut: c.date_debut,
    superviseur: c.superviseur,
    affectations: c.affectations.map((a) => ({
      status: a.status,
      paiements: a.paiement.map((p) => ({ statut: p.statut })),
    })),
    montant_paye_prestataires: c.affectations.reduce(
      (s, a) => s + a.paiement.reduce((s2, p) => s2 + p.transactions.reduce((s3, t) => s3 + t.montant, 0), 0),
      0
    ),
    paiements_superviseur: c.paiements_superviseur.map((p) => {
      // Un paiement réglé sans date_paiement (historique) : on se rabat sur sa dernière mise à jour.
      const dateReglement = p.date_paiement ?? p.updated_at;
      return {
        montant_total: p.montant_total,
        statut: p.statut,
        dans_periode: p.date_debut <= periodeFin && p.date_fin >= periodeDebut,
        paye_dans_periode: dateReglement >= periodeDebut && dateReglement <= periodeFin,
      };
    }),
  }));

  // La mère d'une fille en période peut être hors période (renouvellement bien après son début) :
  // son nom sert d'en-tête de groupe, sans devenir une ligne du rapport.
  const idsRacinesManquantes = [
    ...new Set(
      campagnes
        .filter((c) => c.id_campagne_parent && !campagnes.some((x) => x.id_campagne === c.id_campagne_parent))
        .map((c) => c.id_campagne_parent!)
    ),
  ];
  const racinesManquantes = idsRacinesManquantes.length
    ? await prisma.campagne.findMany({
        where: { id_campagne: { in: idsRacinesManquantes } },
        select: { id_campagne: true, nom_campagne: true },
      })
    : [];

  const nomsRacinesHorsPeriode = new Map(racinesManquantes.map((r) => [r.id_campagne, r.nom_campagne]));

  return { campagnes, nomsRacinesHorsPeriode };
}
