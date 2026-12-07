# MediSlot

**MediSlot** is a multi-hospital appointment token booking and hospital queue management platform connecting patients with hospitals, branches, departments, and doctors.

> **Current Stage:** Milestone 3 (Complete Hospital Onboarding, Verification & Management Ecosystem)

---

## Critical Business Rule: Token Booking Fee vs. Consultation Fee

MediSlot is strictly a **token booking platform**:

- **`tokenBookingFee`** (e.g., ₹30): Collected by MediSlot for reserving an appointment token. Processed by MediSlot's planned payment integration and counted in platform receipts/revenue.
- **`consultationFee`** (e.g., ₹500): The doctor's consultation charge collected separately at the hospital. **Never** combined with `tokenBookingFee`, **never** collected through MediSlot checkout, and **never** counted in MediSlot revenue.

---

## Repository Structure

```text
MediSlot/
├── apps/
│   ├── api/            # Node.js + TypeScript + Express API foundation
│   ├── web/            # React + TypeScript + Vite + Tailwind web foundation
│   ├── mobile/         # Reserved for Milestone 8 (Android & iOS)
│   └── admin/          # Reserved for Milestone 7 (Platform Super Admin Console)
├── packages/
│   ├── shared/         # Domain roles, fee separation types/schemas, API envelopes
│   ├── config/         # Base TypeScript config + Zod startup env validation
│   ├── database/       # PostgreSQL Drizzle schemas, migrations, pool & tenant helpers
│   └── design-system/  # Brand palette, Frosted Glass CSS tokens, icon guidelines
├── docs/               # Architecture, DB, Security, Business Rules, RBAC, Design, Roadmap
├── docker-compose.yml  # Local PostgreSQL 16 service for development
├── .env.example        # Documented environment variable template
├── eslint.config.mjs   # Shared ESLint v9 flat config
└── package.json        # Root npm workspace scripts
```

---

## Prerequisites

- **Node.js** `>= 20.0.0` (verified on `v26.13.1`)
- **npm** `>= 10.0.0` (verified on `11.20.0`)

---

## Getting Started (Milestone 2)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and configure `DATABASE_URL` + Firebase credentials (`VITE_FIREBASE_*` and `FIREBASE_*` / `FIREBASE_USE_ADC`):
   ```bash
   cp .env.example .env
   ```
3. Start local PostgreSQL via Docker Compose and apply migrations:
   ```bash
   docker compose up -d postgres
   npm run db:migrate
   ```
4. Run quality checks:
   ```bash
   npm run typecheck
   npm run lint
   npm run format:check
   npm run test
   npm run build
   ```
5. Run development servers:
   ```bash
   npm run dev:api   # Starts API on http://localhost:4000/api/v1 (/health, /auth/*)
   npm run dev:web   # Starts Web Frosted Glass Sign-In on http://localhost:5173
   ```

### Firebase Console Setup Guide

1. Create or select a project in the [Firebase Console](https://console.firebase.google.com/).
2. Navigate to **Authentication → Sign-in method** and enable **Phone** and **Google** providers.
3. Under **Authentication → Settings → Authorized domains**, add `localhost` (for local dev) and your production web domain(s).
4. For **Phone Authentication**, verify reCAPTCHA Enterprise / invisible reCAPTCHA works on your authorized domains; add Firebase test phone numbers for non-SMS QA if needed.
5. Register a **Web App** in Project Settings and copy the public SDK config into `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, and `VITE_FIREBASE_MESSAGING_SENDER_ID`.
6. For the backend (`apps/api`), either configure **Application Default Credentials** (`FIREBASE_USE_ADC=true` + `FIREBASE_PROJECT_ID`) in production or set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` in `.env` (never commit service-account JSON files).
7. To provision the first Platform Super Admin after signing in once via Firebase:
   ```bash
   PLATFORM_SUPER_ADMIN_BOOTSTRAP_FIREBASE_UID=<uid> npm run bootstrap:super-admin --workspace=@medislot/api
   ```

---

## Architecture & Planning Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [Preliminary Database Design](docs/DATABASE_DESIGN.md)
- [Security Architecture](docs/SECURITY.md)
- [Business Rules](docs/BUSINESS_RULES.md)
- [RBAC Matrix](docs/RBAC.md)
- [Design System & Frosted Glass Spec](docs/DESIGN_SYSTEM.md)
- [Development Roadmap](docs/ROADMAP.md)
