# MediSlot Mobile Architecture (`apps/mobile`)

- **Framework:** React Native + Expo (`~52.0.0`) with TypeScript (`@medislot/mobile`).
- **Bundle / Package ID:** `com.medislot.app` (Android AAB/APK via `eas.json`, iOS Xcode/App Store via `app.json` + `eas.json`).
- **Shared Contracts:** Consumes `@medislot/shared` Zod schemas and `getMediSlotCheckoutAmountInPaise` so `tokenBookingFeePaise` and `consultationFeePaise` remain strictly separated.
- **Native Capabilities:** `expo-secure-store` for session tokens, `expo-notifications` for FCM/APNs, camera permissions for QR pass scanning.
- **Note on iOS Builds:** Building `.ipa` archives requires macOS + Xcode (or EAS Build cloud).
