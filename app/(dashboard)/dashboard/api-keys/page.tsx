"use client";

import React, { useState, useEffect, useCallback } from "react";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/app/context/AuthContext";
import {
  KeyRound,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  Activity,
  AlertTriangle,
  Lock,
  Search,
  ExternalLink,
  Shield,
  Layers,
} from "lucide-react";
import { toast } from "react-toastify";
import NewApiKeyModal from "@/components/api-keys/NewApiKeyModal";

interface ApiKeyItem {
  id_api_key: string;
  nom: string;
  description?: string | null;
  cle_prefixe: string;
  permissions: string[];
  is_active: boolean;
  expires_at?: string | null;
  dernier_appel?: string | null;
  nb_appels: number;
  created_at: string;
}

interface PermissionItem {
  id_permission: string;
  code: string;
  nom: string;
  module: string;
  type: string;
  is_sensitive: boolean;
}

interface ModuleInfo {
  id: string;
  label: string;
}

export default function ApiKeysManagementPage() {
  const { apiClient } = useAuth();
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [modules, setModules] = useState<ModuleInfo[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals & filtres
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [keyToDelete, setKeyToDelete] = useState<ApiKeyItem | null>(null);
  const [search, setSearch] = useState("");

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [keysRes, permsRes] = await Promise.all([
        apiClient("/api/api-keys"),
        apiClient("/api/permissions"),
      ]);

      if (keysRes.ok) {
        const keysData = await keysRes.json();
        setApiKeys(keysData.apiKeys || []);
      }

      if (permsRes.ok) {
        const permsData = await permsRes.json();
        setPermissions(permsData.permissions || []);
        setModules(permsData.modules || []);
      }
    } catch (err) {
      toast.error("Erreur de chargement des clés d'API");
    } finally {
      setLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Activer ou révoquer une clé instantanément
  const toggleKeyStatus = async (key: ApiKeyItem) => {
    const nextStatus = !key.is_active;
    try {
      const res = await apiClient(`/api/api-keys/${key.id_api_key}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: nextStatus }),
      });

      if (!res.ok) {
        throw new Error("Impossible de modifier le statut de la clé");
      }

      setApiKeys((prev) =>
        prev.map((k) => (k.id_api_key === key.id_api_key ? { ...k, is_active: nextStatus } : k))
      );
      toast.success(nextStatus ? "Clé d'API activée" : "Clé d'API révoquée");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur");
    }
  };

  // Supprimer une clé
  const confirmDelete = async () => {
    if (!keyToDelete) return;
    try {
      const res = await apiClient(`/api/api-keys/${keyToDelete.id_api_key}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        throw new Error("Erreur lors de la suppression de la clé");
      }

      setApiKeys((prev) => prev.filter((k) => k.id_api_key !== keyToDelete.id_api_key));
      setKeyToDelete(null);
      toast.success("Clé d'API supprimée avec succès");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur");
    }
  };

  const filteredKeys = apiKeys.filter(
    (k) =>
      k.nom.toLowerCase().includes(search.toLowerCase()) ||
      k.cle_prefixe.toLowerCase().includes(search.toLowerCase()) ||
      (k.description && k.description.toLowerCase().includes(search.toLowerCase()))
  );

  const totalCalls = apiKeys.reduce((acc, k) => acc + (k.nb_appels || 0), 0);

  return (
    <ProtectedRoute permission="page.api_keys">
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* En-tête */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white flex items-center gap-2.5">
              <KeyRound className="w-7 h-7 text-[#d61353]" />
              Accès & Clés d&apos;API Externes
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Comptes d&apos;application pour services tiers (Proforma, FlyTrack, IA Vidéo...) avec
              clés hachées, permissions ciblées et traçabilité.
            </p>
          </div>

          <button
            onClick={() => setIsNewModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#d61353] hover:bg-[#b01044] text-white text-sm font-semibold shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Nouvelle clé d&apos;API
          </button>
        </div>

        {/* Statistiques clés */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-100 dark:border-gray-700 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-semibold text-gray-400 uppercase">Comptes d&apos;API</span>
              <div className="text-2xl font-bold text-gray-900 dark:text-white">
                {apiKeys.length}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-100 dark:border-gray-700 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-semibold text-gray-400 uppercase">Clés Actives</span>
              <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {apiKeys.filter((k) => k.is_active).length}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-100 dark:border-gray-700 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Activity className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-semibold text-gray-400 uppercase">Appels Traçables</span>
              <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                {totalCalls}
              </div>
            </div>
          </div>
        </div>

        {/* Barre de recherche */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-100 dark:border-gray-700 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher une clé ou un service..."
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition"
            />
          </div>

          <span className="text-xs text-gray-400">
            {filteredKeys.length} clé{filteredKeys.length > 1 ? "s" : ""}
          </span>
        </div>

        {/* Table des Clés d'API */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-150 dark:border-gray-700 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-gray-400">Chargement des clés d&apos;API...</div>
          ) : filteredKeys.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <KeyRound className="w-12 h-12 mx-auto text-gray-300 dark:text-gray-600" />
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                Aucune clé d&apos;API enregistrée
              </p>
              <p className="text-xs text-gray-400">
                Créez un compte d&apos;application pour connecter Proforma, FlyTrack ou un service IA.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full tableau-cartes divide-y divide-gray-100 dark:divide-gray-700/80 text-left text-xs">
                <thead className="bg-gray-50/70 dark:bg-gray-750/50 uppercase font-semibold text-gray-400 tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5">Service / Application</th>
                    <th className="px-5 py-3.5">Préfixe Clé</th>
                    <th className="px-5 py-3.5">Permissions</th>
                    <th className="px-5 py-3.5">Statut</th>
                    <th className="px-5 py-3.5">Dernier appel</th>
                    <th className="px-5 py-3.5">Appels</th>
                    <th className="px-5 py-3.5">Expiration</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                  {filteredKeys.map((k) => {
                    const isExpired = k.expires_at && new Date(k.expires_at) < new Date();

                    return (
                      <tr
                        key={k.id_api_key}
                        className="hover:bg-gray-50/60 dark:hover:bg-gray-750/30 transition-colors"
                      >
                        {/* Nom & Description */}
                        <td data-titre className="px-5 py-4">
                          <div className="font-bold text-gray-900 dark:text-white">{k.nom}</div>
                          {k.description && (
                            <div className="text-[11px] text-gray-400 max-w-xs truncate">
                              {k.description}
                            </div>
                          )}
                        </td>

                        {/* Préfixe */}
                        <td data-label="Préfixe" className="px-5 py-4">
                          <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                            {k.cle_prefixe}
                          </span>
                        </td>

                        {/* Permissions */}
                        <td data-label="Permissions" className="px-5 py-4">
                          <div className="flex flex-wrap gap-1 max-w-xs max-md:justify-end">
                            {(k.permissions || []).slice(0, 3).map((p) => (
                              <span
                                key={p}
                                className="px-2 py-0.5 rounded text-[10px] font-mono bg-pink-50 text-[#d61353] dark:bg-pink-950/40"
                              >
                                {p}
                              </span>
                            ))}
                            {(k.permissions || []).length > 3 && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] text-gray-400 font-mono">
                                +{(k.permissions || []).length - 3}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Statut avec switch */}
                        <td data-label="Statut" className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={k.is_active}
                              onClick={() => toggleKeyStatus(k)}
                              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                k.is_active && !isExpired
                                  ? "bg-emerald-500"
                                  : "bg-gray-300 dark:bg-gray-600"
                              }`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                  k.is_active && !isExpired ? "translate-x-4" : "translate-x-0"
                                }`}
                              />
                            </button>
                            <span
                              className={`font-medium ${
                                isExpired
                                  ? "text-amber-500"
                                  : k.is_active
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-red-500"
                              }`}
                            >
                              {isExpired ? "Expirée" : k.is_active ? "Active" : "Révoquée"}
                            </span>
                          </div>
                        </td>

                        {/* Dernier appel */}
                        <td data-label="Dernier appel" className="px-5 py-4 text-gray-500 dark:text-gray-400">
                          {k.dernier_appel ? (
                            <span title={new Date(k.dernier_appel).toLocaleString("fr-FR")}>
                              {new Date(k.dernier_appel).toLocaleDateString("fr-FR", {
                                day: "2-digit",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          ) : (
                            <span className="text-gray-300 dark:text-gray-600">Jamais</span>
                          )}
                        </td>

                        {/* Nb appels */}
                        <td data-label="Appels" className="px-5 py-4 font-semibold text-gray-800 dark:text-gray-200">
                          {k.nb_appels || 0}
                        </td>

                        {/* Expiration */}
                        <td data-label="Expiration" className="px-5 py-4 text-gray-500 dark:text-gray-400">
                          {k.expires_at ? (
                            <span
                              className={isExpired ? "text-amber-500 font-semibold" : undefined}
                            >
                              {new Date(k.expires_at).toLocaleDateString("fr-FR")}
                            </span>
                          ) : (
                            <span>Illimitée</span>
                          )}
                        </td>

                        {/* Actions */}
                        <td data-actions className="px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => setKeyToDelete(k)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition"
                            title="Supprimer cette clé"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal Nouvelle Clé */}
        <NewApiKeyModal
          isOpen={isNewModalOpen}
          onClose={() => setIsNewModalOpen(false)}
          onCreated={(created) => {
            setApiKeys((prev) => [created, ...prev]);
          }}
          availablePermissions={permissions.filter((p) => !p.is_sensitive)}
          modules={modules}
        />

        {/* Modal Confirmation de Suppression */}
        {keyToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-sm"
              onClick={() => setKeyToDelete(null)}
            />
            <div className="relative z-10 w-full max-w-sm bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 text-center space-y-4 max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
              <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 mx-auto flex items-center justify-center">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Révoquer et supprimer la clé ?
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Le service tiers{" "}
                  <strong className="text-gray-900 dark:text-white">{keyToDelete.nom}</strong> ne
                  pourra plus effectuer d&apos;appels API. Cette action est irréversible.
                </p>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setKeyToDelete(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition max-sm:min-h-11 max-sm:flex-1"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-red-600 hover:bg-red-700 text-white shadow-sm transition max-sm:min-h-11 max-sm:flex-1"
                >
                  Supprimer
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

