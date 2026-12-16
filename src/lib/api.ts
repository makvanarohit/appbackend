// ============================================
// The API client for /api.
//
// Every call to /api goes through this file. Pages never call fetch for /api themselves:
// they use the hook useAuthenticatedFetch(), which gives apiJson() and authenticatedFetch().
//
// Who is calling decides the token (README section 4):
//   - Inside Shopify Admin (embedded): a fresh ID token on every call.
//   - A staff member in a support session: the support token from sessionStorage.
//   - Anyone else: no call is made.
//
// The rules come from the backend Readme (sections 7.5 and 7.6):
//   - GET /api/store is the FIRST call. Two callers at the same time share ONE request.
//   - 401 embedded: get a fresh ID token and try once more.
//   - 401 in a support session: the staff login ended. Clear both sessions, go to the login page.
//   - 403 in a support session: a "support" user cannot change data.
//   - 409 "Store is not set up yet": call GET /api/store once, then try again once.
//   - 503 / 504 on GET /api/store: try once more after 1 second.
//   - 429: tell the user how long to wait (Retry-After header).
// The /internal staff routes are in staffApi.ts.
// ============================================

import { isEmbedded } from '@/lib/environment';
import { endSession } from '@/lib/staffSession';
import { getSupportSession } from '@/lib/supportSession';
import type { StoreInfo } from '@/types/store';

// In `npm run dev` the Vite proxy forwards /api and /internal to the backend, so a relative address works.
// In a build we use VITE_BACKEND_URL (empty = the same domain as the app).
const base = import.meta.env.DEV ? '' : (import.meta.env.VITE_BACKEND_URL ?? '');

export const apiUrl = (path: string): string => `${base.replace(/\/$/, '')}${path}`;

export const STORE_PATH = '/api/store';

const MESSAGES = {
  network: 'Could not reach the server. Check your internet and try again.',
  session:
    'Your session could not be verified. Please close the app and open it again from Shopify admin.',
  supportEnded: 'Your session ended. Please log in again.',
  supportForbidden: 'Only an admin can change data in a support session.',
  busy: 'The server is busy or Shopify is slow. Please try again later.',
  notEmbedded: 'Please open this app from Shopify admin.',
};

// An error from the backend (or from the network). The message is safe to show to the user.
export class ApiError extends Error {
  // The HTTP status. 0 = the call never reached the server.
  readonly status: number;
  // Seconds to wait (only for 429, when the browser can read the Retry-After header).
  readonly retryAfterSeconds: number | null;

  constructor(message: string, status: number, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const isAbortError = (err: unknown): boolean => err instanceof DOMException && err.name === 'AbortError';

export const parseRetryAfter = (value: string | null): number | null => {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
};

// Turns a failed answer into an ApiError. The friendly texts are in README section 14.
export async function readApiError(response: Response): Promise<ApiError> {
  const status = response.status;

  let backendMessage: string | null = null;
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
      backendMessage = body.error;
      // Settings routes also send which fields are wrong.
      if ('fields' in body && Array.isArray(body.fields)) {
        const details = (body.fields as { field: string; message: string }[])
          .map((f) => `${f.field}: ${f.message}`)
          .join('; ');
        backendMessage = `${backendMessage} (${details})`;
      }
    }
  } catch {
    // The answer has no JSON body (for example an error page from a proxy).
  }

  if (status === 401) return new ApiError(isEmbedded() ? MESSAGES.session : MESSAGES.supportEnded, status);

  if (status === 403 && !isEmbedded()) return new ApiError(MESSAGES.supportForbidden, status);

  if (status === 429) {
    const wait = parseRetryAfter(response.headers.get('Retry-After'));
    const text = wait
      ? `Too many requests. Please wait ${wait} second${wait === 1 ? '' : 's'} and try again.`
      : 'Too many requests. Please wait a moment and try again.';
    return new ApiError(text, status, wait);
  }

  if (status === 502 || status === 503 || status === 504) return new ApiError(MESSAGES.busy, status);

  return new ApiError(backendMessage ?? `The server answered ${status}.`, status);
}

// The token for the Authorization header.
async function getToken(): Promise<string> {
  // Inside Shopify Admin: a fresh ID token on every call.
  if (isEmbedded()) return window.shopify.idToken();

  // A staff member who opened a shop: the support token.
  const support = getSupportSession();
  if (support) return support.token;

  // Nobody is logged in here. No call is made.
  throw new ApiError(MESSAGES.notEmbedded, 0);
}

// One try. It sets the headers and turns "no network" into an ApiError.
async function send(path: string, init: RequestInit): Promise<Response> {
  const token = await getToken();

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  // Content-Type only when the call has a body.
  if (init.body != null && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    return await fetch(apiUrl(path), { ...init, headers });
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw new ApiError(MESSAGES.network, 0);
  }
}

const wait = (ms: number, signal?: AbortSignal | null) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true },
    );
  });

// True when the answer is the backend's "Store is not set up yet. Call GET /api/store first." (409).
async function isStoreNotSetUp(response: Response): Promise<boolean> {
  try {
    const body: unknown = await response.clone().json();
    return !!body && typeof body === 'object' && 'error' in body && /not set up yet/i.test(String(body.error));
  } catch {
    return false;
  }
}

// Like fetch(), with the token and the retry rules. Returns the Response, whatever the status.
export async function apiRequest(path: string, init: RequestInit = {}): Promise<Response> {
  let response = await send(path, init);

  if (response.status === 401) {
    if (isEmbedded()) {
      // The ID token was refused. Get a fresh one and try once more.
      response = await send(path, init);
    } else {
      // Support session: the staff login (and so the support token) ended. No retry:
      // clear both sessions and go to the login page.
      endSession();
    }
  }

  // 409: the store is not set up yet. Call GET /api/store once, then try this call once more.
  if (response.status === 409 && path !== STORE_PATH && (await isStoreNotSetUp(response))) {
    try {
      await loadStore();
      response = await send(path, init);
    } catch (err) {
      if (isAbortError(err)) throw err;
      // GET /api/store failed: the caller gets the 409.
    }
  }

  // 503 / 504 on GET /api/store: another request is busy, or Shopify is slow. Try once more after 1 second.
  if (path === STORE_PATH && (response.status === 503 || response.status === 504)) {
    await wait(1000, init.signal);
    response = await send(path, init);
  }

  return response;
}

// Calls the backend and returns the JSON. Throws an ApiError when the answer is not OK.
export async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiRequest(path, init);
  if (!response.ok) throw await readApiError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

let storeInFlight: Promise<StoreInfo> | null = null;

// GET /api/store, the FIRST call. Two callers at the same time (React StrictMode runs effects twice)
// share ONE request.
export function loadStore(): Promise<StoreInfo> {
  if (!storeInFlight) {
    storeInFlight = apiJson<StoreInfo>(STORE_PATH).finally(() => {
      storeInFlight = null;
    });
  }
  return storeInFlight;
}