/**
 * API Endpoint: Marquer une Notification comme Lue
 * PUT /api/notifications/[id]/read
 */

import { NextRequest, NextResponse } from 'next/server';
import { notificationService } from '@/lib/services/notificationService';
import { requireAuth } from '@/lib/middleware/authMiddleware';
import { handleApiError, AppError } from '@/lib/utils/errorHandler';

export async function PUT(
    request: NextRequest,
    props: { params: Promise<{ id: string }> }
) {
    try {
        const authCheck = await requireAuth(request);
        if (!authCheck.ok) return authCheck.response;

        const { id } = await props.params;

        const marquee = await notificationService.markAsRead(id, authCheck.user.id_user);
        if (!marquee) {
            throw new AppError('Notification non trouvée', 404);
        }

        return NextResponse.json({
            success: true,
            message: 'Notification marquée comme lue'
        });
    } catch (error) {
        return handleApiError(error);
    }
}
