import { NextRequest, NextResponse } from 'next/server'
import { put } from '@vercel/blob'
import { v4 as uuidv4 } from 'uuid'
import path from 'path'
import { requireRoles } from '@/lib/middleware/authMiddleware'
import { ROLES } from '@/lib/permissions'

export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, [...ROLES.photos_terrain.ecriture])
    if (!authCheck.ok) return authCheck.response

    const formData = await request.formData()
    const files = formData.getAll('files') as File[]

    if (!files || files.length === 0) {
      return NextResponse.json({ message: "Aucun fichier fourni" }, { status: 400 })
    }

    const results: string[] = []

    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        return NextResponse.json({ message: `Le fichier "${file.name}" doit être une image` }, { status: 400 })
      }

      const MAX_SIZE = 10 * 1024 * 1024 // 10 MB
      if (file.size > MAX_SIZE) {
        return NextResponse.json({ message: `Le fichier "${file.name}" dépasse la taille maximale de 10 Mo` }, { status: 400 })
      }

      const extension = path.extname(file.name) || '.jpg'
      const filename = `photos-terrain/${uuidv4()}${extension}`

      const blob = await put(filename, file, { access: 'public' })
      results.push(blob.url)
    }

    return NextResponse.json({ urls: results }, { status: 201 })
  } catch (error) {
    console.error('Upload error:', error)
    const message = error instanceof Error ? error.message : 'Erreur inconnue'
    return NextResponse.json({ message: 'Erreur lors de l\'upload.', error: message }, { status: 500 })
  }
}
