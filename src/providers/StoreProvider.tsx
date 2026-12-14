// ============================================
// StoreProvider
//
// Calls GET /api/store FIRST and waits. The pages are shown only after it works.
// (On the first call the backend finds or creates the shop and does the token exchange.)
// While it runs: the loading screen. If it fails: an error screen with "Try again".
// ============================================

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadStore } from '@/lib/api';
import { StoreContext } from '@/contexts/storeContext';
import type { StoreInfo } from '@/types/store';
import LoadingScreen from '@/components/LoadingScreen';
import ErrorScreen from '@/components/ErrorScreen';

const StoreProvider = ({ children }: { children: ReactNode }) => {
    const [store, setStore] = useState<StoreInfo | null>(null);
    const [error, setError] = useState<string | null>(null);
    // "Try again" raises this number, which runs the effect again.
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        // Set when this effect is replaced (StrictMode, or "Try again"), so an old answer is ignored.
        let ignore = false;

        loadStore()
            .then((loaded) => {
                if (!ignore) setStore(loaded);
            })
            .catch((err: unknown) => {
                if (!ignore) setError(err instanceof Error ? err.message : 'Could not load your store.');
            });

        return () => {
            ignore = true;
        };
    }, [attempt]);

    const retry = useCallback(() => {
        setError(null);
        setAttempt((n) => n + 1);
    }, []);

    const refreshStore = useCallback(async () => {
        setStore(await loadStore());
    }, []);

    const value = useMemo(() => (store ? { store, refreshStore } : null), [store, refreshStore]);

    if (error) return <ErrorScreen message={error} onRetry={retry} />;
    if (!value) return <LoadingScreen />;

    return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export default StoreProvider;