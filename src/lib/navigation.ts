// ============================================
// Moving to another page with a FULL page load.
// Used when a session starts or ends: the app starts again from the beginning, so it
// picks the right mode (README section 3). Normal moves inside a mode use the router.
// ============================================

export const STAFF_LOGIN_PATH = '/staff/login';
export const STAFF_LOGIN_EXPIRED_PATH = '/staff/login?reason=expired';

export const goTo = (path: string): void => {
    window.location.assign(path);
};