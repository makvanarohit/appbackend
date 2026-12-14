// ============================================
// Hook: useApiGet
//
// Loads data from the backend when the page opens.
// Gives you: data, isLoading, error (a message you can show), reload().
// It uses apiJson(), so the token, the retries and the error texts
// are the ones from src/lib/api.ts.
//
//   const { data, isLoading, error, reload } = useApiGet<MyType>('/api/something');
// ============================================

import { useCallback, useEffect, useState } from 'react';
import useAuthenticatedFetch from '@/hooks/useAuthenticatedFetch';

export function useApiGet<T>(path: string) {
    const { apiJson } = useAuthenticatedFetch();
    const [data, setData] = useState<T | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const load = useCallback(
        async (signal?: AbortSignal) => {
            try {
                setIsLoading(true);
                setError(null);
                const json = await apiJson<T>(path, { signal });
                if (!signal?.aborted) setData(json);
            } catch (err) {
                // The page was closed or the path changed: nothing to show.
                if (signal?.aborted) return;
                setError(err instanceof Error ? err.message : 'Something went wrong');
            } finally {
                if (!signal?.aborted) setIsLoading(false);
            }
        },
        [apiJson, path],
    );

    useEffect(() => {
        const controller = new AbortController();
        // eslint-disable-next-line react-hooks/set-state-in-effect
        load(controller.signal);
        return () => controller.abort();
    }, [load]);

    return { data, error, isLoading, reload: () => load() };
}