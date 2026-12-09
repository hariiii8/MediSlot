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
