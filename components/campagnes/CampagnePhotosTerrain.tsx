"use client"

import { useState, useEffect, useCallback } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { Camera, FileDown, BarChart3, ImageIcon, MapPin, Calendar, User, Loader2, Trash2, X } from "lucide-react"
import { toast } from "react-toastify"
import { format } from "date-fns"
import { fr } from "date-fns/locale"
import { saveAs } from "file-saver"
import type { RapportTerrainData } from "@/components/photos-terrain/PhotoTerrainRapportPDF"
import { prechargerImagesTerrainRapport } from "@/lib/pdf-image-loader"
import ReportCustomizationModal, { type ReportCustomization } from "@/components/reports/ReportCustomizationModal"

interface Campagne { id_campagne: string; nom_campagne: string; id_campagne_parent?: string | null }

interface Saisie {
  id_saisie:  string
  lieu_nom:   string
  lieu_ville: string | null
  objet:      string | null
  created_at: string
  urls:       string[]
  campagne:   { id_campagne: string; nom_campagne: string }
  auteur:     { id_user: string; nom: string; prenom: string }
}

const TYPE_LABELS: Record<string, string> = {
  journalier: "Journalier", hebdomadaire: "Hebdomadaire", mensuel: "Mensuel", campagne: "Global (toute la campagne)",
}

