import { AppError } from "@/lib/utils/errorHandler";

function baseHeaders() {
  return {
    Authorization: `Bearer ${process.env.PROFORMA_API_KEY}`,
    "Content-Type": "application/json",
  };
}

function baseUrl() {
  const url = process.env.PROFORMA_API_URL;
  if (!url) {
    throw new AppError("PROFORMA_API_URL n'est pas configurée", 500);
  }
  return url.replace(/\/+$/, ""); // tolère une URL de prod copiée avec un "/" final
}

// L'API proforma ne filtre que sur un seul statut à la fois (défaut "Valider" si absent/invalide) —
// on interroge donc chaque statut utilisable pour une campagne et on fusionne les résultats.
const STATUTS_DISPONIBLES = ["Valider", "Payer", "Solde"] as const;

export async function listProformasDisponibles() {
  const resultats = await Promise.all(
    STATUTS_DISPONIBLES.map(async (statut) => {
      const res = await fetch(`${baseUrl()}/api/integration/proformas?statut=${statut}`, {
        headers: baseHeaders(),
        cache: "no-store",
      });
      if (!res.ok) {
        throw new AppError("Impossible de récupérer les proformas (app proforma indisponible ou clé invalide)", 502);
      }
      return res.json();
    })
  );
  return resultats.flat();
}

export async function getProforma(id: string) {
  const res = await fetch(`${baseUrl()}/api/integration/proformas/${id}`, {
    headers: baseHeaders(),
    cache: "no-store",
  });
  if (res.status === 404) {
    throw new AppError("Proforma introuvable", 404);
  }
  if (!res.ok) {
    throw new AppError("Impossible de récupérer la proforma", 502);
  }
  return res.json();
}

export async function listCashRegisters() {
  const res = await fetch(`${baseUrl()}/api/integration/cash-journal/registers`, {
    headers: baseHeaders(),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new AppError("Impossible de récupérer la liste des caisses (app Finance indisponible ou clé invalide)", 502);
  }
  return res.json() as Promise<{ id: number; name: string }[]>;
}

export async function createCashJournalDepense(payload: {
  cashRegisterId: number;
  montant: number;
  libelle: string;
  proformaId?: string;
}) {
  const res = await fetch(`${baseUrl()}/api/integration/cash-journal/depenses`, {
    method: "POST",
    headers: baseHeaders(),
    cache: "no-store",
    body: JSON.stringify(payload),
  });
  if (res.status === 400 || res.status === 404) {
    // Message explicite renvoyé par l'app Finance (ex: solde insuffisant, caisse introuvable) —
    // on le propage tel quel plutôt qu'un message générique.
    const data = await res.json().catch(() => ({}) as { error?: string });
    throw new AppError(data.error || "Dépense refusée par l'app Finance", res.status);
  }
  if (!res.ok) {
    throw new AppError("Impossible d'enregistrer la dépense dans le journal de caisse", 502);
  }
  return res.json() as Promise<{
    cashJournalEntry: { id: number | string; montant: number; solde: number };
    paiement?: { id: string; invoiceId: string };
  }>;
}
