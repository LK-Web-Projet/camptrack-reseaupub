/**
 * Logique métier pour les paiements superviseur.
 *
 * Règle de calcul (validée par l'utilisateur le 2026-11-19) :
 *   montant_total = tarif_journalier × nb_jours
 *   nb_jours = tous les jours calendaires de la période, bornes incluses (week-ends compris) :
 *   tout jour de la campagne est un jour de travail possible.
 *
 * Depuis le 2026-11-24, le montant d'un paiement EN_ATTENTE est CUMULÉ jour par jour : seuls les jours
 * terminés sont dus (voir « Cumul jour par jour » en fin de fichier). La période reste la période prévue.
 *
 * Un paiement couvre une période [date_debut, date_fin] pour UN superviseur. Une campagne peut en
 * avoir plusieurs à la suite (changement de superviseur en cours de campagne).
 *
 * Règle de sûreté : un paiement PAYÉ ou PARTIEL n'est jamais modifié (montant, période). Quand la
 * période devrait changer, on ajoute un paiement complémentaire (jours en plus) ou une note de
 * trop-perçu à régulariser (jours en moins).
 *
 * Les jours sont comptés à l'heure du Bénin (UTC+1, sans heure d'été) : les dates de campagne sont
 * stockées à minuit local (ex. 2026-11-09T23:00Z = 10/11), et le serveur tourne en UTC.
 *
 * Paiements TIERS (depuis le 2026-12-17) : montant fixe saisi à la main (frais, prime…), période =
 * celle de la campagne. Ignorés par le cumul, le recalcul des dates, le changement / retrait de
 * superviseur et le report de tarif ; réglés pour leur montant, sans suite. Seule l'annulation de la
 * campagne les annule (s'ils sont encore en attente).
 */

import { Prisma, PrismaClient, PaiementSuperviseur, StatutPaiement, TypePaiementSuperviseur } from '@prisma/client';
import { AppError } from '@/lib/utils/errorHandler';
import { joursTravailles } from '@/lib/utils/dateHeureBenin';

// ── Jours (heure du Bénin) ─────────────────────────────────────────────────────────────────────
const MS_JOUR = 86_400_000;
const DECALAGE_BENIN = 3_600_000; // UTC+1

/** Numéro du jour (heure du Bénin) d'une date. */
export const numeroJour = (d: Date) => Math.floor((d.getTime() + DECALAGE_BENIN) / MS_JOUR);
/** Minuit (heure du Bénin) du jour donné. */
export const dateDuJour = (n: number) => new Date(n * MS_JOUR - DECALAGE_BENIN);
const fmt = (n: number) => dateDuJour(n).toLocaleDateString('fr-FR', { timeZone: 'Africa/Porto-Novo' });

/** Nombre de jours entre deux dates (inclusif aux deux bords, minimum 1). */
export function calculerNbJours(dateDebut: Date, dateFin: Date): number {
  return Math.max(1, numeroJour(dateFin) - numeroJour(dateDebut) + 1);
}

/**
 * Période de paiement (premier et dernier jour, à minuit heure du Bénin) d'une campagne datée à l'heure
 * près : chaque jour touché compte, une fin à 00:00 pile ne compte pas le jour suivant (voir
 * joursTravailles). Les paiements gardent ensuite cette période en jours, bornes incluses.
 */
export function periodeCampagne(debutCampagne: Date, finCampagne: Date): { debut: Date; fin: Date } {
  const { premier, dernier } = joursTravailles(new Date(debutCampagne), new Date(finCampagne));
  return { debut: dateDuJour(premier), fin: dateDuJour(dernier) };
}

const estRegle = (p: Pick<PaiementSuperviseur, 'statut'>) =>
  p.statut === StatutPaiement.PAYE || p.statut === StatutPaiement.PARTIEL;

/** Filtre Prisma : seulement les paiements à la journée (les TIERS ne suivent aucun automatisme). */
const JOURNALIER = { type: TypePaiementSuperviseur.JOURNALIER } as const;

/**
 * Tarif journalier appliqué à un superviseur (décision du 2026-12-21) : son tarif personnel s'il en a
 * un (0 compris), sinon le tarif journalier superviseur du service de la campagne.
 */
export function tarifJournalierEffectif(
  tarifUtilisateur: number | null | undefined,
  tarifService: number | null | undefined
): number {
  if (tarifUtilisateur !== null && tarifUtilisateur !== undefined) return tarifUtilisateur;
  return tarifService ?? 0;
}

/**
 * Total d'un paiement à la journée : jours × tarif, plus la prestation du superviseur qui participe aussi
 * à la campagne (moins ses pénalités de matériel, jamais sous 0). Voir prestationGroupee.
 */
export function montantSuperviseur(
  p: Pick<PaiementSuperviseur, 'nb_jours' | 'tarif_journalier'> & Partial<Pick<PaiementSuperviseur, 'montant_prestation' | 'sanction_montant'>>
): number {
  const prestation = Math.max(0, (p.montant_prestation ?? 0) - (p.sanction_montant ?? 0));
  return Math.round((p.nb_jours * p.tarif_journalier + prestation) * 100) / 100;
}

const ajouterNote = (description: string | null, note: string) => (description ? `${description} — ${note}` : note);

