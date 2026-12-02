"use client"

import { useCallback, useEffect, useState } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Video as VideoIcon, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useConfirm } from "@/components/providers/ConfirmProvider"
import { usePollWhileActive } from "@/hooks/usePollWhileActive"
import UploadVideoModal from "./UploadVideoModal"
import VideoCard, { type VideoItem } from "./VideoCard"

export default function VideosPage() {
  const { apiClient } = useAuth()
  const confirmer = useConfirm()
  const [onglet, setOnglet] = useState<"actives" | "archivees">("actives")
  const [videos, setVideos] = useState<VideoItem[]>([])
  const [loading, setLoading] = useState(true)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const fetchVideos = useCallback(async (silencieux = false) => {
    if (!silencieux) setLoading(true)
    try {
      const res = await apiClient(`/api/videos?limit=50&archivee=${onglet === "archivees"}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setVideos(data.videos || [])
    } catch {
      if (!silencieux) toast.error("Impossible de charger les vidéos")
    } finally {
      if (!silencieux) setLoading(false)
    }
  }, [apiClient, onglet])

  useEffect(() => { fetchVideos() }, [fetchVideos])

  // Met à jour la galerie sans recharger la page tant qu'au moins une vidéo est en file/en cours
  // d'analyse — c'est ce qui permet au résultat d'apparaître automatiquement.
  const uneAnalyseActive = videos.some((v) => v.statut_analyse === "EN_ATTENTE" || v.statut_analyse === "EN_COURS")
  usePollWhileActive(uneAnalyseActive, () => fetchVideos(true))

  async function lancerAnalyse(id_video: string) {
    setVideos((prev) => prev.map((v) => (v.id_video === id_video ? { ...v, statut_analyse: "EN_ATTENTE" } : v)))
    setBusyId(id_video)
    try {
      const res = await apiClient(`/api/videos/${id_video}/analyser`, { method: "POST" })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Erreur lors du lancement de l'analyse")
      }
      toast.success("Analyse mise en file d'attente")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur")
      await fetchVideos(true)
    } finally {
      setBusyId(null)
    }
  }

  async function annulerAnalyse(id_video: string) {
    if (!(await confirmer({ titre: "Annuler l'analyse", message: "L'analyse en cours sera annulée. Vous pourrez la relancer plus tard.", libelleConfirmer: "Annuler l'analyse", libelleAnnuler: "Retour" }))) return
    setBusyId(id_video)
    try {
      const res = await apiClient(`/api/videos/${id_video}/analyser`, { method: "DELETE" })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Erreur lors de l'annulation");
      }
      toast.success("Analyse annulée")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur")
    } finally {
      setBusyId(null)
      await fetchVideos(true)
    }
  }

  async function archiverVideo(id_video: string, archiver: boolean) {
    setBusyId(id_video)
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
      setVideos((prev) => prev.filter((v) => v.id_video !== id_video))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur")
    } finally {
      setBusyId(null)
    }
  }

  async function supprimerVideo(id_video: string) {
    if (!(await confirmer({
      titre: "Supprimer la vidéo",
      message: "Cette vidéo et tout son historique d'analyse seront supprimés définitivement. Cette action ne peut pas être annulée.",
      libelleConfirmer: "Supprimer définitivement",
      libelleAnnuler: "Retour",
      danger: true,
    }))) return
    setBusyId(id_video)
    try {
      const res = await apiClient(`/api/videos/${id_video}`, { method: "DELETE" })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Erreur lors de la suppression")
      }
      toast.success("Vidéo supprimée")
      setVideos((prev) => prev.filter((v) => v.id_video !== id_video))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur")
    } finally {
      setBusyId(null)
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

      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setOnglet("actives")}
          className={`text-xs font-medium px-3 py-1.5 rounded-lg border transition ${onglet === "actives" ? "bg-[#d61353] text-white border-[#d61353]" : "bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-600"}`}
        >
          Actives
        </button>
        <button
          onClick={() => setOnglet("archivees")}
          className={`text-xs font-medium px-3 py-1.5 rounded-lg border transition ${onglet === "archivees" ? "bg-[#d61353] text-white border-[#d61353]" : "bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-600"}`}
        >
          Archivées
        </button>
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
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {onglet === "archivees" ? "Aucune vidéo archivée" : "Aucune vidéo pour le moment"}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {videos.map((v) => (
            <VideoCard
              key={v.id_video}
              video={v}
              busy={busyId === v.id_video}
              onAnalyser={lancerAnalyse}
              onAnnuler={annulerAnalyse}
              onArchiver={archiverVideo}
              onSupprimer={supprimerVideo}
            />
          ))}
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
