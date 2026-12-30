# OPES CDMS — Platform White Paper
**The Universal Clinical Document Management, Consent, Collaboration & Compliance Layer**

**Version:** 2026.2  
**Classification:** Public Product & Architecture White Paper  
**Category:** Clinical Document Management System (CDMS) · Enterprise Health Information Management (HIM) · Regulated Research (EDC/eTMF)

---

## 1. Executive Summary

Hospitals, specialist clinics, diagnostic laboratories, and clinical research organizations face a persistent operational paradox: **most clinical risk, legal exposure, accreditation failure, and administrative delay live in documents—not inside EMR billing screens.** Informed consents go unsigned, paper referral packets get lost between facilities, external insurers wait weeks for redacted medical records, and inspectors demand tamper-evident proof that takes days to assemble.

Forcing facilities to rip and replace an existing Electronic Medical Record (EMR/EHR) to fix document governance fails due to cost, downtime, and clinician burnout.

**OPES CDMS solves this by operating as a sovereign, zero-rip-and-replace Clinical Document, Forms, E-Signature & Compliance Layer** that works:
1. **Alongside any existing EMR/HMS** (Epic, OpenMRS, DHIS2, local hospital systems, or custom software) via FHIR R4, HL7 v2, REST/OpenAPI, Embeddable Form SDK, and the zero-integration **Print-to-OPES Bridge**.
2. **Completely standalone** on paper-heavy wards, clinics, and mobile outreach sites with full offline synchronization and QR-verifiable physical records.

All **optional EMR-style hospital-ops modules** (inpatient ward board, pharmacy dispensing, lab/LIS workbench, outpatient scheduling, SMS hub, and RCM billing) ship **disabled by default** so OPES preserves sharp focus, fast deployment, and zero market cannibalization—while remaining opt-in for facilities without an existing EMR.

---

## 2. Core Architectural Principles

| Principle | How OPES CDMS Delivers It |
| --- | --- |
| **Self-Hosted Sovereign Stack** | Zero mandatory third-party APIs. Includes a native **Ed25519 Cryptographic Timestamp Authority (TSA)**, native **Notification & OTP Dispatch Outbox**, server-side **PDF Redaction Engine**, and real **ZIP + PDF Binder Generator**. |
| **Tamper-Evident Trust by Default** | Every lifecycle event writes to a PostgreSQL advisory-locked, **SHA-256 hash-chained audit ledger** paired with QR verification codes and printable hospital seals. |
| **Zero Rip-and-Replace Interoperability** | Accepts print drops from any desktop PC (`opes-print-bridge.mjs`), embeds white-label forms inside any EMR iframe, and exports FHIR R4 / HL7 v2 / DHIS2 / CDISC bundles. |
| **Offline-First Resilience** | Progressive Web App (PWA) caching, deterministic offline merge resolution, and native Expo mobile workspace built for intermittent hospital connectivity. |
| **Global Clinical Accessibility** | **20 full UI languages**, bilingual side-by-side form rendering and booklets (e.g., EN/FR), and responsive A4/A5/thermal label print engines. |
| **Least-Privilege Governance** | Role-based access control (RBAC), per-document ACLs, department isolation, multi-tenant scoping, Break-the-Glass auditing, and salted scrypt credential/PIN/passcode hashing. |

---

## 3. Complete Platform Module Catalog

### A. Core Clinical Documentation & Form Engine (Always Enabled)

1. **Clinical Template Catalog (1,446+ Standardized Templates · 31 Departments)**
   - Pre-built clinical notes, consents, checklists, assessments, orders, reports, certificates, prescriptions, discharge summaries, and statutory charts across 31 hospital departments.
   - Instant filtering by department, document type, search query, and favorites.
2. **Dynamic Clinical Form Renderer & Bedside Editor**
   - Supports structured sections, signatures, tables, terminology pickers (ICD-10, LOINC, SNOMED CT, RxNorm), clinical safety HUD, macro shortcuts (`Clinical Macros`), and bilingual parallel labels.
3. **Template Studio (No-Code Form Builder)**
   - Create, clone, version, edit, and publish custom institutional templates without writing code, with preview mode and schema validation.
4. **Visit Packets Builder & Cross-Form Validator**
   - Bundle multiple related forms into a single encounter packet, print combined PDFs, and run **cross-form identity consistency & signature completeness checks** (detects MRN/DOB/name mismatches and missing co-signatures before filing) plus autofill extraction.
