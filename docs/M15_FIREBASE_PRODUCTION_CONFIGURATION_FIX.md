# MediSlot — M15 Production Firebase Configuration Diagnosis & Fix

**Production URL:** `https://medislot-pied-sigma.vercel.app` (`dpl_HPFAdkCHR1cR9AryqeTBKsSH7WYA`, `READY`)  
**Firebase Project:** `medislot-454ce`

## 1. Root Cause

- `npx vercel env ls` revealed that `VITE_FIREBASE_API_KEY` was **missing** from `harimuhilans8-9610s-projects/medislot` (even though `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, and `VITE_FIREBASE_MESSAGING_SENDER_ID` were present).
- Because `isWebFirebaseConfigured(webEnv)` requires `VITE_FIREBASE_API_KEY`, the production build rendered `"Firebase Web Configuration Required"`.

## 2. Fix & Verification

- Added `VITE_FIREBASE_API_KEY` to Vercel `production` and `preview` environments (no secret values printed or committed).
- Triggered a fresh `npx vercel deploy --prod --yes` (`dpl_HPFAdkCHR1cR9AryqeTBKsSH7WYA`, `READY`).
- No application source code changes were required.
