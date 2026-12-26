# HISAB Android & Google Play Release Guide

## 1. Architecture Overview

HISAB uses a **server-backed Capacitor shell** (`capacitor.config.ts`) rather than a static Next.js export (`output: "export"`).

Why static export is incompatible with HISAB:
- `src/middleware.ts` enforces Auth.js session protection and `next-intl` locale routing on every request.
- `src/app/api/**` serves authenticated MongoDB Atlas + Mongoose accounting, reporting, customer/vendor, and catalog endpoints.
- Server Components render locale-aware pages and must never bundle `MONGODB_URI`, `AUTH_SECRET`, or financial ledger logic into the Android APK.

Instead, the Android app (`com.hisab.accounting`) loads the deployed HTTPS HISAB web application while bundling a lightweight offline fallback shell (`capacitor-shell/`).

## 2. Prerequisites (Local Android Build Machine)

1. **JDK 17 or JDK 21** (e.g., Eclipse Temurin or Android Studio JBR) with `JAVA_HOME` configured.
2. **Android Studio / Android SDK** (API Level 35–37 installed, `ANDROID_HOME` configured).
3. **Node.js 20+**.

## 3. Syncing Capacitor Configuration

### Local Development (Android Emulator)
```powershell
$env:CAPACITOR_SERVER_URL = "http://10.0.2.2:3000"
$env:CAPACITOR_ALLOW_CLEARTEXT = "true"
npm run cap:sync
```

### Production / Staging HTTPS Build
```powershell
$env:CAPACITOR_SERVER_URL = "https://your-hisab-domain.com"
$env:CAPACITOR_ALLOW_CLEARTEXT = "false"
npm run cap:sync
```

## 4. Building a Debug APK

From `android/`:
```powershell
cd android
.\gradlew.bat assembleDebug
```
Output APK path:
- `android/app/build/outputs/apk/debug/app-debug.apk`

Install on connected device/emulator:
```powershell
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

## 5. Play Store Release Signing & AAB Generation

1. Generate an upload keystore (one-time, store securely outside Git):
   ```powershell
   keytool -genkey -v -keystore hisab-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias hisab-upload
   ```
2. Copy `android/keystore.properties.example` to `android/keystore.properties` (gitignored) and fill in your keystore path and passwords, **or** set environment variables:
   - `HISAB_KEYSTORE_PATH`
   - `HISAB_KEYSTORE_PASSWORD`
   - `HISAB_KEY_ALIAS`
   - `HISAB_KEY_PASSWORD`
3. Sync production HTTPS config:
   ```powershell
   $env:CAPACITOR_SERVER_URL = "https://your-hisab-domain.com"
   $env:CAPACITOR_ALLOW_CLEARTEXT = "false"
   npm run cap:sync
   ```
4. Build the signed Android App Bundle (`.aab`) for Google Play Console:
   ```powershell
   cd android
   .\gradlew.bat bundleRelease
   ```
Output AAB path:
- `android/app/build/outputs/bundle/release/app-release.aab`

## 6. Play Store Checklist

- Upload `app-release.aab` to Google Play Console (Internal Testing -> Closed Testing -> Production).
- Enable Google Play App Signing.
- Complete Data Safety form (declare encrypted HTTPS transit, account authentication, and optional camera/notification permissions).
- Provide Privacy Policy URL, store listing graphics, and test credentials for Google Play App Review.
