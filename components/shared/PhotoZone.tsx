"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { Camera, Check, Upload, X, ImageIcon } from "lucide-react"
import { toast } from "react-toastify"
import { useTelephone } from "@/hooks/useTelephone"

export interface PhotoPreview { file: File; preview: string }

const LABEL_CLASS =
  "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5"

// Photos iPhone au format HEIC/HEIF : illisibles par Chrome/Edge/Firefox (seul Safari les décode),
// et souvent sans type MIME sous Windows (file.type === "") — on se fie donc aussi à l'extension.
export function estHeic(file: File): boolean {
  return /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)
}

// Convertit un HEIC en JPEG. heic2any est chargé à la demande pour ne pas alourdir le bundle
// des pages qui n'en ont jamais besoin.
async function convertirHeicEnJpeg(file: File): Promise<File> {
  const { default: heic2any } = await import('heic2any')
  const resultat = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.85 })
  const blob = Array.isArray(resultat) ? resultat[0] : resultat
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
}

// Compression client-side des images pour réduire la taille transférée (utile sur mobile).
// Une photo de téléphone (3 à 6 Mo) tombe à quelques centaines de Ko ; le nginx du VPS refuse au-delà de 1 Mo.
// Lève une erreur si un HEIC ne peut pas être converti — envoyer l'original échouerait plus loin.
export async function compressImage(file: File, maxDim = 1200, quality = 0.6): Promise<File> {
  if (estHeic(file)) {
    try {
      file = await convertirHeicEnJpeg(file)
    } catch (e) {
      console.error('Conversion HEIC échouée:', e)
      throw new Error(`Impossible de convertir la photo iPhone "${file.name}" (format HEIC). Réglez l'iPhone sur Réglages → Appareil photo → Formats → « Le plus compatible », ou envoyez la photo en JPEG.`)
    }
  }

  try {
    if (!file.type.startsWith('image/')) return file;

    // Si déjà petit (< 500KB), garder l'original
    if (file.size < 500 * 1024) return file;

    const img = document.createElement('img')
    const url = URL.createObjectURL(file)
    img.src = url

    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej();
      setTimeout(() => rej(new Error('Image load timeout')), 5000);
    })

    const { width, height } = img
    URL.revokeObjectURL(url)

    // Même taille sur mobile et ordinateur : ces photos finissent dans les rapports clients,
    // un plafond plus bas (800 px auparavant sur mobile) les rendait floues.
    const max = Math.max(width, height)

    // Déjà à la bonne taille et assez légère : on garde l'original. Sinon (ex. capture PNG lourde),
    // on réencode en JPEG même sans réduire.
    if (max <= maxDim && file.size < 900 * 1024) return file

    const scale = Math.min(1, maxDim / max)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)

    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

    const blob: Blob | null = await new Promise(resolve =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    )
    if (!blob) return file

    const compressed = new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })

    return compressed
  } catch (e) {
    console.warn('Compression failed, using original:', e)
    return file
  }
}

/** Réglages de compression : photos (prestataires, incidents, terrain…) et images de couverture. */
export const COMPRESSION_PHOTO = { maxDim: 1600, quality: 0.7 } as const
export const COMPRESSION_COUVERTURE = { maxDim: 1920, quality: 0.8 } as const

/**
 * Compresse une liste de photos. Une photo iPhone (HEIC) impossible à convertir est signalée
 * par un message et écartée ; les autres sont gardées.
 */
export async function compresserPhotos(
  files: File[],
  { maxDim, quality }: { maxDim: number; quality: number } = COMPRESSION_PHOTO,
): Promise<File[]> {
  const resultat: File[] = []
  for (const f of files) {
    try {
      resultat.push(await compressImage(f, maxDim, quality))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : `Photo illisible : ${f.name}`)
    }
  }
  return resultat
}

// ── Zone photo réutilisable (caméra + galerie + aperçus) ─────────────────────
// Sur téléphone, la caméra démarre seule dès que la zone est à l'écran (plus de choix « Caméra ou
// Galerie ») ; la galerie reste en lien discret. Elle s'éteint quand on quitte la zone, et ne redémarre
// pas si la personne l'a fermée elle-même. Sur ordinateur, les deux boutons restent.

