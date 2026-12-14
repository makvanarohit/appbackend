// ============================================
// The /internal calls (staff login, 2FA, support sessions, staff users).
//
// The login is an httpOnly COOKIE set by the backend. This file never sees it. It only sends
// `credentials: 'include'`, so the browser attaches the cookie. There is no Bearer token here.
// Every function throws an ApiError (src/lib/api.ts) whose message is safe to show.
//
// Rules (README section 6):
//   - A 401 from a staff route means "your login ended": the session is cleared and the app goes to
//     /staff/login?reason=expired.
//   - EXCEPT on the login and 2FA steps: there a 401 is a wrong password or code. The screen shows it.
//     The one special 401 there is "This login step ended. Please log in again." (see isLoginStepEnded).
//   - The backend only accepts POST and PATCH from the origin set as APP_FRONTEND_URL.
// ============================================

import { ApiError, apiUrl, parseRetryAfter } from '@/lib/api';
import { goTo, STAFF_LOGIN_PATH } from '@/lib/navigation';
import { clearStaffSession, endSession } from '@/lib/staffSession';
import { clearSupportSession } from '@/lib/supportSession';
import type { StaffRole, StaffUser } from '@/types/store';

const NETWORK = 'Could not reach the server. Check your internet and try again.';
const BUSY = 'The server is busy or Shopify is slow. Please try again later.';

interface CallOptions {
    method?: 'GET' | 'POST' | 'PATCH';
    body?: unknown;
    // true on the login and 2FA steps: a 401 there is shown in the form, it does not end the session.
    authStep?: boolean;
}

async function readMessage(response: Response): Promise<string | null> {
    try {
        const body: unknown = await response.json();
        if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') return body.error;
    } catch {
        // No JSON body.
    }
    return null;
}

async function call<T>(path: string, { method = 'GET', body, authStep = false }: CallOptions = {}): Promise<T> {
    let response: Response;
    try {
        response = await fetch(apiUrl(path), {
            method,
            // The cookie. Without this the browser would not send it to another address.
            credentials: 'include',
            // Content-Type only when there is a body.
            headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    } catch {
        throw new ApiError(NETWORK, 0);
    }

    if (!response.ok) {
        if (response.status === 401 && !authStep) endSession();

        const message = await readMessage(response);
        const fallback =
            response.status === 429
                ? 'Too many requests. Please try again later.'
                : response.status >= 502 && response.status <= 504
                    ? BUSY
                    : `The server answered ${response.status}.`;
        throw new ApiError(message ?? fallback, response.status, parseRetryAfter(response.headers.get('Retry-After')));
    }

    return (await response.json()) as T;
}

// True when the 5-minute "the password was right" step ended. The screen then goes back to the login.
export const isLoginStepEnded = (err: unknown): boolean =>
    err instanceof ApiError && err.status === 401 && /login step ended/i.test(err.message);

// ---- Login and 2FA ----

export interface StaffLoginAnswer {
    // setup = the user must set up 2FA first, verify = ask for the 6-digit code, done = logged in.
    next: 'setup' | 'verify' | 'done';
    username?: string;
    role?: StaffRole;
    expiresAt?: string;
}

// What the backend answers when the login is complete.
export interface StaffDoneAnswer {
    next: 'done';
    username: string;
    role: StaffRole;
    expiresAt: string;
}

export interface TwoFactorSetup {
    // A PNG picture (a data: address) to show as the QR code.
    qrCodeDataUrl: string;
    // The key as text, for typing it in by hand.
    secret: string;
}

export const login = (username: string, password: string) =>
    call<StaffLoginAnswer>('/internal/staff/login', { method: 'POST', body: { username, password }, authStep: true });

// NOTE: every call makes a NEW secret. Call it once per screen.
export const setupTwoFactor = () =>
    call<TwoFactorSetup>('/internal/staff/2fa/setup', { method: 'POST', authStep: true });

export const confirmTwoFactor = (code: string) =>
    call<StaffDoneAnswer>('/internal/staff/2fa/confirm', { method: 'POST', body: { code }, authStep: true });

export const verifyTwoFactor = (code: string) =>
    call<StaffDoneAnswer>('/internal/staff/2fa/verify', { method: 'POST', body: { code }, authStep: true });

// Ends this login and every other login and support token of this user. Then the app goes to the
// login page, even if the call fails (the backend ends the session by time anyway).
export async function logoutAndLeave(): Promise<void> {
    try {
        await call<{ success: boolean }>('/internal/staff/logout', { method: 'POST', authStep: true });
    } catch {
        // Nothing more to do: we clear our side below.
    }
    clearStaffSession();
    clearSupportSession();
    goTo(STAFF_LOGIN_PATH);
}

// ---- Support session ("Open as merchant") ----

export interface SupportSessionAnswer {
    shopDomain: string;
    token: string;
    expiresAt: string;
    canEdit: boolean;
}

export const openStore = (shopDomain: string) =>
    call<SupportSessionAnswer>('/internal/support/sessions', { method: 'POST', body: { shopDomain } });


// ---- Staff users (admin only) ----

export const listStaffUsers = () => call<{ users: StaffUser[] }>('/internal/staff/users');

export const createStaffUser = (input: { username: string; password: string; role: StaffRole }) =>
    call<{ user: StaffUser }>('/internal/staff/users', { method: 'POST', body: input });

// Exactly ONE of these per call.
export type StaffChange = { status: 'active' | 'disabled' } | { password: string } | { resetTwoFactor: true };

export const updateStaffUser = (staffId: number, change: StaffChange) =>
    call<{ user: StaffUser }>(`/internal/staff/users/${staffId}`, { method: 'PATCH', body: change });