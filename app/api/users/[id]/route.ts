import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/middleware/authMiddleware"; 
import { userUpdateSchema, validateData } from "@/lib/validation/schemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { invalidatePermissionsCache } from "@/lib/rbac/service";

// GET /api/users/[id] - Récupérer un utilisateur spécifique (ADMIN seulement)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> } 
) {
  try {
    const authCheck = await requireAdmin(request);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params; 
    const userId = id;

    const user = await prisma.user.findUnique({
      where: { id_user: userId },
      select: {
        id_user: true,
        email: true,
        nom: true,
        prenom: true,
        type_user: true,
        role_id: true,
        role: {
          select: {
            id_role: true,
            code: true,
            nom: true,
            is_active: true,
          },
        },
        contact: true,
        nom_utilisateur: true,
        is_active: true,
        created_at: true,
        updated_at: true
      }
    });

    if (!user) {
      throw new AppError("Utilisateur non trouvé", 404);
    }

    return NextResponse.json({
      user: {
        ...user,
        type_user: user.role?.code || user.type_user,
        role_nom: user.role?.nom,
      },
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// PUT /api/users/[id] - Modifier un utilisateur (ADMIN seulement)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> } 
) {
  try {
    const authCheck = await requireAdmin(request);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params; 
    const userId = id;

    const body = await request.json();
    
    // Validation des données
    const validation = validateData(userUpdateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    // Vérifier que l'utilisateur existe
    const existingUser = await prisma.user.findUnique({
      where: { id_user: userId }
    });

    if (!existingUser) {
      throw new AppError("Utilisateur non trouvé", 404);
    }

    // Préparer les données de mise à jour
    const updateData: any = { ...validation.data };
    
    // Si l'email est modifié, vérifier qu'il n'existe pas déjà
    if (updateData.email && updateData.email !== existingUser.email) {
      const emailExists = await prisma.user.findUnique({
        where: { email: updateData.email }
      });
      
      if (emailExists) {
        throw new AppError("Un utilisateur avec cet email existe déjà", 409);
      }
    }

    // Gestion du rôle dynamique si type_user ou role_id est fourni
    if (updateData.type_user || updateData.role_id) {
      let resolvedRole = null;
      if (updateData.role_id) {
        resolvedRole = await prisma.role.findUnique({ where: { id_role: updateData.role_id } });
      }
      if (!resolvedRole && updateData.type_user) {
        resolvedRole = await prisma.role.findUnique({ where: { code: updateData.type_user } });
      }

      if (!resolvedRole || !resolvedRole.is_active) {
        throw new AppError("Rôle inconnu ou désactivé", 400);
      }

      // Un admin ne peut pas se retirer lui-même le rôle Administrateur (risque de plus aucun admin)
      if (authCheck.user.id_user === userId && resolvedRole.code !== "ADMIN") {
        throw new AppError("Vous ne pouvez pas modifier votre propre rôle", 400);
      }

      updateData.role_id = resolvedRole.id_role;
      updateData.type_user = resolvedRole.profil; // profil métier du rôle
    }

    if (updateData.is_active === false && authCheck.user.id_user === userId) {
      throw new AppError("Vous ne pouvez pas désactiver votre propre compte", 400);
    }

    // Mettre à jour l'utilisateur
    const updatedUser = await prisma.user.update({
      where: { id_user: userId },
      data: updateData,
      select: {
        id_user: true,
        email: true,
        nom: true,
        prenom: true,
        type_user: true,
        role_id: true,
        role: {
          select: {
            id_role: true,
            code: true,
            nom: true,
            is_active: true,
          },
        },
        contact: true,
        nom_utilisateur: true,
        is_active: true,
        updated_at: true
      }
    });

    // Compte désactivé : révoquer aussi les sessions, comme DELETE
    if (updateData.is_active === false) {
      await prisma.refreshToken.updateMany({
        where: { userId: userId, revoked: false },
        data: { revoked: true }
      });
    }

    // Invalider immédiatement le cache de permissions pour prise d'effet instantanée
    invalidatePermissionsCache(userId);

    return NextResponse.json({
      message: "Utilisateur modifié avec succès",
      user: {
        ...updatedUser,
        type_user: updatedUser.role?.code || updatedUser.type_user,
        role_nom: updatedUser.role?.nom,
      },
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/users/[id] - Désactiver un utilisateur (ADMIN seulement)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> } 
) {
  try {
    const authCheck = await requireAdmin(request);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params; 
    const userId = id;

    // Empêcher l'auto-désactivation
    if (authCheck.user.id_user === userId) {
      throw new AppError("Vous ne pouvez pas désactiver votre propre compte", 400);
    }

    // Vérifier que l'utilisateur existe
    const existingUser = await prisma.user.findUnique({
      where: { id_user: userId }
    });

    if (!existingUser) {
      throw new AppError("Utilisateur non trouvé", 404);
    }

    // Désactiver l'utilisateur (Soft delete)
    await prisma.user.update({
      where: { id_user: userId },
      data: { is_active: false }
    });

    // Révoquer immédiatement les tokens de session
    await prisma.refreshToken.updateMany({
      where: { userId: userId, revoked: false },
      data: { revoked: true }
    });

    invalidatePermissionsCache(userId);

    return NextResponse.json({
      message: "Utilisateur désactivé avec succès"
    });

  } catch (error) {
    return handleApiError(error);
  }
}
