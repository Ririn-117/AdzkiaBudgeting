/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { api } from './api';

/**
 * Fetch list of LPJs with optional query parameters.
 * @param {Object} params - Key/value pairs for query string.
 * @returns {Promise<any>} Resolves with data from backend.
 */
export async function fetchLpjs(params = {}) {
  const query = new URLSearchParams(params).toString();
  const path = query ? `/lpjs?${query}` : '/lpjs';
  return api.get(path);
}

/** Get a single LPJ by id or code. */
export async function getLpj(idOrCode) {
  return api.get(`/lpjs/${encodeURIComponent(idOrCode)}`);
}

/** Create a new LPJ entry. */
export async function createLpj(payload) {
  return api.post('/lpjs', payload);
}

/** Update an LPJ – default endpoint used for verification/process actions. */
export async function updateLpj(idOrCode, payload) {
  // Adjust endpoint if backend expects a different suffix.
  return api.post(`/lpjs/${encodeURIComponent(idOrCode)}/process`, payload);
}
