"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import Link from "next/link"
import { Video as VideoIcon, Plus, Megaphone, MapPin, Sparkles, BarChart3 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import UploadVideoModal from "./UploadVideoModal"

type StatutAnalyse = "EN_ATTENTE" | "EN_COURS" | "TERMINEE" | "ECHEC"

interface VideoItem {
  id_video: string
  nom_fichier: string | null
  contexte: "ARRET" | "JOURNEE" | "ITINERAIRE"
  statut_analyse: StatutAnalyse
  date_capture: string | null
  created_at: string
  url_lecture: string | null
  campagne: { id_campagne: string; nom_campagne: string } | null
  lieu: { id_lieu: string; nom: string; ville: string } | null
  arret: { id_arret: string; lieu_nom: string } | null
}

const STATUT_BADGE: Record<StatutAnalyse, { label: string; variant: "secondary" | "warning" | "success" | "destructive" }> = {
  EN_ATTENTE: { label: "Non analysée", variant: "secondary" },
  EN_COURS: { label: "Analyse en cours", variant: "warning" },
  TERMINEE: { label: "Analysée", variant: "success" },
  ECHEC: { label: "Échec de l'analyse", variant: "destructive" },
}

export default function VideosPage() {
  const { apiClient } = useAuth()
  const [videos, setVideos] = useState<VideoItem[]>([])
  const [loading, setLoading] = useState(true)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [lancementAnalyse, setLancementAnalyse] = useState<string | null>(null)

  const fetchVideos = async () => {
    setLoading(true)
    try {
      const res = await apiClient("/api/videos?limit=50")
      if (!res.ok) throw new Error()
      const data = await res.json()
      setVideos(data.videos || [])
    } catch {
      toast.error("Impossible de charger les vidéos")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchVideos() }, [apiClient])

  async function lancerAnalyse(id_video: string) {
    setLancementAnalyse(id_video)
    try {
      const res = await apiClient(`/api/videos/${id_video}/analyser`, { method: "POST" })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Erreur lors du lancement de l'analyse")
      }
      toast.success("Analyse mise en file d'attente")
      fetchVideos()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur")
    } finally {
      setLancementAnalyse(null)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <VideoIcon className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Vidéos</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">{videos.length} vidéo{videos.length > 1 ? "s" : ""}</p>
          </div>
        </div>
        <Button onClick={() => setUploadOpen(true)} className="bg-[#d61353] hover:bg-[#b01044] gap-2">
          <Plus className="w-4 h-4" /> Téléverser une vidéo
        </Button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
          <p className="text-sm text-gray-400">Chargement des vidéos...</p>
        </div>
      ) : videos.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700">
          <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
            <VideoIcon className="w-7 h-7 text-gray-300 dark:text-gray-500" />
          </div>
          <p className="text-sm text-gray-500 dark:text-gray-400">Aucune vidéo pour le moment</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {videos.map((v) => {
            const badge = STATUT_BADGE[v.statut_analyse]
            return (
              <div key={v.id_video} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col">
                <div className="aspect-video bg-gray-900 flex items-center justify-center">
                  {v.url_lecture ? (
                    <video src={v.url_lecture} className="w-full h-full object-cover" controls preload="metadata" />
                  ) : (
                    <VideoIcon className="w-8 h-8 text-gray-600" />
                  )}
                </div>
                <div className="p-3 flex-1 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-gray-900 dark:text-white truncate" title={v.nom_fichier ?? undefined}>
                      {v.nom_fichier || "Vidéo sans nom"}
                    </p>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </div>
                  <div className="flex flex-col gap-1 text-xs text-gray-500 dark:text-gray-400">
                    {v.campagne && (
                      <span className="flex items-center gap-1 truncate"><Megaphone className="w-3 h-3 shrink-0" /> {v.campagne.nom_campagne}</span>
                    )}
                    {(v.arret || v.lieu) && (
                      <span className="flex items-center gap-1 truncate"><MapPin className="w-3 h-3 shrink-0" /> {v.arret?.lieu_nom || `${v.lieu?.nom} (${v.lieu?.ville})`}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-auto pt-2">
                    <Button
                      size="sm" variant="outline" className="flex-1 gap-1.5"
                      disabled={lancementAnalyse === v.id_video}
                      onClick={() => lancerAnalyse(v.id_video)}
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Analyser
                    </Button>
                    <Link href={`/dashboard/videos/${v.id_video}`} className="flex-1">
                      <Button size="sm" variant="outline" className="w-full gap-1.5">
                        <BarChart3 className="w-3.5 h-3.5" /> Résultat
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {uploadOpen && (
        <UploadVideoModal
          isOpen={uploadOpen}
          onClose={() => setUploadOpen(false)}
          onUploaded={() => { setUploadOpen(false); fetchVideos() }}
        />
      )}
    </div>
  )
}
