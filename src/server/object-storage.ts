import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface StoredObjectResult {
  storageDriver: 'local' | 's3';
  storageKey: string;
  sha256Hash: string;
  byteSize: number;
}

function getStorageDriver(): 'local' | 's3' {
  const envDriver = (process.env['DMS_STORAGE_DRIVER'] || 'local').trim().toLowerCase();
  if (
    envDriver === 's3' &&
    process.env['DMS_S3_ENDPOINT'] &&
    process.env['DMS_S3_BUCKET'] &&
    process.env['DMS_S3_ACCESS_KEY_ID'] &&
    process.env['DMS_S3_SECRET_ACCESS_KEY']
  ) {
    return 's3';
  }
  return 'local';
}

function getLocalStorageRoot(): string {
  const configured = (process.env['DMS_STORAGE_DIR'] || './storage/vault').trim();
  return path.resolve(process.cwd(), configured);
}

export function getWatchedInboxDir(): string {
  const configured = (process.env['DMS_WATCH_DIR'] || './storage/inbox').trim();
  return path.resolve(process.cwd(), configured);
}

function assertConfinedPath(baseDir: string, relativeKey: string): string {
  const sanitized = relativeKey.replace(/^\/+/, '').replace(/\\/g, '/');
  if (!sanitized || sanitized.includes('..') || sanitized.includes('\0')) {
    throw new Error('INVALID_STORAGE_KEY');
  }
  const resolved = path.resolve(baseDir, sanitized);
  const normalizedBase = path.resolve(baseDir);
  if (!resolved.startsWith(normalizedBase + path.sep)) {
    throw new Error('PATH_TRAVERSAL_BLOCKED');
  }
  return resolved;
}

