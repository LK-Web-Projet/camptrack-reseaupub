import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, requireAuth } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { invalidatePermissionsCache } from "@/lib/rbac/service";
import { validerPermissionsAttribuables, estProfilAttribuable } from "@/lib/rbac/catalog";

// GET /api/roles - Lister tous les rôles
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const simple = searchParams.get("simple") === "true";

    // Si on demande la liste simple (ex: pour les listes déroulantes de création d'utilisateurs),
    // requireAuth suffit. Pour la matrice complète de gestion, requirePermission("roles.lecture").
    if (simple) {
      const auth = await requireAuth(request);
      if (!auth.ok) return auth.response;

      const roles = await prisma.role.findMany({
        where: { is_active: true },
        select: {
          id_role: true,
          code: true,
          nom: true,
          description: true,
          is_system: true,
          restreindre_campagnes: true,
          profil: true,
        },
        orderBy: [{ is_system: "desc" }, { nom: "asc" }],
      });
      return NextResponse.json({ roles });
    }

    const authCheck = await requirePermission(request, "roles.lecture");
    if (!authCheck.ok) return authCheck.response;

    const roles = await prisma.role.findMany({
      include: {
        permissions: {
          include: {
            permission: true,
          },
        },
        _count: {
          select: { users: true },
        },
      },
      orderBy: [{ is_system: "desc" }, { created_at: "asc" }],
    });

    const formattedRoles = roles.map((r) => ({
      id_role: r.id_role,
      code: r.code,
      nom: r.nom,
      description: r.description,
      is_system: r.is_system,
      is_active: r.is_active,
      restreindre_campagnes: r.restreindre_campagnes,
      profil: r.profil,
      created_at: r.created_at,
      updated_at: r.updated_at,
      users_count: r._count.users,
      permissions: r.permissions.map((rp) => rp.permission.code),
    }));

    return NextResponse.json({ roles: formattedRoles });
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/roles - Créer un nouveau rôle personnalisé
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "roles.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();
    const { nom, code, description, restreindre_campagnes, profil = "EQUIPE", permissions = [] } = body;

    if (!nom || typeof nom !== "string" || nom.trim().length < 2) {
      throw new AppError("Le nom du rôle est requis (au moins 2 caractères)", 400);
    }
    if (!estProfilAttribuable(profil)) {
      throw new AppError("Profil métier invalide", 400);
    }

    // Normaliser ou générer le code
    let roleCode = (code || nom)
      .toUpperCase()
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "") // Supprimer les accents
      .replace(/[^A-Z0-9_]/g, "_")
      .replace(/_+/g, "_");

    if (roleCode.startsWith("_")) roleCode = roleCode.slice(1);
    if (roleCode.endsWith("_")) roleCode = roleCode.slice(0, -1);

    if (!roleCode) {
      throw new AppError("Code de rôle invalide", 400);
    }

    // Vérifier l'unicité du code
    const existing = await prisma.role.findUnique({
      where: { code: roleCode },
    });
    if (existing) {
      throw new AppError(`Un rôle avec le code "${roleCode}" existe déjà`, 409);
    }

    // Permissions sensibles (utilisateurs, rôles, clés API, paramètres) : réservées au rôle ADMIN
    const validation = validerPermissionsAttribuables(permissions);
    if (!validation.ok) {
      throw new AppError(validation.error, 400);
    }

    // Récupérer les identifiants des permissions
    const dbPermissions = await prisma.permission.findMany({
      where: { code: { in: validation.codes } },
      select: { id_permission: true, code: true },
    });

    const newRole = await prisma.role.create({
      data: {
        code: roleCode,
        nom: nom.trim(),
        description: description?.trim() || null,
        // Par défaut, un profil superviseur ne gère que ses propres campagnes (comme le rôle système)
        restreindre_campagnes:
          restreindre_campagnes !== undefined ? !!restreindre_campagnes : profil === "SUPERVISEUR_CAMPAGNE",
        profil,
        is_system: false,
        is_active: true,
        permissions: {
          create: dbPermissions.map((p) => ({
            permission_id: p.id_permission,
          })),
        },
      },
      include: {
        permissions: {
          include: { permission: true },
        },
      },
    });

    // Invalider le cache de permissions
    invalidatePermissionsCache();

    // Journal d'audit
    await prisma.auditLog.create({
      data: {
        user_id: authCheck.user.id_user,
        action: "CREATE_ROLE",
        ressource: "ROLES",
        details: {
          roleId: newRole.id_role,
          roleCode: newRole.code,
          nom: newRole.nom,
          permissionsCount: dbPermissions.length,
        },
      },
    }).catch(() => {});

    return NextResponse.json(
      {
        role: {
          id_role: newRole.id_role,
          code: newRole.code,
          nom: newRole.nom,
          description: newRole.description,
          is_system: newRole.is_system,
          is_active: newRole.is_active,
          restreindre_campagnes: newRole.restreindre_campagnes,
          profil: newRole.profil,
          permissions: newRole.permissions.map((rp) => rp.permission.code),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

