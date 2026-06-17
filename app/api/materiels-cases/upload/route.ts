import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { requireAuth } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

export async function POST(request: NextRequest) {
    try {
        const authCheck = await requireAuth(request);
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

        const buffer = Buffer.from(await file.arrayBuffer());
        const publicId = uuidv4();
        const url = await uploadToCloudinary(buffer, 'materiels-cases', publicId, 'image');

        return NextResponse.json({
            message: "Image uploadée avec succès",
            url
        }, { status: 201 });

    } catch (error) {
        return handleApiError(error);
    }
}
