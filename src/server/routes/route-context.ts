/**
 * @module server/routes/route-context
 *
 * Shared Express route helpers, rate limiters, Zod validation schemas,
 * ACL / HR-Finance sensitivity guards, and multi-tenant isolation checks
 * reused across all OPES CDMS API routers.
 */
import type express from 'express';
import {z} from 'zod';
import {canAccessSensitiveDept} from '../../shared/permissions.ts';
import {checkResourceAclAccess} from '../enterprise-dms-repository.ts';
import {logger} from '../logger.ts';
import {getOpsSettings} from '../ops-repository.ts';
import {ensureSeeded} from '../seed.ts';
import {evaluateTenantRecordAccess} from '../tenant-context.ts';

/**
 * Creates a lightweight per-IP sliding-window rate limiter middleware.
 * Note: For multi-replica horizontal scaling, swap this backing map for Redis/Valkey.
 *
 * @param maxRequests - Maximum requests permitted per IP inside `windowMs`.
 * @param windowMs - Window length in milliseconds.
 */
export function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, {count: number; resetAt: number}>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    if (hits.size > 5000) {
      for (const [k, v] of hits.entries()) {
        if (v.resetAt <= now) hits.delete(k);
      }
    }
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, {count: 1, resetAt: now + windowMs});
      next();
      return;
    }
    if (entry.count >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      res.status(429).json({error: 'Too many requests. Please wait a moment and retry.'});
      return;
    }
    entry.count += 1;
    next();
  };
}

export const publicVerifyLimiter = createRateLimiter(60, 60_000);
export const aiSuggestLimiter = createRateLimiter(30, 60_000);
export const ocrScanLimiter = createRateLimiter(20, 5 * 60_000);
export const staffAuthLimiter = createRateLimiter(25, 60_000);

/** MIME types safe for sandboxed inline browser preview (never SVG or HTML). */
export const SAFE_INLINE_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

/** Live telemetry state for background DMS watched-folder and SLA escalation daemons. */
export const dmsSchedulerStatus: {
  enabled: boolean;
  watchedFolderIntervalSec: number;
  slaSweepIntervalSec: number;
  lastWatchedPollAt: string | null;
  lastWatchedIngestedCount: number;
  lastSlaSweepAt: string | null;
  lastSlaEscalatedCount: number;
} = {
  enabled: process.env['DMS_SCHEDULER_ENABLED'] !== 'false',
  watchedFolderIntervalSec: 120,
  slaSweepIntervalSec: 300,
  lastWatchedPollAt: null,
  lastWatchedIngestedCount: 0,
  lastSlaSweepAt: null,
  lastSlaEscalatedCount: 0,
};

/**
 * Verifies that `user` satisfies the fine-grained ACL policy for a document, vault file,
 * or binder. Automatically sends HTTP `403` and returns `false` on denial.
 */
export async function requireResourceAcl(
  res: express.Response,
  user: {email: string; role: string},
  resourceType: 'DOCUMENT' | 'VAULT_FILE' | 'BINDER',
  resourceId: number,
  requiredPermission: 'VIEW' | 'EDIT' | 'ADMIN' = 'VIEW',
): Promise<boolean> {
  const acl = await checkResourceAclAccess({
    resourceType,
    resourceId,
    viewer: {email: user.email, role: user.role},
    requiredPermission,
  });
  if (!acl.allowed) {
    res.status(403).json({error: acl.reason || `Access denied by ${resourceType} ACL policy.`});
    return false;
  }
  return true;
}

/**
 * Filters a list of records by fine-grained ACL `VIEW` permissions for `user`.
 */
export async function filterListByAcl<T extends {id: number}>(
  items: T[],
  user: {email: string; role: string},
  resourceType: 'DOCUMENT' | 'VAULT_FILE' | 'BINDER',
): Promise<T[]> {
  if (items.length === 0) return items;
  const checks = await Promise.all(
    items.map((item) =>
      checkResourceAclAccess({
        resourceType,
        resourceId: item.id,
        viewer: {email: user.email, role: user.role},
        requiredPermission: 'VIEW',
      }),
    ),
  );
  return items.filter((_, i) => checks[i]?.allowed);
}

