import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateData } from "@/lib/validation/schemas";
import { serviceChampRapportCreateSchema } from "@/lib/validation/serviceChampRapportSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// GET /api/services/[id]/champs-rapport - Lister les champs de rapport configurés pour un service
// Lecture ouverte à ROLES.rapports_journaliers (inclut EQUIPE) : l'équipe terrain doit pouvoir
// charger cette liste pour savoir quoi remplir dans le formulaire de saisie journalière.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;

    const service = await prisma.service.findUnique({ where: { id_service: id } });
    if (!service) throw new AppError("Service non trouvé", 404);

    const champs = await prisma.serviceChampRapport.findMany({
      where: { id_service: id },
      orderBy: { ordre: "asc" },
    });

    return NextResponse.json({ champs });
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/services/[id]/champs-rapport - Ajouter un champ de rapport à un service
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
    const validation = validateData(serviceChampRapportCreateSchema, body);
    if (!validation.success) throw new AppError(validation.error, 400);

    const champ = await prisma.serviceChampRapport.create({
      data: { ...validation.data, id_service: id },
    });

    return NextResponse.json({ message: "Champ ajouté avec succès", champ }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
