# OPES CDMS — Product Requirements Document (PRD)

**Product Name:** OPES CDMS (Clinical Document Management System)  
**Document Version:** 1.0  
**Status:** Living Master Specification (Current Node.js/PostgreSQL Reference Implementation → Target Java Spring Boot + PostgreSQL Backend)  
**Canonical White Paper:** `docs/OPES_CDMS_WHITE_PAPER.md`

---

## 1. Product Vision & Strategic Goal

**Goal:** Deliver an industry-leading, self-hosted, **pure Clinical Document Management System (CDMS)** that hospitals, clinics, ministries of health, research organizations, and EMR vendors can deploy *alongside* any existing EMR/HIS—or standalone in paper-heavy facilities—**without replacing their EMR** and **without forcing third-party SaaS API dependencies**.

**Core Positioning Principle:**  
OPES CDMS **must NOT become a bloated EMR**. Its competitive moat is being the fastest, most compliant, tamper-evident, portable, bilingual **clinical document lifecycle, consent, ROI, archive, referral, and governance engine** in healthcare. All 6 optional EMR/care modules remain **disabled by default** (`false`) so the core product stays focused and sharp.

---

## 2. Target Users & Personas

| Persona | Primary Needs | Key Modules Used |
| --- | --- | --- |
| **Clinician (Physician / Nurse / Midwife)** | Fill structured forms rapidly, save drafts offline, submit/co-sign, run pre-sign quality checks, explain consents plainly. | Form Editor, Templates (1,560), Co-Sign Queue, AI Pre-Sign Coach, Plain-Language Explainer, Mobile Bedside App |
| **HIM / Medical Records Officer** | Deficiency tracking, legal holds, retention/cold-archive sweeps, ROI intake & redaction, accreditation binder assembly. | Compliance Hub, Audit Binders (ZIP/PDF), ROI & Redaction Studio, AI PII Scan, Retention Scheduler, Vault & OCR |
| **Hospital Executive / Compliance Director** | Real-time completion KPIs, SLA breach trends, paper/cost impact, executive digests, tamper-evident audit proofs. | KPIs & Trends, TSA & Outbox, Executive Digest PDF, Policy & SOP Q&A, Admin Control Panel |
| **External Referring Facility / Insurer / Attorney** | Open verified, passcode-protected referral packets or redacted ROI deliveries without creating an account. | Public Referral Portal (`?referral=`), Public ROI Delivery Portal (`?roi=`), QR Verification Portal |
| **IT / EMR Integration Engineer** | Connect existing EMR/scanner output via API keys, Print-to-OPES Bridge tokens, HL7 MDM, FHIR DocumentReference, and webhooks. | EMR Bridge, Developer Forms API, OpenAPI 3.1 Spec, Multi-Campus Admin, Spring Boot Target Services |
| **Clinical Research Team (PI / CRA / Data Manager)** | Capture eCRFs, manage data queries, link eSource records, organize inspection-ready DIA eTMF binders. | Research Suite (EDC + eTMF) |

---

## 3. Product Scope

### 3.1 In-Scope Core CDMS Capabilities (Active by Default)
1. **Master Clinical Template Engine:** 1,560 structured, bilingual templates across 31 departments (64,118+ form fields), A4/A5/3×A4/4×A4 long-book print layouts, custom Template Studio, hospital letterhead/watermarks/seals.
2. **Document Lifecycle & Non-Repudiation:** `DRAFT → IN_REVIEW → FINALIZED → PRINTED / VOID`, mandatory co-sign, version diffs, legal holds, QR verification codes, **SHA-256 hash-chained PostgreSQL audit ledger**, and **OPES Native Ed25519 Timestamp Authority (TSA)**.
3. **Self-Hosted Compliance & Portability Suite:**
   - Real binary **ZIP Accreditation Binders** (manifest + TSA cert + cover PDF + audit CSV + rendered PDFs + legal holds + version diffs + share logs).
   - **True Server-Side PDF Redaction** (`pdf-lib` permanent black masks + metadata stripping, migrating to PDFBox in Java).
   - **Enhanced ROI Desk** + passcode/expiry/fee-tracked **Public ROI Delivery Portal** (header-only passcode auth).
   - **Multi-Party Sequential Signing Envelopes** + OTP + TSA completion certificates.
   - **Verified Cross-Hospital Referral Exchange** + document picker + public acknowledgement portal.
   - **Conditional Routing, Live Enforcement, Background SLA Escalation Cron, & Signer Delegation**.
   - **Zero-Integration EMR Bridge** (binary PDF ingest, SSRF-guarded HMAC webhooks, HL7 MDM & FHIR DocumentReference push-back).
   - **Regulatory Template Pack Installer & Custom Publisher** (live DB template provisioning + diff preview).
   - **Native Notification & OTP Dispatch Outbox** (with optional HMAC relay webhook).
   - **Automated Retention / Cold-Archive Scheduler** (strict `legalHold = false` protection) + **Executive Digest PDF Scheduler**.
