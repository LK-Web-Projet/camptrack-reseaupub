/**
 * Logique métier pour les paiements superviseur.
 *
 * Règle de calcul (validée par l'utilisateur le 2026-11-19) :
 *   montant_total = tarif_journalier × nb_jours
 *   nb_jours = tous les jours calendaires de la période, bornes incluses (week-ends compris) :
 *   tout jour de la campagne est un jour de travail possible.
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
 */

import { Prisma, PrismaClient, PaiementSuperviseur, StatutPaiement } from '@prisma/client';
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

/** Paiement en cours (non annulé, le plus récent) d'un superviseur sur une campagne. */
async function paiementActif(prisma: PrismaClient, idCampagne: string, idSuperviseur: string) {
  return prisma.paiementSuperviseur.findFirst({
    where: { id_campagne: idCampagne, id_superviseur: idSuperviseur, statut: { not: StatutPaiement.ANNULE } },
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
      montant_total: paiement.tarif_journalier * nbJours,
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
 */
export async function reassignerSuperviseur(
  prisma: PrismaClient,
  idCampagne: string,
  ancienIdSuperviseur: string,
  nouvelIdSuperviseur: string,
  debutCampagne: Date,
  finCampagne: Date,
  tarifJournalier: number,
  dateReassignation: Date = new Date()
): Promise<{ ancien: PaiementSuperviseur | null; nouveau: PaiementSuperviseur }> {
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
      prisma, idCampagne, nouvelIdSuperviseur, periodeDebut, periodeFin, ancienPaiement?.tarif_journalier ?? tarifJournalier,
      `Reprise de la période après correction du superviseur le ${quand}`
    );
    return { ancien, nouveau };
  }

  // Avant ou le jour du début : le nouveau fait toute la campagne
  if (jChangement <= jDebut) {
    const ancien = ancienPaiement
      ? await arreterPaiement(prisma, ancienPaiement, jDebut, `Superviseur remplacé le ${quand}`)
      : null;
    const nouveau = await genererPaiementSuperviseur(prisma, idCampagne, nouvelIdSuperviseur, dateDebutCampagne, dateFinCampagne, tarifJournalier);
    return { ancien, nouveau };
  }

  // En cours : l'ancien jusqu'à la veille, le nouveau du jour du changement à la fin
  const ancien = ancienPaiement
    ? await arreterPaiement(prisma, ancienPaiement, jChangement, `Superviseur remplacé le ${quand}`)
    : await genererPaiementSuperviseur(
        prisma, idCampagne, ancienIdSuperviseur, dateDebutCampagne, dateDuJour(jChangement - 1), tarifJournalier,
        `Superviseur remplacé le ${quand} : payé jusqu'au ${fmt(jChangement - 1)}`
      );
  const nouveau = await genererPaiementSuperviseur(prisma, idCampagne, nouvelIdSuperviseur, dateDuJour(jChangement), dateFinCampagne, tarifJournalier);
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

  const paiements = await prisma.paiementSuperviseur.findMany({
    where: { id_campagne: idCampagne, statut: { not: StatutPaiement.ANNULE } },
    orderBy: [{ date_debut: 'asc' }, { created_at: 'asc' }],
  });
  if (paiements.length === 0) return;

  if (campagne.status === 'ANNULEE') {
    for (const p of paiements) {
      await prisma.paiementSuperviseur.update({
        where: { id_paiement_superviseur: p.id_paiement_superviseur },
        data: estRegle(p)
          ? { description: ajouterNote(p.description, 'Campagne annulée : paiement déjà réglé, à régulariser') }
          : { statut: StatutPaiement.ANNULE, description: ajouterNote(p.description, 'Campagne annulée') },
      });
    }
    return;
  }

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
        montant_total: p.tarif_journalier * nbJours,
      },
    });
  }
}

/**
 * Applique le tarif journalier actuel d'un service à ses paiements superviseur EN_ATTENTE :
 * tarif_journalier = tarif, montant_total = tarif × nb_jours (le nombre de jours ne change pas).
 * Cas d'usage : paiements générés quand le service n'avait pas encore de tarif (0 F), ou tarif revu.
 *
 * Jamais touchés : PAYE / PARTIEL (argent versé), ANNULE, et les paiements rattachés à une facture
 * (le montant figure sur une pièce comptable ; ils sont comptés à part pour être régularisés à la main).
 */
export async function appliquerTarifAuxPaiementsEnAttente(
  db: Pick<PrismaClient, 'paiementSuperviseur'> | Prisma.TransactionClient,
  idService: string,
  tarif: number
): Promise<{ mis_a_jour: number; factures_ignores: number }> {
  const enAttente = await db.paiementSuperviseur.findMany({
    where: { statut: StatutPaiement.EN_ATTENTE, campagne: { id_service: idService } },
    select: { id_paiement_superviseur: true, nb_jours: true, tarif_journalier: true, montant_total: true, id_facture: true },
  });

  let mis_a_jour = 0;
  let factures_ignores = 0;
  for (const p of enAttente) {
    const montant = tarif * p.nb_jours;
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
