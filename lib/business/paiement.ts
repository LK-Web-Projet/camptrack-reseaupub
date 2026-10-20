/**
 * Règles métier des transactions de paiement prestataire.
 *
 * Chaque transaction crée d'abord une dépense dans la caisse de l'app Finance, et cette dépense n'est
 * pas annulable. D'où deux garde-fous avant l'appel externe : pas de surpaiement, et une seule
 * transaction à la fois par paiement.
 */

export type StatutPaiementCalcule = "EN_ATTENTE" | "PARTIEL" | "PAYE";

// Tolérance d'arrondi : les montants sont stockés en Float.
const TOLERANCE = 0.01;

export function calculerStatut(totalPaye: number, paiementFinal: number): StatutPaiementCalcule {
  if (totalPaye > 0 && totalPaye >= paiementFinal - TOLERANCE) return "PAYE";
  if (totalPaye > 0) return "PARTIEL";
  return "EN_ATTENTE";
}

/** Message d'erreur si le montant est refusé, sinon null. */
export function verifierMontantTransaction(montant: number, dejaPaye: number, paiementFinal: number): string | null {
  const reste = Math.max(0, paiementFinal - dejaPaye);
  if (reste <= TOLERANCE) {
    return "Ce paiement est déjà soldé";
  }
  if (montant > reste + TOLERANCE) {
    return `Le montant dépasse le reste à payer (${reste} FCFA)`;
  }
  return null;
}

// Verrou en mémoire : suffisant tant que l'app tourne en une seule instance (comme
// lib/auth/loginRateLimit.ts). Avec plusieurs instances, passer à un verrou en base.
const paiementsEnCours = new Set<string>();

/** Prend le verrou du paiement ; false si une transaction est déjà en cours d'enregistrement. */
export function verrouillerPaiement(idPaiement: string): boolean {
  if (paiementsEnCours.has(idPaiement)) return false;
  paiementsEnCours.add(idPaiement);
  return true;
}

export function deverrouillerPaiement(idPaiement: string) {
  paiementsEnCours.delete(idPaiement);
}
