import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateStrict } from "@/lib/validation/schemas";
import { uploadCompleteSchema } from "@/lib/validation/videoSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { getVideoAvecAcces } from "@/lib/business/videoUploadAccess";
import { completeMultipartUpload } from "@/lib/storage";

interface CompleteData {
  id_video: string;
  parties: { numero: number; etag: string }[];
  taille_octets?: number | null;
}

// POST /api/videos/upload/complete — finalise l'envoi multipart (R2 réassemble les morceaux). Ne met
// PAS la vidéo en file d'analyse automatiquement — la vidéo reste "non analysée" tant que l'utilisateur
// ne déclenche pas explicitement l'analyse (bouton dédié, voir POST /api/videos/[id]/analyser).
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();
    const v = validateStrict(uploadCompleteSchema, body);
    if (!v.success) return NextResponse.json({ message: v.error }, { status: 400 });
    const { id_video, parties, taille_octets } = v.data as CompleteData;

    const video = await getVideoAvecAcces(id_video, authCheck.user);
    if (video.statut_upload !== "EN_COURS" || !video.cle_stockage || !video.upload_id) {
      throw new AppError("Cet envoi n'est pas (ou plus) en cours", 409);
    }

    await completeMultipartUpload(
      video.cle_stockage,
      video.upload_id,
      parties.map((p) => ({ partNumber: p.numero, etag: p.etag }))
    );

    const videoMiseAJour = await prisma.video.update({
      where: { id_video },
      data: {
        statut_upload: "TERMINE",
        upload_id: null,
        taille_octets: taille_octets ?? video.taille_octets,
      },
    });

    return NextResponse.json({ message: "Envoi finalisé", video: videoMiseAJour });
  } catch (error) {
    return handleApiError(error);
  }
}
