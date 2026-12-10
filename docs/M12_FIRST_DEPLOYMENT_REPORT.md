# MediSlot — M12 First Free Cloud Deployment Report

**Decision:** **A. SUCCESSFULLY DEPLOYED** (₹0 / No-Card: Vercel Hobby + Neon Free)

## 1. Live Deployment & Endpoints
- **Production URL:** `https://medislot-pied-sigma.vercel.app`
- **Vercel Project:** `harimuhilans8-9610s-projects/medislot` (Hobby)
- **Database:** Neon Free PostgreSQL (`medislot_staging`)
- **Health Check (`GET /api/v1/health`):** `200 OK` (`status: "ok"`, `database.status: "up"`)
- **Readiness Check (`GET /api/v1/ready`):** `200 OK` (`ready: true`, `database.status: "up"`)

## 2. Configured Environment Variable Names (No Values)
- `DATABASE_URL` (Neon pooled `-pooler` URL), `NODE_ENV`, `API_PREFIX`, `LOG_LEVEL`, `CORS_ORIGIN`
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`

## 3. Notes
- Deployed from monorepo root with `vercel.json` and `api/index.ts` (dynamic ESM `import()`).
- Vercel Deployment Protection (`vercel_authentication`) is enabled on the project.
- No paid resources were created; local PostgreSQL (`5434`) and DentalVis (`5432`) remain untouched.
