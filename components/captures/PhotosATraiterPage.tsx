"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { CheckSquare, ChevronDown, ChevronRight, Images, Inbox, Loader2, MapPin, Square, Upload, UserRound, X } from "lucide-react"
import { toast } from "react-toastify"
import { useAuth } from "@/app/context/AuthContext"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { TYPOLOGIES } from "@/components/photos-terrain/PhotoTerrainForm"
import { compresserPhotos } from "@/components/shared/PhotoZone"
import { TYPES_CAPTURE } from "@/lib/business/captureRegles"
import { cleNomLieu } from "@/lib/business/capturePhotoTerrain"
import {
  lirePropositionPhotoTerrain,
  MAX_PHOTOS_PAR_TRAITEMENT,
  type ActionTraitement,
  type PropositionPhotoTerrain,
} from "@/lib/business/captureTraitement"
import { depuisSaisieBenin, versSaisieBenin } from "@/lib/utils/dateHeureBenin"

/**
 * Page « Photos à traiter » (bureau) : les photos envoyées depuis l'écran Capture attendent ici d'être
 * rangées dans le bon processus. L'agent IA fera plus tard les mêmes actions, par la même route
 * (POST /api/captures/traitement), avec les mêmes contrôles.
 *
 * Photos terrain des campagnes avec véhicule : elles arrivent par série, avec le lieu et l'objet
 * confirmés sur le téléphone. Le bureau ouvre la série préremplie, la corrige (lieu, ville, typologie,
 * objet, date et heure, photos retirées ou ajoutées) puis valide : la Photo terrain est alors créée.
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
  /** Lieu et objet confirmés sur le téléphone (lirePropositionPhotoTerrain). */
  proposition: unknown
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

/** Sépare les séries validées sur le téléphone (une par lieu) des photos encore sans lieu. */
function separerSeries(photos: Capture[]) {
  const series = new Map<string, { infos: PropositionPhotoTerrain; photos: Capture[] }>()
  const libres: Capture[] = []
  for (const p of photos) {
    const infos = lirePropositionPhotoTerrain(p.proposition)
    if (!infos) {
      libres.push(p)
      continue
    }
    const serie = series.get(infos.id_serie)
    if (serie) serie.photos.push(p)
    else series.set(infos.id_serie, { infos, photos: [p] })
  }
  return { series: [...series.values()], libres }
}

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

  /**
   * Photos visées par « Traiter » : les cochées du bloc, sinon toutes celles sans série (une série a son
   * propre bouton : les traiter toutes ensemble mélangerait plusieurs lieux dans une seule saisie).
   */
  const photosDuBloc = (photos: Capture[], libres: Capture[]) => {
    const cochees = photos.filter((p) => selection.includes(p.id_capture))
    return cochees.length > 0 ? cochees : libres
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
                        // Séries seulement dans « À traiter » ; ailleurs, la grille simple suffit
                        const { series, libres } =
                          onglet === "A_TRAITER" && g.type === "PHOTO_TERRAIN"
                            ? separerSeries(camp.photos)
                            : { series: [], libres: camp.photos }
                        const aTraiter = photosDuBloc(camp.photos, libres)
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
                                  {aTraiter.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setOuvertes(aTraiter)}
                                      className="min-h-11 px-3 rounded-lg bg-[#d61353] text-white text-xs font-semibold"
                                    >
                                      Traiter {aTraiter.length} photo{aTraiter.length > 1 ? "s" : ""}
                                      {series.length > 0 && nbCochees === 0 ? " sans lieu" : ""}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                            {!campReplie && (
                              <>
                                {series.map((s) => (
                                  <div key={s.infos.id_serie} className="m-2 mt-0 rounded-xl border border-[#d61353]/30 p-2">
                                    <div className="mb-2 flex flex-wrap items-center gap-2">
                                      <MapPin className="w-4 h-4 text-[#d61353] shrink-0" />
                                      <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-semibold text-gray-900 dark:text-white">
                                          {s.infos.lieu_nom}
                                          {s.infos.lieu_ville && (
                                            <span className="font-normal text-gray-500"> ({s.infos.lieu_ville})</span>
                                          )}
                                        </span>
                                        {s.infos.objet && (
                                          <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{s.infos.objet}</span>
                                        )}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setOuvertes(s.photos)}
                                        className="min-h-11 px-3 rounded-lg bg-[#d61353] text-white text-xs font-semibold"
                                      >
                                        Vérifier et valider ({s.photos.length})
                                      </button>
                                    </div>
                                    <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
                                      {s.photos.map(carte)}
                                    </ul>
                                  </div>
                                ))}
                                {libres.length > 0 && (
                                  <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 p-2 pt-0">
                                    {libres.map(carte)}
                                  </ul>
                                )}
                              </>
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
          initiales={ouvertes}
          disponibles={(captures ?? []).filter(
            (c) => c.type === "PHOTO_TERRAIN" && c.id_campagne === ouvertes[0].id_campagne
          )}
          lectureSeule={onglet !== "A_TRAITER"}
          onFermer={() => setOuvertes(null)}
          onTraite={apresTraitement}
        />
      )}
    </div>
  )
}

