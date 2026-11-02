"use client";

import { useAuth } from "@/app/context/AuthContext";
import { ShieldAlert, LogOut, ArrowLeft, Mail } from "lucide-react";
import Link from "next/link";
import { pageAccueil } from "@/lib/rbac/pagePermissions";

export default function AucunAccesPage() {
  const { user, logout, hasPermission } = useAuth();

  const userRole = user?.type_user || "Inconnu";
  const defaultDashboard = pageAccueil(userRole, hasPermission);

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700 p-8 text-center">
        {/* Icône d'alerte */}
        <div className="w-16 h-16 mx-auto mb-6 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-center">
          <ShieldAlert className="w-8 h-8 text-amber-600 dark:text-amber-400" />
        </div>

        {/* Titre & Description */}
        <h1 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
          Accès non autorisé
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
          Votre compte ne dispose pas des permissions nécessaires pour afficher cette page ou votre profil n&apos;a pas encore été configuré par un administrateur.
        </p>

        {/* Détails du compte connecté */}
        {user && (
          <div className="bg-gray-50 dark:bg-gray-750/50 rounded-xl p-4 mb-6 text-left text-xs space-y-2 border border-gray-100 dark:border-gray-700">
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">Utilisateur :</span>
              <span className="font-semibold text-gray-900 dark:text-white">
                {user.prenom} {user.nom}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">Email :</span>
              <span className="font-mono text-gray-700 dark:text-gray-300">{user.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">Rôle attribué :</span>
              <span className="px-2 py-0.5 rounded font-medium bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300">
                {user.role?.nom || userRole}
              </span>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href={defaultDashboard}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Tableau de bord
          </Link>

          <button
            onClick={() => logout()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-[#d61353] hover:bg-[#b01044] text-white transition shadow-sm"
          >
            <LogOut className="w-4 h-4" />
            Se déconnecter
          </button>
        </div>

        {/* Aide admin */}
        <p className="mt-6 text-xs text-gray-400 flex items-center justify-center gap-1.5">
          <Mail className="w-3.5 h-3.5" />
          Contactez votre administrateur pour obtenir vos droits d&apos;accès.
        </p>
      </div>
    </div>
  );
}

