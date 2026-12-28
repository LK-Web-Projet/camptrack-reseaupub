import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { AppError, handleApiError } from "@/lib/utils/errorHandler";

// DELETE /api/campagnes/a-planifier/[id] — retirer une campagne à planifier qui n'aura pas lieu (même
// droit que supprimer une campagne). Si Proforma la renvoie ensuite avec la même clé, elle revient.
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.suppression);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const supprimee = await prisma.campagneAPlanifier.deleteMany({ where: { id_a_planifier: id } });
    if (supprimee.count === 0) throw new AppError("Cette campagne à planifier n'existe plus.", 404);
    return NextResponse.json({ message: "Campagne à planifier retirée." });
  } catch (error) {
    return handleApiError(error);
  }
}
