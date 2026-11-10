import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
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
    const authCheck = await requireRoles(request, ROLES.services.modification);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const serviceId = id;

    const service = await prisma.service.findUnique({
      where: { id_service: serviceId }
    });

    if (!service) {
      throw new AppError("Service non trouvé", 404);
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
      "services/covers",
      publicId,
      "image",
      format === "heic" ? "jpg" : undefined
    );

    // Supprimer l'ancienne image de couverture si elle existait sur Cloudinary
    if (service.image_couverture && service.image_couverture.includes("cloudinary")) {
      try {
        await deleteFromCloudinary(service.image_couverture, "image");
      } catch (err) {
        console.warn("Échec suppression ancienne image de couverture service:", err);
      }
    }

    const updatedService = await prisma.service.update({
      where: { id_service: serviceId },
      data: { image_couverture: url },
      select: {
        id_service: true,
        nom: true,
        image_couverture: true
      }
    });

    return NextResponse.json({
      message: "Image de couverture du service mise à jour avec succès",
      url,
      service: updatedService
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
    const authCheck = await requireRoles(request, ROLES.services.modification);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const serviceId = id;

    const service = await prisma.service.findUnique({
      where: { id_service: serviceId }
    });

    if (!service) {
      throw new AppError("Service non trouvé", 404);
    }

    if (service.image_couverture && service.image_couverture.includes("cloudinary")) {
      try {
        await deleteFromCloudinary(service.image_couverture, "image");
      } catch (err) {
        console.warn("Échec suppression Cloudinary image couverture service:", err);
      }
    }

    const updatedService = await prisma.service.update({
      where: { id_service: serviceId },
      data: { image_couverture: null },
      select: {
        id_service: true,
        nom: true,
        image_couverture: true
      }
    });

    return NextResponse.json({
      message: "Image de couverture supprimée avec succès",
      service: updatedService
    });
  } catch (error) {
    return handleApiError(error);
  }
}
