"use client"

import { useRef, useState } from "react"
import { AlertTriangle, Camera, Check, Loader2, X } from "lucide-react"
import { toast } from "react-toastify"
import { useAuth } from "@/app/context/AuthContext"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  basculerConstat,
  CONSTAT_TOUT_BON,
  CONSTATS_MATERIEL,
  descriptionConstats,
  etatSelonConstats,
  NOM_MATERIEL_GENERIQUE,
} from "@/lib/business/constatsMateriel"

/**
 * Écran Capture, « Vérification du matériel » (campagnes avec véhicule) : ouvert juste après la photo.
 * Constats à cocher, état calculé, description ; « Valider » enregistre directement la vérification,
 * par la même route que le formulaire classique (POST /api/materiels-cases) : mêmes contrôles, même
 * pénalité, même paiement. Rien ne passe par « Photos à traiter ».
 */

export interface PhotoVerification {
  fichier: File
  apercu: string
}

const LABEL_CLASS = "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5"

const ETATS = [
  { code: "BON", libelle: "Bon", classe: "bg-green-100 border-green-300 text-green-800" },
  { code: "MOYEN", libelle: "Moyen", classe: "bg-yellow-100 border-yellow-300 text-yellow-800" },
  { code: "MAUVAIS", libelle: "Mauvais", classe: "bg-red-100 border-red-300 text-red-800" },
] as const

export default function ValidationVerification({
  idCampagne,
  prestataire,
  photos,
  onAjouterPhoto,
  onRetirerPhoto,
  onFermer,
  onValide,
}: {
  idCampagne: string
  prestataire: { id_prestataire: string; nom: string; prenom: string; plaque: string | null }
  photos: PhotoVerification[]
  onAjouterPhoto: () => void
  onRetirerPhoto: (photo: PhotoVerification) => void
  onFermer: () => void
  onValide: () => void
}) {
  const { apiClient } = useAuth()
  const [constats, setConstats] = useState<string[]>([CONSTAT_TOUT_BON])
  const [observations, setObservations] = useState("")
  const [envoi, setEnvoi] = useState(false)
  // Photos déjà envoyées : « Valider » après un échec ne les renvoie pas
  const urlsEnvoyees = useRef(new Map<File, string>())

  const etat = etatSelonConstats(constats)

  const valider = async () => {
    if (envoi || photos.length === 0) return
    setEnvoi(true)
    try {
      const urls: string[] = []
      for (const { fichier } of photos) {
        let url = urlsEnvoyees.current.get(fichier)
        if (!url) {
          const formData = new FormData()
          formData.append("file", fichier)
          const res = await apiClient("/api/materiels-cases/upload", { method: "POST", body: formData })
          const data = await res.json().catch(() => ({}))
          if (!res.ok || !data.url) {
            toast.error(data.message || data.error || "La photo n'a pas pu être envoyée")
            return
          }
          url = data.url as string
          urlsEnvoyees.current.set(fichier, url)
        }
        urls.push(url)
      }

      const res = await apiClient("/api/materiels-cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_prestataire: prestataire.id_prestataire,
          id_campagne: idCampagne,
          nom_materiel: NOM_MATERIEL_GENERIQUE,
          etat,
          description: descriptionConstats(constats, observations) || null,
          photo_url: urls[0],
          preuve_media: JSON.stringify(urls),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.message || data.error || "Enregistrement refusé")
        // Déjà vérifié (par un collègue ou l'écran classique) : la liste doit être rechargée
        if (res.status === 409) onValide()
        return
      }
      toast.success(`Vérification enregistrée — ${prestataire.prenom} ${prestataire.nom}`)
      onValide()
    } catch {
      toast.error("Pas de connexion : réessayez une fois le réseau revenu")
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !envoi && onFermer()}>
      {/* Toucher à côté ne ferme pas : la photo et les constats seraient perdus */}
      <DialogContent className="sm:max-w-lg max-h-[92dvh] overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Vérification du matériel</DialogTitle>
          <DialogDescription>
            {prestataire.prenom} {prestataire.nom}
            {prestataire.plaque ? ` · ${prestataire.plaque}` : ""}
          </DialogDescription>
        </DialogHeader>

        {/* Photos */}
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((p) => (
            <li key={p.apercu} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:) */}
              <img src={p.apercu} alt="" className="w-full aspect-square rounded-lg object-cover" />
              {photos.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRetirerPhoto(p)}
                  disabled={envoi}
                  aria-label="Retirer la photo"
                  className="absolute top-1 right-1 size-9 rounded-full bg-black/60 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={onAjouterPhoto}
              disabled={envoi}
              className="w-full aspect-square rounded-lg border border-dashed border-gray-300 dark:border-gray-600 text-xs text-gray-600 dark:text-gray-300 flex flex-col items-center justify-center gap-1"
            >
              <Camera className="w-5 h-5" /> Ajouter
            </button>
          </li>
        </ul>

        {/* Constats */}
        <div>
          <span className={LABEL_CLASS}>Constat sur le matériel</span>
          <div className="flex flex-wrap gap-2">
            {CONSTATS_MATERIEL.map((c) => {
              const choisi = constats.includes(c.id)
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={choisi}
                  onClick={() => setConstats((l) => basculerConstat(l, c.id))}
                  className={`min-h-11 px-3 rounded-full border text-xs font-medium flex items-center gap-1.5 ${
                    choisi
                      ? c.color
                      : "bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200"
                  }`}
                >
                  {choisi && <Check className="w-4 h-4" />}
                  {c.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* État calculé */}
        <div>
          <span className={LABEL_CLASS}>État calculé</span>
          <div className="grid grid-cols-3 gap-2">
            {ETATS.map((e) => (
              <div
                key={e.code}
                className={`py-2 rounded-lg border text-center text-sm font-medium ${
                  etat === e.code ? e.classe : "border-gray-200 dark:border-gray-600 text-gray-400"
                }`}
              >
                {e.libelle}
              </div>
            ))}
          </div>
          {etat === "MAUVAIS" && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-red-700 dark:text-red-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              État mauvais : une pénalité peut être appliquée au paiement du prestataire.
            </p>
          )}
        </div>

        {/* Description */}
        <div>
          <label htmlFor="observations-verification" className={LABEL_CLASS}>
            Description <span className="normal-case font-normal text-gray-400">(facultatif)</span>
          </label>
          <textarea
            id="observations-verification"
            rows={3}
            value={observations}
            onChange={(e) => setObservations(e.target.value)}
            placeholder="Détails sur l'état du matériel…"
            className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white placeholder-gray-400 resize-none focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"
          />
        </div>

        <button
          type="button"
          onClick={valider}
          disabled={envoi || photos.length === 0}
          className="w-full min-h-12 rounded-xl bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2"
        >
          {envoi ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
          Valider
        </button>
      </DialogContent>
    </Dialog>
  )
}
