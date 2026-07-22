import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateStrict } from "@/lib/validation/schemas";
import { rapportJournalierUpdateSchema, validateDonnees } from "@/lib/validation/rapportJournalierSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

function isoJour(dateISO: string): string {
  return new Date(dateISO).toISOString().slice(0, 10);
}

function combinerDateHeure(dateISO: string, heure: string | null | undefined): Date | null {
  if (!heure) return null;
  return new Date(`${isoJour(dateISO)}T${heure}:00.000Z`);
}

const INCLUDE_DEFAULT = {
  rapport_journalier_arrets: { orderBy: { ordre: "asc" as const } },
  users: { select: { id_user: true, nom: true, prenom: true } },
};

// Le frontend attend `arrets`/`auteur` (contrat API existant) alors que les relations Prisma
// s'appellent `rapport_journalier_arrets`/`users` — on renomme à la sortie.
function serializeRapport<T extends { rapport_journalier_arrets: unknown; users: unknown }>(
  rapport: T
) {
  const { rapport_journalier_arrets, users, ...rest } = rapport;
  return { ...rest, arrets: rapport_journalier_arrets, auteur: users };
}

// GET /api/campagnes/[id]/rapports-journaliers/[rapportId] - Détail d'un rapport journalier
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; rapportId: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id, rapportId } = await params;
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
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.modification);
    if (!authCheck.ok) return authCheck.response;

    const { id, rapportId } = await params;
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
      donnees?: Record<string, unknown> | null;
    }
    const { date_rapport, heure_debut, heure_fin, commentaire, itineraire, donnees } = v.data as PatchData;

    const baseDateISO = date_rapport ?? existing.date_rapport.toISOString();
    const heureDebut = heure_debut !== undefined ? combinerDateHeure(baseDateISO, heure_debut) : undefined;
    const heureFin = heure_fin !== undefined ? combinerDateHeure(baseDateISO, heure_fin) : undefined;

    const finalDebut = heureDebut !== undefined ? heureDebut : existing.heure_debut;
    const finalFin = heureFin !== undefined ? heureFin : existing.heure_fin;
    if (finalDebut && finalFin && finalFin <= finalDebut) {
      throw new AppError("L'heure de fin doit être après l'heure de début", 400);
    }

    let donneesFinal: Record<string, unknown> | undefined;
    if (donnees !== undefined) {
      const donneesValidation = validateDonnees(existing.campagnes.service.champs_rapport, donnees);
      if (!donneesValidation.success) throw new AppError(donneesValidation.error, 400);
      donneesFinal = donneesValidation.data;
    }

    const updated = await prisma.rapports_journaliers.update({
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
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.modification);
    if (!authCheck.ok) return authCheck.response;

    const { id, rapportId } = await params;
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
