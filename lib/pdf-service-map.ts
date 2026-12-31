/**
 * Mapping service → image de couverture PDF + labels d'affichage.
 * Réservé aux composants PDF : embarque les images (plusieurs Mo). À l'écran, utiliser service-cover.ts.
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
import { detectServiceKey, type ServiceKey } from "./service-cover";

const COVER_IMAGES: Record<ServiceKey, string> = {
    "tricycle":             IMG_COVER_TRICYCLE,
    "affichage-indoor":     IMG_COVER_AFFICHAGE_INDOOR,
    "sac-holographique":    IMG_COVER_SAC_HOLOGRAPHIQUE,
    "moving-board":         IMG_COVER_MOVING_BOARD,
    "distribution-flyers":  IMG_COVER_DISTRIBUTION_FLYERS,
    "mini-bus":             IMG_COVER_MINI_BUS,
    "velos-publicitaires":  IMG_COVER_VELOS_PUBLICITAIRES,
    "vtc":                  IMG_COVER_VTC,
    // Pas d'image dédiée : repli sur l'image historique (voir aUneImageDediee)
    "hotesses":             IMG_COVER_TRICYCLE,
    "default":              IMG_COVER_TRICYCLE,
};

// `feminin` : accord des libellés (« Hôtesses prévues / déployées »).
const SERVICE_LABELS: Record<ServiceKey, { prestataires: string; description: string; feminin?: boolean }> = {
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
    "hotesses": {
        prestataires: "Hôtesses",
        feminin:      true,
        description:  "Analyse de la campagne d'animation par hôtesses. Statistiques de couverture et preuves visuelles terrain.",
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

// « Type de support utilisé » de la fiche de suivi terrain.
const SUPPORTS: Record<ServiceKey, string | null> = {
    "tricycle":            "Tricycle",
    "affichage-indoor":    "Affichage indoor",
    "sac-holographique":   "Sacs holographiques",
    "moving-board":        "Moving board",
    "distribution-flyers": "Flyers",
    "mini-bus":            "Mini bus",
    "velos-publicitaires": "Vélos",
    "vtc":                 "VTC",
    "hotesses":            "Hôtesses",
    "default":             null, // repli sur le nom du service
};

export function getServiceSupport(serviceNom?: string | null): string {
    return SUPPORTS[detectServiceKey(serviceNom ?? "")] ?? (serviceNom?.trim() || "—");
}

/** false si le service n'a pas d'image de garde propre (l'image par défaut est celle du tricycle). */
export function aUneImageDediee(serviceNom?: string | null): boolean {
    const key = detectServiceKey(serviceNom ?? "");
    return key !== "hotesses" && key !== "default";
}

export function getServiceLabels(serviceNom: string): { prestataires: string; description: string; feminin?: boolean } {
    return SERVICE_LABELS[detectServiceKey(serviceNom)];
}
