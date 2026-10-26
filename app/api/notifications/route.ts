/**
 * API Endpoint: Liste des Notifications
 * GET /api/notifications
 * Récupère les notifications de l'utilisateur connecté
 */

import { NextRequest, NextResponse } from 'next/server';
import { notificationService } from '@/lib/services/notificationService';
import { requireAuth } from '@/lib/middleware/authMiddleware';
import { handleApiError } from '@/lib/utils/errorHandler';

export async function GET(request: NextRequest) {
    try {
        const authCheck = await requireAuth(request);
        if (!authCheck.ok) return authCheck.response;

        const userId = authCheck.user.id_user;

        // Récupérer les paramètres de requête (bornés : un NaN ou une limite énorme irait jusqu'à Prisma)
        const { searchParams } = new URL(request.url);
        const unreadOnly = searchParams.get('unread') === 'true';
        const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10) || 20));
        const offset = Math.max(0, parseInt(searchParams.get('offset') || '0', 10) || 0);

        // Optionnel : lancer la génération des notifications si nécessaire (rate-limited)
        try {
            if (notificationService.shouldGenerate(5)) {
                // Lancer la génération en tâche de fond sans bloquer la requête
                // On capture les erreurs pour ne pas laisser d'erreur non gérée
                (async () => {
                    try {
                        await notificationService.generateNotifications();
                    } catch (err) {
                        console.error('Erreur génération notifications (tâche de fond):', err);
                    }
                })();
            }
        } catch (e) {
            console.error('Erreur lors du déclenchement de la génération (non bloquante):', e);
        }

        // Récupérer les notifications
        const notifications = await notificationService.getUserNotifications(userId, {
            unreadOnly,
            limit,
            offset
        });

        // console.log(`[API Debug] Fetching notifications for UserID: ${userId}`);
        // console.log(`[API Debug] Found ${notifications.length} notifications`);

        // Compter le total de notifications non lues
        const unreadCount = await notificationService.getUnreadCount(userId);

        return NextResponse.json({
            notifications,
            total: notifications.length,
            unread_count: unreadCount,
            has_more: notifications.length === limit
        });

    } catch (error) {
        return handleApiError(error);
    }
}
