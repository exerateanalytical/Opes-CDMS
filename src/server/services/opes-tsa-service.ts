/**
 * @module server/services/opes-tsa-service
 *
 * OPES Native Cryptographic Timestamp Authority (RFC-3161-compatible design).
 * Issues and verifies Ed25519-signed SHA-256 timestamp tokens completely
 * self-hosted — zero dependency on paid third-party TSA providers.
 *
 * Key management:
 * - Reads `OPES_TSA_PRIVATE_KEY_PEM` if provided via server env.
 * - Otherwise generates and persists a random Ed25519 keypair under
 *   `data/.opes-tsa-key.pem` (mode 0600) on first boot (never hardcoded).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {desc, eq} from 'drizzle-orm';
import {db} from '../../db/index.ts';
import {tsaTimestamps} from '../../db/schema.ts';

interface TsaKeyBundle {
  keyId: string;
  keySource: 'ENV_PERSISTED' | 'LOCAL_FILE' | 'EPHEMERAL_MEMORY';
  privateKey: crypto.KeyObject;
  publicKey: crypto.KeyObject;
  publicKeyPem: string;
}

let cachedKeys: TsaKeyBundle | null = null;

function loadOrCreateTsaKeys(): TsaKeyBundle {
  if (cachedKeys) return cachedKeys;

  const envPem = (process.env['OPES_TSA_PRIVATE_KEY_PEM'] || '').trim();
  let privateKey: crypto.KeyObject;
  let keySource: TsaKeyBundle['keySource'] = 'ENV_PERSISTED';

  if (envPem) {
    privateKey = crypto.createPrivateKey(envPem.replace(/\\n/g, '\n'));
    keySource = 'ENV_PERSISTED';
  } else {
    const keyDir = path.resolve(process.cwd(), 'data');
    const keyPath = path.join(keyDir, '.opes-tsa-key.pem');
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
        `[OPES-TSA] Warning: OPES_TSA_PRIVATE_KEY_PEM is not set (using ${keySource}). Configure it in your secret manager before live production so signatures stay stable across container restarts.`,
      );
    }
  }

  const publicKey = crypto.createPublicKey(privateKey);
  const publicKeyPem = publicKey.export({type: 'spki', format: 'pem'}).toString();
  const keyId = `OPES-TSA-${crypto.createHash('sha256').update(publicKeyPem).digest('hex').slice(0, 12).toUpperCase()}`;

  cachedKeys = {keyId, keySource, privateKey, publicKey, publicKeyPem};
  return cachedKeys;
}

export function getTsaPublicKeyInfo() {
  const keys = loadOrCreateTsaKeys();
  return {
    keyId: keys.keyId,
    keySource: keys.keySource,
    algorithm: 'Ed25519-SHA256',
    authority: 'OPES Native Cryptographic Timestamp Authority',
    publicKeyPem: keys.publicKeyPem,
  };
}

export async function issueTimestampToken(input: {
  subjectType: 'BINDER' | 'ENVELOPE' | 'REFERRAL' | 'BRIDGE_ITEM' | 'REDACTION' | 'DOCUMENT' | 'EXECUTIVE_DIGEST' | 'RETENTION_ARCHIVE';
  subjectRef: string;
  digestHex: string;
  issuedByEmail?: string;
}) {
  const keys = loadOrCreateTsaKeys();
  const serialNumber = `TSA-${new Date().getFullYear()}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const issuedAtIso = new Date().toISOString();

  const canonicalPayload = JSON.stringify({
    v: '1.0',
    standard: 'OPES-RFC3161-PROFILE',
    authority: 'OPES Native TSA',
    keyId: keys.keyId,
    serialNumber,
    subjectType: input.subjectType,
    subjectRef: input.subjectRef,
    digestAlg: 'SHA-256',
    digestHex: input.digestHex,
    genTime: issuedAtIso,
  });

  const sigBuffer = crypto.sign(null, Buffer.from(canonicalPayload, 'utf8'), keys.privateKey);
  const signatureB64 = sigBuffer.toString('base64');
  const tokenHash = crypto
    .createHash('sha256')
    .update(`${canonicalPayload}|${signatureB64}`)
    .digest('hex');

  const [row] = await db
    .insert(tsaTimestamps)
    .values({
      serialNumber,
      keyId: keys.keyId,
      algorithm: 'Ed25519-SHA256',
      subjectType: input.subjectType,
      subjectRef: input.subjectRef,
      digestHex: input.digestHex,
      canonicalPayload,
      signatureB64,
      tokenHash,
      issuedByEmail: input.issuedByEmail || 'system',
    })
    .returning();

  return {
    ...row!,
    publicKeyPem: keys.publicKeyPem,
  };
}

export async function verifyTimestampToken(serialNumber: string) {
  const [row] = await db
    .select()
    .from(tsaTimestamps)
    .where(eq(tsaTimestamps.serialNumber, serialNumber.trim()))
    .limit(1);
  if (!row) return null;

  const keys = loadOrCreateTsaKeys();
  const expectedTokenHash = crypto
    .createHash('sha256')
    .update(`${row.canonicalPayload}|${row.signatureB64}`)
    .digest('hex');

  let signatureValid = false;
  try {
    signatureValid = crypto.verify(
      null,
      Buffer.from(row.canonicalPayload, 'utf8'),
      keys.publicKey,
      Buffer.from(row.signatureB64, 'base64'),
    );
  } catch {
    signatureValid = false;
  }

  let fieldsMatchPayload = false;
  try {
    const parsed = JSON.parse(row.canonicalPayload) as Record<string, unknown>;
    fieldsMatchPayload =
      parsed['serialNumber'] === row.serialNumber &&
      parsed['keyId'] === row.keyId &&
      parsed['subjectType'] === row.subjectType &&
      parsed['subjectRef'] === row.subjectRef &&
      parsed['digestHex'] === row.digestHex;
  } catch {
    fieldsMatchPayload = false;
  }

  const hashValid = expectedTokenHash === row.tokenHash;

  return {
    valid: signatureValid && hashValid && fieldsMatchPayload,
    signatureValid,
    hashValid,
    fieldsMatchPayload,
    serialNumber: row.serialNumber,
    keyId: row.keyId,
    algorithm: row.algorithm,
    subjectType: row.subjectType,
    subjectRef: row.subjectRef,
    digestHex: row.digestHex,
    issuedAt: row.issuedAt.toISOString(),
    tokenHash: row.tokenHash,
    publicKeyPem: keys.publicKeyPem,
  };
}

export async function listRecentTimestamps(limit = 50) {
  return db.select().from(tsaTimestamps).orderBy(desc(tsaTimestamps.issuedAt)).limit(limit);
}
