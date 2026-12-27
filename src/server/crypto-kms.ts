import crypto from 'node:crypto';
import {and, desc, eq} from 'drizzle-orm';
import {db, pool} from '../db/index.ts';
import {tenantEncryptionKeys} from '../db/schema.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';

let ephemeralMasterKey: Buffer | null = null;

/**
 * Resolves the 256-bit Master Key used to wrap per-tenant Data Encryption Keys (DEKs).
 * Prefers `PHI_ENCRYPTION_MASTER_KEY` from the environment; derives a deterministic
 * key via SHA-256 if a passphrase is supplied, or generates a process-local ephemeral
 * key in unconfigured development environments.
 */
export function resolveMasterKey(overrideRaw?: string): {key: Buffer; source: 'env' | 'ephemeral'} {
  const raw = (overrideRaw ?? process.env['PHI_ENCRYPTION_MASTER_KEY'] ?? '').trim();
  if (raw.length >= 16) {
    if (/^[0-9a-f]{64}$/i.test(raw)) {
      return {key: Buffer.from(raw, 'hex'), source: 'env'};
    }
    return {
      key: crypto.createHash('sha256').update(`opes-phi-kek:${raw}`).digest(),
      source: 'env',
    };
  }
  if (!ephemeralMasterKey) {
    // Derive from STAFF_SESSION_SECRET if set so restarts retain dev DEK readability, else random 32B
    const staffSec = (process.env['STAFF_SESSION_SECRET'] || '').trim();
    ephemeralMasterKey = staffSec
      ? crypto.createHash('sha256').update(`opes-phi-kek-fallback:${staffSec}`).digest()
      : crypto.randomBytes(32);
  }
  return {key: ephemeralMasterKey, source: 'ephemeral'};
}