export default function CampagnePhotosTerrain({ campagneId }: { campagneId: string }) {
  const { apiClient, isAdmin } = useAuth()

  const [saisies,      setSaisies]      = useState<Saisie[]>([])
  const [total,        setTotal]        = useState(0)
  const [loading,      setLoading]      = useState(false)
  const [lightbox,     setLightbox]     = useState<{ saisie: Saisie; idx: number } | null>(null)
  const [showRapport,  setShowRapport]  = useState(false)
  const [rapportType,  setRapportType]  = useState("mensuel")
  const [rapportDate,  setRapportDate]  = useState(format(new Date(), "yyyy-MM-dd"))
  const [generating,   setGenerating]   = useState(false)
  const [showCustomization, setShowCustomization] = useState(false)

  // États pour la suppression (admin seulement)
  const [deleteModal,  setDeleteModal]  = useState<Saisie | null>(null)
  const [deleting,     setDeleting]     = useState(false)

  const fetchSaisies = useCallback(async () => {
    setLoading(true)
    try {
      const res = await apiClient(`/api/photos-terrain?id_campagne=${campagneId}&limit=12`)
      if (res.ok) {
        const data = await res.json()
        const normalized = data.saisies.map((s: Saisie) => ({
          ...s,
          urls: Array.isArray(s.urls) ? s.urls : JSON.parse(s.urls as unknown as string),
        }))
        setSaisies(normalized)
        setTotal(data.total)
      }
    } catch {} finally { setLoading(false) }
  }, [apiClient, campagneId])

  useEffect(() => { fetchSaisies() }, [fetchSaisies])

  async function handleDelete() {
    if (!deleteModal) return
    setDeleting(true)
    try {
      const res = await apiClient(`/api/photos-terrain/${deleteModal.id_saisie}`, { method: "DELETE" })
      if (res.ok) {
        toast.success("Saisie supprimée")
        setDeleteModal(null)
        fetchSaisies()
      } else {
        toast.error((await res.json()).message || "Erreur lors de la suppression")
      }
    } catch { toast.error("Erreur réseau") }
    finally { setDeleting(false) }
  }

  async function genererPDF(customization: ReportCustomization) {
    setShowCustomization(false)
    setGenerating(true)
    try {
      const params = new URLSearchParams({ type: rapportType, id_campagne: campagneId })
      if (rapportType !== "campagne") params.set("date_reference", rapportDate)
      params.set("t", Date.now().toString())
      const res = await apiClient(`/api/photos-terrain/rapport?${params}`)
      if (!res.ok) { toast.error((await res.json()).message || "Erreur"); return }

      const data: RapportTerrainData = await res.json()
      data.saisies = data.saisies.map(s => ({
        ...s,
        urls: Array.isArray(s.urls) ? s.urls : JSON.parse(s.urls as unknown as string),
      }))

      if (data.totalPhotos === 0) { toast.warning("Aucune photo sur cette période"); return }

      toast.info("Chargement des images en cours…")
      const dataAvecImages = await prechargerImagesTerrainRapport(data)

      const { pdf }                 = await import("@react-pdf/renderer")
      const { default: RapportPDF } = await import("@/components/photos-terrain/PhotoTerrainRapportPDF")
      const blob = await pdf(
        <RapportPDF
          data={dataAvecImages}
          coverImageOverride={customization.coverImageDataUrl}
          accentColor={customization.accentColor}
        />
      ).toBlob()
      const slug = rapportType === "campagne" ? "Global" : TYPE_LABELS[rapportType]
      const titre = `Rapport_PhotosTerrain_${slug}_${format(new Date(data.periode.debut), "dd-MM-yyyy")}`
      saveAs(blob, `${titre}.pdf`)
      toast.success("Rapport généré avec succès")
    } catch (e) {
      console.error(e)
      toast.error("Erreur lors de la génération du PDF")
    } finally { setGenerating(false) }
  }

  if (loading) return (
    <div className="flex justify-center py-8">
      <div className="w-7 h-7 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
    </div>
  )

  return (
    <div className="p-5 space-y-4">
      {/* Barre d'outils */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <p className="text-xs text-gray-400">
          <span className="font-semibold text-[#d61353]">{total}</span> saisie(s) enregistrée(s)
        </p>
        <button
          onClick={() => setShowRapport(v => !v)}
          className={`flex items-center gap-2 px-3 h-8 rounded-lg text-xs font-medium transition border ${
            showRapport
              ? "bg-[#d61353]/10 text-[#d61353] border-[#d61353]/30"
              : "bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600"
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          Générer rapport PDF
        </button>
      </div>

      {/* Panneau rapport */}
      {showRapport && (
        <div className="bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-100 dark:border-gray-600 p-4 space-y-3">
          <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">Paramètres du rapport</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Type</label>
              <select value={rapportType} onChange={e => setRapportType(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30">
                <option value="journalier">Journalier</option>
                <option value="hebdomadaire">Hebdomadaire</option>
                <option value="mensuel">Mensuel</option>
                <option value="campagne">Global (toute la campagne)</option>
              </select>
            </div>
            {rapportType !== "campagne" && (
              <div>
                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Date de référence</label>
                <input type="date" value={rapportDate} onChange={e => setRapportDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30" />
              </div>
            )}
          </div>
          <button onClick={() => setShowCustomization(true)} disabled={generating}
            className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-60 text-white px-4 h-8 rounded-lg text-xs font-semibold transition shadow-sm">
            {generating
              ? <><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />Génération…</>
              : <><FileDown className="w-3.5 h-3.5" />Télécharger PDF</>}
          </button>
        </div>
      )}

      {/* Grille saisies */}
      {saisies.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 gap-2">
          <div className="w-12 h-12 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
            <ImageIcon className="w-6 h-6 text-gray-300 dark:text-gray-500" />
          </div>
          <p className="text-sm text-gray-400">Aucune photo terrain pour cette campagne</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {saisies.map(saisie => {
              const urls = Array.isArray(saisie.urls) ? saisie.urls : []
              return (
                <div key={saisie.id_saisie}
                  className="group relative bg-gray-50 dark:bg-gray-700/50 rounded-xl overflow-hidden border border-gray-100 dark:border-gray-600 hover:shadow-md transition-shadow"
                >
                  {/* Image cliquable */}
                  <div className="cursor-pointer" onClick={() => setLightbox({ saisie, idx: 0 })}>
                    <img src={urls[0]} alt="" className="w-full h-36 object-cover" />
                    {urls.length > 1 && (
                      <div className="absolute top-2 right-2 bg-black/60 text-white text-xs px-1.5 py-0.5 rounded-full">
                        +{urls.length - 1}
                      </div>
                    )}
                  </div>

                  {/* Bouton supprimer — admin uniquement */}
                  {isAdmin && (
                    <button
                      onClick={e => { e.stopPropagation(); setDeleteModal(saisie) }}
                      title="Supprimer cette saisie"
                      className="absolute top-2 left-2 opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 transition-opacity p-1.5 pointer-coarse:p-2 rounded-lg bg-red-500/90 hover:bg-red-600 text-white shadow-sm"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <div className="p-2 space-y-0.5">
                    <div className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#d61353] shrink-0" />
                      <span className="text-xs font-medium text-gray-700 dark:text-gray-300 truncate">
                        {saisie.lieu_nom}{saisie.lieu_ville ? `, ${saisie.lieu_ville}` : ""}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-400">
                      <span className="flex items-center gap-1">
                        <User className="w-3 h-3" />{saisie.auteur.prenom} {saisie.auteur.nom}
                      </span>
                      <span>{format(new Date(saisie.created_at), "dd/MM/yy")}</span>
                    </div>
                    {saisie.objet && <p className="text-xs text-gray-400 italic truncate">{saisie.objet}</p>}
                  </div>
                </div>
              )
            })}
          </div>
          {total > 12 && (
            <p className="text-xs text-center text-gray-400">
              Affichage de 12 sur {total} saisies —{" "}
              <a href="/photos-terrain" className="text-[#d61353] hover:underline">voir tout</a>
            </p>
          )}
        </>
      )}

      {/* Lightbox */}
      {lightbox && (
        <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4" onClick={() => setLightbox(null)}>
          <div className="relative max-w-3xl w-full" onClick={e => e.stopPropagation()}>
            <img src={lightbox.saisie.urls[lightbox.idx]} alt=""
              className="w-full max-h-[70vh] object-contain rounded-xl" />
            <div className="mt-3 bg-white/10 backdrop-blur rounded-xl p-3 text-white text-sm flex items-center justify-between">
              <div>
                <p className="font-medium">{lightbox.saisie.lieu_nom}{lightbox.saisie.lieu_ville ? `, ${lightbox.saisie.lieu_ville}` : ""}</p>
                {lightbox.saisie.objet && <p className="text-white/60 text-xs mt-0.5 italic">{lightbox.saisie.objet}</p>}
              </div>
              <div className="flex items-center gap-2">
                {lightbox.idx > 0 && (
                  <button onClick={() => setLightbox(l => l ? { ...l, idx: l.idx - 1 } : null)}
                    className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs">‹ Préc.</button>
                )}
                <span className="text-xs text-white/60">{lightbox.idx + 1}/{lightbox.saisie.urls.length}</span>
                {lightbox.idx < lightbox.saisie.urls.length - 1 && (
                  <button onClick={() => setLightbox(l => l ? { ...l, idx: l.idx + 1 } : null)}
                    className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs">Suiv. ›</button>
                )}
                <button onClick={() => setLightbox(null)}
                  className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs">Fermer</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showCustomization && (
        <ReportCustomizationModal
          onCancel={() => setShowCustomization(false)}
          onConfirm={genererPDF}
        />
      )}

      {/* Modale de confirmation de suppression */}
      {deleteModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-sm w-full p-6 max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mx-auto mb-3">
              <Trash2 className="w-6 h-6 text-red-500" />
            </div>
            <h3 className="font-bold text-gray-900 dark:text-white text-center mb-1">Supprimer la saisie</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 text-center mb-1">
              Cette action supprimera définitivement la saisie de{" "}
              <strong>{deleteModal.urls.length} photo(s)</strong> du <strong>{deleteModal.lieu_nom}</strong>.
            </p>
            <p className="text-xs text-gray-400 text-center mb-4">
              Saisie par {deleteModal.auteur.prenom} {deleteModal.auteur.nom}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setDeleteModal(null)}
                className="flex-1 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition max-sm:min-h-11 max-sm:flex-1"
              >
                Annuler
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 py-2 rounded-lg bg-red-500 hover:bg-red-600 disabled:opacity-60 text-white text-sm font-medium transition flex items-center justify-center gap-2 max-sm:min-h-11 max-sm:flex-1"
              >
                {deleting
                  ? <><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />Suppression…</>
                  : "Supprimer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
