"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import Link from "next/link"
import { format } from "date-fns"
import { fr } from "date-fns/locale"
import {
  ArrowLeft,
  Video as VideoIcon,
  Megaphone,
  MapPin,
  Sparkles,
  Clock,
  Archive,
  ArchiveRestore,
  Trash2,
  XCircle,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useConfirm } from "@/components/providers/ConfirmProvider"
import { useAnalyseProgress } from "@/hooks/useAnalyseProgress"
import { usePollWhileActive } from "@/hooks/usePollWhileActive"

type StatutAnalyse = "EN_ATTENTE" | "EN_COURS" | "TERMINEE" | "ECHEC" | "ANNULEE"

interface Comptage {
  id_comptage: string
  periode_debut: string
  periode_fin: string
  classe: string
  nombre: number
  duree_moy_s: number | null
}

interface Analyse {
  id_analyse: string
  statut: StatutAnalyse
  modele: string | null
  version_modele: string | null
  date_debut: string | null
  date_fin: string | null
  resume: Record<string, number> | null
  precision_estimee: number | null
  erreur: string | null
  created_at: string
  comptages: Comptage[]
}

interface VideoDetail {
  id_video: string
  nom_fichier: string | null
  contexte: "ARRET" | "JOURNEE" | "ITINERAIRE"
  statut_analyse: StatutAnalyse
  archivee: boolean
  duree_secondes: number | null
  date_capture: string | null
  url_lecture: string | null
  campagne: { id_campagne: string; nom_campagne: string } | null
  lieu: { id_lieu: string; nom: string; ville: string } | null
  arret: { id_arret: string; lieu_nom: string } | null
  analyses: Analyse[]
}

const STATUT_BADGE: Record<StatutAnalyse, { label: string; variant: "secondary" | "warning" | "success" | "destructive" }> = {
  EN_ATTENTE: { label: "En attente d'analyse", variant: "secondary" },
  EN_COURS: { label: "Analyse en cours", variant: "warning" },
  TERMINEE: { label: "Analysée", variant: "success" },
  ECHEC: { label: "Échec de l'analyse", variant: "destructive" },
  ANNULEE: { label: "Analyse annulée", variant: "secondary" },
}

const fmtDate = (d: string) => { try { return format(new Date(d), "dd MMMM yyyy 'à' HH:mm", { locale: fr }) } catch { return d } }

const LABELS_CLASSES: Record<string, string> = {
  pedestrian: "Piéton",
  rider: "Passager 2R",
  bicycle: "Vélo",
  motorcycle: "Moto",
  tricycle: "Tricycle",
  car: "Voiture",
  van: "Minibus",
  bus: "Bus",
  truck: "Camion",
  ad_panel: "Panneau publicitaire",
}

const ORDERED_CLASS_KEYS = ["pedestrian", "rider", "motorcycle", "car", "van", "bus", "truck", "tricycle", "bicycle", "ad_panel"]

const toFrenchClassLabel = (key: string) => LABELS_CLASSES[key] ?? key.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())

const sumCounts = (keys: string[], record: Record<string, number> = {}) =>
  keys.reduce((total, key) => total + Number(record[key] ?? 0), 0)

const buildResumeSummary = (resume: Record<string, number> | null | undefined) => {
  if (!resume) return null

  const values = Object.fromEntries(Object.entries(resume).map(([key, value]) => [String(key), Number(value) || 0]))

  return {
    personnes: Number(values.personnes ?? sumCounts(["pedestrian", "rider"], values)),
    vehicules: Number(values.vehicules ?? sumCounts(["bicycle", "motorcycle", "tricycle", "car", "van", "bus", "truck"], values)),
    panneaux_publicitaires: Number(values.panneaux_publicitaires ?? values.ad_panel ?? 0),
  }
}

const EXCLUDED_SUMMARY_KEYS = new Set(["personnes", "vehicules", "panneaux_publicitaires"])

