// ============================================
// staff-session: who is logged in. Kept in localStorage.
// It is NOT secret and NOT the login. The login is an httpOnly cookie that only the backend can
// read. This only lets the screens show the right menu without a "who am I" route (README section 9).
// If someone edits it, the backend still refuses every call without the real cookie.
// ============================================

import type { StaffRole } from '@/types/store';
import { clearSupportSession } from '@/lib/supportSession';
import { goTo, STAFF_LOGIN_EXPIRED_PATH } from '@/lib/navigation';

export interface StaffSession {
  username: string;
  role: StaffRole;
  // When the staff login ends (ISO date).
  expiresAt: string;
}

const KEY = 'staff-session';

const isStaffSession = (value: unknown): value is StaffSession => {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.username === 'string' &&
    (v.role === 'support' || v.role === 'admin') &&
    typeof v.expiresAt === 'string'
  );
};

// The saved session, or null when there is none, it is broken, or it has ended.
export function getStaffSession(): StaffSession | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!isStaffSession(value) || !(Date.parse(value.expiresAt) > Date.now())) {
      localStorage.removeItem(KEY);
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

export function saveStaffSession(session: StaffSession): void {
  localStorage.setItem(KEY, JSON.stringify(session));
  notifyStaffSessionChanged();
}

export function clearStaffSession(): void {
  try {
    localStorage.removeItem(KEY);
    notifyStaffSessionChanged();
  } catch {
    // Storage is not available: nothing to clear.
  }
}

// ---- For the useStaffSession hook (useSyncExternalStore) ----

// Fired after this tab saves or clears the session. Other tabs update through
// the browser's 'storage' event instead (same-tab writes do not fire it).
const STAFF_SESSION_CHANGED_EVENT = 'staff-session-changed';

function notifyStaffSessionChanged(): void {
  try {
    window.dispatchEvent(new Event(STAFF_SESSION_CHANGED_EVENT));
  } catch {
    // No window in this context: nothing to notify.
  }
}

// The raw saved value, as it is right now. Used as getSnapshot: it must read
// only, never write, and return a stable value until something changes.
export function readStaffSessionRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

// Re-render the hook when the session changes in this tab or in another tab.
// Returns the unsubscribe function.
export function subscribeStaffSession(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(STAFF_SESSION_CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(STAFF_SESSION_CHANGED_EVENT, onChange);
  };
}

// Parse a raw saved value. Like getStaffSession, but read-only: it never
// touches storage (it also runs while React renders).
export function parseStaffSession(raw: string | null): StaffSession | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isStaffSession(value) || !(Date.parse(value.expiresAt) > Date.now())) {
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

// The login ended (a 401 from the backend, or the timer). Clear both sessions and go to the
// login page, which says "Your session ended. Please log in again."
export function endSession(): void {
  clearStaffSession();
  clearSupportSession();
  goTo(STAFF_LOGIN_EXPIRED_PATH);
}