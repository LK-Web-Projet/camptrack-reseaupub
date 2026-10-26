import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import Joi from "joi";

// Validation schema for file addition
const fileAddSchema = Joi.object({
    files: Joi.array().items(
        Joi.object({
            url: Joi.string().uri().required(),
            nom: Joi.string().required(),
            type: Joi.string().optional().allow("", null)
        })
    ).required().min(1)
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
            data: value.files.map((file: { url: string, nom: string, type?: string }) => ({
                id_prestataire: prestataireId,
                url: file.url,
                nom: file.nom,
                type: file.type || null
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
