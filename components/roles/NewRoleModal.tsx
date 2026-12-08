"use client";

import React, { useState, useEffect } from "react";
import { X, ShieldPlus, Copy, Sparkles } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "@/app/context/AuthContext";
import { PROFILS_ATTRIBUABLES } from "@/lib/rbac/catalog";

interface NewRoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (newRole: any) => void;
  initialData?: {
    id_role?: string;
    nom: string;
    code: string;
    description?: string;
    isDuplicate?: boolean;
  } | null;
}

export default function NewRoleModal({
  isOpen,
  onClose,
  onCreated,
  initialData,
}: NewRoleModalProps) {
  const { apiClient } = useAuth();
  const [nom, setNom] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [restreindreCampagnes, setRestreindreCampagnes] = useState(false);
  const [profil, setProfil] = useState<string>("EQUIPE");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isDuplicate = !!initialData?.isDuplicate;

  useEffect(() => {
    if (initialData) {
      setNom(isDuplicate ? `${initialData.nom} (Copie)` : initialData.nom);
      setCode(isDuplicate ? `${initialData.code}_COPIE` : initialData.code);
      setDescription(initialData.description || "");
    } else {
      setNom("");
      setCode("");
      setDescription("");
      setRestreindreCampagnes(false);
      setProfil("EQUIPE");
    }
  }, [initialData, isDuplicate, isOpen]);

  // Générer automatiquement le code à partir du nom
  const handleNomChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setNom(val);
    if (!initialData || !initialData.code) {
      const autoCode = val
        .toUpperCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^A-Z0-9_]/g, "_")
        .replace(/_+/g, "_");
      setCode(autoCode);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) {
      toast.error("Le nom du rôle est obligatoire");
      return;
    }

    try {
      setIsSubmitting(true);

      let res: Response;

      if (isDuplicate && initialData?.id_role) {
        // Duplication d'un rôle existant
        res = await apiClient(`/api/roles/${initialData.id_role}/duplicate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nom: nom.trim(),
            code: code.trim(),
            description: description.trim() || undefined,
          }),
        });
      } else {
        // Création d'un nouveau rôle
        res = await apiClient("/api/roles", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nom: nom.trim(),
            code: code.trim() || undefined,
            description: description.trim() || undefined,
            restreindre_campagnes: restreindreCampagnes,
            profil,
            permissions: ["page.dashboard"],
          }),
        });
      }

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || errorData.message || "Erreur de création");
      }

      const data = await res.json();
      toast.success(
        isDuplicate ? "Rôle dupliqué avec succès !" : "Nouveau rôle créé avec succès !"
      );
      onCreated(data.role);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        {/* En-tête */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#d61353]/10 flex items-center justify-center text-[#d61353]">
              {isDuplicate ? <Copy className="w-5 h-5" /> : <ShieldPlus className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                {isDuplicate ? "Dupliquer le rôle" : "Créer un rôle personnalisé"}
              </h2>
              <p className="text-xs text-gray-400">
                {isDuplicate
                  ? "Crée une copie conforme de toutes les permissions du rôle source"
                  : "Définissez un nouveau profil métier et ajustez ses permissions"}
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

        {/* Formulaire */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-1">
              Nom du rôle <span className="text-[#d61353]">*</span>
            </label>
            <input
              type="text"
              value={nom}
              onChange={handleNomChange}
              required
              placeholder="Ex : Superviseur Régional, Auditeur Qualité..."
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-1">
              Code technique (identifiant unique)
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Ex : SUPERVISEUR_REGIONAL"
              className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition"
            />
            <span className="text-[11px] text-gray-400 block mt-1">
              Majuscules, chiffres et tirets du bas uniquement.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-1">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Périmètre de responsabilités et mission de ce rôle..."
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition resize-none"
            />
          </div>

          {/* Profil métier : règles qui ne dépendent pas des permissions */}
          {!isDuplicate && (
            <div>
              <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-1">
                Profil métier
              </label>
              <select
                value={profil}
                onChange={(e) => {
                  setProfil(e.target.value);
                  setRestreindreCampagnes(e.target.value === "SUPERVISEUR_CAMPAGNE");
                }}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition"
              >
                {PROFILS_ATTRIBUABLES.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.nom}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-gray-400 block mt-1">
                Ex. seuls les utilisateurs au profil Superviseur peuvent être nommés superviseur d&apos;une campagne.
              </span>
            </div>
          )}

          {/* Règle restriction campagnes */}
          {!isDuplicate && (
            <div className="flex items-start justify-between p-3.5 rounded-xl border border-gray-150 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-750/40">
              <div className="pr-3">
                <span className="text-xs font-semibold text-gray-900 dark:text-white block">
                  Restreindre aux propres campagnes
                </span>
                <span className="text-[11px] text-gray-400 block mt-0.5">
                  Ne voit que les campagnes assignées à cet utilisateur.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={restreindreCampagnes}
                onClick={() => setRestreindreCampagnes(!restreindreCampagnes)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  restreindreCampagnes ? "bg-[#d61353]" : "bg-gray-300 dark:bg-gray-600"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    restreindreCampagnes ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          )}

          {/* Boutons d'action */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-700">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition max-sm:h-11 max-sm:flex-1"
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
              {isSubmitting ? "Création..." : isDuplicate ? "Dupliquer" : "Créer le rôle"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

