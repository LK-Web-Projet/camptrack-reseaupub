import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { prisma } from "@/lib/prisma";
import { requireCampagneEcriture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { uploadToCloudinary, deleteFromCloudinary } from "@/lib/cloudinary";
import { formatAccepte, FORMATS_IMAGE } from "@/lib/utils/uploadValidation";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

const MAX_SIZE = 10 * 1024 * 1024; // 10 Mo

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const campagneId = id;

    const authCheck = await requireCampagneEcriture(request, campagneId, ROLES.campagnes.modification);
    if (!authCheck.ok) return authCheck.response;

    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: campagneId }
    });

    if (!campagne) {
      throw new AppError("Campagne non trouvée", 404);
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      throw new AppError("Aucun fichier image n'a été fourni", 400);
    }

    if (file.size > MAX_SIZE) {
      throw new AppError("L'image ne doit pas dépasser 10 Mo", 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const format = formatAccepte(buffer, FORMATS_IMAGE);
    if (!format) {
      throw new AppError("Format de fichier non supporté. Veuillez envoyer une image (JPEG, PNG, WebP, GIF, HEIC)", 400);
    }

    const publicId = uuidv4();
    const url = await uploadToCloudinary(
      buffer,
      "campagnes/covers",
      publicId,
      "image",
      format === "heic" ? "jpg" : undefined
    );

    // Supprimer l'ancienne image de couverture de la campagne si sur Cloudinary
    if (campagne.image_couverture && campagne.image_couverture.includes("cloudinary")) {
      try {
        await deleteFromCloudinary(campagne.image_couverture, "image");
      } catch (err) {
        console.warn("Échec suppression ancienne image de couverture campagne:", err);
      }
    }

    const updatedCampagne = await prisma.campagne.update({
      where: { id_campagne: campagneId },
      data: { image_couverture: url },
      select: {
        id_campagne: true,
        nom_campagne: true,
        image_couverture: true
      }
    });

    return NextResponse.json({
      message: "Image de couverture de la campagne mise à jour avec succès",
      url,
      campagne: updatedCampagne
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const campagneId = id;

    const authCheck = await requireCampagneEcriture(request, campagneId, ROLES.campagnes.modification);
    if (!authCheck.ok) return authCheck.response;

    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: campagneId }
    });

    if (!campagne) {
      throw new AppError("Campagne non trouvée", 404);
    }

    if (campagne.image_couverture && campagne.image_couverture.includes("cloudinary")) {
      try {
        await deleteFromCloudinary(campagne.image_couverture, "image");
      } catch (err) {
        console.warn("Échec suppression Cloudinary image couverture campagne:", err);
      }
    }

    const updatedCampagne = await prisma.campagne.update({
      where: { id_campagne: campagneId },
      data: { image_couverture: null },
      select: {
        id_campagne: true,
        nom_campagne: true,
        image_couverture: true
      }
    });

    return NextResponse.json({
      message: "Image de couverture supprimée avec succès",
      campagne: updatedCampagne
    });
  } catch (error) {
    return handleApiError(error);
  }
}
