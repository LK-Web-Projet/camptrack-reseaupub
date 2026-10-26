import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { requireAuth } from "@/lib/middleware/authMiddleware";
import { formatAccepte, FORMATS_IMAGE, FORMATS_DOCUMENT } from "@/lib/utils/uploadValidation";

const MAX_SIZE = 10 * 1024 * 1024; // 10 Mo

export async function POST(request: NextRequest) {
    try {
        const authCheck = await requireAuth(request);
        if (!authCheck.ok) return authCheck.response;

        const formData = await request.formData();
        const file = formData.get("file") as File | null;

        if (!file) {
            return NextResponse.json({ message: "Aucun fichier n'a été fourni" }, { status: 400 });
        }

        if (file.size > MAX_SIZE) {
            return NextResponse.json({ message: "Le fichier ne doit pas dépasser 10 Mo" }, { status: 400 });
        }

        // Type vérifié sur le contenu réel et non sur file.type (déclaré par le client) : l'ancien
        // test `file.type.startsWith("image/")` laissait passer un SVG contenant du script.
        const buffer = Buffer.from(await file.arrayBuffer());
        const format = formatAccepte(buffer, [...FORMATS_IMAGE, ...FORMATS_DOCUMENT]);
        if (!format) {
            return NextResponse.json({
                message: "Type de fichier non supporté. Sont acceptés : Images (JPEG, PNG, WebP, GIF, HEIC), PDF, Word, Excel"
            }, { status: 400 });
        }

        // Définir le sous-dossier selon le type
        const isImage = FORMATS_IMAGE.includes(format);
        const folder = isImage ? "prestataires/photos" : "prestataires/files";
        // Les documents non-image sont uploadés en tant que "raw" sur Cloudinary
        const resourceType = isImage ? "image" : "raw";

        let extension = "";
        if (file.name && file.name.lastIndexOf(".") !== -1) {
            extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
        } else if (!isImage) {
            if (format === "pdf") extension = ".pdf";
            else if (format === "office-ooxml") extension = ".docx";
            else if (format === "office-ancien") extension = ".doc";
        }

        const publicId = isImage ? uuidv4() : `${uuidv4()}${extension}`;
        // HEIC converti en JPEG par Cloudinary : sinon l'URL pointe vers un .heic illisible par Chrome et par le PDF.
        const url = await uploadToCloudinary(buffer, folder, publicId, resourceType, format === "heic" ? "jpg" : undefined);

        return NextResponse.json({
            message: "Fichier uploadé avec succès",
            url
        }, { status: 201 });

    } catch (error) {
        console.error("Upload error:", error);
        const message = error instanceof Error ? error.message : "Erreur inconnue lors de l'upload.";
        return NextResponse.json({ message: "Erreur lors de l'upload du fichier.", error: message }, { status: 500 });
    }
}
