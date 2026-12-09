# MediSlot Production Deployment Guide

## Architecture

- **Frontend:** Vercel (`apps/web`, Vite + React, SPA fallback via `apps/web/vercel.json`)
- **Backend:** Render Web Service (`apps/api`, Express + TypeScript, `render.yaml`)
- **Database:** Render PostgreSQL (PostgreSQL 16, Drizzle ORM)
- **Authentication:** Firebase Authentication (Phone OTP + Google Sign-In) + Firebase Admin SDK
- **Payments:** Razorpay (token booking fee only; consultation fees excluded from checkout)
- **Notifications:** Firebase Cloud Messaging (FCM)
- **Mobile:** Expo React Native (`apps/mobile`)

## Deployment Sequence

1. Verify GitHub `main` commit and CI status.
2. Deploy backend (`medislot-api`) on Render.
3. Run approved Drizzle migrations (`npm run db:migrate --workspace=@medislot/database`) against target DB.
4. Verify `/api/v1/ready` and `/api/v1/health` return `200`.
5. Deploy frontend (`apps/web`) on Vercel with `VITE_API_BASE_URL` pointing to Render.
6. Verify SPA routes (`/`, `/patient`, `/doctor`, `/receptionist`, `/queue-manager`, `/billing`, `/hospital`, `/hospital-manager`, `/admin`).
7. Verify Firebase auth, token booking, Razorpay test mode, and queue workflows.

## Staging Deployment Record (M10)

- **Date:** 2026-12-09
- **Baseline Commit:** `3073c2b07ed52276084a0f13cc11b999f5315cae`
- **Services:** `medislot-api` (Render Web Service), `medislot-db` (Render PostgreSQL), `apps/web` (Vercel)
- **Status:** `BLOCKED` on external Vercel/Render CLI authentication (not installed/authenticated in local environment).
- **Environment Separation:** Local dev (`127.0.0.1:5434`, `medislot_dev`) isolated from staging/production Render PostgreSQL; Razorpay remains in Test Mode.
- **Migration Status:** All Drizzle migrations (`0000`–`0003`+) verified locally via `npm run db:migrate --workspace=@medislot/database` and `npm run db:check --workspace=@medislot/database`.
- **Rollback Procedure:** Roll back Render/Vercel deployment to previous release tag; restore PostgreSQL from pre-migration snapshot if schema changes were applied.
