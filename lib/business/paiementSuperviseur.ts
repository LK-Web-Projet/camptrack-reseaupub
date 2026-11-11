/**
 * Logique métier pour les paiements superviseur.
 *
 * Règle de calcul :
 *   montant_total = tarif_journalier × nb_jours
 *
 * En cas de réaffectation en cours de campagne :
 *   - Le paiement de l'ancien superviseur est SCINDÉ à la date de réaffectation
 *     (il est mis à jour pour couvrir uniquement la période d'avant)
 *   - Un nouveau paiement est créé pour le nouveau superviseur
 *     (couvrant la période restante jusqu'à la fin de la campagne)
 *   - Si la réaffectation se fait avant le début de la campagne :
 *     l'ancien paiement est ANNULÉ et un nouveau paiement pour la période complète
 *     est créé pour le nouveau superviseur.
 *
 * Remarque : « nb_jours » est inclusif (debut == fin → 1 jour).
 */

import { PrismaClient, PaiementSuperviseur, StatutPaiement } from '@prisma/client';

/** Nombre de jours entre deux dates (inclusif aux deux bords). */
export function calculerNbJours(dateDebut: Date, dateFin: Date): number {
  const msParJour = 1000 * 60 * 60 * 24;
  const diff = dateFin.getTime() - dateDebut.getTime();
  return Math.max(1, Math.round(diff / msParJour) + 1);
}

/**
 * Génère un PaiementSuperviseur pour un superviseur nouvellement affecté à une campagne.
 * Appelé lors de la première affectation (aucun paiement existant).
 */
export async function genererPaiementSuperviseur(
  prisma: PrismaClient,
  idCampagne: string,
  idSuperviseur: string,
  dateDebut: Date,
  dateFin: Date,
  tarifJournalier: number
): Promise<PaiementSuperviseur> {
  const nbJours = calculerNbJours(dateDebut, dateFin);
  const montantTotal = tarifJournalier * nbJours;

  return prisma.paiementSuperviseur.create({
    data: {
      id_campagne: idCampagne,
      id_superviseur: idSuperviseur,
      tarif_journalier: tarifJournalier,
      nb_jours: nbJours,
      montant_total: montantTotal,
      date_debut: dateDebut,
      date_fin: dateFin,
      statut: StatutPaiement.EN_ATTENTE,
    },
  });
}

/**
 * Gère le changement de superviseur en cours de campagne :
 *
 * - Si la réaffectation est AVANT le début de la campagne :
 *     → Annuler l'ancien paiement (statut = ANNULE, nb_jours = 0, montant = 0)
 *     → Créer un nouveau paiement pour la période complète pour le nouveau superviseur
 *
 * - Sinon (réaffectation en cours) :
 *     → Recalculer l'ancien paiement pour la période [dateDebut, dateReassignation - 1 jour]
 *     → Créer un nouveau paiement pour [dateReassignation, dateFin]
 *
 * @returns { ancien, nouveau } — les deux PaiementSuperviseur mis à jour / créés
 */
