# OPES CDMS Desktop v1.3.0

**Powered by OPES Health Systems** · [opeshealthsystems.com](https://opeshealthsystems.com) · Sync portal: [opescdms.com](https://opescdms.com) · Rollout guide: [`HOSPITAL_DEPLOYMENT_GUIDE.md`](./HOSPITAL_DEPLOYMENT_GUIDE.md)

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

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl` + `K` | Open Quick Search palette (forms, saved documents, panels) |
| `/` | Focus search input inside the active workspace panel |
| `Ctrl` + `S` | Save & Ed25519-sign the active document locally |
| `Ctrl` + `P` | Print the active A4 form, certificate, or thermal receipt |
| `Ctrl` + `Z` / `Ctrl` + `Y` | Undo / Redo layout changes in Document Studio |
| `Esc` | Close active modal dialog, dropdown, or print preview overlay |

## Hospital LAN Ports & Firewall Guide

Allow these **local subnet only** ports on Windows Defender Firewall / hospital VLAN ACLs:

- **UDP `41234`:** Automatic LAN workstation discovery across computers on the same Wi-Fi or Ethernet subnet.
- **TCP `47821`:** Encrypted AES-256-GCM + HMAC-SHA256 peer-to-peer document sync, Shared Folder queue, and same-network Mobile QR handoff.
- If computers sit on separate VLANs, use **LAN Hub → Manual Pair & Sync by IP Address** with the host workstation's private IP, port `47821`, and 6-digit pairing code.

## Local Backup & Recovery Workflow

- **One-click JSON backup:** Click **Backup JSON** on the Dashboard or **Export Offline Backup (.json)** in **Trust & Audit**.
- **Scheduled encrypted snapshots:** Configure automatic AES-256-GCM snapshots every 1h, 8h (per shift), or 24h inside **Trust & Audit**. Restoring requires two-click inline confirmation.
- **Safe Staff CSV export:** Inside **Hospital Setup**, **Export Staff CSV** exports usernames, full names, roles, and last login timestamps only — PINs and hashes are never exported.

## Hospital IT Rollout Checklist

1. Install OPES CDMS Desktop on each station and confirm `Local SQLite: Ready` on the sign-in screen.
2. Complete **Facility & Workstation Profile** and **Hospital Branding Studio** (logo, colors, round seal, letterhead, and print density defaults).
3. Create local offline Username & PIN accounts for each of the 18 hospital roles and keep a safe Staff CSV export for IT records.
4. Pair same-network computers in **LAN Hub** and verify one test form prints cleanly to A4 or 80mm/58mm thermal paper.
5. Run `npm run verify` when validating a custom build before packaging installers.

## Key Architecture Notes

- **Offline Onboarding Wizard & 7-Day Rule:** Start offline immediately; sync and verify at `https://opescdms.com` within 7 days to back up records safely. Existing records stay readable and exportable even after Day 7 or license expiry.
- **Signed Auto-Updates:** Ed25519-verified release checks and SHA-256-verified clinical form catalog updates (`Sync & License → Software & Form Catalog Updates`).
- **Pure CDMS Scope (ADR-007):** This desktop app contains **ZERO EMR features**. All EMR/clinical operations modules live separately in **`../desktop-emr-app/`** (**OPES EMR Desktop**).
- **Support & Contact:** `contact@opeshealthsystems.com` · `+237 670 41 62 38` · `Bonamousadi, Douala, Cameroon`
