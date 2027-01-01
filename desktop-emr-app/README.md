# OPES EMR Desktop (`com.opeshealth.emr.desktop`)

**Standalone offline-first EMR & Hospital Clinical Operations desktop application** — separated from **OPES CDMS Desktop** (`../desktop-app/`) per **ADR-007 (Pure CDMS Mandate)**.

## Included EMR Modules (Extracted from OPES CDMS Desktop)
- **Patients & Longitudinal Chart Timeline** — local MRN registry, duplicate patient detection, allergies, ward/unit tracking, and chart timeline.
- **Cashier Shifts / POS / Mobile Money Z-Reports** — shift open, Cash / MTN MoMo / Orange Money / Card / Insurance / Refund transactions, variance tracking, and closeout Z-reports.
- **Pharmacy Inventory & Dispensing** — formulary stock tracking, reorder alerts, and atomic prescription stock deduction.
- **Laboratory Results / LIS Workbench** — CBC/Malaria/Metabolic/LFT panel presets and automatic Low/Normal/High/Critical reference-range flags.
- **LAN Ward Messaging & Urgent Clinical Alerts** — STAT / Urgent ward alert broadcast channels with acknowledgments.
- **Specialty Clinical Records** — OR cases, Radiology orders, Blood Bank, Mortuary, and specialty logs.

## Isolation Guarantee
- Uses its own separate Electron app ID (`com.opeshealth.emr.desktop`) and isolated database (`opes-emr.sqlite`).
- Zero EMR UI, IPC routes, or database stores remain inside `../desktop-app/` (**OPES CDMS Desktop**).

## Files
- `electron/main.cjs` — Electron main process bootstrap.
- `electron/preload.js` — Strict `contextBridge` API for EMR modules (`window.opesEmr`).
- `electron/emr-ipc-handlers.cjs` — IPC handlers for patients, cashier shifts, pharmacy, lab/LIS, LAN ward alerts, and specialty records.
- `electron/emr-db-methods.cjs` — Extracted offline EMR persistence & logic methods.
- `renderer/emr-panels.html` — Extracted verbatim EMR UI panels & Cashier Shift POS markup.
- `renderer/emr-ops.js` — Extracted EMR frontend operations script.
- `renderer/styles.css` — Shared Inter single-font blue-black glass / white built-glass stylesheet.
