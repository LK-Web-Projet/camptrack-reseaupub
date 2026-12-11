"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { CheckSquare, ChevronDown, ChevronRight, Inbox, Loader2, MapPin, Square, UserRound } from "lucide-react"
import { toast } from "react-toastify"
import { useAuth } from "@/app/context/AuthContext"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { TYPOLOGIES } from "@/components/photos-terrain/PhotoTerrainForm"
import { TYPES_CAPTURE } from "@/lib/business/captureRegles"
import type { ActionTraitement } from "@/lib/business/captureTraitement"

/**
 * Page « Photos à traiter » (bureau) : les photos envoyées depuis l'écran Capture attendent ici d'être
 * rangées dans le bon processus. L'agent IA fera plus tard les mêmes actions, par la même route
 * (POST /api/captures/traitement), avec les mêmes contrôles.
 */

interface Capture {
  id_capture: string
  id_campagne: string
  url: string
  type: string
  statut: "EN_ATTENTE" | "A_VERIFIER" | "TRAITEE" | "REJETEE"
  date_prise: string
  latitude: number | null
  longitude: number | null
  precision_gps: number | null
  commentaire: string | null
  motif_rejet: string | null
  resultat: { action?: string } | null
  traitee_le: string | null
  campagne: { id_campagne: string; nom_campagne: string; numero_campagne: string | null } | null
  auteur: { nom: string; prenom: string } | null
  prestataire: { id_prestataire: string; nom: string; prenom: string } | null
  traiteur: { nom: string; prenom: string } | null
}

interface PrestataireAffecte {
  id_prestataire: string
  nom: string
  prenom: string
  plaque: string | null
  photo: string | null
  image_affiche: string | null
}

type Onglet = "A_TRAITER" | "TRAITEE" | "REJETEE"

const ONGLETS: { id: Onglet; libelle: string }[] = [
  { id: "A_TRAITER", libelle: "À traiter" },
  { id: "TRAITEE", libelle: "Traitées" },
  { id: "REJETEE", libelle: "Rejetées" },
]

const LIBELLE_TYPE: Record<string, string> = Object.fromEntries(TYPES_CAPTURE.map((t) => [t.code, t.libelle]))

const LIBELLE_ACTION: Record<ActionTraitement, string> = {
  PHOTO_TERRAIN: "Photo terrain",
  AFFICHE_PRESTATAIRE: "Affiche du prestataire",
  DEJA_SAISIE: "Déjà saisie ailleurs",
  REJETER: "Rejeter",
}

const MOTIFS_REJET = ["Photo floue", "Hors sujet", "En double", "Mauvaise campagne"]

const PAR_PAGE = 100
const INPUT_CLASS =
  "w-full min-h-11 px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"
const LABEL_CLASS = "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5"

const dateHeure = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", {
    timeZone: "Africa/Porto-Novo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })

/** Action proposée d'office selon le type choisi par le superviseur. */
function actionParDefaut(captures: Capture[]): ActionTraitement {
  const types = new Set(captures.map((c) => c.type))
  if (types.size === 1 && types.has("AFFICHE_PRESTATAIRE") && captures.length === 1) return "AFFICHE_PRESTATAIRE"
  if (types.size === 1 && types.has("PHOTO_TERRAIN")) return "PHOTO_TERRAIN"
  return "DEJA_SAISIE"
}

