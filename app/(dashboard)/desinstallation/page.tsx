"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { CheckCircle, AlertCircle, Calendar, Archive, Users, DollarSign, Search, X, ChevronDown, ChevronUp, Download, Layers } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import ManualCampaignModal from "@/components/desinstallation/ManualCampaignModal";
import EndAssignmentModal from "@/components/campagnes/EndAssignmentModal";
import EndAssignmentSerieModal, { type CampagneSerieEnAttente } from "@/components/desinstallation/EndAssignmentSerieModal";

interface Prestataire {
    id_prestataire: string;
    nom: string;
    prenom: string;
    contact: string;
}

interface Paiement {
    type: "INSTALLATION" | "DESINSTALLATION" | "AUTRE";
    statut_paiement: boolean;
}

interface Affectation {
    id_campagne: string;
    id_prestataire: string;
    date_desinstallation: string | null;
    prestataire: Prestataire;
    paiement: Paiement[];
}

interface Campagne {
    id_campagne: string;
    nom_campagne: string;
    date_fin: string;
    status: string;
    client: {
        nom: string | null;
        entreprise: string;
    };
    affectations: Affectation[];
    // Série : campagne d'origine + renouvellements (calculé par l'API, lib/business/seriesCampagnes)
    serie: {
        id_origine: string;
        nom_origine: string;
        rang: number; // 0 = campagne d'origine
    };
}

interface Serie {
    id_origine: string;
    nom_origine: string;
    client: Campagne["client"];
    campagnes: Campagne[]; // triées par rang
}

/** Regroupe les campagnes par série, dans l'ordre d'apparition (date de fin la plus récente d'abord). */
function regrouperParSerie(campagnes: Campagne[]): Serie[] {
    const series = new Map<string, Serie>();
    for (const c of campagnes) {
        const id = c.serie?.id_origine ?? c.id_campagne;
        if (!series.has(id)) {
            series.set(id, { id_origine: id, nom_origine: c.serie?.nom_origine ?? c.nom_campagne, client: c.client, campagnes: [] });
        }
        series.get(id)!.campagnes.push(c);
    }
    for (const s of series.values()) s.campagnes.sort((a, b) => (a.serie?.rang ?? 0) - (b.serie?.rang ?? 0));
    return [...series.values()];
}

// Pas de numéro calculé : le nom de la campagne porte déjà le sien (ex. « (Renouvellement 2) »), qui
// peut différer du rang si un renouvellement a été supprimé ou annulé.
const libelleRang = (rang: number) => (rang === 0 ? "Campagne d'origine" : "Renouvellement");

