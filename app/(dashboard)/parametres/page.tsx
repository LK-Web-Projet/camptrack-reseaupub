"use client";
import ProtectedRoute from "@/components/ProtectedRoute";
import { ROLES } from "@/lib/permissions";

export default function ParametresPage() {
  return (
    <ProtectedRoute allowedRoles={ROLES.parametres.acces as unknown as string[]}>
      <div className="p-6">
        <h1 className="text-2xl font-bold mb-4 text-[#d61353]">Paramètres</h1>
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <p className="text-gray-600 dark:text-gray-300">
            Cette section est en cours de développement.
          </p>
        </div>
      </div>
    </ProtectedRoute>
  );
}
