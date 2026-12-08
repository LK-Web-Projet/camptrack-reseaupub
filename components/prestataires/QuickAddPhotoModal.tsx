"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import DeletePhotoModal from "./DeletePhotoModal"
import { X, UploadCloud, Image as ImageIcon, Camera, RotateCcw, Trash2, CheckCircle2 } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Button } from "@/components/ui/button"
import { compresserPhotos } from "@/components/shared/PhotoZone"

interface QuickAddPhotoModalProps {
    isOpen: boolean
    onClose: () => void
    prestataireId: string
    onPhotosAdded: () => void
}

type CaptureMode = 'FILE' | 'CAMERA';

interface ExistingPhoto {
    id_photo: string
    url: string
}

export default function QuickAddPhotoModal({ isOpen, onClose, prestataireId, onPhotosAdded }: QuickAddPhotoModalProps) {
    const { apiClient } = useAuth()
    const [submitting, setSubmitting] = useState(false)
    const [photos, setPhotos] = useState<File[]>([])
    const [previews, setPreviews] = useState<string[]>([])
    
    // Photos existantes
    const [existingPhotos, setExistingPhotos] = useState<ExistingPhoto[]>([])
    const [loadingExisting, setLoadingExisting] = useState(false)
    
    // Modal suppression
    const [deleteModalOpen, setDeleteModalOpen] = useState(false)
    const [photoToDelete, setPhotoToDelete] = useState<string | null>(null)
    const [deletingPhoto, setDeletingPhoto] = useState(false)

    // Photo State
    const [captureMode, setCaptureMode] = useState<CaptureMode>('FILE')
    const [isCameraActive, setIsCameraActive] = useState(false)

    // Camera Refs
    const videoRef = useRef<HTMLVideoElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const streamRef = useRef<MediaStream | null>(null)
    const nativeCameraInputRef = useRef<HTMLInputElement>(null)
    const fileInputRef = useRef<HTMLInputElement>(null)

    // Charger les photos existantes du prestataire
    const loadExistingPhotos = useCallback(async () => {
        if (!prestataireId) return
        setLoadingExisting(true)
        try {
            const res = await apiClient(`/api/prestataires/${prestataireId}/photos`, {
                method: "GET"
            })
            if (!res.ok) throw new Error("Erreur lors du chargement des photos")
            const data = await res.json()
            const list = Array.isArray(data) ? data : (data.photos || [])
            setExistingPhotos(list.map((p: { id_photo?: string; id?: string; url: string }) => ({
                id_photo: p.id_photo || p.id || "",
                url: p.url
            })))
        } catch (err) {
            console.error("Erreur chargement photos existantes:", err)
            toast.error("Impossible de charger les photos existantes")
        } finally {
            setLoadingExisting(false)
        }
    }, [prestataireId, apiClient])

    useEffect(() => {
        if (isOpen && prestataireId) {
            loadExistingPhotos()
        }
    }, [isOpen, prestataireId, loadExistingPhotos])

    const stopCamera = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop())
            streamRef.current = null
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null
        }
        setIsCameraActive(false)
    }, [])

    // Nettoyage à la fermeture ou au démontage
    useEffect(() => {
        if (!isOpen) {
            stopCamera()
            setPhotos([])
            previews.forEach(url => URL.revokeObjectURL(url))
            setPreviews([])
            setCaptureMode('FILE')
        }
        return () => {
            stopCamera()
        }
    }, [isOpen, stopCamera])

    // Cleanup previews on unmount
    useEffect(() => {
        return () => {
            previews.forEach(url => URL.revokeObjectURL(url))
        }
    }, [previews])

    // Relier le flux vidéo à l'élément DOM dès que la caméra est active
    useEffect(() => {
        if (isCameraActive && videoRef.current && streamRef.current) {
            videoRef.current.srcObject = streamRef.current
        }
    }, [isCameraActive])

    // --- Camera Logic ---
    const startCamera = async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            console.warn("Camera API not available, falling back to native input")
            nativeCameraInputRef.current?.click()
            return
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: "environment" } }
            })
            streamRef.current = stream
            setIsCameraActive(true)
        } catch (err) {
            console.error("Camera error or permission denied:", err)
            toast.info("Caméra non accessible, ouverture de l'appareil photo...")
            nativeCameraInputRef.current?.click()
        }
    }

    const capturePhoto = () => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current
            const canvas = canvasRef.current

            if (video.videoWidth === 0 || video.videoHeight === 0) {
                toast.warning("Initialisation de la caméra, réessayez dans un instant...")
                return
            }

            canvas.width = video.videoWidth
            canvas.height = video.videoHeight
            const ctx = canvas.getContext('2d')
            if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
                canvas.toBlob((blob) => {
                    if (blob) {
                        const file = new File([blob], `capture_${Date.now()}.jpg`, { type: "image/jpeg" })
                        handleFileSelection(file)
                        toast.success("Photo capturée !")
                    }
                }, 'image/jpeg', 0.85)
            }
        }
    }

    // --- File Logic ---
    // Photos (galerie ou caméra) compressées avant ajout : 3 à 6 Mo → quelques centaines de Ko, iPhone converti
    const [enCompression, setEnCompression] = useState(false)
    const handleFileSelection = async (file: File) => {
        setEnCompression(true)
        try {
            for (const photo of await compresserPhotos([file])) {
                setPhotos(prev => [...prev, photo])
                setPreviews(prev => [...prev, URL.createObjectURL(photo)])
            }
        } finally {
            setEnCompression(false)
        }
    }

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            const newFiles = Array.from(e.target.files)
            newFiles.forEach(handleFileSelection)
            e.target.value = "" // Réinitialiser pour pouvoir re-sélectionner le même fichier si besoin
        }
    }

    const handleRemovePhoto = (index: number) => {
        setPhotos(prev => prev.filter((_, i) => i !== index))
        setPreviews(prev => {
            URL.revokeObjectURL(prev[index])
            return prev.filter((_, i) => i !== index)
        })
    }

    const resetNewPhotos = () => {
        setPhotos([])
        previews.forEach(url => URL.revokeObjectURL(url))
        setPreviews([])
        stopCamera()
    }

    // --- Suppression d'une photo existante ---
    const openDeleteModal = (photoId: string) => {
        setPhotoToDelete(photoId)
        setDeleteModalOpen(true)
    }

    const closeDeleteModal = () => {
        setDeleteModalOpen(false)
        setPhotoToDelete(null)
    }

    const confirmDeletePhoto = async () => {
        if (!prestataireId || !photoToDelete) return
        setDeletingPhoto(true)
        try {
            const res = await apiClient(`/api/prestataires/${prestataireId}/photos/${photoToDelete}`, {
                method: "DELETE"
            })
            if (!res.ok) throw new Error("Erreur suppression photo")
            toast.success("Photo supprimée avec succès")
            setExistingPhotos(prev => prev.filter(p => p.id_photo !== photoToDelete))
            onPhotosAdded()
        } catch (err) {
            console.error(err)
            toast.error("Erreur lors de la suppression de la photo")
        } finally {
            setDeletingPhoto(false)
            closeDeleteModal()
        }
    }

    // --- Envoi des nouvelles photos ---
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (photos.length === 0) {
            toast.info("Veuillez sélectionner au moins une photo.")
            return
        }

        setSubmitting(true)
        try {
            // 1. Upload photos first
            const uploadedUrls: string[] = []

            for (const photoFile of photos) {
                const formData = new FormData()
                formData.append("file", photoFile)

                const uploadRes = await apiClient("/api/prestataires/upload", {
                    method: "POST",
                    body: formData,
                })

                if (!uploadRes.ok) {
                    const errData = await uploadRes.json().catch(() => ({}))
                    throw new Error(errData.message || `Erreur upload photo: ${photoFile.name}`)
                }

                const uploadJson = await uploadRes.json()
                uploadedUrls.push(uploadJson.url)
            }

            // 2. Associer les photos au prestataire
            const res = await apiClient(`/api/prestataires/${prestataireId}/photos`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ photos: uploadedUrls })
            })

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}))
                throw new Error(errData.message || "Erreur lors de l'enregistrement des photos")
            }

            toast.success("Photos ajoutées avec succès !")
            onPhotosAdded()
            resetNewPhotos()
            onClose()

        } catch (err: unknown) {
            console.error(err)
            const msg = err instanceof Error ? err.message : "Une erreur est survenue lors de l'ajout des photos"
            toast.error(msg)
        } finally {
            setSubmitting(false)
        }
    }

    if (!isOpen) return null

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
            <div className="relative z-10 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-[95%] max-w-xl max-h-[90vh] flex flex-col p-6 border border-gray-200 dark:border-gray-800 overflow-hidden max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
                {/* Header */}
                <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-pink-50 dark:bg-pink-900/20 text-[#d61353] flex items-center justify-center">
                            <Camera className="w-4 h-4" />
                        </div>
                        <h3 className="text-base font-bold text-gray-900 dark:text-white">Photos du prestataire</h3>
                    </div>
                    <button 
                        onClick={onClose} 
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition p-1 rounded-lg max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center"
                        type="button"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto py-4 space-y-5 pr-1">
                    {/* Section Photos existantes */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                Photos enregistrées ({existingPhotos.length})
                            </h4>
                            {loadingExisting && (
                                <span className="text-xs text-gray-400 animate-pulse">Chargement...</span>
                            )}
                        </div>

                        {loadingExisting ? (
                            <div className="grid grid-cols-4 gap-2">
                                {[1, 2, 3, 4].map(n => (
                                    <div key={n} className="aspect-square rounded-xl bg-gray-100 dark:bg-gray-800 animate-pulse" />
                                ))}
                            </div>
                        ) : existingPhotos.length === 0 ? (
                            <div className="p-4 rounded-xl border border-dashed border-gray-200 dark:border-gray-800 text-center text-xs text-gray-400">
                                Aucune photo enregistrée pour ce prestataire.
                            </div>
                        ) : (
                            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-44 overflow-y-auto p-1">
                                {existingPhotos.map(photo => (
                                    <div key={photo.id_photo} className="group relative aspect-square rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 shadow-sm">
                                        <img src={photo.url} alt="Photo prestataire" className="w-full h-full object-cover" />
                                        <button
                                            type="button"
                                            title="Supprimer la photo"
                                            onClick={() => openDeleteModal(photo.id_photo)}
                                            className="absolute top-1.5 right-1.5 p-1 bg-red-600 text-white rounded-lg opacity-90 hover:opacity-100 shadow transition hover:scale-105"
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Section Ajout de nouvelles photos */}
                    <div className="border-t border-gray-100 dark:border-gray-800 pt-4">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">
                            Ajouter de nouvelles photos
                        </h4>

                        {/* Onglets Importer / Caméra */}
                        <div className="flex gap-2 mb-3">
                            <button
                                type="button"
                                onClick={() => {
                                    stopCamera()
                                    setCaptureMode('FILE')
                                }}
                                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                                    captureMode === 'FILE' 
                                        ? 'bg-[#d61353] text-white shadow-sm shadow-[#d61353]/30' 
                                        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                                }`}
                            >
                                <UploadCloud size={15} />
                                Importer des photos
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setCaptureMode('CAMERA')
                                    startCamera()
                                }}
                                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                                    captureMode === 'CAMERA' 
                                        ? 'bg-[#d61353] text-white shadow-sm shadow-[#d61353]/30' 
                                        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                                }`}
                            >
                                <Camera size={15} />
                                Prendre une photo (Caméra)
                            </button>
                        </div>

                        {enCompression && <p className="text-center text-xs text-gray-500 animate-pulse">Compression…</p>}

                        {/* Inputs fichiers cachés */}
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            onChange={handleFileChange}
                        />
                        <input
                            ref={nativeCameraInputRef}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={handleFileChange}
                        />

                        {/* Mode Import de fichier */}
                        {captureMode === 'FILE' && (
                            <div className="border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-xl bg-gray-50/50 dark:bg-gray-800/30 p-4 text-center">
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="inline-flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm rounded-xl hover:bg-gray-50 dark:hover:bg-gray-750 text-xs font-medium text-gray-700 dark:text-gray-200 transition mb-3"
                                >
                                    <UploadCloud size={15} className="text-[#d61353]" />
                                    Parcourir vos images
                                </button>
                                <p className="text-[11px] text-gray-400">JPEG, PNG, WebP ou HEIC acceptés</p>
                            </div>
                        )}

                        {/* Mode Caméra */}
                        {captureMode === 'CAMERA' && (
                            <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden bg-black relative aspect-[4/3] flex flex-col justify-center items-center">
                                {isCameraActive ? (
                                    <>
                                        <video 
                                            ref={videoRef} 
                                            autoPlay 
                                            playsInline 
                                            muted 
                                            className="w-full h-full object-cover" 
                                        />
                                        <canvas ref={canvasRef} className="hidden" />
                                        <div className="absolute bottom-3 left-0 right-0 flex justify-center items-center gap-4 z-10">
                                            <button 
                                                type="button" 
                                                onClick={stopCamera} 
                                                className="p-2.5 bg-black/60 backdrop-blur-md rounded-full text-white hover:bg-black/80 transition"
                                                title="Arrêter la caméra"
                                            >
                                                <X size={18} />
                                            </button>
                                            <button 
                                                type="button" 
                                                onClick={capturePhoto} 
                                                className="p-4 bg-white rounded-full text-[#d61353] shadow-lg hover:scale-105 active:scale-95 transition"
                                                title="Capturer"
                                            >
                                                <Camera size={24} />
                                            </button>
                                        </div>
                                    </>
                                ) : (
                                    <div className="p-6 text-center text-gray-300">
                                        <Camera className="w-10 h-10 mx-auto mb-2 text-gray-500" />
                                        <p className="text-xs mb-3 text-gray-400">Caméra inactive</p>
                                        <button
                                            type="button"
                                            onClick={startCamera}
                                            className="px-4 py-2 bg-white text-gray-900 rounded-xl text-xs font-semibold hover:bg-gray-100 transition shadow"
                                        >
                                            Démarrer la caméra
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Aperçu des photos sélectionnées / capturées */}
                        {previews.length > 0 && (
                            <div className="mt-4">
                                <div className="flex items-center justify-between mb-2">
                                    <p className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                        À envoyer ({previews.length})
                                    </p>
                                    <button
                                        type="button"
                                        onClick={resetNewPhotos}
                                        className="text-xs text-gray-400 hover:text-red-500 flex items-center gap-1 transition"
                                    >
                                        <RotateCcw size={12} /> Tout effacer
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-1">
                                    {previews.map((url, index) => (
                                        <div key={index} className="relative w-20 h-20 rounded-xl overflow-hidden border border-emerald-300 dark:border-emerald-700 shadow-sm">
                                            <img src={url} alt={`Aperçu ${index}`} className="w-full h-full object-cover" />
                                            <button
                                                type="button"
                                                onClick={() => handleRemovePhoto(index)}
                                                className="absolute top-1 right-1 p-0.5 bg-black/60 text-white rounded-full hover:bg-black/90 transition"
                                            >
                                                <X size={12} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between">
                    <div className="text-xs text-gray-500">
                        {photos.length > 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                                <CheckCircle2 size={13} /> {photos.length} photo(s) prête(s)
                            </span>
                        ) : (
                            <span>Aucune nouvelle photo sélectionnée</span>
                        )}
                    </div>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-semibold transition max-sm:h-11 max-sm:flex-1"
                        >
                            Fermer
                        </button>
                        <Button
                            type="button"
                            onClick={handleSubmit}
                            loading={submitting}
                            disabled={photos.length === 0 || enCompression}
                            className="px-4 py-2 rounded-xl bg-[#d61353] hover:bg-[#b01044] text-white text-xs font-semibold shadow-sm transition max-sm:h-11 max-sm:flex-1"
                        >
                            Enregistrer les photos
                        </Button>
                    </div>
                </div>

                {/* Modal de suppression d'une photo existante */}
                <DeletePhotoModal
                    isOpen={deleteModalOpen}
                    onClose={closeDeleteModal}
                    onConfirm={confirmDeletePhoto}
                    loading={deletingPhoto}
                    title="Supprimer la photo"
                    message="Voulez-vous vraiment supprimer cette photo du prestataire ? Cette action est irréversible."
                />
            </div>
        </div>
    )
}