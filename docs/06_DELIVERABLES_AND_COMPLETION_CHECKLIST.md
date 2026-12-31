# OPES CDMS — Master Deliverables & Completion Checklist

**Primary Goal:** Deliver a production-grade, self-hosted, pure **Clinical Document Management System (CDMS)**—with **Java 21 + Spring Boot 3.4 + PostgreSQL 16** as the target enterprise backend, React PWA web client, native mobile companion, and guarded Document-Governance AI—capable of running beside any EMR without replacing it.

---

## 1. Status Matrix: What Must Be Delivered

| # | Deliverable | Current State | Verification / Location |
| --- | --- | --- | --- |
| **1** | Pure CDMS Web Platform (1,560 templates, 31 depts, 110 PG tables, 6 EMR flags `false`) | ✅ **Delivered & Verified** | `npm test` (26/26 suites, 107/107 tests), live `/api/v1/public/platform-status` |
| **2** | Self-Hosted Compliance & Portability Suite (ZIP binders, Ed25519 TSA, PDF redaction, ROI & Referral portals, Envelopes, Routing/SLA, EMR Bridge, Packs, Retention, Executive Digest) | ✅ **Delivered & Verified** | `tests/cdms-leadership.test.ts`, `tests/e2e-live-production-readiness.test.ts` |
| **3** | Document-Governance AI Studio (6 tools + Editor modal + Cmd+K + tenant isolation + rate limit + kill-switch + metadata audit + live Gemini check) | ✅ **Delivered & Verified** | `tests/ai-governance.test.ts`, 7/7 live Gemini API checks |
| **4** | White Paper & Deployment Runbook | ✅ **Delivered** | `docs/OPES_CDMS_WHITE_PAPER.md`, `docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md` |
| **5** | PRD, Architecture, Specs, Spring Boot Blueprint, History & Completion Docs | ✅ **Delivered** | `docs/01_*.md` through `docs/06_*.md` |
| **6** | **Java 21 + Spring Boot 3.4 + PostgreSQL 16 Backend Implementation** | ⏳ **Blueprint Ready — Code Migration Pending** | Follow Phases 0–6 in `docs/04_JAVA_SPRING_BOOT_MIGRATION_BLUEPRINT.md` |
| **7** | **Mobile App AI Parity & Compiled Store Binaries (`.aab`/`.apk`/`.ipa`)** | ⏳ **26 Core Screens Built — AI Screens & EAS Build Pending** | `expo-app/` (add AI Studio screens, run `eas build`) |
| **8** | **Live Production Infrastructure Provisioning** | ⏳ **Runbook Ready — Ops Pending** | Managed TLS PostgreSQL + PITR, S3/GCS WORM, persistent `OPES_TSA_PRIVATE_KEY_PEM` / `PHI_ENCRYPTION_MASTER_KEY` / `STAFF_SESSION_SECRET`, `ALLOW_DEMO_LOGIN=false` |
| **9** | **Optional External Integrations (Only If Purchased/Needed)** | ⏳ **Optional / Post-Launch** | Code-signed OS virtual printer driver, paid external RFC 3161 TSA cert, live SMTP/Twilio/WhatsApp relay |
| **10** | **Independent Security, Compliance & DR Sign-Off** | ⏳ **Final Release Gate** | Pen-test, HIPAA/GDPR/MoH DPO review, backup restore drill |

---

## 2. Exact Completion Criteria ("When Is the Project Said to Be Completed?")

### Milestone A — Reference Web + AI Release *(Achieved Today)*
- [x] Vite production build succeeds (`compile_applet`).
- [x] TypeScript strict check succeeds (`tsc --noEmit` = 0 errors).
- [x] All 25 automated suites / 104 tests pass.
- [x] All 6 optional EMR/care flags verified `false`.
- [x] All 7 live Gemini AI governance functions verified end-to-end.
- [x] Tenant isolation, rate limiting, kill-switch, PDF handoff, stale output reset, Document Editor modal, and `Cmd/Ctrl+K` route all verified.
- [x] Complete PRD, architecture, specs, white paper, runbook, history, and Spring Boot blueprint written in `docs/`.

### Milestone B — Full Enterprise Production Completion *(Remaining External Work)*
- [ ] **Java Spring Boot Backend Live:** All 18 router domains (529 routes), 110 Flyway-managed PostgreSQL tables, golden SHA-256 audit chain + Ed25519 TSA + `scrypt` parity tests, advisory-locked schedulers, PDFBox redaction, streaming ZIP binders, WebSocket `/collab`, and AI governance endpoints pass full parity E2E against PostgreSQL 16 and replace Node.js traffic at 100% canary cutover.
- [ ] **Mobile Release Live:** Mobile `expo-app/` includes AI Studio + Pre-Sign Coach + Plain-Language Explainer, dependencies installed, and signed `.aab`/`.apk` (Google Play) and `.ipa` (TestFlight/App Store) builds verified on real devices.
- [ ] **Production Environment Hardened:** Managed TLS PostgreSQL with PITR enabled (**RPO ≤ 5 min, RTO ≤ 30 min**), S3/GCS Object Lock WORM storage active, persistent secret-manager keys rotated & backed up, `ALLOW_DEMO_LOGIN=false`, monitoring/alerts wired to Actuator/Prometheus, and `99.9%` availability SLA verified.
- [ ] **Compliance Sign-Off:** External penetration test passed with zero Critical/High findings, DPO/legal sign-off completed, and one full database restore drill executed and timed.

---

## 3. Recommended Immediate Next Step

When ready to execute the **Java Spring Boot + PostgreSQL** backend migration:
1. Run **Phase 0** locally against your PostgreSQL 16 database: generate `V1__baseline_schema.sql` via `pg_dump --schema-only --no-owner --no-privileges`, export the OpenAPI spec from `/api/v1/openapi.json`, and save golden test vectors for audit hashing (`7892341`), scheduler lock keys (`SHA-256("opes:" + name)`), Ed25519 TSA `canonicalPayload` ordering, `kek1:`/`enc:v1:` AES-256-GCM envelopes, and `scrypt` hex-salt passcode checks.
2. Scaffold the Maven/Gradle **Java 21 + Spring Boot 3.4** repository matching `docs/04_JAVA_SPRING_BOOT_MIGRATION_BLUEPRINT.md` and proceed phase-by-phase with Testcontainers parity tests and a 14-day hot rollback window.

