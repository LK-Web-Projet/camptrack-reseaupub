import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyIntegrationKey } from "@/lib/integrationAuth";
import { validateStrict } from "@/lib/validation/schemas";
import { videoUploadDepotSchema } from "@/lib/validation/videoSchemas";
import { getPresignedPutUrl } from "@/lib/storage";

interface DepotVideoInput {
  type: "annotee";
  content_type: "video/mp4";
  taille_octets: number;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = verifyIntegrationKey(request, "CAMPTRACK_VIDEO_INTEGRATION_API_KEY");
  if (authError) return authError;

  const { id } = await params;

  try {
    const body = await request.json();
    const v = validateStrict(videoUploadDepotSchema, body);
    if (!v.success) {
      return NextResponse.json({ error: v.error }, { status: 400 });
    }

    const { type, content_type, taille_octets } = v.data as DepotVideoInput;

    const video = await prisma.video.findUnique({
      where: { id_video: id },
      include: { analyses: { orderBy: { created_at: "desc" }, take: 1 } },
    });

    if (!video) {
      return NextResponse.json({ error: "Vidéo inconnue" }, { status: 404 });
    }

    const hasActiveAnalysis = video.statut_analyse === "EN_ATTENTE" || video.statut_analyse === "EN_COURS";
    if (!hasActiveAnalysis) {
      return NextResponse.json({ error: "Aucune analyse active pour cette vidéo" }, { status: 409 });
    }

    const analyse = video.analyses[0];
    if (!analyse) {
      return NextResponse.json({ error: "Aucune analyse active pour cette vidéo" }, { status: 409 });
    }

    const cle = `analyses/${video.id_video}/${analyse.id_analyse}/annotee.mp4`;
    const url = await getPresignedPutUrl(cle, content_type, 3600);

    return NextResponse.json({
      url,
      cle,
      expire_dans_s: 3600,
    }, { status: 200 });
  } catch (error) {
    console.error("Erreur API intégration - dépôt vidéo annotée:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
