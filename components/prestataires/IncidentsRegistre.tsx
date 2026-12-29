"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { toast } from "react-toastify"
import { useAuth } from "@/app/context/AuthContext"
import { Paginate } from "@/components/Paginate"
import { AlertTriangle, Search, User, Calendar, Camera, Eye, X, Plus } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import PrestatairesBreadcrumb from "@/components/prestataires/PrestatairesBreadcrumb"
import GraviteBadge, { type GraviteIncident } from "@/components/prestataires/GraviteBadge"
import AddIncidentModal from "@/components/prestataires/AddIncidentModal"

interface IncidentPhoto { id_photo: string; url: string }
interface Incident {
  id_incident: string
  date_incident: string
  commentaire: string
  gravite: GraviteIncident
  type_incident: { id_type_incident: string; nom: string }
  photos: IncidentPhoto[]
  prestataire: { id_prestataire: string; nom: string; prenom: string }
}

export default function IncidentsRegistre() {
  const { apiClient } = useAuth()
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [recherche, setRecherche] = useState("")
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const router = useRouter()
  const pathname = usePathname()
  const page = Math.max(1, parseInt(useSearchParams()?.get("page") || "1") || 1)
  // Une réponse arrivée après une demande plus récente est ignorée
  const demande = useRef(0)
  const [detail, setDetail] = useState<Incident | null>(null)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [showAddModal, setShowAddModal] = useState(false)

  // Recherche faite par le serveur, sur tous les incidents, 400 ms après la dernière frappe
  useEffect(() => {
    if (search === recherche) return
    const minuterie = setTimeout(() => {
      setRecherche(search)
      if (page !== 1) router.replace(`${pathname}?page=1`)
    }, 400)
    return () => clearTimeout(minuterie)
  }, [search, recherche, page, pathname, router])

  const fetchIncidents = useCallback(async () => {
    const numero = ++demande.current
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20", search: recherche })
      const res = await apiClient(`/api/incidents?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      if (numero !== demande.current) return
      const pages = Math.max(1, data.pagination.totalPages)
      setIncidents(data.incidents)
      setTotal(data.pagination.total)
      setTotalPages(pages)
      if (page > pages) router.replace(`${pathname}?page=${pages}`)
    } catch {
      if (numero === demande.current) toast.error("Impossible de charger les incidents")
    } finally {
      if (numero === demande.current) setLoading(false)
    }
  }, [apiClient, page, recherche, pathname, router])

  useEffect(() => { fetchIncidents() }, [fetchIncidents])

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">
      <PrestatairesBreadcrumb items={[{ label: "Prestataires", href: "/prestataires" }, { label: "Incidents déclarés" }]} />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Incidents déclarés</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">
              {total} incident{total > 1 ? "s" : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Prestataire ou type d'incident..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm"
            />
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Déclarer un incident</span>
            <span className="sm:hidden">Déclarer</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-7 h-7 border-4 border-amber-500/20 border-t-amber-500 rounded-full animate-spin" />
        </div>
      ) : incidents.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-2 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700">
          <AlertTriangle className="w-10 h-10 text-gray-200 dark:text-gray-600" />
          <p className="text-sm text-gray-400">
            {recherche ? "Aucun incident ne correspond à cette recherche" : "Aucun incident déclaré pour le moment"}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {incidents.map((inc) => (
            <div key={inc.id_incident} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4 flex items-start justify-between gap-4 flex-wrap">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  <GraviteBadge gravite={inc.gravite} />
                  <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300 ring-1 ring-gray-200 dark:ring-gray-600">
                    {inc.type_incident.nom}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-gray-400">
                    <Calendar className="w-3 h-3" /> {new Date(inc.date_incident).toLocaleDateString("fr-FR")}
                  </span>
                  {inc.photos.length > 0 && (
                    <span className="flex items-center gap-1 text-xs text-gray-400">
                      <Camera className="w-3 h-3" /> {inc.photos.length}
                    </span>
                  )}
                </div>
                <Link
                  href={`/prestataires/${inc.prestataire.id_prestataire}`}
                  className="flex items-center gap-1.5 text-sm font-semibold text-gray-800 dark:text-white hover:text-[#d61353] transition w-fit"
                >
                  <User className="w-3.5 h-3.5 text-gray-400" /> {inc.prestataire.prenom} {inc.prestataire.nom}
                </Link>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 truncate">{inc.commentaire}</p>
              </div>
              <button
                onClick={() => setDetail(inc)}
                className="flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-medium border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition shrink-0"
              >
                <Eye className="w-3.5 h-3.5" /> Voir plus
              </button>
            </div>
          ))}
          {totalPages > 1 && <Paginate pages={totalPages} currentPage={page} />}
        </div>
      )}

      <Dialog open={!!detail} onOpenChange={(open) => !open && setDetail(null)}>
        <DialogContent className="sm:max-w-lg bg-white dark:bg-gray-800">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-gray-800 dark:text-white">
                  <AlertTriangle className="w-5 h-5 text-amber-500" /> {detail.type_incident.nom}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <GraviteBadge gravite={detail.gravite} />
                <div className="flex items-center justify-between text-sm">
                  <Link
                    href={`/prestataires/${detail.prestataire.id_prestataire}`}
                    className="flex items-center gap-1.5 font-semibold text-gray-800 dark:text-white hover:text-[#d61353] transition"
                  >
                    <User className="w-4 h-4 text-gray-400" /> {detail.prestataire.prenom} {detail.prestataire.nom}
                  </Link>
                  <span className="flex items-center gap-1.5 text-gray-400">
                    <Calendar className="w-4 h-4" /> {new Date(detail.date_incident).toLocaleDateString("fr-FR")}
                  </span>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-wrap">{detail.commentaire}</p>
                {detail.photos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {detail.photos.map((p) => (
                      <button key={p.id_photo} type="button" onClick={() => setLightboxUrl(p.url)}
                        className="aspect-square rounded-lg overflow-hidden border border-gray-200 dark:border-gray-600 cursor-zoom-in">
                        <img src={p.url} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {lightboxUrl && (
        <div
          className="fixed inset-0 bg-black/80 z-[60] flex items-center justify-center p-6"
          onClick={() => setLightboxUrl(null)}
        >
          <button className="absolute top-4 right-4 text-white/80 hover:text-white" onClick={() => setLightboxUrl(null)}>
            <X className="w-6 h-6" />
          </button>
          <img src={lightboxUrl} alt="" className="max-w-full max-h-full rounded-lg object-contain" />
        </div>
      )}

      <AddIncidentModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onIncidentAdded={fetchIncidents}
      />
    </div>
  )
}
