/**
 * @module middleware/auth
 *
 * Authentication middleware supporting dual identity providers for OPES CDMS:
 * 1. HMAC-signed hospital staff sessions (`opes1.<payload>.<sig>`) issued by
 *    password, MFA, or Ward PIN login (`src/server/staff-auth.ts`).
 * 2. Firebase Authentication ID tokens verified via Firebase Admin SDK.
 */
import type {Request, Response, NextFunction} from 'express';
import type {DecodedIdToken} from 'firebase-admin/auth';
import {adminAuth} from '../lib/firebase-admin.ts';
import {isStaffSessionRevoked} from '../server/cpanel-ops-service.ts';
import {logger} from '../server/logger.ts';
import {verifyStaffSessionToken} from '../server/staff-auth.ts';

/** Express Request augmented with the verified caller identity (`req.user`). */
export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

/** Converts a verified HMAC staff session payload into a Firebase-compatible token shape. */
function tokenFromStaffPayload(token: string): DecodedIdToken | null {
  const staff = verifyStaffSessionToken(token);
  if (!staff) return null;
  return {
    uid: staff.uid,
    email: staff.email,
    name: staff.name,
    role: staff.role,
    staffId: staff.staffId,
    auth_time: staff.iat,
    iat: staff.iat,
    exp: staff.exp,
    aud: 'opes-health-dms',
    iss: 'opes-staff-session',
    sub: staff.uid,
    firebase: {
      identities: {},
      sign_in_provider: staff.authType,
    },
  } as DecodedIdToken;
}

const JWT_SEGMENT_REGEX = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

function isValidJwtFormat(token: string): boolean {
  if (!JWT_SEGMENT_REGEX.test(token)) return false;
  try {
    const headerSegment = token.split('.')[0];
    if (!headerSegment) return false;
    const header = JSON.parse(Buffer.from(headerSegment, 'base64url').toString('utf8')) as Record<string, unknown>;
    return typeof header === 'object' && header !== null && typeof header['alg'] === 'string';
  } catch {
    return false;
  }
}

export interface TokenVerificationResult {
  user: DecodedIdToken | null;
  reason?: 'STAFF_SESSION_EXPIRED' | 'INVALID_FORMAT' | 'INVALID_TOKEN';
}

/**
 * Verifies a raw Bearer token against either the HMAC staff session signer or Firebase Admin.
 *
 * Security invariant: `opes1.*` staff session tokens never fall through to Firebase Admin.
 *
 * @param token - Raw token string without the `Bearer ` prefix.
 * @returns Verified user payload or structured failure reason.
 */
export async function verifyBearerToken(token: string): Promise<TokenVerificationResult> {
  const trimmed = token.trim();
  if (!trimmed) {
    return {user: null, reason: 'INVALID_FORMAT'};
  }

  // Staff / Demo / Ward-PIN session tokens use the opes1.<payload>.<hmac> format
  // and must NEVER fall through to Firebase Admin verifyIdToken.
  if (trimmed.startsWith('opes1.')) {
    const staff = verifyStaffSessionToken(trimmed);
    if (!staff) {
      return {user: null, reason: 'STAFF_SESSION_EXPIRED'};
    }
    if (staff.jti && (await isStaffSessionRevoked(staff.jti))) {
      return {user: null, reason: 'STAFF_SESSION_EXPIRED'};
    }
    const staffTokenUser = tokenFromStaffPayload(trimmed);
    if (staffTokenUser) {
      return {user: staffTokenUser};
    }
    return {user: null, reason: 'STAFF_SESSION_EXPIRED'};
  }

  // Reject malformed or non-JWT strings before invoking Firebase Admin SDK.
  if (!isValidJwtFormat(trimmed)) {
    return {user: null, reason: 'INVALID_FORMAT'};
  }

  try {
    const decoded = await adminAuth.verifyIdToken(trimmed);
    return {user: decoded};
  } catch (error) {
    const code = (error as {code?: string} | null)?.code;
    if (
      code !== 'auth/id-token-expired' &&
      code !== 'auth/argument-error' &&
      code !== 'auth/id-token-revoked'
    ) {
      logger.warn('firebase_id_token_verification_failed', {code: code || 'unknown'});
    }
    return {user: null, reason: 'INVALID_TOKEN'};
  }
}

/**
 * Express guard requiring a valid `Authorization: Bearer <token>` header.
 * Populates `req.user` on success or terminates the request with HTTP `401`.
 */
export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({error: 'Unauthorized: Missing authentication token'});
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({error: 'Unauthorized: Empty authentication token'});
    return;
  }

  const result = await verifyBearerToken(token);
  if (result.user) {
    req.user = result.user;
    next();
    return;
  }

  if (result.reason === 'STAFF_SESSION_EXPIRED') {
    res.status(401).json({
      error: 'Unauthorized: Staff session expired. Please sign in again.',
      code: 'STAFF_SESSION_EXPIRED',
    });
    return;
  }

  res.status(401).json({error: 'Unauthorized: Invalid authentication token'});
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      const result = await verifyBearerToken(token);
      if (result.user) {
        req.user = result.user;
      }
    }
  }
  next();
};
