// ============================================
// Types for the staff screens.
// They match what the backend answers on /internal/staff/...
// (backend Readme, sections 15 and 16).
// ============================================

export type StaffRole = 'support' | 'admin';

// What the app keeps in localStorage after a login. It is NOT secret:
// the real login is the httpOnly cookie that only the backend can read.
export interface StaffSession {
    username: string;
    role: StaffRole;
    // When the staff login ends (an ISO date). The backend ends it 30 minutes after the login.
    expiresAt: string;
}

// POST /internal/staff/login answers one of these:
//   next = "setup"  -> the user must set up 2FA first
//   next = "verify" -> ask for the 6-digit code
//   next = "done"   -> logged in (only on a local backend with STAFF_REQUIRE_2FA=false)
export type LoginNext = 'setup' | 'verify' | 'done';

export interface LoginAnswer {
    next: LoginNext;
    username?: string;
    role?: StaffRole;
    expiresAt?: string;
}

// POST /internal/staff/2fa/verify and /2fa/confirm answer with this.
export interface DoneAnswer {
    next: 'done';
    username: string;
    role: StaffRole;
    expiresAt: string;
}

// POST /internal/staff/2fa/setup
export interface TwoFactorSetup {
    // A small PNG picture as a data: address. Show it with <img src=...>.
    qrCodeDataUrl: string;
    // The same secret as text, to type it in by hand.
    secret: string;
}