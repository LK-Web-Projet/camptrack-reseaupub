/**
 * Périodes des rapports (jour, semaine, mois, durée) à l'heure du Bénin.
 *
 * Les périodes se calculent sur des jours "AAAA-MM-JJ" à l'heure du Bénin, avec des dates UTC à
 * minuit pour l'arithmétique : le résultat ne dépend pas du fuseau du serveur. Avant, date-fns
 * (startOfDay, endOfWeek...) suivait le fuseau du conteneur (UTC) et coupait les journées à 01:00 au
 * Bénin : une photo prise entre 00:00 et 01:00 tombait dans le rapport de la veille.
 *
 * Utilisé par le rapport photos terrain (app/api/photos-terrain/rapport/route.ts) ; sorti de la route
 * pour pouvoir être testé (un fichier de route Next.js n'exporte que ses méthodes HTTP).
 */
import { bornesJourBenin, jourBenin } from "@/lib/utils/dateHeureBenin";

export type Periode = { debut: Date; fin: Date };

/** Jour Bénin d'une date reçue : "AAAA-MM-JJ" gardé tel quel, sinon converti à l'heure du Bénin. */
export function versJour(valeur: string | Date): string {
  if (typeof valeur === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valeur)) return valeur;
  return jourBenin(valeur);
}

const jourUtc = (jour: string) => new Date(`${jour}T00:00:00Z`);
const versTexte = (d: Date) => d.toISOString().slice(0, 10);

export function ajouterJours(jour: string, n: number): string {
  const d = jourUtc(jour);
  d.setUTCDate(d.getUTCDate() + n);
  return versTexte(d);
}

/** Comme addMonths de date-fns : le 31/01 + 1 mois donne le 28 (ou 29)/02, pas début mars. */
export function ajouterMois(jour: string, n: number): string {
  const [annee, mois, j] = jour.split("-").map(Number);
  const dernierDuMois = new Date(Date.UTC(annee, mois - 1 + n + 1, 0)).getUTCDate();
  return versTexte(new Date(Date.UTC(annee, mois - 1 + n, Math.min(j, dernierDuMois))));
}

/** Du premier jour 00:00 au dernier jour 23:59:59.999, heure du Bénin. */
export function periode(premier: string, dernier: string): Periode {
  return { debut: bornesJourBenin(premier)!.debut, fin: bornesJourBenin(dernier)!.fin };
}

// Fenêtre "mensuelle" alignée sur le jour de départ de `anchor` (ex. la date de début d'une
// campagne démarrée le 24 juillet -> périodes 24/07→24/08, 24/08→24/09, ...) plutôt que sur le
// mois calendaire, pour que le rapport suive le rythme réel de la campagne et non le calendrier.
export function getAnchoredMonthRange(jourRef: string, anchor: Date): Periode {
  const ancre = versJour(anchor);
  const [aR, mR] = jourRef.split("-").map(Number);
  const [aA, mA] = ancre.split("-").map(Number);
  const diff = (aR - aA) * 12 + (mR - mA);
  let debut = ajouterMois(ancre, diff);
  if (debut > jourRef) debut = ajouterMois(ancre, diff - 1);
  return periode(debut, ajouterJours(ajouterMois(debut, 1), -1));
}

export function getDateRange(type: string, dateRef: string, anchor?: Date): Periode {
  const jour = versJour(dateRef);
  switch (type) {
    case "hebdomadaire": {
      // Semaine du lundi au dimanche
      const decalage = (jourUtc(jour).getUTCDay() + 6) % 7;
      const lundi = ajouterJours(jour, -decalage);
      return periode(lundi, ajouterJours(lundi, 6));
    }
    case "mensuel": {
      if (anchor) return getAnchoredMonthRange(jour, anchor);
      const premier = `${jour.slice(0, 7)}-01`;
      return periode(premier, ajouterJours(ajouterMois(premier, 1), -1));
    }
    case "journalier":
    default:
      return periode(jour, jour);
  }
}
