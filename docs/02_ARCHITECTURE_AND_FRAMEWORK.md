# OPES CDMS — System Architecture & Framework Reference

**Version:** 1.0  
**Current Reference Runtime:** Node.js + TypeScript + Express + PostgreSQL (Drizzle ORM)  
**Target Enterprise Backend Runtime:** Java 21 + Spring Boot 3.4 + PostgreSQL 16 (Flyway + Spring Data JPA / jOOQ)

---

## 1. High-Level System Architecture

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                              CLIENT CHANNELS                               │
│  ┌──────────────────────┐  ┌───────────────────────┐  ┌─────────────────┐  │
│  │ React 19 + Vite PWA  │  │ Expo / React Native   │  │ Public Portals  │  │
│  │ 124 TSX components   │  │ 26 mobile screens     │  │ ?referral=      │  │
│  │ Tailwind CSS + Recharts │ (expo-app/)           │  │ ?roi= / ?verify │  │
│  └──────────┬───────────┘  └───────────┬───────────┘  └────────┬────────┘  │
└─────────────┼──────────────────────────┼───────────────────────┼───────────┘
              │ HTTPS REST + Header Auth │ WebSocket (/collab)   │
              ▼                          ▼                       ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                        BACKEND MODULAR MONOLITH                            │
│  Current: Express (`server.ts`, 18 routers, 529 endpoints, 13 services)    │
│  Target:  Spring Boot 3.4 (`com.opes.cdms.*` / `com.meridian.clinical.*`)  │
│                                                                            │
│  Cross-Cutting Middleware / Filters:                                       │
│  • Request Correlation (`X-Request-Id`) & Structured NDJSON Logging        │
│  • Auth (`Firebase JWT` / `Staff Session` / `API Key` / `Bridge Token`)    │
│  • Multi-Tenant Isolation Context (`tenantId` / `AsyncLocalStorage` →      │
│    `ThreadLocal` / Spring Security Context)                                │
│  • Rate Limiting & Maintenance Mode Gate                                   │
│  • SSRF-Guarded Outbound HTTP Client (HMAC `X-OPES-Seal`)                  │
│  • Advisory-Locked Background Schedulers (`pg_try_advisory_lock`)          │
└──────────┬─────────────────────┬──────────────────────┬────────────────────┘
           │                     │                      │
           ▼                     ▼                      ▼
