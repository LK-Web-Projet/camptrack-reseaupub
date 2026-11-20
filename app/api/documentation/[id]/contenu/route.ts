import { NextRequest, NextResponse } from "next/server"
import mammoth from "mammoth"
import { prisma } from "@/lib/prisma"
import { requireRoles } from "@/lib/middleware/authMiddleware"
import { ROLES } from "@/lib/permissions"
import { handleApiError, AppError } from "@/lib/utils/errorHandler"
import { sanitizeDocumentHtml } from "@/lib/utils/sanitizeDocumentHtml"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireRoles(request, ROLES.documentation.lecture)
    if (!authCheck.ok) return authCheck.response

    const { id } = await params
    const document = await prisma.documentService.findUnique({
      where: { id_document: id },
      select: { url_fichier: true, type_fichier: true, nom_fichier: true },
    })

    if (!document) throw new AppError("Document introuvable", 404)

    // PDF — retourner directement l'URL (rendu côté client via iframe)
    if (document.type_fichier === "PDF") {
      return NextResponse.json({ type: "PDF", url: document.url_fichier })
    }

    // Fetch le contenu depuis Vercel Blob
    const response = await fetch(document.url_fichier)
    if (!response.ok) throw new AppError("Impossible de récupérer le contenu du fichier", 502)

    if (document.type_fichier === "DOCX" || document.type_fichier === "DOC") {
      const buffer = Buffer.from(await response.arrayBuffer())
      const result = await mammoth.convertToHtml({ buffer })
      // Nettoyé avant envoi : DocumentViewer l'injecte tel quel dans la page
      return NextResponse.json({ type: "HTML", content: sanitizeDocumentHtml(result.value) })
    }

    // TXT / MD — retourner le texte brut
    const text = await response.text()
    return NextResponse.json({ type: document.type_fichier, content: text })
  } catch (error) {
    return handleApiError(error)
  }
}
