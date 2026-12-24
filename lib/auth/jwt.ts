import jwt from "jsonwebtoken";
import crypto from "crypto";

// Lazy getters with build-time fallbacks for Vercel
// In production, these MUST be set via environment variables
function getAccessSecret(): string {
  const secret = process.env.JWT_ACCESS_SECRET;

  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error("CRITICAL SECURITY ERROR: JWT_ACCESS_SECRET is not set in production!");
    }
    return 'dev-secret-key-not-for-production';
  }
  return secret;
}

function getRefreshSecret(): string {
  const secret = process.env.JWT_REFRESH_SECRET;

  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error("CRITICAL SECURITY ERROR: JWT_REFRESH_SECRET is not set in production!");
    }
    return 'dev-refresh-secret-not-for-production';
  }
  return secret;
}

export interface TokenPayload {
  userId: string;
  email: string;
  role: string;
  jti?: string; // JWT ID pour la révocation
  exp?: number;
  iat?: number;
}

export function signAccessToken(payload: TokenPayload): string {
  // Générer un ID unique pour ce token
  const jti = crypto.randomBytes(16).toString('hex');

  return jwt.sign(
    {
      ...payload,
      jti
    },
    getAccessSecret(),
    {
      algorithm: "HS256",
      // Access tokens valables 15 minutes (aligné avec le cookie accessToken)
      expiresIn: "15m",
      issuer: "campagne-app",
      subject: payload.userId
    }
  );
}

export function signRefreshToken(payload: TokenPayload): string {
  const jti = crypto.randomBytes(16).toString('hex');

  return jwt.sign(
    {
      ...payload,
      jti
    },
    getRefreshSecret(),
    {
      algorithm: "HS256",
      expiresIn: "7d",
      issuer: "campagne-app",
      subject: payload.userId
    }
  );
}

// Mêmes réglages qu'à la signature : un jeton signé autrement (autre algorithme, autre émetteur) est refusé.
const OPTIONS_VERIFICATION: jwt.VerifyOptions = { algorithms: ["HS256"], issuer: "campagne-app" };

export function verifyAccessToken<T = TokenPayload & { jti: string }>(token: string): T {
  try {
    return jwt.verify(token, getAccessSecret(), OPTIONS_VERIFICATION) as T;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new Error("ACCESS_TOKEN_EXPIRED");
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new Error("INVALID_ACCESS_TOKEN");
    }
    throw error;
  }
}

export function verifyRefreshToken<T = TokenPayload & { jti: string }>(token: string): T {
  try {
    return jwt.verify(token, getRefreshSecret(), OPTIONS_VERIFICATION) as T;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new Error("REFRESH_TOKEN_EXPIRED");
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new Error("INVALID_REFRESH_TOKEN");
    }
    throw error;
  }
}