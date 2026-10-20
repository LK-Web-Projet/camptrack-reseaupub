/**
 * API Endpoint: Compteur de Notifications Non Lues
 * GET /api/notifications/count
 */

import { NextRequest, NextResponse } from 'next/server';
import { notificationService } from '@/lib/services/notificationService';
import { requireAuth } from '@/lib/middleware/authMiddleware';
import { handleApiError } from '@/lib/utils/errorHandler';

export async function GET(request: NextRequest) {
    try {
        const authCheck = await requireAuth(request);
        if (!authCheck.ok) return authCheck.response;

        const count = await notificationService.getUnreadCount(authCheck.user.id_user);

        return NextResponse.json({ count });
    } catch (error) {
        return handleApiError(error);
    }
}
