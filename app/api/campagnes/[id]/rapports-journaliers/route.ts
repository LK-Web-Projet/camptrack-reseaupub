import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateStrict } from "@/lib/validation/schemas";
import {
  rapportJournalierCreateSchema,
  rapportJournalierFilterSchema,
  validateDonnees,
} from "@/lib/validation/rapportJournalierSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

function isoJour(dateISO: string): string {
  return new Date(dateISO).toISOString().slice(0, 10);
}

// `lendemain` : déploiement de nuit qui traverse minuit (ex. 22:00 → 01:00) — l'heure de fin est
// alors sur le jour calendaire suivant `dateISO`, pas le même jour que l'heure de début.
function combinerDateHeure(dateISO: string, heure: string | null | undefined, lendemain = false): Date | null {
  if (!heure) return null;
  const jour = new Date(`${isoJour(dateISO)}T00:00:00.000Z`);
  if (lendemain) jour.setUTCDate(jour.getUTCDate() + 1);
  return new Date(`${jour.toISOString().slice(0, 10)}T${heure}:00.000Z`);
}

// GET /api/campagnes/[id]/rapports-journaliers - Lister les rapports journaliers d'une campagne
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.rapports_journaliers.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const v = validateStrict(rapportJournalierFilterSchema, {
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });
    if (!v.success) return NextResponse.json({ message: v.error }, { status: 400 });
    const { page, limit } = v.data as { page: number; limit: number };

    const where = { id_campagne: id };
    const skip = (page - 1) * limit;
    const [rapportsBruts, total] = await Promise.all([
      prisma.rapports_journaliers.findMany({
        where,
        include: {
          rapport_journalier_arrets: { orderBy: { ordre: "asc" } },
          itineraire_lieux: { orderBy: { ordre: "asc" }, include: { lieu: { select: { id_lieu: true, nom: true, ville: true } } } },
          users: { select: { id_user: true, nom: true, prenom: true } },
          videos: { orderBy: { created_at: "desc" } },
        },
        orderBy: { date_rapport: "desc" },
        skip,
        take: limit,
      }),
      prisma.rapports_journaliers.count({ where }),
    ]);

    // Le frontend attend `arrets`/`auteur` (contrat API existant) alors que les relations
    // Prisma s'appellent `rapport_journalier_arrets`/`users` — on renomme à la sortie.
    const rapports = rapportsBruts.map(({ rapport_journalier_arrets, users, itineraire_lieux, ...rest }) => ({
      ...rest,
      arrets: rapport_journalier_arrets,
      auteur: users,
      itineraire_lieux: itineraire_lieux.map((il) => ({ id_lieu: il.id_lieu, ordre: il.ordre, nom: il.lieu.nom, ville: il.lieu.ville })),
    }));

    return NextResponse.json({ rapports, total, page, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/campagnes/[id]/rapports-journaliers - Créer le rapport d'un jour de déploiement
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.rapports_journaliers.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: id },
      include: { service: { include: { champs_rapport: { where: { actif: true } } } } },
    });
    if (!campagne) throw new AppError("Campagne non trouvée", 404);
    if (!["DEPLOIEMENT_JOURNALIER", "VISITE_PONCTUELLE"].includes(campagne.service.mode_rapport)) {
      throw new AppError(
        "Ce service n'est pas configuré en mode rapport journalier ou visite ponctuelle",
        409
      );
    }

    const body = await request.json();
    const v = validateStrict(rapportJournalierCreateSchema, body);
    if (!v.success) return NextResponse.json({ message: v.error }, { status: 400 });

    interface PostData {
      date_rapport: string;
      heure_debut?: string | null;
      heure_fin?: string | null;
      commentaire?: string | null;
      itineraire?: string | null;
      itineraire_lieux?: string[];
      donnees?: Record<string, unknown> | null;
      arrets: Array<{ ordre?: number; lieu_nom: string; id_lieu?: string | null; urls: string[] }>;
    }
    const { date_rapport, heure_debut, heure_fin, commentaire, itineraire, itineraire_lieux, donnees, arrets } = v.data as PostData;

    // Déploiement de nuit : une heure de fin plus petite que l'heure de début (ex. 22:00 → 01:00)
    // signifie qu'elle tombe le lendemain, pas une erreur de saisie.
    const traverseMinuit = !!(heure_debut && heure_fin && heure_fin < heure_debut);
    const heureDebut = combinerDateHeure(date_rapport, heure_debut);
    const heureFin = combinerDateHeure(date_rapport, heure_fin, traverseMinuit);
    if (heureDebut && heureFin && heureFin <= heureDebut) {
      throw new AppError("L'heure de fin doit être différente de l'heure de début", 400);
    }

    const donneesValidation = validateDonnees(campagne.service.champs_rapport, donnees);
    if (!donneesValidation.success) throw new AppError(donneesValidation.error, 400);

    const rapportBrut = await prisma.rapports_journaliers.create({
      data: {
        id_campagne: id,
        id_auteur: authCheck.user.id_user,
        date_rapport: new Date(`${isoJour(date_rapport)}T00:00:00.000Z`),
        heure_debut: heureDebut,
        heure_fin: heureFin,
        commentaire: commentaire || null,
        itineraire: itineraire || null,
        donnees: donneesValidation.data as Prisma.InputJsonValue,
        rapport_journalier_arrets: {
          create: arrets.map((a, index) => ({
            ordre: a.ordre ?? index,
            lieu_nom: a.lieu_nom,
            id_lieu: a.id_lieu || null,
            urls: a.urls,
          })),
        },
        itineraire_lieux: {
          create: (itineraire_lieux ?? []).map((idLieu, index) => ({
            id_lieu: idLieu,
            ordre: index,
          })),
        },
      },
      include: {
        rapport_journalier_arrets: { orderBy: { ordre: "asc" } },
        itineraire_lieux: { orderBy: { ordre: "asc" }, include: { lieu: { select: { id_lieu: true, nom: true, ville: true } } } },
        users: { select: { id_user: true, nom: true, prenom: true } },
      },
    });

    const { rapport_journalier_arrets, users, itineraire_lieux: itineraireLieuxRows, ...rest } = rapportBrut;
    const rapport = {
      ...rest,
      arrets: rapport_journalier_arrets,
      auteur: users,
      itineraire_lieux: itineraireLieuxRows.map((il) => ({ id_lieu: il.id_lieu, ordre: il.ordre, nom: il.lieu.nom, ville: il.lieu.ville })),
    };

    return NextResponse.json({ message: "Rapport journalier créé avec succès", rapport }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
