import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { urlLectureCloudinary } from "@/lib/cloudinary";

/**
 * GET /api/factures/[id]/fichier — URL pour ouvrir le justificatif d'une facture.
 * Les PDF sont stockés en "raw" sur Cloudinary, dont l'URL publique répond 401 : on renvoie un lien
 * signé valable 10 minutes. Les images gardent leur URL.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requirePermission(request, "factures.lecture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const facture = await prisma.facture.findUnique({
      where: { id_facture: id },
      select: { fichier_url: true },
    });
    if (!facture) throw new AppError("Facture non trouvée", 404);
    if (!facture.fichier_url) throw new AppError("Cette facture n'a pas de justificatif", 404);

    return NextResponse.json({ url: urlLectureCloudinary(facture.fichier_url) });
  } catch (error) {
    return handleApiError(error);
  }
}
