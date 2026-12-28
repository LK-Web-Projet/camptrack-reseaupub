import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { clientProformaSchema } from "@/lib/business/campagnesProformaRegles";
import { chercherClientPourProforma, creerClientDepuisProforma, relierClientProforma } from "@/lib/business/clientsProforma";

const demandeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("CHERCHER"), client: clientProformaSchema }),
  z.object({ action: z.literal("RELIER"), client: clientProformaSchema, id_client: z.string().trim().min(1) }),
  z.object({ action: z.literal("CREER"), client: clientProformaSchema }),
]);

// POST /api/clients/depuis-proforma — client d'une proforma choisie à la création d'une campagne :
// - CHERCHER : fiche déjà reliée (`relie`), ou fiches qui lui ressemblent (`candidats`) à confirmer ;
// - RELIER : la fiche confirmée est reliée au client Proforma ;
// - CREER : une fiche est créée depuis Proforma et reliée.
// Droit de créer une campagne (le client fait partie de la campagne créée).
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const validation = demandeSchema.safeParse(await request.json().catch(() => null));
    if (!validation.success) return NextResponse.json({ error: "Client de la proforma invalide." }, { status: 400 });
    const demande = validation.data;

    if (demande.action === "CHERCHER") {
      return NextResponse.json(await chercherClientPourProforma(prisma, demande.client));
    }
    if (demande.action === "RELIER") {
      const client = await prisma.$transaction((tx) => relierClientProforma(tx, demande.id_client, demande.client));
      return NextResponse.json({ client });
    }
    const client = await prisma.$transaction((tx) => creerClientDepuisProforma(tx, demande.client));
    return NextResponse.json({ client }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
