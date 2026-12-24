import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { rechercherClientsProforma } from "@/lib/integrations/proformaClient";

// GET /api/proformas/clients?search=xxx — recherche dans les clients de Proforma (source des clients),
// pour relier une fiche client CampTrack à la sienne. Chaque résultat dit s'il est déjà relié, et à quelle
// fiche CampTrack.
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.clients.lecture);
    if (!authCheck.ok) return authCheck.response;

    const recherche = new URL(request.url).searchParams.get("search")?.trim() ?? "";
    if (recherche.length < 2) return NextResponse.json({ clients: [] });

    const clients = await rechercherClientsProforma(recherche);
    const relies = await prisma.client.findMany({
      where: { id_client_proforma: { in: clients.map((c) => c.id) } },
      select: { id_client: true, entreprise: true, id_client_proforma: true },
    });
    const parId = new Map(relies.map((r) => [r.id_client_proforma, r]));
    return NextResponse.json({
      clients: clients.map((c) => {
        const r = parId.get(c.id);
        return { ...c, relie_a: r ? { id_client: r.id_client, entreprise: r.entreprise } : null };
      }),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
