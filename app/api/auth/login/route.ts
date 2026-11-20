import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { comparePassword, hashPassword } from "@/lib/auth/hash";
import { signAccessToken, signRefreshToken, verifyRefreshToken, TokenPayload } from "@/lib/auth/jwt";
import { loginSchema, validateData } from "@/lib/validation/schemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { ipDuClient, verifierBlocage, enregistrerEchec, enregistrerSucces } from "@/lib/auth/loginRateLimit";


type LoginData = { email: string; password: string };

export async function POST(req: Request) {
  try {
    const body = await req.json();

    // Validation
    const validation = validateData<LoginData>(loginSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const { email, password } = validation.data;

    // Anti brute-force : vérifié avant toute lecture en base et avant bcrypt
    const ip = ipDuClient(req);
    const attente = verifierBlocage(ip, email);
    if (attente !== null) {
      const minutes = Math.ceil(attente / 60);
      return NextResponse.json(
        { error: `Trop de tentatives de connexion. Réessayez dans ${minutes} minute${minutes > 1 ? "s" : ""}.` },
        { status: 429, headers: { "Retry-After": String(attente) } }
      );
    }

    // Recherche utilisateur
    const user = await prisma.user.findFirst({
      // Insensible à la casse : "Jean@x.com" et "jean@x.com" désignent le même compte
      where: { email: { equals: email, mode: "insensitive" }, is_active: true },
      select: {
        id_user: true,
        nom: true,
        prenom: true,
        email: true,
        password: true,
        type_user: true,
        is_active: true
      }
    });

    if (!user) {
      enregistrerEchec(ip, email);
      throw new AppError("Email ou mot de passe incorrect", 401);
    }

    // Vérification mot de passe
    const passwordValid = await comparePassword(password, user.password);
    if (!passwordValid) {
      enregistrerEchec(ip, email);
      throw new AppError("Email ou mot de passe incorrect", 401);
    }
    enregistrerSucces(ip, email);

    // Génération des tokens
    const tokenPayload = {
      userId: user.id_user,
      email: user.email,
      role: user.type_user
    };

    const accessToken = signAccessToken(tokenPayload);
    const refreshToken = signRefreshToken(tokenPayload);

    // Décoder le refresh token pour extraire son jti
    const refreshPayload = verifyRefreshToken<TokenPayload>(refreshToken);

    // Stockage du refresh token (hashé) avec son jti pour lookup rapide
    const hashedRefreshToken = await hashPassword(refreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 jours

    await prisma.refreshToken.create({
      data: {
        jti: refreshPayload.jti!,
        token_hash: hashedRefreshToken,
        userId: user.id_user,
        expires_at: expiresAt,
        revoked: false,
      },
    });

    // Journalisation
    await prisma.auditLog.create({
      data: {
        user_id: user.id_user,
        action: "LOGIN",
        ressource: "AUTH",
        details: {
          timestamp: new Date().toISOString(),
          user_agent: req.headers.get("user-agent") || "unknown"
        },
        ip_address: req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown"
      }
    });

    // Réponse sans le mot de passe
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password: _, ...userWithoutPassword } = user;

    const response = NextResponse.json({
      success: true,
      user: userWithoutPassword,
      accessToken,
      // Le refresh token reste uniquement dans le cookie httpOnly : le renvoyer dans le JSON
      // le rendrait lisible par un script injecté dans la page.
    });

    // Cookies sécurisés
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict" as const,
      maxAge: 7 * 24 * 60 * 60, // 7 jours en secondes
      path: "/"
    };

    response.cookies.set("refreshToken", refreshToken, cookieOptions);
    response.cookies.set("accessToken", accessToken, {
      ...cookieOptions,
      maxAge: 15 * 60 // 15 minutes
    });

    return response;

  } catch (error) {
    return handleApiError(error);
  }
}