/** Note posée sur un paiement déjà réglé qui couvre plus de jours que ce qui a été fait. */
function noteTropPercu(p: PaiementSuperviseur, joursEnTrop: number) {
  const montant = Math.round(joursEnTrop * p.tarif_journalier);
  return `Trop-perçu à régulariser : ${joursEnTrop} j (${montant.toLocaleString('fr-FR')} F)`;
}

/**
 * Génère un PaiementSuperviseur pour une période donnée (première affectation, renouvellement,
 * reprise d'une période).
 */
export async function genererPaiementSuperviseur(
  prisma: PrismaClient,
  idCampagne: string,
  idSuperviseur: string,
  dateDebut: Date,
  dateFin: Date,
  tarifJournalier: number,
  description?: string
): Promise<PaiementSuperviseur> {
  const nbJours = calculerNbJours(dateDebut, dateFin);
  return prisma.paiementSuperviseur.create({
    data: {
      id_campagne: idCampagne,
      id_superviseur: idSuperviseur,
      tarif_journalier: tarifJournalier,
      nb_jours: nbJours,
      montant_total: tarifJournalier * nbJours,
      date_debut: dateDebut,
      date_fin: dateFin,
      statut: StatutPaiement.EN_ATTENTE,
      ...(description ? { description } : {}),
    },
  });
}

/** Paiement superviseur couvrant toute une campagne (dates de campagne à l'heure près). */
export async function genererPaiementSuperviseurCampagne(
  prisma: PrismaClient,
  idCampagne: string,
  idSuperviseur: string,
  debutCampagne: Date,
  finCampagne: Date,
  tarifJournalier: number,
  description?: string
): Promise<PaiementSuperviseur> {
  const periode = periodeCampagne(debutCampagne, finCampagne);
  return genererPaiementSuperviseur(prisma, idCampagne, idSuperviseur, periode.debut, periode.fin, tarifJournalier, description);
}

/** Paiement journalier en cours (non annulé, le plus récent) d'un superviseur sur une campagne. */
async function paiementActif(prisma: PrismaClient, idCampagne: string, idSuperviseur: string) {
  return prisma.paiementSuperviseur.findFirst({
    where: { id_campagne: idCampagne, id_superviseur: idSuperviseur, statut: { not: StatutPaiement.ANNULE }, ...JOURNALIER },
    orderBy: { created_at: 'desc' },
  });
}

/**
 * Raccourcit / annule le paiement d'un superviseur qui quitte la campagne le jour `jourDepart`
 * (il est payé jusqu'à la veille). Ne touche jamais un paiement réglé : note de trop-perçu à la place.
 */
async function arreterPaiement(
  prisma: PrismaClient,
  paiement: PaiementSuperviseur,
  jourDepart: number,
  motif: string
): Promise<PaiementSuperviseur> {
  const debut = numeroJour(paiement.date_debut);
  const fin = numeroJour(paiement.date_fin);
  const dernierJour = Math.min(fin, jourDepart - 1);
  if (dernierJour >= fin) return paiement; // il avait déjà fini sa période : rien à changer

  const joursRetires = fin - Math.max(dernierJour, debut - 1);
  if (estRegle(paiement)) {
    return prisma.paiementSuperviseur.update({
      where: { id_paiement_superviseur: paiement.id_paiement_superviseur },
      data: { description: ajouterNote(paiement.description, `${motif} — ${noteTropPercu(paiement, joursRetires)}`) },
    });
  }
  if (dernierJour < debut) {
    return prisma.paiementSuperviseur.update({
      where: { id_paiement_superviseur: paiement.id_paiement_superviseur },
      data: { statut: StatutPaiement.ANNULE, nb_jours: 0, montant_total: 0, description: `${motif} avant son premier jour` },
    });
  }
  const nbJours = dernierJour - debut + 1;
  return prisma.paiementSuperviseur.update({
    where: { id_paiement_superviseur: paiement.id_paiement_superviseur },
    data: {
      date_fin: dateDuJour(dernierJour),
      nb_jours: nbJours,
      montant_total: montantSuperviseur({ ...paiement, nb_jours: nbJours }),
      description: `${motif} : payé jusqu'au ${fmt(dernierJour)}`,
    },
  });
}

/**
 * Changement de superviseur :
 *  - avant ou le jour du début de la campagne → l'ancien n'a rien fait (paiement annulé), le nouveau
 *    est payé sur toute la période ;
 *  - en cours de campagne → l'ancien est payé jusqu'à la veille, le nouveau du jour du changement
 *    à la fin ;
 *  - après la fin → c'est une correction : le nouveau reprend la période de l'ancien. Refusé si
 *    cette période est déjà payée (à régulariser à la main).
 * Un paiement déjà réglé n'est jamais modifié (note de trop-perçu à la place).
 *
 * `tarifJournalier` : un seul tarif pour les deux, ou le tarif de chacun (tarif personnel du
 * superviseur, sinon celui du service : voir tarifJournalierEffectif). Le nouveau est toujours payé
 * à SON tarif, y compris quand il reprend la période de l'ancien après la fin de campagne.
 */
