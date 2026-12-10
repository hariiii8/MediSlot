# MediSlot — M13 Google Sign-In & First-Time User Profile Builder Report

## 1. Audit & Implementation Summary

- **Google-First Sign-In (`apps/web/src/pages/SignInPage.tsx`):** Removed Phone OTP login form (which requires Firebase Blaze SMS billing) and made Google Sign-In the primary and only authentication method on `/sign-in`.
- **Profile Builder (`apps/web/src/pages/PatientOnboardingPage.tsx`):** Autofills `fullName` from Google account, validates Indian mobile numbers (`normalizeIndianPhoneToE164`) without sending SMS or requiring Blaze billing, and persists patient profiles via `/api/v1/patients/profiles`.
- **Tests (`apps/web/src/auth/auth.test.tsx`):** Updated web auth tests for Google-only Sign-In; all 9 `@medislot/web` tests pass.

## 2. Security & Financial Invariants

- Firebase UID remains the authoritative identity link; no privileged roles are auto-assigned.
- `tokenBookingFeePaise`-only payment model and `consultationFeePaise` exclusion remain intact.

## 3. Remaining Manual Step

- Add `medislot-pied-sigma.vercel.app` to **Firebase Console (`medislot-454ce`) → Authentication → Settings → Authorized domains** if not already added.
