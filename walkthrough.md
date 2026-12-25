# Security Summary

**Reviewed Files**: 19
**Issues Resolved**: 11

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Real-Time Collaboration Access Control | `src/server/collab.ts` | 145 | `room:join` verified only a Firebase token and immediately joined the socket to any room ID while trusting the client-supplied `role` field, allowing unauthorized clinicians to view live edits on restricted HR/Finance documents or spoof role presence. | High | Fixed | Enforced `^doc:(\d+)$` room validation, looked up the authoritative user role from PostgreSQL and document department sensitivity settings, blocked unauthorized `HR`/`FIN` rooms with close code `4003`, added a 15-second auth timeout, payload size caps, and 30-second proxy keepalive heartbeats. |
| Unified Search Sensitive Data Exposure | `server.ts` | 677 | `GET /api/v1/search` called `unifiedSearch()` without passing the authenticated viewer's role and email, bypassing HR/Finance record and vault access filters. | High | Fixed | Loaded the authenticated user record and passed `viewer: { role, email }` into `unifiedSearch()` so restricted HR/Finance records and vault files are filtered cleanly. |
| Review Queue & Audit Log Sensitivity Filtering | `src/server/repository.ts` | 1327 | `listReviewQueue()` and `listRecentAudit()` returned metadata for all departments, including restricted HR/Finance documents, regardless of caller permissions. | Medium | Fixed | Added optional viewer filtering in `listReviewQueue()` and `listRecentAudit()` backed by `opsSettings.restrictHrFinance` and `canAccessSensitiveDept()`. |
| Document Lifecycle, Approval & Share Sensitivity Guards | `server.ts` | 1412 | Lifecycle routes (`DELETE`, `restore`, `submit-review`, `addendum`, `void`, `finalize`, `cosign`, `print-log`, `download-log`), `PATCH /api/v1/comments/:commentId`, approvals, `execute`, and `DELETE .../shares/:shareId` lacked `isAllowedSensitiveDoc()` checks (and `restore` lacked checkout lock enforcement). | High | Fixed | Added `isAllowedSensitiveDoc()` checks across all missing document/comment/approval/share routes, enforced formal checkout lock validation on version restore, and added role/ownership checks on document workflow execution. |
| DMS Vault, Check-Out/In, Binders & ROI Access Guards | `src/server/dms-repository.ts` | 660 | Vault OCR/metadata/deletion, formal check-out/in, binder item resolution, and Release of Information (ROI) previews lacked sensitivity checks, and ROI previews + vault/vendor/contract/macro/binder deletions allowed unprivileged staff actions. | High | Fixed | Added `isViewerAllowedSensitive()` enforcement on vault OCR/edit/delete, checkout/checkin, binder item linking/listing, and ROI generation; restricted ROI previews and releases via `canManageRoiRelease()`; and enforced creator/admin/finance role rules on deletions. |
| Branding & HTML Export Script Execution Risk | `server.ts`, `src/lib/clinical-html.ts` | 241 | `safeImageUrl` permitted `data:image/svg+xml` payloads inside hospital branding/signature fields, and standalone HTML exports retained any injected `<img src>` or active DOM tags. | Medium | Fixed | Restricted `data:image/*` URLs strictly to base64 raster formats (`png`, `jpeg`, `jpg`, `webp`, `gif`), added `Content-Security-Policy: default-src 'none'` on `/api/v1/qr`, and stripped active tags and unsafe image URLs during HTML snapshot export. |
| CSV Formula Injection & Header Filenames | `src/server/interoperability.ts`, `server.ts` | 47 | CSV cell serialization in `buildFlatCsv()` and `buildErpCsvExport()` did not neutralize leading spreadsheet formula triggers (`=`, `+`, `-`, `@`, tab, carriage return), and export `Content-Disposition` filenames were unescaped. | Medium | Fixed | Updated `escapeCsvCell()` to quote/prefix formula triggers with a leading apostrophe (preserving plain negative numbers) and sanitized exported `Content-Disposition` filenames. |
| Authenticated Template Offline Cache | `vite.config.ts` | 69 | The PWA Service Worker cached `/api/v1/templates`, risking stale or cross-user custom draft template responses on shared clinical workstations. | Low | Fixed | Narrowed Workbox `runtimeCaching` strictly to public `/api/v1/departments` and `/api/v1/openapi.json` metadata. |
| Live-Server Production Startup & Build Scripts | `package.json`, `server.ts` | 33 | `tsx` lived only in `devDependencies` (breaking `npm start` after `npm ci --omit=dev`), unknown `/api/*` paths fell through to `index.html` in production, and invalid JSON or `SIGTERM` had no dedicated JSON error or pool shutdown handlers. | Medium | Fixed | Moved `tsx` to runtime `dependencies`, added `"db:push"`, mounted an `/api` JSON 404 handler before the SPA fallback, added a global JSON error handler and DB-probed `/api/health` + `/healthz` endpoints, and implemented graceful `SIGTERM`/`SIGINT` HTTP/WS/PostgreSQL shutdown. |
| Live Database Connection & SSL Flexibility | `src/db/index.ts`, `src/db/drizzle.config.ts`, `src/lib/firebase-admin.ts` | 1 | PostgreSQL configuration only checked Cloud SQL `SQL_*` variables without `DATABASE_URL`, standard `PG*` variables, or configurable TLS SSL; Firebase project override relied solely on bundled JSON. | Medium | Fixed | Added `DATABASE_URL`, `PG*`, `SQL_PORT`, `SQL_POOL_MAX`, and configurable SSL/TLS support in Drizzle and `pg`, plus `FIREBASE_PROJECT_ID` env override and full `.env.example` documentation. |
| Third-Party Dependency Audit | `bun.lock` | 1 | Checked locked npm packages for known security advisories prior to live deployment. | Low | Fixed | Verified `bun audit` found zero production Express, PostgreSQL, Firebase Admin, or Gemini SDK vulnerabilities (remaining 4 moderate advisories are dev/build-time `esbuild`, `glob`, and `minimatch` helpers inside Drizzle Kit / Vite / PWA tooling). |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Session Authentication | `src/middleware/auth.ts` | Verifies Firebase ID tokens via `adminAuth.verifyIdToken()` on all protected API routes before accessing clinical records. |
| Role Escalation Prevention | `server.ts` | `PUT /api/v1/account` preserves the existing database role unless the caller passes `canManageRoles()` (`ADMIN`). |
| Database Query Safety | `src/server/repository.ts` | Uses Drizzle ORM parameterized queries and escaped `LIKE` patterns (`escapeLikePattern`) across searches and CRUD operations. |
| Secrets Handling | `.env.example`, `src/server/gemini.ts` | Keeps `GEMINI_API_KEY` and database credentials strictly on the server via `process.env`; no credentials appear in client bundles or `.env.example`. |
| Legal Hold Compliance | `src/server/dms-repository.ts` | Blocks document and vault deletion/archival with HTTP `423 Locked` whenever an active `legalHold` flag is present. |

