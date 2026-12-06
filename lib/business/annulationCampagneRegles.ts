/**
 * Partie sans dépendance serveur de l'annulation d'une campagne (voir annulationCampagne.ts) :
 * utilisable par l'écran de confirmation comme par l'API.
 */

export interface ApercuAnnulation {
  id_campagne: string;
  nom_campagne: string;
  statut: string;
  affectations_annulees: number;
  prestataires_liberes: number;
  paiements_prestataires_annules: { nombre: number; montant: number };
  paiements_prestataires_conserves: { nombre: number; montant_verse: number };
  paiements_superviseur_annules: { nombre: number; montant: number };
  renouvellements: { id_campagne: string; nom_campagne: string; status: string }[];
  /** Raisons qui empêchent l'annulation (vide = annulation possible). */
  bloquants: string[];
}

/** Comparaison tolérante sur la forme (majuscules, accents, tirets, espaces), stricte sur le fond. */
export function normaliserNom(nom: string): string {
  return nom
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function confirmationAnnulationValide(nomCampagne: string, saisie: unknown): boolean {
  return typeof saisie === "string" && saisie.trim() !== "" && normaliserNom(saisie) === normaliserNom(nomCampagne);
}
