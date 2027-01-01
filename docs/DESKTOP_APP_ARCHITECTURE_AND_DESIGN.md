# OPES CDMS Desktop App — Architecture, Layout, Onboarding & LAN Collaboration Design

**Product:** OPES CDMS Desktop Edition (v1.0.5)  
**Powered by:** OPES Health Systems (`https://opeshealthsystems.com`)  
**Canonical Online Sync Endpoint:** `https://opescdms.com`  
**Contact:** `contact@opeshealthsystems.com` · `+237 670 41 62 38` · Bonamousadi, Douala, Cameroon  

---

## 1. Visual Design System & Branding

| Token | Hex / Value | Usage |
| :--- | :--- | :--- |
| Deep Clinical Navy | `#0B2239` | Splash screen, left login panel, desktop sidebar chrome |
| Primary Action Navy | `#0F2942` | Primary CTAs, headings, active tabs, selected borders |
| Action Navy Hover | `#173A5C` | Hover state for primary buttons |
| Clinical Teal Accent | `#0F6B66` | Online sync CTA, secondary clinical icons, verified indicators |
| Soft Teal Progress | `#3BA89C` | Splash loading bar, online indicator on dark navy |
| Canvas | `#FFFFFF` | Main workspace canvas, login form pane, printable sheets |
| Structural Surface | `#F8FAFC` | Info boxes, table headers, bottom status strip |
| Hairline Border | `#E2E8F0` | Single-elevation flat dividers (no nested card shadows) |
| Primary Ink / Muted | `#0F172A` / `#64748B` | WCAG AA+ body text and quiet metadata |

**Typography:** Single font family **`Inter`** across the entire desktop app (`tabular-nums` for IDs, ports, seat counts, and dates — zero monospace fallback). `16px` base scale, `19px` section headings, opaque pure-white built-glass workspace, deep blue-black glass sidebar and login stage.  
**Product Scope Rule (ADR-007 — NON-NEGOTIABLE):** **OPES CDMS Desktop (`desktop-app/`) is strictly a pure CDMS with ZERO EMR features.** Patients & Chart Timeline, Cashier Shifts POS/Z-Reports, Pharmacy Dispensing/Stock, Lab Results/LIS, LAN Ward Alerts, and Specialty Clinical Records are stripped from `desktop-app/` and moved to the separate standalone **`desktop-emr-app/`** (`com.opeshealth.emr.desktop`).  
**Attribution:** Every launch splash, login screen, desktop sidebar, and About & Contact page displays **Powered by OPES Health Systems**.

---

## 2. Desktop Window Layout & Navigation Flow

```text
Launch (Splash Window: 560×390 frameless #0B2239)
  └─ Seeds bundled SQLite DB (1,560 forms / 31 depts) + checks Ed25519 license
       ├─ First Launch? ──► 3-Step Offline Onboarding Wizard
       │                     (Hospital, Admin Email, LAN Toggle, 7-Day Sync Notice)
       └─ Returning User? ─► Split-Screen Login (44% Brand / 56% Auth)
                             • Sign in & sync via opescdms.com
                             • Open Offline Workspace immediately
                             • Import 1-Year License (.opeslic)
                                └─► Main Workstation Shell (1280×820, min 960×640)
                                      ├─ Left Rail (248px, #0B2239):
                                      │    • Form Library
                                      │    • Offline Drafts
                                      │    • Local Network (LAN)
                                      │    • Sync & License
                                      │    • About & Contact
                                      │    • 7-Day Verification status + Sync button
                                      ├─ Main Canvas (#FFFFFF, scrollable)
                                      └─ Quiet Bottom Status Strip (30px, #F8FAFC)
```

---

## 3. Native Desktop Functionalities

