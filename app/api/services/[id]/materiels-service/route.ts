import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateData } from "@/lib/validation/schemas";
import { materielServiceCreateSchema } from "@/lib/validation/materielServiceSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// GET /api/services/[id]/materiels-service - Lister les matériels à vérifier configurés pour un service
// Lecture ouverte à ROLES.prestataires.lecture : quiconque peut déclarer une vérification matérielle
// doit pouvoir charger cette liste pour savoir quoi vérifier.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.prestataires.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;

    const service = await prisma.service.findUnique({ where: { id_service: id } });
    if (!service) throw new AppError("Service non trouvé", 404);

    const materiels = await prisma.materiels_service.findMany({
      where: { id_service: id },
      orderBy: { ordre: "asc" },
    });

    return NextResponse.json({ materiels });
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/services/[id]/materiels-service - Ajouter un matériel à vérifier pour un service
// Écriture réservée à l'ADMIN (même règle que la gestion des services eux-mêmes).
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.services.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;

    const service = await prisma.service.findUnique({ where: { id_service: id } });
    if (!service) throw new AppError("Service non trouvé", 404);

    const body = await request.json();
    const validation = validateData(materielServiceCreateSchema, body);
    if (!validation.success) throw new AppError(validation.error, 400);

    const materiel = await prisma.materiels_service.create({
      data: { ...validation.data, id_service: id },
    });

    return NextResponse.json({ message: "Matériel ajouté avec succès", materiel }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
