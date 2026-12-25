Script	When to use
npm run dev	Local development with hot reload
npm run build	Production build (minified, optimized)
npm run build:dev	Dev build (with source maps, not minified)
npm run preview	Test production build locally before deploying
npm run type-check	Check TypeScript errors without building

# Shopify App Frontend (React admin app)

This is the React admin app of our Shopify embedded app. It has 3 jobs:

1. **Run inside Shopify Admin** for merchants. It logs in with the Shopify ID token and talks to our backend.
2. **Give our own staff a login** (username, password, 2FA code) when the app is opened **outside** Shopify Admin.
3. **Let staff open one shop** ("Open as merchant"), in the same tab. Staff with the role `support` can only look. Staff with the role `admin` can also change things.

The backend is a **separate project**. Its Readme explains every route used here (sections 15, 16 and 17 of the backend Readme).

> **Status of this file.** It describes the app we are building, step by step (phases F1 to F4, section 16). A file marked **NEW**, **CHANGE** or **DELETE** is done in its phase. Tick the checklist in section 16 when a phase works.

---

## Contents

1. [Words you will see](#1-words-you-will-see)
2. [What we use](#2-what-we-use)
3. [The ways the app opens (modes)](#3-the-ways-the-app-opens-modes)
4. [How the app talks to the backend](#4-how-the-app-talks-to-the-backend)
5. [Merchant flow (inside Shopify Admin)](#5-merchant-flow-inside-shopify-admin)
6. [Staff flow (login, 2FA, staff screens)](#6-staff-flow-login-2fa-staff-screens)
7. [Support session ("Open as merchant")](#7-support-session-open-as-merchant)
8. [Backend routes the frontend uses](#8-backend-routes-the-frontend-uses)
9. [Where data is kept](#9-where-data-is-kept)
10. [Folder map](#10-folder-map)
11. [Environment variables](#11-environment-variables)
12. [Run it](#12-run-it)
13. [Build and deploy](#13-build-and-deploy)
14. [Errors and what the user sees](#14-errors-and-what-the-user-sees)
15. [Security rules and things to know](#15-security-rules-and-things-to-know)
16. [Build phases and checklist](#16-build-phases-and-checklist)
17. [Delivery settings and recent changes](#17-delivery-settings-and-recent-changes-december-2026)
18. [Product phases](#18-product-phases-what-the-app-does-what-is-done-what-is-next)

---

## 1. Words you will see

| Word | What it means |
|---|---|
| **Embedded** | The app is shown inside Shopify Admin (in an iframe). Shopify adds `?host=...` to the address. |
| **App Bridge** | Shopify's script (loaded from a CDN in `index.html`). It gives `window.shopify`, for example `shopify.idToken()`. It does **not** exist outside Shopify Admin. |
| **ID token** | A short token (about 1 minute) from `shopify.idToken()`. The backend uses it to know which merchant is calling. |
| **Polaris web components** | The Shopify UI parts (`<s-page>`, `<s-button>`, ...). Loaded from a CDN. They work everywhere, also outside Shopify Admin. |
| **Staff user** | A person from our company (role `support` or `admin`). Not a merchant. |
| **2FA code** | The 6-digit code from an authenticator app. It changes every 30 seconds. |
| **Staff session** | The staff login. The backend saves it in a cookie (the page cannot read it). It ends 30 minutes after login. |
| **Support session** | A look at one shop. The role `support` can only read. The role `admin` can also change data. It uses a **support token** that the app keeps in `sessionStorage`. |
| **Mode** | Which of the ways the app opened (section 3). It is decided **once** when the page loads. |

---

## 2. What we use

| Part | Tool |
|---|---|
| Language | TypeScript and React 19 |
| Build tool | Vite |
| Routing | `react-router-dom` |
| UI | Polaris web components (CDN script) |
| Shopify | App Bridge (CDN script, `window.shopify`) |
| Backend calls | the browser's `fetch`, in one file: `src/lib/api.ts` (and `src/lib/staffApi.ts` for staff screens) |

No UI library, no state library, and no extra package is needed for the staff screens. The QR picture comes from the backend.

---

## 3. The ways the app opens (modes)

The app decides **once**, when the page loads (`src/lib/environment.ts`): *does the address have a `host` parameter?* Shopify always adds it inside Shopify Admin. The check is done once because moving inside the app drops `?host=`.

```text
                  page loads
                      |
        has ?host= in the address?
           /                     \
         yes                      no
          |                        |
   EMBEDDED (merchant)      NON-EMBEDDED
   AppBridgeProvider        VITE_ENABLE_STAFF_PANEL = false ?  --> Blocked screen (everything)
   StoreProvider                   |
   AppRouter                       v
                            path starts with /staff ?  --> STAFF screens (section 6)
                                   |
                                   no
                                   v
                            support session in sessionStorage?
yes --> SUPPORT mode (section 7): same pages (read only for the role support)
                              no  --> Blocked screen "Please open this app from Shopify admin"
```

| Mode | Who | Looks like | Talks to the backend with |
|---|---|---|---|
| **Embedded** | a merchant | the normal app with `<s-app-nav>` | `Authorization: Bearer <ID token>` |
| **Staff screens** (`/staff/...`) | our staff | login, 2FA, open a shop, staff list | the staff **cookie** (`credentials: 'include'`), no Bearer token |
| **Support** | our staff | the merchant pages with the standalone layout (header, menu, **Logout**) | `Authorization: Bearer <support token>` |
| **Blocked** | anyone else | "Please open this app from Shopify admin". No login form | nothing |

**Embedded code never loads staff or support code.** The staff screens are loaded with `React.lazy`, only in the non-embedded branch.

---

## 4. How the app talks to the backend

Every call to `/api` goes through **one file**: `src/lib/api.ts`. Pages never call `fetch` for `/api` themselves. They use the hook `useAuthenticatedFetch()`, which gives `apiJson<T>(path, init)` (returns the JSON, throws `ApiError`) and `authenticatedFetch(path, init)` (returns a `Response`).

### The token

| Mode | Token |
|---|---|
| Embedded | `await window.shopify.idToken()`, a fresh one on every call |
| Support | the support token from `sessionStorage` |

The header is always `Authorization: Bearer <token>`. The backend finds the shop **from the token**. We never send a `?shop=` or a shop header.

### Which address is called

- `npm run dev`: **relative** addresses (`/api/...`). The Vite proxy sends them to the backend.
- A build: `VITE_BACKEND_URL` (empty = same domain as the app).

### The rules (they come from the backend Readme, sections 7.5 and 7.6)

| Rule | What the app does |
|---|---|
| `GET /api/store` is the **first** API | `StoreProvider` calls it once at start and **waits**. Pages are shown only after it works |
| Two parts ask for it at once (React StrictMode) | They share **one** request |
| **401** in embedded mode | Get a fresh ID token and try **once** more |
| **409** `Store is not set up yet` | Call `GET /api/store` once, then try the first call **once** more |
| **503** or **504** on `GET /api/store` | Try **once** more after 1 second |
| **429** | Show the wait time from the `Retry-After` header |
| **401** in support mode | The support session ended: clear it, go to `/staff/login?reason=expired` |
| **403** in support mode | Show "Only an admin can change data in a support session." |

`Content-Type: application/json` is set only when the call has a body.

---

## 5. Merchant flow (inside Shopify Admin)

```text
 Shopify Admin loads the app (/?host=...)
        |
        v
 AppBridgeProvider       (checks window.shopify and the API key)
        |
        v
 StoreProvider           GET /api/store   (Bearer ID token)
        |                 backend: verify token -> find or create shop -> token exchange -> answer
        |  loading screen while it runs, error screen with "Try again" if it fails
        v
 AppRouter + pages       Home (/), Settings (/settings), Advanced (/settings/advanced)
```

`GET /api/store` answers:

```json
{ "shopDomain": "my-store.myshopify.com", "shopName": "My Store", "installationStatus": "installed",
  "onboardingCompleted": false, "appPlan": "free", "billingStatus": "free" }
```

Pages read it with `useStore()` (it gives `store` and `refreshStore()`). `Home` shows it, has a **Refresh** button, and an "Onboarding" banner that calls `PATCH /api/store/onboarding` (no body, answer `{ "success": true }`).

The Settings pages do not save anything yet. The backend has no settings routes yet.

---

## 6. Staff flow (login, 2FA, staff screens)

Only when the app is **not embedded** and the address starts with `/staff`.

```text
 /staff/login  --POST /internal/staff/login-->  next = ?
                                                 |-- "setup"  -> /staff/setup-2fa  (QR + first code)
                                                 |-- "verify" -> /staff/2fa        (the 6-digit code)
                                                 `-- "done"   -> /staff/open       (only on local when 2FA is off)
 after the code is right:
   save { username, role, expiresAt } in localStorage  ->  /staff/open
```

| Screen (address) | What the user does | Backend route |
|---|---|---|
| `StaffLogin` (`/staff/login`) | username + password. Shows "Your session ended. Please log in again." when the address has `?reason=expired` | `POST /internal/staff/login` |
| `StaffSetupTwoFactor` (`/staff/setup-2fa`) | sees the QR picture and the key, types the first code | `POST /internal/staff/2fa/setup`, then `POST /internal/staff/2fa/confirm` |
| `StaffTwoFactor` (`/staff/2fa`) | types the 6-digit code | `POST /internal/staff/2fa/verify` |
| `StaffOpenStore` (`/staff/open`) | types a shop domain, clicks **Open** (section 7) | `POST /internal/support/sessions` |
| `StaffUsers` (`/staff/users`, admin only) | creates staff, disables or enables, new password, 2FA reset | `GET` and `POST /internal/staff/users`, `PATCH /internal/staff/users/:id` |
| `StaffLayout` (all of them) | header with the username and role, links, **Logout** | `POST /internal/staff/logout` |

Rules for these screens:

- The browser keeps the cookie. The app never sees it. `staffApi.ts` sends `credentials: 'include'`.
- A page after login checks the saved `staff-session` first. If it is missing or ended, it goes to `/staff/login`. The **backend** checks the role and the login on every call, so this check is only for a clean screen.
- A **401** from a staff route (except login and 2FA) clears the staff session and goes to `/staff/login?reason=expired`.
- On the login and 2FA screens, a **401** is a wrong password or code: the message is shown in the form. The one exception is `This login step ended. Please log in again.` (the 5-minute "password was right" step ended): then the app goes back to `/staff/login`.
- `/staff` alone goes to `/staff/open` when logged in, and to `/staff/login` when not.
- The staff pages never call `/api/store`.

**Logout** (here and in support mode): `POST /internal/staff/logout`, clear `staff-session` and `support-session`, go to `/staff/login`. The backend ends **all** sessions and support tokens of that user, so every tab of that user stops.

---

## 7. Support session ("Open as merchant")

```text
 /staff/open  --POST /internal/support/sessions { "shopDomain": "my-store" }-->
        |        answer: { "shopDomain", "token", "expiresAt" }
        v
 save in sessionStorage ("support-session")   -> go to "/" in the SAME tab (full page load)
        |
        v
 NonEmbeddedApp sees a support session  -> SupportApp
        |
        v
 StandaloneLayout (header + menu + Logout)  ->  StoreProvider (GET /api/store with the support token)  ->  the merchant pages
```

- **Same tab.** The shop opens in the tab where the staff member clicked **Open**. To open another shop, go back to `/staff/open`.
- **Who can change data.** The backend decides by the staff **role**. An `admin` can change data. A `support` user gets 403 on every call except `GET` and `HEAD`. The answer of `POST /internal/support/sessions` has `canEdit` (`true` for an admin). The app keeps it in `support-session` and reads it with the hook `useCanEdit` to show or hide the buttons that change data. The backend still checks every call, so hiding a button is only for a clean screen. (In Shopify Admin, a merchant can always change data, so `useCanEdit` is `true` there.)
- **30 minutes, fixed.** The support token ends at the **same moment** as the staff login (`expiresAt`). `SupportApp` has an **invisible** timer for that moment. When it fires, the app clears both sessions and goes to `/staff/login?reason=expired`. Nothing about the time is shown on the screen. The backend enforces the end time too: after it, every call is 401.
- **No banner, no Exit button.** **Logout** is the only way out.
- The shop name is shown on the Home page. The token carries the shop, so a `?shop=` in the address changes nothing.

---

## 8. Backend routes the frontend uses

All `/internal` `POST` and `PATCH` calls must come from the origin set as `APP_FRONTEND_URL` on the backend (a browser sends the `Origin` header by itself). In development this means: open the staff screens at **`http://localhost:5173`**, not at the tunnel address.

| Used by | Method and path | Body | Answer |
|---|---|---|---|
| Embedded, support | `GET /api/store` | - | store info (section 5) |
| Embedded | `PATCH /api/store/onboarding` | none | `{ "success": true }` |
| Staff login | `POST /internal/staff/login` | `{ username, password }` | `{ "next": "setup" \| "verify" \| "done", ... }` |
| 2FA setup | `POST /internal/staff/2fa/setup` | none | `{ "qrCodeDataUrl", "secret" }` |
| 2FA confirm | `POST /internal/staff/2fa/confirm` | `{ code }` | `{ "next": "done", "username", "role", "expiresAt" }` |
| 2FA verify | `POST /internal/staff/2fa/verify` | `{ code }` | `{ "next": "done", "username", "role", "expiresAt" }` |
| Logout | `POST /internal/staff/logout` | none | `{ "success": true }` |
| Open a shop | `POST /internal/support/sessions` | `{ shopDomain }` | `{ "shopDomain", "token", "expiresAt", "canEdit" }` |
| Staff list | `GET /internal/staff/users` | - | `{ "users": [ { staffId, username, role, status, totpEnabled, isLocked, createdAt } ] }` |
| Create staff | `POST /internal/staff/users` | `{ username, password, role }` | `201 { "user": { ... } }` |
| Change staff | `PATCH /internal/staff/users/:id` | exactly one of `{ status }`, `{ password }`, `{ resetTwoFactor: true }` | `{ "user": { ... } }` |

There is **no** `GET /internal/staff/me`, no invite link, no `exit` route and no standalone token route.

---

## 9. Where data is kept

| What | Where | Why |
|---|---|---|
| The staff login | An `httpOnly` cookie set by the backend | The page's JavaScript cannot read it (safe against XSS) |
| `staff-session`: `{ username, role, expiresAt }` | `localStorage` | Not secret. It only lets the screens show the right menu without a "who am I" route |
| `support-session`: `{ token, shopDomain, expiresAt, canEdit }` | `sessionStorage` | The token must die when the tab closes, and must not be shared between tabs |
| The store info from `GET /api/store` | React state (`StoreProvider`) | Read again with the Refresh button |

**Never** put the support token in an address, in `localStorage`, or in a log. **Never** put any Shopify **secret** in a `VITE_` variable: everything with `VITE_` is shipped to every browser. Only the client **ID** is allowed (`VITE_SHOPIFY_API_KEY`).

---

## 10. Folder map

Tags: **NEW** (file we add), **CHANGE** (file we edit), **DELETE** (file we remove), nothing = stays as it is.

```text
index.html                           (no change)
vite.config.ts                       CHANGE  proxy: add /internal, remove the dead /auth
src/
  main.tsx                           (no change)
  App.tsx                            CHANGE  embedded: StoreProvider; not embedded: lazy NonEmbeddedApp
  NonEmbeddedApp.tsx                 NEW     the router for the not-embedded case (section 3)
  SupportApp.tsx                     NEW     layout + StoreProvider + AppRoutes + the invisible timer
  StandaloneApp.tsx                  DELETE
  lib/
    environment.ts                   CHANGE  remove VITE_FORCE_STANDALONE (still decided once)
    api.ts                           CHANGE  the full API client (section 4). The apiUrl helper stays inside
    staffApi.ts                      NEW     /internal calls with the cookie
    supportSession.ts                NEW     support-session in sessionStorage (token, shopDomain, expiresAt, canEdit)
    staffSession.ts                  NEW     staff-session in localStorage
    shopifyBridge.ts                 (no change)  toast / loading that are safe outside Shopify
  types/
    store.ts                         NEW     StoreInfo and the staff types
    jsx.d.ts                         (no change)
  contexts/
    storeContext.ts                  NEW
    standaloneSaveBarContext.ts      (no change)
    StandaloneSaveBarProvider.tsx    (no change)
  hooks/
    useStore.ts                      NEW
    useCanEdit.ts                    NEW     true in Shopify Admin, or in a support session with canEdit
    useAuthenticatedFetch.ts         CHANGE  a thin wrapper around api.ts
    useAppBridgeConfig.ts            (no change)
    useSafeNavigate.ts               (no change)
    useSaveBar.ts                    (no change)
  providers/
    AppBridgeProvider.tsx            (no change)
    StoreProvider.tsx                NEW     calls GET /api/store first
  router/
    AppRouter.tsx                    (no change)
    AppRoutes.tsx                    (no change)
  components/
    ErrorScreen.tsx                  CHANGE  "Try again" button
    LoadingScreen.tsx                (no change)
    BlockedScreen.tsx                NEW
    StandaloneLayout.tsx             (no change)  its Logout button gets a function from SupportApp
    StandaloneSaveBar.tsx            (no change)
    SaveBar.tsx                      (no change)
    StandaloneHeader.tsx             DELETE  (nothing imports it)
  pages/
    Home.tsx                         CHANGE  shows GET /api/store data, onboarding button
    Settings.tsx                     (no change)
    AdvancedSettings.tsx             (no change)
    NotFound.tsx                     (no change)
    StoreConnect.tsx                 DELETE  (replaced by the staff screens)
  staff/
    StaffApp.tsx                     NEW     staff routes
    StaffLayout.tsx                  NEW     header, links, Logout
    StaffLogin.tsx                   NEW
    StaffTwoFactor.tsx               NEW
    StaffSetupTwoFactor.tsx          NEW
    StaffOpenStore.tsx               NEW
    StaffUsers.tsx                   NEW
  .env.local                         DELETE  (an empty stray file inside src)
.env.standalone                      DELETE
.env.development / .production / .staging / .development.local / .example
                                     CHANGE  remove VITE_FORCE_STANDALONE, add VITE_ENABLE_STAFF_PANEL
package.json                         CHANGE  remove the dev:local script
STANDALONE_MODE_README.md            DELETE  (this file replaces it)
README.md                            CHANGE  this file
```

---

## 11. Environment variables

| Variable | Needed? | What it does |
|---|---|---|
| `VITE_SHOPIFY_API_KEY` | yes | The Shopify app **client ID**. App Bridge reads it. **Never** the client secret |
| `VITE_BACKEND_URL` | no | Address of the backend. In `npm run dev` the Vite proxy uses it as the target (default `http://localhost:3000`). In a build it is the base of every call. Empty = the same domain |
| `VITE_ENABLE_STAFF_PANEL` | yes | `true` = the `/staff` screens and support mode work. `false` = a non-embedded page always shows the Blocked screen |
| `VITE_APP_ENV` | no | `local`, `development`, `staging` or `production`. Not used by the code today |
| ~~`VITE_FORCE_STANDALONE`~~ | removed | It forced the old standalone mode. It is gone |

Vite reads `.env.<mode>` (and `.env.<mode>.local`). `npm run dev` uses mode `development`.

---

## 12. Run it

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload (port 5173) |
| `npm run build` / `build:dev` / `build:staging` | Builds to `dist` |
| `npm run preview` | Serves the build locally |
| `npm run type-check` | Types only |
| `npm run lint` | ESLint |

(`npm run dev:local` is removed in phase F4.)

### A. Inside Shopify Admin (merchant flow)

1. Run the backend (see its Readme) and `npm run dev` here.
2. Point an HTTPS tunnel (Cloudflare Tunnel, ngrok) at **port 5173**. The Vite proxy sends `/api`, `/internal` and `/webhooks` to the backend, so one tunnel is enough. `allowedHosts: true` lets the tunnel's host name in.
3. Set the tunnel address as the app URL in your Shopify app, and open the app from your development store's admin.
4. You should see the loading screen, then the Home page with the store data.

### B. Staff screens and support mode, on your own computer

1. Backend: `.env` with `APP_ENV=local`, `APP_FRONTEND_URL=http://localhost:5173`, and the staff settings. Make the first admin with the script (backend Readme, section 6).
2. `npm run dev` here, with `VITE_ENABLE_STAFF_PANEL=true`.
3. Open **`http://localhost:5173/staff/login`**. It must be `localhost:5173`, **not** the tunnel address: the backend only accepts changes from the origin in `APP_FRONTEND_URL`, and the cookie is for that address.
4. Log in, set up 2FA the first time, and use `/staff/open` with a shop that has installed the app (open the app once in Shopify Admin first).

---

## 13. Build and deploy

- Embedded apps must be sent with the header `Content-Security-Policy: frame-ancestors https://admin.shopify.com https://*.myshopify.com`. A `<meta>` tag does **not** work for `frame-ancestors`, so set it as a **response header** on the server that serves the app.
- The staff cookie works only when the app and the backend are on the **same site** (for example `app.example.com` and `api.example.com`), and over `https`. Set `VITE_BACKEND_URL` to the API address, or leave it empty when both are on one domain behind a proxy. On the backend, `APP_FRONTEND_URL` must be the exact origin of this app.
- If the app and backend are on different domains, add the app's origin to `CORS_ORIGINS` in the backend.
- Set `VITE_ENABLE_STAFF_PANEL` for each build on purpose. Where staff do not need it, use `false`.
- Never put a Shopify secret in a `VITE_` variable.

---

## 14. Errors and what the user sees

| Where | Status | What the user sees |
|---|---|---|
| Start (embedded) | any failure of `GET /api/store` | Error screen with the message and **Try again** |
| Any `/api` call | 401 (embedded, after one retry) | "Your session could not be verified. Please close the app and open it again from Shopify admin." |
| Any `/api` call | 401 (support) | Goes to the staff login with "Your session ended. Please log in again." |
| Any `/api` call | 403 (support) | "Only an admin can change data in a support session." |
| Any `/api` call | 429 | "Too many requests. Please wait N seconds and try again." |
| Any `/api` call | 502, 503, 504 | A message that says "try again later" |
| Any call | no network | "Could not reach the server. Check your internet and try again." |
| Staff login | 401 | "Wrong username or password, or the account is locked." |
| 2FA | 401 / 429 | "Wrong code", "This code was already used. Wait for the next code.", "Too many wrong tries. Please try again later." |
| Open a shop | 400 / 404 | "Enter the shop domain, for example my-store.myshopify.com" / "Store not found, or the app is not installed on it" |
| Create staff | 400 / 409 | the message from the backend (password too short, username taken, ...) |
| Change staff | 400 / 409 | for example "You cannot disable your own account", "At least one active admin must stay" |

The messages come from the backend in the field `error`. The app shows them as they are, except for the cases above that get a friendlier text.

---

## 15. Security rules and things to know

1. The backend is the real protection. Hiding a screen in the frontend is only for a clean look.
2. The embedded app never loads staff or support code (`React.lazy`, only in the non-embedded branch).
3. The support token lives only in `sessionStorage`: never in an address, never in `localStorage`, never in a log.
4. No Shopify secret in any `VITE_` variable. (An earlier copy of `.env.standalone` had a key that looked like a client secret. If that was real, rotate it in the Partner Dashboard.)
5. `isEmbedded()` is decided once at page load. Do not call `window.location.search` again to decide the mode.
6. Only a support session of an `admin` can change data (`canEdit`). Every Save or Delete button must be hidden or disabled when the app is not embedded and `canEdit` is false.
7. The 30 minutes are fixed from the staff login. There is no "keep me logged in" and no refresh.
8. After a Logout in one tab, the other tabs of that user stop working on their next call. This is on purpose.
9. `localStorage` keeps only `{ username, role, expiresAt }`. If someone edits it, the backend still refuses every call without the real cookie.
10. The Settings pages only log to the console today. When real saves are added, the backend needs settings routes, and the Save buttons must follow `useCanEdit`. Every change made by an admin in a support session is written to the backend log (there is no audit table).
11. `VITE_BACKEND_URL` in `.env.development` is a placeholder host. Put the real value in `.env.development.local` (it is ignored by git).

---

## 16. Build phases and checklist

We build in 4 phases. Each phase leaves the app working. Do the phase, run its test, then tick it.

### F1. The embedded login flow (merchant) - fixes the old auth

Files: `types/store.ts` (NEW), `lib/api.ts` (CHANGE), `hooks/useAuthenticatedFetch.ts` (CHANGE), `contexts/storeContext.ts`, `hooks/useStore.ts`, `providers/StoreProvider.tsx` (NEW), `components/ErrorScreen.tsx` (CHANGE), `pages/Home.tsx` (CHANGE), `App.tsx` (CHANGE, embedded part only), `vite.config.ts` (CHANGE, `/internal` proxy), env files (remove `VITE_FORCE_STANDALONE`).

Test: open the app in the dev store's Admin. You see the loading screen, then Home with the store data. Refresh works. Stop the backend and reload: you see the error screen and **Try again**.

### F2. Non-embedded shell and the staff login screens

Files: `lib/environment.ts` (CHANGE), `lib/staffSession.ts`, `lib/staffApi.ts` (NEW), `NonEmbeddedApp.tsx`, `components/BlockedScreen.tsx` (NEW), `staff/StaffApp.tsx`, `StaffLayout.tsx`, `StaffLogin.tsx`, `StaffTwoFactor.tsx`, `StaffSetupTwoFactor.tsx` (NEW), `App.tsx` (CHANGE, non-embedded branch), `VITE_ENABLE_STAFF_PANEL`.

Test: at `http://localhost:5173/staff/login` log in, set up 2FA, log out, log in with a code. Open `http://localhost:5173/` with no session: you see the Blocked screen. With `VITE_ENABLE_STAFF_PANEL=false`, `/staff/login` also shows the Blocked screen.

### F3. Open as merchant and support mode

Files: `staff/StaffOpenStore.tsx`, `lib/supportSession.ts`, `hooks/useCanEdit.ts`, `SupportApp.tsx` (NEW), `lib/api.ts` (support token, 401 and 403 handling), `pages/Home.tsx` (show the onboarding button only when `useCanEdit()` is true), Logout wiring in `SupportApp`.

Test: open a shop as a `support` user: you see its Home page, the onboarding button is hidden, and a change is refused (403). Open it as an `admin`: the button shows and the change works. Logout in this tab, then use the staff tab: it is logged out too. After 30 minutes the next click goes to the login page.

### F4. Staff management and cleanup

Files: `staff/StaffUsers.tsx` (NEW). Delete: `StandaloneApp.tsx`, `pages/StoreConnect.tsx`, `components/StandaloneHeader.tsx`, `.env.standalone`, `src/.env.local`, `STANDALONE_MODE_README.md`. Change: `package.json` (remove `dev:local`), `vite.config.ts` (remove `/auth`), this README (tick the boxes).

Test: as admin create a staff user, disable, enable, new password, 2FA reset. A `support` user does not see the staff list. `npm run type-check`, `npm run lint` and `npm run build` all pass.

### Checklist

- [ ] F1 works
- [ ] F2 works
- [ ] F3 works
- [ ] F4 works

### Final test list

1. Inside Shopify Admin: the app loads and shows the store data. No staff or support code is downloaded (check the Network tab).
2. Outside Shopify Admin with no login: the Blocked screen, and no login form at `/`.
3. Staff: wrong password, wrong code, a code used twice, and 5 wrong tries show the right messages.
4. A support session shows the shop. A `support` user cannot change anything (403). An `admin` can change data, and the backend log has a `[support] write` line for it. The session ends after 30 minutes with a redirect to the login page.
5. Logout in one tab stops every tab of that user.
6. Disabling a staff user stops their open support session on the next call.
7. `npm run type-check`, `npm run lint` and `npm run build` pass.

---

## 17. Delivery settings and recent changes (December 2026)

### 17.1 Pages

| Address | Page | What it does | How it saves |
|---|---|---|---|
| `/` | Home | Setup checklist (methods, location, delivery area, widget in the theme, test order) and a summary | Read only |
| `/delivery` | Delivery methods | Three cards (pickup, local delivery, shipping) with On/Off, a short summary and Set up / Manage | Read only |
| `/delivery/general` | Settings (General) | App on or off, method order, default method, where to show the widget (cart page, cart drawer, product page), checkout rules, date and time format, texts, color | Save bar. The app switch saves at once |
| `/delivery/pickup` | Store pickup | Pickup on or off, name, date and time pickers, locations and their schedules | "Save method" and "Save location" buttons |
| `/delivery/local` | Local delivery | Delivery on or off, name, pickers, ZIP or PIN codes, schedule | "Save local delivery" button |
| `/delivery/orders` | Scheduled orders | Orders with a delivery choice: filters (date, method, cancelled), search by order number, 25 per page | Read only |
| `/delivery/shipping` | Shipping | Shipping on or off, name, pickers, dispatch days, transit days, courier days | "Save shipping" button |

All these pages work inside Shopify Admin and in a support session. A `support` user can only view (`useCanEdit`).

### 17.2 Files

| File | Job |
|---|---|
| `src/pages/GeneralSettings.tsx` | General settings page |
| `src/pages/StorePickup.tsx` | Store pickup page |
| `src/pages/LocalDelivery.tsx` | Local delivery page |
| `src/pages/Shipping.tsx` | Shipping page |
| `src/pages/ScheduledOrders.tsx` | Scheduled orders list (`s-table` with pagination and filters) |
| `src/components/delivery/ScheduleEditor.tsx` | Weekdays, time slots, notice, cut-off, booking window, blocked dates. Used by pickup, local delivery and shipping |
| `src/components/delivery/fields.ts` | Small helpers to read field values |
| `src/types/deliverySettings.ts` | Types for the settings API |

The menu entries are in `router/AppRouter.tsx` (Shopify Admin) and `components/StandaloneLayout.tsx` (support mode).

### 17.3 Backend routes used

`GET /api/delivery-settings`, `PUT /api/delivery-settings/general`, `/pickup`, `/local_delivery`, `/shipping`, `/app`, and `GET /api/order-schedules` (filters `when`, `method`, `cancelled`, `q`, `page`), and `POST`, `PUT`, `DELETE` on `/api/delivery-settings/pickup-locations`.

- `general`, `pickup`, `local_delivery` and `shipping` send `{ version, data }`. They share one version number.
- `412` means someone else saved first. Reload the page. (`409` still means "store is not set up".)
- `400` returns `fields`. `lib/api.ts` adds them to the error message.

### 17.4 Other changes

- `NonEmbeddedApp.tsx` now opens `SupportApp` when a support session exists.
- `LoadingScreen.tsx` shows the spinner in the center of the screen.
- `StaffLayout.tsx` and the 2FA setup screen use Polaris components and icons.

### 17.5 Not done yet

- A warning before leaving the pickup, local delivery or shipping page with unsaved changes.
- The storefront widget (theme app extension).

### 17.6 Form validation

We use `react-hook-form` with `zod` (`@hookform/resolvers`).

- Rules live in `src/schemas/delivery.ts`. Keep them the same as the backend model. The backend still checks every save.
- Local delivery connects Polaris fields with `<Controller>`. The other pages use `useWatch` and `setValue`. Errors show in the field's `error` prop.
- `messageIn()` in `components/delivery/fields.ts` finds the message for lists such as time slots.
- Done: Local delivery, Store pickup, Shipping, General settings.
- Staff screens (login, 2FA, 2FA setup, open a shop, staff list) also use it. Rules are in `src/schemas/staff.ts`. The hook `src/hooks/useFormFields.ts` connects a text field with one line: `<s-text-field {...field('username')} />`.
- Not changed on purpose: `Settings.tsx` and `AdvancedSettings.tsx` (save bar demos from the starter template) and `StoreConnect.tsx` (old standalone page, not used).

### 17.7 Time mode and order limit (December 2026)

Pickup, Local delivery and Shipping each have, when "Customers choose a time" is on, a choice **How customers choose the time**:

- **Time slot**: fixed ranges per open day. Each slot has an **Order limit** (empty = no limit).
- **Exact time**: the ranges are the open hours, and **Offer a time every (minutes)** sets the gap.

Files: `components/delivery/TimeModeSelect.tsx` (the choice), `ScheduleEditor.tsx` (slot rows with the limit, the step field), the three method pages, `schemas/delivery.ts` and `types/deliverySettings.ts`. The Scheduled orders list shows a single time when there is no end time.

### 17.8 App structure and navigation (December 2026)

The menu starts with what a merchant wants to do. **No component file is deleted.** Components can change inside, but their files stay.

| Menu | Page | What for |
|---|---|---|
| Home | `/` | What to do next, and how the app is doing |
| Delivery methods | `/delivery` | The three methods. Pickup, Local delivery and Shipping are opened from here (each has a link back above the title). Their addresses still work |
| Scheduled orders | `/delivery/orders` | Orders with a delivery choice |
| Settings | `/delivery/general` | Widget status, method order, where to show the widget, checkout rules, formats, texts, color |

- The starter template pages are not in the menu any more, but the files and the routes stay: `Settings.tsx` at `/settings` and `AdvancedSettings.tsx` at `/settings/advanced`. Also kept: `StoreConnect.tsx`, `StandaloneApp.tsx`, `StandaloneHeader.tsx`.
- The Home checklist uses the real data: a step is "Done" when a method is on, a pickup location exists, a ZIP or PIN code is added, or an order with a delivery choice exists. "Add the widget to your cart page" cannot be read from Shopify, so the merchant marks it as done (kept in the browser, per shop). The theme editor link uses `VITE_SHOPIFY_API_KEY`.
- Settings shows only the cart page as a place for the widget. The cart drawer and product page switches are hidden until those blocks exist. The data keeps the keys.
- New files: `pages/Home.tsx`, `pages/DeliveryMethods.tsx`, `components/delivery/BackLink.tsx`, `lib/summary.ts`.

### 17.9 One way to save (December 2026)

Every settings page now saves from the **save bar** (Shopify's bar in the admin, our own bar in support mode). The "Save ..." buttons at the bottom of Store pickup, Local delivery and Shipping are gone.

- The bar appears when the page has unsaved changes, and goes away after a successful save or a Discard.
- Leaving the page (menu, links) with unsaved changes is stopped by the bar: Shopify does it in the admin, `useSafeNavigate` does it in support mode.
- `useSaveBar` has a second mode: pass `dirty` (for example `formState.isDirty` of React Hook Form) and the bar follows it. The first mode (the bar opens when the person types in a container) is unchanged and is used by General settings. `onSave` must **throw** when the save failed, so the bar stays open. The buttons always call the newest `onSave` and `onDiscard`.
- Store pickup has two forms (the method and one location). One bar saves both, and Discard resets both. **Close** on a location throws away its changes.

### 17.10 Widget preview in Settings (December 2026)

Settings has a **Preview** card on the side (`<s-section slot="aside">`). It draws the cart widget from the form values while you type: title, help text, accent color, the order of the methods, the default method, date and time labels, date format (DD/MM/YYYY, MM/DD/YYYY or YYYY-MM-DD) and 12 or 24 hour time. It also shows the message for a missing choice and for a ZIP or PIN code you do not serve.

- It shows only the methods that are on, and the date, time and ZIP fields that the selected method uses. If no method is on, it says so.
- Files: `components/delivery/WidgetPreview.tsx` and `widget-preview.css`. The CSS copies the style of the real widget, because the real widget is drawn by the store's theme and not by Polaris.
- The method switches come from the last load of the page. If you change a method on another page, reload Settings.
- Dates and times are examples. Keep the texts in `WidgetPreview.tsx` in step with the widget (`widget-ui/src/App.tsx`).

### 17.11 Widget texts (December 2026)

Settings, section "Text and color", has six more text fields: ZIP or PIN code label, Pickup location label, Pickup location placeholder, "no date" message, "cannot load dates" message and Loading text. The preview uses the ZIP or PIN code label. Files changed: `GeneralSettings.tsx`, `WidgetPreview.tsx`, `schemas/delivery.ts`, `types/deliverySettings.ts`. The widget (`widget-ui/src/App.tsx`, `types.ts`) reads them from `/proxy/config`.

### 17.12 Simpler schedule editor (December 2026)

`components/delivery/ScheduleEditor.tsx` is shorter. The props and the saved data (`timeSlots` per weekday) did not change, so the pages, the API and the widget are the same.

| Part | What it shows |
|---|---|
| Open days | Seven day buttons (Mon to Sun). A day that is switched on gets the hours of the other open days |
| Time slots (or Open hours) | **One list for every open day**. A change is written to all open days. Slot rows have From, To and an Order limit (slot mode), or From and To (exact time mode, with "Offer a time every N minutes") |
| Some days have different hours | A checkbox. When it is on (or when the saved days already differ), each open day has its own list. Turning it off asks first, because the hours of the first open day replace the others |
| Ordering rules | One line summary (notice, cut-off, days ahead) and an Edit button. It opens by itself when a field has an error |
| Blocked dates | "Blocked dates (N)" and an Edit button. It opens by itself when there is an error |

Behaviour: different hours are never hidden. If the saved days differ, the per-day view is shown and the person cannot hide them by accident. The old "Copy to all open days" button is gone: the one list does the same.

### 17.13 Order limit per day (December 2026)

The schedule editor (`ScheduleEditor.tsx`), under **Ordering rules**, has **Order limit per day**: the most orders for one day, all slots together. Empty means no limit. A full day is not offered to customers. The one-line summary shows it ("no daily limit" or "N orders a day"). Files changed: `ScheduleEditor.tsx`, `schemas/delivery.ts`, `types/deliverySettings.ts`, `StorePickup.tsx` (the new location starts with no limit). The widget does not change: the server hides full days.

---

## 18. Product phases (what the app does, what is done, what is next)

Status words: **Done** = built and tested in a simulated store, **Done (earlier)** = a later-phase item that we built early, **Not started**. Nothing has been tested yet in a real Shopify store (see 18.5).

### 18.1 Phase 1: the first version

The goal: a merchant can offer pickup, local delivery and shipping, the customer chooses on the cart page, and the choice is saved on the order.

**General settings** (`/delivery/general`)

| Item | Purpose | Status |
|---|---|---|
| App on or off | Hide the widget without uninstalling | Done |
| Methods on or off, their order, a default method | Offer only what the store does | Done |
| Choice required before checkout | Stop checkout until a choice is made | Done |
| Hide express checkout buttons | Stop customers from skipping the picker | Done |
| Select the first free date and time | Fewer clicks | Done |
| Date format, time format (12 or 24 hour), first day of the week | Match the store's customers | Done |
| Time zone (view only, from Shopify) | Cut-off times use the shop's time | Done |
| Widget texts and accent color | The shop's own words and brand | Done |
| Where to show the widget (cart page) | Merchant switches it off per page type | Done (cart page only) |

**Each method** (pickup, local delivery, shipping)

| Item | Purpose | Status |
|---|---|---|
| On or off, name shown to customers | Own words per method | Done |
| Date picker on or off | The customer chooses a date, or only the method | Done |
| Time picker on or off | The customer chooses a time | Done |
| Open days, notice (days), cut-off time, how far ahead, blocked dates | The delivery rules | Done |
| Pickup: locations (name, address, phone, instructions, on or off), a schedule for each | Where to collect | Done |
| Local delivery: ZIP or PIN codes, message for other areas | Where you deliver | Done |
| Shipping: processing days, dispatch days, transit days, courier delivery days | When the parcel arrives | Done |

**Customer widget, orders and admin**

| Item | Purpose | Status |
|---|---|---|
| Widget on the cart page (theme app extension, React, in chunks) | The customer's choice | Done |
| Dates and slots calculated by the server | Only valid choices are offered | Done |
| Choice saved on the order (`order_schedules`) | The store knows what to prepare, and when | Done |
| Scheduled orders list (filters, search, pages) | See upcoming deliveries | Done |
| Home checklist, Delivery methods overview, Settings with a live preview | Easy setup | Done |
| One save bar on every settings page | One way to save | Done |
| Staff login with 2FA, "Open as merchant" (read only for support, edit for admin) | Our own support | Done |

### 18.2 Phase 2: more control

| Item | Purpose | Status |
|---|---|---|
| Order limit per slot | A slot can hold only N orders | Done (earlier) |
| Exact time mode (every N minutes) next to time slots | Not every store works with slots | Done (earlier) |
| Order limit per day | A day can hold only N orders | Done (earlier) |
| Editable widget texts | Everything the customer sees can be reworded | Done (earlier) |
| Simpler schedule editor (one list of slots for all days) | Shorter forms | Done (earlier) |
| Preparation time per product or collection | A cake needs 3 days, cookies 1 day. The longest wins | Not started |
| Allow only some methods for some products | For example no shipping for fresh food | Not started |
| Cart drawer and product page widget | The customer chooses without the cart page | Not started (the switches are hidden until then) |
| Order tags and a delivery note on the order | The merchant filters orders. Needs `write_orders` | Not started |
| Calendar instead of a date list | Easier to read for far dates | Not started |
| Many delivery zones, each with its own rules and minimum order amount | Different areas, different rules | Not started |
| Order calendar view in the admin | See the week at a glance | Not started |
| Custom CSS and method icons | Match any theme | Not started |
| Email or SMS to the customer, and rescheduling | Fewer calls to the store | Not started |

### 18.3 Phase 3: advanced

| Item | Purpose | Status |
|---|---|---|
| Delivery fees by area, date or slot | Charge more for a Sunday or a far area | Not started (needs a Shopify delivery customization) |
| Check the choice in checkout, not only in the cart | "Buy now" and express checkout cannot skip it. Needs a Shopify Function | Not started |
| Date picker inside checkout | Only Shopify Plus stores can change those checkout steps | Not started |
| Curbside pickup | A pickup variant | Not started |
| Area by distance, driver apps, Google Calendar | Delivery operations | Not started |
| Shipping rules by country, ZIP or courier | Different transit times | Not started |
| POS | Staff take the choice in a shop | Not started |
| Texts per customer language, more languages | Stores in many languages | Not started |
| Billing and plans | Charge merchants (the `stores` table has plan columns, nothing uses them) | Not started |
| Application-only access tokens | Background jobs when the refresh token is lost (backend README section 18) | Not started |

### 18.4 Known limits (all phases)

- Slot and day limits are not a reservation. Two customers can both order the last place. The second order is saved, and only the server log shows the problem.
- A customer can change the cart attributes in the browser. The backend only logs a choice that does not match the settings.
- The customer's ZIP or PIN code is not saved on the order, so it cannot be checked later.
- The widget works on the cart page only. A customer who goes straight to checkout never sees it.
- Each shop has one set of widget texts.

### 18.5 What is still to prove

Everything below was tested with type-checks, builds and tests in a simulated page or against a real database, but **not in a real Shopify store**:

1. The widget loads on a real cart page, and its files load from Shopify's CDN without a browser error.
2. `/apps/delivery/config` works through the real App Proxy (the signature check).
3. The settings pages work with the real Polaris elements and the Shopify save bar.
4. Shopify keeps the `_dd_*` cart attributes on the order, and the order webhooks arrive with `note_attributes` (protected customer data approval).
5. `shopify.app.toml` is accepted by `shopify app deploy`.

### 18.6 Next steps

1. Test on a development store (18.5) and fix what it shows.
2. Choose the next Phase 2 item. A good first one is preparation time per product.
3. Keep this section up to date after each step.