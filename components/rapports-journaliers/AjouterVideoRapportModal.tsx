"use client"

import { useState, useRef } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Video as VideoIcon, Upload, X } from "lucide-react"

const MAX_SIZE = 100 * 1024 * 1024 // 100 Mo — doit matcher app/api/rapports-journaliers/upload-video

type Contexte = "ARRET" | "JOURNEE" | "ITINERAIRE"

interface Arret { id_arret: string; lieu_nom: string }

interface Props {
    isOpen: boolean
    onClose: () => void
    campagneId: string
    rapportId: string
    arrets: Arret[]
    onAdded: () => void
}

export default function AjouterVideoRapportModal({ isOpen, onClose, campagneId, rapportId, arrets, onAdded }: Props) {
    const { apiClient } = useAuth()
    // Pas d'effet de réinitialisation nécessaire : le composant n'est monté par le parent que pendant
    // l'ouverture (voir videoModalRapport && <...>  dans CampagneRapportsJournaliers.tsx), donc chaque
    // ouverture est un montage frais — ces valeurs initiales servent déjà de reset.
    const [contexte, setContexte] = useState<Contexte>(arrets.length > 0 ? "ARRET" : "JOURNEE")
    const [idArret, setIdArret] = useState(arrets[0]?.id_arret ?? "")
    const [file, setFile] = useState<File | null>(null)
    const [previewUrl, setPreviewUrl] = useState<string | null>(null)
    const [submitting, setSubmitting] = useState(false)
    const fileInputRef = useRef<HTMLInputElement>(null)

    function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
        const f = e.target.files?.[0]
        e.target.value = ""
        if (!f) return
        if (!f.type.startsWith("video/")) {
            toast.error("Le fichier doit être une vidéo")
            return
        }
        if (f.size > MAX_SIZE) {
            toast.error("La vidéo dépasse la taille maximale de 100 Mo")
            return
        }
        if (previewUrl) URL.revokeObjectURL(previewUrl)
        setFile(f)
        setPreviewUrl(URL.createObjectURL(f))
    }

    function removeFile() {
        if (previewUrl) URL.revokeObjectURL(previewUrl)
        setFile(null)
        setPreviewUrl(null)
    }

    async function handleSubmit() {
        if (!file) { toast.error("Sélectionnez une vidéo"); return }
        if (contexte === "ARRET" && !idArret) { toast.error("Sélectionnez un arrêt"); return }

        setSubmitting(true)
        try {
            const formData = new FormData()
            formData.append("file", file)
            const uploadRes = await apiClient("/api/rapports-journaliers/upload-video", { method: "POST", body: formData })
            if (!uploadRes.ok) {
                const body = await uploadRes.json().catch(() => ({}))
                throw new Error(body.message || "Erreur lors de l'upload de la vidéo")
            }
            const { url } = await uploadRes.json()

            const res = await apiClient(`/api/campagnes/${campagneId}/rapports-journaliers/${rapportId}/videos`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contexte,
                    id_arret: contexte === "ARRET" ? idArret : null,
                    url_cloudinary: url,
                    nom_fichier: file.name,
                }),
            })
            if (!res.ok) {
                const body = await res.json().catch(() => ({}))
                throw new Error(body.message || body.error || "Erreur lors de l'enregistrement de la vidéo")
            }

            toast.success("Vidéo ajoutée avec succès")
            onAdded()
            onClose()
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Erreur lors de l'ajout de la vidéo")
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && !submitting && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <VideoIcon className="w-5 h-5" />
                        Ajouter une vidéo
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    <div className="space-y-1.5">
                        <Label>Contexte</Label>
                        <div className="flex flex-col gap-2">
                            {arrets.length > 0 && (
                                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                                    <input type="radio" checked={contexte === "ARRET"} onChange={() => setContexte("ARRET")} className="text-[#d61353] focus:ring-[#d61353]/30" />
                                    Arrêt précis
                                </label>
                            )}
                            <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                                <input type="radio" checked={contexte === "JOURNEE"} onChange={() => setContexte("JOURNEE")} className="text-[#d61353] focus:ring-[#d61353]/30" />
                                Journée générale (aucun arrêt précis)
                            </label>
                            <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                                <input type="radio" checked={contexte === "ITINERAIRE"} onChange={() => setContexte("ITINERAIRE")} className="text-[#d61353] focus:ring-[#d61353]/30" />
                                Prise en déplacement (itinéraire)
                            </label>
                        </div>
                    </div>

                    {contexte === "ARRET" && (
                        <div className="space-y-1.5">
                            <Label>Arrêt</Label>
                            <select
                                value={idArret}
                                onChange={(e) => setIdArret(e.target.value)}
                                className="w-full px-3 py-2.5 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"
                            >
                                {arrets.map((a) => (
                                    <option key={a.id_arret} value={a.id_arret}>{a.lieu_nom}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <Label>Fichier vidéo</Label>
                        {!file ? (
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full flex flex-col items-center justify-center gap-2 py-8 border-2 border-dashed border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-700/30 hover:bg-gray-100 dark:hover:bg-gray-700/60 transition text-gray-500 dark:text-gray-400"
                            >
                                <Upload size={20} />
                                <span className="text-sm">Choisir une vidéo (caméra ou galerie)</span>
                            </button>
                        ) : (
                            <div className="relative rounded-xl overflow-hidden border border-gray-100 dark:border-gray-600 bg-black">
                                {previewUrl && <video src={previewUrl} controls className="w-full max-h-56" />}
                                <button
                                    type="button"
                                    onClick={removeFile}
                                    className="absolute top-2 right-2 p-1.5 bg-black/60 text-white rounded-full hover:bg-black/80 transition"
                                >
                                    <X size={14} />
                                </button>
                                <p className="text-xs text-white/80 px-2 py-1 truncate bg-black/40">{file.name}</p>
                            </div>
                        )}
                        <input ref={fileInputRef} type="file" accept="video/*" capture="environment" className="hidden" onChange={handleFileChange} />
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={submitting}>
                        Annuler
                    </Button>
                    <Button onClick={handleSubmit} disabled={submitting || !file} className="bg-[#d61353] hover:bg-[#b01044] text-white">
                        {submitting ? "Envoi..." : "Ajouter"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
