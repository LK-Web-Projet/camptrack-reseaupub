"use client"

import { useState } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { format } from "date-fns"
import { Plus, Trash2, MapPin, Clock, CalendarDays, X } from "lucide-react"
import PhotoZone, { type PhotoPreview, compressImage } from "@/components/shared/PhotoZone"
import type { ServiceChampRapport } from "@/components/services/ServiceChampRapportFormModal"

interface ArretDraft {
  key: string
  /** Présent uniquement en édition, pour un arrêt déjà enregistré côté serveur. */
  id_arret?: string
  lieu_nom: string
  /** Photos déjà en ligne (édition) — conservées telles quelles sauf suppression explicite. */
  existingUrls: string[]
  /** Nouvelles photos ajoutées localement, à uploader lors de l'enregistrement. */
  previews: PhotoPreview[]
}

export interface RapportJournalierExistant {
  id_rapport_journalier: string
  date_rapport: string
  heure_debut: string | null
  heure_fin: string | null
  itineraire: string | null
  donnees: Record<string, unknown> | null
  commentaire: string | null
  arrets: Array<{ id_arret: string; lieu_nom: string; urls: string[] }>
}

interface RapportJournalierFormProps {
  campagneId: string
  champsRapport: ServiceChampRapport[]
  /** Rapport à modifier — si fourni, le formulaire s'ouvre en mode édition (PATCH au lieu de POST). */
  rapportExistant?: RapportJournalierExistant
  onSuccess?: () => void
  onCancel?: () => void
}

const INPUT_CLASS =
  "w-full px-3 py-2.5 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"
const LABEL_CLASS =
  "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5"

function nouvelArret(): ArretDraft {
  return { key: `${Date.now()}-${Math.random()}`, lieu_nom: "", existingUrls: [], previews: [] }
}

// Les heures sont stockées comme un DateTime dont l'heure UTC porte directement la valeur
// "HH:mm" saisie (voir combinerDateHeure côté API) — on relit donc l'heure UTC telle quelle.
function heureDepuisISO(iso: string | null): string {
  if (!iso) return ""
  return iso.slice(11, 16)
}

// Traduit une réponse HTTP non-ok en message exploitable. Le backend renvoie le détail sous deux
// clés différentes selon le chemin de code : `message` (validation Joi précoce, ex. rapportJournalierCreateSchema)
// ou `error` (tout ce qui passe par `AppError`/`handleApiError`, ex. validation des champs personnalisés
// du service via `validateDonnees`) — les deux doivent être vérifiées, sinon le vrai message de
// validation est perdu et remplacé par un générique "Erreur HTTP 400" qui ne dit rien de la cause.
// En dernier recours (page d'erreur HTML d'un proxy/hébergeur, corps vide, timeout), on retombe sur un
// message explicite selon le code HTTP.
async function lireErreurReponse(res: Response): Promise<string> {
  const corps = await res.json().catch(() => null)
  if (corps) {
    if (typeof corps.message === "string" && corps.message) return corps.message
    if (typeof corps.error === "string" && corps.error) return corps.error
  }

  if (res.status === 413) return "Photos trop volumineuses pour le serveur (HTTP 413). Réduisez le nombre de photos de cet arrêt ou envoyez-les en plusieurs fois."
  if (res.status === 401 || res.status === 403) return "Session expirée ou accès non autorisé. Reconnectez-vous puis réessayez."
  if (res.status === 408 || res.status === 504) return "Le serveur a mis trop de temps à répondre (délai dépassé) — probablement une connexion lente avec plusieurs photos. Réessayez avec moins de photos à la fois."
  if (res.status >= 500) return `Erreur serveur (HTTP ${res.status}). Réessayez dans quelques instants.`
  return `Erreur HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ""}.`
}

// Enveloppe chaque appel réseau pour que les échecs de connexion (fetch qui rejette avant même
// d'obtenir une réponse — coupure réseau, requête interrompue par un upload trop lourd, etc., message
// brut "Failed to fetch" du navigateur) deviennent un message compréhensible plutôt que ce texte
// technique tel quel.
async function appelApi(
  apiClient: (url: string, options?: RequestInit) => Promise<Response>,
  url: string,
  options: RequestInit,
  contexte: string
): Promise<Response> {
  try {
    return await apiClient(url, options)
  } catch (e) {
    console.error(`[RapportJournalierForm] ${contexte} — échec de connexion`, e)
    throw new Error(`${contexte} : connexion interrompue. Vérifiez votre connexion internet — si vous envoyiez des photos, réessayez avec moins de photos à la fois ou une meilleure connexion.`)
  }
}

