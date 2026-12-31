# Security Summary

**Reviewed Files**: 73
**Issues Resolved**: 34

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Public Onboarding Account Takeover | `src/server/clinical-ops-service.ts` | 76 | `submitHospitalOnboarding` and `provisionIsolatedHospitalTenant` accepted an existing staff email, elevated that user to `ADMIN`, reassigned their tenant, and returned a signed session token without verifying ownership. | High | Fixed | Added duplicate-email checks against `users` (lowercased) so onboarding rejects existing emails and forces authenticated sign-in instead of hijacking or elevating an existing account. |
| Payment Webhook Spoofing (PayPal & MTN MoMo) | `src/server/admin-platform-service.ts`, `src/server/admin-platform-routes.ts` | 1162, 357 | Webhook callbacks trusted unverified JSON payload statuses and missing secrets, allowing forged `COMPLETED` / `SUCCESSFUL` updates to subscription invoices. | High | Fixed | Verified PayPal webhooks via PayPal's signature verification API (when `PAYPAL_WEBHOOK_ID` is set) plus authoritative Orders v2 status lookups, enforced timing-safe `MTN_MOMO_CALLBACK_SECRET` + authoritative MoMo collection status queries, and returned HTTP `401` on verification failure. |
| Vault & Capture Preview Inline Content & Sensitivity Gaps | `server.ts`, `src/server/enterprise-dms-repository.ts` | 270, 4335 | Vault downloads, capture previews, and version uploads/downloads allowed inline rendering of non-raster/HTML/SVG files, skipped MIME allowlisting on new versions, and omitted HR/Finance sensitivity checks on capture previews and vault version operations. | High | Fixed | Restricted inline disposition strictly to `SAFE_INLINE_MIMES` (PDF + raster images), enforced `Content-Security-Policy: default-src 'none'; sandbox` + `X-Content-Type-Options: nosniff` + sanitized filenames, enforced `ALLOWED_VAULT_MIMES` on versions, and added `canAccessSensitiveDept()` checks on capture previews and vault version endpoints. |
| Document Delivery & Enterprise Workflow Target Authorization | `src/server/clinical-ops-routes.ts`, `src/server/enterprise-suite-routes.ts` | 212, 107 | `POST /api/v1/documents/:id/deliver`, `POST /api/v1/enterprise/workflows/:id/run`, and `POST /api/v1/enterprise/envelopes` did not validate HR/Finance compartmentalization or resource ACL permissions before acting on target records. | High | Fixed | Enforced document/file existence lookup (`404`), `canAccessSensitiveDept()` compartmentalization checks, and `checkResourceAclAccess(..., 'VIEW')` authorization before delivering documents, triggering workflows, or dispatching e-sign envelopes. |
| Saved Views & Document Links Ownership Bypass | `src/server/enterprise-dms-repository.ts`, `server.ts` | 2776, 3046 | `DELETE /api/v1/dms/saved-views/:id` and `DELETE /api/v1/dms/links/:id` permitted any signed-in staff user to delete another user's saved views or document links. | Medium | Fixed | Passed authenticated `actor` (`email`, `role`) into `deleteSavedMetadataView()` and `deleteDocumentLink()` and restricted deletion to the creator or `ADMIN`/`EXECUTIVE` roles (`403` otherwise). |
| Public Signing / ROI Rate Limiting & Payload Validation | `src/server/enterprise-suite-routes.ts`, `src/server/admin-platform-routes.ts` | 151, 823 | Public signing/ROI endpoints lacked IP rate limiting, intake/signing signatures and admin blog cover URLs allowed non-raster or unsafe image strings, `alert-test` accepted unvalidated email destinations, and several routes leaked raw internal errors. | Medium | Fixed | Added `publicPortalLimiter` (40 req/min) on public sign/ROI endpoints, restricted `signatureDataUrl` to base64 raster PNG/JPEG/WEBP/GIF data URLs, restricted blog `coverImageUrl` to HTTPS or relative paths, validated `alert-test` email addresses with Zod, and sanitized `500` error responses. |
| JSON-LD `<` Script Break-Out Escape | `src/server/seo-routes.ts` | 582 | Server-rendered `<script type="application/ld+json">` tags interpolated `JSON.stringify(...)` directly without escaping `<`. | Medium | Fixed | Escaped `<` characters as `\u003c` inside both `jsonLd` and `blogJsonLd` inline script blocks. |
| Docker Build, Readiness Probe & Body Size Limit | `Dockerfile`, `src/server/admin-platform-service.ts`, `server.ts`, `.env.example` | 10, 1697, 227 | `Dockerfile` used unconditional `npm ci` (failing without `package-lock.json`), `getDeepReadinessStatus()` checked `tableCount >= 50` (actual schema has 63 tables), `express.json()` default `100kb` or `12mb` risked cutting off 12MB base64 PDFs/attachments, and production webhook/session env vars were undocumented. | Medium | Fixed | Updated `Dockerfile` to detect `package-lock.json` cleanly, aligned deep readiness to `tableCount >= 60`, raised `express.json({ limit: '18mb' })`, and documented `STAFF_SESSION_SECRET`, `DEMO_ACCOUNT_PASSWORD`, `PAYPAL_WEBHOOK_ID`, and `MTN_MOMO_CALLBACK_SECRET` in `.env.example`. |
| Client Crash Resilience, Vault Download Extension & Mobile Responsiveness | `src/components/ErrorBoundary.tsx`, `src/components/PatientsView.tsx`, `src/components/IntakeQueueView.tsx`, `src/components/AuditView.tsx`, `src/components/ReviewQueueView.tsx`, `src/components/AccountView.tsx`, `src/components/BrandingView.tsx` | 1, 161 | Render exceptions produced a blank screen, Patient Dossier downloads hardcoded `.pdf` for PNG/JPEG scans, SVG uploads remained selectable in Account/Branding file inputs, and narrow (`375px`) viewports squeezed/clipped toolbar and table action controls. | Medium | Fixed | Wrapped `<App />` in `ErrorBoundary`, inferred file extension from `Content-Disposition`/MIME type in `PatientsView`, removed `image/svg+xml` from upload inputs to match server validation, and applied responsive flex/table sizing across Intake Queue, Audit, Review Queue, Account, and Branding views. |
| Real-Time Collaboration Access Control | `src/server/collab.ts` | 145 | `room:join` verified only a Firebase token and immediately joined the socket to any room ID while trusting the client-supplied `role` field, allowing unauthorized clinicians to view live edits on restricted HR/Finance documents or spoof role presence. | High | Fixed | Enforced `^doc:(\d+)$` room validation, looked up the authoritative user role from PostgreSQL and document department sensitivity settings, blocked unauthorized `HR`/`FIN` rooms with close code `4003`, added a 15-second auth timeout, payload size caps, and 30-second proxy keepalive heartbeats. |
| Unified Search Sensitive Data Exposure | `server.ts` | 677 | `GET /api/v1/search` called `unifiedSearch()` without passing the authenticated viewer's role and email, bypassing HR/Finance record and vault access filters. | High | Fixed | Loaded the authenticated user record and passed `viewer: { role, email }` into `unifiedSearch()` so restricted HR/Finance records and vault files are filtered cleanly. |
| Review Queue & Audit Log Sensitivity Filtering | `src/server/repository.ts` | 1327 | `listReviewQueue()` and `listRecentAudit()` returned metadata for all departments, including restricted HR/Finance documents, regardless of caller permissions. | Medium | Fixed | Added optional viewer filtering in `listReviewQueue()` and `listRecentAudit()` backed by `opsSettings.restrictHrFinance` and `canAccessSensitiveDept()`. |
| Document Lifecycle, Approval & Share Sensitivity Guards | `server.ts` | 1412 | Lifecycle routes (`DELETE`, `restore`, `submit-review`, `addendum`, `void`, `finalize`, `cosign`, `print-log`, `download-log`), comments, approvals, `execute`, and shares lacked `isAllowedSensitiveDoc()` checks (and `restore` lacked checkout lock enforcement). | High | Fixed | Added `isAllowedSensitiveDoc()` checks across all missing document/comment/approval/share routes, enforced formal checkout lock validation on version restore, and added role/ownership checks on document workflow execution. |
| DMS Vault, Check-Out/In, Binders & ROI Access Guards | `src/server/dms-repository.ts` | 660 | Vault OCR/metadata/deletion, formal check-out/in, binder item resolution, and Release of Information (ROI) previews lacked sensitivity checks, and ROI previews + vault/vendor/contract/macro/binder deletions allowed unprivileged staff actions. | High | Fixed | Added `isViewerAllowedSensitive()` enforcement on vault OCR/edit/delete, checkout/checkin, binder item linking/listing, and ROI generation; restricted ROI previews and releases via `canManageRoiRelease()`; and enforced creator/admin/finance role rules on deletions. |
| Branding & HTML Export Script Execution Risk | `server.ts`, `src/lib/clinical-html.ts` | 241 | `safeImageUrl` permitted `data:image/svg+xml` payloads inside hospital branding/signature fields, and standalone HTML exports retained any injected `<img src>` or active DOM tags. | Medium | Fixed | Restricted `data:image/*` URLs strictly to base64 raster formats (`png`, `jpeg`, `jpg`, `webp`, `gif`), added `Content-Security-Policy: default-src 'none'` on `/api/v1/qr`, and stripped active tags and unsafe image URLs during HTML snapshot export. |
| CSV Formula Injection & Header Filenames | `src/server/interoperability.ts`, `server.ts` | 47 | CSV cell serialization in `buildFlatCsv()` and `buildErpCsvExport()` did not neutralize leading spreadsheet formula triggers (`=`, `+`, `-`, `@`, tab, carriage return), and export `Content-Disposition` filenames were unescaped. | Medium | Fixed | Updated `escapeCsvCell()` to quote/prefix formula triggers with a leading apostrophe (preserving plain negative numbers) and sanitized exported `Content-Disposition` filenames. |
| Authenticated Template Offline Cache | `vite.config.ts` | 69 | The PWA Service Worker cached `/api/v1/templates`, risking stale or cross-user custom draft template responses on shared clinical workstations. | Low | Fixed | Narrowed Workbox `runtimeCaching` strictly to public `/api/v1/departments` and `/api/v1/openapi.json` metadata. |
| Live-Server Production Startup & Build Scripts | `package.json`, `server.ts` | 33 | `tsx` lived only in `devDependencies` (breaking `npm start` after `npm ci --omit=dev`), unknown `/api/*` paths fell through to `index.html` in production, and invalid JSON or `SIGTERM` had no dedicated JSON error or pool shutdown handlers. | Medium | Fixed | Moved `tsx` to runtime `dependencies`, added `"db:push"`, mounted an `/api` JSON 404 handler before the SPA fallback, added a global JSON error handler and DB-probed `/api/health` + `/healthz` endpoints, and implemented graceful `SIGTERM`/`SIGINT` HTTP/WS/PostgreSQL shutdown. |
| Live Database Connection & SSL Flexibility | `src/db/index.ts`, `src/db/drizzle.config.ts`, `src/lib/firebase-admin.ts` | 1 | PostgreSQL configuration only checked Cloud SQL `SQL_*` variables without `DATABASE_URL`, standard `PG*` variables, or configurable TLS SSL; Firebase project override relied solely on bundled JSON. | Medium | Fixed | Added `DATABASE_URL`, `PG*`, `SQL_PORT`, `SQL_POOL_MAX`, and configurable SSL/TLS support in Drizzle and `pg`, plus `FIREBASE_PROJECT_ID` env override and full `.env.example` documentation. |
| Third-Party Dependency Audit | `bun.lock` | 1 | Checked locked npm packages for known security advisories prior to live deployment. | Low | Fixed | Verified `bun audit` found zero production Express, PostgreSQL, Firebase Admin, or Gemini SDK vulnerabilities (remaining 4 moderate advisories are dev/build-time `esbuild`, `glob`, and `minimatch` helpers inside Drizzle Kit / Vite / PWA tooling). |
| PKI Certificate History Authentication | `src/server/routes/capture-pki-routes.ts` | 1362 | `GET /api/v1/dms/pki/certificates` exposed the hospital's internal PKI CA rotation history without `requireAuth` authentication. | Medium | Fixed | Added `requireAuth` middleware to `GET /api/v1/dms/pki/certificates` while keeping only the single active public verification certificate on `/api/v1/dms/pki/certificate`. |
| Outbound Webhook, OIDC & Timestamp URL Validation | `src/server/sso-runtime.ts`, `src/server/developer-forms-api.ts`, `src/server/services/opes-dispatch-service.ts`, `src/server/cpanel-ops-service.ts`, `src/server/health-network-service.ts`, `src/server/enterprise-suite-identity.ts` | 1 | Outbound URL checks did not uniformly strip IPv6 brackets, block carrier-grade NAT (`100.64.0.0/10`) and IPv4-mapped IPv6 (`::ffff:*`) addresses, validate `DMS_TSA_URL`, or reject HTTP redirects (`redirect: 'error'`) during outbound `fetch()` calls. | High | Fixed | Normalized bracketed IPv6 hosts, blocked loopback/private/link-local/CGNAT/IPv4-mapped ranges, validated `DMS_TSA_URL` before dispatch, and enforced `redirect: 'error'` across outbound webhook, OIDC, dispatch, and timestamp requests. |
| Embed Form Preview, Compact Print & Desktop/Mobile Parity | `src/components/EmbedFormHostView.tsx`, `src/components/EnterpriseSuiteView.tsx`, `src/components/PharmacyView.tsx`, `src/components/ClinicalSafetyHud.tsx`, `src/components/ClinicalFormRenderer.tsx`, `src/lib/print-utils.ts`, `expo-app/app/_layout.tsx`, `expo-app/src/components/ComplianceHubPanel.tsx` | 98 | Public embed previews queried an authenticated endpoint (401), nine mutating workspace handlers ignored `!res.ok` errors, `THERMAL_80`/`THERMAL_58`/`A6` print CSS lacked metric page sizes, four non-register template sections had single fields, and Mobile `compliance-hub` lacked stack registration and dark theme colors. | Medium | Fixed | Switched embed previews to `/api/v1/public/forms/:code`, surfaced errors across all mutating workspace actions, added `80mm`/`58mm`/`A6` `@page` rules and compact stacks, enriched the four sparse template sections (`CATALOG-OPS-V22`), registered `compliance-hub`, and aligned Mobile to `v1.0.5`. |
| GitHub Actions CI, Silent UI Handlers, FHIR Alias & Mobile Theme Parity | `.github/workflows/ci.yml`, `.github/workflows/desktop-release.yml`, `src/components/CdmsCommandView.tsx`, `src/components/PublicMobileDesignView.tsx`, `src/server/routes/industry-leader-routes.ts`, `expo-app/app/(tabs)/records.tsx` | 26 | `ci.yml` specified `cache: 'npm'` without a `package-lock.json` (causing instant workflow failure on push), `desktop-release.yml` omitted `desktop-v*` tag triggers, mutating buttons across 10 workspace views lacked `!res.ok` error feedback, Mobile preview `"Verify Authenticity"` had no handler, `/api/v1/fhir/bundle` lacked an alias to `/api/v1/fhir/r4/Bundle`, and 4 mobile screens ignored Night-Shift Dark Mode. | Medium | Fixed | Removed `cache: 'npm'` in `ci.yml`, added `desktop-v*` tags trigger in `desktop-release.yml`, surfaced `!res.ok` error toasts across all workspace actions, wired all button handlers, aliased `/api/v1/fhir/bundle`, and migrated `records`, `inbox`, `vault`, and `verify` mobile screens to `useMobileTheme()`. |
| Database Sync Race, Unchained Seed Logs, Stale RLS List & SQLite Durability | `src/server/routes/desktop-routes.ts`, `src/server/repository.ts`, `src/server/seed.ts`, `src/server/tenant-context.ts`, `desktop-app/electron/db.cjs`, `desktop-app/electron/main.cjs` | 700 | `desktop/sync/push` and `updateDocumentContent()` checked versions outside atomic transactions without compare-and-swap `WHERE` predicates (and `sync/push` omitted `document_versions` snapshots and `lockedAt` on finalized sync), `seed.ts` wrote `15` unchained `audit_events` rows, `buildPostgresRlsMigrationSql()` referenced two non-existent tables, and Desktop SQLite omitted `synchronous = FULL`, `busy_timeout = 5000`, startup `quick_check(1)` recovery, and shutdown WAL checkpoints. | High | Fixed | Wrapped sync pushes and content saves in PostgreSQL transactions with atomic version + lock `WHERE` predicates, recorded `document_versions` snapshots on sync, switched `seed.ts` to `appendChainedAuditEvent()`, aligned `buildPostgresRlsMigrationSql()` with all 24 `tenant_id` tables, and hardened Desktop SQLite with `FULL` durability, `busy_timeout`, `.bak` recovery, `0600` file permissions, and `before-quit` WAL checkpoints. |
| Desktop Sync Pull Compartmentalization, Idempotent Finalization & Encrypted Snapshot Integrity | `src/server/routes/desktop-routes.ts`, `src/server/repository.ts`, `desktop-app/electron/db.cjs`, `desktop-app/electron/sync.cjs`, `desktop-app/electron/main.cjs` | 936 | `GET /api/v1/desktop/sync/pull` returned all campus records without enforcing `restrictHrFinance` role compartmentalization, `finalizeDocument()` updated status and inserted versions outside a transaction, Desktop `.bak` snapshots lacked tamper verification and OS keychain-backed encryption, LAN peers could overwrite finalized charts, and cloud sync conflicts stayed silently pending. | High | Fixed | Enforced `canAccessSensitiveDept()` on `sync/pull`, wrapped `finalizeDocument()` in an idempotent `isNull(lockedAt)` transaction, added OS `safeStorage`-backed HMAC-SHA256 `.bak.hmac` + AES-256-GCM `.bak.enc` disaster recovery, protected local `FINALIZED` and `PENDING` records during sync, and persisted explicit `CONFLICT` state in SQLite. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Session Authentication | `src/middleware/auth.ts` | Verifies signed staff session tokens and Firebase ID tokens on all protected API routes before accessing clinical records. |
| Role Escalation Prevention | `server.ts` | `PUT /api/v1/account` preserves the existing database role unless the caller passes `canManageRoles()` (`ADMIN`). |
| Database Query Safety | `src/server/repository.ts` | Uses Drizzle ORM parameterized queries and escaped `LIKE` patterns (`escapeLikePattern`) across searches and CRUD operations. |
| Outbound Request Safety | `src/server/sso-runtime.ts`, `src/server/developer-forms-api.ts` | Restricts outbound webhook, OIDC, health network, and TSA URLs to public HTTP(S) destinations and blocks HTTP redirects to internal addresses. |
| Secrets Handling | `.env.example`, `src/server/gemini.ts` | Keeps `GEMINI_API_KEY`, `STAFF_SESSION_SECRET`, webhook secrets, and database credentials strictly on the server via `process.env`; no credentials appear in client bundles or `.env.example`. |
| Legal Hold Compliance | `src/server/dms-repository.ts` | Blocks document and vault deletion/archival with HTTP `423 Locked` whenever an active `legalHold` flag is present. |

