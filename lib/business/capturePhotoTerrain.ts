/**
 * Écran Capture, type « Photo terrain » : reconnaître le lieu par le GPS du téléphone, SANS service
 * de carte extérieur (choix de l'utilisateur). L'app apprend la position d'un lieu à la première photo
 * terrain validée dessus, puis le propose seule quand on revient à moins de RAYON_LIEU_METRES.
 * Aucun accès à la base ici : calculs purs, testés à part.
 */

/** Distance sous laquelle un lieu connu est considéré comme « ici ». */
export const RAYON_LIEU_METRES = 150;

/** Une position plus imprécise que ça (GPS intérieur, réseau) n'apprend rien et ne sert pas à chercher. */
export const PRECISION_MAX_METRES = 200;

/** Ville proposée par défaut pour un lieu écrit à la main (comme les lieux créés depuis les arrêts). */
export const VILLE_PAR_DEFAUT = "Cotonou";

export interface Position {
  latitude: number;
  longitude: number;
}

interface PointPhoto {
  latitude: number | null;
  longitude: number | null;
  precision_gps?: number | null;
}

/** Distance en mètres entre deux positions (formule de haversine). */
export function distanceMetres(a: Position, b: Position): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Position d'une série de photos : moyenne des photos qui ont une position assez précise.
 * null si aucune n'en a (GPS refusé ou indisponible).
 */
export function positionSerie(photos: PointPhoto[]): Position | null {
  const valides = photos.filter(
    (p): p is PointPhoto & Position =>
      p.latitude !== null &&
      p.longitude !== null &&
      (p.precision_gps === null || p.precision_gps === undefined || p.precision_gps <= PRECISION_MAX_METRES)
  );
  if (valides.length === 0) return null;
  return {
    latitude: valides.reduce((s, p) => s + p.latitude, 0) / valides.length,
    longitude: valides.reduce((s, p) => s + p.longitude, 0) / valides.length,
  };
}

export interface LieuConnu {
  id_lieu: string;
  nom: string;
  ville: string;
  latitude: number | null;
  longitude: number | null;
}

export interface LieuPropose {
  id_lieu: string;
  nom: string;
  ville: string;
  /** Mètres jusqu'au lieu, si sa position et celle du téléphone sont connues. */
  distance: number | null;
  /** À moins de RAYON_LIEU_METRES : choisi d'office sur l'écran de validation. */
  proche: boolean;
  /** Déjà utilisé sur cette campagne (photo terrain ou arrêt de rapport). */
  campagne: boolean;
}

/**
 * Liste des lieux pour l'écran de validation : d'abord les lieux proches (du plus proche au plus loin),
 * puis ceux déjà utilisés sur la campagne, puis tous les autres par ordre alphabétique.
 */
export function classerLieux(
  lieux: LieuConnu[],
  ici: Position | null,
  idsLieuxCampagne: ReadonlySet<string>
): LieuPropose[] {
  const proposes = lieux.map((l): LieuPropose => {
    const distance =
      ici && l.latitude !== null && l.longitude !== null
        ? Math.round(distanceMetres(ici, { latitude: l.latitude, longitude: l.longitude }))
        : null;
    return {
      id_lieu: l.id_lieu,
      nom: l.nom,
      ville: l.ville,
      distance,
      proche: distance !== null && distance <= RAYON_LIEU_METRES,
      campagne: idsLieuxCampagne.has(l.id_lieu),
    };
  });
  const rang = (l: LieuPropose) => (l.proche ? 0 : l.campagne ? 1 : 2);
  return proposes.sort(
    (a, b) =>
      rang(a) - rang(b) ||
      (a.proche ? (a.distance ?? 0) - (b.distance ?? 0) : 0) ||
      a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" })
  );
}

/** Clé de comparaison d'un nom de lieu écrit à la main (casse, accents et espaces ignorés). */
export function cleNomLieu(nom: string): string {
  return nom
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
