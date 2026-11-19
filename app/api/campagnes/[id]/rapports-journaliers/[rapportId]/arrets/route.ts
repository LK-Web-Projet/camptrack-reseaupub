import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateStrict } from "@/lib/validation/schemas";
import { arretCreateSchema } from "@/lib/validation/rapportJournalierSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// POST /api/campagnes/[id]/rapports-journaliers/[rapportId]/arrets - Ajouter un arrêt à un rapport
// Route dédiée par arrêt (plutôt qu'un PUT du tableau complet) pour permettre d'ajouter les
// arrêts un par un au fil de la tournée, sans risque de perte d'écriture sur réseau instable.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; rapportId: string }> }
) {
  try {
    const { id, rapportId } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.rapports_journaliers.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const rapport = await prisma.rapports_journaliers.findUnique({
      where: { id_rapport_journalier: rapportId },
      include: { _count: { select: { rapport_journalier_arrets: true } } },
    });
    if (!rapport || rapport.id_campagne !== id) throw new AppError("Rapport non trouvé", 404);

    const isAdmin = authCheck.user.type_user === "ADMIN";
    if (!isAdmin && rapport.id_auteur !== authCheck.user.id_user) {
      throw new AppError("Non autorisé", 403);
    }

    const body = await request.json();
    const v = validateStrict(arretCreateSchema, body);
    if (!v.success) return NextResponse.json({ message: v.error }, { status: 400 });

    interface PostData {
      ordre?: number;
      lieu_nom: string;
      id_lieu?: string | null;
      urls: string[];
    }
    const { ordre, lieu_nom, id_lieu, urls } = v.data as PostData;

    const arret = await prisma.rapport_journalier_arrets.create({
      data: {
        id_rapport_journalier: rapportId,
        ordre: ordre ?? rapport._count.rapport_journalier_arrets,
        lieu_nom,
        id_lieu: id_lieu || null,
        urls,
      },
    });

    return NextResponse.json({ message: "Arrêt ajouté avec succès", arret }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
