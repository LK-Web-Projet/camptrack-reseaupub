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

  // Format reconnu sur le contenu réel : couvre les photos iPhone HEIC/HEIF, souvent envoyées sans
  // type MIME depuis Windows, et refuse un SVG ou un HTML annoncé comme image.
  const buffer = Buffer.from(await file.arrayBuffer())
  const format = formatAccepte(buffer, FORMATS_IMAGE)
  if (!format) {
    return { error: `Le fichier "${file.name}" doit être une image (JPEG, PNG, WebP, GIF ou HEIC)` }
  }
  const publicId = uuidv4()
  // HEIC converti en JPEG par Cloudinary : sinon l'URL pointe vers un .heic illisible par Chrome et par le PDF.
  const url = await uploadToCloudinary(buffer, 'rapports-journaliers', publicId, 'image', format === 'heic' ? 'jpg' : undefined)
  return { url }
}

// POST /api/rapports-journaliers/upload - Upload des photos d'un arrêt (avant soumission du rapport)
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, [...ROLES.rapports_journaliers.ecriture])
    if (!authCheck.ok) return authCheck.response

    const formData = await request.formData()
    const files = formData.getAll('files') as File[]

    if (!files || files.length === 0) {
      return NextResponse.json({ message: 'Aucun fichier fourni' }, { status: 400 })
    }

    const uploadPromises = files.map(file => uploadFile(file))
    const results = await Promise.all(uploadPromises)

    const errorResult = results.find(r => r.error)
    if (errorResult?.error) {
      return NextResponse.json({ message: errorResult.error }, { status: 400 })
    }

    const urls = results.map(r => r.url!).filter(Boolean)

    return NextResponse.json({ urls }, { status: 201 })
  } catch (error) {
    console.error('Upload error:', error)
    const message = error instanceof Error ? error.message : 'Erreur inconnue'
    return NextResponse.json({ message: "Erreur lors de l'upload.", error: message }, { status: 500 })
  }
}
