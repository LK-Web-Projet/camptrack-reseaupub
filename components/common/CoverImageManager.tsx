"use client";

import { useState, useRef } from "react";
import Image from "next/image";
import { Upload, Trash2, Image as ImageIcon, Loader2, Sparkles, ChevronDown } from "lucide-react";
import { toast } from "react-toastify";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useAuth } from "@/app/context/AuthContext";
import { compresserPhotos, COMPRESSION_COUVERTURE } from "@/components/shared/PhotoZone";

interface CoverImageManagerProps {
  title?: string;
  description?: string;
  currentCoverUrl?: string | null;
  fallbackCoverUrl?: string | null;
  fallbackBadgeText?: string;
  uploadEndpoint: string;
  deleteEndpoint: string;
  canEdit?: boolean;
  onCoverUpdated: (newUrl: string | null) => void;
  /** Sur mobile (< 768 px), bloc replié par défaut : seul l'en-tête s'affiche, un toucher l'ouvre. */
  repliableSurMobile?: boolean;
}

export default function CoverImageManager({
  title = "Image de couverture",
  description = "Cette image sera utilisée en page de garde pour l'ensemble des rapports générés (PDF, exports).",
  currentCoverUrl,
  fallbackCoverUrl,
  fallbackBadgeText = "Image par défaut",
  uploadEndpoint,
  deleteEndpoint,
  canEdit = true,
  onCoverUpdated,
  repliableSurMobile = false,
}: CoverImageManagerProps) {
  const { apiClient } = useAuth();
  const confirmer = useConfirm();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [ouvertMobile, setOuvertMobile] = useState(false);
  // Classe qui masque une partie du bloc sur mobile tant qu'il est replié (sans effet sur ordinateur)
  const masqueSiReplie = repliableSurMobile && !ouvertMobile ? "max-md:hidden" : "";

  const isCustom = Boolean(currentCoverUrl && currentCoverUrl.trim() !== "");
  const displayUrl = currentCoverUrl || fallbackCoverUrl || null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Windows ne donne souvent aucun type aux photos HEIC d'iPhone : on se rabat sur l'extension.
    // Le contenu réel est de toute façon vérifié par le serveur.
    const estImage = file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name);
    if (!estImage) {
      toast.error("Veuillez sélectionner un fichier image valide (JPEG, PNG, WebP)");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("L'image ne doit pas dépasser 10 Mo");
      return;
    }

    setUploading(true);
    try {
      // Compressée avant envoi (le nginx du VPS refuse au-delà de 1 Mo) ; une photo iPhone est convertie en JPEG
      const [compressee] = await compresserPhotos([file], COMPRESSION_COUVERTURE);
      if (!compressee) return; // HEIC inconvertible : message déjà affiché

      const formData = new FormData();
      formData.append("file", compressee);

      const res = await apiClient(uploadEndpoint, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || "Erreur lors de l'upload de l'image");
      }

      const data = await res.json();
      toast.success(data.message || "Image de couverture enregistrée avec succès");
      onCoverUpdated(data.url);
    } catch (err: any) {
      toast.error(err.message || "Impossible de télécharger l'image");
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleDelete = async () => {
    if (!(await confirmer({ titre: "Supprimer la couverture", message: "Voulez-vous supprimer cette image de couverture personnalisée et revenir à l'image par défaut ?", libelleConfirmer: "Supprimer", danger: true }))) {
      return;
    }

    setDeleting(true);
    try {
      const res = await apiClient(deleteEndpoint, {
        method: "DELETE",
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || "Erreur lors de la suppression de l'image");
      }

      toast.success("Image de couverture réinitialisée avec succès");
      onCoverUpdated(null);
    } catch (err: any) {
      toast.error(err.message || "Impossible de supprimer l'image");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className={`bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-5 space-y-4 ${masqueSiReplie && "max-md:space-y-0 max-md:py-4"}`}>
      {/* En-tête */}
      <div className={`flex items-start justify-between gap-4 ${repliableSurMobile ? "max-md:flex-col max-md:gap-3" : ""}`}>
        <div
          className={`flex items-center gap-3 ${repliableSurMobile ? "max-md:w-full max-md:cursor-pointer max-md:select-none" : ""}`}
          {...(repliableSurMobile && {
            role: "button",
            tabIndex: 0,
            "aria-expanded": ouvertMobile,
            onClick: () => setOuvertMobile((v) => !v),
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === "Enter" || e.key === " ") setOuvertMobile((v) => !v);
            },
          })}
        >
          <div className="w-9 h-9 rounded-xl bg-[#d61353]/10 dark:bg-[#d61353]/20 flex items-center justify-center shrink-0">
            <ImageIcon className="w-5 h-5 text-[#d61353]" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white flex flex-wrap items-center gap-2">
              {title}
              {isCustom ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  <Sparkles className="w-2.5 h-2.5" /> Personnalisée
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                  {fallbackBadgeText}
                </span>
              )}
            </h2>
            <p className={`text-xs text-gray-400 dark:text-gray-500 mt-0.5 ${masqueSiReplie}`}>{description}</p>
          </div>
          {repliableSurMobile && (
            <ChevronDown className={`md:hidden w-4 h-4 text-gray-400 transition-transform duration-200 shrink-0 ${ouvertMobile ? "rotate-180" : ""}`} />
          )}
        </div>

        {canEdit && (
          <div className={`flex items-center gap-2 shrink-0 ${masqueSiReplie}`}>
            <input
              type="file"
              ref={fileInputRef}
              accept="image/jpeg,image/png,image/webp,image/heic,image/gif"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || deleting}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl text-xs font-semibold bg-[#d61353] hover:bg-[#b01044] text-white shadow-sm transition disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Upload...
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  {isCustom ? "Changer" : "Téléverser une image"}
                </>
              )}
            </button>

            {isCustom && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={uploading || deleting}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/40 border border-red-200 dark:border-red-900/50 transition disabled:opacity-50"
                title="Rétablir l'image par défaut"
              >
                {deleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">Réinitialiser</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Aperçu visuel de la couverture */}
      <div className={`relative w-full aspect-[16/9] sm:aspect-[21/9] rounded-xl overflow-hidden bg-gray-900 border border-gray-200 dark:border-gray-700 group ${masqueSiReplie}`}>
        {displayUrl ? (
          <>
            {/* Image de fond floutée pour les bordures */}
            <img
              src={displayUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover filter blur-xl opacity-30 scale-110"
            />
            {/* Image principale centrée */}
            <img
              src={displayUrl}
              alt="Couverture"
              className="relative w-full h-full object-contain z-10 transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-500 text-xs">
            <ImageIcon className="w-8 h-8 mb-2 opacity-50" />
            Aucune image de couverture définie
          </div>
        )}

        {/* Overlay avec information de statut */}
        <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2">
          <div className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md text-white text-[11px] font-medium border border-white/10">
            {isCustom ? "Image personnalisée active" : `Mode hérité : ${fallbackBadgeText}`}
          </div>
        </div>
      </div>
    </div>
  );
}
