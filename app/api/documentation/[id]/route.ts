import { NextRequest, NextResponse } from "next/server"
import { del } from "@vercel/blob"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/middleware/authMiddleware"
import { handleApiError, AppError } from "@/lib/utils/errorHandler"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireAuth(request)
    if (!authCheck.ok) return authCheck.response

    const { id } = await params
    const document = await prisma.documentService.findUnique({
      where: { id_document: id },
      include: {
        service: { select: { id_service: true, nom: true, description: true } },
        createur: { select: { id_user: true, nom: true, prenom: true } },
      },
    })

    if (!document) throw new AppError("Document introuvable", 404)
    return NextResponse.json(document)
  } catch (error) {
    return handleApiError(error)
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireAuth(request)
    if (!authCheck.ok) return authCheck.response

    const { id } = await params
    const document = await prisma.documentService.findUnique({ where: { id_document: id } })
    if (!document) throw new AppError("Document introuvable", 404)

    // Supprimer le fichier du blob storage
    await del(document.url_fichier)

    await prisma.documentService.delete({ where: { id_document: id } })

    return NextResponse.json({ message: "Document supprimé avec succès" })
  } catch (error) {
    return handleApiError(error)
  }
}
