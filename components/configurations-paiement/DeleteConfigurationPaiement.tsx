"use client";

import { X, Trash2, AlertTriangle } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { useState } from "react";
import type { ConfigurationPaiement } from "./AddConfigurationPaiement";

interface DeleteConfigurationPaiementProps {
  isOpen: boolean;
  onClose: () => void;
  configuration: ConfigurationPaiement | null;
  onSaved: () => void;
}

export default function DeleteConfigurationPaiement({ isOpen, onClose, configuration, onSaved }: DeleteConfigurationPaiementProps) {
  const { apiClient } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    if (!configuration) return;
    setIsDeleting(true);
    try {
      const res = await apiClient(`/api/configurations-paiement/${configuration.id_configuration}`, { method: "DELETE", headers: { "Content-Type": "application/json" } });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || "Erreur"); }
      toast.success("Configuration supprimée avec succès");
      onSaved(); onClose();
    } catch (err) { toast.error(err instanceof Error ? err.message : "Erreur lors de la suppression"); }
    finally { setIsDeleting(false); }
  };

  if (!isOpen || !configuration) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-sm bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-900/20 flex items-center justify-center">
              <Trash2 className="w-4 h-4 text-red-500" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Supprimer la configuration</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-5">
          <div className="flex items-start gap-3 p-4 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/40 rounded-xl">
            <AlertTriangle className="w-5 h-5 text-red-500 mt-0.5 shrink-0" />
            <p className="text-sm text-red-700 dark:text-red-300 leading-relaxed">
              Supprimer la configuration <strong>&laquo; {configuration.service.nom} / {configuration.type_client} &raquo;</strong> ?
              Les futures vérifications matérielles pour ce service et ce type de client seront bloquées tant qu&apos;une nouvelle configuration n&apos;est pas créée.
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
          <button onClick={onClose} disabled={isDeleting} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:h-11 max-sm:flex-1">Annuler</button>
          <button onClick={handleDelete} disabled={isDeleting} className="px-5 h-9 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
            {isDeleting && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
            {isDeleting ? "Suppression..." : "Supprimer"}
          </button>
        </div>
      </div>
    </div>
  );
}
