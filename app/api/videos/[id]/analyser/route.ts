import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { annulerAnalyse } from "@/lib/business/videoAnalyse";

// POST /api/videos/[id]/analyser — déclenchement manuel de l'analyse IA (bouton dédié de la page
// vidéos). Crée une nouvelle AnalyseVideo EN_ATTENTE, qui entre dans la file de travaux du worker IA
// externe (GET /api/integration/videos, pas encore de réservation SKIP LOCKED à ce stade — voir
// CAMPRACK_ANALYSE_VIDEO.md §7.4, à construire avec le worker). Peut être rappelée pour relancer une
// réanalyse (une même vidéo peut être analysée plusieurs fois, historique conservé via AnalyseVideo).
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const video = await prisma.video.findUnique({ where: { id_video: id } });
    if (!video) throw new AppError("Vidéo non trouvée", 404);
    if (video.statut_upload !== "TERMINE") {
      throw new AppError("L'envoi de cette vidéo n'est pas encore terminé", 409);
    }

    const [, analyse] = await prisma.$transaction([
      prisma.video.update({ where: { id_video: id }, data: { statut_analyse: "EN_ATTENTE" } }),
      prisma.analyseVideo.create({ data: { id_video: id, statut: "EN_ATTENTE" } }),
    ]);

    return NextResponse.json({ message: "Analyse mise en file d'attente", analyse }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/videos/[id]/analyser — annule une analyse encore EN_ATTENTE/EN_COURS (bouton "Annuler").
// Fenêtre sûre documentée dans annulerAnalyse : sans effet si le worker IA a déjà poussé un résultat.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const video = await annulerAnalyse(prisma, id);
    return NextResponse.json({ message: "Analyse annulée", video });
  } catch (error) {
    return handleApiError(error);
  }
}
