// ============================================
// SupportApp
// A staff member opened a shop ("Open as merchant", README section 7). It shows the same merchant
// pages as the embedded app, inside the standalone layout (header, menu, Logout), with the support
// token. There is no banner and no Exit button: Logout is the only way out.
//
// The support token ends at the SAME moment as the staff login (session.expiresAt). An invisible timer
// waits for that moment, clears both sessions and goes to /staff/login?reason=expired. Nothing about
// the time is shown on the screen. (The backend refuses every call after that moment too.)
// ============================================

import { useEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { StandaloneSaveBarProvider } from '@/contexts/StandaloneSaveBarProvider';
import StandaloneLayout from '@/components/StandaloneLayout';
import StoreProvider from '@/providers/StoreProvider';
import AppRoutes from '@/router/AppRoutes';
import { logoutAndLeave } from '@/lib/staffApi';
import { endSession } from '@/lib/staffSession';
import type { SupportSession } from '@/lib/supportSession';

const SupportApp = ({ session }: { session: SupportSession }) => {
    useEffect(() => {
        const endsAt = Date.parse(session.expiresAt);

        const timer = setTimeout(endSession, Math.max(endsAt - Date.now(), 0));

        // A laptop that slept past the end time: the timer may be late, so check when the tab comes back.
        const onVisible = () => {
            if (document.visibilityState === 'visible' && Date.now() >= endsAt) endSession();
        };
        document.addEventListener('visibilitychange', onVisible);

        return () => {
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [session.expiresAt]);

    return (
        <BrowserRouter>
            <StandaloneSaveBarProvider>
                <StandaloneLayout
                    onDisconnect={() => {
                        void logoutAndLeave();
                    }}
                >
                    {/* Inside the layout, so Logout stays visible if loading the store fails. */}
                    <StoreProvider>
                        <AppRoutes />
                    </StoreProvider>
                </StandaloneLayout>
            </StandaloneSaveBarProvider>
        </BrowserRouter>
    );
};

export default SupportApp;