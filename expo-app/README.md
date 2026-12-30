# OPES CDMS — Expo Native Mobile App (`opescdms.com`)

Native iOS and Android hospital companion built with **Expo SDK 52**, **Expo Router**, **EAS Build**, and **Over-the-Air (OTA) Auto-Updates (`expo-updates`)** configured directly against **`https://opescdms.com`**.

## Complete Clinical & Mobile Feature Suite
- **Inpatient Care Hub (`app/ward-ops.tsx`)**: Native 5-tab ward console covering Bed Management, SBAR Shift Handovers (create + acknowledge), 5-Rights eMAR Medication Administration, ED/OPD Triage Queue (ESI 1–5), and CPOE Lab & Imaging Orders.
- **Bedside Vitals, NEWS2 & Trend Sparklines (`app/patient/[mrn].tsx`)**: Record bedside vitals with live NEWS2 early warning preview, SVG trend sparklines (HR, SpO2, Systolic BP, NEWS2), longitudinal lab trends, patient demographics editing, bed transfers, and ward discharge.
- **Patient Registration & Ward Admission (`app/(tabs)/patients.tsx`)**: Admit and register new patients natively with ward/bed assignment and allergy alerts.
- **Hospital Billing & Insurance Claims (`app/billing.tsx`)**: Revenue KPIs, create invoices (Cash, CNPS, NHIS, Mutuelle, Private Insurance, Mobile Money), record payments, and submit/adjudicate insurance claims.
- **Native Offline-Capable Form Filler (`app/form/[code].tsx`)**: Caches form schemas on-device, fills clinical forms natively with bedside dictation phrase macros, queues offline submissions, and auto-syncs when reconnected (`src/hooks/useAutoOfflineSync.ts`).
- **Clinical Document Scanner & Multi-Page OCR-to-Ward (`app/(tabs)/scan.tsx`)**: Camera scan, photo import, PDF upload, auto-split, mandatory clinician review, and instant vault + eMAR commit.
- **Unified Global Search (`app/search.tsx`)**: Searches Patients, Records, Clinical Templates, and DMS Vault with offline cache fallback.
- **Clinician Profile, 1-Tap Saved E-Signature, Multi-Campus Switcher & Ward PIN Shift Handoff (`app/profile.tsx`)**: Save reusable touch signature, scope all API calls to an active campus (`X-Tenant-Id`), and switch clinicians on shared ward devices via Ward PIN.
- **Night-Shift Dark Mode (`src/theme.ts`), Biometric Lock, Push Deep-Linking, Universal Links & Global Crash Recovery (`src/components/AppErrorBoundary.tsx`)**.

## Production Release & Store Submission Commands

```bash
cd expo-app
npm install
npx expo start
```

### 1. Link Expo EAS Project
```bash
npx eas login
npx eas init
# Export EXPO_PUBLIC_EAS_PROJECT_ID="<your-eas-project-uuid>"
```

### 2. Configure Universal Links & Android App Links (Server Environment)
Set these optional environment variables on your `opescdms.com` server so `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` verify automatically:
- `APPLE_TEAM_ID` (10-char Apple Developer Team ID)
- `ANDROID_APP_SHA256_CERT_FINGERPRINT` (Play App Signing SHA-256 certificate fingerprint)

### 3. Build & Submit Production Binaries
```bash
npx eas build --platform ios --profile production
npx eas build --platform android --profile production
npx eas submit --platform ios --profile production
npx eas submit --platform android --profile production
```

### 4. Push Over-the-Air (OTA) Updates
```bash
npx eas update --branch production --message "Inpatient hub, offline forms, RCM billing & dark mode"
```
