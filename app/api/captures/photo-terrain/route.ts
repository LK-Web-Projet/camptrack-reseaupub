import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { Prisma, StatutCapture, TypeCapture } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { refusEcritureCampagne } from "@/lib/rbac/perimetreCampagnes";
import { capturePhotoTerrainSchema } from "@/lib/validation/captureSchemas";
import { VILLE_PAR_DEFAUT } from "@/lib/business/capturePhotoTerrain";
import type { PropositionPhotoTerrain } from "@/lib/business/captureTraitement";
import { rangerPhotoTerrain, trouverLieu, type LieuDemande } from "@/lib/business/rangementPhotoTerrain";
import { toTitleCase } from "@/lib/utils/itineraireFormat";

/**
 * Écran Capture, bouton « Valider » d'une série de photos terrain. Les photos ont déjà été envoyées
 * une par une (POST /api/captures, type PHOTO_TERRAIN).
 * - Campagne avec véhicule (décision du 2026-12-14) : la série part dans « Photos à traiter » avec le
 *   lieu et l'objet confirmés (`proposition`). Aucune Photo terrain ni aucun lieu n'est créé avant la
 *   validation du bureau (POST /api/captures/traitement).
 * - Campagne sans véhicule : la série est rangée tout de suite en Photo terrain (rangerPhotoTerrain),
 *   datée de la première photo.
 * Le droit captures.ecriture suffit : la personne n'agit que sur ses propres photos.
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
      select: { status: true, service: { select: { necessite_vehicule: true } } },
    });
    if (campagne?.status === "ANNULEE") {
      throw new AppError("Cette campagne est annulée : impossible d'y ajouter des photos", 400);
    }
    const avecVehicule = campagne?.service?.necessite_vehicule !== false;

    const captures = await prisma.photoCapturee.findMany({
      where: { id_capture: { in: ids } },
      orderBy: { date_prise: "asc" },
    });
    if (captures.length !== ids.length) throw new AppError("Certaines photos sont introuvables", 404);
    for (const c of captures) {
      if (c.id_auteur !== moi) throw new AppError("Vous ne pouvez valider que vos propres photos", 403);
      if (c.id_campagne !== value.id_campagne) throw new AppError("Toutes les photos doivent être de cette campagne", 400);
      if (c.type !== TypeCapture.PHOTO_TERRAIN) throw new AppError("Seules les photos terrain se valident ici", 400);
      if (c.statut !== StatutCapture.EN_ATTENTE || c.proposition !== null) {
        throw new AppError("Certaines photos ont déjà été validées : rechargez la page", 409);
      }
    }

    const lieuDemande: LieuDemande = value.id_lieu
      ? { id_lieu: value.id_lieu }
      : { nom: value.lieu_nom, ville: value.lieu_ville || VILLE_PAR_DEFAUT };
    // Garde contre un double envoi du bouton : seulement les photos pas encore validées
    const encoreLibres: Prisma.PhotoCaptureeWhereInput = {
      id_capture: { in: ids },
      statut: StatutCapture.EN_ATTENTE,
      proposition: { equals: Prisma.AnyNull },
    };

    const resultat = await prisma.$transaction(async (tx) => {
      if (avecVehicule) {
        const connu = await trouverLieu(tx, lieuDemande);
        const lieu = connu
          ? { id_lieu: connu.id_lieu, nom: connu.nom, ville: connu.ville }
          : {
              id_lieu: null,
              nom: toTitleCase(value.lieu_nom),
              ville: toTitleCase(value.lieu_ville || VILLE_PAR_DEFAUT),
            };
        const proposition: PropositionPhotoTerrain = {
          id_serie: randomUUID(),
          lieu_nom: lieu.nom,
          lieu_ville: lieu.ville,
          objet: value.objet || null,
        };
        const maj = await tx.photoCapturee.updateMany({ where: encoreLibres, data: { proposition } });
        if (maj.count !== ids.length) {
          throw new AppError("Certaines photos ont déjà été validées : rechargez la page", 409);
        }
        return { a_traiter: true, ajoutee_a_saisie_existante: false, lieu, nb_photos: captures.length };
      }

      const rangement = await rangerPhotoTerrain(tx, {
        id_campagne: value.id_campagne,
        id_auteur: moi,
        captures,
        date_prise: captures[0].date_prise,
        lieu: lieuDemande,
        objet: value.objet,
      });
      const maj = await tx.photoCapturee.updateMany({
        where: encoreLibres,
        data: {
          statut: StatutCapture.TRAITEE,
          id_traiteur: moi,
          traitee_le: new Date(),
          // lieu_nom : écrit sur les miniatures de l'écran Capture
          resultat: {
            action: "PHOTO_TERRAIN",
            id_saisie: rangement.id_saisie,
            lieu_nom: rangement.lieu.nom,
            depuis: "CAPTURE",
          },
        },
      });
      if (maj.count !== ids.length) {
        throw new AppError("Certaines photos ont déjà été validées : rechargez la page", 409);
      }
      return { a_traiter: false, ...rangement };
    });

    return NextResponse.json(
      { message: resultat.a_traiter ? "Photos envoyées au bureau" : "Photo terrain enregistrée", resultat },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
