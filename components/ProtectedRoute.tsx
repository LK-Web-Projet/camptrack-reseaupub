"use client";

import { ReactNode, useEffect } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: readonly string[];
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      toast.info("Veuillez vous connecter avant d'accéder à cette page.");
      const timeout = setTimeout(() => {
        router.replace("/");
      }, 800);
      return () => clearTimeout(timeout);
    }

    // Si des rôles sont requis, vérifier que l'utilisateur en fait partie (sauf s'il est ADMIN)
    if (allowedRoles && allowedRoles.length > 0 && user.type_user !== "ADMIN" && !allowedRoles.includes(user.type_user as string)) {
      toast.error("Accès refusé — vous n'avez pas les droits pour accéder à cette page.");
      const timeout = setTimeout(() => {
        router.replace("/dashboard/admin");
      }, 800);
      return () => clearTimeout(timeout);
    }
  }, [isLoading, user, router, allowedRoles]);

  if (isLoading || !user) {
    return null;
  }

  if (allowedRoles && allowedRoles.length > 0 && user.type_user !== "ADMIN" && !allowedRoles.includes(user.type_user as string)) {
    return null;
  }

  return <>{children}</>;
}
