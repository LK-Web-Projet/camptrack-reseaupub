import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// GET /api/factures - Lister les factures
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.paiements.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get("limit") || "20", 10)));
    const skip = (page - 1) * limit;

    const search = searchParams.get("search")?.trim() || "";

    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        { numero_facture: { contains: search, mode: "insensitive" } },
        { fournisseur_nom: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    const [total, factures] = await Promise.all([
      prisma.facture.count({ where }),
      prisma.facture.findMany({
        where,
        include: {
          _count: {
            select: {
              paiements_prestataire: true,
              paiements_superviseur: true,
            },
          },
        },
        orderBy: { created_at: "desc" },
        skip,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      factures,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/factures - Créer une facture et lui associer un ou plusieurs paiements
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.paiements.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();
    const {
      numero_facture,
      date_facture,
      montant_total,
      fournisseur_nom,
      fichier_url,
      description,
      paiement_ids = [],
      paiement_superviseur_ids = [],
    } = body;

    if (!numero_facture || typeof numero_facture !== "string") {
      throw new AppError("Le numéro de facture est obligatoire", 400);
    }

    if (montant_total === undefined || typeof montant_total !== "number" || montant_total < 0) {
      throw new AppError("Le montant total de la facture doit être un nombre positif", 400);
    }

    // Vérifier l'unicité du numéro de facture
    const existing = await prisma.facture.findUnique({
      where: { numero_facture: numero_facture.trim() },
    });
    if (existing) {
      throw new AppError(`Une facture avec le numéro "${numero_facture.trim()}" existe déjà`, 409);
    }

    const createdBy = authCheck.user?.nom
      ? `${authCheck.user.prenom || ""} ${authCheck.user.nom}`.trim()
      : authCheck.user?.id_user;

    const facture = await prisma.$transaction(async (tx) => {
      const created = await tx.facture.create({
        data: {
          numero_facture: numero_facture.trim(),
          date_facture: date_facture ? new Date(date_facture) : new Date(),
          montant_total,
          fournisseur_nom: fournisseur_nom?.trim() || null,
          fichier_url: fichier_url || null,
          description: description?.trim() || null,
          created_by: createdBy,
        },
      });

      // Associer les paiements prestataires
      if (Array.isArray(paiement_ids) && paiement_ids.length > 0) {
        await tx.paiementPrestataire.updateMany({
          where: { id_paiement: { in: paiement_ids } },
          data: { id_facture: created.id_facture },
        });
      }

      // Associer les paiements superviseurs
      if (Array.isArray(paiement_superviseur_ids) && paiement_superviseur_ids.length > 0) {
        await tx.paiementSuperviseur.updateMany({
          where: { id_paiement_superviseur: { in: paiement_superviseur_ids } },
          data: { id_facture: created.id_facture },
        });
      }

      return created;
    });

    const refreshedFacture = await prisma.facture.findUnique({
      where: { id_facture: facture.id_facture },
      include: {
        _count: {
          select: {
            paiements_prestataire: true,
            paiements_superviseur: true,
          },
        },
      },
    });

    return NextResponse.json(
      {
        message: "Facture créée et associée avec succès",
        facture: refreshedFacture,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

