"use client";

import { useState, useEffect } from "react";
import { Plus, Pencil, Trash2, Phone, Search, PhoneIncoming, PhoneOutgoing, Eye } from "lucide-react";
import Link from "next/link";
import AddAppelModal from "@/components/appels/AddAppelModal";
import EditAppelModal from "@/components/appels/EditAppelModal";
import DeleteAppelModal from "@/components/appels/DeleteAppelModal";
import { toast } from "react-toastify";
import { useAuth } from "@/app/context/AuthContext";
import { Paginate } from "@/components/Paginate";
import { useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";

export type Appel = {
    id_appel: string;
    id_prestataire: string;
    date_appel: string;
    duree_minutes?: number | null;
    direction: "ENTRANT" | "SORTANT";
    motif: string;
    commentaire?: string | null;
    created_at: string;
    updated_at: string;
    prestataire?: {
        id_prestataire: string;
        nom: string;
        prenom: string;
        contact?: string;
    };
    utilisateur?: {
        id_user: string;
        nom: string;
        prenom: string;
        type_user?: string;
    } | null;
};

const formatDate = (iso?: string | null) => {
    if (!iso) return "-";
    const d = new Date(iso);
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const ITEMS_PER_PAGE = 10;

export default function AppelTable() {
    const [appels, setAppels] = useState<Appel[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const { apiClient } = useAuth();

    const searchParam = useSearchParams();
    const page = parseInt(searchParam?.get("page") || "1");

    const [isAddOpen, setIsAddOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [appelToEdit, setAppelToEdit] = useState<Appel | null>(null);
    const [appelToDelete, setAppelToDelete] = useState<Appel | null>(null);

    const fetchAppels = async () => {
        setLoading(true);
        try {
            const res = await apiClient("/api/appels");
            if (!res.ok) throw new Error("Erreur lors du chargement des appels");
            const data = await res.json();
            setAppels(Array.isArray(data) ? data : []);
        } catch {
            setError("Impossible de charger les appels");
            toast.error("Impossible de charger les appels");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAppels();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const filteredAppels = appels.filter((a) => {
        const search = searchQuery.toLowerCase();
        const nomPrestataire = `${a.prestataire?.nom || ""} ${a.prestataire?.prenom || ""}`.toLowerCase();
        const nomUtilisateur = `${a.utilisateur?.nom || ""} ${a.utilisateur?.prenom || ""}`.toLowerCase();
        return (
            nomPrestataire.includes(search) ||
            nomUtilisateur.includes(search) ||
            (a.motif || "").toLowerCase().includes(search) ||
            (a.commentaire || "").toLowerCase().includes(search)
        );
    });

    const totalPages = Math.max(1, Math.ceil(filteredAppels.length / ITEMS_PER_PAGE));
    const paginatedAppels = filteredAppels.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

    const handleAddAppel = (newAppel: Appel) => {
        setAppels((prev) => [newAppel, ...prev]);
    };

    const handleEditAppel = (updated: Appel) => {
        setAppels((prev) => prev.map((a) => (a.id_appel === updated.id_appel ? updated : a)));
    };

    const handleDeleteAppel = async () => {
        if (!appelToDelete) return;
        try {
            const res = await apiClient(`/api/appels/${appelToDelete.id_appel}`, { method: "DELETE" });
            if (!res.ok) throw new Error("Erreur lors de la suppression");
            setAppels((prev) => prev.filter((a) => a.id_appel !== appelToDelete.id_appel));
            toast.success("Appel supprimé avec succès");
        } catch {
            toast.error("Erreur lors de la suppression de l'appel");
        } finally {
            setAppelToDelete(null);
            setIsDeleteOpen(false);
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">

            {/* En-tête */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
                        <Phone className="w-5 h-5 text-[#d61353]" />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-gray-900 dark:text-white">Appels</h1>
                        <p className="text-xs text-gray-400 dark:text-gray-500">{filteredAppels.length} résultat{filteredAppels.length > 1 ? "s" : ""}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <div className="relative flex-1 sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <Input placeholder="Prestataire, motif..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm" />
                    </div>
                    <button onClick={() => setIsAddOpen(true)} className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap">
                        <Plus className="w-4 h-4" />
                        <span className="hidden sm:inline">Nouvel appel</span>
                        <span className="sm:hidden">+</span>
                    </button>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-16 gap-3">
                        <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
                        <p className="text-sm text-gray-400">Chargement des appels...</p>
                    </div>
                ) : filteredAppels.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 gap-3">
                        <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                            <Phone className="w-7 h-7 text-gray-300 dark:text-gray-500" />
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400">Aucun appel trouvé</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-full tableau-cartes">
                            <thead>
                                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                                    {["Prestataire", "Passé par", "Date & Heure", "Direction", "Motif", "Durée", "Commentaire", "Actions"].map(h => (
                                        <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                                {paginatedAppels.map((a) => (
                                    <tr key={a.id_appel} className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
                                        <td data-titre className="px-4 py-3.5">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-8 h-8 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0">
                                                    <span className="text-xs font-bold text-[#d61353]">{a.prestataire?.nom?.[0]?.toUpperCase() ?? "?"}</span>
                                                </div>
                                                <div>
                                                    <p className="text-sm font-medium text-gray-900 dark:text-white">{a.prestataire ? `${a.prestataire.nom} ${a.prestataire.prenom}` : "-"}</p>
                                                    {a.prestataire?.contact && <p className="text-xs text-gray-400">{a.prestataire.contact}</p>}
                                                </div>
                                            </div>
                                        </td>
                                        <td data-label="Passé par" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300 whitespace-nowrap">
                                            {a.utilisateur ? (
                                                <span className="inline-flex items-center gap-1.5">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-[#d61353]" />
                                                    {a.utilisateur.prenom} {a.utilisateur.nom}
                                                </span>
                                            ) : (
                                                <span className="text-gray-400 italic">-</span>
                                            )}
                                        </td>
                                        <td data-label="Date & Heure" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300 whitespace-nowrap">{formatDate(a.date_appel)}</td>
                                        <td data-label="Direction" className="px-4 py-3.5">
                                            {a.direction === "ENTRANT" ? (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800">
                                                    <PhoneIncoming className="w-3 h-3" /> Entrant
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 ring-1 ring-blue-200 dark:ring-blue-800">
                                                    <PhoneOutgoing className="w-3 h-3" /> Sortant
                                                </span>
                                            )}
                                        </td>
                                        <td data-label="Motif" className="px-4 py-3.5 text-sm text-gray-700 dark:text-gray-300 max-w-[180px] truncate" title={a.motif}>{a.motif}</td>
                                        <td data-label="Durée" className="px-4 py-3.5 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">
                                            {a.duree_minutes ? `${a.duree_minutes} min` : "-"}
                                        </td>
                                        <td data-label="Commentaire" className="px-4 py-3.5 text-sm text-gray-400 max-w-[160px] truncate" title={a.commentaire ?? ""}>{a.commentaire || "-"}</td>
                                        <td data-actions className="px-4 py-3.5">
                                            <div className="flex items-center gap-1.5">
                                                <Link href={`/dashboard/appels/${a.id_appel}`}>
                                                    <button title="Voir" aria-label="Voir" className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition">
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                </Link>
                                                <button title="Modifier" aria-label="Modifier" onClick={() => { setAppelToEdit(a); setIsEditOpen(true); }} className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                                                    <Pencil className="w-4 h-4" />
                                                </button>
                                                <button title="Supprimer" aria-label="Supprimer" onClick={() => { setAppelToDelete(a); setIsDeleteOpen(true); }} className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {totalPages > 1 && <div className="border-t border-gray-100 dark:border-gray-700"><Paginate pages={totalPages} currentPage={page} /></div>}
                    </div>
                )}
            </div>

            <AddAppelModal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} onAddAppel={(appel) => { handleAddAppel(appel); setIsAddOpen(false); }} />
            {appelToEdit && <EditAppelModal isOpen={isEditOpen} onClose={() => { setIsEditOpen(false); setAppelToEdit(null); }} appel={appelToEdit} onEditAppel={(updated) => { handleEditAppel(updated); setIsEditOpen(false); setAppelToEdit(null); }} />}
            <DeleteAppelModal isOpen={isDeleteOpen} onClose={() => { setIsDeleteOpen(false); setAppelToDelete(null); }} onConfirm={handleDeleteAppel} />
        </div>
    );
}
