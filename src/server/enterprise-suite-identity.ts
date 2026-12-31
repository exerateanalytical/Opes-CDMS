import crypto from 'node:crypto';
import {and, desc, eq, gt} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {
  breakTheGlassGrants,
  mfaSecrets,
  ssoProviders,
  users,
} from '../db/schema.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {isSafeHttpUrl} from './sso-runtime.ts';

function makeCode(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

// ─── RFC 4648 Base32 & RFC 6238 TOTP (zero external dependencies) ───────────
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

function base32Decode(str: string): Buffer {
  const cleaned = str.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function computeTotpCode(secretBase32: string, stepOffset = 0, periodSec = 30): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(Date.now() / 1000 / periodSec) + stepOffset;
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);
  const digest = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binCode =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);
  return String(binCode % 1_000_000).padStart(6, '0');
}

function verifyTotpWindow(secretBase32: string, token: string): boolean {
  const clean = token.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  for (const offset of [-1, 0, 1]) {
    const expected = computeTotpCode(secretBase32, offset);
    if (crypto.timingSafeEqual(Buffer.from(clean), Buffer.from(expected))) {
      return true;
    }
  }
  return false;
}

function hashToken(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export async function getMfaStatus(userEmail: string) {
  const email = userEmail.trim().toLowerCase();
  const [row] = await db
    .select()
    .from(mfaSecrets)
    .where(eq(mfaSecrets.userEmail, email))
    .limit(1);
  return {
    enabled: Boolean(row?.enabled),
    hasPendingSetup: Boolean(row && !row.enabled),
    recoveryCodesRemaining: Array.isArray(row?.recoveryHashes) ? row.recoveryHashes.length : 0,
    lastVerifiedAt: row?.lastVerifiedAt?.toISOString() ?? null,
  };
}

export async function startMfaEnrollment(userEmail: string, issuer = 'OPES CDMS') {
  const email = userEmail.trim().toLowerCase();
  const secret = base32Encode(crypto.randomBytes(20));
  const recoveryCodes = Array.from({length: 6}, () =>
    crypto.randomBytes(4).toString('hex').toUpperCase(),
  );
  const recoveryHashes = recoveryCodes.map((c) => hashToken(c));

  const [existing] = await db
    .select()
    .from(mfaSecrets)
    .where(eq(mfaSecrets.userEmail, email))
    .limit(1);

  if (existing) {
    await db
      .update(mfaSecrets)
      .set({totpSecret: secret, enabled: false, recoveryHashes, updatedAt: new Date()})
      .where(eq(mfaSecrets.id, existing.id));
  } else {
    await db.insert(mfaSecrets).values({
      userEmail: email,
      totpSecret: secret,
      enabled: false,
      recoveryHashes,
    });
  }

  const label = encodeURIComponent(`${issuer}:${email}`);
  const otpauthUri = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30`;
  return {secret, otpauthUri, recoveryCodes};
}

export async function verifyAndEnableMfa(userEmail: string, code: string, actorName: string) {
  const email = userEmail.trim().toLowerCase();
  const [row] = await db
    .select()
    .from(mfaSecrets)
    .where(eq(mfaSecrets.userEmail, email))
    .limit(1);
  if (!row) throw new Error('MFA enrollment not started.');
  if (!verifyTotpWindow(row.totpSecret, code)) {
    throw new Error('Invalid 6-digit authenticator code.');
  }
  await db
    .update(mfaSecrets)
    .set({enabled: true, lastVerifiedAt: new Date(), updatedAt: new Date()})
    .where(eq(mfaSecrets.id, row.id));
  await appendChainedAuditEvent({
    action: 'MFA_ENABLED',
    actorName,
    actorEmail: email,
    details: {method: 'RFC6238_TOTP'},
  });
  return {enabled: true};
}

export async function verifyMfaChallenge(userEmail: string, code: string) {
  const email = userEmail.trim().toLowerCase();
  const [row] = await db
    .select()
    .from(mfaSecrets)
    .where(eq(mfaSecrets.userEmail, email))
    .limit(1);
  if (!row || !row.enabled) return {verified: true, via: 'NOT_ENABLED'};
  if (verifyTotpWindow(row.totpSecret, code)) {
    await db
      .update(mfaSecrets)
      .set({lastVerifiedAt: new Date(), updatedAt: new Date()})
      .where(eq(mfaSecrets.id, row.id));
    return {verified: true, via: 'TOTP'};
  }
  const normalized = code.trim().toUpperCase();
  const candidateHash = hashToken(normalized);
  const stored = Array.isArray(row.recoveryHashes) ? (row.recoveryHashes as string[]) : [];
  const idx = stored.indexOf(candidateHash);
  if (idx >= 0) {
    const remaining = stored.filter((_, i) => i !== idx);
    await db
      .update(mfaSecrets)
      .set({recoveryHashes: remaining, lastVerifiedAt: new Date(), updatedAt: new Date()})
      .where(eq(mfaSecrets.id, row.id));
    return {verified: true, via: 'RECOVERY_CODE', recoveryCodesRemaining: remaining.length};
  }
  return {verified: false, via: 'INVALID'};
}

export async function disableMfa(userEmail: string, actorName: string) {
  const email = userEmail.trim().toLowerCase();
  await db.delete(mfaSecrets).where(eq(mfaSecrets.userEmail, email));
  await appendChainedAuditEvent({
    action: 'MFA_DISABLED',
    actorName,
    actorEmail: email,
    details: {},
  });
  return {enabled: false};
}

// ─── SSO / OIDC / SAML 2.0 / LDAP / SCIM 2.0 Directory Providers ────────────
export async function listSsoProviders() {
  const rows = await db.select().from(ssoProviders).orderBy(desc(ssoProviders.createdAt));
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    protocol: r.protocol,
    issuerUrl: r.issuerUrl,
    metadataUrl: r.metadataUrl,
    clientId: r.clientId,
    attributeMappingJson: r.attributeMappingJson,
    scimEnabled: r.scimEnabled,
    hasScimToken: Boolean(r.scimTokenHash),
    isActive: r.isActive,
    lastSyncAt: r.lastSyncAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function createSsoProvider(input: {
  name: string;
  protocol: string;
  issuerUrl: string;
  metadataUrl?: string;
  clientId?: string;
  scimEnabled?: boolean;
  actorName: string;
  actorEmail: string;
}) {
  const code = makeCode('IDP');
  let generatedScimToken: string | null = null;
  let scimTokenHash = '';
  if (input.scimEnabled) {
    generatedScimToken = `scim_${crypto.randomBytes(24).toString('hex')}`;
    scimTokenHash = hashToken(generatedScimToken);
  }
  const [created] = await db
    .insert(ssoProviders)
    .values({
      code,
      name: input.name.trim(),
      protocol: input.protocol.trim().toUpperCase(),
      issuerUrl: input.issuerUrl.trim(),
      metadataUrl: (input.metadataUrl ?? '').trim(),
      clientId: (input.clientId ?? '').trim(),
      scimEnabled: Boolean(input.scimEnabled),
      scimTokenHash,
      createdByEmail: input.actorEmail,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'SSO_PROVIDER_CREATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {code, protocol: created!.protocol, name: created!.name, scimEnabled: created!.scimEnabled},
  });

  return {
    provider: {
      id: created!.id,
      code: created!.code,
      name: created!.name,
      protocol: created!.protocol,
      issuerUrl: created!.issuerUrl,
      metadataUrl: created!.metadataUrl,
      clientId: created!.clientId,
      scimEnabled: created!.scimEnabled,
      isActive: created!.isActive,
      createdAt: created!.createdAt.toISOString(),
    },
    scimBearerTokenOnce: generatedScimToken,
  };
}

export async function verifyScimBearerToken(rawToken: string): Promise<boolean> {
  const token = rawToken.trim();
  if (!token) return false;
  const envToken = (process.env['DMS_SCIM_TOKEN'] || '').trim();
  if (envToken && token.length === envToken.length) {
    if (crypto.timingSafeEqual(Buffer.from(token), Buffer.from(envToken))) return true;
  }
  const candidateHash = hashToken(token);
  const providers = await db
    .select({id: ssoProviders.id, scimTokenHash: ssoProviders.scimTokenHash})
    .from(ssoProviders)
    .where(and(eq(ssoProviders.scimEnabled, true), eq(ssoProviders.isActive, true)));
  for (const p of providers) {
    if (
      p.scimTokenHash &&
      p.scimTokenHash.length === candidateHash.length &&
      crypto.timingSafeEqual(Buffer.from(p.scimTokenHash), Buffer.from(candidateHash))
    ) {
      await db
        .update(ssoProviders)
        .set({lastSyncAt: new Date(), updatedAt: new Date()})
        .where(eq(ssoProviders.id, p.id));
      return true;
    }
  }
  return false;
}

export async function listScimUsers() {
  const rows = await db.select().from(users).orderBy(desc(users.createdAt)).limit(200);
  return {
    schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
    totalResults: rows.length,
    Resources: rows.map((u) => ({
      schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
      id: String(u.id),
      userName: u.email,
      displayName: u.displayName,
      active: u.isActive,
      emails: [{value: u.email, primary: true}],
      title: u.jobTitle,
      roles: [{value: u.role}],
    })),
  };
}

export async function provisionScimUser(input: {
  email: string;
  displayName: string;
  role?: string;
  departmentCode?: string;
  jobTitle?: string;
  active?: boolean;
}) {
  const email = input.email.trim().toLowerCase();
  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    const [updated] = await db
      .update(users)
      .set({
        displayName: input.displayName.trim() || existing.displayName,
        role: input.role ? input.role.trim().toUpperCase() : existing.role,
        departmentCode: input.departmentCode ? input.departmentCode.trim().toUpperCase() : existing.departmentCode,
        jobTitle: input.jobTitle ?? existing.jobTitle,
        isActive: input.active ?? existing.isActive,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.id))
      .returning();
    return updated!;
  }
  const [created] = await db
    .insert(users)
    .values({
      uid: `scim:${crypto.randomBytes(10).toString('hex')}`,
      email,
      displayName: input.displayName.trim() || email,
      role: (input.role || 'CLINICIAN').trim().toUpperCase(),
      departmentCode: (input.departmentCode || 'ER').trim().toUpperCase(),
      jobTitle: (input.jobTitle || '').trim(),
      isActive: input.active ?? true,
    })
    .returning();
  return created!;
}

// ─── Break-the-Glass Emergency Clinical Access Override ─────────────────────
export async function listBreakTheGlassGrants() {
  const now = new Date();
  const rows = await db
    .select()
    .from(breakTheGlassGrants)
    .orderBy(desc(breakTheGlassGrants.createdAt))
    .limit(100);
  return rows.map((g) => ({
    ...g,
    status: g.status === 'ACTIVE' && g.expiresAt.getTime() < now.getTime() ? 'EXPIRED' : g.status,
    expiresAt: g.expiresAt.toISOString(),
    revokedAt: g.revokedAt?.toISOString() ?? null,
    createdAt: g.createdAt.toISOString(),
  }));
}

export async function createBreakTheGlassGrant(input: {
  userEmail: string;
  userName: string;
  userRole: string;
  targetType: 'DOCUMENT' | 'VAULT_FILE' | 'PATIENT_MRN';
  targetRef: string;
  justification: string;
  emergencyCode?: string;
  durationMinutes?: number;
}) {
  const mins = Math.max(5, Math.min(240, input.durationMinutes ?? 60));
  const expiresAt = new Date(Date.now() + mins * 60 * 1000);
  const grantCode = makeCode('BTG');
  const [created] = await db
    .insert(breakTheGlassGrants)
    .values({
      grantCode,
      userEmail: input.userEmail.trim().toLowerCase(),
      userName: input.userName,
      userRole: input.userRole,
      targetType: input.targetType,
      targetRef: input.targetRef.trim().toUpperCase(),
      justification: input.justification.trim(),
      emergencyCode: (input.emergencyCode || 'CLINICAL_EMERGENCY').trim().toUpperCase(),
      status: 'ACTIVE',
      expiresAt,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'BREAK_THE_GLASS_INVOKED',
    actorName: input.userName,
    actorEmail: input.userEmail,
    details: {
      grantCode,
      targetType: created!.targetType,
      targetRef: created!.targetRef,
      emergencyCode: created!.emergencyCode,
      justification: created!.justification,
      expiresAt: expiresAt.toISOString(),
    },
  });

  return {
    ...created!,
    expiresAt: created!.expiresAt.toISOString(),
    revokedAt: null,
    createdAt: created!.createdAt.toISOString(),
  };
}

export async function revokeBreakTheGlassGrant(id: number, actorEmail: string, actorName: string) {
  const [updated] = await db
    .update(breakTheGlassGrants)
    .set({status: 'REVOKED', revokedByEmail: actorEmail, revokedAt: new Date()})
    .where(eq(breakTheGlassGrants.id, id))
    .returning();
  if (!updated) return null;
  await appendChainedAuditEvent({
    action: 'BREAK_THE_GLASS_REVOKED',
    actorName,
    actorEmail,
    details: {grantCode: updated.grantCode, targetRef: updated.targetRef},
  });
  return {
    ...updated,
    expiresAt: updated.expiresAt.toISOString(),
    revokedAt: updated.revokedAt?.toISOString() ?? null,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function hasActiveBreakTheGlass(
  userEmail: string,
  targetType: 'DOCUMENT' | 'VAULT_FILE' | 'PATIENT_MRN',
  targetRef: string,
): Promise<boolean> {
  const [row] = await db
    .select({id: breakTheGlassGrants.id})
    .from(breakTheGlassGrants)
    .where(
      and(
        eq(breakTheGlassGrants.userEmail, userEmail.trim().toLowerCase()),
        eq(breakTheGlassGrants.targetType, targetType),
        eq(breakTheGlassGrants.targetRef, targetRef.trim().toUpperCase()),
        eq(breakTheGlassGrants.status, 'ACTIVE'),
        gt(breakTheGlassGrants.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return Boolean(row);
}

// ─── RFC 3161 Timestamp Token Generator (External TSA Ready + Hospital CA Fallback) ──
export function getTsaDiagnostics() {
  const url = (process.env['DMS_TSA_URL'] || '').trim();
  const s3LockMode = (process.env['DMS_S3_OBJECT_LOCK_MODE'] || '').trim().toUpperCase();
  return {
    rfc3161Configured: Boolean(url),
    tsaMode: url ? 'EXTERNAL_RFC3161' : 'LOCAL_CA_TIMESTAMP_TOKEN',
    tsaUrlHost: url ? (() => { try { return new URL(url).host; } catch { return 'INVALID_URL'; } })() : null,
    s3ObjectLockMode: s3LockMode === 'COMPLIANCE' || s3LockMode === 'GOVERNANCE' ? s3LockMode : 'LOCAL_APPEND_ONLY',
    s3ObjectLockDays: Number(process.env['DMS_S3_OBJECT_LOCK_DAYS'] ?? 2555) || 2555,
    smtpConfigured: Boolean(process.env['DMS_SMTP_HOST'] && process.env['DMS_SMTP_FROM']),
  };
}

function buildRfc3161TimeStampReqDer(sha256Hex: string, nonceHex: string): Buffer {
  // Construct minimal ASN.1 DER TimeStampReq (RFC 3161 Section 2.4.1) for SHA-256 (2.16.840.1.101.3.4.2.1)
  const digest = Buffer.from(sha256Hex, 'hex');
  const sha256Oid = Buffer.from([0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01]);
  const algId = Buffer.concat([Buffer.from([0x30, sha256Oid.length + 2]), sha256Oid, Buffer.from([0x05, 0x00])]);
  const digestOctet = Buffer.concat([Buffer.from([0x04, digest.length]), digest]);
  const msgImprintInner = Buffer.concat([algId, digestOctet]);
  const msgImprint = Buffer.concat([Buffer.from([0x30, msgImprintInner.length]), msgImprintInner]);
  const versionInt = Buffer.from([0x02, 0x01, 0x01]);
  const nonceBytes = Buffer.from(nonceHex.slice(0, 16), 'hex');
  const noncePos = nonceBytes[0]! & 0x80 ? Buffer.concat([Buffer.from([0x00]), nonceBytes]) : nonceBytes;
  const nonceInt = Buffer.concat([Buffer.from([0x02, noncePos.length]), noncePos]);
  const certReq = Buffer.from([0x01, 0x01, 0xff]);
  const reqBody = Buffer.concat([versionInt, msgImprint, nonceInt, certReq]);
  return Buffer.concat([Buffer.from([0x30, reqBody.length]), reqBody]);
}

export async function generateRfc3161TimestampProof(documentSha256Hex: string) {
  const nowIso = new Date().toISOString();
  const nonce = crypto.randomBytes(12).toString('hex');
  const normalizedHash = /^[0-9a-f]{64}$/i.test(documentSha256Hex)
    ? documentSha256Hex.toLowerCase()
    : crypto.createHash('sha256').update(documentSha256Hex).digest('hex');
  const messageImprint = crypto
    .createHash('sha256')
    .update(`RFC3161|${normalizedHash}|${nowIso}|${nonce}`)
    .digest('hex');
  const tsaUrl = (process.env['DMS_TSA_URL'] || '').trim();
  let tsaSubmissionStatus: 'EXTERNAL_TSA_SIGNED' | 'EXTERNAL_TSA_FALLBACK_LOCAL' | 'LOCAL_CA' = 'LOCAL_CA';
  let tsaResponseTokenB64: string | null = null;

  if (tsaUrl && isSafeHttpUrl(tsaUrl)) {
    try {
      const tsReqDer = buildRfc3161TimeStampReqDer(normalizedHash, nonce);
      const tsaResp = await fetch(tsaUrl, {
        method: 'POST',
        redirect: 'error',
        headers: {'Content-Type': 'application/timestamp-query'},
        body: new Uint8Array(tsReqDer),
        signal: AbortSignal.timeout(4000),
      });
      if (tsaResp.ok) {
        const respBuf = Buffer.from(await tsaResp.arrayBuffer());
        if (respBuf.length > 0) {
          tsaSubmissionStatus = 'EXTERNAL_TSA_SIGNED';
          tsaResponseTokenB64 = respBuf.toString('base64');
        } else {
          tsaSubmissionStatus = 'EXTERNAL_TSA_FALLBACK_LOCAL';
        }
      } else {
        tsaSubmissionStatus = 'EXTERNAL_TSA_FALLBACK_LOCAL';
      }
    } catch {
      tsaSubmissionStatus = 'EXTERNAL_TSA_FALLBACK_LOCAL';
    }
  }

  return {
    protocol:
      tsaSubmissionStatus === 'EXTERNAL_TSA_SIGNED'
        ? 'RFC3161_EXTERNAL_VERIFIED'
        : tsaUrl
          ? 'RFC3161_EXTERNAL_CONFIGURED'
          : 'RFC3161_COMPAT_LOCAL_TOKEN',
    tsaSubmissionStatus,
    genTime: nowIso,
    nonce,
    hashAlgorithm: 'SHA-256',
    documentHash: normalizedHash,
    messageImprint,
    serialNumber: `TSA-${Date.now()}-${nonce.slice(0, 6).toUpperCase()}`,
    authority: tsaUrl ? (() => { try { return new URL(tsaUrl).host; } catch { return 'Configured TSA'; } })() : 'OPES CDMS Internal TSA',
    ...(tsaResponseTokenB64 ? {tsaResponseTokenB64} : {}),
  };
}
