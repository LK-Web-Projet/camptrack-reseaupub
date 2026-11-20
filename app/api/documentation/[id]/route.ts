import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { deleteFromCloudinary } from "@/lib/cloudinary"
import { requireRoles } from "@/lib/middleware/authMiddleware"
import { ROLES } from "@/lib/permissions"
import { handleApiError, AppError } from "@/lib/utils/errorHandler"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireRoles(request, ROLES.documentation.lecture)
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
    const authCheck = await requireRoles(request, ROLES.documentation.ecriture)
    if (!authCheck.ok) return authCheck.response

    const { id } = await params
    const document = await prisma.documentService.findUnique({ where: { id_document: id } })
    if (!document) throw new AppError("Document introuvable", 404)

    // Supprimer le fichier sur Cloudinary
    // Les fichiers non-image (PDF, DOCX…) sont en "raw" sur Cloudinary
    const isImage = document.url_fichier.includes("/image/upload/")
    const resourceType = isImage ? "image" : "raw"

    // On ignore les erreurs de suppression Cloudinary (ex: anciennes URLs Vercel Blob)
    try {
      await deleteFromCloudinary(document.url_fichier, resourceType)
    } catch (storageErr) {
      console.warn("Impossible de supprimer le fichier du stockage (URL peut-être ancienne) :", storageErr)
    }

    await prisma.documentService.delete({ where: { id_document: id } })

    return NextResponse.json({ message: "Document supprimé avec succès" })
  } catch (error) {
    return handleApiError(error)
  }
}
