"use client"

import { useState } from "react"
import { AlertTriangle, X } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"

interface Dysfonctionnement {
  id_dysfonctionnement: string
  titre: string
}

interface Props {
  isOpen: boolean
  dysfonctionnement: Dysfonctionnement
  onClose: () => void
  onSuccess: () => void
}

export default function DeleteDysfonctionnementModal({ isOpen, dysfonctionnement, onClose, onSuccess }: Props) {
  const { apiClient } = useAuth()
  const [deleting, setDeleting] = useState(false)

  const handleDelete = async () => {
    setDeleting(true)
    try {
      const res = await apiClient(`/api/dysfonctionnements/${dysfonctionnement.id_dysfonctionnement}`, {
        method: "DELETE",
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Erreur lors de la suppression")
      }
      toast.success("Dysfonctionnement supprimé avec succès")
      onSuccess()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la suppression")
    } finally {
      setDeleting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-md mx-4">
        <div className="flex items-center justify-between p-5 border-b dark:border-gray-700">
          <h2 className="text-lg font-bold text-red-600">Supprimer le dysfonctionnement</h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5">
          <div className="flex items-start gap-4 mb-6">
            <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-full">
              <AlertTriangle className="w-6 h-6 text-red-600" />
            </div>
            <div>
              <p className="text-gray-700 dark:text-gray-300 text-sm">
                Êtes-vous sûr de vouloir supprimer ce dysfonctionnement ?
              </p>
              <p className="font-semibold mt-1 text-gray-900 dark:text-white">&quot;{dysfonctionnement.titre}&quot;</p>
              <p className="text-xs text-red-500 mt-2">Cette action est irréversible.</p>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition text-sm"
            >
              Annuler
            </button>
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white transition text-sm disabled:opacity-60"
            >
              {deleting ? "Suppression..." : "Supprimer"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
