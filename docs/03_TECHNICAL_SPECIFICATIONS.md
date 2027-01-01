# OPES CDMS — Technical Specifications & Contracts

**Version:** 1.0  
**Scope:** API Contracts, State Machines, Cryptography, Multi-Tenancy, AI Governance, Interoperability, & Runtime Environment

---

## 1. API Contract & Auth Specifications

### 1.1 Base Path & Envelope Standards
- All authenticated and public API routes live under `/api/v1/*`.
- JSON request/response bodies; UTF-8; ISO-8601 UTC timestamps.
- Standard error envelope: `{ "error": "Human-readable message", "code": "OPTIONAL_MACHINE_CODE" }`.
- Every HTTP request receives `X-Request-Id` correlation header and emits structured NDJSON logs with secret/PHI redaction.

### 1.2 Authentication Schemes
| Channel | Header / Credential | Storage & Verification |
| --- | --- | --- |
| **Staff Web / Mobile** | `Authorization: Bearer <Firebase JWT>` or signed `HttpOnly; Secure; SameSite` staff session cookie | `firebase-admin` verifyIdToken / HMAC-SHA256 `STAFF_SESSION_SECRET` |
| **OEM Developer API** | `X-API-Key` or `Authorization: Bearer opes_...` | SHA-256 hash stored in `developer_api_keys` (plaintext shown once at creation) |
| **EMR Bridge Ingest** | `Authorization: Bearer <bridge_token>` | SHA-256 hash stored in `bridge_ingest_tokens` |
| **Public Share / Referral / ROI Portals** | `X-Share-Passcode`, `X-Referral-Passcode`, `X-Roi-Passcode` *(NEVER query string)* | Salted `scrypt` hash + `crypto.timingSafeEqual`; `Cache-Control: no-store` |
| **SCIM 2.0 Directory Sync** | `Authorization: Bearer <DMS_SCIM_TOKEN>` | Constant-time compare |

### 1.3 Multi-Tenant Isolation Contract
- Tenant scope is extracted from verified user/session/header and bound to request-scoped context (`AsyncLocalStorage` in Node.js; `ThreadLocal`/Filter context in Spring Boot).
- `evaluateTenantRecordAccess(recordTenantId, scope)` **always denies** cross-tenant access (`HTTP 403`) when both `scope.tenantId` and `recordTenantId` are non-null and unequal, and blocks non-primary isolated tenants from reading `null`-tenant legacy records.
- Every list/picker and lookup route (`documentInstances`, `referralPackets`, AI `/context`, `/presign-coach`, `/plain-language`, `/referral-summary`) enforces tenant checks before returning data or invoking Gemini.

---

## 2. Core Domain State Machines

### 2.1 Clinical Document Instance Lifecycle
```text
DRAFT ──submit──▶ IN_REVIEW ──cosign (if required)──▶ FINALIZED ──print──▶ PRINTED
  │                  │                                    │
  └──void──▶ VOID    └──return──▶ DRAFT                   └──amend──▶ new child version
```
- **Invariant:** `FINALIZED` and `PRINTED` records are **immutable** (`lockedAt` set); corrections create a linked amendment (`parentDocumentId` / `parentUid`).
- **Routing Enforcer:** `submit` and `cosign` dynamically check `routing_escalation_rules` and insert required extra approval roles before transition.

### 2.2 ROI Request & Permanent Redaction Workflow
```text
RECEIVED ──review──▶ IN_REDACTION ──5-item checklist complete + approve──▶ APPROVED ──release──▶ RELEASED
                                                                                                    └──▶ RECEIPT_CONFIRMED
```
- **Invariant:** Approval blocked until all mandatory privacy checks pass. Permanent PDF redaction draws solid black vector masks over coordinates AND strips PDF author/title/producer metadata before computing pre/post SHA-256 hashes and issuing an Ed25519 TSA token.

### 2.3 Cross-Hospital Referral Exchange
```text
SENT ──public open──▶ VIEWED ──recipient ack──▶ ACKNOWLEDGED
  └──revoke/expire──▶ REVOKED | EXPIRED
```
- Snapshots attached `documentInstances` hashes at creation time; seals manifest with SHA-256; logs every view/acknowledgement.

### 2.4 Multi-Party Sequential Signing Envelope
```text
DRAFT ──send──▶ IN_PROGRESS (Signer 1 → Signer 2 → … → Signer N) ──all signed──▶ COMPLETED (+ TSA Certificate)
```
- Optional OTP challenge per signer stored hashed (`scrypt`) in `notification_outbox` / signer state.

