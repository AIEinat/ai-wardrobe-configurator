// Single place the frontend talks to the backend. Set window.APP_CONFIG.apiBaseUrl per environment.
const API_BASE_URL = window.APP_CONFIG?.apiBaseUrl ?? 'http://127.0.0.1:8000';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { Accept: 'application/json', ...options.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) {
    const error = new Error(body?.error ?? `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return body.data;
}

const send = (method, path, payload, headers = {}) => request(path, {
  method,
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(payload),
});

export const apiGet = (path) => request(path);

export const apiPost = (path, payload) => send('POST', path, payload);

export const getHealth = () => apiGet('/api/health');

export const createDesign = (wardrobeType, dimensions, materialSelections, template) => apiPost('/api/designs', {
  wardrobe_type: wardrobeType,
  dimensions_mm: dimensions,
  material_selections: materialSelections,
  template,
});

export const getCatalog = () => apiGet('/api/catalog');

export const applyOperations = (design, operations) => apiPost('/api/designs/operations', { design, operations });

export const proposeChanges = (design, conversation) => apiPost('/api/agent/proposals', { design, conversation });

export const startVoiceSession = (sdp) => apiPost('/api/voice/session', { sdp });

// Drafts saved in the database are reachable only with the anonymous token issued at creation.
const draftPath = (id) => `/api/drafts/${encodeURIComponent(id)}`;
export const createServerDraft = (design) => apiPost('/api/drafts', { design });
export const getServerDraft = (id, token) => request(draftPath(id), { headers: { 'X-Draft-Token': token } });
export const saveServerDraft = (id, token, design, revision) => send('PUT', draftPath(id), { design, revision }, { 'X-Draft-Token': token });
export const submitRequest = (token, payload) => send('POST', '/api/requests', payload, { 'X-Draft-Token': token });

// Staff: sign-in returns a Supabase access token that every staff call sends as a bearer token.
export const staffSignIn = (email, password) => apiPost('/api/staff/sign-in', { email, password });
export const staffGet = (path, token) => request(path, { headers: { Authorization: `Bearer ${token}` } });
export const staffSignOut = (token) => request('/api/staff/sign-out', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });

// Customer photos: the request body is the file itself; the server checks its real type and size.
export const uploadPhoto = (id, token, file) => request(`${draftPath(id)}/photos`, {
  method: 'POST',
  headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-Draft-Token': token },
  body: file,
});
export const listPhotos = (id, token) => request(`${draftPath(id)}/photos`, { headers: { 'X-Draft-Token': token } });
