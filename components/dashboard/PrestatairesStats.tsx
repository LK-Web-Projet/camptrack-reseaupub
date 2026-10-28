"use client";

import { useState } from "react";
import Link from "next/link";
import { Users, UserCheck, UserX, Download, ArrowUpRight, CheckCircle2, XCircle } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";

interface Props {
    prestataires: {
        total: number;
        disponibles: number;
        indisponibles: number;
        actifs?: number;
        passifs?: number;
        parService: Array<{ id_service: string; nom: string; total: number }>;
    };
}

// Palette cyclique pour les barres "par service"
const SERVICE_COLORS = [
    "bg-violet-500",
    "bg-teal-500",
    "bg-amber-500",
    "bg-sky-500",
    "bg-rose-500",
    "bg-lime-500",
    "bg-indigo-500",
    "bg-orange-500"
];

export default function PrestatairesStats({ prestataires }: Props) {
    const { apiClient } = useAuth();
    const [isExporting, setIsExporting] = useState(false);

    const { disponibles, indisponibles, total, parService } = prestataires;
    const actifs = prestataires.actifs ?? Math.max(0, total - (prestataires.passifs ?? 0));
    const passifs = prestataires.passifs ?? Math.max(0, total - actifs);

    // Calculs pourcentages activité
    const actifPercent = total > 0 ? Math.round((actifs / total) * 100) : 0;
    const passifPercent = 100 - actifPercent;

    // Calculs pourcentages disponibilité
    const dispoPercent = total > 0 ? Math.round((disponibles / total) * 100) : 0;
    const indispoPercent = 100 - dispoPercent;

    // SVG donut chart
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    const dispoOffset = circumference - (dispoPercent / 100) * circumference;

    const handleExport = async (statut?: "ACTIF" | "PASSIF") => {
        setIsExporting(true);
        try {
            const params = new URLSearchParams();
            if (statut) params.append("statutActivite", statut);

            const res = await apiClient(`/api/prestataires/export?${params.toString()}`);
            if (!res.ok) throw new Error("Erreur lors de la génération de l'export");

            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            const today = new Date().toISOString().slice(0, 10);
            const suffix = statut ? `_${statut.toLowerCase()}` : "";
            a.href = url;
            a.download = `prestataires${suffix}_export_${today}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            toast.success(`Export ${statut ? (statut === "ACTIF" ? "actifs" : "passifs") : "global"} téléchargé avec succès !`);
        } catch (err) {
            console.error("Erreur export:", err);
            toast.error("Erreur lors de l'exportation des prestataires");
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700/80 shadow-sm hover:shadow-md transition-shadow p-6 space-y-6">
            {/* En-tête */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500/10 to-orange-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Users className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                            Prestataires
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                                {total} au total
                            </span>
                        </h2>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                            Activité (règle 3 mois) et disponibilité opérationnelle
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={() => handleExport()}
                        disabled={isExporting}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition shadow-xs disabled:opacity-50"
                        title="Exporter tous les prestataires en Excel"
                    >
                        {isExporting ? (
                            <span className="w-3.5 h-3.5 border-2 border-gray-300 border-t-[#d61353] rounded-full animate-spin" />
                        ) : (
                            <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        )}
                        <span>Exporter (.xlsx)</span>
                    </button>
                    <Link
                        href="/prestataires?view=all"
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gray-900 hover:bg-gray-800 text-white dark:bg-gray-100 dark:hover:bg-white dark:text-gray-900 transition"
                    >
                        <span>Gérer</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </div>

            {/* Section 1: Focus Statut d'Activité (Règle 3 mois) */}
            <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider text-[11px]">
                        Statut d&apos;activité (Règle 3 mois)
                    </span>
                    <span className="text-gray-400 dark:text-gray-500">
                        Seuil d&apos;inactivité : 90 jours
                    </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Carte Prestataires Actifs */}
                    <Link
                        href="/prestataires?statut=ACTIF&view=all"
                        className="group relative p-3.5 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-gradient-to-br from-emerald-50/80 to-emerald-100/30 dark:from-emerald-950/20 dark:to-emerald-900/10 hover:border-emerald-300 dark:hover:border-emerald-700 transition-all hover:shadow-sm"
                    >
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                                    Prestataires Actifs
                                </span>
                            </div>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-200/70 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300">
                                {actifPercent}%
                            </span>
                        </div>
                        <div className="mt-2.5 flex items-baseline justify-between">
                            <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 tracking-tight">
                                {actifs}
                            </p>
                            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 group-hover:underline inline-flex items-center gap-0.5">
                                Filtrer actifs <ArrowUpRight className="w-3 h-3 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                            </span>
                        </div>
                        <p className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-1">
                            Campagne en cours ou finie il y a &lt; 90j
                        </p>
                    </Link>

                    {/* Carte Prestataires Passifs */}
                    <Link
                        href="/prestataires?statut=PASSIF&view=all"
                        className="group relative p-3.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gradient-to-br from-gray-50/90 to-gray-100/40 dark:from-gray-800/40 dark:to-gray-800/20 hover:border-gray-300 dark:hover:border-gray-600 transition-all hover:shadow-sm"
                    >
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-gray-400" />
                                <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                                    Prestataires Passifs
                                </span>
                            </div>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-200/80 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                                {passifPercent}%
                            </span>
                        </div>
                        <div className="mt-2.5 flex items-baseline justify-between">
                            <p className="text-2xl font-black text-gray-700 dark:text-gray-200 tracking-tight">
                                {passifs}
                            </p>
                            <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 group-hover:underline inline-flex items-center gap-0.5">
                                Filtrer passifs <ArrowUpRight className="w-3 h-3 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                            </span>
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                            Aucune activité récente (≥ 90j)
                        </p>
                    </Link>
                </div>

                {/* Barre de répartition visuelle Actifs vs Passifs */}
                <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden flex">
                    <div
                        className="h-full bg-emerald-500 transition-all duration-700"
                        style={{ width: `${actifPercent}%` }}
                        title={`Actifs: ${actifs} (${actifPercent}%)`}
                    />
                    <div
                        className="h-full bg-gray-400 dark:bg-gray-500 transition-all duration-700"
                        style={{ width: `${passifPercent}%` }}
                        title={`Passifs: ${passifs} (${passifPercent}%)`}
                    />
                </div>
            </div>

            {/* Section 2: Disponibilité terrain (Donut chart & métriques) */}
            <div className="pt-4 border-t border-gray-100 dark:border-gray-700/80">
                <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        Disponibilité opérationnelle (Temps réel)
                    </span>
                    <span className="text-xs text-gray-400">
                        Terrain
                    </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-6">
                    {/* Donut SVG */}
                    <div className="relative flex items-center justify-center shrink-0">
                        <svg width="128" height="128" viewBox="0 0 128 128">
                            {/* Cercle de fond */}
                            <circle
                                cx="64"
                                cy="64"
                                r={radius}
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="14"
                                className="text-gray-100 dark:text-gray-700"
                            />
                            {/* Arc disponibles */}
                            <circle
                                cx="64"
                                cy="64"
                                r={radius}
                                fill="none"
                                stroke="#3b82f6"
                                strokeWidth="14"
                                strokeDasharray={circumference}
                                strokeDashoffset={dispoOffset}
                                strokeLinecap="round"
                                transform="rotate(-90 64 64)"
                                className="transition-all duration-700"
                            />
                            {/* Arc indisponibles */}
                            {indispoPercent > 0 && (
                                <circle
                                    cx="64"
                                    cy="64"
                                    r={radius}
                                    fill="none"
                                    stroke="#d61353"
                                    strokeWidth="14"
                                    strokeDasharray={circumference}
                                    strokeDashoffset={circumference - (indispoPercent / 100) * circumference}
                                    strokeLinecap="round"
                                    transform={`rotate(${-90 + (dispoPercent / 100) * 360} 64 64)`}
                                    className="transition-all duration-700"
                                />
                            )}
                        </svg>
                        {/* Centre */}
                        <div className="absolute flex flex-col items-center">
                            <span className="text-xl font-extrabold text-blue-600 dark:text-blue-400 leading-none">
                                {dispoPercent}%
                            </span>
                            <span className="text-[10px] uppercase font-bold text-gray-400 dark:text-gray-500 tracking-wider mt-0.5">
                                Dispo
                            </span>
                        </div>
                    </div>

                    {/* Détails Disponibles vs Indisponibles */}
                    <div className="flex flex-col gap-3 flex-1 w-full">
                        <Link
                            href="/prestataires?disponible=true&view=all"
                            className="p-2.5 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/30 hover:border-blue-200 transition group"
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                                        Disponibles
                                    </span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                                        {disponibles}
                                    </span>
                                    <span className="text-[10px] text-gray-400">
                                        ({dispoPercent}%)
                                    </span>
                                </div>
                            </div>
                            <div className="h-1.5 rounded-full bg-blue-100 dark:bg-blue-900/40 overflow-hidden mt-1.5">
                                <div
                                    className="h-full rounded-full bg-blue-500 transition-all duration-700"
                                    style={{ width: `${dispoPercent}%` }}
                                />
                            </div>
                        </Link>

                        <Link
                            href="/prestataires?disponible=false&view=all"
                            className="p-2.5 rounded-xl bg-pink-50/50 dark:bg-pink-950/20 border border-pink-100 dark:border-pink-900/30 hover:border-pink-200 transition group"
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <XCircle className="w-4 h-4 text-[#d61353]" />
                                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                                        Indisponibles
                                    </span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-[#d61353]">
                                        {indisponibles}
                                    </span>
                                    <span className="text-[10px] text-gray-400">
                                        ({indispoPercent}%)
                                    </span>
                                </div>
                            </div>
                            <div className="h-1.5 rounded-full bg-pink-100 dark:bg-pink-900/40 overflow-hidden mt-1.5">
                                <div
                                    className="h-full rounded-full bg-[#d61353] transition-all duration-700"
                                    style={{ width: `${indispoPercent}%` }}
                                />
                            </div>
                        </Link>
                    </div>
                </div>
            </div>

            {/* Section 3: Répartition par service */}
            {parService.length > 0 && (
                <div className="pt-4 border-t border-gray-100 dark:border-gray-700/80">
                    <div className="flex items-center justify-between mb-3">
                        <h3 className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                            Répartition par service
                        </h3>
                        <span className="text-xs text-gray-400">
                            {parService.length} service{parService.length > 1 ? "s" : ""}
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {parService.map((s, i) => {
                            const pct = total > 0 ? Math.round((s.total / total) * 100) : 0;
                            const color = SERVICE_COLORS[i % SERVICE_COLORS.length];
                            return (
                                <Link
                                    key={s.id_service}
                                    href={`/prestataires?serviceId=${s.id_service}&view=all`}
                                    className="p-2.5 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40 hover:bg-gray-100/70 dark:hover:bg-gray-700 transition group flex flex-col gap-1.5"
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className={`w-2 h-2 rounded-full shrink-0 ${color}`} />
                                            <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 truncate group-hover:text-black dark:group-hover:text-white">
                                                {s.nom}
                                            </span>
                                        </div>
                                        <span className="text-xs font-bold text-gray-900 dark:text-white shrink-0 ml-2">
                                            {s.total} <span className="text-[10px] text-gray-400 font-normal">({pct}%)</span>
                                        </span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                                        <div
                                            className={`h-full rounded-full ${color} transition-all duration-700`}
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
