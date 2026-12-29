import { PrismaClient } from '@prisma/client';
import { libererPrestataires } from '@/lib/business/uninstallation';
import { notifierCampagnesTerminees } from '@/lib/business/notificationFinCampagne';

/**
 * Interface pour le résultat de l'auto-clôture des campagnes
 */
export interface AutoTerminationResult {
    success: boolean;
    campaignsTerminated: number;
    providersReleased: number;
    affectationsClosed: number;
    terminatedCampaignIds: string[];
    error?: string;
}

/**
 * Fonction utilitaire pour clôturer automatiquement les campagnes expirées
 * et libérer les prestataires assignés
 * 
 * @param prisma - Instance PrismaClient (ou transaction)
 * @returns Résultat de l'opération avec statistiques
 */
export async function autoTerminateCampaigns(
    prisma: PrismaClient | any
): Promise<AutoTerminationResult> {
    try {
        const now = new Date();

        // Identifier les campagnes expirées (date_fin passée et non terminées)
        const expiredCampaigns = await prisma.campagne.findMany({
            where: {
                date_fin: { lt: now },
                status: { notIn: ['TERMINEE', 'ANNULEE'] }
            },
            select: {
                id_campagne: true,
                nom_campagne: true,
                date_fin: true
            }
        });

        const expiredCampaignIds = expiredCampaigns.map((c: { id_campagne: string }) => c.id_campagne);

        if (expiredCampaignIds.length === 0) {
            return {
                success: true,
                campaignsTerminated: 0,
                providersReleased: 0,
                affectationsClosed: 0,
                terminatedCampaignIds: []
            };
        }

        // Transaction atomique : clôture + libération des prestataires
        let totalProvidersReleased = 0;
        // Campagnes réellement passées en TERMINEE par cette exécution : si une autre exécution (minuterie,
        // navigateur) vient de les clôturer, elles n'y sont pas et ne sont pas notifiées deux fois.
        let idsClotures: string[] = [];
        await prisma.$transaction(async (tx: any) => {
            const cloturees = await tx.campagne.updateManyAndReturn({
                where: { id_campagne: { in: expiredCampaignIds }, status: { notIn: ['TERMINEE', 'ANNULEE'] } },
                data: { status: 'TERMINEE' },
                select: { id_campagne: true }
            });
            idsClotures = cloturees.map((c: { id_campagne: string }) => c.id_campagne);

            // Marquer toutes les affectations actives/inactives comme INACTIF
            await tx.prestataireCampagne.updateMany({
                where: {
                    id_campagne: { in: expiredCampaignIds },
                    status: { in: ['ACTIF', 'INACTIF'] }
                },
                data: { status: 'INACTIF' }
            });

            // Libérer les prestataires concernés
            const affectations = await tx.prestataireCampagne.findMany({
                where: { id_campagne: { in: expiredCampaignIds } },
                select: { id_prestataire: true }
            });

            const ids = [...new Set(affectations.map((a: { id_prestataire: string }) => a.id_prestataire))];
            if (ids.length > 0) {
                const result = await tx.prestataire.updateMany({
                    where: { id_prestataire: { in: ids } },
                    data: { disponible: true }
                });
                totalProvidersReleased = result.count;
            }
        });

        await notifierCampagnesTerminees(idsClotures);

        console.log(`[AUTO-TERMINATION] ${expiredCampaignIds.length} campagne(s) clôturée(s), ${totalProvidersReleased} prestataire(s) libéré(s)`);

        return {
            success: true,
            campaignsTerminated: expiredCampaignIds.length,
            providersReleased: totalProvidersReleased,
            affectationsClosed: 0,
            terminatedCampaignIds: expiredCampaignIds
        };

    } catch (error) {
        console.error('[AUTO-TERMINATION] Erreur lors de la clôture automatique:', error);
        return {
            success: false,
            campaignsTerminated: 0,
            providersReleased: 0,
            affectationsClosed: 0,
            terminatedCampaignIds: [],
            error: error instanceof Error ? error.message : 'Erreur inconnue'
        };
    }
}

/**
 * Cache simple pour éviter l'exécution trop fréquente
 */
class AutoTerminationCache {
    private lastExecution: Date | null = null;
    private readonly CACHE_DURATION_MS = 5 * 60 * 1000; // 5 minutes

    shouldExecute(): boolean {
        if (!this.lastExecution) {
            return true;
        }

        const now = new Date();
        const timeSinceLastExecution = now.getTime() - this.lastExecution.getTime();
        return timeSinceLastExecution >= this.CACHE_DURATION_MS;
    }

    markExecuted(): void {
        this.lastExecution = new Date();
    }

    reset(): void {
        this.lastExecution = null;
    }
}

export const autoTerminationCache = new AutoTerminationCache();
