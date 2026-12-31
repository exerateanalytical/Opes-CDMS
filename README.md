# OPES CDMS — Clinical Document Management System

**Built, Owned, and Maintained by [OPES Health Systems](https://opeshealthsystems.com)**  
Official Platform: [opescdms.com](https://opescdms.com) · Contact: [contact@opeshealthsystems.com](mailto:contact@opeshealthsystems.com) · Repository: [`exerateanalytical/Opes-CDMS`](https://github.com/exerateanalytical/Opes-CDMS)

> **GitHub Repository Summary**  
> Enterprise Clinical Document Management System built by **OPES Health Systems** — combining Web/PWA, offline-first Electron Desktop (`v1.0.6`), and native Expo Mobile (iOS/Android) with **1,560 structured clinical and hospital operations forms** across **31 departments** (**64,054+ validated fields**), Ed25519 QR-verified printing, Document & Receipt Studio, AES-256-GCM LAN collaboration, FHIR R4 / DHIS2 interoperability, and Clinical Trial EDC/eTMF compliance.

---

## Table of Contents

1. [About OPES Health Systems](#about-opes-health-systems)
2. [Platform Overview (3 Apps, 1 Ecosystem)](#platform-overview-3-apps-1-ecosystem)
3. [Core Capabilities](#core-capabilities)
4. [Desktop Edition (`desktop-app/` · v1.0.6)](#desktop-edition-desktop-app--v106)
5. [Mobile Edition (`expo-app/` · Expo SDK 52)](#mobile-edition-expo-app--expo-sdk-52)
6. [Web Platform, API & PWA (`src/`, `server.ts`)](#web-platform-api--pwa-src-serverts)
7. [Licensing & Usage Tracks](#licensing--usage-tracks)
8. [How OPES CDMS Can Be Used](#how-opes-cdms-can-be-used)
9. [Repository Structure & Tech Stack](#repository-structure--tech-stack)
10. [Quick Start & Development](#quick-start--development)
11. [Documentation Index](#documentation-index)
12. [Attribution, Trademarks & Contact](#attribution-trademarks--contact)

---

## About OPES Health Systems

**OPES CDMS** is designed, engineered, and maintained by **OPES Health Systems**. Every core module—from the structured clinical form taxonomy, bilingual/multilingual healthcare workflows, cryptographic QR verification seals, and offline-first desktop SQLite engine to the hospital billing/receipt studio and clinical research suite—was built by **OPES Health Systems** to help hospitals, clinics, diagnostic laboratories, ministries of health, NGOs, and EMR vendors modernize clinical documentation without sacrificing offline reliability, auditability, or print fidelity.

- **Creator & Copyright Holder:** OPES Health Systems
- **Websites:** `https://opeshealthsystems.com` · `https://opescdms.com`
- **Licensing, Partnerships & Support:** `contact@opeshealthsystems.com`

---

## Platform Overview (3 Apps, 1 Ecosystem)

OPES CDMS ships as a unified monorepo powering three coordinated runtimes:

| Runtime | Path | Stack | Primary Role |
| :--- | :--- | :--- | :--- |
| **Web, API & PWA** | `src/`, `server.ts` | React 19, TypeScript, Vite, Tailwind CSS 4, Express, PostgreSQL + Drizzle ORM, Firebase Admin/Auth | Multi-tenant hospital workspace, public verification portals, Developer Forms API, cloud sync, admin & licensing authority |
| **Desktop Edition (`v1.0.6`)** | `desktop-app/` | Electron 33, `better-sqlite3` (with JSON fallback), `electron-updater`, Ed25519 verifier | Offline-first hospital workstation app with Document & Receipt Studio, local staff PIN/RBAC, `@username` Shared Folder workflows, and AES-256-GCM LAN collaboration |
| **Mobile Edition (`v1.0.6`)** | `expo-app/` | Expo SDK 52, React Native 0.76, Expo Router, `expo-camera`, `expo-secure-store`, `expo-updates` | Native iOS & Android bedside companion for inpatient care, vitals/NEWS2, camera OCR-to-Ward scanning, QR handoff, and shift-ready mobile workflows |

---

## Core Capabilities

- **Master Clinical Form Library:** **1,560 structured templates** (zero missing workflows or stub forms) spanning **31 hospital departments** and **64,054+ validated fields** — covering Doctors' Notes, Nursing Rounds & SBAR/IPASS Handover Suites, Complete Master Longitudinal Patient Charts, OPD, Emergency/Trauma, Inpatient, ICU/Critical Care, Maternity/OB-GYN & Perinatal/Lactation, Pediatrics/NICU, General & Bariatric Surgery, Anesthesiology, Cardiology, Pulmonology, Neurology, GI/Endoscopy, Nephrology/Dialysis, Endocrinology, Orthopedics/Podiatry, Oncology/Palliative Care, Dermatology, Urology, Rheumatology, Medical Genetics, Infectious Diseases & WHO IDSR Surveillance, Psychiatry, ENT, Dental, Ophthalmology, Laboratory & Blood Bank, Imaging/Radiology, Pharmacy, Physiotherapy/Rehab, Wound/Ostomy Care, Mortuary, Quality/IPC/Accreditation, HR, Procurement/Inventory, Finance/Thermal Receipts, Facilities/Biomed, and IT/Legal Governance.
- **Multilingual Clinical Delivery:** Full bilingual English / French Desktop experience (`146` verified EN/FR UI keys) and up to **20 clinical languages** (including EN, FR, AR, SW, HA, PT, ES, ZH & RTL support) on Growth/Enterprise web & API tiers.
- **Document & Receipt Studio:** Build, clone, reorder, and customize A4 clinical forms, A5 hospital booklets, **A6 receipt slips**, **80mm & 58mm thermal receipts**, **quotations/estimates**, and **proforma invoices** with 5-column auto-calculating line totals, live discount, tax, and grand total calculation.
- **Cryptographic Trust & QR Verification:** Tamper-evident **SHA-256** document hashes, **Ed25519** digital signatures, printable QR authenticity seals, and public verification portals for medical fitness certificates, lab reports, birth certificates, and referrals.
- **Collaboration & Physical Print Routing:** Real-time and offline `@username` document sharing with task instructions (e.g., *fill sections, sign, print physical copy and return*) — enabling workflows like a Director dispatching a document to a Secretary to print, collect signatures, and return.
- **Immutable Audit & Governance:** Hash-chained audit trails, role-based access control (**18 hospital roles** on Desktop), scrypt-hashed PIN switching, retention governance, legal holds, and Release of Information (ROI) workflows.
- **Clinical Interoperability & Standards:** HL7 **FHIR R4** export, **LOINC** / **ICD-10** coding, **DHIS2** IDSR surveillance export, clinical decision support (CDS) rules, OCR-to-Ward clinical ingestion, and CDISC ODM/SDTM support in the Research Suite.
- **Clinical Research Suite (EDC + eTMF):** Complete **88 eCRF** templates and **DIA TMF Reference Model v3.3.1 (Zones 01–11)** with automated gap/expiry scanning, SDV, database soft/hard lock, SAE alerts, and inspector read-only mode.
- **Billing & Revenue Cycle Management (RCM):** Multi-currency USD / XAF workflows with PayPal and MTN Mobile Money (MoMo) support.

---

## Desktop Edition (`desktop-app/` · v1.0.6)

Designed for hospital workstations that must keep operating reliably with **zero internet connection**:

- **Offline-First Storage & Auto-Upgrade Merge:** Bundled SQLite database (`better-sqlite3`) with automatic local JSON fallback, pre-seeded with the full **1,560-template / 31-department** catalog (`seed_exported_at` version-aware merge updates bundled templates cleanly on launch while preserving user-created custom templates).
- **Document & Receipt Studio:** Custom form/receipt/quotation/proforma builder with adaptive paper previews (A4, A5, A6, 80mm thermal, 58mm thermal), real 5-column auto-calculating tabular grids, QR seal placement, wide signature lines, and live tax/discount/total calculation.
- **Exports & Printing:** Print-ready PDF, native Excel (`.xlsx`) / CSV, and JSON export plus direct workstation printing.
- **3 Electronic Signature Modes:** Typed name stamp, freehand canvas signature drawing, and signature image upload (PNG/JPEG/WebP, up to 2 MB).
- **Username Sharing & 11-Desk Shared Folder:** Send documents directly to colleagues by `@username` with structured instructions (fill, sign, review, print physical copy & return) and return completed documents.
- **Encrypted LAN Collaboration:** Peer-to-peer same-network sync protected with **AES-256-GCM** (Encrypt-then-MAC) payload encryption, plus same-network **Mobile QR Handoff**.
- **Workstation Security & Governance:** 18 hospital roles, scrypt PIN protection, admin PIN reset/delete controls, offline Ed25519 `.opeslic` license verification, and tamper-evident audit chaining.
- **Signed Auto-Updates & Cloud Delta Sync:** Built-in `electron-updater` channel targeting `opescdms.com` plus conflict-aware push/pull delta synchronization when online.
- **Cross-Platform Installers:** Automated CI matrix builds for Windows (`NSIS` setup + portable `.exe`), macOS (`.dmg`, `.zip`), and Linux (`.AppImage`, `.deb`) with `SHA256SUMS.txt`.

---

## Mobile Edition (`expo-app/` · Expo SDK 52)

Native iOS and Android companion built for clinicians on the move:

- **5-Tab Inpatient Care Hub:** Bedside access to beds, SBAR handoffs, eMAR, triage, and CPOE workflows.
- **Bedside Vitals & NEWS2:** Rapid vital-signs entry with live NEWS2 scoring and SVG trend sparklines.
- **Camera OCR-to-Ward Scanner:** Capture physical paper forms with the native camera, split/review, and commit directly to patient wards.
- **Offline-Ready Form Filler & QR Handoff:** Complete structured forms on rounds and pair instantly with OPES CDMS Desktop via QR scan.
- **Saved Touch Signature & Shift Switching:** Reusable 1-tap electronic signature, biometric authentication (`expo-local-authentication`), secure keystore storage (`expo-secure-store`), and Ward PIN shift handoff.
- **Field-Ready UX:** Night-Shift Dark Mode, push notifications (`expo-notifications`), native printing/sharing, and Over-The-Air updates (`expo-updates`).

---

## Web Platform, API & PWA (`src/`, `server.ts`)

- **Full-Stack Hospital Workspace:** Public directory, verified document portal (`/verify`), Patient Health Portal (`/patient-portal`), ROI Request Portal (`/roi-portal`), Hospital Book Designer (`/hospital-book`), Downloads Hub (`/downloads`), Desktop License Hub (`/desktop`), and Mobile Preview (`/mobile`).
- **Developer Forms API (`/developers`):** Schema-first REST endpoints, standalone CSS bundles, embeddable JS SDK & iframe renderer, signed webhooks, CDS/FHIR R4 transforms, and OEM multi-tenant sub-keys.
- **Installable PWA:** Offline service worker support for browser-based tablets and laptops.

---

## Licensing & Usage Tracks

**OPES CDMS** uses a **dual-structure model**: **proprietary copyright ownership** by **OPES Health Systems** for the source code and brand, paired with **clearly defined deployment and commercial license tiers** for hospitals, desktop workstations, EMR developers, and research sponsors.

> See [`LICENSE`](./LICENSE) for the formal repository copyright notice and legal terms.

### 1. Repository Source Code License (Proprietary / Source-Available)

- **Copyright:** `© 2025–2026 OPES Health Systems. All rights reserved.`
- **Ownership:** All original source code, clinical template schemas, seal assets, desktop/mobile application code, documentation, and brand assets in this repository are the intellectual property of **OPES Health Systems**.
- **What You May Do Without a Paid Contract:** View, evaluate, and test the repository for internal assessment, security review, or academic inspection under authorized access, and use the public **Community Hospital (Free)** or **Developer Sandbox** offerings according to their terms.
- **What Requires Written Authorization / Paid License:** Redistributing, reselling, sublicensing, removing OPES attribution/copyright notices, deploying white-label OEM builds, or offering OPES CDMS as a hosted commercial competitor without an active license agreement with **OPES Health Systems**.
- **Third-Party Open-Source Dependencies:** Packages installed via npm (e.g., React, Express, Electron, Expo, Drizzle ORM, PDF.js, Lucide, Tailwind CSS) remain licensed under their respective upstream open-source licenses (MIT, Apache-2.0, BSD, ISC, etc.).

### 2. Hospital & Healthcare Facility Licenses

| License Tier | Price Reference | Who It Is For | Key Rights Included |
| :--- | :--- | :--- | :--- |
| **Community Hospital (Free)** | **$0 / mo** (`0 XAF`) | Independent clinics & community hospitals | Full core clinical forms library, 20-language forms & ISO 216 PDF export, SHA-256 QR verification, hash-chained audit trail, offline PWA sync |
| **Multi-Campus Clinical Pro** | **$149 / mo** (`90,000 XAF`) | Growing & multi-branch hospitals | Multi-campus tenant isolation, unlimited staff seats, unlimited Vault OCR, Custom Template Studio, e-Signatures, Hospital Seal Studio, priority SMTP/PKI signing |
| **National Health Network** | **$399 / mo** (`240,000 XAF`) | Regional/district hospital networks & ministries | Unlimited campuses/departments/clinicians, custom MoH/MINSANTE & DHIS2 reporting, dedicated legal hold & ROI governance, 24/7 clinical deployment SLA |

### 3. Desktop Edition 1-Year Cryptographic License (`.opeslic`)

- **Standard:** `OPES-DESKTOP-LICENSE` signed offline with **Ed25519** by the **OPES CDMS License Authority**.
- **Validity:** **1 year (365 days)** per issued certificate, optionally bound to a **workstation hardware fingerprint**.
- **Offline Verification:** Verified locally inside the desktop app using the embedded public key (`keys/license-public-key.pem`) — **no internet connection required** for day-to-day verification.
- **Tamper & Clock Checks:** Detects invalid signatures, revoked license IDs (when synced), mismatched fingerprints, and abnormal backward clock drift.
- **Data Access Guarantee on Expiry:** If a desktop license expires, **existing patient records are never locked away** — they remain accessible in **read-only export mode** so hospitals retain continuous access to clinical history.

### 4. Developer Forms API & EMR/IHIS OEM Licenses

| API / OEM Tier | Monthly Price Reference | Annual Discount | Included Quotas & Rights |
| :--- | :--- | :--- | :--- |
| **Developer Sandbox** | **$0 / mo** | — | 5,000 API calls, 100 renders, 25 curated forms, 2 languages, CSS/Embed SDK (with OPES attribution) |
| **Clinic EMR Starter** | **$99 / mo** (`60,000 XAF`) | 20% | 100,000 calls, 2,500 renders, all 1,560 standardized forms, 6 languages, LOINC/ICD-10, CDS & FHIR R4, webhooks, 99.5% SLA |
| **IHIS & Multi-Hospital SaaS** | **$349 / mo** (`210,000 XAF`) | 20% | 500,000 calls, 15,000 renders, **100% white-label** (no OPES badge), all 20 languages, DHIS2 export, 99.9% SLA |
| **National Health & EMR OEM** | **$1,250 / mo** (`750,000 XAF`) | 25% | 5,000,000 calls, 100,000 renders, **OEM sub-key resale** to hospital clients, air-gapped bundles, HIPAA/GDPR BAA, 99.95% dedicated SLA |

### 5. Clinical Research Suite (EDC + eTMF) Licenses

| Research Tier | Monthly Price Reference | Scope & Rights |
| :--- | :--- | :--- |
| **Academic & NGO Study Starter** | **$299 / mo** (`180,000 XAF`) | Up to 2 active studies, 5 sites, 1,000 subjects; 88 eCRFs + DIA eTMF Zones 01–11; Gap Scanner, eSource bridge, offline PWA, CDISC ODM/SDTM export |
| **Clinical Trial Pro (EDC + eTMF)** | **$699 / mo** (`420,000 XAF`) | Up to 10 studies, 50 sites, 15,000 subjects; 21 CFR Part 11 / ICH-GCP E6(R3) signatures, edit checks, SAE 24h alerts, inspector read-only mode, DB lock |
| **Sponsor & CRO Enterprise Suite** | **$1,899 / mo** (`1,140,000 XAF`) | Unlimited studies/sites/subjects; multi-sponsor isolation, custom eCRF Studio, CSV Validation Pack (IQ/OQ/PQ), HIPAA/GDPR BAA, 24/7 SLA |

*(Pricing references shown above reflect the default schedules configured in the platform codebase and may be customized under formal institutional or ministry agreements with OPES Health Systems.)*

---

## How OPES CDMS Can Be Used

### Permitted Use Cases
1. **Hospitals & Outpatient Clinics:** Standardize intake, admission, consultation, surgical, maternity, nursing, lab, imaging, pharmacy, discharge, and billing forms across every department — online or offline.
2. **Low-Connectivity & Rural Facilities:** Run **OPES CDMS Desktop** standalone with SQLite, local PIN-protected staff accounts, LAN document collaboration, and thermal/A4 receipt & voucher printing, syncing periodically when internet is available.
3. **Diagnostic Labs & Official Certificate Issuers:** Issue lab reports, medical fitness certificates, birth certificates, and referral packets embedded with tamper-evident **QR verification codes** that embassies, employers, and insurers can verify immediately.
4. **EMR / IHIS / LIMS Software Vendors:** Embed OPES templates, color coding, FHIR R4 mapping, and CDS rules inside your own software through the **Developer Forms API** or **White-Label OEM** license.
5. **Universities, NGOs & Clinical Trials:** Capture eCRFs offline, manage DIA v3.3.1 eTMF trial binders, track IRB/GCP expiries, and run inspection-ready audits.
6. **Ministries of Health & Hospital Networks:** Standardize national registers, WHO IDSR surveillance, DHIS2 reporting, and multi-campus compliance governance.

### Prohibited Uses
- Using OPES CDMS to forge, alter, or misrepresent official medical records, laboratory results, prescriptions, or verification seals.
- Circumventing, cracking, or redistributing Ed25519 `.opeslic` license certificates or private signing keys.
- Reselling or rebranding the software or template library commercially without an active **White-Label** or **OEM** agreement from **OPES Health Systems**.
- Violating applicable patient privacy and healthcare data protection laws (e.g., HIPAA, GDPR, national MoH regulations) during deployment.

### Clinical Responsibility Notice
OPES CDMS is a clinical documentation, verification, and workflow platform. Clinical judgment, patient care decisions, regulatory filings, and local medical-legal compliance remain the responsibility of licensed healthcare professionals and deploying institutions.

---

## Repository Structure & Tech Stack

```text
Opes-CDMS/
├── src/
│   ├── components/       # React UI views (Workspace, Downloads, Pricing, Portals, Admin, Research)
│   ├── server/           # Express API routes (14 route modules), CDS/FHIR, licensing, sync
│   ├── shared/           # Shared schemas, types, API plans, Research Suite definitions
│   ├── db/               # Drizzle ORM schema & PostgreSQL config
│   ├── hooks/            # React hooks (PWA install, etc.)
│   └── lib/              # Helpers & clinical HTML/PDF renderers
├── desktop-app/          # Electron 33 offline-first desktop app (v1.0.6)
│   ├── electron/         # Main process, preload, SQLite store, Ed25519 license, AES-256-GCM LAN peer
│   ├── renderer/         # Studio, catalog, collaboration, print/thermal UI (EN/FR i18n)
│   ├── seed/             # Bundled 1,560-template / 31-department catalog JSON
│   └── scripts/          # Automated desktop verification suite (verify-desktop.cjs)
├── expo-app/             # Native iOS & Android mobile app (Expo SDK 52 / React Native 0.76)
├── docs/                 # PRD, architecture, technical specs, desktop blueprint, white paper, runbook
├── tests/                # Vitest unit, integration & platform audit suites
├── deploy/               # Deployment configuration & infrastructure files
├── .github/workflows/    # CI & multi-platform Desktop release workflows
├── server.ts             # Full-stack Express + Vite dev/prod entry point
├── Dockerfile            # Container build definition
└── docker-compose.yml    # Local/self-hosted container orchestration
```

---

## Quick Start & Development

### Web, API & PWA
```bash
npm install
cp .env.example .env      # Configure database, auth, and server secrets (never commit .env)
npm run dev               # Start full-stack Express + Vite server on port 3000
npm run build             # Production Vite build
npm run lint              # TypeScript type-check (tsc --noEmit)
npm run i18n:audit        # Verify all 20 UI/SEO languages
npm test                  # Run Vitest unit & catalog suites (auto-skips live DB E2E when DATABASE_URL is unset)
```

### Desktop Edition (`desktop-app/`)
*Native SQLite prerequisite for local builds & CI:* **Python 3.11 + `setuptools`** (for `node-gyp` / `@electron/rebuild` compiling `better-sqlite3` under Node.js 22 / Electron 33).

```bash
cd desktop-app
npm install
npm run verify            # Verify 1,560-form catalog, auto-upgrade merge, IPC channels, DOM IDs, i18n & AES-256-GCM
npm start                 # Launch Electron desktop app locally
npm run rebuild           # Compile better-sqlite3 for Electron 33 ABI
npm run dist:win          # Build Windows NSIS installer & portable .exe
npm run dist:mac          # Build macOS .dmg & .zip
npm run dist:linux        # Build Linux .AppImage & .deb
```

### Mobile Edition (`expo-app/`)
```bash
cd expo-app
npm install --legacy-peer-deps
npm run typecheck         # TypeScript verification
npm start                 # Launch Expo dev server
npm run build:preview     # Build preview binaries via EAS
npm run build:production  # Build store-ready binaries via EAS
```

### GitHub Actions CI & Releases
- `.github/workflows/ci.yml` — Runs on every push/PR to `main`/`master`: TypeScript check, Vitest catalog/security/unit suites, 20-language i18n audit, Vite production build, Desktop verification (`verify-desktop.cjs`), and Expo Mobile TypeScript check.
- `.github/workflows/desktop-release.yml` — Builds signed/unsigned Windows (`.exe`), macOS (`.dmg`, `.zip`), and Linux (`.AppImage`, `.deb`) Desktop installers using Python 3.11 + `setuptools`, generates `SHA256SUMS.txt`, and publishes to GitHub Releases.

---

## Documentation Index

- [`docs/01_PROJECT_PRD.md`](./docs/01_PROJECT_PRD.md) — Product Requirements Document
- [`docs/02_ARCHITECTURE_AND_FRAMEWORK.md`](./docs/02_ARCHITECTURE_AND_FRAMEWORK.md) — System Architecture & Framework
- [`docs/03_TECHNICAL_SPECIFICATIONS.md`](./docs/03_TECHNICAL_SPECIFICATIONS.md) — Technical Specifications
- [`docs/DESKTOP_APP_ARCHITECTURE_AND_DESIGN.md`](./docs/DESKTOP_APP_ARCHITECTURE_AND_DESIGN.md) — Desktop Edition Architecture
- [`docs/OPES_CDMS_WHITE_PAPER.md`](./docs/OPES_CDMS_WHITE_PAPER.md) — OPES CDMS White Paper
- [`docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md`](./docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md) — Production Deployment Runbook
- [`DEPLOYMENT.md`](./DEPLOYMENT.md) — Deployment Guide

---

## Attribution, Trademarks & Contact

- **Built by:** **OPES Health Systems**
- **Product:** **OPES CDMS** (Clinical Document Management System)
- **Trademark Notice:** "OPES Health Systems", "OPES CDMS", and the official OPES CDMS Seal are trademarks of **OPES Health Systems**.
- **Licensing, OEM, Enterprise & Support Inquiries:** [contact@opeshealthsystems.com](mailto:contact@opeshealthsystems.com)
- **Websites:** [https://opeshealthsystems.com](https://opeshealthsystems.com) · [https://opescdms.com](https://opescdms.com)

---

<p align="center">
  <strong>© 2025–2026 OPES Health Systems. All rights reserved.</strong><br/>
  Built with care for hospitals, clinics, laboratories, researchers, and public health systems worldwide.
</p>
