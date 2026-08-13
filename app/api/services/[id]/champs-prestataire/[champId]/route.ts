import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateData } from "@/lib/validation/schemas";
import { serviceChampPrestataireUpdateSchema } from "@/lib/validation/serviceChampPrestataireSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// PATCH /api/services/[id]/champs-prestataire/[champId] - Modifier un champ (ou le désactiver via actif:false)
// `cle` et `type_champ` sont immuables après création : le schéma de mise à jour ne les accepte
// pas, pour ne jamais invalider l'historique des prestataires déjà saisis avec l'ancienne définition
// du champ. Pas de suppression physique non plus — cf. `actif`.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; champId: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.services.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id, champId } = await params;

    const champ = await prisma.champs_prestataire.findUnique({ where: { id_champ_prestataire: champId } });
    if (!champ || champ.id_service !== id) throw new AppError("Champ non trouvé", 404);

    const body = await request.json();
    const validation = validateData(serviceChampPrestataireUpdateSchema, body);
    if (!validation.success) throw new AppError(validation.error, 400);

    const updated = await prisma.champs_prestataire.update({
      where: { id_champ_prestataire: champId },
      data: validation.data,
    });

    return NextResponse.json({ message: "Champ modifié avec succès", champ: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
