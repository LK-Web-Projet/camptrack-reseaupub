import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { verifyIntegrationOrApiKey } from "./rbac/apiKeyService";

// Vérifie la clé Bearer envoyée par une app externe (ex: app proforma, FlyTrack, IA Vidéo) ou un cron.
// Supporte à la fois les clés d'API dynamiques en base (avec permissions et traçabilité)
// et les variables d'environnement de transition.
export async function verifyIntegrationKeyAsync(
  request: NextRequest,
  options?: {
    envVarName?: string;
    requiredPermission?: string;
  }
): Promise<NextResponse | null> {
  const envVarName = options?.envVarName || "CAMPTRACK_INTEGRATION_API_KEY";
  const authHeader = request.headers.get("authorization");

  // Si c'est un secret de tâche planifiée interne (ex: CRON_SECRET)
  if (envVarName === "CRON_SECRET") {
    const cronKey = process.env.CRON_SECRET;
    if (!cronKey) {
      console.error("[CRON] CRON_SECRET non configurée");
      return NextResponse.json({ error: "Configuration serveur manquante" }, { status: 500 });
    }
    const expectedAuth = `Bearer ${cronKey}`;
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

  // Vérification de la clé d'API (dynamique ou variable d'env)
  const result = await verifyIntegrationOrApiKey(authHeader, options?.requiredPermission, {
    path: request.nextUrl.pathname,
    method: request.method,
    ip: request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown",
  });

  if (!result.ok) {
    // Si la vérification échoue, vérifier si une variable spécifique d'env (ex: CAMPTRACK_VIDEO_INTEGRATION_API_KEY) correspond
    if (envVarName && envVarName !== "CAMPTRACK_INTEGRATION_API_KEY") {
      const specificEnvKey = process.env[envVarName];
      if (specificEnvKey && authHeader) {
        const expected = `Bearer ${specificEnvKey}`;
        try {
          if (authHeader.length === expected.length && timingSafeEqual(Buffer.from(authHeader), Buffer.from(expected))) {
            return null;
          }
        } catch {}
      }
    }
    return NextResponse.json({ error: result.error || "Non autorisé" }, { status: result.status || 401 });
  }

  return null;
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
