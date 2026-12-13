import { api } from './api';

export async function loginRequest({ identifier, password, role }) {
  const payload = { identifier: identifier.trim(), password };
  if (role) payload.role = role;
  const data = await api.post('/auth/login', payload, { auth: false });
  return { token: data.token, user: data.user };
}

export async function selectRoleRequest(role) {
  const data = await api.post('/auth/select-role', { role });
  return { token: data.token, user: data.user };
}

export async function registerRequest({ fullName, email, unit, role, password, nip, nidn }) {
  return api.post(
    '/auth/register',
    { fullName: fullName.trim(), email: email.trim(), unit, role, password, nip: (nip || '').trim(), nidn: (nidn || '').trim() },
    { auth: false }
  );
}

export async function forgotPasswordRequest({ email }) {
  return api.post('/auth/forgot-password', { email: email.trim() }, { auth: false });
}

export async function getMeRequest() {
  return api.get('/auth/me');
}

export async function logoutRequest() {
  return api.post('/auth/logout');
}


export async function updateProfileRequest(payload) {
  return api.put('/auth/profile', payload);
}

export async function uploadProfilePhotoRequest(file) {
  const fd = new FormData();
  fd.append('photo', file);
  return api.post('/auth/profile/photo', fd);
}

export async function uploadProfileSignatureRequest(file) {
  const fd = new FormData();
  fd.append('signature', file);
  return api.post('/auth/profile/signature', fd);
}

export async function changePasswordRequest({ current, next }) {
  return api.put('/auth/change-password', { current, next });
}

export async function fetchSessionsRequest() {
  const res = await api.get('/auth/sessions');
  return Array.isArray(res?.sessions) ? res.sessions : [];
}

export async function revokeSessionRequest(id) {
  return api.del(`/auth/sessions/${encodeURIComponent(id)}`);
}