export function wrapDekWithMasterKey(dek: Buffer, masterKey: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', masterKey, iv);
  cipher.setAAD(Buffer.from('opes-dek-wrap-v1', 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(dek), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `kek1:${iv.toString('base64url')}:${tag.toString('base64url')}:${ciphertext.toString('base64url')}`;
}

export function unwrapDekWithMasterKey(wrapped: string, masterKey: Buffer): Buffer {
  const parts = wrapped.split(':');
  if (parts.length !== 4 || parts[0] !== 'kek1') {
    throw new Error('Unsupported wrapped DEK envelope format.');
  }
  const [, ivB64, tagB64, ctB64] = parts;
  const iv = Buffer.from(ivB64!, 'base64url');
  const tag = Buffer.from(tagB64!, 'base64url');
  const ct = Buffer.from(ctB64!, 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', masterKey, iv);
  decipher.setAAD(Buffer.from('opes-dek-wrap-v1', 'utf8'));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

export function encryptWithDek(
  plaintext: string,
  dek: Buffer,
  keyId: string,
  aadContext = 'phi-v1',
): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', dek, iv);
  cipher.setAAD(Buffer.from(`${aadContext}:${keyId}`, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${keyId}:${iv.toString('base64url')}:${tag.toString('base64url')}:${ciphertext.toString('base64url')}`;
}

export function decryptWithDek(envelope: string, dek: Buffer, aadContext = 'phi-v1'): string {
  const parts = envelope.split(':');
  if (parts.length !== 6 || parts[0] !== 'enc' || parts[1] !== 'v1') {
    throw new Error('Invalid PHI ciphertext envelope.');
  }
  const [, , keyId, ivB64, tagB64, ctB64] = parts;
  const iv = Buffer.from(ivB64!, 'base64url');
  const tag = Buffer.from(tagB64!, 'base64url');
  const ct = Buffer.from(ctB64!, 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', dek, iv);
  decipher.setAAD(Buffer.from(`${aadContext}:${keyId}`, 'utf8'));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

export function isEncryptedPhiEnvelope(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('enc:v1:');
}

export async function getOrCreateActiveTenantDek(tenantId: number | null): Promise<{
  keyId: string;
  keyVersion: number;
  dek: Buffer;
}> {
  const normTenant = tenantId && tenantId > 0 ? tenantId : 0;
  const {key: masterKey} = resolveMasterKey();
  const [existing] = await db
    .select()
    .from(tenantEncryptionKeys)
    .where(and(eq(tenantEncryptionKeys.tenantId, normTenant), eq(tenantEncryptionKeys.status, 'ACTIVE')))
    .orderBy(desc(tenantEncryptionKeys.keyVersion))
    .limit(1);

  if (existing) {
    return {
      keyId: existing.keyId,
      keyVersion: existing.keyVersion,
      dek: unwrapDekWithMasterKey(existing.wrappedDek, masterKey),
    };
  }

  const dek = crypto.randomBytes(32);
  const keyId = `DEK-T${normTenant}-V1-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const wrappedDek = wrapDekWithMasterKey(dek, masterKey);
  await db.insert(tenantEncryptionKeys).values({
    keyId,
    tenantId: normTenant,
    keyVersion: 1,
    wrappedDek,
    algorithm: 'AES-256-GCM',
    status: 'ACTIVE',
  });
  return {keyId, keyVersion: 1, dek};
}

export async function rotateTenantDek(params: {
  tenantId: number | null;
  actorName: string;
  actorEmail: string;
}) {
  const normTenant = params.tenantId && params.tenantId > 0 ? params.tenantId : 0;
  const {key: masterKey} = resolveMasterKey();
  const existing = await db
    .select()
    .from(tenantEncryptionKeys)
    .where(eq(tenantEncryptionKeys.tenantId, normTenant))
    .orderBy(desc(tenantEncryptionKeys.keyVersion));

  const nextVersion = (existing[0]?.keyVersion ?? 0) + 1;
  await db
    .update(tenantEncryptionKeys)
    .set({status: 'ROTATED', rotatedAt: new Date(), rotatedByEmail: params.actorEmail})
    .where(and(eq(tenantEncryptionKeys.tenantId, normTenant), eq(tenantEncryptionKeys.status, 'ACTIVE')));

  const newDek = crypto.randomBytes(32);
  const keyId = `DEK-T${normTenant}-V${nextVersion}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  await db.insert(tenantEncryptionKeys).values({
    keyId,
    tenantId: normTenant,
    keyVersion: nextVersion,
    wrappedDek: wrapDekWithMasterKey(newDek, masterKey),
    algorithm: 'AES-256-GCM',
    status: 'ACTIVE',
    rotatedByEmail: params.actorEmail,
  });

  await appendChainedAuditEvent({
    action: 'KMS_DEK_ROTATED',
    actorName: params.actorName,
    actorEmail: params.actorEmail,
    details: {tenantId: normTenant, keyId, keyVersion: nextVersion},
  });

  return {keyId, keyVersion: nextVersion, tenantId: normTenant};
}

export async function encryptPhiForTenant(
  tenantId: number | null,
  plaintext: string,
  aadContext = 'phi-v1',
): Promise<string> {
  if (!plaintext) return '';
  const {keyId, dek} = await getOrCreateActiveTenantDek(tenantId);
  return encryptWithDek(plaintext, dek, keyId, aadContext);
}

export async function decryptPhiForTenant(
  envelope: string,
  aadContext = 'phi-v1',
): Promise<string> {
  if (!isEncryptedPhiEnvelope(envelope)) return envelope;
  const parts = envelope.split(':');
  const keyId = parts[2];
  if (!keyId) throw new Error('Malformed encrypted envelope: missing keyId.');
  const [row] = await db
    .select()
    .from(tenantEncryptionKeys)
    .where(eq(tenantEncryptionKeys.keyId, keyId))
    .limit(1);
  if (!row) throw new Error(`Encryption key ${keyId} not found in tenant vault.`);
  const {key: masterKey} = resolveMasterKey();
  const dek = unwrapDekWithMasterKey(row.wrappedDek, masterKey);
  return decryptWithDek(envelope, dek, aadContext);
}

export async function getKmsAndRlsDiagnostics() {
  const {source} = resolveMasterKey();
  const keys = await db
    .select({
      id: tenantEncryptionKeys.id,
      keyId: tenantEncryptionKeys.keyId,
      tenantId: tenantEncryptionKeys.tenantId,
      keyVersion: tenantEncryptionKeys.keyVersion,
      algorithm: tenantEncryptionKeys.algorithm,
      status: tenantEncryptionKeys.status,
      createdAt: tenantEncryptionKeys.createdAt,
      rotatedAt: tenantEncryptionKeys.rotatedAt,
    })
    .from(tenantEncryptionKeys)
    .orderBy(desc(tenantEncryptionKeys.createdAt))
    .limit(20);

  let rlsEnabledTables: string[] = [];
  try {
    const res = await pool.query<{relname: string}>(
      `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relrowsecurity = true ORDER BY c.relname`,
    );
    rlsEnabledTables = res.rows.map((r) => r.relname);
  } catch {
    rlsEnabledTables = [];
  }

  return {
    masterKeyConfigured: source === 'env',
    masterKeySource: source,
    algorithm: 'AES-256-GCM',
    activeKeysCount: keys.filter((k) => k.status === 'ACTIVE').length,
    keys: keys.map((k) => ({
      ...k,
      createdAt: k.createdAt.toISOString(),
      rotatedAt: k.rotatedAt?.toISOString() ?? null,
    })),
    rlsEnabledTables,
    rlsPolicyCount: rlsEnabledTables.length,
  };
}