const buildDetailedClassEntries = (resume: Record<string, number> | null | undefined) => {
  if (!resume) return []

  return Object.entries(resume)
    .filter(([key]) => !EXCLUDED_SUMMARY_KEYS.has(String(key)))
    .map(([key, value]) => ({ key, label: toFrenchClassLabel(String(key)), value: Number(value) || 0 }))
    .filter(({ key, value }) => key !== "personnes" && key !== "vehicules" && value >= 0)
}

export default function VideoResultats({ id_video }: { id_video: string }) {
  const { apiClient, user } = useAuth()
  const router = useRouter()
  const confirmer = useConfirm()
  const [video, setVideo] = useState<VideoDetail | null>(null)
  const [lecture, setLecture] = useState<{ url: string | null; type: "annotee" | "originale" | null; message?: string | null }>({ url: null, type: null, message: null })
  const [loading, setLoading] = useState(true)
  const [lectureLoading, setLectureLoading] = useState(true)
  const [lancement, setLancement] = useState(false)
  const [action, setAction] = useState(false)
  const [affichageOriginal, setAffichageOriginal] = useState(false)

  const fetchLecture = async (version?: "originale") => {
    setLectureLoading(true)
    try {
      const res = await apiClient(version ? `/api/videos/${id_video}/lecture?version=originale` : `/api/videos/${id_video}/lecture`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Impossible de charger la lecture")
      }
      const data = await res.json()
      setLecture({ url: data.url ?? null, type: data.type ?? null, message: data.message ?? null })
      setAffichageOriginal(version === "originale")
    } catch (err) {
      setLecture({ url: null, type: null, message: err instanceof Error ? err.message : "Impossible de charger la lecture" })
      setAffichageOriginal(false)
    } finally {
      setLectureLoading(false)
    }
  }

  const fetchVideo = async (silencieux = false) => {
    try {
      const res = await apiClient(`/api/videos/${id_video}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      const statutPrecedent = video?.statut_analyse
      setVideo(data.video)
      // Ne recharge l'URL de lecture que si elle n'a pas encore été chargée, ou si l'analyse vient
      // de se terminer (vidéo annotée désormais disponible) — pas à chaque tick de polling silencieux.
      if (!silencieux || (statutPrecedent && statutPrecedent !== data.video.statut_analyse)) {
        await fetchLecture()
      }
    } catch {
      if (!silencieux) toast.error("Impossible de charger la vidéo")
    } finally {
      if (!silencieux) setLoading(false)
    }
  }

  useEffect(() => { fetchVideo() }, [apiClient, id_video])

  const isAdmin = user?.type_user === "ADMIN"
  const displayUrl = lecture.url ?? video?.url_lecture ?? null
  const canShowOriginal = isAdmin && video && (video.statut_analyse === "TERMINEE" || video.statut_analyse === "ECHEC")
  const resumeGlobal = buildResumeSummary(video?.analyses?.[0]?.resume ?? null)
  const enCours = video?.statut_analyse === "EN_ATTENTE" || video?.statut_analyse === "EN_COURS"
  const { progress, revelation } = useAnalyseProgress(!!enCours)

  // Met à jour le résultat sans recharger la page tant que l'analyse est en file/en cours.
  usePollWhileActive(!!enCours, () => fetchVideo(true))

  async function lancerAnalyse() {
    setLancement(true)
    try {
      const res = await apiClient(`/api/videos/${id_video}/analyser`, { method: "POST" })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Erreur lors du lancement de l'analyse")
      }
      toast.success("Analyse mise en file d'attente")
      fetchVideo()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur")
    } finally {
      setLancement(false)
    }
  }

  async function annulerAnalyse() {
    if (!(await confirmer({ titre: "Annuler l'analyse", message: "L'analyse en cours sera annulée. Vous pourrez la relancer plus tard.", libelleConfirmer: "Annuler l'analyse", libelleAnnuler: "Retour" }))) return
    setAction(true)
    try {
      const res = await apiClient(`/api/videos/${id_video}/analyser`, { method: "DELETE" })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Erreur lors de l'annulation")
      }
      toast.success("Analyse annulée")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur")
    } finally {
      setAction(false)
      fetchVideo()
    }
  }

  async function archiverVideo(archiver: boolean) {
    setAction(true)
    try {
      const res = await apiClient(`/api/videos/${id_video}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archivee: archiver }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Erreur lors de l'archivage")
      }
      toast.success(archiver ? "Vidéo archivée" : "Vidéo désarchivée")
      fetchVideo()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur")
    } finally {
      setAction(false)
    }
  }

  async function supprimerVideo() {
    if (!(await confirmer({
      titre: "Supprimer la vidéo",
      message: "Cette vidéo et tout son historique d'analyse seront supprimés définitivement. Cette action ne peut pas être annulée.",
      libelleConfirmer: "Supprimer définitivement",
      libelleAnnuler: "Retour",
      danger: true,
    }))) return
    setAction(true)
    try {
      const res = await apiClient(`/api/videos/${id_video}`, { method: "DELETE" })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Erreur lors de la suppression")
      }
      toast.success("Vidéo supprimée")
      router.push("/dashboard/videos")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur")
      setAction(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
        <p className="text-sm text-gray-400">Chargement...</p>
      </div>
    )
  }

  if (!video) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex flex-col items-center justify-center gap-3">
        <p className="text-sm text-gray-500 dark:text-gray-400">Vidéo non trouvée</p>
        <Link href="/dashboard/videos"><Button variant="outline">Retour aux vidéos</Button></Link>
      </div>
    )
  }

  const badge = STATUT_BADGE[video.statut_analyse]

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">
      <Link href="/dashboard/videos" className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 mb-4">
        <ArrowLeft className="w-3.5 h-3.5" /> Retour aux vidéos
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-black rounded-xl overflow-hidden aspect-video flex items-center justify-center relative">
            {lectureLoading ? (
              <div className="flex flex-col items-center gap-2 text-gray-300">
                <div className="w-8 h-8 border-4 border-white/20 border-t-white rounded-full animate-spin" />
                <span className="text-xs uppercase tracking-wide">Chargement de la lecture</span>
              </div>
            ) : displayUrl ? (
              <video src={displayUrl} className="w-full h-full" controls playsInline preload="metadata" />
            ) : (
              <div className="flex flex-col items-center gap-2 text-gray-300">
                <VideoIcon className="w-10 h-10 text-gray-600" />
                <span className="text-sm text-gray-400">{enCours ? "Analyse en cours" : "Vidéo disponible après analyse"}</span>
              </div>
            )}

            {(enCours || revelation) && (
              <div
                className={`absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_center,_rgba(214,19,83,0.18),_rgba(15,23,42,0.95)_60%)] text-white transition-opacity duration-500 ${
                  enCours ? "opacity-100" : "opacity-0"
                }`}
              >
                <div className="relative flex items-center justify-center drop-shadow-[0_0_18px_rgba(214,19,83,0.35)]">
                  {revelation ? (
                    video.statut_analyse === "TERMINEE" ? (
                      <CheckCircle2 className="h-20 w-20 text-emerald-400" />
                    ) : video.statut_analyse === "ECHEC" ? (
                      <AlertTriangle className="h-20 w-20 text-amber-400" />
                    ) : (
                      <XCircle className="h-20 w-20 text-gray-400" />
                    )
                  ) : (
                    <>
                      <svg className="h-20 w-20 -rotate-90" viewBox="0 0 120 120" aria-label="Progression de l'analyse">
                        <circle cx="60" cy="60" r="46" stroke="rgba(255,255,255,0.12)" strokeWidth="8" fill="none" />
                        <circle
                          cx="60" cy="60" r="46" stroke="#f43f5e" strokeWidth="8" strokeLinecap="round" fill="none"
                          strokeDasharray={2 * Math.PI * 46}
                          strokeDashoffset={2 * Math.PI * 46 * (1 - progress)}
                          style={{ transition: "stroke-dashoffset 150ms linear" }}
                        />
                      </svg>
                      <span className="absolute text-base font-bold">{Math.round(progress * 100)}%</span>
                    </>
                  )}
                </div>
                <p className="mt-3 text-[11px] uppercase tracking-[0.24em] text-pink-200/90">
                  {revelation
                    ? video.statut_analyse === "TERMINEE" ? "Analyse terminée" : video.statut_analyse === "ECHEC" ? "Échec" : "Annulée"
                    : "Lecture IA en cours..."}
                </p>
              </div>
            )}
          </div>

          {lecture.type === "annotee" && (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-[#d61353]/20 p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#d61353]">Vidéo analysée — visages et plaques floutés</span>
                {canShowOriginal && (
                  <Button
                    size="sm"
                    variant={affichageOriginal ? "default" : "outline"}
                    onClick={() => fetchLecture(affichageOriginal ? undefined : "originale")}
                  >
                    {affichageOriginal ? "Voir la version annotée" : "Voir l'originale"}
                  </Button>
                )}
              </div>
            </div>
          )}

          {lecture.type === "originale" && isAdmin && (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-amber-300/30 p-3 text-xs text-amber-700 dark:text-amber-300">
              Vous consultez la version originale non floutée.
            </div>
          )}

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
            <div className="flex items-start justify-between gap-2 mb-3">
              <h1 className="text-base font-bold text-gray-900 dark:text-white">{video.nom_fichier || "Vidéo sans nom"}</h1>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant={badge.variant}>{badge.label}</Badge>
                {video.archivee && <Badge variant="secondary">Archivée</Badge>}
              </div>
            </div>
            <div className="flex items-center gap-2 mb-3">
              <Button size="sm" variant="ghost" className="gap-1.5 text-gray-500" disabled={action} onClick={() => archiverVideo(!video.archivee)}>
                {video.archivee ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                {video.archivee ? "Désarchiver" : "Archiver"}
              </Button>
              <Button size="sm" variant="ghost" className="gap-1.5 text-red-500 hover:text-red-600 hover:bg-red-50" disabled={action} onClick={supprimerVideo}>
                <Trash2 className="w-3.5 h-3.5" /> Supprimer
              </Button>
            </div>
            <div className="flex flex-col gap-1.5 text-sm text-gray-500 dark:text-gray-400">
              {video.campagne && <span className="flex items-center gap-1.5"><Megaphone className="w-4 h-4" /> {video.campagne.nom_campagne}</span>}
              {(video.arret || video.lieu) && (
                <span className="flex items-center gap-1.5"><MapPin className="w-4 h-4" /> {video.arret?.lieu_nom || `${video.lieu?.nom} (${video.lieu?.ville})`}</span>
              )}
              {video.duree_secondes && <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> {Math.round(video.duree_secondes / 60)} min</span>}
            </div>
            <div className="mt-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 p-3">
              {resumeGlobal && (
                <div className="mb-4 rounded-lg border border-[#d61353]/15 bg-[#fff7fb] dark:bg-[#2a1320] p-3">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#d61353]">Synthèse globale</p>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800 p-2">
                      <div className="text-[10px] uppercase tracking-wide text-gray-500">Personnes</div>
                      <div className="mt-1 text-lg font-bold text-gray-900 dark:text-white">{resumeGlobal.personnes}</div>
                    </div>
                    <div className="rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800 p-2">
                      <div className="text-[10px] uppercase tracking-wide text-gray-500">Véhicules</div>
                      <div className="mt-1 text-lg font-bold text-gray-900 dark:text-white">{resumeGlobal.vehicules}</div>
                    </div>
                    <div className="rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800 p-2">
                      <div className="text-[10px] uppercase tracking-wide text-gray-500">Panneaux</div>
                      <div className="mt-1 text-lg font-bold text-gray-900 dark:text-white">{resumeGlobal.panneaux_publicitaires}</div>
                    </div>
                  </div>
                </div>
              )}

              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Légende des classes</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] text-gray-600 dark:text-gray-300">
                {ORDERED_CLASS_KEYS.map((key, index) => {
                  const label = toFrenchClassLabel(key)
                  const colors = ["#f43f5e", "#8b5cf6", "#f59e0b", "#22c55e", "#38bdf8", "#eab308", "#f97316", "#10b981", "#6366f1", "#ec4899"]
                  return (
                    <div key={key} className="flex items-center gap-2 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2 py-1.5">
                      <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: colors[index % colors.length] }} />
                      {label}
                    </div>
                  )
                })}
              </div>
            </div>
            <div className="flex items-center gap-2 mt-4">
              {enCours ? (
                <Button variant="outline" className="gap-2 text-gray-500" disabled={action} onClick={annulerAnalyse}>
                  <XCircle className="w-4 h-4" /> Annuler l&apos;analyse
                </Button>
              ) : (
                <Button className="gap-2 bg-[#d61353] hover:bg-[#b01044]" disabled={lancement} onClick={lancerAnalyse}>
                  <Sparkles className="w-4 h-4" />
                  {video.analyses.length > 0 ? "Relancer l'analyse" : "Lancer l'analyse"}
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">Historique des analyses</h2>
          {video.analyses.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-400">Aucune analyse n&apos;a encore été lancée pour cette vidéo.</p>
            </div>
          ) : (
            video.analyses.map((a) => {
              const b = STATUT_BADGE[a.statut]
              return (
                <div key={a.id_analyse} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-400">{fmtDate(a.created_at)}</span>
                    <Badge variant={b.variant}>{b.label}</Badge>
                  </div>
                  {a.modele && (
                    <p className="text-xs text-gray-500 dark:text-gray-400">Modèle : {a.modele}{a.version_modele ? ` (${a.version_modele})` : ""}</p>
                  )}
                  {a.erreur && <p className="text-xs text-red-500">{a.erreur}</p>}
                  {a.resume && Object.keys(a.resume).length > 0 && (
                    <div className="space-y-3 pt-1">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Synthèse des résultats</p>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { key: "personnes", label: "Personnes", value: buildResumeSummary(a.resume)?.personnes ?? 0 },
                          { key: "vehicules", label: "Véhicules", value: buildResumeSummary(a.resume)?.vehicules ?? 0 },
                          { key: "panneaux_publicitaires", label: "Panneaux publicitaires", value: buildResumeSummary(a.resume)?.panneaux_publicitaires ?? 0 },
                        ].map((item) => (
                          <div key={item.key} className="rounded-lg border border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-700/50 p-2 text-center">
                            <div className="text-[10px] uppercase tracking-wide text-gray-500 dark:text-gray-400">{item.label}</div>
                            <div className="mt-1 text-base font-bold text-gray-900 dark:text-white">{item.value}</div>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Détails par classe</p>
                        <div className="flex flex-wrap gap-1.5">
                          {buildDetailedClassEntries(a.resume).map(({ key, label, value }) => (
                            <span key={key} className="text-xs bg-gray-50 dark:bg-gray-700 border border-gray-100 dark:border-gray-600 px-2 py-0.5 rounded-full text-gray-600 dark:text-gray-300">
                              {label}: <strong>{value}</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {a.statut === "EN_ATTENTE" && (                    <p className="text-xs text-gray-400 italic">En attente du worker IA.</p>
                  )}
                  {a.statut === "EN_COURS" && (
                    <p className="text-xs text-gray-400 italic">Traitement en cours...</p>
                  )}
                  {a.comptages.length > 0 && (
                    <div className="overflow-x-auto mt-2">
                      <table className="min-w-full text-xs">
                        <thead>
                          <tr className="text-gray-400">
                            <th className="text-left font-medium pr-3 py-1">Période</th>
                            <th className="text-left font-medium pr-3 py-1">Catégorie</th>
                            <th className="text-left font-medium py-1">Nombre</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 dark:divide-gray-700">
                          {a.comptages.map((c) => (
                            <tr key={c.id_comptage} className="text-gray-600 dark:text-gray-300">
                              <td className="pr-3 py-1">{format(new Date(c.periode_debut), "HH:mm")}–{format(new Date(c.periode_fin), "HH:mm")}</td>
                              <td className="pr-3 py-1">{toFrenchClassLabel(String(c.classe))}</td>
                              <td className="py-1">{c.nombre}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
