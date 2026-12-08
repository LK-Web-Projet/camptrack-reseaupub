"use client";

import { useState } from "react";
import { X, Upload, FileText, AlertCircle, CheckCircle, FileCheck } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { jourBenin } from "@/lib/utils/dateHeureBenin";
import { toast } from "react-toastify";
import { formatMoney } from "./lots/outils";

interface SelectedPaiementItem {
  id: string;
  montant: number;
  label: string;
  type?: "prestataire" | "superviseur";
}

interface AssocierFactureModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedPaiements: SelectedPaiementItem[];
  onSuccess: () => void;
}

export default function AssocierFactureModal({
  isOpen,
  onClose,
  selectedPaiements,
  onSuccess,
}: AssocierFactureModalProps) {
  const { apiClient } = useAuth();

  const sommeSelection = selectedPaiements.reduce((acc, p) => acc + p.montant, 0);

  const [file, setFile] = useState<File | null>(null);
  const [numeroFacture, setNumeroFacture] = useState("");
  const [dateFacture, setDateFacture] = useState(() => jourBenin());
  const [montantTotal, setMontantTotal] = useState<number>(sommeSelection);
  const [fournisseurNom, setFournisseurNom] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!numeroFacture.trim()) {
      toast.error("Le numéro de facture est obligatoire");
      return;
    }

    if (montantTotal === undefined || montantTotal < 0) {
      toast.error("Le montant total doit être positif");
      return;
    }

    setIsSubmitting(true);
    try {
      let fichier_url: string | null = null;

      // 1. Upload fichier si sélectionné
      if (file) {
        const formData = new FormData();
        formData.append("file", file);

        const uploadRes = await apiClient("/api/factures/upload", {
          method: "POST",
          body: formData,
        });

        if (!uploadRes.ok) {
          const err = await uploadRes.json().catch(() => ({}));
          // Les refus de droits / session renvoient `error`, les erreurs d'upload `message` (+ `error`)
          throw new Error(
            uploadRes.status === 413
              ? "Fichier refusé par le serveur (trop lourd pour la limite nginx du serveur). Prévenez l'administrateur."
              : uploadRes.status === 500
              ? `Envoi du justificatif impossible : ${err.error || err.message || "erreur serveur"}`
              : err.message || err.error || `Erreur lors de l'upload du justificatif (HTTP ${uploadRes.status})`
          );
        }

        const uploadData = await uploadRes.json();
        fichier_url = uploadData.url;
      }

      // 2. Séparer paiements prestataires et superviseurs
      const prestataireIds = selectedPaiements
        .filter((p) => !p.type || p.type === "prestataire")
        .map((p) => p.id);

      const superviseurIds = selectedPaiements
        .filter((p) => p.type === "superviseur")
        .map((p) => p.id);

      // 3. Créer la facture et associer les paiements
      const res = await apiClient("/api/factures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          numero_facture: numeroFacture.trim(),
          date_facture: dateFacture,
          montant_total: Number(montantTotal),
          fournisseur_nom: fournisseurNom.trim() || undefined,
          description: description.trim() || undefined,
          fichier_url,
          paiement_ids: prestataireIds,
          paiement_superviseur_ids: superviseurIds,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || err.message || "Erreur lors de l'association de la facture");
      }

      toast.success("Facture associée avec succès !");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur inattendue");
    } finally {
      setIsSubmitting(false);
    }
  };

  const difference = Number(montantTotal) - sommeSelection;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
              <FileCheck className="w-5 h-5 text-[#d61353]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Associer une facture</h2>
              <p className="text-xs text-gray-400">
                {selectedPaiements.length} paiement(s) sélectionné(s) — Total : {formatMoney(sommeSelection)}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* File Upload Box */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider mb-1.5">
              Justificatif de facture (PDF ou Image)
            </label>
            <label className="border-2 border-dashed border-gray-200 dark:border-gray-700 hover:border-[#d61353] rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition bg-gray-50/50 dark:bg-gray-700/20">
              <Upload className="w-6 h-6 text-gray-400 mb-2" />
              {file ? (
                <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4" /> {file.name} ({(file.size / 1024).toFixed(0)} Ko)
                </span>
              ) : (
                <>
                  <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                    Cliquez pour choisir un fichier
                  </span>
                  <span className="text-[11px] text-gray-400 mt-0.5">PDF, PNG, JPG jusqu&apos;à 10 Mo</span>
                </>
              )}
              <input
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const choisi = e.target.files?.[0];
                  if (!choisi) return;
                  // Même limite que /api/factures/upload
                  if (choisi.size > 10 * 1024 * 1024) {
                    toast.error("Le fichier ne doit pas dépasser 10 Mo");
                    e.target.value = "";
                    return;
                  }
                  setFile(choisi);
                }}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                Numéro de facture *
              </label>
              <input
                type="text"
                required
                value={numeroFacture}
                onChange={(e) => setNumeroFacture(e.target.value)}
                placeholder="Ex: FAC-2026-0042"
                className="w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                Date de facture *
              </label>
              <input
                type="date"
                required
                value={dateFacture}
                onChange={(e) => setDateFacture(e.target.value)}
                className="w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                Montant total facture (FCFA) *
              </label>
              <input
                type="number" inputMode="numeric"
                min="0"
                step="1"
                required
                value={montantTotal}
                onChange={(e) => setMontantTotal(Number(e.target.value))}
                className="w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                Fournisseur / Émetteur
              </label>
              <input
                type="text"
                value={fournisseurNom}
                onChange={(e) => setFournisseurNom(e.target.value)}
                placeholder="Ex: Société Générale, MTN..."
                className="w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
              />
            </div>
          </div>

          {difference !== 0 && (
            <div className="flex items-start gap-2 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-800 dark:text-amber-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="font-semibold">Écart de montant détecté</p>
                <p>
                  Total facture : <b>{formatMoney(montantTotal)}</b> | Somme sélection : <b>{formatMoney(sommeSelection)}</b> (écart : {formatMoney(Math.abs(difference))})
                </p>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider mb-1.5">
              Description / Notes
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notes optionnelles..."
              className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition resize-none"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100 dark:border-gray-700">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 h-9 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:h-11 max-sm:flex-1"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1"
            >
              {isSubmitting && <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
              {isSubmitting ? "Association en cours..." : "Enregistrer et associer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

