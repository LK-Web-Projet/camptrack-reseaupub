import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRoles } from '@/lib/middleware/authMiddleware'
import { handleApiError } from '@/lib/utils/errorHandler'
import { ROLES } from '@/lib/permissions'
import { photoTerrainRapportSchema } from '@/lib/validation/photoTerrainSchemas'
import { startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from 'date-fns'

function getDateRange(type: string, dateRef: Date) {
  switch (type) {
    case 'journalier':   return { debut: startOfDay(dateRef),   fin: endOfDay(dateRef) }
    case 'hebdomadaire': return { debut: startOfWeek(dateRef, { weekStartsOn: 1 }), fin: endOfWeek(dateRef, { weekStartsOn: 1 }) }
    case 'mensuel':      return { debut: startOfMonth(dateRef), fin: endOfMonth(dateRef) }
    default:             return { debut: startOfDay(dateRef),   fin: endOfDay(dateRef) }
  }
}

export async function GET(req: Request) {
  try {
    const authResult = await requireRoles(req, [...ROLES.photos_terrain.rapports])
    if (!authResult.ok) return authResult.response

    const { searchParams } = new URL(req.url)
    const { error, value } = photoTerrainRapportSchema.validate({
      type:           searchParams.get('type'),
      date_reference: searchParams.get('date_reference'),
      id_campagne:    searchParams.get('id_campagne') ?? undefined,
      lieu_nom:       searchParams.get('lieu_nom')    ?? undefined,
    }, { abortEarly: false })

    if (error) return NextResponse.json({ message: error.details.map((d: any) => d.message).join(', ') }, { status: 400 })

    const { type, date_reference, id_campagne, lieu_nom } = value
    const { debut, fin } = getDateRange(type, new Date(date_reference))

    // Filtrage sur date_prise (date de la prise de vue, pas la date d'enregistrement)
    const where: Record<string, unknown> = { date_prise: { gte: debut, lte: fin } }
    if (id_campagne) where.id_campagne = id_campagne
    if (lieu_nom)    where.lieu_nom    = { contains: lieu_nom, mode: 'insensitive' }

    const saisies = await prisma.photoTerrain.findMany({
      where,
      include: {
        campagne: { select: { id_campagne: true, nom_campagne: true } },
        auteur:   { select: { id_user: true, nom: true, prenom: true } },
      },
      orderBy: { created_at: 'asc' },
    })

    const totalPhotos = saisies.reduce((acc, s) => acc + (Array.isArray(s.urls) ? (s.urls as string[]).length : 0), 0)

    // Si filtré par campagne, inclure le nom du service pour l'image de couverture du PDF
    let serviceNom: string | undefined
    if (id_campagne) {
      const campagne = await prisma.campagne.findUnique({
        where: { id_campagne },
        select: { service: { select: { nom: true } } },
      })
      serviceNom = campagne?.service?.nom ?? undefined
    }

    return NextResponse.json({ type, periode: { debut, fin }, totalSaisies: saisies.length, totalPhotos, saisies, serviceNom })
  } catch (error) {
    return handleApiError(error)
  }
}
