import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { deleteFromCloudinary, urlLectureCloudinary } from "@/lib/cloudinary";
import { unlink } from "fs/promises";
import path from "path";
import Joi from "joi";
import { dateExpirationSchema, versDateExpiration } from "@/lib/validation/prestataireSchemas";

// GET /api/prestataires/[id]/files/[fileId] - URL pour ouvrir un document du prestataire. Les PDF
// stockés sur Cloudinary répondent 401 par leur URL publique : lien signé valable 10 minutes.
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; fileId: string }> }
) {
    try {
        const authCheck = await requireRoles(request, ROLES.prestataires.lecture);
        if (!authCheck.ok) return authCheck.response;

        const { id, fileId } = await params;
        const file = await prisma.prestataireFichier.findUnique({
            where: { id_fichier: fileId },
            select: { id_prestataire: true, url: true },
        });
        if (!file || file.id_prestataire !== id) {
            throw new AppError("Fichier non trouvé", 404);
        }

        return NextResponse.json({ url: urlLectureCloudinary(file.url) });
    } catch (error) {
        return handleApiError(error);
    }
}

// PATCH /api/prestataires/[id]/files/[fileId] - Modifier la date d'expiration d'un document
// Body : { date_expiration: "AAAA-MM-JJ" | null }
export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; fileId: string }> }
) {
    try {
        const authCheck = await requireRoles(request, ROLES.prestataires.ecriture);
        if (!authCheck.ok) return authCheck.response;

        const { id, fileId } = await params;
        const body = await request.json().catch(() => ({}));
        const { error, value } = Joi.object({ date_expiration: dateExpirationSchema.required() })
            .validate(body);
        if (error) throw new AppError(error.details[0].message, 400);

        const file = await prisma.prestataireFichier.findUnique({
            where: { id_fichier: fileId },
            select: { id_prestataire: true },
        });
        if (!file || file.id_prestataire !== id) {
            throw new AppError("Fichier non trouvé", 404);
        }

        const fichier = await prisma.prestataireFichier.update({
            where: { id_fichier: fileId },
            data: { date_expiration: versDateExpiration(value.date_expiration) },
        });

        return NextResponse.json({ message: "Date d'expiration mise à jour", fichier });
    } catch (error) {
        return handleApiError(error);
    }
}

// DELETE /api/prestataires/[id]/files/[fileId] - Supprimer un fichier d'un prestataire
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; fileId: string }> }
) {
    try {
        const authCheck = await requireRoles(request, ROLES.prestataires.ecriture);
        if (!authCheck.ok) return authCheck.response;

        const { id, fileId } = await params;
        const prestataireId = id;

        // Vérifier que le prestataire existe
        const existingPrestataire = await prisma.prestataire.findUnique({
            where: { id_prestataire: prestataireId }
        });

        if (!existingPrestataire) {
            throw new AppError("Prestataire non trouvé", 404);
        }

        // Vérifier que le fichier existe et appartient au prestataire
        const file = await prisma.prestataireFichier.findUnique({
            where: { id_fichier: fileId }
        });

        if (!file) {
            throw new AppError("Fichier non trouvé", 404);
        }

        if (file.id_prestataire !== prestataireId) {
            throw new AppError("Ce fichier n'appartient pas à ce prestataire", 403);
        }

        // Supprimer de Cloudinary si l'URL est Cloudinary. Une image envoyée comme document est
        // stockée en "image", les PDF/Word en "raw" : le type se lit dans l'URL.
        if (file.url && file.url.includes("cloudinary.com")) {
            try {
                const resourceType = file.url.includes("/image/upload/") ? "image" : "raw";
                await deleteFromCloudinary(file.url, resourceType);
            } catch (cloudErr) {
                console.warn("Échec suppression Cloudinary fichier:", cloudErr);
            }
        }

        // Supprimer le fichier physique si l'URL est locale
        if (file.url && file.url.startsWith("/uploads/")) {
            try {
                // Refuse une URL du type "/uploads/../../.env" qui sortirait du dossier public/uploads.
                const dossierUploads = path.join(process.cwd(), "public", "uploads");
                const filePath = path.join(process.cwd(), "public", file.url);
                if (filePath.startsWith(dossierUploads + path.sep)) {
                    await unlink(filePath);
                }
            } catch (fileError) {
                console.error("Erreur lors de la suppression du fichier physique:", fileError);
            }
        }

        // Supprimer le fichier de la base de données
        await prisma.prestataireFichier.delete({
            where: { id_fichier: fileId }
        });

        return NextResponse.json({
            message: "Fichier supprimé avec succès"
        });

    } catch (error) {
        return handleApiError(error);
    }
}
