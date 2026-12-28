"use client"

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages"
import { useState, useEffect, useCallback } from "react"
import { Plus, Pencil, Trash2, Search, Filter, AlertTriangle, Eye } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Input } from "@/components/ui/input"
import { useSearchParams, useRouter, usePathname } from "next/navigation"
import { Paginate } from "@/components/Paginate"
import Link from "next/link"
import AddDysfonctionnementModal from "./AddDysfonctionnementModal"
import EditDysfonctionnementModal from "./EditDysfonctionnementModal"
import DeleteDysfonctionnementModal from "./DeleteDysfonctionnementModal"

interface Service {
  id_service: string
  nom: string
}

interface Createur {
  id_user: string
  nom: string
  prenom: string
}

interface Dysfonctionnement {
  id_dysfonctionnement: string
  titre: string
  description: string
  statut: "OUVERT" | "EN_COURS" | "RESOLU"
  priorite: "FAIBLE" | "MOYENNE" | "ELEVEE" | "CRITIQUE"
  solution?: string | null
  date_occurrence: string
  date_resolution?: string | null
  service?: Service | null
  createur?: Createur | null
}

const STATUT_LABELS: Record<string, string> = {
  OUVERT: "Ouvert",
  EN_COURS: "En cours",
  RESOLU: "Résolu",
}

const STATUT_COLORS: Record<string, string> = {
  OUVERT: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  EN_COURS: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
  RESOLU: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
}

const PRIORITE_LABELS: Record<string, string> = {
  FAIBLE: "Faible",
  MOYENNE: "Moyenne",
  ELEVEE: "Élevée",
  CRITIQUE: "Critique",
}

const PRIORITE_COLORS: Record<string, string> = {
  FAIBLE: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300",
  MOYENNE: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  ELEVEE: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
  CRITIQUE: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
}

