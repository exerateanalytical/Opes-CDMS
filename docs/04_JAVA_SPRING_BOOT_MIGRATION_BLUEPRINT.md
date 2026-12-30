# OPES CDMS — Java Spring Boot + PostgreSQL Migration Blueprint

**Target Stack:** Java 21 (LTS) · Spring Boot 3.4.x · PostgreSQL 16 · Flyway · Spring Security 6 · Spring Data JPA / Hibernate 6 (with `hypersistence-utils` for JSONB) · Maven (or Gradle Kotlin DSL)  
**Migration Pattern:** Zero-downtime **Strangler Fig** behind reverse proxy (Nginx / Cloud Run / Envoy) sharing the **exact same PostgreSQL schema & React/Expo frontends**.

> **Package Naming Note:** The existing OpenAPI blueprint in `src/server/openapi.ts` uses `com.meridian.clinical.*`. Standardize new Spring Boot modules under `com.opes.cdms.*` (or keep `com.meridian.clinical.*` if OEM branding requires it—pick one before Phase 1 and do not mix both).

---

## 1. Exact Technology & Library Mapping (Node.js → Java Spring Boot)

| Concern | Current Node.js / TS Package | Target Java 21 / Spring Boot Equivalent |
| --- | --- | --- |
| **HTTP Server & Routing** | Express `4.21.2` | `spring-boot-starter-web` (`@RestController`, `@RequestMapping`) |
| **Validation** | `zod 4.6.7` | `spring-boot-starter-validation` (Jakarta Bean Validation + Records) |
| **ORM & Migrations** | `drizzle-orm` + `drizzle-kit` + `pg` | `spring-boot-starter-data-jpa` + `org.postgresql:postgresql` + `flyway-core` + `flyway-database-postgresql` (+ `jooq` optional for complex analytics/GIN FTS queries) |
| **JSONB Support** | Drizzle `jsonb()` | Hibernate 6 `@JdbcTypeCode(SqlTypes.JSON)` |
| **Authentication** | `firebase-admin` + HMAC sessions | `spring-boot-starter-security` + `com.google.firebase:firebase-admin` + Spring Security JWT Filter + `SessionAuthFilter` |
| **Multi-Tenant Context** | `AsyncLocalStorage` (`tenant-context.ts`) | `TenantContextHolder` (`ThreadLocal` cleared in `finally` inside `OncePerRequestFilter`) + Hibernate `@Filter` / explicit `TenantAccessEvaluator` |
| **Rate Limiting** | Custom in-memory limiter (`route-context.ts`) | **Bucket4j** (backed by PostgreSQL or Redis for multi-instance limits) |
| **WebSockets (Collab)** | `ws 8.23.4` | `spring-boot-starter-websocket` (STOMP or raw `TextWebSocketHandler` keeping `/collab` protocol compatible with frontend) |
| **PDF Generation** | `jspdf 4.2.1` | **OpenPDF** (`com.github.librepdf:openpdf`) or **Apache PDFBox 3.x** |
| **PDF Redaction & Metadata Scrub** | `pdf-lib 1.17.1` | **Apache PDFBox 3.x** (`PDPageContentStream.addRect` + `fill` + strip `PDDocumentInformation` & XMP metadata) |
| **ZIP Accreditation Binders** | `jszip 3.10.2` | Java built-in `java.util.zip.ZipOutputStream` (streaming — lower memory footprint than JSZip!) |
| **QR Codes** | `qrcode 1.5.4` | **ZXing** (`com.google.zxing:core` + `javase`) |
| **Cryptography (Ed25519 / AES-GCM / scrypt)** | Node `node:crypto` | JDK 21 `KeyPairGenerator.getInstance("Ed25519")` / `Signature.getInstance("Ed25519")`, `Cipher.getInstance("AES/GCM/NoPadding")`, **BouncyCastle** `SCrypt` (`org.bouncycastle:bcprov-jdk18on`) + `MessageDigest.isEqual` |
| **Background Locking & Jobs** | `pg_try_advisory_lock` (`distributed-lock.ts`) | Spring `@Scheduled` + **ShedLock** (`shedlock-provider-jdbc-template`) OR direct `JdbcTemplate` `SELECT pg_try_advisory_lock(?)` using the **same lock keys** during dual-run cutover |
| **Email / Relay** | `nodemailer 11.2.0` + `fetch` | `spring-boot-starter-mail` + Spring `RestClient` with custom **SSRF-blocking `DnsResolver` / IP validator** |
| **AI Governance** | `@google/genai 2.4.0` Interactions API | Official Google GenAI Java SDK / Spring `RestClient` calling Gemini Interactions API (`store: false`, `gemini-helium`, structured JSON schema) |
| **OpenAPI / Swagger** | Custom `openapi.ts` | `springdoc-openapi-starter-webmvc-ui` matching exact `/api/v1/*` contract |
| **Testing** | Vitest (`25` files / `104` tests) | **JUnit 5** + **Spring Boot Test** + **Testcontainers (PostgreSQL 16)** + **RestAssured / MockMvc** |
| **Observability** | NDJSON `logger.ts` | Logback JSON encoder (`logstash-logback-encoder`) + `spring-boot-starter-actuator` + Micrometer / Prometheus |

