import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCampagneEcriture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { unlink } from "fs/promises";
import path from "path";

// DELETE /api/campagnes/[id]/prestataires/[prestataireId]/photo - Supprimer l'image d'affiche d'une affectation
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; prestataireId: string }> }
) {
    try {
        const { id, prestataireId } = await params;
        const authCheck = await requireCampagneEcriture(request, id, ROLES.prestataires.ecriture);
        if (!authCheck.ok) return authCheck.response;
        const campagneId = id;

        // Vérifier que la campagne existe
        const existingCampagne = await prisma.campagne.findUnique({
            where: { id_campagne: campagneId }
        });

        if (!existingCampagne) {
            throw new AppError("Campagne non trouvée", 404);
        }

        // Vérifier que l'affectation existe
        const affectation = await prisma.prestataireCampagne.findUnique({
            where: {
                id_campagne_id_prestataire: {
                    id_campagne: campagneId,
                    id_prestataire: prestataireId
                }
            }
        });

        if (!affectation) {
            throw new AppError("Affectation non trouvée", 404);
        }

        if (!affectation.image_affiche) {
            throw new AppError("Aucune image d'affiche à supprimer", 400);
        }

        // Supprimer le fichier physique si l'URL est locale
        if (affectation.image_affiche.startsWith("/uploads/")) {
            try {
                const filePath = path.join(process.cwd(), "public", affectation.image_affiche);
                await unlink(filePath);
            } catch (fileError) {
                // Log l'erreur mais continue la suppression en base de données
                console.error("Erreur lors de la suppression du fichier physique:", fileError);
            }
        }

        // Supprimer l'image d'affiche (mettre à null)
        await prisma.prestataireCampagne.update({
            where: {
                id_campagne_id_prestataire: {
                    id_campagne: campagneId,
                    id_prestataire: prestataireId
                }
            },
            data: {
                image_affiche: null
            }
        });

        return NextResponse.json({
            message: "Image d'affiche supprimée avec succès"
        });

    } catch (error) {
        return handleApiError(error);
    }
}
