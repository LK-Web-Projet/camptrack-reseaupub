import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import path from "path";
import { prisma } from "@/lib/prisma";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { requireCampagneEcriture, requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { Prisma, TypeFichier } from "@prisma/client";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 Mo
const MAX_TYPE_AUTRE_LENGTH = 60;

const FICHIER_SELECT = {
  id_fichier: true,
  nom_fichier: true,
  description: true,
  type_fichier: true,
  type_autre: true,
  lien_canva_drive: true,
  date_creation: true
} satisfies Prisma.FichierCampagneSelect;

// GET /api/campagnes/[id]/fichiers - Lister les fichiers d'une campagne
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;

    const campagneId = id;

    // Vérifier que la campagne existe
    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: campagneId },
      select: { id_campagne: true, nom_campagne: true }
    });

    if (!campagne) {
      throw new AppError("Campagne non trouvée", 404);
    }

    const { searchParams } = new URL(request.url);
    const typeFichier = searchParams.get('type');

    const where: Prisma.FichierCampagneWhereInput = { id_campagne: campagneId };
    if (typeFichier) {
      if (Object.values(TypeFichier).includes(typeFichier as TypeFichier)) {
        where.type_fichier = typeFichier as TypeFichier;
      } else {
        throw new AppError("Type de fichier invalide", 400);
      }
    }

    const fichiers = await prisma.fichierCampagne.findMany({
      where,
      select: FICHIER_SELECT,
      orderBy: { date_creation: 'desc' }
    });

    const responseFichiers = fichiers.map(({ lien_canva_drive, ...rest }) => ({
      ...rest,
      url: lien_canva_drive
    }));

    return NextResponse.json({
      campagne: {
        id_campagne: campagne.id_campagne,
        nom_campagne: campagne.nom_campagne
      },
      fichiers: responseFichiers
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/campagnes/[id]/fichiers - Ajouter un fichier à une campagne
// Deux formats acceptés :
//  - multipart/form-data : `file` (téléversé sur Cloudinary) + `type_fichier` (+ `type_autre`, `description`)
//  - application/json    : `nom_fichier` + `lien_canva_drive` (fichier déjà hébergé) + `type_fichier` (+ `type_autre`, `description`)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authCheck = await requireCampagneEcriture(request, id, ROLES.campagnes.modification);
    if (!authCheck.ok) return authCheck.response;
    const campagneId = id;

    const isMultipart = (request.headers.get("content-type") || "").includes("multipart/form-data");

    let file: File | null = null;
    let nom_fichier: string | null = null;
    let lien_canva_drive: string | null = null;
    let description: string | null = null;
    let type_fichier: string | null = null;
    let type_autre: string | null = null;

    if (isMultipart) {
      const formData = await request.formData();
      const fileEntry = formData.get("file");
      file = fileEntry instanceof File ? fileEntry : null;
      nom_fichier = file?.name ?? null;
      description = (formData.get("description") as string | null) || null;
      type_fichier = formData.get("type_fichier") as string | null;
      type_autre = formData.get("type_autre") as string | null;

      if (!file || !type_fichier) {
        throw new AppError("Fichier et type de fichier sont requis", 400);
      }
      if (file.size === 0) {
        throw new AppError("Le fichier est vide", 400);
      }
      if (file.size > MAX_FILE_SIZE) {
        throw new AppError(`Le fichier dépasse la taille maximale de 10 Mo (taille actuelle : ${(file.size / 1024 / 1024).toFixed(1)} Mo)`, 400);
      }
    } else {
      const body = await request.json();
      ({ nom_fichier, lien_canva_drive, type_fichier } = body);
      description = body.description || null;
      type_autre = body.type_autre ?? null;

      if (!nom_fichier || !lien_canva_drive || !type_fichier) {
        throw new AppError("Nom, lien et type de fichier sont requis", 400);
      }
      // Lien affiché tel quel dans la fiche campagne : seulement une vraie adresse web (Canva, Drive…),
      // jamais javascript:, data: ou un texte quelconque.
      let lienValide = false;
      try {
        lienValide = new URL(String(lien_canva_drive).trim()).protocol === "https:";
      } catch {
        lienValide = false;
      }
      if (!lienValide) {
        throw new AppError("Le lien doit être une adresse web commençant par https://", 400);
      }
      lien_canva_drive = String(lien_canva_drive).trim();
    }

    // Vérifier que le type de fichier est valide
    if (!Object.values(TypeFichier).includes(type_fichier as TypeFichier)) {
      throw new AppError("Type de fichier invalide", 400);
    }

    // Le libellé libre n'a de sens (et n'est obligatoire) que pour le type "Autre"
    let typeAutre: string | null = null;
    if (type_fichier === TypeFichier.AUTRE) {
      typeAutre = typeof type_autre === "string" ? type_autre.trim() : "";
      if (!typeAutre) {
        throw new AppError("Veuillez préciser le type de fichier", 400);
      }
      if (typeAutre.length > MAX_TYPE_AUTRE_LENGTH) {
        throw new AppError(`Le type de fichier ne doit pas dépasser ${MAX_TYPE_AUTRE_LENGTH} caractères`, 400);
      }
    }

    // Vérifier que la campagne existe
    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: campagneId }
    });

    if (!campagne) {
      throw new AppError("Campagne non trouvée", 404);
    }

    if (file) {
      // Les fichiers non-image (PDF, DOCX…) sont uploadés en "raw" : on garde l'extension dans
      // le public_id, sinon l'URL n'en a pas et le fichier ne s'ouvre pas correctement.
      const isImage = file.type.startsWith("image/");
      const ext = path.extname(file.name).toLowerCase();
      const publicId = isImage ? uuidv4() : `${uuidv4()}${ext}`;
      const buffer = Buffer.from(await file.arrayBuffer());
      lien_canva_drive = await uploadToCloudinary(buffer, "campagnes/fichiers", publicId, isImage ? "image" : "raw");
    }

    const fichier = await prisma.fichierCampagne.create({
      data: {
        id_campagne: campagneId,
        nom_fichier: nom_fichier!,
        description,
        lien_canva_drive: lien_canva_drive!,
        type_fichier: type_fichier as TypeFichier,
        type_autre: typeAutre
      },
      select: FICHIER_SELECT
    });

    const { lien_canva_drive: url, ...rest } = fichier;

    return NextResponse.json({
      message: "Fichier ajouté à la campagne avec succès",
      fichier: { ...rest, url }
    }, { status: 201 });

  } catch (error) {
    return handleApiError(error);
  }
}
