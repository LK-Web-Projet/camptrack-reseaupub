import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateStrict } from "@/lib/validation/schemas";
import { uploadAbortSchema } from "@/lib/validation/videoSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { getVideoAvecAcces } from "@/lib/business/videoUploadAccess";
import { abortMultipartUpload } from "@/lib/storage";

interface AbortData {
  id_video: string;
}

// POST /api/videos/upload/abort — annule un envoi multipart en cours et supprime la ligne Video
// correspondante (aucune AnalyseVideo n'existe encore à ce stade — elle n'est créée qu'à la
// finalisation, voir .../upload/complete — donc rien d'autre n'en dépend).
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();
    const v = validateStrict(uploadAbortSchema, body);
    if (!v.success) return NextResponse.json({ message: v.error }, { status: 400 });
    const { id_video } = v.data as AbortData;

    const video = await getVideoAvecAcces(id_video, authCheck.user);
    if (video.statut_upload !== "EN_COURS") {
      throw new AppError("Cet envoi n'est pas (ou plus) en cours", 409);
    }

    if (video.cle_stockage && video.upload_id) {
      await abortMultipartUpload(video.cle_stockage, video.upload_id);
    }

    await prisma.video.delete({ where: { id_video } });

    return NextResponse.json({ message: "Envoi annulé" });
  } catch (error) {
    return handleApiError(error);
  }
}