### 2.5 Retention & Legal Hold Safety Invariant
- Automated cold-archive/disposition sweeps MUST include `WHERE legal_hold = false`. Any record linked to an active `legal_matters` hold is unconditionally skipped.

---

## 3. Cryptographic Specifications

| Primitive | Specification | Purpose |
| --- | --- | --- |
| **Audit Hash Chain** | `SHA-256(prevHash \| templateCode \| action \| actorName \| actorEmail \| canonicalJson(details))` under `pg_advisory_xact_lock(7892341)` (genesis = 64 zeros) | Tamper-evident append-only journal (`audit_events`) |
| **Scheduler Advisory Locks** | `SHA-256("opes:" + lockName)` → first 8 bytes as signed 63-bit big-endian integer (`(hi & 0x7fffffff) << 32 \| lo`) via `pg_try_advisory_lock` | Single-replica execution across horizontally scaled servers |
| **Native TSA Seal** | **Ed25519** signature over exact-order JSON `{ v:"1.0", standard:"OPES-RFC3161-PROFILE", authority:"OPES Native TSA", keyId, serialNumber, subjectType, subjectRef, digestAlg:"SHA-256", digestHex, genTime }` using `OPES_TSA_PRIVATE_KEY_PEM`; `keyId = "OPES-TSA-" + SHA256(publicKeyPem)[0..12].toUpperCase()`; `tokenHash = SHA256(canonicalPayload + "|" + signatureB64)` | Non-repudiation timestamps cross-verified against DB columns |
| **PHI Envelope Encryption** | **AES-256-GCM** (12-byte random IV): Master KEK = 32-byte hex if `PHI_ENCRYPTION_MASTER_KEY` is 64 hex chars, else `SHA-256("opes-phi-kek:" + raw)`. Wrapped DEK format: `kek1:<ivB64Url>:<tagB64Url>:<ctB64Url>` (AAD: `opes-dek-wrap-v1`). Payload format: `enc:v1:<keyId>:<ivB64Url>:<tagB64Url>:<ctB64Url>` (AAD: `<aadContext>:<keyId>`, default `phi-v1`). | Per-tenant encryption at rest |
| **Passcodes & PINs** | Salted **scrypt** (`salt = 16 random bytes hex`, `keyLen = 32`, default `N=16384, r=8, p=1`), stored as `<saltHex>:<derivedHex>` + `timingSafeEqual` | Zero plaintext or fast-hash storage |
| **Webhook Signatures** | `X-OPES-Seal: sha256=<HMAC-SHA256(secret, body)>` | Verifiable outbound EMR Bridge & Outbox Relay callbacks |

---

## 4. Document-Governance AI Specifications

| Endpoint | Method | Guards | Output Schema (Structured JSON) |
| --- | --- | --- | --- |
| `/api/v1/ai-governance/status` | `GET` | `requireAuth` | `{ enabled, geminiConfigured, model, storeEnabled: false, humanReviewRequired: true, canManageSettings }` |
| `/api/v1/ai-governance/context` | `GET` | `requireAuth`, tenant filter | `{ documents[], referrals[], publishedPolicyCount, departments[], regulatoryPacks[] }` |
| `/api/v1/ai-governance/settings` | `PATCH` | `requireAuth`, `isAdminRole` | `{ enabled }` (updates `platform_settings.feature_flags_json.aiAssistEnabled`) |
| `/api/v1/ai-governance/pii-redaction-scan` | `POST` | `requireAuth`, `aiSuggestLimiter`, kill-switch | `{ findings[{ category, snippetMasked, pageIndex, x, y, width, height, rationale, confidence }], disclaimer }` |
| `/api/v1/ai-governance/presign-coach` | `POST` | `requireAuth`, `aiSuggestLimiter`, kill-switch, tenant check | `{ readinessScore, verdict, issues[{ severity, fieldOrSection, message, recommendation }], disclaimer }` |
| `/api/v1/ai-governance/plain-language` | `POST` | `requireAuth`, `aiSuggestLimiter`, kill-switch, tenant check | `{ language, readingLevel, headline, plainSummary, keyPoints[], questionsForDoctor[], disclaimer }` |
| `/api/v1/ai-governance/referral-summary` | `POST` | `requireAuth`, `aiSuggestLimiter`, kill-switch, tenant check | `{ headline, fiveBulletHandoff[5], missingItemsChecklist[], disclaimer }` |
| `/api/v1/ai-governance/draft-template` | `POST` | `requireAuth`, `aiSuggestLimiter`, kill-switch | `{ code, title, documentType, category, departmentCode, description, requiresCosign, schemaJson, disclaimer }` |
| `/api/v1/ai-governance/draft-template/save` | `POST` | `requireAuth`, `aiSuggestLimiter` | `{ template }` *(explicit human approval step)* |
| `/api/v1/ai-governance/pack-diff-explain` | `POST` | `requireAuth`, `aiSuggestLimiter`, kill-switch | `{ executiveSummary, impactedTeams[], actionChecklist[], disclaimer }` *(supports built-in + custom packs)* |
| `/api/v1/ai-governance/policy-qa` | `POST` | `requireAuth`, `aiSuggestLimiter`, kill-switch | `{ answer, citations[{ policyCode, title, version, quote }], groundedInApprovedPolicies, disclaimer }` *(strictly `PUBLISHED` policies only)* |
| `/api/v1/ai/suggest-fields` *(legacy unified)* | `POST` | `requireAuth`, `aiSuggestLimiter`, kill-switch | `{ suggestions[] }` + `AI_GOVERNANCE_ASSIST` metadata audit |

