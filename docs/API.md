# MediSlot — REST API Reference (`API.md`)

Base URL: `/api/v1` (configured via `API_PREFIX`). All responses follow the standard `ApiSuccessResponse<T>` / `ApiErrorResponse` envelope with `requestId`, `timestamp`, and `apiVersion: 'v1'`.

---

## 1. Health Endpoints

- `GET /api/v1/health` — Public API & PostgreSQL connectivity status (`status: 'up' | 'down' | 'not_configured'`).
- `GET /api/v1/health/db` — Returns `200` when PostgreSQL responds to `SELECT 1`, `503` otherwise.

## 2. Authentication & Context Endpoints (`/api/v1/auth`)

Rate-limited (`AUTH_RATE_LIMIT_WINDOW_MS`, `AUTH_RATE_LIMIT_MAX_REQUESTS`).

- `GET /api/v1/auth/status` — Public Firebase Admin & database readiness metadata.
- `GET /api/v1/auth/me` — `[Auth]` Returns verified MediSlot identity, `availableRoles`, active `staffMemberships`, `doctorProfile`, `patientProfileId`, and `selectedContext`.
- `POST /api/v1/auth/context` — `[Auth]` Validates membership/assignment for `{ hospitalId, branchId? }` and persists active hospital context.
- `POST /api/v1/auth/context/clear` — `[Auth]` Clears selected hospital context.

## 3. Hospital Onboarding & Invitations

- `POST /api/v1/onboarding/hospitals` — `[Auth]` Create a `DRAFT` or `SUBMITTED` hospital registration application (rejects duplicate normalized `registrationNumber` / `slug` with `409 CONFLICT`).
- `GET /api/v1/onboarding/hospitals/mine` — `[Auth]` List applications submitted by the authenticated user.
- `PATCH /api/v1/onboarding/hospitals/:hospitalId` — `[Auth]` Update applicant's own `DRAFT` application.
- `POST /api/v1/onboarding/hospitals/:hospitalId/submit` — `[Auth]` Submit draft application for verification (requires ≥1 supporting document).
- `POST /api/v1/invitations/accept` — `[Auth]` Accept a one-time invitation token (`{ invitationToken }`) matching verified email or phone.

## 4. Platform Super Admin Governance (`/api/v1/admin`)

Requires `PLATFORM_SUPER_ADMIN`.

- `GET /api/v1/admin/overview` — Live database counts across hospitals, branches, catalog departments, doctors, and token fee policies.
- `GET /api/v1/admin/hospitals` — Filter/search hospitals (`verificationStatus`, `applicationStatus`, `search`).
- `GET /api/v1/admin/hospitals/:hospitalId` — Hospital application details, verification history, admins, and invitations.
- `POST /api/v1/admin/hospitals/:hospitalId/approve|reject|suspend|reactivate` — Lifecycle transitions with mandatory reason, verification event, and audit log.
- `POST /api/v1/admin/hospitals/:hospitalId/provision-admin` — Provision initial `HOSPITAL_ADMIN` for an `APPROVED` hospital (`DIRECT_OR_PREPROVISION` or `INVITATION`).
- `GET|POST /api/v1/admin/department-catalog` — Manage canonical department definitions.
- `GET|POST /api/v1/admin/token-fee-policies`, `PATCH /api/v1/admin/token-fee-policies/:policyId` — Manage MediSlot `tokenBookingFeePaise` policies (never mixed with `consultationFeePaise`).
- `GET /api/v1/admin/audit-logs` — View platform-wide audit events.

## 5. Hospital Management (`/api/v1/hospitals/:hospitalId`)

Requires active hospital membership (`HOSPITAL_ADMIN` or `HOSPITAL_MANAGER` per route) and `verificationStatus === 'APPROVED'`. Cross-tenant access returns `403 TENANT_ISOLATION_VIOLATION`.

- `GET /:hospitalId/overview` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`)
- `PATCH /:hospitalId/settings` (`HOSPITAL_ADMIN`)
- `GET|POST /:hospitalId/branches`, `GET|PATCH /:hospitalId/branches/:branchId` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`)
- `GET|POST /:hospitalId/branches/:branchId/holidays`, `DELETE /:hospitalId/branches/:branchId/holidays/:holidayId` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`)
- `GET /:hospitalId/department-catalog`, `GET|POST /:hospitalId/departments`, `PATCH /:hospitalId/departments/:departmentId` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`)
- `GET|PUT /:hospitalId/branches/:branchId/departments/:departmentId` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`)
- `GET|POST /:hospitalId/doctors`, `PATCH /:hospitalId/doctors/:doctorId`, `POST /:hospitalId/doctors/:doctorId/assignments`, `PATCH /:hospitalId/doctors/assignments/:assignmentId` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`)
- `GET|POST /:hospitalId/doctors/assignments/:assignmentId/schedules`, `PATCH /:hospitalId/schedules/:scheduleId` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`)
- `GET|POST /:hospitalId/doctors/assignments/:assignmentId/exceptions` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`)
- `GET /:hospitalId/staff` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`)
- `GET|POST /:hospitalId/staff/invitations`, `POST /:hospitalId/staff/invitations/:invitationId/revoke`, `PATCH|DELETE /:hospitalId/staff/:membershipId` (`HOSPITAL_ADMIN` only)
- `GET /:hospitalId/fees` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`) — Separate `tokenBookingFeePolicies` and `doctorConsultationFees`
- `GET /:hospitalId/audit-logs` (`HOSPITAL_ADMIN` only)
