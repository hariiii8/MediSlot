# MediSlot — Development Roadmap (`ROADMAP.md`)

## Milestone Status Overview

| Milestone | Scope                                                                               | Status                             | Dependencies |
| :-------- | :---------------------------------------------------------------------------------- | :--------------------------------- | :----------- |
| **M0**    | Project Initialization, Repository Setup, Tooling & Architecture Planning           | **Completed**                      | None         |
| **M1**    | PostgreSQL + Drizzle ORM Setup, Multi-Tenant Core Schema & Migrations               | **Completed**                      | M0           |
| **M2**    | Authentication (Firebase Phone OTP + Google Sign-In), User Sync & RBAC Middleware   | **Completed**                      | M1           |
| **M3**    | Hospital Onboarding, Branches, Departments, Doctors & Token Slot Engine             | **Completed (Pending Acceptance)** | M1, M2       |
| **M4**    | Token Booking Flow & Razorpay Payment Integration (`tokenBookingFee` Only)          | Not Started                        | M2, M3       |
| **M5**    | Live Queue Management (Socket.IO), Doctor/Queue Workspaces & FCM Notifications      | Not Started                        | M3, M4       |
| **M6**    | Reception, Walk-In Tokens, Hospital Consultation Reconciliation & Manager Analytics | Not Started                        | M3, M4, M5   |
| **M7**    | Dedicated Platform Super Admin Console (`apps/admin`) & Audit Governance            | Not Started                        | M2, M3, M4   |
| **M8**    | Native Android & iOS Applications (`apps/mobile`) & Tablet Optimization             | Not Started                        | M3, M4, M5   |

---

## Milestone Summaries

- **M0:** Monorepo structure, TypeScript strict config, ESLint/Prettier, Vitest, `@medislot/shared`, `@medislot/config`, `@medislot/design-system`, API health foundation, Web foundation shell, environment validation, and full architecture/security/business/RBAC documentation.
- **M1:** `@medislot/database` with PostgreSQL + Drizzle ORM + Drizzle Kit SQL migrations (`users`, `patient_profiles`, `hospitals`, `hospital_branches`, `department_catalog`, `hospital_departments`, `branch_departments`, `doctor_profiles`, `doctor_branch_assignments`, `staff_memberships`, `token_fee_policies`, `audit_logs`), composite tenant FKs, tenant-scoped query helpers, Docker Compose local PostgreSQL, and `/api/v1/health/db` endpoint.
- **M2:** Firebase Authentication (Phone OTP + Google Sign-In) in `apps/web`, Firebase Admin ID-token verification + PostgreSQL user sync (`0001_real_legion.sql`: `email_verified`, `user_active_contexts`) + RBAC & tenant context middlewares + `/api/v1/auth/*` endpoints + `bootstrap:super-admin` CLI script.
- **M3 (Current):** Complete Hospital Onboarding (draft/submit/duplicate prevention), Platform Super Admin verification queue & initial `HOSPITAL_ADMIN` provisioning (`staff_invitations`), Branch & Holiday management, Department Catalog & Branch Availability, Doctor profiles & branch `consultationFeePaise` assignments, Timezone-aware Weekly Schedules with overlap prevention & leave exceptions, Staff management, `tokenBookingFeePaise` policies, and responsive Frosted Glass Super Admin / Hospital Admin / Hospital Manager UI workspaces. (Note: Appointment slot generation, patient token booking, payments, and live queues belong to M4–M5.)
- **M4:** End-to-end patient token booking with strict `tokenBookingFee` checkout via Razorpay, webhook verification, and separate hospital `consultationFee` display.
- **M5:** Real-time Socket.IO queue rooms, doctor/queue manager desks, and FCM turn alerts.
- **M6:** Receptionist check-in/walk-in flows, billing staff consultation reconciliation, and hospital manager operational dashboards.
- **M7:** Platform Super Admin governance console (`apps/admin`) and token booking fee policy management.
- **M8:** Native Android/iOS client (`apps/mobile`) reusing `@medislot/shared` and `apps/api`.
