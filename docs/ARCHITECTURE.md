# MediSlot — System Architecture (`ARCHITECTURE.md`)

## 1. System Overview

**MediSlot** is a multi-hospital appointment token booking and hospital queue management platform connecting patients with hospitals, branches, departments, and doctors.

The platform is engineered around two core architectural pillars:

1. **Multi-Platform Parity Without Duplicated Business Logic:** All authoritative domain rules, fee policies, token allocation, queue state transitions, and access control reside in the backend API (`apps/api`) and shared domain contracts (`packages/shared`). Web (`apps/web`), future native Android/iOS (`apps/mobile`), and future platform administration (`apps/admin`) act strictly as presentation and client-interaction shells.
2. **Strict Multi-Tenant Hospital Isolation:** Every hospital operates as an isolated tenant with multiple branches, departments, doctors, and staff members. Platform-level governance belongs exclusively to the Platform Super Admin.

---

## 2. Critical Business Rule — Token Booking Fee vs. Doctor Consultation Fee

MediSlot is a **token booking platform**, not a hospital billing gateway.

| Concept                     | Field Name        | Collected By                               | MediSlot Checkout & Revenue?                                            |
| :-------------------------- | :---------------- | :----------------------------------------- | :---------------------------------------------------------------------- |
| **Token Booking Fee**       | `tokenBookingFee` | MediSlot (Razorpay, when configured > 0)   | **Yes** — included in MediSlot checkout, receipts, and platform revenue |
| **Doctor Consultation Fee** | `consultationFee` | Hospital / Doctor directly at the hospital | **No** — informational display only; **never** collected by MediSlot    |

### Concrete Example

- `tokenBookingFee` = ₹30 (`3000` paise)
- `consultationFee` = ₹500 (`50000` paise)
- **Amount collected through MediSlot** = **₹30**
- **Amount collected separately at the hospital** = **₹500**

### Enforcement Across the Stack

- Generic fields named `fee` are **prohibited** across database tables, API payloads, and TypeScript interfaces.
- `@medislot/shared` enforces distinct Zod schemas (`tokenBookingFeeSchema` and `consultationFeeSchema`) and provides `getMediSlotCheckoutAmountInPaise()`, which reads exclusively from `tokenBookingFee`.
- Token booking fees support configurable platform fee policies (e.g., flat fee, branch/tier override, or promotional waiver) without hardcoding specific rupee amounts.

---

## 3. Recommended Technology Stack & Evaluation

| Layer                   | Selected Choice                                     | Reasoning & Alternatives Evaluated                                                                                                                                                                                                                                                               |
| :---------------------- | :-------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Monorepo**            | npm Workspaces                                      | Zero extra orchestration overhead; native to Node.js/npm v10+; clean sharing of `@medislot/shared`, `@medislot/config`, and `@medislot/design-system`.                                                                                                                                           |
| **Language**            | TypeScript (Strict Mode)                            | End-to-end type safety across backend, web, and future React Native mobile apps.                                                                                                                                                                                                                 |
| **Web Frontend**        | React 19 + Vite + React Router v7 + Tailwind CSS v4 | Fast HMR, lightweight bundle, explicit client-side routing, and CSS-first custom properties tailored for our Frosted Glass design system. Next.js SSR is unnecessary because authenticated hospital/patient portals are interactive SPAs backed by a standalone API consumed by mobile apps too. |
| **Backend API**         | Node.js + Express.js + Zod                          | Mature, minimal, explicit middleware pipeline (`helmet`, `cors`, request context, centralized error handler) with strong Zod request/env validation.                                                                                                                                             |
| **Database (M1)**       | PostgreSQL + Drizzle ORM                            | Relational integrity for multi-tenant hospitals, branches, and composite tenant foreign keys; Drizzle offers lightweight SQL-first migrations without heavy ORM binary engines. Implemented in `@medislot/database` (M1).                                                                        |
| **Auth (M2)**           | Firebase Auth + Firebase Admin SDK                  | Native Phone OTP and Google Sign-In across web/Android/iOS, verified server-side via Firebase Admin ID token verification, paired with PostgreSQL `users` sync and RBAC guards (`apps/api`).                                                                                                     |
| **Real-Time (M5+)**     | Socket.IO                                           | Room-scoped live queue broadcasts per branch/department/doctor with fallback transport support on hospital networks.                                                                                                                                                                             |
| **Payments (M4+)**      | Razorpay                                            | Industry-standard INR payment gateway for **Token Booking Fees only** (`tokenBookingFee`), verified via server-side HMAC webhook signatures.                                                                                                                                                     |
| **Notifications (M5+)** | Firebase Cloud Messaging (FCM)                      | Cross-platform push notifications (web, Android, iOS) for queue turn alerts and booking confirmations.                                                                                                                                                                                           |
| **Testing & Quality**   | Vitest + ESLint v9 + Prettier + Pino                | Fast unified test runner across Node and Vite workspaces, flat ESLint rules, and structured JSON logging with secret redaction.                                                                                                                                                                  |