---

## 2. Recommended Spring Boot Project Structure (Modular Monolith)

```text
opes-cdms-backend/
├── pom.xml                                  # Java 21, Spring Boot 3.4.x
├── Dockerfile                               # Multi-stage Eclipse Temurin 21 JRE Alpine
└── src/main/
    ├── resources/
    │   ├── application.yml                  # Maps exact same env vars (DATABASE_URL, OPES_TSA_PRIVATE_KEY_PEM, etc.)
    │   └── db/migration/
    │       ├── V1__baseline_schema.sql      # Baseline dump of all 110 existing PostgreSQL tables & GIN indexes
    │       ├── V2__audit_chain_constraints.sql
    │       └── V3__...                      # Future additive migrations ONLY
    └── java/com/opes/cdms/
        ├── OpesCdmsApplication.java
        ├── common/
        │   ├── config/                      # SecurityConfig, WebSocketConfig, OpenApiConfig, JacksonConfig
        │   ├── security/                    # FirebaseJwtFilter, StaffSessionFilter, ApiKeyFilter, BridgeTokenFilter, SsrfSafeHttpClient
        │   ├── tenant/                      # TenantScope, TenantContextHolder, TenantContextFilter, TenantAccessEvaluator
        │   ├── crypto/                      # AuditChainService, Ed25519TsaService, TenantDekCryptoService, ScryptPasswordHasher
        │   ├── lock/                        # PgAdvisoryLockService
        │   └── error/                       # GlobalExceptionHandler (matches {error, code} JSON envelope)
        ├── catalog/                         # departments, department_overrides, document_templates, form_suggestions, terminology_codes
        ├── documents/                       # document_instances, document_versions, comments, links, share_links, acls, envelopes, pki
        ├── patients/                        # patients, patient_merges, otp_challenges, intake_sessions, intake_submissions, dicom
        ├── vault/                           # capture_*, zonal_ocr_templates, vault_files*, dms_binders*, saved_metadata_views
        ├── governance/                      # accreditation_binders, legal_matters*, deficiencies*, retention*, policies*, redaction_records
        ├── exchange/                        # roi_requests, roi_releases, referral_packets, interop_messages, bridge_*
        ├── routing/                         # routing_*, signer_delegations, workflow_*, approval_steps, background_jobs, notification_outbox
        ├── packs/                           # installed_template_packs, custom_template_packs, TemplatePackInstallerService
        ├── ai/                              # AiGovernanceService, AiGovernanceController, AiFeatureFlagGuard
        ├── research/                        # clinical_studies, sites, subjects, edc_*, etmf_artifacts
        ├── devapi/                          # developer_api_keys, usage_logs, embed_sessions
        ├── admin/                           # tenants, encryption_keys, users, sessions, mfa, sso, settings, branding, backups, cms
        ├── schedulers/                      # WatchedFolderScheduler, SlaEscalationScheduler, DailyGovernanceScheduler, BackupScheduler
        └── optionalcare/                    # Disabled by default behind feature flags (care*Enabled = false)
```

---

## 3. Router-to-Controller Migration Map (All 18 Current Routers)

