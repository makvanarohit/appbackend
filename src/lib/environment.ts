// ============================================
// Where is the app running?
//
// EMBEDDED = inside Shopify admin. Shopify always adds ?host=... to the address.
// We decide ONCE, when the page loads. Moving around inside the app (React Router)
// drops ?host=, so asking again later would give a wrong answer.
//
// Outside Shopify admin (NOT embedded) the app shows the staff screens (/staff/...)
// and, after "Open as merchant", the support session. Everyone else sees a
// "Please open this app from Shopify admin" screen. See src/NonEmbeddedApp.tsx.
// ============================================

const embedded = new URLSearchParams(window.location.search).has('host');

export const isEmbedded = (): boolean => embedded;

// VITE_ENABLE_STAFF_PANEL
//   "true"  -> outside Shopify admin the staff screens and the support session work.
//   other   -> outside Shopify admin the app ONLY shows "Please open this app from Shopify admin".
// Set it on purpose for every build. The backend still checks every call, so this switch
// is only about what the page shows.
export const isStaffPanelEnabled = (): boolean => import.meta.env.VITE_ENABLE_STAFF_PANEL === 'true';