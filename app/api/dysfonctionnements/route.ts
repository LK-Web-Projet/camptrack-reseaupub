import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireRoles } from "@/lib/middleware/authMiddleware"
import { dysfonctionnementCreateSchema, validateData } from "@/lib/validation/dysfonctionnementSchemas"
import { handleApiError } from "@/lib/utils/errorHandler"
import { Prisma } from "@prisma/client"
import { ROLES } from "@/lib/permissions"

export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.dysfonctionnements.lecture)
    if (!authCheck.ok) return authCheck.response

    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get("page") || "1")
    const limit = parseInt(searchParams.get("limit") || "10")
    const search = searchParams.get("search") || ""
    const statut = searchParams.get("statut") || ""
    const priorite = searchParams.get("priorite") || ""
    const id_service = searchParams.get("id_service") || ""

    const where: Prisma.DysfonctionnementWhereInput = {}

    if (statut) where.statut = statut as Prisma.EnumStatutDysfonctionnementFilter
    if (priorite) where.priorite = priorite as Prisma.EnumPrioriteDysfonctionnementFilter
    if (id_service) where.id_service = id_service

    if (search) {
      where.OR = [
        { titre: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { solution: { contains: search, mode: "insensitive" } },
      ]
    }

    const skip = (page - 1) * limit
    const [dysfonctionnements, total] = await Promise.all([
      prisma.dysfonctionnement.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: "desc" },
        include: {
          service: { select: { id_service: true, nom: true } },
          createur: { select: { id_user: true, nom: true, prenom: true } },
        },
      }),
      prisma.dysfonctionnement.count({ where }),
    ])

    return NextResponse.json({
      dysfonctionnements,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    return handleApiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.dysfonctionnements.ecriture)
    if (!authCheck.ok) return authCheck.response
    const user = authCheck.user!

    const body = await request.json()
    const { value, error } = validateData(dysfonctionnementCreateSchema, body)
    if (error) return NextResponse.json({ error }, { status: 400 })

    const dysfonctionnement = await prisma.dysfonctionnement.create({
      data: {
        titre: value.titre,
        description: value.description,
        id_service: value.id_service || null,
        statut: value.statut || "OUVERT",
        priorite: value.priorite || "MOYENNE",
        solution: value.solution || null,
        date_occurrence: value.date_occurrence ? new Date(value.date_occurrence) : new Date(),
        id_createur: user.id_user,
      },
      include: {
        service: { select: { id_service: true, nom: true } },
        createur: { select: { id_user: true, nom: true, prenom: true } },
      },
    })

    return NextResponse.json(dysfonctionnement, { status: 201 })
  } catch (error) {
    return handleApiError(error)
  }
}
