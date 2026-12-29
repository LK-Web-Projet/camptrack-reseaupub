import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { relierFiche, verifierFicheLibre } from "@/lib/business/ficheSuperviseur";
import { requireAdmin } from "@/lib/middleware/authMiddleware";
import { userCreateSchema, validateData } from "@/lib/validation/schemas";
import { handleApiError, parsePagination, AppError } from "@/lib/utils/errorHandler";
import { invalidatePermissionsCache } from "@/lib/rbac/service";

type RegisterData = {
  email: string;
  password: string;
  nom: string;
  prenom: string;
  type_user: string;
  role_id?: string;
  contact?: string;
  nom_utilisateur?: string;
  est_agent_ia?: boolean;
  tarif_journalier?: number | null;
  id_prestataire?: string | null;
};

// Préfixe de l'email, suffixé (2, 3, …) si un autre utilisateur porte déjà ce nom.
async function genererNomUtilisateurUnique(email: string): Promise<string> {
  const base = email.split('@')[0];
  const pris = await prisma.user.findMany({
    where: { nom_utilisateur: { startsWith: base } },
    select: { nom_utilisateur: true },
  });
  const noms = new Set(pris.map((u) => u.nom_utilisateur));
  if (!noms.has(base)) return base;
  let n = 2;
  while (noms.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}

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
    const where: { AND: Record<string, unknown>[] } = { AND: [] };
    if (type) {
      where.AND.push({ role: { code: type } });
    }
    if (search) {
      where.AND.push({ OR: [
        { nom: { contains: search, mode: 'insensitive' } },
        { prenom: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { contact: { contains: search, mode: 'insensitive' } },
        { nom_utilisateur: { contains: search, mode: 'insensitive' } },
      ] });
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
          est_agent_ia: true,
          tarif_journalier: true,
          fiche_prestataire: { select: { id_prestataire: true, nom: true, prenom: true } },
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

    const { email, password, nom, prenom, type_user, role_id, contact, est_agent_ia, tarif_journalier, id_prestataire } = validation.data;

    // Vérifier si l'email existe déjà (sans tenir compte des majuscules). Un utilisateur
    // "supprimé" est seulement désactivé : son email reste pris, on le dit clairement.
    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { nom: true, prenom: true, is_active: true },
    });

    if (existingUser) {
      const qui = `${existingUser.prenom} ${existingUser.nom}`.trim();
      throw new AppError(
        existingUser.is_active
          ? `Cet email est déjà utilisé par ${qui}`
          : `Cet email appartient au compte désactivé de ${qui}. Réactivez-le depuis la liste des utilisateurs au lieu d'en créer un nouveau.`,
        409
      );
    }

    // Résoudre le rôle associé
    let resolvedRole = null;
    if (role_id) {
      resolvedRole = await prisma.role.findUnique({ where: { id_role: role_id } });
    }
    if (!resolvedRole && type_user) {
      resolvedRole = await prisma.role.findUnique({ where: { code: type_user } });
    }
    if (!resolvedRole || !resolvedRole.is_active) {
      throw new AppError("Rôle inconnu ou désactivé", 400);
    }

    // Un admin passe toutes les vérifications de droits : un compte agent IA ne doit jamais l'être.
    if (est_agent_ia && resolvedRole.code === "ADMIN") {
      throw new AppError("Un compte agent IA ne peut pas avoir le rôle Administrateur", 400);
    }

    // Fiche prestataire de la même personne : superviseurs seulement
    const ficheARelier = resolvedRole.profil === "SUPERVISEUR_CAMPAGNE" ? id_prestataire || null : null;
    if (ficheARelier) await verifierFicheLibre(prisma, ficheARelier);

    // Hasher le mot de passe
    const { hashPassword } = await import('@/lib/auth/hash');
    const hashedPassword = await hashPassword(password);

    // Créer l'utilisateur. nom_utilisateur est @unique et dérivé du préfixe de l'email :
    // deux emails différents (jean@gmail.com / jean@reseaupub.com) donnent le même préfixe,
    // d'où un suffixe numérique si le nom est déjà pris, et une nouvelle tentative en cas
    // de création concurrente.
    const creerUtilisateur = async () => prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        nom,
        prenom,
        type_user: resolvedRole.profil, // profil métier du rôle
        role_id: resolvedRole.id_role,
        contact: contact || "",
        est_agent_ia: est_agent_ia === true,
        nom_utilisateur: await genererNomUtilisateurUnique(email),
        // Tarif journalier personnel : réservé aux superviseurs (vide = tarif du service)
        tarif_journalier: resolvedRole.profil === "SUPERVISEUR_CAMPAGNE" ? (tarif_journalier ?? null) : null,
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
        est_agent_ia: true,
        tarif_journalier: true,
        created_at: true,
        updated_at: true,
      },
    });

    let user: Awaited<ReturnType<typeof creerUtilisateur>> | undefined;
    for (let essai = 1; !user; essai++) {
      try {
        user = await creerUtilisateur();
      } catch (error) {
        const cible = (error as { code?: string; meta?: { target?: unknown } });
        const collisionNomUtilisateur =
          cible.code === "P2002" && JSON.stringify(cible.meta?.target ?? "").includes("nom_utilisateur");
        if (!collisionNomUtilisateur || essai >= 3) throw error;
      }
    }

    invalidatePermissionsCache(user.id_user);

    if (ficheARelier) await relierFiche(prisma, user.id_user, ficheARelier, authCheck.user.id_user);
    const fichePrestataire = ficheARelier
      ? await prisma.prestataire.findUnique({
          where: { id_prestataire: ficheARelier },
          select: { id_prestataire: true, nom: true, prenom: true },
        })
      : null;

    return NextResponse.json(
      {
        message: "Utilisateur créé avec succès",
        user: {
          ...user,
          fiche_prestataire: fichePrestataire,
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
