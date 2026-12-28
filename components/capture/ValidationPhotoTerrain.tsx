"use client"

import { useEffect, useMemo, useState } from "react"
import { Check, Loader2, MapPin, Pencil, Search } from "lucide-react"
import { toast } from "react-toastify"
import { useAuth } from "@/app/context/AuthContext"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formaterDateHeureBenin } from "@/lib/utils/dateHeureBenin"
import { cleNomLieu, positionSerie, VILLE_PAR_DEFAUT } from "@/lib/business/capturePhotoTerrain"

/**
 * Écran Capture, « Photo terrain » : écran de validation ouvert par « Terminer ». Tout est déjà rempli :
 * le lieu le plus proche (trouvé par le GPS, sans service extérieur) est choisi d'office, la date et
 * l'heure sont celles de la première photo. La personne ne fait que « Valider », sauf si le lieu est faux
 * (« Changer » : liste avec recherche, ou nouveau lieu écrit à la main).
 */

export interface PhotoSerie {
  id_capture: string
  url: string
  date_prise: string
  latitude: number | null
  longitude: number | null
  precision_gps: number | null
}

interface LieuPropose {
  id_lieu: string
  nom: string
  ville: string
  distance: number | null
  proche: boolean
  campagne: boolean
}

type ChoixLieu = { id_lieu: string } | { nom: string; ville: string } | null

const INPUT_CLASS =
  "w-full min-h-11 px-3 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"
const LABEL_CLASS = "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5"

function distanceLisible(m: number): string {
  return m < 1000 ? `à ${m} m` : `à ${(m / 1000).toFixed(1).replace(".", ",")} km`
}

