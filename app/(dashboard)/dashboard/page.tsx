"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import StatsCards from "@/components/dashboard/StatsCards";
import PrestatairesStats from "@/components/dashboard/PrestatairesStats";
import CampagnesStatus from "@/components/dashboard/CampagnesStatus";
import CampagnesCalendarYear from "@/components/dashboard/CampagnesCalendarYear";
import { ROLES, UserRole } from "@/lib/permissions";
import { LayoutDashboard, Download, RefreshCw, Sparkles, ArrowRight } from "lucide-react";

export interface DashboardStats {
    counts: {
        users: number;
        clients: number;
        campagnes: number;
        prestataires: number;
        lieux: number;
        services: number;
    };
    campagnes: {
        parStatus: Record<string, number>;
    };
    prestataires: {
        total: number;
        disponibles: number;
        indisponibles: number;
        actifs?: number;
        passifs?: number;
        parService: Array<{ id_service: string; nom: string; total: number }>;
    };
}

const ROLE_LABELS: Record<string, string> = {
    [UserRole.ADMIN]: "Administrateur",
    [UserRole.SUPERVISEUR]: "Superviseur de campagne",
    [UserRole.CONTROLEUR]: "Contrôleur",
    [UserRole.OPERATIONNEL]: "Opérationnel",
    [UserRole.EQUIPE]: "Équipe",
    [UserRole.COMPTABLE]: "Comptable",
};

const STATS_ROLES = ROLES.statistiques.lecture as readonly string[];

function getGreeting() {
    const h = new Date().getHours();
    if (h < 12) return "Bonjour";
    if (h < 18) return "Bon après-midi";
    return "Bonsoir";
}