| Current Node.js Router | Target Spring Boot Package & Controller(s) |
| --- | --- |
| `core-platform-routes.ts` | `admin.AuthController`, `catalog.CatalogController`, `patients.PatientController`, `common.SearchController`, `admin.BrandingController`, `ai.LegacyFieldSuggestController` |
| `documents-ops-routes.ts` | `documents.DocumentController`, `documents.DocumentVersionController`, `documents.BatchRequisitionController` |
| `dms-vault-routes.ts` | `vault.VaultController`, `vault.BinderController`, `governance.PolicyController` |
| `clinical-ocr-routes.ts` | `vault.ClinicalOcrController` (+ cross-form Visit Packet validator) |
| `capture-pki-routes.ts` | `vault.CaptureController`, `documents.PkiSigningController` |
| `form-suggestions-routes.ts` | `catalog.FormSuggestionController` |
| `industry-leader-routes.ts` | `governance.LegalHoldController`, `governance.DeficiencyController`, `governance.RetentionController`, `governance.PhysicalArchiveController` |
| `developer-api-routes.ts` | `devapi.DeveloperApiController`, `devapi.EmbedSessionController` |
| `research-suite-routes.ts` | `research.ClinicalStudyController`, `research.EdcController`, `research.EtmfController` |
| `cdms-leadership-routes.ts` | `governance.IntelligenceController`, `governance.AccreditationBinderController`, `common.crypto.TsaController`, `routing.OutboxController`, `governance.RedactionController`, `exchange.RoiPortalController`, `documents.EnvelopeController`, `exchange.ReferralController`, `routing.RoutingRuleController`, `exchange.EmrBridgeController`, `packs.TemplatePackController`, `governance.ExecutiveDigestController` |
| `ai-governance-routes.ts` | `ai.AiGovernanceController` |
| `admin-platform-routes.ts` | `admin.TenantAdminController`, `admin.OnboardingController` |
| `cpanel-ops-routes.ts` | `admin.CpanelOpsController`, `admin.BackupController`, `admin.WebhookController`, `admin.CmsBlogController` |
| `clinical-ops-routes.ts` | `common.tenant.CampusController`, `documents.PublicVerifyController` |
| `doctor-health-routes.ts` | `patients.HealthNetworkController` |
| `enterprise-suite-routes.ts` | `admin.SsoScimController`, `admin.MfaController`, `routing.WorkflowController` |
| `clinical-operations-routes.ts` | `optionalcare.*` *(feature-flag gated `false`)* |
| `seo-routes.ts` | `common.web.SeoHtmlFilter` (or handled at Nginx/CDN layer) |

---

## 4. Critical Cryptographic & Compatibility Rules During Migration

**Do NOT break existing hashes or keys when switching from Node.js to Java!**

1. **SHA-256 Audit Chain (`audit_events`):**
   - Exact preimage: `prevHash + "|" + (templateCode ?? "") + "|" + action + "|" + actorName + "|" + actorEmail + "|" + canonicalSortedJson(details)`
   - Acquire exact PostgreSQL transaction lock: `SELECT pg_advisory_xact_lock(7892341)` inside `@Transactional`.
   - Write a **cross-language golden test** verifying Java produces the exact same SHA-256 hex as Node.js `computeAuditEntryHash`!
2. **Ed25519 TSA Signatures (`tsa_timestamps`):**
   - Reuse the exact PKCS#8 PEM from `OPES_TSA_PRIVATE_KEY_PEM`.
   - Verify DB columns (`digest_hex`, `serial_number`, `key_id`, `subject_type`, `subject_ref`) match the parsed signed `canonical_payload` JSON.
   - Write a golden test confirming a token signed by Node.js verifies cleanly in Java (and vice versa!).
3. **Passcodes & PINs (`scrypt`):**
   - Match the exact salt/N/r/p encoding used by `hashSharePasscode` in Node.js so existing active share, referral, and ROI links continue validating seamlessly after cutover!
4. **PostgreSQL Schema Baseline (`V1__baseline_schema.sql`):**
   - Generate from the live PostgreSQL schema via `pg_dump --schema-only --no-owner --no-privileges`.
   - Keep `spring.jpa.hibernate.ddl-auto: validate` in staging and production (NEVER `create` or `update`).
   - Preserve exact column names (`snake_case`) and all `GIN` full-text search indexes.
5. **AI Governance Parity:**
   - Mirror `store: false`, `gemini-helium`, `aiAssistEnabled` flag check in `platform_settings.feature_flags_json`, `AI_GOVERNANCE_ASSIST` metadata-only audit log, tenant checks (`evaluateTenantRecordAccess`), Bucket4j 30 req/min limit, and exact HTTP error mapping (never fabricated fallbacks!).

---

## 5. Phased Zero-Downtime Migration Plan (Strangler Fig)

