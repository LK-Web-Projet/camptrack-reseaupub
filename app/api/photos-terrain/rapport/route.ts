import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRoles } from '@/lib/middleware/authMiddleware'
import { handleApiError } from '@/lib/utils/errorHandler'
import { ROLES } from '@/lib/permissions'
import { photoTerrainRapportSchema } from '@/lib/validation/photoTerrainSchemas'
import { startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, addMonths, addDays, subDays, differenceInCalendarMonths } from 'date-fns'
import { estRestreintASesCampagnes, filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes"

export const dynamic = 'force-dynamic'

// Fenêtre "mensuelle" alignée sur le jour de départ de `anchor` (ex. la date de début d'une
// campagne démarrée le 24 juillet -> périodes 24/07→24/08, 24/08→24/09, ...) plutôt que sur le
// mois calendaire, pour que le rapport suive le rythme réel de la campagne et non le calendrier.
function getAnchoredMonthRange(dateRef: Date, anchor: Date) {
  const diff = differenceInCalendarMonths(dateRef, anchor)
  let debut = addMonths(anchor, diff)
  if (debut > dateRef) debut = addMonths(anchor, diff - 1)
  const finExclusive = addMonths(debut, 1)
  return { debut: startOfDay(debut), fin: endOfDay(subDays(finExclusive, 1)) }
}

function getDateRange(type: string, dateRef: Date, anchor?: Date) {
  switch (type) {
    case 'journalier':   return { debut: startOfDay(dateRef),   fin: endOfDay(dateRef) }
    case 'hebdomadaire': return { debut: startOfWeek(dateRef, { weekStartsOn: 1 }), fin: endOfWeek(dateRef, { weekStartsOn: 1 }) }
    case 'mensuel':      return anchor ? getAnchoredMonthRange(dateRef, anchor) : { debut: startOfMonth(dateRef), fin: endOfMonth(dateRef) }
    default:             return { debut: startOfDay(dateRef),   fin: endOfDay(dateRef) }
  }
}

export async function GET(req: Request) {
  try {
    const authResult = await requireRoles(req, ROLES.photos_terrain.rapports)
    if (!authResult.ok) return authResult.response

    const { searchParams } = new URL(req.url)
    const { error, value } = photoTerrainRapportSchema.validate({
      type:           searchParams.get('type'),
      date_reference: searchParams.get('date_reference') ?? undefined,
      date_debut:     searchParams.get('date_debut')     ?? undefined,
      date_fin:       searchParams.get('date_fin')       ?? undefined,
      duree_jours:    searchParams.get('duree_jours')    ?? undefined,
      id_campagne:    searchParams.get('id_campagne')    ?? undefined,
      lieu_nom:       searchParams.get('lieu_nom')       ?? undefined,
    }, { abortEarly: false })

    if (error) return NextResponse.json({ message: error.details.map((d: any) => d.message).join(', ') }, { status: 400 })

    const { type, date_reference, date_debut, date_fin, duree_jours, id_campagne, lieu_nom } = value

    // Campagne sélectionnée (facultative, sauf pour le type "campagne") : ses dates servent de
    // période/ancre, et son image de garde (sinon celle du service) est réutilisée sur le PDF.
    const campagne = id_campagne
      ? await prisma.campagne.findUnique({
          where: { id_campagne },
          select: {
            date_debut: true,
            date_fin: true,
            image_couverture: true,
            service: { select: { nom: true, image_couverture: true } },
          },
        })
      : null
    if (type === 'campagne' && !campagne) return NextResponse.json({ message: 'Campagne non trouvée' }, { status: 404 })

    const serviceNom = campagne?.service?.nom ?? undefined
    const imageCouverture = campagne?.image_couverture || campagne?.service?.image_couverture || null

    // Le type "campagne" ignore toute fenêtre de date — on prend l'historique complet de la
    // campagne et la période affichée devient les dates réelles de la campagne plutôt qu'un
    // jour/semaine/mois calculé.
    let debut: Date, fin: Date

    if (type === 'campagne') {
      debut = campagne!.date_debut
      fin = campagne!.date_fin
    } else if (type === 'personnalise') {
      debut = startOfDay(new Date(date_debut))
      fin = endOfDay(new Date(date_fin))
      if (fin < debut) return NextResponse.json({ message: 'La date de fin doit être postérieure à la date de début' }, { status: 400 })
    } else if (type === 'duree') {
      debut = startOfDay(new Date(date_debut))
      fin = endOfDay(subDays(addDays(debut, duree_jours), 1))
    } else {
      // journalier / hebdomadaire / mensuel : si une campagne est sélectionnée, sa date de
      // début sert d'ancre pour aligner le "mois" (voir getAnchoredMonthRange).
      ;({ debut, fin } = getDateRange(type, new Date(date_reference), campagne?.date_debut))
    }

    const where: Record<string, unknown> = type === 'campagne' ? {} : { date_prise: { gte: debut, lte: fin } }
    if (id_campagne) where.id_campagne = id_campagne
    // Superviseur (rôle restreint) : photos de ses campagnes uniquement
    if (estRestreintASesCampagnes(authResult.user)) where.campagne = filtreCampagnesVisibles(authResult.user)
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

    return NextResponse.json({ type, periode: { debut, fin }, totalSaisies: saisies.length, totalPhotos, saisies, serviceNom, imageCouverture })
  } catch (error) {
    return handleApiError(error)
  }
}
