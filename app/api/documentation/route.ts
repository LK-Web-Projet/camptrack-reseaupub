import { NextRequest, NextResponse } from "next/server"
import { v4 as uuidv4 } from "uuid"
import path from "path"
import { prisma } from "@/lib/prisma"
import { uploadToCloudinary } from "@/lib/cloudinary"
import { requireRoles } from "@/lib/middleware/authMiddleware"
import { handleApiError, parsePagination, AppError } from "@/lib/utils/errorHandler"
import { Prisma } from "@prisma/client"
import {
  documentCreateSchema,
  validateDocumentData,
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE,
} from "@/lib/validation/documentSchemas"
import { ROLES } from "@/lib/permissions"
import { formatAccepte, type FormatFichier } from "@/lib/utils/uploadValidation"

// Format réel exigé pour chaque type de document binaire
const FORMAT_ATTENDU: Partial<Record<string, FormatFichier>> = {
  PDF: "pdf",
  DOCX: "office-ooxml",
  DOC: "office-ancien",
}

export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.documentation.lecture)
    if (!authCheck.ok) return authCheck.response

    const { searchParams } = new URL(request.url)
    const { page, limit, skip } = parsePagination(searchParams.get("page"), searchParams.get("limit"), 12)
    
    const search = searchParams.get("search") || ""
    const id_service = searchParams.get("id_service") || ""
    const type_fichier = searchParams.get("type_fichier") || ""

    const where: Prisma.DocumentServiceWhereInput = {}
    if (id_service) where.id_service = id_service
    if (type_fichier) where.type_fichier = type_fichier as Prisma.EnumTypeDocFichierFilter
    if (search) {
      where.OR = [
        { titre: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { nom_fichier: { contains: search, mode: "insensitive" } },
      ]
    }

    
    const [documents, total] = await Promise.all([
      prisma.documentService.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: "desc" },
        include: {
          service: { select: { id_service: true, nom: true } },
          createur: { select: { id_user: true, nom: true, prenom: true } },
        },
      }),
      prisma.documentService.count({ where }),
    ])

    return NextResponse.json({
      documents,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    })
  } catch (error) {
    return handleApiError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.documentation.ecriture)
    if (!authCheck.ok) return authCheck.response
    const user = authCheck.user!

    const formData = await request.formData()
    const file = formData.get("file") as File | null
    const titre = formData.get("titre") as string
    const description = formData.get("description") as string | null
    const id_service = formData.get("id_service") as string | null

    if (!file) throw new AppError("Aucun fichier fourni", 400)

    // Validation taille
    if (file.size > MAX_FILE_SIZE) {
      throw new AppError(`Le fichier dépasse la taille maximale de 10 Mo (taille actuelle : ${(file.size / 1024 / 1024).toFixed(1)} Mo)`, 400)
    }

    // Validation type par extension + MIME
    const ext = path.extname(file.name).toLowerCase()
    const typeByExt = ALLOWED_EXTENSIONS[ext]
    const typeByMime = ALLOWED_MIME_TYPES[file.type]
    const typeFichier = typeByExt || typeByMime

    if (!typeFichier) {
      throw new AppError(
        `Type de fichier non supporté (${ext || file.type}). Types acceptés : .txt, .md, .pdf, .docx, .doc`,
        400
      )
    }

    // Le nom et le type MIME viennent du navigateur : le contenu doit correspondre (un HTML renommé
    // en .pdf est refusé). Les fichiers texte (.txt, .md) n'ont pas de signature à contrôler.
    const buffer = Buffer.from(await file.arrayBuffer())
    const formatAttendu = FORMAT_ATTENDU[typeFichier]
    if (formatAttendu && !formatAccepte(buffer, [formatAttendu])) {
      throw new AppError(`Le contenu du fichier ne correspond pas à un fichier ${typeFichier}`, 400)
    }

    // Validation métadonnées
    const { value: meta, error: metaError } = validateDocumentData(documentCreateSchema, {
      titre,
      description,
      id_service,
    })
    if (metaError) throw new AppError(metaError, 400)

    // Upload vers Cloudinary
    // Les fichiers non-image (PDF, DOCX, etc.) sont uploadés en "raw"
    const isImage = file.type.startsWith("image/")
    const resourceType = isImage ? "image" : "raw"
    const publicId = uuidv4()
    const url = await uploadToCloudinary(buffer, "documentation", publicId, resourceType)

    const document = await prisma.documentService.create({
      data: {
        titre: meta.titre,
        description: meta.description || null,
        id_service: meta.id_service || null,
        nom_fichier: file.name,
        url_fichier: url,
        type_fichier: typeFichier as "TXT" | "MD" | "PDF" | "DOCX" | "DOC",
        taille_octets: file.size,
        id_createur: user.id_user,
      },
      include: {
        service: { select: { id_service: true, nom: true } },
        createur: { select: { id_user: true, nom: true, prenom: true } },
      },
    })

    return NextResponse.json(document, { status: 201 })
  } catch (error) {
    return handleApiError(error)
  }
}
