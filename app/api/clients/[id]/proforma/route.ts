import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { AppError, handleApiError } from "@/lib/utils/errorHandler";

const lienSchema = z.object({
  // Identifiant du client dans Proforma ; null pour retirer le lien.
  id_client_proforma: z.string().trim().min(1).max(100).nullable(),
  // Nom dans Proforma : repris comme nom d'entreprise (Proforma est la source des clients).
  nom: z.string().trim().min(1).max(200).nullish(),
});

// PUT /api/clients/[id]/proforma — relier (ou délier) cette fiche client à sa fiche Proforma. Une fiche
// Proforma n'est reliée qu'à une seule fiche CampTrack.
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireRoles(request, ROLES.clients.modification);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const validation = lienSchema.safeParse(await request.json().catch(() => null));
    if (!validation.success) return NextResponse.json({ error: "Client Proforma invalide." }, { status: 400 });
    const { id_client_proforma, nom } = validation.data;

    const client = await prisma.client.findUnique({ where: { id_client: id }, select: { id_client: true } });
    if (!client) throw new AppError("Client non trouvé", 404);

    if (id_client_proforma) {
      const dejaRelie = await prisma.client.findUnique({
        where: { id_client_proforma },
        select: { id_client: true, entreprise: true },
      });
      if (dejaRelie && dejaRelie.id_client !== id) {
        throw new AppError(`Ce client Proforma est déjà relié à la fiche « ${dejaRelie.entreprise} ».`, 409);
      }
    }

    const maj = await prisma.client.update({
      where: { id_client: id },
      data: { id_client_proforma, ...(id_client_proforma && nom ? { entreprise: nom } : {}) },
      select: { id_client: true, entreprise: true, id_client_proforma: true },
    });
    return NextResponse.json({ message: id_client_proforma ? "Client relié à Proforma." : "Lien avec Proforma retiré.", client: maj });
  } catch (error) {
    return handleApiError(error);
  }
}
