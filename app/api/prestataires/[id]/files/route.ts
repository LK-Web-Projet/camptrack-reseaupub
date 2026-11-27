import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import Joi from "joi";
import { fichierPrestataireSchema, versDateExpiration, type FichierPrestataireInput } from "@/lib/validation/prestataireSchemas";

// Validation schema for file addition
const fileAddSchema = Joi.object({
    files: Joi.array().items(fichierPrestataireSchema).required().min(1).max(50)
});

// GET /api/prestataires/[id]/files - Récupérer les fichiers d'un prestataire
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

        const files = await prisma.prestataireFichier.findMany({
            where: { id_prestataire: prestataireId },
            orderBy: { created_at: "desc" }
        });

        return NextResponse.json(files);

    } catch (error) {
        return handleApiError(error);
    }
}

// POST /api/prestataires/[id]/files - Ajouter des fichiers à un prestataire existant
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

        const { error, value } = fileAddSchema.validate(body);
        if (error) {
            throw new AppError(error.details[0].message, 400);
        }

        const existingPrestataire = await prisma.prestataire.findUnique({
            where: { id_prestataire: prestataireId }
        });

        if (!existingPrestataire) {
            throw new AppError("Prestataire non trouvé", 404);
        }

        // Create files
        await prisma.prestataireFichier.createMany({
            data: (value.files as FichierPrestataireInput[]).map((file) => ({
                id_prestataire: prestataireId,
                url: file.url,
                nom: file.nom,
                type: file.type || null,
                date_expiration: versDateExpiration(file.date_expiration)
            }))
        });

        const updatedFiles = await prisma.prestataireFichier.findMany({
            where: { id_prestataire: prestataireId },
            orderBy: { created_at: "desc" }
        });

        return NextResponse.json({
            message: "Fichiers ajoutés avec succès",
            files: updatedFiles
        });

    } catch (error) {
        return handleApiError(error);
    }
}
