"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";

interface NotificationItem {
  id_notification: string;
  title: string;
  message: string;
  created_at: string;
  is_read: boolean;
  action_url?: string | null;
}

export default function NotificationsPage() {
  const { apiClient } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchNotifications = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient('/api/notifications?limit=100');
      if (!res.ok) throw new Error(`Erreur ${res.status}`);
      const body = await res.json();
      setNotifications(body.notifications || []);
    } catch (e: any) {
      setError(e.message || 'Erreur chargement');
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchNotifications(); }, []);

  const markAsRead = async (id: string) => {
    try {
      const res = await apiClient(`/api/notifications/${id}/read`, { method: 'PUT' });
      if (!res.ok) throw new Error('Erreur');
      setNotifications(prev => prev.map(n => n.id_notification === id ? { ...n, is_read: true } : n));
    } catch (e) { /* ignore */ }
  };

  const remove = async (id: string) => {
    try {
      const res = await apiClient(`/api/notifications/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Erreur');
      setNotifications(prev => prev.filter(n => n.id_notification !== id));
    } catch (e) { /* ignore */ }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-bold text-gray-900 dark:text-white">Notifications</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchNotifications}
            className="px-3 py-1.5 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition"
          >
            Rafraîchir
          </button>
        </div>
      </div>

      {loading && <div className="text-gray-500 dark:text-gray-400">Chargement...</div>}
      {error && <div className="text-red-600 dark:text-red-400">{error}</div>}

      {notifications.length === 0 && !loading && (
        <div className="text-gray-500 dark:text-gray-400">Aucune notification</div>
      )}

      <ul className="space-y-3">
        {notifications.map(n => (
          <li
            key={n.id_notification}
            className={`p-3 border rounded-lg border-gray-200 dark:border-gray-700 ${n.is_read ? 'bg-white dark:bg-gray-800' : 'bg-gray-50 dark:bg-gray-700/40'
              }`}
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-sm font-semibold text-gray-900 dark:text-white">{n.title}</div>
                <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{n.message}</div>
                <div className="text-[11px] text-gray-400 dark:text-gray-500 mt-2">{new Date(n.created_at).toLocaleString('fr-FR')}</div>
              </div>
              <div className="flex flex-col items-end gap-2">
                {!n.is_read && (
                  <button
                    onClick={() => markAsRead(n.id_notification)}
                    className="text-xs px-2 py-1 rounded bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400"
                  >
                    Marquer lu
                  </button>
                )}
                <button
                  onClick={() => remove(n.id_notification)}
                  className="text-xs px-2 py-1 rounded bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400"
                >
                  Supprimer
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
