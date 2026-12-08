"use client";

import { useEffect, useState } from "react";
import { Pencil, Trash2, Plus, MapPin, Search } from "lucide-react";
import AddLieuModal from "./AddLieu";
import EditLieuModal from "./EditLieu";
import DeleteLieuModal from "./DeleteLieu";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { Paginate } from "../Paginate";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Input } from "@/components/ui/input"
import { lieuTypeLabel } from "@/lib/constants/lieuTypes";

export type Lieu = {
  id_lieu: string;
  nom: string;
  ville: string;
  type?: string | null;
  created_at: string;
  _count?: { campagnes: number };
};

export default function LieuTable() {
  const { apiClient } = useAuth();

  const [lieux, setLieux] = useState<Lieu[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [lieuToEdit, setLieuToEdit] = useState<Lieu | null>(null);
  const [lieuToDelete, setLieuToDelete] = useState<Lieu | null>(null);

  const searchParam = useSearchParams();
  const page = parseInt(searchParam?.get("page") || "1");
  const searchFromUrl = searchParam?.get("search") || "";
  const [totalPages, setTotalPages] = useState(1);
  const router = useRouter();
  const pathname = usePathname();

  // État local de la searchbar
  const [searchInput, setSearchInput] = useState(searchFromUrl);

  // Debounce : mettre à jour l'URL 400ms après la dernière frappe
  useEffect(() => {
    if (searchInput === searchFromUrl) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParam?.toString());
      if (searchInput) {
        params.set("search", searchInput);
      } else {
        params.delete("search");
      }
      params.set("page", "1");
      router.push(`${pathname}?${params.toString()}`);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput, searchFromUrl, searchParam, pathname, router]);

  // Recharger les lieux depuis l'API
  const fetchLieux = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "7");
      if (searchFromUrl) params.set("search", searchFromUrl);
      const res = await apiClient(`/api/lieux?${params.toString()}`);

      if (!res.ok) throw new Error("Erreur API");

      const data = await res.json();
      setLieux(data.lieux || []);
      setTotalPages(data?.pagination?.totalPages || 1);

    } catch (error) {
      console.error("Erreur API :", error);
      toast.error("Impossible de charger les lieux");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLieux();
  }, [apiClient, page, searchFromUrl]);



  const { hasPermission } = useAuth()
  const peutCreer = hasPermission("lieux.ecriture")
  const peutModifier = hasPermission("lieux.modification")
  const peutSupprimer = hasPermission("lieux.suppression")

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Lieux</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">{lieux.length} résultat{lieux.length > 1 ? "s" : ""}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-60">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Rechercher un lieu..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="pl-9 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm" />
          </div>
          {peutCreer && (
            <button onClick={() => setIsAddModalOpen(true)} className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap">
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nouveau lieu</span>
              <span className="sm:hidden">Ajouter</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400">Chargement des lieux...</p>
          </div>
        ) : lieux.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <MapPin className="w-7 h-7 text-gray-300 dark:text-gray-500" />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucun lieu trouvé</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full tableau-cartes">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {["Lieu", "Ville", "Type", "Campagnes", "Créé le", "Actions"].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {lieux.map((lieu) => (
                  <tr key={lieu.id_lieu} className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
                    <td data-titre className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4 text-emerald-500" />
                        </div>
                        <span className="text-sm font-medium text-gray-900 dark:text-white">{lieu.nom}</span>
                      </div>
                    </td>
                    <td data-label="Ville" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{lieu.ville}</td>
                    <td data-label="Type" className="px-4 py-3.5">
                      {lieu.type ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
                          {lieuTypeLabel(lieu.type)}
                        </span>
                      ) : <span className="text-xs text-gray-300">—</span>}
                    </td>
                    <td data-label="Campagnes" className="px-4 py-3.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400">
                        {lieu._count?.campagnes ?? 0}
                      </span>
                    </td>
                    <td data-label="Créé le" className="px-4 py-3.5 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">
                      {new Date(lieu.created_at).toLocaleDateString("fr-FR")}
                    </td>
                    <td data-actions className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                          {peutModifier && (
                          <button title="Modifier" aria-label="Modifier" onClick={() => { setLieuToEdit(lieu); setIsEditModalOpen(true); }} className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                            <Pencil className="w-4 h-4" />
                          </button>
                          )}
                          {peutSupprimer && (
                          <button title="Supprimer" aria-label="Supprimer" onClick={() => { setLieuToDelete(lieu); setIsDeleteModalOpen(true); }} className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                            <Trash2 className="w-4 h-4" />
                          </button>
                          )}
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

      <AddLieuModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} onLieuUpdated={fetchLieux} />
      {lieuToEdit && <EditLieuModal isOpen={isEditModalOpen} onClose={() => { setIsEditModalOpen(false); setLieuToEdit(null); }} lieu={lieuToEdit} onLieuUpdated={fetchLieux} />}
      {lieuToDelete && <DeleteLieuModal isOpen={isDeleteModalOpen} onClose={() => { setIsDeleteModalOpen(false); setLieuToDelete(null); }} lieu={lieuToDelete} onLieuUpdated={fetchLieux} />}
    </div>
  );
}
