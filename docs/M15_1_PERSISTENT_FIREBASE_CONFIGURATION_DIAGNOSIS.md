# MediSlot — M15.1 Persistent Firebase Configuration Diagnosis

**Production URL:** `https://medislot-pied-sigma.vercel.app` (`dpl_6LD5CRjjUkHAFoocxjRu11omKNXG`, `READY`)  
**Firebase Project:** `medislot-454ce`

## 1. Root Cause

- In M15, `vercel env add VITE_FIREBASE_API_KEY` failed silently because Vercel CLI requires `--type config --yes` for `VITE_`-prefixed variables that resemble credentials (`public_prefix_requires_type`).
- As a result, `VITE_FIREBASE_API_KEY` was never saved in Vercel, and `isWebFirebaseConfigured(webEnv)` returned `false`.

## 2. Fix & Verification

- Added `VITE_FIREBASE_API_KEY` to Vercel `production` and `preview` using `--type config --yes --force`.
- Verified `VITE_FIREBASE_API_KEY` appears in `npx vercel env ls` for both `Production` and `Preview`.
- Redeployed `medislot` to Vercel Production (`dpl_6LD5CRjjUkHAFoocxjRu11omKNXG`, `READY`).
