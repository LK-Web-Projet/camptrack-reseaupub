import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/middleware/authMiddleware";
import { handleApiError } from "@/lib/utils/errorHandler";

// GET /api/auth/me - Récupérer le profil complet de l'utilisateur connecté
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAuth(request);
    if (!authCheck.ok) return authCheck.response;

    const user = await prisma.user.findUnique({
      where: { id_user: authCheck.user.id_user },
      select: {
        id_user: true,
        nom: true,
        prenom: true,
        nom_utilisateur: true,
        type_user: true,
        email: true,
        contact: true,
        is_active: true,
        created_at: true,
        updated_at: true,
      }
    });

    if (!user) {
      return NextResponse.json({ error: "Utilisateur non trouvé" }, { status: 404 });
    }

    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}
