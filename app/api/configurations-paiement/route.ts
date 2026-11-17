import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles, requirePermission } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import {
  configurationPaiementCreateSchema,
  validateData,
  type ConfigurationPaiement,
} from "@/lib/validation/configurationPaiementSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// GET /api/configurations-paiement - Lister toutes les configurations de paiement
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.configurations_paiement.lecture);
    if (!authCheck.ok) return authCheck.response;

    const configurations = await prisma.configurationPaiement.findMany({
      include: {
        service: {
          select: {
            id_service: true,
            nom: true,
          },
        },
      },
      orderBy: [{ service: { nom: "asc" } }, { type_client: "asc" }],
    });

    return NextResponse.json({ configurations });
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/configurations-paiement - Créer une configuration de paiement
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "configurations_paiement.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();

    const validation = validateData(configurationPaiementCreateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const { id_service, type_client, montant_base, montant_penalite, montant_desinstallation } =
      validation.data as ConfigurationPaiement;

    const service = await prisma.service.findUnique({ where: { id_service } });
    if (!service) {
      throw new AppError("Service non trouvé", 404);
    }

    const existing = await prisma.configurationPaiement.findUnique({
      where: { id_service_type_client: { id_service, type_client } },
    });
    if (existing) {
      throw new AppError(
        `Une configuration existe déjà pour le service "${service.nom}" et le type de client ${type_client}`,
        409
      );
    }

    const configuration = await prisma.configurationPaiement.create({
      data: {
        id_service,
        type_client,
        montant_base,
        montant_penalite: montant_penalite ?? 0,
        montant_desinstallation: montant_desinstallation ?? 0,
      },
      include: {
        service: { select: { id_service: true, nom: true } },
      },
    });

    return NextResponse.json(
      { message: "Configuration de paiement créée avec succès", configuration },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
