# Manish Paswan Fuel Manager — Native Android Source (Kotlin + Jetpack Compose)

## Architecture
- **Language**: Kotlin 2.0
- **UI**: Jetpack Compose + Material 3 (Blue & White Light/Dark Theme, English & Hindi `res/values-hi/strings.xml`)
- **Pattern**: MVVM (`ViewModel` + `StateFlow`)
- **Offline Storage**: Room Database (27 structured tables, idempotent `clientMutationId`, scaled integer paise for exact money arithmetic)
- **Background Sync**: WorkManager `SyncWorker` with `NetworkType.CONNECTED` constraint
- **Cloud Backend**: Firebase Auth (Phone OTP for Customers, custom/email-backed Staff auth + salted PBKDF2/Argon2 PIN lock) & Cloud Firestore
- **PDF Reports**: Android `android.graphics.pdf.PdfDocument`

> **Note**: This application is built independently for **Manish Paswan Petrol Pump** and does not falsely claim to be an official IndianOil corporate application.

## Build & APK Instructions
1. Open `/android` in **Android Studio Ladybug (2024.2+)** with JDK 17.
2. Add your `google-services.json` from Firebase Console into `android/app/google-services.json` (required for Firebase Firestore & Customer Phone OTP).
3. Copy the Manager's photograph (`Screenshot_2026-12-15-01-00-44-04_f9ee0578fe1cc94de7482bd41accb329_2_c3371420.jpg` or exported `ic_launcher_manish_paswan_512.png` from Settings) into `android/app/src/main/res/drawable/manager_photo.jpg`.
4. Build Debug APK:
   ```bash
   ./gradlew assembleDebug
   ```
5. Build Release APK / AAB (after configuring signingConfigs):
   ```bash
   ./gradlew assembleRelease
   ```

## Testing Instructions
- **Unit Tests** (sales math, midnight-crossing Night shift `22:00-06:00`, cash variance, P&L):
  ```bash
  ./gradlew testDebugUnitTest
  ```
- **Instrumentation UI Tests**:
  ```bash
  ./gradlew connectedDebugAndroidTest
  ```

## External Credentials / Hardware Required for Production
1. **Firebase Project (`google-services.json`)**: Required for multi-device Cloud Firestore sync & Customer Phone OTP.
2. **SMS / Push / Email Providers**: MSG91 / Twilio / FCM server key for external SMS/Push/Email alerts.
3. **Fuel Dispenser Hardware Controller API**: Live automatic meter telemetry requires authorized OEM dispenser hardware/API credentials.
