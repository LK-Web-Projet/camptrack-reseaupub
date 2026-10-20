/**
 * API Endpoint: Génération des Notifications (Cron Job)
 * GET /api/notifications/generate
 * Protégé par CRON_SECRET
 */

import { NextRequest, NextResponse } from 'next/server';
import { notificationService } from '@/lib/services/notificationService';
import { verifyIntegrationKey } from '@/lib/integrationAuth';

export async function GET(request: NextRequest) {
    try {
        // Vérification du secret pour le cron job (comparaison timing-safe)
        const refus = verifyIntegrationKey(request, 'CRON_SECRET');
        if (refus) return refus;

        // console.log('🚀 Démarrage de la génération des notifications...');
        const startTime = Date.now();

        // Générer les notifications
        const result = await notificationService.generateNotifications();

        const duration = Date.now() - startTime;

        console.log(`✅ Génération terminée en ${duration}ms`);

        return NextResponse.json({
            success: result.success,
            stats: {
                campaignNotifications: result.campaignNotifications,
                assignmentNotifications: result.assignmentNotifications,
                total: result.total
            },
            errors: result.errors,
            duration: `${duration}ms`,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error('❌ Erreur lors de la génération des notifications:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}
