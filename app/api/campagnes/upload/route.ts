import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { formatAccepte, FORMATS_IMAGE_WEB } from "@/lib/utils/uploadValidation";

/**
 * POST /api/campagnes/upload
 * Upload d'images pour les photos officielles de campagne (panneaux installés)
 * Distinct de /api/materiels-cases/upload qui est pour les vérifications matérielles
 */
export async function POST(request: NextRequest) {
    try {
        const authCheck = await requireRoles(request, ROLES.prestataires.ecriture);
        if (!authCheck.ok) return authCheck.response;

        const formData = await request.formData();
        const file = formData.get("file") as File | null;

        if (!file) {
            throw new AppError("Aucun fichier n'a été fourni", 400);
        }

        // Validation du type MIME
        const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        if (!ALLOWED_TYPES.includes(file.type)) {
            throw new AppError("Le fichier doit être une image", 400);
        }

        // Validation de la taille (max 5MB)
        const maxSize = 5 * 1024 * 1024; // 5MB
        if (file.size > maxSize) {
            throw new AppError("L'image ne doit pas dépasser 5MB", 400);
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        // Le type MIME est déclaré par le client : on vérifie aussi le contenu réel.
        if (!formatAccepte(buffer, FORMATS_IMAGE_WEB)) {
            throw new AppError("Le contenu du fichier n'est pas une image valide", 400);
        }
        const publicId = uuidv4();
        const url = await uploadToCloudinary(buffer, 'campagnes', publicId, 'image');

        return NextResponse.json({
            message: "Photo de campagne uploadée avec succès",
            url
        }, { status: 201 });

    } catch (error) {
        return handleApiError(error);
    }
}
