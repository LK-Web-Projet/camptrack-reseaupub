"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { AlertCircle, Camera, Check, Images, Loader2, MapPin, RotateCcw } from "lucide-react"
import { toast } from "react-toastify"
import { useAuth } from "@/app/context/AuthContext"
import { compressImage, COMPRESSION_PHOTO } from "@/components/shared/PhotoZone"
import { TYPES_CAPTURE, type CodeTypeCapture } from "@/lib/business/captureRegles"

/**
 * Écran « Capture » : page d'accueil du superviseur. Il choisit la campagne et le type de photo,
 * puis photographie ; chaque photo part aussitôt dans la boîte de réception (photos_capturees),
 * où elle sera rangée plus tard par le bureau ou l'agent IA. Aucun autre champ à remplir.
 */

interface CampagneCapture {
  id_campagne: string
  nom_campagne: string
  numero_campagne: string | null
  date_debut: string
  date_fin: string
  client: { entreprise: string } | null
  service: { nom: string } | null
}

interface CaptureRecente {
  id_capture: string
  url: string
  type: CodeTypeCapture
  statut: "EN_ATTENTE" | "A_VERIFIER" | "TRAITEE" | "REJETEE"
  created_at: string
  campagne: { nom_campagne: string } | null
}

interface Envoi {
  id: string
  apercu: string
  fichier: File
  datePrise: string
  idCampagne: string
  type: CodeTypeCapture
  etat: "envoi" | "ok" | "echec"
  message?: string
}

interface Position {
  latitude: number
  longitude: number
  precision: number
}

// Derniers choix, retrouvés à la prochaine ouverture (même campagne toute la journée, en général)
const CLE_CAMPAGNE = "capture.derniereCampagne"
const CLE_TYPE = "capture.dernierType"

const LIBELLE_TYPE: Record<string, string> = Object.fromEntries(TYPES_CAPTURE.map((t) => [t.code, t.libelle]))

