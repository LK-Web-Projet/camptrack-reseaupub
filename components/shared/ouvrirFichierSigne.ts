import { toast } from "react-toastify";

type ApiClient = (url: string, options?: RequestInit) => Promise<Response>;

/**
 * Ouvre un fichier dans un nouvel onglet à partir de l'URL renvoyée par `endpoint` ({ url }). Sert aux
 * PDF stockés sur Cloudinary, illisibles par leur URL publique (HTTP 401) : le serveur renvoie un lien
 * signé (voir urlLectureCloudinary). L'onglet est ouvert avant l'appel réseau, sinon le navigateur
 * bloquerait la fenêtre surgissante.
 */
export async function ouvrirFichierSigne(
  apiClient: ApiClient,
  endpoint: string,
  messageErreur = "Impossible d'ouvrir le fichier"
): Promise<void> {
  const onglet = window.open("", "_blank");
  try {
    const res = await apiClient(endpoint);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) throw new Error(data.error || messageErreur);
    if (onglet) onglet.location.href = data.url;
    else window.location.href = data.url;
  } catch (err) {
    onglet?.close();
    toast.error(err instanceof Error ? err.message : messageErreur);
  }
}
