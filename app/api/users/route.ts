import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/middleware/authMiddleware";
import { userCreateSchema, validateData } from "@/lib/validation/schemas";
import { handleApiError, parsePagination, AppError } from "@/lib/utils/errorHandler";
import { invalidatePermissionsCache } from "@/lib/rbac/service";
import { UserType } from "@prisma/client";

type RegisterData = {
  email: string;
  password: string;
  nom: string;
  prenom: string;
  type_user: string;
  role_id?: string;
  contact?: string;
  nom_utilisateur?: string;
};

const VALID_ENUM_TYPES = ['ADMIN', 'SUPERVISEUR_CAMPAGNE', 'CONTROLEUR', 'OPERATIONNEL', 'EQUIPE', 'COMPTABLE'];

// GET /api/users - Lister tous les utilisateurs (ADMIN seulement)
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAdmin(request);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const { page, limit, skip } = parsePagination(searchParams.get('page'), searchParams.get('limit'));
    const search = searchParams.get('search') || '';
    const type = searchParams.get('type') || '';

    // Construire le filtre
    const where: Record<string, unknown> = {};
    if (type) {
      where.OR = [
        { type_user: type as any },
        { role: { code: type } },
      ];
    }
    if (search) {
      where.OR = [
        { nom: { contains: search, mode: 'insensitive' } },
        { prenom: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { contact: { contains: search, mode: 'insensitive' } },
        { nom_utilisateur: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: {
          id_user: true,
          email: true,
          nom: true,
          prenom: true,
          type_user: true,
          role_id: true,
          role: {
            select: {
              id_role: true,
              code: true,
              nom: true,
              is_active: true,
              is_system: true,
            },
          },
          contact: true,
          nom_utilisateur: true,
          is_active: true,
          created_at: true,
          updated_at: true,
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    const formattedUsers = users.map((u) => ({
      ...u,
      type_user: u.role?.code || u.type_user,
      role_nom: u.role?.nom || u.type_user,
    }));

    return NextResponse.json({
      users: formattedUsers,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/users - Créer un nouvel utilisateur (ADMIN seulement)
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireAdmin(request);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();

    const validation = validateData<RegisterData>(userCreateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const { email, password, nom, prenom, type_user, role_id, contact } = validation.data;

    // Vérifier si l'email existe déjà
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new AppError("Un utilisateur avec cet email existe déjà", 409);
    }

    // Résoudre le rôle associé
    let resolvedRole = null;
    if (role_id) {
      resolvedRole = await prisma.role.findUnique({ where: { id_role: role_id } });
    }
    if (!resolvedRole && type_user) {
      resolvedRole = await prisma.role.findUnique({ where: { code: type_user } });
    }

    // Déterminer la valeur pour l'enum type_user Postgres
    let enumTypeUser: UserType = UserType.EQUIPE;
    if (resolvedRole && VALID_ENUM_TYPES.includes(resolvedRole.code)) {
      enumTypeUser = resolvedRole.code as UserType;
    } else if (VALID_ENUM_TYPES.includes(type_user)) {
      enumTypeUser = type_user as UserType;
    }

    // Hasher le mot de passe
    const { hashPassword } = await import('@/lib/auth/hash');
    const hashedPassword = await hashPassword(password);

    // Créer l'utilisateur
    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        nom,
        prenom,
        type_user: enumTypeUser,
        role_id: resolvedRole ? resolvedRole.id_role : null,
        contact: contact || "",
        nom_utilisateur: email.split('@')[0],
      },
      select: {
        id_user: true,
        email: true,
        nom: true,
        prenom: true,
        type_user: true,
        role_id: true,
        role: {
          select: {
            id_role: true,
            code: true,
            nom: true,
            is_active: true,
          },
        },
        contact: true,
        nom_utilisateur: true,
        is_active: true,
        created_at: true,
        updated_at: true,
      },
    });

    invalidatePermissionsCache(user.id_user);

    return NextResponse.json(
      {
        message: "Utilisateur créé avec succès",
        user: {
          ...user,
          type_user: user.role?.code || user.type_user,
          role_nom: user.role?.nom,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
