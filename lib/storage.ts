import {
  S3Client,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  ListPartsCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
  GetObjectCommand,
  PutObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"

// Client S3 configuré pour Cloudflare R2 (API compatible S3 — mêmes commandes qu'un vrai bucket AWS,
// seul le endpoint change). Utilisé pour les vidéos (upload multipart résumable, lecture présignée) ;
// les photos restent sur Cloudinary (lib/cloudinary.ts). Voir CAMPRACK_ANALYSE_VIDEO.md §5.
const s3 = new S3Client({
  region: process.env.S3_REGION || "auto",
  endpoint: process.env.S3_ENDPOINT,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID!,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
  },
})

const BUCKET = process.env.S3_BUCKET!

const PRESIGNED_PART_TTL_SECONDS = 15 * 60 // 15 min — assez large pour l'envoi d'un morceau sur mobile
const PRESIGNED_READ_TTL_SECONDS = 60 * 60 // 1h — voir GET /api/videos/[id]/lecture

/**
 * Ouvre un envoi multipart pour un objet. L'uploadId renvoyé est à conserver (sur Video.upload_id)
 * pour tous les appels suivants (parties, finalisation, annulation).
 * @param key - Chemin de l'objet dans le bucket, ex. "videos/{id_video}/source.mp4"
 * @param contentType - Type MIME du fichier (ex. "video/mp4"), optionnel
 */
export async function createMultipartUpload(key: string, contentType?: string): Promise<string> {
  const result = await s3.send(
    new CreateMultipartUploadCommand({ Bucket: BUCKET, Key: key, ContentType: contentType })
  )
  if (!result.UploadId) throw new Error("R2 n'a pas renvoyé d'uploadId")
  return result.UploadId
}

/**
 * URL présignée PUT pour un numéro de morceau donné (1 à 10000 selon la spec S3/R2). Le navigateur
 * envoie le morceau directement à cette URL, sans transiter par Next.js.
 */
export async function getPresignedPartUrl(key: string, uploadId: string, partNumber: number): Promise<string> {
  const command = new UploadPartCommand({ Bucket: BUCKET, Key: key, UploadId: uploadId, PartNumber: partNumber })
  return getSignedUrl(s3, command, { expiresIn: PRESIGNED_PART_TTL_SECONDS })
}

/**
 * Génère un lot d'URLs présignées en un seul appel côté serveur (le SDK ne batch pas nativement les
 * requêtes vers R2, mais ça reste un seul aller-retour réseau depuis le navigateur vers Next.js).
 */
export async function getPresignedPartUrls(
  key: string,
  uploadId: string,
  partNumbers: number[]
): Promise<{ partNumber: number; url: string }[]> {
  return Promise.all(
    partNumbers.map(async (partNumber) => ({
      partNumber,
      url: await getPresignedPartUrl(key, uploadId, partNumber),
    }))
  )
}

/**
 * Liste les morceaux déjà reçus par R2 pour un envoi en cours — permet de reprendre un upload
 * interrompu sans renvoyer ce qui est déjà arrivé.
 */
export async function listUploadedParts(
  key: string,
  uploadId: string
): Promise<{ partNumber: number; etag: string; size: number }[]> {
  const result = await s3.send(new ListPartsCommand({ Bucket: BUCKET, Key: key, UploadId: uploadId }))
  return (result.Parts ?? []).map((p) => ({
    partNumber: p.PartNumber!,
    etag: p.ETag!,
    size: p.Size ?? 0,
  }))
}

/**
 * Finalise l'envoi multipart : R2 réassemble les morceaux en un seul objet. `parts` doit lister TOUS
 * les morceaux envoyés (numéro + ETag reçu à l'upload de chacun) ; l'ordre n'importe pas, cette
 * fonction les trie par numéro avant l'appel (requis par l'API S3).
 */
export async function completeMultipartUpload(
  key: string,
  uploadId: string,
  parts: { partNumber: number; etag: string }[]
): Promise<void> {
  await s3.send(
    new CompleteMultipartUploadCommand({
      Bucket: BUCKET,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: {
        Parts: [...parts]
          .sort((a, b) => a.partNumber - b.partNumber)
          .map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })),
      },
    })
  )
}

/**
 * Annule un envoi multipart et libère les morceaux déjà envoyés côté R2 (sinon facturés indéfiniment
 * jusqu'à ce que la règle de cycle de vie du bucket les purge).
 */
export async function abortMultipartUpload(key: string, uploadId: string): Promise<void> {
  await s3.send(new AbortMultipartUploadCommand({ Bucket: BUCKET, Key: key, UploadId: uploadId }))
}

/**
 * URL présignée de lecture (GET), valable 1h par défaut — pour consulter une vidéo (source, floutée ou
 * annotée) sans rendre le bucket public.
 */
export async function getPresignedReadUrl(key: string, expiresInSeconds = PRESIGNED_READ_TTL_SECONDS): Promise<string> {
  const command = new GetObjectCommand({ Bucket: BUCKET, Key: key })
  return getSignedUrl(s3, command, { expiresIn: expiresInSeconds })
}

/**
 * URL présignée d'écriture (PUT) pour une vidéo annotée produite par le worker IA.
 * La route d'intégration exige que la commande signée inclue ContentType: "video/mp4".
 */
export async function getPresignedPutUrl(key: string, contentType: string = "video/mp4", expiresInSeconds = PRESIGNED_READ_TTL_SECONDS): Promise<string> {
  const command = new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType })
  return getSignedUrl(s3, command, { expiresIn: expiresInSeconds })
}

/**
 * Vérifie qu'un objet existe dans le bucket pour un chemin donné.
 */
export async function objectExists(key: string): Promise<boolean> {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }))
    return true
  } catch {
    return false
  }
}

/**
 * Supprime un objet — utilisé pour la source non floutée une fois le floutage validé (voir
 * Video.source_supprimee) et pour nettoyer un envoi annulé.
 */
export async function deleteObject(key: string): Promise<void> {
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }))
}