/**
 * Enforces HR/Finance department compartmentalization (`opsSettings.restrictHrFinance`).
 */
export async function isAllowedSensitiveDoc(
  user: {role: string; email: string},
  doc: {departmentCode: string; authorEmail?: string | null},
): Promise<boolean> {
  const dept = (doc.departmentCode || '').toUpperCase();
  if (dept !== 'HR' && dept !== 'FIN') return true;
  const settings = await getOpsSettings();
  if (!settings.restrictHrFinance) return true;
  const isAuthor = Boolean(
    doc.authorEmail && user.email && doc.authorEmail.toLowerCase() === user.email.toLowerCase(),
  );
  return canAccessSensitiveDept(user.role, dept, isAuthor);
}

/**
 * Enforces multi-tenant isolation on a single record loaded from PostgreSQL.
 * Sends HTTP `403` and returns `false` if the record belongs to another hospital campus.
 */
export function enforceRecordTenantBoundary(
  res: express.Response,
  recordTenantId: number | null | undefined,
  options?: {isPatientRecord?: boolean},
): boolean {
  const verdict = evaluateTenantRecordAccess(recordTenantId, undefined, options);
  if (!verdict.allowed) {
    res.status(403).json({error: verdict.reason || 'Access denied: cross-tenant boundary violation.'});
    return false;
  }
  return true;
}

/** Neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR) in CSV exports. */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Strips credential hashes (`passwordHash`, `pinHash`) before serializing user profiles. */
export function sanitizeUserProfile<T extends {passwordHash?: unknown; pinHash?: unknown}>(u: T) {
  const {passwordHash, pinHash, ...safe} = u;
  return {
    ...safe,
    hasPin: Boolean(pinHash),
    hasPassword: Boolean(passwordHash),
  };
}

/** Lazy idempotent catalog seeder middleware (never blocks HTTP server bind). */
export async function withSeed(
  _req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  try {
    await ensureSeeded();
    next();
  } catch (error) {
    logger.error('database_initialization_failed', {error});
    res.status(503).json({error: 'Clinical database is initializing. Please retry in a moment.'});
  }
}

export const createDocumentSchema = z.object({
  templateCode: z.string().min(2).max(64),
  patientName: z.string().max(160).default(''),
  patientMrn: z.string().max(64).default(''),
  patientDob: z.string().max(32).default(''),
  encounterNumber: z.string().max(64).default(''),
  formData: z.record(z.string(), z.unknown()).default({}),
});

export const updateDocumentSchema = z.object({
  formData: z.record(z.string(), z.unknown()),
  patientName: z.string().max(160).optional(),
  patientMrn: z.string().max(64).optional(),
  patientDob: z.string().max(32).optional(),
  encounterNumber: z.string().max(64).optional(),
  status: z.enum(['DRAFT', 'IN_REVIEW']).optional(),
  createVersionSnapshot: z.boolean().default(false),
  summary: z.string().max(240).optional(),
  expectedUpdatedAt: z.string().max(48).optional(),
});

export const commentSchema = z.object({
  body: z.string().min(1).max(1500),
  parentCommentId: z.number().int().positive().nullable().optional(),
  fieldKey: z.string().max(100).nullable().optional(),
  sectionTitle: z.string().max(160).nullable().optional(),
  mentionedEmails: z.array(z.string().max(160)).max(20).optional(),
});

/** Validates branding/signature images strictly to relative paths, HTTPS URLs, or base64 rasters. */
export const safeImageUrl = z
  .string()
  .max(1_500_000)
  .refine(
    (val) => {
      if (val === '') return true;
      if (/[\s\u0000-\u001f]/.test(val)) return false;
      return (
        /^\/(?!\/)/.test(val) ||
        /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val) ||
        val.startsWith('https://')
      );
    },
    'Image URL must be a local path, HTTPS URL, or base64 PNG/JPEG/WEBP/GIF data URL.',
  );

