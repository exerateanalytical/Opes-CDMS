# OPES CDMS — Project History & Institutional Knowledge Base

**Last Updated:** 2026-12-31

> **Honesty Note on History:** Early conversation turns before context compaction were summarized, so verbatim early prompt wording is not stored here. Every milestone, decision, and metric below is verified from the preserved conversation chronology and the live repository files.

---

## 1. Chronological Project History

| Milestone | User Request / Trigger | Delivered Outcome |
| --- | --- | --- |
| **1. Core Platform Foundation** | Initial CDMS build (with React SPA + Express/PostgreSQL + Expo mobile source + Spring Boot OpenAPI blueprint) | 1,560 templates across 31 departments (64,118+ fields), document lifecycle, versions, QR verification, audit hash chain, DMS Vault, OCR, multi-tenancy, Research Suite (EDC/eTMF), Developer API, 20-language i18n, and Expo mobile source (`expo-app/`). |
| **2. Industry-Leader Strategy & Build** | *"apart from adding emr features what do we add to this to make it an industry leader why not loosing our market share"* → *"All of them. let us start"* | Switched **all 6 optional EMR/care modules OFF (`false`)**; built CDMS Leadership & Compliance Hub (`CdmsCommandView.tsx` + `cdms-leadership-routes.ts`) covering KPIs, binders, ROI, envelopes, referrals, routing/SLA, EMR bridge, template packs, and white paper. |
| **3. Custom Self-Hosted Replacement & White Paper** | *"what was not implemented and why"* → *"build all of them and whatever requires a third party API build our own custom feature and when done develop a document with list of all modules of the platform and the document becomes our white paper"* | Replaced external-API placeholders with self-hosted services: `opes-tsa-service.ts` (Ed25519 TSA), `opes-dispatch-service.ts` (outbox/OTP/SSRF-safe webhooks/HL7/FHIR), `opes-pdf-redactor.ts` (`pdf-lib` permanent masks + metadata strip), `opes-binder-zip.ts` (binary `.zip`), `opes-template-pack-installer.ts` (live DB provisioning), `opes-routing-enforcer.ts`, `opes-retention-scheduler.ts`, `opes-executive-digest.ts`, public ROI & Referral portals, and `docs/OPES_CDMS_WHITE_PAPER.md`. |
| **4. Production Hardening & Audit Fixes** | *"finish them all"* → *"will you swear this is production ready and should be deployed to live production ?"* → *"THEN FIX THEM"* | Added PostgreSQL `pg_try_advisory_lock` around all 4 background schedulers (`distributed-lock.ts`), fixed critical DB-column cross-verification bug in `verifyTimestampToken`, added admin production-readiness endpoint, `docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md`, and live E2E concurrency/tamper test suite (`tests/e2e-live-production-readiness.test.ts`). |
| **5. Document-Governance AI Studio** | *"should we add AI features?"* → *"do it. we need them"* → *"proceed"* | Built `opes-ai-governance.ts` + `ai-governance-routes.ts` + `AiGovernancePanel.tsx` using `@google/genai` Interactions API (`gemini-helium`, `store: false`, JSON schema, human-in-the-loop only), updated white paper, wired contextual shortcuts in ROI/Referrals/Packs, enabled custom pack diff explanations, and verified all **7 live Gemini API calls** end-to-end. |
| **6. Deep AI Integration Audit & Fixes** | *"are you sure the AI is well intergrated?"* → *"fix all of them"* | Fixed all 6 real gaps honestly identified in audit: (1) multi-tenant isolation (`evaluateTenantRecordAccess`) on AI routes, (2) PDF byte transfer from AI PII Scan → Redaction Studio, (3) stale result clearing on referral/pack switches, (4) direct `EditorAiAssistModal` inside `FormEditorWorkspace` + direct `ai-studio` route in sidebar & `Cmd/Ctrl+K` Command Palette, (5) `aiAssistEnabled` kill-switch + metadata audit parity on legacy `suggest-fields` & OCR, and (6) `aiSuggestLimiter` (30 req/min) on all POST AI routes. |
| **7. Master Spec & Spring Boot Migration Prep** | *"write project prd, architecture, framework, specs, etc. ... and prepare to migrate backend to java springboot and PostgreSQL ... project history and project knowledge and what must be delivered and a goal and what will it mean when the project is said to be completed"* | Created complete 6-document engineering pack under `docs/` (`01` through `06`). |
| **8. Pure CDMS Desktop Split (EMR Stripped & Moved)** | *"no no no strip all emr features from it. infact move emr to a separte desktop application. let this stay as a CDMS. No EMR Fetaures. add that and make sure you doint forget. add that to rules and specs and prd and knowledge"* | Stripped all EMR UI panels, JS logic, IPC channels, and DB metadata stores (`patients`, `cashier shifts`, `pharmacy dispensing/stock`, `lab results/LIS`, `LAN ward alerts`, `specialty records`) out of `desktop-app/` and extracted them into standalone **`desktop-emr-app/`** (`com.opeshealth.emr.desktop`). Locked the hard rule in `AGENTS.md`, PRD, Architecture, Technical Specs, Knowledge Base, and automated `verify-desktop.cjs` negative assertions. |

---

## 2. Key Architectural Decisions (ADRs)