export default function DysfonctionnementTable() {
  const { apiClient, hasPermission } = useAuth()
  // Même permission que PUT/DELETE /api/dysfonctionnements/[id]
  const peutGerer = hasPermission("dysfonctionnements.validation")
  const [dysfonctionnements, setDysfonctionnements] = useState<Dysfonctionnement[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [totalPages, setTotalPages] = useState(1)
  const [showFilters, setShowFilters] = useState(false)

  // Filtres
  const [filterStatut, setFilterStatut] = useState("")
  const [filterPriorite, setFilterPriorite] = useState("")
  const [filterService, setFilterService] = useState("")

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [selected, setSelected] = useState<Dysfonctionnement | null>(null)

  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const page = parseInt(searchParams?.get("page") || "1")
  const searchFromUrl = searchParams?.get("search") || ""
  const [searchInput, setSearchInput] = useState(searchFromUrl)

  useEffect(() => {
    if (searchInput === searchFromUrl) return
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams?.toString())
      if (searchInput) {
        params.set("search", searchInput)
      } else {
        params.delete("search")
      }
      params.set("page", "1")
      router.push(`${pathname}?${params.toString()}`)
    }, 400)
    return () => clearTimeout(timer)
  }, [searchInput, searchFromUrl, searchParams, pathname, router])

  useEffect(() => {
    const fetchServices = async () => {
      try {
        const tous = await chargerToutesLesPages<any>(apiClient, "/api/services", "services")
        if (tous) setServices(tous)
      } catch (err) {
        console.error("Erreur services:", err)
      }
    }
    fetchServices()
  }, [apiClient])

  const fetchDysfonctionnements = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "10",
        ...(searchFromUrl && { search: searchFromUrl }),
        ...(filterStatut && { statut: filterStatut }),
        ...(filterPriorite && { priorite: filterPriorite }),
        ...(filterService && { id_service: filterService }),
      })
      const res = await apiClient(`/api/dysfonctionnements?${params.toString()}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as Record<string, unknown>
        throw new Error(typeof body?.error === "string" ? body.error : `Erreur ${res.status}`)
      }
      const data = await res.json()
      setDysfonctionnements(data.dysfonctionnements || [])
      setTotalPages(data?.pagination?.totalPages || 1)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erreur lors du chargement"
      setError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }, [apiClient, page, searchFromUrl, filterStatut, filterPriorite, filterService])

  useEffect(() => {
    fetchDysfonctionnements()
  }, [fetchDysfonctionnements])

  const handleResetFilters = () => {
    setSearchInput("")
    setFilterStatut("")
    setFilterPriorite("")
    setFilterService("")
    router.push(pathname)
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">

      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Dysfonctionnements</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">{dysfonctionnements.length} signalement{dysfonctionnements.length > 1 ? "s" : ""}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-52">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Rechercher..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="pl-9 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm" />
          </div>
          <button onClick={() => setShowFilters(!showFilters)} className={`flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium transition border ${showFilters ? "bg-[#d61353]/10 text-[#d61353] border-[#d61353]/30" : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700"}`}>
            <Filter className="w-4 h-4" />
            Filtres
          </button>
          <button onClick={() => setIsAddOpen(true)} className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap">
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Signaler</span>
            <span className="sm:hidden">+</span>
          </button>
        </div>
      </div>

      {/* Filtres */}
      {showFilters && (
        <div className="mb-4 p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { label: "Statut", value: filterStatut, onChange: setFilterStatut, options: [["", "Tous les statuts"], ["OUVERT", "Ouvert"], ["EN_COURS", "En cours"], ["RESOLU", "Résolu"]] },
              { label: "Priorité", value: filterPriorite, onChange: setFilterPriorite, options: [["", "Toutes les priorités"], ["FAIBLE", "Faible"], ["MOYENNE", "Moyenne"], ["ELEVEE", "Élevée"], ["CRITIQUE", "Critique"]] },
            ].map(({ label, value, onChange, options }) => (
              <div key={label}>
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">{label}</label>
                <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30">
                  {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            ))}
            <div>
              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Service</label>
              <select value={filterService} onChange={(e) => setFilterService(e.target.value)} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30">
                <option value="">Tous les services</option>
                {services.map((s) => <option key={s.id_service} value={s.id_service}>{s.nom}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end mt-3">
            <button onClick={handleResetFilters} className="text-xs text-gray-500 dark:text-gray-400 hover:text-[#d61353] transition px-3 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">
              Réinitialiser les filtres
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400">Chargement...</p>
          </div>
        ) : dysfonctionnements.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7 text-gray-300 dark:text-gray-500" />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucun dysfonctionnement enregistré</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full tableau-cartes">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {["Problème", "Service", "Statut", "Priorité", "Date", "Actions"].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {dysfonctionnements.map((d) => (
                  <tr key={d.id_dysfonctionnement} className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
                    <td data-titre className="px-4 py-3.5 max-w-[220px]">
                      <p className="text-sm font-medium text-gray-900 dark:text-white truncate" title={d.titre}>{d.titre}</p>
                      <p className="text-xs text-gray-400 truncate mt-0.5" title={d.description}>{d.description}</p>
                    </td>
                    <td data-label="Service" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{d.service?.nom ?? <span className="text-gray-400">—</span>}</td>
                    <td data-label="Statut" className="px-4 py-3.5">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUT_COLORS[d.statut]}`}>{STATUT_LABELS[d.statut]}</span>
                    </td>
                    <td data-label="Priorité" className="px-4 py-3.5">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${PRIORITE_COLORS[d.priorite]}`}>{PRIORITE_LABELS[d.priorite]}</span>
                    </td>
                    <td data-label="Date" className="px-4 py-3.5 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">
                      {new Date(d.date_occurrence).toLocaleDateString("fr-FR")}
                    </td>
                    <td data-actions className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <Link href={`/dysfonctionnements/${d.id_dysfonctionnement}`}>
                          <button title="Voir" aria-label="Voir" className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition">
                            <Eye className="w-4 h-4" />
                          </button>
                        </Link>
                        {peutGerer && (<>
                        <button title="Modifier" aria-label="Modifier" onClick={() => { setSelected(d); setIsEditOpen(true) }} className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button title="Supprimer" aria-label="Supprimer" onClick={() => { setSelected(d); setIsDeleteOpen(true) }} className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                          <Trash2 className="w-4 h-4" />
                        </button>
                        </>)}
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

      <AddDysfonctionnementModal isOpen={isAddOpen} services={services} onClose={() => setIsAddOpen(false)} onSuccess={() => { setIsAddOpen(false); fetchDysfonctionnements() }} />
      {selected && <EditDysfonctionnementModal isOpen={isEditOpen} dysfonctionnement={selected} services={services} onClose={() => { setIsEditOpen(false); setSelected(null) }} onSuccess={() => { setIsEditOpen(false); setSelected(null); fetchDysfonctionnements() }} />}
      {selected && <DeleteDysfonctionnementModal isOpen={isDeleteOpen} dysfonctionnement={selected} onClose={() => { setIsDeleteOpen(false); setSelected(null) }} onSuccess={() => { setIsDeleteOpen(false); setSelected(null); fetchDysfonctionnements() }} />}
    </div>
  )
}
