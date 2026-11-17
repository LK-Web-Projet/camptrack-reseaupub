"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { CheckCircle, AlertCircle, Calendar, Archive, Users, DollarSign, Search, X, ChevronDown, ChevronUp, Download } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import ManualCampaignModal from "@/components/desinstallation/ManualCampaignModal";
import EndAssignmentModal from "@/components/campagnes/EndAssignmentModal";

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
}

export default function DesinstallationPage() {
    const { apiClient, hasPermission } = useAuth();
    const peutCreerCampagne = hasPermission("campagnes.ecriture");
    const [campagnes, setCampagnes] = useState<Campagne[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [isManualModalOpen, setIsManualModalOpen] = useState(false);
    const [isEndAssignmentModalOpen, setIsEndAssignmentModalOpen] = useState(false);
    const [selectedPrestataireForEndAssignment, setSelectedPrestataireForEndAssignment] = useState<{
        id_campagne: string;
        id_prestataire: string;
        nom: string;
        prenom: string;
    } | null>(null);
    const [expandedCampaigns, setExpandedCampaigns] = useState<Set<string>>(new Set());
    const [exportingId, setExportingId] = useState<string | null>(null);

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
        .filter((campagne) => searchQuery.trim() === "" || campagne.affectations.length > 0);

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
                        <p className="text-sm text-gray-400 mt-1">Aucun prestataire pour &laquo; {searchQuery} &raquo;</p>
                        <button onClick={() => setSearchQuery("")} className="mt-3 text-sm text-[#d61353] hover:underline">Effacer la recherche</button>
                    </div>
                </div>
            ) : (
                <div className="space-y-3">
                    {filteredCampagnes.map((campagne) => {
                        const isExpanded = expandedCampaigns.has(campagne.id_campagne);
                        const done = campagne.affectations.filter(a => !!a.date_desinstallation).length;
                        const total = campagne.affectations.length;
                        const allDone = done === total;

                        return (
                            <div key={campagne.id_campagne} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
                                {/* Accordion header */}
                                <div
                                    role="button"
                                    tabIndex={0}
                                    className="w-full flex items-center justify-between gap-4 p-4 hover:bg-gray-50 dark:hover:bg-gray-700/30 transition text-left cursor-pointer"
                                    onClick={() => toggleCampaign(campagne.id_campagne)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" || e.key === " ") toggleCampaign(campagne.id_campagne);
                                    }}
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className={`w-2 h-8 rounded-full shrink-0 ${allDone ? "bg-emerald-500" : "bg-amber-400"}`} />
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{campagne.nom_campagne}</p>
                                            <div className="flex items-center gap-2 mt-0.5 text-xs text-gray-400">
                                                <span>{campagne.client.nom || campagne.client.entreprise}</span>
                                                <span>·</span>
                                                <Calendar className="w-3 h-3" />
                                                <span>{new Date(campagne.date_fin).toLocaleDateString("fr-FR")}</span>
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
                                        {!allDone && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleExport(campagne.id_campagne);
                                                }}
                                                disabled={exportingId === campagne.id_campagne}
                                                title="Exporter les prestataires en attente de cette campagne"
                                                className="p-1.5 rounded-lg text-gray-400 hover:text-[#d61353] hover:bg-[#d61353]/10 transition disabled:opacity-50"
                                            >
                                                <Download className="w-4 h-4" />
                                            </button>
                                        )}
                                        {isExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                                    </div>
                                </div>

                                {/* Accordion content */}
                                {isExpanded && (
                                    <div className="border-t border-gray-100 dark:border-gray-700 divide-y divide-gray-50 dark:divide-gray-700/50">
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
                                                            <button
                                                                onClick={() => openEndAssignmentModal(campagne.id_campagne, aff.id_prestataire, aff.prestataire.nom, aff.prestataire.prenom)}
                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#d61353] text-[#d61353] hover:bg-[#d61353] hover:text-white transition"
                                                            >
                                                                <CheckCircle className="w-3.5 h-3.5" />
                                                                Fin de mission
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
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
            <ManualCampaignModal isOpen={isManualModalOpen} onClose={() => setIsManualModalOpen(false)} onSuccess={fetchCampagnes} />
        </div>
    );
}
