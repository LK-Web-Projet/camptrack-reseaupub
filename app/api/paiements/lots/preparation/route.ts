import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { chargerCandidats } from "@/lib/business/lotPaiementService";
import { FORMATS_EXPORT, FORMAT_PAR_DEFAUT, LIBELLES_ANOMALIES } from "@/lib/business/lotPaiement";

// GET /api/paiements/lots/preparation?id_campagne=… - Aperçu d'un paiement groupé : paiements de la
// campagne qui ont un reste à payer, avec ce qui empêche certains d'entrer dans un lot.
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "paiements.lots_export");
    if (!authCheck.ok) return authCheck.response;

    const idCampagne = new URL(request.url).searchParams.get("id_campagne");
    if (!idCampagne) throw new AppError("Choisissez une campagne", 400);

    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: idCampagne },
      select: { id_campagne: true, nom_campagne: true, client: { select: { nom: true } } },
    });
    if (!campagne) throw new AppError("Campagne non trouvée", 404);

    const candidats = await chargerCandidats(idCampagne);

    return NextResponse.json({
      campagne,
      candidats,
      formats: Object.entries(FORMATS_EXPORT).map(([code, f]) => ({ code, libelle: f.libelle })),
      format_par_defaut: FORMAT_PAR_DEFAUT,
      libelles_anomalies: LIBELLES_ANOMALIES,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
