import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requirePermission } from '@/lib/middleware/authMiddleware';
import { handleApiError } from '@/lib/utils/errorHandler';
import { superviseursPayables } from '@/lib/business/paiementSuperviseur';

// GET /api/campagnes/[id]/superviseurs-payables — superviseur actuel (en premier) et anciens
// superviseurs de la campagne, pour préremplir la création d'un paiement tiers superviseur.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requirePermission(request, 'paiements.creation');
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    return NextResponse.json({ superviseurs: await superviseursPayables(prisma, id) });
  } catch (error) {
    return handleApiError(error);
  }
}
