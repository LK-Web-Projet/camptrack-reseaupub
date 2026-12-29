/**
 * Vérifications du matériel commencées sur l'écran Capture (photos, constats, description), gardées sur
 * le téléphone jusqu'à leur enregistrement. Elles ne partent jamais seules : « Valider » peut entraîner
 * une pénalité sur un paiement, c'est toujours la personne qui le touche.
 */
import { operation } from "@/lib/business/envoiCapture";

export interface VerificationGardee {
  /** Compte, campagne et prestataire : une seule vérification en cours pour les trois. */
  id: string;
  /** Un autre compte du même téléphone ne doit pas la voir. */
  idUtilisateur: string;
  idCampagne: string;
  nomCampagne: string;
  prestataire: { id_prestataire: string; nom: string; prenom: string; plaque: string | null };
  /** `url` : photo déjà envoyée, pas de second envoi si « Valider » est à refaire. */
  photos: { fichier: File; url?: string }[];
  constats: string[];
  observations: string;
  /** Première photo (ISO). */
  commenceeLe: string;
}

// Base à part : ajouter une table à celle des envois demanderait une nouvelle version, qu'un onglet
// resté ouvert sur l'ancienne application ne saurait plus ouvrir
const BASE = "camptrack-verification";
const TABLE = "verifications";

export const idVerification = (idUtilisateur: string, idCampagne: string, idPrestataire: string) =>
  `${idUtilisateur}|${idCampagne}|${idPrestataire}`;

// Écritures l'une après l'autre : une sauvegarde en retard ne doit pas recréer une vérification effacée
let suite: Promise<unknown> = Promise.resolve();
function aLaSuite<T>(action: () => Promise<T>): Promise<T> {
  const resultat = suite.then(action);
  suite = resultat.catch(() => {});
  return resultat;
}

/** @returns false si le téléphone refuse (navigation privée, mémoire pleine). */
export async function garderVerification(v: VerificationGardee): Promise<boolean> {
  try {
    await aLaSuite(() => operation("readwrite", (t) => t.put(v), BASE, TABLE));
    return true;
  } catch {
    return false;
  }
}

export async function oublierVerification(id: string): Promise<void> {
  try {
    await aLaSuite(() => operation("readwrite", (t) => t.delete(id), BASE, TABLE));
  } catch {
    // Au pire elle est reproposée : le serveur refuse une seconde vérification
  }
}

/** Vérifications en cours de ce compte, de la plus ancienne à la plus récente. */
export async function listerVerifications(idUtilisateur: string): Promise<VerificationGardee[]> {
  try {
    const toutes = await aLaSuite(() => operation<VerificationGardee[]>("readonly", (t) => t.getAll(), BASE, TABLE));
    return toutes
      .filter((v) => v.idUtilisateur === idUtilisateur)
      .sort((a, b) => a.commenceeLe.localeCompare(b.commenceeLe));
  } catch {
    return [];
  }
}
