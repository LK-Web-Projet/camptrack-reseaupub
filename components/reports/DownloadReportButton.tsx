"use client";

import { useState } from "react";
import { pdf } from "@react-pdf/renderer";
import { FileDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import CampaignReport from "@/components/reports/CampaignReport";
import type { ReportData } from "@/components/reports/CampaignReport";
import ReportCustomizationModal, { type ReportCustomization } from "@/components/reports/ReportCustomizationModal";
import { prechargerImagesCampagneRapport } from "@/lib/pdf-image-loader";

interface DownloadReportButtonProps {
    campagneId: string;
    campagneName: string;
    /** Fonction apiClient du contexte Auth pour les appels authentifiés */
    apiClient: (url: string, options?: RequestInit) => Promise<Response>;
}

export default function DownloadReportButton({
    campagneId,
    campagneName,
    apiClient,
}: DownloadReportButtonProps) {
    const [isGenerating, setIsGenerating] = useState(false);
    const [showCustomization, setShowCustomization] = useState(false);

    const handleDownload = async (customization: ReportCustomization) => {
        setShowCustomization(false);
        setIsGenerating(true);
        try {
            // 1. Récupérer les données agrégées depuis l'API
            const res = await apiClient(`/api/rapports/campagne/${campagneId}?t=${Date.now()}`);
            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                throw new Error(body.error || `Erreur ${res.status} lors de la récupération des données du rapport`);
            }
            const raw: ReportData & { service?: { nom?: string } } = (await res.json()).reportData;
            const reportData: ReportData = {
                ...raw,
                serviceNom: raw.serviceNom || raw.service?.nom || "",
                // Rapport en tableau (services sans véhicule) : pas de page photo, inutile de télécharger les photos
                visualEvidence: raw.necessiteVehicule === false ? [] : raw.visualEvidence,
            };

            // 2. Pré-charger toutes les images via le proxy serveur (résout CORS + images noires)
            const reportDataAvecImages = await prechargerImagesCampagneRapport(reportData);

            // 3. Générer le PDF côté client avec React-PDF, avec les personnalisations choisies
            const blob = await pdf(
                <CampaignReport
                    data={reportDataAvecImages}
                    coverImageOverride={customization.coverImageDataUrl}
                    accentColor={customization.accentColor}
                />
            ).toBlob();

            // 4. Déclencher le téléchargement
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `rapport-${campagneName.replace(/\s+/g, "_").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error("Erreur génération rapport :", err);
            alert(err instanceof Error ? err.message : "Une erreur est survenue lors de la génération du rapport.");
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
                className="flex items-center gap-2 border-[#d61353] text-[#d61353] hover:bg-[#d61353]/10 hover:text-[#d61353]"
                id="download-report-btn"
            >
                {isGenerating ? (
                    <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Génération…
                    </>
                ) : (
                    <>
                        <FileDown className="w-4 h-4" />
                        Rapport client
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