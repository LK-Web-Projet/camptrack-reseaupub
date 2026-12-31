"use client";

import { useState } from "react";
import { toast } from "react-toastify";
import { FileDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ReportData } from "@/components/reports/CampaignReport";
import type { FicheSuiviData } from "@/components/reports/FicheSuiviTerrain";
import type { FicheSaisie } from "@/lib/fiche-suivi";
import ReportCustomizationModal, { type ReportCustomization } from "@/components/reports/ReportCustomizationModal";
import { prechargerImagesCampagneRapport, chargerUrlsEnBase64 } from "@/lib/pdf-image-loader";

interface DownloadReportButtonProps {
    campagneId: string;
    campagneName: string;
    /** Fonction apiClient du contexte Auth pour les appels authentifiés */
    apiClient: (url: string, options?: RequestInit) => Promise<Response>;
    /**
     * Rapport global : campagne d'origine + tous ses renouvellements (services sans véhicule).
     * `campagneId` doit alors être la campagne d'origine.
     */
    global?: boolean;
}

type FicheEnregistree = FicheSaisie & { updated_at?: string | null; utilisateur?: { nom?: string | null; prenom?: string | null } | null };
type DonneesBrutes = ReportData & { service?: { nom?: string } };

/** Valeurs du formulaire : la saisie enregistrée, sinon ce que la plateforme a calculé. */
function saisieInitiale(fiche: FicheSuiviData): FicheSaisie {
    const s = (fiche.saisie ?? {}) as FicheSaisie;
    const auto = (v: string[]) => (v.length ? v.join(", ") : null);
    return {
        ...s,
        heure_debut: s.heure_debut ?? fiche.heureDebut,
        heure_fin: s.heure_fin ?? fiche.heureFin,
        materiel: s.materiel ?? auto(fiche.materiel),
        etat_apres: s.etat_apres ?? auto(fiche.etatApres),
        itineraire: s.itineraire ?? (fiche.itineraires.length ? fiche.itineraires.join(" | ") : null),
    };
}

function infoEnregistrement(fiche: FicheEnregistree | null | undefined) {
    if (!fiche?.updated_at) return null;
    const qui = [fiche.utilisateur?.prenom, fiche.utilisateur?.nom].filter(Boolean).join(" ");
    return `Dernière modification le ${new Date(fiche.updated_at).toLocaleDateString("fr-FR")}${qui ? ` par ${qui}` : ""}.`;
}

