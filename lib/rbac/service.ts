import { UserType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS_CATALOG, DEFAULT_ROLES, SENSITIVE_PERMISSION_CODES } from "./catalog";

// Cache mémoire des permissions utilisateur avec TTL court (30s) et invalidation immédiate
interface CachedUserPerms {
  roleCode: string;
  roleName: string;
  roleId: string | null;
  isActive: boolean;
  restreindreCampagnes: boolean;
  permissions: Set<string>;
  cachedAt: number;
}

// Sur globalThis (comme le client Prisma) : Next peut charger ce module en plusieurs exemplaires
// (un par route compilée). Sans ça, l'invalidation faite par /api/roles ne vide pas le cache lu
// par /api/auth/me, qui sert d'anciennes permissions jusqu'à 30 s.
const globalForPerms = globalThis as unknown as { userPermsCache?: Map<string, CachedUserPerms> };
const userPermsCache = (globalForPerms.userPermsCache ??= new Map<string, CachedUserPerms>());
const CACHE_TTL_MS = 30_000; // 30 secondes max, mais invalidé instantanément lors d'une modif

/**
 * Invalide immédiatement le cache pour un utilisateur spécifique ou tout le cache
 */
export function invalidatePermissionsCache(userId?: string) {
  if (userId) {
    userPermsCache.delete(userId);
  } else {
    userPermsCache.clear();
  }
}

/**
 * Synchronise et initialise les permissions et les rôles système en base de données.
 * Idempotent : peut être appelé au démarrage sans risque de doublon.
 */
export async function syncRolesAndPermissions() {
  try {
    // 1. Synchroniser le catalogue de permissions
    for (const perm of PERMISSIONS_CATALOG) {
      await prisma.permission.upsert({
        where: { code: perm.code },
        update: {
          nom: perm.nom,
          description: perm.description,
          module: perm.module,
          type: perm.type,
          is_sensitive: !!perm.is_sensitive,
        },
        create: {
          code: perm.code,
          nom: perm.nom,
          description: perm.description,
          module: perm.module,
          type: perm.type,
          is_sensitive: !!perm.is_sensitive,
        },
      });
    }

    // Récupérer la table de correspondance code -> id_permission
    const allDbPerms = await prisma.permission.findMany({
      select: { id_permission: true, code: true },
    });
    const permMap = new Map(allDbPerms.map((p) => [p.code, p.id_permission]));

    // 2. Synchroniser les 6 rôles par défaut
    for (const defRole of DEFAULT_ROLES) {
      const existingRole = await prisma.role.findUnique({
        where: { code: defRole.code },
        include: { permissions: true },
      });

      let roleId: string;

      if (!existingRole) {
        const created = await prisma.role.create({
          data: {
            code: defRole.code,
            nom: defRole.nom,
            description: defRole.description,
            is_system: true,
            is_active: true,
            restreindre_campagnes: defRole.restreindre_campagnes,
            profil: defRole.code as UserType,
          },
        });
        roleId = created.id_role;

        // Assigner les permissions par défaut
        const permissionIds = defRole.permissions
          .map((code) => permMap.get(code))
          .filter((id): id is string => Boolean(id));

        if (permissionIds.length > 0) {
          await prisma.rolePermission.createMany({
            data: permissionIds.map((pid) => ({
              role_id: roleId,
              permission_id: pid,
            })),
            skipDuplicates: true,
          });
        }
      } else {
        roleId = existingRole.id_role;
        // Si le rôle système n'a aucune permission (ex: première migration), lui assigner ses permissions par défaut
        if (existingRole.permissions.length === 0) {
          const permissionIds = defRole.permissions
            .map((code) => permMap.get(code))
            .filter((id): id is string => Boolean(id));

          if (permissionIds.length > 0) {
            await prisma.rolePermission.createMany({
              data: permissionIds.map((pid) => ({
                role_id: roleId,
                permission_id: pid,
              })),
              skipDuplicates: true,
            });
          }
        }
      }
    }

    // 3. Backfill des utilisateurs : associer role_id s'il est null
    const rolesInDb = await prisma.role.findMany({
      select: { id_role: true, code: true },
    });
    const roleCodeMap = new Map(rolesInDb.map((r) => [r.code, r.id_role]));

    const usersWithoutRole = await prisma.user.findMany({
      where: { role_id: null },
      select: { id_user: true, type_user: true },
    });

    for (const u of usersWithoutRole) {
      const matchingRoleId = roleCodeMap.get(u.type_user);
      if (matchingRoleId) {
        await prisma.user.update({
          where: { id_user: u.id_user },
          data: { role_id: matchingRoleId },
        });
      }
    }
  } catch (err) {
    console.error("❌ Erreur lors de syncRolesAndPermissions:", err);
  }
}

