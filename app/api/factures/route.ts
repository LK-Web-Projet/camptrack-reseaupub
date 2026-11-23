import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import type { Prisma } from "@prisma/client";
import { verifierPaiementsAssociables } from "@/lib/business/factureAssociation";

// GET /api/factures - Lister les factures
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "factures.lecture");
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get("limit") || "20", 10)));
    const skip = (page - 1) * limit;

    const search = searchParams.get("search")?.trim() || "";

    // Recherche aussi sur les prestataires / campagnes des paiements liés, pour retrouver
    // "la facture de tel prestataire"
    const contient = { contains: search, mode: "insensitive" as const };
    const where: Prisma.FactureWhereInput = search
      ? {
          OR: [
            { numero_facture: contient },
            { fournisseur_nom: contient },
            { description: contient },
            { paiements_prestataire: { some: { affectation: { prestataire: { OR: [{ nom: contient }, { prenom: contient }, { plaque: contient }] } } } } },
            { paiements_prestataire: { some: { affectation: { campagne: { nom_campagne: contient } } } } },
            { paiements_superviseur: { some: { superviseur: { OR: [{ nom: contient }, { prenom: contient }] } } } },
          ],
        }
      : {};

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
          // Aperçu des bénéficiaires pour la liste (le détail complet est dans GET /api/factures/[id])
          paiements_prestataire: {
            select: {
              paiement_final: true,
              affectation: { select: { prestataire: { select: { nom: true, prenom: true } } } },
            },
          },
          paiements_superviseur: {
            select: { montant_total: true, superviseur: { select: { nom: true, prenom: true } } },
          },
        },
        orderBy: { created_at: "desc" },
        skip,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      factures: factures.map(({ paiements_prestataire, paiements_superviseur, ...f }) => {
        const noms = [
          ...paiements_prestataire.map((p) => `${p.affectation.prestataire.nom} ${p.affectation.prestataire.prenom}`.trim()),
          ...paiements_superviseur.map((p) => `${p.superviseur.prenom} ${p.superviseur.nom}`.trim()),
        ];
        return {
          ...f,
          montant_lie:
            paiements_prestataire.reduce((s, p) => s + p.paiement_final, 0) +
            paiements_superviseur.reduce((s, p) => s + p.montant_total, 0),
          beneficiaires: [...new Set(noms)],
        };
      }),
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
    const authCheck = await requirePermission(request, "factures.ecriture");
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

      const { prestataires, superviseurs } = await verifierPaiementsAssociables(
        tx,
        null,
        paiement_ids,
        paiement_superviseur_ids
      );

      // Associer les paiements prestataires
      if (prestataires.length > 0) {
        await tx.paiementPrestataire.updateMany({
          where: { id_paiement: { in: prestataires }, id_facture: null },
          data: { id_facture: created.id_facture },
        });
      }

      // Associer les paiements superviseurs
      if (superviseurs.length > 0) {
        await tx.paiementSuperviseur.updateMany({
          where: { id_paiement_superviseur: { in: superviseurs }, id_facture: null },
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

