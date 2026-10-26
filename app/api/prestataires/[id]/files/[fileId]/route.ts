import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { deleteFromCloudinary } from "@/lib/cloudinary";
import { unlink } from "fs/promises";
import path from "path";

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

        // Supprimer de Cloudinary si l'URL est Cloudinary
        if (file.url && file.url.includes("cloudinary.com")) {
            try {
                await deleteFromCloudinary(file.url, "raw");
            } catch (cloudErr) {
                console.warn("Échec suppression Cloudinary fichier:", cloudErr);
            }
        }

        // Supprimer le fichier physique si l'URL est locale
        if (file.url && file.url.startsWith("/uploads/")) {
            try {
                const filePath = path.join(process.cwd(), "public", file.url);
                await unlink(filePath);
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
