import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { appelCreateSchema, validateData } from '@/lib/validation/schemas';
import { requireRoles } from '@/lib/middleware/authMiddleware';
import { handleApiError, parsePagination } from '@/lib/utils/errorHandler';
import { motsRecherche } from '@/lib/utils/motsRecherche';
import { ROLES } from '@/lib/permissions';

// GET /api/appels — Liste tous les appels (filtrable par prestataireId)
export async function GET(req: Request) {
    try {
        const authResult = await requireRoles(req, ROLES.appels.lecture);
        if (!authResult.ok) {
            return authResult.response;
        }

        const { searchParams } = new URL(req.url);
        const prestataireId = searchParams.get('prestataireId');

        // Chaque mot doit se trouver quelque part dans la ligne
        const where: Prisma.AppelWhereInput = {
          ...(prestataireId ? { id_prestataire: prestataireId } : {}),
          AND: motsRecherche(searchParams.get('search')).map((mot) => {
            const contient = { contains: mot, mode: 'insensitive' as const };
            return { OR: [{ prestataire: { nom: contient } }, { prestataire: { prenom: contient } }, { utilisateur: { nom: contient } }, { utilisateur: { prenom: contient } }, { motif: contient }, { commentaire: contient }] };
          }),
        };
        const requete = {
            where,
            include: {
                prestataire: {
                    select: {
                        id_prestataire: true,
                        nom: true,
                        prenom: true,
                        contact: true,
                    },
                },
                utilisateur: {
                    select: {
                        id_user: true,
                        nom: true,
                        prenom: true,
                        type_user: true,
                    },
                },
            },
            // Identifiant en second critère : ordre stable d'une page à l'autre
            orderBy: [{ date_appel: 'desc' as const }, { id_appel: 'desc' as const }],
        } satisfies Prisma.AppelFindManyArgs;

        // Avec `page` : une page et le total. Sans `page` : toute la liste (fiche prestataire), comme avant.
        if (searchParams.has('page')) {
          const { page, limit, skip } = parsePagination(searchParams.get('page'), searchParams.get('limit'), 10);
          const [total, appels] = await Promise.all([
            prisma.appel.count({ where }),
            prisma.appel.findMany({ ...requete, skip, take: limit }),
          ]);
          return NextResponse.json({ appels, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
        }

        const appels = await prisma.appel.findMany(requete);

        return NextResponse.json(appels, { status: 200 });
    } catch (error) {
        console.error('Error fetching appels:', error);
        return handleApiError(error);
    }
}

const INCLURE_NOMS = {
    prestataire: { select: { id_prestataire: true, nom: true, prenom: true } },
    utilisateur: { select: { id_user: true, nom: true, prenom: true, type_user: true } },
} satisfies Prisma.AppelInclude;

async function appelDejaRecu(idEnvoi: string, idAuteur: string): Promise<NextResponse | null> {
    const appel = await prisma.appel.findUnique({ where: { id_appel: idEnvoi }, include: INCLURE_NOMS });
    if (!appel) return null;
    if (appel.id_utilisateur !== idAuteur) {
        return NextResponse.json({ message: "Identifiant d'appel déjà utilisé" }, { status: 403 });
    }
    return NextResponse.json(appel);
}

// POST /api/appels — Créer un nouvel appel
export async function POST(req: Request) {
    try {
        const authResult = await requireRoles(req, ROLES.appels.ecriture);
        if (!authResult.ok) {
            return authResult.response;
        }

        const body = await req.json();
        const validation = validateData(appelCreateSchema, body);

        if (!validation.success) {
            return NextResponse.json({ message: validation.error }, { status: 400 });
        }

        const { id_envoi, id_prestataire, date_appel, direction, motif, duree_minutes, commentaire } =
            validation.data as {
                id_envoi?: string;
                id_prestataire: string;
                date_appel: string;
                direction: 'ENTRANT' | 'SORTANT';
                motif: string;
                duree_minutes?: number | null;
                commentaire?: string | null;
            };

        // Appel déjà reçu, dont la réponse s'est perdue (réseau coupé) : le confirmer sans le recréer
        const dejaRecu = id_envoi ? await appelDejaRecu(id_envoi, authResult.user.id_user) : null;
        if (dejaRecu) return dejaRecu;

        // Vérifier que le prestataire existe
        const prestataire = await prisma.prestataire.findUnique({
            where: { id_prestataire },
        });
        if (!prestataire) {
            return NextResponse.json({ message: 'Prestataire introuvable' }, { status: 404 });
        }

        const newAppel = await prisma.appel.create({
            data: {
                ...(id_envoi ? { id_appel: id_envoi } : {}),
                id_prestataire,
                id_utilisateur: authResult.user.id_user,
                date_appel: new Date(date_appel),
                direction,
                motif,
                duree_minutes: duree_minutes ?? null,
                commentaire: commentaire ?? null,
            },
            include: INCLURE_NOMS,
        }).catch((erreur) => {
            // Même appel reçu deux fois en même temps : l'autre requête vient de le créer
            if (id_envoi && erreur?.code === 'P2002') return null;
            throw erreur;
        });
        if (!newAppel) {
            const recu = await appelDejaRecu(id_envoi!, authResult.user.id_user);
            return recu ?? NextResponse.json({ message: 'Réessayez dans un instant' }, { status: 503 });
        }

        return NextResponse.json(newAppel, { status: 201 });
    } catch (error) {
        console.error('Error creating appel:', error);
        return handleApiError(error);
    }
}
