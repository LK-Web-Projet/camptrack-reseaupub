"use client"

import { useState, useEffect, useCallback } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { format } from "date-fns"
import { fr } from "date-fns/locale"
import { saveAs } from "file-saver"
import {
  Plus, BarChart3, MapPin, Clock, User, Loader2, Trash2, ImageIcon, Route, FileText, Pencil, Video as VideoIcon,
} from "lucide-react"
import RapportJournalierForm from "@/components/rapports-journaliers/RapportJournalierForm"
import AjouterVideoRapportModal from "@/components/rapports-journaliers/AjouterVideoRapportModal"
import type { ServiceChampRapport } from "@/components/services/ServiceChampRapportFormModal"
import type { RapportFinalData, RapportFinalJour, RapportFinalChamp } from "@/components/rapports-journaliers/RapportFinalPDF"
import ReportCustomizationModal, { type ReportCustomization } from "@/components/reports/ReportCustomizationModal"
import { prechargerImagesRapportFinal } from "@/lib/pdf-image-loader"
import { fmtPlageHoraire } from "@/lib/utils/plageHoraire"

interface Arret { id_arret: string; lieu_nom: string; urls: string[] }
interface RapportVideo {
  id_video: string
  contexte: "ARRET" | "JOURNEE" | "ITINERAIRE"
  nom_fichier: string | null
  statut_analyse: "EN_ATTENTE" | "EN_COURS" | "TERMINEE" | "ECHEC"
}
interface RapportJournalier {
  id_rapport_journalier: string
  date_rapport: string
  heure_debut: string | null
  heure_fin: string | null
  itineraire: string | null
  donnees: Record<string, unknown> | null
  commentaire: string | null
  arrets: Arret[]
  videos: RapportVideo[]
  auteur: { id_user: string; nom: string; prenom: string }
}

const STATUT_ANALYSE_LABEL: Record<RapportVideo["statut_analyse"], string> = {
  EN_ATTENTE: "En attente d'analyse",
  EN_COURS: "Analyse en cours",
  TERMINEE: "Analysée",
  ECHEC: "Échec de l'analyse",
}

function dureeHeures(debut: string | null, fin: string | null): number | null {
  if (!debut || !fin) return null
  const ms = new Date(fin).getTime() - new Date(debut).getTime()
  return ms > 0 ? Math.round((ms / (1000 * 60 * 60)) * 100) / 100 : null
}

