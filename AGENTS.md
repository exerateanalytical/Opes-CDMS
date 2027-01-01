# OPES CDMS — Mandatory Engineering Rules & Product Boundary

> **HARD RULE — NEVER VIOLATE (ADR-007 / Pure CDMS Mandate):**
> **OPES CDMS is strictly a Clinical Document Management System (CDMS). NO EMR features are allowed in `desktop-app/` (OPES CDMS Desktop) or enabled by default on the web platform.**

## 1. Strict Product Separation

| Product | Directory / App ID | Scope | Allowed Features |
| :--- | :--- | :--- | :--- |
| **OPES CDMS Desktop** | `desktop-app/` (`com.opescdms.desktop`) | **Pure CDMS ONLY** | Structured forms catalog (1,560+), document editor/fill/preview/print (1:1 web parity), A4/thermal receipt & proforma *document templates*, Document Studio, Ed25519 seals & QR verification, SHA-256 audit chain, encrypted backups, Shared Folder routing/printing, LAN & Collaboration Hub (document sync & mobile QR handoff), Branding & Letterhead, Roles/Setup, AI Document Governance Assist, Reports & Analytics. |
| **OPES EMR Desktop** | `desktop-emr-app/` (`com.opeshealth.emr.desktop`) | **Separate EMR Application** | Patient directory & longitudinal chart timeline, duplicate MRN checks, Cashier Shifts / POS / Mobile Money Z-Reports, Pharmacy inventory & dispensing / stock deduction, Laboratory Results / LIS workbench & reference-range flags, LAN Ward Messaging & STAT/Urgent clinical alerts, Specialty Clinical Records (OR, Radiology, Blood Bank, etc.). |
| **OPES CDMS Web** | `src/` | **Pure CDMS by default** | All 6 optional care/EMR flags (`careWardOpsEnabled`, `carePharmacyEnabled`, `careLabLisEnabled`, `careScheduleEnabled`, `careMessagingEnabled`, `careRcmBillingEnabled`) MUST remain **`false`** by default. |

## 2. Forbidden Inside `desktop-app/` (Automated Guard Enforced)
The following MUST NOT exist in `desktop-app/` (enforced by `node desktop-app/scripts/verify-desktop.cjs`):
- UI panels / nav buttons: `panelPatients`, `panelPharmacy`, `panelLab`, `panelLanchat`, `tabPatientsBtn`, `tabPharmacyBtn`, `tabLabBtn`, `tabLanchatBtn`, `shiftOpenForm`, `shiftTxForm`, `shiftCloseForm`
- Preload / IPC channels: `opes:patients-*`, `opes:pharmacy-*`, `opes:lab-*`, `opes:cashier-*`, `opes:lan-chat-*`, `opes:specialty-*`, `opes:sync-ops`, `opes:list-ops-conflicts`
- SQLite metadata stores: `offline_patients_v1`, `offline_cashier_shifts_v1`, `offline_pharmacy_inventory_v1`, `offline_pharmacy_dispensations_v1`, `offline_lab_results_v1`, `offline_lan_messages_v1`, `offline_specialty_records_v1`

Any new EMR, patient-charting, pharmacy-dispensing, LIS/lab-result, POS/cashier-shift, bed/ward, eMAR, CPOE, or clinical-messaging feature MUST be placed in **`desktop-emr-app/`**, never inside `desktop-app/`.

## 3. Desktop UI & Design Rules (Non-Negotiable)
- **Single Font Rule:** `Inter` (`--font-ui`) exclusively across the entire desktop app (no monospace fallback; use `font-variant-numeric: tabular-nums` for aligned numbers/IDs).
- **Readable Clinical Scale:** `16px` root base, `19px` section headings, `26–28px` page titles & KPIs.
- **Surfaces:** Opaque pure-white built glass workspace (NOT transparent); deep blue-black glass sidebar and login stage.
- **Form Parity:** Desktop edit canvas and A4 print preview must match Web `ClinicalFormRenderer.tsx`.
- **Navigation Visibility:** Role Focus filtering defaults to `false` so all CDMS modules—including **LAN & Collaboration Hub**—are immediately visible.
- **Strict CSP:** Zero inline styles, zero inline scripts, zero `innerHTML` with untrusted content.
