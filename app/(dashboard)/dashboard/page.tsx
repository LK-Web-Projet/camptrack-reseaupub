"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import StatsCards from "@/components/dashboard/StatsCards";
import PrestatairesStats from "@/components/dashboard/PrestatairesStats";
import CampagnesStatus from "@/components/dashboard/CampagnesStatus";
import CampagnesCalendarYear from "@/components/dashboard/CampagnesCalendarYear";
import { ROLES, UserRole } from "@/lib/permissions";
import { LayoutDashboard } from "lucide-react";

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

    const canSeeStats = user ? STATS_ROLES.includes(user.type_user) : false;
    const roleLabel = user ? (ROLE_LABELS[user.type_user] ?? user.type_user) : "";
    const greeting = getGreeting();
    const firstName = user?.prenom || user?.nom || "";

    useEffect(() => {
        if (authLoading || !canSeeStats) {
            return;
        }
        apiClient("/api/statistiques")
            .then((res) => res.json())
            .then(setStats)
            .catch(() => toast.error("Erreur lors du chargement des statistiques"))
            .finally(() => setStatsLoading(false));
    }, [apiClient, canSeeStats, authLoading]);

    const loading = authLoading || (canSeeStats && statsLoading);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
                <div className="w-10 h-10 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
                <p className="text-sm text-gray-400 dark:text-gray-500">Chargement...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">

                {/* En-tête de bienvenue */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
                            <LayoutDashboard className="w-6 h-6 text-[#d61353]" />
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                                {greeting}{firstName ? `, ${firstName}` : ""} 👋
                            </h1>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                                {roleLabel} · {new Date().toLocaleDateString("fr-FR", {
                                    weekday: "long", day: "numeric", month: "long", year: "numeric"
                                })}
                            </p>
                        </div>
                    </div>

                    {canSeeStats && (
                        <div className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl shadow-sm">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                                Vue en temps réel
                            </span>
                        </div>
                    )}
                </div>

                {/* Stats principales */}
                {canSeeStats && stats && (
                    <>
                        <StatsCards counts={stats.counts} />

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            <PrestatairesStats prestataires={stats.prestataires} />
                            <CampagnesStatus parStatus={stats.campagnes.parStatus} />
                        </div>

                        <CampagnesCalendarYear />
                    </>
                )}

                {/* Vue pour les rôles sans stats */}
                {!canSeeStats && (
                    <div className="flex flex-col items-center justify-center py-20 gap-4">
                        <div className="w-16 h-16 rounded-2xl bg-[#d61353]/10 flex items-center justify-center">
                            <LayoutDashboard className="w-8 h-8 text-[#d61353]" />
                        </div>
                        <div className="text-center">
                            <h2 className="text-lg font-semibold text-gray-700 dark:text-gray-200">
                                Bienvenue sur CampTrack
                            </h2>
                            <p className="text-sm text-gray-400 dark:text-gray-500 mt-1">
                                Utilisez le menu de navigation pour accéder à vos sections.
                            </p>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
}
