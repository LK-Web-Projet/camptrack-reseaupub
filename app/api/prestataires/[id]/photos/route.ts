import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import Joi from "joi";

// Validation schema for photo addition
const photoAddSchema = Joi.object({
    photos: Joi.array().items(Joi.string().uri()).required().min(1)
});

// GET /api/prestataires/[id]/photos - Récupérer les photos d'un prestataire
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authCheck = await requireRoles(request, ROLES.prestataires.lecture);
        if (!authCheck.ok) return authCheck.response;

        const { id } = await params;
        const prestataireId = id;

        const existingPrestataire = await prisma.prestataire.findUnique({
            where: { id_prestataire: prestataireId }
        });

        if (!existingPrestataire) {
            throw new AppError("Prestataire non trouvé", 404);
        }

        const photos = await prisma.prestatairePhoto.findMany({
            where: { id_prestataire: prestataireId },
            orderBy: { created_at: "desc" }
        });

        return NextResponse.json(photos);

    } catch (error) {
        return handleApiError(error);
    }
}

// POST /api/prestataires/[id]/photos - Ajouter des photos à un prestataire existant
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authCheck = await requireRoles(request, ROLES.prestataires.lecture);
        if (!authCheck.ok) return authCheck.response;

        const { id } = await params;
        const prestataireId = id;

        const body = await request.json();

        const { error, value } = photoAddSchema.validate(body);
        if (error) {
            throw new AppError(error.details[0].message, 400);
        }

        const existingPrestataire = await prisma.prestataire.findUnique({
            where: { id_prestataire: prestataireId }
        });

        if (!existingPrestataire) {
            throw new AppError("Prestataire non trouvé", 404);
        }

        // Create photos
        await prisma.prestatairePhoto.createMany({
            data: value.photos.map((url: string) => ({
                id_prestataire: prestataireId,
                url: url
            }))
        });

        const updatedPhotos = await prisma.prestatairePhoto.findMany({
            where: { id_prestataire: prestataireId },
            orderBy: { created_at: "desc" }
        });

        return NextResponse.json({
            message: "Photos ajoutées avec succès",
            photos: updatedPhotos
        });

    } catch (error) {
        return handleApiError(error);
    }
}
