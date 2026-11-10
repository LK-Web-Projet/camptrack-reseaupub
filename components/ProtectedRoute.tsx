"use client";

import { ReactNode, useEffect } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { useRouter, usePathname } from "next/navigation";
import { toast } from "react-toastify";
import { permissionsPourPage } from "@/lib/rbac/pagePermissions";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: readonly string[];
  permission?: string;
  permissions?: string[];
}

export default function ProtectedRoute({
  children,
  allowedRoles,
  permission,
  permissions,
}: ProtectedRouteProps) {
  const { user, isLoading, hasPermission, isAdmin } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  // Ne pas bloquer la page /aucun-acces elle-même
  const isAucunAccesPage = pathname === "/aucun-acces";

  // Sans critère explicite (ProtectedRoute du layout), la route courante détermine les permissions
  const permissionsRequises =
    permissions ?? (!permission && !allowedRoles ? permissionsPourPage(pathname) : undefined);

  useEffect(() => {
    if (isLoading || isAucunAccesPage) return;

    if (!user) {
      toast.info("Veuillez vous connecter avant d'accéder à cette page.");
      const timeout = setTimeout(() => {
        router.replace("/");
      }, 500);
      return () => clearTimeout(timeout);
    }

    // Si l'utilisateur est ADMIN, il a tous les accès
    if (isAdmin) return;

    // 1. Vérification par permission granulaire unique
    if (permission && !hasPermission(permission)) {
      toast.error("Accès refusé — vous n'avez pas la permission requise.");
      const timeout = setTimeout(() => {
        router.replace("/aucun-acces");
      }, 500);
      return () => clearTimeout(timeout);
    }

    // 2. Vérification par liste de permissions (au moins une requise)
    if (permissionsRequises && permissionsRequises.length > 0) {
      const hasAny = permissionsRequises.some((p) => hasPermission(p));
      if (!hasAny) {
        toast.error("Accès refusé — vous n'avez pas les droits nécessaires.");
        const timeout = setTimeout(() => {
          router.replace("/aucun-acces");
        }, 500);
        return () => clearTimeout(timeout);
      }
    }

    // 3. Rétrocompatibilité : vérification par allowedRoles
    if (allowedRoles && allowedRoles.length > 0) {
      const userRole = user.role?.code || user.type_user;
      if (!allowedRoles.includes(userRole)) {
        toast.error("Accès refusé — rôle insuffisant.");
        const timeout = setTimeout(() => {
          router.replace("/aucun-acces");
        }, 500);
        return () => clearTimeout(timeout);
      }
    }
  }, [isLoading, user, router, allowedRoles, permission, permissionsRequises, hasPermission, isAdmin, isAucunAccesPage]);

  if (isLoading) {
    return null;
  }

  if (!user && !isAucunAccesPage) {
    return null;
  }

  if (isAucunAccesPage) {
    return <>{children}</>;
  }

  if (!isAdmin) {
    if (permission && !hasPermission(permission)) {
      return null;
    }
    if (permissionsRequises && permissionsRequises.length > 0 && !permissionsRequises.some((p) => hasPermission(p))) {
      return null;
    }
    if (allowedRoles && allowedRoles.length > 0) {
      const userRole = user?.role?.code || user?.type_user;
      if (!allowedRoles.includes(userRole as string)) {
        return null;
      }
    }
  }

  return <>{children}</>;
}
