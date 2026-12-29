import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { reconcilierApresLien } from "@/lib/business/cumulRoles";
import { planifierFusion, resumerPlan, fusionnerPrestataires } from "@/lib/business/doublonsPrestataires";

// POST /api/prestataires/doublons/fusion — { id_garde, id_doublon, simulation? }
// simulation: true (défaut) → renvoie ce qui serait fait, sans rien écrire.
// simulation: false → fusionne le doublon dans la fiche gardée (transaction) et supprime le doublon.
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.prestataires.fusion);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json().catch(() => ({}));
    const idGarde = typeof body?.id_garde === "string" ? body.id_garde : "";
    const idDoublon = typeof body?.id_doublon === "string" ? body.id_doublon : "";
    if (!idGarde || !idDoublon) throw new AppError("Fiche à garder et fiche à fusionner requises", 400);

    if (body?.simulation !== false) {
      const plan = await planifierFusion(prisma, idGarde, idDoublon);
      return NextResponse.json({ simulation: true, plan: resumerPlan(plan) });
    }

    const resultat = await fusionnerPrestataires(idGarde, idDoublon, authCheck.user.id_user);
    // La fiche gardée peut être celle d'un superviseur : ses paiements sont regroupés s'il y a lieu
    await reconcilierApresLien(prisma, idGarde, null);
    return NextResponse.json({
      simulation: false,
      message: `${resultat.supprime.nom} fusionné dans ${resultat.garde.nom}`,
      plan: resultat,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
