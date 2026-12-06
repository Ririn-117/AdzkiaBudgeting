/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { api } from './api';

/**
 * Login ke backend: POST /api/auth/login
 * Return: { token, user } (bentuk sama seperti sebelumnya, jadi komponen lain tidak perlu diubah).
 */
export async function loginRequest({ identifier, password, role }) {
  const payload = { identifier: identifier.trim(), password };
  if (role) payload.role = role;
  const data = await api.post('/auth/login', payload, { auth: false });
  return { token: data.token, user: data.user };
}

/** Pilih peran aktif setelah login: POST /api/auth/select-role */
export async function selectRoleRequest(role) {
  const data = await api.post('/auth/select-role', { role });
  return { token: data.token, user: data.user };
}

/**
 * Pendaftaran akun mandiri: POST /api/auth/register
 * Akun disimpan di database backend.
 */
export async function registerRequest({ fullName, email, unit, role, password }) {
  return api.post(
    '/auth/register',
    { fullName: fullName.trim(), email: email.trim(), unit, role, password },
    { auth: false }
  );
}

/** Permintaan reset kata sandi: POST /api/auth/forgot-password */
export async function forgotPasswordRequest({ email }) {
  return api.post('/auth/forgot-password', { email: email.trim() }, { auth: false });
}

/** Data pengguna yang sedang login: GET /api/auth/me -> { user, permissions } */
export async function getMeRequest() {
  return api.get('/auth/me');
}

/** Akhiri sesi di backend: POST /api/auth/logout */
export async function logoutRequest() {
  return api.post('/auth/logout');
}


/** Perbarui profil & preferensi pengguna: PUT /api/auth/profile */
export async function updateProfileRequest(payload) {
  return api.put('/auth/profile', payload);
}

/** Unggah foto profil: POST /api/auth/profile/photo (field: photo) */
export async function uploadProfilePhotoRequest(file) {
  const fd = new FormData();
  fd.append('photo', file);
  return api.post('/auth/profile/photo', fd);
}

/** Unggah spesimen tanda tangan/paraf: POST /api/auth/profile/signature (field: signature) */
export async function uploadProfileSignatureRequest(file) {
  const fd = new FormData();
  fd.append('signature', file);
  return api.post('/auth/profile/signature', fd);
}

/** Ubah kata sandi akun: PUT /api/auth/change-password */
export async function changePasswordRequest({ current, next }) {
  return api.put('/auth/change-password', { current, next });
}

/** Ambil daftar sesi perangkat aktif: GET /api/auth/sessions */
export async function fetchSessionsRequest() {
  const res = await api.get('/auth/sessions');
  return Array.isArray(res?.sessions) ? res.sessions : [];
}

/** Cabut/keluarkan sesi perangkat: DELETE /api/auth/sessions/:id */
export async function revokeSessionRequest(id) {
  return api.del(`/auth/sessions/${encodeURIComponent(id)}`);
}
