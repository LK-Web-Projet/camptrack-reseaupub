"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import ReportCustomizationModal, { type ReportCustomization } from "@/components/reports/ReportCustomizationModal";
import { prechargerImagesPrestataireHistorique } from "@/lib/pdf-image-loader";
import { toast } from "react-toastify";
import { cn } from "@/lib/utils";

interface DownloadHistoryButtonProps {
  prestataireId: string;
  prestataireNom: string;
  prestatairePrenom: string;
  apiClient: (url: string, options?: RequestInit) => Promise<Response>;
  className?: string;
}

export default function DownloadHistoryButton({
  prestataireId,
  prestataireNom,
  prestatairePrenom,
  apiClient,
  className,
}: DownloadHistoryButtonProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [showCustomization, setShowCustomization] = useState(false);

  const handleDownload = async (customization: ReportCustomization) => {
    setShowCustomization(false);
    setIsGenerating(true);
    try {
      // 1. Récupérer l'historique complet depuis notre nouvel endpoint API
      const res = await apiClient(`/api/prestataires/${prestataireId}/history?t=${Date.now()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Erreur ${res.status} lors du chargement de l'historique`);
      }
      
      const { prestataire } = await res.json();
      if (!prestataire) {
        throw new Error("Aucune donnée de prestataire retournée");
      }

      // 2. Convertir toutes les images distantes en Base64 via le proxy pour éviter CORS / images vides
      const prestataireAvecImages = await prechargerImagesPrestataireHistorique(prestataire);

      // 3. Générer le PDF en mémoire (Blob) côté client avec React-PDF.
      // Chargé ici et non en tête de fichier : plusieurs Mo, inutiles tant qu'on ne télécharge pas
      const [{ pdf }, { default: ProviderHistoryReport }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("@/components/prestataires/ProviderHistoryReport"),
      ]);
      const blob = await pdf(
        <ProviderHistoryReport
          data={prestataireAvecImages}
          coverImageOverride={customization.coverImageDataUrl}
          accentColor={customization.accentColor}
        />
      ).toBlob();

      // 4. Déclencher le téléchargement du fichier PDF
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const formattedName = `${prestataireNom}_${prestatairePrenom}`.replace(/\s+/g, "_").toLowerCase();
      a.download = `historique-${formattedName}-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      toast.success("Historique PDF téléchargé avec succès");
    } catch (err) {
      console.error("Erreur de génération d'historique :", err);
      toast.error(err instanceof Error ? err.message : "Une erreur est survenue lors de l'export PDF");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <>
    <Button
      onClick={() => setShowCustomization(true)}
      disabled={isGenerating}
      variant="outline"
      className={cn("flex items-center justify-center gap-2 border-[#d61353] text-[#d61353] hover:bg-[#d61353]/10 hover:text-[#d61353]", className)}
      id="download-history-btn"
    >
      {isGenerating ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" />
          Génération...
        </>
      ) : (
        <>
          <FileDown className="w-4 h-4" />
          Exporter l&apos;historique (PDF)
        </>
      )}
    </Button>
    {showCustomization && (
      <ReportCustomizationModal
        onCancel={() => setShowCustomization(false)}
        onConfirm={handleDownload}
      />
    )}
    </>
  );
}
