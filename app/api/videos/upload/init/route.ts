import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { validateStrict } from "@/lib/validation/schemas";
import { uploadInitSchema } from "@/lib/validation/videoSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { createMultipartUpload } from "@/lib/storage";

const EXTENSION_PAR_CONTENT_TYPE: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "video/x-msvideo": "avi",
};

interface InitData {
  id_campagne: string;
  id_arret?: string | null;
  id_lieu?: string | null;
  nom_fichier?: string | null;
  taille_octets?: number | null;
  content_type: string;
  date_capture?: string | null;
}

// POST /api/videos/upload/init — page dédiée vidéos, circuit R2 (upload multipart résumable).
// Indépendant du rapport journalier (voir ancien circuit Cloudinary sur
// .../rapports-journaliers/[rapportId]/videos) : juste une campagne, et soit un arrêt précis existant
// (lieu/rapport dérivés de l'arrêt, contexte ARRET) soit un lieu choisi directement (contexte JOURNEE,
// aucun arrêt/rapport associé).
// 1. Crée la ligne Video (statut_upload = EN_COURS) pour obtenir id_video
// 2. Ouvre l'upload multipart côté R2 avec une clé dérivée de cet id_video
// 3. Enregistre cle_stockage/upload_id sur la ligne Video
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.rapports_journaliers.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();
    const v = validateStrict(uploadInitSchema, body);
    if (!v.success) return NextResponse.json({ message: v.error }, { status: 400 });
    const { id_campagne, id_arret, id_lieu, nom_fichier, taille_octets, content_type, date_capture } = v.data as InitData;

    const campagne = await prisma.campagne.findUnique({ where: { id_campagne } });
    if (!campagne) throw new AppError("Campagne non trouvée", 404);

    let idRapportJournalier: string | null = null;
    let idLieuFinal: string | null = null;
    const contexte = id_arret ? "ARRET" : "JOURNEE";

    if (id_arret) {
      const arret = await prisma.rapport_journalier_arrets.findUnique({
        where: { id_arret },
        include: { rapports_journaliers: { select: { id_campagne: true } } },
      });
      if (!arret || arret.rapports_journaliers.id_campagne !== id_campagne) {
        throw new AppError("Arrêt non trouvé pour cette campagne", 404);
      }
      idRapportJournalier = arret.id_rapport_journalier;
      idLieuFinal = arret.id_lieu;
    } else {
      idLieuFinal = id_lieu!;
      const lieu = await prisma.lieu.findUnique({ where: { id_lieu: idLieuFinal } });
      if (!lieu) throw new AppError("Lieu non trouvé", 404);
    }

    const video = await prisma.video.create({
      data: {
        id_rapport_journalier: idRapportJournalier,
        id_arret: id_arret || null,
        id_campagne,
        id_lieu: idLieuFinal,
        contexte,
        statut_upload: "EN_COURS",
        nom_fichier: nom_fichier || null,
        taille_octets: taille_octets ?? null,
        date_capture: date_capture ? new Date(date_capture) : null,
        id_uploader: authCheck.user.id_user,
      },
    });

    const extension = EXTENSION_PAR_CONTENT_TYPE[content_type] || "mp4";
    const cleStockage = `videos/${video.id_video}/source.${extension}`;
    const uploadId = await createMultipartUpload(cleStockage, content_type);

    const videoMiseAJour = await prisma.video.update({
      where: { id_video: video.id_video },
      data: { cle_stockage: cleStockage, upload_id: uploadId },
    });

    return NextResponse.json(
      { message: "Envoi initialisé", id_video: videoMiseAJour.id_video, upload_id: uploadId },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