// ── Volet de traitement d'une sélection ─────────────────────────────────────

/** Photo ajoutée depuis l'ordinateur : envoyée seulement au moment de « Valider ». */
interface PhotoAjoutee {
  fichier: File
  apercu: string
  datePrise: string
  /** Renseigné une fois la photo envoyée : pas de second envoi si la validation est à refaire. */
  idCapture?: string
}

function PanneauTraitement({
  initiales,
  disponibles,
  lectureSeule,
  onFermer,
  onTraite,
}: {
  initiales: Capture[]
  /** Photos terrain en attente de la même campagne, que l'on peut joindre à la saisie. */
  disponibles: Capture[]
  lectureSeule: boolean
  onFermer: () => void
  onTraite: () => void
}) {
  const { apiClient } = useAuth()
  const [captures, setCaptures] = useState(initiales)
  const memeCampagne = new Set(captures.map((c) => c.id_campagne)).size === 1
  const unique = captures.length === 1 ? captures[0] : null

  // Informations confirmées sur le téléphone (première photo qui en a)
  const propositions = captures
    .map((c) => lirePropositionPhotoTerrain(c.proposition))
    .filter((p): p is PropositionPhotoTerrain => p !== null)
  const plusieursLieux = new Set(propositions.map((p) => cleNomLieu(`${p.lieu_nom}|${p.lieu_ville}`))).size > 1
  // Même règle que le serveur : la date est celle de la première photo de la série
  const [dateInitiale] = useState(() => {
    const deLaSerie = initiales.filter((c) => lirePropositionPhotoTerrain(c.proposition))
    const dates = (deLaSerie.length > 0 ? deLaSerie : initiales).map((c) => c.date_prise).sort()
    return versSaisieBenin(dates[0])
  })

  const [action, setAction] = useState<ActionTraitement>(() => actionParDefaut(initiales))
  const [enCours, setEnCours] = useState(false)
  // Photo terrain, préremplie avec ce qui a été confirmé sur le téléphone
  const [lieuNom, setLieuNom] = useState(propositions[0]?.lieu_nom ?? "")
  const [lieuVille, setLieuVille] = useState(propositions[0]?.lieu_ville ?? "")
  const [typologie, setTypologie] = useState("")
  const [typologieAutre, setTypologieAutre] = useState("")
  const [objet, setObjet] = useState(propositions[0]?.objet ?? "")
  const [datePrise, setDatePrise] = useState(dateInitiale)
  const [lieux, setLieux] = useState<{ id_lieu: string; nom: string; ville: string }[]>([])
  const [ajoutees, setAjoutees] = useState<PhotoAjoutee[]>([])
  const [choixOuvert, setChoixOuvert] = useState(false)
  const inputFichierRef = useRef<HTMLInputElement>(null)
  const apercusRef = useRef<string[]>([])

  const total = captures.length + (action === "PHOTO_TERRAIN" ? ajoutees.length : 0)
  const aJoindre = disponibles.filter((d) => !captures.some((c) => c.id_capture === d.id_capture))

  // Aperçus libérés à la fermeture
  useEffect(() => {
    const apercus = apercusRef.current
    return () => apercus.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  // Lieux connus, proposés pendant la saisie (sans eux, le lieu s'écrit simplement à la main)
  const idCampagne = initiales[0].id_campagne
  useEffect(() => {
    if (lectureSeule || action !== "PHOTO_TERRAIN") return
    let actif = true
    apiClient(`/api/captures/lieux?id_campagne=${encodeURIComponent(idCampagne)}`)
      .then(async (res) => {
        if (!res.ok) return
        const data = await res.json()
        if (actif) setLieux(data.lieux ?? [])
      })
      .catch(() => {})
    return () => {
      actif = false
    }
  }, [apiClient, idCampagne, action, lectureSeule])

  /** Un lieu connu choisi dans la liste remplit aussi sa ville. */
  const changerLieu = (nom: string) => {
    setLieuNom(nom)
    const memeNom = lieux.filter((l) => l.nom === nom)
    if (memeNom.length === 1) setLieuVille(memeNom[0].ville)
  }

  const retirer = (id: string) => setCaptures((l) => (l.length > 1 ? l.filter((c) => c.id_capture !== id) : l))

  const joindre = (photo: Capture) => {
    if (total >= MAX_PHOTOS_PAR_TRAITEMENT) return toast.error(`${MAX_PHOTOS_PAR_TRAITEMENT} photos au plus par saisie`)
    setCaptures((l) => [...l, photo])
  }

  const ajouterFichiers = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const choisis = Array.from(e.target.files ?? [])
    e.target.value = ""
    const place = MAX_PHOTOS_PAR_TRAITEMENT - total
    if (choisis.length > place) toast.error(`${MAX_PHOTOS_PAR_TRAITEMENT} photos au plus par saisie`)
    for (const original of choisis.slice(0, Math.max(0, place))) {
      // La compression crée un fichier daté de maintenant : date d'origine lue avant
      const date = new Date(original.lastModified || Date.now()).toISOString()
      const [fichier] = await compresserPhotos([original])
      if (!fichier) continue
      const apercu = URL.createObjectURL(fichier)
      apercusRef.current.push(apercu)
      setAjoutees((l) => [...l, { fichier, apercu, datePrise: date }])
    }
  }

  /** Envoie les photos ajoutées depuis l'ordinateur ; null si l'une d'elles est refusée. */
  const envoyerAjoutees = async (): Promise<string[] | null> => {
    const ids: string[] = []
    for (const photo of ajoutees) {
      if (photo.idCapture) {
        ids.push(photo.idCapture)
        continue
      }
      const formData = new FormData()
      formData.append("file", photo.fichier)
      formData.append("id_campagne", idCampagne)
      formData.append("type", "PHOTO_TERRAIN")
      formData.append("date_prise", photo.datePrise)
      const res = await apiClient("/api/captures", { method: "POST", body: formData })
      const data = await res.json().catch(() => ({}))
      const idCapture: string | undefined = data.capture?.id_capture
      if (!res.ok || !idCapture) {
        toast.error(data.message || data.error || "Une photo ajoutée n'a pas pu être envoyée")
        return null
      }
      setAjoutees((l) => l.map((p) => (p.apercu === photo.apercu ? { ...p, idCapture } : p)))
      ids.push(idCapture)
    }
    return ids
  }

  // Photos ajoutées déjà envoyées mais saisie non validée : la liste derrière doit les montrer
  const fermer = () => {
    if (enCours) return
    if (ajoutees.some((p) => p.idCapture)) onTraite()
    else onFermer()
  }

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
      // Envoyée seulement si elle a été corrigée (la saisie n'a pas les secondes)
      if (datePrise !== dateInitiale) {
        const date = depuisSaisieBenin(datePrise)
        if (!date) return toast.error("Indiquez la date et l'heure")
        corps.date_prise = date
      }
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
      if (action === "PHOTO_TERRAIN" && ajoutees.length > 0) {
        const idsAjoutees = await envoyerAjoutees()
        if (!idsAjoutees) return
        corps.ids = [...captures.map((c) => c.id_capture), ...idsAjoutees]
      }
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
      toast.success(
        action === "REJETER"
          ? "Photo(s) rejetée(s)"
          : action === "PHOTO_TERRAIN"
            ? data.resultat?.ajoutee_a_saisie_existante
              ? "Photos ajoutées à la photo terrain déjà enregistrée ce jour-là pour ce lieu"
              : "Photo terrain enregistrée"
            : "Photo(s) traitée(s)"
      )
      onTraite()
    } catch {
      toast.error("Pas de connexion")
    } finally {
      setEnCours(false)
    }
  }

  const prestataireChoisi = prestataires?.find((p) => p.id_prestataire === idPrestataire)

  return (
    <Dialog open onOpenChange={(o) => !o && fermer()}>
      <DialogContent className="sm:max-w-2xl max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {lectureSeule ? "Photo" : total > 1 ? `Traiter ${total} photos` : "Traiter la photo"}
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
              <li key={c.id_capture} className="relative">
                <a href={c.url} target="_blank" rel="noopener noreferrer" className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element -- image Cloudinary, taille variable */}
                  <img src={c.url} alt="" className="w-full aspect-square object-cover rounded-lg" />
                </a>
                {!lectureSeule && (
                  <button
                    type="button"
                    onClick={() => retirer(c.id_capture)}
                    disabled={enCours}
                    aria-label="Retirer cette photo (elle reste à traiter)"
                    title="Retirer cette photo (elle reste à traiter)"
                    className="absolute top-1 right-1 size-9 flex items-center justify-center rounded-lg bg-white/90 dark:bg-gray-900/80"
                  >
                    <X className="w-4 h-4 text-red-600" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {/* Photo terrain : ajouter des photos à la saisie */}
        {!lectureSeule && action === "PHOTO_TERRAIN" && memeCampagne && (
          <div className="space-y-2">
            {ajoutees.length > 0 && (
              <>
                <span className={LABEL_CLASS}>Ajoutées depuis l&apos;ordinateur</span>
                <ul className="grid grid-cols-4 gap-2">
                  {ajoutees.map((p) => (
                    <li key={p.apercu} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:) */}
                      <img src={p.apercu} alt="" className="w-full aspect-square object-cover rounded-lg" />
                      <button
                        type="button"
                        onClick={() => setAjoutees((l) => l.filter((x) => x.apercu !== p.apercu))}
                        disabled={enCours || Boolean(p.idCapture)}
                        aria-label="Enlever cette photo ajoutée"
                        className="absolute top-1 right-1 size-9 flex items-center justify-center rounded-lg bg-white/90 dark:bg-gray-900/80 disabled:hidden"
                      >
                        <X className="w-4 h-4 text-red-600" />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => inputFichierRef.current?.click()}
                disabled={enCours}
                className="min-h-11 px-3 rounded-lg border border-gray-200 dark:border-gray-600 text-xs text-gray-700 dark:text-gray-200 flex items-center gap-2"
              >
                <Upload className="w-4 h-4" /> Ajouter depuis l&apos;ordinateur
              </button>
              {aJoindre.length > 0 && (
                <button
                  type="button"
                  onClick={() => setChoixOuvert((o) => !o)}
                  aria-expanded={choixOuvert}
                  disabled={enCours}
                  className="min-h-11 px-3 rounded-lg border border-gray-200 dark:border-gray-600 text-xs text-gray-700 dark:text-gray-200 flex items-center gap-2"
                >
                  <Images className="w-4 h-4" /> Ajouter une photo en attente ({aJoindre.length})
                </button>
              )}
            </div>
            <input ref={inputFichierRef} type="file" accept="image/*" multiple className="sr-only" onChange={ajouterFichiers} />
            {choixOuvert && aJoindre.length > 0 && (
              <ul className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-60 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-600 p-2">
                {aJoindre.map((c) => (
                  <li key={c.id_capture}>
                    <button
                      type="button"
                      onClick={() => joindre(c)}
                      disabled={enCours}
                      aria-label={`Ajouter la photo du ${dateHeure(c.date_prise)}`}
                      className="block w-full text-left"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- image Cloudinary, taille variable */}
                      <img src={c.url} alt="" loading="lazy" className="w-full aspect-square object-cover rounded-lg" />
                      <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
                        {lirePropositionPhotoTerrain(c.proposition)?.lieu_nom ?? dateHeure(c.date_prise)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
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
                  {total > 1
                    ? `Une saisie de photos terrain regroupant les ${total} photos sera créée.`
                    : "Une saisie de photos terrain sera créée avec cette photo."}
                </p>
                {plusieursLieux && (
                  <p className="rounded-lg bg-amber-50 dark:bg-amber-900/20 p-2 text-xs text-amber-800 dark:text-amber-200">
                    Ces photos ont été prises sur des lieux différents : elles seront toutes rangées sous le lieu ci-dessous.
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="pt-lieu" className={LABEL_CLASS}>Lieu *</label>
                    <input
                      id="pt-lieu"
                      list="pt-lieux"
                      autoComplete="off"
                      maxLength={200}
                      value={lieuNom}
                      onChange={(e) => changerLieu(e.target.value)}
                      className={INPUT_CLASS}
                      placeholder="Nom du lieu"
                    />
                    <datalist id="pt-lieux">
                      {lieux.map((l) => (
                        <option key={l.id_lieu} value={l.nom}>{l.ville}</option>
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label htmlFor="pt-date" className={LABEL_CLASS}>Date et heure *</label>
                    <input
                      id="pt-date"
                      type="datetime-local"
                      value={datePrise}
                      onChange={(e) => setDatePrise(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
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
              <button type="button" onClick={fermer} className="min-h-11 px-4 rounded-lg text-sm text-gray-600 dark:text-gray-300">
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
