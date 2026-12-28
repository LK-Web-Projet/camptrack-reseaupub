import type { Prisma } from "@prisma/client";
import { AppError } from "@/lib/utils/errorHandler";
import { cleNomLieu, positionSerie, VILLE_PAR_DEFAUT } from "@/lib/business/capturePhotoTerrain";
import { toTitleCase } from "@/lib/utils/itineraireFormat";
import { bornesJourBenin, jourBenin } from "@/lib/utils/dateHeureBenin";

/**
 * Ranger une série de photos capturées en Photo terrain. Utilisé par les deux chemins :
 * - campagne sans véhicule : « Valider » sur le téléphone (POST /api/captures/photo-terrain) ;
 * - campagne avec véhicule : validation du bureau (POST /api/captures/traitement).
 */

type Tx = Prisma.TransactionClient;

const SELECT_LIEU = { id_lieu: true, nom: true, ville: true, latitude: true } as const;
type LieuTrouve = { id_lieu: string; nom: string; ville: string; latitude: number | null };

/** Lieu connu (id_lieu) ou écrit à la main (nom + ville). */
export type LieuDemande =
  | { id_lieu: string }
  | {
      nom: string;
      ville: string;
      /** Ville relue par le bureau : un lieu du même nom dans une autre ville n'est pas repris. */
      villeConfirmee?: boolean;
    };

/** Lieu existant correspondant à la demande, sans rien créer. Erreur si un id_lieu n'existe pas. */
export async function trouverLieu(tx: Tx, demande: LieuDemande): Promise<LieuTrouve | null> {
  if ("id_lieu" in demande) {
    const lieu = await tx.lieu.findUnique({ where: { id_lieu: demande.id_lieu }, select: SELECT_LIEU });
    if (!lieu) throw new AppError("Lieu introuvable", 404);
    return lieu;
  }
  const cle = cleNomLieu(demande.nom);
  const memeNom = (await tx.lieu.findMany({ select: SELECT_LIEU })).filter((l) => cleNomLieu(l.nom) === cle);
  const ville = cleNomLieu(demande.ville || VILLE_PAR_DEFAUT);
  const memeVille = memeNom.find((l) => cleNomLieu(l.ville) === ville);
  if (memeVille) return memeVille;
  return demande.villeConfirmee && demande.ville ? null : memeNom[0] ?? null;
}

interface CaptureARanger {
  url: string;
  latitude: number | null;
  longitude: number | null;
  precision_gps: number | null;
}

/**
 * - Lieu connu, retrouvé par son nom, ou créé ; il apprend la position GPS de la série s'il n'en a pas
 *   encore (on ne déplace jamais un lieu déjà placé).
 * - Même campagne, même auteur, même lieu, même jour : les photos rejoignent la saisie déjà créée
 *   (une saisie = un lieu par jour, comme avec le formulaire classique).
 */
export async function rangerPhotoTerrain(
  tx: Tx,
  demande: {
    id_campagne: string;
    id_auteur: string;
    captures: CaptureARanger[];
    date_prise: Date;
    lieu: LieuDemande;
    objet?: string | null;
    typologie?: string | null;
  }
) {
  const { id_campagne, id_auteur, captures, date_prise } = demande;
  const objet = demande.objet || null;
  const typologie = demande.typologie || null;

  // 1. Le lieu
  let lieu = await trouverLieu(tx, demande.lieu);
  if (!lieu) {
    if ("id_lieu" in demande.lieu) throw new AppError("Lieu introuvable", 404);
    lieu = await tx.lieu.create({
      data: { nom: toTitleCase(demande.lieu.nom), ville: toTitleCase(demande.lieu.ville || VILLE_PAR_DEFAUT) },
      select: SELECT_LIEU,
    });
  }

  // 2. Sa position, seulement la première fois
  const position = positionSerie(captures);
  const lieuAppris = Boolean(position && lieu.latitude === null);
  if (position && lieuAppris) {
    await tx.lieu.update({
      where: { id_lieu: lieu.id_lieu },
      data: { latitude: position.latitude, longitude: position.longitude },
    });
  }

  // 3. La photo terrain : nouvelle, ou complétée si ce lieu a déjà sa saisie du jour
  const urls = captures.map((c) => c.url);
  const jour = bornesJourBenin(jourBenin(date_prise));
  const existante = jour
    ? await tx.photoTerrain.findFirst({
        where: { id_campagne, id_auteur, id_lieu: lieu.id_lieu, date_prise: { gte: jour.debut, lte: jour.fin } },
        select: { id_saisie: true, urls: true, objet: true, typologie: true },
      })
    : null;

  let idSaisie: string;
  if (existante) {
    const anciennes = Array.isArray(existante.urls) ? (existante.urls as string[]) : [];
    await tx.photoTerrain.update({
      where: { id_saisie: existante.id_saisie },
      data: {
        urls: [...anciennes, ...urls],
        ...(objet && !existante.objet ? { objet } : {}),
        ...(typologie && !existante.typologie ? { typologie } : {}),
      },
    });
    idSaisie = existante.id_saisie;
  } else {
    const saisie = await tx.photoTerrain.create({
      data: {
        id_campagne,
        id_auteur,
        id_lieu: lieu.id_lieu,
        lieu_nom: lieu.nom,
        lieu_ville: lieu.ville,
        objet,
        typologie,
        date_prise,
        urls,
        latitude: position?.latitude ?? null,
        longitude: position?.longitude ?? null,
      },
      select: { id_saisie: true },
    });
    idSaisie = saisie.id_saisie;
  }

  return {
    id_saisie: idSaisie,
    ajoutee_a_saisie_existante: Boolean(existante),
    lieu: { id_lieu: lieu.id_lieu, nom: lieu.nom, ville: lieu.ville },
    lieu_appris: lieuAppris,
    nb_photos: urls.length,
  };
}
