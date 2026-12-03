// The customer's draft design. The tab keeps a copy in sessionStorage so pages render at once;
// the server keeps the draft in the database (30 days, this browser only) behind an anonymous
// token held in localStorage. The backend computes every new revision; this module stores the
// latest one, serialises requests so edits cannot overtake each other, and syncs to the server.
// Saving is best effort: if the server is unreachable the editor keeps working locally.
import {
  applyOperations, createDesign, createServerDraft, getServerDraft, listPhotos, saveServerDraft, submitRequest,
  uploadPhoto,
} from '../api/client.js';

const KEY = 'wardrobe_draft';
const SESSION_KEY = 'wardrobe_draft_session';
const SUBMIT_KEY = 'wardrobe_submit_key';
const DEFAULT_REQUEST = { type: 'hinged', dimensions: { width: 2400, height: 2400, depth: 600 }, template: 'mixed' };

let queue = Promise.resolve();
let sync = Promise.resolve();

function read(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch (e) {
    return null;
  }
}

function write(storage, key, value) {
  try {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
  } catch (e) {
    // Storage unavailable: the page keeps working with the in-memory design.
  }
}

export const loadDraft = () => read(sessionStorage, KEY);
const loadSession = () => read(localStorage, SESSION_KEY);
const saveSession = (session) => write(localStorage, SESSION_KEY, session);

async function pushToServer(design) {
  const session = loadSession();
  if (!session || session.id !== design.design_id) {
    const created = await createServerDraft(design);
    saveSession({ id: created.draft_id, token: created.token, revision: created.revision });
    return;
  }
  try {
    const saved = await saveServerDraft(session.id, session.token, design, session.revision);
    saveSession({ ...session, revision: saved.revision });
  } catch (error) {
    if (error.status === 404) {
      saveSession(null); // expired on the server: start a new server draft from this state
      return pushToServer(design);
    }
    if (error.status !== 409) throw error;
    // shortcut: another tab saved meanwhile and this tab's latest state wins; add a merge prompt
    // if customers really edit one draft in several tabs.
    const current = await getServerDraft(session.id, session.token);
    const saved = await saveServerDraft(session.id, session.token, design, current.revision);
    saveSession({ ...session, revision: saved.revision });
  }
}

function saveDraft(design) {
  write(sessionStorage, KEY, design);
  sync = sync.then(() => pushToServer(design)).catch(() => {});
  return design;
}

// Puts back an earlier revision of this draft (undo of an applied proposal).
export const restoreDraft = (design) => saveDraft(design);

export function clearDraft() {
  write(sessionStorage, KEY, null);
  write(sessionStorage, SUBMIT_KEY, null);
  saveSession(null);
}

// Waits for the server save too (it never fails), so a page that navigates next does not cancel it.
async function saveAndSync(design) {
  saveDraft(design);
  await sync;
  return design;
}

export async function createDraft({ type, dimensions, template }) {
  saveSession(null);
  return saveAndSync(await createDesign(type, dimensions, {}, template));
}

// The draft this browser saved on the server earlier (after the tab was closed), or null.
export async function restoreFromServer() {
  const session = loadSession();
  if (!session) return null;
  try {
    const stored = await getServerDraft(session.id, session.token);
    saveSession({ ...session, revision: stored.revision });
    write(sessionStorage, KEY, stored.design);
    return stored.design;
  } catch (error) {
    if (error.status === 404) saveSession(null);
    return null;
  }
}

// The current draft: this tab's copy, else the one saved on the server, else a new default.
export async function ensureDraft() {
  return loadDraft() ?? await restoreFromServer() ?? createDraft(DEFAULT_REQUEST);
}

// Applies a batch to the current draft. Batches run one after another, each on the result of the previous.
export function applyDraftOperations(operations) {
  const run = async () => saveAndSync(await applyOperations(await ensureDraft(), operations));
  const result = queue.then(run);
  queue = result.catch(() => {});
  return result;
}

// Sends the draft with the customer's contact details as a quotation request; returns its reference.
export async function submitDraft(contact) {
  await queue;
  const design = await ensureDraft();
  await sync;
  // Save the exact state being submitted; unlike background saves, a failure here stops the submit.
  await pushToServer(design);
  const session = loadSession();
  // One key per draft, so a retry after a lost response returns the same request.
  const key = read(sessionStorage, SUBMIT_KEY) ?? crypto.randomUUID().replaceAll('-', '');
  write(sessionStorage, SUBMIT_KEY, key);
  const { reference } = await submitRequest(session.token, { draft_id: session.id, idempotency_key: key, ...contact });
  clearDraft();
  return reference;
}

// The draft as saved on the server, saving it first if needed (photos belong to the server draft).
async function serverSession() {
  await queue;
  const design = await ensureDraft();
  await sync;
  if (loadSession()?.id !== design.design_id) await pushToServer(design);
  return loadSession();
}

export async function addDraftPhoto(file) {
  const session = await serverSession();
  return uploadPhoto(session.id, session.token, file);
}

export async function draftPhotos() {
  const session = loadSession();
  return session ? listPhotos(session.id, session.token) : [];
}
