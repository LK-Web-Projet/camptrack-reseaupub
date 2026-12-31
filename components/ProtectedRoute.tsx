"use client";

import { ReactNode, useEffect } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { useRouter, usePathname } from "next/navigation";
import { toast } from "react-toastify";
import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { permissionsPourPage } from "@/lib/rbac/pagePermissions";

const DELAI_NOUVEL_ESSAI_MS = 5000;

/** Session impossible à vérifier à l'ouverture : on attend le réseau au lieu de renvoyer à la connexion. */
function ConnexionPerdue() {
  const { checkSession } = useAuth();

  useEffect(() => {
    const essayer = () => void checkSession().catch(() => {});
    const minuterie = setInterval(essayer, DELAI_NOUVEL_ESSAI_MS);
    window.addEventListener("online", essayer);
    return () => {
      clearInterval(minuterie);
      window.removeEventListener("online", essayer);
    };
  }, [checkSession]);

  return (
    <div role="status" className="min-h-dvh flex flex-col items-center justify-center gap-3 p-6 text-center">
      <WifiOff className="w-10 h-10 text-gray-400" />
      <h1 className="text-lg font-bold text-gray-900 dark:text-white">Connexion impossible</h1>
      <p className="text-sm text-gray-500 dark:text-gray-400 max-w-sm">
        CampTrack n&apos;arrive pas à joindre le serveur. Vérifiez votre réseau : la page s&apos;ouvrira dès son retour.
      </p>
      <Button onClick={() => void checkSession().catch(() => {})} className="h-11 bg-[#d61353] hover:bg-[#b01044] text-white">
        Réessayer
      </Button>
    </div>
  );
}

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
  const { user, isLoading, hasPermission, isAdmin, serveurInjoignable } = useAuth();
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
      if (serveurInjoignable) return; // on ne sait pas encore s'il est connecté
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
  }, [isLoading, user, serveurInjoignable, router,allowedRoles, permission, permissionsRequises, hasPermission, isAdmin, isAucunAccesPage]);

  if (isLoading) {
    return null;
  }

  if (!user && !isAucunAccesPage) {
    return serveurInjoignable ? <ConnexionPerdue /> : null;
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