5. **Hospital Book Designer & Printable Statutory Registers**
   - Design bilingual A5 and 2×A5 patient booklets, consultation cover sheets, admission register ledgers, consultation book ledgers, and MINSANTE-compatible instruction sheets.
6. **Document Lifecycle, Versioning & Visual Diff Engine**
   - Draft → Review → Pending Co-Sign → Finalized → Amended/Addendum → Voided workflows with full snapshot versioning, side-by-side version diff viewer, and bulk co-signature modal protected by salted scrypt signing PINs.
7. **Patient Profiles & Chart Launcher**
   - Longitudinal document timeline, demographics, allergies, trend panels, and one-click chart launching into new forms or packets (without replacing a full inpatient EMR).
8. **Patient QR Intake Queue & Self-Service Portal**
   - Generate waiting-room QR posters for contactless mobile patient intake, convert submitted forms into clinical records with one click, and verify identity via challenge-response codes.

### B. Real-Time Collaboration & Practitioner Form Sharing (Always Enabled)

9. **Live WebSocket Collaboration Rooms (`/ws/collab`)**
   - Simultaneous multi-practitioner form editing with 100ms per-field delta throttling, reconnect delta buffering, exponential backoff reconnect, live presence avatars, active field indicators, and authoritative state resync.
   - Supports both Firebase ID tokens and Ward PIN / staff session tokens, enforcing per-document ACL `VIEW` / `EDIT` permissions directly on WebSocket join and write events.
10. **Threaded Comments, @Mentions & Resolution Filters**
    - Field-anchored and document-level threaded comment replies with `All` / `Open` / `Resolved` filters, inline reply forms, and real-time mention notifications.
11. **Internal Colleague Sharing ("Shared with me")**
    - Share any form directly with colleagues using searchable staff pickers, permission presets (`View`, `Edit`, `Admin`), optional expiry dates, notes, instant revocation, and a dedicated **Shared with me** tab in Records.
12. **External Share Links & E-Signature Gate**
    - Time-bounded external links supporting **salted scrypt passcodes** (verified strictly via HTTP header `X-Share-Passcode`, never URL query strings), **one-time/max view limits**, **download/print restriction toggles**, lifecycle badges, and copyable email/WhatsApp invitation templates.

### C. Compliance & Portability Command Center (Always Enabled — Industry-Leader Layer)

13. **Executive Compliance KPIs, Trends, Digests & Savings Intelligence**
    - Live metrics for unsigned consent exposure, SLA breaches, pending co-signs, active legal holds, retention items due within 90 days, referral acknowledgement rate, and TSA seals issued.
    - **6-week Recharts area trend chart**, conservative **paper/hours/cost savings**, and **scheduled daily + on-demand Executive Compliance Digest PDFs** stamped with Ed25519 TSA seals and dispatched to the native outbox.
14. **One-Click Accreditation & Audit Defense Binders (Real ZIP + PDF) & Retention Cold-Archive**
    - Framework-scoped binders for **JCI**, **ISO 15189**, **MOH / MINSANTE**, **WHO Patient Safety**, and **Legal / Malpractice Defense**.
    - Streams a real downloadable **`.zip` archive** containing a formatted cover-sheet PDF (`pdf-lib`), individual sealed document PDFs, chronological CSV audit trail, legal-hold index, **field-level version diffs (`05_VERSION_DIFFS.json` + `.pdf`)**, **external share & view access logs (`06_SHARE_AND_VIEW_LOGS.csv`)**, and `00_MANIFEST_AND_TSA_CERTIFICATE.json` signed by the OPES Native TSA.
    - **Automated daily Retention Cold-Archive Scheduler** (with dry-run preview) that transitions expired records to `COLD_ARCHIVED` while strictly skipping any record under active Legal Hold.
15. **Release of Information (ROI) Desk & Permanent PDF Redaction Studio**
    - Full workflow tracking from intake to fulfillment with a **mandatory 5-item privacy & redaction checklist gate** before release approval.
    - Delivery controls for passcode hashing, expiry windows, fee status (`Waived` / `Pending` / `Paid`), and a **public external delivery & receipt portal (`?roi=`)**.
    - **True Server-Side PDF Redaction Engine (`pdf-lib`)** that permanently burns opaque black redaction masks into PDF content streams, strips identifying metadata, records pre/post SHA-256 hashes, and stamps an Ed25519 TSA proof.
16. **Multi-Party Sequential Signing Envelopes & Completion Certificates**
    - Launch ordered signing flows (Patient → Guardian/Witness → Attending → Department Head) with optional **native OTP verification** dispatched to the internal outbox.
    - Issues tamper-evident **Certificates of Completion** backed by the OPES Native Ed25519 TSA.
