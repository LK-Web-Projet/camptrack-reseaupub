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
async function imgToBase64ViaProxy(url: string, maxDimension = 800): Promise<string> {
  try {
    if (!url || url.startsWith('data:')) return url
    const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(url)}`
    // Délai max : sans lui, une seule requête qui ne répond jamais fige toute la génération du PDF.
    const response = await fetch(proxyUrl, { signal: AbortSignal.timeout(20000) })
    if (!response.ok) {
      console.warn(`[pdf-image-loader] Échec proxy pour: ${url} (${response.status})`)
      return url
    }
    const blob = await response.blob()
    // Compresse l'image si elle provient du blob
    return await compresserEtRedimensionnerImage(blob, maxDimension)
  } catch (e) {
    console.warn(`[pdf-image-loader] Erreur pour: ${url}`, e)
    return url
  }
}

/** Pré-charge une liste d'URLs en base64 par lots via le proxy serveur */
export async function chargerUrlsEnBase64(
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

/**
 * Pré-charge l'image de garde enregistrée (campagne ou service) en data URI, pour qu'elle
 * s'affiche dans le PDF (react-pdf ne gère pas bien les images distantes / CORS).
 * Résolution plus élevée que les photos : elle occupe toute la page de garde.
 */
export async function prechargerImageCouverture(url?: string | null): Promise<string | undefined> {
  if (!url || url.trim() === "") return undefined
  const b64 = await imgToBase64ViaProxy(url, 1600)
  return b64 || undefined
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
  S extends { urls: string[]; url_photo_lieu?: string | null },
  T extends { saisies: S[]; imageCouverture?: string | null },
>(data: T): Promise<T> {
  // Collecter toutes les URLs
  const toutesLesUrls: string[] = []
  for (const saisie of data.saisies) {
    const urls = Array.isArray(saisie.urls) ? saisie.urls : []
    toutesLesUrls.push(...urls)
    if (saisie.url_photo_lieu) toutesLesUrls.push(saisie.url_photo_lieu)
  }

  const [résultats, imageCouverture] = await Promise.all([
    chargerUrlsEnBase64(toutesLesUrls),
    prechargerImageCouverture(data.imageCouverture),
  ])

  return {
    ...data,
    imageCouverture: imageCouverture ?? data.imageCouverture,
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
  T extends { visualEvidence: EvidenceAvecUrl[]; imageCouverture?: string | null },
>(data: T): Promise<T> {
  const toutesLesUrls = data.visualEvidence.map((ve) => ve.url)
  if (data.imageCouverture && !data.imageCouverture.startsWith("data:")) {
    toutesLesUrls.push(data.imageCouverture)
  }
  const résultats = await chargerUrlsEnBase64(toutesLesUrls)

  return {
    ...data,
    imageCouverture: data.imageCouverture ? (résultats.get(data.imageCouverture) ?? data.imageCouverture) : data.imageCouverture,
    visualEvidence: data.visualEvidence.map((ve) => ({
      ...ve,
      url: résultats.get(ve.url) ?? ve.url,
    })),
  }
}

/**
 * Pré-charge toutes les photos d'arrêts d'un rapport global (rapports journaliers) via le proxy.
 */
export async function prechargerImagesRapportFinal<
  A extends { urls: string[] },
  R extends { arrets: A[] },
  T extends { rapports: R[] },
>(data: T): Promise<T> {
  const toutesLesUrls: string[] = []
  for (const rapport of data.rapports) {
    for (const arret of rapport.arrets) {
      toutesLesUrls.push(...(Array.isArray(arret.urls) ? arret.urls : []))
    }
  }
  const résultats = await chargerUrlsEnBase64(toutesLesUrls)

  return {
    ...data,
    rapports: data.rapports.map((rapport) => ({
      ...rapport,
      arrets: rapport.arrets.map((arret) => ({
        ...arret,
        urls: (Array.isArray(arret.urls) ? arret.urls : []).map((url: string) => résultats.get(url) ?? url),
      })),
    })),
  }
}

// ── Pré-chargement des images de l'historique prestataire ──────────────────

export interface PrestataireHistoriqueData {
  photos?: { url: string }[];
  affectations?: {
    image_affiche?: string | null;
  }[];
  incidents?: {
    photos?: { url: string }[];
  }[];
  dommages?: {
    photo_url?: string | null;
    preuve_media?: string | null;
  }[];
}

export async function prechargerImagesPrestataireHistorique<
  T extends PrestataireHistoriqueData,
>(data: T): Promise<T> {
  const toutesLesUrls: string[] = [];

  data.photos?.forEach((p) => {
    if (p.url) toutesLesUrls.push(p.url);
  });

  data.affectations?.forEach((aff) => {
    if (aff.image_affiche) toutesLesUrls.push(aff.image_affiche);
  });

  data.incidents?.forEach((inc) => {
    inc.photos?.forEach((p) => {
      if (p.url) toutesLesUrls.push(p.url);
    });
  });

  data.dommages?.forEach((dmg) => {
    if (dmg.photo_url) toutesLesUrls.push(dmg.photo_url);
    if (dmg.preuve_media) {
      try {
        const parsed = JSON.parse(dmg.preuve_media);
        if (Array.isArray(parsed)) {
          parsed.forEach((url) => {
            if (url) toutesLesUrls.push(url);
          });
        }
      } catch {
        // pas du json
      }
    }
  });

  const resultats = await chargerUrlsEnBase64(toutesLesUrls);

  return {
    ...data,
    photos: data.photos?.map((p) => ({
      ...p,
      url: resultats.get(p.url) ?? p.url,
    })),
    affectations: data.affectations?.map((aff) => ({
      ...aff,
      image_affiche: aff.image_affiche ? (resultats.get(aff.image_affiche) ?? aff.image_affiche) : aff.image_affiche,
    })),
    incidents: data.incidents?.map((inc) => ({
      ...inc,
      photos: inc.photos?.map((p) => ({
        ...p,
        url: resultats.get(p.url) ?? p.url,
      })),
    })),
    dommages: data.dommages?.map((dmg) => {
      let finalPreuve = dmg.preuve_media;
      if (dmg.preuve_media) {
        try {
          const parsed = JSON.parse(dmg.preuve_media);
          if (Array.isArray(parsed)) {
            const mapped = parsed.map((url) => resultats.get(url) ?? url);
            finalPreuve = JSON.stringify(mapped);
          }
        } catch {
          // ignorer
        }
      }
      return {
        ...dmg,
        photo_url: dmg.photo_url ? (resultats.get(dmg.photo_url) ?? dmg.photo_url) : dmg.photo_url,
        preuve_media: finalPreuve,
      };
    }),
  };
}

/**
 * Pré-charge toutes les images d'un rapport journalier multi-campagnes.
 */
export async function prechargerImagesRapportJournalier<
  P extends {
    image_affiche?: string | null;
    photos_verification?: string[];
  },
  C extends {
    prestataires_du_jour: P[];
  },
  T extends {
    campagnes: C[];
  }
>(data: T): Promise<T> {
  const toutesLesUrls: string[] = [];

  for (const c of data.campagnes) {
    for (const p of c.prestataires_du_jour) {
      if (p.image_affiche) toutesLesUrls.push(p.image_affiche);
      if (Array.isArray(p.photos_verification)) {
        toutesLesUrls.push(...p.photos_verification);
      }
    }
  }

  const resultats = await chargerUrlsEnBase64(toutesLesUrls);

  return {
    ...data,
    campagnes: data.campagnes.map((c) => ({
      ...c,
      prestataires_du_jour: c.prestataires_du_jour.map((p) => ({
        ...p,
        image_affiche: p.image_affiche ? (resultats.get(p.image_affiche) ?? p.image_affiche) : null,
        photos_verification: Array.isArray(p.photos_verification)
          ? p.photos_verification.map((url) => resultats.get(url) ?? url)
          : [],
      })),
    })),
  };
}