| Capability | Current v1.0.5 Implementation | Planned Production Hardening |
| :--- | :--- | :--- |
| **Offline Database** | Embedded `better-sqlite3` (WAL mode) seeded automatically from `seed/templates-catalog.json` | Optional **SQLCipher** AES-256 encryption at rest with OS keychain-protected key |
| **Native Splash Screen** | Frameless centered OS window (`electron/splash.html`) using local bundled assets | Same asset synced with Windows/macOS installer splash |
| **Tamper-Evident Local Audit** | SHA-256 hash-chained `audit_events` table mirroring server chain | Upload local chain digest on every online sync to `opescdms.com` |
| **1-Year Offline Licensing** | Ed25519 `.opeslic` verification (`electron/license.cjs`) + monotonic `last_seen_utc` clock-rollback check + read-only export preservation | OS Keychain backup (`keytar`/SafeStorage) for monotonic clock anchor |
| **Security Isolation** | `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP | Code signing (Windows EV / macOS Developer ID notarization) |
| **Printing & PDF Export** | Native Chromium print / PDF dialog ready for A4/A5 clinical sheets | Silent ward printer profile & ZPL wristband label printing |
| **System Tray & Auto-Update** | Desktop release workflow via `.github/workflows/desktop-release.yml` | Signed `electron-updater` delta updates + tray quick-capture |
| **Watched Folder Ingestion** | Ready to mirror `DMS_WATCH_DIR` scanner pattern | Local scanner drop-folder daemon feeding offline OCR queue |

---

## 4. Offline Onboarding Guide & 7-Day Verification Rule

1. **Day 1 — Install & Launch Offline**: Open OPES CDMS Desktop. The bundled SQLite database seeds all **1,560 clinical & hospital forms** automatically without internet.
2. **Complete Onboarding Wizard**: Enter Hospital Name, Campus/Ward, Administrator Name, Administrator Email, and toggle **Local Network (LAN) Collaboration**. A random **6-digit pairing code** and cluster key are generated automatically.
3. **Start Working Immediately**: Clinicians browse forms, save offline drafts, collaborate with nearby computers and mobile apps over hospital Wi-Fi, and print/export records.
4. **7-Day Safety Check-In (`https://opescdms.com`)**:
   - **Days 1–6**: Calm countdown shown in the sidebar and login screen (`Unverified offline trial · verify & sync within X days`).
   - **Day 7+ (if unverified)**: Switches to **Read-Only + Sync to Verify** mode—existing records remain fully readable and exportable (clinics are **never** locked out of patient data), and new edits resume the moment they sign in & verify at `https://opescdms.com`.
   - **Verified Accounts**: Resets the 7-day backup check-in reminder automatically every time they sync online.

---

## 5. Hospital Online Onboarding (Instant Start)

Hospitals with internet access can onboard directly via `POST /api/v1/desktop/onboard-hospital` (or the **Onboarding & 7-Day Sync** tab in `/desktop`):
- Captures Hospital Name, Facility Category, Country, Admin Name, Admin Email, Estimated Workstations, and LAN toggle.
- Returns immediately:
  1. Sync portal configuration (`https://opescdms.com`)
  2. Signed **`.opeslic` certificate** (365-day annual certificate when issued by a signed-in Admin; 7-day verification certificate for self-service start pending email/account verification)
  3. **6-digit LAN Pairing Code** + QR payload (`OPES-LAN-PAIR`) so additional desktops and the mobile app can join the same hospital Wi-Fi cluster immediately.

---

## 6. Same-Network Offline Collaboration (Desktop ↔ Desktop & Mobile ↔ Desktop)

Zero internet required. Only **paired devices belonging to the same hospital** can read or exchange records.

| Layer | Desktop ↔ Desktop (`desktop-app/electron/lan-peer.cjs`) | Mobile ↔ Desktop (`expo-app/src/lib/lanPeerClient.ts`) |
| :--- | :--- | :--- |
| **Discovery** | UDP broadcast beacon on port **`41234`** every 5s (`OPES-LAN-BEACON-V1` — contains device name, hospital hash, port; **never patient data**) | Connects to discovered desktop IP (`.local` or private RFC-1918 IPv4 only) or scans QR pairing payload |
| **Pairing** | `POST /lan/pair` validates the 6-digit hospital pairing code and exchanges the cluster key | Same `POST /lan/pair` handshake; stores credentials in `expo-secure-store` |
| **Authenticated Sync** | Local HTTP server on port **`47821`** (`/lan/sync/push`, `/lan/sync/pull`). Every PHI request requires `X-OPES-LAN-TS`, `X-OPES-LAN-NONCE`, and `X-OPES-LAN-SIG` (**HMAC-SHA256**, ±5 min replay window) | Identical HMAC-SHA256 signed `push`/`pull` contract using WebCrypto `SubtleCrypto` |
| **Conflict Handling** | Compares `updatedAt` timestamps; newer local copies are preserved and reported as conflicts rather than silently overwritten | Same conflict-reporting contract |
| **Cloud Relay** | As soon as **any one** paired computer reconnects to the internet and syncs to `https://opescdms.com`, all LAN-merged records back up automatically | Mobile also supports direct HTTPS sync to `https://opescdms.com` when cellular/Wi-Fi returns |

---

## 7. Support & Contact — OPES Health Systems

- **Organization:** OPES Health Systems
- **Email:** `contact@opeshealthsystems.com`
- **Phone / WhatsApp:** `+237 670 41 62 38`
- **Location:** Bonamousadi, Douala, Cameroon
- **Organization Website:** `https://opeshealthsystems.com`
- **Platform Sync Portal:** `https://opescdms.com`