17. **Verified Cross-Hospital Referral Exchange (`?referral=`)**
    - Send sealed referral packets with a **live patient document picker**, urgency tags (`ROUTINE` / `URGENT` / `STAT`), optional passcode protection, expiry/revoke controls, and scannable QR verification.
    - Receiving clinics without an OPES account view the packet, verify the SHA-256 seal, and log **Receipt Acknowledgement** directly back into the sender's audit chain.
18. **Smart Conditional Routing, Auto-SLA Escalation & Shift Delegation**
    - No-code conditional rules keyed by department, document type, and risk level — **automatically enforced live during form submission and co-signature** (escalating co-sign requirement, verifying required reviewer role or active out-of-office delegate, and dispatching alerts).
    - Automatic background **SLA escalation sweep** (plus on-demand scan) that dispatches overdue alerts to the native outbox and routes coverage to active **shift-handover / out-of-office signer delegations**.
19. **Zero-Integration EMR Bridge / Print-to-OPES**
    - SHA-256 hashed bearer ingest tokens (`opes_br_...`, shown once at creation) and `POST /api/v1/bridge/ingest` accepting **real binary PDF/image uploads (up to 4.5 MB)** with automatic QR seal and Ed25519 TSA stamp.
    - Downloadable cross-platform **Print-Watcher Agent (`opes-print-bridge.mjs`)** for any clinic PC, direct browser PDF upload, sealed binary download, and **SSRF-safe HMAC-signed outbound push-back** in **Signed JSON, HL7 v2 `MDM^T02`, or FHIR R4 `DocumentReference`** format.
20. **Regulatory Template Packs Catalog & Partner Publishing Portal**
    - Version-controlled standards packs (**WHO Surgical Safety**, **JCI 8th Edition Consent**, **ISO 15189:2022 Lab QMS**, **MINSANTE National & Insurance**, **Maternal & Newborn Safety**) with version diff previews that **provision and update live forms inside `document_templates`**.
    - Built-in **Partner & Ministry Template Pack Publisher** persisting custom versioned packs in PostgreSQL (`custom_template_packs`) with instant live provisioning.
21. **OPES Native Cryptographic Timestamp Authority (TSA)**
    - Self-hosted timestamp issuer using **Ed25519-SHA256** keys (env-configured or auto-generated locally at runtime, never hardcoded), complete with serial registry and live cryptographic signature verifier (`/api/v1/leadership/tsa/verify/:serial`).
22. **OPES Native Notification & OTP Dispatch Outbox**
    - Built-in persistent dispatch queue (`IN_APP`, `EMAIL`, `SMS`, `WHATSAPP`, `WEBHOOK`) with real-time WebSocket alert fan-out for OTP codes, referral notices, ROI releases, executive digests, retention batches, and SLA escalations—working out of the box with zero third-party Twilio/SMTP keys required.

### D. Enterprise DMS, HIM Governance & Operations (Always Enabled)

23. **Enterprise DMS File Vault & Versioned PDFs**
    - Encrypted document storage, folder indexing, checkout/check-in locking, PDF Studio annotation/merge/split, document linking, saved metadata views, and controlled policies with staff acknowledgement tracking.
24. **HIM Governance, Chart Deficiencies & Batch Capture Queue**
    - Automated deficiency rules, coder/physician completion queues, watched-folder capture batches, zonal OCR templates, and four-eyes disposition review workflows.
25. **Legal Holds, Matters, Retention Rules & Physical Archive**
    - Matter-scoped legal hold freezes that block alteration/destruction across digital and physical records, event-driven retention schedules (e.g., discharge, age 21, contract expiry), and barcode-tracked physical chart custody chains.
26. **EMPI Patient Merge/Unmerge & Workflow Studio**
    - Safe duplicate patient MRN merge with reversible unmerge history, plus visual workflow definitions and running workflow instance logs.
27. **Vendors, Contracts & Hospital Operations Hub**
    - Supplier registry, SLA/renewal expiry tracking (with automated notification bell alerts), HR/Finance/Facilities/IT administrative forms, and operational approval queues.

### E. Capture, AI-Assisted Input, Seals & Verification (Always Enabled)

28. **Clinical OCR Scanning & Bedside Voice Bar**
    - Scan handwritten notes, IDs, lab slips, and referral letters into structured text, plus hands-free voice dictation bar for rapid documentation.
