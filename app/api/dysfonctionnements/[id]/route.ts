import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireRoles } from "@/lib/middleware/authMiddleware"
import { ROLES } from "@/lib/permissions"
import { dysfonctionnementUpdateSchema, validateData } from "@/lib/validation/dysfonctionnementSchemas"
import { handleApiError, AppError } from "@/lib/utils/errorHandler"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireRoles(request, ROLES.dysfonctionnements.lecture)
    if (!authCheck.ok) return authCheck.response

    const { id } = await params
    const dysfonctionnement = await prisma.dysfonctionnement.findUnique({
      where: { id_dysfonctionnement: id },
      include: {
        service: { select: { id_service: true, nom: true } },
        createur: { select: { id_user: true, nom: true, prenom: true } },
        modificateur: { select: { id_user: true, nom: true, prenom: true } },
      },
    })

    if (!dysfonctionnement) throw new AppError("Dysfonctionnement introuvable", 404)

    return NextResponse.json(dysfonctionnement)
  } catch (error) {
    return handleApiError(error)
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireRoles(request, ROLES.dysfonctionnements.validation)
    if (!authCheck.ok) return authCheck.response
    const user = authCheck.user!

    const { id } = await params
    const existing = await prisma.dysfonctionnement.findUnique({ where: { id_dysfonctionnement: id } })
    if (!existing) throw new AppError("Dysfonctionnement introuvable", 404)

    const body = await request.json()
    const { value, error } = validateData(dysfonctionnementUpdateSchema, body)
    if (error) return NextResponse.json({ error }, { status: 400 })

    const data: Record<string, unknown> = {
      ...value,
      id_modificateur: user.id_user,
      id_service: value.id_service || null,
      solution: value.solution || null,
    }

    if (value.statut === "RESOLU" && !existing.date_resolution) {
      data.date_resolution = value.date_resolution ? new Date(value.date_resolution as string) : new Date()
    } else if (value.statut !== "RESOLU") {
      data.date_resolution = null
    }

    if (value.date_occurrence) {
      data.date_occurrence = new Date(value.date_occurrence as string)
    }

    const updated = await prisma.dysfonctionnement.update({
      where: { id_dysfonctionnement: id },
      data,
      include: {
        service: { select: { id_service: true, nom: true } },
        createur: { select: { id_user: true, nom: true, prenom: true } },
        modificateur: { select: { id_user: true, nom: true, prenom: true } },
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    return handleApiError(error)
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireRoles(request, ROLES.dysfonctionnements.validation)
    if (!authCheck.ok) return authCheck.response

    const { id } = await params
    const existing = await prisma.dysfonctionnement.findUnique({ where: { id_dysfonctionnement: id } })
    if (!existing) throw new AppError("Dysfonctionnement introuvable", 404)

    await prisma.dysfonctionnement.delete({ where: { id_dysfonctionnement: id } })

    return NextResponse.json({ message: "Dysfonctionnement supprimé avec succès" })
  } catch (error) {
    return handleApiError(error)
  }
}
