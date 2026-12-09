# MediSlot Backend Hosting Feasibility Study (₹0 / No-Card)

## 1. Current Backend Architecture (`apps/api`)

- **Entry Point:** `apps/api/src/index.ts` boots an Express HTTP server (`createApp(env)` + `app.listen(env.API_PORT)`) with graceful `SIGINT`/`SIGTERM` shutdown.
- **Core Capabilities:** Express REST API, PostgreSQL + Drizzle ORM, Firebase Admin SDK, Razorpay Test Mode + webhook verification, 8-role RBAC + tenant isolation, `/api/v1/health`, `/api/v1/health/db`, and `/api/v1/ready`.
- **Realtime:** Socket.IO / persistent WebSocket connections require a long-lived `http.Server` process; stateless serverless functions cannot host persistent Socket.IO rooms without an external pub/sub broker.

## 2. Provider Comparison (Strict ₹0, No-Card Policy)

| Provider                     | Free Tier | No-Card Eligible                               | Persistent Node.js | Status for MediSlot                                   |
| ---------------------------- | --------- | ---------------------------------------------- | ------------------ | ----------------------------------------------------- |
| **Vercel Functions (Hobby)** | Yes       | **Yes**                                        | No (Serverless)    | **RECOMMENDED** (REST API via `api/index.ts` adapter) |
| **Render Free**              | Yes       | **No** (account prompted payment verification) | Yes                | **BLOCKED**                                           |
| **Koyeb Free**               | Yes       | **No** ($29 card pre-auth hold required)       | Yes                | **REJECTED**                                          |

## 3. Feature Compatibility Matrix (Vercel Functions + Neon Free)

| MediSlot Feature              | Required | Vercel Functions    | Notes                                           |
| ----------------------------- | -------- | ------------------- | ----------------------------------------------- |
| Express REST API              | Yes      | Yes                 | Export `createApp(env).app` from `api/index.ts` |
| PostgreSQL / Neon             | Yes      | Yes                 | Use Neon pooled connection string (`-pooler`)   |
| Firebase Admin                | Yes      | Yes                 | Standard env vars (`FIREBASE_PROJECT_ID`, etc.) |
| Razorpay Test Mode & Webhooks | Yes      | Yes                 | Stateless HTTPS POST endpoints                  |
| Auth, RBAC & Tenant Isolation | Yes      | Yes                 | Enforced per-request in Express middleware      |
| Health & Readiness Endpoints  | Yes      | Yes                 | `/api/v1/health`, `/api/v1/ready`               |
| Realtime Queue / Socket.IO    | Yes      | **No** (Limitation) | Requires polling fallback or external pub/sub   |

## 4. Recommended Zero-Budget Architecture

- **Frontend:** Vercel Hobby (`apps/web`)
- **Backend:** **Vercel Functions (Hobby)** wrapping `createApp(env).app` (with queue polling fallback instead of persistent Socket.IO), **or** local Express (`apps/api`) + Neon Free for live college-demo presentations.
- **Database:** Neon Free (`medislot_staging`, pooled URL for runtime, direct URL for Drizzle migrations).
- **Financial & Security Invariants:** `tokenBookingFeePaise`-only checkout/refunds, `consultationFeePaise` excluded from patient-facing responses, and 8-role RBAC remain unchanged.

## 5. Risks & Rollback

- **Risks:** Serverless cold starts (1–3s), Neon scale-to-zero, and no persistent Socket.IO on Vercel Functions.
- **Rollback:** Keep `apps/api/src/index.ts` intact; any future persistent Node.js host can run `npm run start --workspace=@medislot/api` with zero code rewrites.