29. **Hospital Seal Studio, Letterhead & Dynamic Watermarking**
    - Customizable circular/institutional vector seals, signatures, letterheads, authorization numbers, dynamic anti-leak watermarks, and QR-verified **public certificate authenticity pages (`/verify`)**.
30. **Thermal Barcode & Specimen Label Generator (ZPL)**
    - Direct Zebra ZPL and printable label rendering for charts, folders, and physical boxes.
31. **DICOM / PACS Study Links**
    - Link external imaging studies (CT, MR, US, CR, DX, MG) directly to clinical documents without bloating OPES storage with raw DICOM archives.

### F. Regulated Clinical Research Suite (Always Enabled)

32. **Research CDMS (EDC) & eTMF (DIA v3.3.1)**
    - Multi-site clinical study management, protocol/arm/visit schedules, subject enrollment, eCRF entry, automated range & deviation data queries, SDV verification, PI e-signature locking, immutable database lock hashes, and **Zones 01–11 eTMF** artifact QC/inspection readiness.

### G. Platform Security, Admin, Interoperability & Developer API (Always Enabled)

33. **Authentication, MFA (TOTP), SSO (OIDC/SAML PKCE) & Session Governance**
    - Multi-mode login (Firebase, staff password, Ward PIN fast switcher), TOTP MFA secrets, PKCE-protected SSO runtime, failed-attempt throttling, active session revocation, and Break-the-Glass emergency overrides.
34. **KMS Envelope Encryption & Tamper-Evident Audit Chain**
    - Per-tenant AES-256-GCM wrapped Data Encryption Keys (DEK) with rotation tracking, PostgreSQL advisory-locked SHA-256 audit hash chaining, and live chain-integrity verification.
35. **Admin Control Panel (cPanel), Multi-Campus Tenancy & Backups**
    - User/role management, campus isolation modes (`STRICT_CAMPUS` / `SHARED_PATIENTS` / `INTAKE_ONLY`), self-onboarding approval queues, feature flags, blog/FAQ CMS, server error logs, scheduled backup snapshots, and durable `SKIP LOCKED` background job queues.
36. **Interoperability Hub & Developer Forms API (OEM)**
    - FHIR R4 CapabilityStatement, SMART-on-FHIR discovery, HL7 v2 ADT/ORU message logs, DHIS2 IDSR aggregate exports, Health Network sync queue, OpenAPI 3.1 spec, metered OEM API keys, webhook delivery logs, and white-label **Embed Form Host**.

### H. Client Channels & Global Localization

37. **Web Progressive Web App (PWA) & Command Palette (`Cmd/Ctrl+K`)**
    - Installable offline-capable React SPA with instant keyboard navigation across all authorized modules.
38. **Native Mobile Bedside App (Expo / React Native)**
    - Role-scoped mobile workspace supporting offline form capture, bedside rounds, QR scanning, push token registration, and mobile compliance checks.
39. **20-Language Global i18n Engine**
    - Complete UI translation bundles across 20 languages with bilingual dual-language printing.

### I. Optional Care Modules (Disabled by Default — Opt-In Only)

*Preserved in codebase & schema so hospitals without an existing EMR can opt in cleanly; switched **OFF** by default on web and mobile to keep OPES laser-focused on CDMS:*

40. **Inpatient Care Hub / Ward Ops (`careWardOpsEnabled: false`)** — Bed board census, SBAR shift handovers, eMAR, outpatient triage, CPOE orders.
41. **Pharmacy Inventory & Dispensing (`carePharmacyEnabled: false`)** — Stock, expiry alerts, reorder thresholds, barcode dispensing labels.
42. **Lab Analyzer & LIS Workbench (`careLabLisEnabled: false`)** — Specimen tracking, analyzer queues, critical callback logs.
43. **Doctor Scheduling & Outpatient Calendar (`careScheduleEnabled: false`)** — Clinic slots, booking queues, provider calendars.
44. **Patient SMS & WhatsApp Messaging Hub (`careMessagingEnabled: false`)** — Appointment reminders and result delivery logs.
45. **Billing & Insurance Claims / RCM (`careRcmBillingEnabled: false`)** — Invoices, payer splits, claims adjudication, payment ledgers.