| Phase | Deliverables | Exit Criteria |
| --- | --- | --- |
| **Phase 0: Baseline & Golden Vectors** | Freeze `pg_dump` schema → `V1__baseline_schema.sql`; export OpenAPI 3.1 contract; generate golden vectors for audit hash, Ed25519 TSA, and `scrypt` passcodes. | Vectors checked into test fixtures. |
| **Phase 1: Spring Boot Skeleton & Security** | Maven/Gradle project, Flyway validation against cloned PG 16 DB, Firebase/Session/API-Key/Bridge filters, `TenantContextHolder`, SSRF-safe `RestClient`, global `{error, code}` handler. | Auth & cross-tenant Testcontainers tests green. |
| **Phase 2: Core CDMS Engine** | `catalog`, `documents`, `patients`, `common.crypto` (Audit Chain + Ed25519 TSA), `routing` enforcer, public verify portal. | Golden hash/TSA parity verified; document lifecycle E2E green. |
| **Phase 3: Compliance, Portability & PDF/ZIP** | PDFBox permanent redaction + metadata scrub, streaming `ZipOutputStream` binder builder, ROI & Referral public portals, Envelopes, EMR Bridge push-back, Template Packs, Executive Digest, Retention scheduler (`legal_hold = false`). | Binary PDF/ZIP extraction & tamper-rejection tests green. |
| **Phase 4: AI Governance & Vault/OCR** | `ai` module (`AiGovernanceController` + `AiGovernanceService`), Vault S3/local driver, OCR commit + Visit Packet validator, WebSocket `/collab`. | All 11 AI routes + legacy `suggest-fields` parity + WS collab green. |
| **Phase 5: Enterprise, Research & Admin** | `research` (EDC/eTMF), `devapi`, `admin` (cPanel, backups, SSO/SCIM/MFA, CMS), `optionalcare` (flags `false`). | Full 529-route contract diff = 0 breaking changes. |
| **Phase 6: Shadow Traffic, Canary & Cutover** | Route read-only endpoints first (10% → 50% → 100%) via reverse proxy; enable Java schedulers while disabling Node.js schedulers cleanly using advisory locks; keep Node.js hot rollback for 14 days. | Zero 5xx regressions, p95 latency ≤ baseline, audit chain unbroken. |

---

## 6. Exact Java Implementation Compatibility Notes

1. **PostgreSQL Advisory Lock Parity (`PgAdvisoryLockService.java`):**
   - Scheduler lock key formula MUST match Node.js `lockNameToKey`:
     `byte[] buf = MessageDigest.getInstance("SHA-256").digest(("opes:" + lockName).getBytes(UTF_8));`
     `long hi = ByteBuffer.wrap(buf, 0, 4).getInt() & 0x7fffffffL;`
     `long lo = Integer.toUnsignedLong(ByteBuffer.wrap(buf, 4, 4).getInt());`
     `long key = (hi << 32) | lo;`
   - Audit chain transaction lock MUST use fixed constant **`7892341L`** (`SELECT pg_advisory_xact_lock(7892341)`).
2. **`scrypt` Passcode Parity (`ScryptPasswordHasher.java`):**
   - Decode `<saltHex>:<derivedHex>` (16-byte random salt encoded as 32 hex chars, 32-byte derived key as 64 hex chars).
   - Call BouncyCastle `SCrypt.generate(clean.getBytes(UTF_8), saltHex.getBytes(UTF_8), 16384, 8, 1, 32)` (NOTE: Node's `scryptSync(clean, salt, 32)` passes the **hex string UTF-8 bytes** as the salt, NOT decoded binary bytes!). Verify with `MessageDigest.isEqual`.
3. **AES-256-GCM DEK/PHI Parity (`TenantDekCryptoService.java`):**
   - KEK wrap envelope: `kek1:<ivB64Url>:<tagB64Url>:<ctB64Url>` with AAD `opes-dek-wrap-v1` (note: Java `AES/GCM/NoPadding` appends the 16-byte tag to ciphertext, so split/join tag explicitly!).
   - PHI payload envelope: `enc:v1:<keyId>:<ivB64Url>:<tagB64Url>:<ctB64Url>` with AAD `<aadContext>:<keyId>` (default `phi-v1`).
4. **Ed25519 TSA Parity (`Ed25519TsaService.java`):**
   - Preserve exact JSON field order (`LinkedHashMap`): `v`, `standard`, `authority`, `keyId`, `serialNumber`, `subjectType`, `subjectRef`, `digestAlg`, `digestHex`, `genTime`.
   - `keyId = "OPES-TSA-" + sha256Hex(publicKeyPem).substring(0, 12).toUpperCase()`.
5. **WebSocket `/collab` Parity (`CollaborationSocketHandler.java`):**
   - Enforce 512 KB max text size, 15s auth deadline, 30s ping/pong heartbeat, and mirror exact event names in `docs/03_TECHNICAL_SPECIFICATIONS.md` §6 so the React SPA switches seamlessly with zero frontend rewrites.
6. **Spring `application.yml` Key Mapping:**
   - Map `DATABASE_URL` → `spring.datasource.url`, `OPES_TSA_PRIVATE_KEY_PEM` → `opes.tsa.private-key-pem`, `PHI_ENCRYPTION_MASTER_KEY` → `opes.crypto.master-key`, `GEMINI_API_KEY` → `opes.ai.gemini-api-key`, `DMS_STORAGE_*` → `opes.storage.*`, and keep `spring.jpa.hibernate.ddl-auto: validate` + `spring.flyway.baseline-on-migrate: false`.

