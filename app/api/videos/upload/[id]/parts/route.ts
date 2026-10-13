import { NextRequest, NextResponse } from "next/server";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { getVideoAvecAcces } from "@/lib/business/videoUploadAccess";
import { listUploadedParts } from "@/lib/storage";

// GET /api/videos/upload/[id]/parts — liste les morceaux déjà reçus par R2 pour un envoi en cours,
// pour reprendre un upload interrompu (Uppy) sans renvoyer ce qui est déjà arrivé.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const video = await getVideoAvecAcces(id, authCheck.user);
    if (video.statut_upload !== "EN_COURS" || !video.cle_stockage || !video.upload_id) {
      throw new AppError("Cet envoi n'est pas (ou plus) en cours", 409);
    }

    const parts = await listUploadedParts(video.cle_stockage, video.upload_id);
    const parties = parts.map((p) => ({ numero: p.partNumber, etag: p.etag, taille: p.size }));

    return NextResponse.json({ parties });
  } catch (error) {
    return handleApiError(error);
  }
}
