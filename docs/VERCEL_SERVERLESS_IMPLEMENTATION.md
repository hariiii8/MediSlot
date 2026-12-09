# MediSlot Vercel Serverless & Queue Polling Implementation

## 1. Serverless Entry Point

- **File:** `apps/web/api/index.ts`
- **Behavior:** Lazily initializes `parseApiEnv(process.env)` and caches `createApp(env).app` across warm Vercel Function invocations.
- **Local Development:** `apps/api/src/index.ts` remains unchanged for local Express development.

## 2. Request Routing (`apps/web/vercel.json`)

- `/api/(.*)` -> `/api/index` (Express REST API, `/api/v1/*`, `/api/v1/health`, `/api/v1/ready`, Razorpay webhooks).
- `/(.*)` -> `/index.html` (Vite SPA fallback).

## 3. Environment Variable Names

- **Backend:** `NODE_ENV`, `API_PREFIX`, `LOG_LEVEL`, `DATABASE_URL` (Neon pooled `-pooler` URL), `CORS_ORIGIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
- **Frontend:** `VITE_API_BASE_URL`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`.

## 4. Queue Polling

- **Hook:** `apps/web/src/hooks/useQueuePolling.ts` provides a configurable 4-second polling interval (`intervalMs = 4000`) that automatically cleans up on unmount or when disabled.
- PostgreSQL remains the authoritative source of truth for queue ordering, atomic transitions, RBAC, and tenant isolation.

## 5. Known Limitations & Future Upgrade

- Serverless cold starts (1–3s) and Neon scale-to-zero may affect the first request after inactivity.
- Optional future upgrade: **Ably Free** (₹0, no credit card) for sub-second push updates.

## 6. M11.5 Pre-Deployment Audit Findings

- **Webhook Raw-Body Preservation:** Added `express.json({ limit: '1mb', verify: (req, _res, buf) => { req.rawBody = buf.toString('utf8'); } })` in `apps/api/src/app.ts` so Razorpay webhook signature verification always receives the exact raw request bytes.
- **Queue Polling Integration:** Wired `useQueuePolling(loadBoard, Boolean(hospitalId && branchId && doctorId), 4000)` in `apps/web/src/pages/QueueManagerWorkspacePage.tsx`.
- **Vercel Routing:** Verified `/api/(.*) -> /api/index` precedes `/(.*) -> /index.html` in `apps/web/vercel.json`.
