# MediSlot Phase 3 — Administration Platform

## Implemented Endpoints

- `GET /api/v1/admin/analytics` (`PLATFORM_SUPER_ADMIN`): Real-time PostgreSQL counts for hospitals, branches, doctors, staff, patients, appointments, MediSlot token-booking revenue (`tokenBookingFeePaise`), refunds, and notification delivery.
- `GET /api/v1/admin/audit-logs` (`PLATFORM_SUPER_ADMIN`): Chronological audit log viewer.
- `GET /api/v1/hospitals/:hospitalId/analytics` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`): Tenant-scoped branch, department, staff, appointment, queue, and hospital-collected consultation fee (`hospital_consultation_billing`) metrics.
- `GET /api/v1/hospitals/:hospitalId/reports/appointments.csv` (`HOSPITAL_ADMIN`, `HOSPITAL_MANAGER`): CSV export with `tokenBookingFeePaise` and `consultationFeePaise` in separate columns.

## Financial Separation Invariant

- MediSlot platform revenue counts **only** `tokenBookingFeePaise` from captured `payment_orders` minus processed `payment_refunds`.
- Hospital consultation fees (`consultationFeePaise`) are tracked separately in `hospital_consultation_billing` and never enter MediSlot checkout, receipts, or platform revenue.
