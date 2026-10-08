import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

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

  try {
    const decodedUrl = decodeURIComponent(imageUrl)

    // Vérification basique de sécurité - seulement URLs HTTP(S)
    if (!decodedUrl.startsWith('http://') && !decodedUrl.startsWith('https://')) {
      return NextResponse.json({ error: 'URL non valide' }, { status: 400 })
    }

    const imageResponse = await fetch(decodedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; CampTrack/1.0)',
      },
      // Sans délai max, une image distante qui ne répond pas bloque la génération du PDF indéfiniment.
      signal: AbortSignal.timeout(15000),
    })

    if (!imageResponse.ok) {
      console.error(`[image-proxy] Erreur HTTP ${imageResponse.status} pour: ${decodedUrl}`)
      return NextResponse.json(
        { error: `Impossible de récupérer l'image (${imageResponse.status})` },
        { status: 502 }
      )
    }

    const contentType = imageResponse.headers.get('content-type') || 'image/jpeg'
    const arrayBuffer = await imageResponse.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    // console.log(`[image-proxy] OK: ${decodedUrl.slice(0, 80)}... (${buffer.length} bytes, ${contentType})`)

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': buffer.length.toString(),
        'Cache-Control': 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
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