**Mandatory AI Rules:** `store: false`, model `gemini-helium`, server-side API key only, real upstream error propagation (HTTP 401/403/429/502/503 — zero simulated fallbacks), metadata-only chained audit logs (`action: 'AI_GOVERNANCE_ASSIST'`).

---

## 5. Production Environment Variable Matrix

| Variable | Required in Prod | Purpose |
| --- | --- | --- |
| `DATABASE_URL` (or `SQL_HOST`/`PORT`/`DB_NAME`/`USER`/`PASSWORD`/`SSL`) | **Yes** | Managed TLS PostgreSQL connection |
| `APP_URL` | **Yes** | Canonical public base URL for share/referral/ROI links |
| `STAFF_SESSION_SECRET` | **Yes** | 32-byte hex signing secret for staff sessions |
| `OPES_TSA_PRIVATE_KEY_PEM` | **Yes** | Persistent Ed25519 private key for verifiable multi-restart TSA seals |
| `PHI_ENCRYPTION_MASTER_KEY` | **Yes** | Master key for per-tenant AES-256-GCM DEK wrapping |
| `GEMINI_API_KEY` | Conditional | Required for AI Studio, field suggestions, and Gemini OCR |
| `DMS_STORAGE_DRIVER` (`local` / `s3`) + `DMS_S3_*` | Recommended (`s3`) | Durable binary vault with WORM Object Lock support |
| `ALLOW_DEMO_LOGIN` | Set `"false"` | Disable demo login buttons in production |
| `OPES_OUTBOX_RELAY_URL` / `SECRET` | Optional | Forward native outbox messages to SMTP/Twilio/WhatsApp gateway |
| `DMS_SMTP_*`, `TWILIO_*`, `AFRICASTALKING_*` | Optional | Optional external delivery providers |
| `DMS_TSA_URL`, `DMS_PKI_CERT_PEM`, `DMS_PKI_PRIVATE_KEY_PEM` | Optional | Optional external RFC 3161 TSA / hospital X.509 signing cert |

---

## 6. Real-Time Collaboration WebSocket Protocol (`src/server/collab.ts`)

- **Constraints:** Max payload `512 KB`, authentication timeout `15,000 ms`, heartbeat ping/pong `30,000 ms`, room ID regex `^doc:(\d+)$`.
- **Client → Server Events:** `alerts:subscribe`, `room:join` (requires valid bearer token + ACL + sensitive-dept checks), `doc:sync_request`, `field:focus`, `field:delta` (blocked if read-only), `doc:saved`.
- **Server → Client Events:** `alerts:subscribed`, `alert:push`, `room:joined`, `presence:state`, `doc:sync_state`, `field:delta`, `doc:saved`, `collab:readonly`, `auth:error`.

---

## 7. Binary Object Storage Contract (`src/server/object-storage.ts`)

- **Drivers:** `local` (default, rooted at `DMS_STORAGE_DIR`, strict path-traversal rejection blocking `..` and `\0`) or `s3` (AWS SigV4 signed `PUT`/`GET`/`DELETE` for S3, MinIO, Cloudflare R2, or GCS Interop — activates only when `DMS_STORAGE_DRIVER=s3` AND endpoint/bucket/key/secret are all set).
- **Watched Folder:** `DMS_WATCH_DIR` (default `./storage/inbox`), polled under `withAdvisoryLock('watched_folder_poll')`.