export default function ValidationPhotoTerrain({
  idCampagne,
  photos,
  onFermer,
  onValide,
}: {
  idCampagne: string
  /** Photos de la série, de la plus ancienne à la plus récente. */
  photos: PhotoSerie[]
  onFermer: () => void
  onValide: () => void
}) {
  const { apiClient } = useAuth()
  const [lieux, setLieux] = useState<LieuPropose[] | null>(null)
  const [choix, setChoix] = useState<ChoixLieu>(null)
  const [changer, setChanger] = useState(false)
  const [recherche, setRecherche] = useState("")
  const [nouveau, setNouveau] = useState<{ nom: string; ville: string } | null>(null)
  const [objet, setObjet] = useState("")
  const [envoi, setEnvoi] = useState(false)

  const position = useMemo(() => positionSerie(photos), [photos])
  // Valeurs simples : la liste n'est pas rechargée (ni le choix perdu) à chaque rendu du parent
  const latitude = position?.latitude ?? null
  const longitude = position?.longitude ?? null

  // Lieux classés par le serveur ; le plus proche (moins de 150 m) est choisi d'office
  useEffect(() => {
    let actif = true
    const params = new URLSearchParams({ id_campagne: idCampagne })
    if (latitude !== null && longitude !== null) {
      params.set("latitude", String(latitude))
      params.set("longitude", String(longitude))
    }
    apiClient(`/api/captures/lieux?${params}`)
      .then(async (res) => {
        if (!res.ok) throw new Error()
        const data = await res.json()
        if (!actif) return
        const liste: LieuPropose[] = data.lieux ?? []
        setLieux(liste)
        const proche = liste.find((l) => l.proche)
        if (proche) setChoix({ id_lieu: proche.id_lieu })
        else setChanger(true)
      })
      .catch(() => {
        if (!actif) return
        setLieux([])
        setChanger(true)
      })
    return () => {
      actif = false
    }
  }, [apiClient, idCampagne, latitude, longitude])

  const lieuChoisi = choix && "id_lieu" in choix ? lieux?.find((l) => l.id_lieu === choix.id_lieu) : undefined
  const filtres = useMemo(() => {
    const cle = cleNomLieu(recherche)
    const liste = lieux ?? []
    return cle ? liste.filter((l) => cleNomLieu(`${l.nom} ${l.ville}`).includes(cle)) : liste
  }, [lieux, recherche])

  const choisirLieu = (id: string) => {
    setChoix({ id_lieu: id })
    setNouveau(null)
    setChanger(false)
    setRecherche("")
  }

  const ecrireNouveau = () => {
    setNouveau({ nom: recherche.trim(), ville: VILLE_PAR_DEFAUT })
    setChoix(null)
  }

  const lieuValide: ChoixLieu = nouveau ? (nouveau.nom.trim() ? nouveau : null) : choix

  const valider = async () => {
    if (!lieuValide || envoi) return
    setEnvoi(true)
    try {
      const corps = {
        id_campagne: idCampagne,
        ids: photos.map((p) => p.id_capture),
        ...("id_lieu" in lieuValide
          ? { id_lieu: lieuValide.id_lieu }
          : { lieu_nom: lieuValide.nom.trim(), lieu_ville: lieuValide.ville.trim() }),
        ...(objet.trim() ? { objet: objet.trim() } : {}),
      }
      const res = await apiClient("/api/captures/photo-terrain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corps),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.message || "Enregistrement refusé")
        // Photos déjà rangées ailleurs : la liste doit être rechargée
        if (res.status === 409) onValide()
        return
      }
      const r = data.resultat
      toast.success(
        // Campagne avec véhicule : le bureau vérifie avant que la photo terrain soit enregistrée
        `${r.a_traiter ? "Envoyé au bureau" : "Photo terrain enregistrée"} — ${r.lieu.nom}, ${r.nb_photos} photo${r.nb_photos > 1 ? "s" : ""}` +
          (r.ajoutee_a_saisie_existante ? " (ajoutées à la saisie du jour)" : "")
      )
      onValide()
    } catch {
      toast.error("Pas de connexion : réessayez une fois le réseau revenu")
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !envoi && onFermer()}>
      <DialogContent className="sm:max-w-lg max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Valider la photo terrain</DialogTitle>
          <DialogDescription>
            {photos.length} photo{photos.length > 1 ? "s" : ""} · {formaterDateHeureBenin(photos[0]?.date_prise)}
          </DialogDescription>
        </DialogHeader>

        <ul className="flex gap-2 overflow-x-auto pb-1">
          {photos.map((p) => (
            <li key={p.id_capture} className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element -- photo Cloudinary */}
              <img src={p.url} alt="" className="w-16 h-16 rounded-lg object-cover" />
            </li>
          ))}
        </ul>

        {/* Lieu */}
        <div>
          <span className={LABEL_CLASS}>Lieu</span>
          {lieux === null ? (
            <p className="flex items-center gap-2 text-sm text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Recherche du lieu…
            </p>
          ) : nouveau ? (
            <div className="space-y-2 rounded-xl border border-[#d61353]/30 bg-[#d61353]/5 p-3">
              <p className="text-xs font-medium text-[#d61353]">Nouveau lieu (sa position sera retenue)</p>
              <input
                type="text"
                placeholder="Nom du lieu *"
                value={nouveau.nom}
                onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })}
                className={INPUT_CLASS}
                autoFocus
              />
              <input
                type="text"
                placeholder="Ville"
                value={nouveau.ville}
                onChange={(e) => setNouveau({ ...nouveau, ville: e.target.value })}
                className={INPUT_CLASS}
              />
              <button
                type="button"
                onClick={() => {
                  setNouveau(null)
                  setChanger(true)
                }}
                className="min-h-11 text-xs text-gray-600 dark:text-gray-300 underline"
              >
                Choisir plutôt dans la liste
              </button>
            </div>
          ) : !changer && lieuChoisi ? (
            <div className="flex items-center gap-3 rounded-xl border border-green-200 dark:border-green-900/50 bg-green-50 dark:bg-green-900/20 p-3">
              <MapPin className="w-5 h-5 text-green-700 dark:text-green-400 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-gray-900 dark:text-white truncate">
                  {lieuChoisi.nom} <span className="font-normal text-gray-500">({lieuChoisi.ville})</span>
                </span>
                {lieuChoisi.distance !== null && (
                  <span className="block text-xs text-gray-500 dark:text-gray-400">{distanceLisible(lieuChoisi.distance)}</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => setChanger(true)}
                className="min-h-11 px-3 rounded-lg border border-gray-200 dark:border-gray-600 text-xs text-gray-700 dark:text-gray-200 shrink-0"
              >
                Changer
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {!position && (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  Pas de position GPS sur ces photos : choisissez le lieu.
                </p>
              )}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="search"
                  placeholder="Rechercher un lieu…"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  className={`${INPUT_CLASS} pl-9`}
                />
              </div>
              <ul className="max-h-60 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700 rounded-xl border border-gray-200 dark:border-gray-600">
                {filtres.map((l) => {
                  const actif = lieuChoisi?.id_lieu === l.id_lieu
                  return (
                    <li key={l.id_lieu}>
                      <button
                        type="button"
                        onClick={() => choisirLieu(l.id_lieu)}
                        className="w-full min-h-11 px-3 py-2 flex items-center gap-2 text-left hover:bg-gray-50 dark:hover:bg-gray-700"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm text-gray-900 dark:text-white truncate">{l.nom}</span>
                          <span className="block text-xs text-gray-500 dark:text-gray-400">
                            {[l.ville, l.distance !== null && l.proche ? distanceLisible(l.distance) : null, l.campagne ? "déjà sur cette campagne" : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        {actif && <Check className="w-4 h-4 text-[#d61353] shrink-0" />}
                      </button>
                    </li>
                  )
                })}
                {filtres.length === 0 && (
                  <li className="px-3 py-3 text-sm text-gray-500 dark:text-gray-400">Aucun lieu ne correspond.</li>
                )}
              </ul>
              <button
                type="button"
                onClick={ecrireNouveau}
                className="w-full min-h-11 rounded-lg border border-dashed border-gray-300 dark:border-gray-600 text-sm text-gray-700 dark:text-gray-200 flex items-center justify-center gap-2"
              >
                <Pencil className="w-4 h-4" />
                {recherche.trim() ? `Nouveau lieu : « ${recherche.trim()} »` : "Écrire un nouveau lieu"}
              </button>
            </div>
          )}
        </div>

        {/* Objet */}
        <div>
          <label htmlFor="objet-photo-terrain" className={LABEL_CLASS}>
            Objet <span className="normal-case font-normal text-gray-400">(facultatif)</span>
          </label>
          <input
            id="objet-photo-terrain"
            type="text"
            maxLength={300}
            placeholder="Description rapide…"
            value={objet}
            onChange={(e) => setObjet(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <button
          type="button"
          onClick={valider}
          disabled={!lieuValide || envoi}
          className="w-full min-h-12 rounded-xl bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2"
        >
          {envoi ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
          Valider
        </button>
      </DialogContent>
    </Dialog>
  )
}
