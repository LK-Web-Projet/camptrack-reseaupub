import { NextRequest, NextResponse } from "next/server";
import { StatutCapture, TypeCapture } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { refusEcritureCampagne } from "@/lib/rbac/perimetreCampagnes";
import { capturePhotoTerrainSchema } from "@/lib/validation/captureSchemas";
import { cleNomLieu, positionSerie, VILLE_PAR_DEFAUT } from "@/lib/business/capturePhotoTerrain";
import { toTitleCase } from "@/lib/utils/itineraireFormat";
import { bornesJourBenin, jourBenin } from "@/lib/utils/dateHeureBenin";

/**
 * Écran Capture, bouton « Valider » d'une série de photos terrain. Les photos ont déjà été envoyées
 * une par une (POST /api/captures, type PHOTO_TERRAIN) ; ici on les range directement en Photo
 * terrain, sans passer par « Photos à traiter » (choix de l'utilisateur) :
 * - lieu écrit à la main : on reprend un lieu existant du même nom, sinon on le crée ;
 * - le lieu apprend la position GPS de la série s'il n'en a pas encore (c'est ainsi que l'écran le
 *   reconnaîtra seul la prochaine fois) ;
 * - même campagne, même auteur, même lieu, même jour : les photos rejoignent la saisie déjà créée
 *   (une saisie = un lieu par jour, comme avec le formulaire classique) ;
 * - date de prise = celle de la première photo.
 * Le droit captures.ecriture suffit : la personne ne range que ses propres photos.
 */
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.captures.ecriture);
    if (!authCheck.ok) return authCheck.response;
    const moi: string = authCheck.user.id_user;

    const { error, value } = capturePhotoTerrainSchema.validate(await request.json(), { abortEarly: false });
    if (error) throw new AppError(error.details.map((d) => d.message).join(", "), 400);
    const ids: string[] = value.ids;

    const refus = await refusEcritureCampagne(authCheck.user, value.id_campagne);
    if (refus) return refus;
    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: value.id_campagne },
      select: { status: true },
    });
    if (campagne?.status === "ANNULEE") {
      throw new AppError("Cette campagne est annulée : impossible d'y ajouter des photos", 400);
    }

    const captures = await prisma.photoCapturee.findMany({
      where: { id_capture: { in: ids } },
      orderBy: { date_prise: "asc" },
    });
    if (captures.length !== ids.length) throw new AppError("Certaines photos sont introuvables", 404);
    for (const c of captures) {
      if (c.id_auteur !== moi) throw new AppError("Vous ne pouvez valider que vos propres photos", 403);
      if (c.id_campagne !== value.id_campagne) throw new AppError("Toutes les photos doivent être de cette campagne", 400);
      if (c.type !== TypeCapture.PHOTO_TERRAIN) throw new AppError("Seules les photos terrain se valident ici", 400);
      if (c.statut !== StatutCapture.EN_ATTENTE) {
        throw new AppError("Certaines photos ont déjà été rangées : rechargez la page", 409);
      }
    }

    const position = positionSerie(captures);
    const datePrise = captures[0].date_prise;
    const jour = bornesJourBenin(jourBenin(datePrise));

    const resultat = await prisma.$transaction(async (tx) => {
      // 1. Le lieu : connu, retrouvé par son nom, ou créé
      let lieu: { id_lieu: string; nom: string; ville: string; latitude: number | null } | null = null;
      if (value.id_lieu) {
        lieu = await tx.lieu.findUnique({
          where: { id_lieu: value.id_lieu },
          select: { id_lieu: true, nom: true, ville: true, latitude: true },
        });
        if (!lieu) throw new AppError("Lieu introuvable", 404);
      } else {
        const nom = toTitleCase(value.lieu_nom);
        const ville = toTitleCase(value.lieu_ville || VILLE_PAR_DEFAUT);
        const cle = cleNomLieu(nom);
        const memeNom = (
          await tx.lieu.findMany({ select: { id_lieu: true, nom: true, ville: true, latitude: true } })
        ).filter((l) => cleNomLieu(l.nom) === cle);
        lieu =
          memeNom.find((l) => cleNomLieu(l.ville) === cleNomLieu(ville)) ??
          memeNom[0] ??
          (await tx.lieu.create({
            data: { nom, ville },
            select: { id_lieu: true, nom: true, ville: true, latitude: true },
          }));
      }

      // 2. Le lieu apprend sa position (seulement la première fois : on ne déplace pas un lieu connu)
      let lieuAppris = false;
      if (position && lieu.latitude === null) {
        await tx.lieu.update({
          where: { id_lieu: lieu.id_lieu },
          data: { latitude: position.latitude, longitude: position.longitude },
        });
        lieuAppris = true;
      }

      // 3. La photo terrain : nouvelle, ou complétée si ce lieu a déjà sa saisie du jour
      const urls = captures.map((c) => c.url);
      const existante = jour
        ? await tx.photoTerrain.findFirst({
            where: {
              id_campagne: value.id_campagne,
              id_auteur: moi,
              id_lieu: lieu.id_lieu,
              date_prise: { gte: jour.debut, lte: jour.fin },
            },
            select: { id_saisie: true, urls: true, objet: true },
          })
        : null;

      let idSaisie: string;
      if (existante) {
        const anciennes = Array.isArray(existante.urls) ? (existante.urls as string[]) : [];
        await tx.photoTerrain.update({
          where: { id_saisie: existante.id_saisie },
          data: {
            urls: [...anciennes, ...urls],
            ...(value.objet && !existante.objet ? { objet: value.objet } : {}),
          },
        });
        idSaisie = existante.id_saisie;
      } else {
        const saisie = await tx.photoTerrain.create({
          data: {
            id_campagne: value.id_campagne,
            id_auteur: moi,
            id_lieu: lieu.id_lieu,
            lieu_nom: lieu.nom,
            lieu_ville: lieu.ville,
            objet: value.objet || null,
            date_prise: datePrise,
            urls,
            latitude: position?.latitude ?? null,
            longitude: position?.longitude ?? null,
          },
          select: { id_saisie: true },
        });
        idSaisie = saisie.id_saisie;
      }

      // 4. Les photos sortent de la boîte de réception (garde contre un double envoi du bouton)
      // lieu_nom : écrit sur les miniatures de l'écran Capture
      const detail = { action: "PHOTO_TERRAIN", id_saisie: idSaisie, lieu_nom: lieu.nom, depuis: "CAPTURE" };
      const maj = await tx.photoCapturee.updateMany({
        where: { id_capture: { in: ids }, statut: StatutCapture.EN_ATTENTE },
        data: { statut: StatutCapture.TRAITEE, id_traiteur: moi, traitee_le: new Date(), resultat: detail },
      });
      if (maj.count !== ids.length) {
        throw new AppError("Certaines photos ont déjà été rangées : rechargez la page", 409);
      }

      return {
        id_saisie: idSaisie,
        ajoutee_a_saisie_existante: Boolean(existante),
        lieu: { id_lieu: lieu.id_lieu, nom: lieu.nom, ville: lieu.ville },
        lieu_appris: lieuAppris,
        nb_photos: urls.length,
      };
    });

    return NextResponse.json({ message: "Photo terrain enregistrée", resultat }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
