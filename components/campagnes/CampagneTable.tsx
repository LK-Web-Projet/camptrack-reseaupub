"use client"

import { useCallback, useEffect, useState } from "react"
import { Pencil, Trash2, Plus, Megaphone, Eye, Search } from "lucide-react"
import AddCampagneModal from "@/components/campagnes/AddCampagne"
import EditCampagneModal from "@/components/campagnes/EditCampagne"
import DeleteCampagneModal from "@/components/campagnes/DeleteCampagne"
import Link from "next/link"
import { Paginate } from "../Paginate"
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Input } from "@/components/ui/input"

import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"

interface Campagne {
  id_campagne: string
  nom_campagne: string
  numero_campagne?: string | null
  type_campagne?: string
  status?: string
  date_debut?: string
  date_fin?: string
  client?: { nom?: string; prenom?: string; entreprise?: string; id_client?: string }
  lieu?: { nom?: string; ville?: string; id_lieu?: string }
  service?: { nom?: string; id_service?: string }
  gestionnaire?: { nom?: string; prenom?: string; email?: string; id_user?: string; type_user?: string }
  quantite_service?: number
  nbr_prestataire?: number
  _count?: { affectations?: number }
}

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  EN_COURS:  { label: "En cours",  className: "bg-blue-50  text-blue-700  dark:bg-blue-900/30  dark:text-blue-400  ring-1 ring-blue-200  dark:ring-blue-800" },
  TERMINEE:  { label: "Terminée",  className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800" },
  PLANIFIEE: { label: "Planifiée", className: "bg-amber-50  text-amber-700  dark:bg-amber-900/30  dark:text-amber-400  ring-1 ring-amber-200  dark:ring-amber-800" },
  ANNULEE:   { label: "Annulée",   className: "bg-red-50    text-red-600    dark:bg-red-900/30    dark:text-red-400    ring-1 ring-red-200    dark:ring-red-800" },
};

export default function CampagneTable() {
  const { apiClient, user } = useAuth()
  const isAdmin = user?.type_user === "ADMIN"
  const canEdit = isAdmin || user?.type_user === "SUPERVISEUR_CAMPAGNE"
  const [campagnes, setCampagnes] = useState<Campagne[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [campagneToDelete, setCampagneToDelete] = useState<Campagne | null>(null)
  const [campagneToEdit, setCampagneToEdit] = useState<Campagne | null>(null)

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
    // Ne push l'URL que si la valeur a réellement changé par rapport à l'URL courante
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
  }, [searchInput, pathname, router, searchParam, searchFromUrl]);

  const fetchCampagnes = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), limit: '7' })
      if (searchFromUrl) params.set('search', searchFromUrl);
      const res = await apiClient(`/api/campagnes?${params.toString()}`)

      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as Record<string, string>
        throw new Error(body.error || `Erreur ${res.status}`)
      }
      const data = await res.json()
      setCampagnes(data.campagnes || [])
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err: unknown) {
      console.error("Erreur fetch campagnes:", err)
      const message = err instanceof Error ? err.message : "Erreur lors du chargement des campagnes"
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }, [apiClient, page, searchFromUrl])

  useEffect(() => {
    fetchCampagnes()
  }, [fetchCampagnes])

  // handlers passed to modals: they simply refresh the list
  const handleAddCampagne = () => fetchCampagnes()
  const handleEditCampagne = () => fetchCampagnes()

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">

      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Campagnes</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">{campagnes.length} résultat{campagnes.length > 1 ? "s" : ""}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-60">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Rechercher une campagne..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm"
            />
          </div>
          {isAdmin && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nouvelle campagne</span>
              <span className="sm:hidden">Ajouter</span>
            </button>
          )}
        </div>
      </div>

      {/* Table card */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400 dark:text-gray-500">Chargement des campagnes...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-900/20 flex items-center justify-center">
              <Megaphone className="w-6 h-6 text-red-400" />
            </div>
            <p className="text-sm text-red-500">{error}</p>
          </div>
        ) : campagnes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <Megaphone className="w-7 h-7 text-gray-300 dark:text-gray-500" />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucune campagne trouvée</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {["Campagne", "Type", "Statut", "Période", "Service", "Assignations", "Actions"].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {campagnes.map((campagne) => {
                  const statusCfg = STATUS_CONFIG[campagne.status ?? ""] ?? { label: campagne.status ?? "-", className: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400 ring-1 ring-gray-200" };
                  const assigned = campagne._count?.affectations || 0;
                  const total = campagne.nbr_prestataire || 0;
                  const pct = total > 0 ? Math.round((assigned / total) * 100) : 0;

                  return (
                    <tr key={campagne.id_campagne} className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
                      <td className="px-4 py-3.5">
                        <span className="text-sm font-medium text-gray-900 dark:text-white">{campagne.nom_campagne}</span>
                        {campagne.numero_campagne && (
                          <p className="text-xs font-mono text-gray-400 dark:text-gray-500 mt-0.5">{campagne.numero_campagne}</p>
                        )}
                        {campagne.client?.entreprise && (
                          <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{campagne.client.entreprise}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300 whitespace-nowrap">
                        {campagne.type_campagne ?? "-"}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusCfg.className}`}>
                          {statusCfg.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                        <div>{campagne.date_debut ? new Date(campagne.date_debut).toLocaleDateString("fr-FR") : "-"}</div>
                        <div className="text-gray-400">{campagne.date_fin ? new Date(campagne.date_fin).toLocaleDateString("fr-FR") : "-"}</div>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{campagne.service?.nom ?? "-"}</td>
                      <td className="px-4 py-3.5">
                        {total > 0 ? (
                          <div className="w-32 space-y-1">
                            <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400">
                              <span>{assigned}/{total}</span>
                              <span className="font-semibold">{pct}%</span>
                            </div>
                            <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${pct >= 100 ? "bg-emerald-500" : "bg-[#d61353]"}`}
                                style={{ width: `${Math.min(100, pct)}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <Link href={`/dashboard/campagnes/${campagne.id_campagne}`}>
                            <button title="Voir" className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition">
                              <Eye className="w-4 h-4" />
                            </button>
                          </Link>
                          {canEdit && (
                            <>
                              <button title="Modifier" onClick={() => { setCampagneToEdit(campagne); setIsEditModalOpen(true) }} className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                                <Pencil className="w-4 h-4" />
                              </button>
                              {isAdmin && (
                                <button title="Supprimer" onClick={() => { setCampagneToDelete(campagne); setIsDeleteOpen(true) }} className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {totalPages > 1 && <div className="border-t border-gray-100 dark:border-gray-700"><Paginate pages={totalPages} currentPage={page} /></div>}
          </div>
        )}
      </div>

      <AddCampagneModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onAddCampagne={handleAddCampagne} />
      {campagneToEdit && <EditCampagneModal isOpen={isEditModalOpen} campagne={campagneToEdit as any} onClose={() => setIsEditModalOpen(false)} onEditCampagne={handleEditCampagne} />}
      <DeleteCampagneModal isOpen={isDeleteOpen} campagne={campagneToDelete} onClose={() => { setIsDeleteOpen(false); setCampagneToDelete(null) }} onCampagneUpdated={() => { fetchCampagnes(); setIsDeleteOpen(false); setCampagneToDelete(null) }} />
    </div>
  )
}