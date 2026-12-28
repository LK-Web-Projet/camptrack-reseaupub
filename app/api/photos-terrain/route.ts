import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRoles } from '@/lib/middleware/authMiddleware'
import { handleApiError } from '@/lib/utils/errorHandler'
import { ROLES } from '@/lib/permissions'
import { photoTerrainCreateSchema, photoTerrainFilterSchema } from '@/lib/validation/photoTerrainSchemas'
import { estRestreintASesCampagnes, filtreCampagnesVisibles, refusEcritureCampagne } from "@/lib/rbac/perimetreCampagnes"
import { bornesJourBenin } from "@/lib/utils/dateHeureBenin"

interface JoiSchema<T = unknown> {
  validate(data: unknown, options?: object): { error?: { details: { message: string }[] }; value: T }
}

function validate<T>(schema: JoiSchema<T>, data: unknown) {
  const { error, value } = schema.validate(data, { abortEarly: false, allowUnknown: false })
  if (error) return { success: false as const, error: error.details.map((d) => d.message).join(', ') }
  return { success: true as const, data: value as T }
}

export async function GET(req: Request) {
  try {
    const authResult = await requireRoles(req, ROLES.photos_terrain.lecture)
    if (!authResult.ok) return authResult.response

    const { searchParams } = new URL(req.url)
    const v = validate(photoTerrainFilterSchema, {
      page:        searchParams.get('page')        ?? undefined,
      limit:       searchParams.get('limit')       ?? undefined,
      id_campagne: searchParams.get('id_campagne') ?? undefined,
      id_auteur:   searchParams.get('id_auteur')   ?? undefined,
      lieu_nom:    searchParams.get('lieu_nom')    ?? undefined,
      date_debut:  searchParams.get('date_debut')  ?? undefined,
      date_fin:    searchParams.get('date_fin')    ?? undefined,
    })
    if (!v.success) return NextResponse.json({ message: v.error }, { status: 400 })

    const { id_campagne, id_auteur, lieu_nom, date_debut, date_fin } = v.data as Record<string, string | number | undefined>
    const page  = Number(v.data['page']  ?? 1)
    const limit = Number(v.data['limit'] ?? 20)

    const where: Record<string, unknown> = {}
    if (id_campagne) where.id_campagne = id_campagne
    // Superviseur (rôle restreint) : photos de ses campagnes uniquement
    if (estRestreintASesCampagnes(authResult.user)) where.campagne = filtreCampagnesVisibles(authResult.user)
    if (id_auteur)   where.id_auteur   = id_auteur
    if (lieu_nom)    where.lieu_nom    = { contains: lieu_nom, mode: 'insensitive' }
    if (date_debut || date_fin) {
      where.created_at = {
        // Jours "AAAA-MM-JJ" pris à l'heure du Bénin (le serveur tourne en UTC)
        ...(date_debut ? { gte: bornesJourBenin(date_debut as string)?.debut ?? new Date(date_debut as string) } : {}),
        ...(date_fin   ? { lte: bornesJourBenin(date_fin as string)?.fin ?? new Date(date_fin as string) } : {}),
      }
    }

    const skip = (page - 1) * limit
    const [saisies, total] = await Promise.all([
      prisma.photoTerrain.findMany({
        where,
        include: {
          campagne: { select: { id_campagne: true, nom_campagne: true } },
          auteur:   { select: { id_user: true, nom: true, prenom: true } },
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.photoTerrain.count({ where }),
    ])

    return NextResponse.json({ saisies, total, page, totalPages: Math.ceil(total / limit) })
  } catch (error) {
    return handleApiError(error)
  }
}

export async function POST(req: Request) {
  try {
    const authResult = await requireRoles(req, ROLES.photos_terrain.ecriture)
    if (!authResult.ok) return authResult.response

    const body = await req.json()
    const v = validate(photoTerrainCreateSchema, body)
    if (!v.success) return NextResponse.json({ message: v.error }, { status: 400 })

    interface PostData {
      id_campagne:     string
      lieu_nom:        string
      lieu_ville?:     string
      objet?:          string
      date_prise?:     string
      urls:            string[]
      url_photo_lieu?: string
      typologie?:      string
      nombre_panneaux?: number
      public_cible?:   string
    }
    const { id_campagne, lieu_nom, lieu_ville, objet, date_prise, urls,
            url_photo_lieu, typologie, nombre_panneaux, public_cible } = v.data as PostData

    // Superviseur (rôle restreint) : écriture seulement sur la campagne qu'il supervise actuellement,
    // comme pour les autres saisies de terrain (vérifications, affiches).
    const refus = await refusEcritureCampagne(authResult.user, id_campagne)
    if (refus) return refus

    // Une saisie = UN enregistrement avec toutes les URLs
    const saisie = await prisma.photoTerrain.create({
      data: {
        id_campagne,
        id_auteur:       authResult.user.id_user,
        lieu_nom,
        lieu_ville:      lieu_ville      ?? null,
        objet:           objet           ?? null,
        date_prise:      date_prise ? new Date(date_prise) : new Date(),
        urls,
        url_photo_lieu:  url_photo_lieu  ?? null,
        typologie:       typologie       ?? null,
        nombre_panneaux: nombre_panneaux ?? null,
        public_cible:    public_cible    ?? null,
      },
      include: {
        campagne: { select: { id_campagne: true, nom_campagne: true } },
        auteur:   { select: { id_user: true, nom: true, prenom: true } },
      },
    })

    return NextResponse.json(saisie, { status: 201 })
  } catch (error) {
    return handleApiError(error)
  }
}