export default function DashboardPage() {
    const { apiClient, user, isLoading: authLoading } = useAuth();
    const [stats, setStats] = useState<DashboardStats | null>(null);
    const [statsLoading, setStatsLoading] = useState(true);
    const [isExporting, setIsExporting] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);

    const canSeeStats = user ? STATS_ROLES.includes(user.type_user) : false;
    const roleLabel = user ? (ROLE_LABELS[user.type_user] ?? user.type_user) : "";
    const greeting = getGreeting();
    const firstName = user?.prenom || user?.nom || "";

    const fetchStats = useCallback(async (isManual = false) => {
        if (isManual) setIsRefreshing(true);
        try {
            const res = await apiClient("/api/statistiques");
            if (!res.ok) throw new Error("Erreur de chargement");
            const data = await res.json();
            setStats(data);
            if (isManual) toast.success("Statistiques actualisées");
        } catch {
            toast.error("Erreur lors du chargement des statistiques");
        } finally {
            setStatsLoading(false);
            if (isManual) setIsRefreshing(false);
        }
    }, [apiClient]);

    useEffect(() => {
        if (authLoading || !canSeeStats) {
            return;
        }
        fetchStats();
    }, [canSeeStats, authLoading, fetchStats]);

    const handleExportPrestataires = async () => {
        setIsExporting(true);
        try {
            const res = await apiClient("/api/prestataires/export");
            if (!res.ok) throw new Error("Erreur export");
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            const today = new Date().toISOString().slice(0, 10);
            a.href = url;
            a.download = `prestataires_export_${today}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            toast.success("Export des prestataires téléchargé !");
        } catch (err) {
            console.error(err);
            toast.error("Erreur lors de l'export des prestataires");
        } finally {
            setIsExporting(false);
        }
    };

    const loading = authLoading || (canSeeStats && statsLoading);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
                <div className="w-10 h-10 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
                <p className="text-sm text-gray-400 dark:text-gray-500 font-medium">Chargement du tableau de bord...</p>
            </div>
        );
    }

    const campagnesEnCours = stats?.campagnes.parStatus["EN_COURS"] ?? 0;
    const prestatairesActifs = stats?.prestataires.actifs ?? 0;
    const prestatairesPassifs = stats?.prestataires.passifs ?? 0;

    return (
        <div className="min-h-screen bg-gray-50/70 dark:bg-gray-900 pb-12">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-7">

                {/* Hero Header avec Design Professionnel */}
                <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700/80 p-5 sm:p-7 shadow-xs">
                    {/* Décoration en arrière-plan */}
                    <div className="absolute -top-16 -right-16 w-64 h-64 bg-gradient-to-br from-[#d61353]/10 to-transparent rounded-full blur-2xl pointer-events-none" />
                    <div className="absolute -bottom-16 -left-16 w-64 h-64 bg-gradient-to-tr from-emerald-500/10 to-transparent rounded-full blur-2xl pointer-events-none" />

                    <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-5">
                        <div className="flex items-start gap-4">
                            <div className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-[#d61353] to-[#ff4d79] text-white flex items-center justify-center shrink-0 shadow-md shadow-[#d61353]/25">
                                <LayoutDashboard className="w-7 h-7" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white tracking-tight">
                                        {greeting}{firstName ? `, ${firstName}` : ""} 👋
                                    </h1>
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#d61353]/10 text-[#d61353] border border-[#d61353]/20">
                                        <Sparkles className="w-3 h-3" />
                                        {roleLabel}
                                    </span>
                                </div>
                                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 capitalize font-medium">
                                    {new Date().toLocaleDateString("fr-FR", {
                                        weekday: "long",
                                        day: "numeric",
                                        month: "long",
                                        year: "numeric"
                                    })}
                                </p>
                            </div>
                        </div>

                        {canSeeStats && (
                            <div className="flex flex-wrap items-center gap-2.5">
                                <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-semibold text-gray-700 dark:text-gray-300">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                    <span>En direct</span>
                                </div>

                                <button
                                    onClick={() => fetchStats(true)}
                                    disabled={isRefreshing}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-semibold text-gray-700 dark:text-gray-200 transition shadow-2xs disabled:opacity-50"
                                    title="Actualiser les données"
                                >
                                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-[#d61353]" : ""}`} />
                                    <span className="hidden sm:inline">Actualiser</span>
                                </button>

                                <button
                                    onClick={handleExportPrestataires}
                                    disabled={isExporting}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#d61353] hover:bg-[#b01044] text-white rounded-xl text-xs font-semibold transition shadow-sm shadow-[#d61353]/30 disabled:opacity-50"
                                    title="Exporter tous les prestataires en Excel (.xlsx)"
                                >
                                    {isExporting ? (
                                        <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                                    ) : (
                                        <Download className="w-3.5 h-3.5" />
                                    )}
                                    <span>Exporter prestataires (.xlsx)</span>
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Synthèse rapide : Prestataires Actifs & Campagnes en cours */}
                    {canSeeStats && stats && (
                        <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-700/80 flex flex-wrap items-center gap-4 text-xs font-medium">
                            <div className="flex items-center gap-2">
                                <span className="text-gray-400">Prestataires :</span>
                                <Link
                                    href="/prestataires?statut=ACTIF&view=all"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 font-semibold hover:bg-emerald-100 transition border border-emerald-200/60 dark:border-emerald-800/40"
                                >
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    {prestatairesActifs} actifs (&lt; 3 mois)
                                    <ArrowRight className="w-3 h-3" />
                                </Link>
                                <Link
                                    href="/prestataires?statut=PASSIF&view=all"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-700/60 text-gray-700 dark:text-gray-300 font-semibold hover:bg-gray-200 dark:hover:bg-gray-700 transition border border-gray-200/80 dark:border-gray-600/60"
                                >
                                    <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                                    {prestatairesPassifs} passifs (≥ 3 mois)
                                    <ArrowRight className="w-3 h-3" />
                                </Link>
                            </div>

                            <div className="h-4 w-px bg-gray-200 dark:bg-gray-700 hidden sm:block" />

                            <div className="flex items-center gap-2">
                                <span className="text-gray-400">Campagnes :</span>
                                <Link
                                    href="/dashboard/campagnes?status=EN_COURS"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 font-semibold hover:bg-blue-100 transition border border-blue-200/60 dark:border-blue-800/40"
                                >
                                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                                    {campagnesEnCours} en cours d&apos;exécution
                                    <ArrowRight className="w-3 h-3" />
                                </Link>
                            </div>
                        </div>
                    )}
                </div>

                {/* Cartes de statistiques globales */}
                {canSeeStats && stats && (
                    <>
                        <StatsCards
                            counts={stats.counts}
                            prestatairesDetail={{
                                actifs: prestatairesActifs,
                                passifs: prestatairesPassifs,
                            }}
                            campagnesEnCours={campagnesEnCours}
                        />

                        {/* Analyse détaillée Prestataires & Campagnes */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            <PrestatairesStats prestataires={stats.prestataires} />
                            <CampagnesStatus parStatus={stats.campagnes.parStatus} />
                        </div>

                        {/* Calendrier annuel des campagnes */}
                        <CampagnesCalendarYear />
                    </>
                )}

                {/* Vue pour les rôles sans accès statistiques */}
                {!canSeeStats && (
                    <div className="flex flex-col items-center justify-center py-20 gap-4 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-8 shadow-xs">
                        <div className="w-16 h-16 rounded-2xl bg-[#d61353]/10 flex items-center justify-center">
                            <LayoutDashboard className="w-8 h-8 text-[#d61353]" />
                        </div>
                        <div className="text-center">
                            <h2 className="text-lg font-bold text-gray-800 dark:text-gray-200">
                                Bienvenue sur CampTrack
                            </h2>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-md">
                                Votre profil ({roleLabel}) est configuré. Utilisez le menu latéral pour accéder directement à vos modules opérationnels.
                            </p>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
}
