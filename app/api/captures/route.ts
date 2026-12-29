import { NextRequest, NextResponse } from "next/server";
import { Prisma, StatutCapture, TypeCapture } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";
import { prisma } from "@/lib/prisma";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { formatAccepte, FORMATS_IMAGE } from "@/lib/utils/uploadValidation";
import { estRestreintASesCampagnes, filtreCampagnesVisibles, refusEcritureCampagne } from "@/lib/rbac/perimetreCampagnes";
import { captureCreateSchema, captureFilterSchema } from "@/lib/validation/captureSchemas";
import { datePriseRetenue, typeCaptureAutorise } from "@/lib/business/captureRegles";

const MAX_SIZE = 10 * 1024 * 1024; // 10 Mo

/** Nombre facultatif d'un formulaire multipart ("" ou absent → null). */
function nombreOuNull(valeur: unknown): number | null {
  if (valeur === undefined || valeur === null || valeur === "") return null;
  const n = Number(valeur);
  return Number.isFinite(n) ? n : null;
}

/**
 * Écran Capture : envoi d'UNE photo (le téléphone envoie les photos une par une, pour qu'une
 * coupure de réseau ne fasse perdre que la photo en cours). La photo entre dans la boîte de
 * réception avec le statut EN_ATTENTE ; elle sera rangée plus tard par un humain ou l'agent IA.
 *
 * Exception (décision de l'utilisateur du 2026-12-14) : sur une campagne avec véhicule, l'affiche d'un
 * prestataire choisi est enregistrée tout de suite sur son affectation, sans « Photos à traiter ».
 */
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.captures.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new AppError("Aucune photo n'a été fournie", 400);
    }
    if (file.size > MAX_SIZE) {
      throw new AppError("La photo ne doit pas dépasser 10 Mo", 400);
    }

    const champs: Record<string, unknown> = {};
    for (const cle of ["id_envoi", "id_campagne", "type", "id_prestataire", "date_prise", "latitude", "longitude", "precision_gps", "commentaire"]) {
      const valeur = formData.get(cle);
      if (typeof valeur === "string") champs[cle] = valeur;
    }
    const { error, value } = captureCreateSchema.validate(champs, { abortEarly: false });
    if (error) throw new AppError(error.details.map((d) => d.message).join(", "), 400);

    // Photo déjà reçue, dont la réponse s'est perdue (réseau coupé) : on la confirme sans la recréer.
    if (value.id_envoi) {
      const recue = await prisma.photoCapturee.findUnique({
        where: { id_capture: value.id_envoi },
        select: { id_auteur: true, id_capture: true, url: true, type: true, statut: true, date_prise: true, created_at: true },
      });
      if (recue) {
        const { id_auteur, ...capture } = recue;
        if (id_auteur !== authCheck.user.id_user) throw new AppError("Identifiant de photo déjà utilisé", 403);
        return NextResponse.json({ message: "Photo déjà reçue", capture });
      }
    }

    // Superviseur : seulement la campagne qu'il supervise actuellement
    const refus = await refusEcritureCampagne(authCheck.user, value.id_campagne);
    if (refus) return refus;

    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: value.id_campagne },
      select: { status: true, id_campagne_parent: true, service: { select: { necessite_vehicule: true } } },
    });
    // Avant l'envoi sur Cloudinary : sinon la photo y reste orpheline et l'enregistrement échoue en 500
    if (!campagne) throw new AppError("Campagne non trouvée", 404);
    if (campagne.status === "ANNULEE") {
      throw new AppError("Cette campagne est annulée : impossible d'y ajouter des photos", 400);
    }
    // Même règle que la liste des types de l'écran Capture
    const avecVehicule = campagne?.service?.necessite_vehicule !== false;
    if (!typeCaptureAutorise(value.type, avecVehicule)) {
      throw new AppError("Ce type de photo n'est pas proposé pour cette campagne", 400);
    }

    // Prestataire touché sur l'écran Capture : seulement parmi ceux affectés à cette campagne
    const idPrestataire: string | null = value.id_prestataire ? value.id_prestataire : null;
    if (idPrestataire) {
      const affectation = await prisma.prestataireCampagne.findUnique({
        where: { id_campagne_id_prestataire: { id_campagne: value.id_campagne, id_prestataire: idPrestataire } },
        select: { status: true },
      });
      if (!affectation || affectation.status === "ANNULE") {
        throw new AppError("Ce prestataire n'est pas affecté à cette campagne", 400);
      }
    }

    // Contenu réel vérifié (le type déclaré par le téléphone ne suffit pas)
    const buffer = Buffer.from(await file.arrayBuffer());
    const format = formatAccepte(buffer, FORMATS_IMAGE);
    if (!format) {
      throw new AppError("Le fichier doit être une photo (JPEG, PNG, WebP, GIF ou HEIC)", 400);
    }
    // HEIC (iPhone) converti en JPEG : lisible partout, y compris par l'agent IA et les PDF
    const url = await uploadToCloudinary(buffer, "captures", uuidv4(), "image", format === "heic" ? "jpg" : undefined);

    const latitude = nombreOuNull(value.latitude);
    const longitude = nombreOuNull(value.longitude);
    const donnees: Prisma.PhotoCaptureeUncheckedCreateInput = {
      ...(value.id_envoi ? { id_capture: value.id_envoi } : {}),
      id_campagne: value.id_campagne,
      id_auteur: authCheck.user.id_user,
      type: value.type as TypeCapture,
      id_prestataire: idPrestataire,
      url,
      date_prise: datePriseRetenue(value.date_prise),
      // Une position n'a de sens que complète
      latitude: latitude !== null && longitude !== null ? latitude : null,
      longitude: latitude !== null && longitude !== null ? longitude : null,
      precision_gps: latitude !== null && longitude !== null ? nombreOuNull(value.precision_gps) : null,
      commentaire: value.commentaire ? value.commentaire : null,
    };
    const select = { id_capture: true, url: true, type: true, statut: true, date_prise: true, created_at: true } as const;

    // Enregistrer une affiche demande le même droit que l'écran classique. Sans ce droit, la photo
    // n'est pas perdue : elle attend dans « Photos à traiter ».
    const droits = authCheck.roleContext;
    const peutEnregistrerAffiche = Boolean(droits && (droits.isAdmin || droits.hasPermission("prestataires.ecriture")));

    if (value.type === TypeCapture.AFFICHE_PRESTATAIRE && avecVehicule && idPrestataire && peutEnregistrerAffiche) {
      const cleAffectation = {
        id_campagne_id_prestataire: { id_campagne: value.id_campagne, id_prestataire: idPrestataire },
      };
      const capture = await prisma.$transaction(async (tx) => {
        const avant = await tx.prestataireCampagne.findUnique({
          where: cleAffectation,
          select: { image_affiche: true },
        });
        await tx.prestataireCampagne.update({
          where: cleAffectation,
          data: {
            image_affiche: url,
            // Même règle que PUT /api/campagnes/[id]/prestataires/[prestataireId] (renouvellement)
            ...(campagne?.id_campagne_parent ? { date_creation: new Date() } : {}),
          },
        });
        return tx.photoCapturee.create({
          data: {
            ...donnees,
            statut: StatutCapture.TRAITEE,
            id_traiteur: authCheck.user.id_user,
            traitee_le: new Date(),
            resultat: {
              action: "AFFICHE_PRESTATAIRE",
              id_campagne: value.id_campagne,
              id_prestataire: idPrestataire,
              affiche_remplacee: avant?.image_affiche ?? null,
              depuis: "CAPTURE",
            },
          },
          select,
        });
      });
      return NextResponse.json({ message: "Affiche enregistrée", capture }, { status: 201 });
    }

    const capture = await prisma.photoCapturee.create({ data: donnees, select });

    return NextResponse.json({ message: "Photo envoyée", capture }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * Liste des photos de la boîte de réception. Un superviseur ne voit que celles de ses campagnes ;
 * `auteur=moi` limite à ses propres envois (fil de l'écran Capture).
 */
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.captures.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const { error, value } = captureFilterSchema.validate(Object.fromEntries(searchParams.entries()), {
      abortEarly: false,
    });
    if (error) throw new AppError(error.details.map((d) => d.message).join(", "), 400);

    const where: Prisma.PhotoCaptureeWhereInput = {};
    if (value.statut === "A_TRAITER") where.statut = { in: [StatutCapture.EN_ATTENTE, StatutCapture.A_VERIFIER] };
    else if (value.statut) where.statut = value.statut as StatutCapture;
    if (value.type) where.type = value.type as TypeCapture;
    if (value.id_campagne) where.id_campagne = value.id_campagne;
    if (value.auteur === "moi") where.id_auteur = authCheck.user.id_user;
    if (estRestreintASesCampagnes(authCheck.user)) where.campagne = filtreCampagnesVisibles(authCheck.user);

    const page: number = value.page;
    const limit: number = value.limit;
    const [captures, total] = await Promise.all([
      prisma.photoCapturee.findMany({
        where,
        include: {
          campagne: { select: { id_campagne: true, nom_campagne: true, numero_campagne: true } },
          auteur: { select: { id_user: true, nom: true, prenom: true } },
          prestataire: { select: { id_prestataire: true, nom: true, prenom: true } },
          traiteur: { select: { id_user: true, nom: true, prenom: true } },
        },
        orderBy: { created_at: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.photoCapturee.count({ where }),
    ]);

    return NextResponse.json({ captures, total, page, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    return handleApiError(error);
  }
}
