"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { CalendarDays, ChevronLeft, ChevronRight, PlayCircle, StopCircle } from "lucide-react";
import {
    startOfMonth,
    endOfMonth,
    eachDayOfInterval,
    format,
    getDay,
    isToday,
} from "date-fns";
import { fr } from "date-fns/locale";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";

interface CampagneCalendrier {
    id_campagne: string;
    nom_campagne: string;
    date_debut: string;
    date_fin: string;
    status: string;
}

interface CampagneMarker {
    id_campagne: string;
    nom_campagne: string;
}

interface DayMarkers {
    starts: CampagneMarker[];
    ends: CampagneMarker[];
}

const MONTHS = Array.from({ length: 12 }, (_, i) => i);
const WEEKDAYS = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];

// Lundi = 0 ... Dimanche = 6
function mondayIndex(date: Date) {
    return (getDay(date) + 6) % 7;
}

function dayKey(date: Date) {
    return format(date, "yyyy-MM-dd");
}

export default function CampagnesCalendarYear() {
    const { apiClient } = useAuth();
    const [year, setYear] = useState(() => new Date().getFullYear());
    const [campagnes, setCampagnes] = useState<CampagneCalendrier[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedDay, setSelectedDay] = useState<Date | null>(null);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        apiClient(`/api/campagnes/calendrier?year=${year}`)
            .then((res) => res.json())
            .then((data) => { if (!cancelled) setCampagnes(data.campagnes || []); })
            .catch(() => toast.error("Erreur lors du chargement du calendrier des campagnes"))
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [apiClient, year]);

    const markersByDay = useMemo(() => {
        const map = new Map<string, DayMarkers>();
        const add = (key: string, kind: "starts" | "ends", marker: CampagneMarker) => {
            const entry = map.get(key) || { starts: [], ends: [] };
            entry[kind].push(marker);
            map.set(key, entry);
        };
        for (const c of campagnes) {
            const debut = new Date(c.date_debut);
            const fin = new Date(c.date_fin);
            const marker = { id_campagne: c.id_campagne, nom_campagne: c.nom_campagne };
            if (debut.getFullYear() === year) add(dayKey(debut), "starts", marker);
            if (fin.getFullYear() === year) add(dayKey(fin), "ends", marker);
        }
        return map;
    }, [campagnes, year]);

    const selectedMarkers = selectedDay ? markersByDay.get(dayKey(selectedDay)) : undefined;

    return (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
                        <CalendarDays className="w-4.5 h-4.5 text-[#d61353]" />
                    </div>
                    <div>
                        <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200 uppercase tracking-wide">
                            Calendrier des campagnes
                        </h2>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                            Débuts et fins de campagne sur l&apos;année · cliquez un jour marqué
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Début
                        <span className="w-2.5 h-2.5 rounded-full bg-[#d61353] ml-3" /> Fin
                    </div>
                    <div className="flex items-center gap-1 bg-gray-50 dark:bg-gray-900/40 rounded-lg p-1">
                        <button
                            onClick={() => setYear((y) => y - 1)}
                            aria-label="Année précédente"
                            className="p-1.5 rounded-md text-gray-500 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-700 transition"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-sm font-semibold text-gray-700 dark:text-gray-200 w-14 text-center">
                            {year}
                        </span>
                        <button
                            onClick={() => setYear((y) => y + 1)}
                            aria-label="Année suivante"
                            className="p-1.5 rounded-md text-gray-500 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-700 transition"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3">
                    <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
                    <p className="text-sm text-gray-400 dark:text-gray-500">Chargement du calendrier...</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {MONTHS.map((month) => {
                        const monthStart = startOfMonth(new Date(year, month, 1));
                        const monthEnd = endOfMonth(monthStart);
                        const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
                        const leadingBlanks = mondayIndex(monthStart);

                        return (
                            <div
                                key={month}
                                className="border border-gray-100 dark:border-gray-700 rounded-lg p-3"
                            >
                                <p className="text-xs font-semibold text-gray-700 dark:text-gray-200 uppercase tracking-wide mb-2 text-center">
                                    {format(monthStart, "MMMM", { locale: fr })}
                                </p>
                                <div className="grid grid-cols-7 gap-0.5 mb-1">
                                    {WEEKDAYS.map((w) => (
                                        <span key={w} className="text-[9px] font-medium text-center text-gray-400 dark:text-gray-500">
                                            {w}
                                        </span>
                                    ))}
                                </div>
                                <div className="grid grid-cols-7 gap-0.5">
                                    {Array.from({ length: leadingBlanks }).map((_, i) => (
                                        <span key={`blank-${i}`} />
                                    ))}
                                    {days.map((day) => {
                                        const key = dayKey(day);
                                        const markers = markersByDay.get(key);
                                        const hasMarkers = !!markers;
                                        const weekend = mondayIndex(day) >= 5;
                                        const today = isToday(day);

                                        return (
                                            <button
                                                key={key}
                                                type="button"
                                                disabled={!hasMarkers}
                                                onClick={() => setSelectedDay(day)}
                                                className={[
                                                    "relative flex flex-col items-center justify-center h-6 rounded text-[10px] transition-all duration-150",
                                                    weekend
                                                        ? "bg-gray-50 dark:bg-gray-900/40 text-gray-400 dark:text-gray-500"
                                                        : "text-gray-600 dark:text-gray-300",
                                                    today ? "ring-1 ring-[#d61353] font-semibold text-[#d61353]" : "",
                                                    hasMarkers
                                                        ? "cursor-pointer hover:scale-110 hover:shadow-sm hover:bg-[#d61353]/10 hover:text-[#d61353] hover:z-10"
                                                        : "cursor-default",
                                                ].join(" ")}
                                            >
                                                {format(day, "d")}
                                                {markers && (
                                                    <span className="absolute bottom-0 flex gap-0.5">
                                                        {markers.starts.length > 0 && (
                                                            <span className="w-1 h-1 rounded-full bg-emerald-500" />
                                                        )}
                                                        {markers.ends.length > 0 && (
                                                            <span className="w-1 h-1 rounded-full bg-[#d61353]" />
                                                        )}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            <Dialog open={!!selectedDay} onOpenChange={(open) => !open && setSelectedDay(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="capitalize">
                            {selectedDay ? format(selectedDay, "EEEE d MMMM yyyy", { locale: fr }) : ""}
                        </DialogTitle>
                        <DialogDescription>
                            Campagnes qui débutent ou se terminent ce jour-là
                        </DialogDescription>
                    </DialogHeader>

                    <div className="flex flex-col gap-4 mt-1">
                        {selectedMarkers && selectedMarkers.starts.length > 0 && (
                            <div>
                                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                                    <PlayCircle className="w-3.5 h-3.5" /> Début de campagne
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {selectedMarkers.starts.map((m) => (
                                        <Link
                                            key={m.id_campagne}
                                            href={`/dashboard/campagnes/${m.id_campagne}`}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 hover:shadow-sm transition"
                                        >
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                            Début · {m.nom_campagne}
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        )}

                        {selectedMarkers && selectedMarkers.ends.length > 0 && (
                            <div>
                                <p className="text-xs font-semibold text-[#d61353] uppercase tracking-wide mb-2 flex items-center gap-1.5">
                                    <StopCircle className="w-3.5 h-3.5" /> Fin de campagne
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {selectedMarkers.ends.map((m) => (
                                        <Link
                                            key={m.id_campagne}
                                            href={`/dashboard/campagnes/${m.id_campagne}`}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[#d61353]/10 text-[#d61353] ring-1 ring-[#d61353]/30 hover:bg-[#d61353]/20 hover:shadow-sm transition"
                                        >
                                            <span className="w-1.5 h-1.5 rounded-full bg-[#d61353]" />
                                            Fin · {m.nom_campagne}
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        )}

                        {!selectedMarkers && (
                            <p className="text-sm text-gray-400 dark:text-gray-500">
                                Aucune campagne ne débute ou ne se termine ce jour-là.
                            </p>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
