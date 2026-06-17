import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import {
  paiementUpdateStatusSchema,
  validateData,
  type PaiementPrestataire,
} from "@/lib/validation/paiementSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// GET /api/paiements/[id_campagne]/[id_prestataire] - Récupérer les paiements pour une affectation
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id_campagne: string; id_prestataire: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.paiements.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id_campagne, id_prestataire } = await params;

    const paiements = await prisma.paiementPrestataire.findMany({
      where: {
        id_campagne,
        id_prestataire,
      },
      include: {
        transactions: {
          orderBy: { date_transaction: 'desc' }
        },
        affectation: {
          select: {
            campagne: {
              select: {
                id_campagne: true,
                nom_campagne: true,
                client: {
                  select: {
                    nom: true,
                    type_client: true,
                  },
                },
              },
            },
            prestataire: {
              select: {
                id_prestataire: true,
                nom: true,
                prenom: true,
                contact: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json({ paiements });
  } catch (error) {
    return handleApiError(error);
  }
}

// PUT /api/paiements/[id_campagne]/[id_prestataire] - Mettre à jour le statut du paiement
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id_campagne: string; id_prestataire: string }> }
) {
  try {
    const authCheck = await requireAdmin(request);
    if (!authCheck.ok) return authCheck.response;

    const { id_campagne, id_prestataire } = await params;
    const body = await request.json();

    // Valider les données d'entrée
    const validation = validateData(paiementUpdateStatusSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const { statut_paiement, date_paiement } = validation.data as Partial<PaiementPrestataire>;

    // Mettre à jour les paiements pour cette affectation
    const result = await prisma.paiementPrestataire.updateMany({
      where: {
        id_campagne,
        id_prestataire,
      },
      data: {
        statut_paiement: statut_paiement ?? false,
        date_paiement: date_paiement ? new Date(date_paiement) : null,
      },
    });

    return NextResponse.json({
      message: "Paiements mis à jour avec succès",
      count: result.count,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