export async function reassignerSuperviseur(
  prisma: PrismaClient,
  idCampagne: string,
  ancienIdSuperviseur: string,
  nouvelIdSuperviseur: string,
  dateDebutCampagne: Date,
  dateFinCampagne: Date,
  tarifJournalier: number,
  dateReassignation: Date = new Date()
): Promise<{ ancien: PaiementSuperviseur; nouveau: PaiementSuperviseur }> {
  // Trouver le paiement actif de l'ancien superviseur sur cette campagne
  const ancienPaiement = await prisma.paiementSuperviseur.findFirst({
    where: {
      id_campagne: idCampagne,
      id_superviseur: ancienIdSuperviseur,
      statut: { not: StatutPaiement.ANNULE },
    },
    orderBy: { created_at: 'desc' },
  });

  // Normaliser les dates à minuit UTC pour des comparaisons propres
  const normaliser = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const debutNorm = normaliser(dateDebutCampagne);
  const reassignNorm = normaliser(dateReassignation);

  const avantDebut = reassignNorm <= debutNorm;

  if (avantDebut) {
    // Cas 1 : réaffectation avant ou le jour du début → annuler et recréer pour la période complète
    let ancien: PaiementSuperviseur;
    if (ancienPaiement) {
      ancien = await prisma.paiementSuperviseur.update({
        where: { id_paiement_superviseur: ancienPaiement.id_paiement_superviseur },
        data: {
          statut: StatutPaiement.ANNULE,
          nb_jours: 0,
          montant_total: 0,
          description: 'Annulé suite à réaffectation avant début de campagne',
        },
      });
    } else {
      // Pas de paiement existant : créer un paiement annulé fictif pour la cohérence du retour
      ancien = await prisma.paiementSuperviseur.create({
        data: {
          id_campagne: idCampagne,
          id_superviseur: ancienIdSuperviseur,
          tarif_journalier: tarifJournalier,
          nb_jours: 0,
          montant_total: 0,
          date_debut: dateDebutCampagne,
          date_fin: dateDebutCampagne,
          statut: StatutPaiement.ANNULE,
          description: 'Paiement annulé — superviseur réaffecté avant le début',
        },
      });
    }

    const nouveau = await genererPaiementSuperviseur(
      prisma,
      idCampagne,
      nouvelIdSuperviseur,
      dateDebutCampagne,
      dateFinCampagne,
      tarifJournalier
    );

    return { ancien, nouveau };
  }

  // Cas 2 : réaffectation en cours de campagne → scinder au jour de réaffectation

  // Fin de période de l'ancien : veille du jour de réaffectation
  const veille = new Date(reassignNorm);
  veille.setDate(veille.getDate() - 1);

  const nbJoursAncien = calculerNbJours(dateDebutCampagne, veille);
  const montantAncien = tarifJournalier * nbJoursAncien;

  let ancien: PaiementSuperviseur;
  if (ancienPaiement) {
    ancien = await prisma.paiementSuperviseur.update({
      where: { id_paiement_superviseur: ancienPaiement.id_paiement_superviseur },
      data: {
        date_fin: veille,
        nb_jours: nbJoursAncien,
        montant_total: montantAncien,
        description: `Période ajustée suite à réaffectation le ${dateReassignation.toISOString().slice(0, 10)}`,
      },
    });
  } else {
    // Pas de paiement existant : en créer un déjà ajusté
    ancien = await prisma.paiementSuperviseur.create({
      data: {
        id_campagne: idCampagne,
        id_superviseur: ancienIdSuperviseur,
        tarif_journalier: tarifJournalier,
        nb_jours: nbJoursAncien,
        montant_total: montantAncien,
        date_debut: dateDebutCampagne,
        date_fin: veille,
        statut: StatutPaiement.EN_ATTENTE,
        description: `Paiement ajusté — réaffecté le ${dateReassignation.toISOString().slice(0, 10)}`,
      },
    });
  }

  // Nouveau paiement : du jour de réaffectation à la fin de la campagne
  const nouveau = await genererPaiementSuperviseur(
    prisma,
    idCampagne,
    nouvelIdSuperviseur,
    reassignNorm,
    dateFinCampagne,
    tarifJournalier
  );

  return { ancien, nouveau };
}

/**
 * Annule le paiement actif d'un superviseur pour une campagne.
 * Utilisé quand le superviseur est désaffecté (user_id = null).
 */
export async function annulerPaiementSuperviseur(
  prisma: PrismaClient,
  idCampagne: string,
  idSuperviseur: string
): Promise<PaiementSuperviseur | null> {
  const paiement = await prisma.paiementSuperviseur.findFirst({
    where: {
      id_campagne: idCampagne,
      id_superviseur: idSuperviseur,
      statut: { not: StatutPaiement.ANNULE },
    },
    orderBy: { created_at: 'desc' },
  });

  if (!paiement) return null;

  return prisma.paiementSuperviseur.update({
    where: { id_paiement_superviseur: paiement.id_paiement_superviseur },
    data: {
      statut: StatutPaiement.ANNULE,
      description: 'Annulé suite à désaffectation du superviseur',
    },
  });
}