export default function CampagneRapportsJournaliers({
  campagneId, idService, nomCampagne, nomService,
}: { campagneId: string; idService: string; nomCampagne: string; nomService: string }) {
  const { apiClient, user } = useAuth()
  const isAdmin = user?.type_user === "ADMIN"

  const [champsRapport, setChampsRapport] = useState<ServiceChampRapport[]>([])
  const [rapports, setRapports] = useState<RapportJournalier[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  // null = fermé, "create" = nouveau rapport, RapportJournalier = édition de ce rapport-là.
  const [formMode, setFormMode] = useState<"create" | RapportJournalier | null>(null)
  const [generating, setGenerating] = useState(false)
  const [generatingJourId, setGeneratingJourId] = useState<string | null>(null)
  const [showCustomization, setShowCustomization] = useState(false)
  const [customizingJour, setCustomizingJour] = useState<RapportJournalier | null>(null)
  const [deleteModal, setDeleteModal] = useState<RapportJournalier | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [videoModalRapport, setVideoModalRapport] = useState<RapportJournalier | null>(null)

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [champsRes, rapportsRes] = await Promise.all([
        apiClient(`/api/services/${idService}/champs-rapport`),
        apiClient(`/api/campagnes/${campagneId}/rapports-journaliers?limit=50`),
      ])
      if (champsRes.ok) {
        const d = await champsRes.json()
        setChampsRapport(d.champs ?? [])
      }
      if (rapportsRes.ok) {
        const d = await rapportsRes.json()
        setRapports(d.rapports ?? [])
        setTotal(d.total ?? 0)
      }
    } catch {} finally { setLoading(false) }
  }, [apiClient, idService, campagneId])

  useEffect(() => { fetchAll() }, [fetchAll])

  async function handleDelete() {
    if (!deleteModal) return
    setDeleting(true)
    try {
      const res = await apiClient(`/api/campagnes/${campagneId}/rapports-journaliers/${deleteModal.id_rapport_journalier}`, { method: "DELETE" })
      if (res.ok) {
        toast.success("Rapport supprimé")
        setDeleteModal(null)
        fetchAll()
      } else {
        toast.error((await res.json()).message || "Erreur lors de la suppression")
      }
    } catch { toast.error("Erreur réseau") }
    finally { setDeleting(false) }
  }

  async function genererRapportFinalPDF(customization: ReportCustomization) {
    setShowCustomization(false)
    setGenerating(true)
    try {
      const res = await apiClient(`/api/campagnes/${campagneId}/rapport-final`)
      if (!res.ok) { toast.error((await res.json()).message || "Erreur"); return }
      const { rapportFinal } = (await res.json()) as { rapportFinal: RapportFinalData }
      if (rapportFinal.kpis.totalPhotos === 0 && rapportFinal.kpis.totalRapports === 0) {
        toast.warning("Aucun rapport journalier sur cette campagne")
        return
      }

      toast.info("Chargement des images en cours…")
      const rapportAvecImages = await prechargerImagesRapportFinal(rapportFinal)

      const { pdf } = await import("@react-pdf/renderer")
      const { default: RapportFinalPDF } = await import("@/components/rapports-journaliers/RapportFinalPDF")
      const blob = await pdf(
        <RapportFinalPDF
          data={rapportAvecImages}
          coverImageOverride={customization.coverImageDataUrl}
          accentColor={customization.accentColor}
        />
      ).toBlob()
      saveAs(blob, `Rapport_Global_${nomCampagne.replace(/\s+/g, "_")}.pdf`)
      toast.success("Rapport global généré avec succès")
    } catch (e) {
      console.error(e)
      toast.error("Erreur lors de la génération du rapport global")
    } finally {
      setGenerating(false)
    }
  }

  // Génère le PDF d'un seul jour de campagne (juste la page "Jour N" + ses photos, pas
  // d'indicateurs clés agrégés — voir RapportJournalierPDF). L'index "Jour N" reflète la
  // position réelle du jour dans la campagne (ordre chronologique), pas seulement dans la
  // page courante de la liste.
  async function genererRapportJournalierPDF(rapport: RapportJournalier, customization: ReportCustomization) {
    setCustomizingJour(null)
    setGeneratingJourId(rapport.id_rapport_journalier)
    try {
      const ordreChronologique = [...rapports].sort(
        (a, b) => new Date(a.date_rapport).getTime() - new Date(b.date_rapport).getTime()
      )
      const jourIndex = ordreChronologique.findIndex((r) => r.id_rapport_journalier === rapport.id_rapport_journalier) + 1

      const jour: RapportFinalJour = {
        id_rapport_journalier: rapport.id_rapport_journalier,
        date_rapport: rapport.date_rapport,
        heure_debut: rapport.heure_debut,
        heure_fin: rapport.heure_fin,
        duree_heures: dureeHeures(rapport.heure_debut, rapport.heure_fin) ?? 0,
        itineraire: rapport.itineraire,
        donnees: rapport.donnees,
        commentaire: rapport.commentaire,
        auteur: `${rapport.auteur.prenom} ${rapport.auteur.nom}`,
        arrets: rapport.arrets,
      }
      const champs: RapportFinalChamp[] = champsRapport.map((c) => ({
        cle: c.cle, label: c.label, unite: c.unite, type_champ: c.type_champ, agregation: c.agregation, valeur: null,
      }))

      toast.info("Chargement des images en cours…")
      const { rapports: [jourAvecImages] } = await prechargerImagesRapportFinal({ rapports: [jour] })

      const { pdf } = await import("@react-pdf/renderer")
      const { default: RapportJournalierPDF } = await import("@/components/rapports-journaliers/RapportJournalierPDF")
      const blob = await pdf(
        <RapportJournalierPDF
          jour={jourAvecImages}
          jourIndex={jourIndex}
          champs={champs}
          nomCampagne={nomCampagne}
          nomService={nomService}
          coverImageOverride={customization.coverImageDataUrl}
          accentColor={customization.accentColor}
        />
      ).toBlob()
      saveAs(blob, `Rapport_Jour${jourIndex}_${rapport.date_rapport.slice(0, 10)}_${nomCampagne.replace(/\s+/g, "_")}.pdf`)
      toast.success("Rapport journalier généré avec succès")
    } catch (e) {
      console.error(e)
      toast.error("Erreur lors de la génération du rapport journalier")
    } finally {
      setGeneratingJourId(null)
    }
  }

  if (loading) return (
    <div className="flex justify-center py-8">
      <div className="w-7 h-7 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
    </div>
  )

  return (
    <div className="p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <p className="text-xs text-gray-400">
          <span className="font-semibold text-[#d61353]">{total}</span> rapport(s) journalier(s) enregistré(s)
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCustomization(true)}
            disabled={generating || total === 0}
            className="flex items-center gap-2 px-3 h-8 rounded-lg text-xs font-medium transition border bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 disabled:opacity-50"
          >
            {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BarChart3 className="w-3.5 h-3.5" />}
            Rapport global (PDF)
          </button>
          <button
            onClick={() => setFormMode((v) => (v ? null : "create"))}
            className={`flex items-center gap-2 px-3 h-8 rounded-lg text-xs font-medium transition border ${
              formMode
                ? "bg-[#d61353]/10 text-[#d61353] border-[#d61353]/30"
                : "bg-[#d61353] text-white border-[#d61353] hover:bg-[#b01044]"
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            {formMode ? "Fermer" : "Nouveau rapport"}
          </button>
        </div>
      </div>

      {formMode && (
        <RapportJournalierForm
          campagneId={campagneId}
          champsRapport={champsRapport}
          rapportExistant={formMode === "create" ? undefined : formMode}
          onSuccess={() => { setFormMode(null); fetchAll() }}
          onCancel={() => setFormMode(null)}
        />
      )}

      {rapports.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 gap-2">
          <div className="w-12 h-12 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
            <ImageIcon className="w-6 h-6 text-gray-300 dark:text-gray-500" />
          </div>
          <p className="text-sm text-gray-400">Aucun rapport journalier pour cette campagne</p>
        </div>
      ) : (
        <div className="space-y-3">
          {rapports.map((rapport) => {
            const duree = dureeHeures(rapport.heure_debut, rapport.heure_fin)
            const totalPhotos = rapport.arrets.reduce((s, a) => s + a.urls.length, 0)
            const donneesEntries = Object.entries(rapport.donnees ?? {})
            return (
              <div key={rapport.id_rapport_journalier} className="rounded-xl border border-gray-100 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/50 p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 flex-wrap text-xs text-gray-500 dark:text-gray-400">
                    <span className="font-semibold text-gray-900 dark:text-white text-sm">
                      {format(new Date(rapport.date_rapport), "EEEE dd MMMM yyyy", { locale: fr })}
                    </span>
                    {duree !== null && (
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {fmtPlageHoraire({ heure_debut: rapport.heure_debut, heure_fin: rapport.heure_fin, duree_heures: duree })}
                      </span>
                    )}
                    <span className="flex items-center gap-1"><User className="w-3 h-3" />{rapport.auteur.prenom} {rapport.auteur.nom}</span>
                    <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{rapport.arrets.length} arrêt(s) · {totalPhotos} photo(s)</span>
                    {rapport.videos.length > 0 && (
                      <span className="flex items-center gap-1"><VideoIcon className="w-3 h-3" />{rapport.videos.length} vidéo(s)</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setVideoModalRapport(rapport)}
                      title="Ajouter une vidéo"
                      className="p-1.5 rounded-lg bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
                    >
                      <VideoIcon className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setCustomizingJour(rapport)}
                      disabled={generatingJourId === rapport.id_rapport_journalier}
                      title="Générer le rapport de ce jour (PDF)"
                      className="p-1.5 rounded-lg bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition disabled:opacity-50"
                    >
                      {generatingJourId === rapport.id_rapport_journalier
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <FileText className="w-3.5 h-3.5" />}
                    </button>
                    {(isAdmin || rapport.auteur.id_user === user?.id_user) && (
                      <>
                        <button onClick={() => setFormMode(rapport)} title="Modifier"
                          className="p-1.5 rounded-lg bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => setDeleteModal(rapport)} title="Supprimer"
                          className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {donneesEntries.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {donneesEntries.map(([cle, valeur]) => {
                      const champ = champsRapport.find((c) => c.cle === cle)
                      return (
                        <span key={cle} className="text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 px-2 py-0.5 rounded-full text-gray-600 dark:text-gray-300">
                          {champ?.label ?? cle}: <strong>{String(valeur)}</strong>{champ?.unite ? ` ${champ.unite}` : ""}
                        </span>
                      )
                    })}
                  </div>
                )}

                {rapport.itineraire && (
                  <p className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 mt-2">
                    <Route className="w-3 h-3 shrink-0" /> {rapport.itineraire}
                  </p>
                )}

                {rapport.commentaire && (
                  <p className="text-xs text-gray-400 italic mt-2">{rapport.commentaire}</p>
                )}

                {rapport.arrets.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto mt-3 pb-1">
                    {rapport.arrets.map((arret, i) => (
                      <div key={i} className="shrink-0 w-24">
                        {arret.urls[0] && (
                          <img src={arret.urls[0]} alt="" className="w-24 h-24 object-cover rounded-lg border border-gray-100 dark:border-gray-600" />
                        )}
                        <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate mt-1">{arret.lieu_nom}</p>
                      </div>
                    ))}
                  </div>
                )}

                {rapport.videos.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {rapport.videos.map((v) => (
                      <span
                        key={v.id_video}
                        title={STATUT_ANALYSE_LABEL[v.statut_analyse]}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                          v.statut_analyse === "TERMINEE"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                            : v.statut_analyse === "ECHEC"
                            ? "bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400"
                            : "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400"
                        }`}
                      >
                        <VideoIcon className="w-3 h-3" />
                        {v.nom_fichier || "Vidéo"}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {videoModalRapport && (
        <AjouterVideoRapportModal
          isOpen={!!videoModalRapport}
          onClose={() => setVideoModalRapport(null)}
          campagneId={campagneId}
          rapportId={videoModalRapport.id_rapport_journalier}
          arrets={videoModalRapport.arrets}
          onAdded={() => { setVideoModalRapport(null); fetchAll() }}
        />
      )}

      {showCustomization && (
        <ReportCustomizationModal
          onCancel={() => setShowCustomization(false)}
          onConfirm={genererRapportFinalPDF}
        />
      )}

      {customizingJour && (
        <ReportCustomizationModal
          onCancel={() => setCustomizingJour(null)}
          onConfirm={(customization) => genererRapportJournalierPDF(customizingJour, customization)}
        />
      )}

      {deleteModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-sm w-full p-6">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mx-auto mb-3">
              <Trash2 className="w-6 h-6 text-red-500" />
            </div>
            <h3 className="font-bold text-gray-900 dark:text-white text-center mb-1">Supprimer le rapport</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 text-center mb-4">
              Cette action supprimera définitivement le rapport du{" "}
              <strong>{format(new Date(deleteModal.date_rapport), "dd/MM/yyyy")}</strong> et ses {deleteModal.arrets.length} arrêt(s).
            </p>
            <div className="flex gap-2">
              <button onClick={() => setDeleteModal(null)}
                className="flex-1 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition">
                Annuler
              </button>
              <button onClick={handleDelete} disabled={deleting}
                className="flex-1 py-2 rounded-lg bg-red-500 hover:bg-red-600 disabled:opacity-60 text-white text-sm font-medium transition flex items-center justify-center gap-2">
                {deleting ? <><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />Suppression…</> : "Supprimer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
