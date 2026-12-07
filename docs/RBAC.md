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

## 3. Backend Enforcement Rules

1. **Middleware Chain (M2+):** `authenticateFirebaseToken` -> `resolveUserAndMemberships` -> `requireRole(...)` -> `enforceHospitalTenantScope()`.
2. **Never Trust Client Role Claims:** Role checks read from verified PostgreSQL `staff_memberships` and `users.is_platform_super_admin`, never from request payloads or custom headers.
3. **Self-Escalation Prevention:** Implemented in `createStaffMembershipInputSchema` (`actorUserId !== userId` check in `@medislot/database`) and enforced at API endpoints in M2+: any endpoint modifying `staff_memberships` rejects self-assignment, rejects `PLATFORM_SUPER_ADMIN` grants, and requires `actor.hospital_id === target.hospital_id`.
4. **Tenant Data Access Guard (M1 Foundation):** `createHospitalScopedQueries(db, tenantContext)` and `assertTenantOwnership()` in `@medislot/database` scope all hospital queries by `tenantContext.hospitalId` and complement PostgreSQL composite FKs on `(branch_id, hospital_id)` and `(hospital_department_id, hospital_id)`.
