/**
 * Fiche de suivi terrain (rapport client des services sans véhicule) : champs saisis par la personne
 * qui génère le rapport, enregistrés en base (table fiches_suivi_campagne, une ligne par campagne).
 * Partagé entre l'API (validation), le formulaire et le PDF.
 */

export const FLUX_VALEURS = ["FAIBLE", "MOYEN", "ELEVE"] as const;
export type Flux = (typeof FLUX_VALEURS)[number];
export const FLUX_LIBELLES: Record<Flux, string> = { FAIBLE: "Faible", MOYEN: "Moyen", ELEVE: "Élevé" };

export const CHAMPS_TEXTE_FICHE = [
    "heure_debut",
    "heure_fin",
    "itineraire",
    "materiel",
    "etat_avant",
    "etat_apres",
    "visibilite",
    "reaction_public",
    "incidents",
    "recommandations",
    "retards",
    "commentaire",
] as const;
export type ChampTexteFiche = (typeof CHAMPS_TEXTE_FICHE)[number];

export type FicheSaisie = Partial<Record<ChampTexteFiche, string | null>> & { flux?: Flux | null };

export const LONGUEUR_MAX_CHAMP = 2000;

/** Nettoie une saisie venant du client : champs connus uniquement, textes coupés, vides → null. */
export function normaliserSaisie(brut: unknown): Required<FicheSaisie> {
    const src = (brut && typeof brut === "object" ? brut : {}) as Record<string, unknown>;
    const sortie = {} as Record<string, string | null>;
    for (const champ of CHAMPS_TEXTE_FICHE) {
        const v = src[champ];
        const t = typeof v === "string" ? v.trim().slice(0, LONGUEUR_MAX_CHAMP) : "";
        sortie[champ] = t || null;
    }
    const flux = typeof src.flux === "string" && (FLUX_VALEURS as readonly string[]).includes(src.flux) ? (src.flux as Flux) : null;
    return { ...(sortie as Required<Record<ChampTexteFiche, string | null>>), flux };
}

/** Vrai si au moins un champ est renseigné. */
export const saisieRenseignee = (s: FicheSaisie | null | undefined) =>
    !!s && (!!s.flux || CHAMPS_TEXTE_FICHE.some((c) => !!s[c]?.trim()));