export const brandingSchema = z.object({
  hospitalName: z.string().min(2).max(160),
  tagline: z.string().max(200).default(''),
  address: z.string().max(300).default(''),
  phone: z.string().max(80).default(''),
  emergencyPhone: z.string().max(80).default(''),
  email: z.string().max(160).default(''),
  website: z.string().max(160).default(''),
  licenseNumber: z.string().max(80).default(''),
  authorizationNumber: z.string().max(80).default(''),
  regionalDelegation: z.string().max(120).optional().default(''),
  healthDistrict: z.string().max(120).optional().default(''),
  healthArea: z.string().max(120).optional().default(''),
  facilityCategory: z.string().max(64).optional().default(''),
  facilityStatus: z.string().max(80).optional().default(''),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  logoDataUrl: safeImageUrl,
  watermarkDataUrl: safeImageUrl.default(''),
  watermarkEnabled: z.boolean(),
  watermarkOpacity: z.number().int().min(1).max(25),
  signatureDataUrl: safeImageUrl.default(''),
  signatureName: z.string().max(160).default(''),
  signatureTitle: z.string().max(160).default(''),
  stampDataUrl: safeImageUrl.default(''),
  certificateLogoDataUrl: safeImageUrl.optional().default(''),
  defaultCertificateBorderId: z.string().max(64).optional().default(''),
  certificateSealConfig: z
    .object({
      presetId: z.enum([
        'caduceus-gold-ribbon',
        'asclepius-double-ring',
        'royal-laurel-shield',
        'star-of-life-accreditation',
        'ministry-guilloche-rosette',
        'university-teaching-charter',
        'vital-olive-wreath',
        'surgical-board-octagon',
        'classic-oval-registry',
        'modern-clinical-cross',
      ]),
      topArcText: z.string().max(80).default(''),
      bottomArcText: z.string().max(80).default(''),
      centerMotto: z.string().max(60).default(''),
      licenseLine: z.string().max(60).default(''),
      establishedYear: z.string().max(32).default(''),
      inkColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#0F2942'),
      accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#B08A3C'),
      showStars: z.boolean().default(true),
    })
    .nullable()
    .optional()
    .default(null),
  headerLayout: z.enum(['CLASSIC', 'CENTERED', 'MINIMAL']),
  defaultPaperSize: z.enum(['A4', 'A5', 'LONG_3X', 'LONG_4X']),
  footerDisclaimer: z.string().max(400).default(''),
});

export const accountUpdateSchema = z.object({
  displayName: z.string().min(2).max(160),
  role: z.string().min(2).max(64).default('CLINICIAN'),
  departmentCode: z.string().max(32).nullable().optional(),
  jobTitle: z.string().max(160).default(''),
  facility: z.string().max(200).default(''),
  education: z.string().max(240).default(''),
  licenseNumber: z.string().max(80).default(''),
  licensingBody: z.string().max(160).default(''),
  phone: z.string().max(80).default(''),
  signatureDataUrl: safeImageUrl.default(''),
});

export const aiSuggestSchema = z.object({
  templateCode: z.string().min(2).max(64),
  formData: z.record(z.string(), z.unknown()).default({}),
  clinicalContext: z.string().max(3000).default(''),
});

export const patientSchema = z.object({
  mrn: z.string().min(2).max(64),
  fullName: z.string().min(2).max(160),
  dateOfBirth: z.string().max(32).optional().default(''),
  sex: z.string().max(24).optional().default(''),
  phone: z.string().max(48).optional().default(''),
  address: z.string().max(240).optional().default(''),
  bloodGroup: z.string().max(16).optional().default(''),
  allergies: z.string().max(300).optional().default(''),
  wardUnit: z.string().max(100).optional().default('General Ward'),
  bedLabel: z.string().max(40).optional().default(''),
  maritalStatus: z.string().max(40).optional().default(''),
  occupation: z.string().max(120).optional().default(''),
  emergencyContact: z.string().max(120).optional().default(''),
  motherInitial: z.string().max(4).optional().default(''),
  indigenceStatus: z.string().max(80).optional().default(''),
  notes: z.string().max(600).optional().default(''),
  opesHealthId: z.string().max(80).optional(),
  healthIdConsent: z.boolean().optional(),
});
