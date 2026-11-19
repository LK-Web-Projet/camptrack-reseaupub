import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requirePermission } from '@/lib/middleware/authMiddleware';
import { handleApiError } from '@/lib/utils/errorHandler';
import { changerSuperviseurCampagne } from '@/lib/business/changementSuperviseur';

// Droit `campagnes.superviseur` (admin seul par défaut, attribuable depuis l'écran Rôles) : un
// superviseur ne doit pas pouvoir se réaffecter une campagne.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requirePermission(request, 'campagnes.superviseur');
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const userId: string | null = typeof body?.user_id === 'string' && body.user_id ? body.user_id : null; // null pour désaffecter

    await changerSuperviseurCampagne(id, userId);

    const updatedCampagne = await prisma.campagne.findUnique({
      where: { id_campagne: id },
      include: {
        superviseur: {
          select: { id_user: true, nom: true, prenom: true, email: true, type_user: true },
        },
      },
    });
    return NextResponse.json(updatedCampagne);
  } catch (error) {
    return handleApiError(error);
  }
}
