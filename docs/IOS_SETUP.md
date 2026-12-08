# iOS Setup (`apps/mobile`)

- Bundle ID: `com.medislot.app` (`apps/mobile/app.json`)
- Permissions: `NSCameraUsageDescription` for QR pass scanning
- Note: Local `.ipa` / Xcode archive builds require macOS + Xcode. On Windows/Linux, use EAS Build cloud (`npx eas build --platform ios --profile production`) with an Apple Developer account.
