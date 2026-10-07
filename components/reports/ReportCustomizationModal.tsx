"use client"

import { useState } from "react"
import { X, RotateCcw } from "lucide-react"
import PhotoZone, { type PhotoPreview } from "@/components/shared/PhotoZone"
import { isValidHexColor } from "@/lib/pdf-color"

export interface ReportCustomization {
  /** Data URI (base64) de l'image de couverture choisie — jamais envoyée/stockée côté serveur. */
  coverImageDataUrl?: string
  /** Couleur d'accent hexadécimale, uniquement si différente de la valeur par défaut. */
  accentColor?: string
}

export interface ReportCustomizationModalProps {
  defaultAccentColor?: string
  onCancel: () => void
  onConfirm: (customization: ReportCustomization) => void
}

export const DEFAULT_REPORT_ACCENT_COLOR = "#d61353"

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export default function ReportCustomizationModal({
  defaultAccentColor = DEFAULT_REPORT_ACCENT_COLOR,
  onCancel,
  onConfirm,
}: ReportCustomizationModalProps) {
  const [preview, setPreview] = useState<PhotoPreview | null>(null)
  const [accentColor, setAccentColor] = useState(defaultAccentColor)

  function handleAddPhoto(files: File[]) {
    const file = files[0]
    if (!file) return
    if (preview) URL.revokeObjectURL(preview.preview)
    setPreview({ file, preview: URL.createObjectURL(file) })
  }
  function handleRemovePhoto() {
    if (preview) URL.revokeObjectURL(preview.preview)
    setPreview(null)
  }

  async function handleConfirm() {
    const coverImageDataUrl = preview ? await fileToDataUrl(preview.file) : undefined
    onConfirm({
      coverImageDataUrl,
      // Une saisie manuelle invalide retombe sur la couleur par défaut
      accentColor: accentColor !== defaultAccentColor && isValidHexColor(accentColor) ? accentColor.trim() : undefined,
    })
  }

  function handleUseDefaults() {
    if (preview) URL.revokeObjectURL(preview.preview)
    onConfirm({})
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-gray-900 dark:text-white">Personnaliser le rapport</h3>
          <button type="button" onClick={onCancel} className="text-gray-400 hover:text-gray-600 transition">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400 -mt-3">
          Ces réglages s&apos;appliquent uniquement à ce PDF — rien n&apos;est enregistré.
        </p>

        <PhotoZone
          label="Image de couverture (optionnel)"
          multiple={false}
          previews={preview ? [preview] : []}
          onAdd={handleAddPhoto}
          onRemove={handleRemovePhoto}
          onClear={handleRemovePhoto}
          hint="Remplace l'image par défaut de la page de garde, pour cette génération uniquement."
        />

        <div>
          <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
            Couleur d&apos;accent
          </label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              className="w-10 h-10 rounded-lg border border-gray-200 dark:border-gray-600 cursor-pointer bg-transparent shrink-0"
            />
            <input
              type="text"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              className="flex-1 px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"
            />
            {accentColor !== defaultAccentColor && (
              <button
                type="button"
                onClick={() => setAccentColor(defaultAccentColor)}
                title="Réinitialiser la couleur par défaut"
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleUseDefaults}
            className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition"
          >
            Valeurs par défaut
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] text-white text-sm font-semibold rounded-lg shadow-sm transition"
          >
            Générer le rapport
          </button>
        </div>
      </div>
    </div>
  )
}