| ADR | Decision | Rationale |
| --- | --- | --- |
| **ADR-001** | **Pure CDMS First — Optional Care Modules `false`** | Competing directly as a full EMR loses focus; winning sidecar CDMS deals alongside existing EMRs preserves market share and lowers buyer friction. |
| **ADR-002** | **Self-Hosted Core Governance Primitives** | Native Ed25519 TSA, outbox/OTP, PDFBox/`pdf-lib` redaction, and ZIP binders eliminate mandatory paid third-party dependencies while keeping optional relays/SMTP/external TSA pluggable. |
| **ADR-003** | **Header-Only Secrets on Public Portals** | Share/referral/ROI passcodes never appear in URLs (avoiding proxy logs, browser history, and Referer leaks). |
| **ADR-004** | **PostgreSQL Advisory Locks for Audit & Schedulers** | Guarantees serial SHA-256 chain integrity and prevents duplicate cron runs across horizontally scaled instances without requiring Redis/Kafka. |
| **ADR-005** | **Strict Human-in-the-Loop AI (`store: false`)** | Healthcare governance requires zero silent auto-signing/redacting/diagnosing, zero server-side prompt retention, real upstream error propagation, and metadata-only audit trails. |
| **ADR-006** | **Strangler Fig Migration to Java 21 + Spring Boot 3.4** | Preserves the live PostgreSQL 16 schema, React PWA, and Expo mobile contracts while moving backend execution safely into enterprise Java/Spring Boot. |
| **ADR-007** | **Zero EMR Features in OPES CDMS Desktop — Separate `desktop-emr-app/`** | Enforced hard separation after v1.2.0 desktop accidentally bundled Patients, Cashier Shifts POS, Pharmacy, Lab/LIS, and LAN Ward Alerts. CDMS stays strictly documents/forms/signatures/QR/audit/printing/LAN doc sync; EMR lives solely in standalone `desktop-emr-app/` (`com.opeshealth.emr.desktop`), guarded by `verify-desktop.cjs` and `AGENTS.md`. |

---

## 3. Exact Verified Inventory ("What It Has Exactly")

- **110** PostgreSQL tables defined in `src/db/schema.ts`
- **1,560** validated clinical document templates across **31** departments (**64,118+** form fields)
- **18** backend domain routers totaling **529** Express REST endpoint definitions
- **13** specialized backend service modules in `src/server/services/`
- **124** React 19 + TypeScript components in `src/components/`
- **26** Expo / React Native mobile screens in `expo-app/app/` *(source complete; binaries not yet compiled)*
- **25** automated Vitest suites (**104** passing tests) covering schema integrity, leadership workflows, AI governance, mobile syntax, security, multi-tenancy, and live E2E concurrency/tamper resistance
- **4** advisory-locked background schedulers + job queue worker
- **6** optional EMR/care modules verified **`false`** by default (`GET /api/v1/public/platform-status`)
- **20** UI languages supported
- **8** platform docs in `docs/`: `OPES_CDMS_WHITE_PAPER.md`, `PRODUCTION_DEPLOYMENT_RUNBOOK.md`, plus `01`–`06` master specs

---

## 4. Known Limitations & Institutional Knowledge ("Gotchas")

1. **Runtime vs. Migration Target:** The running server in this container is **Node.js + Express + Drizzle ORM**. Java Spring Boot exists as a blueprint + migration specification (`docs/04_JAVA_SPRING_BOOT_MIGRATION_BLUEPRINT.md`), not yet compiled Java code.
2. **Mobile Binaries:** `expo-app/node_modules` is not installed inside this web container; running `npm run typecheck:mobile` shows missing-module errors for that reason only (`tests/mobile-app-audit.test.ts` confirms zero syntax errors across all TS/TSX files). Installable `.apk`/`.aab`/`.ipa` builds must be compiled via **Expo EAS Build** or local Android Studio / Xcode.
3. **Mobile AI Studio Parity:** The 6 new AI governance tools exist on web (and inside the web Document Editor), not yet in `expo-app/`.
4. **External Infrastructure Items (by design outside a web repo):**
   - Native Windows/macOS virtual printer driver binary (server ingest API + UI are built).
   - Paid external RFC 3161 TSA / accredited eIDAS certificate (native Ed25519 TSA is built & verifiable).
   - Live SMTP/Twilio/WhatsApp delivery credentials (native outbox + optional HMAC relay webhook are built).
5. **Critical Security Pattern to Never Regress:**
   - `verifyTimestampToken` MUST cross-check DB columns (`digestHex`, `serialNumber`, `keyId`, `subjectType`, `subjectRef`) against the signed `canonicalPayload` JSON — never verify signature alone.
   - `DEFAULT_FEATURE_FLAGS` in `src/server/cpanel-ops-service.ts` acts as an allowlist inside `updateCpanelOpsSettings`; any new dynamic flag must be added there.
   - All `POST /api/v1/ai-governance/*` routes must keep `requireAuth` + `aiSuggestLimiter` + `requireAiAssistEnabled` + `evaluateTenantRecordAccess`.
6. **Spring Boot Crypto Parity Gotchas:**
   - `hashSharePasscode` passes the **hex string UTF-8 bytes** (not raw decoded bytes) as the `scrypt` salt (`N=16384, r=8, p=1, keyLen=32`).
   - `withAdvisoryLock` derives its 63-bit signed `bigint` key from the first 8 bytes of `SHA-256("opes:" + lockName)`, whereas `audit_events` uses fixed lock ID **`7892341`**.
   - AES-256-GCM envelopes store `tag` separately (`kek1:<iv>:<tag>:<ct>` and `enc:v1:<keyId>:<iv>:<tag>:<ct>`); Java's `Cipher` appends the 16-byte tag to the ciphertext.

