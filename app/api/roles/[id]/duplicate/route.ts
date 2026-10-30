import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { invalidatePermissionsCache } from "@/lib/rbac/service";
import { SENSITIVE_PERMISSION_CODES } from "@/lib/rbac/catalog";

interface Params {
  params: Promise<{ id: string }>;
}

// POST /api/roles/[id]/duplicate - Dupliquer un rôle existant avec toutes ses permissions
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const authCheck = await requirePermission(request, "roles.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json();
    const { nom, code, description } = body;

    const sourceRole = await prisma.role.findUnique({
      where: { id_role: id },
      include: {
        permissions: {
          select: { permission_id: true, permission: { select: { code: true } } },
        },
      },
    });

    if (!sourceRole) {
      throw new AppError("Rôle source non trouvé", 404);
    }

    const newNom = (nom || `${sourceRole.nom} (Copie)`).trim();

    // Générer un code unique
    let newCode = (code || `${sourceRole.code}_COPIE`)
      .toUpperCase()
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Z0-9_]/g, "_")
      .replace(/_+/g, "_");

    if (newCode.startsWith("_")) newCode = newCode.slice(1);
    if (newCode.endsWith("_")) newCode = newCode.slice(0, -1);

    // Si le code existe déjà, ajouter un suffixe numérique
    let finalCode = newCode;
    let counter = 1;
    while (await prisma.role.findUnique({ where: { code: finalCode } })) {
      finalCode = `${newCode}_${counter++}`;
    }

    // Protection stricte : Seul un ADMIN peut dupliquer un rôle comportant des permissions sensibles
    const isCallerAdmin = authCheck.user?.type_user === "ADMIN" || authCheck.roleCode === "ADMIN";
    const hasSensitive = sourceRole.permissions.some((p) =>
      SENSITIVE_PERMISSION_CODES.includes(p.permission.code)
    );

    if (hasSensitive && !isCallerAdmin) {
      throw new AppError(
        "Seul un administrateur système peut dupliquer un rôle contenant des permissions d'administration sensibles",
        403
      );
    }

    const duplicatedRole = await prisma.role.create({
      data: {
        code: finalCode,
        nom: newNom,
        description: description?.trim() || sourceRole.description,
        is_system: false,
        is_active: true,
        restreindre_campagnes: sourceRole.restreindre_campagnes,
        permissions: {
          create: sourceRole.permissions.map((p) => ({
            permission_id: p.permission_id,
          })),
        },
      },
      include: {
        permissions: {
          include: { permission: true },
        },
      },
    });

    invalidatePermissionsCache();

    await prisma.auditLog.create({
      data: {
        user_id: authCheck.user.id_user,
        action: "DUPLICATE_ROLE",
        ressource: "ROLES",
        details: {
          sourceRoleId: sourceRole.id_role,
          sourceRoleCode: sourceRole.code,
          newRoleId: duplicatedRole.id_role,
          newRoleCode: duplicatedRole.code,
        },
      },
    }).catch(() => {});

    return NextResponse.json(
      {
        message: "Rôle dupliqué avec succès",
        role: {
          id_role: duplicatedRole.id_role,
          code: duplicatedRole.code,
          nom: duplicatedRole.nom,
          description: duplicatedRole.description,
          is_system: duplicatedRole.is_system,
          is_active: duplicatedRole.is_active,
          restreindre_campagnes: duplicatedRole.restreindre_campagnes,
          permissions: duplicatedRole.permissions.map((rp) => rp.permission.code),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

