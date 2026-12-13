import { api } from './api';
import { mapNotificationRow } from './unitService';

export async function fetchNotifications(params = {}) {
  const qs = new URLSearchParams(params).toString();
  const path = qs ? `/notifications?${qs}` : '/notifications';
  const data = await api.get(path);
  return Array.isArray(data?.notifications) ? data.notifications : [];
}

export async function markNotificationReadRequest(id, read = true) {
  return api.put(`/notifications/${encodeURIComponent(id)}/read`, { read });
}

export async function markAllNotificationsReadRequest() {
  return api.put('/notifications/read-all');
}

export async function deleteNotificationRequest(id) {
  return api.del(`/notifications/${encodeURIComponent(id)}`);
}

export { mapNotificationRow };
