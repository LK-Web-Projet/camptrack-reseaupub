"use client"

import { useState, useRef, useCallback } from "react"
import { X, UploadCloud, FileText, AlertCircle, CheckCircle } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Button } from "@/components/ui/button"

interface Service {
  id_service: string
  nom: string
}

interface Props {
  isOpen: boolean
  services: Service[]
  onClose: () => void
  onSuccess: () => void
}

const ACCEPTED_TYPES = ".txt,.md,.pdf,.docx,.doc"
const MAX_SIZE_MB = 10
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024

const TYPE_LABELS: Record<string, string> = {
  "text/plain": "Texte (.txt)",
  "text/markdown": "Markdown (.md)",
  "application/pdf": "PDF",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word (.docx)",
  "application/msword": "Word (.doc)",
}

const EXT_LABELS: Record<string, string> = {
  ".txt": "Texte",
  ".md": "Markdown",
  ".pdf": "PDF",
  ".docx": "Word",
  ".doc": "Word",
}

function getExt(name: string) {
  return name.includes(".") ? "." + name.split(".").pop()!.toLowerCase() : ""
}

export default function UploadDocumentModal({ isOpen, services, onClose, onSuccess }: Props) {
  const { apiClient } = useAuth()
  const [titre, setTitre] = useState("")
  const [description, setDescription] = useState("")
  const [idService, setIdService] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState("")
  const [dragging, setDragging] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [progress, setProgress] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const validateFile = (f: File): string | null => {
    const ext = getExt(f.name)
    const allowed = [".txt", ".md", ".pdf", ".docx", ".doc"]
    if (!allowed.includes(ext)) return `Type non supporté (${ext || "inconnu"}). Acceptés : ${allowed.join(", ")}`
    if (f.size > MAX_SIZE_BYTES) return `Fichier trop volumineux (${(f.size / 1024 / 1024).toFixed(1)} Mo). Maximum : ${MAX_SIZE_MB} Mo`
    return null
  }

  const handleFileSelect = (f: File) => {
    const err = validateFile(f)
    setFileError(err || "")
    setFile(err ? null : f)
  }

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const f = e.dataTransfer.files[0]
    if (f) handleFileSelect(f)
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) { setFileError("Veuillez sélectionner un fichier"); return }
    if (!titre.trim()) return

    setSubmitting(true)
    setProgress(10)

    try {
      const formData = new FormData()
      formData.append("file", file)
      formData.append("titre", titre.trim())
      if (description.trim()) formData.append("description", description.trim())
      if (idService) formData.append("id_service", idService)

      setProgress(40)
      const res = await apiClient("/api/documentation", { method: "POST", body: formData })
      setProgress(90)

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Erreur lors de l'upload")
      }

      setProgress(100)
      toast.success("Document uploadé avec succès !")
      setTitre(""); setDescription(""); setIdService(""); setFile(null); setFileError("")
      onSuccess()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'upload")
    } finally {
      setSubmitting(false)
      setProgress(0)
    }
  }

  if (!isOpen) return null

  const ext = file ? getExt(file.name) : ""

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 max-sm:items-end max-sm:p-0">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-lg mx-4 max-h-[92vh] overflow-y-auto max-sm:w-full max-sm:mx-0 max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between p-5 border-b dark:border-gray-700">
          <h2 className="text-lg font-bold text-[#d61353]">Ajouter un document</h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Zone de dépôt */}
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            className={`relative border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition
              ${dragging ? "border-[#d61353] bg-pink-50 dark:bg-pink-900/10" : "border-gray-300 dark:border-gray-600 hover:border-[#d61353] hover:bg-gray-50 dark:hover:bg-gray-800"}
              ${file && !fileError ? "border-green-400 bg-green-50 dark:bg-green-900/10" : ""}
              ${fileError ? "border-red-400 bg-red-50 dark:bg-red-900/10" : ""}`}
          >
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_TYPES}
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(f) }}
            />
            {file && !fileError ? (
              <div className="flex flex-col items-center gap-2">
                <CheckCircle className="w-8 h-8 text-green-500" />
                <p className="font-semibold text-green-700 dark:text-green-400">{file.name}</p>
                <p className="text-xs text-gray-400">
                  {EXT_LABELS[ext] || ext.toUpperCase()} • {(file.size / 1024).toFixed(0)} Ko
                </p>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setFile(null); setFileError("") }}
                  className="text-xs text-red-500 hover:underline"
                >
                  Changer de fichier
                </button>
              </div>
            ) : fileError ? (
              <div className="flex flex-col items-center gap-2">
                <AlertCircle className="w-8 h-8 text-red-500" />
                <p className="text-sm text-red-600 dark:text-red-400">{fileError}</p>
                <p className="text-xs text-gray-400">Cliquez pour réessayer</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <UploadCloud className="w-10 h-10 text-gray-400" />
                <p className="font-medium text-gray-600 dark:text-gray-300">
                  Glissez un fichier ici ou <span className="text-[#d61353]">parcourir</span>
                </p>
                <p className="text-xs text-gray-400">.txt, .md, .pdf, .docx, .doc — max {MAX_SIZE_MB} Mo</p>
              </div>
            )}
          </div>

          {/* Titre */}
          <div>
            <label className="block text-sm font-medium mb-1">Titre du document *</label>
            <input
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
              required
              placeholder="Ex: Guide d'utilisation du service GPS"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium mb-1">Description (optionnel)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Décrivez brièvement le contenu de ce document..."
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]"
            />
          </div>

          {/* Service */}
          <div>
            <label className="block text-sm font-medium mb-1">Service concerné (optionnel)</label>
            <select
              value={idService}
              onChange={(e) => setIdService(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]"
            >
              <option value="">-- Aucun service --</option>
              {services.map(s => <option key={s.id_service} value={s.id_service}>{s.nom}</option>)}
            </select>
          </div>

          {/* Barre de progression */}
          {submitting && progress > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-gray-500">
                <span>Upload en cours...</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#d61353] transition-all duration-300 rounded-full"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="sticky bottom-0 z-10 -mx-5 -mb-5 px-5 py-4 flex justify-end gap-3 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition text-sm max-sm:h-11 max-sm:flex-1"
            >
              Annuler
            </button>
            <Button
              type="submit"
              disabled={submitting || !file || !!fileError}
              className="bg-[#d61353] hover:bg-[#b01044] text-white px-4 py-2 rounded-lg text-sm disabled:opacity-60"
            >
              {submitting ? "Upload en cours..." : "Uploader"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
