import { NextRequest, NextResponse } from 'next/server'
import { v4 as uuidv4 } from 'uuid'
import { uploadToCloudinary } from '@/lib/cloudinary'
import { requireRoles } from '@/lib/middleware/authMiddleware'
import { ROLES } from '@/lib/permissions'

const MAX_SIZE = 100 * 1024 * 1024 // 100 Mo

// POST /api/rapports-journaliers/upload-video - Upload d'une vidéo terrain (avant création de la ligne
// Video). Route dédiée distincte de /upload (photos) : un seul fichier, plafond de taille plus élevé,
// resource_type 'video'.
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, [...ROLES.rapports_journaliers.ecriture])
    if (!authCheck.ok) return authCheck.response

    const formData = await request.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ message: 'Aucun fichier fourni' }, { status: 400 })
    }
    if (!file.type.startsWith('video/')) {
      return NextResponse.json({ message: `Le fichier "${file.name}" doit être une vidéo` }, { status: 400 })
    }
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ message: `Le fichier "${file.name}" dépasse la taille maximale de 100 Mo` }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const publicId = uuidv4()
    const url = await uploadToCloudinary(buffer, 'rapports-journaliers-videos', publicId, 'video')

    return NextResponse.json({ url }, { status: 201 })
  } catch (error) {
    console.error('Upload video error:', error)
    const message = error instanceof Error ? error.message : 'Erreur inconnue'
    return NextResponse.json({ message: "Erreur lors de l'upload.", error: message }, { status: 500 })
  }
}
