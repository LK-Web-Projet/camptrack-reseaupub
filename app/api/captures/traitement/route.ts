import { NextRequest, NextResponse } from "next/server";
import { Prisma, StatutCapture } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRoles, type AuthResult } from "@/lib/middleware/authMiddleware";
import { ROLES, permissionDuGroupe } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { refusEcritureCampagne } from "@/lib/rbac/perimetreCampagnes";
import { captureTraitementSchema } from "@/lib/validation/captureSchemas";
import {
  erreurSelection,
  lirePropositionPhotoTerrain,
  STATUTS_A_TRAITER,
  type ActionTraitement,
} from "@/lib/business/captureTraitement";
import { rangerPhotoTerrain } from "@/lib/business/rangementPhotoTerrain";

/**
 * Droit du processus visé, en plus de captures.traitement : ranger une photo ne doit pas permettre
 * plus que la saisie directe (ex. créer une photo terrain demande photos_terrain.ecriture).
 */
function aLeDroit(auth: AuthResult, groupe: readonly string[]): boolean {
  const code = permissionDuGroupe(groupe);
  const ctx = auth.roleContext;
  if (ctx && code) return ctx.isAdmin || ctx.hasPermission(code);
  const role = auth.user?.role?.code || auth.user?.type_user;
  return role === "ADMIN" || groupe.includes(role);
}

/**
 * Page « Photos à traiter » (puis agent IA) : une action sur une sélection de photos capturées.
 * - PHOTO_TERRAIN : une saisie de photos terrain avec toutes les photos (auteur = le superviseur qui
 *   les a prises, date = celle de la première prise de vue, sauf correction). Campagne avec véhicule :
 *   le lieu est retrouvé ou créé, apprend sa position, et un lieu déjà saisi ce jour-là est complété ;
 * - AFFICHE_PRESTATAIRE : la photo devient l'affiche de l'affectation (même règle que la saisie
 *   directe : sur un renouvellement, le début de l'affectation passe à aujourd'hui) ;
 * - DEJA_SAISIE : la saisie a été faite par un autre écran, la photo sort de la liste ;
 * - REJETER : photo floue, hors sujet, en double… avec un motif.
 */
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.captures.traitement);
    if (!authCheck.ok) return authCheck.response;

    const { error, value } = captureTraitementSchema.validate(await request.json(), { abortEarly: false });
    if (error) throw new AppError(error.details.map((d) => d.message).join(", "), 400);
    const action = value.action as ActionTraitement;
    const ids: string[] = value.ids;

    const captures = await prisma.photoCapturee.findMany({
      where: { id_capture: { in: ids } },
      orderBy: { date_prise: "asc" },
    });
    const erreur = erreurSelection(ids, captures, action);
    if (erreur) throw new AppError(erreur, 400);

    // Superviseur (rôle restreint) qui aurait ce droit : seulement ses campagnes actuelles
    for (const idCampagne of new Set(captures.map((c) => c.id_campagne))) {
      const refus = await refusEcritureCampagne(authCheck.user, idCampagne);
      if (refus) return refus;
    }

    if (action === "PHOTO_TERRAIN" && !aLeDroit(authCheck, ROLES.photos_terrain.ecriture)) {
      throw new AppError("Accès refusé - Permission manquante : photos_terrain.ecriture", 403);
    }
    if (action === "AFFICHE_PRESTATAIRE" && !aLeDroit(authCheck, ROLES.prestataires.ecriture)) {
      throw new AppError("Accès refusé - Permission manquante : prestataires.ecriture", 403);
    }

    const idCampagne = captures[0].id_campagne;
    const idTraiteur: string = authCheck.user.id_user;
    const statutFinal = action === "REJETER" ? StatutCapture.REJETEE : StatutCapture.TRAITEE;

    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: idCampagne },
      select: { service: { select: { necessite_vehicule: true } } },
    });
    const avecVehicule = campagne?.service?.necessite_vehicule !== false;
    // Auteur et date : ceux de la série validée sur le téléphone, pas d'une photo ajoutée par le bureau
    const reference = captures.find((c) => lirePropositionPhotoTerrain(c.proposition)) ?? captures[0];
    const datePrise: Date = value.date_prise ?? reference.date_prise;

    const resultat = await prisma.$transaction(async (tx) => {
      let detail: Prisma.InputJsonObject = { action };

      if (action === "PHOTO_TERRAIN" && avecVehicule) {
        const rangement = await rangerPhotoTerrain(tx, {
          id_campagne: idCampagne,
          id_auteur: reference.id_auteur,
          captures,
          date_prise: datePrise,
          lieu: { nom: value.lieu_nom, ville: value.lieu_ville || "", villeConfirmee: true },
          objet: value.objet,
          typologie: value.typologie,
        });
        detail = {
          action,
          id_saisie: rangement.id_saisie,
          lieu_nom: rangement.lieu.nom,
          ajoutee_a_saisie_existante: rangement.ajoutee_a_saisie_existante,
        };
      } else if (action === "PHOTO_TERRAIN") {
        const saisie = await tx.photoTerrain.create({
          data: {
            id_campagne: idCampagne,
            id_auteur: reference.id_auteur,
            lieu_nom: value.lieu_nom,
            lieu_ville: value.lieu_ville || null,
            objet: value.objet || null,
            typologie: value.typologie || null,
            date_prise: datePrise,
            urls: captures.map((c) => c.url),
          },
          select: { id_saisie: true },
        });
        detail = { action, id_saisie: saisie.id_saisie };
      }

      if (action === "AFFICHE_PRESTATAIRE") {
        const idPrestataire: string = value.id_prestataire;
        const affectation = await tx.prestataireCampagne.findUnique({
          where: { id_campagne_id_prestataire: { id_campagne: idCampagne, id_prestataire: idPrestataire } },
          select: { status: true, image_affiche: true, campagne: { select: { id_campagne_parent: true } } },
        });
        if (!affectation || affectation.status === "ANNULE") {
          throw new AppError("Ce prestataire n'est pas affecté à cette campagne", 400);
        }
        await tx.prestataireCampagne.update({
          where: { id_campagne_id_prestataire: { id_campagne: idCampagne, id_prestataire: idPrestataire } },
          data: {
            image_affiche: captures[0].url,
            // Même règle que PUT /api/campagnes/[id]/prestataires/[prestataireId]
            ...(affectation.campagne.id_campagne_parent ? { date_creation: new Date() } : {}),
          },
        });
        detail = {
          action,
          id_campagne: idCampagne,
          id_prestataire: idPrestataire,
          affiche_remplacee: affectation.image_affiche,
        };
      }

      // Garde contre un double traitement simultané (deux personnes, ou une personne et l'agent)
      const maj = await tx.photoCapturee.updateMany({
        where: { id_capture: { in: ids }, statut: { in: [...STATUTS_A_TRAITER] } },
        data: {
          statut: statutFinal,
          id_traiteur: idTraiteur,
          traitee_le: new Date(),
          resultat: detail,
          motif_rejet: action === "REJETER" ? value.motif : null,
          ...(action === "AFFICHE_PRESTATAIRE" ? { id_prestataire: value.id_prestataire } : {}),
        },
      });
      if (maj.count !== ids.length) {
        throw new AppError("Certaines photos viennent d'être traitées par quelqu'un d'autre : rechargez la liste", 409);
      }
      return detail;
    });

    return NextResponse.json({ message: "Photos traitées", resultat });
  } catch (error) {
    return handleApiError(error);
  }
}