## PoC Verification

### Public Onboarding Existing-Account Takeover Prevention
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthenticated Account Takeover & Role Elevation |
| Impact | High |
| Affected File | `src/server/clinical-ops-service.ts:76` |
| Test Scenario | Unauthenticated caller submits `POST /api/v1/public/onboarding` with `adminEmail: "admin@opeshealth.demo"` (an already-registered staff account). |

#### How It Was Fixed
Both `submitHospitalOnboarding()` and `provisionIsolatedHospitalTenant()` query `users` by lowercased `adminEmail` before provisioning and reject the request whenever an account already exists, rather than promoting or reassigning the existing user and issuing a session token.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/v1/public/onboarding` enters `src/server/clinical-ops-routes.ts:92` | Calls `submitHospitalOnboarding(parsed.data)` |
| 2 | `submitHospitalOnboarding` checks `users` by `adminEmail` at `src/server/clinical-ops-service.ts:157` | Detects existing staff email and throws an error |
| 3 | Route catches error and refuses token creation | HTTP `400`, zero role/tenant mutation, no session token issued |

#### Conclusion
**Fix Verified** - Public hospital onboarding cannot be abused to hijack or elevate an existing staff account.

### Payment Webhook Forgery Rejection (PayPal & MTN MoMo)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Webhook Signature & Provider Verification |
| Impact | High |
| Affected File | `src/server/admin-platform-service.ts:1162`, `src/server/admin-platform-routes.ts:357` |
| Test Scenario | Unauthenticated attacker posts `{ "event_type": "PAYMENT.CAPTURE.COMPLETED", "resource": { "id": "TX-1" } }` to `POST /api/v1/payments/paypal/webhook` or `{ "referenceId": "TX-1", "status": "SUCCESSFUL" }` to `POST /api/v1/payments/mtn-momo/callback`. |

#### How It Was Fixed
`handlePayPalWebhook()` verifies PayPal's transmission headers via `/v1/notifications/verify-webhook-signature` (when `PAYPAL_WEBHOOK_ID` is configured) and looks up the matching `PAYPAL` transaction plus authoritative Orders v2 API state before recording completion. `handleMtnMomoCallback()` compares `MTN_MOMO_CALLBACK_SECRET` using `crypto.timingSafeEqual` and queries `checkMtnMomoPaymentStatus()` authoritatively. Unverified requests fail with `WEBHOOK_VERIFICATION_FAILED` (HTTP `401`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Forged payload arrives at `src/server/admin-platform-routes.ts:357` or `404` | Passes headers and body into `handlePayPalWebhook` / `handleMtnMomoCallback` |
| 2 | Handler checks webhook secret / PayPal signature / transaction row at `src/server/admin-platform-service.ts:1162` & `1421` | Missing/invalid proof throws `WEBHOOK_VERIFICATION_FAILED` |
| 3 | Route maps error to HTTP `401` | **Handled Safely** — transaction status stays untouched |

#### Conclusion
**Fix Verified** - Unverified or forged PayPal and MTN MoMo webhook calls cannot mark unpaid subscription invoices as completed.

### Vault Inline Content Sandbox, Capture Sensitivity & Ownership Checks
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Sensitivity/Ownership Checks & Unsafe Inline Response Headers |
| Impact | High |
| Affected File | `server.ts:270, 4335, 5095, 5249`, `src/server/enterprise-dms-repository.ts:2776, 3046` |
| Test Scenario | (1) Non-HR clinician calls `GET /api/v1/dms/capture/items/1/preview` on a restricted `HR` capture item; (2) Clinician deletes another staff member's saved view via `DELETE /api/v1/dms/saved-views/:id`; (3) Inline preview of a non-PDF/non-raster Vault artifact. |

#### How It Was Fixed
Capture previews and Vault version uploads/downloads enforce `canAccessSensitiveDept()` and `ALLOWED_VAULT_MIMES`, inline rendering is limited to `SAFE_INLINE_MIMES` with `Content-Security-Policy: default-src 'none'; sandbox` and `X-Content-Type-Options: nosniff`, and `deleteSavedMetadataView()` / `deleteDocumentLink()` verify the caller owns the resource or holds an `ADMIN`/`EXECUTIVE` role.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Capture preview loads `suggestedDepartment` at `server.ts:4335` | `canAccessSensitiveDept(user.role, bin.suggestedDepartment, false)` rejects non-HR access with `403` |
| 2 | Vault download checks `SAFE_INLINE_MIMES.has(mimeLower)` at `server.ts:3344` | Non-raster/non-PDF forced to attachment; inline responses sandboxed via CSP |
| 3 | `DELETE /api/v1/dms/saved-views/:id` passes `actor` at `server.ts:5095` | Non-owner non-Admin rejected with HTTP `403` |

#### Conclusion
**Fix Verified** - Capture previews, Vault versions, saved views, and document links consistently enforce compartmentalization, ownership, and sandbox headers.

### WebSocket Room Authorization Bypass & Role Spoofing
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Object-Level Room Authorization & Role Verification |
| Impact | High |
| Affected File | `src/server/collab.ts:145` |
| Test Scenario | A signed-in `NURSE` sends `{ "type": "room:join", "roomId": "doc:104", "role": "ADMIN", "token": "<validToken>" }` targeting a restricted `HR` document while `restrictHrFinance` is enabled. |

#### How It Was Fixed
`attachCollaborationServer` validates that `roomId` matches `^doc:(\d+)$`, queries the target document's `departmentCode` and `authorEmail` alongside the caller's authoritative database `role` from PostgreSQL `users`, checks `opsSettings.restrictHrFinance` via `canAccessSensitiveDept()`, closes forbidden rooms with WebSocket code `4003`, and overwrites `presence.role` with the database role.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | WebSocket client sends `room:join` with `roomId: "doc:104"` and `role: "ADMIN"` | Enters `room:join` handler at `src/server/collab.ts:145` |
| 2 | Server verifies token via `adminAuth.verifyIdToken(token)` and fetches document, user, and ops settings in parallel | Authoritative `viewerRole = 'NURSE'` and `doc.departmentCode = 'HR'` resolved |
| 3 | Guard checks `restrictHrFin && !canAccessSensitiveDept(viewerRole, doc.departmentCode, isAuthor)` | Sends `{"type":"auth:error","error":"Restricted HR/Finance record"}` and closes socket (`4003`) |

#### Conclusion
**Fix Verified** - Clinicians cannot subscribe to restricted `HR`/`FIN` live collaboration rooms or spoof elevated presence roles over WebSockets.

### PKI CA History Authentication & Outbound Network Destination Filtering
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthenticated Internal Route & Outbound Redirect / Private Address Bypass |
| Impact | Medium |
| Affected File | `src/server/routes/capture-pki-routes.ts:1362`, `src/server/sso-runtime.ts`, `src/server/developer-forms-api.ts` |
| Test Scenario | (1) Unauthenticated caller requests `GET /api/v1/dms/pki/certificates`; (2) Integration webhook or OIDC configuration targets `[::ffff:127.0.0.1]`, `100.64.0.1`, or returns an HTTP `302` redirect toward an internal metadata address. |

#### How It Was Fixed
`GET /api/v1/dms/pki/certificates` now requires `requireAuth`, while `isSafeHttpUrl`, `isSafePublicWebhookUrl`, `validateSafeWebhookUrl`, and `isPrivateOrBlockedHost` strip IPv6 brackets, reject private/loopback/CGNAT/IPv4-mapped IPv6 addresses, validate `DMS_TSA_URL`, and configure `redirect: 'error'` on outbound `fetch()` calls.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `GET /api/v1/dms/pki/certificates` hits `capture-pki-routes.ts:1362` | Enters `requireAuth` middleware before database query |
| 2 | Missing bearer/session token fails authentication | Live server returns HTTP `401` (`PKI_UNAUTH=401` verified) |
| 3 | Outbound URLs enter `isSafeHttpUrl` / `isSafePublicWebhookUrl` and `fetch(..., { redirect: 'error' })` | Internal IPs and HTTP redirects abort before connecting |

#### Conclusion
**Fix Verified** - PKI certificate rotation history is restricted to authenticated staff and outbound requests reject private targets and redirects.

### Concurrent Clinical Sync Race & Desktop Storage Resilience
#### Summary
| Field | Value |
|---|---|
| Issue Type | Optimistic Lock Race Condition & Local Database Crash Durability |
| Impact | High |
| Affected File | `src/server/routes/desktop-routes.ts:700`, `src/server/repository.ts:1652`, `desktop-app/electron/db.cjs:1160` |
| Test Scenario | Two workstations concurrently submit edits or a desktop sync push targets a document that was just modified or finalized on `opescdms.com`, or an offline desktop workstation experiences an abrupt power loss. |

#### How It Was Fixed
Both `POST /api/v1/desktop/sync/push` and `updateDocumentContent()` execute inside PostgreSQL transactions using atomic compare-and-swap `WHERE` guards (`versionNumber` + `lockedAt IS NULL`), `finalizeDocument()` commits atomically and idempotently, and `GET /api/v1/desktop/sync/pull` enforces `opsSettings.restrictHrFinance` via `canAccessSensitiveDept()`. On Electron Desktop, SQLite runs with `journal_mode = WAL`, `synchronous = FULL`, `busy_timeout = 5000`, startup `PRAGMA quick_check(1)` verification with OS `safeStorage`-keyed HMAC-SHA256 `.bak.hmac` + AES-256-GCM `.bak.enc` disaster recovery, peer `FINALIZED`/`PENDING` overwrite guards, explicit `CONFLICT` state tracking, and `wal_checkpoint(TRUNCATE)` on quit.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Concurrent desktop push, web edit, or finalize reaches `tx.update(documentInstances)` | Checks `version_number = expected` / `locked_at IS NULL` atomically |
| 2 | Nurse requests `GET /api/v1/desktop/sync/pull` while `restrictHrFinance` is active | Non-granted `HR`/`FIN` rows are filtered out before response serialization |
| 3 | Desktop boots, syncs, or quits in `desktop-app/electron/db.cjs` & `sync.cjs` | Verifies `quick_check(1)` / `.bak.hmac` / `.bak.enc`, blocks peer overwrites of finalized charts, persists sync conflicts, and checkpoints WAL on `before-quit` |

#### Conclusion
**Fix Verified** - Concurrent hospital saves, sync pulls, and finalizations preserve clinical integrity and compartmentalization, and offline desktop storage recovers cleanly using tamper-verified, OS-sealed encrypted backups.