export default function PhotosATraiterPage() {
  const { apiClient } = useAuth()

  const [onglet, setOnglet] = useState<Onglet>("A_TRAITER")
  const [filtreCampagne, setFiltreCampagne] = useState("")
  const [filtreType, setFiltreType] = useState("")
  const [captures, setCaptures] = useState<Capture[] | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [rechargement, setRechargement] = useState(0)
  const [selection, setSelection] = useState<string[]>([])
  const [ouvertes, setOuvertes] = useState<Capture[] | null>(null)
  // Sections repliées : "TYPE" (catégorie entière) ou "TYPE|id_campagne" (une campagne de la catégorie)
  const [replies, setReplies] = useState<ReadonlySet<string>>(new Set())

  // Liste (rechargée à chaque changement d'onglet, de filtre ou après un traitement)
  useEffect(() => {
    let actif = true
    const params = new URLSearchParams({ statut: onglet, page: String(page), limit: String(PAR_PAGE) })
    if (filtreCampagne) params.set("id_campagne", filtreCampagne)
    if (filtreType) params.set("type", filtreType)
    apiClient(`/api/captures?${params}`)
      .then(async (res) => {
        if (!res.ok) throw new Error()
        const data = await res.json()
        if (!actif) return
        setCaptures((avant) => (page === 1 || !avant ? data.captures : [...avant, ...data.captures]))
        setTotal(data.total ?? 0)
      })
      .catch(() => {
        if (actif) toast.error("Impossible de charger les photos")
      })
    return () => {
      actif = false
    }
  }, [apiClient, onglet, filtreCampagne, filtreType, page, rechargement])

  const recommencer = () => {
    setPage(1)
    setSelection([])
    setCaptures(null)
  }

  // Campagnes présentes dans la liste chargée (et celle filtrée), pour le filtre
  const campagnes = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of captures ?? []) if (c.campagne) map.set(c.id_campagne, c.campagne.nom_campagne)
    return Array.from(map, ([id, nom]) => ({ id, nom })).sort((a, b) => a.nom.localeCompare(b.nom))
  }, [captures])

  const basculer = (id: string) =>
    setSelection((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  const ouvrirSelection = () => {
    const choisies = (captures ?? []).filter((c) => selection.includes(c.id_capture))
    if (choisies.length > 0) setOuvertes(choisies)
  }

  // Photos rangées par catégorie (ordre de l'écran Capture), puis par campagne
  const groupes = useMemo(() => {
    const parType = new Map<string, Map<string, { nom: string; photos: Capture[] }>>()
    for (const c of captures ?? []) {
      if (!parType.has(c.type)) parType.set(c.type, new Map())
      const parCampagne = parType.get(c.type)!
      if (!parCampagne.has(c.id_campagne)) {
        parCampagne.set(c.id_campagne, { nom: c.campagne?.nom_campagne ?? "Campagne inconnue", photos: [] })
      }
      parCampagne.get(c.id_campagne)!.photos.push(c)
    }
    return TYPES_CAPTURE.filter((t) => parType.has(t.code)).map((t) => {
      const campagnesDuType = Array.from(parType.get(t.code)!, ([id, g]) => ({ id, ...g })).sort((a, b) =>
        a.nom.localeCompare(b.nom, "fr")
      )
      return {
        type: t.code,
        libelle: t.libelle,
        total: campagnesDuType.reduce((n, g) => n + g.photos.length, 0),
        campagnes: campagnesDuType,
      }
    })
  }, [captures])

  const basculerRepli = (cle: string) =>
    setReplies((r) => {
      const n = new Set(r)
      if (n.has(cle)) n.delete(cle)
      else n.add(cle)
      return n
    })

  /** Coche toutes les photos du bloc, ou les décoche si elles le sont déjà toutes. */
  const basculerBloc = (photos: Capture[]) => {
    const ids = photos.map((p) => p.id_capture)
    const toutes = ids.every((id) => selection.includes(id))
    setSelection((s) => (toutes ? s.filter((id) => !ids.includes(id)) : [...new Set([...s, ...ids])]))
  }

  /** Traite les photos cochées du bloc, ou tout le bloc si aucune ne l'est. */
  const traiterBloc = (photos: Capture[]) => {
    const cochees = photos.filter((p) => selection.includes(p.id_capture))
    setOuvertes(cochees.length > 0 ? cochees : photos)
  }

  const apresTraitement = () => {
    setOuvertes(null)
    recommencer()
    setRechargement((n) => n + 1)
  }

  // Une photo de la grille (case à cocher dans l'onglet « À traiter »)
  const carte = (c: Capture) => {
    const choisie = selection.includes(c.id_capture)
    return (
      <li
        key={c.id_capture}
        className={`bg-white dark:bg-gray-800 rounded-xl border shadow-sm overflow-hidden ${
          choisie ? "border-[#d61353] ring-2 ring-[#d61353]/30" : "border-gray-100 dark:border-gray-700"
        }`}
      >
        <div className="relative">
          <button type="button" onClick={() => setOuvertes([c])} className="block w-full" aria-label="Ouvrir la photo">
            {/* eslint-disable-next-line @next/next/no-img-element -- image Cloudinary, taille variable */}
            <img src={c.url} alt={LIBELLE_TYPE[c.type]} loading="lazy" className="w-full aspect-square object-cover" />
          </button>
          {onglet === "A_TRAITER" && (
            <button
              type="button"
              onClick={() => basculer(c.id_capture)}
              aria-pressed={choisie}
              aria-label={choisie ? "Retirer de la sélection" : "Ajouter à la sélection"}
              className="absolute top-1 left-1 size-11 flex items-center justify-center rounded-lg bg-white/90 dark:bg-gray-900/80"
            >
              {choisie ? <CheckSquare className="w-5 h-5 text-[#d61353]" /> : <Square className="w-5 h-5 text-gray-500" />}
            </button>
          )}
        </div>
        <div className="p-2 space-y-0.5">
          {/* Catégorie et campagne : déjà dans les titres de section */}
          {c.prestataire && (
            <p className="text-xs text-gray-600 dark:text-gray-300 truncate">
              {c.prestataire.prenom} {c.prestataire.nom}
            </p>
          )}
          <p className="text-xs text-gray-400 truncate">
            {dateHeure(c.date_prise)} · {c.auteur ? `${c.auteur.prenom} ${c.auteur.nom}` : ""}
          </p>
          {c.statut === "REJETEE" && c.motif_rejet && (
            <p className="text-xs text-red-600 dark:text-red-400 truncate">Rejetée : {c.motif_rejet}</p>
          )}
          {c.statut === "TRAITEE" && (
            <p className="text-xs text-green-700 dark:text-green-400 truncate">
              {LIBELLE_ACTION[(c.resultat?.action as ActionTraitement) ?? "DEJA_SAISIE"] ?? "Traitée"}
              {c.traiteur ? ` · ${c.traiteur.prenom} ${c.traiteur.nom}` : ""}
            </p>
          )}
        </div>
      </li>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-3 sm:p-4 lg:p-6">
      {/* En-tête */}
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
          <Inbox className="w-5 h-5 text-[#d61353]" />
        </div>
        <div>
          <h1 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">Photos à traiter</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Photos envoyées depuis l&apos;écran Capture : rangez-les dans le bon processus ou rejetez-les.
          </p>
        </div>
      </div>

      {/* Onglets et filtres */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-4">
        <div className="flex gap-1 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-1">
          {ONGLETS.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => {
                setOnglet(o.id)
                recommencer()
              }}
              className={`flex-1 sm:flex-none min-h-11 px-4 rounded-lg text-sm font-medium transition-colors ${
                onglet === o.id ? "bg-[#d61353] text-white" : "text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
              }`}
            >
              {o.libelle}
            </button>
          ))}
        </div>
        <select
          aria-label="Filtrer par campagne"
          value={filtreCampagne}
          onChange={(e) => {
            setFiltreCampagne(e.target.value)
            recommencer()
          }}
          className={`${INPUT_CLASS} sm:w-64`}
        >
          <option value="">Toutes les campagnes</option>
          {campagnes.map((c) => (
            <option key={c.id} value={c.id}>{c.nom}</option>
          ))}
        </select>
        <select
          aria-label="Filtrer par type"
          value={filtreType}
          onChange={(e) => {
            setFiltreType(e.target.value)
            recommencer()
          }}
          className={`${INPUT_CLASS} sm:w-56`}
        >
          <option value="">Tous les types</option>
          {TYPES_CAPTURE.map((t) => (
            <option key={t.code} value={t.code}>{t.libelle}</option>
          ))}
        </select>
      </div>

      {/* Barre de sélection */}
      {onglet === "A_TRAITER" && selection.length > 0 && (
        <div className="sticky top-0 z-10 mb-3 flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 shadow-sm p-2">
          <span className="text-sm text-gray-700 dark:text-gray-200 px-2">
            {selection.length} photo{selection.length > 1 ? "s" : ""} sélectionnée{selection.length > 1 ? "s" : ""}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setSelection([])} className="min-h-11 px-3 rounded-lg text-sm text-gray-600 dark:text-gray-300">
              Annuler
            </button>
            <button type="button" onClick={ouvrirSelection} className="min-h-11 px-4 rounded-lg bg-[#d61353] text-white text-sm font-semibold">
              Traiter
            </button>
          </div>
        </div>
      )}

      {/* Liste */}
      {captures === null ? (
        <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Chargement…</p>
      ) : captures.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">
          {onglet === "A_TRAITER" ? "Aucune photo à traiter." : "Aucune photo."}
        </p>
      ) : (
        <>
          <div className="space-y-4">
            {groupes.map((g) => {
              const typeReplie = replies.has(g.type)
              return (
                <section key={g.type} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
                  <button
                    type="button"
                    onClick={() => basculerRepli(g.type)}
                    aria-expanded={!typeReplie}
                    className="w-full min-h-12 flex items-center gap-2 px-3 sm:px-4 text-left"
                  >
                    {typeReplie ? (
                      <ChevronRight className="w-5 h-5 text-gray-500 shrink-0" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-gray-500 shrink-0" />
                    )}
                    <span className="flex-1 text-sm sm:text-base font-bold text-gray-900 dark:text-white">{g.libelle}</span>
                    <span className="rounded-full bg-[#d61353]/10 px-2.5 py-0.5 text-xs font-semibold text-[#d61353]">{g.total}</span>
                  </button>
                  {!typeReplie && (
                    <div className="space-y-3 border-t border-gray-100 dark:border-gray-700 p-3 sm:p-4">
                      {g.campagnes.map((camp) => {
                        const cle = `${g.type}|${camp.id}`
                        const campReplie = replies.has(cle)
                        const nbCochees = camp.photos.filter((p) => selection.includes(p.id_capture)).length
                        const toutesCochees = nbCochees === camp.photos.length
                        return (
                          <div key={cle} className="rounded-xl border border-gray-100 dark:border-gray-700">
                            <div className="flex flex-wrap items-center gap-2 p-2">
                              <button
                                type="button"
                                onClick={() => basculerRepli(cle)}
                                aria-expanded={!campReplie}
                                className="min-h-11 flex-1 min-w-0 flex items-center gap-2 px-1 text-left"
                              >
                                {campReplie ? (
                                  <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
                                ) : (
                                  <ChevronDown className="w-4 h-4 text-gray-500 shrink-0" />
                                )}
                                <span className="truncate text-sm font-semibold text-gray-800 dark:text-gray-100">{camp.nom}</span>
                                <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">({camp.photos.length})</span>
                              </button>
                              {onglet === "A_TRAITER" && (
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => basculerBloc(camp.photos)}
                                    className="min-h-11 px-3 rounded-lg border border-gray-200 dark:border-gray-600 text-xs text-gray-700 dark:text-gray-200"
                                  >
                                    {toutesCochees ? "Tout décocher" : "Tout sélectionner"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => traiterBloc(camp.photos)}
                                    className="min-h-11 px-3 rounded-lg bg-[#d61353] text-white text-xs font-semibold"
                                  >
                                    Traiter {nbCochees > 0 ? nbCochees : camp.photos.length} photo
                                    {(nbCochees > 0 ? nbCochees : camp.photos.length) > 1 ? "s" : ""}
                                  </button>
                                </div>
                              )}
                            </div>
                            {!campReplie && (
                              <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 p-2 pt-0">
                                {camp.photos.map(carte)}
                              </ul>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>
              )
            })}
          </div>
          {captures.length < total && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                className="min-h-11 px-4 rounded-lg border border-gray-200 dark:border-gray-600 text-sm text-gray-700 dark:text-gray-200"
              >
                Afficher plus ({total - captures.length} restantes)
              </button>
            </div>
          )}
        </>
      )}

      {ouvertes && (
        <PanneauTraitement
          captures={ouvertes}
          lectureSeule={onglet !== "A_TRAITER"}
          onFermer={() => setOuvertes(null)}
          onTraite={apresTraitement}
        />
      )}
    </div>
  )
}

// ── Volet de traitement d'une sélection ─────────────────────────────────────

function PanneauTraitement({
  captures,
  lectureSeule,
  onFermer,
  onTraite,
}: {
  captures: Capture[]
  lectureSeule: boolean
  onFermer: () => void
  onTraite: () => void
}) {
  const { apiClient } = useAuth()
  const memeCampagne = new Set(captures.map((c) => c.id_campagne)).size === 1
  const unique = captures.length === 1 ? captures[0] : null

  const [action, setAction] = useState<ActionTraitement>(() => actionParDefaut(captures))
  const [enCours, setEnCours] = useState(false)
  // Photo terrain
  const [lieuNom, setLieuNom] = useState("")
  const [lieuVille, setLieuVille] = useState("")
  const [typologie, setTypologie] = useState("")
  const [typologieAutre, setTypologieAutre] = useState("")
  const [objet, setObjet] = useState("")
  // Affiche du prestataire
  const [prestataires, setPrestataires] = useState<PrestataireAffecte[] | null>(null)
  const [idPrestataire, setIdPrestataire] = useState<string | null>(unique?.prestataire?.id_prestataire ?? null)
  // Rejet
  const [motif, setMotif] = useState("")

  const actionsPossibles: ActionTraitement[] = [
    ...(memeCampagne ? (["PHOTO_TERRAIN"] as const) : []),
    ...(memeCampagne && unique ? (["AFFICHE_PRESTATAIRE"] as const) : []),
    "DEJA_SAISIE",
    "REJETER",
  ]

  const chargerPrestataires = useCallback(async () => {
    if (!unique) return
    try {
      const res = await apiClient(`/api/captures/prestataires?id_campagne=${encodeURIComponent(unique.id_campagne)}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setPrestataires(data.prestataires ?? [])
    } catch {
      setPrestataires([])
    }
  }, [apiClient, unique])

  // Cartes des prestataires chargées seulement quand l'action « affiche » est choisie
  useEffect(() => {
    if (action !== "AFFICHE_PRESTATAIRE" || prestataires !== null || !unique) return
    let actif = true
    apiClient(`/api/captures/prestataires?id_campagne=${encodeURIComponent(unique.id_campagne)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error()
        const data = await res.json()
        if (actif) setPrestataires(data.prestataires ?? [])
      })
      .catch(() => {
        if (actif) setPrestataires([])
      })
    return () => {
      actif = false
    }
  }, [action, prestataires, unique, apiClient])

  const valider = async () => {
    const corps: Record<string, unknown> = { ids: captures.map((c) => c.id_capture), action }
    if (action === "PHOTO_TERRAIN") {
      if (!lieuNom.trim()) return toast.error("Indiquez le lieu")
      const typo = typologie === "Autre" ? typologieAutre.trim() : typologie
      Object.assign(corps, { lieu_nom: lieuNom.trim(), lieu_ville: lieuVille.trim(), typologie: typo, objet: objet.trim() })
    }
    if (action === "AFFICHE_PRESTATAIRE") {
      if (!idPrestataire) return toast.error("Choisissez le prestataire")
      corps.id_prestataire = idPrestataire
    }
    if (action === "REJETER") {
      if (!motif.trim()) return toast.error("Indiquez le motif du rejet")
      corps.motif = motif.trim()
    }
    setEnCours(true)
    try {
      const res = await apiClient("/api/captures/traitement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corps),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.message || data.error || "Traitement refusé")
        if (res.status === 409) onTraite()
        return
      }
      toast.success(action === "REJETER" ? "Photo(s) rejetée(s)" : "Photo(s) traitée(s)")
      onTraite()
    } catch {
      toast.error("Pas de connexion")
    } finally {
      setEnCours(false)
    }
  }

  const prestataireChoisi = prestataires?.find((p) => p.id_prestataire === idPrestataire)

  return (
    <Dialog open onOpenChange={(o) => !o && onFermer()}>
      <DialogContent className="sm:max-w-2xl max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {lectureSeule ? "Photo" : captures.length > 1 ? `Traiter ${captures.length} photos` : "Traiter la photo"}
          </DialogTitle>
        </DialogHeader>

        {/* Photos */}
        {unique ? (
          <a href={unique.url} target="_blank" rel="noopener noreferrer" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element -- image Cloudinary, taille variable */}
            <img src={unique.url} alt="" className="w-full max-h-[50dvh] object-contain rounded-lg bg-gray-100 dark:bg-gray-900" />
          </a>
        ) : (
          <ul className="grid grid-cols-4 gap-2">
            {captures.map((c) => (
              <li key={c.id_capture}>
                {/* eslint-disable-next-line @next/next/no-img-element -- image Cloudinary, taille variable */}
                <img src={c.url} alt="" className="w-full aspect-square object-cover rounded-lg" />
              </li>
            ))}
          </ul>
        )}

        {/* Informations */}
        <div className="text-sm text-gray-700 dark:text-gray-200 space-y-1">
          <p>
            <span className="text-gray-500">Campagne : </span>
            {memeCampagne ? captures[0].campagne?.nom_campagne : "plusieurs campagnes"}
          </p>
          {unique && (
            <>
              <p>
                <span className="text-gray-500">Type choisi : </span>
                {LIBELLE_TYPE[unique.type]}
                {unique.prestataire ? ` · ${unique.prestataire.prenom} ${unique.prestataire.nom}` : ""}
              </p>
              <p>
                <span className="text-gray-500">Prise le </span>
                {dateHeure(unique.date_prise)}
                {unique.auteur ? ` par ${unique.auteur.prenom} ${unique.auteur.nom}` : ""}
              </p>
              {unique.latitude !== null && unique.longitude !== null && (
                <a
                  href={`https://www.google.com/maps?q=${unique.latitude},${unique.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#d61353] underline"
                >
                  <MapPin className="w-4 h-4" /> Voir la position
                  {unique.precision_gps ? ` (à ${Math.round(unique.precision_gps)} m près)` : ""}
                </a>
              )}
              {unique.commentaire && <p className="italic">« {unique.commentaire} »</p>}
              {unique.motif_rejet && <p className="text-red-600 dark:text-red-400">Rejetée : {unique.motif_rejet}</p>}
            </>
          )}
        </div>

        {!lectureSeule && (
          <>
            {/* Choix de l'action */}
            <div>
              <span className={LABEL_CLASS}>Que faire de {captures.length > 1 ? "ces photos" : "cette photo"} ?</span>
              <div className="grid grid-cols-2 gap-2">
                {actionsPossibles.map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={action === a}
                    onClick={() => setAction(a)}
                    className={`min-h-11 rounded-lg border px-3 text-sm font-medium transition-colors ${
                      action === a
                        ? "border-[#d61353] bg-[#d61353] text-white"
                        : "border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
                    }`}
                  >
                    {LIBELLE_ACTION[a]}
                  </button>
                ))}
              </div>
              {!memeCampagne && (
                <p className="mt-2 text-xs text-gray-500">
                  Photos de plusieurs campagnes : seuls « Déjà saisie ailleurs » et « Rejeter » sont possibles.
                </p>
              )}
            </div>

            {/* Formulaire de l'action */}
            {action === "PHOTO_TERRAIN" && (
              <div className="space-y-3">
                <p className="text-xs text-gray-500">
                  {captures.length > 1
                    ? `Une saisie de photos terrain regroupant les ${captures.length} photos sera créée.`
                    : "Une saisie de photos terrain sera créée avec cette photo."}
                </p>
                <div>
                  <label htmlFor="pt-lieu" className={LABEL_CLASS}>Lieu *</label>
                  <input id="pt-lieu" value={lieuNom} onChange={(e) => setLieuNom(e.target.value)} className={INPUT_CLASS} placeholder="Nom du lieu" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="pt-ville" className={LABEL_CLASS}>Ville</label>
                    <input id="pt-ville" value={lieuVille} onChange={(e) => setLieuVille(e.target.value)} className={INPUT_CLASS} />
                  </div>
                  <div>
                    <label htmlFor="pt-typo" className={LABEL_CLASS}>Typologie</label>
                    <select id="pt-typo" value={typologie} onChange={(e) => setTypologie(e.target.value)} className={INPUT_CLASS}>
                      <option value="">—</option>
                      {TYPOLOGIES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                </div>
                {typologie === "Autre" && (
                  <input
                    aria-label="Autre typologie"
                    value={typologieAutre}
                    onChange={(e) => setTypologieAutre(e.target.value)}
                    className={INPUT_CLASS}
                    placeholder="Préciser la typologie"
                  />
                )}
                <div>
                  <label htmlFor="pt-objet" className={LABEL_CLASS}>Objet</label>
                  <input id="pt-objet" value={objet} onChange={(e) => setObjet(e.target.value)} className={INPUT_CLASS} placeholder="Description rapide" />
                </div>
              </div>
            )}

            {action === "AFFICHE_PRESTATAIRE" && (
              <div className="space-y-2">
                <span className={LABEL_CLASS}>Prestataire de l&apos;affiche</span>
                {prestataires === null ? (
                  <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Chargement…</p>
                ) : prestataires.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    Aucun prestataire affecté à cette campagne.{" "}
                    <button type="button" onClick={chargerPrestataires} className="underline">Recharger</button>
                  </p>
                ) : (
                  <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {prestataires.map((p) => {
                      const choisi = idPrestataire === p.id_prestataire
                      return (
                        <li key={p.id_prestataire}>
                          <button
                            type="button"
                            aria-pressed={choisi}
                            onClick={() => setIdPrestataire(p.id_prestataire)}
                            className={`w-full rounded-xl border p-2 flex flex-col items-center gap-1 text-center ${
                              choisi ? "border-[#d61353] bg-[#d61353]/10" : "border-gray-200 dark:border-gray-600"
                            }`}
                          >
                            {p.photo ? (
                              // eslint-disable-next-line @next/next/no-img-element -- photo de profil Cloudinary
                              <img src={p.photo} alt="" loading="lazy" className="w-16 h-16 rounded-full object-cover" />
                            ) : (
                              <span className="w-16 h-16 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                                <UserRound className="w-8 h-8 text-gray-400" />
                              </span>
                            )}
                            <span className="w-full text-xs font-medium line-clamp-2">{p.prenom} {p.nom}</span>
                            {p.plaque && <span className="w-full text-xs text-gray-500 truncate">{p.plaque}</span>}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
                {prestataireChoisi?.image_affiche && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    Ce prestataire a déjà une affiche sur cette campagne : elle sera remplacée par cette photo.
                  </p>
                )}
              </div>
            )}

            {action === "DEJA_SAISIE" && (
              <p className="text-sm text-gray-600 dark:text-gray-300">
                La saisie correspondante a été faite depuis son écran habituel (vérification, rapport, incident…).
                La photo sort simplement de la liste à traiter.
              </p>
            )}

            {action === "REJETER" && (
              <div className="space-y-2">
                <span className={LABEL_CLASS}>Motif du rejet *</span>
                <div className="flex flex-wrap gap-2">
                  {MOTIFS_REJET.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMotif(m)}
                      className={`min-h-11 px-3 rounded-lg border text-sm ${
                        motif === m ? "border-[#d61353] bg-[#d61353]/10" : "border-gray-200 dark:border-gray-600"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <input aria-label="Motif du rejet" value={motif} onChange={(e) => setMotif(e.target.value)} className={INPUT_CLASS} placeholder="Ou un autre motif" />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onFermer} className="min-h-11 px-4 rounded-lg text-sm text-gray-600 dark:text-gray-300">
                Annuler
              </button>
              <button
                type="button"
                onClick={valider}
                disabled={enCours}
                className={`min-h-11 px-5 rounded-lg text-sm font-semibold text-white disabled:opacity-50 ${
                  action === "REJETER" ? "bg-red-600" : "bg-[#d61353]"
                }`}
              >
                {enCours ? "Enregistrement…" : action === "REJETER" ? "Rejeter" : "Valider"}
              </button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
