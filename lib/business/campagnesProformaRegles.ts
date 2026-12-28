/**
 * Règles des campagnes envoyées par Proforma (sans accès à la base : utilisables dans les écrans et
 * vérifiées par les tests). Le traitement complet est dans lib/business/campagnesProforma.ts.
 *
 * Décisions du 2026-12-23 (plan côté Proforma : docs/plan-campagnes-camptrack.md) :
 * - une campagne par service et par durée ; nom « Nom de la campagne (Service) » composé par Proforma ;
 * - durée en SEMAINE / MOIS : la fin se déduit du début (2 semaines = début + 14 jours ; 1 mois = même
 *   jour le mois suivant, du 10 janvier au 10 février) ;
 * - durée en JOUR : nombre de jours de déploiement, pas forcément à la suite (5 jours sur un mois,
 *   dimanche compris) → aucune fin calculée, la période se saisit ;
 * - sans date (ou durée en jours sans fin) : la campagne attend dans « Campagnes à planifier » ;
 * - lieu « À définir » et gestionnaire choisis ensuite dans CampTrack.
 */

import { z } from "zod";

/** Lieu mis par défaut (créé par la migration campagnes_depuis_proforma). */
export const LIEU_A_DEFINIR_ID = "lieu_a_definir";

export const UNITES_DUREE = ["JOUR", "SEMAINE", "MOIS"] as const;
export type UniteDuree = (typeof UNITES_DUREE)[number];

const DECALAGE_BENIN = 3_600_000; // UTC+1, sans heure d'été
const MS_JOUR = 86_400_000;

/**
 * Fin d'une campagne déduite de son début et de sa durée (même heure, heure du Bénin). null pour une
 * durée en jours (jours de déploiement non successifs) ou sans durée.
 */
export function finSelonDuree(debut: Date, duree: number | null | undefined, unite: UniteDuree | null | undefined): Date | null {
  if (!duree || duree <= 0 || !unite || unite === "JOUR") return null;
  if (unite === "SEMAINE") return new Date(debut.getTime() + duree * 7 * MS_JOUR);
  // MOIS : même jour N mois plus tard (31 janvier + 1 mois → 28 ou 29 février), calcul à l'heure du Bénin.
  const local = new Date(debut.getTime() + DECALAGE_BENIN);
  const annee = local.getUTCFullYear();
  const mois = local.getUTCMonth() + duree;
  const dernierJour = new Date(Date.UTC(annee, mois + 1, 0)).getUTCDate();
  const jour = Math.min(local.getUTCDate(), dernierJour);
  const fin = Date.UTC(annee, mois, jour, local.getUTCHours(), local.getUTCMinutes(), local.getUTCSeconds(), local.getUTCMilliseconds());
  return new Date(fin - DECALAGE_BENIN);
}

/** « 5 jours », « 2 semaines », « 1 mois » ; '' sans durée. */
export function libelleDuree(duree: number | null | undefined, unite: UniteDuree | null | undefined): string {
  if (!duree || !unite) return "";
  if (unite === "MOIS") return `${duree} mois`;
  const mot = unite === "SEMAINE" ? "semaine" : "jour";
  return `${duree} ${mot}${duree > 1 ? "s" : ""}`;
}

