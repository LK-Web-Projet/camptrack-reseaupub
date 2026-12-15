"use client"

import { useState, useEffect, useCallback } from "react"
import DeletePhotoModal from "./DeletePhotoModal"
import { X, Camera, Trash2, CheckCircle2 } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Button } from "@/components/ui/button"
import PhotoZone from "@/components/shared/PhotoZone"
import { usePhotosFormulaire } from "@/hooks/usePhotosFormulaire"

interface QuickAddPhotoModalProps {
    isOpen: boolean
    onClose: () => void
    prestataireId: string
    onPhotosAdded: () => void
}

interface ExistingPhoto {
    id_photo: string
    url: string
}

export default function QuickAddPhotoModal({ isOpen, onClose, prestataireId, onPhotosAdded }: QuickAddPhotoModalProps) {
    const { apiClient } = useAuth()
    const [submitting, setSubmitting] = useState(false)
    const {
        previews,
        ajouter: ajouterPhotos,
        retirer: retirerPhoto,
        vider: viderPhotos,
        enCompression,
    } = usePhotosFormulaire()
    const photos = previews.map(p => p.file)
    
    // Photos existantes
    const [existingPhotos, setExistingPhotos] = useState<ExistingPhoto[]>([])
    const [loadingExisting, setLoadingExisting] = useState(false)
    
    // Modal suppression
    const [deleteModalOpen, setDeleteModalOpen] = useState(false)
    const [photoToDelete, setPhotoToDelete] = useState<string | null>(null)
    const [deletingPhoto, setDeletingPhoto] = useState(false)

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

    // Nettoyage à la fermeture (la caméra est coupée par PhotoZone)
    useEffect(() => {
        if (!isOpen) viderPhotos()
    }, [isOpen, viderPhotos])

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
            viderPhotos()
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

                        <PhotoZone
                            label="Photos à envoyer"
                            previews={previews}
                            onAdd={ajouterPhotos}
                            onRemove={retirerPhoto}
                            onClear={viderPhotos}
                        />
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