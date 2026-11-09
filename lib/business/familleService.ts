// Règles de famille des services — sans accès base, utilisable côté client comme côté API.

// Famille attribuée par défaut : les services dont les prestataires sont interchangeables.
// TRICYCLE, MINIBUS et VTC sont chacun isolés dans leur propre famille (voir la migration
// 20261109102447_prestataires_polyvalents).
export const FAMILLE_POLYVALENTE = "POLYVALENT";

export const FAMILLES_SUGGEREES = [FAMILLE_POLYVALENTE, "TRICYCLE", "MINIBUS", "VTC"];

/** Famille saisie librement par l'admin → forme canonique ("mini bus" → "MINI_BUS"). */
export function normaliserFamille(valeur: string | null | undefined): string {
  const famille = (valeur ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return famille || FAMILLE_POLYVALENTE;
}

/** Un prestataire peut recevoir un service secondaire seulement s'il est de la même famille que son
 *  service principal. */
export function famillesCompatibles(famillePrincipale: string, familleSecondaire: string): boolean {
  return normaliserFamille(famillePrincipale) === normaliserFamille(familleSecondaire);
}
