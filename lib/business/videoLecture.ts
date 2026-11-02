import { getPresignedReadUrl } from "@/lib/storage";

interface VideoLectureSource {
  url_cloudinary: string | null;
  cle_stockage: string | null;
}

// Résout l'URL de lecture d'une vidéo quel que soit son circuit de stockage : directe pour l'ancien
// circuit Cloudinary (déjà publique), présignée (1h) pour le nouveau circuit R2 (bucket privé).
export async function getVideoLectureUrl(video: VideoLectureSource): Promise<string | null> {
  if (video.url_cloudinary) return video.url_cloudinary;
  if (video.cle_stockage) {
    // Une vidéo illisible (stockage R2 mal configuré, ex. S3_BUCKET absent) ne doit pas faire
    // échouer toute la liste : elle sort sans URL de lecture.
    try {
      return await getPresignedReadUrl(video.cle_stockage);
    } catch (error) {
      console.error("URL de lecture vidéo impossible:", error instanceof Error ? error.message : error);
      return null;
    }
  }
  return null;
}
