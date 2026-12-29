import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { lieuCreateSchema, validateData } from "@/lib/validation/lieuSchemas";
import { handleApiError, parsePagination, AppError } from "@/lib/utils/errorHandler";
import { ROLES } from "@/lib/permissions";
import { toTitleCase } from "@/lib/utils/itineraireFormat";

// GET /api/lieux - Lister tous les lieux
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.lieux.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const { page, limit, skip } = parsePagination(searchParams.get('page'), searchParams.get('limit'));
    
    
    const search = searchParams.get('search') || '';
    

    // Construire le filtre de recherche
    const where = search
      ? {
        OR: [
          { nom: { contains: search, mode: 'insensitive' as const } },
          { ville: { contains: search, mode: 'insensitive' as const } },
        ],
      }
      : {};

    // Compter le total et récupérer les lieux en parallèle
    const [total, lieux] = await Promise.all([
      prisma.lieu.count({ where }),
      prisma.lieu.findMany({
        where,
        select: {
          id_lieu: true,
          nom: true,
          ville: true,
          type: true,
          created_at: true,
          _count: {
            select: {
              campagnes: true
            }
          }
        },
        // Identifiant en second critère : ordre stable d'une page à l'autre
        orderBy: [{ created_at: 'desc' }, { id_lieu: 'desc' }],
        skip,
        take: limit
      })
    ]);

    return NextResponse.json({
      lieux,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/lieux - Créer un nouveau lieu
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.lieux.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();

    const validation = validateData(lieuCreateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const nom = toTitleCase(validation.data.nom);
    const ville = toTitleCase(validation.data.ville);
    const { type } = validation.data;

    // Vérifier si un lieu avec le même nom et ville existe déjà
    const existingLieu = await prisma.lieu.findFirst({
      where: {
        nom: {
          equals: nom,
          mode: 'insensitive'
        },
        ville: {
          equals: ville,
          mode: 'insensitive'
        }
      }
    });

    if (existingLieu) {
      throw new AppError("Un lieu avec ce nom et cette ville existe déjà", 409);
    }

    const lieu = await prisma.lieu.create({
      data: {
        nom,
        ville,
        type: type || null
      },
      select: {
        id_lieu: true,
        nom: true,
        ville: true,
        type: true,
        created_at: true
      }
    });

    return NextResponse.json({
      message: "Lieu créé avec succès",
      lieu
    }, { status: 201 });

  } catch (error) {
    return handleApiError(error);
  }
}