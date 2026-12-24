import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";

// GET /api/campagnes/a-planifier — campagnes venues de Proforma sans date, en attente qu'on les
// planifie (date de début, lieu, gestionnaire). Réservé à ceux qui créent les campagnes : planifier,
// c'est créer la vraie campagne.
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const lignes = await prisma.campagneAPlanifier.findMany({
      orderBy: { date_creation: "asc" },
      include: {
        client: { select: { id_client: true, entreprise: true, nom: true, prenom: true } },
        service: { select: { id_service: true, nom: true } },
      },
    });
    return NextResponse.json({ a_planifier: lignes });
  } catch (error) {
    return handleApiError(error);
  }
}
