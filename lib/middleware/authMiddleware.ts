import { NextResponse } from "next/server";
import { verifyAccessToken } from "@/lib/auth/jwt";
import { prisma } from "@/lib/prisma";
import { getUserPermissionContext } from "@/lib/rbac/service";
import { permissionDuGroupe } from "@/lib/permissions";
import { estRestreintASesCampagnes, peutVoirCampagne } from "@/lib/rbac/perimetreCampagnes";
import { verifierAgentIa, estEcriture, corpsPourJournal, type VerdictAgent } from "@/lib/auth/agentIaGarde";
import type { Prisma } from "@prisma/client";
import { ipDuClient } from "@/lib/auth/loginRateLimit";

// Une route peut appeler requireAuth plusieurs fois pour la même requête : la décision du verrou
// agent IA est gardée par requête pour ne pas compter deux fois dans les limites de vitesse.
const verdictsAgentParRequete = new WeakMap<Request, VerdictAgent>();

function controlerAgentIa(req: Request, user: { id_user: string; type_user: string; role?: { code: string } | null }): VerdictAgent {
  const deja = verdictsAgentParRequete.get(req);
  if (deja) return deja;

  let chemin = "";
  try {
    chemin = new URL(req.url).pathname;
  } catch {
    chemin = req.url;
  }
  const estAdmin = (user.role?.code || user.type_user) === "ADMIN";
  const verdict = verifierAgentIa(user.id_user, req.method, chemin, estAdmin);
  verdictsAgentParRequete.set(req, verdict);

  // Journal, sans bloquer la réponse : ce que l'agent a tenté (refus) ou modifié (écriture autorisée)
  if (!verdict.ok && verdict.aJournaliser) {
    journaliserAgent(req, user.id_user, chemin, "AGENT_IA_REFUS", {
      methode: req.method,
      motif: verdict.motif,
      message: verdict.message,
    });
  } else if (verdict.ok && estEcriture(req.method)) {
    journaliserEcritureAgent(req, user.id_user, chemin);
  }
  return verdict;
}

function journaliserAgent(req: Request, idUtilisateur: string, chemin: string, action: string, details: Record<string, unknown>) {
  try {
    prisma.auditLog
      .create({
        data: {
          user_id: idUtilisateur,
          action,
          ressource: chemin,
          details: details as Prisma.InputJsonValue,
          ip_address: ipDuClient(req),
        },
      })
      .catch((err) => console.error("Erreur journal agent IA:", err));
  } catch (err) {
    console.error("Erreur journal agent IA:", err);
  }
}

/**
 * Écriture autorisée d'un agent : on lit une copie de la requête (la route lit l'originale). Le JSON
 * est gardé masqué et tronqué ; un fichier envoyé n'est pas lu, seuls son type et sa taille sont notés.
 */
function journaliserEcritureAgent(req: Request, idUtilisateur: string, chemin: string) {
  const typeContenu = req.headers.get("content-type");
  const base = { methode: req.method, requete: req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : undefined };

  if (!typeContenu?.includes("json")) {
    journaliserAgent(req, idUtilisateur, chemin, "AGENT_IA_ACTION", {
      ...base,
      format: (typeContenu || "aucun").split(";")[0].trim(),
      taille: Number(req.headers.get("content-length")) || undefined,
    });
    return;
  }

  let copie: Request;
  try {
    copie = req.clone();
  } catch {
    // Corps déjà lu par la route : on note l'action sans son contenu
    journaliserAgent(req, idUtilisateur, chemin, "AGENT_IA_ACTION", { ...base, format: "json", corps: "[non lisible]" });
    return;
  }
  copie
    .text()
    .then((texte) => journaliserAgent(req, idUtilisateur, chemin, "AGENT_IA_ACTION", { ...base, ...corpsPourJournal(typeContenu, texte) }))
    .catch(() => journaliserAgent(req, idUtilisateur, chemin, "AGENT_IA_ACTION", { ...base, format: "json", corps: "[non lisible]" }));
}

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

    // Compte agent IA : restrictions serveur en plus du rôle (voir lib/auth/agentIaGarde.ts)
    if (user.est_agent_ia) {
      const verdict = controlerAgentIa(req, user);
      if (!verdict.ok) {
        const headers: Record<string, string> = {};
        if (verdict.reessayerDansSecondes) headers["Retry-After"] = String(verdict.reessayerDansSecondes);
        return {
          ok: false,
          response: NextResponse.json({ error: verdict.message }, { status: verdict.status, headers }),
        };
      }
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
