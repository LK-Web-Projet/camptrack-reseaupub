import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { TOUS } from "@/lib/permissions";
import { autoTerminateCampaigns, autoTerminationCache } from "@/lib/utils/campaignAutoTermination";
import { autoReleaseProviders, autoReleaseCache } from "@/lib/utils/providerAutoRelease";
import { handleApiError } from "@/lib/utils/errorHandler";

export async function POST(request: NextRequest) {
  try {
    // 1. Authentification standard (tous les utilisateurs connectés ont le droit)
    const authCheck = await requireRoles(request, TOUS);
    if (!authCheck.ok) return authCheck.response;

    let terminationResult = {
      success: true,
      campaignsTerminated: 0,
      providersReleased: 0,
      affectationsClosed: 0,
      terminatedCampaignIds: [] as string[]
    };
    
    let releaseResult = {
      success: true,
      providersReleased: 0,
      affectationsClosed: 0,
      releasedProviderIds: [] as string[]
    };

    let cacheUsed = false;

    // Utiliser les caches de 5 minutes de auto-release et auto-termination
    const runTermination = autoTerminationCache.shouldExecute();
    const runRelease = autoReleaseCache.shouldExecute();

    if (runTermination || runRelease) {
      if (runTermination) {
        const res = await autoTerminateCampaigns(prisma);
        terminationResult = {
          success: res.success,
          campaignsTerminated: res.campaignsTerminated,
          providersReleased: res.providersReleased,
          affectationsClosed: res.affectationsClosed,
          terminatedCampaignIds: res.terminatedCampaignIds
        };
        if (res.success) {
          autoTerminationCache.markExecuted();
        }
      }

      if (runRelease) {
        const res = await autoReleaseProviders(prisma);
        releaseResult = {
          success: res.success,
          providersReleased: res.providersReleased,
          affectationsClosed: res.affectationsClosed,
          releasedProviderIds: res.releasedProviderIds
        };
        if (res.success) {
          autoReleaseCache.markExecuted();
        }
      }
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
