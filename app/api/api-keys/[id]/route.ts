import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { validerPermissionsAttribuables } from "@/lib/rbac/catalog";

interface Params {
  params: Promise<{ id: string }>;
}

// GET /api/api-keys/[id]
export async function GET(request: NextRequest, { params }: Params) {
  try {
    const authCheck = await requirePermission(request, "api_keys.lecture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const apiKey = await prisma.apiKey.findUnique({
      where: { id_api_key: id },
      select: {
        id_api_key: true,
        nom: true,
        description: true,
        cle_prefixe: true,
        permissions: true,
        is_active: true,
        expires_at: true,
        dernier_appel: true,
        nb_appels: true,
        created_at: true,
        updated_at: true,
      },
    });

    if (!apiKey) {
      throw new AppError("Clé d'API non trouvée", 404);
    }

    return NextResponse.json({ apiKey });
  } catch (error) {
    return handleApiError(error);
  }
}

// PUT /api/api-keys/[id] - Modifier les métadonnées et permissions d'une clé API
export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const authCheck = await requirePermission(request, "api_keys.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json();
    const { nom, description, permissions, expires_at, is_active } = body;

    const existing = await prisma.apiKey.findUnique({
      where: { id_api_key: id },
    });

    if (!existing) {
      throw new AppError("Clé d'API non trouvée", 404);
    }

    let permissionCodes: string[] | undefined;
    if (permissions !== undefined) {
      const validation = validerPermissionsAttribuables(permissions);
      if (!validation.ok || validation.codes.length === 0) {
        throw new AppError(validation.ok ? "Au moins une permission est requise" : validation.error, 400);
      }
      permissionCodes = validation.codes;
    }

    let parsedExpiresAt: Date | null | undefined = undefined;
    if (expires_at !== undefined) {
      if (expires_at === null) {
        parsedExpiresAt = null;
      } else {
        parsedExpiresAt = new Date(expires_at);
        if (isNaN(parsedExpiresAt.getTime())) {
          throw new AppError("Format de date d'expiration invalide", 400);
        }
      }
    }

    const updated = await prisma.apiKey.update({
      where: { id_api_key: id },
      data: {
        nom: nom ? nom.trim() : existing.nom,
        description: description !== undefined ? description?.trim() : existing.description,
        permissions: permissionCodes ?? (existing.permissions ?? []),
        is_active: is_active !== undefined ? Boolean(is_active) : existing.is_active,
        ...(parsedExpiresAt !== undefined ? { expires_at: parsedExpiresAt } : {}),
      },
      select: {
        id_api_key: true,
        nom: true,
        description: true,
        cle_prefixe: true,
        permissions: true,
        is_active: true,
        expires_at: true,
        dernier_appel: true,
        nb_appels: true,
        created_at: true,
        updated_at: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        user_id: authCheck.user.id_user,
        action: "UPDATE_API_KEY",
        ressource: "API_KEYS",
        details: {
          apiKeyId: id,
          nom: updated.nom,
          is_active: updated.is_active,
          permissionsCount: Array.isArray(updated.permissions) ? (updated.permissions as any[]).length : 0,
        },
      },
    }).catch(() => {});

    return NextResponse.json({
      message: "Clé d'API mise à jour avec succès",
      apiKey: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// PATCH /api/api-keys/[id] - Activer ou désactiver (révoquer) rapidement une clé
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const authCheck = await requirePermission(request, "api_keys.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json();
    const { is_active } = body;

    if (typeof is_active !== "boolean") {
      throw new AppError("Le statut is_active (booléen) est requis", 400);
    }

    const updated = await prisma.apiKey.update({
      where: { id_api_key: id },
      data: { is_active },
      select: {
        id_api_key: true,
        nom: true,
        cle_prefixe: true,
        is_active: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        user_id: authCheck.user.id_user,
        action: is_active ? "ACTIVATE_API_KEY" : "REVOKE_API_KEY",
        ressource: "API_KEYS",
        details: {
          apiKeyId: id,
          nom: updated.nom,
          is_active,
        },
      },
    }).catch(() => {});

    return NextResponse.json({
      message: is_active ? "Clé d'API activée" : "Clé d'API révoquée",
      apiKey: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/api-keys/[id] - Supprimer définitivement une clé API
export async function DELETE(request: NextRequest, { params }: Params) {
  try {
    const authCheck = await requirePermission(request, "api_keys.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;

    const existing = await prisma.apiKey.findUnique({
      where: { id_api_key: id },
    });

    if (!existing) {
      throw new AppError("Clé d'API non trouvée", 404);
    }

    await prisma.apiKey.delete({
      where: { id_api_key: id },
    });

    await prisma.auditLog.create({
      data: {
        user_id: authCheck.user.id_user,
        action: "DELETE_API_KEY",
        ressource: "API_KEYS",
        details: {
          apiKeyId: id,
          nom: existing.nom,
          prefix: existing.cle_prefixe,
        },
      },
    }).catch(() => {});

    return NextResponse.json({ message: "Clé d'API supprimée avec succès" });
  } catch (error) {
    return handleApiError(error);
  }
}

