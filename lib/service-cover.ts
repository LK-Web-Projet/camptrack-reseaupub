/**
 * Image de couverture par défaut d'un service, pour l'affichage à l'écran.
 *
 * Fichier séparé de pdf-service-map.ts : celui-ci embarque les images en base64 pour les PDF, ce qui
 * ajoutait plus de 4 Mo au chargement de chaque page qui l'importait. Ici, seulement une adresse.
 */
export type ServiceKey =
    | "tricycle"
    | "affichage-indoor"
    | "sac-holographique"
    | "moving-board"
    | "distribution-flyers"
    | "mini-bus"
    | "velos-publicitaires"
    | "vtc"
    | "hotesses"
    | "default";

export function detectServiceKey(serviceNom: string): ServiceKey {
    const n = (serviceNom ?? "").toLowerCase();
    if (n.includes("tricycle"))                       return "tricycle";
    if (n.includes("indoor"))                         return "affichage-indoor";
    if (n.includes("holographique") || n.includes("sac")) return "sac-holographique";
    if (n.includes("moving") || n.includes("board"))  return "moving-board";
    if (n.includes("flyer"))                          return "distribution-flyers";
    if (n.includes("mini bus") || n.includes("minibus") || n.includes("mini-bus")) return "mini-bus";
    if (n.includes("velo") || n.includes("vélo"))     return "velos-publicitaires";
    if (n.includes("vtc"))                            return "vtc";
    if (n.includes("hotesse") || n.includes("hôtesse")) return "hotesses";
    return "default";
}

// Services qui ont leur image dans public/images/covers/. À compléter quand une image y est ajoutée
// (et relancer scripts/gen-pdf-assets.js pour les PDF). Les autres prennent celle du tricycle.
const SERVICES_AVEC_IMAGE: ServiceKey[] = ["tricycle", "affichage-indoor"];

/** Adresse de l'image, réduite par Next.js : les fichiers d'origine pèsent 1 à 3 Mo. */
export function urlCouvertureService(serviceNom?: string | null): string {
    const cle = detectServiceKey(serviceNom ?? "");
    const fichier = SERVICES_AVEC_IMAGE.includes(cle) ? cle : "tricycle";
    return `/_next/image?url=${encodeURIComponent(`/images/covers/${fichier}.png`)}&w=1080&q=75`;
}
