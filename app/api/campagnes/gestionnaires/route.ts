import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAnyPermission } from "@/lib/middleware/authMiddleware";
import { handleApiError } from "@/lib/utils/errorHandler";
import { idsResponsablesCampagnes } from "@/lib/business/responsablesCampagnes";

export const dynamic = "force-dynamic";

/**
 * GET /api/campagnes/gestionnaires
 * Comptes proposés comme gestionnaire d'une campagne (« Planifier », « Modifier la campagne ») : les
 * responsables des campagnes (administrateurs et rôles qui créent les campagnes). /api/users est réservé
 * à l'admin : cette route n'expose que l'identité utile.
 */
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAnyPermission(request, ["campagnes.ecriture", "campagnes.modification_infos"]);
    if (!authCheck.ok) return authCheck.response;

    const ids = await idsResponsablesCampagnes();
    const gestionnaires = await prisma.user.findMany({
      where: { id_user: { in: ids } },
      select: { id_user: true, nom: true, prenom: true, email: true },
      orderBy: [{ nom: "asc" }, { prenom: "asc" }],
    });
    return NextResponse.json({ gestionnaires });
  } catch (error) {
    return handleApiError(error);
  }
}
