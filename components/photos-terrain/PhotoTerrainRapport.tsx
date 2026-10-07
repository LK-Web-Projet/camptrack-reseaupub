"use client"

import { useState, useEffect } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { FileDown, BarChart3, ImageIcon, Calendar, MapPin, User, Megaphone } from "lucide-react"
import { format } from "date-fns"
import { fr } from "date-fns/locale"
import { saveAs } from "file-saver"
import type { RapportTerrainData, Saisie } from "./PhotoTerrainRapportPDF"
import { prechargerImagesTerrainRapport } from "@/lib/pdf-image-loader"
import ReportCustomizationModal, { type ReportCustomization } from "@/components/reports/ReportCustomizationModal"

interface Campagne { id_campagne: string; nom_campagne: string; id_campagne_parent?: string | null; service?: { nom: string } }

const TYPE_LABELS: Record<string, string> = {
  journalier: "Journalier", hebdomadaire: "Hebdomadaire", mensuel: "Mensuel", campagne: "Global",
  personnalise: "Personnalisé", duree: "Par durée",
}

export default function PhotoTerrainRapport() {
  const { apiClient } = useAuth()
  const [campagnes, setCampagnes] = useState<Campagne[]>([])
  const [loading,   setLoading]   = useState(false)
  const [exporting, setExporting] = useState(false)
  const [rapport,   setRapport]   = useState<RapportTerrainData | null>(null)
  const [showCustomization, setShowCustomization] = useState(false)

  const [type,           setType]           = useState("journalier")
  const [dateRef,        setDateRef]        = useState(format(new Date(), "yyyy-MM-dd"))
  const [dateDebut,      setDateDebut]      = useState(format(new Date(), "yyyy-MM-dd"))
  const [dateFin,        setDateFin]        = useState(format(new Date(), "yyyy-MM-dd"))
  const [dureeJours,     setDureeJours]     = useState(30)
  const [filterCampagne, setFilterCampagne] = useState("")

  useEffect(() => {
    apiClient("/api/campagnes?limit=200").then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.campagnes) setCampagnes(d.campagnes.filter((c: Campagne) => !c.id_campagne_parent)) }).catch(() => {})
  }, [apiClient])

  async function genererRapport() {
    if (type === "campagne" && !filterCampagne) {
      toast.error("Sélectionnez une campagne pour un rapport global")
      return
    }
    if (["journalier", "hebdomadaire", "mensuel"].includes(type) && !dateRef) {
      toast.error("Veuillez sélectionner une date de référence")
      return
    }
    if (type === "personnalise") {
      if (!dateDebut || !dateFin) { toast.error("Veuillez sélectionner les dates de début et de fin"); return }
      if (dateFin < dateDebut) { toast.error("La date de fin doit être après la date de début"); return }
    }
    if (type === "duree") {
      if (!dateDebut) { toast.error("Veuillez sélectionner la date de début"); return }
      if (!dureeJours || dureeJours < 1) { toast.error("Veuillez indiquer une durée en jours valide"); return }
    }
    setLoading(true); setRapport(null)
    try {
      const params = new URLSearchParams({ type })
      if (["journalier", "hebdomadaire", "mensuel"].includes(type)) params.set("date_reference", dateRef)
      if (type === "personnalise") { params.set("date_debut", dateDebut); params.set("date_fin", dateFin) }
      if (type === "duree") { params.set("date_debut", dateDebut); params.set("duree_jours", String(dureeJours)) }
      if (filterCampagne) params.set("id_campagne", filterCampagne)
      params.set("t", Date.now().toString())

      const res = await apiClient(`/api/photos-terrain/rapport?${params}`)
      if (!res.ok) { toast.error((await res.json()).message || "Erreur"); return }
      const raw: RapportTerrainData = await res.json()
      // Normaliser les urls (le JSON Prisma peut arriver en tant que tableau ou chaîne)
      raw.saisies = raw.saisies.map(s => ({
        ...s,
        urls: Array.isArray(s.urls) ? s.urls : JSON.parse(s.urls as unknown as string),
      }))
      // Si l'API n'a pas retourné serviceNom mais qu'on a une campagne sélectionnée, on le cherche localement
      if (!raw.serviceNom && filterCampagne) {
        const camp = campagnes.find(c => c.id_campagne === filterCampagne)
        if (camp?.service?.nom) raw.serviceNom = camp.service.nom
      }
      setRapport(raw)
    } catch { toast.error("Erreur réseau") }
    finally { setLoading(false) }
  }

  async function exporterPDF(customization: ReportCustomization) {
    setShowCustomization(false)
    if (!rapport) return
    setExporting(true)
    try {
      toast.info("Chargement des images en cours…")

      // Pré-charger toutes les images via le proxy serveur (résout CORS + images noires)
      const rapportAvecImages = await prechargerImagesTerrainRapport(rapport) as RapportTerrainData

      toast.info("Génération du PDF en cours…")

      const { pdf }                 = await import("@react-pdf/renderer")
      const { default: RapportPDF } = await import("./PhotoTerrainRapportPDF")
      const blob = await pdf(
        <RapportPDF
          data={rapportAvecImages}
          coverImageOverride={customization.coverImageDataUrl}
          accentColor={customization.accentColor}
        />
      ).toBlob()

      const nomCampagne = filterCampagne
        ? (campagnes.find(c => c.id_campagne === filterCampagne)?.nom_campagne ?? "")
        : ""
      const nomPart = nomCampagne
        ? "_" + nomCampagne.toUpperCase().replace(/\s+/g, "_").replace(/[^A-Z0-9_]/g, "")
        : ""
      const datePart = format(new Date(rapport.periode.debut), "dd-MM-yyyy")
      const titre = `Rapport_Terrain_${TYPE_LABELS[rapport.type]}${nomPart}_${datePart}`
      saveAs(blob, `${titre}.pdf`)
    } catch (e) {
      console.error(e)
      toast.error("Erreur lors de la génération du PDF")
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Paramètres */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <div>
            <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Type de rapport</label>
            <select value={type} onChange={e => setType(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30">
              <option value="journalier">Journalier</option>
              <option value="hebdomadaire">Hebdomadaire</option>
              <option value="mensuel">Mensuel</option>
              <option value="personnalise">Personnalisé (dates précises)</option>
              <option value="duree">Par durée (nombre de jours)</option>
              <option value="campagne">Global (toute une campagne)</option>
            </select>
          </div>
          {type === "campagne" ? (
            <div>
              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">&nbsp;</label>
              <p className="text-xs text-gray-400 mt-2.5">Toutes les photos de la campagne choisie ci-contre, sans filtre de date.</p>
            </div>
          ) : type === "personnalise" ? (
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Du</label>
                <input type="date" value={dateDebut} onChange={e => setDateDebut(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30" />
              </div>
              <div className="flex-1">
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Au</label>
                <input type="date" value={dateFin} onChange={e => setDateFin(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30" />
              </div>
            </div>
          ) : type === "duree" ? (
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Date de début</label>
                <input type="date" value={dateDebut} onChange={e => setDateDebut(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30" />
              </div>
              <div className="w-28">
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Jours</label>
                <input type="number" min={1} value={dureeJours} onChange={e => setDureeJours(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30" />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Date de référence</label>
              <input type="date" value={dateRef} onChange={e => setDateRef(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30" />
              <p className="text-xs text-gray-400 mt-1">
                {type === "journalier"   && "Photos du jour sélectionné"}
                {type === "hebdomadaire" && "Photos de la semaine contenant cette date"}
                {type === "mensuel"      && (filterCampagne
                  ? "Photos du «mois» aligné sur la date de début de la campagne (ex. campagne démarrée le 24 → périodes du 24 au 24)"
                  : "Photos du mois calendaire de cette date (sélectionnez une campagne pour aligner sur sa date de début)")}
              </p>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
              Campagne {type === "campagne" ? <span className="text-[#d61353]">*</span> : "(optionnel)"}
            </label>
            <select value={filterCampagne} onChange={e => setFilterCampagne(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30">
              <option value="">{type === "campagne" ? "Sélectionner une campagne…" : "Toutes les campagnes"}</option>
              {campagnes.map(c => <option key={c.id_campagne} value={c.id_campagne}>{c.nom_campagne}</option>)}
            </select>
          </div>
        </div>
        <button onClick={genererRapport} disabled={
          loading || exporting ||
          (type === "campagne" && !filterCampagne) ||
          (type === "personnalise" && (!dateDebut || !dateFin)) ||
          (type === "duree" && (!dateDebut || !dureeJours || dureeJours < 1))
        }
          className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-60 text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm">
          {loading
            ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Génération…</>
            : <><BarChart3 className="w-4 h-4" />Générer le rapport</>}
        </button>
      </div>

      {/* Résultats */}
      {rapport && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
          {/* En-tête */}
          <div className="flex items-center justify-between flex-wrap gap-3 px-4 py-3 border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-white">Rapport {TYPE_LABELS[rapport.type]}</p>
              <div className="flex items-center gap-1 text-xs text-gray-500 mt-0.5">
                <Calendar className="w-3 h-3" />
                <span>
                  {format(new Date(rapport.periode.debut), "dd MMMM yyyy", { locale: fr })}
                  {rapport.type !== "journalier" && ` → ${format(new Date(rapport.periode.fin), "dd MMMM yyyy", { locale: fr })}`}
                </span>
              </div>
              <p className="text-xs text-gray-400 mt-0.5">
                <span className="font-medium text-[#d61353]">{rapport.totalSaisies}</span> saisie(s) ·{" "}
                <span className="font-medium text-[#d61353]">{rapport.totalPhotos}</span> photo(s)
              </p>
            </div>
            <button onClick={() => setShowCustomization(true)} disabled={loading || exporting}
              className="flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-medium bg-[#d61353] text-white hover:bg-[#b01044] disabled:opacity-60 transition shadow-sm">
              {exporting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Génération…
                </>
              ) : (
                <>
                  <FileDown className="w-3.5 h-3.5" />
                  Télécharger PDF
                </>
              )}
            </button>
          </div>

          {rapport.saisies.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                <ImageIcon className="w-7 h-7 text-gray-300 dark:text-gray-500" />
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400">Aucune saisie pour cette période</p>
            </div>
          ) : (
            <div className="p-4 space-y-3">
              {rapport.saisies.map((saisie) => {
                const urls = Array.isArray(saisie.urls) ? saisie.urls : []
                return (
                  <div key={saisie.id_saisie} className="flex gap-3 p-3 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-700/30">
                    {/* Vignettes */}
                    <div className="flex gap-1.5 shrink-0">
                      {urls.slice(0, 3).map((url, i) => (
                        <img key={i} src={url} alt="" className="w-16 h-16 object-cover rounded-lg border border-gray-100 dark:border-gray-600" />
                      ))}
                      {urls.length > 3 && (
                        <div className="w-16 h-16 rounded-lg bg-gray-200 dark:bg-gray-600 flex items-center justify-center text-xs font-semibold text-gray-600 dark:text-gray-300">
                          +{urls.length - 3}
                        </div>
                      )}
                    </div>
                    {/* Infos */}
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#d61353] shrink-0" />
                        <span className="text-xs font-medium text-gray-800 dark:text-gray-200 truncate">
                          {saisie.lieu_nom}{saisie.lieu_ville ? `, ${saisie.lieu_ville}` : ""}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Megaphone className="w-3 h-3 text-gray-400 shrink-0" />
                        <span className="text-xs text-gray-500 truncate">{saisie.campagne.nom_campagne}</span>
                      </div>
                      {saisie.objet && <p className="text-xs text-gray-400 italic truncate">{saisie.objet}</p>}
                      <div className="flex items-center justify-between text-xs text-gray-400 pt-0.5">
                        <span>{saisie.auteur.prenom} {saisie.auteur.nom}</span>
                        <span>{format(new Date(saisie.date_prise || saisie.created_at), "dd/MM/yyyy")}</span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {showCustomization && (
        <ReportCustomizationModal
          onCancel={() => setShowCustomization(false)}
          onConfirm={exporterPDF}
        />
      )}
    </div>
  )
}
