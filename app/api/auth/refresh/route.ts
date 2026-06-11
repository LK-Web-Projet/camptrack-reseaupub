import { NextResponse } from "next/server";
import { signAccessToken, signRefreshToken, verifyRefreshToken, TokenPayload } from "@/lib/auth/jwt";
import { prisma } from "@/lib/prisma";
import { hashPassword, comparePassword } from "@/lib/auth/hash";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    let refreshToken = body?.refreshToken;

    // Vérifier aussi dans les cookies
    if (!refreshToken) {
      const cookies = req.headers.get("cookie") || "";
      const refreshTokenCookie = cookies
        .split(";")
        .find(c => c.trim().startsWith("refreshToken="));

      if (refreshTokenCookie) {
        // Utiliser indexOf pour éviter de couper le JWT qui peut contenir des "="
        const eqIndex = refreshTokenCookie.indexOf("=");
        refreshToken = refreshTokenCookie.substring(eqIndex + 1).trim();
      }
    }

    if (!refreshToken) {
      throw new AppError("Refresh token manquant", 400);
    }

    // Vérification JWT du refresh token
    let payload: TokenPayload;
    try {
      payload = verifyRefreshToken<TokenPayload>(refreshToken);
    } catch (error) {
      const err = error as Error;
      if (err.message === "REFRESH_TOKEN_EXPIRED") {
        throw new AppError("Refresh token expiré", 401);
      }
      throw new AppError("Refresh token invalide", 401);
    }

    // Vérifier en base de données via le jti (lookup O(1), sans boucle bcrypt)
    if (!payload.jti) {
      throw new AppError("Refresh token invalide (jti manquant)", 401);
    }

    const tokenRecord = await prisma.refreshToken.findUnique({
      where: { jti: payload.jti }
    });

    if (!tokenRecord || tokenRecord.revoked || tokenRecord.expires_at < new Date()) {
      throw new AppError("Refresh token révoqué ou expiré", 401);
    }

    // Vérifier l'intégrité du token (une seule opération bcrypt)
    const isMatch = await comparePassword(refreshToken, tokenRecord.token_hash);
    if (!isMatch) {
      throw new AppError("Refresh token invalide", 401);
    }

    // Révoquer l'ancien token
    await prisma.refreshToken.update({
      where: { id: tokenRecord.id },
      data: { revoked: true }
    });

    // Vérifier l'utilisateur
    const user = await prisma.user.findFirst({
      where: {
        id_user: payload.userId,
        is_active: true
      },
      select: {
        id_user: true,
        email: true,
        type_user: true,
        nom: true,
        prenom: true
      }
    });

    if (!user) {
      throw new AppError("Utilisateur introuvable ou inactif", 401);
    }

    // Générer de nouveaux tokens
    const newTokenPayload = {
      userId: user.id_user,
      email: user.email,
      role: user.type_user
    };

    const newAccessToken = signAccessToken(newTokenPayload);
    const newRefreshToken = signRefreshToken(newTokenPayload);

    // Décoder le nouveau refresh token pour extraire son jti
    const newPayload = verifyRefreshToken<TokenPayload>(newRefreshToken);

    // Stocker le nouveau refresh token avec son jti
    const hashedNewRefresh = await hashPassword(newRefreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await prisma.refreshToken.create({
      data: {
        jti: newPayload.jti!,
        token_hash: hashedNewRefresh,
        userId: user.id_user,
        expires_at: expiresAt,
        revoked: false
      }
    });


    const response = NextResponse.json({
      success: true,
      accessToken: newAccessToken,
      refreshToken: newRefreshToken
    });

    // Mettre à jour les cookies
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict" as const,
      maxAge: 7 * 24 * 60 * 60,
      path: "/"
    };

    response.cookies.set("refreshToken", newRefreshToken, cookieOptions);
    response.cookies.set("accessToken", newAccessToken, {
      ...cookieOptions,
      maxAge: 15 * 60
    });

    return response;

  } catch (error) {
    return handleApiError(error);
  }
}