# MediSlot Security Checklist

- **Authentication:** Firebase ID tokens verified server-side via Firebase Admin SDK (`verifyFirebaseIdToken`).
- **Authorization:** Role-based access control (`requirePlatformSuperAdmin`, `requireHospitalRole`, `requireHospitalMembership`) enforced on all protected routes.
- **Tenant Isolation:** Cross-hospital access blocked at middleware (`assertTenantOwnership`) and verified in `m8-rbac-tenant.integration.test.ts`.
- **Financial Invariant:** MediSlot checkout and refunds use `tokenBookingFeePaise` only; `consultationFeePaise` is excluded from patient-facing responses.
- **Secrets:** `.env`, `.env.local`, and service-account JSON files are excluded via `.gitignore` and never committed.
- **Headers:** `helmet` enabled in `apps/api`; security headers configured in `apps/web/vercel.json`.
