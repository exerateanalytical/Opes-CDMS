import {createHmac, randomBytes, scryptSync, timingSafeEqual} from 'node:crypto';

let cachedEphemeralSecret: Buffer | null = null;

function getSessionSecret(): Buffer {
  const configured = process.env['STAFF_SESSION_SECRET']?.trim();
  if (configured && configured.length >= 16) {
    return Buffer.from(configured, 'utf8');
  }
  if (!cachedEphemeralSecret) {
    cachedEphemeralSecret = randomBytes(32);
  }
  return cachedEphemeralSecret;
}

export function hashSecret(rawSecret: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(rawSecret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(rawSecret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = scryptSync(rawSecret, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface StaffTokenPayload {
  jti?: string;
  uid: string;
  email: string;
  name: string;
  role: string;
  staffId?: string;
  authType: 'staff-password' | 'pin-switch';
  iat: number;
  exp: number;
}

const SESSION_TTL_SEC = 12 * 60 * 60; // 12-hour clinical shift token

export function createStaffSessionToken(input: {
  jti?: string;
  uid: string;
  email: string;
  name: string;
  role: string;
  staffId?: string;
  authType: 'staff-password' | 'pin-switch';
  ttlSeconds?: number;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: StaffTokenPayload = {
    jti: input.jti || randomBytes(16).toString('hex'),
    uid: input.uid,
    email: input.email,
    name: input.name,
    role: input.role,
    ...(input.staffId ? {staffId: input.staffId} : {}),
    authType: input.authType,
    iat: nowSec,
    exp: nowSec + (input.ttlSeconds ?? SESSION_TTL_SEC),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `opes1.${encodedPayload}.${signature}`;
}

export function verifyStaffSessionToken(token: string): StaffTokenPayload | null {
  if (!token.startsWith('opes1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  try {
    const expectedSig = createHmac('sha256', getSessionSecret())
      .update(encodedPayload)
      .digest('base64url');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return null;
    }
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as StaffTokenPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!decoded.uid || !decoded.email || decoded.exp < nowSec) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export interface MfaChallengePayload {
  uid: string;
  email: string;
  iat: number;
  exp: number;
}

const MFA_CHALLENGE_TTL_SEC = 5 * 60; // 5-minute MFA step-up challenge window

export function createMfaChallengeToken(input: {uid: string; email: string}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: MfaChallengePayload = {
    uid: input.uid,
    email: input.email.trim().toLowerCase(),
    iat: nowSec,
    exp: nowSec + MFA_CHALLENGE_TTL_SEC,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = createHmac('sha256', getSessionSecret())
    .update(`mfa:${encodedPayload}`)
    .digest('base64url');
  return `opesmfa1.${encodedPayload}.${signature}`;
}

export function verifyMfaChallengeToken(token: string): MfaChallengePayload | null {
  if (!token.startsWith('opesmfa1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;
  try {
    const expectedSig = createHmac('sha256', getSessionSecret())
      .update(`mfa:${encodedPayload}`)
      .digest('base64url');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as MfaChallengePayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!decoded.uid || !decoded.email || decoded.exp < nowSec) return null;
    return decoded;
  } catch {
    return null;
  }
}

