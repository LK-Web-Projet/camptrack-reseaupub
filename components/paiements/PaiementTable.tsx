"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { toast } from "react-toastify";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import {
    CreditCard,
    Download,
    Filter,
    Search,
    AlertCircle,
    CheckCircle,
    Eye,
    DollarSign,
    Clock,
    Ban,
    X,
    PlusCircle,
    CircleCheckBig,
    Layers,
    FileText,
    FileCheck,
    RotateCcw,
    AlertTriangle,
    Merge,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import PrestataireMaterielsModal from "./PrestataireMaterielsModal";
import { Paginate } from "@/components/Paginate";
import PaiementDetailModal from "./PaiementDetailModal";
import TransactionModal from "./TransactionModal";
import AddPaiementTiersModal from "./AddPaiementTiersModal";
import LotPreparationModal from "./lots/LotPreparationModal";
import AssocierFactureModal from "./AssocierFactureModal";
import CampagneLotPicker, { type CampagneOption } from "./lots/CampagneLotPicker";
import FactureDetailModal from "./factures/FactureDetailModal";

interface Transaction {
    id_transaction: string;
    montant: number;
    date_transaction: string;
}

interface Paiement {
    id_paiement: string;
    paiement_base: number;
    paiement_final: number;
    sanction_montant: number;
    statut: "EN_ATTENTE" | "PARTIEL" | "PAYE" | "ANNULE";
    type?: string;
    description?: string | null;
    date_paiement: string | null;
    transactions: Transaction[];
    id_facture?: string | null;
    /** Superviseur aussi prestataire : cette prestation peut rejoindre son paiement de supervision */
    regroupable?: boolean;
    facture?: {
        id_facture: string;
        numero_facture: string;
        fichier_url: string | null;
    } | null;
    // Paiement groupé en attente qui verrouille ce paiement
    lignes_lot?: { lot: { id_lot: string; reference: string } }[];
    // Anti-double-paiement : tentative EN_ATTENTE sur ce paiement, à vérifier avant d'en créer une autre
    tentatives?: { id_tentative: string; donnees_proforma: { montant?: number; cashRegisterId?: number }; motif: string | null; created_at: string }[];
    affectation: {
        campagne: {
            nom_campagne: string;
            client: { nom: string };
        };
        prestataire: {
            id_prestataire: string;
            nom: string;
            prenom: string;
            contact: string;
        };
    };
}

interface PaiementSelectionne {
    id: string;
    montant: number;
    label: string;
    type: "prestataire";
}

const versSelection = (p: Paiement): PaiementSelectionne => ({
    id: p.id_paiement,
    montant: p.paiement_final,
    label: `${p.affectation.prestataire.nom} ${p.affectation.prestataire.prenom} - ${p.affectation.campagne.nom_campagne}`,
    type: "prestataire",
});

