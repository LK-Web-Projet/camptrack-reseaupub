import { useEffect, useRef } from "react";
import { useAuth } from "@/app/context/AuthContext";

export function useAutoRelease() {
  const { user, isLoading, apiClient } = useAuth();
  const hasTriggered = useRef(false);

  useEffect(() => {
    // Ne rien faire tant que la session charge ou si l'utilisateur n'est pas connecté
    if (isLoading || !user) return;
    // Une seule tentative par session (le serveur a de toute façon son propre
    // cache de 5 min) : pas besoin de relancer l'appel à chaque navigation.
    if (hasTriggered.current) return;
    hasTriggered.current = true;

    // Appel silencieux et non bloquant au chargement de la session
    apiClient("/api/auto-release", { method: "POST" })
      .catch((error) => {
        // Ignorer silencieusement toutes les erreurs
        console.warn("[AUTO-RELEASE] Silent call failed:", error);
      });
  }, [user, isLoading, apiClient]);
}