/** Texte comparable : sans accents, sans majuscules, espaces réduits (recherche d'un client par nom). */
export function normaliserTexte(texte: string | null | undefined): string {
  return (texte ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const texteFacultatif = z
  .string()
  .trim()
  .max(300)
  .nullish()
  .transform((v) => v || null);

const entierFacultatif = z.number().int().min(0).nullish().transform((v) => v ?? null);

/** Client tel que Proforma l'envoie (Proforma est la source des clients). */
export const clientProformaSchema = z.object({
  id: z.string().trim().min(1).max(100),
  nom: z.string().trim().min(1).max(200),
  email: texteFacultatif,
  telephone: texteFacultatif,
  adresse: texteFacultatif,
});
export type ClientProforma = z.infer<typeof clientProformaSchema>;

const dateIso = z
  .string()
  .datetime({ offset: true })
  .nullish()
  .transform((v) => (v ? new Date(v) : null));

/** Campagne envoyée par Proforma (création, ou mise à jour si la même clé revient). */
export const envoiCampagneSchema = z
  .object({
    /** Clé de l'envoi, fixée par Proforma (même valeur à chaque reprise) : jamais deux campagnes. */
    cle: z.string().trim().min(10).max(200),
    proforma: z.object({ id: z.string().trim().min(1).max(100), numero: texteFacultatif }),
    client: clientProformaSchema,
    id_service: z.string().trim().min(1),
    nom_campagne: z.string().trim().min(2).max(250),
    quantite_service: entierFacultatif,
    nbr_prestataire: entierFacultatif,
    type_campagne: z.enum(["MASSE", "PROXIMITE"]),
    duree: z
      .object({ valeur: z.number().int().positive().max(1000), unite: z.enum(UNITES_DUREE) })
      .nullish()
      .transform((v) => v ?? null),
    date_debut: dateIso,
    date_fin: dateIso,
  })
  .refine((v) => !v.date_fin || !v.date_debut || v.date_fin.getTime() > v.date_debut.getTime(), {
    message: "La fin de la campagne doit être après son début.",
    path: ["date_fin"],
  });
export type EnvoiCampagne = z.infer<typeof envoiCampagneSchema>;

/**
 * Période d'une campagne envoyée : la fin donnée, sinon celle déduite de la durée. null si l'on ne peut
 * pas encore dater la campagne (pas de début, ou durée en jours sans fin) : elle sera « à planifier ».
 */
export function periodeEnvoi(envoi: Pick<EnvoiCampagne, "date_debut" | "date_fin" | "duree">): { debut: Date; fin: Date } | null {
  if (!envoi.date_debut) return null;
  const fin = envoi.date_fin ?? finSelonDuree(envoi.date_debut, envoi.duree?.valeur, envoi.duree?.unite);
  if (!fin || fin.getTime() <= envoi.date_debut.getTime()) return null;
  return { debut: envoi.date_debut, fin };
}

/** Ce que Proforma peut encore changer sur une campagne déjà créée (jamais dates, lieu, gestionnaire). */
export interface ChampsModifiables {
  nom_campagne: string;
  quantite_service: number | null;
  nbr_prestataire: number | null;
  type_campagne: "MASSE" | "PROXIMITE" | null;
  duree_prevue: number | null;
  unite_duree: UniteDuree | null;
}

export function champsDepuisEnvoi(envoi: EnvoiCampagne): ChampsModifiables {
  return {
    nom_campagne: envoi.nom_campagne,
    quantite_service: envoi.quantite_service,
    nbr_prestataire: envoi.nbr_prestataire,
    type_campagne: envoi.type_campagne,
    duree_prevue: envoi.duree?.valeur ?? null,
    unite_duree: envoi.duree?.unite ?? null,
  };
}

/** Champs qui diffèrent entre la campagne et l'envoi (vide : rien à changer). */
export function champsChanges(actuel: ChampsModifiables, voulu: ChampsModifiables): (keyof ChampsModifiables)[] {
  return (Object.keys(voulu) as (keyof ChampsModifiables)[]).filter((k) => (actuel[k] ?? null) !== (voulu[k] ?? null));
}

/**
 * Proforma peut-elle encore modifier ou annuler une campagne déjà créée ? Seulement tant qu'elle est
 * « Planifiée » : en cours, terminée ou annulée, on ne fait que prévenir les responsables.
 */
export function modifiableParProforma(statut: string): boolean {
  return statut === "PLANIFIEE";
}

export const LIBELLES_CHAMPS: Record<keyof ChampsModifiables, string> = {
  nom_campagne: "nom",
  quantite_service: "quantité",
  nbr_prestataire: "nombre de prestataires",
  type_campagne: "type",
  duree_prevue: "durée",
  unite_duree: "durée",
};
