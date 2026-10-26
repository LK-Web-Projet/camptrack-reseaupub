/**
 * Mapping service → image de couverture PDF + labels d'affichage.
 * Utilisé par CampaignReport et PhotoTerrainRapportPDF.
 */
import {
    IMG_COVER_TRICYCLE,
    IMG_COVER_AFFICHAGE_INDOOR,
    IMG_COVER_SAC_HOLOGRAPHIQUE,
    IMG_COVER_MOVING_BOARD,
    IMG_COVER_DISTRIBUTION_FLYERS,
    IMG_COVER_MINI_BUS,
    IMG_COVER_VELOS_PUBLICITAIRES,
    IMG_COVER_VTC,
} from "./pdf-assets";

type ServiceKey =
    | "tricycle"
    | "affichage-indoor"
    | "sac-holographique"
    | "moving-board"
    | "distribution-flyers"
    | "mini-bus"
    | "velos-publicitaires"
    | "vtc"
    | "default";

function detectServiceKey(serviceNom: string): ServiceKey {
    const n = (serviceNom ?? "").toLowerCase();
    if (n.includes("tricycle"))                       return "tricycle";
    if (n.includes("indoor"))                         return "affichage-indoor";
    if (n.includes("holographique") || n.includes("sac")) return "sac-holographique";
    if (n.includes("moving") || n.includes("board"))  return "moving-board";
    if (n.includes("flyer"))                          return "distribution-flyers";
    if (n.includes("mini bus") || n.includes("minibus") || n.includes("mini-bus")) return "mini-bus";
    if (n.includes("velo") || n.includes("vélo"))     return "velos-publicitaires";
    if (n.includes("vtc"))                            return "vtc";
    return "default";
}

const COVER_IMAGES: Record<ServiceKey, string> = {
    "tricycle":             IMG_COVER_TRICYCLE,
    "affichage-indoor":     IMG_COVER_AFFICHAGE_INDOOR,
    "sac-holographique":    IMG_COVER_SAC_HOLOGRAPHIQUE,
    "moving-board":         IMG_COVER_MOVING_BOARD,
    "distribution-flyers":  IMG_COVER_DISTRIBUTION_FLYERS,
    "mini-bus":             IMG_COVER_MINI_BUS,
    "velos-publicitaires":  IMG_COVER_VELOS_PUBLICITAIRES,
    "vtc":                  IMG_COVER_VTC,
    "default":              IMG_COVER_TRICYCLE,
};

const SERVICE_LABELS: Record<ServiceKey, { prestataires: string; description: string }> = {
    "tricycle": {
        prestataires: "Tricycles",
        description:  "Analyse complète du déploiement publicitaire sur tricycles. Statistiques de couverture et preuves visuelles terrain.",
    },
    "affichage-indoor": {
        prestataires: "Points d'affichage",
        description:  "Analyse du déploiement publicitaire en affichage indoor. Statistiques de couverture et preuves visuelles.",
    },
    "sac-holographique": {
        prestataires: "Sacs holographiques",
        description:  "Analyse du déploiement de sacs holographiques. Statistiques de couverture et preuves visuelles.",
    },
    "moving-board": {
        prestataires: "Moving Boards",
        description:  "Analyse du déploiement Moving Board. Statistiques de couverture et preuves visuelles terrain.",
    },
    "distribution-flyers": {
        prestataires: "Distributeurs",
        description:  "Analyse de la campagne de distribution de flyers. Statistiques de couverture et preuves visuelles.",
    },
    "mini-bus": {
        prestataires: "Mini Bus",
        description:  "Analyse de la campagne publicitaire sur mini-bus. Statistiques de couverture et preuves visuelles.",
    },
    "velos-publicitaires": {
        prestataires: "Vélos publicitaires",
        description:  "Analyse du déploiement de vélos publicitaires. Statistiques de couverture et preuves visuelles.",
    },
    "vtc": {
        prestataires: "VTC",
        description:  "Analyse de la campagne publicitaire VTC. Statistiques de couverture et preuves visuelles.",
    },
    "default": {
        prestataires: "Prestataires",
        description:  "Analyse complète de la campagne publicitaire. Statistiques de couverture et preuves visuelles terrain.",
    },
};

export function getServiceCoverImage(
    serviceNom?: string | null,
    customCampagneCover?: string | null,
    customServiceCover?: string | null
): string {
    if (customCampagneCover && customCampagneCover.trim() !== "") {
        return customCampagneCover;
    }
    if (customServiceCover && customServiceCover.trim() !== "") {
        return customServiceCover;
    }
    return COVER_IMAGES[detectServiceKey(serviceNom ?? "")];
}

export function getServiceLabels(serviceNom: string): { prestataires: string; description: string } {
    return SERVICE_LABELS[detectServiceKey(serviceNom)];
}
