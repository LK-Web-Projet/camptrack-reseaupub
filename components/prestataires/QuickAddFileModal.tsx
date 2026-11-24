"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { X, UploadCloud, FileText, File as FileIcon, Trash2, ExternalLink, CheckCircle2 } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { ouvrirFichierSigne } from "@/components/shared/ouvrirFichierSigne"
import { toast } from "react-toastify"
import { Button } from "@/components/ui/button"
import DeletePhotoModal from "./DeletePhotoModal"

interface QuickAddFileModalProps {
    isOpen: boolean
    onClose: () => void
    prestataireId: string
    onFilesAdded: () => void
}

interface ExistingFile {
    id_fichier: string
    url: string
    nom: string
    type?: string | null
    created_at?: string
}

export default function QuickAddFileModal({ isOpen, onClose, prestataireId, onFilesAdded }: QuickAddFileModalProps) {
    const { apiClient } = useAuth()
    const [submitting, setSubmitting] = useState(false)
    const [files, setFiles] = useState<File[]>([])
    const fileInputRef = useRef<HTMLInputElement>(null)

    // Fichiers existants
    const [existingFiles, setExistingFiles] = useState<ExistingFile[]>([])
    const [loadingExisting, setLoadingExisting] = useState(false)

    // Modal de suppression
    const [deleteModalOpen, setDeleteModalOpen] = useState(false)
    const [fileToDelete, setFileToDelete] = useState<string | null>(null)
    const [deletingFile, setDeletingFile] = useState(false)

    // Charger les fichiers déjà existants
    const loadExistingFiles = useCallback(async () => {
        if (!prestataireId) return
        setLoadingExisting(true)
        try {
            const res = await apiClient(`/api/prestataires/${prestataireId}/files`, {
                method: "GET"
            })
            if (!res.ok) throw new Error("Erreur chargement documents existants")
            const data = await res.json()
            const list = Array.isArray(data) ? data : (data.files || [])
            setExistingFiles(list.map((f: { id_fichier?: string; id?: string; url: string; nom?: string; type?: string | null; created_at?: string }) => ({
                id_fichier: f.id_fichier || f.id || "",
                url: f.url,
                nom: f.nom || "Document",
                type: f.type || null,
                created_at: f.created_at
            })))
        } catch (err) {
            console.error("Erreur chargement fichiers:", err)
            toast.error("Impossible de charger les documents existants")
        } finally {
            setLoadingExisting(false)
        }
    }, [prestataireId, apiClient])

    useEffect(() => {
        if (isOpen && prestataireId) {
            loadExistingFiles()
        }
    }, [isOpen, prestataireId, loadExistingFiles])

    // Nettoyage lors de la fermeture
    useEffect(() => {
        if (!isOpen) {
            setFiles([])
        }
    }, [isOpen])

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            const newFiles = Array.from(e.target.files)
            setFiles(prev => [...prev, ...newFiles])
            e.target.value = "" // réinitialiser
        }
    }

    const handleRemoveFile = (index: number) => {
        setFiles(prev => prev.filter((_, i) => i !== index))
    }

    // Suppression d'un document existant
    const openDeleteModal = (fileId: string) => {
        setFileToDelete(fileId)
        setDeleteModalOpen(true)
    }

    const closeDeleteModal = () => {
        setDeleteModalOpen(false)
        setFileToDelete(null)
    }

    const confirmDeleteFile = async () => {
        if (!prestataireId || !fileToDelete) return
        setDeletingFile(true)
        try {
            const res = await apiClient(`/api/prestataires/${prestataireId}/files/${fileToDelete}`, {
                method: "DELETE"
            })
            if (!res.ok) throw new Error("Erreur lors de la suppression")
            toast.success("Document supprimé avec succès")
            setExistingFiles(prev => prev.filter(f => f.id_fichier !== fileToDelete))
            onFilesAdded()
        } catch (err) {
            console.error(err)
            toast.error("Erreur lors de la suppression du document")
        } finally {
            setDeletingFile(false)
            closeDeleteModal()
        }
    }

    // Soumission des nouveaux fichiers
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (files.length === 0) {
            toast.info("Veuillez sélectionner au moins un document.")
            return
        }

        setSubmitting(true)
        try {
            // 1. Upload files first
            const uploadedFilesData: { url: string, nom: string, type: string }[] = []

            for (const file of files) {
                const formData = new FormData()
                formData.append("file", file)

                const uploadRes = await apiClient("/api/prestataires/upload", {
                    method: "POST",
                    body: formData,
                })

                if (!uploadRes.ok) {
                    const errData = await uploadRes.json().catch(() => ({}))
                    throw new Error(errData.message || `Erreur upload fichier: ${file.name}`)
                }

                const uploadJson = await uploadRes.json()
                uploadedFilesData.push({
                    url: uploadJson.url,
                    nom: file.name,
                    type: file.type || ""
                })
            }

            // 2. Associer les fichiers au prestataire
            const res = await apiClient(`/api/prestataires/${prestataireId}/files`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ files: uploadedFilesData })
            })

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}))
                throw new Error(errData.message || "Erreur lors de l'enregistrement des documents")
            }

            toast.success("Documents ajoutés avec succès !")
            onFilesAdded()
            setFiles([])
            onClose()

        } catch (err: unknown) {
            console.error(err)
            const msg = err instanceof Error ? err.message : "Une erreur est survenue"
            toast.error(msg)
        } finally {
            setSubmitting(false)
        }
    }

    if (!isOpen) return null

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
            <div className="relative z-10 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-[95%] max-w-xl max-h-[90vh] flex flex-col p-6 border border-gray-200 dark:border-gray-800 overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                            <FileText className="w-4 h-4" />
                        </div>
                        <h3 className="text-base font-bold text-gray-900 dark:text-white">Documents du prestataire</h3>
                    </div>
                    <button 
                        onClick={onClose} 
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition p-1 rounded-lg"
                        type="button"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto py-4 space-y-5 pr-1">
                    {/* Section Documents existants */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                Documents enregistrés ({existingFiles.length})
                            </h4>
                            {loadingExisting && (
                                <span className="text-xs text-gray-400 animate-pulse">Chargement...</span>
                            )}
                        </div>

                        {loadingExisting ? (
                            <div className="space-y-2">
                                {[1, 2].map(n => (
                                    <div key={n} className="h-12 rounded-xl bg-gray-100 dark:bg-gray-800 animate-pulse" />
                                ))}
                            </div>
                        ) : existingFiles.length === 0 ? (
                            <div className="p-4 rounded-xl border border-dashed border-gray-200 dark:border-gray-800 text-center text-xs text-gray-400">
                                Aucun document enregistré pour ce prestataire.
                            </div>
                        ) : (
                            <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                                {existingFiles.map(file => (
                                    <div 
                                        key={file.id_fichier} 
                                        className="flex items-center justify-between p-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50 hover:bg-white dark:hover:bg-gray-800 transition"
                                    >
                                        <a 
                                            href={file.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => { e.preventDefault(); ouvrirFichierSigne(apiClient, `/api/prestataires/${prestataireId}/files/${file.id_fichier}`, "Impossible d'ouvrir le document") }}
                                            className="flex items-center gap-2.5 min-w-0 flex-1 group"
                                            title="Ouvrir le document"
                                        >
                                            <div className="w-8 h-8 rounded-lg bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                                                <FileText size={16} />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-medium text-gray-800 dark:text-gray-200 truncate group-hover:text-[#d61353] transition">
                                                    {file.nom}
                                                </p>
                                                <p className="text-[10px] text-gray-400 flex items-center gap-1">
                                                    {file.created_at ? new Date(file.created_at).toLocaleDateString("fr-FR") : "Document"}
                                                    <ExternalLink size={10} className="opacity-60" />
                                                </p>
                                            </div>
                                        </a>

                                        <button
                                            type="button"
                                            onClick={() => openDeleteModal(file.id_fichier)}
                                            title="Supprimer ce document"
                                            className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition shrink-0 ml-2"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Section Sélection de nouveaux documents */}
                    <div className="border-t border-gray-100 dark:border-gray-800 pt-4">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">
                            Ajouter de nouveaux documents
                        </h4>

                        <div className="border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-xl bg-gray-50/50 dark:bg-gray-800/30 p-5 text-center mb-3">
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="inline-flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm rounded-xl hover:bg-gray-50 dark:hover:bg-gray-750 text-xs font-semibold text-gray-700 dark:text-gray-200 transition mb-2"
                            >
                                <UploadCloud size={16} className="text-[#d61353]" />
                                Parcourir les fichiers
                            </button>
                            <p className="text-[11px] text-gray-400">PDF, Word (.doc, .docx), Excel (.xls, .xlsx) jusqu&apos;à 10 Mo</p>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                multiple
                                className="hidden"
                                onChange={handleFileChange}
                            />
                        </div>

                        {/* Liste des fichiers prêts à envoyer */}
                        {files.length > 0 && (
                            <div>
                                <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2">
                                    Fichiers sélectionnés ({files.length})
                                </p>
                                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                                    {files.map((file, index) => (
                                        <div key={index} className="flex items-center justify-between p-2.5 border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/30 dark:bg-emerald-950/20 rounded-xl">
                                            <div className="flex items-center gap-2.5 overflow-hidden">
                                                <div className="p-1.5 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 rounded-lg shrink-0">
                                                    <FileText className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-xs font-medium text-gray-800 dark:text-gray-200 truncate">{file.name}</p>
                                                    <p className="text-[10px] text-gray-400">{(file.size / 1024).toFixed(0)} KB</p>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveFile(index)}
                                                className="p-1 text-gray-400 hover:text-red-500 rounded-lg transition"
                                                title="Retirer de la sélection"
                                            >
                                                <X size={14} />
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
                        {files.length > 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                                <CheckCircle2 size={13} /> {files.length} document(s) prêt(s)
                            </span>
                        ) : (
                            <span>Aucun nouveau document sélectionné</span>
                        )}
                    </div>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-semibold transition"
                        >
                            Fermer
                        </button>
                        <Button
                            type="button"
                            onClick={handleSubmit}
                            loading={submitting}
                            disabled={files.length === 0}
                            className="px-4 py-2 rounded-xl bg-[#d61353] hover:bg-[#b01044] text-white text-xs font-semibold shadow-sm transition"
                        >
                            Enregistrer les documents
                        </Button>
                    </div>
                </div>

                {/* Modal de suppression de document existant */}
                <DeletePhotoModal
                    isOpen={deleteModalOpen}
                    onClose={closeDeleteModal}
                    onConfirm={confirmDeleteFile}
                    loading={deletingFile}
                    title="Supprimer le document"
                    message="Voulez-vous vraiment supprimer ce document ? Cette action est irréversible."
                />
            </div>
        </div>
    )
}
