import { AppError } from "@/lib/utils/errorHandler";

function baseHeaders() {
  return {
    Authorization: `Bearer ${process.env.EQUITRACK_API_KEY}`,
    "Content-Type": "application/json",
  };
}

function baseUrl() {
  const url = process.env.EQUITRACK_API_URL;
  if (!url) {
    throw new AppError("EQUITRACK_API_URL n'est pas configurée", 500);
  }
  return url.replace(/\/+$/, ""); // tolère une URL de prod copiée avec un "/" final
}

// Statut d'un prêt : lu à chaque ouverture d'une campagne, qui ne doit pas attendre un EquiTrack en panne.
const DELAI_STATUT_MS = 5_000;
// Actions demandées par l'utilisateur : on laisse plus de temps à un EquiTrack lent.
const DELAI_ACTION_MS = 15_000;

/** Traduit le dépassement du délai (réponse ou lecture de son contenu) en message affichable. */
async function siDelaiDepasse<T>(message: string, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (e) {
    if ((e as { name?: string } | null)?.name === "TimeoutError") throw new AppError(message, 504);
    throw e;
  }
}

export interface EquitrackEquipment {
  id: string;
  category_id: string;
  sequential_number?: number;
  display_number?: string;
  serial_number?: string | null;
  status: string;
  condition?: string;
  description?: string | null;
  location?: string | null;
  category?: { id: string; name: string; code: string; icon?: string; color?: string };
}

export async function listAvailableEquipment(serviceId: string): Promise<EquitrackEquipment[]> {
  return siDelaiDepasse("EquiTrack met trop de temps à répondre. Réessayez dans quelques instants.", async () => {
    const res = await fetch(`${baseUrl()}/api/integration/equipment?service_id=${encodeURIComponent(serviceId)}&status=available`, {
      headers: baseHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(DELAI_ACTION_MS),
    });
    if (!res.ok) {
      throw new AppError("Impossible de récupérer les équipements EquiTrack (app indisponible ou clé invalide)", 502);
    }
    const body = await res.json();
    return body.data ?? [];
  });
}

export interface CreateEquitrackLoanPayload {
  campagne_id: string;
  campagne_nom?: string | null;
  prestataire_id: string;
  prestataire_nom: string;
  service_id: string;
  checkout_date: string;
  checkout_time: string;
  expected_return_date?: string | null;
  checkout_notes?: string | null;
  equipment_ids: string[];
}

export interface EquitrackLoan {
  id: string;
  status: "active" | "returned";
  // Forme réelle de shapeLoan côté EquiTrack : le nom/code de l'équipement est imbriqué
  // (item.equipment.display_number / .category.code), pas un champ plat item.equipment_nom.
  items: Array<{
    equipment_id: string;
    return_condition?: "good" | "broken" | "damaged" | null;
    equipment?: { display_number?: string; category?: { code?: string } };
  }>;
}

export async function createEquitrackLoan(payload: CreateEquitrackLoanPayload): Promise<EquitrackLoan> {
  // Délai dépassé ne veut pas dire refusé : EquiTrack a pu enregistrer le prêt sans que la réponse arrive
  const message =
    "EquiTrack n'a pas répondu à temps. Le prêt a peut-être été enregistré : vérifiez dans EquiTrack avant de réessayer.";
  return siDelaiDepasse(message, async () => {
    const res = await fetch(`${baseUrl()}/api/integration/loans`, {
      method: "POST",
      headers: baseHeaders(),
      cache: "no-store",
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(DELAI_ACTION_MS),
    });
    if (res.status === 400 || res.status === 404 || res.status === 409) {
      // Message explicite renvoyé par EquiTrack (ex: équipement restreint à un autre service,
      // équipement indisponible) — on le propage tel quel plutôt qu'un message générique.
      const data = await res.json().catch(() => ({}) as { error?: string });
      throw new AppError(data.error || "Attribution refusée par EquiTrack", res.status);
    }
    if (!res.ok) {
      throw new AppError("Impossible d'attribuer l'équipement (EquiTrack indisponible ou clé invalide)", 502);
    }
    const body = await res.json();
    return body.data;
  });
}

// Le retour du matériel est désormais géré exclusivement côté EquiTrack (checklist d'inspection
// par catégorie, avec impact automatique sur l'état de l'équipement) — CampTrack ne fait plus sa
// propre saisie de retour, il se contente de lire le statut réel pour se synchroniser dessus.
export async function getEquitrackLoanStatus(loanId: string): Promise<EquitrackLoan | null> {
  const res = await fetch(`${baseUrl()}/api/integration/loans/${loanId}`, {
    headers: baseHeaders(),
    cache: "no-store",
    // Dépassement : syncEquitrackEquipementStatus garde le dernier statut connu
    signal: AbortSignal.timeout(DELAI_STATUT_MS),
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new AppError("Impossible de récupérer le statut du prêt EquiTrack (app indisponible ou clé invalide)", 502);
  }
  const body = await res.json();
  return body.data;
}
