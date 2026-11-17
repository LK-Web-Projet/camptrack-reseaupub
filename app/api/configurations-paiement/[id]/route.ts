import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles, requirePermission } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import {
  configurationPaiementUpdateSchema,
  validateData,
  type ConfigurationPaiement,
} from "@/lib/validation/configurationPaiementSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// GET /api/configurations-paiement/[id] - Récupérer une configuration de paiement
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.configurations_paiement.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;

    const configuration = await prisma.configurationPaiement.findUnique({
      where: { id_configuration: id },
      include: { service: { select: { id_service: true, nom: true } } },
    });

    if (!configuration) {
      throw new AppError("Configuration de paiement non trouvée", 404);
    }

    return NextResponse.json({ configuration });
  } catch (error) {
    return handleApiError(error);
  }
}

// PUT /api/configurations-paiement/[id] - Modifier une configuration de paiement
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requirePermission(request, "configurations_paiement.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json();

    const validation = validateData(configurationPaiementUpdateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const data = validation.data as Partial<ConfigurationPaiement>;

    const existingConfig = await prisma.configurationPaiement.findUnique({
      where: { id_configuration: id },
    });
    if (!existingConfig) {
      throw new AppError("Configuration de paiement non trouvée", 404);
    }

    const nextIdService = data.id_service ?? existingConfig.id_service;
    const nextTypeClient = data.type_client ?? existingConfig.type_client;

    if (data.id_service !== undefined) {
      const service = await prisma.service.findUnique({ where: { id_service: data.id_service } });
      if (!service) {
        throw new AppError("Service non trouvé", 404);
      }
    }

    if (nextIdService !== existingConfig.id_service || nextTypeClient !== existingConfig.type_client) {
      const conflict = await prisma.configurationPaiement.findUnique({
        where: { id_service_type_client: { id_service: nextIdService, type_client: nextTypeClient } },
      });
      if (conflict) {
        throw new AppError(
          "Une configuration existe déjà pour ce service et ce type de client",
          409
        );
      }
    }

    const configuration = await prisma.configurationPaiement.update({
      where: { id_configuration: id },
      data,
      include: { service: { select: { id_service: true, nom: true } } },
    });

    return NextResponse.json({
      message: "Configuration de paiement modifiée avec succès",
      configuration,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/configurations-paiement/[id] - Supprimer une configuration de paiement
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requirePermission(request, "configurations_paiement.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;

    const existingConfig = await prisma.configurationPaiement.findUnique({
      where: { id_configuration: id },
    });
    if (!existingConfig) {
      throw new AppError("Configuration de paiement non trouvée", 404);
    }

    await prisma.configurationPaiement.delete({ where: { id_configuration: id } });

    return NextResponse.json({ message: "Configuration de paiement supprimée avec succès" });
  } catch (error) {
    return handleApiError(error);
  }
}
