import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { formatAccepte, FORMATS_IMAGE, type FormatFichier } from "@/lib/utils/uploadValidation";

const MAX_SIZE = 10 * 1024 * 1024; // 10 Mo

const FORMATS_DOCUMENT_FACTURE: FormatFichier[] = ["pdf"];

export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.paiements.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ message: "Aucun fichier n'a été fourni" }, { status: 400 });
    }

    if (file.size > MAX_SIZE) {
      return NextResponse.json({ message: "Le fichier ne doit pas dépasser 10 Mo" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const format = formatAccepte(buffer, [...FORMATS_IMAGE, ...FORMATS_DOCUMENT_FACTURE]);
    if (!format) {
      return NextResponse.json({
        message: "Type de fichier non supporté. Sont acceptés : PDF et images (JPEG, PNG, WebP)",
      }, { status: 400 });
    }

    const isImage = FORMATS_IMAGE.includes(format);
    const folder = "factures";
    const resourceType = isImage ? "image" : "raw";
    const publicId = isImage ? uuidv4() : `${uuidv4()}.pdf`;

    const url = await uploadToCloudinary(
      buffer,
      folder,
      publicId,
      resourceType,
      format === "heic" ? "jpg" : undefined
    );

    return NextResponse.json({
      message: "Facture uploadée avec succès",
      url,
    }, { status: 201 });
  } catch (error) {
    console.error("Upload facture error:", error);
    const message = error instanceof Error ? error.message : "Erreur inconnue lors de l'upload.";
    return NextResponse.json({ message: "Erreur lors de l'upload du fichier.", error: message }, { status: 500 });
  }
}

