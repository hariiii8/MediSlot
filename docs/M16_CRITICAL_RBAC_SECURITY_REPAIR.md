# MediSlot — M16 Critical RBAC & Role Assignment Audit

## 1. Audit Findings

- **Database (`packages/database/src/schema/users.ts`):** `is_platform_super_admin` defaults to `false`.
- **Backend (`apps/api/src/auth/drizzle-auth-repository.ts`):** New Google registrations never receive `isPlatformSuperAdmin = true` or `PLATFORM_SUPER_ADMIN`; `availableRoles` only includes `PLATFORM_SUPER_ADMIN` when `user.isPlatformSuperAdmin` is `true` in PostgreSQL.
- **Neon Production DB (`medislot_staging`):** Aggregate query `SELECT is_platform_super_admin, COUNT(*) FROM users GROUP BY is_platform_super_admin` returned `[]` (0 users).
- **Frontend (`apps/web/src/pages/SignInPage.tsx`):** Updated post-login redirect so new patients without `patientProfileId` route directly to `/onboarding/patient` (Profile Builder) and returning patients route to `/patient`.

## 2. Security & Financial Invariants

- `ProtectedRoute` (`apps/web/src/auth/ProtectedRoute.tsx`) fails closed on `requiredRoles`.
- All 8-role RBAC, tenant isolation, and `tokenBookingFeePaise`-only financial invariants remain enforced server-side.
