# MediSlot Serverless & Realtime Queue Architecture (₹0 / No-Card)

## 1. Existing Architecture Findings

- **`apps/api`:** `apps/api/src/index.ts` boots `createApp(env).app` (Express) with `SIGINT`/`SIGTERM` shutdown.
- **Socket.IO Status:** `socket.io` is **not** currently wired in `apps/api` or `apps/web` (only referenced in `apps/mobile/src/screens/LiveQueueScreen.tsx`). All queue transitions (`WAITING -> CALLED -> SERVING -> COMPLETED`) are persisted atomically in PostgreSQL via `queue.service.ts`.
- **Database:** `@medislot/database` uses `pg.Pool` + Drizzle ORM.

## 2. Vercel Serverless Compatibility

- **REST API:** `createApp(env).app` can be exported directly from a thin `api/index.ts` Vercel Function adapter.
- **Firebase Admin & Neon:** Initialize once per warm container; use Neon's **pooled** connection string (`-pooler`) for `DATABASE_URL` in serverless functions and **direct** URL for Drizzle migrations.
- **Razorpay Webhooks:** Preserve raw request body (`express.raw` / `verify` hook) for HMAC-SHA256 signature verification.
- **Local Dev:** `apps/api/src/index.ts` remains untouched for local Express development.

## 3. Realtime Provider Comparison (Strict ₹0 / No-Card)

| Option                | No-Card        | Free Limits                             | Latency | Web & Expo Support       |
| --------------------- | -------------- | --------------------------------------- | ------- | ------------------------ |
| **DB-Backed Polling** | Yes (built-in) | Neon Free compute/storage               | 3–5s    | Yes (standard `fetch`)   |
| **Ably Free**         | **Yes**        | 500 MAUs/mo, 6M msgs/mo, 200 concurrent | <100ms  | Yes (official JS/RN SDK) |
| **Pusher Sandbox**    | **Yes**        | 200k msgs/day, 100 concurrent           | <100ms  | Yes                      |

## 4. Architecture Alternatives

- **A. Vercel Functions + Neon + Polling:** Zero extra accounts, ₹0, no card, 3–5s queue refresh.
- **B. Vercel Functions + Neon + Ably Free:** ₹0, no card, instant push updates; PostgreSQL remains the authoritative source of truth (Ably only broadcasts invalidation/state hints).
- **C. Persistent Node.js + Neon + Socket.IO:** Blocked on Render Free (payment verification) and Koyeb Free (\$29 card hold).

## 5. Recommended Architecture

- **Phase 1 (Immediate):** **Architecture A (Vercel Functions + Neon + DB-backed polling)** for zero-dependency ₹0 staging.
- **Phase 2 (Optional Realtime Upgrade):** **Architecture B (add Ably Free)** for sub-second queue updates without leaving the ₹0 / no-card tier.

## 6. Queue Integrity, Security & Financial Invariants

- PostgreSQL remains the sole source of truth for queue ordering, atomic token/queue transitions, and `tokenBookingFeePaise`-only payments/refunds.
- All 8-role RBAC, tenant isolation, Firebase Admin token verification, and `consultationFeePaise` exclusions remain enforced server-side.
