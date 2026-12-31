/**
 * File d'attente hors ligne : saisies faites sans réseau, gardées sur l'appareil (IndexedDB) puis
 * envoyées au retour de la connexion. Les photos de Capture ont leur propre file (envoiCapture).
 */
import { ErreurReseau } from "@/lib/erreurReseau";
import { idLocal } from "@/lib/utils/idLocal";
import { operation } from "@/lib/business/envoiCapture";

/**
 * Seules saisies qui peuvent attendre. La route doit reconnaître `id_envoi` (sinon doublons). Jamais
 * ici : paiements, lots, affectations, désinstallations, annulations, rôles, qui dépendent de l'état
 * du serveur au moment du clic.
 */
const ROUTES_DIFFERABLES = {
  appel: "/api/appels",
} as const;

export type TypeAction = keyof typeof ROUTES_DIFFERABLES;

export interface ActionGardee {
  /** Aussi envoyé au serveur (`id_envoi`) : un second envoi est reconnu. */
  id: string;
  /** Compte qui a fait la saisie : un autre compte du même appareil ne doit pas l'envoyer. */
  idUtilisateur: string;
  type: TypeAction;
  libelle: string;
  /** Ce qui a été saisi, pour pouvoir le refaire si le serveur refuse. */
  detail: string;
  corps: Record<string, unknown>;
  creeeLe: string;
  /** Motif du refus du serveur : la saisie ne repart plus seule, mais reste visible. */
  refus?: string;
}

type ApiClient = (url: string, options?: RequestInit) => Promise<Response>;

/** Émis sur `window` : la file a changé / des saisies ont été reçues / envoi demandé par l'utilisateur. */
export const EVENEMENT_FILE = "camptrack:file";
export const EVENEMENT_FILE_ENVOYEE = "camptrack:file-envoyee";
export const EVENEMENT_FILE_ENVOYER = "camptrack:file-envoyer";

const signaler = (evenement: string) => window.dispatchEvent(new Event(evenement));

/** Réseau très lent : au-delà, la saisie est gardée. Sans risque, le serveur reconnaît un double envoi. */
const DELAI_ENVOI_MS = 15000;

const surFile = <T>(mode: IDBTransactionMode, action: (table: IDBObjectStore) => IDBRequest<T>) =>
  operation(mode, action, "camptrack-file", "actions");

async function garder(action: ActionGardee): Promise<void> {
  await surFile("readwrite", (t) => t.put(action));
  signaler(EVENEMENT_FILE);
}

export async function supprimerAction(id: string): Promise<void> {
  await surFile("readwrite", (t) => t.delete(id));
  signaler(EVENEMENT_FILE);
}

/** Saisies de ce compte encore sur l'appareil, de la plus ancienne à la plus récente. */
export async function listerActions(idUtilisateur: string): Promise<ActionGardee[]> {
  try {
    const toutes = await surFile<ActionGardee[]>("readonly", (t) => t.getAll());
    return toutes.filter((a) => a.idUtilisateur === idUtilisateur).sort((a, b) => a.creeeLe.localeCompare(b.creeeLe));
  } catch {
    return [];
  }
}

/** Remet une saisie refusée dans la file et demande l'envoi. */
export async function relancerAction(action: ActionGardee): Promise<void> {
  await garder({ ...action, refus: undefined });
  signaler(EVENEMENT_FILE_ENVOYER);
}

const estCoupure = (e: unknown) =>
  e instanceof ErreurReseau || (e instanceof DOMException && e.name === "TimeoutError");

/** Serveur éteint ou en redémarrage : réponse de nginx, l'application n'a rien dit. */
const estIndisponible = (statut: number) => [502, 503, 504].includes(statut);

/** Refus que réessayer ne changera pas. 401, 408 et 429 sont passagers. */
const estRefus = (statut: number) => statut >= 400 && statut < 500 && ![401, 408, 429].includes(statut);

function envoyer(apiClient: ApiClient, action: ActionGardee): Promise<Response> {
  return apiClient(ROUTES_DIFFERABLES[action.type], {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...action.corps, id_envoi: action.id }),
    signal: AbortSignal.timeout?.(DELAI_ENVOI_MS),
  });
}

/**
 * Envoie la saisie, ou la garde si le serveur est injoignable.
 * @returns la réponse du serveur (succès ou refus, à traiter par l'écran), ou null si elle est gardée.
 * @throws si l'appareil refuse de la garder : l'écran ne doit alors pas vider le formulaire.
 */
export async function envoyerOuGarder(
  apiClient: ApiClient,
  saisie: Pick<ActionGardee, "idUtilisateur" | "type" | "libelle" | "detail" | "corps">
): Promise<Response | null> {
  const action: ActionGardee = { ...saisie, id: idLocal(), creeeLe: new Date().toISOString() };
  let reponse: Response | null = null;
  try {
    reponse = await envoyer(apiClient, action);
    if (!estIndisponible(reponse.status)) return reponse;
  } catch (erreur) {
    if (!estCoupure(erreur)) throw erreur;
  }
  try {
    await garder(action);
  } catch {
    throw new ErreurReseau("Pas de connexion, et cet appareil refuse de garder la saisie. Réessayez avec du réseau.");
  }
  return null;
}

export interface BilanEnvoi {
  envoyees: number;
  refusees: number;
}

let enCours = false;

/** Envoie les saisies en attente de ce compte, une par une. Sans effet si un envoi est déjà en cours. */
export async function envoyerFile(idUtilisateur: string, apiClient: ApiClient): Promise<BilanEnvoi> {
  const bilan: BilanEnvoi = { envoyees: 0, refusees: 0 };
  if (enCours) return bilan;
  enCours = true;
  try {
    // Un seul onglet à la fois (navigator.locks n'existe pas hors HTTPS)
    if (navigator.locks) {
      await navigator.locks.request("camptrack-file", { ifAvailable: true }, async (verrou) => {
        if (verrou) await vider();
      });
    } else {
      await vider();
    }
  } catch {
    // Coupure ou session expirée : le reste attend le prochain essai
  } finally {
    enCours = false;
  }
  if (bilan.envoyees > 0) signaler(EVENEMENT_FILE_ENVOYEE);
  return bilan;

  async function vider() {
    const actions = (await listerActions(idUtilisateur)).filter((a) => !a.refus);
    if (actions.length === 0) return;

    // Autre compte connecté entre-temps (autre onglet) : la saisie serait enregistrée à son nom
    const moi = await apiClient("/api/auth/me");
    if (!moi.ok || (await moi.json()).user?.id_user !== idUtilisateur) return;

    for (const action of actions) {
      const reponse = await envoyer(apiClient, action);
      if (reponse.ok) {
        await supprimerAction(action.id);
        bilan.envoyees++;
      } else if (estRefus(reponse.status)) {
        const donnees = await reponse.json().catch(() => ({}));
        await garder({ ...action, refus: donnees.message || donnees.error || `Refusé par le serveur (${reponse.status})` });
        bilan.refusees++;
      } else if (reponse.status !== 500) {
        return; // serveur éteint ou occupé : inutile d'essayer les suivantes
      }
    }
  }
}