export default function PaiementTable() {
    const { apiClient, hasPermission } = useAuth();
    const confirmer = useConfirm();
    // Un droit par action (cf. lib/rbac/catalog.ts) : le bouton n'apparaît que si l'API l'acceptera
    const peutCreer = hasPermission("paiements.creation");
    const peutExporter = hasPermission("paiements.export");
    const peutVerser = hasPermission("paiements.ecriture");
    const peutVoirFactures = hasPermission("factures.lecture");
    const peutAssocierFacture = hasPermission("factures.ecriture");
    const [paiements, setPaiements] = useState<Paiement[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [totaux, setTotaux] = useState<{ totalAPayer: number; totalPaye: number; totalReste: number; count: number } | null>(null);
    const [isExporting, setIsExporting] = useState(false);

    const [selectedPaiementId, setSelectedPaiementId] = useState<string | null>(null);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
    const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
    const [isAddTiersModalOpen, setIsAddTiersModalOpen] = useState(false);
    const [isLotModalOpen, setIsLotModalOpen] = useState(false);
    // Sélection pour « Associer une facture » : on garde le paiement complet (montant, libellé) et pas
    // seulement son id, pour que la sélection survive au changement de page ou de filtre — la liste
    // `paiements` ne contient que la page affichée.
    const [selection, setSelection] = useState<Map<string, PaiementSelectionne>>(new Map());
    const [isFactureModalOpen, setIsFactureModalOpen] = useState(false);
    const [factureOuverte, setFactureOuverte] = useState<string | null>(null);

    const router = useRouter();
    const pathname = usePathname();
    const searchParam = useSearchParams();
    const page = parseInt(searchParam?.get("page") || "1");
    const searchFromUrl = searchParam?.get("search") || "";
    const statutFromUrl = searchParam?.get("statut") || "all";
    const avecFactureFromUrl = searchParam?.get("avec_facture") || "all";
    // Accept both legacy `campagne` (name) and new `id_campagne` (id) from URL for backward compatibility
    const campagneFromUrl = searchParam?.get("id_campagne") || searchParam?.get("campagne") || "";
    const dateDebutFromUrl = searchParam?.get("date_debut") || "";
    const dateFinFromUrl = searchParam?.get("date_fin") || "";
    const [totalPages, setTotalPages] = useState(1);

    const [searchInput, setSearchInput] = useState(searchFromUrl);
    const [campagneInput, setCampagneInput] = useState(campagneFromUrl);
    const [campagnes, setCampagnes] = useState<CampagneOption[]>([]);
    const [chargementCampagnes, setChargementCampagnes] = useState(true);

    // Charger toutes les campagnes pour le filtre (l'API plafonne à 200 par page : on parcourt
    // toutes les pages, sinon les campagnes au-delà de la 200e n'apparaissaient pas).
    useEffect(() => {
        let annule = false;
        (async () => {
            try {
                const toutes: CampagneOption[] = [];
                for (let p = 1, totalPages = 1; p <= totalPages; p++) {
                    const r = await apiClient(`/api/campagnes?limit=200&page=${p}`);
                    if (!r.ok) break;
                    const d = await r.json();
                    toutes.push(...((d?.campagnes || []) as CampagneOption[]));
                    totalPages = d?.pagination?.totalPages ?? 1;
                }
                if (!annule) setCampagnes(toutes);
            } catch {
                /* filtre indisponible : la liste des paiements reste utilisable */
            } finally {
                if (!annule) setChargementCampagnes(false);
            }
        })();
        return () => { annule = true; };
    }, [apiClient]);

    useEffect(() => {
        // Only push when the local input differs from URL value to avoid resetting page unintentionally
        if (searchInput === searchFromUrl) return;
        const timer = setTimeout(() => {
            const params = new URLSearchParams(searchParam?.toString());
            if (searchInput) { params.set("search", searchInput); } else { params.delete("search"); }
            params.set("page", "1");
            router.push(`${pathname}?${params.toString()}`);
        }, 400);
        return () => clearTimeout(timer);
    }, [searchInput, pathname, router, searchParam, searchFromUrl]);

    useEffect(() => {
        if (campagneInput === campagneFromUrl) return;
        const timer = setTimeout(() => {
            const params = new URLSearchParams(searchParam?.toString());
            // Use id_campagne when selecting from the dropdown. Remove legacy 'campagne' param to avoid confusion.
            if (campagneInput) { params.set("id_campagne", campagneInput); params.delete("campagne"); } else { params.delete("id_campagne"); params.delete("campagne"); }
            params.set("page", "1");
            router.push(`${pathname}?${params.toString()}`);
        }, 400);
        return () => clearTimeout(timer);
    }, [campagneInput, pathname, router, searchParam, campagneFromUrl]);

    const setFilterStatut = (value: string) => {
        const params = new URLSearchParams(searchParam?.toString());
        if (value && value !== "all") { params.set("statut", value); } else { params.delete("statut"); }
        params.set("page", "1");
        router.push(`${pathname}?${params.toString()}`);
    };

    const setDateFilter = (key: "date_debut" | "date_fin", value: string) => {
        const params = new URLSearchParams(searchParam?.toString());
        if (value) { params.set(key, value); } else { params.delete(key); }
        params.set("page", "1");
        router.push(`${pathname}?${params.toString()}`);
    };

    const clearAllFilters = () => {
        const params = new URLSearchParams();
        params.set("page", "1");
        setSearchInput("");
        setCampagneInput("");
        // ensure campaign params are removed
        router.push(`${pathname}?${params.toString()}`);
    };

    const setFilterFacture = (value: string) => {
        const params = new URLSearchParams(searchParam?.toString());
        if (value && value !== "all") { params.set("avec_facture", value); } else { params.delete("avec_facture"); }
        params.set("page", "1");
        router.push(`${pathname}?${params.toString()}`);
    };

    const hasActiveFilters =
        searchFromUrl || campagneFromUrl || dateDebutFromUrl || dateFinFromUrl || statutFromUrl !== "all" || avecFactureFromUrl !== "all";

    const fetchPaiements = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams({ limit: "7", page: String(page) });
            if (statutFromUrl !== "all") params.append("statut", statutFromUrl);
            if (searchFromUrl) params.append("search", searchFromUrl);
            if (campagneFromUrl) params.append("id_campagne", campagneFromUrl);
            if (dateDebutFromUrl) params.append("date_debut", dateDebutFromUrl);
            if (dateFinFromUrl) params.append("date_fin", dateFinFromUrl);
            if (avecFactureFromUrl === "true" || avecFactureFromUrl === "false") params.append("avec_facture", avecFactureFromUrl);

            const res = await apiClient(`/api/paiements?${params.toString()}`);
            if (!res.ok) throw new Error("Erreur lors du chargement des paiements");

            const data = await res.json();
            setPaiements(data.paiements || []);
            setTotalPages(data?.pagination?.totalPages || 1);
            setTotaux(data.totaux || null);
        } catch (err) {
            const message = err instanceof Error ? err.message : "Erreur inconnue";
            setError(message);
            toast.error(message);
        } finally {
            setLoading(false);
        }
    }, [apiClient, statutFromUrl, page, searchFromUrl, campagneFromUrl, dateDebutFromUrl, dateFinFromUrl, avecFactureFromUrl]);

    useEffect(() => { fetchPaiements(); }, [fetchPaiements]);

    const handleExport = useCallback(async () => {
        setIsExporting(true);
        try {
            const params = new URLSearchParams();
            if (statutFromUrl !== "all") params.append("statut", statutFromUrl);
            if (searchFromUrl) params.append("search", searchFromUrl);
            if (campagneFromUrl) params.append("id_campagne", campagneFromUrl);
            if (dateDebutFromUrl) params.append("date_debut", dateDebutFromUrl);
            if (dateFinFromUrl) params.append("date_fin", dateFinFromUrl);
            if (avecFactureFromUrl === "true" || avecFactureFromUrl === "false") params.append("avec_facture", avecFactureFromUrl);

            const res = await apiClient(`/api/paiements/export?${params.toString()}`);
            if (!res.ok) throw new Error("Erreur lors de l'export");

            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            const today = new Date().toISOString().slice(0, 10);
            a.href = url;
            a.download = `paiements_export_${today}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            toast.success("Export téléchargé avec succès !");
        } catch (err) {
            const message = err instanceof Error ? err.message : "Erreur lors de l'export";
            toast.error(message);
        } finally {
            setIsExporting(false);
        }
    }, [apiClient, statutFromUrl, searchFromUrl, campagneFromUrl, dateDebutFromUrl, dateFinFromUrl, avecFactureFromUrl]);

    const toggleSelectPaiement = (paiement: Paiement) => {
        setSelection((prev) => {
            const next = new Map(prev);
            if (next.has(paiement.id_paiement)) next.delete(paiement.id_paiement);
            else next.set(paiement.id_paiement, versSelection(paiement));
            return next;
        });
    };

    const isAllSelected = paiements.length > 0 && paiements.every((p) => selection.has(p.id_paiement));

    // Case d'en-tête : ne touche qu'à la page affichée, la sélection faite sur les autres pages est conservée
    const toggleSelectAll = () => {
        setSelection((prev) => {
            const next = new Map(prev);
            for (const p of paiements) {
                if (isAllSelected) next.delete(p.id_paiement);
                else next.set(p.id_paiement, versSelection(p));
            }
            return next;
        });
    };

    const selectedPaiementsList = Array.from(selection.values());
    const selectedTotal = selectedPaiementsList.reduce((acc, p) => acc + p.montant, 0);

    const formatMoney = (amount: number) =>
        new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", minimumFractionDigits: 0 }).format(amount);

    const handleViewDetails = (id: string) => { setSelectedPaiementId(id); setIsDetailModalOpen(true); };
    const handleOpenTransaction = (id: string) => { setSelectedPaiementId(id); setIsTransactionModalOpen(true); };

    // Material verifications modal
    const [isMaterielsModalOpen, setIsMaterielsModalOpen] = useState(false);
    const [selectedPrestataireIdForMateriels, setSelectedPrestataireIdForMateriels] = useState<string | null>(null);

    const openMaterielsForPrestataire = (id: string) => {
        setSelectedPrestataireIdForMateriels(id);
        setIsMaterielsModalOpen(true);
    };
    const getResteAPayer = (paiement: Paiement) => {
        const totalPaye = paiement.transactions.reduce((acc, t) => acc + t.montant, 0);
        return Math.max(0, paiement.paiement_final - totalPaye);
    };

    // State for tracking cancellation in progress
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const handleCancelPayment = async (id: string) => {
        if (!(await confirmer({ titre: "Annuler le paiement", message: "Confirmez-vous l'annulation de ce paiement ? Cette action ne peut pas être annulée.", libelleConfirmer: "Annuler le paiement", libelleAnnuler: "Retour", danger: true }))) return;
        try {
            setDeletingId(id);
            const res = await apiClient(`/api/paiements/detail/${id}`, { method: "DELETE" });
            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                throw new Error(body?.error || `Erreur ${res.status} lors de l\'annulation`);
            }
            toast.success("Paiement annulé avec succès");
            await fetchPaiements();
        } catch (err) {
            const message = err instanceof Error ? err.message : "Erreur lors de l\'annulation";
            toast.error(message);
        } finally {
            setDeletingId(null);
        }
    };

    const [regroupantId, setRegroupantId] = useState<string | null>(null);

    const handleRegrouper = async (paiement: Paiement) => {
        const { prestataire, campagne } = paiement.affectation;
        if (!(await confirmer({
            titre: "Regrouper avec la supervision",
            message: [
                `${prestataire.nom} ${prestataire.prenom} — ${campagne.nom_campagne}`,
                "Sa prestation (moins ses pénalités) sera ajoutée à son paiement de supervision, et cette ligne disparaîtra d'ici. Il se paiera en une seule fois dans l'onglet Superviseurs.",
            ].join("\n"),
            libelleConfirmer: "Regrouper",
            libelleAnnuler: "Retour",
        }))) return;
        try {
            setRegroupantId(paiement.id_paiement);
            const res = await apiClient(`/api/paiements/detail/${paiement.id_paiement}/regrouper`, { method: "POST" });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(body?.error || "Erreur lors du regroupement");
            toast.success(`Regroupé : ${Number(body.montant_total).toLocaleString("fr-FR")} F à payer dans l'onglet Superviseurs`);
            // La ligne supprimée ne doit pas rester sélectionnée pour une facture
            setSelection((avant) => { const suite = new Map(avant); suite.delete(paiement.id_paiement); return suite; });
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Erreur lors du regroupement");
        } finally {
            setRegroupantId(null);
            await fetchPaiements();
        }
    };

    const [reprenantId, setReprenantId] = useState<string | null>(null);

    const handleReprendre = async (idPaiement: string, tentative: NonNullable<Paiement["tentatives"]>[number]) => {
        const montant = tentative.donnees_proforma?.montant;
        const caisse = tentative.donnees_proforma?.cashRegisterId;
        if (!(await confirmer({
            titre: "Reprendre ce paiement",
            message: [
                `Montant ${montant ?? "?"}, caisse ${caisse ?? "?"}.`,
                "S'il est déjà enregistré dans Proforma, il ne sera pas payé une deuxième fois. Sinon, il sera enregistré maintenant.",
            ].join("\n"),
            libelleConfirmer: "Reprendre ce paiement",
            libelleAnnuler: "Retour",
        }))) return;
        try {
            setReprenantId(tentative.id_tentative);
            const res = await apiClient(`/api/paiements/detail/${idPaiement}/tentatives/${tentative.id_tentative}/reprendre`, { method: "POST" });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(body?.error || `Erreur ${res.status}`);
            toast.success(body?.message || "Transaction enregistrée");
            await fetchPaiements();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Erreur lors de la reprise du paiement");
        } finally {
            setReprenantId(null);
        }
    };

    const getStatusStyle = (statut: string) => {
        switch (statut) {
            case "PAYE": return "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800";
            case "PARTIEL": return "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 ring-1 ring-blue-200 dark:ring-blue-800";
            case "ANNULE": return "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400 ring-1 ring-gray-200 dark:ring-gray-600";
            default: return "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 ring-1 ring-amber-200 dark:ring-amber-800";
        }
    };

    const getStatusLabel = (statut: string) => {
        switch (statut) {
            case "PAYE": return <><CheckCircle className="w-3 h-3 mr-1" />Payé</>;
            case "PARTIEL": return <><Clock className="w-3 h-3 mr-1" />Partiel</>;
            case "ANNULE": return <><Ban className="w-3 h-3 mr-1" />Annulé</>;
            default: return <><AlertCircle className="w-3 h-3 mr-1" />En attente</>;
        }
    };

    const getTypeStyle = (type?: string) => {
        switch (type) {
            case "DESINSTALLATION": return "bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 ring-1 ring-orange-200 dark:ring-orange-800";
            case "RENOUVELLEMENT": return "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 ring-1 ring-indigo-200 dark:ring-indigo-800";
            case "AUTRE": return "bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 ring-1 ring-purple-200 dark:ring-purple-800";
            default: return "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 ring-1 ring-blue-200 dark:ring-blue-800";
        }
    };

    const getTypeLabel = (type?: string) => {
        switch (type) {
            case "DESINSTALLATION": return "Désinstallation";
            case "RENOUVELLEMENT": return "Renouvellement";
            case "AUTRE": return "Tiers";
            default: return "Installation";
        }
    };

    return (
        // Marge basse quand la barre flottante de sélection est affichée : sans elle, la barre recouvre la pagination
        <div className={`min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5 ${peutAssocierFacture && selection.size > 0 ? "pb-28 sm:pb-28" : ""}`}>

            {/* En-tête */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
                        <CreditCard className="w-5 h-5 text-[#d61353]" />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-gray-900 dark:text-white">Paiements</h1>
                        <p className="text-xs text-gray-400 dark:text-gray-500">{paiements.length} résultat{paiements.length > 1 ? "s" : ""}</p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {hasPermission("paiements.lots_export") && (
                        <button
                            onClick={() => setIsLotModalOpen(true)}
                            className="flex items-center gap-2 px-4 h-9 border border-[#d61353]/30 text-[#d61353] hover:bg-[#d61353]/5 rounded-lg transition text-sm font-medium"
                        >
                            <Layers className="w-4 h-4" />
                            Paiement groupé
                        </button>
                    )}
                    {peutCreer && (
                    <button
                        onClick={() => setIsAddTiersModalOpen(true)}
                        className="flex items-center gap-2 px-4 h-9 bg-[#d61353] hover:bg-[#b01044] rounded-lg transition text-sm text-white font-medium"
                    >
                        <PlusCircle className="w-4 h-4" />
                        Paiement tiers
                    </button>
                    )}
                    {peutExporter && (
                    <button
                        onClick={handleExport}
                        disabled={isExporting || loading}
                        className="flex items-center gap-2 px-4 h-9 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition text-sm text-gray-600 dark:text-gray-300 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isExporting ? (
                            <>
                                <span className="w-4 h-4 border-2 border-gray-300 border-t-[#d61353] rounded-full animate-spin" />
                                Export en cours...
                            </>
                        ) : (
                            <>
                                <Download className="w-4 h-4" />
                                Exporter (.xlsx)
                            </>
                        )}
                    </button>
                    )}
                </div>
            </div>

            {/* Filtres */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4 space-y-3">
                <div className="flex flex-wrap gap-3 items-center">
                    <div className="flex items-center gap-2 shrink-0">
                        <Filter className="w-4 h-4 text-gray-400" />
                        <select
                            value={statutFromUrl}
                            onChange={(e) => setFilterStatut(e.target.value)}
                            className="h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:border-[#d61353] focus:outline-none focus:ring-2 focus:ring-[#d61353]/20"
                        >
                            <option value="all">Tous les statuts</option>
                            <option value="EN_ATTENTE">En attente</option>
                            <option value="PARTIEL">Partiel</option>
                            <option value="PAYE">Payés</option>
                            <option value="ANNULE">Annulés</option>
                        </select>
                        <select
                            value={avecFactureFromUrl}
                            onChange={(e) => setFilterFacture(e.target.value)}
                            className="h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:border-[#d61353] focus:outline-none focus:ring-2 focus:ring-[#d61353]/20"
                        >
                            <option value="all">Toutes factures</option>
                            <option value="true">Avec facture</option>
                            <option value="false">Sans facture</option>
                        </select>
                    </div>
                    {/* Même sélecteur que le modal Paiement groupé : badge service, renouvellements en dropdown, recherche */}
                    <CampagneLotPicker
                        campagnes={campagnes}
                        value={campagneInput}
                        onChange={setCampagneInput}
                        loading={chargementCampagnes}
                        allowClear
                        className="w-full sm:w-[22rem]"
                    />
                    <div className="relative flex-1 min-w-[180px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <Input placeholder="Prestataire, plaque, client, service, n° facture…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="pl-9 pr-8 h-9 bg-white dark:bg-gray-700 border-gray-200 dark:border-gray-600 text-sm" />
                        {searchInput && (
                            <button type="button" onClick={() => setSearchInput("")} aria-label="Effacer la recherche" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#d61353]">
                                <X className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">Période :</span>
                    <div className="flex items-center gap-1.5">
                        <span className="text-xs text-gray-400">Du</span>
                        <input type="date" value={dateDebutFromUrl} onChange={(e) => setDateFilter("date_debut", e.target.value)} className="h-8 text-sm border border-gray-200 dark:border-gray-600 rounded-lg px-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:border-[#d61353] focus:outline-none" />
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="text-xs text-gray-400">au</span>
                        <input type="date" value={dateFinFromUrl} min={dateDebutFromUrl || undefined} onChange={(e) => setDateFilter("date_fin", e.target.value)} className="h-8 text-sm border border-gray-200 dark:border-gray-600 rounded-lg px-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:border-[#d61353] focus:outline-none" />
                    </div>
                    {hasActiveFilters && (
                        <button onClick={clearAllFilters} className="flex items-center gap-1 text-xs text-gray-400 hover:text-[#d61353] transition">
                            <X className="w-3.5 h-3.5" /> Effacer
                        </button>
                    )}
                </div>
            </div>

            {/* Totaux */}
            {campagneFromUrl && !loading && totaux && totaux.count > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[
                        { label: "Total à payer", value: totaux.totalAPayer, Icon: DollarSign, colorText: "text-gray-700 dark:text-gray-200", colorBg: "bg-gray-100 dark:bg-gray-700", colorIcon: "text-gray-500", border: "border-gray-100 dark:border-gray-700", sub: `${totaux.count} paiement(s)` },
                        { label: "Total payé", value: totaux.totalPaye, Icon: CheckCircle, colorText: "text-emerald-700 dark:text-emerald-400", colorBg: "bg-emerald-50 dark:bg-emerald-900/20", colorIcon: "text-emerald-500", border: "border-emerald-100 dark:border-emerald-900/40", sub: totaux.totalAPayer > 0 ? `${Math.round((totaux.totalPaye / totaux.totalAPayer) * 100)}% du total` : "—" },
                        { label: "Reste à payer", value: totaux.totalReste, Icon: CreditCard, colorText: totaux.totalReste > 0 ? "text-[#d61353]" : "text-emerald-700 dark:text-emerald-400", colorBg: totaux.totalReste > 0 ? "bg-red-50 dark:bg-red-900/20" : "bg-emerald-50 dark:bg-emerald-900/20", colorIcon: totaux.totalReste > 0 ? "text-[#d61353]" : "text-emerald-500", border: totaux.totalReste > 0 ? "border-red-100 dark:border-red-900/40" : "border-emerald-100 dark:border-emerald-900/40", sub: totaux.totalReste === 0 ? "Entièrement soldé" : `${Math.round((totaux.totalReste / totaux.totalAPayer) * 100)}% restant` },
                    ].map(({ label, value, Icon, colorText, colorBg, colorIcon, border, sub }) => (
                        <div key={label} className={`bg-white dark:bg-gray-800 rounded-xl border ${border} shadow-sm p-4 flex items-center gap-4`}>
                            <div className={`w-10 h-10 rounded-full ${colorBg} flex items-center justify-center shrink-0`}>
                                <Icon className={`w-5 h-5 ${colorIcon}`} />
                            </div>
                            <div>
                                <p className="text-xs text-gray-400 dark:text-gray-500 uppercase tracking-wide font-medium">{label}</p>
                                <p className={`text-lg font-bold ${colorText}`}>{formatMoney(value)}</p>
                                <p className="text-xs text-gray-400">{sub}</p>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Table */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-16 gap-3">
                        <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
                        <p className="text-sm text-gray-400">Chargement des paiements...</p>
                    </div>
                ) : paiements.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 gap-3">
                        <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                            <CreditCard className="w-7 h-7 text-gray-300 dark:text-gray-500" />
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400">Aucun paiement trouvé</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        {/* Mobile : l'en-tête du tableau (et sa case « tout sélectionner ») est masqué en mode cartes */}
                        {peutAssocierFacture && (
                          <label className="md:hidden flex items-center gap-3 mx-3 mt-3 px-4 min-h-11 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isAllSelected}
                              onChange={toggleSelectAll}
                              className="w-5 h-5 rounded border-gray-300 dark:border-gray-600 text-[#d61353] focus:ring-[#d61353]"
                            />
                            Tout sélectionner sur cette page
                          </label>
                        )}
                        <table className="min-w-full tableau-cartes">
                            <thead>
                                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                                    {peutAssocierFacture && (
                                    <th className="px-4 py-3 text-center w-10">
                                        <input
                                            type="checkbox"
                                            checked={isAllSelected}
                                            onChange={toggleSelectAll}
                                            className="rounded border-gray-300 dark:border-gray-600 text-[#d61353] focus:ring-[#d61353] cursor-pointer"
                                            title="Tout sélectionner sur cette page"
                                        />
                                    </th>
                                    )}
                                    {[
                                        { label: "Prestataire", align: "text-left" },
                                        { label: "Campagne", align: "text-left" },
                                        { label: "Type", align: "text-center" },
                                        { label: "Base", align: "text-right" },
                                        { label: "Pénalités", align: "text-right" },
                                        { label: "Net", align: "text-right" },
                                        { label: "Facture", align: "text-center" },
                                        { label: "Reste", align: "text-right" },
                                        { label: "Statut", align: "text-center" },
                                        { label: "Action", align: "text-center" },
                                    ].map(({ label, align }) => (
                                        <th key={label} className={`px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider ${align}`}>{label}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                                {paiements.map((paiement) => {
                                    const reste = getResteAPayer(paiement);
                                    const lotOuvert = paiement.lignes_lot?.[0]?.lot;
                                    const tentativeEnAttente = paiement.tentatives?.[0];
                                    return (
                                        <tr key={paiement.id_paiement} className={`hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors ${selection.has(paiement.id_paiement) ? "bg-[#d61353]/5 dark:bg-[#d61353]/10" : ""}`}>
                                            {peutAssocierFacture && (
                                            <td data-selection className="px-4 py-3.5 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={selection.has(paiement.id_paiement)}
                                                    onChange={() => toggleSelectPaiement(paiement)}
                                                    className="rounded border-gray-300 dark:border-gray-600 text-[#d61353] focus:ring-[#d61353] cursor-pointer"
                                                />
                                            </td>
                                            )}
                                            <td data-titre className="px-4 py-3.5">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="w-8 h-8 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0">
                                                        <span className="text-xs font-bold text-[#d61353]">{paiement.affectation.prestataire.nom[0]}{paiement.affectation.prestataire.prenom[0]}</span>
                                                    </div>
                                                    <div>
                                                        <Link href={`/prestataires/${paiement.affectation.prestataire.id_prestataire}`} className="text-sm font-medium text-gray-900 dark:text-white hover:underline">
                                                            {paiement.affectation.prestataire.nom} {paiement.affectation.prestataire.prenom}
                                                        </Link>
                                                        <p className="text-xs text-gray-400">{paiement.affectation.prestataire.contact}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td data-label="Campagne" className="px-4 py-3.5"><div>
                                                <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{paiement.affectation.campagne.nom_campagne}</p>
                                                <p className="text-xs text-gray-400">{paiement.affectation.campagne.client.nom}</p>
                                                {paiement.description && (
                                                    <p className="text-xs text-gray-400 italic truncate max-w-[200px]" title={paiement.description}>{paiement.description}</p>
                                                )}
                                            </div></td>
                                            <td data-label="Type" className="px-4 py-3.5 text-center">
                                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${getTypeStyle(paiement.type)}`}>
                                                    {getTypeLabel(paiement.type)}
                                                </span>
                                            </td>
                                            <td data-label="Base" className="px-4 py-3.5 text-sm text-right text-gray-700 dark:text-gray-300 font-medium">{formatMoney(paiement.paiement_base)}</td>
                                            <td data-label="Pénalités" className="px-4 py-3.5 text-sm text-right text-red-500 dark:text-red-400 font-medium">
                                                {paiement.sanction_montant > 0 ? `-${formatMoney(paiement.sanction_montant)}` : "—"}
                                            </td>
                                            <td data-label="Net" className="px-4 py-3.5 text-sm text-right font-bold text-gray-900 dark:text-white">{formatMoney(paiement.paiement_final)}</td>
                                            <td data-label="Facture" className="px-4 py-3.5 text-center">
                                                {paiement.facture ? (
                                                    peutVoirFactures ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => setFactureOuverte(paiement.facture!.id_facture)}
                                                            title={`Facture ${paiement.facture.numero_facture} : voir les paiements et prestataires liés`}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 hover:underline max-w-[130px] truncate"
                                                        >
                                                            <FileText className="w-3 h-3 shrink-0" />
                                                            <span className="truncate">{paiement.facture.numero_facture}</span>
                                                        </button>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300 max-w-[130px] truncate">
                                                            <FileText className="w-3 h-3 shrink-0" />
                                                            <span className="truncate">{paiement.facture.numero_facture}</span>
                                                        </span>
                                                    )
                                                ) : (
                                                    <span className="text-xs text-gray-400">—</span>
                                                )}
                                            </td>
                                            <td data-label="Reste" className={`px-4 py-3.5 text-sm text-right font-bold ${reste > 0 ? "text-[#d61353]" : "text-emerald-600"}`}>{formatMoney(reste)}</td>
                                            <td data-label="Statut" className="px-4 py-3.5 text-center"><div>
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusStyle(paiement.statut)}`}>
                                                    {getStatusLabel(paiement.statut)}
                                                </span>
                                                {lotOuvert && (
                                                    <Link
                                                        href={`/paiements/lots/${lotOuvert.id_lot}`}
                                                        title="Paiement groupé en attente : il sera réglé à la validation du lot"
                                                        className="mt-1 flex items-center justify-center gap-1 text-[11px] font-mono text-amber-700 dark:text-amber-400 hover:underline"
                                                    >
                                                        <Layers className="w-3 h-3" />
                                                        {lotOuvert.reference}
                                                    </Link>
                                                )}
                                                {tentativeEnAttente && (
                                                    <span
                                                        title="Un paiement est à vérifier : la réponse de Proforma n'est pas sûre"
                                                        className="mt-1 flex items-center justify-center gap-1 text-[11px] font-medium text-orange-600 dark:text-orange-400 animate-pulse"
                                                    >
                                                        <AlertTriangle className="w-3 h-3" />
                                                        Paiement à vérifier
                                                    </span>
                                                )}
                                            </div></td>
                                            <td data-actions className="px-4 py-3.5">
                                                <div className="flex items-center justify-center gap-1.5">
                                                    <button title="Voir détails" aria-label="Voir détails" onClick={() => handleViewDetails(paiement.id_paiement)} className="p-1.5 rounded-lg bg-gray-50 dark:bg-gray-700/50 text-gray-500 dark:text-gray-400 hover:bg-[#d61353]/10 hover:text-[#d61353] transition">
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                    <button title="Voir vérifications matérielles" aria-label="Voir vérifications matérielles" onClick={() => openMaterielsForPrestataire(paiement.affectation.prestataire.id_prestataire)} className="p-1.5 rounded-lg bg-gray-50 dark:bg-gray-700/50 text-gray-500 dark:text-gray-400 hover:bg-[#d61353]/10 hover:text-[#d61353] transition">
                                                        <CircleCheckBig   className="w-4 h-4" />
                                                    </button>
                                                    {peutVerser && reste > 0 && paiement.statut !== "ANNULE" && !lotOuvert && !tentativeEnAttente && (
                                                        <button title="Ajouter un paiement" aria-label="Ajouter un paiement" onClick={() => handleOpenTransaction(paiement.id_paiement)} className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition">
                                                            <DollarSign className="w-4 h-4" />
                                                        </button>
                                                    )}

                                                    {peutVerser && paiement.regroupable && (
                                                        <button
                                                            title="Regrouper avec la supervision"
                                                            aria-label="Regrouper avec la supervision"
                                                            onClick={() => handleRegrouper(paiement)}
                                                            disabled={regroupantId !== null}
                                                            className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition disabled:opacity-50"
                                                        >
                                                            <Merge className="w-4 h-4" />
                                                        </button>
                                                    )}

                                                    {/* Tentative à vérifier : pas de bouton pour l'abandonner ou la supprimer (on ne sait pas si
                                                        l'argent est sorti), seulement la reprendre avec exactement les mêmes données. */}
                                                    {peutVerser && tentativeEnAttente && (
                                                        <button
                                                            title="Reprendre ce paiement"
                                                            aria-label="Reprendre ce paiement"
                                                            onClick={() => handleReprendre(paiement.id_paiement, tentativeEnAttente)}
                                                            disabled={reprenantId === tentativeEnAttente.id_tentative}
                                                            className="p-1.5 rounded-lg bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 hover:bg-orange-100 dark:hover:bg-orange-900/40 transition disabled:opacity-50"
                                                        >
                                                            <RotateCcw className="w-4 h-4" />
                                                        </button>
                                                    )}

                                                    {/* Button to cancel pending payments only */}
                                                    {paiement.statut === "EN_ATTENTE" && !lotOuvert && !tentativeEnAttente && hasPermission("paiements.suppression") && (
                                                        <button
                                                            title="Annuler paiement"
                                                            onClick={() => handleCancelPayment(paiement.id_paiement)}
                                                            disabled={deletingId === paiement.id_paiement}
                                                            className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition disabled:opacity-50 disabled:cursor-not-allowed"
                                                        >
                                                            <Ban className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        {totalPages > 1 && <div className="border-t border-gray-100 dark:border-gray-700"><Paginate pages={totalPages} currentPage={page} /></div>}
                    </div>
                )}
            </div>

            {isDetailModalOpen && selectedPaiementId && (
                <PaiementDetailModal
                    isOpen={isDetailModalOpen}
                    onClose={() => { setIsDetailModalOpen(false); setSelectedPaiementId(null); fetchPaiements(); }}
                    paiementId={selectedPaiementId}
                />
            )}
            {isTransactionModalOpen && selectedPaiementId && (
                <TransactionModal
                    isOpen={isTransactionModalOpen}
                    onClose={() => setIsTransactionModalOpen(false)}
                    paiementId={selectedPaiementId}
                    beneficiaire={(() => { const p = paiements.find(x => x.id_paiement === selectedPaiementId)?.affectation.prestataire; return p ? `${p.prenom} ${p.nom}` : undefined; })()}
                    resteAPayer={getResteAPayer(paiements.find(p => p.id_paiement === selectedPaiementId)!) || 0}
                    onSuccess={() => { fetchPaiements(); }}
                />
            )}
            {isLotModalOpen && (
                <LotPreparationModal
                    isOpen={isLotModalOpen}
                    onClose={() => setIsLotModalOpen(false)}
                    idCampagneInitial={searchParam?.get("id_campagne") || undefined}
                />
            )}
            {isAddTiersModalOpen && (
                <AddPaiementTiersModal
                    isOpen={isAddTiersModalOpen}
                    onClose={() => setIsAddTiersModalOpen(false)}
                    onSuccess={() => { fetchPaiements(); }}
                />
            )}

            {/* Materiels modal for prestataire */}
            {isMaterielsModalOpen && selectedPrestataireIdForMateriels && (
                <PrestataireMaterielsModal
                    isOpen={isMaterielsModalOpen}
                    prestataireId={selectedPrestataireIdForMateriels}
                    onClose={() => { setIsMaterielsModalOpen(false); setSelectedPrestataireIdForMateriels(null); }}
                />
            )}

            {/* Barre d'action flottante pour la sélection */}
            {peutAssocierFacture && selection.size > 0 && (
                <div className="fixed bottom-6 max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 bg-gray-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-4 border border-gray-700">
                    <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-[#d61353] text-white text-xs font-bold flex items-center justify-center">
                            {selection.size}
                        </span>
                        <span className="text-sm font-medium">
                            sélectionné(s) • Total : <b>{formatMoney(selectedTotal)}</b>
                        </span>
                    </div>

                    <div className="h-4 w-px bg-gray-700" />

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setIsFactureModalOpen(true)}
                            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#d61353] hover:bg-[#b01044] text-white text-xs font-semibold rounded-lg shadow-sm transition"
                        >
                            <FileCheck className="w-3.5 h-3.5" />
                            Associer une facture
                        </button>

                        <button
                            onClick={() => setSelection(new Map())}
                            className="px-2.5 py-1.5 text-xs text-gray-400 hover:text-white transition"
                        >
                            Désélectionner
                        </button>
                    </div>
                </div>
            )}

            {factureOuverte && <FactureDetailModal idFacture={factureOuverte} onClose={() => setFactureOuverte(null)} />}

            {/* Modal associer facture */}
            {isFactureModalOpen && (
                <AssocierFactureModal
                    isOpen={isFactureModalOpen}
                    onClose={() => setIsFactureModalOpen(false)}
                    selectedPaiements={selectedPaiementsList}
                    onSuccess={() => {
                        setSelection(new Map());
                        fetchPaiements();
                    }}
                />
            )}
        </div>
    );
}
