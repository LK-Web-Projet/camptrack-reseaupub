import { NextResponse } from "next/server";
import { verifyAccessToken } from "@/lib/auth/jwt";
import { prisma } from "@/lib/prisma";
import { getUserPermissionContext } from "@/lib/rbac/service";
import { permissionDuGroupe } from "@/lib/permissions";
import { estRestreintASesCampagnes, peutVoirCampagne } from "@/lib/rbac/perimetreCampagnes";

type TokenPayloadShape = { jti?: string; userId?: string; sub?: string };

export interface AuthResult {
  ok: boolean;
  user?: any;
  loading?: boolean;
  response?: NextResponse;
  permissions?: string[];
  roleCode?: string;
  roleContext?: {
    roleCode: string;
    roleName: string;
    roleId: string | null;
    isActive: boolean;
    isAdmin: boolean;
    restreindreCampagnes: boolean;
    permissions: string[];
    hasPermission: (code: string) => boolean;
  };
}

// Fonction pour vérifier si un token est révoqué via son jti
async function isTokenRevoked(jti: string): Promise<boolean> {
  const revokedToken = await prisma.revokedToken.findFirst({
    where: {
      jti: jti,
      expires_at: {
        gt: new Date(),
      },
    },
  });

  return !!revokedToken;
}

export async function requireAuth(req: Request): Promise<AuthResult> {
  try {
    const auth = req.headers.get("authorization") || "";
    if (!auth.startsWith("Bearer ")) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Token d'autorisation manquant" }, { status: 401 }),
      };
    }

    const token = auth.replace(/^Bearer\s+/i, "");

    let payload: TokenPayloadShape;
    try {
      payload = verifyAccessToken(token) as TokenPayloadShape;
    } catch (err) {
      // Un jeton expiré est le cas normal (le front le renouvelle via le refresh token) : pas de
      // pile d'erreur. Seuls les jetons réellement invalides (signature, format) sont signalés.
      const estExpire = err instanceof Error && err.message === "ACCESS_TOKEN_EXPIRED";
      if (!estExpire) console.error("❌ Token invalide:", err);
      return {
        ok: false,
        response: NextResponse.json({ error: "Token invalide ou expiré" }, { status: 401 }),
      };
    }

    // VÉRIFICATION CRITIQUE : Token révoqué via jti ?
    if (payload && payload.jti) {
      const isRevoked = await isTokenRevoked(payload.jti);
      if (isRevoked) {
        return {
          ok: false,
          response: NextResponse.json({ error: "Session expirée - Veuillez vous reconnecter" }, { status: 401 }),
        };
      }
    }

    const userId = payload && (payload.userId || payload.sub);
    if (!userId) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Payload du token invalide" }, { status: 401 }),
      };
    }

    const user = await prisma.user.findFirst({
      where: {
        id_user: String(userId),
        is_active: true,
      },
      include: {
        role: {
          select: {
            id_role: true,
            code: true,
            nom: true,
            is_active: true,
            restreindre_campagnes: true,
          },
        },
      },
    });

    if (!user) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Utilisateur non trouvé ou compte désactivé" }, { status: 401 }),
      };
    }

    // Si le rôle personnalisé de l'utilisateur est désactivé
    if (user.role && !user.role.is_active) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Votre rôle a été désactivé par un administrateur" }, { status: 403 }),
      };
    }

    // Le rôle en base fait foi : un ancien ADMIN passé sur un autre rôle ne doit plus être vu comme
    // admin par les routes qui testent encore type_user === "ADMIN".
    if (user.role && user.role.code !== "ADMIN" && user.type_user === "ADMIN") {
      user.type_user = "EQUIPE";
    }

    return { ok: true, user };
  } catch (err) {
    console.error("❌ Erreur middleware:", err);
    return {
      ok: false,
      response: NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 }),
    };
  }
}

export async function requireAdmin(req: Request): Promise<AuthResult> {
  const authResult = await requireAuth(req);

  if (!authResult.ok) {
    return authResult;
  }

  // Vérifier si le rôle est ADMIN (soit via type_user soit via role.code)
  const roleCode = authResult.user?.role?.code || authResult.user?.type_user;
  if (roleCode !== "ADMIN") {
    return {
      ok: false,
      response: NextResponse.json({ error: "Accès refusé - Admin requis" }, { status: 403 }),
    };
  }

  return authResult;
}

/**
 * Contrôle systématique côté serveur via les permissions granulaires.
 * Prise en compte immédiate de tout changement de droit sans attendre l'expiration du JWT.
 * Refus par défaut de toute action non autorisée (403).
 */