┌─────────────────────┐ ┌─────────────────────┐ ┌───────────────────────────┐
│   PostgreSQL 16+    │ │  Object Storage     │ │  Optional External APIs   │
│   110 tables        │ │  Local disk OR      │ │  • Gemini Interactions    │
│   GIN FTS indexes   │ │  S3 / MinIO / GCS   │ │    (`store: false`)       │
│   SHA-256 chain     │ │  (WORM Object Lock) │ │  • Firebase Auth          │
│   Advisory locks    │ │                     │ │  • Optional Relay/SMTP    │
└─────────────────────┘ └─────────────────────┘ └───────────────────────────┘
```

---

## 2. Exact Current Technology Stack (Framework Inventory)

| Layer | Technology (Verified from `package.json`) | Purpose |
| --- | --- | --- |
| **Web Frontend** | React `19.0.1`, TypeScript `7.0.2`, Vite `8.3.0`, `vite-plugin-pwa`, Tailwind CSS `4.3.3`, `lucide-react`, `recharts` | Installable offline-capable SPA |
| **Mobile App** | Expo / React Native (`expo-app/`), TypeScript, `eas.json` | 26-screen bedside companion (source built; binaries pending EAS) |
| **CDMS Desktop App** | Electron (`desktop-app/`, `com.opescdms.desktop`), SQLite | **Pure CDMS ONLY** — forms, e-signatures, QR verify, Shared Folder, LAN document sync, Studio, Branding, Audit. **Zero EMR features allowed** (verified by `scripts/verify-desktop.cjs`). |
| **EMR Desktop App (Separate)** | Electron (`desktop-emr-app/`, `com.opeshealth.emr.desktop`), `opes-emr.sqlite` | **Separate standalone application** holding Patient Directory/Timeline, Cashier Shifts POS, Pharmacy Dispensing/Stock, Lab Results/LIS, LAN Ward Alerts, and Specialty Clinical Records. |
| **Current Backend** | Node.js, TypeScript (`tsx 4.21.0`), Express `4.21.2`, `ws 8.23.4`, `zod 4.6.7` | Modular monolith HTTP + WebSocket API |
| **Database & ORM** | PostgreSQL (`pg 8.23.1`), `drizzle-orm 0.45.4`, `drizzle-kit 0.31.11` | 110 relational + JSONB tables, GIN FTS, advisory locks |
| **Auth & Security** | `firebase-admin 14.7.0`, `firebase 13.5.1`, Node `crypto` (`Ed25519`, `AES-256-GCM`, `scrypt`, `timingSafeEqual`) | Identity, encryption, signing, TSA seals |
| **Documents & Archives** | `pdf-lib 1.17.1`, `jspdf 4.2.1`, `pdfjs-dist 6.5.438`, `jszip 3.10.2`, `qrcode 1.5.4` | PDF generation, redaction, binders, QR codes |
| **AI & Messaging** | `@google/genai 2.4.0` (server-side Interactions API, `gemini-helium`, `store: false`), `nodemailer 11.2.0` | Opt-in document-governance AI & optional SMTP |
| **Testing** | Vitest `5.1.2` (25 test files / 104 passing tests) | Unit, contract, schema, mobile syntax, and live E2E suites |

---

## 3. Backend Module & Service Inventory (18 Routers · 529 Endpoints · 13 Services)

### 3.1 Domain Routers (Exact Verified Route Counts — Total: **529**)
| Router File | Routes | Primary Bounded Context |
| --- | ---: | --- |
| `src/server/admin-platform-routes.ts` | 65 | Multi-tenant SaaS admin, onboarding, feature toggles, campuses |
| `src/server/routes/documents-ops-routes.ts` | 59 | Document lifecycle, submit, co-sign, finalize, void, versions, comments, export, batch requisitions |
| `src/server/enterprise-suite-routes.ts` | 52 | SSO, SCIM, MFA, workflows, physical custody, patient portal |
| `src/server/routes/cdms-leadership-routes.ts` | 52 | KPIs/trends, ZIP binders, TSA, outbox, PDF redaction, ROI portal, envelopes, referrals, routing/SLA, EMR bridge, template packs, digests, white paper |
| `src/server/routes/capture-pki-routes.ts` | 45 | Capture batches, watched folders, separator sheets, X.509 PKI signing |
| `src/server/routes/core-platform-routes.ts` | 40 | Health, OpenAPI, QR, staff auth, accounts, patients, registers, search, branding, catalog, AI field suggestions |
| `src/server/routes/dms-vault-routes.ts` | 36 | Vault binary uploads, folders, binders, policies, acknowledgements, ROI basics, OCR re-index |
| `src/server/routes/industry-leader-routes.ts` | 36 | Legal holds, chart deficiencies, retention rules, physical archive, EMPI |
| `src/server/cpanel-ops-routes.ts` | 28 | Maintenance mode, feature flags, backups, webhooks, error logs, blog/FAQ CMS |
| `src/server/routes/clinical-operations-routes.ts` | 27 | Optional ward/clinical operations (gated behind feature flags) |
| `src/server/routes/research-suite-routes.ts` | 18 | Clinical trials (EDC eCRFs, queries, SDV, DIA eTMF Zones 01–11) |
| `src/server/clinical-ops-routes.ts` | 17 | Campus scoping, tenant headers, public verification endpoints |
| `src/server/routes/developer-api-routes.ts` | 14 | OEM Developer Forms API keys, usage logs, white-label embed sessions |
| `src/server/routes/ai-governance-routes.ts` | 11 | Guarded AI Studio endpoints (PII scan, pre-sign coach, plain language, referral summary, draft template, pack diff, policy Q&A, admin toggle) |
| `src/server/seo-routes.ts` | 11 | Public SEO metadata, sitemaps, structured route HTML injection |
| `src/server/doctor-health-routes.ts` | 9 | Provider directory & health network sync hooks |
| `src/server/routes/form-suggestions-routes.ts` | 5 | Staff form improvement suggestions + duplicate-form prevention |
| `src/server/routes/clinical-ocr-routes.ts` | 4 | Scan-to-ward OCR commit + Visit Packet cross-form autofill & validation |
| **Total** | **529** | *(18 active routers; `route-context.ts` holds shared rate limiters & helpers)* |

### 3.2 Core Domain Services (`src/server/services/`)
1. `opes-ai-governance.ts` — Server-side Gemini Interactions API wrapper (`gemini-helium`, `store: false`, JSON Schema, real error mapping)
2. `opes-tsa-service.ts` — Native Ed25519-SHA256 Timestamp Authority + DB column cross-verification
3. `opes-dispatch-service.ts` — Native outbox, OTP, SSRF-guarded HMAC webhooks, HL7 MDM & FHIR DocumentReference payloads
4. `opes-binder-zip.ts` — Binary `.zip` Accreditation & Audit Defense Binder builder (7 structured artifacts)
5. `opes-pdf-redactor.ts` — True server-side `pdf-lib` permanent black mask engine & metadata scrubber
6. `opes-template-pack-installer.ts` — Real provisioning of built-in & custom regulatory packs into `document_templates`
7. `opes-routing-enforcer.ts` — Live conditional approval & extra-role enforcement on submit/co-sign
8. `opes-retention-scheduler.ts` — Automated retention/cold-archive sweeps respecting `legalHold = false`
9. `opes-executive-digest.ts` — TSA-sealed Executive Compliance Digest PDF generator
10. `distributed-lock.ts` — PostgreSQL `pg_try_advisory_lock` multi-instance scheduler coordinator
11. `clinical-ocr-service.ts` — OCR extraction pipeline & field mapping
12. `clinical-operations-service.ts` — Optional care operations logic (default off)
13. `sms-messaging-service.ts` — Optional SMS/WhatsApp provider adapter (default off)

---

## 4. Database Architecture (110 PostgreSQL Tables by Bounded Context)

| Domain / Bounded Context | Tables (`src/db/schema.ts`) |
| --- | --- |
| **1. Catalog & Templates (6)** | `departments`, `departmentOverrides`, `documentTemplates`, `userFavoriteTemplates`, `formSuggestions`, `terminologyCodes` |
| **2. Documents, Versions & Signing (9)** | `documentInstances`, `documentVersions`, `documentComments`, `documentLinks`, `documentShareLinks`, `documentAcls`, `signatureEnvelopes`, `envelopeSigners`, `pkiCertificates` |
| **3. Patients, Intake & Portals (6)** | `patients`, `patientMerges`, `patientOtpChallenges`, `intakeSessions`, `intakeSubmissions`, `dicomStudyLinks` |
| **4. Governance, Audit & Compliance (12)** | `auditEvents`, `accreditationBinders`, `tsaTimestamps`, `legalMatters`, `legalMatterItems`, `chartDeficiencyRules`, `chartDeficiencies`, `retentionEventRules`, `dispositionRequests`, `policyDocuments`, `policyAcknowledgements`, `redactionRecords` |
| **5. ROI & Cross-Hospital Exchange (4)** | `roiRequests`, `roiReleases`, `referralPackets`, `interopMessages` |
| **6. Capture, Vault & OCR (9)** | `captureChannels`, `captureBatches`, `captureQueueItems`, `zonalOcrTemplates`, `vaultFiles`, `vaultFileVersions`, `dmsBinders`, `dmsBinderItems`, `savedMetadataViews` |
| **7. Routing, Workflows & Automation (9)** | `routingRules`, `routingEscalationRules`, `routingTasks`, `signerDelegations`, `workflowDefinitions`, `workflowInstances`, `approvalSteps`, `backgroundJobs`, `notificationOutbox` |
| **8. EMR Bridge & Template Packs (4)** | `bridgeIngestTokens`, `bridgeIngestedItems`, `installedTemplatePacks`, `customTemplatePacks` |
| **9. Multi-Tenant, Security & Admin (17)** | `tenants`, `tenantEncryptionKeys`, `users`, `staffSessions`, `mfaSecrets`, `authFailedAttempts`, `breakTheGlassGrants`, `ssoProviders`, `ssoAuthStates`, `platformSettings`, `opsSettings`, `hospitalBranding`, `hospitalOnboardingRequests`, `scheduledBackups`, `serverErrorLogs`, `webhookDeliveries`, `outboundMessages` |
| **10. Developer API, Vendors & Misc (8)** | `developerApiKeys`, `developerApiUsageLogs`, `developerEmbedSessions`, `vendors`, `contracts`, `clinicalMacros`, `userNotificationReads`, `mobilePushTokens` |
| **11. Physical Records Archive (3)** | `physicalLocations`, `physicalRecords`, `physicalCustodyEvents` |
| **12. Research Suite (EDC / eTMF) (6)** | `clinicalStudies`, `clinicalStudySites`, `studySubjects`, `edcCrfRecords`, `edcDataQueries`, `etmfArtifacts` |
| **13. Knowledge Hub / Blog CMS (4)** | `blogPosts`, `blogPostComments`, `blogPostRatings`, `blogPostRevisions` |
| **14. Health Network & Optional Care Modules (13, Disabled by Default)** | `healthNetworkConfigs`, `healthNetworkSyncQueue`, `wardBedStatuses`, `sbarShiftHandovers`, `emarMedicationOrders`, `outpatientTriageQueue`, `cpoeDiagnosticOrders`, `criticalValueAlerts`, `pharmacyInventoryItems`, `clinicalMessageLogs`, `rcmInvoices`, `rcmClaims`, `paymentTransactions` |

*(Sum verified: `6+9+6+12+4+9+9+4+17+8+3+6+4+13` = **110 tables**, matching `grep -c "pgTable(" src/db/schema.ts`.)*

---

## 5. Background Schedulers & Multi-Instance Safety

All periodic jobs in `server.ts` run under PostgreSQL session advisory locks (`withAdvisoryLock`) so multiple horizontally scaled instances never double-run a sweep:
- `watched_folder_poll` — Network scanner watched-folder auto-ingest
- `sla_escalation_sweep` — Conditional routing SLA breach detection & outbox escalation
- `daily_governance_sweep` — Retention cold-archive scan (`legalHold = false` strictly enforced) + Executive Digest PDF generation
- `scheduled_platform_backup` — Automated platform metadata backup snapshots
- `queueWorkerTimer` — Pending background job queue processor
