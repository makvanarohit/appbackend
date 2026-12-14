// ============================================
// Hook: useAuthenticatedFetch
//
// A thin wrapper around src/lib/api.ts, so pages keep using a hook.
//   apiJson<T>(path, init)         returns the JSON, throws ApiError
//   authenticatedFetch(path, init) returns the Response, whatever the status
//
// The token, the retries and the error texts are all in api.ts.
// ============================================

import { apiJson, apiRequest } from '@/lib/api';

const api = { apiJson, authenticatedFetch: apiRequest };

const useAuthenticatedFetch = () => api;

export default useAuthenticatedFetch;