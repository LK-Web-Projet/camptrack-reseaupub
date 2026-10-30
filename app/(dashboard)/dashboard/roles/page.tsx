"use client";

import React, { useState, useEffect, useCallback } from "react";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/app/context/AuthContext";
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  Plus,
  Users,
  Copy,
  Pencil,
  Trash2,
  Key,
  CheckCircle2,
  XCircle,
  Lock,
  ArrowRight,
  Filter,
  Search,
} from "lucide-react";
import { toast } from "react-toastify";
import RoleMatrixEditor from "@/components/roles/RoleMatrixEditor";
import NewRoleModal from "@/components/roles/NewRoleModal";

interface RoleItem {
  id_role: string;
  code: string;
  nom: string;
  description?: string | null;
  is_system: boolean;
  is_active: boolean;
  restreindre_campagnes: boolean;
  created_at: string;
  updated_at: string;
  users_count: number;
  permissions: string[];
}

interface PermissionItem {
  id_permission: string;
  code: string;
  nom: string;
  description?: string | null;
  module: string;
  type: string;
  is_sensitive: boolean;
}

interface ModuleInfo {
  id: string;
  label: string;
}

export default function RolesManagementPage() {
  const { apiClient, isAdmin } = useAuth();
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [modules, setModules] = useState<ModuleInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRole, setSelectedRole] = useState<RoleItem | null>(null);

  // Modals
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [duplicateTarget, setDuplicateTarget] = useState<RoleItem | null>(null);
  const [roleToDelete, setRoleToDelete] = useState<RoleItem | null>(null);

  // Filtrage
  const [search, setSearch] = useState("");

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [rolesRes, permsRes] = await Promise.all([
        apiClient("/api/roles"),
        apiClient("/api/permissions"),
      ]);

      if (rolesRes.ok) {
        const rolesData = await rolesRes.json();
        setRoles(rolesData.roles || []);
      }

      if (permsRes.ok) {
        const permsData = await permsRes.json();
        setPermissions(permsData.permissions || []);
        setModules(permsData.modules || []);
      }
    } catch (err) {
      toast.error("Erreur lors du chargement des rôles et permissions");
    } finally {
      setLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Sauvegarder la matrice d'un rôle
  const handleSaveRoleMatrix = async (updatedData: {
    nom: string;
    description?: string;
    is_active: boolean;
    restreindre_campagnes: boolean;
    permissions: string[];
  }) => {
    if (!selectedRole) return;

    const res = await apiClient(`/api/roles/${selectedRole.id_role}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedData),
    });

    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || e.message || "Erreur de mise à jour");
    }

    const result = await res.json();
    setRoles((prev) =>
      prev.map((r) => (r.id_role === selectedRole.id_role ? { ...r, ...result.role } : r))
    );
    setSelectedRole(result.role);
  };

  // Suppression d'un rôle
  const confirmDeleteRole = async () => {
    if (!roleToDelete) return;

    try {
      const res = await apiClient(`/api/roles/${roleToDelete.id_role}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || e.message || "Erreur de suppression");
      }

      toast.success("Rôle supprimé avec succès");
      setRoles((prev) => prev.filter((r) => r.id_role !== roleToDelete.id_role));
      if (selectedRole?.id_role === roleToDelete.id_role) {
        setSelectedRole(null);
      }
      setRoleToDelete(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur de suppression");
    }
  };

  const filteredRoles = roles.filter(
    (r) =>
      r.nom.toLowerCase().includes(search.toLowerCase()) ||
      r.code.toLowerCase().includes(search.toLowerCase()) ||
      (r.description && r.description.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <ProtectedRoute permission="page.roles">
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* En-tête de page */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white flex items-center gap-2.5">
              <ShieldCheck className="w-7 h-7 text-[#d61353]" />
              Gestion des Rôles & Permissions
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Configurez la matrice granulaire des droits d&apos;accès et les profils métier de l&apos;application.
            </p>
          </div>

          <button
            onClick={() => {
              setDuplicateTarget(null);
              setIsNewModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#d61353] hover:bg-[#b01044] text-white text-sm font-semibold shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Nouveau rôle personnalisé
          </button>
        </div>

        {/* Statistiques rapides */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-100 dark:border-gray-700 shadow-sm">
            <span className="text-xs font-semibold text-gray-400 uppercase">Total rôles</span>
            <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
              {roles.length}
            </div>
            <span className="text-[11px] text-gray-400 mt-0.5 block">
              6 système + {Math.max(0, roles.length - 6)} personnalisés
            </span>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-100 dark:border-gray-700 shadow-sm">
            <span className="text-xs font-semibold text-gray-400 uppercase">Permissions</span>
            <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
              {permissions.length}
            </div>
            <span className="text-[11px] text-gray-400 mt-0.5 block">
              Actions et pages réparties sur {modules.length} modules
            </span>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-100 dark:border-gray-700 shadow-sm">
            <span className="text-xs font-semibold text-gray-400 uppercase">Rôles actifs</span>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {roles.filter((r) => r.is_active).length}
            </div>
            <span className="text-[11px] text-gray-400 mt-0.5 block">
              Utilisateurs opérationnels
            </span>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-100 dark:border-gray-700 shadow-sm">
            <span className="text-xs font-semibold text-gray-400 uppercase">Protection</span>
            <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
              100%
            </div>
            <span className="text-[11px] text-gray-400 mt-0.5 block">
              Contrôle RBAC immédiat en base
            </span>
          </div>
        </div>

        {/* Vue Éditeur ou Liste des Rôles */}
        {selectedRole ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                onClick={() => setSelectedRole(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-gray-900 dark:hover:text-white transition"
              >
                ← Retour à la liste des rôles
              </button>
            </div>

            <RoleMatrixEditor
              role={selectedRole}
              modules={modules}
              allPermissions={permissions}
              isAdminCaller={isAdmin}
              onSave={handleSaveRoleMatrix}
              onCancel={() => setSelectedRole(null)}
            />
          </div>
        ) : (
          <div className="space-y-4">
            {/* Barre de recherche des rôles */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-100 dark:border-gray-700 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher un rôle (nom, code)..."
                  className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition"
                />
              </div>

              <span className="text-xs text-gray-400">
                {filteredRoles.length} rôle{filteredRoles.length > 1 ? "s" : ""} affiché{filteredRoles.length > 1 ? "s" : ""}
              </span>
            </div>

            {/* Grille des Rôles */}
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    className="h-48 rounded-2xl bg-gray-100 dark:bg-gray-800 animate-pulse border border-gray-200 dark:border-gray-700"
                  />
                ))}
              </div>
            ) : filteredRoles.length === 0 ? (
              <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
                <ShieldAlert className="w-12 h-12 mx-auto text-gray-300 dark:text-gray-600 mb-3" />
                <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                  Aucun rôle correspondant
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  Essayez un autre terme de recherche ou créez un nouveau rôle.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredRoles.map((r) => {
                  const isSystem = r.is_system;
                  const isRoleAdmin = r.code === "ADMIN";

                  return (
                    <div
                      key={r.id_role}
                      className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-150 dark:border-gray-700 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between overflow-hidden group"
                    >
                      <div className="p-5 space-y-3">
                        {/* Badges d'état & types */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {isSystem ? (
                              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                Système
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-purple-50 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                Personnalisé
                              </span>
                            )}

                            {r.restreindre_campagnes && (
                              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                Propres campagnes
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            {r.is_active ? (
                              <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                Actif
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-[11px] font-medium text-red-500 dark:text-red-400">
                                <span className="w-2 h-2 rounded-full bg-red-500" />
                                Inactif
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Nom & Code */}
                        <div>
                          <h3 className="text-base font-bold text-gray-900 dark:text-white group-hover:text-[#d61353] transition-colors">
                            {r.nom}
                          </h3>
                          <span className="font-mono text-xs text-gray-400 block mt-0.5">
                            {r.code}
                          </span>
                        </div>

                        {/* Description */}
                        <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 leading-relaxed min-h-[32px]">
                          {r.description || "Aucune description fournie pour ce profil."}
                        </p>

                        {/* Métadonnées : utilisateurs & permissions */}
                        <div className="pt-2 flex items-center justify-between text-xs text-gray-400 border-t border-gray-100 dark:border-gray-700">
                          <span className="flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" />
                            {r.users_count} utilisateur{r.users_count > 1 ? "s" : ""}
                          </span>
                          <span className="font-medium text-gray-700 dark:text-gray-300">
                            {isRoleAdmin ? "Toutes (76)" : `${r.permissions.length} permissions`}
                          </span>
                        </div>
                      </div>

                      {/* Barre d'actions */}
                      <div className="px-5 py-3 bg-gray-50/70 dark:bg-gray-750/50 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          {/* Dupliquer */}
                          <button
                            type="button"
                            title="Dupliquer ce rôle"
                            onClick={() => {
                              setDuplicateTarget(r);
                              setIsNewModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-white dark:hover:bg-gray-700 transition"
                          >
                            <Copy className="w-4 h-4" />
                          </button>

                          {/* Supprimer (si non système) */}
                          {!isSystem && (
                            <button
                              type="button"
                              title="Supprimer ce rôle"
                              onClick={() => setRoleToDelete(r)}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-white dark:hover:bg-gray-700 transition"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {/* Bouton Configurer la matrice */}
                        <button
                          type="button"
                          onClick={() => setSelectedRole(r)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-800 dark:text-white hover:border-[#d61353] hover:text-[#d61353] dark:hover:border-[#d61353] dark:hover:text-[#d61353] transition shadow-xs"
                        >
                          Gérer les droits
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Modal Créer / Dupliquer */}
        <NewRoleModal
          isOpen={isNewModalOpen}
          onClose={() => {
            setIsNewModalOpen(false);
            setDuplicateTarget(null);
          }}
          initialData={
            duplicateTarget
              ? {
                  id_role: duplicateTarget.id_role,
                  nom: duplicateTarget.nom,
                  code: duplicateTarget.code,
                  description: duplicateTarget.description || undefined,
                  isDuplicate: true,
                }
              : null
          }
          onCreated={(newRole) => {
            setRoles((prev) => [newRole, ...prev]);
            setSelectedRole(newRole);
          }}
        />

        {/* Modal Confirmation de suppression */}
        {roleToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-sm"
              onClick={() => setRoleToDelete(null)}
            />
            <div className="relative z-10 w-full max-w-sm bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 mx-auto flex items-center justify-center">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Supprimer ce rôle ?
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Êtes-vous sûr de vouloir supprimer le rôle{" "}
                  <strong className="text-gray-900 dark:text-white">{roleToDelete.nom}</strong> ?
                  Cette action est irréversible.
                </p>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRoleToDelete(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteRole}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-red-600 hover:bg-red-700 text-white shadow-sm transition"
                >
                  Supprimer définitivement
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

