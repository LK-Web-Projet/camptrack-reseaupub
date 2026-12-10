/**
 * Règles de l'écran « Capture » (boîte de réception photos_capturees), sans accès à la base :
 * quelles campagnes proposer au superviseur, et quelle date de prise de vue retenir.
 */
import { bornesJourBenin, jourBenin } from "@/lib/utils/dateHeureBenin";

/** Types de photo proposés à l'écran Capture, dans l'ordre d'affichage. */
export const TYPES_CAPTURE = [
  { code: "PHOTO_TERRAIN", libelle: "Photo terrain" },
  { code: "AFFICHE_PRESTATAIRE", libelle: "Affiche d'un prestataire" },
  { code: "VERIFICATION_MATERIEL", libelle: "Vérification du matériel" },
  { code: "ARRET_RAPPORT", libelle: "Arrêt du rapport journalier" },
  { code: "INCIDENT", libelle: "Incident / problème" },
  { code: "AUTRE", libelle: "Autre" },
] as const;

export type CodeTypeCapture = (typeof TYPES_CAPTURE)[number]["code"];

export const CODES_TYPE_CAPTURE: readonly string[] = TYPES_CAPTURE.map((t) => t.code);

/**
 * Une campagne reste proposée à la capture ce nombre de jours après sa fin : les photos de fin de
 * mission (désinstallation, dernière vérification) se prennent souvent après la date de fin.
 */
export const JOURS_APRES_FIN = 7;

/**
 * Bornes de la fenêtre de capture : une campagne est proposée si elle a commencé au plus tard
 * aujourd'hui (heure du Bénin) et s'est terminée il y a au plus JOURS_APRES_FIN jours.
 */
export function fenetreCapture(maintenant: Date = new Date()): { debutAuPlusTard: Date; finAuPlusTot: Date } {
  const bornes = bornesJourBenin(jourBenin(maintenant))!;
  return {
    debutAuPlusTard: bornes.fin,
    finAuPlusTot: new Date(bornes.debut.getTime() - JOURS_APRES_FIN * 24 * 60 * 60 * 1000),
  };
}

/** Écart toléré entre l'horloge du téléphone et celle du serveur pour une prise de vue « future ». */
const TOLERANCE_FUTUR_MS = 10 * 60 * 1000;
/** Au-delà, la date annoncée par le téléphone est jugée fausse (photo ancienne de la galerie, horloge déréglée). */
const ANCIENNETE_MAX_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Date de prise de vue à enregistrer : celle envoyée par le téléphone si elle est plausible, sinon
 * l'heure d'arrivée sur le serveur.
 */
export function datePriseRetenue(annoncee: string | null | undefined, maintenant: Date = new Date()): Date {
  if (!annoncee) return maintenant;
  const date = new Date(annoncee);
  const t = date.getTime();
  if (Number.isNaN(t)) return maintenant;
  if (t > maintenant.getTime() + TOLERANCE_FUTUR_MS) return maintenant;
  if (t < maintenant.getTime() - ANCIENNETE_MAX_MS) return maintenant;
  return date;
}

/** Types de photo qui concernent un prestataire : l'écran Capture affiche alors ses cartes. */
export const TYPES_AVEC_PRESTATAIRE: readonly string[] = ["AFFICHE_PRESTATAIRE", "VERIFICATION_MATERIEL", "INCIDENT"];

/**
 * Types faits une seule fois par prestataire et par campagne (une affiche par affectation, une
 * vérification par campagne) : un prestataire déjà photographié sort de la liste « reste à faire ».
 * Les autres (incident) gardent la liste complète.
 */
export const TYPES_UNE_FOIS_PAR_CAMPAGNE: readonly string[] = ["AFFICHE_PRESTATAIRE", "VERIFICATION_MATERIEL"];
