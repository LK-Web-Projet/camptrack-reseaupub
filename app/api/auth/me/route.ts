import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/middleware/authMiddleware";
import { handleApiError } from "@/lib/utils/errorHandler";
import { getUserPermissionContext } from "@/lib/rbac/service";

// GET /api/auth/me - Récupérer le profil complet et les permissions de l'utilisateur connecté
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAuth(request);
    if (!authCheck.ok) return authCheck.response;

    const [user, permCtx] = await Promise.all([
      prisma.user.findUnique({
        where: { id_user: authCheck.user.id_user },
        select: {
          id_user: true,
          nom: true,
          prenom: true,
          nom_utilisateur: true,
          type_user: true,
          email: true,
          contact: true,
          is_active: true,
          role_id: true,
          created_at: true,
          updated_at: true,
        },
      }),
      getUserPermissionContext(authCheck.user.id_user),
    ]);

    if (!user) {
      return NextResponse.json({ error: "Utilisateur non trouvé" }, { status: 404 });
    }

    return NextResponse.json({
      user: {
        ...user,
        // Profil métier (enum), le code du rôle est dans role.code
        type_user: authCheck.user.type_user,
        role_name: permCtx.roleName,
        role_id: permCtx.roleId,
        restreindre_campagnes: permCtx.restreindreCampagnes,
        permissions: permCtx.permissions,
        role: {
          id_role: permCtx.roleId,
          code: permCtx.roleCode,
          nom: permCtx.roleName,
          is_active: permCtx.isActive,
          restreindre_campagnes: permCtx.restreindreCampagnes,
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
