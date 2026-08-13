"use client";

interface Props {
    prestataires: {
        total: number;
        disponibles: number;
        indisponibles: number;
        parService: Array<{ id_service: string; nom: string; total: number }>;
    };
}

// Palette cyclique pour les barres "par service" (nombre de services variable, pas de couleur fixe assignable à l'avance).
const SERVICE_COLORS = ["bg-violet-500", "bg-teal-500", "bg-amber-500", "bg-sky-500", "bg-rose-500", "bg-lime-500", "bg-indigo-500", "bg-orange-500"];

export default function PrestatairesStats({ prestataires }: Props) {
    const { disponibles, indisponibles, total, parService } = prestataires;
    const dispoPercent = total > 0 ? Math.round((disponibles / total) * 100) : 0;
    const indispoPercent = 100 - dispoPercent;

    // SVG donut chart
    const radius = 60;
    const circumference = 2 * Math.PI * radius;
    const dispoOffset = circumference - (dispoPercent / 100) * circumference;

    return (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-6">
            <div className="flex items-center justify-between mb-5">
                <div>
                    <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200 uppercase tracking-wide">
                        Prestataires
                    </h2>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">Disponibilité</p>
                </div>
                <span className="text-2xl font-bold text-gray-800 dark:text-white">
                    {total}
                </span>
            </div>

            {/* Donut SVG */}
            <div className="flex items-center gap-6">
                <div className="relative flex items-center justify-center">
                    <svg width="140" height="140" viewBox="0 0 140 140">
                        {/* Cercle de fond */}
                        <circle
                            cx="70" cy="70" r={radius}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="16"
                            className="text-gray-100 dark:text-gray-700"
                        />
                        {/* Arc disponibles */}
                        <circle
                            cx="70" cy="70" r={radius}
                            fill="none"
                            stroke="#3b82f6"
                            strokeWidth="16"
                            strokeDasharray={circumference}
                            strokeDashoffset={dispoOffset}
                            strokeLinecap="round"
                            transform="rotate(-90 70 70)"
                            className="transition-all duration-700"
                        />
                        {/* Arc indisponibles */}
                        {indispoPercent > 0 && (
                            <circle
                                cx="70" cy="70" r={radius}
                                fill="none"
                                stroke="#d61353"
                                strokeWidth="16"
                                strokeDasharray={circumference}
                                strokeDashoffset={circumference - (indispoPercent / 100) * circumference}
                                strokeLinecap="round"
                                transform={`rotate(${-90 + (dispoPercent / 100) * 360} 70 70)`}
                                className="transition-all duration-700"
                            />
                        )}
                    </svg>
                    {/* Centre */}
                    <div className="absolute flex flex-col items-center">
                        <span className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                            {dispoPercent}%
                        </span>
                        <span className="text-[10px] text-gray-400 dark:text-gray-500 leading-tight">
                            dispo
                        </span>
                    </div>
                </div>

                {/* Légende */}
                <div className="flex flex-col gap-4 flex-1">
                    <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className="w-3 h-3 rounded-full bg-blue-500 shrink-0" />
                                <span className="text-sm text-gray-600 dark:text-gray-300">Disponibles</span>
                            </div>
                            <span className="text-sm font-bold text-blue-600 dark:text-blue-400">{disponibles}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-blue-500 transition-all duration-700"
                                style={{ width: `${dispoPercent}%` }}
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className="w-3 h-3 rounded-full bg-[#d61353] shrink-0" />
                                <span className="text-sm text-gray-600 dark:text-gray-300">Indisponibles</span>
                            </div>
                            <span className="text-sm font-bold text-[#d61353]">{indisponibles}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-[#d61353] transition-all duration-700"
                                style={{ width: `${indispoPercent}%` }}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Répartition par service */}
            {parService.length > 0 && (
                <div className="mt-6 pt-5 border-t border-gray-100 dark:border-gray-700">
                    <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-3">
                        Par service
                    </h3>
                    <div className="flex flex-col gap-3">
                        {parService.map((s, i) => {
                            const pct = total > 0 ? Math.round((s.total / total) * 100) : 0;
                            const color = SERVICE_COLORS[i % SERVICE_COLORS.length];
                            return (
                                <div key={s.id_service} className="flex flex-col gap-1">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${color}`} />
                                            <span className="text-sm text-gray-600 dark:text-gray-300 truncate">{s.nom}</span>
                                        </div>
                                        <span className="text-sm font-bold text-gray-800 dark:text-white shrink-0 ml-2">{s.total}</span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
                                        <div
                                            className={`h-full rounded-full ${color} transition-all duration-700`}
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
