# MediSlot — Security Architecture (`SECURITY.md`)

## 1. Authentication Strategy (Implemented — Milestone 2)

- **Identity Provider:** Firebase Authentication supporting **Phone OTP** (Indian E.164 `+91` numbers with Firebase reCAPTCHA protection) and **Google Sign-In** across web and future mobile clients.
- **No Browser Token Storage:** `apps/web` relies exclusively on Firebase SDK-managed persistence and calls `user.getIdToken()` in memory; application code never writes Firebase ID tokens or refresh tokens to `localStorage`, `sessionStorage`, or IndexedDB.
- **Server-Side Token Verification (`apps/api/src/auth/token-verifier.ts`):** Clients attach `Authorization: Bearer <idToken>`. `apps/api` verifies signature, issuer, audience, expiry, and revocation (`FIREBASE_CHECK_REVOKED=true`) via Firebase Admin SDK (`verifyIdToken`), supporting Application Default Credentials (`FIREBASE_USE_ADC`), environment service-account credentials, or `FIREBASE_AUTH_EMULATOR_HOST`.
- **Zero Trust in Client Claims:** The backend resolves internal user identity, `staff_memberships`, `doctor_profiles`, `patient_profiles`, and `is_platform_super_admin` strictly from PostgreSQL after verifying the Firebase `uid`. Client-supplied `userId`, `role`, `hospitalId`, or super-admin flags/headers are ignored.

---

## 2. User Synchronization & Account Linking Policy

- **Idempotent Sync (`apps/api/src/auth/drizzle-auth-repository.ts`):** Runs inside a PostgreSQL transaction:
  - Matches existing `users.firebase_uid` first and reuses the MediSlot account without duplicating rows.
  - Pre-provisioned accounts (`firebase_uid IS NULL`) may link atomically **only** on Firebase-verified `phone_number` or `email` where `email_verified === true`.
  - Unverified emails (`email_verified === false`) never auto-link or overwrite existing accounts.
  - Conflicting verified identifiers across distinct Firebase UIDs return `409 ACCOUNT_LINKING_CONFLICT` instead of merging accounts automatically.
- **Account Status Enforcement:** Non-`ACTIVE` accounts (`SUSPENDED`, `INACTIVE`, `PENDING_VERIFICATION`) are rejected with `403 ACCOUNT_DISABLED`.

---

## 3. Authorization, Super Admin & Role Escalation Prevention

- **Backend-Enforced RBAC (`apps/api/src/middleware/auth.ts`):** Reusable guards (`requireAuthentication`, `requirePlatformSuperAdmin`, `requireHospitalMembership`, `requireHospitalRole`, `requireDoctorAccess`, `requirePatientAccess`) enforce identity and database-backed permissions on every protected route.
- **No Self-Elevation:** No HTTP endpoint accepts arbitrary role grants or self-promotion. Initial `PLATFORM_SUPER_ADMIN` provisioning uses the server-side CLI script (`apps/api/src/scripts/bootstrap-super-admin.ts`) gated by `PLATFORM_SUPER_ADMIN_BOOTSTRAP_FIREBASE_UID` and emits an immutable `audit_logs` entry (`PLATFORM_SUPER_ADMIN_PROVISIONED`).
- **Verification & Operational Gate (M3):** Only `PLATFORM_SUPER_ADMIN` can approve, reject, suspend, or reactivate hospitals (`hospital_verification_events`). Operational management mutations under `/api/v1/hospitals/:hospitalId/*` enforce `hospital.verificationStatus === 'APPROVED'` (blocking `PENDING`, `REJECTED`, and `SUSPENDED` hospitals).
- **Invitation Token Security (M3):** One-time tokens for `HOSPITAL_ADMIN` provisioning and staff invitations are generated with `crypto.randomBytes`, stored exclusively as SHA-256 hashes in `staff_invitations.token_hash`, never logged in Pino or `audit_logs`, and accepted only when the authenticated user's verified email or phone matches the invitation target.

---

## 4. Multi-Tenant Isolation

- **Server-Validated Context (`user_active_contexts`):** `POST /api/v1/auth/context` verifies active `staff_memberships` or `doctor_branch_assignments` (and branch ownership) before persisting context, and `GET /api/v1/auth/me` re-validates membership on read.
- **Mandatory Tenant Context (`@medislot/database`):** `TenantContext`, `assertTenantOwnership()`, `withHospitalScope()`, and `createHospitalScopedQueries(db, context)` require explicit `hospital_id` scoping on tenant queries.
- **Database Composite Foreign-Key Guardrails:** `branch_departments`, `doctor_branch_assignments`, `staff_memberships`, `token_fee_policies`, and `user_active_contexts` enforce composite foreign keys `(branch_id, hospital_id)` and `(hospital_department_id, hospital_id)`.
- **Remaining Limitations (PostgreSQL RLS):** PostgreSQL Row-Level Security (`CREATE POLICY ...` with transaction-local `SET LOCAL app.current_hospital_id`) is not yet enabled; tenant isolation currently relies on application-layer middleware + `createHospitalScopedQueries` + PostgreSQL composite FKs.

---

## 5. Secrets Management, Rate Limiting & Observability

- **No Secrets in Source Control:** `.gitignore` blocks `.env`, `.env.*` (except `.env.example`), `*.pem`, `*.key`, `*.p12`, and Firebase service-account JSON files.
- **Startup Validation:** `@medislot/config` validates backend env (`DATABASE_URL`, `FIREBASE_*`, `AUTH_RATE_LIMIT_*`) and frontend `VITE_*` env separately without echoing raw secrets.
- **Auth Rate Limiting:** `/api/v1/auth/*` endpoints apply `express-rate-limit` (`AUTH_RATE_LIMIT_WINDOW_MS`, `AUTH_RATE_LIMIT_MAX_REQUESTS`), returning `429 RATE_LIMIT_EXCEEDED`.
- **Structured Logging & Audit Trail:** Pino redacts `authorization`, `cookie`, `password`, `token`, `secret`, and `privateKey`; `audit_logs` records `HOSPITAL_CONTEXT_SELECTED`, `HOSPITAL_CONTEXT_CLEARED`, and `PLATFORM_SUPER_ADMIN_PROVISIONED` append-only.
- **HTTP Hardening:** `helmet`, `x-powered-by` disabled, explicit `CORS_ALLOWED_ORIGINS`, `1mb` JSON limit, parameterized Drizzle queries.