export async function reassignerSuperviseur(
  prisma: PrismaClient,
  idCampagne: string,
  ancienIdSuperviseur: string,
  nouvelIdSuperviseur: string,
  debutCampagne: Date,
  finCampagne: Date,
  tarifJournalier: number | { ancien: number; nouveau: number },
  dateReassignation: Date = new Date()
): Promise<{ ancien: PaiementSuperviseur | null; nouveau: PaiementSuperviseur }> {
  const tarifAncien = typeof tarifJournalier === 'number' ? tarifJournalier : tarifJournalier.ancien;
  const tarifNouveau = typeof tarifJournalier === 'number' ? tarifJournalier : tarifJournalier.nouveau;
  // Dates de campagne à l'heure près → premier et dernier jour travaillés
  const { debut: dateDebutCampagne, fin: dateFinCampagne } = periodeCampagne(debutCampagne, finCampagne);
  const ancienPaiement = await paiementActif(prisma, idCampagne, ancienIdSuperviseur);
  const jDebut = numeroJour(dateDebutCampagne);
  const jFin = numeroJour(dateFinCampagne);
  const jChangement = numeroJour(dateReassignation);
  const quand = fmt(jChangement);

  // Après la fin : correction du superviseur sur la période de l'ancien
  if (jChangement > jFin) {
    if (ancienPaiement && estRegle(ancienPaiement)) {
      throw new AppError(
        "Campagne terminée et superviseur déjà payé : changement impossible. Régularisez le paiement à la main avant de corriger le superviseur.",
        409
      );
    }
    const periodeDebut = ancienPaiement?.date_debut ?? dateDebutCampagne;
    const periodeFin = ancienPaiement?.date_fin ?? dateFinCampagne;
    const ancien = ancienPaiement
      ? await prisma.paiementSuperviseur.update({
          where: { id_paiement_superviseur: ancienPaiement.id_paiement_superviseur },
          data: { statut: StatutPaiement.ANNULE, description: `Superviseur corrigé le ${quand} (après la fin de campagne)` },
        })
      : null;
    const nouveau = await genererPaiementSuperviseur(
      prisma, idCampagne, nouvelIdSuperviseur, periodeDebut, periodeFin, tarifNouveau,
      `Reprise de la période après correction du superviseur le ${quand}`
    );
    return { ancien, nouveau };
  }

  // Avant ou le jour du début : le nouveau fait toute la campagne
  if (jChangement <= jDebut) {
    const ancien = ancienPaiement
      ? await arreterPaiement(prisma, ancienPaiement, jDebut, `Superviseur remplacé le ${quand}`)
      : null;
    const nouveau = await genererPaiementSuperviseur(prisma, idCampagne, nouvelIdSuperviseur, dateDebutCampagne, dateFinCampagne, tarifNouveau);
    return { ancien, nouveau };
  }

  // En cours : l'ancien jusqu'à la veille, le nouveau du jour du changement à la fin
  const ancien = ancienPaiement
    ? await arreterPaiement(prisma, ancienPaiement, jChangement, `Superviseur remplacé le ${quand}`)
    : await genererPaiementSuperviseur(
        prisma, idCampagne, ancienIdSuperviseur, dateDebutCampagne, dateDuJour(jChangement - 1), tarifAncien,
        `Superviseur remplacé le ${quand} : payé jusqu'au ${fmt(jChangement - 1)}`
      );
  const nouveau = await genererPaiementSuperviseur(prisma, idCampagne, nouvelIdSuperviseur, dateDuJour(jChangement), dateFinCampagne, tarifNouveau);
  return { ancien, nouveau };
}

/**
 * Retrait du superviseur (campagne sans superviseur) le jour `dateRetrait` : il est payé pour les
 * jours déjà faits (jusqu'à la veille). Avant le début : paiement annulé. Après la fin : inchangé.
 */
export async function retirerSuperviseur(
  prisma: PrismaClient,
  idCampagne: string,
  idSuperviseur: string,
  dateRetrait: Date = new Date()
): Promise<PaiementSuperviseur | null> {
  const paiement = await paiementActif(prisma, idCampagne, idSuperviseur);
  if (!paiement) return null;
  return arreterPaiement(prisma, paiement, numeroJour(dateRetrait), `Superviseur retiré le ${fmt(numeroJour(dateRetrait))}`);
}

/**
 * Annule le paiement actif d'un superviseur pour une campagne (sans tenir compte des jours faits).
 * Conservé pour compatibilité ; le retrait d'un superviseur passe par retirerSuperviseur.
 * Un paiement réglé n'est pas annulé.
 */
export async function annulerPaiementSuperviseur(
  prisma: PrismaClient,
  idCampagne: string,
  idSuperviseur: string
): Promise<PaiementSuperviseur | null> {
  const paiement = await paiementActif(prisma, idCampagne, idSuperviseur);
  if (!paiement || estRegle(paiement)) return paiement ?? null;
  return prisma.paiementSuperviseur.update({
    where: { id_paiement_superviseur: paiement.id_paiement_superviseur },
    data: { statut: StatutPaiement.ANNULE, description: 'Annulé suite à désaffectation du superviseur' },
  });
}

