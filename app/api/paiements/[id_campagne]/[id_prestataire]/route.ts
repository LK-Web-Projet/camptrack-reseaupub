import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";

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

// Plus de PUT ici : il changeait statut_paiement sans versement, sans caisse Finance et sans tenir
// compte des lots. Un paiement se règle par une transaction (/api/paiements/detail/[id]/transactions)
// ou par la validation d'un paiement groupé.
