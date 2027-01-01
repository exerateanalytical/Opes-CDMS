# OPES CDMS Desktop v1.2.0

**Powered by OPES Health Systems** · [opeshealthsystems.com](https://opeshealthsystems.com) · Sync portal: [opescdms.com](https://opescdms.com)

This package contains the full offline-first **OPES CDMS Desktop** application pre-seeded with **1,560+ clinical form templates** across **31 departments**, local **SQLite** database, **7-day verification & sync**, **same-network LAN collaboration** (Desktop ↔ Desktop and Mobile ↔ Desktop), **Ed25519 1-year licensing**, and **signed auto-updates**.

## Quick Start (Double-Click Setup)

Extract this `.zip` folder first, then double-click the launcher for your computer:

- **Windows:** `Install-OPES-CDMS-Windows.bat` (installs runtime, seeds local SQLite, creates an **OPES CDMS** Desktop shortcut, and launches)
- **macOS:** `Install-OPES-CDMS-Mac.command` (installs runtime, seeds local SQLite, and launches)
- **Linux:** `./install-opes-cdms-linux.sh` (installs runtime, adds **OPES CDMS** to your app menu, and launches)

> **Want a zero-setup instant desktop app right now?** Open **https://opescdms.com** (or your hosted OPES CDMS link) in Chrome or Edge and click **Install App** in the Desktop Hub or address bar — it installs immediately as a standalone desktop window with offline caching and no `.zip` or Node.js required.

## Building Signed OS Installers (`.exe`, `.dmg`, `.AppImage`, `.deb`)

For hospital-wide rollout without Node.js on staff computers, run the included `.github/workflows/desktop-release.yml` workflow on GitHub Actions (or run locally per OS):

```bash
npm install
npm run rebuild
npm run dist:win     # Windows NSIS installer (.exe) + latest.yml auto-update feed
npm run dist:mac     # macOS disk image (.dmg) + latest-mac.yml auto-update feed
npm run dist:linux   # Linux AppImage & .deb + latest-linux.yml auto-update feed
```

## Key Features Included
- **Offline Onboarding Wizard & 7-Day Rule:** Start offline immediately; sync and verify at `https://opescdms.com` within 7 days to back up records safely. Existing records stay readable and exportable even after Day 7 or license expiry.
- **Same-Network Offline LAN Collaboration:** Automatic UDP discovery on port `41234` and HMAC-SHA256 authenticated peer sync on port `47821` between OPES Desktop computers and the OPES Mobile app.
- **Signed Auto-Updates:** Ed25519-verified release checks and SHA-256-verified clinical form catalog updates (`Sync & License → Software & Form Catalog Updates`).
- **Pure CDMS Scope (ADR-007):** This desktop app contains **ZERO EMR features**. All EMR/clinical operations modules (Patients & Chart Timeline, Cashier Shifts POS, Pharmacy Dispensing, Lab/LIS, LAN Ward Alerts, Specialty Records) live separately in **`../desktop-emr-app/`** (**OPES EMR Desktop**).
- **Support & Contact:** `contact@opeshealthsystems.com` · `+237 670 41 62 38` · `Bonamousadi, Douala, Cameroon`
