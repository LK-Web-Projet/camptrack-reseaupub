import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAnyPermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { peutVoirCampagne } from "@/lib/rbac/perimetreCampagnes";
import { CODES_TYPE_CAPTURE, TYPES_UNE_FOIS_PAR_CAMPAGNE } from "@/lib/business/captureRegles";
import type { TypeCapture } from "@prisma/client";

interface Fait {
  url: string | null;
  statut: "EN_ATTENTE" | "A_VERIFIER" | "TRAITEE" | "SAISIE";
}

/**
 * Prestataires affectés à une campagne (hors affectations annulées), avec leur dernière photo de
 * profil : cartes de l'écran Capture et de la page « Photos à traiter ».
 *
 * Avec `type` (affiche ou vérification, faites une fois par campagne), chaque prestataire porte `fait` :
 * la photo qui le classe dans « Déjà faits » sur l'écran Capture. Comptent : une photo capturée de ce
 * type non rejetée (tous superviseurs confondus), ou la saisie déjà faite par l'écran habituel (affiche
 * posée sur l'affectation, vérification du matériel enregistrée). Une photo rejetée remet le
 * prestataire dans « reste à faire ».
 */
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAnyPermission(request, ["captures.ecriture", "captures.traitement"]);
    if (!authCheck.ok) return authCheck.response;

    const params = new URL(request.url).searchParams;
    const idCampagne = params.get("id_campagne");
    const type = params.get("type");
    if (!idCampagne) throw new AppError("La campagne est requise", 400);
    if (type && !CODES_TYPE_CAPTURE.includes(type)) throw new AppError("Type de photo inconnu", 400);
    if (!(await peutVoirCampagne(authCheck.user, idCampagne))) {
      throw new AppError("Accès refusé - Cette campagne ne fait pas partie de vos campagnes", 403);
    }

    const affectations = await prisma.prestataireCampagne.findMany({
      where: { id_campagne: idCampagne, NOT: { status: "ANNULE" } },
      select: {
        status: true,
        image_affiche: true,
        prestataire: {
          select: {
            id_prestataire: true,
            nom: true,
            prenom: true,
            plaque: true,
            id_verification: true,
            photos: { select: { url: true }, orderBy: { created_at: "desc" }, take: 1 },
          },
        },
      },
      orderBy: [{ prestataire: { nom: "asc" } }, { prestataire: { prenom: "asc" } }],
    });

    const faits = new Map<string, Fait>();
    if (type && TYPES_UNE_FOIS_PAR_CAMPAGNE.includes(type)) {
      // Saisies faites par l'écran habituel (avant l'écran Capture, ou en parallèle)
      if (type === "AFFICHE_PRESTATAIRE") {
        for (const a of affectations) {
          if (a.image_affiche) faits.set(a.prestataire.id_prestataire, { url: a.image_affiche, statut: "SAISIE" });
        }
      }
      if (type === "VERIFICATION_MATERIEL") {
        const verifications = await prisma.materielsCase.findMany({
          where: { id_campagne: idCampagne, id_prestataire: { not: null } },
          select: { id_prestataire: true, photo_url: true },
          orderBy: { date_creation: "desc" },
        });
        for (const v of verifications) {
          if (v.id_prestataire && !faits.has(v.id_prestataire)) {
            faits.set(v.id_prestataire, { url: v.photo_url, statut: "SAISIE" });
          }
        }
      }
      // Photos capturées de ce type, non rejetées : la plus récente l'emporte sur la saisie
      const captures = await prisma.photoCapturee.findMany({
        where: {
          id_campagne: idCampagne,
          type: type as TypeCapture,
          id_prestataire: { not: null },
          statut: { not: "REJETEE" },
        },
        select: { id_prestataire: true, url: true, statut: true },
        orderBy: { created_at: "asc" },
      });
      for (const c of captures) {
        if (c.id_prestataire) faits.set(c.id_prestataire, { url: c.url, statut: c.statut as Fait["statut"] });
      }
    }

    const prestataires = affectations.map((a) => ({
      id_prestataire: a.prestataire.id_prestataire,
      nom: a.prestataire.nom,
      prenom: a.prestataire.prenom,
      plaque: a.prestataire.plaque,
      id_verification: a.prestataire.id_verification,
      photo: a.prestataire.photos[0]?.url ?? null,
      statut_affectation: a.status,
      image_affiche: a.image_affiche,
      fait: faits.get(a.prestataire.id_prestataire) ?? null,
    }));

    return NextResponse.json({ prestataires });
  } catch (error) {
    return handleApiError(error);
  }
}
