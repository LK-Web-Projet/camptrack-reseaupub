import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { signalerTropPercuSuperviseur } from "@/lib/business/paiementSuperviseur";

// POST /api/paiements-superviseur/[id]/trop-percu - Signaler un trop-perçu sur un paiement déjà payé.
// Ajoute une note « Trop-perçu à régulariser : X F (motif) » ; le montant payé ne change pas.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireRoles(request, ROLES.paiements.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const montant = Number(body?.montant);
    if (body?.motif !== undefined && body.motif !== null && typeof body.motif !== "string") {
      throw new AppError("Motif invalide", 400);
    }

    const paiement = await signalerTropPercuSuperviseur(prisma, id, { montant, motif: body?.motif });

    await prisma.auditLog
      .create({
        data: {
          user_id: authCheck.user!.id_user,
          action: "PAIEMENT_SUPERVISEUR_TROP_PERCU",
          ressource: "PAIEMENT",
          details: {
            id_paiement_superviseur: id,
            montant_trop_percu: montant,
            motif: typeof body?.motif === "string" ? body.motif.trim() : null,
            montant_paye: paiement.montant_total,
          },
        },
      })
      .catch((e: unknown) => console.error("[PAIEMENT_SUPERVISEUR] Échec de l'audit", e));

    return NextResponse.json({ message: "Trop-perçu signalé", paiement });
  } catch (error) {
    return handleApiError(error);
  }
}