export default function DesinstallationPage() {
    const { apiClient, hasPermission } = useAuth();
    const peutCreerCampagne = hasPermission("campagnes.ecriture");
    const [campagnes, setCampagnes] = useState<Campagne[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [serieChoisie, setSerieChoisie] = useState(""); // "" = toutes les séries
    const [isManualModalOpen, setIsManualModalOpen] = useState(false);
    const [isEndAssignmentModalOpen, setIsEndAssignmentModalOpen] = useState(false);
    const [selectedPrestataireForEndAssignment, setSelectedPrestataireForEndAssignment] = useState<{
        id_campagne: string;
        id_prestataire: string;
        nom: string;
        prenom: string;
    } | null>(null);
    const [expandedCampaigns, setExpandedCampaigns] = useState<Set<string>>(new Set());
    // Fin de mission sur toute la série (origine + renouvellements) en une fois
    const [finSerie, setFinSerie] = useState<{
        id_prestataire: string;
        nom: string;
        campagnes: CampagneSerieEnAttente[];
    } | null>(null);
    const [exportingId, setExportingId] = useState<string | null>(null);

    // id = id_origine de la série
    const toggleCampaign = (id: string) => {
        setExpandedCampaigns((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    // Filtrage par nom/prénom du prestataire
    const filteredCampagnes = campagnes
        .map((campagne) => ({
            ...campagne,
            affectations: campagne.affectations.filter((aff) => {
                const fullName = `${aff.prestataire.nom} ${aff.prestataire.prenom}`.toLowerCase();
                return fullName.includes(searchQuery.toLowerCase().trim());
            }),
        }))
        .filter((campagne) => searchQuery.trim() === "" || campagne.affectations.length > 0)
        .filter((campagne) => !serieChoisie || (campagne.serie?.id_origine ?? campagne.id_campagne) === serieChoisie);

    // Menu « Campagne » : toutes les séries présentes, par ordre alphabétique
    const optionsSeries = regrouperParSerie(campagnes)
        .map((s) => ({ id: s.id_origine, nom: s.nom_origine, nb: s.campagnes.length }))
        .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    const seriesAffichees = regrouperParSerie(filteredCampagnes);

    // Campagnes d'une série où le prestataire est encore à désinstaller (sans tenir compte de la
    // recherche), de la plus ancienne à la plus récente.
    const enAttenteSurLaSerie = (id_origine: string, id_prestataire: string): CampagneSerieEnAttente[] =>
        campagnes
            .filter((c) => (c.serie?.id_origine ?? c.id_campagne) === id_origine && c.status !== "ANNULEE")
            .filter((c) => c.affectations.some((a) => a.id_prestataire === id_prestataire && !a.date_desinstallation))
            .sort((a, b) => new Date(a.date_fin).getTime() - new Date(b.date_fin).getTime())
            .map((c) => ({ id_campagne: c.id_campagne, nom_campagne: c.nom_campagne, date_fin: c.date_fin }));

    const fetchCampagnes = async () => {
        try {
            const res = await apiClient("/api/campagnes/finished");
            if (res.ok) {
                const data = await res.json();
                setCampagnes(data.campagnes || []);
            }
        } catch (error) {
            console.error("Erreur fetch campagnes:", error);
            toast.error("Impossible de charger les campagnes terminées");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCampagnes();
    }, []);

    const openEndAssignmentModal = (id_campagne: string, id_prestataire: string, nom: string, prenom: string) => {
        setSelectedPrestataireForEndAssignment({ id_campagne, id_prestataire, nom, prenom });
        setIsEndAssignmentModalOpen(true);
    };

    // Exporte en Excel les prestataires en attente de désinstallation.
    // Sans id_campagne : toutes les campagnes (filtrées par la recherche en cours).
    // Avec id_campagne : uniquement cette campagne.
    const handleExport = async (id_campagne?: string) => {
        const key = id_campagne ?? "all";
        setExportingId(key);
        try {
            const params = new URLSearchParams();
            if (searchQuery.trim()) params.append("search", searchQuery.trim());
            if (id_campagne) params.append("id_campagne", id_campagne);

            const res = await apiClient(`/api/campagnes/desinstallation/export?${params.toString()}`);
            if (!res.ok) {
                if (res.status === 404) {
                    toast.info("Aucun prestataire en attente de désinstallation pour ces critères");
                    return;
                }
                throw new Error("Erreur lors de l'export");
            }

            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            const today = new Date().toISOString().slice(0, 10);
            a.href = url;
            a.download = `desinstallation_en_attente_${today}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            toast.success("Export téléchargé avec succès !");
        } catch (error) {
            console.error("Erreur export désinstallation:", error);
            toast.error("Impossible de générer l'export");
        } finally {
            setExportingId(null);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center py-24 gap-3">
                <div className="w-10 h-10 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
                <p className="text-sm text-gray-400">Chargement.....</p>
            </div>
        );
    }

    const totalPrestataires = filteredCampagnes.reduce((acc, c) => acc + c.affectations.length, 0);
    const totalDone = filteredCampagnes.reduce((acc, c) => acc + c.affectations.filter(a => !!a.date_desinstallation).length, 0);

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5">

            {/* En-tête */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
                            <Archive className="w-5 h-5 text-[#d61353]" />
                        </div>
                        <div>
                            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Désinstallations</h1>
                            <p className="text-xs text-gray-400 dark:text-gray-500">
                                Retrait des panneaux pour les campagnes terminées
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => handleExport()}
                            disabled={exportingId === "all"}
                            className="flex items-center gap-2 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 px-4 h-9 rounded-lg transition text-sm font-medium whitespace-nowrap disabled:opacity-50"
                        >
                            <Download className="w-4 h-4" />
                            <span>{exportingId === "all" ? "Export..." : "Exporter (.xlsx)"}</span>
                        </button>
                        {peutCreerCampagne && (
                            <button
                                onClick={() => setIsManualModalOpen(true)}
                                className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap"
                            >
                                <span>+ Campagne manuelle</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Stats + Recherche */}
                <div className="mt-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    {/* Mini stats */}
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-emerald-500" />
                            <span className="text-xs text-gray-500 dark:text-gray-400">
                                <span className="font-semibold text-gray-800 dark:text-white">{totalDone}</span> / {totalPrestataires} désinstallés
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-amber-400" />
                            <span className="text-xs text-gray-500 dark:text-gray-400">
                                <span className="font-semibold text-amber-600">{totalPrestataires - totalDone}</span> en attente
                            </span>
                        </div>
                    </div>

                    {/* Recherche */}
                    <div className="relative flex-1 sm:max-w-sm">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Rechercher un prestataire..."
                            className="w-full pl-9 pr-8 h-9 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
                        />
                        {searchQuery && (
                            <button onClick={() => setSearchQuery("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition">
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Choix d'une série (campagne d'origine + renouvellements) */}
                    <select
                        value={serieChoisie}
                        onChange={(e) => {
                            setSerieChoisie(e.target.value);
                            // La série choisie s'ouvre directement
                            if (e.target.value) setExpandedCampaigns((prev) => new Set(prev).add(e.target.value));
                        }}
                        aria-label="Filtrer par campagne"
                        className="w-full sm:w-72 px-3 h-9 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
                    >
                        <option value="">Toutes les campagnes</option>
                        {optionsSeries.map((o) => (
                            <option key={o.id} value={o.id}>
                                {o.nom}{o.nb > 1 ? ` (+ ${o.nb - 1} renouvellement${o.nb > 2 ? "s" : ""})` : ""}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Contenu */}
            {campagnes.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
                    <div className="w-16 h-16 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                        <Archive className="w-8 h-8 text-gray-300 dark:text-gray-500" />
                    </div>
                    <div className="text-center">
                        <h3 className="text-base font-semibold text-gray-700 dark:text-gray-200">Aucune campagne terminée</h3>
                        <p className="text-sm text-gray-400 mt-1">Toutes les campagnes sont en cours ou déjà traitées.</p>
                    </div>
                </div>
            ) : filteredCampagnes.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
                    <div className="w-16 h-16 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                        <Search className="w-8 h-8 text-gray-300 dark:text-gray-500" />
                    </div>
                    <div className="text-center">
                        <h3 className="text-base font-semibold text-gray-700 dark:text-gray-200">Aucun résultat</h3>
                        <p className="text-sm text-gray-400 mt-1">
                            {searchQuery.trim() ? <>Aucun prestataire pour &laquo; {searchQuery} &raquo;</> : "Aucune campagne pour ce choix"}
                        </p>
                        <button onClick={() => { setSearchQuery(""); setSerieChoisie(""); }} className="mt-3 text-sm text-[#d61353] hover:underline">Effacer les filtres</button>
                    </div>
                </div>
            ) : (
                <div className="space-y-3">
                    {seriesAffichees.map((serie) => {
                        const isExpanded = expandedCampaigns.has(serie.id_origine);
                        const toutes = serie.campagnes.flatMap((c) => c.affectations);
                        const done = toutes.filter(a => !!a.date_desinstallation).length;
                        const total = toutes.length;
                        const allDone = done === total;
                        const plusieurs = serie.campagnes.length > 1;
                        const derniere = serie.campagnes[serie.campagnes.length - 1];

                        return (
                            <div key={serie.id_origine} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
                                {/* En-tête de la série */}
                                <div
                                    role="button"
                                    tabIndex={0}
                                    className="w-full flex items-center justify-between gap-4 p-4 hover:bg-gray-50 dark:hover:bg-gray-700/30 transition text-left cursor-pointer"
                                    onClick={() => toggleCampaign(serie.id_origine)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" || e.key === " ") toggleCampaign(serie.id_origine);
                                    }}
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className={`w-2 h-8 rounded-full shrink-0 ${allDone ? "bg-emerald-500" : "bg-amber-400"}`} />
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{serie.nom_origine}</p>
                                                {plusieurs && (
                                                    <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#d61353]/10 text-[#d61353]">
                                                        {serie.campagnes.length} campagnes
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2 mt-0.5 text-xs text-gray-400">
                                                <span>{serie.client.nom || serie.client.entreprise}</span>
                                                <span>·</span>
                                                <Calendar className="w-3 h-3" />
                                                <span>{new Date(derniere.date_fin).toLocaleDateString("fr-FR")}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3 shrink-0">
                                        <div className="flex flex-col items-end gap-0.5">
                                            <span className={`text-xs font-semibold ${allDone ? "text-emerald-600" : "text-amber-600"}`}>
                                                {done}/{total}
                                            </span>
                                            <div className="w-16 h-1.5 bg-gray-100 dark:bg-gray-600 rounded-full overflow-hidden">
                                                <div className={`h-full rounded-full ${allDone ? "bg-emerald-500" : "bg-amber-400"}`} style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }} />
                                            </div>
                                        </div>
                                        {isExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                                    </div>
                                </div>

                                {/* Campagnes de la série : origine puis renouvellements */}
                                {isExpanded && serie.campagnes.map((campagne) => {
                                    const doneC = campagne.affectations.filter(a => !!a.date_desinstallation).length;
                                    const totalC = campagne.affectations.length;
                                    return (
                                        <div key={campagne.id_campagne} className="border-t border-gray-100 dark:border-gray-700">
                                            <div className="flex items-center justify-between gap-3 px-5 py-2 bg-gray-50/80 dark:bg-gray-700/30">
                                                <div className="min-w-0 text-xs">
                                                    <span className="font-semibold text-gray-700 dark:text-gray-200">{libelleRang(campagne.serie?.rang ?? 0)}</span>
                                                    <span className="text-gray-500 dark:text-gray-400"> · {campagne.nom_campagne}</span>
                                                    <span className="text-gray-400"> · fin le {new Date(campagne.date_fin).toLocaleDateString("fr-FR")}</span>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className={`text-xs font-semibold ${doneC === totalC ? "text-emerald-600" : "text-amber-600"}`}>{doneC}/{totalC}</span>
                                                    {doneC !== totalC && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleExport(campagne.id_campagne)}
                                                            disabled={exportingId === campagne.id_campagne}
                                                            title="Exporter les prestataires en attente de cette campagne"
                                                            className="p-1.5 rounded-lg text-gray-400 hover:text-[#d61353] hover:bg-[#d61353]/10 transition disabled:opacity-50"
                                                        >
                                                            <Download className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="divide-y divide-gray-50 dark:divide-gray-700/50">
                                                {campagne.affectations.map((aff) => {
                                                    const isDone = !!aff.date_desinstallation;
                                                    return (
                                                        <div key={aff.id_prestataire} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-5 py-3.5 hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition">
                                                            <div className="flex items-center gap-3">
                                                                <div className={`w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold shrink-0 ${isDone ? "bg-emerald-500" : "bg-gray-300 dark:bg-gray-600"}`}>
                                                                    {aff.prestataire.nom[0]?.toUpperCase()}
                                                                </div>
                                                                <div>
                                                                    <p className="text-sm font-medium text-gray-900 dark:text-white">
                                                                        {aff.prestataire.nom} {aff.prestataire.prenom}
                                                                    </p>
                                                                    <p className="text-xs text-gray-400">{aff.prestataire.contact}</p>
                                                                </div>
                                                            </div>

                                                            <div className="flex items-center gap-3 ml-12 sm:ml-0">
                                                                {isDone ? (
                                                                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/40">
                                                                        <CheckCircle className="w-3.5 h-3.5" />
                                                                        Désinstallé le {new Date(aff.date_desinstallation!).toLocaleDateString("fr-FR")}
                                                                    </span>
                                                                ) : (
                                                                    <>
                                                                        <button
                                                                            onClick={() => openEndAssignmentModal(campagne.id_campagne, aff.id_prestataire, aff.prestataire.nom, aff.prestataire.prenom)}
                                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#d61353] text-[#d61353] hover:bg-[#d61353] hover:text-white transition"
                                                                        >
                                                                            <CheckCircle className="w-3.5 h-3.5" />
                                                                            Fin de mission
                                                                        </button>
                                                                        {(() => {
                                                                            const enAttente = plusieurs ? enAttenteSurLaSerie(serie.id_origine, aff.id_prestataire) : [];
                                                                            if (enAttente.length < 2) return null;
                                                                            return (
                                                                                <button
                                                                                    onClick={() => setFinSerie({ id_prestataire: aff.id_prestataire, nom: `${aff.prestataire.nom} ${aff.prestataire.prenom}`, campagnes: enAttente })}
                                                                                    title="Fin de mission sur toutes les campagnes de la série où ce prestataire est en attente"
                                                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#d61353] text-white hover:bg-[#b01044] transition"
                                                                                >
                                                                                    <Layers className="w-3.5 h-3.5" />
                                                                                    Toute la série ({enAttente.length})
                                                                                </button>
                                                                            );
                                                                        })()}
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        );
                    })}
                </div>
            )}

            {selectedPrestataireForEndAssignment && (
                <EndAssignmentModal
                    isOpen={isEndAssignmentModalOpen}
                    onClose={() => { setIsEndAssignmentModalOpen(false); setSelectedPrestataireForEndAssignment(null); }}
                    onSuccess={() => { fetchCampagnes(); }}
                    campagneId={selectedPrestataireForEndAssignment.id_campagne}
                    prestataireId={selectedPrestataireForEndAssignment.id_prestataire}
                    prestataireName={`${selectedPrestataireForEndAssignment.nom} ${selectedPrestataireForEndAssignment.prenom}`}
                />
            )}
            {finSerie && (
                <EndAssignmentSerieModal
                    isOpen
                    onClose={() => setFinSerie(null)}
                    onSuccess={() => { fetchCampagnes(); }}
                    prestataireId={finSerie.id_prestataire}
                    prestataireName={finSerie.nom}
                    campagnes={finSerie.campagnes}
                />
            )}
            <ManualCampaignModal isOpen={isManualModalOpen} onClose={() => setIsManualModalOpen(false)} onSuccess={fetchCampagnes} />
        </div>
    );
}
