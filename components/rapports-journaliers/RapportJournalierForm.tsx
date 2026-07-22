"use client"

import { useState } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { format } from "date-fns"
import { Plus, Trash2, MapPin, Clock, CalendarDays } from "lucide-react"
import PhotoZone, { type PhotoPreview } from "@/components/shared/PhotoZone"
import type { ServiceChampRapport } from "@/components/services/ServiceChampRapportFormModal"

interface ArretDraft {
  key: string
  lieu_nom: string
  previews: PhotoPreview[]
}

interface RapportJournalierFormProps {
  campagneId: string
  champsRapport: ServiceChampRapport[]
  onSuccess?: () => void
  onCancel?: () => void
}

const INPUT_CLASS =
  "w-full px-3 py-2.5 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"
const LABEL_CLASS =
  "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5"

function nouvelArret(): ArretDraft {
  return { key: `${Date.now()}-${Math.random()}`, lieu_nom: "", previews: [] }
}

export default function RapportJournalierForm({ campagneId, champsRapport, onSuccess, onCancel }: RapportJournalierFormProps) {
  const { apiClient } = useAuth()
  const champsActifs = champsRapport.filter((c) => c.actif).sort((a, b) => a.ordre - b.ordre)

  const [dateRapport, setDateRapport] = useState(format(new Date(), "yyyy-MM-dd"))
  const [heureDebut, setHeureDebut] = useState("")
  const [heureFin, setHeureFin] = useState("")
  const [itineraire, setItineraire] = useState("")
  const [commentaire, setCommentaire] = useState("")
  const [donnees, setDonnees] = useState<Record<string, string | boolean>>({})
  const [arrets, setArrets] = useState<ArretDraft[]>([nouvelArret()])
  const [submitting, setSubmitting] = useState(false)

  function setDonnee(cle: string, valeur: string | boolean) {
    setDonnees((prev) => ({ ...prev, [cle]: valeur }))
  }

  function addArret() {
    setArrets((prev) => [...prev, nouvelArret()])
  }
  function removeArret(key: string) {
    setArrets((prev) => {
      const arret = prev.find((a) => a.key === key)
      arret?.previews.forEach((p) => URL.revokeObjectURL(p.preview))
      return prev.filter((a) => a.key !== key)
    })
  }
  function updateArret(key: string, patch: Partial<ArretDraft>) {
    setArrets((prev) => prev.map((a) => (a.key === key ? { ...a, ...patch } : a)))
  }
  async function addArretPhotos(key: string, files: File[]) {
    const previews = files.map((f) => ({ file: f, preview: URL.createObjectURL(f) }))
    setArrets((prev) => prev.map((a) => (a.key === key ? { ...a, previews: [...a.previews, ...previews] } : a)))
  }
  function removeArretPhoto(key: string, index: number) {
    setArrets((prev) => prev.map((a) => {
      if (a.key !== key) return a
      URL.revokeObjectURL(a.previews[index].preview)
      return { ...a, previews: a.previews.filter((_, i) => i !== index) }
    }))
  }
  function clearArretPhotos(key: string) {
    setArrets((prev) => prev.map((a) => {
      if (a.key !== key) return a
      a.previews.forEach((p) => URL.revokeObjectURL(p.preview))
      return { ...a, previews: [] }
    }))
  }

  function buildDonneesPayload(): Record<string, unknown> {
    const out: Record<string, unknown> = {}
    for (const champ of champsActifs) {
      const valeur = donnees[champ.cle]
      if (valeur === undefined || valeur === "") continue
      if (champ.type_champ === "NOMBRE") out[champ.cle] = Number(valeur)
      else if (champ.type_champ === "BOOLEEN") out[champ.cle] = Boolean(valeur)
      else out[champ.cle] = valeur
    }
    return out
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!dateRapport) { toast.error("La date du rapport est requise"); return }

    const arretsRemplis = arrets.filter((a) => a.lieu_nom.trim())
    for (const a of arretsRemplis) {
      if (a.previews.length === 0) { toast.error(`Ajoutez au moins une photo pour l'arrêt "${a.lieu_nom}"`); return }
    }

    for (const champ of champsActifs) {
      if (champ.obligatoire && (donnees[champ.cle] === undefined || donnees[champ.cle] === "")) {
        toast.error(`Le champ "${champ.label}" est requis`)
        return
      }
    }

    setSubmitting(true)
    try {
      const arretsPayload = []
      for (let i = 0; i < arretsRemplis.length; i++) {
        const a = arretsRemplis[i]
        const formData = new FormData()
        a.previews.forEach((p) => formData.append("files", p.file))
        const uploadRes = await apiClient("/api/rapports-journaliers/upload", { method: "POST", body: formData })
        if (!uploadRes.ok) {
          const err = await uploadRes.json().catch(() => ({}))
          throw new Error(err.message || "Erreur lors de l'upload des photos")
        }
        const { urls } = await uploadRes.json()
        arretsPayload.push({ ordre: i, lieu_nom: a.lieu_nom.trim(), urls })
      }

      const res = await apiClient(`/api/campagnes/${campagneId}/rapports-journaliers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date_rapport: dateRapport,
          heure_debut: heureDebut || undefined,
          heure_fin: heureFin || undefined,
          commentaire: commentaire.trim() || undefined,
          itineraire: itineraire.trim() || undefined,
          donnees: buildDonneesPayload(),
          arrets: arretsPayload,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || "Erreur lors de l'enregistrement du rapport")
      }

      toast.success("Rapport journalier enregistré avec succès")
      arrets.forEach((a) => a.previews.forEach((p) => URL.revokeObjectURL(p.preview)))
      onSuccess?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur réseau. Veuillez réessayer.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 bg-gray-50 dark:bg-gray-700/30 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className={LABEL_CLASS}><CalendarDays className="w-3.5 h-3.5 inline mr-1" />Date *</label>
          <input type="date" value={dateRapport} max={format(new Date(), "yyyy-MM-dd")}
            onChange={(e) => setDateRapport(e.target.value)} className={INPUT_CLASS} />
        </div>
        <div>
          <label className={LABEL_CLASS}><Clock className="w-3.5 h-3.5 inline mr-1" />Heure de début</label>
          <input type="time" value={heureDebut} onChange={(e) => setHeureDebut(e.target.value)} className={INPUT_CLASS} />
        </div>
        <div>
          <label className={LABEL_CLASS}><Clock className="w-3.5 h-3.5 inline mr-1" />Heure de fin</label>
          <input type="time" value={heureFin} onChange={(e) => setHeureFin(e.target.value)} className={INPUT_CLASS} />
        </div>
      </div>

      {champsActifs.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {champsActifs.map((champ) => (
            <div key={champ.id_champ_rapport}>
              <label className={LABEL_CLASS}>
                {champ.label} {champ.obligatoire && <span className="text-[#d61353]">*</span>}
                {champ.unite && <span className="text-gray-400 font-normal normal-case"> ({champ.unite})</span>}
              </label>
              {champ.type_champ === "NOMBRE" && (
                <input type="number" value={(donnees[champ.cle] as string) ?? ""} onChange={(e) => setDonnee(champ.cle, e.target.value)} className={INPUT_CLASS} />
              )}
              {champ.type_champ === "TEXTE" && (
                <input type="text" value={(donnees[champ.cle] as string) ?? ""} onChange={(e) => setDonnee(champ.cle, e.target.value)} className={INPUT_CLASS} />
              )}
              {champ.type_champ === "HEURE" && (
                <input type="time" value={(donnees[champ.cle] as string) ?? ""} onChange={(e) => setDonnee(champ.cle, e.target.value)} className={INPUT_CLASS} />
              )}
              {champ.type_champ === "BOOLEEN" && (
                <label className="flex items-center gap-2 h-[42px] text-sm text-gray-700 dark:text-gray-300">
                  <input type="checkbox" checked={Boolean(donnees[champ.cle])} onChange={(e) => setDonnee(champ.cle, e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300 text-[#d61353] focus:ring-[#d61353]/30" />
                  Oui
                </label>
              )}
              {champ.type_champ === "LISTE_CHOIX" && (
                <select value={(donnees[champ.cle] as string) ?? ""} onChange={(e) => setDonnee(champ.cle, e.target.value)} className={INPUT_CLASS}>
                  <option value="">Sélectionner…</option>
                  {(champ.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              )}
            </div>
          ))}
        </div>
      )}

      <div>
        <label className={LABEL_CLASS}>Itinéraire de la journée (optionnel)</label>
        <input type="text" placeholder="Ex: Akwa → Bonanjo → Deido — laisser vide si distribution sur un lieu fixe"
          value={itineraire} onChange={(e) => setItineraire(e.target.value)} className={INPUT_CLASS} />
      </div>

      <div>
        <label className={LABEL_CLASS}>Commentaire (optionnel)</label>
        <textarea rows={2} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} className={`${INPUT_CLASS} resize-none`} />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className={`${LABEL_CLASS} mb-0`}>Arrêts / lieux de stationnement</label>
          <button type="button" onClick={addArret}
            className="flex items-center gap-1.5 text-xs font-medium text-[#d61353] hover:text-[#b01044] transition">
            <Plus className="w-3.5 h-3.5" /> Ajouter un arrêt
          </button>
        </div>

        {arrets.map((arret, index) => (
          <div key={arret.key} className="rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-400 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> Arrêt {index + 1}
              </span>
              {arrets.length > 1 && (
                <button type="button" onClick={() => removeArret(arret.key)} className="text-red-500 hover:text-red-700 transition">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <input type="text" placeholder="Nom du lieu"
              value={arret.lieu_nom} onChange={(e) => updateArret(arret.key, { lieu_nom: e.target.value })} className={INPUT_CLASS} />
            <PhotoZone
              label="Photos de l'arrêt"
              multiple
              previews={arret.previews}
              onAdd={(files) => addArretPhotos(arret.key, files)}
              onRemove={(i) => removeArretPhoto(arret.key, i)}
              onClear={() => clearArretPhotos(arret.key)}
            />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition">
            Annuler
          </button>
        )}
        <button type="submit" disabled={submitting}
          className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2">
          {submitting && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
          {submitting ? "Enregistrement..." : "Enregistrer le rapport"}
        </button>
      </div>
    </form>
  )
}
