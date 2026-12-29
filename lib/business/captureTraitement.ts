/**
 * Traitement des photos de la boîte de réception (page « Photos à traiter », puis agent IA) : règles
 * sans accès à la base, pour savoir si une sélection de photos peut recevoir une action.
 */

/** Ce que le bureau (ou l'agent) fait d'une sélection de photos capturées. */
export const ACTIONS_TRAITEMENT = ["PHOTO_TERRAIN", "AFFICHE_PRESTATAIRE", "DEJA_SAISIE", "REJETER"] as const;
export type ActionTraitement = (typeof ACTIONS_TRAITEMENT)[number];

/** Statuts d'une photo qui attend encore une décision. */
export const STATUTS_A_TRAITER = ["EN_ATTENTE", "A_VERIFIER"] as const;

/** Motif d'une photo terrain retirée par la personne avant « Terminer » (écran Capture). */
export const MOTIF_RETRAIT_AUTEUR = "Retirée par l'auteur";

/** Une seule saisie de photo terrain regroupe au plus ce nombre de photos. */
export const MAX_PHOTOS_PAR_TRAITEMENT = 20;

/**
 * Ce que la personne a confirmé sur son téléphone pour une série de photos terrain (campagnes avec
 * véhicule), rangé dans `photos_capturees.proposition` : le bureau le retrouve prérempli, le corrige
 * au besoin, puis valide. Toutes les photos d'un même « Valider » portent le même id_serie.
 */
export type PropositionPhotoTerrain = {
  id_serie: string;
  lieu_nom: string;
  lieu_ville: string;
  objet: string | null;
};

/** Lit le champ JSON `proposition` ; null s'il est vide ou n'a pas la forme attendue. */
export function lirePropositionPhotoTerrain(valeur: unknown): PropositionPhotoTerrain | null {
  if (!valeur || typeof valeur !== "object") return null;
  const v = valeur as Record<string, unknown>;
  if (typeof v.id_serie !== "string" || typeof v.lieu_nom !== "string") return null;
  return {
    id_serie: v.id_serie,
    lieu_nom: v.lieu_nom,
    lieu_ville: typeof v.lieu_ville === "string" ? v.lieu_ville : "",
    objet: typeof v.objet === "string" ? v.objet : null,
  };
}

interface CaptureSelection {
  id_capture: string;
  id_campagne: string;
  statut: string;
}

/**
 * Message d'erreur si la sélection ne peut pas recevoir l'action, sinon null.
 * - toutes les photos demandées existent et attendent encore une décision ;
 * - une saisie (photo terrain, affiche) ne mélange pas deux campagnes ;
 * - une affiche de prestataire = une seule photo (une affiche par affectation).
 */
export function erreurSelection(
  idsDemandes: readonly string[],
  captures: readonly CaptureSelection[],
  action: ActionTraitement
): string | null {
  if (idsDemandes.length === 0) return "Aucune photo sélectionnée";
  const trouvees = new Set(captures.map((c) => c.id_capture));
  if (idsDemandes.some((id) => !trouvees.has(id))) return "Certaines photos sélectionnées sont introuvables";
  if (captures.some((c) => !(STATUTS_A_TRAITER as readonly string[]).includes(c.statut))) {
    return "Certaines photos sélectionnées ont déjà été traitées";
  }
  const creeUneSaisie = action === "PHOTO_TERRAIN" || action === "AFFICHE_PRESTATAIRE";
  if (creeUneSaisie && new Set(captures.map((c) => c.id_campagne)).size > 1) {
    return "Les photos sélectionnées doivent appartenir à la même campagne";
  }
  if (action === "AFFICHE_PRESTATAIRE" && captures.length !== 1) {
    return "Une affiche de prestataire se traite photo par photo : sélectionnez une seule photo";
  }
  return null;
}
