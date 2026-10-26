/**
 * API Endpoint: Supprimer une Notification
 * DELETE /api/notifications/[id]
 */

import { NextRequest, NextResponse } from 'next/server';
import { notificationService } from '@/lib/services/notificationService';
import { requireAuth } from '@/lib/middleware/authMiddleware';
import { handleApiError, AppError } from '@/lib/utils/errorHandler';

export async function DELETE(
    request: NextRequest,
    props: { params: Promise<{ id: string }> }
) {
    try {
        const authCheck = await requireAuth(request);
        if (!authCheck.ok) return authCheck.response;

        const { id } = await props.params;

        const supprimee = await notificationService.deleteNotification(id, authCheck.user.id_user);
        if (!supprimee) {
            throw new AppError('Notification non trouvée', 404);
        }

        return NextResponse.json({ success: true, message: 'Notification supprimée' });
    } catch (error) {
        return handleApiError(error);
    }
}
