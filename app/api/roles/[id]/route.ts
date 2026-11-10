import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { invalidatePermissionsCache } from "@/lib/rbac/service";
import { validerPermissionsAttribuables, estProfilAttribuable } from "@/lib/rbac/catalog";

interface Params {
  params: Promise<{ id: string }>;
}

// GET /api/roles/[id] - Obtenir un rôle par son ID
export async function GET(request: NextRequest, { params }: Params) {
  try {
    const authCheck = await requirePermission(request, "roles.lecture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;

    const role = await prisma.role.findUnique({
      where: { id_role: id },
      include: {
        permissions: {
          include: { permission: true },
        },
        _count: {
          select: { users: true },
        },
      },
    });

    if (!role) {
      throw new AppError("Rôle non trouvé", 404);
    }

    return NextResponse.json({
      role: {
        id_role: role.id_role,
        code: role.code,
        nom: role.nom,
        description: role.description,
        is_system: role.is_system,
        is_active: role.is_active,
        restreindre_campagnes: role.restreindre_campagnes,
        profil: role.profil,
        created_at: role.created_at,
        updated_at: role.updated_at,
        users_count: role._count.users,
        permissions: role.permissions.map((rp) => rp.permission.code),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// PUT /api/roles/[id] - Mettre à jour un rôle et ses permissions
export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const authCheck = await requirePermission(request, "roles.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json();
    const { nom, description, is_active, restreindre_campagnes, profil, permissions } = body;

    const role = await prisma.role.findUnique({
      where: { id_role: id },
      include: { permissions: { include: { permission: true } } },
    });

    if (!role) {
      throw new AppError("Rôle non trouvé", 404);
    }

    // Le rôle ADMIN a toujours toutes les permissions et ne se modifie pas
    if (role.code === "ADMIN") {
      throw new AppError("Le rôle Administrateur n'est pas modifiable", 400);
    }

    // Le profil d'un rôle système est le rôle lui-même ; seul un rôle personnalisé en change
    const changementProfil = profil !== undefined && profil !== role.profil;
    if (changementProfil && (role.is_system || !estProfilAttribuable(profil))) {
      throw new AppError(role.is_system ? "Le profil d'un rôle système n'est pas modifiable" : "Profil métier invalide", 400);
    }

    let permissionCodes: string[] | undefined;
    if (permissions !== undefined) {
      const validation = validerPermissionsAttribuables(permissions);
      if (!validation.ok) {
        throw new AppError(validation.error, 400);
      }
      permissionCodes = validation.codes;
    }

    // Mettre à jour les informations du rôle
    await prisma.$transaction(async (tx) => {
      await tx.role.update({
        where: { id_role: id },
        data: {
          nom: nom ? nom.trim() : role.nom,
          description: description !== undefined ? description?.trim() : role.description,
          is_active: is_active !== undefined ? Boolean(is_active) : role.is_active,
          restreindre_campagnes:
            restreindre_campagnes !== undefined ? Boolean(restreindre_campagnes) : role.restreindre_campagnes,
          ...(changementProfil ? { profil } : {}),
        },
      });

      // Les utilisateurs du rôle prennent le nouveau profil métier
      if (changementProfil) {
        await tx.user.updateMany({ where: { role_id: id }, data: { type_user: profil } });
      }

      // Si les permissions sont fournies, remplacer les liaisons
      if (permissionCodes) {
        // Récupérer les ids des permissions demandées
        const dbPerms = await tx.permission.findMany({
          where: { code: { in: permissionCodes } },
          select: { id_permission: true },
        });

        // Supprimer les anciennes liaisons
        await tx.rolePermission.deleteMany({
          where: { role_id: id },
        });

        // Ajouter les nouvelles liaisons
        if (dbPerms.length > 0) {
          await tx.rolePermission.createMany({
            data: dbPerms.map((p) => ({
              role_id: id,
              permission_id: p.id_permission,
            })),
          });
        }
      }
    });

    // Invalider immédiatement le cache mémoire des permissions pour tous les utilisateurs
    invalidatePermissionsCache();

    // Journal d'audit
    await prisma.auditLog.create({
      data: {
        user_id: authCheck.user.id_user,
        action: "UPDATE_ROLE",
        ressource: "ROLES",
        details: {
          roleId: id,
          roleCode: role.code,
          nom: nom || role.nom,
          permissionsCount: permissionCodes?.length,
          is_active,
        },
      },
    }).catch(() => {});

    // Récupérer le rôle mis à jour
    const updated = await prisma.role.findUnique({
      where: { id_role: id },
      include: {
        permissions: {
          include: { permission: true },
        },
        _count: {
          select: { users: true },
        },
      },
    });

    return NextResponse.json({
      role: {
        id_role: updated!.id_role,
        code: updated!.code,
        nom: updated!.nom,
        description: updated!.description,
        is_system: updated!.is_system,
        is_active: updated!.is_active,
        restreindre_campagnes: updated!.restreindre_campagnes,
        profil: updated!.profil,
        updated_at: updated!.updated_at,
        users_count: updated!._count.users,
        permissions: updated!.permissions.map((rp) => rp.permission.code),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/roles/[id] - Supprimer un rôle personnalisé
export async function DELETE(request: NextRequest, { params }: Params) {
  try {
    const authCheck = await requirePermission(request, "roles.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;

    const role = await prisma.role.findUnique({
      where: { id_role: id },
      include: {
        _count: { select: { users: true } },
      },
    });

    if (!role) {
      throw new AppError("Rôle non trouvé", 404);
    }

    if (role.is_system) {
      throw new AppError("Les rôles par défaut du système ne peuvent pas être supprimés", 400);
    }

    if (role._count.users > 0) {
      throw new AppError(
        `Impossible de supprimer ce rôle car il est actuellement attribué à ${role._count.users} utilisateur(s). Réassignez d'abord ces utilisateurs.`,
        400
      );
    }

    await prisma.role.delete({
      where: { id_role: id },
    });

    invalidatePermissionsCache();

    await prisma.auditLog.create({
      data: {
        user_id: authCheck.user.id_user,
        action: "DELETE_ROLE",
        ressource: "ROLES",
        details: {
          roleId: id,
          roleCode: role.code,
          nom: role.nom,
        },
      },
    }).catch(() => {});

    return NextResponse.json({ message: "Rôle supprimé avec succès" });
  } catch (error) {
    return handleApiError(error);
  }
}

