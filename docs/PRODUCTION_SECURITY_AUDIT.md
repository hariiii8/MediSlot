# Production Security Audit

- **Authentication:** Server-side Firebase ID token verification (`requireAuthentication`).
- **Authorization:** Backend RBAC (`requirePlatformSuperAdmin`, `requireHospitalRole`, `requirePatientAccess`) and tenant isolation.
- **Financial Separation:** `tokenBookingFeePaise` is the sole MediSlot checkout/refund amount; `consultationFeePaise` is never exposed to patient APIs or UIs.
- **Payment Security:** HMAC-SHA256 Razorpay signature & webhook verification with `payment_webhook_events` deduplication.
