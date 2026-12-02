/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  deleteNotificationRequest,
  fetchNotifications,
  mapNotificationRow,
  markAllNotificationsReadRequest,
  markNotificationReadRequest,
} from '../services/notificationService';

const RektorNotificationContext = createContext(null);

function mapRektorNotification(n, i) {
  const base = mapNotificationRow(n, i);
  const rawTone = String(n.tag_tone || n.accent || 'navy').toLowerCase();
  const tagTone = ['amber', 'red', 'green', 'maroon', 'navy'].includes(rawTone) ? rawTone : 'navy';
  return {
    ...base,
    tagTone,
    unit: n.ref_unit || base.ref || 'Universitas Adzkia',
    actions: Array.isArray(base.actions) ? base.actions : [],
  };
}

export function RektorNotificationProvider({ children }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchNotifications();
      setItems(list.map(mapRektorNotification));
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchNotifications()
      .then((list) => {
        if (!active) return;
        setItems(list.map(mapRektorNotification));
        setError(null);
      })
      .catch((e) => {
        if (active) setError(e);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const setRead = useCallback(async (id, read = true) => {
    await markNotificationReadRequest(id, read);
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, unread: !read } : n)));
  }, []);

  const markAllRead = useCallback(async () => {
    await markAllNotificationsReadRequest();
    setItems((prev) => prev.map((n) => ({ ...n, unread: false })));
  }, []);

  const remove = useCallback(async (id) => {
    await deleteNotificationRequest(id);
    setItems((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const value = useMemo(
    () => ({
      items,
      loading,
      error,
      refresh,
      total: items.length,
      unreadCount: items.filter((n) => n.unread).length,
      setRead,
      markAllRead,
      remove,
    }),
    [items, loading, error, refresh, setRead, markAllRead, remove]
  );

  return <RektorNotificationContext.Provider value={value}>{children}</RektorNotificationContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRektorNotifications() {
  const ctx = useContext(RektorNotificationContext);
  if (!ctx) throw new Error('useRektorNotifications harus dipakai di dalam RektorNotificationProvider');
  return ctx;
}