/**
 * Remet les paiements superviseur d'une campagne en accord avec ses dates et son statut, après une
 * modification de la campagne :
 *  - campagne annulée → paiements en attente annulés (les réglés reçoivent une note) ;
 *  - nouvelles dates → le premier paiement commence au nouveau début, le dernier finit à la nouvelle
 *    fin, chaque paiement est borné à la période, montants recalculés. Un paiement réglé n'est pas
 *    modifié : jours en plus → paiement complémentaire, jours en moins → note de trop-perçu.
 * Sans effet si la campagne n'a aucun paiement superviseur.
 */
export async function recalculerPaiementsSuperviseur(prisma: PrismaClient, idCampagne: string): Promise<void> {
  const campagne = await prisma.campagne.findUnique({
    where: { id_campagne: idCampagne },
    select: { date_debut: true, date_fin: true, status: true },
  });
  if (!campagne) return;

  const tous = await prisma.paiementSuperviseur.findMany({
    where: { id_campagne: idCampagne, statut: { not: StatutPaiement.ANNULE } },
    orderBy: [{ date_debut: 'asc' }, { created_at: 'asc' }],
  });
  if (tous.length === 0) return;

  // Campagne annulée : tous les paiements, tiers compris
  if (campagne.status === 'ANNULEE') {
    for (const p of tous) {
      await prisma.paiementSuperviseur.update({
        where: { id_paiement_superviseur: p.id_paiement_superviseur },
        data: estRegle(p)
          ? { description: ajouterNote(p.description, 'Campagne annulée : paiement déjà réglé, à régulariser') }
          : { statut: StatutPaiement.ANNULE, description: ajouterNote(p.description, 'Campagne annulée') },
      });
    }
    return;
  }

  // Nouvelles dates : seuls les paiements journaliers suivent la période (un tiers garde ses dates)
  const paiements = tous.filter((p) => p.type !== TypePaiementSuperviseur.TIERS);
  const { premier: jDebut, dernier: jFin } = joursTravailles(campagne.date_debut, campagne.date_fin);
  const dernierIndex = paiements.length - 1;

  for (const [i, p] of paiements.entries()) {
    const actuelDebut = numeroJour(p.date_debut);
    const actuelFin = numeroJour(p.date_fin);
    // Le premier suit le début de campagne, le dernier suit la fin ; tous restent dans la période
    const voulueDebut = Math.max(i === 0 ? jDebut : actuelDebut, jDebut);
    const voulueFin = Math.min(i === dernierIndex ? jFin : actuelFin, jFin);
    if (voulueDebut === actuelDebut && voulueFin === actuelFin) continue;

    if (estRegle(p)) {
      // Jours ajoutés hors de la période payée → paiement complémentaire
      const complements: [number, number][] = [];
      if (voulueDebut < actuelDebut) complements.push([voulueDebut, actuelDebut - 1]);
      if (voulueFin > actuelFin) complements.push([actuelFin + 1, voulueFin]);
      for (const [a, b] of complements) {
        await genererPaiementSuperviseur(
          prisma, idCampagne, p.id_superviseur, dateDuJour(a), dateDuJour(b), p.tarif_journalier,
          'Complément : dates de la campagne prolongées après paiement'
        );
      }
      // Jours retirés de la période payée → note de trop-perçu
      // Jours de la période payée qui ne sont plus dans la période voulue
      const communs = Math.max(0, Math.min(actuelFin, voulueFin) - Math.max(actuelDebut, voulueDebut) + 1);
      const jours = actuelFin - actuelDebut + 1 - communs;
      if (jours > 0) {
        await prisma.paiementSuperviseur.update({
          where: { id_paiement_superviseur: p.id_paiement_superviseur },
          data: { description: ajouterNote(p.description, `Dates de campagne réduites — ${noteTropPercu(p, jours)}`) },
        });
      }
      continue;
    }

    if (voulueFin < voulueDebut) {
      await prisma.paiementSuperviseur.update({
        where: { id_paiement_superviseur: p.id_paiement_superviseur },
        data: { statut: StatutPaiement.ANNULE, nb_jours: 0, montant_total: 0, description: ajouterNote(p.description, 'Période hors des nouvelles dates de la campagne') },
      });
      continue;
    }
    const nbJours = voulueFin - voulueDebut + 1;
    await prisma.paiementSuperviseur.update({
      where: { id_paiement_superviseur: p.id_paiement_superviseur },
      data: {
        date_debut: dateDuJour(voulueDebut),
        date_fin: dateDuJour(voulueFin),
        nb_jours: nbJours,
        montant_total: montantSuperviseur({ ...p, nb_jours: nbJours }),
      },
    });
  }
}

/**
 * Applique le tarif journalier actuel d'un service à ses paiements superviseur EN_ATTENTE :
 * tarif_journalier = tarif, montant_total recalculé (le nombre de jours et la prestation ne changent pas).
 * Cas d'usage : paiements générés quand le service n'avait pas encore de tarif (0 F), ou tarif revu.
 *
 * Jamais touchés : PAYE / PARTIEL (argent versé), ANNULE, et les paiements rattachés à une facture
 * (le montant figure sur une pièce comptable ; ils sont comptés à part pour être régularisés à la main).
 * Ni ceux des superviseurs qui ont leur propre tarif journalier : il prime sur celui du service.
 */
