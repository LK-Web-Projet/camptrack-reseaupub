/**
 * lib/pdf-image-loader.ts
 *
 * Utilitaire pour pré-charger des images en base64 via le proxy serveur avant
 * de générer un PDF avec @react-pdf/renderer.
 *
 * Le proxy /api/image-proxy contourne les restrictions CORS et les limitations
 * de react-pdf pour les images distantes.
 */

/** Redimensionne et compresse une image (Blob) à l'aide d'un canvas HTML */
function compresserEtRedimensionnerImage(blob: Blob, maxDimension = 800): Promise<string> {
  return new Promise<string>((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    
    img.onload = () => {
      URL.revokeObjectURL(url);
      
      let width = img.width;
      let height = img.height;
      
      // Calculer les nouvelles dimensions proportionnelles
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }
      
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        // Fallback sans compression si le contexte de canvas n'est pas disponible
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = () => resolve("");
        reader.readAsDataURL(blob);
        return;
      }
      
      // Dessiner et compresser en JPEG avec une qualité de 0.7
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.7);
      resolve(dataUrl);
    };
    
    img.onerror = () => {
      URL.revokeObjectURL(url);
      // Fallback
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve("");
      reader.readAsDataURL(blob);
    };
    
    img.src = url;
  });
}

/** Convertit une URL d'image en data URI base64 compressé via le proxy serveur */
async function imgToBase64ViaProxy(url: string): Promise<string> {
  try {
    if (!url || url.startsWith('data:')) return url
    const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(url)}`
    const response = await fetch(proxyUrl)
    if (!response.ok) {
      console.warn(`[pdf-image-loader] Échec proxy pour: ${url} (${response.status})`)
      return url
    }
    const blob = await response.blob()
    // Compresse l'image si elle provient du blob
    return await compresserEtRedimensionnerImage(blob, 800)
  } catch (e) {
    console.warn(`[pdf-image-loader] Erreur pour: ${url}`, e)
    return url
  }
}

/** Pré-charge une liste d'URLs en base64 par lots via le proxy serveur */
async function chargerUrlsEnBase64(
  urls: string[],
  batchSize = 5,
): Promise<Map<string, string>> {
  const résultats = new Map<string, string>()
  // Dédupliquer
  const urlsUniques = [...new Set(urls.filter(Boolean))]

  for (let i = 0; i < urlsUniques.length; i += batchSize) {
    const lot = urlsUniques.slice(i, i + batchSize)
    const b64s = await Promise.all(lot.map((url) => imgToBase64ViaProxy(url)))
    lot.forEach((url, idx) => résultats.set(url, b64s[idx]))
  }
  return résultats
}

// ── Types de données de rapport ───────────────────────────────────────────────

export interface SaisieAvecUrls {
  urls: string[]
  url_photo_lieu?: string | null
  [key: string]: unknown
}

export interface EvidenceAvecUrl {
  url: string
  [key: string]: unknown
}

// ── Fonctions de pré-chargement spécifiques ───────────────────────────────────

/**
 * Pré-charge toutes les images d'un rapport de photos terrain via le proxy.
 * Retourne les données du rapport avec les URLs remplacées par des data URIs base64.
 */
export async function prechargerImagesTerrainRapport<
  T extends { saisies: SaisieAvecUrls[] },
>(data: T): Promise<T> {
  // Collecter toutes les URLs
  const toutesLesUrls: string[] = []
  for (const saisie of data.saisies) {
    const urls = Array.isArray(saisie.urls) ? saisie.urls : []
    toutesLesUrls.push(...urls)
    if (saisie.url_photo_lieu) toutesLesUrls.push(saisie.url_photo_lieu)
  }

  const résultats = await chargerUrlsEnBase64(toutesLesUrls)

  return {
    ...data,
    saisies: data.saisies.map((saisie) => ({
      ...saisie,
      urls: (Array.isArray(saisie.urls) ? saisie.urls : []).map(
        (url: string) => résultats.get(url) ?? url,
      ),
      url_photo_lieu: saisie.url_photo_lieu
        ? (résultats.get(saisie.url_photo_lieu) ?? saisie.url_photo_lieu)
        : saisie.url_photo_lieu,
    })),
  }
}

/**
 * Pré-charge toutes les images d'un rapport de campagne (visualEvidence) via le proxy.
 * Retourne les données du rapport avec les URLs remplacées par des data URIs base64.
 */
export async function prechargerImagesCampagneRapport<
  T extends { visualEvidence: EvidenceAvecUrl[] },
>(data: T): Promise<T> {
  const toutesLesUrls = data.visualEvidence.map((ve) => ve.url)
  const résultats = await chargerUrlsEnBase64(toutesLesUrls)

  return {
    ...data,
    visualEvidence: data.visualEvidence.map((ve) => ({
      ...ve,
      url: résultats.get(ve.url) ?? ve.url,
    })),
  }
}
