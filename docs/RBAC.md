# MediSlot — Preliminary RBAC Matrix (`RBAC.md`)

## 1. Access Scopes & Tenant Boundaries

MediSlot enforces three strict authorization scopes in `apps/api`:

1. **Patient Scope (`PATIENT`):** Access limited strictly to the authenticated user's own patient profile, dependents (if configured), and own appointment tokens/receipts, plus public approved hospital/doctor directory data.
2. **Hospital Tenant Scope (`HOSPITAL_TENANT`):** Applies to `DOCTOR`, `RECEPTIONIST`, `QUEUE_MANAGER`, `BILLING_STAFF`, `HOSPITAL_MANAGER`, and `HOSPITAL_ADMIN`. Every operation is bound to the actor's active `StaffMembership.hospital_id` (and `branch_id` when branch-restricted). Cross-hospital access is unconditionally denied (`403 TENANT_ISOLATION_VIOLATION`).
3. **Platform Scope (`PLATFORM`):** Exclusive to `PLATFORM_SUPER_ADMIN`. Platform administrators govern hospital onboarding and platform-wide `tokenBookingFee` policies, without bypassing audit logging.

---

## 2. Preliminary Role-Permission Matrix

Legend: `Own` = own records only | `Tenant` = own `hospital_id` only | `Branch` = assigned `branch_id` only | `Global` = platform-wide | `-` = denied.

| Capability / Resource                       |   Patient    |  Doctor   | Receptionist | Queue Mgr | Billing Staff | Hospital Mgr | Hospital Admin | Platform Super Admin |
| :------------------------------------------ | :----------: | :-------: | :----------: | :-------: | :-----------: | :----------: | :------------: | :------------------: |
| Approve / Reject / Suspend Hospital         |      -       |     -     |      -       |     -     |       -       |      -       |       -        |        Global        |
| Configure Platform `tokenBookingFee` Policy |      -       |     -     |      -       |     -     |       -       |      -       |       -        |        Global        |
| Manage Hospital Branches & Departments      |      -       |     -     |      -       |     -     |       -       |    Tenant    |     Tenant     |          -           |
| Assign / Revoke Hospital Staff Roles        |      -       |     -     |      -       |     -     |       -       |      -       |     Tenant     |   Bootstrap Admin    |
| Configure Doctor `consultationFee` Metadata |      -       |     -     |      -       |     -     |       -       |    Tenant    |     Tenant     |          -           |
| View Hospital Operational Reports           |      -       |     -     |      -       |     -     |       -       |    Tenant    |     Tenant     |      Aggregated      |
| Record Hospital-Side Consultation Payment   |      -       |     -     |      -       |     -     |    Tenant     |      -       |     Tenant     |          -           |
| Reconcile Token Fee Reports                 |      -       |     -     |      -       |     -     |    Tenant     |    Tenant    |     Tenant     |        Global        |
| Manage Active Queue / Call Tokens           |      -       | Own Queue |    Branch    |  Branch   |       -       |    Tenant    |     Tenant     |          -           |
| Check-In Patient / Walk-In Token            |      -       |     -     |    Branch    |  Branch   |       -       |    Tenant    |     Tenant     |          -           |
| Update Consultation Status / Notes          |      -       |    Own    |      -       |     -     |       -       |      -       |       -        |          -           |
| Book / Cancel / Reschedule Own Token        |     Own      |     -     |      -       |     -     |       -       |      -       |       -        |          -           |
| View Live Queue Status                      | Own / Public | Own Queue |    Branch    |  Branch   |       -       |    Tenant    |     Tenant     |          -           |
| View Platform Audit Logs                    |      -       |     -     |      -       |     -     |       -       |      -       |  Tenant (Own)  |        Global        |

---

## 3. Backend Enforcement Rules (Implemented in M2)

1. **Middleware Chain (`apps/api/src/middleware/auth.ts`):** `requireAuthentication` (verifies Firebase ID token via `FirebaseTokenVerifier`, syncs PostgreSQL `users`, checks `accountStatus === 'ACTIVE'`, hydrates `req.auth`) -> `requirePlatformSuperAdmin` / `requireHospitalMembership` / `requireHospitalRole(...)` / `requireDoctorAccess` / `requirePatientAccess`.
2. **Never Trust Client Role Claims:** Role checks read strictly from PostgreSQL `staff_memberships`, `doctor_profiles`/`doctor_branch_assignments`, `patient_profiles`, and `users.is_platform_super_admin`. Every authenticated user is **not** automatically assumed to be a patient.
3. **Self-Escalation Prevention:** `createStaffMembershipInputSchema` rejects `actorUserId === userId`, no HTTP route permits arbitrary role or super-admin promotion, and initial Platform Super Admin bootstrap is restricted to the server-side CLI script (`bootstrap:super-admin`).
4. **Tenant Data Access Guard:** `requireHospitalMembership` validates target `hospitalId` against active `staff_memberships` and attaches a verified `TenantContext` backed by `assertTenantOwnership()` and `createHospitalScopedQueries(db, tenantContext)`.
5. **Hospital Admin vs. Hospital Manager Separation (M3):** Both `HOSPITAL_ADMIN` and `HOSPITAL_MANAGER` may manage branches, holidays, departments, branch availability, doctors, consultation fees, and weekly schedules within their own `APPROVED` hospital (`requireHospitalRole(['HOSPITAL_ADMIN', 'HOSPITAL_MANAGER'], ...)`). Staff invitations, staff role/status updates, hospital operational settings, and hospital audit log inspection remain strictly restricted to `HOSPITAL_ADMIN`.
6. **Platform Super Admin Boundary (M3):** Only `PLATFORM_SUPER_ADMIN` may access `/api/v1/admin/*` (hospital verification transitions, initial `HOSPITAL_ADMIN` provisioning, `department_catalog`, and `token_fee_policies`).
