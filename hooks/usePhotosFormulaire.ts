import { useCallback, useEffect, useRef, useState } from "react"
import { compresserPhotos, type PhotoPreview } from "@/components/shared/PhotoZone"

/**
 * Photos choisies dans un formulaire, à brancher sur <PhotoZone> : compressées à l'ajout (3 à 6 Mo →
 * quelques centaines de Ko, iPhone converti), aperçus libérés au retrait et à la fermeture.
 */
export function usePhotosFormulaire() {
  const [previews, setPreviews] = useState<PhotoPreview[]>([])
  const [ajoutsEnCours, setAjoutsEnCours] = useState(0)

  const previewsRef = useRef(previews)
  useEffect(() => {
    previewsRef.current = previews
  }, [previews])
  useEffect(() => () => previewsRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), [])

  const ajouter = useCallback(async (fichiers: File[]) => {
    setAjoutsEnCours((n) => n + 1)
    try {
      const nouvelles = (await compresserPhotos(fichiers)).map((file) => ({ file, preview: URL.createObjectURL(file) }))
      setPreviews((p) => [...p, ...nouvelles])
    } finally {
      setAjoutsEnCours((n) => n - 1)
    }
  }, [])

  const retirer = useCallback((index: number) => {
    setPreviews((p) => {
      if (p[index]) URL.revokeObjectURL(p[index].preview)
      return p.filter((_, i) => i !== index)
    })
  }, [])

  const vider = useCallback(() => {
    setPreviews((p) => {
      p.forEach((x) => URL.revokeObjectURL(x.preview))
      return p.length > 0 ? [] : p
    })
  }, [])

  return { previews, ajouter, retirer, vider, enCompression: ajoutsEnCours > 0 }
}
