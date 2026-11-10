"use client";

import { useAuth } from "@/app/context/AuthContext";

/**
 * Hook dédié pour vérifier les permissions dynamiques dans les composants.
 */
export function usePermissions() {
  const { user, permissions, hasPermission, can, isAdmin, isLoading } = useAuth();

  return {
    user,
    permissions,
    hasPermission,
    can,
    isAdmin,
    isLoading,
    hasAnyPermission: (requiredPerms: string[]) => {
      if (isAdmin) return true;
      return requiredPerms.some((p) => hasPermission(p));
    },
    hasAllPermissions: (requiredPerms: string[]) => {
      if (isAdmin) return true;
      return requiredPerms.every((p) => hasPermission(p));
    },
  };
}

export default usePermissions;

