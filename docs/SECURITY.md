# MediSlot — Security Architecture (`SECURITY.md`)

## 1. Authentication Strategy (Planned — Milestone 2)

- **Identity Provider:** Firebase Authentication supporting **Phone OTP** and **Google Sign-In** across web and mobile clients.
- **Server-Side Token Verification:** Clients include a short-lived Firebase ID token (`Authorization: Bearer <idToken>`). `apps/api` verifies every token using the Firebase Admin SDK (`verifyIdToken(token, checkRevoked = true)`).
- **Zero Trust in Client Claims:** The backend resolves internal user identity, `StaffMembership`, and roles from PostgreSQL after verifying the Firebase `uid`. Client-supplied `userId`, `role`, or `hospitalId` headers/body fields are never trusted as authorization proof.

---

## 2. Authorization & Role Escalation Prevention

- **Backend-Enforced RBAC:** Every protected route declares required permissions and scope (`PATIENT`, `HOSPITAL_TENANT`, or `PLATFORM`).
- **No Self-Elevation:** Users cannot assign or upgrade their own roles. Only a `PLATFORM_SUPER_ADMIN` can approve/suspend hospitals or bootstrap a hospital's initial `HOSPITAL_ADMIN`. A `HOSPITAL_ADMIN` can assign staff roles strictly within their own `hospital_id` and can never grant `PLATFORM_SUPER_ADMIN`.
- **Fail-Closed Defaults:** Unmapped routes return `404`; routes missing explicit auth/permission middleware fail closed with `401 Unauthorized` or `403 Forbidden`.

---

## 3. Multi-Tenant Isolation

- **Mandatory Tenant Context:** All hospital-scoped endpoints derive `hospitalId` from the verified membership record or validate that the requested `:hospitalId` matches the actor's active `StaffMembership`.
- **Cross-Tenant Boundary:** Attempting to read or mutate another hospital's appointments, patient visit notes, staff, branches, or reports triggers a `403 TENANT_ISOLATION_VIOLATION` error and generates a security audit log entry.
- **Patient Data Boundary:** Patients can read only their own profile, their own `appointment_tokens`, and public hospital/doctor directory listings.

---

## 4. Secrets Management & Environment Validation

- **No Secrets in Source Control:** `.gitignore` blocks `.env`, `.env.*` (except `.env.example`), `*.pem`, `*.key`, `*.p12`, and Firebase service-account JSON files.
- **Startup Validation:** `@medislot/config` validates environment variables via Zod (`parseApiEnv`, `parseWebEnv`) at boot. Validation errors identify only missing/invalid field names and never echo raw secret values.
- **Frontend Bundle Isolation:** `apps/web` accepts only `VITE_*` variables. Database URLs, Firebase Admin private keys, and Razorpay secrets (`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) are strictly backend-only.

---

## 5. Audit Logging & Observability

- **Structured Logging:** `apps/api` uses Pino structured JSON logging with automatic redaction (`authorization`, `cookie`, `password`, `token`, `secret`, `privateKey`) and per-request correlation via `x-request-id`.
- **Security Audit Trail (M1+):** Append-only `audit_logs` records all sensitive mutations:
  - Hospital onboarding approvals, rejections, suspensions, and reactivations.
  - Staff role grants, updates, and revocations.
  - Manual queue overrides, cancellations, and token booking fee refunds.
  - Cross-tenant access violation attempts.

---

## 6. Data Protection & Payment Integrity

- **HTTP Hardening:** `helmet` security headers, `x-powered-by` disabled, explicit CORS origin allowlist (`CORS_ALLOWED_ORIGINS`), and `1mb` JSON payload limit.
- **SQL Injection Protection:** Parameterized queries exclusively via Drizzle ORM.
- **Payment Security (M4+):** Razorpay webhook payloads verified via HMAC-SHA256 using `RAZORPAY_WEBHOOK_SECRET` and idempotency keys. Only `tokenBookingFee` transactions are ever initiated through Razorpay.
