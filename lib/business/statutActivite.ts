import type { Prisma } from "@prisma/client";

// Règle des 3 mois : un prestataire est ACTIF s'il a une affectation en cours ou récente (créée,
// terminée, ou dont la campagne s'est terminée il y a moins de 90 jours), ou s'il a été créé
// récemment sans aucune affectation. Le filtre, la liste et le détail passent tous par
// conditionPrestataireActif pour ne jamais se contredire.
export const DELAI_PASSIF_JOURS = 90;

const MS_PAR_JOUR = 24 * 60 * 60 * 1000;

export function conditionPrestataireActif(): Prisma.PrestataireWhereInput {
  const dateLimite = new Date(Date.now() - DELAI_PASSIF_JOURS * MS_PAR_JOUR);
  return {
    OR: [
      {
        affectations: {
          some: {
            OR: [
              { date_fin: { gte: dateLimite } },
              { date_creation: { gte: dateLimite } },
              { campagne: { date_fin: { gte: dateLimite } } },
              { campagne: { status: "EN_COURS" } },
            ],
          },
        },
      },
      {
        AND: [
          { affectations: { none: {} } },
          { created_at: { gte: dateLimite } },
        ],
      },
    ],
  };
}

export function conditionPrestatairePassif(): Prisma.PrestataireWhereInput {
  return { NOT: conditionPrestataireActif() };
}

type DateLike = Date | string;

interface DerniereAffectation {
  date_creation: DateLike;
  date_fin?: DateLike | null;
  campagne?: { nom_campagne?: string | null; date_fin?: DateLike | null; status?: string | null } | null;
}

/**
 * Ajoute statut_activite, jours_inactivite et la dernière campagne à un prestataire dont
 * `affectations` est trié par date_creation décroissante. `estActif` vient de
 * conditionPrestataireActif : le statut n'est jamais déduit de la seule dernière affectation.
 */
export function enrichirStatutActivite<T extends { created_at: DateLike; affectations?: DerniereAffectation[] }>(
  prestataire: T,
  estActif: boolean
) {
  const derniereAff = prestataire.affectations?.[0];
  const enCampagne = derniereAff?.campagne?.status === "EN_COURS";

  const dateDerniereActivite = new Date(
    derniereAff
      ? (derniereAff.date_fin ?? derniereAff.campagne?.date_fin ?? derniereAff.date_creation)
      : prestataire.created_at
  );
  const jours = Math.max(0, Math.floor((Date.now() - dateDerniereActivite.getTime()) / MS_PAR_JOUR));

  return {
    ...prestataire,
    statut_activite: (estActif ? "ACTIF" : "PASSIF") as "ACTIF" | "PASSIF",
    // Actif grâce à une affectation plus ancienne encore en cours : la dernière ne mesure pas l'inactivité.
    jours_inactivite: enCampagne || (estActif && jours > DELAI_PASSIF_JOURS) ? 0 : jours,
    derniere_campagne_date: derniereAff?.campagne?.date_fin || derniereAff?.date_creation || null,
    derniere_campagne_nom: derniereAff?.campagne?.nom_campagne || null,
  };
}
