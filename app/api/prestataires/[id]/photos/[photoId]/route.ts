import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { unlink } from "fs/promises";
import path from "path";

// DELETE /api/prestataires/[id]/photos/[photoId] - Supprimer une photo d'un prestataire
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; photoId: string }> }
) {
    try {
        const authCheck = await requireRoles(request, ROLES.prestataires.ecriture);
        if (!authCheck.ok) return authCheck.response;

        const { id, photoId } = await params;
        const prestataireId = id;

        // Vérifier que le prestataire existe
        const existingPrestataire = await prisma.prestataire.findUnique({
            where: { id_prestataire: prestataireId }
        });

        if (!existingPrestataire) {
            throw new AppError("Prestataire non trouvé", 404);
        }

        // Vérifier que la photo existe et appartient au prestataire
        const photo = await prisma.prestatairePhoto.findUnique({
            where: { id_photo: photoId }
        });

        if (!photo) {
            throw new AppError("Photo non trouvée", 404);
        }

        if (photo.id_prestataire !== prestataireId) {
            throw new AppError("Cette photo n'appartient pas à ce prestataire", 403);
        }

        // Supprimer le fichier physique si l'URL est locale
        if (photo.url && photo.url.startsWith("/uploads/")) {
            try {
                const filePath = path.join(process.cwd(), "public", photo.url);
                await unlink(filePath);
            } catch (fileError) {
                // Log l'erreur mais continue la suppression en base de données
                console.error("Erreur lors de la suppression du fichier physique:", fileError);
            }
        }

        // Supprimer la photo de la base de données
        await prisma.prestatairePhoto.delete({
            where: { id_photo: photoId }
        });

        return NextResponse.json({
            message: "Photo supprimée avec succès"
        });

    } catch (error) {
        return handleApiError(error);
    }
}
