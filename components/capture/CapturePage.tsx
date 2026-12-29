"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AlertCircle, ArrowLeft, Camera, Check, Images, Loader2, MapPin, RotateCcw, UserRound, X } from "lucide-react"
import { toast } from "react-toastify"
import { useAuth } from "@/app/context/AuthContext"
import { useConfirm } from "@/components/providers/ConfirmProvider"
import { useTelephone } from "@/hooks/useTelephone"
import { estRefusDefinitif, garderEnvoi, listerEnvois, oublierEnvoi, type EnvoiGarde } from "@/lib/business/envoiCapture"
import {
  chargerListe,
  nomListePrestataires,
  oublierAutresCampagnes,
  RefusListe,
} from "@/lib/business/listesCapture"
import { formaterDateHeureBenin } from "@/lib/utils/dateHeureBenin"
import { compresserPhotos, compressImage, COMPRESSION_PHOTO } from "@/components/shared/PhotoZone"
import {
  fenetreCapture,
  TYPES_AVEC_PRESTATAIRE,
  TYPES_CAPTURE,
  TYPES_UNE_FOIS_PAR_CAMPAGNE,
  typesCaptureProposes,
  type CodeTypeCapture,
} from "@/lib/business/captureRegles"
import { lirePropositionPhotoTerrain, MAX_PHOTOS_PAR_TRAITEMENT, MOTIF_RETRAIT_AUTEUR } from "@/lib/business/captureTraitement"
import ValidationPhotoTerrain from "./ValidationPhotoTerrain"
import ValidationVerification, { type PhotoVerification, type SaisieVerification } from "./ValidationVerification"
import { CONSTAT_TOUT_BON } from "@/lib/business/constatsMateriel"
import {
  garderVerification,
  idVerification,
  listerVerifications,
  oublierVerification,
  type VerificationGardee,
} from "@/lib/business/verificationGardee"

/**
 * Campagnes avec véhicule (décision du 2026-12-14) : l'affiche d'un prestataire est enregistrée dès
 * l'envoi ; la vérification du matériel ouvre un écran (constats, état, description) dont « Valider »
 * enregistre directement la vérification ; fermée avant, elle reste dans « Vérifications à terminer ». Ni l'une ni l'autre ne passe par « Photos à traiter ».
 *
 * Écran « Capture » : page d'accueil du superviseur, en étapes (une à la fois, « Retour » pour revenir) :
 *  1. la campagne ;
 *  2. le type de photo ;
 *  3. pour l'affiche, la vérification et l'incident : les prestataires affectés. Toucher un prestataire
 *     ouvre l'appareil photo ; une fois la photo envoyée, il passe de « Reste à faire » à « Déjà faits »
 *     (affiche et vérification, faites une fois par campagne). Pour les autres types : l'appareil photo
 *     directement.
 *     « Photo terrain » : photos d'abord, puis « Terminer » ouvre un écran déjà rempli (lieu trouvé par le
 *     GPS, date et heure de la photo). « Valider » : avec véhicule, la série part dans « Photos à
 *     traiter » avec son lieu, et le bureau l'enregistre ; sans véhicule, la Photo terrain est créée
 *     aussitôt. Les photos envoyées mais pas validées sont reproposées au retour sur l'écran.
 * Chaque photo part aussitôt dans la boîte de réception (photos_capturees), où le bureau ou l'agent IA
 * la range ensuite. Aucun autre champ à remplir.
 */

interface CampagneCapture {
  id_campagne: string
  nom_campagne: string
  numero_campagne: string | null
  date_debut: string
  date_fin: string
  client: { entreprise: string } | null
  service: { nom: string; necessite_vehicule: boolean } | null
}

interface PrestataireAffecte {
  id_prestataire: string
  nom: string
  prenom: string
  plaque: string | null
  photo: string | null
  fait: { url: string | null; statut: string } | null
}

interface CaptureEnvoyee {
  id_capture: string
  url: string
  statut: "EN_ATTENTE" | "A_VERIFIER" | "TRAITEE" | "REJETEE"
  date_prise: string
  latitude: number | null
  longitude: number | null
  precision_gps: number | null
  motif_rejet: string | null
  resultat: { lieu_nom?: string } | null
  /** Lieu confirmé sur le téléphone, en attente du bureau (lirePropositionPhotoTerrain). */
  proposition: unknown
  prestataire: { id_prestataire: string; nom: string; prenom: string } | null
}

interface Envoi extends EnvoiGarde {
  apercu: string
  etat: "envoi" | "ok" | "echec"
  message?: string
  /** Écrite dans la mémoire du téléphone : elle survit à la fermeture de l'écran */
  gardee: boolean
  /** Refusée par le serveur : pas de nouvel essai automatique */
  definitif?: boolean
}

/** Vérification du matériel commencée, pas encore enregistrée. */
interface Verification extends Omit<VerificationGardee, "photos"> {
  photos: PhotoVerification[]
  /** Écrite dans la mémoire du téléphone */
  gardee: boolean
}

// Photos en cours d'envoi, hors du composant : l'écran quitté puis rouvert ne les envoie pas en double
const enVol = new Set<string>()
const DELAI_RELANCE_MS = 30_000

interface Position {
  latitude: number
  longitude: number
  precision: number
}

// Dernière campagne, retrouvée à la prochaine ouverture (même campagne toute la journée, en général)
const CLE_CAMPAGNE = "capture.derniereCampagne"

const LIBELLE_TYPE: Record<string, string> = Object.fromEntries(TYPES_CAPTURE.map((t) => [t.code, t.libelle]))

