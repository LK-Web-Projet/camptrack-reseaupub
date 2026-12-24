import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyIntegrationKeyAsync } from "@/lib/integrationAuth";
import { handleApiError } from "@/lib/utils/errorHandler";
import { clientProformaSchema } from "@/lib/business/campagnesProformaRegles";
import { joindreCampagneAProforma } from "@/lib/business/campagnesProforma";

const joindreSchema = z.object({
  id_proforma: z.string().trim().min(1).max(100),
  // Client de la proforma : relie aussi la fiche client de la campagne si elle ne l'est pas encore.
  client: clientProformaSchema.nullish(),
});

// POST /api/integration/campagnes/[id]/proforma — « Joindre à une campagne existante » depuis Proforma :
// relie cette campagne (souvent créée à la main) à la proforma. Renvoie aussi la proforma qu'elle avait
// avant (id_proforma_precedente), pour que Proforma puisse le signaler.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authError = await verifyIntegrationKeyAsync(request, { requiredPermission: "campagnes.modification" });
  if (authError) return authError;

  try {
    const { id } = await params;
    const validation = joindreSchema.safeParse(await request.json().catch(() => null));
    if (!validation.success) {
      return NextResponse.json({ error: "Proforma ou client invalide." }, { status: 400 });
    }
    const campagne = await joindreCampagneAProforma(id, validation.data);
    return NextResponse.json({ campagne });
  } catch (error) {
    return handleApiError(error);
  }
}
