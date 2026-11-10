import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { verifyIntegrationOrApiKey } from "./rbac/apiKeyService";

// Vérifie la clé Bearer envoyée par une app externe (ex: app proforma, FlyTrack, IA Vidéo) :
// d'abord les clés d'API créées depuis l'admin (permission requise + traçabilité), puis, pour la
// transition, la clé d'environnement propre à CETTE route (envVarName) — jamais celle d'une autre
// intégration (la clé proforma ne doit pas ouvrir les routes vidéo).
export async function verifyIntegrationKeyAsync(
  request: NextRequest,
  options: {
    requiredPermission: string;
    envVarName?: string;
  }
): Promise<NextResponse | null> {
  const envVarName = options.envVarName || "CAMPTRACK_INTEGRATION_API_KEY";
  const authHeader = request.headers.get("authorization");

  const result = await verifyIntegrationOrApiKey(authHeader, options.requiredPermission, {
    path: request.nextUrl.pathname,
    method: request.method,
    ip: request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown",
  });
  if (result.ok) return null;

  if (result.inconnue) {
    const envKey = process.env[envVarName];
    if (envKey && authHeader) {
      const expected = `Bearer ${envKey}`;
      if (authHeader.length === expected.length && timingSafeEqual(Buffer.from(authHeader), Buffer.from(expected))) {
        return null;
      }
    }
  }

  return NextResponse.json({ error: result.error || "Non autorisé" }, { status: result.status || 401 });
}

// Fonction synchrone conservée pour compatibilité immédiate avec le code existant
export function verifyIntegrationKey(
  request: NextRequest,
  envVarName: string = "CAMPTRACK_INTEGRATION_API_KEY"
): NextResponse | null {
  const authHeader = request.headers.get("authorization");
  const integrationKey = process.env[envVarName];

  if (!integrationKey) {
    console.error(`[INTEGRATION] ${envVarName} non configurée`);
    return NextResponse.json({ error: "Configuration serveur manquante" }, { status: 500 });
  }

  const expectedAuth = `Bearer ${integrationKey}`;
  let authorized = false;
  try {
    authorized =
      authHeader !== null &&
      authHeader.length === expectedAuth.length &&
      timingSafeEqual(Buffer.from(authHeader), Buffer.from(expectedAuth));
  } catch {
    authorized = false;
  }

  if (!authorized) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  return null;
}