const STATUTS: Record<string, { libelle: string; classe: string }> = {
  EN_ATTENTE: { libelle: "En attente", classe: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200" },
  A_VERIFIER: { libelle: "À vérifier", classe: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" },
  TRAITEE: { libelle: "Traitée", classe: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200" },
  REJETEE: { libelle: "Rejetée", classe: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200" },
  SAISIE: { libelle: "Déjà saisie", classe: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200" },
  ENVOYEE: { libelle: "Envoyée", classe: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200" },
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

/** Date de la photo d'origine (la compression crée un nouveau fichier daté de maintenant). */
function dateDePrise(fichier: File): string {
  return (fichier.lastModified ? new Date(fichier.lastModified) : new Date()).toISOString()
}

/** Photo terrain envoyée mais pas encore validée par la personne (aucun lieu confirmé). */
function attendSonLieu(c: CaptureEnvoyee): boolean {
  return c.statut === "EN_ATTENTE" && !lirePropositionPhotoTerrain(c.proposition)
}

/** Photo envoyée, le nom du prestataire écrit dessus et son statut de traitement en haut. */
function VignettePhoto({ url, nom, statut, lien }: { url: string | null; nom: string; statut: string; lien?: boolean }) {
  const etat = STATUTS[statut] ?? STATUTS.ENVOYEE
  const image = (
    <span className="relative block w-full aspect-square overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-700">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- photo Cloudinary ou aperçu local
        <img src={url} alt={nom} loading="lazy" className="w-full h-full object-cover" />
      ) : (
        <span className="w-full h-full flex items-center justify-center">
          <UserRound className="w-10 h-10 text-gray-400" />
        </span>
      )}
      <span className={`absolute top-1 left-1 rounded px-1.5 py-0.5 text-xs font-medium ${etat.classe}`}>{etat.libelle}</span>
      <span className="absolute inset-x-0 bottom-0 bg-black/60 px-2 py-1 text-xs font-semibold text-white truncate">{nom}</span>
    </span>
  )
  return lien && url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className="block">{image}</a>
  ) : (
    image
  )
}

/** Photo de profil ronde, ou silhouette quand le prestataire n'en a pas. */
function Avatar({ url, taille }: { url: string | null; taille: "petit" | "grand" }) {
  const dim = taille === "grand" ? "w-16 h-16" : "w-12 h-12"
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- photo de profil Cloudinary
    return <img src={url} alt="" loading="lazy" className={`${dim} rounded-full object-cover`} />
  }
  return (
    <span className={`${dim} rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center`}>
      <UserRound className="w-7 h-7 text-gray-400" />
    </span>
  )
}

/** Liste non chargée (rien à afficher), ou liste gardée sur le téléphone faute de réseau. */
function AvisListe({ erreur, gardeeLe, enCours, onReessayer }: {
  erreur: string | null
  gardeeLe: string | null
  enCours: boolean
  onReessayer: () => void
}) {
  if (!erreur && !gardeeLe) return null
  return (
    <div
      role="status"
      className={`mb-3 flex items-center gap-2 rounded-lg p-2 text-xs ${
        erreur
          ? "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300"
          : "bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200"
      }`}
    >
      <AlertCircle className="w-4 h-4 shrink-0" />
      <span className="min-w-0 flex-1">
        {erreur ?? `Pas de connexion : liste du ${formaterDateHeureBenin(gardeeLe)}, peut-être incomplète.`}
      </span>
      <button
        type="button"
        onClick={onReessayer}
        disabled={enCours}
        className="min-h-11 px-3 shrink-0 rounded-lg border border-current text-sm flex items-center gap-1 disabled:opacity-50"
      >
        {enCours ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />} Réessayer
      </button>
    </div>
  )
}

export default function CapturePage() {
  const { apiClient, user } = useAuth()
  const idUtilisateur = user?.id_user
  const confirmer = useConfirm()
  const telephone = useTelephone()

  const [campagnes, setCampagnes] = useState<CampagneCapture[] | null>(null)
  const [erreurCampagnes, setErreurCampagnes] = useState<string | null>(null)
  const [campagnesGardeesLe, setCampagnesGardeesLe] = useState<string | null>(null)
  const [rechargementCampagnes, setRechargementCampagnes] = useState(0)
  // « Réessayer » touché, réponse attendue
  const [nouvelEssai, setNouvelEssai] = useState(false)
  const [idCampagne, setIdCampagne] = useState("")
  const [type, setType] = useState<CodeTypeCapture | null>(null)
  // Prestataires de l'étape 3, gardés avec leur clé « campagne|type » pour ne jamais afficher ceux
  // d'une autre étape pendant un rechargement
  const [liste, setListe] = useState<{
    cle: string
    prestataires: PrestataireAffecte[]
    gardeeLe: string | null
    erreur: string | null
  } | null>(null)
  const [rechargementListe, setRechargementListe] = useState(0)
  // Photos envoyées pendant cette visite, affichées dans « Déjà faits » sans attendre le serveur
  const [faitsLocaux, setFaitsLocaux] = useState<Record<string, string>>({})
  const [utiliserGalerie, setUtiliserGalerie] = useState(false)
  const [envois, setEnvois] = useState<Envoi[]>([])
  // Mes photos déjà envoyées pour la campagne et le type choisis (étape 3 seulement)
  const [envoyees, setEnvoyees] = useState<{ cle: string; captures: CaptureEnvoyee[] } | null>(null)
  const [position, setPosition] = useState<Position | null>(null)
  const [gpsRefuse, setGpsRefuse] = useState(false)
  // Photo terrain : écran de validation ouvert, et photos envoyées pendant cette visite (les autres
  // photos en attente viennent d'une visite précédente : bandeau pour les compléter)
  const [validationOuverte, setValidationOuverte] = useState(false)
  const [retraitEnCours, setRetraitEnCours] = useState<string | null>(null)
  const [envoyeesCetteVisite, setEnvoyeesCetteVisite] = useState<ReadonlySet<string>>(new Set())

  const inputCameraRef = useRef<HTMLInputElement>(null)
  const inputGalerieRef = useRef<HTMLInputElement>(null)
  // Prestataire visé par la prochaine photo (fixé au toucher de sa carte, juste avant l'appareil photo)
  const prestataireCibleRef = useRef<string | null>(null)
  const positionRef = useRef<Position | null>(null)
  const apercusRef = useRef<string[]>([])
  // Campagne mémorisée reprise une seule fois : un rechargement ne doit pas changer d'étape
  const campagneReprise = useRef(false)

  // Campagnes proposées + dernière campagne mémorisée
  useEffect(() => {
    if (!idUtilisateur) return
    let actif = true
    chargerListe<CampagneCapture>(
      idUtilisateur,
      "campagnes",
      () => apiClient("/api/captures/campagnes"),
      (d) => d.campagnes as CampagneCapture[] | undefined
    )
      .then(({ valeurs, gardeeLe }) => {
        if (!actif) return
        // Liste gardée depuis longtemps : mêmes campagnes écartées que sur le serveur
        const { finAuPlusTot } = fenetreCapture()
        const listeCampagnes = gardeeLe ? valeurs.filter((c) => new Date(c.date_fin) >= finAuPlusTot) : valeurs
        if (!gardeeLe) oublierAutresCampagnes(idUtilisateur, valeurs.map((c) => c.id_campagne))
        setCampagnes(listeCampagnes)
        setCampagnesGardeesLe(gardeeLe)
        setErreurCampagnes(null)
        if (campagneReprise.current) return
        campagneReprise.current = true
        const memoire = lireMemoire(CLE_CAMPAGNE)
        const choix =
          listeCampagnes.find((c) => c.id_campagne === memoire) ??
          (listeCampagnes.length === 1 ? listeCampagnes[0] : undefined)
        if (choix) setIdCampagne(choix.id_campagne)
      })
      .catch((e) => {
        if (!actif) return
        setCampagnes(null)
        setCampagnesGardeesLe(null)
        setErreurCampagnes(e instanceof RefusListe ? e.message : "Impossible de charger vos campagnes. Vérifiez la connexion.")
      })
      .finally(() => {
        if (actif) setNouvelEssai(false)
      })
    return () => {
      actif = false
    }
  }, [apiClient, idUtilisateur, rechargementCampagnes])

  const avecPrestataires = type !== null && TYPES_AVEC_PRESTATAIRE.includes(type)
  const uneFoisParCampagne = type !== null && TYPES_UNE_FOIS_PAR_CAMPAGNE.includes(type)
  const cleListe = `${idCampagne}|${type ?? ""}`
  // Vérification enregistrée directement sur le terrain (campagnes avec véhicule)
  const verificationDirecte =
    type === "VERIFICATION_MATERIEL" &&
    campagnes?.find((c) => c.id_campagne === idCampagne)?.service?.necessite_vehicule !== false
  // Vérifications commencées ; la ref porte la version à jour pour les réponses arrivées plus tard
  const [verifications, setVerifications] = useState<Verification[]>([])
  const verificationsRef = useRef<Verification[]>([])
  const [idVerificationOuverte, setIdVerificationOuverte] = useState<string | null>(null)
  const verification = verifications.find((v) => v.id === idVerificationOuverte)

  // Prestataires de l'étape 3 (rechargés après chaque photo envoyée, pour suivre aussi les collègues)
  useEffect(() => {
    if (!idUtilisateur || !idCampagne || !type || !TYPES_AVEC_PRESTATAIRE.includes(type)) return
    let actif = true
    const cle = `${idCampagne}|${type}`
    const params = new URLSearchParams({ id_campagne: idCampagne, type })
    chargerListe<PrestataireAffecte>(
      idUtilisateur,
      nomListePrestataires(idCampagne, type),
      () => apiClient(`/api/captures/prestataires?${params}`),
      // Seulement ce que l'écran affiche : le reste n'a pas à rester sur le téléphone
      (d) =>
        (d.prestataires as PrestataireAffecte[] | undefined)?.map(
          ({ id_prestataire, nom, prenom, plaque, photo, fait }) => ({ id_prestataire, nom, prenom, plaque, photo, fait })
        )
    )
      .then(({ valeurs, gardeeLe }) => {
        if (actif) setListe({ cle, prestataires: valeurs, gardeeLe, erreur: null })
      })
      .catch((e) => {
        if (!actif) return
        const erreur = e instanceof RefusListe ? e.message : "Impossible de charger les prestataires. Vérifiez la connexion."
        setListe({ cle, prestataires: [], gardeeLe: null, erreur })
      })
      .finally(() => {
        if (actif) setNouvelEssai(false)
      })
    return () => {
      actif = false
    }
  }, [apiClient, idUtilisateur, idCampagne, type, rechargementListe])

  const recharger = useCallback(() => {
    setRechargementCampagnes((n) => n + 1)
    setRechargementListe((n) => n + 1)
  }, [])
  const reessayer = () => {
    setNouvelEssai(true)
    recharger()
  }

  // Liste ancienne ou absente : rechargée seule au retour du réseau
  const listesARecharger = Boolean(erreurCampagnes || campagnesGardeesLe || liste?.erreur || liste?.gardeeLe)
  useEffect(() => {
    if (!listesARecharger) return
    window.addEventListener("online", recharger)
    return () => window.removeEventListener("online", recharger)
  }, [listesARecharger, recharger])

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

  // Mes photos envoyées pour cette campagne et ce type (rechargées après chaque envoi)
  useEffect(() => {
    if (!idCampagne || !type) return
    let actif = true
    const cle = `${idCampagne}|${type}`
    const params = new URLSearchParams({ id_campagne: idCampagne, type, auteur: "moi", limit: "60" })
    apiClient(`/api/captures?${params}`)
      .then(async (res) => {
        if (!res.ok) throw new Error()
        const data = await res.json()
        if (actif) setEnvoyees({ cle, captures: data.captures ?? [] })
      })
      .catch(() => {
        if (actif) setEnvoyees({ cle, captures: [] })
      })
    return () => {
      actif = false
    }
  }, [apiClient, idCampagne, type, rechargementListe])

  const majEnvoi = useCallback(
    (id: string, modif: Partial<Envoi>) => setEnvois((l) => l.map((e) => (e.id === id ? { ...e, ...modif } : e))),
    []
  )

  const envoyer = useCallback(async (envoi: Envoi): Promise<"ok" | "attente" | "refus"> => {
    if (enVol.has(envoi.id)) return "attente"
    enVol.add(envoi.id)
    majEnvoi(envoi.id, { etat: "envoi", message: undefined, definitif: false })
    const formData = new FormData()
    formData.append("file", envoi.fichier)
    formData.append("id_envoi", envoi.id)
    formData.append("id_campagne", envoi.idCampagne)
    formData.append("type", envoi.type)
    if (envoi.idPrestataire) formData.append("id_prestataire", envoi.idPrestataire)
    formData.append("date_prise", envoi.datePrise)
    if (envoi.position) {
      formData.append("latitude", String(envoi.position.latitude))
      formData.append("longitude", String(envoi.position.longitude))
      formData.append("precision_gps", String(Math.round(envoi.position.precision)))
    }
    try {
      const res = await apiClient("/api/captures", { method: "POST", body: formData })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        const definitif = estRefusDefinitif(res.status)
        majEnvoi(envoi.id, { etat: "echec", definitif, message: data.message || data.error || "Envoi refusé" })
        return definitif ? "refus" : "attente"
      }
      majEnvoi(envoi.id, { etat: "ok" })
      await oublierEnvoi(envoi.id)
      setEnvoyeesCetteVisite((s) => new Set(s).add(envoi.id))
      if (envoi.idPrestataire) {
        setFaitsLocaux((f) => ({ ...f, [`${envoi.idCampagne}|${envoi.type}|${envoi.idPrestataire}`]: envoi.apercu }))
      }
      return "ok"
    } catch {
      majEnvoi(envoi.id, { etat: "echec", message: "Pas de connexion" })
      return "attente"
    } finally {
      enVol.delete(envoi.id)
    }
  }, [apiClient, majEnvoi])

  /** Envoie une par une ; s'arrête au premier échec de réseau, les suivantes attendront aussi. */
  const envoyerSerie = useCallback(async (serie: Envoi[]) => {
    let reussies = 0
    for (const [i, envoi] of serie.entries()) {
      const resultat = await envoyer(envoi)
      if (resultat === "ok") reussies++
      if (resultat === "attente") {
        for (const suivant of serie.slice(i + 1)) majEnvoi(suivant.id, { etat: "echec", message: "En attente du réseau" })
        break
      }
    }
    if (reussies > 0) {
      toast.success(reussies === 1 ? "Photo envoyée" : `${reussies} photos envoyées`)
      setRechargementListe((n) => n + 1)
    }
  }, [envoyer, majEnvoi])

  const relanceEnCours = useRef(false)
  const relancer = useCallback(async (serie: Envoi[]) => {
    if (relanceEnCours.current || serie.length === 0) return
    relanceEnCours.current = true
    try {
      await envoyerSerie(serie)
    } finally {
      relanceEnCours.current = false
    }
  }, [envoyerSerie])

  // Photos restées sur le téléphone lors d'une visite précédente : reprises à l'ouverture de l'écran
  useEffect(() => {
    if (!idUtilisateur) return
    let actif = true
    listerEnvois(idUtilisateur).then((gardes) => {
      if (!actif || gardes.length === 0) return
      const repris = gardes.map((g): Envoi => {
        const apercu = URL.createObjectURL(g.fichier)
        apercusRef.current.push(apercu)
        return { ...g, apercu, etat: "echec", gardee: true, message: "En attente du réseau" }
      })
      setEnvois((l) => [...repris.filter((r) => !l.some((e) => e.id === r.id)), ...l])
      void relancer(repris)
    })
    return () => {
      actif = false
    }
  }, [idUtilisateur, relancer])

  // Nouvel essai au retour du réseau, au retour sur l'écran, et toutes les 30 s (un réseau faible ne
  // déclenche pas toujours « online »)
  useEffect(() => {
    const aRelancer = envois.filter((e) => e.etat === "echec" && !e.definitif).reverse()
    if (aRelancer.length === 0) return
    const essayer = () => {
      if (document.visibilityState === "visible") void relancer(aRelancer)
    }
    const minuterie = setInterval(essayer, DELAI_RELANCE_MS)
    window.addEventListener("online", essayer)
    document.addEventListener("visibilitychange", essayer)
    return () => {
      clearInterval(minuterie)
      window.removeEventListener("online", essayer)
      document.removeEventListener("visibilitychange", essayer)
    }
  }, [envois, relancer])

  /** Photo refusée par le serveur : seul l'utilisateur décide de l'abandonner. */
  const supprimerEnvoi = async (envoi: Envoi) => {
    if (!(await confirmer({ message: "Supprimer cette photo du téléphone ? Elle n'a pas été envoyée.", libelleConfirmer: "Supprimer", danger: true }))) return
    await oublierEnvoi(envoi.id)
    setEnvois((l) => l.filter((e) => e.id !== envoi.id))
  }

  /** Photo terrain ratée, déjà envoyée mais pas encore validée. */
  const retirerPhoto = async (c: CaptureEnvoyee) => {
    if (!(await confirmer({ message: "Retirer cette photo ? Elle ne sera pas enregistrée avec les autres.", libelleConfirmer: "Retirer", danger: true }))) return
    setRetraitEnCours(c.id_capture)
    try {
      const res = await apiClient(`/api/captures/${encodeURIComponent(c.id_capture)}`, { method: "DELETE" })
      if (res.ok) {
        setEnvoyees((e) => e && { ...e, captures: e.captures.filter((x) => x.id_capture !== c.id_capture) })
        toast.success("Photo retirée")
        return
      }
      const data = await res.json().catch(() => ({}))
      toast.error(data.message || data.error || "Retrait refusé")
      // Validée ou traitée entre-temps : la liste affichée n'est plus à jour
      if (res.status === 404 || res.status === 409) setRechargementListe((n) => n + 1)
    } catch {
      toast.error("Pas de connexion : la photo n'a pas été retirée")
    } finally {
      setRetraitEnCours(null)
    }
  }

  const ajouterPhotos = async (fichiers: File[], idPrestataire: string | null, depuisGalerie: boolean) => {
    if (!idCampagne || !type || !idUtilisateur || fichiers.length === 0) return
    // Campagne, type, prestataire et position figés au moment de la prise : revenir en arrière ou
    // envoyer plus tard, ailleurs, ne déplace rien
    const campagneChoisie = idCampagne
    const typeChoisi = type
    // Photo de la galerie : prise ailleurs, peut-être. La position actuelle ferait proposer un lieu faux
    const positionPrise = depuisGalerie ? null : positionRef.current
    // Toutes gardées sur le téléphone d'abord, puis envoyées une par une
    const nouvelles: Envoi[] = []
    for (const original of fichiers) {
      const datePrise = dateDePrise(original)
      let fichier: File
      try {
        fichier = await compressImage(original, COMPRESSION_PHOTO.maxDim, COMPRESSION_PHOTO.quality)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : `Photo illisible : ${original.name}`)
        continue
      }
      const garde: EnvoiGarde = {
        id: idLocal(),
        idUtilisateur,
        fichier,
        datePrise,
        idCampagne: campagneChoisie,
        type: typeChoisi,
        idPrestataire,
        position: positionPrise,
      }
      const gardee = await garderEnvoi(garde)
      const apercu = URL.createObjectURL(fichier)
      apercusRef.current.push(apercu)
      const envoi: Envoi = { ...garde, apercu, gardee, etat: "envoi" }
      nouvelles.push(envoi)
      setEnvois((l) => [envoi, ...l])
    }
    await envoyerSerie(nouvelles)
  }

  const remplacerVerifications = useCallback((l: Verification[]) => {
    verificationsRef.current = l
    setVerifications(l)
  }, [])

  /** Modifie une vérification en cours et la garde ; sans effet si elle vient d'être enregistrée. */
  const majVerification = useCallback((id: string, modif: (v: Verification) => Partial<Verification>) => {
    const actuelle = verificationsRef.current.find((v) => v.id === id)
    if (!actuelle) return
    const nouvelle = { ...actuelle, ...modif(actuelle) }
    remplacerVerifications(verificationsRef.current.map((v) => (v.id === id ? nouvelle : v)))
    // Sans les aperçus : ces adresses ne valent que pour la page ouverte
    const photos = nouvelle.photos.map(({ fichier, url }) => ({ fichier, url }))
    void garderVerification({ ...nouvelle, photos }).then((gardee) =>
      remplacerVerifications(verificationsRef.current.map((v) => (v.id === id ? { ...v, gardee } : v)))
    )
  }, [remplacerVerifications])

  const retirerVerification = (id: string) => {
    remplacerVerifications(verificationsRef.current.filter((v) => v.id !== id))
    setIdVerificationOuverte((o) => (o === id ? null : o))
    void oublierVerification(id)
  }

  // Vérifications restées sur le téléphone : reproposées, jamais envoyées sans « Valider »
  useEffect(() => {
    if (!idUtilisateur) return
    let actif = true
    listerVerifications(idUtilisateur).then((gardees) => {
      if (!actif) return
      const reprises = gardees
        .filter((g) => !verificationsRef.current.some((v) => v.id === g.id))
        .map((g): Verification => ({
          ...g,
          gardee: true,
          photos: g.photos.map((p) => {
            const apercu = URL.createObjectURL(p.fichier)
            apercusRef.current.push(apercu)
            return { ...p, apercu }
          }),
        }))
      if (reprises.length > 0) remplacerVerifications([...reprises, ...verificationsRef.current])
    })
    return () => {
      actif = false
    }
  }, [idUtilisateur, remplacerVerifications])

  const garderSaisie = useCallback(
    (saisie: SaisieVerification) => {
      if (idVerificationOuverte) majVerification(idVerificationOuverte, () => saisie)
    },
    [idVerificationOuverte, majVerification]
  )

  const supprimerVerification = async (v: Verification) => {
    if (!(await confirmer({ message: `Supprimer la vérification de ${v.prestataire.prenom} ${v.prestataire.nom} ? Elle n'a pas été enregistrée.`, libelleConfirmer: "Supprimer", danger: true }))) return
    retirerVerification(v.id)
  }

  /**
   * Refus 409 : effacée seulement si une vérification est bien enregistrée. Sinon (paiement déjà engagé,
   * ou réponse impossible à obtenir), elle reste à terminer.
   */
  const verifierConflit = async (v: Verification) => {
    const params = new URLSearchParams({ id_campagne: v.idCampagne, type: "VERIFICATION_MATERIEL" })
    try {
      const res = await apiClient(`/api/captures/prestataires?${params}`)
      if (!res.ok) return
      const data = await res.json()
      const p = (data.prestataires as PrestataireAffecte[]).find((x) => x.id_prestataire === v.prestataire.id_prestataire)
      if (p?.fait?.statut !== "SAISIE") return
      retirerVerification(v.id)
      setRechargementListe((n) => n + 1)
    } catch {
      // Gardée : la personne pourra réessayer
    }
  }

  /** Vérification directe : gardée sur le téléphone jusqu'à « Valider » (écran des constats). */
  const preparerVerification = async (
    fichiers: File[],
    { id_prestataire, nom, prenom, plaque }: VerificationGardee["prestataire"],
    campagneVisee: { id: string; nom: string }
  ) => {
    if (!idUtilisateur) return
    const nouvelles = (await compresserPhotos(fichiers)).map((fichier) => ({
      fichier,
      apercu: URL.createObjectURL(fichier),
    }))
    if (nouvelles.length === 0) return
    apercusRef.current.push(...nouvelles.map((p) => p.apercu))
    const id = idVerification(idUtilisateur, campagneVisee.id, id_prestataire)
    if (!verificationsRef.current.some((v) => v.id === id)) {
      remplacerVerifications([
        ...verificationsRef.current,
        {
          id,
          idUtilisateur,
          idCampagne: campagneVisee.id,
          nomCampagne: campagneVisee.nom,
          prestataire: { id_prestataire, nom, prenom, plaque },
          photos: [],
          constats: [CONSTAT_TOUT_BON],
          observations: "",
          commenceeLe: new Date().toISOString(),
          gardee: true,
        },
      ])
    }
    majVerification(id, (v) => ({ photos: [...v.photos, ...nouvelles] }))
    setIdVerificationOuverte(id)
  }

  const surChoixFichiers = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fichiers = Array.from(e.target.files ?? [])
    const depuisGalerie = e.target === inputGalerieRef.current
    // Remis à zéro pour pouvoir reprendre la même photo
    e.target.value = ""
    const cible = prestataireCibleRef.current
    const prestataire = verificationDirecte ? liste?.prestataires.find((p) => p.id_prestataire === cible) : undefined
    if (verification) {
      void preparerVerification(fichiers, verification.prestataire, { id: verification.idCampagne, nom: verification.nomCampagne })
    } else if (prestataire) void preparerVerification(fichiers, prestataire, { id: idCampagne, nom: campagne?.nom_campagne ?? "" })
    else void ajouterPhotos(fichiers, cible, depuisGalerie)
  }

  /** Ouvre l'appareil photo (ou la galerie) pour ce prestataire, ou sans prestataire. */
  const photographier = (idPrestataire: string | null, galerie = utiliserGalerie) => {
    // Vérification déjà commencée pour ce prestataire : reprise, au lieu d'une nouvelle photo
    const commencee =
      verificationDirecte && !verification && idUtilisateur && idPrestataire
        ? verificationsRef.current.find((v) => v.id === idVerification(idUtilisateur, idCampagne, idPrestataire))
        : undefined
    if (commencee) return setIdVerificationOuverte(commencee.id)
    prestataireCibleRef.current = idPrestataire
    ;(galerie ? inputGalerieRef : inputCameraRef).current?.click()
  }

  /**
   * Sur téléphone, choisir un type sans prestataire (photo terrain…) ouvre tout de suite l'appareil
   * photo : le toucher du type suffit, il n'y a plus à choisir entre appareil photo et galerie.
   */
  const choisirType = (t: CodeTypeCapture) => {
    setType(t)
    if (telephone && !TYPES_AVEC_PRESTATAIRE.includes(t)) photographier(null, false)
  }

  const choisirCampagne = (id: string) => {
    setIdCampagne(id)
    setType(null)
    if (id) ecrireMemoire(CLE_CAMPAGNE, id)
  }

  const campagne = campagnes?.find((c) => c.id_campagne === idCampagne)
  const listeEtape = liste && liste.cle === cleListe ? liste : null
  const prestataires = listeEtape?.prestataires ?? null
  const faitDe = (p: PrestataireAffecte): { url: string | null; statut: string } | null => {
    const local = faitsLocaux[`${cleListe}|${p.id_prestataire}`]
    if (p.fait) return p.fait
    return local ? { url: local, statut: "ENVOYEE" } : null
  }
  const resteAFaire = prestataires?.filter((p) => !uneFoisParCampagne || !faitDe(p)) ?? []
  const dejaFaits = uneFoisParCampagne ? prestataires?.filter((p) => faitDe(p)) ?? [] : []
  const enCoursPour = (id: string) =>
    envois.some((e) => e.idPrestataire === id && e.idCampagne === idCampagne && e.type === type && e.etat === "envoi")
  const etape = !campagne ? 1 : !type ? 2 : 3
  // Envois en cours ou en échec : ceux de l'étape 3, ou tous avant elle (une photo gardée peut concerner
  // une campagne qui n'est plus proposée). Les réussis apparaissent dans les photos envoyées.
  const envoisEtape = envois.filter(
    (e) => e.etat !== "ok" && (etape < 3 || (e.idCampagne === idCampagne && e.type === type))
  )
  const photosEnvoyees = useMemo(
    () => (envoyees && envoyees.cle === cleListe ? envoyees.captures : []),
    [envoyees, cleListe]
  )
  const estPhotoTerrain = type === "PHOTO_TERRAIN"
  // Photo terrain : série en attente de son lieu (de la plus ancienne à la plus récente)
  const enAttente = useMemo(
    () =>
      estPhotoTerrain
        ? photosEnvoyees
            .filter(attendSonLieu)
            .sort((a, b) => a.date_prise.localeCompare(b.date_prise))
        : [],
    [estPhotoTerrain, photosEnvoyees]
  )
  const serie = useMemo(() => enAttente.slice(0, MAX_PHOTOS_PAR_TRAITEMENT), [enAttente])
  const nbVisitePrecedente = enAttente.filter((c) => !envoyeesCetteVisite.has(c.id_capture)).length
  // Affiche / vérification : les photos rattachées à un prestataire sont déjà dans « Déjà faits » ;
  // photo terrain : la série en attente est affichée à part
  const autresPhotos = estPhotoTerrain
    ? photosEnvoyees.filter((c) => !attendSonLieu(c) && c.motif_rejet !== MOTIF_RETRAIT_AUTEUR)
    : uneFoisParCampagne
      ? photosEnvoyees.filter((c) => !c.prestataire)
      : photosEnvoyees
  const nomVignette = (c: CaptureEnvoyee) =>
    estPhotoTerrain
      ? c.resultat?.lieu_nom ?? lirePropositionPhotoTerrain(c.proposition)?.lieu_nom ?? "Photo terrain"
      : c.prestataire
        ? `${c.prestataire.prenom} ${c.prestataire.nom}`
        : "Sans prestataire"

  const blocEnvois = envoisEtape.length > 0 && (
              <div className={CARTE_CLASS}>
                <span className={LABEL_CLASS}>Envois en cours</span>
                <ul className="space-y-2">
                  {envoisEtape.map((e) => {
                    const p = e.idPrestataire ? prestataires?.find((x) => x.id_prestataire === e.idPrestataire) : undefined
                    return (
                      <li key={e.id} className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:) */}
                        <img src={e.apercu} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-gray-900 dark:text-white truncate">
                            {/* Le prestataire n'est nommé que pour les types qui en ont un (pas la photo terrain) */}
                            {!avecPrestataires
                              ? e.etat === "echec" ? "Photo non envoyée" : "Envoi en cours…"
                              : p ? `${p.prenom} ${p.nom}` : e.idPrestataire ? "Prestataire" : "Sans prestataire"}
                          </p>
                          {e.etat === "echec" && <p className="text-xs text-red-600 dark:text-red-400">{e.message}</p>}
                        </div>
                        {e.etat === "envoi" && <Loader2 className="w-5 h-5 animate-spin text-gray-400 shrink-0" aria-label="Envoi en cours" />}
                        {e.etat === "ok" && <Check className="w-5 h-5 text-green-600 shrink-0" aria-label="Envoyée" />}
                        {e.etat === "echec" && (
                          <div className="flex flex-col gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => void relancer([e])}
                              className="min-h-11 px-3 rounded-lg border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm flex items-center justify-center gap-1"
                            >
                              <RotateCcw className="w-4 h-4" /> Réessayer
                            </button>
                            {e.definitif && (
                              <button
                                type="button"
                                onClick={() => void supprimerEnvoi(e)}
                                className="min-h-11 px-3 text-xs text-gray-500 dark:text-gray-400 underline"
                              >
                                Supprimer
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
                {envoisEtape.some((e) => e.etat === "echec" && !e.definitif) && (
                  <p className="mt-3 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {envoisEtape.some((e) => e.etat === "echec" && !e.gardee)
                      ? "Ce téléphone n'a pas pu garder toutes les photos : ne quittez pas cet écran avant leur envoi."
                      : "Photos gardées sur ce téléphone : elles partiront seules au retour du réseau, écran Capture ouvert."}
                  </p>
                )}
              </div>
            )

  const blocVerifications = verifications.length > 0 && (
    <div className={`${CARTE_CLASS} border-amber-200 dark:border-amber-900/50`}>
      <span className={LABEL_CLASS}>Vérifications à terminer</span>
      <ul className="space-y-2">
        {verifications.map((v) => (
          <li key={v.id} className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:) */}
            <img src={v.photos[0]?.apercu} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                {v.prestataire.prenom} {v.prestataire.nom}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{v.nomCampagne}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{formaterDateHeureBenin(v.commenceeLe)}</p>
            </div>
            <div className="flex flex-col gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIdVerificationOuverte(v.id)}
                className="min-h-11 px-3 rounded-lg bg-[#d61353] text-white text-sm font-semibold"
              >
                Reprendre
              </button>
              <button
                type="button"
                onClick={() => void supprimerVerification(v)}
                className="min-h-11 px-3 text-xs text-gray-500 dark:text-gray-400 underline"
              >
                Supprimer
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300">
        <AlertCircle className="w-4 h-4 shrink-0" />
        {verifications.every((v) => v.gardee)
          ? "Gardées sur ce téléphone, pas encore enregistrées : reprenez-les puis « Valider »."
          : "Ce téléphone n'a pas pu tout garder : validez avant de quitter cet écran."}
      </p>
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-3 sm:p-4 lg:p-6">
      <div className="max-w-xl mx-auto space-y-4">
        {/* En-tête */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <Camera className="w-5 h-5 text-[#d61353]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">Capture</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {etape === 1 && "Choisissez la campagne."}
              {etape === 2 && "Choisissez le type de photo."}
              {etape === 3 &&
                (avecPrestataires
                  ? "Touchez un prestataire pour le photographier."
                  : estPhotoTerrain
                    ? "Prenez vos photos, puis « Terminer »."
                    : "Photographiez.")}
            </p>
          </div>
        </div>

        {blocVerifications}

        {/* Étape 1 : campagne */}
        {etape === 1 && (
          <div className={CARTE_CLASS}>
            <span className={LABEL_CLASS}>Campagne</span>
            <AvisListe erreur={erreurCampagnes} gardeeLe={campagnesGardeesLe} enCours={nouvelEssai} onReessayer={reessayer} />
            {erreurCampagnes ? null : campagnes === null ? (
              <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Chargement…</p>
            ) : campagnes.length === 0 ? (
              <p className="text-sm text-gray-600 dark:text-gray-300">Aucune campagne en cours ne vous est attribuée.</p>
            ) : (
              <ul className="space-y-2">
                {campagnes.map((c) => (
                  <li key={c.id_campagne}>
                    <button
                      type="button"
                      onClick={() => choisirCampagne(c.id_campagne)}
                      className="w-full min-h-14 rounded-xl border border-gray-200 dark:border-gray-600 px-3 py-2 text-left hover:bg-gray-50 dark:hover:bg-gray-700"
                    >
                      <span className="block text-sm font-semibold text-gray-900 dark:text-white">
                        {c.numero_campagne ? `${c.numero_campagne} · ` : ""}{c.nom_campagne}
                      </span>
                      <span className="block text-xs text-gray-500 dark:text-gray-400">
                        {[c.client?.entreprise, c.service?.nom].filter(Boolean).join(" · ")}
                        {" · jusqu'au "}
                        {new Date(c.date_fin).toLocaleDateString("fr-FR", { timeZone: "Africa/Porto-Novo" })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Fil d'Ariane avec retour (étapes 2 et 3) */}
        {etape >= 2 && campagne && (
          <button
            type="button"
            onClick={() => (etape === 3 ? setType(null) : choisirCampagne(""))}
            className="w-full min-h-11 flex items-center gap-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 shadow-sm px-3 text-left"
          >
            <ArrowLeft className="w-5 h-5 text-[#d61353] shrink-0" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-gray-900 dark:text-white truncate">
                {etape === 3 && type ? `${LIBELLE_TYPE[type]} · ` : ""}{campagne.nom_campagne}
              </span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">
                {etape === 3 ? "Retour au choix du type" : "Changer de campagne"}
              </span>
            </span>
          </button>
        )}

        {/* Étape 2 : type de photo */}
        {etape === 2 && (
          <div className={CARTE_CLASS}>
            <span className={LABEL_CLASS}>Type de photo</span>
            <div className="grid grid-cols-2 gap-2">
              {/* Pas d'incident ; arrêt de rapport seulement pour les campagnes sans véhicule */}
              {typesCaptureProposes(campagne?.service?.necessite_vehicule !== false).map((t) => (
                <button
                  key={t.code}
                  type="button"
                  onClick={() => choisirType(t.code)}
                  className="min-h-14 rounded-xl border border-gray-200 dark:border-gray-600 px-3 py-2 text-sm font-medium text-left text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  {t.libelle}
                </button>
              ))}
            </div>
          </div>
        )}

        {etape < 3 && blocEnvois}

        {/* Étape 3 : photographier */}
        {etape === 3 && type && (
          <>
            {avecPrestataires ? (
              <>
                {/* Reste à faire */}
                <div className={CARTE_CLASS}>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className={`${LABEL_CLASS} mb-0`}>{uneFoisParCampagne ? "Reste à faire" : "Prestataires"}</span>
                    {prestataires && !listeEtape?.erreur && uneFoisParCampagne && (
                      <span className="text-sm font-semibold text-gray-900 dark:text-white">
                        {resteAFaire.length} / {prestataires.length}
                      </span>
                    )}
                  </div>
                  <AvisListe
                    erreur={listeEtape?.erreur ?? null}
                    gardeeLe={listeEtape?.gardeeLe ?? null}
                    enCours={nouvelEssai}
                    onReessayer={reessayer}
                  />
                  {listeEtape?.erreur ? null : prestataires === null ? (
                    <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Chargement…</p>
                  ) : prestataires.length === 0 ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400">Aucun prestataire affecté à cette campagne.</p>
                  ) : resteAFaire.length === 0 ? (
                    <p className="flex items-center gap-2 text-sm text-green-700 dark:text-green-400">
                      <Check className="w-5 h-5" /> Tous les prestataires sont faits.
                    </p>
                  ) : (
                    <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {resteAFaire.map((p) => {
                        const enCours = enCoursPour(p.id_prestataire)
                        return (
                          <li key={p.id_prestataire}>
                            <button
                              type="button"
                              disabled={enCours}
                              onClick={() => photographier(p.id_prestataire)}
                              className="w-full rounded-xl border border-gray-200 dark:border-gray-600 p-2 flex flex-col items-center gap-1 text-center hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-60"
                            >
                              <span className="relative">
                                <Avatar url={p.photo} taille="grand" />
                                {enCours && (
                                  <span className="absolute inset-0 rounded-full bg-white/70 dark:bg-gray-900/70 flex items-center justify-center">
                                    <Loader2 className="w-6 h-6 animate-spin text-[#d61353]" />
                                  </span>
                                )}
                              </span>
                              <span className="w-full text-xs font-medium text-gray-900 dark:text-white line-clamp-2">
                                {p.prenom} {p.nom}
                              </span>
                              {p.plaque && <span className="w-full text-xs text-gray-500 dark:text-gray-400 truncate">{p.plaque}</span>}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 min-h-11">
                      <input
                        type="checkbox"
                        checked={utiliserGalerie}
                        onChange={(e) => setUtiliserGalerie(e.target.checked)}
                        className="size-4 accent-[#d61353]"
                      />
                      Prendre dans la galerie
                    </label>
                    {/* Une vérification enregistrée directement a toujours un prestataire */}
                    {!verificationDirecte && (
                      <button
                        type="button"
                        onClick={() => photographier(null)}
                        className="min-h-11 px-3 rounded-lg border border-gray-200 dark:border-gray-600 text-xs text-gray-700 dark:text-gray-200"
                      >
                        Photo sans prestataire
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className={CARTE_CLASS}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => photographier(null, false)}
                    className="min-h-14 rounded-xl bg-[#d61353] text-white font-semibold flex items-center justify-center gap-2"
                  >
                    <Camera className="w-5 h-5" /> Prendre une photo
                  </button>
                  <button
                    type="button"
                    onClick={() => photographier(null, true)}
                    className={
                      telephone
                        ? "min-h-11 text-xs text-gray-500 dark:text-gray-400 underline"
                        : "min-h-14 rounded-xl border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 font-medium flex items-center justify-center gap-2"
                    }
                  >
                    {telephone ? "Choisir plutôt dans la galerie" : <><Images className="w-5 h-5" /> Depuis la galerie</>}
                  </button>
                </div>
              </div>
            )}

            {/* Photo terrain : série prise, en attente de son lieu */}
            {estPhotoTerrain && enAttente.length > 0 && (
              <div className={`${CARTE_CLASS} border-[#d61353]/30`}>
                {nbVisitePrecedente > 0 && (
                  <p className="mb-3 flex items-start gap-1.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 p-2 text-xs text-amber-800 dark:text-amber-200">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {nbVisitePrecedente === 1
                      ? "1 photo envoyée plus tôt attend encore son lieu : terminez pour l'enregistrer."
                      : `${nbVisitePrecedente} photos envoyées plus tôt attendent encore leur lieu : terminez pour les enregistrer.`}
                  </p>
                )}
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className={`${LABEL_CLASS} mb-0`}>Photos prises</span>
                  <span className="text-sm font-semibold text-gray-900 dark:text-white">{enAttente.length}</span>
                </div>
                {/* Toucher la photo l'ouvre en grand, pour voir si elle est nette */}
                <ul className="grid grid-cols-3 gap-2">
                  {enAttente.map((c) => (
                    <li key={c.id_capture} className="relative">
                      <a href={c.url} target="_blank" rel="noopener noreferrer" aria-label="Voir la photo en grand" className="block">
                        {/* eslint-disable-next-line @next/next/no-img-element -- photo Cloudinary */}
                        <img src={c.url} alt="" loading="lazy" className="w-full aspect-square rounded-lg object-cover" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void retirerPhoto(c)}
                        disabled={retraitEnCours !== null}
                        aria-label="Retirer cette photo"
                        className="absolute top-0 right-0 size-11 flex items-center justify-center"
                      >
                        <span className="size-7 rounded-full bg-black/60 text-white flex items-center justify-center">
                          {retraitEnCours === c.id_capture ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => setValidationOuverte(true)}
                  disabled={retraitEnCours !== null || envoisEtape.some((e) => e.etat === "envoi")}
                  className="mt-3 w-full min-h-14 rounded-xl bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2"
                >
                  <Check className="w-5 h-5" />
                  Terminer ({serie.length} photo{serie.length > 1 ? "s" : ""})
                </button>
                {enAttente.length > serie.length && (
                  <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                    {MAX_PHOTOS_PAR_TRAITEMENT} photos au plus par lieu : les suivantes seront proposées ensuite.
                  </p>
                )}
              </div>
            )}

            <p className="flex items-center gap-1.5 px-1 text-xs text-gray-500 dark:text-gray-400">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              {position
                ? `Position GPS jointe aux photos prises ici (à ${Math.round(position.precision)} m près), pas à celles de la galerie`
                : gpsRefuse
                  ? "Position refusée : les photos partent sans position GPS"
                  : "Recherche de la position GPS…"}
            </p>

            {blocEnvois}

            {/* Déjà faits : section à part, en bas, photo et nom du prestataire */}
            {avecPrestataires && uneFoisParCampagne && dejaFaits.length > 0 && (
              <div className={`${CARTE_CLASS} border-green-100 dark:border-green-900/50`}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className={`${LABEL_CLASS} mb-0`}>Déjà faits</span>
                  <span className="text-sm font-semibold text-green-700 dark:text-green-400">{dejaFaits.length}</span>
                </div>
                <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {dejaFaits.map((p) => {
                    const fait = faitDe(p)!
                    return (
                      <li key={p.id_prestataire} className="space-y-1">
                        <VignettePhoto
                          url={fait.url ?? p.photo}
                          nom={`${p.prenom} ${p.nom}`}
                          statut={fait.statut}
                        />
                        {/* Vérification déjà enregistrée : une seule par campagne, le serveur refuserait la seconde */}
                        {!(verificationDirecte && fait.statut === "SAISIE") && (
                          <button
                            type="button"
                            onClick={() => photographier(p.id_prestataire)}
                            disabled={enCoursPour(p.id_prestataire)}
                            className="w-full min-h-11 rounded-lg border border-gray-200 dark:border-gray-600 text-xs text-gray-700 dark:text-gray-200 flex items-center justify-center gap-1 disabled:opacity-50"
                          >
                            <RotateCcw className="w-4 h-4" /> Reprendre
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            {/* Mes photos envoyées pour cette campagne et ce type (sans prestataire pour l'affiche et la
                vérification, puisque les autres sont dans « Déjà faits ») */}
            {autresPhotos.length > 0 && (
              <div className={CARTE_CLASS}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className={`${LABEL_CLASS} mb-0`}>
                    {estPhotoTerrain ? "Photos terrain validées" : uneFoisParCampagne ? "Photos sans prestataire" : "Photos envoyées"}
                  </span>
                  <span className="text-sm font-semibold text-gray-700 dark:text-gray-200">{autresPhotos.length}</span>
                </div>
                <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {autresPhotos.map((c) => (
                    <li key={c.id_capture}>
                      <VignettePhoto
                        url={c.url}
                        nom={nomVignette(c)}
                        statut={c.statut}
                        lien
                      />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        {validationOuverte && estPhotoTerrain && serie.length > 0 && (
          <ValidationPhotoTerrain
            idCampagne={idCampagne}
            photos={serie}
            onFermer={() => setValidationOuverte(false)}
            onValide={() => {
              setValidationOuverte(false)
              setRechargementListe((n) => n + 1)
            }}
          />
        )}

        {verification && (
          <ValidationVerification
            key={verification.id}
            idCampagne={verification.idCampagne}
            prestataire={verification.prestataire}
            photos={verification.photos}
            saisie={verification}
            gardee={verification.gardee}
            onSaisie={garderSaisie}
            onPhotoEnvoyee={(photo, url) =>
              majVerification(verification.id, (v) => ({
                photos: v.photos.map((p) => (p.apercu === photo.apercu ? { ...p, url } : p)),
              }))
            }
            onAjouterPhoto={() => photographier(verification.prestataire.id_prestataire)}
            onRetirerPhoto={(photo) =>
              majVerification(verification.id, (v) => ({ photos: v.photos.filter((p) => p.apercu !== photo.apercu) }))
            }
            onFermer={() => setIdVerificationOuverte(null)}
            onValide={() => {
              retirerVerification(verification.id)
              setRechargementListe((n) => n + 1)
            }}
            onConflit={() => verifierConflit(verification)}
          />
        )}

        <input ref={inputCameraRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={surChoixFichiers} />
        <input ref={inputGalerieRef} type="file" accept="image/*" multiple className="sr-only" onChange={surChoixFichiers} />

      </div>
    </div>
  )
}