### J. Document-Governance AI Studio (Human-in-the-Loop, Opt-In)
*Server-side `@google/genai` Interactions API (`store: false`, `gemini-helium`) — zero diagnostic/treatment AI, zero auto-signing or auto-redaction, multi-tenant isolated, 30 req/min rate-limited, unified `aiAssistEnabled` kill-switch (also covering field suggestions & Gemini OCR), and metadata-only `AI_GOVERNANCE_ASSIST` audit logs:*
46. **AI PII Detection for ROI Redaction Studio** — Proposes masked identifier findings and normalized bounding boxes from text or PDF pages, handing off both proposed boxes **and uploaded PDF bytes** to the Redaction Studio for manual privacy-officer verification before permanent burning.
47. **Pre-Sign Form Quality & Deficiency Coach** — Audits live draft records directly inside the **Document Editor** (desktop & mobile menus) and AI Studio for missing attestations, inconsistent dates, vague consent text, and co-sign readiness prior to submission.
48. **Plain-Language Consent & Discharge Explainer (Multilingual)** — Produces a 6th-grade reading-level companion summary (with copy action) in the patient's preferred language directly inside the **Document Editor** and AI Studio alongside the locked clinical record.
49. **Referral Packet Auto-Summarizer** — Generates a structured 5-bullet handoff brief and missing-items verification checklist strictly from supplied packet data, with one-click **AI Brief** launch from each referral card and auto-clear on record switch.
50. **AI Form Builder & Regulatory Pack Diff Explainer** — Drafts structured OPES template JSON from natural language (saved only after explicit human approval) and explains built-in **and custom published** regulatory pack version diffs in plain English.
51. **Cited Policy & SOP Q&A** — Answers staff policy questions strictly from `PUBLISHED` policy documents (filtered at the SQL query level) with exact policy code, version, title, and verbatim quote citations.

*Direct Access & Engineering Docs:* Reachable via the sidebar, **`Cmd/Ctrl+K` Command Palette → AI Studio**, or contextual buttons inside ROI, Referrals, Template Packs, and the Document Editor. Full PRD, architecture, technical specs, and the **Java 21 + Spring Boot 3.4 + PostgreSQL 16** migration blueprint live in `docs/01_*.md` through `docs/06_*.md`.

---

## 4. Security & Compliance Summary

- **Encryption in Transit & at Rest:** TLS/HTTPS transport, AES-256-GCM tenant DEK wrapping, salted `scrypt` hashing with constant-time comparisons (`timingSafeEqual`) for signing PINs, staff credentials, OTP codes, and external share/referral/ROI passcodes.
- **Zero Secrets in URLs or Code:** External passcodes travel exclusively via HTTP headers (`X-Share-Passcode`, `X-Referral-Passcode`, `X-Roi-Passcode`) with `Cache-Control: no-store`. Bridge tokens and API keys are stored only as SHA-256 hashes and displayed once at creation.
- **SSRF & Injection Protection:** Outbound EMR Bridge webhook callbacks enforce strict protocol checks and block loopback/private/link-local IP ranges. All database access uses parameterized Drizzle ORM queries and Zod input validation.
- **Cryptographic Non-Repudiation:** Dual protection via the PostgreSQL advisory-locked SHA-256 audit hash chain and the **OPES Native Ed25519 Timestamp Authority**.
- **Privacy & Legal Hold Safety:** Automated retention rules never destroy records under active Legal Hold, and ROI releases enforce mandatory privacy checklists plus permanent server-side PDF redaction with metadata stripping.

---

## 5. Deployment & Competitive Positioning

| Target Buyer | Recommended Deployment | Key Winning Value |
| --- | --- | --- |
| **Mid-to-Large Hospitals (With EMR)** | Sidecar CDMS + Print-to-OPES Bridge + FHIR/HL7 | Fixes consents, ROI redaction, legal holds, accreditation binders & cross-hospital referrals **without replacing the EMR**. |
| **Clinics & Paper-Heavy Facilities** | Standalone OPES CDMS + QR Intake + Offline Mobile | Replaces paper registers & forms in days using 1,446+ pre-built templates and bilingual booklets. |
| **Ministries & Hospital Networks** | Multi-Campus + Regulatory Template Packs + DHIS2 | Enforces national form standards, pushes updates with diff previews, and monitors compliance exposure across regions. |
| **CROs & Research Hospitals** | Research Suite (EDC + DIA eTMF) + TSA + Audit Chain | Unified trial data capture, query management, eSource linking, and inspection-ready eTMF binders. |
| **EMR / HIS Software Vendors (OEM)** | Developer Forms API + White-Label Embed Host | Monetizes 1,446+ validated bilingual clinical forms inside third-party software in hours via API keys & webhooks. |

---

*Document generated as the canonical architectural and module reference for **OPES CDMS** (v2026.2). All core modules listed in Sections A–H are active by default; optional care modules in Section I are disabled by default and opt-in per facility.*
