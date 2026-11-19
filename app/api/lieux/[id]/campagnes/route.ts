import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, parsePagination, AppError } from "@/lib/utils/errorHandler";
import { Prisma, CampagneStatus } from "@prisma/client";
import { filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes";

// GET /api/lieux/[id]/campagnes - Lister les campagnes d'un lieu
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const lieuId = id;

    const lieu = await prisma.lieu.findUnique({
      where: { id_lieu: lieuId },
      select: { id_lieu: true, nom: true, ville: true }
    });

    if (!lieu) {
      throw new AppError("Lieu non trouvé", 404);
    }

    const { searchParams } = new URL(request.url);
    const { page, limit, skip } = parsePagination(searchParams.get('page'), searchParams.get('limit'));
    
    
    
    const status = searchParams.get('status');

    const where: Prisma.CampagneWhereInput = { id_lieu: lieuId };
    if (status) {
      if (Object.values(CampagneStatus).includes(status as CampagneStatus)) {
        where.status = status as CampagneStatus;
      }
    }

    // Superviseur (rôle restreint) : uniquement ses campagnes, actuelles ou passées
    where.AND = [filtreCampagnesVisibles(authCheck.user)];
    const total = await prisma.campagne.count({ where });

    const campagnes = await prisma.campagne.findMany({
      where,
      select: {
        id_campagne: true,
        nom_campagne: true,
        description: true,
        objectif: true,
        type_campagne: true,
        date_debut: true,
        date_fin: true,
        status: true,
        date_creation: true,
        client: {
          select: {
            nom: true,
            prenom: true,
            entreprise: true
          }
        },
        service: {
          select: {
            nom: true
          }
        },
        _count: {
          select: {
            affectations: true,
            fichiers: true
          }
        }
      },
      orderBy: { date_debut: 'desc' },
      skip,
      take: limit
    });

    return NextResponse.json({
      lieu: {
        id_lieu: lieu.id_lieu,
        nom: lieu.nom,
        ville: lieu.ville
      },
      campagnes,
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