---

## 8. Role-Based Access Control (19 Roles — `src/shared/permissions.ts`)

- **Canonical Roles:** `ADMIN`, `EXECUTIVE`, `FINANCE_OFFICER`, `HR_MANAGER`, `PROCUREMENT_MANAGER`, `PHYSICIAN`, `SURGEON`, `PHARMACIST`, `CASHIER`, `NURSE`, `LAB_TECH`, `RADIOLOGIST`, `CLINICIAN`, `STAFF`, `PRINCIPAL_INVESTIGATOR`, `CRA_MONITOR`, `DATA_MANAGER`, `REGULATORY_INSPECTOR`, `API_DEVELOPER`.
- **Core Capability Matrix (mirror directly with Spring Security `@PreAuthorize`):**
  - `canEditBranding` / `canManageRoles` / `canPublishTemplate` / `canRetireTemplate` / AI kill-switch: `ADMIN` only.
  - `canFinalizeDocument`: `ADMIN`, `EXECUTIVE`, `PHYSICIAN`, `SURGEON`, `PHARMACIST`, `FINANCE_OFFICER`, `HR_MANAGER`, `PROCUREMENT_MANAGER`, `PRINCIPAL_INVESTIGATOR`.
  - `canCosignDocument`: `ADMIN`, `EXECUTIVE`, `PHYSICIAN`, `SURGEON`, `PRINCIPAL_INVESTIGATOR` (**never** the document author — `isAuthor === false`).
  - `canVoidDocument`: `ADMIN`, `EXECUTIVE`, `PHYSICIAN`, `SURGEON`.
  - `canDeleteDraft`: author or `ADMIN`/`EXECUTIVE`/`PHYSICIAN`/`SURGEON` (never `REGULATORY_INSPECTOR`).
  - `canIssueAddendum`: all roles except `STAFF` and `REGULATORY_INSPECTOR`.
  - `canCloneTemplate`: all roles except `REGULATORY_INSPECTOR`.

---

## 9. Desktop Product Isolation Contract (Pure CDMS vs. Separate EMR App)

**Hard Rule (ADR-007):** `desktop-app/` (**OPES CDMS Desktop**, `com.opescdms.desktop`) MUST contain **zero EMR features**. All EMR/clinical-operations features live exclusively inside the separate **`desktop-emr-app/`** (**OPES EMR Desktop**, `com.opeshealth.emr.desktop`) using its own isolated database (`opes-emr.sqlite`).

| Boundary Check | `desktop-app/` (OPES CDMS) | `desktop-emr-app/` (OPES EMR) |
| :--- | :--- | :--- |
| **App ID / DB** | `com.opescdms.desktop` / `opes-cdms.sqlite` | `com.opeshealth.emr.desktop` / `opes-emr.sqlite` |
| **UI Panels** | Dashboard, Form Library, Saved Documents, Document Editor/Preview, Receipts & Proforma *(document templates only)*, Reports, Studio, AI Governance Assist, Shared Folder, LAN & Collaboration Hub, Branding, Setup/Roles, Sync & License, Trust/Audit/Backup, About | Patients & Longitudinal Chart Timeline, Cashier Shifts POS/Z-Reports, Pharmacy Dispensing & Stock, Lab Results / LIS, LAN Ward Alerts, Specialty Clinical Records |
| **Forbidden IPCs in CDMS** | `opes:patients-*`, `opes:pharmacy-*`, `opes:lab-*`, `opes:cashier-*`, `opes:lan-chat-*`, `opes:specialty-*`, `opes:sync-ops`, `opes:list-ops-conflicts` | Hosted exclusively in `desktop-emr-app/electron/emr-ipc-handlers.cjs` |
| **Forbidden DB Keys in CDMS** | `offline_patients_v1`, `offline_cashier_shifts_v1`, `offline_pharmacy_inventory_v1`, `offline_pharmacy_dispensations_v1`, `offline_lab_results_v1`, `offline_lan_messages_v1`, `offline_specialty_records_v1` | Isolated in `desktop-emr-app/electron/emr-db-module.cjs` |
| **Automated Gate** | `node desktop-app/scripts/verify-desktop.cjs` fails build if any forbidden EMR symbol/panel/IPC returns | Standalone app manifest + extraction package verified |

