# MediSlot — Database Design & Schema Architecture (`DATABASE_DESIGN.md`)

> **Milestone 3 Status:** Added incremental migration [0002_overrated_franklin_richards.sql](file:///c:/Users/Admin/OneDrive/Desktop/MediSlot/packages/database/drizzle/0002_overrated_franklin_richards.sql) (`18` total public tables): hospital onboarding application fields + normalized registration uniqueness (`hospitals_registration_number_norm_uq`), `hospital_verification_events`, `staff_invitations`, `branch_holidays`, doctor profile contact/fullName fields, `doctor_schedules`, and `doctor_schedule_exceptions`. Applied and verified against live PostgreSQL (`drizzle.__drizzle_migrations` rows 1–3).

---

## 1. Implemented Database Principles

1. **Engine & ORM:** PostgreSQL 16 with Drizzle ORM (`drizzle-orm/node-postgres`), `pg.Pool` connection pooling, and Drizzle Kit SQL migrations (`packages/database/drizzle/`).
2. **Multi-Hospital Tenancy & Composite FK Enforcement:** Tenant-owned tables carry explicit `hospital_id` foreign keys. `hospital_branches` and `hospital_departments` define composite unique keys `(id, hospital_id)` so child tables (`branch_departments`, `doctor_branch_assignments`, `staff_memberships`, `token_fee_policies`) enforce composite foreign keys `(branch_id, hospital_id)` and `(hospital_department_id, hospital_id)`. PostgreSQL therefore blocks cross-hospital linking at the constraint layer.
3. **Explicit Fee Separation (`TOKEN BOOKING FEE ≠ DOCTOR CONSULTATION FEE`):**
   - `token_fee_policies.token_booking_fee_paise`: MediSlot platform token reservation fee (integer paise).
   - `doctor_branch_assignments.consultation_fee_paise`: Doctor/hospital consultation fee collected separately at the hospital (integer paise).
   - No generic `fee` column exists anywhere in the schema.
   - All financial amounts use `integer` minor units (paise for `INR`) with non-negative `CHECK` constraints (`>= 0`) — never floating-point types.
4. **Non-Destructive Lifecycle:** All foreign keys use `ON DELETE restrict` (except optional catalog links using `set null`). Entities favor explicit status enums over destructive cascades.
5. **Immutable Audit Trail:** `audit_logs` is append-oriented (no `updated_at` column and no update/delete helpers).

---

## 2. Implemented Tables (`12` Tables)

| Table                       | Scope                  | Key Columns & Constraints                                                                                                                                                                                                                                                                         |
| :-------------------------- | :--------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `users`                     | Platform               | `id`, `firebase_uid`, `email` (normalized lowercase), `phone_number`, `display_name`, `avatar_url`, `is_platform_super_admin`, `account_status`; partial unique indexes on non-null `firebase_uid`, `email`, `phone_number`                                                                       |
| `patient_profiles`          | Patient (`user_id`)    | `id`, `user_id` -> `users`, `full_name`, `relationship_to_user` (`SELF` or dependent), `is_primary_profile`, `date_of_birth`, `gender`, `address` (jsonb), `emergency_contact` (jsonb); partial unique index for one primary profile per user                                                     |
| `hospitals`                 | Platform / Tenant Root | `id`, `name`, `slug` (unique lowercase), `registration_number` (unique), contact/address fields, `verification_status` (`PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED`), `operational_status` (`ACTIVE`, `INACTIVE`, `MAINTENANCE`, `CLOSED`), `verified_by_user_id`, `verified_at`               |
| `hospital_branches`         | Tenant (`hospital_id`) | `id`, `hospital_id` -> `hospitals`, `name`, `branch_code`, address/phone, `timezone`, `operating_config` (jsonb), `is_active`; unique `(hospital_id, branch_code)` & `(id, hospital_id)`                                                                                                          |
| `department_catalog`        | Platform Catalog       | `id`, `code` (unique), `name`, `description`, `default_specialties` (jsonb), `is_active`                                                                                                                                                                                                          |
| `hospital_departments`      | Tenant (`hospital_id`) | `id`, `hospital_id` -> `hospitals`, `catalog_department_id` (nullable), `code`, `name`, `description`, `specialties` (jsonb), `status`; unique `(hospital_id, code)` & `(id, hospital_id)`                                                                                                        |
| `branch_departments`        | Tenant (`hospital_id`) | `id`, `hospital_id`, `branch_id`, `hospital_department_id`, `is_available`; composite FKs to `hospital_branches(id, hospital_id)` and `hospital_departments(id, hospital_id)`; unique `(branch_id, hospital_department_id)`                                                                       |
| `doctor_profiles`           | Global Doctor Identity | `id`, `user_id` (unique FK -> `users`), `registration_number` (unique), `qualifications` (jsonb), `specialties` (jsonb), `biography`, `experience_years` (`>= 0`), `profile_image_url`, `professional_status`                                                                                     |
| `doctor_branch_assignments` | Tenant (`hospital_id`) | `id`, `hospital_id`, `branch_id`, `hospital_department_id`, `doctor_id` -> `doctor_profiles`, `consultation_fee_paise` (`>= 0`), `consultation_fee_currency` (`INR`), `is_active`; composite FKs to branch & department; partial unique active assignment                                         |
| `staff_memberships`         | Tenant (`hospital_id`) | `id`, `user_id`, `hospital_id`, `branch_id` (nullable), `role` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`, `RECEPTIONIST`, `QUEUE_MANAGER`, `BILLING_STAFF`), `membership_status`, `granted_by_user_id`; composite FK `(branch_id, hospital_id)`; partial unique active membership indexes             |
| `token_fee_policies`        | Platform / Tenant      | `id`, `hospital_id` (nullable for platform fallback), `branch_id`, `hospital_department_id`, `doctor_id`, `policy_name`, `token_booking_fee_paise` (`>= 0`), `currency`, `effective_from`, `effective_until`, `is_active`, `created_by_user_id`; composite FKs & scope/window `CHECK` constraints |
| `audit_logs`                | Platform & Tenant      | `id`, `actor_user_id`, `hospital_id`, `action`, `resource_type`, `resource_id`, `metadata` (jsonb, credential keys redacted), `request_id`, `created_at`                                                                                                                                          |

---

## 3. Entity Relationship Summary

```text
users (1) ──────────< (N) patient_profiles
  │ (1:1 optional)
  ├─────────────────> (1) doctor_profiles (1) ──< (N) doctor_branch_assignments
  │                                                      │
  └─────────────────< (N) staff_memberships (N) >───────┼── (1) hospitals
                                                         │        │
                                                         │        ├──< (N) hospital_branches
                                                         │        ├──< (N) hospital_departments
                                                         │        ├──< (N) branch_departments
                                                         │        ├──< (N) token_fee_policies
                                                         │        └──< (N) audit_logs
```

---

## 4. Migration Strategy & Commands

- Migrations are generated via Drizzle Kit (`packages/database/drizzle.config.ts`) into `packages/database/drizzle/`.
- **Never** use `drizzle-kit push` against shared or production databases; always generate explicit versioned SQL migrations and apply with `migrate`.
- Commands:
  - Start local PostgreSQL: `docker compose up -d postgres`
  - Generate migrations: `npm run db:generate`
  - Apply migrations: `npm run db:migrate`
  - Verify schema snapshot consistency: `npm run db:check --workspace=@medislot/database`

---

## 5. Planned Next Schema Additions (M3+)

Appointment token reservations (`appointment_tokens`), Razorpay token booking fee payments (`token_fee_payments`), and real-time queue events (`queue_state_events`) are intentionally deferred to Milestones 3–5.
