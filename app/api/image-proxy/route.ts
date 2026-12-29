import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

// Taille max d'une image relayée : au-delà, ce n'est pas une photo de rapport.
const MAX_IMAGE_SIZE = 15 * 1024 * 1024

// Seuls les hébergeurs d'images de l'app sont relayés (mêmes hôtes que images.remotePatterns
// dans next.config.ts). Sans cette liste, la route était un proxy ouvert (SSRF) : n'importe qui
// pouvait faire lire au serveur une URL interne (réseau Docker du VPS, services locaux...).
// Cloudinary : seulement le compte de l'app (res.cloudinary.com/<compte>/...). Sans cette restriction,
// la route (sans authentification) relayait les images de n'importe quel compte Cloudinary.
// Variable absente : on accepte tout Cloudinary, comme avant, pour ne pas casser les PDF.
function isHoteAutorise(url: URL): boolean {
  if (url.protocol !== 'https:') return false
  if (url.hostname === 'res.cloudinary.com') {
    const compte = process.env.CLOUDINARY_CLOUD_NAME
    return !compte || url.pathname.startsWith(`/${compte}/`)
  }
  return url.hostname.endsWith('.public.blob.vercel-storage.com')
}

/**
 * GET /api/image-proxy?url=<encoded_url>
 * Proxy serveur pour récupérer des images depuis des URLs externes et les servir
 * localement - résout les problèmes CORS et les images noires dans react-pdf.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const imageUrl = searchParams.get('url')

  if (!imageUrl) {
    return NextResponse.json({ error: 'URL manquante' }, { status: 400 })
  }

  let cible: URL
  try {
    cible = new URL(imageUrl)
  } catch {
    return NextResponse.json({ error: 'URL non valide' }, { status: 400 })
  }

  if (!isHoteAutorise(cible)) {
    return NextResponse.json({ error: 'Hôte non autorisé' }, { status: 400 })
  }

  try {
    const imageResponse = await fetch(cible, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; CampTrack/1.0)',
      },
      // Une redirection pourrait renvoyer vers un hôte hors liste : on la refuse.
      redirect: 'error',
      // Sans délai max, une image distante qui ne répond pas bloque la génération du PDF indéfiniment.
      signal: AbortSignal.timeout(15000),
    })

    if (!imageResponse.ok) {
      console.error(`[image-proxy] Erreur HTTP ${imageResponse.status} pour: ${cible}`)
      return NextResponse.json(
        { error: `Impossible de récupérer l'image (${imageResponse.status})` },
        { status: 502 }
      )
    }

    const contentType = imageResponse.headers.get('content-type') || ''
    if (!contentType.startsWith('image/')) {
      return NextResponse.json({ error: "La ressource n'est pas une image" }, { status: 415 })
    }

    const contentLength = Number(imageResponse.headers.get('content-length') || 0)
    if (contentLength > MAX_IMAGE_SIZE) {
      return NextResponse.json({ error: 'Image trop volumineuse' }, { status: 413 })
    }

    const arrayBuffer = await imageResponse.arrayBuffer()
    if (arrayBuffer.byteLength > MAX_IMAGE_SIZE) {
      return NextResponse.json({ error: 'Image trop volumineuse' }, { status: 413 })
    }
    const buffer = Buffer.from(arrayBuffer)

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': buffer.length.toString(),
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('[image-proxy] Erreur:', error)
    return NextResponse.json(
      { error: 'Erreur lors du chargement de l\'image' },
      { status: 500 }
    )
  }
}
