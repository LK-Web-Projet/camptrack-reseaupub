/**
 * Charge une liste entière, page par page.
 *
 * Les API clients, lieux, services et campagnes renvoient au plus 200 éléments par appel : demander
 * `limit=500` n'en donnait que 200, sans message, et les suivants manquaient dans les listes de choix.
 */
export const TAILLE_PAGE = 200;

type ApiClient = (url: string, options?: RequestInit) => Promise<Response>;

/**
 * @param url route de liste, sans `page` ni `limit` (ex. "/api/clients")
 * @param cle nom du tableau dans la réponse (ex. "clients")
 * @returns tous les éléments, ou null si une page est refusée : jamais une liste incomplète présentée
 *          comme entière. Une coupure réseau rejette la promesse, comme apiClient.
 */
export async function chargerToutesLesPages<T>(apiClient: ApiClient, url: string, cle: string): Promise<T[] | null> {
  const lire = async (page: number) => {
    const res = await apiClient(`${url}${url.includes("?") ? "&" : "?"}page=${page}&limit=${TAILLE_PAGE}`);
    return res.ok ? res.json() : null;
  };

  const premiere = await lire(1);
  if (!premiere) return null;
  const elements: T[] = [...(premiere[cle] ?? [])];
  const totalPages: number = premiere.pagination?.totalPages ?? 1;
  for (let page = 2; page <= totalPages; page++) {
    const suite = await lire(page);
    if (!suite) return null;
    elements.push(...(suite[cle] ?? []));
  }
  return elements;
}
