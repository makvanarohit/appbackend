// ============================================
// NonEmbeddedApp
// Every page that is NOT inside Shopify Admin.
//
//   VITE_ENABLE_STAFF_PANEL is not "true"  -> Blocked screen
//   address starts with /staff             -> staff screens
//   a support session is saved in this tab -> merchant pages (SupportApp)
//   anything else                          -> Blocked screen
//
// Staff and support code is loaded lazily, only when needed.
// ============================================

import { lazy, Suspense } from 'react';
import BlockedScreen from '@/components/BlockedScreen';
import LoadingScreen from '@/components/LoadingScreen';
import { isStaffPanelEnabled } from '@/lib/environment';
import { getSupportSession } from '@/lib/supportSession';

const StaffApp = lazy(() => import('@/staff/StaffApp'));
const SupportApp = lazy(() => import('@/SupportApp'));

const NonEmbeddedApp = () => {
    if (!isStaffPanelEnabled()) return <BlockedScreen />;

    const path = window.location.pathname;
    if (path === '/staff' || path.startsWith('/staff/')) {
        return (
            <Suspense fallback={<LoadingScreen />}>
                <StaffApp />
            </Suspense>
        );
    }

    const session = getSupportSession();
    if (session) {
        return (
            <Suspense fallback={<LoadingScreen />}>
                <SupportApp session={session} />
            </Suspense>
        );
    }

    // Local development only: "/" goes to the staff login.
    if (import.meta.env.DEV && path === '/') {
        window.location.replace('/staff/login');
        return <LoadingScreen />;
    }

    return <BlockedScreen />;
};

export default NonEmbeddedApp;