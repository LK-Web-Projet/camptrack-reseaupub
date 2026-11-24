/**
 * Dates et heures des campagnes, à l'heure du Bénin (UTC+1, sans heure d'été).
 *
 * Une campagne a un début et une fin à l'heure près (ex. 24/11 08:00 → 24/11 17:00). Les saisies se
 * font toujours en heure du Bénin, quel que soit le fuseau du navigateur, et sont envoyées au serveur
 * avec le décalage explicite (+01:00). Module sans dépendance serveur : utilisable dans les écrans.
 */

const MS_MINUTE = 60_000;
const MS_JOUR = 86_400_000;
const DECALAGE_BENIN = 3_600_000; // UTC+1
export const FUSEAU_BENIN = "Africa/Porto-Novo";

/**
 * Durée minimale (en minutes) de présence sur un jour pour que ce jour compte dans le paiement du
 * superviseur. 0 = chaque jour touché par la campagne compte, même pour une heure (règle validée le
 * 2026-11-24). Ex. 120 : un premier ou un dernier jour de moins de 2 h ne serait pas payé.
 */
export const SEUIL_MINUTES_JOUR = 0;

/** Numéro du jour (heure du Bénin) d'un instant. */
const numeroJour = (ms: number) => Math.floor((ms + DECALAGE_BENIN) / MS_JOUR);
/** Instant de minuit (heure du Bénin) du jour numéro n. */
const minuitDuJour = (n: number) => n * MS_JOUR - DECALAGE_BENIN;

/**
 * Premier et dernier jour travaillés (numéros de jour, heure du Bénin) d'une campagne datée à l'heure
 * près. Chaque jour du calendrier touché compte ; une fin pile à minuit ne compte pas le jour qui
 * commence. Avec un seuil, le premier / dernier jour est retiré s'il dure moins que le seuil, mais il
 * reste toujours au moins un jour.
 */
export function joursTravailles(
  debut: Date,
  fin: Date,
  seuilMinutes: number = SEUIL_MINUTES_JOUR
): { premier: number; dernier: number; nbJours: number } {
  const d = debut.getTime();
  const f = Math.max(fin.getTime(), d);
  let premier = numeroJour(d);
  // -1 ms : une fin à 00:00 pile appartient au jour précédent
  let dernier = Math.max(premier, numeroJour(f - 1));

  if (seuilMinutes > 0 && dernier > premier) {
    const minutesPremierJour = (minuitDuJour(premier + 1) - d) / MS_MINUTE;
    if (minutesPremierJour < seuilMinutes) premier++;
  }
  if (seuilMinutes > 0 && dernier > premier) {
    const minutesDernierJour = (f - minuitDuJour(dernier)) / MS_MINUTE;
    if (minutesDernierJour < seuilMinutes) dernier--;
  }
  return { premier, dernier, nbJours: dernier - premier + 1 };
}

/** Nombre de jours payés au superviseur pour une campagne (voir joursTravailles). */
export function nbJoursTravailles(debut: Date | string, fin: Date | string): number {
  return joursTravailles(new Date(debut), new Date(fin)).nbJours;
}

/** Valeur pour un <input type="datetime-local"> : "AAAA-MM-JJTHH:mm" en heure du Bénin. */
export function versSaisieBenin(valeur: string | Date | null | undefined): string {
  if (!valeur) return "";
  const t = new Date(valeur).getTime();
  if (Number.isNaN(t)) return "";
  return new Date(t + DECALAGE_BENIN).toISOString().slice(0, 16);
}

/** Saisie "AAAA-MM-JJTHH:mm" (heure du Bénin) → date ISO (UTC). null si la saisie est incomplète. */
export function depuisSaisieBenin(saisie: string | null | undefined): string | null {
  if (!saisie || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(saisie)) return null;
  const d = new Date(`${saisie}:00+01:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Combine un jour "AAAA-MM-JJ" et une heure "HH:mm" (heure du Bénin) → date ISO (UTC), ou null. */
export function combinerJourHeureBenin(jour: string, heure: string): string | null {
  return depuisSaisieBenin(`${jour}T${heure}`);
}

/** Jour "AAAA-MM-JJ" (heure du Bénin) d'un instant. Sert aussi à connaître « aujourd'hui » au Bénin. */
export function jourBenin(valeur: string | Date = new Date()): string {
  return new Date(new Date(valeur).getTime() + DECALAGE_BENIN).toISOString().slice(0, 10);
}

/**
 * Début (00:00) et fin (23:59:59.999) d'un jour "AAAA-MM-JJ" à l'heure du Bénin. À utiliser côté
 * serveur à la place de setHours(), qui coupe les journées à minuit UTC (01:00 au Bénin). null si le
 * jour est mal formé.
 */
export function bornesJourBenin(jour: string): { debut: Date; fin: Date } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) return null;
  const debut = new Date(`${jour}T00:00:00+01:00`);
  if (Number.isNaN(debut.getTime())) return null;
  return { debut, fin: new Date(debut.getTime() + MS_JOUR - 1) };
}

/** "24/11/2026 08:00" (heure du Bénin). Sans heure : "24/11/2026". */
export function formaterDateHeureBenin(valeur: string | Date | null | undefined, avecHeure = true): string {
  if (!valeur) return "-";
  const d = new Date(valeur);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("fr-FR", {
    timeZone: FUSEAU_BENIN,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(avecHeure ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}
