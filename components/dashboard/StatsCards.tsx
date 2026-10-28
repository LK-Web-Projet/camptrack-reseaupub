"use client";

import Link from "next/link";
import { Users, UserRound, Megaphone, Briefcase, MapPin, Building2, ArrowUpRight } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { ROLES } from "@/lib/permissions";

interface Props {
    counts: {
        users: number;
        clients: number;
        campagnes: number;
        prestataires: number;
        lieux: number;
        services: number;
    };
    prestatairesDetail?: {
        actifs: number;
        passifs: number;
    };
    campagnesEnCours?: number;
}

const CARDS = [
    {
        key: "prestataires" as const,
        label: "Prestataires",
        href: "/prestataires",
        icon: Briefcase,
        bg: "bg-amber-50 dark:bg-amber-950/30",
        iconColor: "text-amber-600 dark:text-amber-400",
        border: "hover:border-amber-400/60 dark:hover:border-amber-600/60",
        valueColor: "text-amber-700 dark:text-amber-300",
        accent: "from-amber-500/10 to-transparent",
    },
    {
        key: "campagnes" as const,
        label: "Campagnes",
        href: "/dashboard/campagnes",
        icon: Megaphone,
        bg: "bg-pink-50 dark:bg-pink-950/30",
        iconColor: "text-pink-600 dark:text-pink-400",
        border: "hover:border-pink-400/60 dark:hover:border-pink-600/60",
        valueColor: "text-pink-700 dark:text-pink-300",
        accent: "from-pink-500/10 to-transparent",
    },
    {
        key: "clients" as const,
        label: "Clients",
        href: "/dashboard/clients",
        icon: UserRound,
        bg: "bg-sky-50 dark:bg-sky-950/30",
        iconColor: "text-sky-600 dark:text-sky-400",
        border: "hover:border-sky-400/60 dark:hover:border-sky-600/60",
        valueColor: "text-sky-700 dark:text-sky-300",
        accent: "from-sky-500/10 to-transparent",
    },
    {
        key: "users" as const,
        label: "Utilisateurs",
        href: "/dashboard/users",
        // Page réservée à l'admin : pour les autres rôles la carte affiche le chiffre sans lien.
        roles: ROLES.utilisateurs.lecture as readonly string[],
        icon: Users,
        bg: "bg-violet-50 dark:bg-violet-950/30",
        iconColor: "text-violet-600 dark:text-violet-400",
        border: "hover:border-violet-400/60 dark:hover:border-violet-600/60",
        valueColor: "text-violet-700 dark:text-violet-300",
        accent: "from-violet-500/10 to-transparent",
    },
    {
        key: "lieux" as const,
        label: "Lieux",
        href: "/dashboard/lieux",
        icon: MapPin,
        bg: "bg-emerald-50 dark:bg-emerald-950/30",
        iconColor: "text-emerald-600 dark:text-emerald-400",
        border: "hover:border-emerald-400/60 dark:hover:border-emerald-600/60",
        valueColor: "text-emerald-700 dark:text-emerald-300",
        accent: "from-emerald-500/10 to-transparent",
    },
    {
        key: "services" as const,
        label: "Services",
        href: "/dashboard/services",
        icon: Building2,
        bg: "bg-orange-50 dark:bg-orange-950/30",
        iconColor: "text-orange-600 dark:text-orange-400",
        border: "hover:border-orange-400/60 dark:hover:border-orange-600/60",
        valueColor: "text-orange-700 dark:text-orange-300",
        accent: "from-orange-500/10 to-transparent",
    },
];

export default function StatsCards({ counts, prestatairesDetail, campagnesEnCours }: Props) {
    const { user } = useAuth();

    return (
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
            {CARDS.map((card) => {
                const Icon = card.icon;
                const value = counts[card.key] ?? 0;
                const cliquable = !card.roles || (!!user && card.roles.includes(user.type_user));
                const Conteneur = cliquable ? Link : "div";

                return (
                    <Conteneur
                        key={card.key}
                        href={card.href}
                        className={`
                            group relative flex flex-col justify-between p-4 rounded-2xl
                            bg-white dark:bg-gray-800
                            border border-gray-100 dark:border-gray-700/80
                            ${cliquable ? `${card.border} shadow-xs hover:shadow-md hover:-translate-y-0.5` : "shadow-xs"}
                            transition-all duration-300 overflow-hidden
                        `}
                    >
                        {/* Effet visuel dégradé d'accent */}
                        <div
                            className={`absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl ${card.accent} rounded-bl-full pointer-events-none opacity-40 group-hover:opacity-100 transition-opacity`}
                        />

                        {/* Top bar avec icône et flèche */}
                        <div className="flex items-center justify-between">
                            <div className={`w-9 h-9 rounded-xl ${card.bg} flex items-center justify-center shrink-0 shadow-2xs`}>
                                <Icon className={`w-4.5 h-4.5 ${card.iconColor}`} />
                            </div>
                            {cliquable && (
                                <ArrowUpRight className="w-4 h-4 text-gray-300 dark:text-gray-600 group-hover:text-gray-700 dark:group-hover:text-gray-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                            )}
                        </div>

                        {/* Valeur & Titre */}
                        <div className="mt-3">
                            <p className={`text-2xl font-black tracking-tight leading-none ${card.valueColor}`}>
                                {value.toLocaleString("fr-FR")}
                            </p>
                            <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 font-semibold">
                                {card.label}
                            </p>

                            {/* Compléments spécifiques pour Prestataires et Campagnes */}
                            {card.key === "prestataires" && prestatairesDetail && (
                                <div className="flex items-center gap-1.5 mt-2 text-[10px] font-semibold flex-wrap">
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400">
                                        <span className="w-1 h-1 rounded-full bg-emerald-500 animate-pulse" />
                                        {prestatairesDetail.actifs} actifs
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                                        {prestatairesDetail.passifs} passifs
                                    </span>
                                </div>
                            )}

                            {card.key === "campagnes" && campagnesEnCours !== undefined && campagnesEnCours > 0 && (
                                <div className="mt-2 text-[10px] font-semibold">
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400">
                                        <span className="w-1 h-1 rounded-full bg-blue-500 animate-pulse" />
                                        {campagnesEnCours} en cours
                                    </span>
                                </div>
                            )}
                        </div>
                    </Conteneur>
                );
            })}
        </div>
    );
}
