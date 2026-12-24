import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { estRestreintASesCampagnes } from "@/lib/rbac/perimetreCampagnes";
import { fenetreCapture } from "@/lib/business/captureRegles";

/**
 * Campagnes proposées à l'écran Capture : commencées au plus tard aujourd'hui, finies depuis 7 jours
 * au plus, non annulées. Un superviseur ne voit que celles qu'il supervise actuellement (les seules
 * où il peut envoyer une photo).
 */
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.captures.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { debutAuPlusTard, finAuPlusTot } = fenetreCapture();
    const where: Prisma.CampagneWhereInput = {
      status: { not: "ANNULEE" },
      date_debut: { lte: debutAuPlusTard },
      date_fin: { gte: finAuPlusTot },
    };
    if (estRestreintASesCampagnes(authCheck.user)) where.id_superviseur = authCheck.user.id_user;

    const campagnes = await prisma.campagne.findMany({
      where,
      select: {
        id_campagne: true,
        nom_campagne: true,
        numero_campagne: true,
        date_debut: true,
        date_fin: true,
        status: true,
        client: { select: { entreprise: true } },
        // necessite_vehicule : types proposés (pas d'arrêt de rapport pour une campagne avec véhicule)
        service: { select: { nom: true, necessite_vehicule: true } },
      },
      // Les campagnes qui finissent le plus tard (donc encore en cours) d'abord
      orderBy: [{ date_fin: "desc" }, { nom_campagne: "asc" }],
      take: 200,
    });

    return NextResponse.json({ campagnes });
  } catch (error) {
    return handleApiError(error);
  }
}
