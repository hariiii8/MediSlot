# MediSlot — M11.8 Final Deployment Readiness Audit

**Decision:** **A. READY FOR FREE STAGING SETUP** (₹0 / No-Card: Vercel Hobby + Neon Free)

## 1. Verified Architecture

- **Frontend:** Vercel Hobby (`apps/web`, Vite + React, `dist/`, SPA fallback `/(.*) -> /index.html`).
- **Backend:** Vercel Serverless Functions (`apps/web/api/index.ts` caching `createApp(env).app`, `/api/(.*) -> /api/index`).
- **Database:** Neon Free PostgreSQL (`medislot_staging`, Drizzle ORM, pooled `-pooler` URL for runtime, direct URL for migrations).
- **Authentication & Notifications:** Firebase Spark (Google Sign-In + FCM free; Phone OTP disabled unless Blaze billing is authorized).
- **Payments:** Razorpay Test Mode (`tokenBookingFeePaise` only; `consultationFeePaise` excluded from patient-facing flows).
- **Realtime Queue:** PostgreSQL-backed polling (`useQueuePolling` 4s visibility-aware on web; `AppState`-aware `LiveQueueScreen` on mobile).

## 2. Required Vercel Environment Variable Names (No Values)

- **Backend (`apps/web/api/index.ts`):** `NODE_ENV`, `API_PREFIX`, `LOG_LEVEL`, `DATABASE_URL`, `CORS_ORIGIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- **Frontend (`apps/web`):** `VITE_API_BASE_URL`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`

## 3. Migration & Deployment Commands

```powershell
# 1. Apply Drizzle migrations to Neon Free (use DIRECT unpooled URL)
$env:DATABASE_URL="<neon-direct-url>"
npm run db:migrate --workspace=@medislot/database

# 2. Authenticate and deploy to Vercel Hobby from apps/web
vercel login
vercel --prod
```

## 4. Security & Financial Invariant Findings

- 8-role RBAC, hospital tenant isolation, Firebase Admin token verification, Razorpay `rawBody` webhook verification, and `tokenBookingFeePaise`-only checkout/refunds all verified.
- No secrets committed; `apps/mobile/app.json` (EAS project ID) preserved untouched.
- **No paid resources were created.**

## 5. Remaining Manual Prerequisites

1. Create `medislot_staging` on `neon.tech` (Free, no card).
2. Run `vercel login` and link `apps/web` to Vercel Hobby (Free, no card).
