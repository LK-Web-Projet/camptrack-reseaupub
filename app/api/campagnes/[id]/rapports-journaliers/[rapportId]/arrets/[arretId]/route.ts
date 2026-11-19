import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateStrict } from "@/lib/validation/schemas";
import { arretUpdateSchema } from "@/lib/validation/rapportJournalierSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

async function loadArretAutorise(
  id_campagne: string,
  rapportId: string,
  arretId: string,
  user: { id_user: string; type_user: string }
) {
  const arret = await prisma.rapport_journalier_arrets.findUnique({
    where: { id_arret: arretId },
    include: { rapports_journaliers: true },
  });
  if (!arret || arret.id_rapport_journalier !== rapportId || arret.rapports_journaliers.id_campagne !== id_campagne) {
    throw new AppError("Arrêt non trouvé", 404);
  }
  const isAdmin = user.type_user === "ADMIN";
  if (!isAdmin && arret.rapports_journaliers.id_auteur !== user.id_user) {
    throw new AppError("Non autorisé", 403);
  }
  return arret;
}

// PATCH /api/campagnes/[id]/rapports-journaliers/[rapportId]/arrets/[arretId] - Modifier un arrêt
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; rapportId: string; arretId: string }> }
) {
  try {
    const { id, rapportId, arretId } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.rapports_journaliers.modification);
    if (!authCheck.ok) return authCheck.response;

    await loadArretAutorise(id, rapportId, arretId, authCheck.user);

    const body = await request.json();
    const v = validateStrict(arretUpdateSchema, body);
    if (!v.success) return NextResponse.json({ message: v.error }, { status: 400 });

    interface PatchData {
      ordre?: number;
      lieu_nom?: string;
      id_lieu?: string | null;
      urls?: string[];
    }
    const { ordre, lieu_nom, id_lieu, urls } = v.data as PatchData;

    const updated = await prisma.rapport_journalier_arrets.update({
      where: { id_arret: arretId },
      data: {
        ...(ordre !== undefined ? { ordre } : {}),
        ...(lieu_nom !== undefined ? { lieu_nom } : {}),
        ...(id_lieu !== undefined ? { id_lieu: id_lieu || null } : {}),
        ...(urls !== undefined ? { urls } : {}),
      },
    });

    return NextResponse.json({ message: "Arrêt modifié avec succès", arret: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/campagnes/[id]/rapports-journaliers/[rapportId]/arrets/[arretId] - Supprimer un arrêt
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; rapportId: string; arretId: string }> }
) {
  try {
    const { id, rapportId, arretId } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.rapports_journaliers.modification);
    if (!authCheck.ok) return authCheck.response;

    await loadArretAutorise(id, rapportId, arretId, authCheck.user);

    await prisma.rapport_journalier_arrets.delete({ where: { id_arret: arretId } });
    return NextResponse.json({ message: "Arrêt supprimé avec succès" });
  } catch (error) {
    return handleApiError(error);
  }
}
