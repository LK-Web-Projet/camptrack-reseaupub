import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { autoReleaseProviders } from "@/lib/utils/providerAutoRelease";
import { handleApiError } from "@/lib/utils/errorHandler";
import { verifyIntegrationKey } from "@/lib/integrationAuth";

/**
 * GET /api/prestataires/cron
 * 
 * Endpoint dédié pour l'auto-libération des prestataires dont la date_fin est passée.
 * Destiné à être appelé par un cron job (service externe).
 * 
 * Sécurité : Protégé par une clé secrète dans les headers
 */
export async function GET(request: NextRequest) {
    try {
        // Vérification de la clé secrète (comparaison timing-safe)
        const refus = verifyIntegrationKey(request, 'CRON_SECRET');
        if (refus) return refus;

        // Exécuter l'auto-libération
        // console.log('[CRON-PROVIDERS] Démarrage de l\'auto-libération des prestataires...');
        const startTime = Date.now();

        const result = await autoReleaseProviders(prisma);

        const executionTime = Date.now() - startTime;

        // Retourner un rapport détaillé
        return NextResponse.json({
            success: result.success,
            timestamp: new Date().toISOString(),
            executionTimeMs: executionTime,
            statistics: {
                providersReleased: result.providersReleased,
                affectationsClosed: result.affectationsClosed
            },
            releasedProviderIds: result.releasedProviderIds,
            error: result.error
        });

    } catch (error) {
        console.error('[CRON-PROVIDERS] Erreur lors de l\'exécution du cron:', error);
        return handleApiError(error);
    }
}
