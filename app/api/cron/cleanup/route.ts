import { NextRequest, NextResponse } from "next/server";
import { cleanupExpiredTokens } from "@/lib/auth/tokenCleanup";
import { verifyIntegrationKey } from "@/lib/integrationAuth";

// GET /api/cron/cleanup - Purge des tokens expirés (cron, protégé par CRON_SECRET)
export async function GET(request: NextRequest) {
  const refus = verifyIntegrationKey(request, "CRON_SECRET");
  if (refus) return refus;

  try {
    const result = await cleanupExpiredTokens();
    return NextResponse.json({
      success: true,
      message: "Nettoyage terminé",
      result
    });
  } catch (_error) {
    return NextResponse.json({
      success: false,
      error: "Échec du nettoyage"
    }, { status: 500 });
  }
}
