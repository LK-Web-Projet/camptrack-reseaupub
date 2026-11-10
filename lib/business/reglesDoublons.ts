// Règles pures de détection des doublons (testables sans base).

/** Champs de la fiche gardée complétés par le doublon s'ils sont vides (jamais écrasés). */
export const CHAMPS_COMPLETABLES = [
  "type_panneau",
  "couleur",
  "marque",
  "modele",
  "plaque",
  "contrat_valide",
  "equipe_gps",
  "etat_vehicule",
  "score",
  "numero_momo",
  "nom_compte_momo",
] as const;

/** Téléphone réduit à une forme comparable : chiffres seuls, indicatif Bénin (229) retiré, anciens
 *  numéros à 8 chiffres préfixés de « 01 » (passage aux numéros à 10 chiffres). Renvoie null pour un
 *  contact trop court pour identifier une personne (ex. « 000 » des fiches de test). */
export function normaliserTelephone(contact: string | null | undefined): string | null {
  let chiffres = (contact ?? "").replace(/\D/g, "");
  if (chiffres.startsWith("00229")) chiffres = chiffres.slice(5);
  else if (chiffres.startsWith("229") && chiffres.length > 10) chiffres = chiffres.slice(3);
  if (chiffres.length === 8) chiffres = `01${chiffres}`;
  return chiffres.length >= 10 ? chiffres : null;
}
