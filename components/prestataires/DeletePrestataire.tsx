"use client"

import { X, Trash2, AlertTriangle } from "lucide-react"
import { useState } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"

interface Prestataire {
  id_prestataire: string; nom: string; prenom: string; contact?: string; modele?: string;
  type_panneau?: string; couleur?: string; marque?: string; plaque?: string; id_verification?: string;
  service?: { nom?: string }; disponible: boolean
}

interface DeleteProps {
  isOpen: boolean; onClose: () => void; prestataire: Prestataire | null; onConfirm: () => void
}

export default function DeletePrestataire({ isOpen, onClose, prestataire, onConfirm }: DeleteProps) {
  const { apiClient } = useAuth()
  const [loading, setLoading] = useState(false)

  if (!isOpen || !prestataire) return null

  const handleDelete = async () => {
    setLoading(true)
    try {
      const res = await apiClient(`/api/prestataires/${prestataire.id_prestataire}`, { method: "DELETE" })
      const data = await res.json().catch(() => ({})) as Record<string, unknown>
      if (!res.ok) throw new Error((data?.error as string) || (data?.message as string) || "Erreur lors de la suppression")
      toast.success((data.message as string) || "Prestataire supprimé")
      onConfirm(); onClose()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la suppression")
    } finally { setLoading(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-sm bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-900/20 flex items-center justify-center">
              <Trash2 className="w-4 h-4 text-red-500" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Supprimer le prestataire</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-5">
          <div className="flex items-start gap-3 p-4 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/40 rounded-xl">
            <AlertTriangle className="w-5 h-5 text-red-500 mt-0.5 shrink-0" />
            <p className="text-sm text-red-700 dark:text-red-300 leading-relaxed">
              Supprimer <strong>{prestataire.nom} {prestataire.prenom}</strong> ? Cette action est irréversible.
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
          <button onClick={onClose} disabled={loading} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:h-11 max-sm:flex-1">Annuler</button>
          <button onClick={handleDelete} disabled={loading} className="px-5 h-9 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
            {loading && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
            {loading ? "Suppression..." : "Supprimer"}
          </button>
        </div>
      </div>
    </div>
  )
}
