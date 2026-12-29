"use client"

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages"
import { useState, useEffect } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { format } from "date-fns"
import { Plus, Trash2, MapPin, Clock, CalendarDays, X, ArrowUp, ArrowDown, Route } from "lucide-react"
import PhotoZone, { type PhotoPreview, compressImage } from "@/components/shared/PhotoZone"
import type { ServiceChampRapport } from "@/components/services/ServiceChampRapportFormModal"
import { formatItineraire } from "@/lib/utils/itineraireFormat"

interface LieuOption { id_lieu: string; nom: string; ville: string }

interface ArretDraft {
  key: string
  /** Présent uniquement en édition, pour un arrêt déjà enregistré côté serveur. */
  id_arret?: string
  lieu_nom: string
  /** Lieu choisi dans l'itinéraire — null si saisie libre (lieu absent de l'itinéraire). */
  id_lieu: string | null
  /** true = afficher un champ texte libre au lieu du sélecteur (lieu hors itinéraire). */
  manuel: boolean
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
  itineraire_lieux?: Array<{ id_lieu: string; ordre: number; nom: string; ville: string }>
  donnees: Record<string, unknown> | null
  commentaire: string | null
  arrets: Array<{ id_arret: string; lieu_nom: string; id_lieu?: string | null; urls: string[] }>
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

function nouvelArret(lieuDefaut?: LieuOption): ArretDraft {
  return {
    key: `${Date.now()}-${Math.random()}`,
    lieu_nom: lieuDefaut?.nom ?? "",
    id_lieu: lieuDefaut?.id_lieu ?? null,
    manuel: !lieuDefaut,
    existingUrls: [],
    previews: [],
  }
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
    id_lieu: a.id_lieu ?? null,
    manuel: !a.id_lieu,
    existingUrls: a.urls,
    previews: [],
  }))
}

