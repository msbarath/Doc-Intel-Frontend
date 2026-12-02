# Doc-Intel Frontend

The React 18 + TypeScript single-page application for the **Intelligent Document Intelligence & Research Assistant** platform. Upload documents, run cited Q&A, compare clauses, explore knowledge graphs, and synthesize research gaps — all from a fast, accessible UI.

> **Backend repo:** The FastAPI backend lives separately and is deployed on [Render](https://render.com). This repo is the frontend only, deployed on [Vercel](https://vercel.com).

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Pages & Features](#pages--features)
- [Architecture & Key Decisions](#architecture--key-decisions)
- [Environment Variables](#environment-variables)
- [Local Development](#local-development)
- [Building for Production](#building-for-production)
- [Testing](#testing)
- [Linting & Formatting](#linting--formatting)
- [Deployment (Vercel)](#deployment-vercel)
- [API Integration](#api-integration)
- [Authentication Flow](#authentication-flow)
- [State Management](#state-management)
- [Component Structure](#component-structure)
- [Styling](#styling)

---

## Tech Stack

| Category | Library / Tool | Version |
|---|---|---|
| UI Framework | React | 18.x |
| Language | TypeScript | 5.x |
| Build Tool | Vite | 5.x |
| Styling | Tailwind CSS | 3.x |
| Server State | TanStack React Query | 5.x |
| Client State | Zustand | 4.x |
| HTTP Client | Axios | 1.x |
| Routing | React Router DOM | 7.x |
| Graph Visualization | vis-network | 9.x |
| Testing | Vitest + Testing Library | 1.x / 16.x |
| Linting | ESLint + TypeScript ESLint | 8.x / 7.x |
| Formatting | Prettier + prettier-plugin-tailwindcss | 3.x |

---

## Project Structure

```
frontend/
├── public/                     # Static assets served as-is
├── scripts/
│   └── npm-audit-check.mjs     # CI audit allowlist checker
├── src/
│   ├── api/                    # All backend API calls (one file per domain)
│   │   ├── client.ts           # Axios instance, interceptors, token refresh
│   │   ├── auth.ts             # Login, register, logout, refresh, me
│   │   ├── documents.ts        # Upload, list, get, delete, export, process
│   │   ├── query.ts            # Ask questions, poll job status
│   │   ├── compare.ts          # Table comparison, clause diff
│   │   ├── synthesis.ts        # Research gap synthesis
│   │   ├── graph.ts            # Entity extraction, graph neighborhood
│   │   ├── activity.ts         # Audit log / activity feed
│   │   ├── preferences.ts      # User preferences
│   │   └── types.ts            # Shared API response types
│   ├── components/
│   │   ├── citations/
│   │   │   ├── AnswerBlock.tsx  # Renders LLM answer with inline citations
│   │   │   └── CitationList.tsx # Expandable citation source list
│   │   ├── graph/
│   │   │   └── GraphVisualization.tsx  # vis-network knowledge graph canvas
│   │   ├── layout/
│   │   │   └── AppShell.tsx    # Sidebar nav + outlet wrapper
│   │   ├── primitives/
│   │   │   ├── Badge.tsx       # Status / label badge
│   │   │   ├── Button.tsx      # Accessible button with variants
│   │   │   └── Card.tsx        # Surface card container
│   │   ├── ui/
│   │   │   ├── Collapsible.tsx # Animated expand/collapse section
│   │   │   ├── ConfirmDialog.tsx # Modal confirmation dialog
│   │   │   ├── EmptyState.tsx  # Zero-data placeholder
│   │   │   ├── Field.tsx       # Form field with label + error
│   │   │   ├── LabeledSelect.tsx # Accessible select input
│   │   │   ├── Page.tsx        # Page layout wrapper
│   │   │   ├── PageHeader.tsx  # Page title + action slot
│   │   │   ├── Skeleton.tsx    # Loading skeleton placeholder
│   │   │   ├── Spinner.tsx     # Inline loading spinner
│   │   │   ├── Tabs.tsx        # Accessible tab group
│   │   │   └── Toast.tsx       # Transient notification toast
│   │   ├── ErrorBoundary.tsx   # React error boundary with fallback UI
│   │   ├── icons.tsx           # Centralised SVG icon exports
│   │   ├── ProtectedRoute.tsx  # Auth guard — redirects to /login if unauth
│   │   ├── StatusMessage.tsx   # Inline success / error / info message
│   │   └── ThemeToggle.tsx     # Light / dark mode toggle button
│   ├── pages/
│   │   ├── DashboardPage.tsx   # Overview: recent docs, quick stats
│   │   ├── DocumentsPage.tsx   # Document library with upload
│   │   ├── DocumentDetailsPage.tsx  # Single doc: chunks, status, export
│   │   ├── QueryPage.tsx       # Cited Q&A interface
│   │   ├── ComparePage.tsx     # Cross-document comparison & diff
│   │   ├── GraphPage.tsx       # Knowledge graph explorer
│   │   ├── SynthesisPage.tsx   # Research gap synthesis
│   │   ├── ActivityPage.tsx    # Audit log / activity history
│   │   ├── SettingsPage.tsx    # Account settings, password change
│   │   ├── LoginPage.tsx       # Login + forgot password
│   │   └── ResetPasswordPage.tsx  # Password reset via email token
│   ├── store/
│   │   ├── auth.ts             # Zustand auth store (user, accessToken, hydrate)
│   │   ├── history.ts          # Query history store
│   │   ├── theme.ts            # Light/dark theme store (persisted)
│   │   └── ui.ts               # Global UI state (toasts, modals)
│   ├── styles/
│   │   ├── globals.css         # Tailwind base + global resets
│   │   └── tokens.css          # CSS custom properties (design tokens)
│   ├── App.tsx                 # Root router + QueryClientProvider
│   ├── main.tsx                # React DOM entry point
│   └── vite-env.d.ts           # Vite env type declarations
├── tests/
│   └── tailwind-theme.test.js  # Tailwind config regression test
├── .env.example                # Environment variable template
├── .eslintrc.cjs               # ESLint config
├── .gitignore                  # Ignores node_modules, dist, .env, build info
├── .prettierrc.json            # Prettier config
├── audit-allowlist.json        # npm audit CVE allowlist
├── index.html                  # Vite HTML entry
├── package.json
├── package-lock.json
├── postcss.config.js
├── tailwind.config.js
├── tsconfig.json
├── tsconfig.node.json
└── vite.config.ts
```

---

## Pages & Features

### Dashboard (`/`)
Overview of the workspace — recently uploaded documents, processing status summary, and quick-action shortcuts to upload, query, or compare.

### Documents (`/documents`)
Full document library with:
- Drag-and-drop or click-to-upload (PDF, DOCX, TXT, scanned images)
- Real-time processing status polling (pending → processing → ready / failed)
- Per-document actions: view details, re-process, export, delete

### Document Details (`/documents/:id`)
Deep-dive into a single document:
- Extracted text chunks with page references
- Processing status timeline
- Export as JSON or plain text

### Query (`/query`)
Cited Q&A powered by RAG:
- Ask natural-language questions across one or all documents
- Answers rendered with inline citation markers
- Expandable source list showing exact chunk + page reference
- Async job polling with live status updates

### Compare (`/compare`)
Cross-document analysis:
- Side-by-side table comparison of key fields across multiple documents
- Clause-level diff highlighting additions, deletions, and changes

### Graph (`/graph`)
Interactive knowledge graph explorer:
- Entity extraction from documents (people, organisations, concepts, locations)
- vis-network canvas with zoom, pan, and click-to-expand neighbourhood
- Filter by entity type

### Synthesis (`/synthesis`)
Research gap analysis:
- Select a set of documents and a research question
- LLM synthesises what is covered, what is missing, and suggested next steps

### Activity (`/activity`)
Audit log of all user actions — uploads, queries, deletes — with timestamps and document references.

### Settings (`/settings`)
Account management: display name, email, password change, active session list.

### Login & Password Reset (`/login`, `/reset-password`)
Email + password login with forgot-password flow. Tokens are never stored in `localStorage` — see [Authentication Flow](#authentication-flow).

---

## Architecture & Key Decisions

### No localStorage for tokens
Access tokens live **in memory only** (Zustand store). The refresh JWT lives exclusively in an `httpOnly SameSite` cookie set by the backend. On page reload, the app calls `POST /auth/refresh` with the cookie to silently restore the session. XSS can steal at most a short-lived (15-minute) access token from memory — never the refresh token.

### Singleflight token refresh
`client.ts` uses a shared `refreshInFlight` promise so concurrent 401 responses (e.g. two parallel API calls on load) collapse onto a single refresh request instead of racing cookie rotation against each other.

### React Query for server state
All API data is managed by TanStack React Query. No manual loading/error booleans in component state. Stale time is set to 15 seconds; window-focus refetch is disabled to avoid unnecessary requests.

### Zustand for client state
Three lightweight stores: `auth` (session), `theme` (persisted dark/light preference), `ui` (toasts, modal open state). No Redux boilerplate.

### Path alias `@/`
All imports use `@/` as an alias for `src/`. Configured in both `vite.config.ts` and `tsconfig.json`. Works correctly on Windows paths with spaces via `fileURLToPath`.

### Presigned S3 uploads
Large file uploads go directly to S3/MinIO via a presigned PUT URL. The `putToPresignedUrl` helper in `client.ts` uses a bare `axios` instance with no auth headers or cookies — sending credentials to object storage would break S3 signature validation and leak tokens cross-origin.

---

## Environment Variables

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | Yes | Base URL for the backend API. Use `/api/v1` for local dev (proxied by Vite). Use `https://<your-render-api>.onrender.com/api/v1` for production. |

**Local development** (`.env`):
```env
VITE_API_URL=/api/v1
```

**Production** (set in Vercel dashboard, not committed):
```env
VITE_API_URL=https://<your-render-api>.onrender.com/api/v1
```

> Never commit a `.env` file with real values. The `.gitignore` already excludes it.

---

## Local Development

### Prerequisites

- Node.js >= 20 (check with `node -v`)
- npm >= 10 (bundled with Node 20)
- The backend API running locally at `http://127.0.0.1:8000` (or update `VITE_API_URL`)

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Copy env template
cp .env.example .env
# VITE_API_URL=/api/v1 is already set — no changes needed for local dev

# 3. Start the dev server
npm run dev
```

The app starts at **http://localhost:5173**. All `/api` requests are proxied to `http://127.0.0.1:8000` by Vite, so no CORS configuration is needed during development.

### Available Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start Vite dev server with HMR at port 5173 |
| `npm run build` | Type-check then build optimised production bundle to `dist/` |
| `npm run preview` | Serve the production build locally for smoke-testing |
| `npm run lint` | Run ESLint across all source files |
| `npm run typecheck` | Run `tsc --noEmit` (both app and node configs) |
| `npm test` | Run all Vitest tests once (non-watch) |
| `npm run format` | Auto-format `src/` with Prettier |
| `npm run audit:check` | Run `npm audit` filtered by the CVE allowlist |

---

## Building for Production

```bash
npm run build
```

This runs `tsc -b` (full type-check) followed by `vite build`. Output goes to `dist/`. The build will **fail on type errors** — fix them before deploying.

To preview the production build locally:

```bash
npm run preview
# Serves dist/ at http://localhost:4173
```

---

## Testing

Tests use **Vitest** with **jsdom** and **Testing Library**.

```bash
# Run all tests once
npm test

# Run in watch mode (during development)
npx vitest

# Run a specific test file
npx vitest src/api/auth.test.ts
```

Test files live alongside the source files they test (e.g. `auth.ts` → `auth.test.ts`). Page-level smoke tests are in `src/pages/PageSmoke.test.tsx`.

---

## Linting & Formatting

```bash
# Lint (reports errors, does not auto-fix)
npm run lint

# Type-check only (no emit)
npm run typecheck

# Format src/ with Prettier (auto-fixes)
npm run format
```

ESLint is configured with:
- `@typescript-eslint` for TypeScript-aware rules
- `eslint-plugin-react-hooks` for hooks rules
- `eslint-plugin-react-refresh` for HMR safety

Prettier uses `prettier-plugin-tailwindcss` to automatically sort Tailwind class names.

---

## Deployment (Vercel)

This repo is configured for zero-config deployment on Vercel.

### One-time setup

1. Go to [vercel.com/new](https://vercel.com/new) and import this repository
2. Vercel auto-detects Vite — no framework override needed
3. Add the environment variable in the Vercel dashboard:

   | Key | Value |
   |---|---|
   | `VITE_API_URL` | `https://<your-render-api>.onrender.com/api/v1` |

4. Deploy — Vercel runs `npm ci && npm run build` and serves `dist/`

### SPA routing

Vercel is configured (via `vercel.json` in the root or Vite's output) to rewrite all routes to `index.html` so React Router deep links (`/documents/:id`, `/graph`, etc.) work correctly on hard refresh.

### Automatic deploys

Every push to `main` triggers a production deployment. Pull requests get preview deployments automatically.

### After deploying

Update the backend's `CORS__ALLOWED_ORIGINS` environment variable on Render to include your Vercel URL:

```
CORS__ALLOWED_ORIGINS=["https://<your-app>.vercel.app"]
```

If you add a custom domain on Vercel, add that too.

---

## API Integration

All API calls are in `src/api/`. Each file maps to a backend domain:

| File | Backend routes |
|---|---|
| `auth.ts` | `POST /auth/login`, `/register`, `/logout`, `/refresh`, `GET /auth/me`, `/sessions`, `POST /auth/forgot-password`, `/reset-password` |
| `documents.ts` | `POST /documents`, `/presign`, `/complete`, `GET /documents`, `GET /documents/:id`, `/status`, `/chunks`, `/export`, `POST /documents/:id/process`, `DELETE /documents/:id` |
| `query.ts` | `POST /query/ask`, `GET /query/status` |
| `compare.ts` | `POST /compare/table`, `/compare/diff` |
| `synthesis.ts` | `POST /synthesis/research-gaps` |
| `graph.ts` | `POST /graph/extract`, `GET /graph/entities`, `GET /graph/entities/:id/neighborhood` |
| `activity.ts` | `GET /activity` |
| `preferences.ts` | `GET/PUT /preferences` |

The base URL is controlled by `VITE_API_URL`. In local dev it is `/api/v1` (proxied by Vite). In production it is the full Render URL.

---

## Authentication Flow

```
Page load
  └─► App mounts → useAuthStore.hydrate()
        └─► POST /auth/refresh (httpOnly cookie sent automatically)
              ├─ 200 OK → store access token in memory, fetch GET /auth/me
              └─ 401    → hasHydrated = true, user stays null → redirect to /login

Login
  └─► POST /auth/login → { access_token }
        └─► Store access token in memory
            Backend sets httpOnly refresh cookie

API call returns 401
  └─► Interceptor in client.ts
        └─► POST /auth/refresh (singleflight — concurrent 401s share one request)
              ├─ 200 OK → update access token, retry original request
              └─ 401/403 → clearAuth() → user redirected to /login

Logout
  └─► POST /auth/logout → backend clears cookie
        └─► clearAuth() → memory cleared → redirect to /login
```

**Security properties:**
- Refresh token is never accessible to JavaScript (httpOnly cookie)
- Access token lives only in memory — lost on tab close / reload
- Concurrent refresh requests collapse onto one (no rotation race)
- Transient network failures on refresh do not log the user out

---

## State Management

### `store/auth.ts`
Manages the authenticated session. Key fields:

| Field | Type | Description |
|---|---|---|
| `user` | `AuthUser \| null` | Logged-in user profile |
| `accessToken` | `string \| null` | Short-lived JWT (memory only) |
| `isAuthenticated` | `boolean` | True when user + token are both set |
| `hasHydrated` | `boolean` | True after the boot refresh attempt completes |

`hydrate()` is called once on app mount. `ProtectedRoute` waits for `hasHydrated` before deciding to render or redirect, preventing a flash-to-login on reload.

### `store/theme.ts`
Persists the user's light/dark preference to `localStorage`. Applies a `dark` class to `<html>` for Tailwind's dark mode.

### `store/history.ts`
Keeps the last N query results in memory for the Query page history panel.

### `store/ui.ts`
Global toast queue and modal open/close state.

---

## Component Structure

Components are split into four layers:

| Layer | Path | Purpose |
|---|---|---|
| Primitives | `components/primitives/` | Lowest-level atoms: Button, Badge, Card. No business logic. |
| UI | `components/ui/` | Composed UI patterns: Field, Tabs, Toast, Skeleton, Dialog. |
| Domain | `components/citations/`, `components/graph/` | Feature-specific components tied to a backend domain. |
| Layout | `components/layout/` | AppShell with sidebar navigation and `<Outlet>`. |

Cross-cutting components (`ErrorBoundary`, `ProtectedRoute`, `ThemeToggle`, `StatusMessage`, `icons`) live directly in `components/`.

---

## Styling

Tailwind CSS 3 with a custom design token layer in `src/styles/tokens.css`. Key conventions:

- **Dark mode** via `class` strategy — `dark:` variants activated by the `dark` class on `<html>`
- **Colour palette** uses Tailwind's `neutral` + `indigo` scales
- **Spacing and typography** follow Tailwind defaults; no custom scale overrides
- **Animations** use Tailwind's built-in `transition`, `duration`, and `ease` utilities
- **Class sorting** enforced by `prettier-plugin-tailwindcss` on every format run
