/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  deleteNotificationRequest,
  fetchNotifications,
  mapNotificationRow,
  markAllNotificationsReadRequest,
  markNotificationReadRequest,
} from '../services/notificationService';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchNotifications();
      setItems(list.map((n, i) => mapNotificationRow(n, i)));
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
        setItems(list.map((n, i) => mapNotificationRow(n, i)));
        setError(null);
      })
      .catch((e) => {
        if (active) setError(e);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Menandai satu notifikasi sudah dibaca atau belum (tunggu respons API)
  const setRead = useCallback(async (id, read = true) => {
    await markNotificationReadRequest(id, read);
    setItems((prev) =>
      prev.map((n) => (n.id === id ? { ...n, unread: !read } : n))
    );
  }, []);

  // Menandai seluruh notifikasi sudah dibaca (tunggu respons API)
  const markAllRead = useCallback(async () => {
    await markAllNotificationsReadRequest();
    setItems((prev) => prev.map((n) => ({ ...n, unread: false })));
  }, []);

  // Menghapus notifikasi (tunggu respons API)
  const remove = useCallback(async (id) => {
    await deleteNotificationRequest(id);
    setItems((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const value = useMemo(
    () => ({
      items,
      loading,
      error,
      unreadCount: items.filter((n) => n.unread).length,
      refresh: loadNotifications,
      setRead,
      markAllRead,
      remove,
    }),
    [items, loading, error, loadNotifications, setRead, markAllRead, remove]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

// Custom hook untuk mengakses NotificationContext
export function useNotifications() {
  const ctx = useContext(NotificationContext);

  if (!ctx) {
    throw new Error(
      'useNotifications harus dipakai di dalam NotificationProvider'
    );
  }

  return ctx;
}
