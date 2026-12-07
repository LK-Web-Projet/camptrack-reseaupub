/**
 * Règles de la « Fin de mission sur toute la série » (décision du 2026-12-07) : désinstaller en une fois
 * un prestataire de la campagne d'origine et de ses renouvellements.
 * Fonctions pures, sans base de données (testées dans desinstallationSerieRegles.test.ts).
 */

export interface AffectationSerie {
  id_campagne: string;
  nom_campagne: string;
  status_campagne: string; // PLANIFIEE | EN_COURS | TERMINEE | ANNULEE
  date_debut: Date;
  date_fin: Date;
  status_affectation: string | null;
  date_desinstallation: Date | null;
}

export type RaisonIgnoree = "DEJA_DESINSTALLEE" | "CAMPAGNE_ANNULEE" | "AFFECTATION_ANNULEE" | "CAMPAGNE_EN_COURS";

export interface PlanDesinstallationSerie {
  /** Affectations à désinstaller, de la plus ancienne à la plus récente (date de fin). */
  aDesinstaller: AffectationSerie[];
  ignorees: { affectation: AffectationSerie; raison: RaisonIgnoree }[];
  /** Campagne qui porte le paiement unique de la série : la dernière désinstallée (choix (a)). */
  id_campagne_paiement: string | null;
}

/** Même règle que la désinstallation unitaire : campagne TERMINEE ou date de fin passée. */
export const campagneTerminee = (a: Pick<AffectationSerie, "status_campagne" | "date_fin">, maintenant: Date) =>
  a.status_campagne === "TERMINEE" || a.date_fin.getTime() < maintenant.getTime();

export function planDesinstallationSerie(affectations: AffectationSerie[], maintenant: Date): PlanDesinstallationSerie {
  const aDesinstaller: AffectationSerie[] = [];
  const ignorees: PlanDesinstallationSerie["ignorees"] = [];

  for (const a of affectations) {
    let raison: RaisonIgnoree | null = null;
    if (a.date_desinstallation) raison = "DEJA_DESINSTALLEE";
    else if (a.status_campagne === "ANNULEE") raison = "CAMPAGNE_ANNULEE";
    else if (a.status_affectation === "ANNULE") raison = "AFFECTATION_ANNULEE";
    else if (!campagneTerminee(a, maintenant)) raison = "CAMPAGNE_EN_COURS";

    if (raison) ignorees.push({ affectation: a, raison });
    else aDesinstaller.push(a);
  }

  aDesinstaller.sort(
    (x, y) =>
      x.date_fin.getTime() - y.date_fin.getTime() ||
      x.date_debut.getTime() - y.date_debut.getTime() ||
      x.id_campagne.localeCompare(y.id_campagne)
  );

  return {
    aDesinstaller,
    ignorees,
    id_campagne_paiement: aDesinstaller.length > 0 ? aDesinstaller[aDesinstaller.length - 1].id_campagne : null,
  };
}
