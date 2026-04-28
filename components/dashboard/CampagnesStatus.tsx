interface Props {
    parStatus: Record<string, number>;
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

export default function CampagnesStatus({ parStatus }: Props) {
    const total = Object.values(parStatus).reduce((sum, n) => sum + n, 0);

    return (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-6">
            <div className="flex items-center justify-between mb-5">
                <div>
                    <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200 uppercase tracking-wide">
                        Campagnes
                    </h2>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">Par statut</p>
                </div>
                <span className="text-2xl font-bold text-gray-800 dark:text-white">{total}</span>
            </div>

            <div className="flex flex-col gap-4">
                {STATUSES.map((status) => {
                    const value = parStatus[status.key] ?? 0;
                    const pct = total > 0 ? Math.round((value / total) * 100) : 0;

                    return (
                        <div key={status.key} className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <span className={`w-2.5 h-2.5 rounded-full ${status.dot}`} />
                                    <span className="text-sm text-gray-600 dark:text-gray-300 font-medium">
                                        {status.label}
                                    </span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${status.badge}`}>
                                        {value}
                                    </span>
                                    <span className="text-xs text-gray-400 dark:text-gray-500 w-8 text-right">
                                        {pct}%
                                    </span>
                                </div>
                            </div>
                            <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
                                <div
                                    className={`h-full rounded-full ${status.bg} transition-all duration-700`}
                                    style={{ width: `${pct}%` }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
