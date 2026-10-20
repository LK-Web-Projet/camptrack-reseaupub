import { useRef, useState, useCallback } from "react"

const TAILLE_MORCEAU = 16 * 1024 * 1024 // 16 Mio — voir CAMPRACK_ANALYSE_VIDEO.md §6.1 (entre 5 Mio et 5 Gio pour R2/S3)
const CONCURRENCE_MAX = 3 // morceaux envoyés en parallèle

export interface VideoUploadMeta {
  id_campagne: string
  id_arret?: string | null
  id_lieu?: string | null
  nom_fichier?: string
  date_capture?: string | null
}

export type VideoUploadStatus = "idle" | "initializing" | "uploading" | "completing" | "done" | "error" | "cancelled"

interface ApiClient {
  (path: string, init?: RequestInit): Promise<Response>
}

// Upload multipart résumable vers R2, pilotant directement les 5 routes /api/videos/upload/* (pas de
// bibliothèque tierce — voir HISTORIQUE.md : la version installée de @uppy/aws-s3 (v6, client S3mini +
// signRequest) ne correspond plus à l'architecture "le serveur exécute chaque opération S3" documentée
// et déjà testée de bout en bout ; plus simple et plus sûr de piloter nos propres routes directement).
export function useVideoUpload(apiClient: ApiClient) {
  const [status, setStatus] = useState<VideoUploadStatus>("idle")
  const [progress, setProgress] = useState(0) // 0 à 1
  const [error, setError] = useState<string | null>(null)
  const annuleRef = useRef(false)
  const idVideoRef = useRef<string | null>(null)

  const reset = useCallback(() => {
    setStatus("idle")
    setProgress(0)
    setError(null)
    annuleRef.current = false
    idVideoRef.current = null
  }, [])

  const cancel = useCallback(async () => {
    annuleRef.current = true
    if (idVideoRef.current) {
      try {
        await apiClient("/api/videos/upload/abort", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id_video: idVideoRef.current }),
        })
      } catch {
        // best-effort : le bucket a de toute façon une règle de nettoyage des envois incomplets
      }
    }
    setStatus("cancelled")
  }, [apiClient])

  function uploadMorceau(url: string, blob: Blob, onProgress: (fraction: number) => void): Promise<string> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open("PUT", url)
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(e.loaded / e.total)
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          const etag = xhr.getResponseHeader("ETag")
          if (!etag) { reject(new Error("Pas d'ETag dans la réponse — vérifier le CORS du bucket (ExposeHeaders)")); return }
          resolve(etag)
        } else {
          reject(new Error(`Échec de l'envoi du morceau (HTTP ${xhr.status})`))
        }
      }
      xhr.onerror = () => reject(new Error("Erreur réseau pendant l'envoi du morceau"))
      xhr.send(blob)
    })
  }

  const start = useCallback(async (file: File, meta: VideoUploadMeta): Promise<string> => {
    reset()
    annuleRef.current = false
    try {
      setStatus("initializing")
      const initRes = await apiClient("/api/videos/upload/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...meta,
          nom_fichier: meta.nom_fichier || file.name,
          taille_octets: file.size,
          content_type: file.type || "video/mp4",
        }),
      })
      if (!initRes.ok) {
        const body = await initRes.json().catch(() => ({}))
        throw new Error(body.message || "Erreur lors de l'initialisation de l'envoi")
      }
      const { id_video } = await initRes.json()
      idVideoRef.current = id_video

      const nbMorceaux = Math.ceil(file.size / TAILLE_MORCEAU)
      const progressionParMorceau = new Array<number>(nbMorceaux).fill(0)
      const parties: { numero: number; etag: string }[] = []

      setStatus("uploading")

      function majProgression() {
        const total = progressionParMorceau.reduce((a, b) => a + b, 0)
        setProgress(total / nbMorceaux)
      }

      let prochainIndex = 0
      async function worker() {
        while (prochainIndex < nbMorceaux) {
          if (annuleRef.current) return
          const index = prochainIndex++
          const numero = index + 1
          const debut = index * TAILLE_MORCEAU
          const blob = file.slice(debut, Math.min(debut + TAILLE_MORCEAU, file.size))

          const partsRes = await apiClient("/api/videos/upload/parts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id_video, numeros_parties: [numero] }),
          })
          if (!partsRes.ok) throw new Error("Erreur lors de la demande d'URL d'envoi")
          const { parties: urls } = await partsRes.json()
          const url = urls[0]?.url
          if (!url) throw new Error("URL d'envoi manquante")

          const etag = await uploadMorceau(url, blob, (fraction) => {
            progressionParMorceau[index] = fraction
            majProgression()
          })
          progressionParMorceau[index] = 1
          majProgression()
          parties.push({ numero, etag })
        }
      }

      const workers = Array.from({ length: Math.min(CONCURRENCE_MAX, nbMorceaux) }, () => worker())
      await Promise.all(workers)

      if (annuleRef.current) return id_video

      setStatus("completing")
      const completeRes = await apiClient("/api/videos/upload/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_video, parties, taille_octets: file.size }),
      })
      if (!completeRes.ok) {
        const body = await completeRes.json().catch(() => ({}))
        throw new Error(body.message || "Erreur lors de la finalisation de l'envoi")
      }

      setStatus("done")
      setProgress(1)
      return id_video
    } catch (err) {
      if (!annuleRef.current) {
        setStatus("error")
        setError(err instanceof Error ? err.message : "Erreur inconnue")
      }
      throw err
    }
  }, [apiClient, reset])

  return { status, progress, error, start, cancel, reset }
}
