import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { Prisma } from "@prisma/client";
import { filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes";

/**
 * GET /api/campagnes/calendrier?year=YYYY
 * Retourne les campagnes en cours pendant l'année demandée (même partiellement),
 * avec uniquement les champs nécessaires à l'affichage du calendrier annuel.
 */
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const year = parseInt(searchParams.get("year") || "") || new Date().getFullYear();

    const start = new Date(Date.UTC(year, 0, 1));
    const end = new Date(Date.UTC(year + 1, 0, 1));

    // Campagnes qui chevauchent l'année (y compris celles commencées avant et finies après)
    const where: Prisma.CampagneWhereInput = {
      date_debut: { lt: end },
      date_fin: { gte: start },
    };

    // Superviseur (rôle restreint) : uniquement ses campagnes, actuelles ou passées
    where.AND = [filtreCampagnesVisibles(authCheck.user)];

    const campagnes = await prisma.campagne.findMany({
      where,
      select: {
        id_campagne: true,
        nom_campagne: true,
        date_debut: true,
        date_fin: true,
        status: true,
      },
      orderBy: { date_debut: "asc" },
    });

    return NextResponse.json({ year, campagnes });
  } catch (error) {
    return handleApiError(error);
  }
}
