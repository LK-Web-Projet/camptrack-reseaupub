import { useState, useEffect, useCallback } from 'react';

export interface Notification {
    id_notification: string;
    type: string;
    priority: string;
    user_id: string;
    entity_type: string;
    entity_id: string;
    title: string;
    message: string;
    action_url?: string;
    metadata?: any;
    is_read: boolean;
    read_at?: string;
    created_at: string;
}

interface UseNotificationsReturn {
    notifications: Notification[];
    unreadCount: number;
    loading: boolean;
    error: string | null;
    refresh: () => Promise<void>;
    markAsRead: (id: string) => Promise<void>;
    markAllAsRead: () => Promise<void>;
}

export function useNotifications(): UseNotificationsReturn {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // helper: fetch with credentials and retry once after refresh on 401
    async function apiFetch(input: RequestInfo, init?: RequestInit) {
        const opts: RequestInit = { ...(init || {}), credentials: 'include' };
        let res = await fetch(input, opts);
        if (res.status === 401) {
            // try refresh token once
            try {
                const refreshRes = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
                if (refreshRes.ok) {
                    // retry original request
                    res = await fetch(input, opts);
                }
            } catch (e) {
                console.warn('Refresh token request failed', e);
            }
        }
        return res;
    }

    const fetchNotifications = useCallback(async () => {
        try {
            setLoading(true);
            const response = await apiFetch('/api/notifications?limit=20');

            if (!response.ok) {
                if (response.status === 500 || response.status === 401) {
                    console.warn('Impossible de récupérer les notifications (Session possiblement expirée ou erreur serveur)');
                    setNotifications([]);
                    return;
                }
                throw new Error(`Failed to fetch notifications: ${response.status}`);
            }

            const data = await response.json();
            setNotifications(data.notifications);
            setUnreadCount(data.unread_count);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'An error occurred');
            console.warn('Error fetching notifications:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    const markAsRead = async (id: string) => {
        try {
            // Optimistic update
            setNotifications(prev =>
                prev.map(n => n.id_notification === id ? { ...n, is_read: true } : n)
            );
            setUnreadCount(prev => Math.max(0, prev - 1));

            const response = await apiFetch(`/api/notifications/${id}/read`, {
                method: 'PUT'
            });

            if (!response.ok) {
                throw new Error('Failed to mark notification as read');
            }
        } catch (err) {
            console.error('Error marking notification as read:', err);
            fetchNotifications();
        }
    };

    const markAllAsRead = async () => {
        try {
            // Optimistic update
            setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
            setUnreadCount(0);

            const response = await apiFetch('/api/notifications/read-all', {
                method: 'PUT'
            });

            if (!response.ok) {
                throw new Error('Failed to mark all notifications as read');
            }
        } catch (err) {
            console.error('Error marking all notifications as read:', err);
            fetchNotifications();
        }
    };

    useEffect(() => {
        fetchNotifications();

        // Optional: Poll for new notifications every minute
        const interval = setInterval(fetchNotifications, 60000);
        return () => clearInterval(interval);
    }, [fetchNotifications]);

    return {
        notifications,
        unreadCount,
        loading,
        error,
        refresh: fetchNotifications,
        markAsRead,
        markAllAsRead
    };
}