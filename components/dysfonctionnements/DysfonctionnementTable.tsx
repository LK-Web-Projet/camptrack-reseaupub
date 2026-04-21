"use client"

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
  const { apiClient } = useAuth()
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
  }, [searchInput])

  useEffect(() => {
    const fetchServices = async () => {
      try {
        const res = await apiClient("/api/services?page=1&limit=100")
        if (res.ok) {
          const data = await res.json()
          setServices(data.services || [])
        }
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
    <div className="p-6 text-gray-900 dark:text-white">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row items-center justify-between mb-6 bg-white dark:bg-gray-900 p-4 rounded-2xl shadow-md border border-gray-100 dark:border-gray-800">
        <div className="flex items-center gap-2 text-[#d61353]">
          <AlertTriangle className="w-6 h-6" />
          <h1 className="text-xl sm:text-2xl font-bold">Gestion des dysfonctionnements</h1>
        </div>
        <button
          onClick={() => setIsAddOpen(true)}
          className="flex items-center gap-2 bg-[#d61353] text-white px-3 py-2 md:px-4 md:py-2 rounded-lg hover:bg-[#b01044] transition text-sm md:text-base mt-3 sm:mt-0"
        >
          <Plus className="w-4 h-4 md:w-5 md:h-5" />
          <span>Signaler un problème</span>
        </button>
      </div>

      {/* RECHERCHE + FILTRES */}
      <div className="w-full flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" />
          <Input
            placeholder="Rechercher..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9 w-[220px] bg-white dark:bg-gray-800"
          />
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className="flex items-center gap-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 px-4 py-2 rounded-lg transition"
        >
          <Filter className="w-4 h-4" />
          <span>{showFilters ? "Masquer les filtres" : "Afficher les filtres"}</span>
        </button>
      </div>

      {showFilters && (
        <div className="mb-4 p-4 bg-gray-50 dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Statut</label>
              <select
                value={filterStatut}
                onChange={(e) => setFilterStatut(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]"
              >
                <option value="">-- Tous les statuts --</option>
                <option value="OUVERT">Ouvert</option>
                <option value="EN_COURS">En cours</option>
                <option value="RESOLU">Résolu</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Priorité</label>
              <select
                value={filterPriorite}
                onChange={(e) => setFilterPriorite(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]"
              >
                <option value="">-- Toutes les priorités --</option>
                <option value="FAIBLE">Faible</option>
                <option value="MOYENNE">Moyenne</option>
                <option value="ELEVEE">Élevée</option>
                <option value="CRITIQUE">Critique</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Service</label>
              <select
                value={filterService}
                onChange={(e) => setFilterService(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]"
              >
                <option value="">-- Tous les services --</option>
                {services.map((s) => (
                  <option key={s.id_service} value={s.id_service}>{s.nom}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              onClick={handleResetFilters}
              className="bg-gray-300 dark:bg-gray-600 hover:bg-gray-400 dark:hover:bg-gray-500 text-gray-800 dark:text-white px-4 py-2 rounded-lg transition"
            >
              Réinitialiser
            </button>
          </div>
        </div>
      )}

      {/* TABLEAU */}
      <div className="overflow-x-auto bg-white dark:bg-gray-900 rounded-2xl shadow-lg border border-gray-100 dark:border-gray-800">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-10">
            <div className="w-10 h-10 border-4 border-[#d61353]/30 border-t-[#d61353] rounded-full animate-spin"></div>
            <p className="mt-3 text-gray-600 dark:text-gray-300 font-medium">Chargement...</p>
          </div>
        ) : error ? (
          <div className="text-center text-red-500 py-8">{error}</div>
        ) : dysfonctionnements.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <AlertTriangle className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p>Aucun dysfonctionnement enregistré</p>
          </div>
        ) : (
          <div>
            <table className="min-w-full border-collapse">
              <thead>
                <tr className="bg-gray-50 dark:bg-gray-800">
                  <th className="px-4 py-3 text-xs font-semibold text-left">Titre</th>
                  <th className="px-4 py-3 text-xs font-semibold text-left">Service</th>
                  <th className="px-4 py-3 text-xs font-semibold text-left">Statut</th>
                  <th className="px-4 py-3 text-xs font-semibold text-left">Priorité</th>
                  <th className="px-4 py-3 text-xs font-semibold text-left">Solution</th>
                  <th className="px-4 py-3 text-xs font-semibold text-left">Date</th>
                  <th className="px-4 py-3 text-xs font-semibold text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {dysfonctionnements.map((d) => (
                  <tr key={d.id_dysfonctionnement} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                    <td className="px-4 py-3 text-sm font-medium max-w-[200px]">
                      <div className="truncate" title={d.titre}>{d.titre}</div>
                      <div className="text-xs text-gray-400 truncate max-w-[180px]" title={d.description}>
                        {d.description}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm">{d.service?.nom ?? <span className="text-gray-400">—</span>}</td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${STATUT_COLORS[d.statut]}`}>
                        {STATUT_LABELS[d.statut]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${PRIORITE_COLORS[d.priorite]}`}>
                        {PRIORITE_LABELS[d.priorite]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm max-w-[180px]">
                      {d.solution ? (
                        <div className="truncate text-green-600 dark:text-green-400" title={d.solution}>
                          {d.solution}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-xs italic">Pas encore de solution</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {new Date(d.date_occurrence).toLocaleDateString("fr-FR")}
                    </td>
                    <td className="px-4 py-3 text-sm text-center">
                      <div className="flex justify-center gap-2">
                        <Link href={`/dysfonctionnements/${d.id_dysfonctionnement}`}>
                          <button
                            className="p-2 rounded-lg bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 hover:bg-green-100 transition"
                            title="Voir les détails"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </Link>
                        <button
                          onClick={() => { setSelected(d); setIsEditOpen(true) }}
                          className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 transition"
                          title="Modifier / Résoudre"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => { setSelected(d); setIsDeleteOpen(true) }}
                          className="p-2 rounded-lg bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 hover:bg-red-100 transition"
                          title="Supprimer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {totalPages > 1 && <Paginate pages={totalPages} currentPage={page} />}
          </div>
        )}
      </div>

      {/* MODALS */}
      <AddDysfonctionnementModal
        isOpen={isAddOpen}
        services={services}
        onClose={() => setIsAddOpen(false)}
        onSuccess={() => { setIsAddOpen(false); fetchDysfonctionnements() }}
      />

      {selected && (
        <EditDysfonctionnementModal
          isOpen={isEditOpen}
          dysfonctionnement={selected}
          services={services}
          onClose={() => { setIsEditOpen(false); setSelected(null) }}
          onSuccess={() => { setIsEditOpen(false); setSelected(null); fetchDysfonctionnements() }}
        />
      )}

      {selected && (
        <DeleteDysfonctionnementModal
          isOpen={isDeleteOpen}
          dysfonctionnement={selected}
          onClose={() => { setIsDeleteOpen(false); setSelected(null) }}
          onSuccess={() => { setIsDeleteOpen(false); setSelected(null); fetchDysfonctionnements() }}
        />
      )}
    </div>
  )
}
