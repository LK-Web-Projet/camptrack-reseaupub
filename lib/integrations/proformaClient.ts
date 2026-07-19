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
