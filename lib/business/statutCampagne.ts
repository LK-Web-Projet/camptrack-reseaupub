/**
 * Statut d'une campagne déduit de ses dates (date ET heure), règle validée avec l'utilisateur le
 * 2026-12-04 :
 * - avant le début            → PLANIFIEE
 * - entre le début et la fin  → EN_COURS (même sans prestataire affecté)
 * - après la fin              → TERMINEE
 *
 * À la création, une campagne dont la fin est déjà passée (saisie après coup) reste EN_COURS : créée
 * TERMINEE, on ne pourrait plus y affecter de prestataires. La clôture automatique
 * (lib/utils/campaignAutoTermination.ts) la passe ensuite en TERMINEE.
 *
 * Module sans dépendance serveur : utilisé aussi par le formulaire de création pour l'aperçu.
 */

export type StatutCampagneAuto = "PLANIFIEE" | "EN_COURS" | "TERMINEE";

export function statutSelonDates(
  dateDebut: Date | string,
  dateFin: Date | string,
  options: { creation?: boolean; maintenant?: Date } = {}
): StatutCampagneAuto {
  const maintenant = (options.maintenant ?? new Date()).getTime();
  const debut = new Date(dateDebut).getTime();
  const fin = new Date(dateFin).getTime();

  if (maintenant < debut) return "PLANIFIEE";
  if (maintenant <= fin || options.creation) return "EN_COURS";
  return "TERMINEE";
}

export const LIBELLE_STATUT_CAMPAGNE: Record<StatutCampagneAuto, string> = {
  PLANIFIEE: "Planifiée",
  EN_COURS: "En cours",
  TERMINEE: "Terminée",
};
