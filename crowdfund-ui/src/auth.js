import { useSyncExternalStore } from 'react';
import { logout as apiLogout, me } from './api';

/** Logged-in (non-admin) user session, kept in localStorage so it survives reloads. */
const KEY = 'crowdfund_user_session';
const listeners = new Set();

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? null;
  } catch {
    return null;
  }
}

let session = read();

function write(next) {
  session = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: session lasts until reload */
  }
  listeners.forEach((l) => l());
}

export function useSession() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => session,
  );
}

export function startSession({ token, user }) {
  write({ token, user });
}

export function updateSessionUser(user) {
  if (session) write({ ...session, user: { ...session.user, ...user } });
}

export async function endSession() {
  const token = session?.token;
  write(null);
  if (token) await apiLogout(token).catch(() => {});
}

/** Drop a stored session if the server no longer accepts its token (expired / logged out elsewhere). */
export function checkSession() {
  if (!session?.token) return;
  me(session.token).catch((err) => {
    if (err.status === 401) write(null);
  });
}
