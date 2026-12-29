"use client"

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages"
import { useState, useEffect, useCallback } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { useSearchParams, useRouter, usePathname } from "next/navigation"
import { Search, Filter, ImageIcon, Calendar, MapPin, Megaphone, User, X, Pencil, Trash2, Eye } from "lucide-react"
import { Paginate } from "@/components/Paginate"
import { format } from "date-fns"
import { fr } from "date-fns/locale"
import { toast } from "react-toastify"

interface Campagne { id_campagne: string; nom_campagne: string; id_campagne_parent?: string | null }
interface Saisie {
  id_saisie:  string
  lieu_nom:   string
  lieu_ville: string | null
  objet:      string | null
  date_prise: string
  created_at: string
  urls:       string[]
  campagne:   { id_campagne: string; nom_campagne: string }
  auteur:     { id_user: string; nom: string; prenom: string }
}

export default function PhotoTerrainHistorique() {
  const { apiClient, user, isAdmin, hasPermission } = useAuth()
  const searchParams = useSearchParams()
  const router  = useRouter()
  const pathname = usePathname()

  const page = parseInt(searchParams?.get("pt_page") || "1")

  const [saisies,       setSaisies]       = useState<Saisie[]>([])
  const [campagnes,     setCampagnes]     = useState<Campagne[]>([])
  const [loading,       setLoading]       = useState(false)
  const [totalPages,    setTotalPages]    = useState(1)
  const [showFilters,   setShowFilters]   = useState(false)

  // États modaux
  const [lightbox,      setLightbox]      = useState<{ saisie: Saisie; imgIndex: number } | null>(null)
  const [editModal,     setEditModal]     = useState<Saisie | null>(null)
  const [deleteModal,   setDeleteModal]   = useState<Saisie | null>(null)
  const [deleting,      setDeleting]      = useState(false)
  const [editSaving,    setEditSaving]    = useState(false)

  // Filtres
  const [filterCampagne, setFilterCampagne] = useState("")
  const [filterLieu,     setFilterLieu]     = useState("")
  const [filterDebut,    setFilterDebut]    = useState("")
  const [filterFin,      setFilterFin]      = useState("")
  const [searchInput,    setSearchInput]    = useState("")

  // Champs édition
  const [editLieuNom,   setEditLieuNom]   = useState("")
  const [editLieuVille, setEditLieuVille] = useState("")
  const [editObjet,     setEditObjet]     = useState("")
  const [editDatePrise, setEditDatePrise] = useState("")

  function setPage(p: number) {
    const params = new URLSearchParams(searchParams?.toString())
    params.set("pt_page", String(p))
    router.push(`${pathname}?${params.toString()}`)
  }

  useEffect(() => {
    chargerToutesLesPages<any>(apiClient, "/api/campagnes", "campagnes")
      .then(toutes => { if (toutes) setCampagnes(toutes.filter((c: Campagne) => !c.id_campagne_parent)) }).catch(() => {})
  }, [apiClient])

  const fetchSaisies = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" })
      if (filterCampagne)           params.set("id_campagne", filterCampagne)
      if (filterLieu || searchInput) params.set("lieu_nom", filterLieu || searchInput)
      if (filterDebut)              params.set("date_debut", filterDebut)
      if (filterFin)                params.set("date_fin",   filterFin)

      const res = await apiClient(`/api/photos-terrain?${params}`)
      if (res.ok) {
        const data = await res.json()
        setSaisies(data.saisies.map((s: Saisie) => ({
          ...s,
          urls: Array.isArray(s.urls) ? s.urls : JSON.parse(s.urls as unknown as string),
        })))
        setTotalPages(data.totalPages)
      }
    } catch {} finally { setLoading(false) }
  }, [apiClient, page, filterCampagne, filterLieu, searchInput, filterDebut, filterFin])

  useEffect(() => { fetchSaisies() }, [fetchSaisies])

  function resetFilters() {
    setFilterCampagne(""); setFilterLieu(""); setFilterDebut(""); setFilterFin(""); setSearchInput(""); setPage(1)
  }

  async function handleDelete() {
    if (!deleteModal) return
    setDeleting(true)
    try {
      const res = await apiClient(`/api/photos-terrain/${deleteModal.id_saisie}`, { method: "DELETE" })
      if (res.ok) { toast.success("Saisie supprimée"); setDeleteModal(null); fetchSaisies() }
      else        { toast.error((await res.json()).message || "Erreur suppression") }
    } catch { toast.error("Erreur réseau") }
    finally  { setDeleting(false) }
  }

  function openEdit(s: Saisie) {
    setEditLieuNom(s.lieu_nom)
    setEditLieuVille(s.lieu_ville || "")
    setEditObjet(s.objet || "")
    setEditDatePrise(format(new Date(s.date_prise), "yyyy-MM-dd"))
    setEditModal(s)
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editModal) return
    if (!editLieuNom.trim()) { toast.error("Le lieu est requis"); return }
    setEditSaving(true)
    try {
      const res = await apiClient(`/api/photos-terrain/${editModal.id_saisie}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lieu_nom: editLieuNom.trim(), lieu_ville: editLieuVille.trim() || null, objet: editObjet.trim() || null, date_prise: editDatePrise }),
      })
      if (res.ok) { toast.success("Saisie mise à jour"); setEditModal(null); fetchSaisies() }
      else        { toast.error((await res.json()).message || "Erreur mise à jour") }
    } catch { toast.error("Erreur réseau") }
    finally  { setEditSaving(false) }
  }

  const hasFilters  = filterCampagne || filterDebut || filterFin

  const INPUT_CLS = "w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"

  return (
    <>
      {/* Barre de contrôle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="text" placeholder="Rechercher par lieu…" value={searchInput}
              onChange={e => { setSearchInput(e.target.value); setPage(1) }}
              className="w-full pl-9 pr-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 h-9" />
          </div>
          <button onClick={() => setShowFilters(v => !v)}
            className={`flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium transition border ${showFilters || hasFilters ? "bg-[#d61353]/10 text-[#d61353] border-[#d61353]/30" : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700"}`}>
            <Filter className="w-4 h-4" />Filtres
          </button>
          {hasFilters && (
            <button onClick={resetFilters} className="flex items-center gap-1 text-xs text-gray-400 hover:text-[#d61353] transition px-2 h-9">
              <X className="w-3 h-3" />Réinitialiser
            </button>
          )}
        </div>
        <span className="text-xs text-gray-400 dark:text-gray-500">{saisies.length} saisie(s)</span>
      </div>

      {/* Filtres */}
      {showFilters && (
        <div className="mb-4 p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Campagne</label>
              <select value={filterCampagne} onChange={e => { setFilterCampagne(e.target.value); setPage(1) }} className={INPUT_CLS}>
                <option value="">Toutes les campagnes</option>
                {campagnes.map(c => <option key={c.id_campagne} value={c.id_campagne}>{c.nom_campagne}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Date de début</label>
              <input type="date" value={filterDebut} onChange={e => { setFilterDebut(e.target.value); setPage(1) }} className={INPUT_CLS} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Date de fin</label>
              <input type="date" value={filterFin} onChange={e => { setFilterFin(e.target.value); setPage(1) }} className={INPUT_CLS} />
            </div>
          </div>
          <div className="flex justify-end mt-3">
            <button onClick={resetFilters} className="text-xs text-gray-500 hover:text-[#d61353] transition px-3 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">
              Réinitialiser les filtres
            </button>
          </div>
        </div>
      )}

      {/* Liste */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400">Chargement…</p>
          </div>
        ) : saisies.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <ImageIcon className="w-7 h-7 text-gray-300 dark:text-gray-500" />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucune saisie trouvée</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50 dark:divide-gray-700/50">
            {saisies.map(saisie => {
              const urls = Array.isArray(saisie.urls) ? saisie.urls : []
              const canEdit = isAdmin || (hasPermission("photos_terrain.modification") && saisie.auteur.id_user === user?.id_user)
              return (
                <div key={saisie.id_saisie} className="flex flex-col sm:flex-row gap-3 p-4 hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
                  {/* Vignettes */}
                  <div className="flex gap-1.5 shrink-0">
                    {urls.slice(0, 2).map((url, i) => (
                      <div key={i} className="relative cursor-pointer" onClick={() => setLightbox({ saisie, imgIndex: i })}>
                        <img src={url} alt="" className="w-20 h-20 object-cover rounded-lg border border-gray-100 dark:border-gray-600 hover:opacity-90 transition" />
                      </div>
                    ))}
                    {urls.length > 2 && (
                      <button onClick={() => setLightbox({ saisie, imgIndex: 2 })}
                        className="w-20 h-20 rounded-lg bg-gray-100 dark:bg-gray-700 flex flex-col items-center justify-center border border-gray-100 dark:border-gray-600 hover:bg-gray-200 dark:hover:bg-gray-600 transition">
                        <Eye className="w-4 h-4 text-gray-400 mb-1" />
                        <span className="text-xs text-gray-500">+{urls.length - 2}</span>
                      </button>
                    )}
                  </div>

                  {/* Infos */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#d61353] shrink-0" />
                          <span className="text-sm font-medium text-gray-800 dark:text-white truncate">
                            {saisie.lieu_nom}{saisie.lieu_ville ? `, ${saisie.lieu_ville}` : ""}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Megaphone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="text-xs text-gray-500 truncate">{saisie.campagne.nom_campagne}</span>
                        </div>
                        {saisie.objet && (
                          <p className="text-xs text-gray-400 italic truncate">{saisie.objet}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400 pt-0.5">
                          <span className="flex items-center gap-1">
                            <User className="w-3 h-3" />{saisie.auteur.prenom} {saisie.auteur.nom}
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            <span title={`Enregistré le ${format(new Date(saisie.created_at), "dd/MM/yyyy HH:mm")}`}>
                              {format(new Date(saisie.date_prise), "dd MMM yyyy", { locale: fr })}
                            </span>
                          </span>
                          <span className="bg-[#d61353]/10 text-[#d61353] px-1.5 py-0.5 rounded text-xs font-semibold">
                            {urls.length} photo{urls.length > 1 ? "s" : ""}
                          </span>
                        </div>
                      </div>

                      {/* Actions */}
                      {canEdit && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button onClick={() => openEdit(saisie)} title="Modifier"
                            className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button onClick={() => setDeleteModal(saisie)} title="Supprimer"
                            className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
        {totalPages > 1 && (
          <div className="border-t border-gray-100 dark:border-gray-700">
            <Paginate pages={totalPages} currentPage={page} />
          </div>
        )}
      </div>

      {/* ── Lightbox ── */}
      {lightbox && (
        <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4" onClick={() => setLightbox(null)}>
          <div className="relative max-w-3xl w-full" onClick={e => e.stopPropagation()}>
            <img src={lightbox.saisie.urls[lightbox.imgIndex]} alt=""
              className="w-full max-h-[70vh] object-contain rounded-xl" />
            <div className="mt-3 bg-white/10 backdrop-blur rounded-xl p-3 text-white text-sm flex items-center justify-between">
              <div>
                <p className="font-medium">{lightbox.saisie.lieu_nom}{lightbox.saisie.lieu_ville ? `, ${lightbox.saisie.lieu_ville}` : ""}</p>
                <p className="text-white/60 text-xs mt-0.5">{lightbox.saisie.campagne.nom_campagne}</p>
                <p className="text-white/50 text-xs mt-0.5">
                  Prise le {format(new Date(lightbox.saisie.date_prise), "dd MMMM yyyy", { locale: fr })}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {lightbox.imgIndex > 0 && (
                  <button onClick={() => setLightbox(l => l ? { ...l, imgIndex: l.imgIndex - 1 } : null)}
                    className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs transition">‹ Préc.</button>
                )}
                <span className="text-xs text-white/60">{lightbox.imgIndex + 1} / {lightbox.saisie.urls.length}</span>
                {lightbox.imgIndex < lightbox.saisie.urls.length - 1 && (
                  <button onClick={() => setLightbox(l => l ? { ...l, imgIndex: l.imgIndex + 1 } : null)}
                    className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs transition">Suiv. ›</button>
                )}
                <button onClick={() => setLightbox(null)} className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs transition">Fermer</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Édition ── */}
      {editModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full p-6 max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-gray-900 dark:text-white">Modifier la saisie</h3>
              <button onClick={() => setEditModal(null)} className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <form onSubmit={handleEdit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Lieu *</label>
                <input type="text" value={editLieuNom} onChange={e => setEditLieuNom(e.target.value)} className={INPUT_CLS} placeholder="Nom du lieu" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Ville</label>
                <input type="text" value={editLieuVille} onChange={e => setEditLieuVille(e.target.value)} className={INPUT_CLS} placeholder="Ville (optionnel)" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Objet</label>
                <input type="text" value={editObjet} onChange={e => setEditObjet(e.target.value)} className={INPUT_CLS} placeholder="Description (optionnel)" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Date de prise de vue</label>
                <input
                  type="date"
                  value={editDatePrise}
                  max={format(new Date(), "yyyy-MM-dd")}
                  onChange={e => setEditDatePrise(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setEditModal(null)}
                  className="flex-1 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition">
                  Annuler
                </button>
                <button type="submit" disabled={editSaving}
                  className="flex-1 py-2 rounded-lg bg-[#d61353] hover:bg-[#b01044] disabled:opacity-60 text-white text-sm font-medium transition flex items-center justify-center gap-2">
                  {editSaving ? <><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />Enregistrement…</> : "Enregistrer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal Suppression ── */}
      {deleteModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-sm w-full p-6 max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mx-auto mb-3">
              <Trash2 className="w-6 h-6 text-red-500" />
            </div>
            <h3 className="font-bold text-gray-900 dark:text-white text-center mb-1">Supprimer la saisie</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 text-center mb-4">
              Cette action supprimera définitivement la saisie de{" "}
              <strong>{(deleteModal.urls as string[]).length} photo(s)</strong> du <strong>{deleteModal.lieu_nom}</strong>.
            </p>
            <div className="flex gap-2">
              <button onClick={() => setDeleteModal(null)}
                className="flex-1 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition max-sm:min-h-11 max-sm:flex-1">
                Annuler
              </button>
              <button onClick={handleDelete} disabled={deleting}
                className="flex-1 py-2 rounded-lg bg-red-500 hover:bg-red-600 disabled:opacity-60 text-white text-sm font-medium transition flex items-center justify-center gap-2 max-sm:min-h-11 max-sm:flex-1">
                {deleting ? <><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />Suppression…</> : "Supprimer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
