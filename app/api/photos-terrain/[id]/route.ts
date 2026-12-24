import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRoles } from '@/lib/middleware/authMiddleware'
import { handleApiError } from '@/lib/utils/errorHandler'
import { ROLES } from '@/lib/permissions'
import { photoTerrainUpdateSchema } from '@/lib/validation/photoTerrainSchemas'
import { refusEcritureCampagne } from '@/lib/rbac/perimetreCampagnes'

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authResult = await requireRoles(req, ROLES.photos_terrain.modification)
    if (!authResult.ok) return authResult.response

    const { id } = await params
    const saisie = await prisma.photoTerrain.findUnique({ where: { id_saisie: id } })
    if (!saisie) return NextResponse.json({ message: 'Saisie introuvable' }, { status: 404 })

    // Seul l'auteur ou un ADMIN peut modifier
    const isAdmin = authResult.user.type_user === 'ADMIN'
    if (!isAdmin && saisie.id_auteur !== authResult.user.id_user) {
      return NextResponse.json({ message: 'Non autorisé' }, { status: 403 })
    }

    const body = await req.json()
    const { error, value } = photoTerrainUpdateSchema.validate(body, { abortEarly: false })
    if (error) return NextResponse.json({ message: error.details.map((d: any) => d.message).join(', ') }, { status: 400 })

    // Déplacer la saisie vers une autre campagne : mêmes règles qu'à la création (superviseur =
    // seulement la campagne qu'il supervise actuellement).
    if (value.id_campagne !== undefined && value.id_campagne !== saisie.id_campagne) {
      const refus = await refusEcritureCampagne(authResult.user, value.id_campagne)
      if (refus) return refus
    }

    const updated = await prisma.photoTerrain.update({
      where: { id_saisie: id },
      data: {
        ...(value.id_campagne !== undefined ? { id_campagne: value.id_campagne } : {}),
        ...(value.lieu_nom    !== undefined ? { lieu_nom:    value.lieu_nom }    : {}),
        ...(value.lieu_ville  !== undefined ? { lieu_ville:  value.lieu_ville || null } : {}),
        ...(value.objet       !== undefined ? { objet:       value.objet || null }             : {}),
        ...(value.date_prise  !== undefined ? { date_prise:  new Date(value.date_prise) }    : {}),
        ...(value.urls        !== undefined ? { urls:        value.urls }                     : {}),
      },
      include: {
        campagne: { select: { id_campagne: true, nom_campagne: true } },
        auteur:   { select: { id_user: true, nom: true, prenom: true } },
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    return handleApiError(error)
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authResult = await requireRoles(req, ROLES.photos_terrain.modification)
    if (!authResult.ok) return authResult.response

    const { id } = await params
    const saisie = await prisma.photoTerrain.findUnique({ where: { id_saisie: id } })
    if (!saisie) return NextResponse.json({ message: 'Saisie introuvable' }, { status: 404 })

    const isAdmin = authResult.user.type_user === 'ADMIN'
    if (!isAdmin && saisie.id_auteur !== authResult.user.id_user) {
      return NextResponse.json({ message: 'Non autorisé' }, { status: 403 })
    }

    await prisma.photoTerrain.delete({ where: { id_saisie: id } })
    return NextResponse.json({ message: 'Saisie supprimée' })
  } catch (error) {
    return handleApiError(error)
  }
}
