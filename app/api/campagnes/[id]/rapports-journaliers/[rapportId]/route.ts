import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateStrict } from "@/lib/validation/schemas";
import { rapportJournalierUpdateSchema, validateDonnees } from "@/lib/validation/rapportJournalierSchemas";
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

const INCLUDE_DEFAULT = {
  rapport_journalier_arrets: { orderBy: { ordre: "asc" as const } },
  itineraire_lieux: { orderBy: { ordre: "asc" as const }, include: { lieu: { select: { id_lieu: true, nom: true, ville: true } } } },
  users: { select: { id_user: true, nom: true, prenom: true } },
  videos: { orderBy: { created_at: "desc" as const } },
};

type ItineraireLieuRow = { id_lieu: string; ordre: number; lieu: { id_lieu: string; nom: string; ville: string } };

// Le frontend attend `arrets`/`auteur` (contrat API existant) alors que les relations Prisma
// s'appellent `rapport_journalier_arrets`/`users` — on renomme à la sortie. `itineraire_lieux` est
// aplati (id_lieu/ordre/nom/ville) plutôt que la forme imbriquée `{lieu: {...}}` de Prisma.
function serializeRapport<T extends { rapport_journalier_arrets: unknown; users: unknown; itineraire_lieux: ItineraireLieuRow[] }>(
  rapport: T
) {
  const { rapport_journalier_arrets, users, itineraire_lieux, ...rest } = rapport;
  return {
    ...rest,
    arrets: rapport_journalier_arrets,
    auteur: users,
    itineraire_lieux: itineraire_lieux.map((il) => ({ id_lieu: il.id_lieu, ordre: il.ordre, nom: il.lieu.nom, ville: il.lieu.ville })),
  };
}

// GET /api/campagnes/[id]/rapports-journaliers/[rapportId] - Détail d'un rapport journalier
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; rapportId: string }> }
) {
  try {
    const { id, rapportId } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.rapports_journaliers.lecture);
    if (!authCheck.ok) return authCheck.response;

    const rapport = await prisma.rapports_journaliers.findUnique({
      where: { id_rapport_journalier: rapportId },
      include: INCLUDE_DEFAULT,
    });
    if (!rapport || rapport.id_campagne !== id) throw new AppError("Rapport non trouvé", 404);

    return NextResponse.json({ rapport: serializeRapport(rapport) });
  } catch (error) {
    return handleApiError(error);
  }
}

