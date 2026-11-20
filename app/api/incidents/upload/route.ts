import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { formatAccepte, FORMATS_IMAGE_WEB } from "@/lib/utils/uploadValidation";

const MAX_SIZE = 10 * 1024 * 1024; // 10 Mo

export async function POST(request: NextRequest) {
    try {
        const authCheck = await requireRoles(request, ROLES.incidents.ecriture);
        if (!authCheck.ok) return authCheck.response;

        const formData = await request.formData();
        const file = formData.get("file") as File | null;

        if (!file) {
            return NextResponse.json({ message: "Aucun fichier n'a été fourni" }, { status: 400 });
        }

        // Validation du type MIME
        const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        if (!ALLOWED_TYPES.includes(file.type)) {
            return NextResponse.json({ message: "Le fichier doit être une image" }, { status: 400 });
        }

        if (file.size > MAX_SIZE) {
            return NextResponse.json({ message: "L'image ne doit pas dépasser 10 Mo" }, { status: 400 });
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        // Le type MIME est déclaré par le client : on vérifie aussi le contenu réel.
        if (!formatAccepte(buffer, FORMATS_IMAGE_WEB)) {
            return NextResponse.json({ message: "Le contenu du fichier n'est pas une image valide" }, { status: 400 });
        }
        const publicId = uuidv4();
        const url = await uploadToCloudinary(buffer, 'incidents', publicId, 'image');

        return NextResponse.json({
            message: "Image uploadée avec succès",
            url
        }, { status: 201 });

    } catch (error) {
        console.error("Upload error:", error);
        const message = error instanceof Error ? error.message : "Erreur inconnue lors de l'upload.";
        return NextResponse.json({ message: "Erreur lors de l'upload du fichier.", error: message }, { status: 500 });
    }
}
