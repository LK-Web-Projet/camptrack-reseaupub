/**
 * Constats d'une vérification du matériel : liste à cocher, état calculé et description enregistrée.
 * Partagé par le formulaire classique (AddMaterielCaseModal) et l'écran Capture, pour que les deux
 * enregistrent exactement la même chose. Calculs purs, sans accès à la base.
 */

export type EtatMateriel = "BON" | "MOYEN" | "MAUVAIS";

export const CONSTATS_MATERIEL = [
  { id: "tout_bon", label: "TOUT BON (État Bon)", baseEtat: "BON", color: "bg-green-100 text-green-800 border-green-300" },
  { id: "panneau_casse", label: "Panneau Cassé (État Mauvais)", baseEtat: "MAUVAIS", color: "bg-red-100 text-red-800 border-red-300" },
  { id: "cadran_casse", label: "Cadran Cassé (État Moyen)", baseEtat: "MOYEN", color: "bg-yellow-100 text-yellow-800 border-yellow-300" },
  { id: "affiche_dechiree", label: "Affiche Déchirée ou Manquante (État Moyen)", baseEtat: "MOYEN", color: "bg-yellow-100 text-yellow-800 border-yellow-300" },
  { id: "materiel_sale", label: "Matériel Sale / Poussiéreux (État Moyen)", baseEtat: "MOYEN", color: "bg-yellow-100 text-yellow-800 border-yellow-300" },
  { id: "fixation_defaillante", label: "Fixation Défaillante (État Moyen)", baseEtat: "MOYEN", color: "bg-yellow-100 text-yellow-800 border-yellow-300" },
] as const;

/** Constat coché d'office : sans problème signalé, le matériel est bon. */
export const CONSTAT_TOUT_BON = "tout_bon";

/** Nom enregistré quand la vérification porte sur l'ensemble du matériel (une par campagne et prestataire). */
export const NOM_MATERIEL_GENERIQUE = "Matériel Publicitaire";

/**
 * Coche ou décoche un constat : « Tout bon » efface les problèmes, un problème efface « Tout bon »,
 * et décocher le dernier problème ramène à « Tout bon ».
 */
export function basculerConstat(choisis: readonly string[], id: string): string[] {
  if (id === CONSTAT_TOUT_BON) return [CONSTAT_TOUT_BON];
  const problemes = choisis.filter((c) => c !== CONSTAT_TOUT_BON);
  if (!problemes.includes(id)) return [...problemes, id];
  const restants = problemes.filter((c) => c !== id);
  return restants.length === 0 ? [CONSTAT_TOUT_BON] : restants;
}

/** État calculé : le plus grave des constats cochés. */
export function etatSelonConstats(choisis: readonly string[]): EtatMateriel {
  const etats: string[] = CONSTATS_MATERIEL.filter((c) => choisis.includes(c.id)).map((c) => c.baseEtat);
  if (etats.includes("MAUVAIS")) return "MAUVAIS";
  return etats.includes("MOYEN") ? "MOYEN" : "BON";
}

/** Texte enregistré : « Panneau Cassé, Cadran Cassé - Observations: … ». */
export function descriptionConstats(choisis: readonly string[], observations: string): string {
  const constats = choisis
    .map((id) => CONSTATS_MATERIEL.find((c) => c.id === id)?.label.split(" (")[0])
    .filter(Boolean)
    .join(", ");
  return [constats, observations.trim()].filter(Boolean).join(" - Observations: ");
}
