import { api } from './api';

export async function fetchLpjs(params = {}) {
  const query = new URLSearchParams(params).toString();
  const path = query ? `/lpjs?${query}` : '/lpjs';
  return api.get(path);
}

export async function getLpj(idOrCode) {
  return api.get(`/lpjs/${encodeURIComponent(idOrCode)}`);
}

export async function createLpj(payload) {
  return api.post('/lpjs', payload);
}

export async function updateLpj(idOrCode, payload) {
  return api.post(`/lpjs/${encodeURIComponent(idOrCode)}/process`, payload);
}
