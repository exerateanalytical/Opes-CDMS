/**
 * @module server/services/opes-license-service
 *
 * Self-hosted Ed25519 1-year Desktop License Authority for OPES CDMS.
 * Reuses the exact Ed25519 canonical signing model from `opes-tsa-service.ts`.
 *
 * Key management:
 * - Reads `OPES_LICENSE_PRIVATE_KEY_PEM` from server env if configured.
 * - Otherwise generates a random Ed25519 keypair under `data/.opes-license-key.pem`
 *   (mode 0600), falling back to ephemeral memory if the filesystem is read-only.
 * - Only the public key is ever shared with desktop clients.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {desc, eq, sql} from 'drizzle-orm';
import {db} from '../../db/index.ts';
import {desktopLicenses} from '../../db/schema.ts';

export const DEFAULT_DESKTOP_SYNC_ENDPOINT = (
  process.env['OPES_SYNC_ENDPOINT'] || 'https://opescdms.com'
)
  .trim()
  .replace(/\/+$/, '');

export const DESKTOP_APP_VERSION = '1.0.3';
export const DESKTOP_MIN_SUPPORTED_VERSION = '1.0.0';
export const DEFAULT_LICENSE_DAYS = 365;
export const EXPIRY_WARNING_DAYS = 30;

export const DEFAULT_DESKTOP_FEATURES = [
  'offline-templates',
  'offline-documents',
  'local-audit-chain',
  'pdf-print-export',
  'qr-verification',
  'online-sync',
] as const;

interface LicenseKeyBundle {
  keyId: string;
  keySource: 'ENV_PERSISTED' | 'LOCAL_FILE' | 'EPHEMERAL_MEMORY';
  privateKey: crypto.KeyObject;
  publicKey: crypto.KeyObject;
  publicKeyPem: string;
}

export interface DesktopLicensePayload {
  v: '1.0';
  standard: 'OPES-DESKTOP-LICENSE';
  authority: 'OPES CDMS License Authority';
  keyId: string;
  licenseId: string;
  organizationName: string;
  licensedToEmail: string;
  tenantId: number | null;
  maxSeats: number;
  deviceFingerprint: string;
  syncEndpoint: string;
  features: string[];
  graceMode: 'read-only-export';
  issuedAt: string;
  expiresAt: string;
}

export interface DesktopLicenseCertificate {
  payload: DesktopLicensePayload;
  canonicalPayload: string;
  signatureB64: string;
  publicKeyPem: string;
}

export type LicenseVerificationStatus =
  | 'VALID'
  | 'EXPIRING_SOON'
  | 'EXPIRED'
  | 'REVOKED'
  | 'CLOCK_ROLLBACK'
  | 'DEVICE_MISMATCH'
  | 'INVALID_SIGNATURE'
  | 'INVALID_FORMAT';

let cachedKeys: LicenseKeyBundle | null = null;
let tableReadyPromise: Promise<void> | null = null;

/** Ensures the `desktop_licenses` table exists before first read/write. */
export async function ensureDesktopLicensesTable(): Promise<void> {
  if (!tableReadyPromise) {
    tableReadyPromise = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS desktop_licenses (
          id SERIAL PRIMARY KEY,
          license_id TEXT NOT NULL UNIQUE,
          key_id TEXT NOT NULL,
          organization_name TEXT NOT NULL,
          licensed_to_email TEXT NOT NULL DEFAULT '',
          tenant_id INTEGER,
          max_seats INTEGER NOT NULL DEFAULT 1,
          device_fingerprint TEXT NOT NULL DEFAULT '',
          sync_endpoint TEXT NOT NULL DEFAULT 'https://opescdms.com',
          features_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          canonical_payload TEXT NOT NULL,
          signature_b64 TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'ACTIVE',
          issued_by_email TEXT NOT NULL DEFAULT '',
          revoked_reason TEXT NOT NULL DEFAULT '',
          revoked_at TIMESTAMPTZ,
          issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL
        )
      `);
      await db.execute(
        sql`CREATE INDEX IF NOT EXISTS idx_desktop_licenses_tenant ON desktop_licenses (tenant_id)`,
      );
      await db.execute(
        sql`CREATE INDEX IF NOT EXISTS idx_desktop_licenses_status ON desktop_licenses (status)`,
      );
    })().catch((err) => {
      tableReadyPromise = null;
      throw err;
    });
  }
  return tableReadyPromise;
}

function loadOrCreateLicenseKeys(): LicenseKeyBundle {
  if (cachedKeys) return cachedKeys;

  const envPem = (process.env['OPES_LICENSE_PRIVATE_KEY_PEM'] || '').trim();
  let privateKey: crypto.KeyObject;
  let keySource: LicenseKeyBundle['keySource'] = 'ENV_PERSISTED';

  if (envPem) {
    privateKey = crypto.createPrivateKey(envPem.replace(/\\n/g, '\n'));
    keySource = 'ENV_PERSISTED';
  } else {
    const keyDir = path.resolve(process.cwd(), 'data');
    const keyPath = path.join(keyDir, '.opes-license-key.pem');
    if (fs.existsSync(keyPath)) {
      privateKey = crypto.createPrivateKey(fs.readFileSync(keyPath, 'utf8'));
      keySource = 'LOCAL_FILE';
    } else {
      const pair = crypto.generateKeyPairSync('ed25519');
      privateKey = pair.privateKey;
      try {
        fs.mkdirSync(keyDir, {recursive: true});
        const pem = pair.privateKey.export({type: 'pkcs8', format: 'pem'}).toString();
        fs.writeFileSync(keyPath, pem, {mode: 0o600});
        keySource = 'LOCAL_FILE';
      } catch {
        keySource = 'EPHEMERAL_MEMORY';
      }
    }
    if (process.env['NODE_ENV'] === 'production') {
      console.warn(
        `[OPES-LICENSE] Warning: OPES_LICENSE_PRIVATE_KEY_PEM is not set (using ${keySource}). Configure it in your secret manager so issued desktop licenses stay verifiable across restarts.`,
      );
    }
  }

  const publicKey = crypto.createPublicKey(privateKey);
  const publicKeyPem = publicKey.export({type: 'spki', format: 'pem'}).toString();
  const keyId = `OPES-LIC-${crypto.createHash('sha256').update(publicKeyPem).digest('hex').slice(0, 12).toUpperCase()}`;

  cachedKeys = {keyId, keySource, privateKey, publicKey, publicKeyPem};
  return cachedKeys;
}

export function getLicensePublicKeyInfo() {
  const keys = loadOrCreateLicenseKeys();
  return {
    keyId: keys.keyId,
    algorithm: 'Ed25519',
    authority: 'OPES CDMS License Authority',
    desktopVersion: DESKTOP_APP_VERSION,
    syncEndpoint: DEFAULT_DESKTOP_SYNC_ENDPOINT,
    defaultValidityDays: DEFAULT_LICENSE_DAYS,
    graceMode: 'read-only-export' as const,
    publicKeyPem: keys.publicKeyPem,
  };
}

export function serializeLicensePayload(payload: DesktopLicensePayload): string {
  return JSON.stringify({
    v: payload.v,
    standard: payload.standard,
    authority: payload.authority,
    keyId: payload.keyId,
    licenseId: payload.licenseId,
    organizationName: payload.organizationName,
    licensedToEmail: payload.licensedToEmail,
    tenantId: payload.tenantId,
    maxSeats: payload.maxSeats,
    deviceFingerprint: payload.deviceFingerprint,
    syncEndpoint: payload.syncEndpoint,
    features: payload.features,
    graceMode: payload.graceMode,
    issuedAt: payload.issuedAt,
    expiresAt: payload.expiresAt,
  });
}

export interface DesktopUpdateManifest {
  v: '1.0';
  standard: 'OPES-DESKTOP-UPDATE-MANIFEST';
  keyId: string;
  version: string;
  minSupportedVersion: string;
  channel: 'stable';
  publishedAt: string;
  syncEndpoint: string;
  downloadUrl: string;
  catalogUpdateUrl: string;
  releasesFeedUrl: string;
  templateCount: number;
  departmentCount: number;
  releaseNotes: string[];
}

export function signDesktopUpdateManifest(
  input: Omit<DesktopUpdateManifest, 'v' | 'standard' | 'keyId'>,
): {
  manifest: DesktopUpdateManifest;
  canonicalPayload: string;
  signatureB64: string;
  publicKeyPem: string;
} {
  const keys = loadOrCreateLicenseKeys();
  const manifest: DesktopUpdateManifest = {
    v: '1.0',
    standard: 'OPES-DESKTOP-UPDATE-MANIFEST',
    keyId: keys.keyId,
    version: input.version,
    minSupportedVersion: input.minSupportedVersion,
    channel: input.channel,
    publishedAt: input.publishedAt,
    syncEndpoint: input.syncEndpoint,
    downloadUrl: input.downloadUrl,
    catalogUpdateUrl: input.catalogUpdateUrl,
    releasesFeedUrl: input.releasesFeedUrl,
    templateCount: input.templateCount,
    departmentCount: input.departmentCount,
    releaseNotes: input.releaseNotes,
  };
  const canonicalPayload = JSON.stringify(manifest);
  const signatureB64 = crypto
    .sign(null, Buffer.from(canonicalPayload, 'utf8'), keys.privateKey)
    .toString('base64');
  return {
    manifest,
    canonicalPayload,
    signatureB64,
    publicKeyPem: keys.publicKeyPem,
  };
}

export async function issueDesktopLicense(input: {
  organizationName: string;
  licensedToEmail?: string;
  tenantId?: number | null;
  maxSeats?: number;
  deviceFingerprint?: string;
  validityDays?: number;
  syncEndpoint?: string;
  features?: string[];
  issuedByEmail: string;
}): Promise<{
  record: typeof desktopLicenses.$inferSelect;
  certificate: DesktopLicenseCertificate;
}> {
  await ensureDesktopLicensesTable();
  const keys = loadOrCreateLicenseKeys();

  const validityDays = Math.min(Math.max(Math.round(input.validityDays ?? DEFAULT_LICENSE_DAYS), 1), 1095);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + validityDays * 86_400_000);
  const licenseId = `LIC-${now.getUTCFullYear()}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

  const syncEndpoint = (input.syncEndpoint || DEFAULT_DESKTOP_SYNC_ENDPOINT)
    .trim()
    .replace(/\/+$/, '');

  const payload: DesktopLicensePayload = {
    v: '1.0',
    standard: 'OPES-DESKTOP-LICENSE',
    authority: 'OPES CDMS License Authority',
    keyId: keys.keyId,
    licenseId,
    organizationName: input.organizationName.trim(),
    licensedToEmail: (input.licensedToEmail || '').trim().toLowerCase(),
    tenantId: input.tenantId ?? null,
    maxSeats: Math.min(Math.max(Math.round(input.maxSeats ?? 5), 1), 5000),
    deviceFingerprint: (input.deviceFingerprint || '').trim(),
    syncEndpoint,
    features:
      Array.isArray(input.features) && input.features.length > 0
        ? input.features
        : [...DEFAULT_DESKTOP_FEATURES],
    graceMode: 'read-only-export',
    issuedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };

  const canonicalPayload = serializeLicensePayload(payload);
  const signatureB64 = crypto
    .sign(null, Buffer.from(canonicalPayload, 'utf8'), keys.privateKey)
    .toString('base64');

  const [record] = await db
    .insert(desktopLicenses)
    .values({
      licenseId,
      keyId: keys.keyId,
      organizationName: payload.organizationName,
      licensedToEmail: payload.licensedToEmail,
      tenantId: payload.tenantId,
      maxSeats: payload.maxSeats,
      deviceFingerprint: payload.deviceFingerprint,
      syncEndpoint: payload.syncEndpoint,
      featuresJson: payload.features,
      canonicalPayload,
      signatureB64,
      status: 'ACTIVE',
      issuedByEmail: input.issuedByEmail,
      issuedAt: now,
      expiresAt,
    })
    .returning();

  return {
    record: record!,
    certificate: {
      payload,
      canonicalPayload,
      signatureB64,
      publicKeyPem: keys.publicKeyPem,
    },
  };
}

export async function listDesktopLicenses(tenantId?: number | null) {
  await ensureDesktopLicensesTable();
  if (typeof tenantId === 'number' && Number.isFinite(tenantId)) {
    return db
      .select()
      .from(desktopLicenses)
      .where(eq(desktopLicenses.tenantId, tenantId))
      .orderBy(desc(desktopLicenses.issuedAt))
      .limit(100);
  }
  return db
    .select()
    .from(desktopLicenses)
    .orderBy(desc(desktopLicenses.issuedAt))
    .limit(100);
}

export async function revokeDesktopLicense(input: {
  licenseId: string;
  reason?: string;
  tenantId?: number | null;
}) {
  await ensureDesktopLicensesTable();
  const [existing] = await db
    .select()
    .from(desktopLicenses)
    .where(eq(desktopLicenses.licenseId, input.licenseId.trim()))
    .limit(1);
  if (!existing) return null;
  if (
    typeof input.tenantId === 'number' &&
    existing.tenantId !== null &&
    existing.tenantId !== input.tenantId
  ) {
    return 'FORBIDDEN' as const;
  }

  const [updated] = await db
    .update(desktopLicenses)
    .set({
      status: 'REVOKED',
      revokedReason: (input.reason || 'Revoked by administrator').trim().slice(0, 240),
      revokedAt: new Date(),
    })
    .where(eq(desktopLicenses.licenseId, existing.licenseId))
    .returning();

  return updated ?? null;
}

export async function verifyDesktopLicenseCertificate(input: {
  certificate: unknown;
  deviceFingerprint?: string;
  lastSeenUtc?: string;
  checkRevocation?: boolean;
}): Promise<{
  valid: boolean;
  readOnlyAllowed: boolean;
  status: LicenseVerificationStatus;
  daysRemaining: number | null;
  message: string;
  license?: DesktopLicensePayload;
}> {
  const keys = loadOrCreateLicenseKeys();
  const cert = input.certificate as Partial<DesktopLicenseCertificate> | null;
  if (!cert || typeof cert !== 'object' || !cert.signatureB64 || typeof cert.signatureB64 !== 'string') {
    return {
      valid: false,
      readOnlyAllowed: true,
      status: 'INVALID_FORMAT',
      daysRemaining: null,
      message: 'Certificate file is missing required signature fields.',
    };
  }

  let canonicalPayload = '';
  let parsed: DesktopLicensePayload | null = null;
  try {
    if (typeof cert.canonicalPayload === 'string' && cert.canonicalPayload.trim()) {
      canonicalPayload = cert.canonicalPayload;
      parsed = JSON.parse(canonicalPayload) as DesktopLicensePayload;
    } else if (cert.payload && typeof cert.payload === 'object') {
      parsed = cert.payload as DesktopLicensePayload;
      canonicalPayload = serializeLicensePayload(parsed);
    }
  } catch {
    return {
      valid: false,
      readOnlyAllowed: true,
      status: 'INVALID_FORMAT',
      daysRemaining: null,
      message: 'Unable to parse license payload JSON.',
    };
  }

  if (!parsed || !parsed.licenseId || !parsed.expiresAt || parsed.standard !== 'OPES-DESKTOP-LICENSE') {
    return {
      valid: false,
      readOnlyAllowed: true,
      status: 'INVALID_FORMAT',
      daysRemaining: null,
      message: 'License payload does not match OPES Desktop License schema.',
    };
  }

  let signatureValid = false;
  try {
    signatureValid = crypto.verify(
      null,
      Buffer.from(canonicalPayload, 'utf8'),
      keys.publicKey,
      Buffer.from(cert.signatureB64, 'base64'),
    );
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    return {
      valid: false,
      readOnlyAllowed: true,
      status: 'INVALID_SIGNATURE',
      daysRemaining: null,
      message: 'License signature could not be verified with this server key.',
      license: parsed,
    };
  }

  if (parsed.deviceFingerprint && input.deviceFingerprint) {
    if (parsed.deviceFingerprint.trim() !== input.deviceFingerprint.trim()) {
      return {
        valid: false,
        readOnlyAllowed: true,
        status: 'DEVICE_MISMATCH',
        daysRemaining: null,
        message: 'License is bound to a different workstation fingerprint.',
        license: parsed,
      };
    }
  }

  const nowMs = Date.now();
  if (input.lastSeenUtc) {
    const lastSeenMs = Date.parse(input.lastSeenUtc);
    // Allow up to 15 minutes clock jitter before flagging rollback
    if (Number.isFinite(lastSeenMs) && nowMs + 15 * 60_000 < lastSeenMs) {
      return {
        valid: false,
        readOnlyAllowed: true,
        status: 'CLOCK_ROLLBACK',
        daysRemaining: 0,
        message: 'System clock appears to have moved backward. Reconnect to opescdms.com to re-verify.',
        license: parsed,
      };
    }
  }

  if (input.checkRevocation !== false) {
    await ensureDesktopLicensesTable();
    const [row] = await db
      .select({status: desktopLicenses.status, revokedReason: desktopLicenses.revokedReason})
      .from(desktopLicenses)
      .where(eq(desktopLicenses.licenseId, parsed.licenseId))
      .limit(1);
    if (row && row.status === 'REVOKED') {
      return {
        valid: false,
        readOnlyAllowed: true,
        status: 'REVOKED',
        daysRemaining: 0,
        message: row.revokedReason
          ? `License revoked: ${row.revokedReason}`
          : 'This license has been revoked by an administrator.',
        license: parsed,
      };
    }
  }

  const expiresMs = Date.parse(parsed.expiresAt);
  if (!Number.isFinite(expiresMs)) {
    return {
      valid: false,
      readOnlyAllowed: true,
      status: 'INVALID_FORMAT',
      daysRemaining: null,
      message: 'License expiration date is invalid.',
      license: parsed,
    };
  }

  const daysRemaining = Math.ceil((expiresMs - nowMs) / 86_400_000);
  if (expiresMs <= nowMs) {
    return {
      valid: false,
      readOnlyAllowed: true,
      status: 'EXPIRED',
      daysRemaining: 0,
      message: 'License expired. Existing patient records remain available in read-only export mode.',
      license: parsed,
    };
  }

  if (daysRemaining <= EXPIRY_WARNING_DAYS) {
    return {
      valid: true,
      readOnlyAllowed: true,
      status: 'EXPIRING_SOON',
      daysRemaining,
      message: `License valid — renews in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'}.`,
      license: parsed,
    };
  }

  return {
    valid: true,
    readOnlyAllowed: true,
    status: 'VALID',
    daysRemaining,
    message: `License valid (${daysRemaining} days remaining).`,
    license: parsed,
  };
}
