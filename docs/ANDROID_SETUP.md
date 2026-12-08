# Android Setup (`apps/mobile`)

- Package: `com.medislot.app` (`apps/mobile/app.json`)
- Permissions: `CAMERA`, `POST_NOTIFICATIONS`
- Development build: `npx eas build --platform android --profile development`
- Production AAB: `npx eas build --platform android --profile production` (requires Google Play signing keystore in EAS Secrets).
