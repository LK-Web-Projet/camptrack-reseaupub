import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateData } from "@/lib/validation/schemas";
import { materielServiceUpdateSchema } from "@/lib/validation/materielServiceSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// PATCH /api/services/[id]/materiels-service/[materielId] - Modifier un matériel (ou le désactiver via actif:false)
// Pas de suppression physique : uniquement `actif:false`, pour ne jamais invalider une vérification
// déjà enregistrée qui référence ce matériel via id_materiel_service.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; materielId: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.services.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id, materielId } = await params;

    const materiel = await prisma.materiels_service.findUnique({ where: { id_materiel_service: materielId } });
    if (!materiel || materiel.id_service !== id) throw new AppError("Matériel non trouvé", 404);

    const body = await request.json();
    const validation = validateData(materielServiceUpdateSchema, body);
    if (!validation.success) throw new AppError(validation.error, 400);

    const updated = await prisma.materiels_service.update({
      where: { id_materiel_service: materielId },
      data: validation.data,
    });

    return NextResponse.json({ message: "Matériel modifié avec succès", materiel: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
