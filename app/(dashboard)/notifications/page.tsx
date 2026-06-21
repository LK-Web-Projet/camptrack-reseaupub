"use client";

import { useEffect, useState } from "react";

interface NotificationItem {
  id_notification: string;
  title: string;
  message: string;
  created_at: string;
  is_read: boolean;
  action_url?: string | null;
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchNotifications = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/notifications?limit=100', { credentials: 'include' });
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
      const res = await fetch(`/api/notifications/${id}/read`, { method: 'PUT', credentials: 'include' });
      if (!res.ok) throw new Error('Erreur');
      setNotifications(prev => prev.map(n => n.id_notification === id ? { ...n, is_read: true } : n));
    } catch (e) { /* ignore */ }
  };

  const remove = async (id: string) => {
    try {
      const res = await fetch(`/api/notifications/${id}`, { method: 'DELETE', credentials: 'include' });
      if (!res.ok) throw new Error('Erreur');
      setNotifications(prev => prev.filter(n => n.id_notification !== id));
    } catch (e) { /* ignore */ }
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-bold">Notifications</h1>
        <div className="flex items-center gap-2">
          <button onClick={fetchNotifications} className="px-3 py-1 bg-gray-100 rounded">Rafraîchir</button>
        </div>
      </div>

      {loading && <div>Chargement...</div>}
      {error && <div className="text-red-500">{error}</div>}

      {notifications.length === 0 && !loading && (
        <div className="text-gray-500">Aucune notification</div>
      )}

      <ul className="space-y-3">
        {notifications.map(n => (
          <li key={n.id_notification} className={`p-3 border rounded ${n.is_read ? 'bg-white' : 'bg-gray-50'}`}>
            <div className="flex items-start justify-between">
              <div>
                <div className="text-sm font-semibold">{n.title}</div>
                <div className="text-xs text-gray-500 mt-1">{n.message}</div>
                <div className="text-[11px] text-gray-400 mt-2">{new Date(n.created_at).toLocaleString('fr-FR')}</div>
              </div>
              <div className="flex flex-col items-end gap-2">
                {!n.is_read && <button onClick={() => markAsRead(n.id_notification)} className="text-xs px-2 py-1 bg-emerald-50 text-emerald-700 rounded">Marquer lu</button>}
                <button onClick={() => remove(n.id_notification)} className="text-xs px-2 py-1 bg-red-50 text-red-600 rounded">Supprimer</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