4. **Capture, Vault, OCR & Visit Packets:** DMS Vault, watched-folder auto-ingest, OCR scan-to-ward & cross-form Visit Packet autofill + ID/signature consistency validation.
5. **Document-Governance AI Studio (Opt-In, Human-in-the-Loop):**
   - AI PII Detection for ROI Redaction Studio (masked proposals + PDF byte handoff).
   - Pre-Sign Form Quality & Deficiency Coach (both in AI Studio and inside the Document Editor).
   - Multilingual Plain-Language Consent & Discharge Explainer (both in AI Studio and inside the Document Editor).
   - Referral Packet Auto-Summarizer (5-bullet handoff + missing-items checklist).
   - AI Form Template Draft Builder (explicit human approval before saving) & Regulatory Pack Diff Explainer.
   - Cited Policy & SOP Q&A (strictly grounded in `PUBLISHED` policy documents).
   - Unified admin kill-switch (`aiAssistEnabled`), zero prompt retention (`store: false`), metadata-only audit logs, 30 req/min rate limit, multi-tenant isolation.
6. **Multi-Tenant Enterprise, Research & Interoperability:** Per-tenant AES-256-GCM DEK wrapping, SSO/SCIM/MFA hooks, Research Suite (EDC/eTMF), Developer Forms API + Embed host, 20-language UI i18n, PWA offline support.
7. **Mobile Bedside Companion (`expo-app/`):** 26-screen Expo / React Native client source code (offline sync, OCR scan, QR verify, compliance hub, executive view, push/OTA hooks).

### 3.2 Explicitly Out-of-Scope — Moved to Separate OPES EMR Desktop (`desktop-emr-app/`)
**MANDATORY RULE (ADR-007):** OPES CDMS Desktop (`desktop-app/`) is **strictly a pure CDMS — NO EMR features are permitted inside it**. All offline EMR/clinical operations modules have been stripped from `desktop-app/` and moved to the separate standalone **`desktop-emr-app/`** (`com.opeshealth.emr.desktop`) application:
- Patient Directory, duplicate MRN registry & longitudinal chart timeline
- Cashier Shifts / POS / Mobile Money Z-Report billing desk *(document-only Receipt, Proforma & Quotation templates stay in CDMS)*
- Pharmacy Inventory & Dispensing / atomic stock deduction
- Laboratory Analyzer / LIS Results workbench & reference-range flagging
- LAN Ward Messaging & STAT/Urgent clinical alerts *(document Shared Folder & LAN document sync stay in CDMS)*
- Specialty Clinical Records (OR cases, Radiology orders, Blood Bank, etc.)

On the web platform, all 6 optional care modules remain strictly disabled by default (`false`):
- `careWardOpsEnabled: false` — Inpatient Ward Ops / Beds / SBAR / eMAR / CPOE
- `carePharmacyEnabled: false` — Pharmacy Inventory & Dispensing
- `careLabLisEnabled: false` — Lab Analyzer & LIS Workbench
- `careScheduleEnabled: false` — Doctor Scheduling & Outpatient Calendar
- `careMessagingEnabled: false` — Patient SMS & WhatsApp Hub
- `careRcmBillingEnabled: false` — Hospital Billing & Insurance Claims (RCM)

---

## 4. Functional & Non-Functional Requirements

| Category | Requirement | Target / Standard |
| --- | --- | --- |
| **Security & Auth** | Staff auth via Firebase JWT or signed staff sessions; external portals pass secrets ONLY via HTTP headers (`X-Share-Passcode`, `X-Referral-Passcode`, `X-Roi-Passcode`), never URLs. | Zero secrets in URLs or client bundles |
| **Tenant Isolation** | Every PHI record lookup and AI context query enforces tenant boundary checks (`tenantId` / `evaluateTenantRecordAccess`). | HTTP 403 on cross-tenant access |
| **Cryptographic Integrity** | Advisory-locked SHA-256 audit hash chain + persistent Ed25519 TSA key (`OPES_TSA_PRIVATE_KEY_PEM`) cross-verified against DB columns. | Tamper detection on every verify call |
| **SSRF Protection** | All outbound EMR Bridge callbacks enforce HTTPS/HTTP scheme validation and block loopback, private, and link-local IPs. | Block `127.0.0.0/8`, `10/8`, `172.16/12`, `192.168/16`, `169.254/16`, IPv6 local |
| **AI Safety** | Advisory only; zero auto-signing/redacting/releasing/diagnosing; `store: false`; metadata-only audit log; real error propagation. | `aiAssistEnabled` admin kill-switch |
| **Performance & Concurrency** | Multi-instance safe schedulers (`pg_try_advisory_lock`); handle concurrent bursts cleanly without pool exhaustion. | 100% HTTP 200 under 20 concurrent requests (683 ms verified) |
| **Portability** | Full JSON/ZIP/PDF/CSV/HL7/FHIR exportability with zero proprietary lock-in. | Open standards everywhere |
| **Accessibility & Reach** | Responsive desktop/tablet/mobile web PWA + 20 languages + native mobile client source. | No blocking `window.alert`/`confirm`/`open` |

---

## 5. What It Means When the Project Is "Completed" (Definition of Done)

