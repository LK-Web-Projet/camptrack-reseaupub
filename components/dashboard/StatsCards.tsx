import { Users, UserRound, Megaphone, Briefcase, MapPin, Building2 } from "lucide-react";

interface Props {
    counts: {
        users: number;
        clients: number;
        campagnes: number;
        prestataires: number;
        lieux: number;
        services: number;
    };
}

const CARDS = [
    {
        key: "users" as const,
        label: "Utilisateurs",
        icon: Users,
        bg: "bg-violet-50 dark:bg-violet-900/20",
        iconColor: "text-violet-600 dark:text-violet-400",
        border: "border-l-violet-500",
        valueColor: "text-violet-700 dark:text-violet-300",
    },
    {
        key: "clients" as const,
        label: "Clients",
        icon: UserRound,
        bg: "bg-sky-50 dark:bg-sky-900/20",
        iconColor: "text-sky-600 dark:text-sky-400",
        border: "border-l-sky-500",
        valueColor: "text-sky-700 dark:text-sky-300",
    },
    {
        key: "campagnes" as const,
        label: "Campagnes",
        icon: Megaphone,
        bg: "bg-pink-50 dark:bg-pink-900/20",
        iconColor: "text-pink-600 dark:text-pink-400",
        border: "border-l-pink-500",
        valueColor: "text-pink-700 dark:text-pink-300",
    },
    {
        key: "prestataires" as const,
        label: "Prestataires",
        icon: Briefcase,
        bg: "bg-amber-50 dark:bg-amber-900/20",
        iconColor: "text-amber-600 dark:text-amber-400",
        border: "border-l-amber-500",
        valueColor: "text-amber-700 dark:text-amber-300",
    },
    {
        key: "lieux" as const,
        label: "Lieux",
        icon: MapPin,
        bg: "bg-emerald-50 dark:bg-emerald-900/20",
        iconColor: "text-emerald-600 dark:text-emerald-400",
        border: "border-l-emerald-500",
        valueColor: "text-emerald-700 dark:text-emerald-300",
    },
    {
        key: "services" as const,
        label: "Services",
        icon: Building2,
        bg: "bg-orange-50 dark:bg-orange-900/20",
        iconColor: "text-orange-600 dark:text-orange-400",
        border: "border-l-orange-500",
        valueColor: "text-orange-700 dark:text-orange-300",
    },
];

export default function StatsCards({ counts }: Props) {
    return (
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
            {CARDS.map((card) => {
                const Icon = card.icon;
                const value = counts[card.key];
                return (
                    <div
                        key={card.key}
                        className={`
                            relative flex flex-col gap-3 p-4 rounded-xl
                            bg-white dark:bg-gray-800
                            border border-gray-100 dark:border-gray-700
                            border-l-4 ${card.border}
                            shadow-sm hover:shadow-md
                            transition-shadow duration-200
                        `}
                    >
                        <div className={`w-9 h-9 rounded-lg ${card.bg} flex items-center justify-center`}>
                            <Icon className={`w-5 h-5 ${card.iconColor}`} />
                        </div>
                        <div>
                            <p className={`text-2xl font-bold leading-none ${card.valueColor}`}>
                                {value.toLocaleString("fr-FR")}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 font-medium">
                                {card.label}
                            </p>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
