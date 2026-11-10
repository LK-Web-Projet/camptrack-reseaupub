import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { createApiKey } from "@/lib/rbac/apiKeyService";
import { validerPermissionsAttribuables } from "@/lib/rbac/catalog";

// GET /api/api-keys - Lister les clés d'API externes
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "api_keys.lecture");
    if (!authCheck.ok) return authCheck.response;

    const apiKeys = await prisma.apiKey.findMany({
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
      orderBy: { created_at: "desc" },
    });

    return NextResponse.json({ apiKeys });
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/api-keys - Créer un compte d'application et générer une clé API sécurisée
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "api_keys.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();
    const { nom, description, permissions, expires_at } = body;

    if (!nom || typeof nom !== "string" || nom.trim().length < 2) {
      throw new AppError("Le nom de l'application ou du service tiers est requis", 400);
    }

    if (!Array.isArray(permissions) || permissions.length === 0) {
      throw new AppError("Au moins une permission doit être attribuée à cette clé d'API", 400);
    }
    const validation = validerPermissionsAttribuables(permissions);
    if (!validation.ok) {
      throw new AppError(validation.error, 400);
    }

    let parsedExpiresAt: Date | null = null;
    if (expires_at) {
      parsedExpiresAt = new Date(expires_at);
      if (isNaN(parsedExpiresAt.getTime())) {
        throw new AppError("Format de date d'expiration invalide", 400);
      }
      if (parsedExpiresAt <= new Date()) {
        throw new AppError("La date d'expiration doit être dans le futur", 400);
      }
    }

    const result = await createApiKey({
      nom,
      description,
      permissions: validation.codes,
      expires_at: parsedExpiresAt,
    });

    await prisma.auditLog.create({
      data: {
        user_id: authCheck.user.id_user,
        action: "CREATE_API_KEY",
        ressource: "API_KEYS",
        details: {
          apiKeyId: result.apiKey.id_api_key,
          nom: result.apiKey.nom,
          prefix: result.apiKey.cle_prefixe,
          permissionsCount: permissions.length,
          expires_at: parsedExpiresAt?.toISOString() || null,
        },
      },
    }).catch(() => {});

    return NextResponse.json(
      {
        message: "Compte d'application et clé API créés avec succès",
        apiKey: result.apiKey,
        rawKey: result.rawKey, // IMPORTANT : affiché UNIQUEMENT cette fois-ci !
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

