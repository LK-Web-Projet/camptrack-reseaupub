import React from "react"
import { Button } from "@/components/ui/button"

interface DeletePhotoModalProps {
    isOpen: boolean
    onClose: () => void
    onConfirm: () => void
    title?: string
    message?: string
    loading?: boolean
}

const DeletePhotoModal: React.FC<DeletePhotoModalProps> = ({
    isOpen,
    onClose,
    onConfirm,
    title = "Confirmer la suppression",
    message = "Voulez-vous vraiment supprimer cet élément ? Cette action est irréversible.",
    loading = false
}) => {
    if (!isOpen) return null
    return (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
            <div className="relative z-10 bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-[90%] max-w-sm p-6 border border-gray-200 dark:border-gray-700 max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
                <h3 className="text-lg font-bold mb-3 text-[#d61353]">{title}</h3>
                <p className="mb-6 text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{message}</p>
                <div className="flex justify-end gap-3">
                    <Button 
                        type="button"
                        onClick={onClose} 
                        disabled={loading}
                        className="bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700 border border-gray-300 dark:border-gray-600 max-sm:h-11 max-sm:flex-1"
                    >
                        Annuler
                    </Button>
                    <Button 
                        type="button"
                        onClick={onConfirm} 
                        loading={loading}
                        className="bg-[#d61353] text-white hover:bg-[#b01044] max-sm:h-11 max-sm:flex-1"
                    >
                        Supprimer
                    </Button>
                </div>
            </div>
        </div>
    )
}

export default DeletePhotoModal
