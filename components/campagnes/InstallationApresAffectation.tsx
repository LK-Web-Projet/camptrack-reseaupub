"use client"

import { useRef, useState } from "react"
import { AlertTriangle, Camera, Check, ClipboardList, Loader2 } from "lucide-react"
import { toast } from "react-toastify"
import { useAuth } from "@/app/context/AuthContext"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import PhotoZone from "@/components/shared/PhotoZone"
import { usePhotosFormulaire } from "@/hooks/usePhotosFormulaire"
import {
  basculerConstat,
  CONSTAT_TOUT_BON,
  CONSTATS_MATERIEL,
  descriptionConstats,
  etatSelonConstats,
  NOM_MATERIEL_GENERIQUE,
} from "@/lib/business/constatsMateriel"

/**
 * Détail campagne, juste après « Assigner » (campagnes avec véhicule) : une seule fenêtre par prestataire
 * assigné, l'un après l'autre. Deux sections titrées, « Vérification du matériel » puis « Photo de
 * l'affiche », enregistrées d'un coup par
 * les mêmes routes que les fenêtres habituelles (PUT image_affiche, POST /api/materiels-cases).
 * La photo de l'affiche sert aussi de preuve à la vérification. « Plus tard » passe au suivant : les
 * boutons du tableau restent là pour le faire ensuite.
 *
 * À monter avec key = id du prestataire : l'état repart de zéro à chaque prestataire.
 */

export interface PrestataireAInstaller {
  id_prestataire: string
  nom?: string
  prenom?: string
  plaque?: string | null
}

const SECTION_CLASS = "space-y-4 rounded-xl border border-gray-200 dark:border-gray-700 p-4"
const TITRE_SECTION_CLASS = "flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-white"
const LABEL_CLASS = "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5"

const ETATS = [
  { code: "BON", libelle: "Bon", classe: "bg-green-100 border-green-300 text-green-800" },
  { code: "MOYEN", libelle: "Moyen", classe: "bg-yellow-100 border-yellow-300 text-yellow-800" },
  { code: "MAUVAIS", libelle: "Mauvais", classe: "bg-red-100 border-red-300 text-red-800" },
] as const

