"use client";

import { useState, useEffect, useCallback } from "react";
import { X, Calendar, FileText, Download, Loader2, CheckCircle2, Megaphone, DollarSign, Layers } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { jourBenin } from "@/lib/utils/dateHeureBenin";
import { toast } from "react-toastify";
import { pdf } from "@react-pdf/renderer";
import RapportJournalierCampagnesPDF from "@/components/reports/RapportJournalierCampagnesPDF";
import type { RapportJournalierData } from "@/app/api/rapports/journalier-campagnes/route";
import { prechargerImagesRapportJournalier } from "@/lib/pdf-image-loader";
import ReportCustomizationModal, { type ReportCustomization } from "@/components/reports/ReportCustomizationModal";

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

export default function RapportJournalierModal({
  isOpen,
  onClose,
}: RapportJournalierModalProps) {
  const { apiClient } = useAuth();

  const [date, setDate] = useState(() => jourBenin());
  const [serviceId, setServiceId] = useState<string>("");
  const [services, setServices] = useState<ServiceOption[]>([]);

  const [previewData, setPreviewData] = useState<RapportJournalierData | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showCustomization, setShowCustomization] = useState(false);

  // Charger la liste des services disponibles
  useEffect(() => {
    if (!isOpen) return;
    apiClient("/api/services?limit=100")
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (d?.services) {
          setServices(d.services);
        }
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

  const handleDownloadPDF = async (customization: ReportCustomization) => {
    setShowCustomization(false);
    if (!previewData) return;
    setIsDownloading(true);
    try {
      toast.info("Préparation des données et des images...");

      // 1. Pré-charger les images via le proxy
      const dataAvecImages = await prechargerImagesRapportJournalier(previewData);

      // 2. Générer le document PDF
      const doc = (
        <RapportJournalierCampagnesPDF
          data={dataAvecImages}
          coverImageOverride={customization.coverImageDataUrl}
          accentColor={customization.accentColor}
        />
      );
      const blob = await pdf(doc).toBlob();

      // 3. Déclencher le téléchargement
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rapport-journalier-${previewData.date}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast.success("Rapport journalier téléchargé avec succès !");
      onClose();
    } catch (err) {
      console.error("Erreur génération PDF:", err);
      toast.error(err instanceof Error ? err.message : "Erreur lors de la génération du PDF");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <>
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
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Rapport d&apos;activité de la journée</h2>
              <p className="text-xs text-gray-400">Rapport consolidé sur l&apos;ensemble des campagnes en cours</p>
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
          {/* Options de filtrage */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-gray-400" />
                Date du rapport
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
                <option value="">Tous les services (Tricycle, etc.)</option>
                {services.map((s) => (
                  <option key={s.id_service} value={s.id_service}>
                    {s.nom}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Aperçu des chiffres de la journée */}
          <div className="border border-gray-100 dark:border-gray-700 rounded-xl p-4 bg-gray-50/50 dark:bg-gray-700/20 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-700 dark:text-gray-200 uppercase tracking-wider">
                Aperçu de la journée sélectionnée
              </span>
              {isLoadingPreview && (
                <span className="flex items-center gap-1 text-xs text-gray-400">
                  <Loader2 className="w-3 h-3 animate-spin" /> Actualisation...
                </span>
              )}
            </div>

            {previewData ? (
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-100 dark:border-gray-700">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase">Campagnes</p>
                  <p className="text-lg font-bold text-gray-900 dark:text-white">
                    {previewData.totaux.nb_campagnes}
                  </p>
                </div>
                <div className="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-100 dark:border-gray-700">
                  <p className="text-[10px] font-semibold text-[#d61353] uppercase">Affichages ce jour</p>
                  <p className="text-lg font-bold text-[#d61353]">
                    +{previewData.totaux.total_fait_jour}
                  </p>
                </div>
                <div className="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-100 dark:border-gray-700">
                  <p className="text-[10px] font-semibold text-emerald-600 uppercase">Reste à faire</p>
                  <p className="text-lg font-bold text-gray-900 dark:text-white">
                    {previewData.totaux.total_reste}
                  </p>
                </div>
              </div>
            ) : null}

            {previewData && previewData.campagnes.length > 0 && (
              <div className="space-y-1.5 pt-2">
                <p className="text-[11px] font-medium text-gray-500">Campagnes incluses dans le rapport :</p>
                <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                  {previewData.campagnes.map((c) => (
                    <div
                      key={c.id_campagne}
                      className="flex items-center justify-between text-xs py-1 px-2 rounded bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700"
                    >
                      <span className="font-medium text-gray-800 dark:text-gray-200 truncate max-w-[220px]">
                        {c.nom_campagne}
                      </span>
                      <span className="text-gray-500 text-[11px]">
                        Fait aujourd&apos;hui: <b className="text-[#d61353]">+{c.fait_jour}</b> • Reste: {c.reste_a_faire}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {previewData && previewData.campagnes.length === 0 && !isLoadingPreview && (
              <p className="text-xs text-amber-600 dark:text-amber-400 py-2 text-center">
                Aucune campagne active ou pose trouvée pour cette date.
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
            onClick={() => setShowCustomization(true)}
            disabled={isDownloading || !previewData || previewData.campagnes.length === 0}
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
                Télécharger le rapport (PDF)
              </>
            )}
          </button>
        </div>
      </div>
    </div>

    {showCustomization && (
      <ReportCustomizationModal
        onCancel={() => setShowCustomization(false)}
        onConfirm={handleDownloadPDF}
      />
    )}
    </>
  );
}
