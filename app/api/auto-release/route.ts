import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { TOUS } from "@/lib/permissions";
import { autoTerminateCampaigns, autoTerminationCache } from "@/lib/utils/campaignAutoTermination";
import { autoReleaseProviders, autoReleaseCache } from "@/lib/utils/providerAutoRelease";
import { handleApiError } from "@/lib/utils/errorHandler";

export async function POST(request: NextRequest) {
  // Temporary safety switch: disable auto-release/auto-termination via env var while debugging production issues
  if (process.env.DISABLE_AUTO_RELEASE === 'true' || process.env.DISABLE_AUTO_TERMINATION === 'true') {
    console.warn('[AUTO-RELEASE] Auto-release / auto-termination disabled by DISABLE_AUTO_RELEASE / DISABLE_AUTO_TERMINATION');
    return NextResponse.json({ success: false, message: 'Auto-release/auto-termination temporarily disabled on this environment' }, { status: 503 });
  }
  try {
    // 1. Authentification standard (tous les utilisateurs connectés ont le droit)
    const authCheck = await requireRoles(request, TOUS);
    if (!authCheck.ok) return authCheck.response;

    const terminationResult = {
      success: true,
      campaignsTerminated: 0,
      providersReleased: 0,
      affectationsClosed: 0,
      terminatedCampaignIds: [] as string[]
    };
    
    const releaseResult = {
      success: true,
      providersReleased: 0,
      affectationsClosed: 0,
      releasedProviderIds: [] as string[]
    };

    let cacheUsed = false;

    // Utiliser les caches de 5 minutes de auto-release et auto-termination
    const runTermination = autoTerminationCache.shouldExecute();
    const runRelease = autoReleaseCache.shouldExecute();

    // Marquer le cache immédiatement (avant le travail async) pour qu'une requête
    // concurrente (double effect React en dev, navigation rapide, etc.) ne repasse
    // pas le verrou pendant que ce job tourne encore.
    if (runTermination) autoTerminationCache.markExecuted();
    if (runRelease) autoReleaseCache.markExecuted();

    if (runTermination || runRelease) {
      // Lancer le travail en arrière-plan pour ne pas bloquer la requête
      (async () => {
        try {
          if (runTermination) {
            const res = await autoTerminateCampaigns(prisma);
            if (!res.success) {
              autoTerminationCache.reset(); // permettre un nouvel essai rapide en cas d'échec
            }
          }

          if (runRelease) {
            const res = await autoReleaseProviders(prisma);
            if (!res.success) {
              autoReleaseCache.reset();
            }
          }
        } catch (err) {
          console.error('[AUTO-RELEASE background] Erreur:', err);
        }
      })();

      // Réponse immédiate — travail lancé en arrière-plan
      return NextResponse.json({ success: true, cacheUsed: false, message: 'Auto-release started in background' });
    } else {
      cacheUsed = true;
    }

    return NextResponse.json({
      success: terminationResult.success && releaseResult.success,
      cacheUsed,
      termination: terminationResult,
      release: releaseResult
    });
  } catch (error) {
    return handleApiError(error);
  }
}
