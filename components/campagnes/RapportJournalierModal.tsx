"use client";

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages";
import { useState, useEffect, useCallback } from "react";
import { X, Calendar, FileText, Download, Loader2, Layers, AlertTriangle } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { jourBenin } from "@/lib/utils/dateHeureBenin";
import { toast } from "react-toastify";
import type { RapportJournalierData, StatutDecompte } from "@/app/api/rapports/journalier-campagnes/route";
import { montantEnLettres } from "@/lib/utils/montantEnLettres";

interface ServiceOption {
  id_service: string;
  nom: string;
}

interface RapportJournalierModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const formatMoney = (amount: number) =>
  `${Math.round(amount).toLocaleString("fr-FR")} FCFA`;

const STATUTS: Record<StatutDecompte, { libelle: string; classe: string }> = {
  A_PAYER: { libelle: "À payer", classe: "bg-[#d61353]/10 text-[#d61353]" },
  DEJA_PAYE: { libelle: "Déjà payé", classe: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" },
  NON_GENERE: { libelle: "Paiement non généré", classe: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300" },
};

/**
 * « Rapport du jour » : décompte à payer des conducteurs affectés le jour choisi, paiement prévu le
 * lendemain. Aperçu puis téléchargement du PDF à faire signer.
 */
export default function RapportJournalierModal({
  isOpen,
  onClose,
}: RapportJournalierModalProps) {
  const { apiClient, user } = useAuth();

  const [date, setDate] = useState(() => jourBenin());
  const [serviceId, setServiceId] = useState<string>("");
  const [services, setServices] = useState<ServiceOption[]>([]);

  const [previewData, setPreviewData] = useState<RapportJournalierData | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  // Charger la liste des services disponibles
  useEffect(() => {
    if (!isOpen) return;
    chargerToutesLesPages<any>(apiClient, "/api/services", "services")
      .then((tous) => {
        if (tous) setServices(tous);
      })
      .catch(() => {});
  }, [isOpen, apiClient]);

  // Charger les données de prévisualisation dès que la date ou le filtre de service change
  const fetchPreview = useCallback(async () => {
    if (!isOpen) return;
    setIsLoadingPreview(true);
    try {
      const params = new URLSearchParams({ date });
      if (serviceId) params.append("service_id", serviceId);

      const res = await apiClient(`/api/rapports/journalier-campagnes?${params.toString()}`);
      if (!res.ok) {
        throw new Error("Erreur de chargement des données");
      }
      const data: RapportJournalierData = await res.json();
      setPreviewData(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur");
    } finally {
      setIsLoadingPreview(false);
    }
  }, [isOpen, date, serviceId, apiClient]);

  useEffect(() => {
    fetchPreview();
  }, [fetchPreview]);

  if (!isOpen) return null;

  const responsable =
    [user?.prenom, user?.nom].filter(Boolean).join(" ").trim() || user?.email || "—";

  const lignes = previewData
    ? previewData.campagnes.flatMap((c) => c.prestataires_du_jour.map((p) => ({ p, c })))
    : [];

  const handleDownloadPDF = async () => {
    if (!previewData) return;
    setIsDownloading(true);
    try {
      // Chargé au clic : inutile tant qu'on ne télécharge pas
      const [{ pdf }, { default: RapportJournalierCampagnesPDF }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("@/components/reports/RapportJournalierCampagnesPDF"),
      ]);
      const blob = await pdf(
        <RapportJournalierCampagnesPDF data={previewData} responsable={responsable} />
      ).toBlob();

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `decompte-a-payer-${previewData.date}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast.success("Décompte téléchargé");
      onClose();
    } catch (err) {
      console.error("Erreur génération PDF:", err);
      toast.error(err instanceof Error ? err.message : "Erreur lors de la génération du PDF");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
              <FileText className="w-5 h-5 text-[#d61353]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Décompte à payer du jour</h2>
              <p className="text-xs text-gray-400">Conducteurs du jour, paiement prévu le lendemain</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-gray-400" />
                Jour du passage terrain
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-gray-400" />
                Filtrer par service
              </label>
              <select
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                className="w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
              >
                <option value="">Tous les services</option>
                {services.map((s) => (
                  <option key={s.id_service} value={s.id_service}>
                    {s.nom}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Aperçu du décompte */}
          <div className="border border-gray-100 dark:border-gray-700 rounded-xl p-4 bg-gray-50/50 dark:bg-gray-700/20 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-700 dark:text-gray-200 uppercase tracking-wider">
                Aperçu du décompte
              </span>
              {isLoadingPreview && (
                <span className="flex items-center gap-1 text-xs text-gray-400">
                  <Loader2 className="w-3 h-3 animate-spin" /> Actualisation...
                </span>
              )}
            </div>

            {previewData && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Paiement prévu : <b className="text-gray-700 dark:text-gray-200">{previewData.date_paiement_formatee}</b>
                {" • "}Responsable Régie : <b className="text-gray-700 dark:text-gray-200">{responsable}</b>
              </p>
            )}

            {previewData && (
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-100 dark:border-gray-700">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase">Conducteurs</p>
                  <p className="text-lg font-bold text-gray-900 dark:text-white">{previewData.totaux.nb_conducteurs}</p>
                </div>
                <div className="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-100 dark:border-gray-700">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase">À payer</p>
                  <p className="text-lg font-bold text-gray-900 dark:text-white">{previewData.totaux.nb_a_payer}</p>
                </div>
                <div className="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-100 dark:border-gray-700">
                  <p className="text-[10px] font-semibold text-[#d61353] uppercase">Total</p>
                  <p className="text-sm font-bold text-[#d61353] leading-7">{formatMoney(previewData.totaux.total_a_payer)}</p>
                </div>
              </div>
            )}

            {previewData && previewData.totaux.nb_non_generes > 0 && (
              <div className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />
                <span>
                  {previewData.totaux.nb_non_generes} conducteur{previewData.totaux.nb_non_generes > 1 ? "s n'ont" : " n'a"} pas
                  encore de paiement (vérification du matériel à faire) : non compté{previewData.totaux.nb_non_generes > 1 ? "s" : ""} dans
                  le total.
                </span>
              </div>
            )}

            {lignes.length > 0 && (
              <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                {lignes.map(({ p, c }, i) => (
                  <div
                    key={`${c.id_campagne}-${p.id_prestataire}`}
                    className="flex items-center justify-between gap-2 text-xs py-1.5 px-2 rounded bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-gray-800 dark:text-gray-200 truncate">
                        {String(i + 1).padStart(2, "0")}. {p.nom?.toUpperCase()} {p.prenom}
                      </p>
                      <p className="text-[11px] text-gray-400 truncate">{c.nom_campagne}</p>
                    </div>
                    <div className="flex flex-col items-end shrink-0 gap-0.5">
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${STATUTS[p.statut_decompte].classe}`}>
                        {STATUTS[p.statut_decompte].libelle}
                      </span>
                      {p.statut_decompte === "A_PAYER" && (
                        <span className="font-semibold text-gray-800 dark:text-gray-200">{formatMoney(p.montant_a_payer)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {previewData && previewData.totaux.total_a_payer > 0 && (
              <p className="text-[11px] text-gray-500 dark:text-gray-400 italic">
                Arrêté à {formatMoney(previewData.totaux.total_a_payer)} ({montantEnLettres(previewData.totaux.total_a_payer)}).
              </p>
            )}

            {previewData && lignes.length === 0 && !isLoadingPreview && (
              <p className="text-xs text-amber-600 dark:text-amber-400 py-2 text-center">
                Aucun conducteur affecté ce jour-là.
              </p>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
          <button
            type="button"
            onClick={onClose}
            disabled={isDownloading}
            className="px-4 h-9 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:h-11 max-sm:flex-1"
          >
            Fermer
          </button>

          <button
            type="button"
            onClick={handleDownloadPDF}
            disabled={isDownloading || isLoadingPreview || lignes.length === 0}
            className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1"
          >
            {isDownloading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Génération du PDF...
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Télécharger le décompte (PDF)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
