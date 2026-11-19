import { NextRequest, NextResponse } from "next/server";
import { UserType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAnyPermission } from "@/lib/middleware/authMiddleware";
import { handleApiError } from "@/lib/utils/errorHandler";

export const dynamic = "force-dynamic";

/**
 * GET /api/campagnes/superviseurs
 * Superviseurs actifs à proposer dans les formulaires de campagne (création, changement de
 * superviseur). /api/users est réservé à l'admin : cette route n'expose que l'identité utile.
 */
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAnyPermission(request, ["campagnes.ecriture", "campagnes.superviseur"]);
    if (!authCheck.ok) return authCheck.response;

    const superviseurs = await prisma.user.findMany({
      where: { type_user: UserType.SUPERVISEUR_CAMPAGNE, is_active: true },
      select: { id_user: true, nom: true, prenom: true, email: true, contact: true },
      orderBy: [{ nom: "asc" }, { prenom: "asc" }],
    });
    return NextResponse.json({ superviseurs });
  } catch (error) {
    return handleApiError(error);
  }
}
