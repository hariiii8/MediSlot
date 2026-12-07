# MediSlot

**MediSlot** is a multi-hospital appointment token booking and hospital queue management platform connecting patients with hospitals, branches, departments, and doctors.

> **Current Stage:** Milestone 1 (PostgreSQL Database Architecture & Foundation)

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

## Getting Started (Milestone 1)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and configure `DATABASE_URL` when connecting to PostgreSQL:
   ```bash
   cp .env.example .env
   ```
3. (Optional) Start local PostgreSQL via Docker Compose and apply migrations:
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
   npm run dev:api   # Starts API on http://localhost:4000/api/v1/health (/health/db)
   npm run dev:web   # Starts Web foundation on http://localhost:5173
   ```

---

## Architecture & Planning Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Preliminary Database Design](docs/DATABASE_DESIGN.md)
- [Security Architecture](docs/SECURITY.md)
- [Business Rules](docs/BUSINESS_RULES.md)
- [RBAC Matrix](docs/RBAC.md)
- [Design System & Frosted Glass Spec](docs/DESIGN_SYSTEM.md)
- [Development Roadmap](docs/ROADMAP.md)
