"use client"

import { useState } from "react"
import { X, RotateCcw, Loader2 } from "lucide-react"
import PhotoZone, { type PhotoPreview, compresserPhotos, COMPRESSION_COUVERTURE } from "@/components/shared/PhotoZone"
import { isValidHexColor } from "@/lib/pdf-color"
import FicheSuiviForm from "@/components/reports/FicheSuiviForm"
import type { FicheSaisie } from "@/lib/fiche-suivi"

export interface ReportCustomization {
  /** Data URI (base64) de l'image de couverture choisie — jamais envoyée/stockée côté serveur. */
  coverImageDataUrl?: string
  /** Couleur d'accent hexadécimale, uniquement si différente de la valeur par défaut. */
  accentColor?: string
  /** Fiche de suivi terrain saisie (rapport client sans véhicule uniquement) — enregistrée sur la campagne. */
  ficheSaisie?: FicheSaisie
}

export interface ReportCustomizationModalProps {
  defaultAccentColor?: string
  /** Affiche le formulaire de la fiche de suivi terrain, pré-rempli avec ces valeurs. */
  ficheSuivi?: { initiale: FicheSaisie; info?: string | null }
  /** Enregistrement / génération en cours : boutons désactivés. */
  enCours?: boolean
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
  ficheSuivi,
  enCours = false,
  onCancel,
  onConfirm,
}: ReportCustomizationModalProps) {
  const [preview, setPreview] = useState<PhotoPreview | null>(null)
  const [accentColor, setAccentColor] = useState(defaultAccentColor)
  const [fiche, setFiche] = useState<FicheSaisie>(ficheSuivi?.initiale ?? {})
  // Pendant la compression de la page de garde, « Générer » attend (sinon le PDF partirait sans l'image)
  const [enCompression, setEnCompression] = useState(false)

  // Compressée avant d'être envoyée en base64 dans la requête du PDF (iPhone converti)
  async function handleAddPhoto(files: File[]) {
    setEnCompression(true)
    let file: File | undefined
    try {
      file = (await compresserPhotos(files.slice(0, 1), COMPRESSION_COUVERTURE))[0]
    } finally {
      setEnCompression(false)
    }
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
      ficheSaisie: ficheSuivi ? fiche : undefined,
    })
  }

  // Image et couleur par défaut ; la fiche saisie est gardée
  function handleUseDefaults() {
    if (preview) URL.revokeObjectURL(preview.preview)
    onConfirm({ ficheSaisie: ficheSuivi ? fiche : undefined })
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className={`bg-white dark:bg-gray-800 rounded-xl shadow-xl ${ficheSuivi ? "max-w-2xl" : "max-w-md"} w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto max-sm:w-full max-sm:mx-0 max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200`}>
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-gray-900 dark:text-white">Personnaliser le rapport</h3>
          <button type="button" onClick={onCancel} disabled={enCours} className="text-gray-400 hover:text-gray-600 transition disabled:opacity-50 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400 -mt-3">
          {ficheSuivi
            ? "L'image et la couleur s'appliquent uniquement à ce PDF. La fiche de suivi est enregistrée sur la campagne."
            : "Ces réglages s'appliquent uniquement à ce PDF — rien n'est enregistré."}
        </p>

        <PhotoZone
          label="Image de couverture (optionnel)"
          cameraAuto={false}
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

        {ficheSuivi && (
          <div className="border-t border-gray-100 dark:border-gray-700 pt-5">
            <FicheSuiviForm valeur={fiche} onChange={setFiche} infoEnregistrement={ficheSuivi.info} />
          </div>
        )}

        <div className="sticky bottom-0 z-10 -mx-6 -mb-6 px-6 py-4 flex items-center justify-end gap-2 bg-white dark:bg-gray-800 border-t border-gray-100 dark:border-gray-700">
          <button
            type="button"
            disabled={enCours}
            onClick={handleUseDefaults}
            className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition disabled:opacity-50 max-sm:h-11 max-sm:flex-1"
          >
            Valeurs par défaut
          </button>
          <button
            type="button"
            disabled={enCours || enCompression}
            onClick={handleConfirm}
            className="px-5 h-9 inline-flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white text-sm font-semibold rounded-lg shadow-sm transition disabled:opacity-60 max-sm:h-11 max-sm:flex-1"
          >
            {(enCours || enCompression) && <Loader2 className="w-4 h-4 animate-spin" />}
            {enCompression ? "Compression…" : ficheSuivi ? "Enregistrer et générer" : "Générer le rapport"}
          </button>
        </div>
      </div>
    </div>
  )
}
