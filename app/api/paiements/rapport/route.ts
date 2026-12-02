import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { bornesJourBenin } from "@/lib/utils/dateHeureBenin";
import { chargerDonneesRapportPaiements, construireRapportPaiements } from "@/lib/business/rapportPaiements";

// GET /api/paiements/rapport?date_debut=AAAA-MM-JJ&date_fin=AAAA-MM-JJ
// Rapport d'état des paiements (prestataires + superviseurs) de toutes les campagnes actives sur la
// période, regroupées par campagne mère (voir lib/business/rapportPaiements.ts).
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "paiements.lecture");
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const dateDebutParam = searchParams.get("date_debut");
    const dateFinParam = searchParams.get("date_fin");
    if (!dateDebutParam || !dateFinParam) {
      throw new AppError("date_debut et date_fin sont requis (AAAA-MM-JJ)", 400);
    }
    const bornesDebut = bornesJourBenin(dateDebutParam);
    const bornesFin = bornesJourBenin(dateFinParam);
    if (!bornesDebut || !bornesFin) throw new AppError("Dates invalides (attendu AAAA-MM-JJ)", 400);
    if (bornesFin.fin < bornesDebut.debut) throw new AppError("date_fin doit être après date_debut", 400);

    const { campagnes, nomsRacinesHorsPeriode } = await chargerDonneesRapportPaiements(
      prisma,
      bornesDebut.debut,
      bornesFin.fin
    );
    const rapport = construireRapportPaiements(
      campagnes,
      { debut: dateDebutParam, fin: dateFinParam },
      nomsRacinesHorsPeriode
    );

    return NextResponse.json(rapport);
  } catch (error) {
    return handleApiError(error);
  }
}
