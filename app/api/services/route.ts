import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { serviceCreateSchema, validateData } from "@/lib/validation/serviceSchemas";
import { handleApiError, parsePagination, AppError } from "@/lib/utils/errorHandler";
import { ROLES } from "@/lib/permissions";
import { genererCodeService, creerAvecCodeServiceUnique } from "@/lib/business/serviceCode";
import { normaliserFamille } from "@/lib/business/familleService";

// GET /api/services - Lister tous les services
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.services.lecture);

    if (!authCheck.ok) return authCheck.response;

    // Récupérer les query params
    const { searchParams } = new URL(request.url);
    const { page, limit, skip } = parsePagination(searchParams.get('page'), searchParams.get('limit'));
    
    
    const search = searchParams.get('search') || '';
    

    // Construire le filtre de recherche
    const where = search
      ? {
        OR: [
          { nom: { contains: search, mode: 'insensitive' as const } },
          { description: { contains: search, mode: 'insensitive' as const } },
          { code: { contains: search, mode: 'insensitive' as const } },
        ],
      }
      : {};

    // Compter le total et récupérer les services en parallèle
    const [total, services] = await Promise.all([
      prisma.service.count({ where }),
      prisma.service.findMany({
        where,
        select: {
          id_service: true,
          code: true,
          famille: true,
          nom: true,
          description: true,
          image_couverture: true,
          mode_rapport: true,
          necessite_vehicule: true,
          tarif_journalier_superviseur: true,
          created_at: true,
          _count: {
            select: {
              campagnes: true,
              prestataires: true
            }
          }
        },
        // Identifiant en second critère : ordre stable d'une page à l'autre
        orderBy: [{ created_at: 'desc' }, { id_service: 'desc' }],
        skip,
        take: limit
      })
    ]);

    return NextResponse.json({
      services,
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

// POST /api/services - Créer un nouveau service
export async function POST(request: NextRequest) {
  try {
    // Vérifier que c'est un admin
    const authCheck = await requireRoles(request, ROLES.services.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();

    // Validation des données
    const validation = validateData(serviceCreateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const { nom, description, image_couverture, famille, tarif_journalier_superviseur } = validation.data;

    // Vérifier si un service avec le même nom existe déjà
    const existingService = await prisma.service.findFirst({
      where: {
        nom: {
          equals: nom,
          mode: 'insensitive'
        }
      }
    });

    if (existingService) {
      throw new AppError("Un service avec ce nom existe déjà", 409);
    }

    // Créer le service
    const service = await creerAvecCodeServiceUnique(async () => prisma.service.create({
      data: {
        code: await genererCodeService(prisma),
        famille: normaliserFamille(famille),
        nom,
        description: description || null,
        image_couverture: image_couverture || null,
        tarif_journalier_superviseur: tarif_journalier_superviseur ?? 0
      },
      select: {
        id_service: true,
        code: true,
        famille: true,
        nom: true,
        description: true,
        image_couverture: true,
        tarif_journalier_superviseur: true,
        created_at: true
      }
    }));

    return NextResponse.json({
      message: "Service créé avec succès",
      service
    }, { status: 201 });

  } catch (error) {
    return handleApiError(error);
  }
}