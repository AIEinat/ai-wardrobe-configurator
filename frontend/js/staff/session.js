// Staff session: the access token lives in this tab only (sessionStorage) and expires with
// Supabase's token (one hour). Pages that load this module require a signed-in staff member.
import { staffGet, staffSignOut } from '../api/client.js';

const KEY = 'staff_session';

export function saveStaffSession({ access_token: token, expires_in: expiresIn, display_name: name }) {
  sessionStorage.setItem(KEY, JSON.stringify({ token, name, expiresAt: Date.now() + expiresIn * 1000 }));
}

function loadStaffSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(KEY));
    return session && session.expiresAt > Date.now() ? session : null;
  } catch (e) {
    return null;
  }
}

function toSignIn() {
  sessionStorage.removeItem(KEY);
  window.location.replace('sign-in.html');
}

// shortcut: no refresh token, so staff sign in again after an hour; add refresh if that annoys.
export async function staffFetch(path) {
  const session = loadStaffSession();
  if (!session) return toSignIn();
  try {
    return await staffGet(path, session.token);
  } catch (error) {
    if (error.status === 401 || error.status === 403) toSignIn();
    throw error;
  }
}

const onSignInPage = window.location.pathname.endsWith('/sign-in.html');
if (!onSignInPage && !loadStaffSession()) toSignIn();

document.querySelectorAll('a[href="sign-in.html"]').forEach((link) => {
  link.addEventListener('click', async (event) => {
    event.preventDefault();
    const session = loadStaffSession();
    if (session) await staffSignOut(session.token).catch(() => {});
    toSignIn();
  });
});