/** Une seule caméra à la fois sur la page (formulaires avec plusieurs zones) : celle qui est ouverte. */
let cameraOuverte: { zone: object; arreter: () => void } | null = null
/** Zones prêtes à démarrer leur caméra dès qu'une autre la libère. */
const zonesAuto = new Set<() => void>()

export interface PhotoZoneProps {
  /** Démarrage automatique de la caméra sur téléphone (true par défaut). */
  cameraAuto?: boolean
  label: string
  required?: boolean
  multiple?: boolean
  previews: PhotoPreview[]
  onAdd: (files: File[]) => void | Promise<void>
  onRemove: (index: number) => void
  onClear: () => void
  hint?: string
}

export default function PhotoZone({ label, required, multiple = true, previews, onAdd, onRemove, onClear, hint, cameraAuto = true }: PhotoZoneProps) {
  const telephone     = useTelephone()
  const zoneRef       = useRef<HTMLDivElement>(null)
  const visibleRef    = useRef(false)
  const fermeeRef     = useRef(false) // fermée par la personne, ou refusée par le téléphone
  const demandeRef    = useRef(0)     // une ouverture annulée entre-temps ne doit pas laisser la caméra allumée
  const videoRef      = useRef<HTMLVideoElement>(null)
  const canvasRef     = useRef<HTMLCanvasElement>(null)
  const streamRef     = useRef<MediaStream | null>(null)
  const fileInputRef  = useRef<HTMLInputElement>(null)
  const cameraFallRef = useRef<HTMLInputElement>(null)
  const [isCameraActive, setIsCameraActive] = useState(false)
  // Nombre d'ajouts en cours (compression / conversion HEIC) : affiche « Compression… »
  const [ajoutsEnCours, setAjoutsEnCours] = useState(0)

  // onAdd compresse/convertit les photos et peut échouer (ex. HEIC non convertible) — sans ce
  // catch l'erreur serait avalée et la photo ne s'afficherait simplement jamais.
  const lancerAjout = (files: File[]) => {
    setAjoutsEnCours(n => n + 1)
    Promise.resolve(onAdd(files))
      .catch((err) => {
        console.error("[PhotoZone] Ajout de photo échoué", err)
        toast.error(err instanceof Error ? err.message : "Impossible d'ajouter cette photo")
      })
      .finally(() => setAjoutsEnCours(n => n - 1))
  }

  useEffect(() => {
    if (isCameraActive && streamRef.current && videoRef.current) {
      videoRef.current.srcObject = streamRef.current
      videoRef.current.play().catch(() => {})
    }
  }, [isCameraActive])

  const stopCamera = useCallback(() => {
    demandeRef.current++
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
    setIsCameraActive(false)
    if (cameraOuverte?.zone === streamRef) cameraOuverte = null
  }, [])

  useEffect(() => stopCamera, [stopCamera])

  // Démarrage automatique : pas de repli sur l'appareil photo du téléphone, qui ne s'ouvre qu'au toucher
  // (la zone garde alors son bouton).
  const startCamera = async (auto = false) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      if (!auto) cameraFallRef.current?.click()
      return
    }
    cameraOuverte?.arreter()
    cameraOuverte = { zone: streamRef, arreter: stopCamera }
    const demande = ++demandeRef.current
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        // Sans taille demandée, beaucoup de téléphones donnent 640 × 480 : trop flou pour les rapports
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } },
      })
      if (demande !== demandeRef.current) { stream.getTracks().forEach(t => t.stop()); return }
      streamRef.current = stream
      setIsCameraActive(true)
    } catch {
      if (demande !== demandeRef.current) return
      stopCamera()
      if (auto) fermeeRef.current = true
      else cameraFallRef.current?.click()
    }
  }

  const fermerCamera = () => { fermeeRef.current = true; stopCamera() }
  const ouvrirGalerie = () => { stopCamera(); fileInputRef.current?.click() }

  const sansPhoto = previews.length === 0
  const demarrerSiPossible = () => {
    if (!telephone || !cameraAuto || !visibleRef.current || fermeeRef.current) return
    if (!sansPhoto || ajoutsEnCours > 0 || cameraOuverte) return
    void startCamera(true)
  }
  const demarrerRef = useRef(demarrerSiPossible)
  useEffect(() => { demarrerRef.current = demarrerSiPossible })

  // Zone à l'écran → caméra ; zone quittée → caméra éteinte, et une autre zone visible peut démarrer
  useEffect(() => {
    const zone = zoneRef.current
    if (!telephone || !cameraAuto || !zone || typeof IntersectionObserver === "undefined") return
    const tenter = () => demarrerRef.current()
    zonesAuto.add(tenter)
    const observateur = new IntersectionObserver((entrees) => {
      const entree = entrees[entrees.length - 1]
      visibleRef.current = entree.isIntersecting && entree.intersectionRatio >= 0.6
      if (visibleRef.current) tenter()
      else if (!entree.isIntersecting && cameraOuverte?.zone === streamRef) {
        stopCamera()
        zonesAuto.forEach(t => t())
      }
    }, { threshold: [0, 0.6] })
    observateur.observe(zone)
    return () => { observateur.disconnect(); zonesAuto.delete(tenter) }
  }, [telephone, cameraAuto, stopCamera])

  // Photo retirée pour la refaire : la caméra revient d'elle-même
  useEffect(() => { if (sansPhoto) demarrerRef.current() }, [sansPhoto])

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return
    if (videoRef.current.videoWidth === 0) return // caméra pas encore prête
    const video  = videoRef.current
    const canvas = canvasRef.current
    canvas.width  = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(blob => {
      if (!blob) return
      const file = new File([blob], `capture-${Date.now()}.jpg`, { type: "image/jpeg" })
      lancerAjout([file])
      if (!multiple) stopCamera()
    }, "image/jpeg", 0.85)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (files.length) lancerAjout(multiple ? files : [files[0]])
    e.target.value = ""
  }

  const handleClearAll = () => { stopCamera(); onClear() }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <label className={LABEL_CLASS}>
          {label} {required && <span className="text-[#d61353]">*</span>}
          {previews.length > 0 && (
            <span className="ml-2 text-xs bg-[#d61353]/10 text-[#d61353] px-2 py-0.5 rounded-full font-semibold normal-case tracking-normal">
              {previews.length} photo{previews.length > 1 ? "s" : ""}
            </span>
          )}
          {ajoutsEnCours > 0 && (
            <span className="ml-2 text-xs text-gray-500 font-medium normal-case tracking-normal animate-pulse">Compression…</span>
          )}
        </label>
        {previews.length > 0 && !isCameraActive && (
          <button type="button" onClick={handleClearAll}
            className="text-xs text-red-500 hover:text-red-700 font-medium transition">
            Effacer
          </button>
        )}
      </div>
      {hint && <p className="text-xs text-gray-400 -mt-1">{hint}</p>}

      <div ref={zoneRef} className="border-2 border-dashed border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-700/30 overflow-hidden flex flex-col relative min-h-[220px]">

        {/* État initial */}
        {!previews.length && !isCameraActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <ImageIcon className="w-10 h-10 text-gray-300 dark:text-gray-500 mb-3" />
            <p className="text-sm text-gray-400 dark:text-gray-500 mb-4">{label}</p>
            {/* Téléphone : bouton visible seulement si la caméra n'a pas pu démarrer seule ou a été fermée */}
            <div className="flex gap-3 flex-wrap justify-center">
              <button type="button" onClick={() => startCamera()}
                className="flex items-center gap-2 px-4 py-2.5 pointer-coarse:min-h-12 bg-[#d61353] text-white rounded-lg hover:bg-[#b01044] text-sm font-medium transition shadow-sm">
                <Camera size={15} /> {telephone ? "Ouvrir la caméra" : "Caméra"}
              </button>
              {!telephone && (
                <button type="button" onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 text-sm font-medium transition shadow-sm">
                  <Upload size={15} /> Galerie
                </button>
              )}
            </div>
          </div>
        )}

        {/* Vue caméra */}
        <div className={`relative bg-black flex flex-col ${isCameraActive ? "flex-1" : "hidden"}`}>
          <video ref={videoRef} autoPlay playsInline muted
            className="w-full h-full object-cover flex-1 max-h-[60dvh]" style={{ minHeight: "180px" }} />
          <canvas ref={canvasRef} className="hidden" />
          {previews.length > 0 && (
            <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-sm text-white text-xs px-2.5 py-1 rounded-full">
              {previews.length} photo{previews.length > 1 ? "s" : ""}
            </div>
          )}
          <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/70 to-transparent flex justify-center items-center gap-6">
            <button type="button" onClick={fermerCamera} aria-label="Fermer la caméra"
              className="p-2.5 bg-white/20 backdrop-blur-md rounded-full text-white hover:bg-white/30 transition">
              <X size={18} />
            </button>
            <button type="button" onClick={capturePhoto} aria-label="Prendre la photo"
              className="w-14 h-14 bg-white rounded-full shadow-xl hover:scale-105 transition flex items-center justify-center border-4 border-gray-200">
              <div className="w-9 h-9 bg-white rounded-full border-2 border-gray-300" />
            </button>
            {sansPhoto ? <div className="w-10 h-10" /> : (
              <button type="button" onClick={stopCamera} aria-label="Terminer et voir les photos"
                className="p-2.5 bg-green-600 rounded-full text-white hover:bg-green-700 transition">
                <Check size={18} />
              </button>
            )}
          </div>
        </div>

        {/* Grille aperçus */}
        {previews.length > 0 && !isCameraActive && (
          <div className="flex-1 p-3 overflow-y-auto">
            <div className={`grid gap-2 ${multiple ? "grid-cols-3" : "grid-cols-1"}`}>
              {previews.map((p, i) => (
                <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-gray-100 dark:border-gray-600 bg-gray-100 dark:bg-gray-700 group">
                  <img src={p.preview} alt="" className="w-full h-full object-cover" />
                  <button type="button" onClick={() => onRemove(i)}
                    className="absolute top-1 right-1 p-1 pointer-coarse:p-2 bg-red-500 text-white rounded-full shadow-md opacity-0 group-hover:opacity-100 sm:opacity-100 pointer-coarse:opacity-100 transition-opacity">
                    <X size={12} />
                  </button>
                  {multiple && (
                    <span className="absolute bottom-1 left-1 bg-black/50 text-white text-[10px] px-1.5 py-0.5 rounded">
                      #{i + 1}
                    </span>
                  )}
                </div>
              ))}
              {/* Ajouter d'autres (multi seulement) */}
              {multiple && (
                <button type="button" onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg aspect-square hover:bg-gray-50 dark:hover:bg-gray-600 hover:border-[#d61353]/50 transition group">
                  <Upload size={16} className="text-gray-400 group-hover:text-[#d61353] mb-1 transition" />
                  <span className="text-[10px] text-gray-400 group-hover:text-[#d61353]">Galerie</span>
                </button>
              )}
            </div>
            {multiple && (
              <button type="button" onClick={() => startCamera()}
                className="mt-3 w-full flex items-center justify-center gap-2 py-2 bg-gray-100 dark:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-500 text-sm font-medium transition">
                <Camera size={14} /> Prendre une autre photo
              </button>
            )}
          </div>
        )}
      </div>

      {telephone && (sansPhoto || isCameraActive) && (
        <button type="button" onClick={ouvrirGalerie}
          className="self-center min-h-11 px-3 text-xs text-gray-500 dark:text-gray-400 underline">
          Choisir plutôt dans la galerie
        </button>
      )}

      <input ref={fileInputRef} type="file" accept="image/*" multiple={multiple} className="sr-only" onChange={handleFileChange} />
      <input ref={cameraFallRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={handleFileChange} />
    </div>
  )
}
