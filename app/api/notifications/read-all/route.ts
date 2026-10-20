/**
 * API Endpoint: Marquer Toutes les Notifications comme Lues
 * PUT /api/notifications/read-all
 */

import { NextRequest, NextResponse } from 'next/server';
import { notificationService } from '@/lib/services/notificationService';
import { requireAuth } from '@/lib/middleware/authMiddleware';
import { handleApiError } from '@/lib/utils/errorHandler';

export async function PUT(request: NextRequest) {
    try {
        const authCheck = await requireAuth(request);
        if (!authCheck.ok) return authCheck.response;

        const count = await notificationService.markAllAsRead(authCheck.user.id_user);

        return NextResponse.json({
            success: true,
            message: `${count} notification(s) marquée(s) comme lue(s)`,
            count
        });
    } catch (error) {
        return handleApiError(error);
    }
}
