import { NextRequest, NextResponse } from 'next/server'
import { v4 as uuidv4 } from 'uuid'
import { uploadToCloudinary } from '@/lib/cloudinary'
import { requireRoles } from '@/lib/middleware/authMiddleware'
import { ROLES } from '@/lib/permissions'
import { formatAccepte, FORMATS_IMAGE } from '@/lib/utils/uploadValidation'

const MAX_SIZE = 10 * 1024 * 1024 // 10 MB

async function uploadFile(file: File): Promise<{ url?: string; error?: string }> {
  if (file.size > MAX_SIZE) {
    return { error: `Le fichier "${file.name}" dépasse la taille maximale de 10 Mo` }
  }

  // Contenu réel vérifié (file.type est déclaré par le client et laissait passer un SVG avec script)
  const buffer = Buffer.from(await file.arrayBuffer())
  const format = formatAccepte(buffer, FORMATS_IMAGE)
  if (!format) {
    return { error: `Le fichier "${file.name}" doit être une image (JPEG, PNG, WebP, GIF ou HEIC)` }
  }
  const publicId = uuidv4()
  // HEIC converti en JPEG par Cloudinary : sinon l'URL pointe vers un .heic illisible par Chrome et par le PDF.
  const url = await uploadToCloudinary(buffer, 'photos-terrain', publicId, 'image', format === 'heic' ? 'jpg' : undefined)
  return { url }
}

export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, [...ROLES.photos_terrain.ecriture])
    if (!authCheck.ok) return authCheck.response

    const formData = await request.formData()
    const files     = formData.getAll('files')      as File[]
    const photoLieu = formData.get('photo_lieu')    as File | null

    if ((!files || files.length === 0) && !photoLieu) {
      return NextResponse.json({ message: 'Aucun fichier fourni' }, { status: 400 })
    }

    // Upload photo du lieu (optionnel, AFFICHE_INDOOR)
    let url_photo_lieu: string | null = null
    if (photoLieu && photoLieu.size > 0) {
      const result = await uploadFile(photoLieu)
      if (result.error) return NextResponse.json({ message: result.error }, { status: 400 })
      url_photo_lieu = result.url!
    }

    // Upload photos des affiches/panneaux (en parallèle pour éviter timeout)
    const uploadPromises = files.map(file => uploadFile(file))
    const results = await Promise.all(uploadPromises)
    
    // Vérifier les erreurs
    const errorResult = results.find(r => r.error)
    if (errorResult?.error) {
      return NextResponse.json({ message: errorResult.error }, { status: 400 })
    }
    
    const urls = results.map(r => r.url!).filter(Boolean)

    return NextResponse.json({ urls, url_photo_lieu }, { status: 201 })
  } catch (error) {
    console.error('Upload error:', error)
    const message = error instanceof Error ? error.message : 'Erreur inconnue'
    return NextResponse.json({ message: "Erreur lors de l'upload.", error: message }, { status: 500 })
  }
}
