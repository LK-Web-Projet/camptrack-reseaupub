import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { clientCreateSchema, validateData } from "@/lib/validation/clientSchemas";
import { handleApiError, parsePagination, AppError } from "@/lib/utils/errorHandler";
import { ROLES } from "@/lib/permissions";

// GET /api/clients - Lister tous les clients
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.clients.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const { page, limit, skip } = parsePagination(searchParams.get('page'), searchParams.get('limit'));
    const search = searchParams.get('search') || '';


    // Construire le filtre de recherche
    const where = search
      ? {
        OR: [
          { nom: { contains: search, mode: 'insensitive' as const } },
          { prenom: { contains: search, mode: 'insensitive' as const } },
          { entreprise: { contains: search, mode: 'insensitive' as const } },
          { mail: { contains: search, mode: 'insensitive' as const } },
          { contact: { contains: search, mode: 'insensitive' as const } },
          { adresse: { contains: search, mode: 'insensitive' as const } },
        ],
      }
      : {};

    const [total, clients] = await Promise.all([
      prisma.client.count({ where }),
      prisma.client.findMany({
        where,
        select: {
          id_client: true,
          nom: true,
          prenom: true,
          entreprise: true,
          domaine_entreprise: true,
          adresse: true,
          contact: true,
          fonction_contact: true,
          commentaire: true,
          mail: true,
          type_client: true,
          id_client_proforma: true,
          created_at: true,
          updated_at: true,
          _count: {
            select: {
              campagnes: true
            }
          }
        },
        // Identifiant en second critère : ordre stable d'une page à l'autre
        orderBy: [{ created_at: 'desc' }, { id_client: 'desc' }],
        skip,
        take: limit
      })
    ]);

    return NextResponse.json({
      clients,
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

// POST /api/clients - Créer un nouveau client
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.clients.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();

    const validation = validateData(clientCreateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const { nom, prenom, entreprise, domaine_entreprise, adresse, contact, fonction_contact, commentaire, mail, type_client } = validation.data;

    // Vérifier si un client avec le même email existe déjà
    if (mail) {
      const existingClient = await prisma.client.findUnique({
        where: { mail }
      });

      if (existingClient) {
        throw new AppError("Un client avec cet email existe déjà", 409);
      }
    }

    const client = await prisma.client.create({
      data: {
        nom: nom || null,
        prenom: prenom || null,
        entreprise,
        domaine_entreprise: domaine_entreprise || null,
        adresse: adresse || null,
        contact: contact || null,
        fonction_contact: fonction_contact || null,
        commentaire: commentaire || null,
        mail: mail || null,
        type_client
      },
      select: {
        id_client: true,
        nom: true,
        prenom: true,
        entreprise: true,
        domaine_entreprise: true,
        adresse: true,
        contact: true,
        fonction_contact: true,
        commentaire: true,
        mail: true,
        type_client: true,
        created_at: true
      }
    });

    return NextResponse.json({
      message: "Client créé avec succès",
      client
    }, { status: 201 });

  } catch (error) {
    return handleApiError(error);
  }
}