export default function InstallationApresAffectation({
  campagneId,
  prestataire,
  position,
  total,
  avecPhoto,
  avecVerification,
  onPlusTard,
  onEnregistre,
  onFermer,
}: {
  campagneId: string
  prestataire: PrestataireAInstaller
  /** Rang du prestataire dans la file (1 pour le premier) */
  position: number
  total: number
  /** Droit d'enregistrer la photo de l'affiche (prestataires.ecriture) */
  avecPhoto: boolean
  /** Droit d'enregistrer la vérification (materiels_cases.ecriture) */
  avecVerification: boolean
  /** Rien n'est enregistré pour ce prestataire : passer au suivant */
  onPlusTard: () => void
  /** Ce qui était demandé est enregistré : passer au suivant */
  onEnregistre: () => void
  /** Croix : arrêter pour tous les prestataires restants */
  onFermer: () => void
}) {
  const { apiClient } = useAuth()
  const affiche = usePhotosFormulaire()
  const autresPhotos = usePhotosFormulaire()
  const [constats, setConstats] = useState<string[]>([CONSTAT_TOUT_BON])
  const [observations, setObservations] = useState("")
  const [envoi, setEnvoi] = useState(false)

  // Déjà fait lors d'un essai précédent : « Enregistrer » après un échec ne le refait pas
  const [afficheEnregistree, setAfficheEnregistree] = useState<string | null>(null)
  const [verificationEnregistree, setVerificationEnregistree] = useState(false)
  const urlsEnvoyees = useRef(new Map<File, string>())

  const etat = etatSelonConstats(constats)
  const nomComplet = `${prestataire.prenom ?? ""} ${prestataire.nom ?? ""}`.trim() || "Prestataire"
  const photoAffiche = affiche.previews[0]?.file ?? null
  const manquePhoto = avecPhoto && !photoAffiche && !afficheEnregistree
  const enCompression = affiche.enCompression || autresPhotos.enCompression

  const envoyerPhoto = async (fichier: File, route: string): Promise<string | null> => {
    const dejaEnvoyee = urlsEnvoyees.current.get(fichier)
    if (dejaEnvoyee) return dejaEnvoyee
    const formData = new FormData()
    formData.append("file", fichier)
    const res = await apiClient(route, { method: "POST", body: formData })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.url) {
      toast.error(data.message || data.error || "La photo n'a pas pu être envoyée")
      return null
    }
    urlsEnvoyees.current.set(fichier, data.url as string)
    return data.url as string
  }

  const enregistrer = async () => {
    if (envoi || enCompression) return
    if (manquePhoto) {
      toast.warning("Prenez la photo de l'affiche, ou choisissez « Plus tard ».")
      return
    }
    setEnvoi(true)
    try {
      // 1. Photo de l'affiche
      let urlAffiche = afficheEnregistree
      if (avecPhoto && !urlAffiche && photoAffiche) {
        const url = await envoyerPhoto(photoAffiche, "/api/campagnes/upload")
        if (!url) return
        const res = await apiClient(`/api/campagnes/${campagneId}/prestataires/${prestataire.id_prestataire}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image_affiche: url }),
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          toast.error(data.message || data.error || "La photo de l'affiche n'a pas pu être enregistrée")
          return
        }
        urlAffiche = url
        setAfficheEnregistree(url)
      }

      // 2. Vérification du matériel (la photo de l'affiche en tête des preuves)
      if (avecVerification && !verificationEnregistree) {
        const urls: string[] = urlAffiche ? [urlAffiche] : []
        for (const { file } of autresPhotos.previews) {
          const url = await envoyerPhoto(file, "/api/materiels-cases/upload")
          if (!url) return
          urls.push(url)
        }
        const res = await apiClient("/api/materiels-cases", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id_prestataire: prestataire.id_prestataire,
            id_campagne: campagneId,
            nom_materiel: NOM_MATERIEL_GENERIQUE,
            etat,
            description: descriptionConstats(constats, observations) || null,
            photo_url: urls[0] ?? null,
            preuve_media: urls.length > 0 ? JSON.stringify(urls) : null,
          }),
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          toast.error(data.message || data.error || "La vérification n'a pas pu être enregistrée")
          // 409 : déjà vérifié (par un collègue) — rien de plus à faire pour ce prestataire
          if (res.status !== 409) return
        }
        setVerificationEnregistree(true)
      }

      toast.success(`Installation enregistrée — ${nomComplet}`)
      onEnregistre()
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
          <DialogTitle>Installation{total > 1 ? ` — ${position} sur ${total}` : ""}</DialogTitle>
          <DialogDescription>
            {nomComplet}
            {prestataire.plaque ? ` · ${prestataire.plaque}` : ""}
          </DialogDescription>
        </DialogHeader>

        {avecVerification && (
          <section className={SECTION_CLASS} aria-labelledby="titre-verification-materiel">
            <h3 id="titre-verification-materiel" className={TITRE_SECTION_CLASS}>
              <ClipboardList className="w-5 h-5 text-amber-600" />
              Vérification du matériel
            </h3>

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
              <label htmlFor="observations-installation" className={LABEL_CLASS}>
                Description <span className="normal-case font-normal text-gray-400">(facultatif)</span>
              </label>
              <textarea
                id="observations-installation"
                rows={3}
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="Détails sur l'état du matériel…"
                className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white placeholder-gray-400 resize-none focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"
              />
            </div>

            {/* Photos du matériel en plus de l'affiche : pas de caméra automatique (celle de l'affiche suffit) */}
            <PhotoZone
              label="Photos du matériel (facultatif)"
              cameraAuto={false}
              previews={autresPhotos.previews}
              onAdd={autresPhotos.ajouter}
              onRemove={autresPhotos.retirer}
              onClear={autresPhotos.vider}
            />
          </section>
        )}

        {avecPhoto && (
          <section className={SECTION_CLASS} aria-labelledby="titre-photo-affiche">
            <h3 id="titre-photo-affiche" className={TITRE_SECTION_CLASS}>
              <Camera className="w-5 h-5 text-sky-600" />
              Photo de l&apos;affiche
            </h3>
            {afficheEnregistree ? (
              <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
                <Check className="w-4 h-4" /> Photo de l&apos;affiche enregistrée
              </p>
            ) : (
              <PhotoZone
                label="Photo du panneau installé"
                required
                multiple={false}
                previews={affiche.previews}
                onAdd={affiche.ajouter}
                onRemove={affiche.retirer}
                onClear={affiche.vider}
              />
            )}
          </section>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onPlusTard}
            disabled={envoi}
            className="flex-1 min-h-12 rounded-xl border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 font-medium disabled:opacity-50"
          >
            Plus tard
          </button>
          <button
            type="button"
            onClick={enregistrer}
            disabled={envoi || enCompression || manquePhoto}
            className="flex-[2] min-h-12 rounded-xl bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2"
          >
            {envoi ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
            Enregistrer
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
