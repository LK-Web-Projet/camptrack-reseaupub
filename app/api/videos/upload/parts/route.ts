import { NextRequest, NextResponse } from "next/server";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateStrict } from "@/lib/validation/schemas";
import { uploadPartsRequestSchema } from "@/lib/validation/videoSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { getVideoAvecAcces } from "@/lib/business/videoUploadAccess";
import { getPresignedPartUrls } from "@/lib/storage";

interface PartsData {
  id_video: string;
  numeros_parties: number[];
}

// POST /api/videos/upload/parts — distribue un lot d'URLs présignées PUT pour les numéros de morceaux
// demandés par le navigateur (Uppy). Un seul aller-retour réseau quel que soit le nombre de morceaux.
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();
    const v = validateStrict(uploadPartsRequestSchema, body);
    if (!v.success) return NextResponse.json({ message: v.error }, { status: 400 });
    const { id_video, numeros_parties } = v.data as PartsData;

    const video = await getVideoAvecAcces(id_video, authCheck.user);
    if (video.statut_upload !== "EN_COURS" || !video.cle_stockage || !video.upload_id) {
      throw new AppError("Cet envoi n'est pas (ou plus) en cours", 409);
    }

    const urls = await getPresignedPartUrls(video.cle_stockage, video.upload_id, numeros_parties);
    const parties = urls.map((p) => ({ numero: p.partNumber, url: p.url }));

    return NextResponse.json({ parties });
  } catch (error) {
    return handleApiError(error);
  }
}
