// ============================================
// support-session: the shop a staff member opened ("Open as merchant").
// Kept in sessionStorage: the token dies when the tab closes and is not shared between tabs.
// Never put the token in an address, in localStorage or in a log (README section 9).
// ============================================

export interface SupportSession {
    token: string;
    shopDomain: string;
    // When the staff login ends (ISO date). The support token ends at the same moment.
    expiresAt: string;
    // true when the staff member is an admin. The backend decides; this only shows or hides buttons.
    canEdit: boolean;
}

const KEY = 'support-session';

const isSupportSession = (value: unknown): value is SupportSession => {
    if (!value || typeof value !== 'object') return false;
    const v = value as Record<string, unknown>;
    return (
        typeof v.token === 'string' &&
        v.token !== '' &&
        typeof v.shopDomain === 'string' &&
        typeof v.expiresAt === 'string' &&
        typeof v.canEdit === 'boolean'
    );
};

// The saved session, or null when there is none, it is broken, or it has ended.
export function getSupportSession(): SupportSession | null {
    try {
        const raw = sessionStorage.getItem(KEY);
        if (!raw) return null;
        const value: unknown = JSON.parse(raw);
        if (!isSupportSession(value) || !(Date.parse(value.expiresAt) > Date.now())) {
            sessionStorage.removeItem(KEY);
            return null;
        }
        return value;
    } catch {
        return null;
    }
}

export function saveSupportSession(session: SupportSession): void {
    sessionStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSupportSession(): void {
    try {
        sessionStorage.removeItem(KEY);
    } catch {
        // Storage is not available: nothing to clear.
    }
}