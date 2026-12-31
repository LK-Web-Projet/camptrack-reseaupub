"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw, Home } from "lucide-react";

/**
 * Affichée à la place de la page quand un composant du tableau de bord plante. La barre
 * latérale et l'en-tête (layout) restent visibles : l'utilisateur peut réessayer ou naviguer.
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Erreur d'affichage :", error);
  }, [error]);

  // Écran jamais ouvert avec du réseau : son code n'est pas sur l'appareil
  const horsLigne = typeof navigator !== "undefined" && navigator.onLine === false;

  return (
    <div role="alert" className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 dark:bg-red-900/20">
          <AlertTriangle className="h-6 w-6 text-red-500" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-bold text-gray-900 dark:text-white">
          {horsLigne ? "Page non disponible hors ligne" : "Cette page a rencontré un problème"}
        </h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
          {horsLigne
            ? "Vous n'avez pas de connexion. Les écrans déjà ouverts sur cet appareil restent accessibles."
            : "Vos données ne sont pas perdues. Réessayez ; si le problème continue, signalez-le en indiquant la page et l'heure."}
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-xs text-gray-400">Référence : {error.digest}</p>
        )}
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#d61353] px-4 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Réessayer
          </button>
          <Link
            href="/"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
          >
            <Home className="h-4 w-4" aria-hidden="true" /> Accueil
          </Link>
        </div>
      </div>
    </div>
  );
}
