# MediSlot — M14 Production Authentication & Onboarding Verification

**Production URL:** `https://medislot-pied-sigma.vercel.app`  
**Firebase Project:** `medislot-454ce`

## 1. Live Production Verification

- `GET /api/v1/health`: `200 OK` (`database.status: "up"`)
- `GET /api/v1/ready`: `200 OK` (`ready: true`, `database.status: "up"`)

## 2. Authentication & Onboarding Audit

- **Google Sign-In (`apps/web/src/pages/SignInPage.tsx`):** Google Sign-In is the primary and only authentication method; Phone OTP login is removed.
- **First-Time Detection & Profile Builder (`apps/web/src/pages/PatientOnboardingPage.tsx`):** New Google users are routed to `/onboarding/patient`, autofilled with Google display name, and prompted for Indian mobile number (`normalizeIndianPhoneToE164`, `phoneVerified: false`), gender, and date of birth.
- **Security & Financial Invariant:** Backend derives identity from verified Firebase ID tokens, prevents cross-user profile edits, never auto-assigns privileged roles, and preserves `tokenBookingFeePaise`-only payments.

## 3. Manual Firebase Console Action Required

- Add `medislot-pied-sigma.vercel.app` to **Firebase Console (`medislot-454ce`) → Authentication → Settings → Authorized domains** to enable live Google Sign-In from the production domain.
