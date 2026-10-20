import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/middleware/authMiddleware";
import { comparePassword, hashPassword } from "@/lib/auth/hash";
import { verifyRefreshToken, TokenPayload } from "@/lib/auth/jwt";
import { changeOwnPasswordSchema, validateData } from "@/lib/validation/schemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

type ChangePasswordData = { currentPassword: string; newPassword: string; confirmPassword: string };

// POST /api/auth/change-password - Changer son propre mot de passe (page Profil)
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireAuth(request);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();
    const validation = validateData<ChangePasswordData>(changeOwnPasswordSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const { currentPassword, newPassword } = validation.data;
    const userId = authCheck.user.id_user;

    const user = await prisma.user.findUnique({
      where: { id_user: userId },
      select: { password: true }
    });
    if (!user || !(await comparePassword(currentPassword, user.password))) {
      throw new AppError("Mot de passe actuel incorrect", 400);
    }

    // Session en cours (cookie refreshToken) : conservée, toutes les autres sont fermées.
    let jtiCourant: string | undefined;
    const refreshCookie = request.cookies.get("refreshToken")?.value;
    if (refreshCookie) {
      try {
        jtiCourant = verifyRefreshToken<TokenPayload>(refreshCookie).jti;
      } catch {
        // Cookie invalide ou expiré : toutes les sessions seront fermées, y compris celle-ci.
      }
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id_user: userId },
        data: { password: await hashPassword(newPassword) }
      }),
      prisma.refreshToken.updateMany({
        where: { userId, revoked: false, ...(jtiCourant ? { NOT: { jti: jtiCourant } } : {}) },
        data: { revoked: true }
      })
    ]);

    return NextResponse.json({ message: "Mot de passe changé avec succès" });
  } catch (error) {
    return handleApiError(error);
  }
}
