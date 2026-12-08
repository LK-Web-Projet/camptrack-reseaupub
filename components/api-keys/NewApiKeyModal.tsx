"use client";

import React, { useState } from "react";
import {
  X,
  KeyRound,
  Copy,
  Check,
  Eye,
  EyeOff,
  AlertTriangle,
  Lock,
  Sparkles,
} from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "@/app/context/AuthContext";

interface PermissionItem {
  id_permission: string;
  code: string;
  nom: string;
  module: string;
  type: string;
}

interface ModuleInfo {
  id: string;
  label: string;
}

interface NewApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (newApiKey: any) => void;
  availablePermissions: PermissionItem[];
  modules: ModuleInfo[];
}

export default function NewApiKeyModal({
  isOpen,
  onClose,
  onCreated,
  availablePermissions,
  modules,
}: NewApiKeyModalProps) {
  const { apiClient } = useAuth();
  const [nom, setNom] = useState("");
  const [description, setDescription] = useState("");
  const [expirationChoice, setExpirationChoice] = useState<"never" | "30" | "90" | "365" | "custom">("never");
  const [customDate, setCustomDate] = useState("");
  const [selectedPermissions, setSelectedPermissions] = useState<Set<string>>(
    new Set(["campagnes.lecture", "services.lecture"])
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  // État après génération de la clé
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showSecret, setShowSecret] = useState(true);

  if (!isOpen) return null;

  const togglePermission = (code: string) => {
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

  const toggleAllInModule = (moduleId: string) => {
    const perms = availablePermissions.filter((p) => p.module === moduleId);
    const allSelected = perms.every((p) => selectedPermissions.has(p.code));

    setSelectedPermissions((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        perms.forEach((p) => next.delete(p.code));
      } else {
        perms.forEach((p) => next.add(p.code));
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) {
      toast.error("Le nom de l'application est requis");
      return;
    }

    if (selectedPermissions.size === 0) {
      toast.error("Sélectionnez au moins une permission pour cette clé API");
      return;
    }

    let expiresAt: string | null = null;
    const now = new Date();

    if (expirationChoice === "30") {
      expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    } else if (expirationChoice === "90") {
      expiresAt = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000).toISOString();
    } else if (expirationChoice === "365") {
      expiresAt = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();
    } else if (expirationChoice === "custom") {
      if (!customDate) {
        toast.error("Veuillez sélectionner une date d'expiration");
        return;
      }
      expiresAt = new Date(customDate).toISOString();
    }

    try {
      setIsSubmitting(true);
      const res = await apiClient("/api/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nom: nom.trim(),
          description: description.trim() || undefined,
          permissions: Array.from(selectedPermissions),
          expires_at: expiresAt,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || errorData.message || "Erreur lors de la création");
      }

      const data = await res.json();
      setGeneratedKey(data.rawKey);
      onCreated(data.apiKey);
      toast.success("Clé d'API générée avec succès !");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur");
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyToClipboard = () => {
    if (!generatedKey) return;
    navigator.clipboard.writeText(generatedKey);
    setCopied(true);
    toast.success("Clé d'API copiée dans le presse-papier !");
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        {/* En-tête */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center text-[#d61353]">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                {generatedKey ? "Clé d'API Générée" : "Nouveau compte d'application & Clé API"}
              </h2>
              <p className="text-xs text-gray-400">
                {generatedKey
                  ? "Conservez cette clé secrète en lieu sûr"
                  : "Autorisez un service tiers (Proforma, FlyTrack, IA Vidéo...) avec des droits ciblés"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corps du modal */}
        {generatedKey ? (
          /* ÉTAPE 2 : Affichage unique de la clé générée */
          <div className="p-6 space-y-6">
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <p className="font-semibold">Attention : Cette clé ne sera plus jamais affichée !</p>
                <p>
                  Pour des raisons de sécurité, nous stockons uniquement l&apos;empreinte hachée de
                  votre clé en base de données. Copiez-la maintenant et insérez-la dans les
                  variables d&apos;environnement de votre application tierce.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-2">
                Clé d&apos;API secrète générée
              </label>
              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center bg-gray-50 dark:bg-gray-750 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-2.5 font-mono text-sm break-all text-gray-900 dark:text-white select-all">
                  {showSecret ? generatedKey : "•".repeat(generatedKey.length)}
                </div>

                <button
                  type="button"
                  onClick={() => setShowSecret(!showSecret)}
                  className="p-2.5 rounded-xl border border-gray-200 dark:border-gray-600 text-gray-500 hover:text-gray-800 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-gray-700 transition"
                  title={showSecret ? "Masquer" : "Afficher"}
                >
                  {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={copyToClipboard}
                  className="px-4 py-2.5 rounded-xl bg-[#d61353] hover:bg-[#b01044] text-white text-sm font-semibold flex items-center gap-2 shadow-sm transition"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? "Copié !" : "Copier"}
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-gray-700">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 text-sm font-semibold rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 hover:opacity-90 transition max-sm:h-11 max-sm:flex-1"
              >
                J&apos;ai bien copié la clé, fermer
              </button>
            </div>
          </div>
        ) : (
          /* ÉTAPE 1 : Formulaire de configuration */
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Informations du service tiers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-1">
                    Nom de l&apos;application <span className="text-[#d61353]">*</span>
                  </label>
                  <input
                    type="text"
                    value={nom}
                    onChange={(e) => setNom(e.target.value)}
                    required
                    placeholder="Ex: Proforma, FlyTrack, IA Vidéo..."
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-1">
                    Validité / Expiration
                  </label>
                  <select
                    value={expirationChoice}
                    onChange={(e) => setExpirationChoice(e.target.value as any)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition"
                  >
                    <option value="never">N&apos;expire jamais</option>
                    <option value="30">30 jours</option>
                    <option value="90">90 jours</option>
                    <option value="365">1 an</option>
                    <option value="custom">Date personnalisée...</option>
                  </select>
                </div>
              </div>

              {expirationChoice === "custom" && (
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-1">
                    Date d&apos;expiration précise
                  </label>
                  <input
                    type="datetime-local"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    required
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-1">
                  Description & Usage
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex : Synchronisation automatique des devis et campagnes..."
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition"
                />
              </div>

              {/* Sélection des permissions */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400">
                    Permissions accordées ({selectedPermissions.size} sélectionnée
                    {selectedPermissions.size > 1 ? "s" : ""})
                  </label>
                </div>

                <div className="border border-gray-150 dark:border-gray-700 rounded-xl divide-y divide-gray-100 dark:divide-gray-700/60 max-h-60 overflow-y-auto">
                  {modules
                    .filter((m) => m.id !== "navigation") // Les clés d'API accèdent aux actions métier
                    .map((m) => {
                      const perms = availablePermissions.filter(
                        (p) => p.module === m.id && p.type === "ACTION"
                      );
                      if (perms.length === 0) return null;

                      const allChecked = perms.every((p) => selectedPermissions.has(p.code));

                      return (
                        <div key={m.id} className="p-3">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold text-gray-900 dark:text-white">
                              {m.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleAllInModule(m.id)}
                              className="text-[11px] text-[#d61353] hover:underline font-medium"
                            >
                              {allChecked ? "Tout désélectionner" : "Tout sélectionner"}
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {perms.map((p) => {
                              const isChecked = selectedPermissions.has(p.code);
                              return (
                                <label
                                  key={p.code}
                                  className={`flex items-center gap-2 p-2 rounded-lg text-xs cursor-pointer transition select-none ${
                                    isChecked
                                      ? "bg-pink-50/50 dark:bg-pink-950/20 text-[#d61353]"
                                      : "hover:bg-gray-50 dark:hover:bg-gray-750 text-gray-700 dark:text-gray-300"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => togglePermission(p.code)}
                                    className="rounded border-gray-300 text-[#d61353] focus:ring-[#d61353]"
                                  />
                                  <span className="font-medium truncate">{p.nom}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>

            {/* Boutons d'action */}
            <div className="p-4 bg-gray-50 dark:bg-gray-750/70 border-t border-gray-100 dark:border-gray-700 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-xl border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:h-11 max-sm:flex-1"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 text-sm font-semibold rounded-xl bg-[#d61353] hover:bg-[#b01044] text-white shadow-sm flex items-center gap-2 transition disabled:opacity-50 max-sm:h-11 max-sm:flex-1"
              >
                {isSubmitting && (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                {isSubmitting ? "Génération..." : "Générer la clé d'API"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

