/**
 * Photos de l'écran Capture gardées sur le téléphone tant que le serveur ne les a pas reçues
 * (IndexedDB) : une coupure de réseau, ou l'écran fermé trop tôt, ne les fait plus perdre.
 */

/** Refus que réessayer ne changera pas (photo invalide, campagne annulée ou plus à soi…). */
const REFUS_DEFINITIFS = new Set([400, 403, 404, 413]);

/** Les autres échecs (réseau, session, serveur en panne ou occupé) sont réessayés automatiquement. */
export function estRefusDefinitif(statutHttp: number): boolean {
  return REFUS_DEFINITIFS.has(statutHttp);
}

export interface EnvoiGarde {
  /** Identifiant de la photo, aussi donné au serveur : un second envoi ne crée pas de doublon. */
  id: string;
  /** Compte qui a pris la photo : un autre compte du même téléphone ne doit pas l'envoyer. */
  idUtilisateur: string;
  fichier: File;
  datePrise: string;
  idCampagne: string;
  type: string;
  idPrestataire: string | null;
  /** Position au moment de la prise, pas au moment de l'envoi. */
  position: { latitude: number; longitude: number; precision: number } | null;
}

const BASE = "camptrack-capture";
const TABLE = "envois";

/** Une opération sur la mémoire du téléphone (par défaut, la table des envois). */
export function operation<T>(
  mode: IDBTransactionMode,
  action: (table: IDBObjectStore) => IDBRequest<T>,
  nomBase = BASE,
  nomTable = TABLE
): Promise<T> {
  return new Promise((resolve, reject) => {
    const ouverture = indexedDB.open(nomBase, 1);
    ouverture.onupgradeneeded = () => ouverture.result.createObjectStore(nomTable, { keyPath: "id" });
    ouverture.onerror = () => reject(ouverture.error);
    ouverture.onsuccess = () => {
      const base = ouverture.result;
      const transaction = base.transaction(nomTable, mode);
      const requete = action(transaction.objectStore(nomTable));
      // Fin de la transaction, et non de la requête : la photo est alors réellement écrite
      transaction.oncomplete = () => { base.close(); resolve(requete.result); };
      transaction.onabort = () => { base.close(); reject(transaction.error); };
    };
  });
}

/** Émis sur `window` quand une photo est gardée ou envoyée : le bandeau « Hors ligne » les compte. */
export const EVENEMENT_ENVOIS = "camptrack:envois";

function signaler() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENEMENT_ENVOIS));
}

/** @returns false si le téléphone refuse (navigation privée, mémoire pleine) : l'envoi continue sans filet. */
export async function garderEnvoi(envoi: EnvoiGarde): Promise<boolean> {
  try {
    await operation("readwrite", (t) => t.put(envoi));
    signaler();
    return true;
  } catch {
    return false;
  }
}

export async function oublierEnvoi(id: string): Promise<void> {
  try {
    await operation("readwrite", (t) => t.delete(id));
    signaler();
  } catch {
    // Au pire la photo est renvoyée : le serveur reconnaît son identifiant
  }
}

/** Photos en attente de ce compte, de la plus ancienne à la plus récente. */
export async function listerEnvois(idUtilisateur: string): Promise<EnvoiGarde[]> {
  try {
    const tous = await operation<EnvoiGarde[]>("readonly", (t) => t.getAll());
    return tous.filter((e) => e.idUtilisateur === idUtilisateur).sort((a, b) => a.datePrise.localeCompare(b.datePrise));
  } catch {
    return [];
  }
}
