import { api } from './api';
import { mapNotificationRow } from './unitService';

/**
 * Ambil daftar notifikasi dari backend: GET /api/notifications
 */
export async function fetchNotifications(params = {}) {
  const qs = new URLSearchParams(params).toString();
  const path = qs ? `/notifications?${qs}` : '/notifications';
  const data = await api.get(path);
  return Array.isArray(data?.notifications) ? data.notifications : [];
}

/**
 * Tandai satu notifikasi dibaca/belum dibaca: PUT /api/notifications/:id/read
 */
export async function markNotificationReadRequest(id, read = true) {
  return api.put(`/notifications/${encodeURIComponent(id)}/read`, { read });
}

/**
 * Tandai semua notifikasi dibaca: PUT /api/notifications/read-all
 */
export async function markAllNotificationsReadRequest() {
  return api.put('/notifications/read-all');
}

/**
 * Hapus notifikasi: DELETE /api/notifications/:id
 */
export async function deleteNotificationRequest(id) {
  return api.del(`/notifications/${encodeURIComponent(id)}`);
}

export { mapNotificationRow };