export default function DownloadReportButton({
    campagneId,
    campagneName,
    apiClient,
    global = false,
}: DownloadReportButtonProps) {
    const urlDonnees = global ? `/api/rapports/campagne/${campagneId}/global` : `/api/rapports/campagne/${campagneId}`;
    // Fiche globale enregistrée à part : elle ne remplace pas celle de la campagne d'origine seule
    const urlFiche = global ? `/api/campagnes/${campagneId}/fiche-suivi-globale` : `/api/campagnes/${campagneId}/fiche-suivi`;
    const [isGenerating, setIsGenerating] = useState(false);
    const [preparation, setPreparation] = useState(false);
    const [enregistrement, setEnregistrement] = useState(false);
    const [donnees, setDonnees] = useState<DonneesBrutes | null>(null);

    // 1. Données du rapport d'abord : elles disent si la fiche de suivi (sans véhicule) est à remplir
    const ouvrir = async () => {
        setPreparation(true);
        try {
            const res = await apiClient(`${urlDonnees}?t=${Date.now()}`);
            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                throw new Error(body.error || `Erreur ${res.status} lors de la récupération des données du rapport`);
            }
            setDonnees((await res.json()).reportData);
        } catch (err) {
            console.error("Erreur préparation rapport :", err);
            toast.error(err instanceof Error ? err.message : "Une erreur est survenue lors de la préparation du rapport.");
        } finally {
            setPreparation(false);
        }
    };

    const handleDownload = async (customization: ReportCustomization) => {
        if (!donnees) return;
        let raw = donnees;

        // 2. Enregistrer la fiche de suivi sur la campagne avant de générer
        if (customization.ficheSaisie && raw.fiche) {
            setEnregistrement(true);
            try {
                const res = await apiClient(urlFiche, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(customization.ficheSaisie),
                });
                const body = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(body.error || `Erreur ${res.status} lors de l'enregistrement de la fiche`);
                raw = { ...raw, fiche: { ...raw.fiche, saisie: body.fiche } };
            } catch (err) {
                console.error("Erreur enregistrement fiche de suivi :", err);
                toast.error(err instanceof Error ? err.message : "La fiche de suivi n'a pas pu être enregistrée.");
                return; // le formulaire reste ouvert, rien n'est perdu
            } finally {
                setEnregistrement(false);
            }
        }

        setDonnees(null);
        setIsGenerating(true);
        try {
            const reportData: ReportData = {
                ...raw,
                serviceNom: raw.serviceNom || raw.service?.nom || "",
                // Rapport en tableau (services sans véhicule) : pas de page photo, inutile de télécharger les photos
                visualEvidence: raw.necessiteVehicule === false ? [] : raw.visualEvidence,
            };

            // 3. Pré-charger toutes les images via le proxy serveur (résout CORS + images noires)
            let reportDataAvecImages = await prechargerImagesCampagneRapport(reportData);
            // Sans véhicule : les photos sont sur les cartes des prestataires (pas dans visualEvidence)
            // (rapport global : aussi les cartes de chaque période ; une même URL n'est chargée qu'une fois)
            if (reportData.necessiteVehicule === false) {
                const toutes = [
                    ...reportData.prestataires,
                    ...(reportData.periodes ?? []).flatMap((periode) => periode.prestataires),
                ];
                const photos = await chargerUrlsEnBase64([
                    ...new Set(toutes.map((p) => p.photo).filter((u): u is string => !!u && !u.startsWith("data:"))),
                ]);
                const avecPhoto = <T extends { photo?: string | null }>(p: T): T => ({
                    ...p,
                    photo: p.photo ? (photos.get(p.photo) ?? p.photo) : p.photo,
                });
                reportDataAvecImages = {
                    ...reportDataAvecImages,
                    prestataires: reportDataAvecImages.prestataires.map(avecPhoto),
                    periodes: reportDataAvecImages.periodes?.map((periode) => ({
                        ...periode,
                        prestataires: periode.prestataires.map(avecPhoto),
                    })),
                };
            }

            // 4. Générer le PDF côté client avec React-PDF, avec les personnalisations choisies.
            // Chargé ici et non en tête de fichier : plusieurs Mo, inutiles tant qu'on ne télécharge pas
            const [{ pdf }, { default: CampaignReport }] = await Promise.all([
                import("@react-pdf/renderer"),
                import("@/components/reports/CampaignReport"),
            ]);
            const blob = await pdf(
                <CampaignReport
                    data={reportDataAvecImages}
                    coverImageOverride={customization.coverImageDataUrl}
                    accentColor={customization.accentColor}
                />
            ).toBlob();

            // 5. Déclencher le téléchargement
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `rapport-${global ? "global-" : ""}${campagneName.replace(/\s+/g, "_").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error("Erreur génération rapport :", err);
            toast.error(err instanceof Error ? err.message : "Une erreur est survenue lors de la génération du rapport.");
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <>
            <Button
                onClick={ouvrir}
                disabled={isGenerating || preparation}
                variant="outline"
                className="flex items-center gap-2 border-[#d61353] text-[#d61353] hover:bg-[#d61353]/10 hover:text-[#d61353]"
                id={global ? "download-global-report-btn" : "download-report-btn"}
                title={global ? "Un seul rapport pour la campagne initiale et tous ses renouvellements" : undefined}
            >
                {isGenerating || preparation ? (
                    <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {preparation ? "Préparation…" : "Génération…"}
                    </>
                ) : (
                    <>
                        <FileDown className="w-4 h-4" />
                        {global ? "Rapport global" : "Rapport client"}
                    </>
                )}
            </Button>
            {donnees && (
                <ReportCustomizationModal
                    ficheSuivi={
                        donnees.necessiteVehicule === false && donnees.fiche
                            ? { initiale: saisieInitiale(donnees.fiche), info: infoEnregistrement(donnees.fiche.saisie as FicheEnregistree) }
                            : undefined
                    }
                    enCours={enregistrement}
                    onCancel={() => setDonnees(null)}
                    onConfirm={handleDownload}
                />
            )}
        </>
    );
}