const STATUTS: Record<CaptureRecente["statut"], { libelle: string; classe: string }> = {
  EN_ATTENTE: { libelle: "En attente", classe: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200" },
  A_VERIFIER: { libelle: "À vérifier", classe: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" },
  TRAITEE: { libelle: "Traitée", classe: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200" },
  REJETEE: { libelle: "Rejetée", classe: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200" },
}

const LABEL_CLASS = "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2"
const CARTE_CLASS = "bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4"

function idLocal(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function lireMemoire(cle: string): string | null {
  try {
    return localStorage.getItem(cle)
  } catch {
    return null
  }
}

function ecrireMemoire(cle: string, valeur: string) {
  try {
    localStorage.setItem(cle, valeur)
  } catch {
    // Navigation privée : pas de mémoire, sans gravité
  }
}

export default function CapturePage() {
  const { apiClient } = useAuth()

  const [campagnes, setCampagnes] = useState<CampagneCapture[] | null>(null)
  const [erreurCampagnes, setErreurCampagnes] = useState(false)
  const [idCampagne, setIdCampagne] = useState<string>("")
  const [type, setType] = useState<CodeTypeCapture | null>(null)
  const [envois, setEnvois] = useState<Envoi[]>([])
  const [recents, setRecents] = useState<CaptureRecente[]>([])
  const [position, setPosition] = useState<Position | null>(null)
  const [gpsRefuse, setGpsRefuse] = useState(false)

  const inputCameraRef = useRef<HTMLInputElement>(null)
  const inputGalerieRef = useRef<HTMLInputElement>(null)
  const positionRef = useRef<Position | null>(null)
  const apercusRef = useRef<string[]>([])

  // Campagnes proposées + derniers choix mémorisés
  useEffect(() => {
    let actif = true
    apiClient("/api/captures/campagnes")
      .then(async (res) => {
        if (!res.ok) throw new Error()
        const data = await res.json()
        if (!actif) return
        const liste: CampagneCapture[] = data.campagnes ?? []
        setCampagnes(liste)
        const memoire = lireMemoire(CLE_CAMPAGNE)
        const choix = liste.find((c) => c.id_campagne === memoire) ?? (liste.length === 1 ? liste[0] : undefined)
        if (choix) setIdCampagne(choix.id_campagne)
        const typeMemoire = lireMemoire(CLE_TYPE)
        if (typeMemoire && TYPES_CAPTURE.some((t) => t.code === typeMemoire)) setType(typeMemoire as CodeTypeCapture)
      })
      .catch(() => {
        if (actif) setErreurCampagnes(true)
      })
    return () => {
      actif = false
    }
  }, [apiClient])

  // Position GPS suivie tant que l'écran est ouvert : jointe à chaque photo si le téléphone la donne
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const p = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, precision: pos.coords.accuracy }
        positionRef.current = p
        setPosition(p)
        setGpsRefuse(false)
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) setGpsRefuse(true)
      },
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 30_000 }
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [])

  // Aperçus libérés en quittant l'écran
  useEffect(() => {
    const apercus = apercusRef.current
    return () => apercus.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  // Fil « mes derniers envois » : un confort, une erreur de chargement ne bloque pas la capture
  const lireRecents = useCallback(async (): Promise<CaptureRecente[] | null> => {
    try {
      const res = await apiClient("/api/captures?auteur=moi&limit=12")
      if (!res.ok) return null
      const data = await res.json()
      return data.captures ?? []
    } catch {
      return null
    }
  }, [apiClient])

  const chargerRecents = useCallback(async () => {
    const liste = await lireRecents()
    if (liste) setRecents(liste)
  }, [lireRecents])

  useEffect(() => {
    let actif = true
    lireRecents().then((liste) => {
      if (actif && liste) setRecents(liste)
    })
    return () => {
      actif = false
    }
  }, [lireRecents])

  const majEnvoi = (id: string, modif: Partial<Envoi>) =>
    setEnvois((liste) => liste.map((e) => (e.id === id ? { ...e, ...modif } : e)))

  const envoyer = async (envoi: Envoi): Promise<boolean> => {
    majEnvoi(envoi.id, { etat: "envoi", message: undefined })
    const formData = new FormData()
    formData.append("file", envoi.fichier)
    formData.append("id_campagne", envoi.idCampagne)
    formData.append("type", envoi.type)
    formData.append("date_prise", envoi.datePrise)
    const pos = positionRef.current
    if (pos) {
      formData.append("latitude", String(pos.latitude))
      formData.append("longitude", String(pos.longitude))
      formData.append("precision_gps", String(Math.round(pos.precision)))
    }
    try {
      const res = await apiClient("/api/captures", { method: "POST", body: formData })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        majEnvoi(envoi.id, { etat: "echec", message: data.message || data.error || "Envoi refusé" })
        return false
      }
      majEnvoi(envoi.id, { etat: "ok" })
      return true
    } catch {
      majEnvoi(envoi.id, { etat: "echec", message: "Pas de connexion" })
      return false
    }
  }

  const ajouterPhotos = async (fichiers: File[]) => {
    if (!idCampagne || !type || fichiers.length === 0) return
    // Campagne et type figés au moment de la prise : changer de choix pendant l'envoi ne déplace rien
    const campagneChoisie = idCampagne
    const typeChoisi = type
    let reussies = 0
    // Une par une : une coupure de réseau ne fait perdre que la photo en cours
    for (const original of fichiers) {
      // Date de la photo d'origine (la compression crée un nouveau fichier daté de maintenant)
      const datePrise = new Date(original.lastModified || Date.now()).toISOString()
      let fichier: File
      try {
        fichier = await compressImage(original, COMPRESSION_PHOTO.maxDim, COMPRESSION_PHOTO.quality)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : `Photo illisible : ${original.name}`)
        continue
      }
      const apercu = URL.createObjectURL(fichier)
      apercusRef.current.push(apercu)
      const envoi: Envoi = {
        id: idLocal(),
        apercu,
        fichier,
        datePrise,
        idCampagne: campagneChoisie,
        type: typeChoisi,
        etat: "envoi",
      }
      setEnvois((liste) => [envoi, ...liste])
      if (await envoyer(envoi)) reussies++
    }
    if (reussies > 0) {
      toast.success(reussies === 1 ? "Photo envoyée" : `${reussies} photos envoyées`)
      chargerRecents()
    }
  }

  const surChoixFichiers = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fichiers = Array.from(e.target.files ?? [])
    // Remis à zéro pour pouvoir reprendre la même photo
    e.target.value = ""
    ajouterPhotos(fichiers)
  }

  const choisirCampagne = (id: string) => {
    setIdCampagne(id)
    if (id) ecrireMemoire(CLE_CAMPAGNE, id)
  }

  const choisirType = (code: CodeTypeCapture) => {
    setType(code)
    ecrireMemoire(CLE_TYPE, code)
  }

  const campagne = campagnes?.find((c) => c.id_campagne === idCampagne)
  const pret = Boolean(campagne && type)
  const enCours = envois.filter((e) => e.etat === "envoi").length

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-3 sm:p-4 lg:p-6">
      <div className="max-w-xl mx-auto space-y-4">
        {/* En-tête */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <Camera className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">Capture</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Choisissez la campagne et le type, puis photographiez. Le reste est fait au bureau.
            </p>
          </div>
        </div>

        {/* 1. Campagne */}
        <div className={CARTE_CLASS}>
          <label htmlFor="capture-campagne" className={LABEL_CLASS}>1. Campagne</label>
          {erreurCampagnes ? (
            <p className="text-sm text-red-600 dark:text-red-400">Impossible de charger vos campagnes. Vérifiez la connexion puis rouvrez l&apos;écran.</p>
          ) : campagnes === null ? (
            <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Chargement…</p>
          ) : campagnes.length === 0 ? (
            <p className="text-sm text-gray-600 dark:text-gray-300">Aucune campagne en cours ne vous est attribuée.</p>
          ) : (
            <>
              <select
                id="capture-campagne"
                value={idCampagne}
                onChange={(e) => choisirCampagne(e.target.value)}
                className="w-full min-h-11 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 text-base text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/40"
              >
                <option value="">Choisir une campagne…</option>
                {campagnes.map((c) => (
                  <option key={c.id_campagne} value={c.id_campagne}>
                    {c.numero_campagne ? `${c.numero_campagne} · ` : ""}{c.nom_campagne}
                  </option>
                ))}
              </select>
              {campagne && (
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                  {[campagne.client?.entreprise, campagne.service?.nom].filter(Boolean).join(" · ")}
                  {" · jusqu'au "}
                  {new Date(campagne.date_fin).toLocaleDateString("fr-FR", { timeZone: "Africa/Porto-Novo" })}
                </p>
              )}
            </>
          )}
        </div>

        {/* 2. Type de photo */}
        <div className={CARTE_CLASS}>
          <span className={LABEL_CLASS}>2. Type de photo</span>
          <div className="grid grid-cols-2 gap-2">
            {TYPES_CAPTURE.map((t) => (
              <button
                key={t.code}
                type="button"
                onClick={() => choisirType(t.code)}
                aria-pressed={type === t.code}
                className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-medium text-left transition-colors ${
                  type === t.code
                    ? "border-[#d61353] bg-[#d61353] text-white"
                    : "border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
                }`}
              >
                {t.libelle}
              </button>
            ))}
          </div>
        </div>

        {/* 3. Photographier */}
        <div className={CARTE_CLASS}>
          <span className={LABEL_CLASS}>3. Photographier</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!pret}
              onClick={() => inputCameraRef.current?.click()}
              className="min-h-14 rounded-xl bg-[#d61353] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Camera className="w-5 h-5" /> Prendre une photo
            </button>
            <button
              type="button"
              disabled={!pret}
              onClick={() => inputGalerieRef.current?.click()}
              className="min-h-14 rounded-xl border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 font-medium flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Images className="w-5 h-5" /> Depuis la galerie
            </button>
          </div>
          <input ref={inputCameraRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={surChoixFichiers} />
          <input ref={inputGalerieRef} type="file" accept="image/*" multiple className="sr-only" onChange={surChoixFichiers} />

          {!pret && (
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">Choisissez d&apos;abord la campagne et le type de photo.</p>
          )}
          <p className="mt-2 flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            {position
              ? `Position GPS jointe aux photos (à ${Math.round(position.precision)} m près)`
              : gpsRefuse
                ? "Position refusée : les photos partent sans position GPS"
                : "Recherche de la position GPS…"}
          </p>
        </div>

        {/* Envois de cette session */}
        {envois.length > 0 && (
          <div className={CARTE_CLASS}>
            <span className={LABEL_CLASS}>
              Envois {enCours > 0 ? `· ${enCours} en cours` : ""}
            </span>
            <ul className="space-y-2">
              {envois.map((e) => (
                <li key={e.id} className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:) */}
                  <img src={e.apercu} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-gray-900 dark:text-white truncate">{LIBELLE_TYPE[e.type]}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                      {campagnes?.find((c) => c.id_campagne === e.idCampagne)?.nom_campagne}
                    </p>
                    {e.etat === "echec" && <p className="text-xs text-red-600 dark:text-red-400">{e.message}</p>}
                  </div>
                  {e.etat === "envoi" && <Loader2 className="w-5 h-5 animate-spin text-gray-400 shrink-0" aria-label="Envoi en cours" />}
                  {e.etat === "ok" && <Check className="w-5 h-5 text-green-600 shrink-0" aria-label="Envoyée" />}
                  {e.etat === "echec" && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (await envoyer(e)) {
                          toast.success("Photo envoyée")
                          chargerRecents()
                        }
                      }}
                      className="min-h-11 px-3 rounded-lg border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm flex items-center gap-1 shrink-0"
                    >
                      <RotateCcw className="w-4 h-4" /> Réessayer
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {envois.some((e) => e.etat === "echec") && (
              <p className="mt-3 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Les photos non envoyées sont perdues si vous quittez cet écran : réessayez une fois le réseau revenu.
              </p>
            )}
          </div>
        )}

        {/* Derniers envois enregistrés */}
        {recents.length > 0 && (
          <div className={CARTE_CLASS}>
            <span className={LABEL_CLASS}>Mes derniers envois</span>
            <ul className="grid grid-cols-3 gap-2">
              {recents.map((r) => (
                <li key={r.id_capture} className="space-y-1">
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="block">
                    {/* eslint-disable-next-line @next/next/no-img-element -- image Cloudinary, taille variable */}
                    <img src={r.url} alt={LIBELLE_TYPE[r.type]} loading="lazy" className="w-full aspect-square rounded-lg object-cover" />
                  </a>
                  <span className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium ${STATUTS[r.statut].classe}`}>
                    {STATUTS[r.statut].libelle}
                  </span>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{LIBELLE_TYPE[r.type]}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}
