import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { appliquerTarifAuxPaiementsEnAttente } from "@/lib/business/paiementSuperviseur";

// POST /api/services/[id]/appliquer-tarif-superviseur - Applique le tarif journalier actuel du service
// aux paiements superviseur EN_ATTENTE de ses campagnes (ex. paiements générés à 0 F avant que le tarif
// soit renseigné). Même droit que la modification du tarif. Payés, annulés et facturés : inchangés.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireRoles(request, ROLES.services.modification);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const service = await prisma.service.findUnique({
      where: { id_service: id },
      select: { id_service: true, nom: true, tarif_journalier_superviseur: true },
    });
    if (!service) throw new AppError("Service non trouvé", 404);
    if (service.tarif_journalier_superviseur <= 0) {
      throw new AppError("Renseignez d'abord le tarif journalier superviseur de ce service", 400);
    }

    const resultat = await appliquerTarifAuxPaiementsEnAttente(prisma, id, service.tarif_journalier_superviseur);

    await prisma.auditLog
      .create({
        data: {
          user_id: authCheck.user!.id_user,
          action: "TARIF_SUPERVISEUR_APPLIQUE",
          ressource: "PAIEMENT",
          details: { id_service: id, tarif: service.tarif_journalier_superviseur, ...resultat },
        },
      })
      .catch((e: unknown) => console.error("[TARIF_SUPERVISEUR] Échec de l'audit", e));

    return NextResponse.json(resultat);
  } catch (error) {
    return handleApiError(error);
  }
}
