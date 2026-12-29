import type { PaiementSuperviseur, Prisma, PrismaClient } from "@prisma/client";
import { montantSuperviseur } from "@/lib/business/paiementSuperviseur";

/**
 * Superviseur qui participe aussi à sa campagne sans véhicule (décision du 2026-12-28) : UN SEUL paiement
 *   = jours de supervision × tarif + (prestation du service − pénalités de matériel).
 * La prestation est portée par son paiement superviseur (montant_prestation, sanction_montant) au lieu
 * d'un paiement prestataire séparé. Elle n'y entre qu'une fois, à la vérification du matériel.
 * Seulement supervision, ou seulement prestation : paiements ordinaires, inchangés.
 */

type Db = PrismaClient | Prisma.TransactionClient;

const selection = {
  id_paiement_superviseur: true,
  statut: true,
  id_facture: true,
  tarif_journalier: true,
  nb_jours: true,
  montant_prestation: true,
  sanction_montant: true,
} satisfies Prisma.PaiementSuperviseurSelect;

export type PaiementPorteur = Prisma.PaiementSuperviseurGetPayload<{ select: typeof selection }>;

const estModifiable = (p: PaiementPorteur) => p.statut === "EN_ATTENTE" && !p.id_facture;

/** Paiements de supervision (à la journée) d'un utilisateur sur une campagne, du plus ancien au plus récent. */
export function paiementsSupervision(db: Db, idCampagne: string, idUtilisateur: string): Promise<PaiementPorteur[]> {
  return db.paiementSuperviseur.findMany({
    where: { id_campagne: idCampagne, id_superviseur: idUtilisateur, type: "JOURNALIER" },
    orderBy: [{ date_debut: "asc" }, { created_at: "asc" }],
    select: selection,
  });
}

export interface PrestationGroupee {
  /** Paiement superviseur qui contient déjà la prestation (non annulé). */
  incluse: PaiementPorteur | null;
  /** Paiement superviseur en attente où la prestation doit entrer, s'il n'y en a pas déjà une. */
  porteur: PaiementPorteur | null;
  /** La prestation est dans un paiement réglé ou facturé : plus rien ne doit la changer. */
  verrou: string | null;
}

const AUCUNE: PrestationGroupee = { incluse: null, porteur: null, verrou: null };

/**
 * Où en est la prestation groupée d'un prestataire sur une campagne ? Vaut aussi pour un superviseur
 * remplacé en cours de campagne : tant que ses jours faits ne sont pas payés, sa prestation s'y ajoute.
 */
export async function trouverPrestationGroupee(db: Db, idCampagne: string, idPrestataire: string): Promise<PrestationGroupee> {
  const affectation = await db.prestataireCampagne.findUnique({
    where: { id_campagne_id_prestataire: { id_campagne: idCampagne, id_prestataire: idPrestataire } },
    select: {
      prestataire: { select: { id_utilisateur: true } },
      campagne: { select: { service: { select: { necessite_vehicule: true } } } },
    },
  });
  const idUtilisateur = affectation?.prestataire.id_utilisateur;
  if (!affectation || !idUtilisateur) return AUCUNE;

  const paiements = (await paiementsSupervision(db, idCampagne, idUtilisateur)).filter((p) => p.statut !== "ANNULE");
  const incluse = paiements.find((p) => p.montant_prestation > 0) ?? null;
  if (incluse) {
    const verrou = estModifiable(incluse)
      ? null
      : incluse.id_facture && incluse.statut === "EN_ATTENTE"
        ? "la prestation est dans son paiement de supervision, rattaché à une facture"
        : "la prestation a déjà été payée avec sa supervision";
    return { incluse, porteur: null, verrou };
  }
  if (affectation.campagne.service.necessite_vehicule) return AUCUNE;
  return { incluse: null, porteur: paiements.find(estModifiable) ?? null, verrou: null };
}

/** Écrit la prestation (0 = la retirer) dans un paiement superviseur en attente et remet son total à jour. */
export async function ecrirePrestationGroupee(db: Db, p: PaiementPorteur, prestation: number, sanction: number): Promise<boolean> {
  const { count } = await db.paiementSuperviseur.updateMany({
    // Conditionnel : un paiement réglé ou facturé entre-temps n'est pas réécrit
    where: { id_paiement_superviseur: p.id_paiement_superviseur, statut: p.statut, id_facture: null },
    data: {
      montant_prestation: prestation,
      sanction_montant: sanction,
      montant_total: montantSuperviseur({ ...p, montant_prestation: prestation, sanction_montant: sanction }),
    },
  });
  return count > 0;
}

type PaiementAffiche = Pick<
  PaiementSuperviseur,
  "nb_jours" | "tarif_journalier" | "montant_prestation" | "sanction_montant" | "montant_total" | "date_paiement"
> & { statut: string };

/**
 * Paiement unique d'un superviseur qui participe, pour la page de la campagne : tous ses paiements à la
 * journée (payé en cours de campagne, les jours suivants sont sur un second). Null sans prestation groupée.
 */
export function resumerPaiementGroupe(paiements: PaiementAffiche[]) {
  const actifs = paiements.filter((p) => p.statut !== "ANNULE");
  if (!actifs.some((p) => p.montant_prestation > 0)) return null;
  const somme = (liste: PaiementAffiche[], valeur: (p: PaiementAffiche) => number) => liste.reduce((s, p) => s + valeur(p), 0);
  const payes = actifs.filter((p) => p.statut === "PAYE");
  const dates = payes.flatMap((p) => p.date_paiement ?? []).sort((a, b) => a.getTime() - b.getTime());
  return {
    supervision: somme(actifs, (p) => p.nb_jours * p.tarif_journalier),
    montant_prestation: somme(actifs, (p) => p.montant_prestation),
    sanction_montant: somme(actifs, (p) => p.sanction_montant),
    total: somme(actifs, (p) => p.montant_total),
    paye: somme(payes, (p) => p.montant_total),
    date_paiement: dates.at(-1) ?? null,
  };
}
