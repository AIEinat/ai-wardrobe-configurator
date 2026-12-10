// Single place the frontend talks to the backend. Set window.APP_CONFIG.apiBaseUrl per environment.
// Default: the backend on port 8000 of the host that served the page (127.0.0.1 or localhost locally,
// the computer's LAN address when testing from a phone).
const API_BASE_URL = window.APP_CONFIG?.apiBaseUrl ?? `${location.protocol}//${location.hostname}:8000`;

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