/**
 * Récupère le profil complet des permissions d'un utilisateur depuis la base ou le cache,
 * garantissant la prise en compte immédiate des modifications de droits.
 */
export async function getUserPermissionContext(userId: string): Promise<{
  roleCode: string;
  roleName: string;
  roleId: string | null;
  isActive: boolean;
  isAdmin: boolean;
  restreindreCampagnes: boolean;
  permissions: string[];
  hasPermission: (code: string) => boolean;
}> {
  const now = Date.now();
  const cached = userPermsCache.get(userId);

  if (cached && now - cached.cachedAt < CACHE_TTL_MS) {
    const isAdmin = cached.roleCode === "ADMIN";
    return {
      roleCode: cached.roleCode,
      roleName: cached.roleName,
      roleId: cached.roleId,
      isActive: cached.isActive,
      isAdmin,
      restreindreCampagnes: cached.restreindreCampagnes,
      permissions: Array.from(cached.permissions),
      hasPermission: (code: string) => isAdmin || cached.permissions.has(code),
    };
  }

  // Chargement frais depuis la base de données
  const user = await prisma.user.findUnique({
    where: { id_user: userId },
    select: {
      id_user: true,
      type_user: true,
      is_active: true,
      role_id: true,
      role: {
        select: {
          id_role: true,
          code: true,
          nom: true,
          is_active: true,
          restreindre_campagnes: true,
          permissions: {
            select: {
              permission: {
                select: { code: true },
              },
            },
          },
        },
      },
    },
  });

  if (!user || !user.is_active) {
    return {
      roleCode: "UNKNOWN",
      roleName: "Inconnu",
      roleId: null,
      isActive: false,
      isAdmin: false,
      restreindreCampagnes: false,
      permissions: [],
      hasPermission: () => false,
    };
  }

  let roleCode = user.type_user as string;
  let roleName = user.type_user as string;
  let roleId = user.role_id;
  let isRoleActive = true;
  let restreindreCampagnes = false;
  const permissionSet = new Set<string>();

  if (user.role) {
    roleCode = user.role.code;
    roleName = user.role.nom;
    roleId = user.role.id_role;
    isRoleActive = user.role.is_active;
    restreindreCampagnes = user.role.restreindre_campagnes;

    for (const rp of user.role.permissions) {
      if (rp.permission?.code) {
        permissionSet.add(rp.permission.code);
      }
    }
  } else {
    // Fallback : rechercher le rôle système par type_user
    const fallbackRole = await prisma.role.findUnique({
      where: { code: user.type_user },
      include: { permissions: { include: { permission: true } } },
    });

    if (fallbackRole) {
      roleCode = fallbackRole.code;
      roleName = fallbackRole.nom;
      roleId = fallbackRole.id_role;
      isRoleActive = fallbackRole.is_active;
      restreindreCampagnes = fallbackRole.restreindre_campagnes;

      for (const rp of fallbackRole.permissions) {
        if (rp.permission?.code) {
          permissionSet.add(rp.permission.code);
        }
      }

      // Lier l'utilisateur au rôle pour les futures requêtes
      await prisma.user.update({
        where: { id_user: userId },
        data: { role_id: fallbackRole.id_role },
      }).catch(() => {});
    }
  }

  // Si le rôle est inactif, l'utilisateur n'a aucune permission
  if (!isRoleActive) {
    permissionSet.clear();
  }

  const isAdmin = roleCode === "ADMIN";

  // Permissions sensibles (utilisateurs, rôles, clés API, paramètres) réservées au rôle ADMIN :
  // ignorées même si une ligne role_permissions les attribue à un autre rôle.
  if (!isAdmin) {
    for (const code of SENSITIVE_PERMISSION_CODES) permissionSet.delete(code);
  }

  // Mettre en cache
  userPermsCache.set(userId, {
    roleCode,
    roleName,
    roleId,
    isActive: isRoleActive,
    restreindreCampagnes,
    permissions: permissionSet,
    cachedAt: now,
  });

  return {
    roleCode,
    roleName,
    roleId,
    isActive: isRoleActive,
    isAdmin,
    restreindreCampagnes,
    permissions: Array.from(permissionSet),
    hasPermission: (code: string) => {
      if (!isRoleActive) return false;
      if (isAdmin) return true;
      return permissionSet.has(code);
    },
  };
}