function itineraireLieuxDepuisExistant(rapport?: RapportJournalierExistant): LieuOption[] {
  if (!rapport?.itineraire_lieux) return []
  return rapport.itineraire_lieux
    .slice()
    .sort((a, b) => a.ordre - b.ordre)
    .map((l) => ({ id_lieu: l.id_lieu, nom: l.nom, ville: l.ville }))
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
  const [commentaire, setCommentaire] = useState(rapportExistant?.commentaire ?? "")
  const [donnees, setDonnees] = useState<Record<string, string | boolean>>(
    (rapportExistant?.donnees as Record<string, string | boolean>) ?? {}
  )
  const [arrets, setArrets] = useState<ArretDraft[]>(arretsDepuisExistant(rapportExistant))
  const [submitting, setSubmitting] = useState(false)

  // Itinéraire = liste ordonnée de lieux choisis à l'avance ; chaque arrêt pioche ensuite dedans
  // (voir addArret) au lieu de retaper un nom à chaque fois. `itineraire` (texte, envoyé à l'API pour
  // rester compatible avec les PDF existants) est dérivé de cette liste, plus tapé à la main.
  const [itineraireLieux, setItineraireLieux] = useState<LieuOption[]>(itineraireLieuxDepuisExistant(rapportExistant))
  const [tousLesLieux, setTousLesLieux] = useState<LieuOption[]>([])
  const [rechercheLieu, setRechercheLieu] = useState("")
  // Un même lieu peut figurer plusieurs fois dans l'itinéraire (aller-retour) ; la liste déroulante
  // des arrêts ne le propose qu'une fois (même valeur, et clé React unique).
  const lieuxChoixArret = itineraireLieux.filter((l, i) => itineraireLieux.findIndex((x) => x.id_lieu === l.id_lieu) === i)

  useEffect(() => {
    let annule = false
    chargerToutesLesPages<any>(apiClient, "/api/lieux", "lieux")
      .then((tous) => {
        if (!annule && tous) {
          setTousLesLieux(tous.map((l: LieuOption) => ({ id_lieu: l.id_lieu, nom: l.nom, ville: l.ville })))
        }
      })
      .catch(() => {})
    return () => { annule = true }
  }, [apiClient])

  function setDonnee(cle: string, valeur: string | boolean) {
    setDonnees((prev) => ({ ...prev, [cle]: valeur }))
  }

  function ajouterLieuItineraire(lieu: LieuOption) {
    setItineraireLieux((prev) => [...prev, lieu])
    setRechercheLieu("")
  }
  function retirerLieuItineraire(index: number) {
    setItineraireLieux((prev) => prev.filter((_, i) => i !== index))
  }
  function deplacerLieuItineraire(index: number, direction: -1 | 1) {
    setItineraireLieux((prev) => {
      const cible = index + direction
      if (cible < 0 || cible >= prev.length) return prev
      const copie = [...prev]
      ;[copie[index], copie[cible]] = [copie[cible], copie[index]]
      return copie
    })
  }

  function addArret() {
    setArrets((prev) => {
      // Présélectionne le premier lieu de l'itinéraire pas encore utilisé par un arrêt du brouillon
      // courant — recalculé à chaque ajout (pas un simple index) pour rester correct même si des
      // arrêts ont été retirés ou réordonnés entre-temps.
      const idsUtilises = new Set(prev.filter((a) => a.id_lieu).map((a) => a.id_lieu))
      const prochainLieu = itineraireLieux.find((l) => !idsUtilises.has(l.id_lieu))
      return [...prev, nouvelArret(prochainLieu)]
    })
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
    // Une photo inconvertible (ex. HEIC) est ignorée avec un message, sans faire perdre les autres.
    const processed: PhotoPreview[] = []
    for (const f of files) {
      try {
        const compressed = await compressImage(f, 1600, 0.7)
        processed.push({ file: compressed, preview: URL.createObjectURL(compressed) })
      } catch (err) {
        toast.error(err instanceof Error ? err.message : `Impossible d'ajouter la photo "${f.name}"`)
      }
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
    // Une requête par photo : chaque envoi reste petit (sous la limite de taille du proxy/serveur)
    // et une connexion lente ne fait échouer qu'une photo à la fois.
    const urls: string[] = []
    for (let i = 0; i < previews.length; i++) {
      const formData = new FormData()
      formData.append("files", previews[i].file)
      const ctx = previews.length > 1 ? `${contexte} (photo ${i + 1}/${previews.length})` : contexte
      const uploadRes = await appelApi(apiClient, "/api/rapports-journaliers/upload", { method: "POST", body: formData }, ctx)
      if (!uploadRes.ok) throw new Error(`${ctx} : ${await lireErreurReponse(uploadRes)}`)
      const data = await uploadRes.json()
      urls.push(...(data.urls as string[]))
    }
    return urls
  }

  async function handleSubmitCreation(arretsRemplis: ArretDraft[]) {
    const arretsPayload = []
    for (let i = 0; i < arretsRemplis.length; i++) {
      const a = arretsRemplis[i]
      const urls = await uploadNouvellesPhotos(a.previews, `Envoi des photos de l'arrêt "${a.lieu_nom.trim()}"`)
      arretsPayload.push({ ordre: i, lieu_nom: a.lieu_nom.trim(), id_lieu: a.id_lieu || undefined, urls })
    }

    const res = await appelApi(apiClient, `/api/campagnes/${campagneId}/rapports-journaliers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date_rapport: dateRapport,
        heure_debut: heureDebut || undefined,
        heure_fin: heureFin || undefined,
        commentaire: commentaire.trim() || undefined,
        itineraire: formatItineraire(itineraireLieux.map((l) => l.nom)) || undefined,
        itineraire_lieux: itineraireLieux.map((l) => l.id_lieu),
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
        itineraire: formatItineraire(itineraireLieux.map((l) => l.nom)) || "",
        itineraire_lieux: itineraireLieux.map((l) => l.id_lieu),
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
          body: JSON.stringify({ lieu_nom: nom, id_lieu: a.id_lieu, urls, ordre: i }),
        }, contexte)
        if (!patchArretRes.ok) throw new Error(`${contexte} : ${await lireErreurReponse(patchArretRes)}`)
      } else {
        const contexte = `Ajout de l'arrêt "${nom}"`
        const postArretRes = await appelApi(apiClient, `${base}/arrets`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lieu_nom: nom, id_lieu: a.id_lieu || undefined, urls, ordre: i }),
        }, contexte)
        if (!postArretRes.ok) throw new Error(`${contexte} : ${await lireErreurReponse(postArretRes)}`)
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!dateRapport) { toast.error("La date du rapport est requise"); return }

    // Un arrêt avec des photos mais sans lieu était auparavant écarté en silence : le rapport
    // s'enregistrait "avec succès" sans le nouvel arrêt. On bloque désormais avec un message.
    const sansLieu = arrets.findIndex((a) => !a.lieu_nom.trim() && (a.previews.length > 0 || a.existingUrls.length > 0))
    if (sansLieu !== -1) {
      toast.error(`Indiquez le lieu de l'arrêt ${sansLieu + 1}`)
      return
    }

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

      <div className="space-y-2">
        <label className={`${LABEL_CLASS} flex items-center gap-1`}><Route className="w-3.5 h-3.5" />Itinéraire de la journée (optionnel)</label>
        <p className="text-xs text-gray-400 -mt-1">
          Choisissez les lieux de la tournée dans l&apos;ordre — chaque arrêt pourra ensuite piocher
          directement dedans.
        </p>
        {itineraireLieux.length > 0 && (
          <ol className="space-y-1.5">
            {itineraireLieux.map((l, i) => (
              <li key={`${l.id_lieu}-${i}`} className="flex items-center gap-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm">
                <span className="w-5 h-5 rounded-full bg-[#d61353]/10 text-[#d61353] text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                <span className="flex-1 truncate text-gray-800 dark:text-gray-100">{l.nom}{l.ville ? ` (${l.ville})` : ""}</span>
                <button type="button" onClick={() => deplacerLieuItineraire(i, -1)} disabled={i === 0} className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30 transition">
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => deplacerLieuItineraire(i, 1)} disabled={i === itineraireLieux.length - 1} className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30 transition">
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => retirerLieuItineraire(i)} className="text-red-500 hover:text-red-700 transition">
                  <X className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ol>
        )}
        <div className="relative">
          <input type="text" placeholder="Rechercher un lieu à ajouter…"
            value={rechercheLieu} onChange={(e) => setRechercheLieu(e.target.value)} className={INPUT_CLASS} />
          {rechercheLieu.trim() && (() => {
            const q = rechercheLieu.trim().toLowerCase()
            const resultats = tousLesLieux.filter((l) => l.nom.toLowerCase().includes(q) || l.ville?.toLowerCase().includes(q))
            return (
              <div className="absolute z-10 mt-1 w-full max-h-48 overflow-y-auto bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg shadow-lg divide-y divide-gray-50 dark:divide-gray-700">
                {resultats.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-3">Aucun lieu trouvé</p>
                ) : (
                  resultats.slice(0, 20).map((l) => (
                    <button type="button" key={l.id_lieu} onClick={() => ajouterLieuItineraire(l)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-left hover:bg-gray-50 dark:hover:bg-gray-700/50 transition">
                      <span className="truncate text-gray-800 dark:text-gray-100">{l.nom}{l.ville ? ` (${l.ville})` : ""}</span>
                      <Plus className="w-3.5 h-3.5 text-[#d61353] shrink-0" />
                    </button>
                  ))
                )}
              </div>
            )
          })()}
        </div>
        {tousLesLieux.length === 0 && (
          <p className="text-xs text-gray-400">
            Aucun lieu disponible — ajoutez-en un dans la page Lieux avant de construire l&apos;itinéraire.
          </p>
        )}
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
            {itineraireLieux.length > 0 && !arret.manuel ? (
              <select
                value={arret.id_lieu ?? ""}
                onChange={(e) => {
                  const v = e.target.value
                  if (v === "__manuel__") {
                    updateArret(arret.key, { manuel: true, id_lieu: null })
                  } else {
                    const lieu = itineraireLieux.find((l) => l.id_lieu === v)
                    updateArret(arret.key, { id_lieu: v, lieu_nom: lieu?.nom ?? "" })
                  }
                }}
                className={INPUT_CLASS}
              >
                <option value="" disabled>Choisir un lieu de l&apos;itinéraire</option>
                {lieuxChoixArret.map((l) => (
                  <option key={l.id_lieu} value={l.id_lieu}>{l.nom}</option>
                ))}
                <option value="__manuel__">Autre (saisie libre)</option>
              </select>
            ) : (
              <div className="space-y-1">
                <input type="text" placeholder="Nom du lieu"
                  value={arret.lieu_nom} onChange={(e) => updateArret(arret.key, { lieu_nom: e.target.value, id_lieu: null })} className={INPUT_CLASS} />
                {itineraireLieux.length > 0 && (
                  <button type="button" onClick={() => updateArret(arret.key, { manuel: false })} className="text-xs text-[#d61353] hover:underline">
                    ← Choisir depuis l&apos;itinéraire
                  </button>
                )}
              </div>
            )}

            {arret.existingUrls.length > 0 && (
              <div>
                <p className="text-xs text-gray-400 mb-1.5">Photos déjà enregistrées</p>
                <div className="grid grid-cols-3 gap-2">
                  {arret.existingUrls.map((url, i) => (
                    <div key={url} className="relative aspect-square rounded-lg overflow-hidden border border-gray-100 dark:border-gray-600 bg-gray-100 dark:bg-gray-700 group">
                      <img src={url} alt="" className="w-full h-full object-cover" />
                      <button type="button" onClick={() => removeArretExistingPhoto(arret.key, i)}
                        className="absolute top-1 right-1 p-1 pointer-coarse:p-2 bg-red-500 text-white rounded-full shadow-md opacity-0 group-hover:opacity-100 sm:opacity-100 pointer-coarse:opacity-100 transition-opacity">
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
              cameraAuto={arret.existingUrls.length === 0}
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