---

## 4. Monorepo & Frontend/Backend Boundaries

```text
MediSlot/
├── apps/
│   ├── api/            # Express REST API + Socket.IO server (source of truth)
│   ├── web/            # React + Vite web client (Windows & macOS browsers)
│   ├── mobile/         # Reserved (M8): Native Android & iOS clients
│   └── admin/          # Reserved (M7): Platform Super Admin web console
├── packages/
│   ├── shared/         # Domain types, roles, fee separation contracts, API envelopes
│   ├── config/         # Strict tsconfig base + Zod env startup validators
│   ├── database/       # PostgreSQL Drizzle schemas, SQL migrations, pool & tenant helpers
│   └── design-system/  # Brand tokens, Frosted Glass CSS surfaces, icon specs
└── docs/               # Architecture, DB, Security, Business Rules, RBAC, Roadmap
```

### Boundary Rules

1. **Clients never enforce security alone:** UI hiding of buttons/routes is cosmetic only. `apps/api` verifies Firebase tokens, RBAC roles, and `hospital_id` ownership on every request.
2. **Clients never compute authoritative fees:** Clients display server-returned `tokenBookingFee` and `consultationFee` breakdowns; checkout orders are created exclusively on `apps/api`.
3. **No backend secrets in frontend:** Only `VITE_*` public configuration may enter `apps/web`.

---

## 5. API & Integration Strategy

- **Versioned REST API:** All endpoints mount under `/api/v1` (configurable via `API_PREFIX`) with a standardized envelope (`ApiSuccessResponse<T>` / `ApiErrorResponse`) containing `requestId`, `timestamp`, and `apiVersion`.
- **Validation & Error Handling:** All request inputs pass through Zod schemas; unexpected or domain errors funnel through a single centralized error middleware (`AppError`).
- **Real-Time Queue Integration (M5):** Socket.IO rooms follow `hospital:{hospitalId}:branch:{branchId}:queue:{queueId}` and authenticate during the socket handshake.
- **Multi-Platform Strategy:** Because `apps/api` exposes platform-agnostic REST + WebSocket contracts and `@medislot/shared` contains pure TypeScript schemas/types, future Android, iOS, and Tablet apps (`apps/mobile`) reuse the exact same API and validation contracts without duplicating server logic.
- **Auth & Context API (M2):** `GET /api/v1/auth/status` (public readiness check), `GET /api/v1/auth/me` (verified MediSlot identity, roles, and active hospital context), `POST /api/v1/auth/context` (server-validated hospital/branch context selection), and `POST /api/v1/auth/context/clear`.
- **Hospital Onboarding, Governance & Management API (M3):** See [API.md](API.md) for `/api/v1/onboarding/*`, `/api/v1/invitations/accept`, `/api/v1/admin/*`, and `/api/v1/hospitals/:hospitalId/*`.
