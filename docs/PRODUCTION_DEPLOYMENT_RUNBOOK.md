# OPES CDMS — Production Deployment Runbook & Go-Live Checklist

This runbook defines the exact technical, security, and operational steps required before transitioning **OPES CDMS** from staging/sandbox pilot to **live hospital production with real patient data**.

## 1. Required Production Environment Variables

Generate all secrets externally (never commit them to Git) and inject them through your cloud secret manager (GCP Secret Manager, AWS Secrets Manager, HashiCorp Vault, or Docker/K8s secrets):

```bash
NODE_ENV=production
ALLOW_DEMO_LOGIN=false
STAFF_SESSION_SECRET="$(openssl rand -hex 32)"
PHI_ENCRYPTION_MASTER_KEY="$(openssl rand -hex 32)"
OPES_TSA_PRIVATE_KEY_PEM="$(openssl genpkey -algorithm ED25519)"
SQL_SSL=true
DATABASE_URL="postgres://opes_app:<STRONG_PASSWORD>@<HOST>:5432/opes_dms?sslmode=require"
```

### Optional External Integrations (Leave Blank for 100% Self-Hosted Mode)
- `OPES_OUTBOX_RELAY_URL` + `OPES_OUTBOX_RELAY_SECRET` — connects your hospital's SMTP/SMS/WhatsApp gateway via HMAC-signed (`X-OPES-Seal`) SSRF-guarded webhook.
- `DMS_STORAGE_DRIVER=s3` + `DMS_S3_*` — stores Vault binaries on encrypted S3/GCS/MinIO object storage with Object Lock WORM enabled (`DMS_S3_OBJECT_LOCK_MODE=COMPLIANCE`).
- `DMS_TSA_URL` — optional external accredited RFC 3161 TSA if required by local law or eIDAS regulations.

## 2. Live Readiness Preflight Check

Sign in as an Administrator and call:

```http
GET /api/v1/leadership/production-readiness
Authorization: Bearer <ADMIN_TOKEN>
```

Confirm:
- `overall === "READY"` (zero `FAIL` or `WARN` items).
- `tsa_key_external` reports `ENV_PERSISTED` (not `LOCAL_FILE` or `EPHEMERAL_MEMORY`).
- `demo_login_disabled` reports `PASS` (`ALLOW_DEMO_LOGIN=false`).
- `GET /api/v1/public/platform-status` confirms all 6 optional care modules remain `false` unless explicitly opted in.

## 3. Multi-Replica Scaling & High Availability

All background schedulers in `server.ts` are guarded by PostgreSQL session advisory locks (`pg_try_advisory_lock`):
- `watched_folder_poll`
- `sla_escalation_sweep`
- `daily_governance_sweep` (Retention Cold-Archive + Executive Compliance Digest)
- `scheduled_platform_backup`

This prevents duplicate sweeps, duplicate digest PDFs, or duplicate cold-archive runs across multiple horizontal replicas.

## 4. Backup & Disaster Recovery Drill (Mandatory Before Go-Live)

1. Enable automated database backups (Point-in-Time Recovery) on PostgreSQL and scheduled cPanel snapshots.
2. Restore a snapshot into an isolated staging database at least once before go-live.
3. Verify:
   - Row counts match for `document_instances`, `audit_events`, `tsa_timestamps`, and `legal_matters`.
   - `GET /api/v1/leadership/tsa/verify/<serial>` returns `valid: true` using the backed-up `OPES_TSA_PRIVATE_KEY_PEM`.
   - Encrypted Vault PDFs download and decrypt cleanly using the backed-up `PHI_ENCRYPTION_MASTER_KEY`.

## 5. Organizational & Regulatory Sign-Off (Human Gate)

Before admitting real patient PHI:
- [ ] Third-party penetration test completed and critical/high findings remediated.
- [ ] Legal / Compliance review confirming HIPAA, GDPR, or local Ministry of Health requirements (including whether self-hosted Ed25519 timestamps satisfy local evidentiary rules).
- [ ] Data Processing / Business Associate Agreements (DPA/BAA) signed with cloud hosting and any optional relay vendor.
- [ ] Clinical UAT completed by physicians, nurses, and HIM records officers using realistic workflows (consent co-sign, ROI redaction, referral receipt, legal hold).
- [ ] Documented **downtime paper-fallback SOP** posted at nursing stations (using pre-printed QR-stamped OPES blank booklets + Print-to-OPES recovery).
- [ ] Centralized uptime, latency, disk, and error alerting wired to on-call engineering.