export async function appliquerTarifAuxPaiementsEnAttente(
  db: Pick<PrismaClient, 'paiementSuperviseur'> | Prisma.TransactionClient,
  idService: string,
  tarif: number
): Promise<{ mis_a_jour: number; factures_ignores: number }> {
  const enAttente = await db.paiementSuperviseur.findMany({
    where: {
      statut: StatutPaiement.EN_ATTENTE,
      campagne: { id_service: idService },
      superviseur: { tarif_journalier: null },
      ...JOURNALIER,
    },
    select: { id_paiement_superviseur: true, nb_jours: true, tarif_journalier: true, montant_total: true, montant_prestation: true, sanction_montant: true, id_facture: true },
  });
  return reporterTarif(db, enAttente.map((p) => ({ ...p, tarif })));
}

/**
 * Tarif personnel d'un superviseur créé, modifié ou retiré : ses paiements EN_ATTENTE passent à son
 * nouveau tarif, ou à celui du service de chaque campagne s'il n'en a plus (`tarifUtilisateur` null).
 * Mêmes exclusions que appliquerTarifAuxPaiementsEnAttente (payés, annulés, facturés).
 */
export async function appliquerTarifUtilisateurAuxPaiementsEnAttente(
  db: Pick<PrismaClient, 'paiementSuperviseur'> | Prisma.TransactionClient,
  idSuperviseur: string,
  tarifUtilisateur: number | null
): Promise<{ mis_a_jour: number; factures_ignores: number }> {
  const enAttente = await db.paiementSuperviseur.findMany({
    where: { statut: StatutPaiement.EN_ATTENTE, id_superviseur: idSuperviseur, ...JOURNALIER },
    select: {
      id_paiement_superviseur: true, nb_jours: true, tarif_journalier: true, montant_total: true, montant_prestation: true, sanction_montant: true, id_facture: true,
      campagne: { select: { service: { select: { tarif_journalier_superviseur: true } } } },
    },
  });
  return reporterTarif(
    db,
    enAttente.map((p) => ({
      ...p,
      tarif: tarifJournalierEffectif(tarifUtilisateur, p.campagne?.service?.tarif_journalier_superviseur),
    }))
  );
}

/** Met chaque paiement à son tarif cible et recalcule son total (jours × tarif + prestation éventuelle). */
async function reporterTarif(
  db: Pick<PrismaClient, 'paiementSuperviseur'> | Prisma.TransactionClient,
  enAttente: Array<{
    id_paiement_superviseur: string; nb_jours: number; tarif_journalier: number; montant_total: number;
    montant_prestation?: number; sanction_montant?: number;
    id_facture: string | null; tarif: number;
  }>
): Promise<{ mis_a_jour: number; factures_ignores: number }> {
  let mis_a_jour = 0;
  let factures_ignores = 0;
  for (const p of enAttente) {
    const tarif = p.tarif;
    const montant = montantSuperviseur({ ...p, tarif_journalier: tarif });
    if (p.tarif_journalier === tarif && p.montant_total === montant) continue;
    if (p.id_facture) {
      factures_ignores++;
      continue;
    }
    // Conditionnel sur le statut : un paiement marqué payé entre-temps n'est pas modifié
    const { count } = await db.paiementSuperviseur.updateMany({
      where: { id_paiement_superviseur: p.id_paiement_superviseur, statut: StatutPaiement.EN_ATTENTE, id_facture: null },
      data: { tarif_journalier: tarif, montant_total: montant },
    });
    mis_a_jour += count;
  }
  return { mis_a_jour, factures_ignores };
}

// ── Cumul jour par jour (décision du 2026-11-24) ─────────────────────────────────────────────────
//
// Le montant d'un paiement EN_ATTENTE ne compte que les jours ACQUIS : un jour est acquis une fois
// terminé (à minuit, heure du Bénin) ; le dernier jour de la campagne l'est à l'heure de fin de la
// campagne. La période date_debut → date_fin du paiement reste la période PRÉVUE du superviseur, gérée
// par les fonctions ci-dessus ; seuls nb_jours et montant_total suivent le cumul.

/**
 * Dernier jour (numéro) acquis à l'instant `maintenant` pour une campagne qui finit à `finCampagne`.
 * Toute la période est acquise une fois la campagne finie ; avant, seuls les jours terminés.
 */
export function limiteJoursAcquis(finCampagne: Date, maintenant: Date = new Date()): number {
  return maintenant.getTime() >= new Date(finCampagne).getTime()
    ? Number.POSITIVE_INFINITY
    : numeroJour(maintenant) - 1;
}

/** Jours acquis d'un paiement (période prévue bornée par la limite). 0 si rien n'est encore acquis. */
export function joursAcquis(
  p: Pick<PaiementSuperviseur, 'date_debut' | 'date_fin'>,
  finCampagne: Date,
  maintenant: Date = new Date()
): number {
  const fin = Math.min(numeroJour(p.date_fin), limiteJoursAcquis(finCampagne, maintenant));
  return Math.max(0, fin - numeroJour(p.date_debut) + 1);
}

/** Jours prévus d'un paiement (toute sa période, bornes incluses). */
export const joursPrevus = (p: Pick<PaiementSuperviseur, 'date_debut' | 'date_fin'>) =>
  Math.max(0, numeroJour(p.date_fin) - numeroJour(p.date_debut) + 1);

