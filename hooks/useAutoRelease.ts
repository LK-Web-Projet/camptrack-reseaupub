import { useEffect } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { usePathname } from "next/navigation";

export function useAutoRelease() {
  const { user, isLoading, apiClient } = useAuth();
  const pathname = usePathname();

  useEffect(() => {
    // Ne rien faire tant que la session charge ou si l'utilisateur n'est pas connecté
    if (isLoading || !user) return;

    // Appel silencieux et non bloquant au chargement d'une page
    apiClient("/api/auto-release", { method: "POST" })
      .catch((error) => {
        // Ignorer silencieusement toutes les erreurs
        console.warn("[AUTO-RELEASE] Silent call failed:", error);
      });
  }, [user, isLoading, apiClient, pathname]);
}
