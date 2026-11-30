"use client";

import Link from "next/link";
import { Megaphone, ArrowUpRight, AlertTriangle } from "lucide-react";

interface Props {
    parStatus: Record<string, number>;
    /** Nombre de campagnes sans proforma liée (paiements groupés et budget par ligne indisponibles) */
    sansProforma?: number;
}

const STATUSES = [
    {
        key: "EN_COURS",
        label: "En cours",
        bg: "bg-blue-500",
        light: "bg-blue-50 dark:bg-blue-900/20",
        text: "text-blue-700 dark:text-blue-300",
        badge: "bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300",
        dot: "bg-blue-500",
    },
    {
        key: "PLANIFIEE",
        label: "Planifiées",
        bg: "bg-amber-400",
        light: "bg-amber-50 dark:bg-amber-900/20",
        text: "text-amber-700 dark:text-amber-300",
        badge: "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300",
        dot: "bg-amber-400",
    },
    {
        key: "TERMINEE",
        label: "Terminées",
        bg: "bg-emerald-500",
        light: "bg-emerald-50 dark:bg-emerald-900/20",
        text: "text-emerald-700 dark:text-emerald-300",
        badge: "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300",
        dot: "bg-emerald-500",
    },
    {
        key: "ANNULEE",
        label: "Annulées",
        bg: "bg-red-400",
        light: "bg-red-50 dark:bg-red-900/20",
        text: "text-red-700 dark:text-red-300",
        badge: "bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300",
        dot: "bg-red-400",
    },
];

export default function CampagnesStatus({ parStatus, sansProforma = 0 }: Props) {
    const total = Object.values(parStatus).reduce((sum, n) => sum + n, 0);

    return (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700/80 shadow-sm hover:shadow-md transition-shadow p-6 flex flex-col justify-between">
            <div>
                {/* En-tête */}
                <div className="flex items-center justify-between mb-5">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-pink-50 dark:bg-pink-950/30 text-pink-600 dark:text-pink-400 flex items-center justify-center shrink-0">
                            <Megaphone className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                Campagnes
                                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                                    {total} au total
                                </span>
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                Cycle de vie et statut d&apos;exécution
                            </p>
                        </div>
                    </div>
                    <Link
                        href="/dashboard/campagnes"
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 transition"
                    >
                        <span>Voir tout</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                </div>

                {/* Statuts */}
                <div className="flex flex-col gap-3.5 mt-2">
                    {STATUSES.map((status) => {
                        const value = parStatus[status.key] ?? 0;
                        const pct = total > 0 ? Math.round((value / total) * 100) : 0;

                        return (
                            <Link
                                key={status.key}
                                href={`/dashboard/campagnes?status=${status.key}`}
                                className="group p-3 rounded-xl border border-gray-100 dark:border-gray-700 hover:border-gray-200 dark:hover:border-gray-700 bg-gray-50/40 dark:bg-gray-800/50 hover:bg-gray-50 dark:hover:bg-gray-700 transition flex flex-col gap-2"
                            >
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <span className={`w-2.5 h-2.5 rounded-full ${status.dot} ${status.key === "EN_COURS" ? "animate-pulse" : ""}`} />
                                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200 group-hover:text-black dark:group-hover:text-white">
                                            {status.label}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${status.badge}`}>
                                            {value}
                                        </span>
                                        <span className="text-xs text-gray-400 dark:text-gray-500 w-9 text-right font-medium">
                                            {pct}%
                                        </span>
                                    </div>
                                </div>
                                <div className="h-2 rounded-full bg-gray-200/80 dark:bg-gray-700 overflow-hidden">
                                    <div
                                        className={`h-full rounded-full ${status.bg} transition-all duration-700`}
                                        style={{ width: `${pct}%` }}
                                    />
                                </div>
                            </Link>
                        );
                    })}
                </div>

                {sansProforma > 0 && (
                    <Link
                        href="/dashboard/campagnes?sansProforma=1"
                        className="group mt-3.5 p-3 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/60 dark:bg-red-900/20 hover:bg-red-50 dark:hover:bg-red-900/30 transition flex items-center justify-between gap-2"
                    >
                        <span className="flex items-center gap-2 text-xs font-bold text-red-700 dark:text-red-300">
                            <AlertTriangle className="w-3.5 h-3.5 animate-pulse" />
                            Sans proforma liée
                        </span>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300">
                            {sansProforma}
                        </span>
                    </Link>
                )}
            </div>

            {/* Barre de répartition globale */}
            {total > 0 && (
                <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-700/80">
                    <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 mb-1.5 font-medium">
                        <span>Répartition globale</span>
                        <span>100%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden flex">
                        {STATUSES.map((status) => {
                            const value = parStatus[status.key] ?? 0;
                            const pct = (value / total) * 100;
                            if (pct === 0) return null;
                            return (
                                <div
                                    key={status.key}
                                    style={{ width: `${pct}%` }}
                                    className={`${status.bg} h-full transition-all duration-700`}
                                    title={`${status.label}: ${value} (${Math.round(pct)}%)`}
                                />
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
