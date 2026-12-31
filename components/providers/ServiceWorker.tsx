"use client";

import { useEffect, useRef } from "react";
import { useParams, usePathname } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { pageAccueil } from "@/lib/rbac/pagePermissions";

/** Installe public/sw.js et lui fait garder les écrans visités, pour les rouvrir sans réseau. */
export default function ServiceWorker() {
  const { user, hasPermission, serveurInjoignable } = useAuth();
  const pathname = usePathname();
  // Fiche précise (/prestataires/[id]) : vide sans ses données, donc pas gardée
  const estFiche = Object.keys(useParams() ?? {}).length > 0;
  const demandees = useRef(new Set<string>());

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      // Un build de production essayé sur la même adresse servirait d'anciens fichiers à `next dev`
      navigator.serviceWorker.getRegistrations().then((l) => l.forEach((r) => void r.unregister())).catch(() => {});
      return;
    }
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .catch((e) => console.warn("Mode hors ligne indisponible :", e));
  }, []);

  const accueil = user ? pageAccueil(user.type_user, hasPermission) : null;

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    // Connecté et confirmé par le serveur : sinon les pages demandées renverraient à la connexion
    if (!accueil || serveurInjoignable) return;

    // /dashboard : page de démarrage de l'application installée (app/manifest.ts)
    const chemins = ["/dashboard", accueil, ...(estFiche || pathname === "/" ? [] : [pathname])]
      .filter((c, i, l) => l.indexOf(c) === i && !demandees.current.has(c));
    if (chemins.length === 0) return;
    chemins.forEach((c) => demandees.current.add(c));
    navigator.serviceWorker.ready
      .then((r) => r.active?.postMessage({ type: "GARDER_PAGES", chemins }))
      .catch(() => {});
  }, [accueil, serveurInjoignable, pathname, estFiche]);

  return null;
}