// Minimal AWS SigV4 request signer for S3 / MinIO / GCS Interop / R2 without heavy SDK bloat
async function s3SignedFetch(
  method: 'PUT' | 'GET' | 'DELETE',
  storageKey: string,
  body?: Buffer,
  contentType?: string,
): Promise<Response> {
  const endpointRaw = (process.env['DMS_S3_ENDPOINT'] || '').trim().replace(/\/+$/, '');
  const bucket = (process.env['DMS_S3_BUCKET'] || '').trim();
  const region = (process.env['DMS_S3_REGION'] || 'us-east-1').trim();
  const accessKey = (process.env['DMS_S3_ACCESS_KEY_ID'] || '').trim();
  const secretKey = (process.env['DMS_S3_SECRET_ACCESS_KEY'] || '').trim();

  const encodedKey = storageKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const targetUrl = new URL(`${endpointRaw}/${encodeURIComponent(bucket)}/${encodedKey}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = crypto
    .createHash('sha256')
    .update(body ?? Buffer.alloc(0))
    .digest('hex');

  const headers: Record<string, string> = {
    host: targetUrl.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType && method === 'PUT') {
    headers['content-type'] = contentType;
  }
  const objectLockMode = (process.env['DMS_S3_OBJECT_LOCK_MODE'] || '').trim().toUpperCase();
  if (method === 'PUT' && (objectLockMode === 'COMPLIANCE' || objectLockMode === 'GOVERNANCE')) {
    const retainDays = Math.max(1, Number(process.env['DMS_S3_OBJECT_LOCK_DAYS'] ?? 2555) || 2555);
    const retainUntil = new Date(now.getTime() + retainDays * 86400 * 1000).toISOString();
    headers['x-amz-object-lock-mode'] = objectLockMode;
    headers['x-amz-object-lock-retain-until-date'] = retainUntil;
  }

  const sortedHeaderKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaders = sortedHeaderKeys.join(';');
  const canonicalRequest = [
    method,
    targetUrl.pathname,
    targetUrl.searchParams.toString(),
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    crypto.createHash('sha256').update(canonicalRequest).digest('hex'),
  ].join('\n');

  const hmac = (key: Buffer | string, msg: string) =>
    crypto.createHmac('sha256', key).update(msg).digest();
  const kDate = hmac(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const fetchHeaders: Record<string, string> = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (contentType && method === 'PUT') {
    fetchHeaders['content-type'] = contentType;
  }

  return fetch(targetUrl.toString(), {
    method,
    headers: fetchHeaders,
    body: body ? new Uint8Array(body) : undefined,
  });
}

function extensionFromMime(mimeType: string): string {
  const m = mimeType.toLowerCase();
  if (m === 'application/pdf') return 'pdf';
  if (m === 'image/png') return 'png';
  if (m === 'image/jpeg') return 'jpg';
  if (m === 'image/webp') return 'webp';
  return 'bin';
}

export async function putStoredObject(input: {
  buffer: Buffer;
  prefix: 'vault' | 'capture' | 'roi' | 'pki';
  mimeType: string;
}): Promise<StoredObjectResult> {
  const sha256Hash = crypto.createHash('sha256').update(input.buffer).digest('hex');
  const yearMonth = new Date().toISOString().slice(0, 7);
  const ext = extensionFromMime(input.mimeType);
  const uniqueSuffix = crypto.randomBytes(4).toString('hex');
  const storageKey = `${input.prefix}/${yearMonth}/${sha256Hash.slice(0, 16)}-${uniqueSuffix}.${ext}`;
  const driver = getStorageDriver();

  if (driver === 's3') {
    const res = await s3SignedFetch('PUT', storageKey, input.buffer, input.mimeType);
    if (!res.ok) {
      throw new Error(`S3_PUT_FAILED_${res.status}`);
    }
    return {
      storageDriver: 's3',
      storageKey,
      sha256Hash,
      byteSize: input.buffer.length,
    };
  }

  const root = getLocalStorageRoot();
  const fullPath = assertConfinedPath(root, storageKey);
  await fs.mkdir(path.dirname(fullPath), {recursive: true});
  await fs.writeFile(fullPath, input.buffer);

  return {
    storageDriver: 'local',
    storageKey,
    sha256Hash,
    byteSize: input.buffer.length,
  };
}

export async function getStoredObjectBuffer(input: {
  storageDriver?: string | null;
  storageKey?: string | null;
  fallbackBase64?: string | null;
}): Promise<Buffer | null> {
  const key = (input.storageKey || '').trim();
  const driver = (input.storageDriver || 'local').trim().toLowerCase();

  if (key && driver === 's3') {
    try {
      const res = await s3SignedFetch('GET', key);
      if (res.ok) {
        return Buffer.from(await res.arrayBuffer());
      }
    } catch {
      // fall through to fallbackBase64 if present
    }
  }

  if (key && driver === 'local') {
    try {
      const root = getLocalStorageRoot();
      const fullPath = assertConfinedPath(root, key);
      return await fs.readFile(fullPath);
    } catch {
      // fall through to legacy base64 fallback
    }
  }

  if (input.fallbackBase64 && input.fallbackBase64.trim().length > 0) {
    return Buffer.from(input.fallbackBase64, 'base64');
  }
  return null;
}

export async function deleteStoredObject(input: {
  storageDriver?: string | null;
  storageKey?: string | null;
}): Promise<boolean> {
  const key = (input.storageKey || '').trim();
  if (!key) return false;
  const driver = (input.storageDriver || 'local').trim().toLowerCase();

  if (driver === 's3') {
    try {
      const res = await s3SignedFetch('DELETE', key);
      return res.ok || res.status === 404;
    } catch {
      return false;
    }
  }

  try {
    const root = getLocalStorageRoot();
    const fullPath = assertConfinedPath(root, key);
    await fs.unlink(fullPath);
    return true;
  } catch {
    return false;
  }
}

export async function scanWatchedInboxFolder(): Promise<
  Array<{fileName: string; mimeType: string; buffer: Buffer}>
> {
  const inboxDir = getWatchedInboxDir();
  const processedDir = assertConfinedPath(inboxDir, 'processed');
  await fs.mkdir(inboxDir, {recursive: true});
  await fs.mkdir(processedDir, {recursive: true});

  const entries = await fs.readdir(inboxDir, {withFileTypes: true});
  const ingested: Array<{fileName: string; mimeType: string; buffer: Buffer}> = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    let mimeType = '';
    if (ext === '.pdf') mimeType = 'application/pdf';
    else if (ext === '.png') mimeType = 'image/png';
    else if (ext === '.jpg' || ext === '.jpeg') mimeType = 'image/jpeg';
    else if (ext === '.webp') mimeType = 'image/webp';
    else continue;

    const srcPath = assertConfinedPath(inboxDir, entry.name);
    const stat = await fs.stat(srcPath);
    if (stat.size <= 0 || stat.size > 16 * 1024 * 1024) continue;

    const buffer = await fs.readFile(srcPath);
    const destName = `${Date.now()}-${entry.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const destPath = assertConfinedPath(processedDir, destName);
    await fs.rename(srcPath, destPath);
    ingested.push({fileName: entry.name, mimeType, buffer});
  }

  return ingested;
}

export function getActiveStorageStatus(): {
  driver: 'local' | 's3';
  locationLabel: string;
  watchDir: string;
} {
  const driver = getStorageDriver();
  return {
    driver,
    locationLabel:
      driver === 's3'
        ? `S3 Bucket: ${process.env['DMS_S3_BUCKET'] || ''}`
        : `Local Object Store (${process.env['DMS_STORAGE_DIR'] || './storage/vault'})`,
    watchDir: process.env['DMS_WATCH_DIR'] || './storage/inbox',
  };
}