/**
 * Met nb_jours et montant_total des paiements EN_ATTENTE au niveau des jours acquis. À appeler après
 * toute modification des paiements superviseur, avant de les lire, et régulièrement (instrumentation).
 * Les paiements payés, partiels ou annulés ne sont jamais touchés. Renvoie le nombre de paiements modifiés.
 */
export async function actualiserCumulSuperviseur(
  prisma: PrismaClient,
  filtre: { idCampagne?: string; idPaiement?: string; idSuperviseur?: string } = {},
  maintenant: Date = new Date()
): Promise<number> {
  const paiements = await prisma.paiementSuperviseur.findMany({
    where: {
      statut: StatutPaiement.EN_ATTENTE,
      ...JOURNALIER,
      ...(filtre.idCampagne ? { id_campagne: filtre.idCampagne } : {}),
      ...(filtre.idPaiement ? { id_paiement_superviseur: filtre.idPaiement } : {}),
      ...(filtre.idSuperviseur ? { id_superviseur: filtre.idSuperviseur } : {}),
    },
    select: {
      id_paiement_superviseur: true, date_debut: true, date_fin: true, tarif_journalier: true,
      nb_jours: true, montant_total: true, montant_prestation: true, sanction_montant: true, campagne: { select: { date_fin: true } },
    },
  });

  let modifies = 0;
  for (const p of paiements) {
    const nb = joursAcquis(p, p.campagne.date_fin, maintenant);
    const montant = montantSuperviseur({ ...p, nb_jours: nb });
    if (nb === p.nb_jours && montant === p.montant_total) continue;
    // Conditionnel : un paiement réglé entre-temps n'est pas réécrit
    const { count } = await prisma.paiementSuperviseur.updateMany({
      where: { id_paiement_superviseur: p.id_paiement_superviseur, statut: StatutPaiement.EN_ATTENTE },
      data: { nb_jours: nb, montant_total: montant },
    });
    modifies += count;
  }
  return modifies;
}

type PaiementAvecFinCampagne = PaiementSuperviseur & { campagne: { date_fin: Date } };

export interface JoursAPayer {
  jFinPrevue: number;
  jFinAcquis: number;
  nb: number;
  montant: number;
}

/**
 * Charge le paiement et calcule les jours acquis à payer maintenant, sans rien écrire. Lève si le
 * paiement n'est pas trouvé, n'est plus en attente, ou si aucun jour n'est encore acquis.
 */
export async function chargerEtCalculerJoursAPayer(
  prisma: PrismaClient,
  idPaiement: string,
  maintenant: Date = new Date()
): Promise<{ paiement: PaiementAvecFinCampagne; jours: JoursAPayer }> {
  await actualiserCumulSuperviseur(prisma, { idPaiement }, maintenant);
  const p = await prisma.paiementSuperviseur.findUnique({
    where: { id_paiement_superviseur: idPaiement },
    include: { campagne: { select: { date_fin: true } } },
  });
  if (!p) throw new AppError('Paiement superviseur introuvable', 404);
  if (p.statut !== StatutPaiement.EN_ATTENTE && p.statut !== StatutPaiement.PARTIEL) {
    throw new AppError("Ce paiement n'est plus en attente : rechargez la page.", 409);
  }

  const jDebut = numeroJour(p.date_debut);
  const jFinPrevue = numeroJour(p.date_fin);

  // Tiers : montant fixe saisi, payable à tout moment, période inchangée (donc jamais de suite)
  if (p.type === TypePaiementSuperviseur.TIERS) {
    if (p.montant_total <= 0) throw new AppError('Montant nul : rien à payer pour ce paiement', 400);
    return { paiement: p, jours: { jFinPrevue, jFinAcquis: jFinPrevue, nb: p.nb_jours, montant: p.montant_total } };
  }

  const jFinAcquis = Math.min(jFinPrevue, limiteJoursAcquis(p.campagne.date_fin, maintenant));
  const nb = Math.max(0, jFinAcquis - jDebut + 1);
  if (nb === 0) {
    throw new AppError(
      `Aucun jour acquis pour l'instant : le premier jour (${fmt(jDebut)}) sera dû à la fin de la journée.`,
      400
    );
  }
  const montant = montantSuperviseur({ ...p, nb_jours: nb });
  if (montant <= 0) throw new AppError('Montant nul : rien à payer pour ce paiement', 400);

  return { paiement: p, jours: { jFinPrevue, jFinAcquis, nb, montant } };
}

/**
 * Écrit le règlement : paiement passé à PAYE pour { nb, montant } (déjà calculés — jamais recalculés
 * ici, pour rester fidèle à ce qui a pu être envoyé à Proforma entre-temps), et une suite EN_ATTENTE
 * créée si la période prévue dépasse les jours acquis. `infosCaisse` est absent pour un règlement
 * purement local (historique, sans Proforma).
 */
