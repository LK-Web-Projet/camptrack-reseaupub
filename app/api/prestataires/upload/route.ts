import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { formatAccepte, FORMATS_IMAGE, FORMATS_DOCUMENT, type FormatFichier } from "@/lib/utils/uploadValidation";

const MAX_SIZE = 10 * 1024 * 1024; // 10 Mo

const EXTENSIONS_DOCUMENT: Partial<Record<FormatFichier, string[]>> = {
    "pdf": [".pdf"],
    "office-ooxml": [".docx", ".xlsx", ".pptx"],
    "office-ancien": [".doc", ".xls", ".ppt"],
};

export async function POST(request: NextRequest) {
    try {
        const authCheck = await requireRoles(request, ROLES.prestataires.lecture);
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

        // L'extension du nom d'origine n'est gardée que si elle correspond au format détecté : un PDF
        // renommé en "x.html" serait sinon servi comme page HTML. Word, Excel et PowerPoint ont la même
        // signature, d'où plusieurs extensions admises par format (la première sert par défaut).
        const extensionNom = file.name?.includes(".") ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase() : "";
        const admises = EXTENSIONS_DOCUMENT[format] ?? [];
        const extension = admises.includes(extensionNom) ? extensionNom : (admises[0] ?? "");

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
