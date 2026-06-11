import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// GET /api/campagnes/[id]/fichiers/[fichierId] - Récupérer un fichier spécifique
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; fichierId: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id, fichierId } = await params; 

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
    const authCheck = await requireRoles(request, ROLES.campagnes.modification);
    if (!authCheck.ok) return authCheck.response;

    const { id, fichierId } = await params; 

    const fichier = await prisma.fichierCampagne.findUnique({
      where: { 
        id_fichier: fichierId,
        id_campagne: id 
      }
    });

    if (!fichier) {
      throw new AppError("Fichier non trouvé", 404);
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