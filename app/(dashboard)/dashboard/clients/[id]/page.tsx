"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { ArrowLeft, MapPin, Phone, Mail, Building, User, Calendar, Activity, Megaphone } from "lucide-react";
import { toast } from "react-toastify";
import Link from "next/link";

type Client = {
    id_client: string;
    nom?: string | null;
    prenom?: string | null;
    entreprise?: string | null;
    domaine_entreprise?: string | null;
    adresse?: string | null;
    contact?: string | null;
    mail?: string | null;
    type_client?: string | null;
    created_at: string;
};

type Campagne = {
    id_campagne: string;
    nom_campagne: string;
    description?: string | null;
    objectif?: string | null;
    type_campagne: string;
    date_debut: string;
    date_fin: string;
    status: string;
    lieu?: { nom: string; ville: string } | null;
};

type Statistics = {
    campagnes: {
        total: number;
        actives: number;
        parStatus: { PLANIFIEE: number; EN_COURS: number; TERMINEE: number; ANNULEE: number };
        parType: { MASSE: number; PROXIMITE: number; NON_SPECIFIE: number };
    };
    prestataires: { totalAffectations: number };
};

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
    EN_COURS:  { label: "En cours",  className: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 ring-1 ring-blue-200 dark:ring-blue-800" },
    TERMINEE:  { label: "Terminée",  className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800" },
    PLANIFIEE: { label: "Planifiée", className: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 ring-1 ring-amber-200 dark:ring-amber-800" },
    ANNULEE:   { label: "Annulée",   className: "bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400 ring-1 ring-red-200 dark:ring-red-800" },
};

const fmtDate = (iso?: string | null) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString("fr-FR");
};

const InfoItem = ({ icon, label, value }: { icon: React.ReactNode; label: string; value?: string | null }) => (
    <div className="flex items-start gap-3 py-2.5 border-b border-gray-50 dark:border-gray-700/50 last:border-0">
        <div className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center shrink-0 mt-0.5 text-gray-500 dark:text-gray-400">{icon}</div>
        <div>
            <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wider">{label}</p>
            <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 mt-0.5">{value || "—"}</p>
        </div>
    </div>
);

const StatCard = ({ label, value, accent }: { label: string; value: number; accent: string }) => (
    <div className={`p-3 rounded-xl ${accent}`}>
        <p className="text-xs font-medium text-current opacity-70 mb-1">{label}</p>
        <p className="text-2xl font-bold">{value}</p>
    </div>
);

export default function ClientDetailsPage() {
    const { id } = useParams();
    const router = useRouter();
    const { apiClient } = useAuth();

    const [client, setClient] = useState<Client | null>(null);
    const [campagnes, setCampagnes] = useState<Campagne[]>([]);
    const [statistics, setStatistics] = useState<Statistics | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchData = async () => {
            if (!id) return;
            setLoading(true);
            try {
                const [clientRes, campaignsRes, statsRes] = await Promise.all([
                    apiClient(`/api/clients/${id}`),
                    apiClient(`/api/clients/${id}/campagnes`),
                    apiClient(`/api/clients/${id}/campagnes/statistiques`),
                ]);
                if (!clientRes.ok) throw new Error("Impossible de charger le client");
                const clientData = await clientRes.json();
                setClient(clientData.client);
                if (campaignsRes.ok) { const d = await campaignsRes.json(); setCampagnes(Array.isArray(d.campagnes) ? d.campagnes : []); }
                if (statsRes.ok) setStatistics(await statsRes.json());
            } catch (err) {
                setError("Erreur lors du chargement");
                toast.error("Erreur lors du chargement des données");
            } finally { setLoading(false); }
        };
        fetchData();
    }, [id, apiClient]);

    if (loading) return (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
            <div className="w-10 h-10 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400">Chargement...</p>
        </div>
    );

    if (error || !client) return (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
            <p className="text-sm text-red-500">{error || "Client introuvable"}</p>
            <button onClick={() => router.back()} className="text-sm text-[#d61353] hover:underline flex items-center gap-1">
                <ArrowLeft className="w-4 h-4" /> Retour
            </button>
        </div>
    );

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5">

            {/* Header */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
                <div className="flex items-center gap-3">
                    <button onClick={() => router.back()} className="flex items-center justify-center w-9 h-9 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600 transition shrink-0">
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="w-12 h-12 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0 text-[#d61353] font-bold text-base">
                        {(client.nom?.[0] ?? client.entreprise?.[0] ?? "?").toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-base font-bold text-gray-900 dark:text-white">{client.nom} {client.prenom}</h1>
                            {client.type_client && (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 ring-1 ring-sky-200 dark:bg-sky-900/30 dark:text-sky-400 dark:ring-sky-800">
                                    {client.type_client}
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5">
                            {client.entreprise && <span>{client.entreprise} · </span>}
                            Client depuis le {fmtDate(client.created_at)}
                        </p>
                    </div>
                </div>
            </div>

            {/* Infos + Stats */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Infos */}
                <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
                    <h2 className="text-sm font-bold text-gray-800 dark:text-white mb-3">Informations client</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
                        <InfoItem icon={<Mail className="w-3.5 h-3.5" />} label="Email" value={client.mail} />
                        <InfoItem icon={<Phone className="w-3.5 h-3.5" />} label="Téléphone" value={client.contact} />
                        <InfoItem icon={<MapPin className="w-3.5 h-3.5" />} label="Adresse" value={client.adresse} />
                        <InfoItem icon={<Building className="w-3.5 h-3.5" />} label="Entreprise" value={client.entreprise} />
                        <InfoItem icon={<Activity className="w-3.5 h-3.5" />} label="Domaine" value={client.domaine_entreprise} />
                        <InfoItem icon={<User className="w-3.5 h-3.5" />} label="Type client" value={client.type_client} />
                    </div>
                </div>

                {/* Stats */}
                {statistics && (
                    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
                        <div className="flex items-center gap-2 mb-4">
                            <Activity className="w-4 h-4 text-emerald-600" />
                            <h2 className="text-sm font-bold text-gray-800 dark:text-white">Statistiques campagnes</h2>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <StatCard label="Total" value={statistics.campagnes.total} accent="bg-gray-50 dark:bg-gray-700/30 text-gray-800 dark:text-gray-200" />
                            <StatCard label="En cours" value={statistics.campagnes.parStatus.EN_COURS} accent="bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300" />
                            <StatCard label="Planifiées" value={statistics.campagnes.parStatus.PLANIFIEE} accent="bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300" />
                            <StatCard label="Terminées" value={statistics.campagnes.parStatus.TERMINEE} accent="bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300" />
                        </div>
                    </div>
                )}
            </div>

            {/* Campagnes */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
                <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 dark:border-gray-700">
                    <Megaphone className="w-4 h-4 text-[#d61353]" />
                    <h2 className="text-sm font-bold text-gray-800 dark:text-white">Historique des campagnes</h2>
                    <span className="ml-auto text-xs text-gray-400">{campagnes.length} campagne(s)</span>
                </div>

                {campagnes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 gap-2">
                        <Megaphone className="w-8 h-8 text-gray-200 dark:text-gray-600" />
                        <p className="text-sm text-gray-400">Aucune campagne pour ce client</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-full tableau-cartes">
                            <thead>
                                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                                    {["Campagne", "Statut", "Période", "Lieu", "Type"].map(h => (
                                        <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                                {campagnes.map((c) => {
                                    const sc = STATUS_CONFIG[c.status] ?? { label: c.status, className: "bg-gray-100 text-gray-600 ring-1 ring-gray-200" };
                                    return (
                                        <tr key={c.id_campagne} className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
                                            <td data-titre className="px-4 py-3.5">
                                                <Link href={`/dashboard/campagnes/${c.id_campagne}`} className="text-sm font-medium text-gray-900 dark:text-white hover:text-[#d61353] transition">
                                                    {c.nom_campagne}
                                                </Link>
                                            </td>
                                            <td data-label="Statut" className="px-4 py-3.5">
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${sc.className}`}>{sc.label}</span>
                                            </td>
                                            <td data-label="Période" className="px-4 py-3.5 text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                                                <div><div>{fmtDate(c.date_debut)}</div>
                                                <div className="text-gray-400">→ {fmtDate(c.date_fin)}</div></div>
                                            </td>
                                            <td data-label="Lieu" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">
                                                {c.lieu ? `${c.lieu.nom}, ${c.lieu.ville}` : "—"}
                                            </td>
                                            <td data-label="Type" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{c.type_campagne}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