export async function commiterPaiementSuperviseur(
  prisma: PrismaClient,
  paiement: PaiementAvecFinCampagne,
  jours: JoursAPayer,
  datePaiement: Date,
  infosCaisse?: {
    moyen_paiement?: string;
    reference?: string;
    cash_register_id?: number;
    cash_journal_entry_id?: string;
  }
): Promise<{ paye: PaiementSuperviseur; suite: PaiementSuperviseur | null }> {
  const { jFinPrevue, jFinAcquis, nb, montant } = jours;
  return prisma.$transaction(async (tx) => {
    // Conditionnel : deux comptables qui paient en même temps ne créent pas deux paiements
    const { count } = await tx.paiementSuperviseur.updateMany({
      where: { id_paiement_superviseur: paiement.id_paiement_superviseur, statut: paiement.statut },
      data: {
        statut: StatutPaiement.PAYE,
        statut_paiement: true,
        date_paiement: datePaiement,
        nb_jours: nb,
        montant_total: montant,
        date_fin: dateDuJour(jFinAcquis),
        ...infosCaisse,
      },
    });
    if (count === 0) throw new AppError("Ce paiement vient d'être modifié par quelqu'un d'autre. Rechargez la page.", 409);

    let suite: PaiementSuperviseur | null = null;
    if (jFinAcquis < jFinPrevue) {
      suite = await tx.paiementSuperviseur.create({
        data: {
          id_campagne: paiement.id_campagne,
          id_superviseur: paiement.id_superviseur,
          tarif_journalier: paiement.tarif_journalier,
          nb_jours: 0,
          montant_total: 0,
          date_debut: dateDuJour(jFinAcquis + 1),
          date_fin: paiement.date_fin,
          statut: StatutPaiement.EN_ATTENTE,
          description: `Suite de la campagne après le paiement du ${fmt(jFinAcquis)}`,
        },
      });
    }
    let paye = await tx.paiementSuperviseur.findUniqueOrThrow({ where: { id_paiement_superviseur: paiement.id_paiement_superviseur } });
    // Prestation ajoutée pendant le règlement : elle n'est pas dans le montant versé, elle passe sur la suite
    if ((paye.montant_prestation ?? 0) > 0 && !paiement.montant_prestation) {
      const { montant_prestation, sanction_montant } = paye;
      paye = await tx.paiementSuperviseur.update({
        where: { id_paiement_superviseur: paye.id_paiement_superviseur },
        data: {
          montant_prestation: 0,
          sanction_montant: 0,
          ...(suite ? {} : { description: ajouterNote(paye.description, `Prestation non comprise dans ce règlement, à payer à part : ${(montant_prestation - sanction_montant).toLocaleString('fr-FR')} F`) }),
        },
      });
      if (suite) {
        suite = await tx.paiementSuperviseur.update({
          where: { id_paiement_superviseur: suite.id_paiement_superviseur },
          data: { montant_prestation, sanction_montant, montant_total: montantSuperviseur({ ...suite, montant_prestation, sanction_montant }) },
        });
      }
    }
    return { paye, suite };
  });
}

/**
 * Marque un paiement superviseur comme payé pour les jours acquis, sans Proforma (règlement purement
 * local). Si la période prévue n'est pas finie, le paiement réglé est arrêté au dernier jour acquis
 * et un nouveau paiement EN_ATTENTE est créé pour la suite, qui se remplira jour après jour.
 */
export async function payerPaiementSuperviseur(
  prisma: PrismaClient,
  idPaiement: string,
  datePaiement: Date,
  maintenant: Date = new Date()
): Promise<{ paye: PaiementSuperviseur; suite: PaiementSuperviseur | null }> {
  const { paiement, jours } = await chargerEtCalculerJoursAPayer(prisma, idPaiement, maintenant);
  return commiterPaiementSuperviseur(prisma, paiement, jours, datePaiement);
}

// ── Trop-perçu signalé à la main (décision du 2026-12-18) ────────────────────────────────────────

/** Texte de la note de trop-perçu (même formule que les notes posées automatiquement). */
export function noteTropPercuManuel(montant: number, motif?: string | null): string {
  const base = `Trop-perçu à régulariser : ${Math.round(montant).toLocaleString('fr-FR')} F`;
  const m = motif?.trim();
  return m ? `${base} (${m})` : base;
}

/**
 * Signale qu'un superviseur a reçu plus que ce qu'il aurait dû : une note est ajoutée à la description
 * du paiement réglé. Le montant payé n'est PAS modifié (c'est ce qui a été versé et enregistré dans
 * Proforma) ; le trop-perçu reste à récupérer (remboursement ou retenue sur un prochain paiement).
 */
export async function signalerTropPercuSuperviseur(
  prisma: Pick<PrismaClient, 'paiementSuperviseur'>,
  idPaiement: string,
  input: { montant: number; motif?: string | null }
): Promise<PaiementSuperviseur> {
  const montant = Math.round(Number(input.montant) * 100) / 100;
  const motif = typeof input.motif === 'string' ? input.motif.trim() : '';
  if (!Number.isFinite(montant) || montant <= 0) throw new AppError('Le montant du trop-perçu doit être supérieur à 0', 400);
  if (motif.length > 200) throw new AppError('Motif trop long (200 caractères au plus)', 400);

  const p = await prisma.paiementSuperviseur.findUnique({ where: { id_paiement_superviseur: idPaiement } });
  if (!p) throw new AppError('Paiement superviseur introuvable', 404);
  if (!estRegle(p)) {
    throw new AppError("Seul un paiement déjà payé peut avoir un trop-perçu. Un paiement en attente se corrige avant d'être payé.", 400);
  }
  if (montant > p.montant_total) {
    throw new AppError(`Le trop-perçu ne peut pas dépasser le montant payé (${p.montant_total.toLocaleString('fr-FR')} F)`, 400);
  }

  // Conditionnel sur la description lue : deux signalements simultanés ne s'écrasent pas
  const { count } = await prisma.paiementSuperviseur.updateMany({
    where: { id_paiement_superviseur: idPaiement, statut: p.statut, description: p.description },
    data: { description: ajouterNote(p.description, noteTropPercuManuel(montant, motif)) },
  });
  if (count === 0) throw new AppError("Ce paiement vient d'être modifié par quelqu'un d'autre. Rechargez la page.", 409);
  return prisma.paiementSuperviseur.findUniqueOrThrow({ where: { id_paiement_superviseur: idPaiement } });
}

