import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { peutVoirCampagne } from "@/lib/rbac/perimetreCampagnes";
import { classerLieux, PRECISION_MAX_METRES, type Position } from "@/lib/business/capturePhotoTerrain";

/** Nombre d'un paramètre d'URL, null s'il est absent ou illisible. */
function nombre(valeur: string | null): number | null {
  if (valeur === null || valeur === "") return null;
  const n = Number(valeur);
  return Number.isFinite(n) ? n : null;
}

/**
 * Écran Capture, « Photo terrain » : lieux à proposer sur l'écran de validation, à partir de la
 * position du téléphone (calcul fait ici, aucun service de carte extérieur). Ordre : lieux à moins de
 * 150 m (le premier est choisi d'office), lieux déjà utilisés sur la campagne, puis tous les autres.
 */
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.captures.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const params = new URL(request.url).searchParams;
    const idCampagne = params.get("id_campagne");
    if (!idCampagne) throw new AppError("La campagne est requise", 400);
    if (!(await peutVoirCampagne(authCheck.user, idCampagne))) {
      throw new AppError("Accès refusé - Cette campagne ne fait pas partie de vos campagnes", 403);
    }

    const latitude = nombre(params.get("latitude"));
    const longitude = nombre(params.get("longitude"));
    const precision = nombre(params.get("precision_gps"));
    const ici: Position | null =
      latitude !== null &&
      longitude !== null &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180 &&
      (precision === null || precision <= PRECISION_MAX_METRES)
        ? { latitude, longitude }
        : null;

    const [lieux, campagne, photos, arrets] = await Promise.all([
      prisma.lieu.findMany({ select: { id_lieu: true, nom: true, ville: true, latitude: true, longitude: true } }),
      prisma.campagne.findUnique({ where: { id_campagne: idCampagne }, select: { id_lieu: true } }),
      prisma.photoTerrain.findMany({
        where: { id_campagne: idCampagne, id_lieu: { not: null } },
        select: { id_lieu: true },
        distinct: ["id_lieu"],
      }),
      prisma.rapport_journalier_arrets.findMany({
        where: { rapports_journaliers: { id_campagne: idCampagne }, id_lieu: { not: null } },
        select: { id_lieu: true },
        distinct: ["id_lieu"],
      }),
    ]);

    const idsCampagne = new Set<string>();
    if (campagne?.id_lieu) idsCampagne.add(campagne.id_lieu);
    for (const l of [...photos, ...arrets]) if (l.id_lieu) idsCampagne.add(l.id_lieu);

    return NextResponse.json({ lieux: classerLieux(lieux, ici, idsCampagne), gps: ici !== null });
  } catch (error) {
    return handleApiError(error);
  }
}