The project is **completed and production-ready** ONLY when all **6 completion gates** pass simultaneously:

1. **Pure CDMS Web & Governance Complete (Current Node.js Reference):**
   - All 110 PostgreSQL tables migrated, 1,560 templates validated, all 6 optional EMR flags `false`, all 26 test suites passing (`tsc --noEmit` = 0 errors, Vite build green, E2E concurrency/tamper/redaction/ZIP tests passing).
   - **Status:** ✅ **Complete (Verified in current workspace).**
2. **Document-Governance AI Integrated End-to-End:**
   - All 6 governance tools + editor modal + Cmd+K route + tenant isolation + rate limiting + kill-switch + metadata-only audit logs + live Gemini verification.
   - **Status:** ✅ **Complete (Verified in current workspace).**
3. **Java Spring Boot + PostgreSQL Backend Parity (Migration Target):**
   - All 18 router domains (529 endpoints), 110 PostgreSQL tables (Flyway migrations), Ed25519 TSA, PDFBox redaction, ZIP binder generator, advisory-locked schedulers, WebSocket/STOMP collab, and AI governance service rebuilt in Java 21 + Spring Boot 3.4 passing the **same OpenAPI contract & E2E parity suite** with zero regressions.
   - **Status:** ⏳ **Blueprint ready (`docs/04_JAVA_SPRING_BOOT_MIGRATION_BLUEPRINT.md`); implementation pending.**
4. **Native Mobile App Binaries & AI Parity:**
   - Mobile `expo-app/` updated with mobile AI Studio / in-record coach + `npm install` + compiled signed Android (`.aab`/`.apk`) and iOS (`.ipa`) builds via Expo EAS Build.
   - **Status:** ⏳ **Core source code complete (26 screens); binaries & mobile AI pending.**
5. **External Infrastructure & OS-Level Production Wiring:**
   - Persistent secret-manager keys (`OPES_TSA_PRIVATE_KEY_PEM`, `PHI_ENCRYPTION_MASTER_KEY`, `STAFF_SESSION_SECRET`, `GEMINI_API_KEY`), managed TLS PostgreSQL with PITR backups, S3/GCS Object Lock WORM storage, optional live SMTP/SMS/WhatsApp relay, and optional signed desktop virtual printer agent if Print-to-OPES desktop spooling is required.
   - **Status:** ⏳ **Deployment runbook ready; live infrastructure provisioning pending.**
6. **External Compliance & Security Sign-Off:**
   - Independent penetration test, legal/DPO review (HIPAA/GDPR/local MoH), disaster recovery restore drill, and signed go-live checklist.
   - **Status:** ⏳ **Operational gate post-deployment.**

---

## 6. Reliability, SLA, RPO / RTO & Rollback Targets

| Metric | Production Target | Notes |
| --- | --- | --- |
| **Availability SLA** | `99.9%` monthly uptime | Stateless API replicas behind load balancer + managed PostgreSQL HA |
| **Recovery Point Objective (RPO)** | `≤ 5 minutes` | Managed PostgreSQL WAL/PITR backups + S3/GCS Object Lock WORM binaries |
| **Recovery Time Objective (RTO)** | `≤ 30 minutes` | Automated container redeploy + verified restore runbook drill |
| **API Latency (Non-AI, p95)** | `≤ 300 ms` | Indexed PostgreSQL queries + GIN FTS |
| **AI Governance Latency (p95)** | `≤ 8 s` | Bounded by upstream Gemini Interactions API; 30 req/min limiter |
| **Rollback Window (Spring Boot Cutover)** | `14 days` hot rollback | Reverse proxy instant flip back to Node.js backend sharing identical PG 16 schema |

---

## 7. Key Risks & Mitigations

| Risk | Severity | Mitigation |
| --- | --- | --- |
| **Hash/Crypto mismatch during Node → Java migration** | High | Golden cross-language test vectors for SHA-256 audit chain, Ed25519 TSA `canonicalPayload`, `scrypt` hex-salt format, and `kek1:`/`enc:v1:` AES-GCM envelopes (`docs/04` §6). |
| **Cross-tenant PHI leakage** | Critical | Centralized `evaluateTenantRecordAccess` / `TenantAccessEvaluator`, DB `tenant_id` predicates, and Testcontainers negative cross-tenant tests. |
| **Ephemeral keys lost on container restart** | Critical | Enforce secret-manager injection for `OPES_TSA_PRIVATE_KEY_PEM`, `PHI_ENCRYPTION_MASTER_KEY`, and `STAFF_SESSION_SECRET` prior to live go-live. |
| **AI hallucination or silent failure** | High | Human-in-the-loop banners, strict JSON schemas, published-only policy grounding, `store: false`, zero fake fallbacks, and `aiAssistEnabled` admin kill-switch. |
| **Scope drift into full EMR** | Medium | All 6 optional care flags locked `false` by default and verified via automated tests. |
| **Dual-scheduler execution during cutover** | Medium | Identical PostgreSQL `pg_try_advisory_lock` SHA-256 keys prevent double sweeps across both Node.js and Java replicas. |