// ── Paiements tiers (décision du 2026-12-17) ─────────────────────────────────────────────────────

export interface SuperviseurPayable {
  id_user: string;
  nom: string;
  prenom: string;
  /** Superviseur actuel de la campagne (proposé par défaut). */
  actuel: boolean;
}

/**
 * Superviseurs à qui un paiement tiers peut être fait sur une campagne : l'actuel (en premier), puis
 * ceux qui l'ont supervisée avant (ils ont un paiement non annulé dessus). Lève si la campagne n'existe pas.
 */
export async function superviseursPayables(prisma: PrismaClient, idCampagne: string): Promise<SuperviseurPayable[]> {
  const campagne = await prisma.campagne.findUnique({
    where: { id_campagne: idCampagne },
    select: { superviseur: { select: { id_user: true, nom: true, prenom: true } } },
  });
  if (!campagne) throw new AppError('Campagne introuvable', 404);

  const paiements = await prisma.paiementSuperviseur.findMany({
    where: { id_campagne: idCampagne, statut: { not: StatutPaiement.ANNULE } },
    select: { superviseur: { select: { id_user: true, nom: true, prenom: true } } },
    distinct: ['id_superviseur'],
  });

  const liste: SuperviseurPayable[] = campagne.superviseur ? [{ ...campagne.superviseur, actuel: true }] : [];
  for (const { superviseur } of paiements) {
    if (!liste.some((s) => s.id_user === superviseur.id_user)) liste.push({ ...superviseur, actuel: false });
  }
  return liste;
}

/**
 * Crée un paiement tiers (montant fixe, en attente) pour un superviseur, actuel ou ancien, de la
 * campagne. Période = celle de la campagne ; ni tarif ni jours.
 */
export async function creerPaiementTiersSuperviseur(
  prisma: PrismaClient,
  input: { idCampagne: string; idSuperviseur: string; montant: number; description: string }
): Promise<PaiementSuperviseur> {
  const description = input.description.trim();
  if (!Number.isFinite(input.montant) || input.montant <= 0) throw new AppError('Le montant doit être supérieur à 0', 400);
  if (!description) throw new AppError('Le motif est obligatoire', 400);

  const campagne = await prisma.campagne.findUnique({
    where: { id_campagne: input.idCampagne },
    select: { date_debut: true, date_fin: true, status: true },
  });
  if (!campagne) throw new AppError('Campagne introuvable', 404);
  if (campagne.status === 'ANNULEE') throw new AppError('Campagne annulée : impossible de créer un paiement', 400);

  const payables = await superviseursPayables(prisma, input.idCampagne);
  if (!payables.some((s) => s.id_user === input.idSuperviseur)) {
    throw new AppError("Ce superviseur n'a jamais supervisé cette campagne", 400);
  }

  const periode = periodeCampagne(campagne.date_debut, campagne.date_fin);
  return prisma.paiementSuperviseur.create({
    data: {
      id_campagne: input.idCampagne,
      id_superviseur: input.idSuperviseur,
      type: TypePaiementSuperviseur.TIERS,
      tarif_journalier: 0,
      nb_jours: 0,
      montant_total: Math.round(input.montant * 100) / 100,
      date_debut: periode.debut,
      date_fin: periode.fin,
      statut: StatutPaiement.EN_ATTENTE,
      description,
    },
  });
}

/**
 * Proforma de la campagne mère (racine des renouvellements) — jamais celle de la campagne fille, qui
 * n'est qu'une copie faite au moment du renouvellement et pourrait diverger. Un seul niveau de
 * renouvellement par convention (voir lib/business/renewal.ts), mais la remontée boucle par sûreté.
 */
export async function resoudreProformaRacine(prisma: PrismaClient, idCampagne: string): Promise<string | null> {
  let courante = await prisma.campagne.findUnique({
    where: { id_campagne: idCampagne },
    select: { id_campagne_parent: true, id_proforma: true },
  });
  const vus = new Set<string>([idCampagne]);
  while (courante?.id_campagne_parent && !vus.has(courante.id_campagne_parent)) {
    vus.add(courante.id_campagne_parent);
    courante = await prisma.campagne.findUnique({
      where: { id_campagne: courante.id_campagne_parent },
      select: { id_campagne_parent: true, id_proforma: true },
    });
  }
  return courante?.id_proforma ?? null;
}
