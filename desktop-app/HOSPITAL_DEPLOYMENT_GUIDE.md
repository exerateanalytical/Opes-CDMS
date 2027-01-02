# OPES CDMS Desktop v1.3.0 — Hospital IT Rollout & Deployment Guide

**Pure Clinical Document Management System (ADR-007)** — Zero EMR features, 100% offline-first local SQLite database with **1,560 bundled clinical forms** across **31 departments**, optional LAN sync, and optional cloud backup.

---

## 1. Pre-Deployment Verification (Run Once on Build Machine)

Before copying installers to hospital computers, run:

```bash
cd desktop-app
node deploy-helpers/preflight-check.cjs
npm run verify
```

Both checks must report **PASS** (confirming version sync `1.3.0`, intact `seed/templates-catalog.json`, license public key, icons, RBAC/PIN-lockout guards, backup mirror IPC, and strict CSP).

---

## 2. Installing on Hospital Workstations

### A. Windows 10 / 11 Shared Ward & Reception PCs (All-Users Install)
Build artifact: `release/OPES-CDMS-Setup-1.3.0-x64.exe` (`perMachine: true` — installs into `C:\Program Files\OPES CDMS` for all Windows user accounts).

- **Interactive setup:** Double-click `OPES-CDMS-Setup-1.3.0-x64.exe` and accept the administrator prompt.
- **Silent IT mass deployment (PowerShell / SCCM / Intune / GPO):**
  ```powershell
  .\OPES-CDMS-Setup-1.3.0-x64.exe /S /allusers
  ```
- **Unsigned installer Windows SmartScreen notice (`Unknown publisher`):**
  1. Verify the file checksum against `SHA256SUMS.txt` in PowerShell:
     ```powershell
     Get-FileHash .\OPES-CDMS-Setup-1.3.0-x64.exe -Algorithm SHA256
     ```
  2. On a standalone PC, click **More info → Run anyway**, or clear the download Mark-of-the-Web flag first:
     ```powershell
     Unblock-File .\OPES-CDMS-Setup-1.3.0-x64.exe
     ```
  3. **Remove SmartScreen permanently across all hospital PCs (Recommended):** Sign the `.exe` builds with **Microsoft Azure Trusted Signing** or an Authenticode `.pfx` certificate using the bundled helper script:
     ```powershell
     .\deploy-helpers\sign-windows.ps1 -TargetDir .\release -PfxPath C:\certs\opes.pfx -PfxPassword $env:CSC_KEY_PASSWORD
     ```

### B. Low-Spec Older Windows PCs (Portable Executable)
Build artifact: `release/OPES-CDMS-Portable-1.3.0-x64.exe`
- Copy to a fixed local folder (e.g., `C:\OPES-CDMS\`) or encrypted USB drive. No admin rights required.
- Data is stored locally in the user's AppData profile (`opes-cdms-local.db`) and stays intact when replacing the `.exe` with a newer version.

### C. macOS Computers (Doctors & Directors)
Build artifact: `release/OPES-CDMS-1.3.0-arm64.dmg` (or `x64.dmg`)
- Drag **OPES CDMS** into `/Applications`.
- **Unsigned app Gatekeeper bypass (first launch only):** Right-click **OPES CDMS.app → Open → Open**, or run:
  ```bash
  xattr -dr com.apple.quarantine "/Applications/OPES CDMS.app"
  ```

---

## 3. Hospital LAN Ports & Firewall Checklist

Allow **local subnet traffic only** (never expose these ports to the public internet):

| Port | Protocol | Purpose | Scope |
| --- | --- | --- | --- |
| `41234` | **UDP** | Automatic workstation discovery on same Wi-Fi / Ethernet | LocalSubnet / Private |
| `47821` | **TCP** | AES-256-GCM peer sync, Shared Folder queue & Mobile QR handoff | LocalSubnet / Private |

Optional helper scripts (run explicitly by IT only if firewalls block LAN discovery):
- **Windows (Admin PowerShell):** `.\deploy-helpers\open-firewall-windows.ps1`
- **Linux (sudo):** `sudo ./deploy-helpers/open-firewall-linux.sh 192.168.1.0/24`

### Multi-VLAN / Segmented Hospital Networks
If departments sit on separate VLANs where UDP broadcast discovery does not cross routers:
1. Open **LAN Hub → This Workstation LAN Hub & 6-Digit Pairing Code** on the host computer.
2. On the client workstation, enter the host's **private IP**, port **`47821`**, and **6-digit pairing code** inside **Manual Pair & Sync by IP Address**.
3. Ensure your core switch ACL permits TCP `47821` between clinical VLANs.

---

## 4. Shared Workstation Security & RBAC

- **10-Minute Idle Auto-Lock:** Workstations automatically lock back to the PIN sign-in screen after 10 minutes of inactivity so the next staff member never signs under the previous clinician's account.
- **PIN Brute-Force Lockout:** 5 consecutive failed PIN attempts temporarily lock the account for a cooldown window and log the event in the tamper-evident SHA-256 audit chain.
- **Admin Role Guards (RBAC):** The following actions require an Administrator / Medical Director / IT Admin account once initial setup is complete:
  - Creating, resetting, or deleting other staff accounts & PINs
  - Restoring or importing offline/encrypted backups
  - Changing Hospital Branding, Logo, Round Seal & Letterhead settings

---

## 5. Disaster Recovery: Local Encrypted Backups + NAS / USB Mirror

1. Open **Trust & Audit → Scheduled Encrypted Backups (AES-256-GCM)**.
2. Set interval to **Every 8 hours (Per Shift)** or **Every 24 hours (Daily)**.
3. Click **Select Mirror Folder (NAS / USB)** to choose a mapped hospital network share (e.g., `\\HOSPITAL-NAS\OPES-Backups` or `Z:\OPES-Backups`) or dedicated backup USB drive.
4. Every scheduled or manual encrypted snapshot is written locally AND copied automatically to the mirror folder (with non-fatal warning if the drive is temporarily unplugged).
5. **Quarterly Restore Drill:** Use **Inspect Backup JSON** (read-only) to confirm snapshot counts and integrity without touching live data.

---

## 6. Printer Setup (A4 Office + 80mm / 58mm Thermal Receipts)

- **A4 / A5 / Letter Office Printers:** Select the printer in the OS print dialog, choose **100% scale / Actual size**, and disable browser headers/footers.
- **80mm / 58mm Thermal Receipt Counters:** Set the thermal driver roll width to `80mm` or `58mm`, margins to `None / Minimum`, and test using **Hospital Setup → Print Test & QR Verification Page**.
- Verify the printed QR code scans offline on any phone camera or inside **Trust & Audit → Offline Verifier**.

---

## 7. Per-Computer Rollout Checklist

- [ ] Installer deployed (`perMachine` on shared Windows PCs) and app launches to sign-in gate
- [ ] `Local SQLite: Ready` shown on first launch (1,560 forms / 31 departments seeded)
- [ ] **Hospital Setup Checklist** completed (Facility Profile, Branding/Seal, Staff PINs, Printer Test, LAN Ready, First Backup)
- [ ] LAN Hub pairing confirmed (or manual IP/port `47821` documented for VLAN desks)
- [ ] Encrypted backup schedule + NAS/USB mirror folder verified
- [ ] One A4 form and (if cash desk) one 80mm/58mm receipt printed cleanly with scannable QR code
- [ ] Safe **Export Staff CSV** saved to IT records (never contains PINs or password hashes)

---

**Support:** `contact@opeshealthsystems.com` · `+237 670 41 62 38` · `Bonamousadi, Douala, Cameroon`
