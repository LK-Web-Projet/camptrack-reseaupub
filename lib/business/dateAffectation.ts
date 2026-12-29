import { nbJoursTravailles } from "@/lib/utils/dateHeureBenin";

/**
 * Date de début de travail d'une affectation (PrestataireCampagne.date_creation), règle validée avec
 * l'utilisateur le 2026-12-04 : un prestataire ne peut pas travailler avant le début de la campagne.
 * - affecté AVANT le début de la campagne → début de la campagne (date et heure) ;
 * - affecté après le début → moment de l'affectation.
 *
 * Date de fin (règle précisée par l'utilisateur le 2026-12-04) : début de l'affectation + durée de la
 * campagne, voir computeAssignmentEndDate (appelé avec debutAffectation(...) comme point de départ).
 */
export function debutAffectation(dateDebutCampagne: Date | string, maintenant: Date = new Date()): Date {
  const debut = new Date(dateDebutCampagne);
  if (Number.isNaN(debut.getTime())) return maintenant;
  return debut.getTime() > maintenant.getTime() ? debut : maintenant;
}

/**
 * Date de fin d'une affectation : `depart` (début de l'affectation) + durée de la campagne en jours,
 * bornes incluses (15/06 → 15/07 = 31 jours). Sans dates de campagne : date de fin de la campagne.
 * Déplacé depuis app/api/campagnes/[id]/prestataires/route.ts pour servir aussi au renouvellement.
 */
export function computeAssignmentEndDate(campagneDateDebut?: Date | string | null, campagneDateFin?: Date | string | null, depart?: Date): string | null {
    // Si les dates de campagne sont manquantes, retourner la date de fin fournie (ou null)
    if (!campagneDateDebut || !campagneDateFin) {
        return campagneDateFin ? new Date(campagneDateFin).toISOString() : null;
    }

    const now = depart ? new Date(depart) : new Date();
    const msPerDay = 24 * 60 * 60 * 1000;
    const start = new Date(campagneDateDebut);
    const end = new Date(campagneDateFin);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end.getTime() < start.getTime()) {
        return Number.isNaN(end.getTime()) ? null : end.toISOString();
    }

    // Jours du calendrier du Bénin touchés par la campagne, bornes incluses (même règle que les jours
    // payés au superviseur : une fin pile à minuit ne compte pas le jour qui commence). Avant :
    // setHours(0) à l'heure du serveur, qui donnait un résultat différent en prod (UTC) et en dev (UTC+1).
    const diffDays = nbJoursTravailles(start, end);
    // Le Bénin n'a pas d'heure d'été : un jour = 24 h exactement
    return new Date(now.getTime() + diffDays * msPerDay).toISOString();
}
