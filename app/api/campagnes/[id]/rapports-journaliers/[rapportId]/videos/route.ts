import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateStrict } from "@/lib/validation/schemas";
import { videoCreateSchema } from "@/lib/validation/videoSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// POST /api/campagnes/[id]/rapports-journaliers/[rapportId]/videos - Ajouter une vidéo à un rapport
// journalier (et optionnellement à un arrêt précis) — même pattern que .../arrets/route.ts.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; rapportId: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id, rapportId } = await params;
    const rapport = await prisma.rapports_journaliers.findUnique({
      where: { id_rapport_journalier: rapportId },
    });
    if (!rapport || rapport.id_campagne !== id) throw new AppError("Rapport non trouvé", 404);

    const isAdmin = authCheck.user.type_user === "ADMIN";
    if (!isAdmin && rapport.id_auteur !== authCheck.user.id_user) {
      throw new AppError("Non autorisé", 403);
    }

    const body = await request.json();
    const v = validateStrict(videoCreateSchema, body);
    if (!v.success) return NextResponse.json({ message: v.error }, { status: 400 });

    interface PostData {
      contexte: "ARRET" | "JOURNEE" | "ITINERAIRE";
      id_arret?: string | null;
      url_cloudinary: string;
      nom_fichier?: string | null;
      duree_secondes?: number | null;
      taille_octets?: number | null;
      date_capture?: string | null;
    }
    const { contexte, id_arret, url_cloudinary, nom_fichier, duree_secondes, taille_octets, date_capture } = v.data as PostData;

    if (id_arret) {
      const arret = await prisma.rapport_journalier_arrets.findUnique({ where: { id_arret } });
      if (!arret || arret.id_rapport_journalier !== rapportId) {
        throw new AppError("Arrêt non trouvé pour ce rapport", 404);
      }
    }

    const video = await prisma.video.create({
      data: {
        id_rapport_journalier: rapportId,
        id_arret: id_arret || null,
        contexte,
        url_cloudinary,
        nom_fichier: nom_fichier || null,
        duree_secondes: duree_secondes ?? null,
        taille_octets: taille_octets ?? null,
        date_capture: date_capture ? new Date(date_capture) : null,
        id_uploader: authCheck.user.id_user,
      },
    });

    return NextResponse.json({ message: "Vidéo ajoutée avec succès", video }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