export async function requirePermission(req: Request, permission: string): Promise<AuthResult> {
  const authResult = await requireAuth(req);
  if (!authResult.ok || !authResult.user) {
    return authResult;
  }

  const permCtx = await getUserPermissionContext(authResult.user.id_user);

  if (!permCtx.isActive) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Votre compte ou votre rôle est désactivé" },
        { status: 403 }
      ),
    };
  }

  if (permCtx.isAdmin || permCtx.hasPermission(permission)) {
    return {
      ok: true,
      user: authResult.user,
      permissions: permCtx.permissions,
      roleCode: permCtx.roleCode,
      roleContext: permCtx,
    };
  }

  return {
    ok: false,
    response: NextResponse.json(
      {
        error: `Accès refusé - Permission manquante : ${permission}`,
        requiredPermission: permission,
      },
      { status: 403 }
    ),
  };
}

/**
 * Vérifie si l'utilisateur possède au moins une permission parmi la liste fournie.
 */
export async function requireAnyPermission(req: Request, permissions: string[]): Promise<AuthResult> {
  const authResult = await requireAuth(req);
  if (!authResult.ok || !authResult.user) {
    return authResult;
  }

  const permCtx = await getUserPermissionContext(authResult.user.id_user);

  if (!permCtx.isActive) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Votre compte ou votre rôle est désactivé" },
        { status: 403 }
      ),
    };
  }

  const hasAny = permCtx.isAdmin || permissions.some((p) => permCtx.hasPermission(p));

  if (hasAny) {
    return {
      ok: true,
      user: authResult.user,
      permissions: permCtx.permissions,
      roleCode: permCtx.roleCode,
      roleContext: permCtx,
    };
  }

  return {
    ok: false,
    response: NextResponse.json(
      {
        error: "Accès refusé - Permission insuffisante",
        requiredPermissions: permissions,
      },
      { status: 403 }
    ),
  };
}

/**
 * Écriture sur une campagne précise :
 * En plus de la permission, applique la règle de profil métier "restreindre_campagnes"
 * (ex: le superviseur ne peut agir que sur ses propres campagnes).
 */
export async function requireCampagneEcriture(
  req: Request,
  campagneId: string,
  allowedRoles: readonly string[]
): Promise<AuthResult> {
  const authResult = await requireRoles(req, allowedRoles);

  const roleCode = authResult.user?.role?.code || authResult.user?.type_user;
  if (!authResult.ok || roleCode === "ADMIN") {
    return authResult;
  }

  const campagne = await prisma.campagne.findUnique({
    where: { id_campagne: campagneId },
    select: { id_superviseur: true },
  });

  if (!campagne) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Campagne non trouvée" }, { status: 404 }),
    };
  }

  if (estRestreintASesCampagnes(authResult.user) && campagne.id_superviseur !== authResult.user.id_user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Accès refusé - Vous n'êtes pas le superviseur de cette campagne" },
        { status: 403 }
      ),
    };
  }

  return authResult;
}

/**
 * Lecture d'une campagne précise : la permission, et pour un rôle restreint (superviseur) seulement
 * les campagnes qu'il supervise ou a supervisées (voir lib/rbac/perimetreCampagnes).
 */
export async function requireCampagneLecture(
  req: Request,
  campagneId: string,
  allowedRoles: readonly string[]
): Promise<AuthResult> {
  const authResult = await requireRoles(req, allowedRoles);
  if (!authResult.ok) return authResult;
  if (!(await peutVoirCampagne(authResult.user, campagneId))) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Accès refusé - Cette campagne ne fait pas partie de vos campagnes" },
        { status: 403 }
      ),
    };
  }
  return authResult;
}

export async function requireRoles(req: Request, allowedRoles: readonly string[]): Promise<AuthResult> {
  const authResult = await requireAuth(req);

  if (!authResult.ok) {
    return authResult;
  }

  const roleCode = authResult.user?.role?.code || authResult.user?.type_user;

  // Groupe ROLES.x.y : la permission "x.y" du rôle en base fait foi (matrice éditable par l'admin,
  // rôles personnalisés). Repli sur la liste statique si le groupe est inconnu ou si l'utilisateur
  // n'a encore aucun rôle en base (synchro RBAC pas encore passée).
  const permission = permissionDuGroupe(allowedRoles);
  if (permission) {
    const permCtx = await getUserPermissionContext(authResult.user.id_user);
    if (permCtx.roleId) {
      if (permCtx.hasPermission(permission)) {
        return { ...authResult, permissions: permCtx.permissions, roleCode: permCtx.roleCode, roleContext: permCtx };
      }
      return {
        ok: false,
        response: NextResponse.json(
          { error: `Accès refusé - Permission manquante : ${permission}`, requiredPermission: permission },
          { status: 403 }
        ),
      };
    }
  }

  if (roleCode !== "ADMIN" && !allowedRoles.includes(roleCode)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Accès refusé - Rôle insuffisant",
          requiredRoles: allowedRoles,
        },
        { status: 403 }
      ),
    };
  }

  return authResult;
}
