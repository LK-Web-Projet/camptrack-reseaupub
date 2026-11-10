import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { FORMATS_EXPORT, estFormatExport } from "@/lib/business/lotPaiement";

// GET /api/paiements/lots/[id]/fichier - Fichier du lot pour l'app de paiement. Régénéré à partir des
// lignes figées à l'export : identique à chaque téléchargement. Contient les numéros MoMo, d'où la même
// permission que la création du lot.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requirePermission(request, "paiements.lots_export");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const lot = await prisma.lotPaiement.findUnique({
      where: { id_lot: id },
      include: {
        campagne: { select: { nom_campagne: true, service: { select: { nom: true } } } },
        lignes: { orderBy: { numero: "asc" } },
      },
    });
    if (!lot) throw new AppError("Lot non trouvé", 404);
    if (!estFormatExport(lot.format)) throw new AppError(`Format d'export « ${lot.format} » plus disponible`, 400);

    const format = FORMATS_EXPORT[lot.format];
    const contenu = format.generer({
      reference: lot.reference,
      nom_campagne: lot.campagne.nom_campagne,
      nom_service: lot.campagne.service?.nom ?? null,
      lignes: lot.lignes,
    });

    await prisma.auditLog
      .create({
        data: {
          user_id: authCheck.user!.id_user,
          action: "LOT_PAIEMENT_TELECHARGE",
          ressource: "PAIEMENT",
          details: { id_lot: lot.id_lot, reference: lot.reference },
        },
      })
      .catch(() => {});

    return new NextResponse(new Uint8Array(contenu), {
      headers: {
        "Content-Type": format.contentType,
        "Content-Disposition": `attachment; filename="${lot.reference}.${format.extension}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