## PoC Verification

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

### Unified AJAX Search HR/Finance Data Exposure
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Viewer Context in Search Query |
| Impact | High |
| Affected File | `server.ts:677` |
| Test Scenario | An authenticated non-HR clinician queries `GET /api/v1/search?q=salary` while `opsSettings.restrictHrFinance` is active. |

#### How It Was Fixed
`GET /api/v1/search` now resolves the caller's database profile via `upsertUser()` and passes `viewer: { role: user.role, email: user.email }` to `unifiedSearch()`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches `GET /api/v1/search` with Bearer token | Authenticated via `requireAuth` |
| 2 | Handler loads user role/email and passes `viewer` into `unifiedSearch()` | Viewer context provided to repository filter |
| 3 | `unifiedSearch()` executes `canAccessSensitiveDept(viewerRole, d.departmentCode, isOwner)` in `src/server/repository.ts:666` | Restricted `HR`/`FIN` documents and vault files omitted from counts and hit lists |

#### Conclusion
**Fix Verified** - Global AJAX search results respect the same HR/Finance compartmentalization policy as document list and view endpoints.

### SVG Payload in Branding Fields & CSV Formula Injection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Stored Script Payload Validation & CSV Formula Neutralization |
| Impact | Medium |
| Affected File | `server.ts:241`, `src/server/interoperability.ts:47` |
| Test Scenario | (1) `PUT /api/v1/branding` submitted with `logoDataUrl: "data:image/svg+xml;base64,PHNjcmlwdD4..."`; (2) `GET /api/v1/documents/:id/export?format=csv` on a field containing `"=CMD('calc')"`. |

#### How It Was Fixed
`safeImageUrl` rejects non-raster `data:` URIs (only permitting base64 `png`, `jpeg`, `jpg`, `webp`, or `gif`), `downloadClinicalHtmlSnapshot()` strips `<script>`/`<iframe>` tags and non-raster image URLs before serializing HTML, and `escapeCsvCell()` prefixes leading spreadsheet formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`) with an apostrophe unless the value is a plain negative number.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `brandingSchema.safeParse(req.body)` runs on `data:image/svg+xml;base64,...` | Fails `safeImageUrl` regex check -> HTTP `400 Bad Request` |
| 2 | `buildFlatCsv()` / `buildErpCsvExport()` passes `"=CMD('calc')"` to `escapeCsvCell()` | Prefixed to `"'=CMD('calc')"` at `src/server/interoperability.ts:47` |
| 3 | CSV response sent with sanitized filename header | **Handled Safely** |

#### Conclusion
**Fix Verified** - SVG script payloads are rejected on save/export and CSV spreadsheet formula triggers are neutralized without corrupting numeric cells.
