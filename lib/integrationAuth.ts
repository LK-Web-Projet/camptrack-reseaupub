import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";

// Vérifie la clé Bearer envoyée par une app externe (ex: app proforma) sur les routes
// /api/integration/*. Comparaison timing-safe, même pattern que CRON_SECRET (campagnes/cron/route.ts).
// `envVarName` permet à un appelant d'utiliser une clé dédiée (ex: le service IA vidéo) plutôt que la
// clé partagée par défaut — pour pouvoir révoquer chaque intégration indépendamment.
export function verifyIntegrationKey(request: NextRequest, envVarName: string = "CAMPTRACK_INTEGRATION_API_KEY"): NextResponse | null {
  const authHeader = request.headers.get("authorization");
  const integrationKey = process.env[envVarName];

  if (!integrationKey) {
    console.error(`[INTEGRATION] ${envVarName} non configurée`);
    return NextResponse.json({ error: "Configuration serveur manquante" }, { status: 500 });
  }

  const expectedAuth = `Bearer ${integrationKey}`;
  let authorized = false;
  try {
    authorized = authHeader !== null &&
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