function arretsDepuisExistant(rapport?: RapportJournalierExistant): ArretDraft[] {
  if (!rapport || rapport.arrets.length === 0) return [nouvelArret()]
  return rapport.arrets.map((a) => ({
    key: a.id_arret,
    id_arret: a.id_arret,
    lieu_nom: a.lieu_nom,
    existingUrls: a.urls,
    previews: [],
  }))
}

export default function RapportJournalierForm({ campagneId, champsRapport, rapportExistant, onSuccess, onCancel }: RapportJournalierFormProps) {
  const { apiClient } = useAuth()
  const champsActifs = champsRapport.filter((c) => c.actif).sort((a, b) => a.ordre - b.ordre)
  const modeEdition = Boolean(rapportExistant)

  const [dateRapport, setDateRapport] = useState(
    rapportExistant ? rapportExistant.date_rapport.slice(0, 10) : format(new Date(), "yyyy-MM-dd")
  )
  const [heureDebut, setHeureDebut] = useState(heureDepuisISO(rapportExistant?.heure_debut ?? null))
  const [heureFin, setHeureFin] = useState(heureDepuisISO(rapportExistant?.heure_fin ?? null))
  const [itineraire, setItineraire] = useState(rapportExistant?.itineraire ?? "")
  const [commentaire, setCommentaire] = useState(rapportExistant?.commentaire ?? "")
  const [donnees, setDonnees] = useState<Record<string, string | boolean>>(
    (rapportExistant?.donnees as Record<string, string | boolean>) ?? {}
  )
  const [arrets, setArrets] = useState<ArretDraft[]>(arretsDepuisExistant(rapportExistant))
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
    // Compression séquentielle (évite les pics mémoire sur mobile) — corrige les échecs d'upload
    // observés avec plusieurs photos haute résolution envoyées telles quelles.
    const processed: PhotoPreview[] = []
    for (const f of files) {
      const compressed = await compressImage(f, 1600, 0.7)
      processed.push({ file: compressed, preview: URL.createObjectURL(compressed) })
    }
    setArrets((prev) => prev.map((a) => (a.key === key ? { ...a, previews: [...a.previews, ...processed] } : a)))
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
  function removeArretExistingPhoto(key: string, index: number) {
    setArrets((prev) => prev.map((a) => (
      a.key === key ? { ...a, existingUrls: a.existingUrls.filter((_, i) => i !== index) } : a
    )))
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

  async function uploadNouvellesPhotos(previews: PhotoPreview[], contexte: string): Promise<string[]> {
    if (previews.length === 0) return []
    const formData = new FormData()
    previews.forEach((p) => formData.append("files", p.file))
    const uploadRes = await appelApi(apiClient, "/api/rapports-journaliers/upload", { method: "POST", body: formData }, contexte)
    if (!uploadRes.ok) throw new Error(`${contexte} : ${await lireErreurReponse(uploadRes)}`)
    const { urls } = await uploadRes.json()
    return urls as string[]
  }

  async function handleSubmitCreation(arretsRemplis: ArretDraft[]) {
    const arretsPayload = []
    for (let i = 0; i < arretsRemplis.length; i++) {
      const a = arretsRemplis[i]
      const urls = await uploadNouvellesPhotos(a.previews, `Envoi des photos de l'arrêt "${a.lieu_nom.trim()}"`)
      arretsPayload.push({ ordre: i, lieu_nom: a.lieu_nom.trim(), urls })
    }

    const res = await appelApi(apiClient, `/api/campagnes/${campagneId}/rapports-journaliers`, {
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
    }, "Enregistrement du rapport")
    if (!res.ok) throw new Error(`Enregistrement du rapport : ${await lireErreurReponse(res)}`)
  }

  async function handleSubmitEdition(arretsRemplis: ArretDraft[]) {
    const rapportId = rapportExistant!.id_rapport_journalier
    const base = `/api/campagnes/${campagneId}/rapports-journaliers/${rapportId}`

    const patchRes = await appelApi(apiClient, base, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date_rapport: dateRapport,
        heure_debut: heureDebut || null,
        heure_fin: heureFin || null,
        commentaire: commentaire.trim() || "",
        itineraire: itineraire.trim() || "",
        donnees: buildDonneesPayload(),
      }),
    }, "Modification du rapport")
    if (!patchRes.ok) throw new Error(`Modification du rapport : ${await lireErreurReponse(patchRes)}`)

    // Arrêts retirés du formulaire depuis le rapport d'origine → suppression côté serveur.
    const idsConserves = new Set(arretsRemplis.filter((a) => a.id_arret).map((a) => a.id_arret))
    for (const original of rapportExistant!.arrets) {
      if (!idsConserves.has(original.id_arret)) {
        const contexte = `Suppression de l'arrêt "${original.lieu_nom}"`
        const delRes = await appelApi(apiClient, `${base}/arrets/${original.id_arret}`, { method: "DELETE" }, contexte)
        if (!delRes.ok) throw new Error(`${contexte} : ${await lireErreurReponse(delRes)}`)
      }
    }

    for (let i = 0; i < arretsRemplis.length; i++) {
      const a = arretsRemplis[i]
      const nom = a.lieu_nom.trim()
      const nouvellesUrls = await uploadNouvellesPhotos(a.previews, `Envoi des photos de l'arrêt "${nom}"`)
      const urls = [...a.existingUrls, ...nouvellesUrls]

      if (a.id_arret) {
        const contexte = `Modification de l'arrêt "${nom}"`
        const patchArretRes = await appelApi(apiClient, `${base}/arrets/${a.id_arret}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lieu_nom: nom, urls, ordre: i }),
        }, contexte)
        if (!patchArretRes.ok) throw new Error(`${contexte} : ${await lireErreurReponse(patchArretRes)}`)
      } else {
        const contexte = `Ajout de l'arrêt "${nom}"`
        const postArretRes = await appelApi(apiClient, `${base}/arrets`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lieu_nom: nom, urls, ordre: i }),
        }, contexte)
        if (!postArretRes.ok) throw new Error(`${contexte} : ${await lireErreurReponse(postArretRes)}`)
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!dateRapport) { toast.error("La date du rapport est requise"); return }

    const arretsRemplis = arrets.filter((a) => a.lieu_nom.trim())
    for (const a of arretsRemplis) {
      if (a.existingUrls.length === 0 && a.previews.length === 0) {
        toast.error(`Ajoutez au moins une photo pour l'arrêt "${a.lieu_nom}"`)
        return
      }
    }

    for (const champ of champsActifs) {
      if (champ.obligatoire && (donnees[champ.cle] === undefined || donnees[champ.cle] === "")) {
        toast.error(`Le champ "${champ.label}" est requis`)
        return
      }
    }

    setSubmitting(true)
    try {
      if (modeEdition) await handleSubmitEdition(arretsRemplis)
      else await handleSubmitCreation(arretsRemplis)

      toast.success(modeEdition ? "Rapport journalier modifié avec succès" : "Rapport journalier enregistré avec succès")
      arrets.forEach((a) => a.previews.forEach((p) => URL.revokeObjectURL(p.preview)))
      onSuccess?.()
    } catch (err) {
      console.error("[RapportJournalierForm] Échec de l'enregistrement", err)
      toast.error(err instanceof Error ? err.message : "Erreur inconnue. Veuillez réessayer.")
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
      {heureDebut && heureFin && heureFin < heureDebut && (
        <p className="text-xs text-gray-400 -mt-2">
          Déploiement de nuit détecté (fin avant début) — l&apos;heure de fin sera comptée le lendemain.
        </p>
      )}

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

            {arret.existingUrls.length > 0 && (
              <div>
                <p className="text-xs text-gray-400 mb-1.5">Photos déjà enregistrées</p>
                <div className="grid grid-cols-3 gap-2">
                  {arret.existingUrls.map((url, i) => (
                    <div key={url} className="relative aspect-square rounded-lg overflow-hidden border border-gray-100 dark:border-gray-600 bg-gray-100 dark:bg-gray-700 group">
                      <img src={url} alt="" className="w-full h-full object-cover" />
                      <button type="button" onClick={() => removeArretExistingPhoto(arret.key, i)}
                        className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full shadow-md opacity-0 group-hover:opacity-100 sm:opacity-100 transition-opacity">
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <PhotoZone
              label={arret.existingUrls.length > 0 ? "Ajouter d'autres photos" : "Photos de l'arrêt"}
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
          {submitting ? "Enregistrement..." : modeEdition ? "Enregistrer les modifications" : "Enregistrer le rapport"}
        </button>
      </div>
    </form>
  )
}
