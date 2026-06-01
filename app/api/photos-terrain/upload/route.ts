import { NextRequest, NextResponse } from 'next/server'
import { put } from '@vercel/blob'
import { v4 as uuidv4 } from 'uuid'
import path from 'path'
import { requireRoles } from '@/lib/middleware/authMiddleware'
import { ROLES } from '@/lib/permissions'

const MAX_SIZE = 10 * 1024 * 1024 // 10 MB

async function uploadFile(file: File): Promise<{ url?: string; error?: string }> {
  if (!file.type.startsWith('image/')) {
    return { error: `Le fichier "${file.name}" doit être une image` }
  }
  if (file.size > MAX_SIZE) {
    return { error: `Le fichier "${file.name}" dépasse la taille maximale de 10 Mo` }
  }
  const extension = path.extname(file.name) || '.jpg'
  const filename = `photos-terrain/${uuidv4()}${extension}`
  const blob = await put(filename, file, { access: 'public' })
  return { url: blob.url }
}

export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, [...ROLES.photos_terrain.ecriture])
    if (!authCheck.ok) return authCheck.response

    const formData = await request.formData()
    const files      = formData.getAll('files')      as File[]
    const photoLieu  = formData.get('photo_lieu')    as File | null

    if ((!files || files.length === 0) && !photoLieu) {
      return NextResponse.json({ message: "Aucun fichier fourni" }, { status: 400 })
    }

    // Upload photo du lieu (optionnel, AFFICHE_INDOOR)
    let url_photo_lieu: string | null = null
    if (photoLieu && photoLieu.size > 0) {
      const result = await uploadFile(photoLieu)
      if (result.error) return NextResponse.json({ message: result.error }, { status: 400 })
      url_photo_lieu = result.url!
    }

    // Upload photos des affiches/panneaux
    const urls: string[] = []
    for (const file of files) {
      const result = await uploadFile(file)
      if (result.error) return NextResponse.json({ message: result.error }, { status: 400 })
      urls.push(result.url!)
    }

    return NextResponse.json({ urls, url_photo_lieu }, { status: 201 })
  } catch (error) {
    console.error('Upload error:', error)
    const message = error instanceof Error ? error.message : 'Erreur inconnue'
    return NextResponse.json({ message: 'Erreur lors de l\'upload.', error: message }, { status: 500 })
  }
}
