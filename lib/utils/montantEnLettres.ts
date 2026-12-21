/**
 * Écrit un montant entier en toutes lettres (orthographe traditionnelle), pour les documents à signer :
 * « Vingt mille francs CFA ». Les décimales sont arrondies : le franc CFA n'a pas de centimes.
 */

const UNITES = [
  "zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf",
  "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize",
];
const DIZAINES = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante"];

/**
 * 0 à 99. `final` : le nombre termine l'expression (ou précède « million(s) » / « milliard(s) »),
 * ce qui fait prendre un « s » à quatre-vingts.
 */
function moinsDeCent(n: number, final: boolean): string {
  if (n <= 16) return UNITES[n];
  if (n < 20) return `dix-${UNITES[n - 10]}`;
  if (n < 70) {
    const d = Math.floor(n / 10);
    const u = n % 10;
    if (u === 0) return DIZAINES[d];
    if (u === 1) return `${DIZAINES[d]} et un`;
    return `${DIZAINES[d]}-${UNITES[u]}`;
  }
  if (n < 80) {
    // 70 à 79 : soixante-dix, soixante et onze, soixante-douze…
    const r = n - 60;
    if (r === 11) return "soixante et onze";
    return `soixante-${moinsDeCent(r, final)}`;
  }
  // 80 à 99
  const r = n - 80;
  if (r === 0) return final ? "quatre-vingts" : "quatre-vingt";
  return `quatre-vingt-${moinsDeCent(r, final)}`;
}

/** 0 à 999 (0 donne une chaîne vide). */
function moinsDeMille(n: number, final: boolean): string {
  const c = Math.floor(n / 100);
  const r = n % 100;
  const parties: string[] = [];
  if (c === 1) parties.push("cent");
  else if (c > 1) parties.push(r === 0 && final ? `${UNITES[c]} cents` : `${UNITES[c]} cent`);
  if (r > 0) parties.push(moinsDeCent(r, final));
  return parties.join(" ");
}

/** Nombre entier positif en lettres, en minuscules (« vingt mille »). */
export function nombreEnLettres(valeur: number): string {
  const n = Math.round(Math.abs(valeur));
  if (n === 0) return "zéro";

  const milliards = Math.floor(n / 1_000_000_000);
  const millions = Math.floor((n % 1_000_000_000) / 1_000_000);
  const milliers = Math.floor((n % 1_000_000) / 1000);
  const reste = n % 1000;

  const parties: string[] = [];
  // Million et milliard sont des noms : le nombre qui les précède garde son « s » (deux cents millions).
  if (milliards > 0) parties.push(`${moinsDeMille(milliards, true)} milliard${milliards > 1 ? "s" : ""}`);
  if (millions > 0) parties.push(`${moinsDeMille(millions, true)} million${millions > 1 ? "s" : ""}`);
  // Mille est invariable et ne prend pas « un » devant ; le nombre qui le précède perd son « s ».
  if (milliers === 1) parties.push("mille");
  else if (milliers > 1) parties.push(`${moinsDeMille(milliers, false)} mille`);
  if (reste > 0) parties.push(moinsDeMille(reste, true));

  return parties.join(" ");
}

/** Montant en francs CFA, avec majuscule : « Vingt mille francs CFA ». */
export function montantEnLettres(montant: number): string {
  const n = Math.round(Math.abs(montant));
  const lettres = nombreEnLettres(n);
  const devise = n > 1 ? "francs CFA" : "franc CFA";
  // « un million de francs », « deux milliards de francs » : « de » après un million/milliard rond
  const liaison = /(million|milliard)s?$/.test(lettres) ? " de" : "";
  const texte = `${lettres}${liaison} ${devise}`;
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}
