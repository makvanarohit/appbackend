// ============================================
// Hook: useApiSend
//
// Saves data to the backend (POST, PUT, PATCH or DELETE).
// Gives you: send(path, method, body), isSaving, error.
// send() returns the answer, and throws when it fails (the message is also in `error`).
// Use it only for actions the user is allowed to do: later, the Save buttons must
// follow useCanEdit() (phase F3).
//
//   const { send, isSaving, error } = useApiSend();
//   await send<{ success: boolean }>('/api/store/onboarding', 'PATCH');
// ============================================

import { useCallback, useState } from 'react';
import useAuthenticatedFetch from '@/hooks/useAuthenticatedFetch';

export function useApiSend() {
    const { apiJson } = useAuthenticatedFetch();
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const send = useCallback(
        async <T = unknown>(
            path: string,
            method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
            body?: unknown,
        ): Promise<T> => {
            setIsSaving(true);
            setError(null);
            try {
                return await apiJson<T>(path, {
                    method,
                    body: body === undefined ? undefined : JSON.stringify(body),
                });
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Something went wrong');
                throw err;
            } finally {
                setIsSaving(false);
            }
        },
        [apiJson],
    );

    return { send, isSaving, error };
}