import { ouvrirFichierSigne } from "@/components/shared/ouvrirFichierSigne";

type ApiClient = (url: string, options?: RequestInit) => Promise<Response>;

/** Ouvre le justificatif d'une facture (lien signé, voir GET /api/factures/[id]/fichier). */
export function ouvrirJustificatif(apiClient: ApiClient, idFacture: string): Promise<void> {
  return ouvrirFichierSigne(apiClient, `/api/factures/${idFacture}/fichier`, "Impossible d'ouvrir le justificatif");
}