// PATCH /api/campagnes/[id]/rapports-journaliers/[rapportId] - Modifier les champs fixes d'un rapport
// Les arrêts ne se modifient pas ici — cf. la sous-route /arrets (ajout/édition au fil de la tournée).
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; rapportId: string }> }
) {
  try {
    const { id, rapportId } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.rapports_journaliers.modification);
    if (!authCheck.ok) return authCheck.response;

    const existing = await prisma.rapports_journaliers.findUnique({
      where: { id_rapport_journalier: rapportId },
      include: {
        campagnes: { include: { service: { include: { champs_rapport: { where: { actif: true } } } } } },
      },
    });
    if (!existing || existing.id_campagne !== id) throw new AppError("Rapport non trouvé", 404);

    const isAdmin = authCheck.user.type_user === "ADMIN";
    if (!isAdmin && existing.id_auteur !== authCheck.user.id_user) {
      throw new AppError("Non autorisé", 403);
    }

    const body = await request.json();
    const v = validateStrict(rapportJournalierUpdateSchema, body);
    if (!v.success) return NextResponse.json({ message: v.error }, { status: 400 });

    interface PatchData {
      date_rapport?: string;
      heure_debut?: string | null;
      heure_fin?: string | null;
      commentaire?: string | null;
      itineraire?: string | null;
      itineraire_lieux?: string[];
      donnees?: Record<string, unknown> | null;
    }
    const { date_rapport, heure_debut, heure_fin, commentaire, itineraire, itineraire_lieux, donnees } = v.data as PatchData;

    const baseDateISO = date_rapport ?? existing.date_rapport.toISOString();

    // Déploiement de nuit : une heure de fin plus petite que l'heure de début (ex. 22:00 → 01:00)
    // signifie qu'elle tombe le lendemain, pas une erreur de saisie. On compare les valeurs "HH:mm"
    // effectives (celles fournies dans ce PATCH, sinon celles déjà enregistrées).
    const heureDebutStr = heure_debut !== undefined ? heure_debut : (existing.heure_debut ? existing.heure_debut.toISOString().slice(11, 16) : null);
    const heureFinStr = heure_fin !== undefined ? heure_fin : (existing.heure_fin ? existing.heure_fin.toISOString().slice(11, 16) : null);
    const traverseMinuit = !!(heureDebutStr && heureFinStr && heureFinStr < heureDebutStr);

    const heureDebut = heure_debut !== undefined ? combinerDateHeure(baseDateISO, heure_debut) : undefined;
    const heureFin = heure_fin !== undefined ? combinerDateHeure(baseDateISO, heure_fin, traverseMinuit) : undefined;

    const finalDebut = heureDebut !== undefined ? heureDebut : existing.heure_debut;
    const finalFin = heureFin !== undefined ? heureFin : existing.heure_fin;
    if (finalDebut && finalFin && finalFin <= finalDebut) {
      throw new AppError("L'heure de fin doit être différente de l'heure de début", 400);
    }

    let donneesFinal: Record<string, unknown> | undefined;
    if (donnees !== undefined) {
      const donneesValidation = validateDonnees(existing.campagnes.service.champs_rapport, donnees);
      if (!donneesValidation.success) throw new AppError(donneesValidation.error, 400);
      donneesFinal = donneesValidation.data;
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (itineraire_lieux !== undefined) {
        await tx.rapportJournalierItineraireLieu.deleteMany({ where: { id_rapport_journalier: rapportId } });
        if (itineraire_lieux.length > 0) {
          await tx.rapportJournalierItineraireLieu.createMany({
            data: itineraire_lieux.map((idLieu, index) => ({
              id_rapport_journalier: rapportId,
              id_lieu: idLieu,
              ordre: index,
            })),
          });
        }
      }

      return tx.rapports_journaliers.update({
        where: { id_rapport_journalier: rapportId },
        data: {
          ...(date_rapport !== undefined ? { date_rapport: new Date(`${isoJour(date_rapport)}T00:00:00.000Z`) } : {}),
          ...(heureDebut !== undefined ? { heure_debut: heureDebut } : {}),
          ...(heureFin !== undefined ? { heure_fin: heureFin } : {}),
          ...(commentaire !== undefined ? { commentaire: commentaire || null } : {}),
          ...(itineraire !== undefined ? { itineraire: itineraire || null } : {}),
          ...(donneesFinal !== undefined ? { donnees: donneesFinal as Prisma.InputJsonValue } : {}),
        },
        include: INCLUDE_DEFAULT,
      });
    });

    return NextResponse.json({ message: "Rapport modifié avec succès", rapport: serializeRapport(updated) });
  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/campagnes/[id]/rapports-journaliers/[rapportId] - Supprimer un rapport (et ses arrêts, cascade)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; rapportId: string }> }
) {
  try {
    const { id, rapportId } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.rapports_journaliers.modification);
    if (!authCheck.ok) return authCheck.response;

    const rapport = await prisma.rapports_journaliers.findUnique({ where: { id_rapport_journalier: rapportId } });
    if (!rapport || rapport.id_campagne !== id) throw new AppError("Rapport non trouvé", 404);

    const isAdmin = authCheck.user.type_user === "ADMIN";
    if (!isAdmin && rapport.id_auteur !== authCheck.user.id_user) {
      throw new AppError("Non autorisé", 403);
    }

    await prisma.rapports_journaliers.delete({ where: { id_rapport_journalier: rapportId } });
    return NextResponse.json({ message: "Rapport supprimé avec succès" });
  } catch (error) {
    return handleApiError(error);
  }
}
