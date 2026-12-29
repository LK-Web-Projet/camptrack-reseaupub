/**
 * Dernières listes de l'écran Capture (campagnes, prestataires) gardées sur le téléphone, par compte :
 * sans réseau, le superviseur continue avec elles. Un refus du serveur (droit retiré, campagne plus à
 * soi) n'est pas une panne : la liste gardée est alors effacée et n'est jamais affichée.
 */

const PREFIXE = "capture.liste";

// Repli quand le téléphone refuse localStorage (navigation privée) : valable tant que l'app reste ouverte
const memoire = new Map<string, string>();

const cleDe = (idUtilisateur: string, nom: string) => `${PREFIXE}.${idUtilisateur}.${nom}`;

function lire(cle: string): string | null {
  try {
    return localStorage.getItem(cle) ?? memoire.get(cle) ?? null;
  } catch {
    return memoire.get(cle) ?? null;
  }
}

function ecrire(cle: string, valeur: string) {
  memoire.set(cle, valeur);
  try {
    localStorage.setItem(cle, valeur);
  } catch {
    // Une ancienne version restée sur le téléphone passerait avant la nouvelle
    try { localStorage.removeItem(cle); } catch { /* pas de mémoire du tout */ }
  }
}

function effacer(cle: string) {
  memoire.delete(cle);
  try {
    localStorage.removeItem(cle);
  } catch {
    // Rien n'a pu être écrit non plus
  }
}

/** Refus du serveur : réessayer avec la liste gardée n'aurait pas de sens. */
export class RefusListe extends Error {}

const estRefus = (statut: number) => statut >= 400 && statut < 500 && statut !== 408 && statut !== 429;

export interface ListeChargee<T> {
  valeurs: T[];
  /** Date (ISO) de la liste gardée ; null si elle vient d'arriver du serveur. */
  gardeeLe: string | null;
}

/**
 * Demande la liste au serveur et la garde ; en cas de coupure ou de panne, rend la dernière gardée.
 * @throws RefusListe si le serveur refuse, Error si rien n'est gardé.
 */
export async function chargerListe<T>(
  idUtilisateur: string,
  nom: string,
  demander: () => Promise<Response>,
  extraire: (donnees: Record<string, unknown>) => T[] | undefined
): Promise<ListeChargee<T>> {
  const cle = cleDe(idUtilisateur, nom);
  try {
    const res = await demander();
    if (estRefus(res.status)) {
      effacer(cle);
      const donnees = await res.json().catch(() => ({}));
      throw new RefusListe(donnees.message || donnees.error || "Accès refusé");
    }
    if (!res.ok) throw new Error(`Erreur ${res.status}`);
    const valeurs = extraire(await res.json()) ?? [];
    ecrire(cle, JSON.stringify({ le: new Date().toISOString(), valeurs }));
    return { valeurs, gardeeLe: null };
  } catch (erreur) {
    if (erreur instanceof RefusListe) throw erreur;
    const garde = lire(cle);
    if (!garde) throw erreur;
    const { le, valeurs } = JSON.parse(garde) as { le: string; valeurs: T[] };
    return { valeurs, gardeeLe: le };
  }
}

export const nomListePrestataires = (idCampagne: string, type: string) => `prestataires.${idCampagne}.${type}`;

/** Efface les prestataires des campagnes qui ne sont plus proposées à ce compte. */
export function oublierAutresCampagnes(idUtilisateur: string, idsCampagnes: string[]) {
  const debut = cleDe(idUtilisateur, "prestataires.");
  let cles = [...memoire.keys()];
  try {
    cles = [...new Set([...cles, ...Object.keys(localStorage)])];
  } catch {
    // Seulement le repli en mémoire
  }
  for (const cle of cles) {
    if (cle.startsWith(debut) && !idsCampagnes.some((id) => cle.startsWith(`${debut}${id}.`))) effacer(cle);
  }
}
