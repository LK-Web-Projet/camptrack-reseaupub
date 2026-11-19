import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cloudinary } from "@/lib/cloudinary";
import { requireCampagneEcriture, requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// GET /api/campagnes/[id]/fichiers/[fichierId] - Récupérer un fichier spécifique
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; fichierId: string }> }
) {
  try {
    const { id, fichierId } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;
 

    const fichier = await prisma.fichierCampagne.findUnique({
      where: { 
        id_fichier: fichierId,
        id_campagne: id 
      },
      select: {
        id_fichier: true,
        nom_fichier: true,
        description: true,
        type_fichier: true,
        type_autre: true,
        lien_canva_drive: true,
        date_creation: true,
        campagne: {
          select: {
            nom_campagne: true
          }
        }
      }
    });

    if (!fichier) {
      throw new AppError("Fichier non trouvé", 404);
    }

    const responseFichier = {
      id_fichier: fichier.id_fichier,
      nom_fichier: fichier.nom_fichier,
      description: fichier.description,
      type_fichier: fichier.type_fichier,
      type_autre: fichier.type_autre,
      url: fichier.lien_canva_drive,
      date_creation: fichier.date_creation,
      campagne: fichier.campagne
    };

    return NextResponse.json({ fichier: responseFichier });

  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/campagnes/[id]/fichiers/[fichierId] - Supprimer un fichier
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; fichierId: string }> }
) {
  try {
    const { id, fichierId } = await params;
    const authCheck = await requireCampagneEcriture(request, id, ROLES.campagnes.modification);
    if (!authCheck.ok) return authCheck.response;

    const fichier = await prisma.fichierCampagne.findUnique({
      where: { 
        id_fichier: fichierId,
        id_campagne: id 
      }
    });

    if (!fichier) {
      throw new AppError("Fichier non trouvé", 404);
    }

    // Supprimer le fichier du stockage s'il a été téléversé sur Cloudinary (un lien externe
    // Canva/Drive n'est pas concerné). Les fichiers "raw" gardent leur extension dans le public_id.
    // On ignore les erreurs de stockage pour ne pas bloquer la suppression de la ligne.
    const match = fichier.lien_canva_drive.match(/res\.cloudinary\.com\/[^/]+\/(image|raw|video)\/upload\/(?:v\d+\/)?(.+)$/);
    if (match) {
      const resourceType = match[1];
      const publicId = decodeURIComponent(resourceType === "raw" ? match[2] : match[2].replace(/\.[^.]+$/, ""));
      try {
        await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
      } catch (storageErr) {
        console.warn("Impossible de supprimer le fichier du stockage :", storageErr);
      }
    }

    await prisma.fichierCampagne.delete({
      where: { 
        id_fichier: fichierId 
      }
    });

    return NextResponse.json({
      message: "Fichier supprimé avec succès"
    });

  } catch (error) {
    return handleApiError(error);
  }
}