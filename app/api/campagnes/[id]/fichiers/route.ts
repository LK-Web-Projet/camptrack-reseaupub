import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { Prisma, TypeFichier } from "@prisma/client";

// GET /api/campagnes/[id]/fichiers - Lister les fichiers d'une campagne
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const campagneId = id;

    // Vérifier que la campagne existe
    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: campagneId },
      select: { id_campagne: true, nom_campagne: true }
    });

    if (!campagne) {
      throw new AppError("Campagne non trouvée", 404);
    }

    const { searchParams } = new URL(request.url);
    const typeFichier = searchParams.get('type');

    const where: Prisma.FichierCampagneWhereInput = { id_campagne: campagneId };
    if (typeFichier) {
      if (Object.values(TypeFichier).includes(typeFichier as TypeFichier)) {
        where.type_fichier = typeFichier as TypeFichier;
      } else {
        throw new AppError("Type de fichier invalide", 400);
      }
    }

    const fichiers = await prisma.fichierCampagne.findMany({
      where,
      select: {
        id_fichier: true,
        nom_fichier: true,
        description: true,
        type_fichier: true,
        lien_canva_drive: true,
        date_creation: true
      },
      orderBy: { date_creation: 'desc' }
    });

    const responseFichiers = fichiers.map(({ lien_canva_drive, ...rest }) => ({
      ...rest,
      url: lien_canva_drive
    }));

    return NextResponse.json({
      campagne: {
        id_campagne: campagne.id_campagne,
        nom_campagne: campagne.nom_campagne
      },
      fichiers: responseFichiers
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/campagnes/[id]/fichiers - Ajouter un fichier à une campagne
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.modification);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const campagneId = id;

    const body = await request.json();

    const { nom_fichier, description, lien_canva_drive, type_fichier } = body;

    if (!nom_fichier || !lien_canva_drive || !type_fichier) {
      throw new AppError("Nom, lien et type de fichier sont requis", 400);
    }

    // Vérifier que la campagne existe
    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: campagneId }
    });

    if (!campagne) {
      throw new AppError("Campagne non trouvée", 404);
    }

    // Vérifier que le type de fichier est valide
    const typesValides = ['RAPPORT_JOURNALIER', 'RAPPORT_FINAL', 'PIGE'];
    if (!typesValides.includes(type_fichier)) {
      throw new AppError("Type de fichier invalide", 400);
    }

    const fichier = await prisma.fichierCampagne.create({
      data: {
        id_campagne: campagneId,
        nom_fichier,
        description: description || null,
        lien_canva_drive,
        type_fichier
      },
      select: {
        id_fichier: true,
        nom_fichier: true,
        description: true,
        type_fichier: true,
        lien_canva_drive: true,
        date_creation: true
      }
    });

    const responseFichier = {
      id_fichier: fichier.id_fichier,
      nom_fichier: fichier.nom_fichier,
      description: fichier.description,
      type_fichier: fichier.type_fichier,
      url: fichier.lien_canva_drive,
      date_creation: fichier.date_creation
    };

    return NextResponse.json({
      message: "Fichier ajouté à la campagne avec succès",
      fichier: responseFichier
    }, { status: 201 });

  } catch (error) {
    return handleApiError(error);
  }
}