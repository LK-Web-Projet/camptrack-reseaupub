"use client";

import React, { useState, useMemo } from "react";
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  Search,
  Check,
  X,
  Lock,
  Save,
  RotateCcw,
  Sparkles,
  Info,
  CheckCircle2,
} from "lucide-react";
import { toast } from "react-toastify";

interface PermissionItem {
  id_permission: string;
  code: string;
  nom: string;
  description?: string | null;
  module: string;
  type: string;
  is_sensitive: boolean;
}

interface RoleData {
  id_role: string;
  code: string;
  nom: string;
  description?: string | null;
  is_system: boolean;
  is_active: boolean;
  restreindre_campagnes: boolean;
  permissions: string[];
}

interface ModuleInfo {
  id: string;
  label: string;
}

interface RoleMatrixEditorProps {
  role: RoleData;
  modules: ModuleInfo[];
  allPermissions: PermissionItem[];
  isAdminCaller: boolean;
  onSave: (updatedData: {
    nom: string;
    description?: string;
    is_active: boolean;
    restreindre_campagnes: boolean;
    permissions: string[];
  }) => Promise<void>;
  onCancel: () => void;
}

export default function RoleMatrixEditor({
  role,
  modules,
  allPermissions,
  isAdminCaller,
  onSave,
  onCancel,
}: RoleMatrixEditorProps) {
  const [nom, setNom] = useState(role.nom);
  const [description, setDescription] = useState(role.description || "");
  const [isActive, setIsActive] = useState(role.is_active);
  const [restreindreCampagnes, setRestreindreCampagnes] = useState(role.restreindre_campagnes);
  const [selectedPermissions, setSelectedPermissions] = useState<Set<string>>(
    new Set(role.permissions)
  );
  const [search, setSearch] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const isRoleAdmin = role.code === "ADMIN";

  // Regrouper les permissions par module
  const permissionsByModule = useMemo(() => {
    const map = new Map<string, PermissionItem[]>();

    modules.forEach((m) => {
      map.set(m.id, []);
    });

    allPermissions.forEach((p) => {
      const q = search.toLowerCase().trim();
      const match =
        !q ||
        p.nom.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.module.toLowerCase().includes(q);

      if (match) {
        const list = map.get(p.module) || [];
        list.push(p);
        map.set(p.module, list);
      }
    });

    return map;
  }, [allPermissions, modules, search]);

  // Basculer une permission individuelle
  const togglePermission = (code: string, isSensitive: boolean) => {
    if (isRoleAdmin) {
      toast.info("Le rôle Administrateur possède obligatoirement toutes les permissions.");
      return;
    }

    if (isSensitive && !isAdminCaller) {
      toast.warning("Seul un administrateur peut modifier les permissions sensibles.");
      return;
    }

    setSelectedPermissions((prev) => {
      const next = new Set(prev);
      if (next.has(code)) {
        next.delete(code);
      } else {
        next.add(code);
      }
      return next;
    });
  };

  // Activer ou désactiver tout un module
  const toggleAllInModule = (moduleKey: string) => {
    if (isRoleAdmin) return;

    const perms = permissionsByModule.get(moduleKey) || [];
    if (perms.length === 0) return;

    const allowedPerms = perms.filter((p) => !p.is_sensitive || isAdminCaller);
    const allEnabled = allowedPerms.every((p) => selectedPermissions.has(p.code));

    setSelectedPermissions((prev) => {
      const next = new Set(prev);
      if (allEnabled) {
        allowedPerms.forEach((p) => next.delete(p.code));
      } else {
        allowedPerms.forEach((p) => next.add(p.code));
      }
      return next;
    });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) {
      toast.error("Le nom du rôle est requis");
      return;
    }

    try {
      setIsSaving(true);
      await onSave({
        nom: nom.trim(),
        description: description.trim() || undefined,
        is_active: isActive,
        restreindre_campagnes: restreindreCampagnes,
        permissions: Array.from(selectedPermissions),
      });
      toast.success("Rôle et permissions enregistrés avec succès !");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur d'enregistrement");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleFormSubmit} className="space-y-6">
      {/* En-tête du rôle & Profil métier */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-150 dark:border-gray-700 shadow-sm p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 dark:border-gray-700 pb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center text-[#d61353]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">{role.nom}</h2>
                <span className="px-2 py-0.5 rounded-full text-xs font-mono font-medium bg-gray-150 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                  {role.code}
                </span>
                {role.is_system && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                    Système
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Configuration des accès et de la matrice de permissions
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
            >
              Fermer
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-sm font-semibold rounded-xl bg-[#d61353] hover:bg-[#b01044] text-white shadow-sm flex items-center gap-2 transition disabled:opacity-50"
            >
              {isSaving ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {isSaving ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        </div>

        {/* Champs de configuration de base */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-1">
              Nom du rôle
            </label>
            <input
              type="text"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              required
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] outline-none transition"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-1">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description du périmètre métier..."
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] outline-none transition"
            />
          </div>
        </div>

        {/* Règles de profil métier & Statut */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          {/* Règle restriction campagnes */}
          <div className="flex items-start justify-between p-4 rounded-xl border border-gray-150 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-750/30">
            <div className="pr-4">
              <span className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-1.5">
                Restreindre aux propres campagnes
                <Info className="w-3.5 h-3.5 text-gray-400" />
              </span>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                Règle métier : l&apos;utilisateur ne peut consulter et modifier que les campagnes dont il est le superviseur assigné.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={restreindreCampagnes}
              onClick={() => setRestreindreCampagnes(!restreindreCampagnes)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                restreindreCampagnes ? "bg-[#d61353]" : "bg-gray-300 dark:bg-gray-600"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                  restreindreCampagnes ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Rôle actif / inactif */}
          <div className="flex items-start justify-between p-4 rounded-xl border border-gray-150 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-750/30">
            <div className="pr-4">
              <span className="text-sm font-semibold text-gray-900 dark:text-white">
                Statut d&apos;activation du rôle
              </span>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                {isActive
                  ? "Le rôle est actif. Les utilisateurs associés ont accès selon leurs permissions."
                  : "Le rôle est désactivé. Tous les utilisateurs associés verront leurs accès révoqués immédiatement."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              disabled={isRoleAdmin}
              aria-checked={isActive}
              onClick={() => {
                if (isRoleAdmin) {
                  toast.info("L'administrateur ne peut pas être désactivé.");
                  return;
                }
                setIsActive(!isActive);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 ${
                isActive ? "bg-emerald-500" : "bg-gray-300 dark:bg-gray-600"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                  isActive ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Matrice de Permissions */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-150 dark:border-gray-700 shadow-sm overflow-hidden">
        {/* Barre d'outils de la matrice */}
        <div className="p-5 border-b border-gray-100 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gray-50/40 dark:bg-gray-800/80">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
              Matrice des permissions
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-pink-50 text-[#d61353] dark:bg-pink-950/40">
                {selectedPermissions.size} active{selectedPermissions.size > 1 ? "s" : ""}
              </span>
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Accès aux pages (page.*) et aux actions/APIs (*.lecture, *.ecriture, etc.)
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer une permission..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition"
            />
          </div>
        </div>

        {/* Modules et interrupteurs */}
        <div className="divide-y divide-gray-100 dark:divide-gray-700/70">
          {modules.map((m) => {
            const perms = permissionsByModule.get(m.id) || [];
            if (perms.length === 0) return null;

            const enabledCount = perms.filter((p) => selectedPermissions.has(p.code)).length;
            const isAllEnabled = enabledCount === perms.length;

            return (
              <div key={m.id} className="p-5 space-y-4">
                {/* En-tête du module avec switch global */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#d61353]" />
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white">{m.label}</h4>
                    <span className="text-xs text-gray-400 font-medium">
                      ({enabledCount} / {perms.length})
                    </span>
                  </div>

                  {!isRoleAdmin && (
                    <button
                      type="button"
                      onClick={() => toggleAllInModule(m.id)}
                      className="text-xs font-medium text-[#d61353] hover:text-[#b01044] hover:underline transition"
                    >
                      {isAllEnabled ? "Tout décocher" : "Tout cocher"}
                    </button>
                  )}
                </div>

                {/* Grille des permissions du module */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {perms.map((p) => {
                    const isChecked = isRoleAdmin || selectedPermissions.has(p.code);
                    const isSensitiveDisabled = p.is_sensitive && !isAdminCaller;
                    const isDisabled = isRoleAdmin || isSensitiveDisabled;

                    return (
                      <div
                        key={p.code}
                        onClick={() => {
                          if (!isDisabled) togglePermission(p.code, p.is_sensitive);
                        }}
                        className={`flex items-start justify-between p-3 rounded-xl border transition cursor-pointer select-none ${
                          isChecked
                            ? "bg-pink-50/40 dark:bg-pink-950/20 border-pink-200 dark:border-pink-900/50"
                            : "bg-white dark:bg-gray-750/30 border-gray-150 dark:border-gray-700/80 hover:border-gray-250 dark:hover:border-gray-600"
                        } ${isDisabled ? "cursor-not-allowed opacity-80" : ""}`}
                      >
                        <div className="pr-3 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-semibold text-gray-900 dark:text-white">
                              {p.nom}
                            </span>
                            {p.type === "PAGE" && (
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-medium bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                                Page
                              </span>
                            )}
                            {p.is_sensitive && (
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-medium bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 flex items-center gap-0.5">
                                <Lock className="w-2.5 h-2.5" />
                                Admin
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10.5px] text-gray-400 block mt-0.5 break-all">
                            {p.code}
                          </span>
                        </div>

                        {/* Interrupteur switch */}
                        <div className="shrink-0 pt-0.5">
                          <button
                            type="button"
                            role="switch"
                            disabled={isDisabled}
                            aria-checked={isChecked}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!isDisabled) togglePermission(p.code, p.is_sensitive);
                            }}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              isChecked ? "bg-[#d61353]" : "bg-gray-300 dark:bg-gray-600"
                            } ${isDisabled ? "cursor-not-allowed opacity-60" : ""}`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                isChecked ? "translate-x-4" : "translate-x-0"
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Barre fixe d'enregistrement & statut */}
        <div className="p-4 bg-gray-50 dark:bg-gray-750/70 border-t border-gray-100 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            <CheckCircle2 className="w-4 h-4" />
            Prise en compte immédiate de tout changement sans attendre l&apos;expiration des sessions.
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-sm font-semibold rounded-xl bg-[#d61353] hover:bg-[#b01044] text-white shadow-sm flex items-center gap-2 transition disabled:opacity-50"
            >
              {isSaving ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {isSaving ? "Enregistrement..." : "Enregistrer les droits"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

