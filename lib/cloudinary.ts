import { v2 as cloudinary } from 'cloudinary'

// Configuration Cloudinary (une seule fois, chargée via env vars)
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

/**
 * Upload un fichier (Buffer) vers Cloudinary.
 * @param buffer   - Contenu du fichier
 * @param folder   - Dossier Cloudinary (ex: "photos-terrain", "incidents"…)
 * @param publicId - Identifiant unique du fichier (sans extension)
 * @param resourceType - 'image' | 'raw' | 'video' (default: 'image')
 */
export async function uploadToCloudinary(
  buffer: Buffer,
  folder: string,
  publicId: string,
  resourceType: 'image' | 'raw' | 'video' = 'image',
  // Format de stockage imposé (ex. 'jpg' pour convertir un HEIC iPhone en image lisible partout).
  format?: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        public_id: publicId,
        resource_type: resourceType,
        overwrite: false,
        ...(format ? { format } : {}),
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error('Cloudinary: résultat vide'))
        } else {
          resolve(result.secure_url)
        }
      }
    )
    uploadStream.end(buffer)
  })
}

/**
 * Supprime un fichier de Cloudinary à partir de son URL sécurisée.
 * Extrait automatiquement le public_id depuis l'URL.
 * @param secureUrl - L'URL Cloudinary du fichier
 * @param resourceType - 'image' | 'raw' | 'video' (default: 'image')
 */
export async function deleteFromCloudinary(
  secureUrl: string,
  resourceType: 'image' | 'raw' | 'video' = 'image'
): Promise<void> {
  // Extrait le public_id depuis l'URL Cloudinary
  // Format : https://res.cloudinary.com/<cloud>/image/upload/v<ver>/<folder>/<name>.<ext>
  // En "raw", l'extension fait partie du public_id (ex. "prestataires/files/<uuid>.pdf") : la retirer
  // ferait viser un fichier inexistant et la suppression échouerait sans erreur.
  const regex = resourceType === 'raw'
    ? /\/upload\/(?:v\d+\/)?(.+)$/
    : /\/upload\/(?:v\d+\/)?(.+?)(?:\.[^.]+)?$/
  const match = secureUrl.match(regex)
  if (!match) throw new Error(`Impossible d'extraire le public_id depuis : ${secureUrl}`)
  const publicId = match[1]
  await cloudinary.uploader.destroy(publicId, { resource_type: resourceType })
}

/**
 * URL pour ouvrir un fichier Cloudinary. Les fichiers "raw" (PDF, Word…) ne sont pas servis par l'URL
 * publique sur ce compte (HTTP 401, diffusion des PDF bloquée par Cloudinary) : on renvoie un lien de
 * téléchargement signé par l'API, valable `dureeSecondes`. Les images et les URL externes sont rendues
 * telles quelles.
 */
export function urlLectureCloudinary(url: string, dureeSecondes = 600): string {
  const match = url.match(/^https:\/\/res\.cloudinary\.com\/[^/]+\/raw\/upload\/(?:v\d+\/)?(.+)$/)
  if (!match) return url
  return cloudinary.utils.private_download_url(decodeURIComponent(match[1]), '', {
    resource_type: 'raw',
    type: 'upload',
    expires_at: Math.floor(Date.now() / 1000) + dureeSecondes,
  })
}

export { cloudinary }
