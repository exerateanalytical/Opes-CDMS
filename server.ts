import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import QRCode from 'qrcode';
import {z} from 'zod';
import {pool} from './src/db/index.ts';
import {requireAuth, type AuthRequest} from './src/middleware/auth.ts';
import {attachCollaborationServer, broadcastToDocument} from './src/server/collab.ts';
import {suggestFormFieldValues} from './src/server/gemini.ts';
import {
  buildCanonicalExport,
  buildErpCsvExport,
  buildFhirBundle,
  buildFlatCsv,
  buildHl7v2Message,
} from './src/server/interoperability.ts';
import {buildOpenApiSpec, SPRING_BOOT_MODULES, SPRING_BOOT_SNIPPET} from './src/server/openapi.ts';
import {createAdminPlatformRouter} from './src/server/admin-platform-routes.ts';
import {createClinicalOpsRouter, extractRequestedTenantId} from './src/server/clinical-ops-routes.ts';
import {resolveCampusFilter} from './src/server/clinical-ops-service.ts';
import {createDoctorHealthRouter} from './src/server/doctor-health-routes.ts';
import {queueFhirPushForDocument} from './src/server/health-network-service.ts';
import {createEnterpriseSuiteRouter} from './src/server/enterprise-suite-routes.ts';
import {createSeoAndPublicRouter, injectRouteSeoHtml} from './src/server/seo-routes.ts';
import {
  addComment,
  bulkImportPatients,
  cosignDocument,
  createClinicalMacro,
  createCustomTemplate,
  createDocumentFromTemplate,
  deleteClinicalMacro,
  deleteDraftDocument,
  deletePatientRecord,
  finalizeDocument,
  getAnalyticsSummary,
  getCatalogSummary,
  getClinicalMacroById,
  getCommentById,
  getDocumentById,
  getDocumentByUid,
  getHospitalBranding,
  getTemplateByCode,
  incrementTemplateDownloadCount,
  getTemplateById,
  getUserWorkSummary,
  importExternalDocument,
  issueAddendumDocument,
  listClinicalMacros,
  listComments,
  listDepartmentsWithCounts,
  listDocuments,
  listDocumentVersions,
  listFavoriteTemplateCodes,
  listNotificationsForUser,
  listPatients,
  listRecentAudit,
  listReviewQueue,
  listStaffUsers,
  listTemplates,
  logAuditEvent,
  recordDownloadEvent,
  recordPrintEvent,
  restoreDocumentVersion,
  submitDocumentForReview,
  toggleCommentResolved,
  toggleFavoriteTemplate,
  unifiedSearch,
  updateClinicalMacro,
  updateCustomTemplate,
  updateDocumentContent,
  getRegistersSummary,
  syncRegisterRowsToPatients,
  updateHospitalBranding,
  updateStaffUserRole,
  updateUserProfile,
  upsertPatientRecord,
  upsertUser,
  verifyByCode,
  voidDocumentRecord,
} from './src/server/repository.ts';
import {
  canAccessSensitiveDept,
  canCloneTemplate,
  canConfigureOpsRules,
  canCosignDocument,
  canDeleteDraft,
  canEditBranding,
  canEditTemplate,
  canFinalizeDocument,
  canIssueAddendum,
  canIssueStaffCredentials,
  canManageRoles,
  canPublishTemplate,
  canRetireTemplate,
  canVoidDocument,
  ROLE_OPTIONS,
} from './src/shared/permissions.ts';
import {
  authenticateDemoLogin,
  authenticateStaffLogin,
  authenticateStaffPinSwitch,
  provisionStaffCredential,
  setOwnWardPin,
} from './src/server/staff-repository.ts';
import {ensureSeeded} from './src/server/seed.ts';
import {
  convertPurchaseOrder,
  createContract,
  createDocumentShareLink,
  createVendor,
  decideApprovalStep,
  deleteContract,
  deleteVendor,
  executeApprovedDocument,
  getApprovalSteps,
  getOpsHubSummary,
  getOpsSettings,
  initiateApprovalChain,
  listContracts,
  listDocumentShareLinks,
  listStaffMentions,
  listVendors,
  resolvePublicShareLink,
  revokeDocumentShareLink,
  signPublicShareLink,
  updateContract,
  updateOpsSettings,
  updateVendor,
} from './src/server/ops-repository.ts';
import {
  acknowledgePolicy,
  addBinderItem,
  archiveRecord,
  checkInRecord,
  checkOutRecord,
  createBinder,
  createPolicy,
  deepDmsSearch,
  deleteBinder,
  deleteVaultFile,
  generateRoiRedaction,
  getBinderById,
  getVaultFileWithBinary,
  listBinderItems,
  listBinders,
  listPolicies,
  listRetentionLedger,
  listRoiReleases,
  listVaultFiles,
  removeBinderItem,
  runOcrOnExistingVaultFile,
  setLegalHold,
  updateVaultFileMeta,
  uploadVaultFile,
} from './src/server/dms-repository.ts';
import {sealUnchainedAuditEvents, verifyAuditHashChain} from './src/server/audit-chain.ts';
import {
  applyPdfStudioEditsToVaultFile,
  approveDispositionStep,
  burnInVaultRedactionsAndIssueRoi,
  cancelDispositionRequest,
  checkResourceAclAccess,
  completeRoutingTask,
  createCaptureBatchFromUpload,
  bulkUpdateVaultFiles,
  createDeficiencyRule,
  createDispositionRequest,
  createDocumentLink,
  createManualChartDeficiency,
  createRoutingRule,
  createSavedMetadataView,
  deleteDocumentLink,
  deleteSavedMetadataView,
  evaluateRoutingSlaAndRules,
  executeSavedMetadataView,
  exportAuditCompliancePack,
  getCaptureItemBinary,
  getEnterpriseDmsGovernanceSummary,
  getObjectStorageDiagnostics,
  getPatientChartDossier,
  getVaultVersionBinary,
  grantResourceAcl,
  indexCaptureQueueItemToVault,
  ingestFromWatchedFolder,
  inspectVaultFilePages,
  listCaptureBatches,
  listChartDeficiencies,
  listDeficiencyRules,
  listDispositionRequests,
  listDocumentLinks,
  listPkiCertificatesHistory,
  listResourceAcls,
  listRoutingRules,
  listRoutingTasks,
  listSavedMetadataViews,
  listVaultFileVersions,
  mergeVaultFilesIntoNewPdf,
  migrateLegacyBase64VaultFilesToObjectStorage,
  rankedFullTextDmsSearch,
  rejectCaptureQueueItem,
  restoreVaultFileVersion,
  revokeResourceAcl,
  rotateHospitalPkiCaWithAudit,
  scanChartDeficiencies,
  scanEligibleForDisposition,
  signDocumentRecordWithPki,
  signVaultFileWithPki,
  splitVaultFileToNewVaultItem,
  toggleDeficiencyRule,
  toggleRoutingRule,
  updateChartDeficiencyStatus,
  uploadNewVaultFileVersion,
  verifyCertificateOfDestruction,
} from './src/server/enterprise-dms-repository.ts';
import {getStoredObjectBuffer} from './src/server/object-storage.ts';
import {getPublicPkiCertificateInfo, verifySignedPdfBuffer} from './src/server/pki-signer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({limit: '15mb'}));

// Defensive HTTP security headers (iframe-compatible; omits X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Lightweight in-memory rate limiter for public verification/QR and AI endpoints
function createRateLimiter(maxRequests: number, windowMs: number) {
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

const publicVerifyLimiter = createRateLimiter(60, 60_000);
const aiSuggestLimiter = createRateLimiter(30, 60_000);
const staffAuthLimiter = createRateLimiter(25, 60_000);

const dmsSchedulerStatus: {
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

async function requireResourceAcl(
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

async function filterListByAcl<T extends {id: number}>(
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

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function sanitizeUserProfile<T extends {passwordHash?: unknown; pinHash?: unknown}>(u: T) {
  const {passwordHash, pinHash, ...safe} = u;
  return {
    ...safe,
    hasPin: Boolean(pinHash),
    hasPassword: Boolean(passwordHash),
  };
}

// Ensure seed data runs lazily on first API request (never blocking server bind)
async function withSeed(
  _req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  try {
    await ensureSeeded();
    next();
  } catch (error) {
    console.error('Database initialization failed:', error);
    res.status(503).json({error: 'Clinical database is initializing. Please retry in a moment.'});
  }
}

const createDocumentSchema = z.object({
  templateCode: z.string().min(2).max(64),
  patientName: z.string().max(160).default(''),
  patientMrn: z.string().max(64).default(''),
  patientDob: z.string().max(32).default(''),
  encounterNumber: z.string().max(64).default(''),
  formData: z.record(z.string(), z.unknown()).default({}),
});

const updateDocumentSchema = z.object({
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

const commentSchema = z.object({
  body: z.string().min(1).max(1500),
  fieldKey: z.string().max(100).nullable().optional(),
  sectionTitle: z.string().max(160).nullable().optional(),
  mentionedEmails: z.array(z.string().max(160)).max(20).optional(),
});

const safeImageUrl = z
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

const brandingSchema = z.object({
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
  headerLayout: z.enum(['CLASSIC', 'CENTERED', 'MINIMAL']),
  defaultPaperSize: z.enum(['A4', 'A5', 'LONG_3X', 'LONG_4X']),
  footerDisclaimer: z.string().max(400).default(''),
});

const accountUpdateSchema = z.object({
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

const aiSuggestSchema = z.object({
  templateCode: z.string().min(2).max(64),
  formData: z.record(z.string(), z.unknown()).default({}),
  clinicalContext: z.string().max(3000).default(''),
});

// Public Health & Readiness Endpoints
async function handleHealthCheck(_req: express.Request, res: express.Response) {
  try {
    await pool.query('SELECT 1');
    res.json({
      status: 'ok',
      service: 'opes-health-document-engine',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Health check database failure:', error);
    res.status(503).json({
      status: 'degraded',
      service: 'opes-health-document-engine',
      database: 'unavailable',
    });
  }
}

app.get('/api/v1/health', handleHealthCheck);
app.get('/api/health', handleHealthCheck);
app.get('/healthz', handleHealthCheck);

// OpenAPI 3.1 Contract & Spring Boot Reference
app.get('/api/v1/openapi.json', (req, res) => {
  const host = req.get('host');
  const proto = req.protocol;
  res.json(buildOpenApiSpec(host ? `${proto}://${host}` : '/'));
});

app.get('/api/v1/architecture', (_req, res) => {
  res.json({
    pattern: 'API-First Modular Monolith (Domain-Driven Design)',
    activeRuntime: 'Node.js / Express + Cloud SQL PostgreSQL + Drizzle ORM + WebSockets',
    springBootModules: SPRING_BOOT_MODULES,
    springBootControllerExample: SPRING_BOOT_SNIPPET,
  });
});

// QR Code SVG Renderer
app.get('/api/v1/qr', publicVerifyLimiter, async (req, res) => {
  const data = String(req.query['data'] ?? '').trim();
  if (!data || data.length > 512) {
    res.status(400).json({error: 'Query parameter "data" is required (max 512 chars).'});
    return;
  }
  try {
    const svg = await QRCode.toString(data, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {dark: '#0F2942', light: '#FFFFFF'},
    });
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(svg);
  } catch (error) {
    console.error('QR generation error:', error);
    res.status(500).json({error: 'Unable to generate QR code.'});
  }
});

// Staff Email/ID + Password Sign-In & Fast Ward PIN Switch
app.post('/api/v1/auth/staff-login', staffAuthLimiter, withSeed, async (req, res) => {
  const parsed = z
    .object({
      identifier: z.string().trim().min(2).max(160),
      password: z.string().min(4).max(128),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Enter your Staff ID or Email and password.'});
    return;
  }
  try {
    const auth = await authenticateStaffLogin(parsed.data);
    if (!auth) {
      res.status(401).json({error: 'Invalid Staff ID / Email or password, or account disabled.'});
      return;
    }
    res.json(auth);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to sign in.'});
  }
});

app.post('/api/v1/auth/staff-pin-login', staffAuthLimiter, withSeed, async (req, res) => {
  const parsed = z
    .object({
      identifier: z.string().trim().min(2).max(160),
      pin: z.string().trim().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits.'),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Enter your Username / Staff ID and a 4–6 digit PIN.'});
    return;
  }
  try {
    const auth = await authenticateStaffPinSwitch({
      identifier: parsed.data.identifier,
      pin: parsed.data.pin,
      auditAction: 'STAFF_PIN_SIGNIN',
    });
    if (!auth) {
      res.status(401).json({error: 'Invalid Username / Staff ID or PIN, or account disabled.'});
      return;
    }
    res.json(auth);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to sign in with PIN.'});
  }
});

app.post('/api/v1/auth/demo-login', staffAuthLimiter, withSeed, async (req, res) => {
  const parsed = z
    .object({
      role: z.enum(['ADMIN', 'PHYSICIAN', 'NURSE', 'EXECUTIVE']),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Select a valid demo role.'});
    return;
  }
  try {
    const auth = await authenticateDemoLogin(parsed.data.role);
    if (!auth) {
      res.status(403).json({error: 'Demo sign-in is disabled or unavailable.'});
      return;
    }
    res.json(auth);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to start demo session.'});
  }
});

app.post('/api/v1/auth/pin-switch', staffAuthLimiter, withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      identifier: z.string().trim().min(2).max(160),
      pin: z.string().trim().regex(/^\d{4,6}$/, 'Ward PIN must be 4 to 6 digits.'),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Enter Staff ID or Email and a 4–6 digit ward PIN.'});
    return;
  }
  try {
    const auth = await authenticateStaffPinSwitch({
      identifier: parsed.data.identifier,
      pin: parsed.data.pin,
      previousActorEmail: req.user?.email,
    });
    if (!auth) {
      res.status(401).json({error: 'Invalid Staff ID / Email or Ward PIN.'});
      return;
    }
    res.json(auth);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to switch ward user.'});
  }
});

app.post('/api/v1/auth/pin', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      pin: z.string().trim().regex(/^\d{4,6}$/, 'Ward PIN must be 4 to 6 digits.'),
      staffId: z.string().trim().max(40).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Ward PIN must be 4 to 6 digits.'});
    return;
  }
  try {
    await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const profile = await setOwnWardPin({
      uid: req.user!.uid,
      email: req.user!.email ?? '',
      pin: parsed.data.pin,
      staffId: parsed.data.staffId,
    });
    if (!profile) {
      res.status(404).json({error: 'Staff profile not found.'});
      return;
    }
    res.json({profile});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to save Ward PIN.'});
  }
});

// Authenticated User Profile Sync
app.get('/api/v1/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? undefined,
    );
    res.json({user: sanitizeUserProfile(user)});
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load profile';
    res.status(500).json({error: message});
  }
});

// Clinician Account, Credentials & Work History
app.get('/api/v1/account', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? undefined,
    );
    const work = await getUserWorkSummary(user);
    res.json({...work, profile: sanitizeUserProfile(work.profile)});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load account work history'});
  }
});

app.put('/api/v1/account', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = accountUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid profile details', issues: parsed.error.issues});
    return;
  }
  try {
    const existing = await upsertUser(req.user!.uid, req.user!.email ?? '', parsed.data.displayName);
    // Strict RBAC: only ADMIN can change roles
    const safeRole = canManageRoles(existing.role) ? parsed.data.role : existing.role;
    const updated = await updateUserProfile(req.user!.uid, {
      ...parsed.data,
      role: safeRole,
    });
    if (!updated) {
      res.status(404).json({error: 'User account not found'});
      return;
    }
    res.json({profile: sanitizeUserProfile(updated)});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to update profile'});
  }
});

// Admin Staff Role Management (ADMIN only)
app.get('/api/v1/admin/users', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!canManageRoles(actor.role)) {
      res.status(403).json({error: 'Administrator role required to view staff directory.'});
      return;
    }
    const staff = await listStaffUsers();
    res.json({users: staff});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load staff list'});
  }
});

app.put('/api/v1/admin/users/:id/role', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const targetId = Number(req.params['id']);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    res.status(400).json({error: 'Invalid user ID'});
    return;
  }
  const roleSchema = z.object({role: z.enum(ROLE_OPTIONS)});
  const parsed = roleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid role value'});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!canManageRoles(actor.role)) {
      res.status(403).json({error: 'Administrator role required to modify staff roles.'});
      return;
    }
    const updated = await updateStaffUserRole({
      targetUserId: targetId,
      role: parsed.data.role,
      actorName: actor.displayName,
      actorEmail: actor.email,
    });
    if (!updated) {
      res.status(404).json({error: 'Staff member not found'});
      return;
    }
    res.json({user: updated});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to update staff role'});
  }
});

// Admin-Issued Staff Email/ID Credentials & Ward PIN Provisioning
app.post('/api/v1/staff/credentials', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    email: z.string().trim().email(),
    staffId: z.string().trim().min(2).max(40),
    displayName: z.string().trim().min(2).max(160),
    role: z.enum(ROLE_OPTIONS),
    departmentCode: z.string().max(32).nullable().optional(),
    jobTitle: z.string().max(160).optional(),
    password: z.string().min(6).max(128).optional().or(z.literal('')),
    pin: z.string().regex(/^\d{4,6}$/).optional().or(z.literal('')),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid staff credential payload', issues: parsed.error.issues});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!canIssueStaffCredentials(actor.role)) {
      res.status(403).json({error: 'Administrator role required to issue or reset staff credentials.'});
      return;
    }
    const user = await provisionStaffCredential({
      ...parsed.data,
      password: parsed.data.password || undefined,
      pin: parsed.data.pin || undefined,
      actorName: actor.displayName || actor.email,
      actorEmail: actor.email,
    });
    res.status(201).json({user});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to provision staff credentials'});
  }
});

// Co-Sign & Review Queue
app.get('/api/v1/queue', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const queue = await listReviewQueue({role: user.role, email: user.email});
    res.json(queue);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load review queue'});
  }
});

// Patient Registry (Auto-fill profiles)
const patientSchema = z.object({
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

app.get('/api/v1/patients', withSeed, requireAuth, async (req, res) => {
  try {
    const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
    const campus = await resolveCampusFilter(extractRequestedTenantId(req), 'patients');
    const rows = await listPatients(q, {
      tenantId: campus.tenantId,
      includeNullTenant: campus.includeNullTenant,
    });
    res.json({patients: rows, campusMode: campus.mode});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load patients'});
  }
});

// Unified Chronological Patient Chart Dossier (Clinical Documents + Vault Scans + Deficiencies + Binders)
app.get('/api/v1/patients/:mrn/dossier', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const mrn = String(req.params['mrn'] ?? '').trim();
  if (!mrn) {
    res.status(400).json({error: 'Patient MRN is required'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const dossier = await getPatientChartDossier(mrn, {email: user.email, role: user.role});
    res.setHeader('Cache-Control', 'no-store');
    res.json({dossier});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to build patient chart dossier'});
  }
});

// Aggregated MINSANTE Daily & Monthly Register Summary (MAR / RMA + Col 2 Monthly Order)
app.get('/api/v1/registers/summary', withSeed, requireAuth, async (req, res) => {
  try {
    const month = typeof req.query['month'] === 'string' ? req.query['month'] : undefined;
    const date = typeof req.query['date'] === 'string' ? req.query['date'] : undefined;
    const summary = await getRegistersSummary({month, date});
    res.json(summary);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to aggregate register summary'});
  }
});

// Automated Monthly MINSANTE & DHIS2 CSV / JSON Export
app.get('/api/v1/registers/dhis2-export', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const month =
      typeof req.query['month'] === 'string' && /^\d{4}-\d{2}$/.test(req.query['month'])
        ? req.query['month']
        : new Date().toISOString().slice(0, 7);
    const format = String(req.query['format'] ?? 'csv').toLowerCase();

    const [summary, branding] = await Promise.all([
      getRegistersSummary({month}),
      getHospitalBranding(),
    ]);

    await logAuditEvent({
      action: 'DHIS2_MONTHLY_EXPORTED',
      actorName: actor.displayName || actor.email,
      actorEmail: actor.email,
      details: {month, format},
    });

    if (format === 'json') {
      res.json({
        period: month,
        facility: branding.hospitalName,
        healthDistrict: branding.healthDistrict,
        healthArea: branding.healthArea,
        registers: summary,
      });
      return;
    }

    const csvCell = (val: string | number | null | undefined): string => {
      const s = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const m = summary.monthly;
    const rows: Array<[string, string, string | number]> = [
      ['FACILITY_NAME', 'Hospital / Facility Name', branding.hospitalName],
      ['HEALTH_DISTRICT', 'MINSANTE Health District', branding.healthDistrict || 'N/A'],
      ['HEALTH_AREA', 'Health Area / Aire de Santé', branding.healthArea || 'N/A'],
      ['REPORTING_PERIOD', 'Reporting Month (YYYY-MM)', summary.targetMonth],
      ['RMA_CONS_TOTAL', 'Outpatient Consultations (Monthly Total)', m.totalConsultations],
      ['RMA_ADM_TOTAL', 'Hospital Admissions (Monthly Total)', m.totalAdmissions],
      ['RMA_NEW_CASES', 'New Cases (Cas = 1)', m.newCases],
      ['RMA_OLD_CASES', 'Follow-up / Old Cases (Cas = 2)', m.oldCases],
      ['RMA_SEX_MALE', 'Male Patients', m.maleCount],
      ['RMA_SEX_FEMALE', 'Female Patients', m.femaleCount],
      ['RMA_AGE_UNDER_5', 'Age < 5 Years (0 - 59 Months)', m.ageUnder5],
      ['RMA_AGE_5_14Y', 'Age 5 - 14 Years', m.age5To14],
      ['RMA_AGE_15_PLUS', 'Age 15+ Years', m.age15Plus],
      ['RMA_PREGNANT', 'Pregnant Women Recorded', m.pregnantCount],
      ['RMA_OUT_CURED', 'Discharged / Cured (Guéri)', m.curedCount],
      ['RMA_OUT_REFERRED', 'Referred Out (Référé)', m.referredCount],
      ['RMA_OUT_COUNTER_REF', 'Counter-Referred (Contre-référé)', m.counterReferredCount],
      ['RMA_OUT_DAMA', 'Against Medical Advice (Contre avis)', m.damaCount],
      ['RMA_OUT_RUNAWAY', 'Absconded / Run Away (Évadé)', m.runAwayCount],
      ['RMA_OUT_DEATH', 'In-Hospital Deaths (Décès)', m.diedCount],
      ['RMA_AVG_LOS_DAYS', 'Average Length of Stay (Days)', m.avgStayDays ?? 0],
    ];
    for (let idx = 0; idx < m.topDiagnoses.length; idx += 1) {
      const d = m.topDiagnoses[idx]!;
      rows.push([`RMA_TOP_DX_${idx + 1}`, `Top Diagnosis #${idx + 1}: ${d.diagnosis}`, d.count]);
    }

    const csvLines = [
      ['DataElementCode', 'DataElementName', 'Period', 'Facility', 'Value'].map(csvCell).join(','),
      ...rows.map(([code, label, val]) =>
        [code, label, summary.targetMonth, branding.hospitalName, val].map(csvCell).join(','),
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="minsante-dhis2-${summary.targetMonth}.csv"`);
    res.send(`\uFEFF${csvLines.join('\r\n')}`);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to generate DHIS2 export'});
  }
});

app.post('/api/v1/patients', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = patientSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid patient details', issues: parsed.error.issues});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const patient = await upsertPatientRecord({
      ...parsed.data,
      tenantId: extractRequestedTenantId(req),
      actorEmail: actor.email,
    });
    res.status(201).json({patient});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to save patient profile'});
  }
});


app.delete('/api/v1/patients/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid patient ID'});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!canVoidDocument(actor.role)) {
      res.status(403).json({error: 'Only Admin or Attending Physicians can remove patient profiles.'});
      return;
    }
    const deleted = await deletePatientRecord(id);
    if (!deleted) {
      res.status(404).json({error: 'Patient not found'});
      return;
    }
    res.json({deleted: true, id});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to delete patient profile'});
  }
});


// Unified Live AJAX Search across templates, saved records, departments, and admin forms
app.get('/api/v1/search', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const q = typeof req.query['q'] === 'string' ? req.query['q'] : '';
    const scope = typeof req.query['scope'] === 'string' ? req.query['scope'] : 'ALL';
    const limit = req.query['limit'] ? Number(req.query['limit']) : 14;
    const results = await unifiedSearch({
      q,
      scope,
      limit: Number.isFinite(limit) ? limit : 14,
      viewer: {role: user.role, email: user.email},
    });
    const viewer = {email: user.email, role: user.role};
    const filteredRecords = [];
    for (const r of results.records ?? []) {
      const acl = await checkResourceAclAccess({resourceType: 'DOCUMENT', resourceId: r.id, viewer});
      if (acl.allowed) filteredRecords.push(r);
    }
    const filteredVault = [];
    for (const f of results.vaultFiles ?? []) {
      const acl = await checkResourceAclAccess({resourceType: 'VAULT_FILE', resourceId: f.id, viewer});
      if (acl.allowed) filteredVault.push(f);
    }
    res.json({
      ...results,
      records: filteredRecords,
      vaultFiles: filteredVault,
      counts: {
        ...results.counts,
        records: filteredRecords.length,
        vault: filteredVault.length,
        total:
          (results.counts?.templates ?? 0) +
          (results.counts?.patients ?? 0) +
          (results.counts?.departments ?? 0) +
          filteredRecords.length +
          filteredVault.length,
      },
    });
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Search failed'});
  }
});

// AI Form Field Suggestions (Server-side Gemini Interactions API)
app.post('/api/v1/ai/suggest-fields', withSeed, requireAuth, aiSuggestLimiter, async (req: AuthRequest, res) => {
  const parsed = aiSuggestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid suggestion request', issues: parsed.error.issues});
    return;
  }
  try {
    const template = await getTemplateByCode(parsed.data.templateCode);
    if (!template) {
      res.status(404).json({error: 'Template not found'});
      return;
    }
    const suggestions = await suggestFormFieldValues({
      template: template as unknown as Parameters<typeof suggestFormFieldValues>[0]['template'],
      formData: parsed.data.formData,
      clinicalContext: parsed.data.clinicalContext,
    });
    res.json({suggestions});
  } catch (error) {
    console.error('AI suggestion error:', error);
    const message = error instanceof Error ? error.message : 'Unable to generate field suggestions';
    res.status(502).json({error: message});
  }
});

// Hospital Letterhead & Branding
app.get('/api/v1/branding', withSeed, async (_req, res) => {
  try {
    const branding = await getHospitalBranding();
    res.json({branding});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load hospital branding'});
  }
});

app.put('/api/v1/branding', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = brandingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid branding configuration', issues: parsed.error.issues});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!canEditBranding(actor.role)) {
      res.status(403).json({
        error: 'Only Hospital Administrators can modify institutional branding and letterhead.',
      });
      return;
    }
    const branding = await updateHospitalBranding(parsed.data);
    res.json({branding});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to update hospital branding'});
  }
});

app.get('/api/v1/catalog/summary', withSeed, async (_req, res) => {
  try {
    const summary = await getCatalogSummary();
    res.json(summary);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load catalog summary'});
  }
});

// Department & Template Catalog
app.get('/api/v1/departments', withSeed, async (_req, res) => {
  try {
    const rows = await listDepartmentsWithCounts();
    res.json({departments: rows});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load departments'});
  }
});

app.get('/api/v1/templates', withSeed, requireAuth, async (req, res) => {
  try {
    const pageRaw = req.query['page'] ? Number(req.query['page']) : undefined;
    const limitRaw = req.query['limit'] ? Number(req.query['limit']) : undefined;
    const codesRaw = req.query['codes'] ? String(req.query['codes']).trim() : '';
    const deptsRaw = req.query['departments'] ? String(req.query['departments']).trim() : '';
    const result = await listTemplates({
      department: req.query['department'] ? String(req.query['department']) : undefined,
      departments: deptsRaw
        ? deptsRaw
            .split(',')
            .map((d) => d.trim().toUpperCase())
            .filter(Boolean)
        : undefined,
      type: req.query['type'] ? String(req.query['type']) : undefined,
      category: req.query['category'] ? String(req.query['category']) : undefined,
      status: req.query['status'] ? String(req.query['status']) : undefined,
      onlyCustom: req.query['onlyCustom'] === 'true' || req.query['onlyCustom'] === '1',
      codes: codesRaw
        ? codesRaw
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean)
        : undefined,
      q: req.query['q'] ? String(req.query['q']) : undefined,
      page: pageRaw && Number.isFinite(pageRaw) ? pageRaw : undefined,
      limit: limitRaw && Number.isFinite(limitRaw) ? limitRaw : undefined,
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load templates'});
  }
});

const templateFieldSchema = z.object({
  key: z.string().min(1).max(80),
  label: z.string().min(1).max(200),
  type: z.enum([
    'text',
    'textarea',
    'date',
    'time',
    'number',
    'select',
    'radio',
    'checkbox',
    'vitals_grid',
    'medication_table',
    'lab_grid',
    'items_table',
    'admission_register_table',
    'consultation_register_table',
    'checklist_row',
    'signature',
  ]),
  placeholder: z.string().optional(),
  options: z.array(z.string()).optional(),
  required: z.boolean().optional(),
  unit: z.string().optional(),
  span: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
  rows: z.number().int().min(1).max(20).optional(),
  defaultValue: z.union([z.string(), z.boolean()]).optional(),
  helperText: z.string().optional(),
  tableHeaders: z.array(z.string()).optional(),
});

const templateSectionSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  description: z.string().optional(),
  columns: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  fields: z.array(templateFieldSchema),
});

const customTemplateCreateSchema = z.object({
  code: z.string().max(40).optional(),
  title: z.string().min(2).max(200),
  departmentCode: z.string().min(2).max(16),
  documentType: z.string().min(2).max(32),
  category: z.string().max(80).default('Custom'),
  pageSize: z.enum(['A4', 'A5', 'Letter', 'LONG_3X', 'LONG_4X']).optional(),
  orientation: z.enum(['PORTRAIT', 'LANDSCAPE']).optional(),
  description: z.string().max(1000).default('Custom hospital template.'),
  retentionYears: z.number().int().min(1).max(50).optional(),
  requiresCosign: z.boolean().optional(),
  publishNow: z.boolean().optional(),
  clonedFromCode: z.string().max(40).nullable().optional(),
  schemaJson: z.object({
    sections: z.array(templateSectionSchema).min(1),
    footerNote: z.string().optional(),
    hospitalBanner: z.string().optional(),
  }),
});

const customTemplateUpdateSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  departmentCode: z.string().min(2).max(16).optional(),
  documentType: z.string().min(2).max(32).optional(),
  category: z.string().max(80).optional(),
  currentVersion: z.string().max(20).optional(),
  pageSize: z.enum(['A4', 'A5', 'Letter', 'LONG_3X', 'LONG_4X']).optional(),
  orientation: z.enum(['PORTRAIT', 'LANDSCAPE']).optional(),
  description: z.string().max(1000).optional(),
  retentionYears: z.number().int().min(1).max(50).optional(),
  requiresCosign: z.boolean().optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'RETIRED']).optional(),
  schemaJson: z
    .object({
      sections: z.array(templateSectionSchema).min(1),
      footerNote: z.string().optional(),
      hospitalBanner: z.string().optional(),
    })
    .optional(),
});

app.post('/api/v1/templates', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name);
    if (!canCloneTemplate(actor.role)) {
      res.status(403).json({error: 'You do not have permission to create templates.'});
      return;
    }
    const parsed = customTemplateCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid template definition', details: parsed.error.flatten()});
      return;
    }
    // Only Admins may create directly as ACTIVE (published). Staff clones start as DRAFT.
    const wantPublish = Boolean(parsed.data.publishNow);
    const status: 'DRAFT' | 'ACTIVE' =
      wantPublish && canPublishTemplate(actor.role) ? 'ACTIVE' : 'DRAFT';

    const created = await createCustomTemplate({
      code: parsed.data.code,
      title: parsed.data.title,
      departmentCode: parsed.data.departmentCode,
      documentType: parsed.data.documentType,
      category: parsed.data.category,
      pageSize: parsed.data.pageSize,
      orientation: parsed.data.orientation,
      description: parsed.data.description,
      retentionYears: parsed.data.retentionYears,
      requiresCosign: parsed.data.requiresCosign,
      status,
      clonedFromCode: parsed.data.clonedFromCode,
      createdByEmail: actor.email,
      schemaJson: parsed.data.schemaJson,
    });

    await logAuditEvent({
      templateCode: created.code,
      action: parsed.data.clonedFromCode ? 'TEMPLATE_CLONED' : 'TEMPLATE_CREATED',
      actorName: actor.displayName || actor.email,
      actorEmail: actor.email,
      details: {
        title: created.title,
        status: created.status,
        clonedFromCode: created.clonedFromCode ?? null,
        departmentCode: created.departmentCode,
      },
    });

    res.status(201).json({template: created});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to create template'});
  }
});

app.put('/api/v1/templates/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({error: 'Invalid template ID'});
      return;
    }
    const existing = await getTemplateById(id);
    if (!existing) {
      res.status(404).json({error: 'Template not found'});
      return;
    }
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name);
    const isAuthor = existing.createdByEmail.toLowerCase() === actor.email.toLowerCase();
    if (
      !canEditTemplate(actor.role, {
        isCustom: existing.isCustom,
        status: existing.status,
        isAuthor,
      })
    ) {
      res.status(403).json({
        error: 'Only hospital administrators can edit published or master templates. Clone this template to edit a draft copy.',
      });
      return;
    }

    const parsed = customTemplateUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid template update', details: parsed.error.flatten()});
      return;
    }

    if (parsed.data.status === 'ACTIVE' && !canPublishTemplate(actor.role)) {
      res.status(403).json({error: 'Only administrators can publish templates.'});
      return;
    }
    if (parsed.data.status === 'RETIRED' && !canRetireTemplate(actor.role)) {
      res.status(403).json({error: 'Only administrators can retire templates.'});
      return;
    }

    const updated = await updateCustomTemplate({
      id,
      ...parsed.data,
    });

    await logAuditEvent({
      templateCode: existing.code,
      action:
        parsed.data.status && parsed.data.status !== existing.status
          ? `TEMPLATE_${parsed.data.status}`
          : 'TEMPLATE_UPDATED',
      actorName: actor.displayName || actor.email,
      actorEmail: actor.email,
      details: {
        title: updated?.title ?? existing.title,
        previousStatus: existing.status,
        newStatus: updated?.status ?? existing.status,
      },
    });

    res.json({template: updated});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to update template'});
  }
});

app.get('/api/v1/favorites', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const codes = await listFavoriteTemplateCodes(req.user!.email ?? '');
    res.json({codes});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load favorites'});
  }
});

app.post('/api/v1/favorites/toggle', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({templateCode: z.string().min(2).max(40)}).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid template code'});
      return;
    }
    const result = await toggleFavoriteTemplate(req.user!.email ?? '', parsed.data.templateCode);
    res.json(result);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to update favorite'});
  }
});

app.get('/api/v1/analytics', withSeed, requireAuth, async (req, res) => {
  try {
    const daysRaw = req.query['days'] ? Number(req.query['days']) : 30;
    const summary = await getAnalyticsSummary(Number.isFinite(daysRaw) ? daysRaw : 30);
    res.json(summary);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load analytics'});
  }
});

app.get('/api/v1/templates/:code', withSeed, requireAuth, async (req, res) => {
  try {
    const rawCode = decodeURIComponent(req.params['code'] ?? '').trim().toUpperCase();
    const template = await getTemplateByCode(rawCode);
    if (!template) {
      res.status(404).json({error: 'Template not found'});
      return;
    }
    res.json({template});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load template'});
  }
});

app.post('/api/v1/templates/:code/download', withSeed, requireAuth, async (req, res) => {
  try {
    const rawCode = decodeURIComponent(req.params['code'] ?? '').trim().toUpperCase();
    if (!rawCode || rawCode.length > 64 || !/^[A-Z0-9_-]+$/.test(rawCode)) {
      res.status(400).json({error: 'Invalid template code'});
      return;
    }
    const downloadCount = await incrementTemplateDownloadCount(rawCode);
    if (downloadCount === null) {
      res.status(404).json({error: 'Template not found'});
      return;
    }
    res.json({code: rawCode, downloadCount});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to record template download'});
  }
});

async function isAllowedSensitiveDoc(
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

// Document Instances
app.get('/api/v1/documents', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const campus = await resolveCampusFilter(extractRequestedTenantId(req), 'documents');
    const [user, settings, rows] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getOpsSettings(),
      listDocuments({
        department: req.query['department'] ? String(req.query['department']) : undefined,
        status: req.query['status'] ? String(req.query['status']) : undefined,
        q: req.query['q'] ? String(req.query['q']) : undefined,
        tenantId: campus.tenantId,
        includeNullTenant: campus.includeNullTenant,
      }),
    ]);
    const emailLower = user.email.toLowerCase();
    const deptFiltered = settings.restrictHrFinance
      ? rows.filter((d) =>
          canAccessSensitiveDept(
            user.role,
            d.departmentCode,
            Boolean(d.authorEmail && d.authorEmail.toLowerCase() === emailLower),
          ),
        )
      : rows;
    const viewer = {email: user.email, role: user.role};
    const visible = [];
    for (const d of deptFiltered) {
      const acl = await checkResourceAclAccess({resourceType: 'DOCUMENT', resourceId: d.id, viewer});
      if (acl.allowed) visible.push(d);
    }
    res.json({documents: visible});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load documents'});
  }
});

// External Software Document Ingestion / Import
app.post('/api/v1/documents/import', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const isEnvelope = raw['schema'] === 'opes.clinical.document/v1';

    const templateCode = isEnvelope
      ? String((raw['template'] as Record<string, unknown> | undefined)?.['code'] ?? '')
      : String(raw['templateCode'] ?? '');

    if (!templateCode || templateCode.length < 2) {
      res.status(400).json({
        error: 'Payload must include templateCode (or an opes.clinical.document/v1 envelope with template.code).',
      });
      return;
    }

    const patientBlock = (raw['patient'] as Record<string, unknown> | undefined) ?? {};
    const docBlock = (raw['document'] as Record<string, unknown> | undefined) ?? {};
    const formDataRaw =
      (raw['formData'] as Record<string, unknown> | undefined) ?? {};

    // Also allow importing directly from envelope fields[] array if formData omitted
    const mergedFormData: Record<string, unknown> = {...formDataRaw};
    if (Array.isArray(raw['fields'])) {
      for (const f of raw['fields'] as Array<{key?: unknown; value?: unknown}>) {
        if (f && typeof f.key === 'string' && !(f.key in mergedFormData) && f.value !== null && f.value !== undefined) {
          mergedFormData[f.key] = f.value;
        }
      }
    }

    const user = await upsertUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? undefined,
    );

    const created = await importExternalDocument({
      templateCode: templateCode.toUpperCase(),
      patientName: String(isEnvelope ? patientBlock['name'] ?? '' : raw['patientName'] ?? mergedFormData['patient_name'] ?? ''),
      patientMrn: String(isEnvelope ? patientBlock['mrn'] ?? '' : raw['patientMrn'] ?? mergedFormData['patient_mrn'] ?? ''),
      patientDob: String(isEnvelope ? patientBlock['dateOfBirth'] ?? '' : raw['patientDob'] ?? mergedFormData['patient_dob'] ?? ''),
      encounterNumber: String(isEnvelope ? docBlock['encounterNumber'] ?? '' : raw['encounterNumber'] ?? mergedFormData['encounter_no'] ?? ''),
      formData: mergedFormData,
      sourceSystem: String(raw['sourceSystem'] ?? (isEnvelope ? 'opes.clinical.document/v1' : 'external_api_json')),
      actorUserId: user.id,
      actorName: user.displayName,
      actorEmail: user.email,
    });

    if (!created) {
      res.status(404).json({error: `Master template "${templateCode}" not found.`});
      return;
    }

    res.status(201).json({document: created});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to import document'});
  }
});

app.get('/api/v1/documents/:id/export', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  const format = String(req.query['format'] ?? 'json').toLowerCase();
  try {
    const [user, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!doc) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, doc))) {
      res.status(403).json({
        error: 'Restricted HR/Finance record. Only the author, authorized HR/Finance managers, Executives, or Administrators can access this record.',
      });
      return;
    }
    const acl = await checkResourceAclAccess({
      resourceType: 'DOCUMENT',
      resourceId: doc.id,
      viewer: {email: user.email, role: user.role},
    });
    if (!acl.allowed) {
      res.status(403).json({error: acl.reason || 'Access denied by per-document ACL policy.'});
      return;
    }
    const [template, branding] = await Promise.all([
      getTemplateByCode(doc.templateCode),
      getHospitalBranding(),
    ]);
    if (!template) {
      res.status(404).json({error: 'Template schema not found'});
      return;
    }

    await logAuditEvent({
      documentId: doc.id,
      templateCode: doc.templateCode,
      action: 'EXPORTED',
      actorName: req.user?.name ?? 'Clinician Workstation',
      actorEmail: req.user?.email ?? '',
      details: {format: format.toUpperCase(), uid: doc.uid},
    });

    const typedDoc = doc as unknown as Parameters<typeof buildCanonicalExport>[0];
    const typedTpl = template as unknown as Parameters<typeof buildCanonicalExport>[1];
    const safeUid = doc.uid.replace(/[^A-Za-z0-9._-]/g, '_') || `DOC-${doc.id}`;

    if (format === 'fhir') {
      const bundle = buildFhirBundle(typedDoc, typedTpl, branding);
      res.setHeader('Content-Type', 'application/fhir+json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeUid}.fhir.json"`);
      res.send(JSON.stringify(bundle, null, 2));
      return;
    }

    if (format === 'hl7' || format === 'hl7v2') {
      const hl7 = buildHl7v2Message(typedDoc, typedTpl, branding);
      res.setHeader('Content-Type', 'application/hl7-v2; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeUid}.hl7"`);
      res.send(hl7);
      return;
    }

    if (format === 'erp_csv') {
      const csv = buildErpCsvExport(typedDoc, typedTpl);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeUid}.erp.csv"`);
      res.send(csv);
      return;
    }

    if (format === 'csv') {
      const csv = buildFlatCsv(typedDoc, typedTpl);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeUid}.csv"`);
      res.send(csv);
      return;
    }

    const payload = buildCanonicalExport(typedDoc, typedTpl, branding);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeUid}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Export failed'});
  }
});

app.get('/api/v1/documents/by-uid/:uid', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const rawUid = decodeURIComponent(req.params['uid'] ?? '').trim().toUpperCase();
  if (!rawUid || rawUid.length > 64) {
    res.status(400).json({error: 'Invalid document UID'});
    return;
  }
  try {
    const [user, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentByUid(rawUid),
    ]);
    if (!doc) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, doc))) {
      res.status(403).json({
        error: 'Restricted HR/Finance record. Only the author, authorized HR/Finance managers, Executives, or Administrators can view this record.',
      });
      return;
    }
    const [template, versions, comments] = await Promise.all([
      getTemplateByCode(doc.templateCode),
      listDocumentVersions(doc.id),
      listComments(doc.id),
    ]);
    res.json({document: doc, template, versions, comments});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load document'});
  }
});

app.get('/api/v1/documents/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  try {
    const [user, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!doc) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, doc))) {
      res.status(403).json({
        error: 'Restricted HR/Finance record. Only the author, authorized HR/Finance managers, Executives, or Administrators can view this record.',
      });
      return;
    }
    const aclCheck = await checkResourceAclAccess({
      resourceType: 'DOCUMENT',
      resourceId: doc.id,
      viewer: {email: user.email, role: user.role},
      requiredPermission: 'VIEW',
    });
    if (!aclCheck.allowed) {
      res.status(403).json({error: aclCheck.reason || 'Access denied by document ACL policy.'});
      return;
    }
    const [template, versions, comments] = await Promise.all([
      getTemplateByCode(doc.templateCode),
      listDocumentVersions(doc.id),
      listComments(doc.id),
    ]);
    res.json({document: doc, template, versions, comments});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load document'});
  }
});

app.post('/api/v1/documents', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = createDocumentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid document payload', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? undefined,
    );
    const created = await createDocumentFromTemplate({
      ...parsed.data,
      tenantId: extractRequestedTenantId(req),
      authorUserId: user.id,
      authorName: user.displayName,
      authorEmail: user.email,
    });
    if (!created) {
      res.status(404).json({error: 'Master template not found'});
      return;
    }
    const registerSync = await syncRegisterRowsToPatients({
      templateCode: created.templateCode,
      formData: (created.formData as Record<string, unknown>) ?? {},
      actorEmail: user.email,
    });
    res.status(201).json({document: created, registerSync});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to create document'});
  }
});

app.put('/api/v1/documents/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  const parsed = updateDocumentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid update payload', issues: parsed.error.issues});
    return;
  }
  try {
    const [user, existingDoc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!existingDoc) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, existingDoc))) {
      res.status(403).json({
        error: 'Restricted HR/Finance record. You do not have permission to modify this document.',
      });
      return;
    }
    const acl = await checkResourceAclAccess({
      resourceType: 'DOCUMENT',
      resourceId: existingDoc.id,
      viewer: {email: user.email, role: user.role},
      requiredPermission: 'EDIT',
    });
    if (!acl.allowed) {
      res.status(403).json({error: acl.reason || 'Edit access denied by per-document ACL policy.'});
      return;
    }
    if (
      existingDoc.checkedOutByEmail &&
      existingDoc.checkedOutByEmail.toLowerCase() !== user.email.toLowerCase()
    ) {
      res.status(423).json({
        error: `Document is formally checked out by ${existingDoc.checkedOutByName || existingDoc.checkedOutByEmail}. Check it in before saving edits.`,
      });
      return;
    }
    const updated = await updateDocumentContent({
      id,
      ...parsed.data,
      editorUserId: user.id,
      editorName: user.displayName,
      editorEmail: user.email,
    });
    if (!updated) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    const registerSync = await syncRegisterRowsToPatients({
      templateCode: updated.templateCode,
      formData: (updated.formData as Record<string, unknown>) ?? {},
      actorEmail: user.email,
    });
    broadcastToDocument(id, {
      type: 'doc:saved',
      versionNumber: updated.versionNumber,
      contentHash: updated.contentHash,
      status: updated.status,
      authorName: user.displayName,
      updatedAt: updated.updatedAt,
    });
    res.json({document: updated, registerSync});
  } catch (error) {
    if (error instanceof Error && error.message === 'LOCKED_DOCUMENT') {
      res.status(409).json({error: 'Document is finalized and locked. Create a new copy to amend.'});
      return;
    }
    if (error instanceof Error && error.message === 'CONFLICT_DOCUMENT') {
      const serverDoc = (error as Error & {serverDocument?: unknown}).serverDocument ?? null;
      res.status(409).json({
        error: 'CONFLICT',
        message: 'A newer version was saved on the server while you were offline.',
        serverDocument: serverDoc,
      });
      return;
    }
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to update document'});
  }
});

app.delete('/api/v1/documents/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  try {
    const user = await upsertUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? undefined,
    );
    const existing = await getDocumentById(id);
    if (!existing) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, existing))) {
      res.status(403).json({
        error: 'Restricted HR/Finance record. You do not have permission to delete this record.',
      });
      return;
    }
    if (!(await requireResourceAcl(res, user, 'DOCUMENT', id, 'EDIT'))) return;
    const isAuthor =
      Boolean(existing.authorEmail && existing.authorEmail.toLowerCase() === user.email.toLowerCase());
    if (!canDeleteDraft(user.role, isAuthor)) {
      res.status(403).json({
        error: 'Only the document author, an Attending Physician, or an Administrator can delete drafts.',
      });
      return;
    }
    if (existing.legalHold) {
      res.status(423).json({
        error: `Record is protected by active Legal Hold (${existing.legalHoldReason || 'Litigation preservation'}). Release Legal Hold first.`,
      });
      return;
    }
    const result = await deleteDraftDocument({
      id,
      actorName: user.displayName,
      actorEmail: user.email,
    });
    if (result.outcome === 'not_found') {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (result.outcome === 'locked') {
      res.status(409).json({
        error: 'Finalized or locked records cannot be deleted for compliance.',
      });
      return;
    }
    broadcastToDocument(id, {
      type: 'doc:deleted',
      documentId: id,
      uid: result.uid,
      deletedBy: user.displayName,
    });
    res.json({deleted: true, id, uid: result.uid});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to delete draft'});
  }
});

app.get('/api/v1/documents/:id/versions', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  try {
    const [user, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (doc && !(await isAllowedSensitiveDoc(user, doc))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    if (!(await requireResourceAcl(res, user, 'DOCUMENT', id, 'VIEW'))) return;
    const versions = await listDocumentVersions(id);
    res.json({versions});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load versions'});
  }
});

app.post('/api/v1/documents/:id/versions/:versionNumber/restore', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  const versionNumber = Number(req.params['versionNumber']);
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(versionNumber) || versionNumber <= 0) {
    res.status(400).json({error: 'Invalid document or version number'});
    return;
  }
  try {
    const [user, existing] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!existing) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, existing))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    if (!(await requireResourceAcl(res, user, 'DOCUMENT', id, 'EDIT'))) return;
    if (
      existing.checkedOutByEmail &&
      existing.checkedOutByEmail.toLowerCase() !== user.email.toLowerCase()
    ) {
      res.status(423).json({
        error: `Document is formally checked out by ${existing.checkedOutByName || existing.checkedOutByEmail}. Check it in before restoring a version.`,
      });
      return;
    }
    const updated = await restoreDocumentVersion({
      documentId: id,
      versionNumber,
      editorUserId: user.id,
      editorName: user.displayName,
      editorEmail: user.email,
    });
    if (!updated) {
      res.status(404).json({error: 'Document or version not found'});
      return;
    }
    broadcastToDocument(id, {
      type: 'doc:restored',
      versionNumber: updated.versionNumber,
      restoredFrom: versionNumber,
      formData: updated.formData,
      contentHash: updated.contentHash,
      authorName: user.displayName,
    });
    res.json({document: updated});
  } catch (error) {
    if (error instanceof Error && error.message === 'LOCKED_DOCUMENT') {
      res.status(409).json({error: 'Cannot restore a finalized locked document.'});
      return;
    }
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to restore version'});
  }
});

app.post('/api/v1/documents/:id/submit-review', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  try {
    const [user, existing] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!existing) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, existing))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    if (!(await requireResourceAcl(res, user, 'DOCUMENT', id, 'EDIT'))) return;
    const result = await submitDocumentForReview({
      id,
      actorName: user.displayName,
      actorEmail: user.email,
    });
    if (result.outcome === 'not_found') {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (result.outcome === 'locked') {
      res.status(409).json({error: 'Finalized or voided documents cannot be submitted for review.'});
      return;
    }
    broadcastToDocument(id, {
      type: 'doc:review',
      status: result.document.status,
      authorName: user.displayName,
    });
    res.json({document: result.document});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to submit document for review'});
  }
});

app.post('/api/v1/documents/:id/addendum', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  const parsed = z.object({reason: z.string().trim().min(5).max(600)}).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Provide a clinical reason (at least 5 characters) for the addendum.'});
    return;
  }
  try {
    const [user, existing] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!existing) {
      res.status(404).json({error: 'Original document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, existing))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    if (!(await requireResourceAcl(res, user, 'DOCUMENT', id, 'EDIT'))) return;
    if (!canIssueAddendum(user.role)) {
      res.status(403).json({error: 'Your role cannot issue clinical addendums.'});
      return;
    }
    const result = await issueAddendumDocument({
      parentId: id,
      reason: parsed.data.reason,
      actorUserId: user.id,
      actorName: user.displayName,
      actorEmail: user.email,
    });
    if (result.outcome === 'not_found') {
      res.status(404).json({error: 'Original document not found'});
      return;
    }
    if (result.outcome === 'voided') {
      res.status(409).json({error: 'Cannot issue an addendum for a voided record.'});
      return;
    }
    if (result.outcome === 'not_finalized') {
      res.status(409).json({error: 'Only finalized records require an addendum. Edit the draft directly.'});
      return;
    }
    res.status(201).json({document: result.document});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to issue addendum'});
  }
});

app.post('/api/v1/documents/:id/void', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  const parsed = z.object({reason: z.string().trim().min(5).max(600)}).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Provide a clear reason (at least 5 characters) to void this record.'});
    return;
  }
  try {
    const [user, existing] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!existing) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, existing))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    if (!(await requireResourceAcl(res, user, 'DOCUMENT', id, 'EDIT'))) return;
    if (!canVoidDocument(user.role)) {
      res.status(403).json({
        error: 'Strict RBAC: Only Administrators or Attending Physicians/Surgeons can void records.',
      });
      return;
    }
    const result = await voidDocumentRecord({
      id,
      reason: parsed.data.reason,
      actorName: user.displayName,
      actorEmail: user.email,
    });
    if (result.outcome === 'not_found') {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (result.outcome === 'already_void') {
      res.status(409).json({error: 'Record is already voided.'});
      return;
    }
    broadcastToDocument(id, {
      type: 'doc:voided',
      status: 'VOID',
      voidReason: result.document.voidReason,
      voidedByName: result.document.voidedByName,
    });
    res.json({document: result.document});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to void document'});
  }
});

app.post('/api/v1/documents/:id/finalize', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  try {
    const [user, existing] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!existing) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, existing))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    if (!(await requireResourceAcl(res, user, 'DOCUMENT', id, 'EDIT'))) return;
    if (!canFinalizeDocument(user.role)) {
      res.status(403).json({
        error:
          'Strict RBAC: Only Attending Physicians, Surgeons, Pharmacists, or Administrators can finalize and lock records. Submit for Review instead.',
      });
      return;
    }
    const updated = await finalizeDocument({
      id,
      actorUserId: user.id,
      actorName: user.displayName,
      actorEmail: user.email,
    });
    if (!updated) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    broadcastToDocument(id, {
      type: 'doc:finalized',
      versionNumber: updated.versionNumber,
      contentHash: updated.contentHash,
      status: updated.status,
      authorName: user.displayName,
    });
    // Non-blocking auto-queue to OPES Health Network when patient has consented Health ID
    void queueFhirPushForDocument(updated.id, {
      name: user.displayName,
      email: user.email,
      role: user.role,
    }).catch(() => undefined);
    res.json({document: updated});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to finalize document'});
  }
});

app.post('/api/v1/documents/:id/cosign', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  try {
    const [user, existing] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!existing) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, existing))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    if (!(await requireResourceAcl(res, user, 'DOCUMENT', id, 'EDIT'))) return;
    if (existing.status === 'VOID') {
      res.status(409).json({error: 'Voided records cannot be co-signed.'});
      return;
    }
    const isAuthor = Boolean(
      existing.authorEmail && existing.authorEmail.toLowerCase() === user.email.toLowerCase(),
    );
    if (!canCosignDocument(user.role, isAuthor)) {
      res.status(403).json({
        error: isAuthor
          ? 'Authors cannot self co-sign their own document. A second attending clinician must review and co-sign.'
          : 'Strict RBAC: Only Attending Physicians, Surgeons, or Administrators can apply co-signatures.',
      });
      return;
    }
    const updated = await cosignDocument({
      id,
      actorName: user.displayName,
      actorEmail: user.email,
    });
    if (!updated) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    broadcastToDocument(id, {
      type: 'doc:cosigned',
      cosignedByName: updated.cosignedByName,
      cosignedAt: updated.cosignedAt,
    });
    res.json({document: updated});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to co-sign document'});
  }
});

app.post('/api/v1/documents/:id/print-log', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  const mode = req.body?.mode === 'BLANK' ? 'BLANK' : 'FILLED';
  try {
    const [user, existing] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!existing) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, existing))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    const updated = await recordPrintEvent({
      id,
      mode,
      actorName: user.displayName || req.user?.name || 'Clinician Workstation',
      actorEmail: user.email,
    });
    if (!updated) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    res.json({document: updated});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to log print event'});
  }
});

app.post('/api/v1/documents/:id/download-log', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  const format = req.body?.format === 'HTML' ? 'HTML' : 'PDF';
  const mode = req.body?.mode === 'BLANK' ? 'BLANK' : 'FILLED';
  const paperSize = typeof req.body?.paperSize === 'string' ? req.body.paperSize.slice(0, 16) : 'A4';
  try {
    const [user, existing] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!existing) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(user, existing))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    const doc = await recordDownloadEvent({
      id,
      format,
      mode,
      paperSize,
      actorName: user.displayName || req.user?.name || 'Clinician Workstation',
      actorEmail: user.email,
    });
    if (!doc) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    const downloadCount = await incrementTemplateDownloadCount(existing.templateCode).catch(() => null);
    res.json({ok: true, downloadCount});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to log download event'});
  }
});

// Collaborative Comments
app.get('/api/v1/documents/:id/comments', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  try {
    const [user, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (doc && !(await isAllowedSensitiveDoc(user, doc))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    if (!(await requireResourceAcl(res, user, 'DOCUMENT', id, 'VIEW'))) return;
    const comments = await listComments(id);
    res.json({comments});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load comments'});
  }
});

app.post('/api/v1/documents/:id/comments', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  const parsed = commentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid comment', issues: parsed.error.issues});
    return;
  }
  try {
    const [user, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (doc && !(await isAllowedSensitiveDoc(user, doc))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    if (!(await requireResourceAcl(res, user, 'DOCUMENT', id, 'VIEW'))) return;
    const comment = await addComment({
      documentId: id,
      body: parsed.data.body,
      fieldKey: parsed.data.fieldKey ?? null,
      sectionTitle: parsed.data.sectionTitle ?? null,
      mentionedEmails: parsed.data.mentionedEmails ?? [],
      authorUserId: user.id,
      authorName: user.displayName,
      authorRole: user.role,
      authorEmail: user.email,
    });
    broadcastToDocument(id, {type: 'comment:created', comment});
    res.status(201).json({comment});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to add comment'});
  }
});

app.patch('/api/v1/comments/:commentId', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const commentId = Number(req.params['commentId']);
  if (!Number.isInteger(commentId) || commentId <= 0) {
    res.status(400).json({error: 'Invalid comment ID'});
    return;
  }
  const resolved = Boolean(req.body?.resolved);
  try {
    const [user, comment] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getCommentById(commentId),
    ]);
    if (!comment) {
      res.status(404).json({error: 'Comment not found'});
      return;
    }
    const parentDoc = await getDocumentById(comment.documentId);
    if (parentDoc && !(await isAllowedSensitiveDoc(user, parentDoc))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    const updated = await toggleCommentResolved(commentId, resolved);
    if (!updated) {
      res.status(404).json({error: 'Comment not found'});
      return;
    }
    broadcastToDocument(updated.documentId, {type: 'comment:updated', comment: updated});
    res.json({comment: updated});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to update comment'});
  }
});

// Public Verification & Audit (Supports both MCV-* Clinical Registry Codes & COD-* 4-Eyes Certificates of Destruction)
app.get('/api/v1/verify/:code', publicVerifyLimiter, withSeed, async (req, res) => {
  try {
    const rawCode = (req.params['code'] ?? '').trim();
    if (rawCode.toUpperCase().startsWith('COD-')) {
      const cert = await verifyCertificateOfDestruction(rawCode);
      if (!cert) {
        res.status(404).json({error: 'Certificate of Destruction code not found in hospital disposition ledger.'});
        return;
      }
      res.json({verificationType: 'CERTIFICATE_OF_DESTRUCTION', certificate: cert});
      return;
    }
    const result = await verifyByCode(rawCode);
    if (!result) {
      res.status(404).json({error: 'Verification code not found in hospital registry.'});
      return;
    }
    res.json({verificationType: 'DOCUMENT_RECORD', verification: result});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Verification failed'});
  }
});

app.get('/api/v1/notifications', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const notifications = await listNotificationsForUser({email: actor.email, role: actor.role});
    res.json({notifications});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load notifications'});
  }
});

app.get('/api/v1/audit', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const limit = Number(req.query['limit'] ?? 100);
    const action = typeof req.query['action'] === 'string' ? req.query['action'] : undefined;
    const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
    const from = typeof req.query['from'] === 'string' ? req.query['from'] : undefined;
    const to = typeof req.query['to'] === 'string' ? req.query['to'] : undefined;
    const events = await listRecentAudit(
      {
        limit: Number.isFinite(limit) ? limit : 100,
        action,
        q,
        from,
        to,
      },
      {role: actor.role, email: actor.email},
    );
    res.json({events});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load audit log'});
  }
});


// ---------------- Clinical Macros / Smart Phrases ----------------

app.get('/api/v1/macros', withSeed, requireAuth, async (req, res) => {
  try {
    const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
    const category = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
    const macros = await listClinicalMacros(q, category);
    res.json({macros});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load macros'});
  }
});

const macroSchema = z.object({
  shortcut: z.string().min(2).max(40),
  title: z.string().min(2).max(120),
  category: z.string().min(1).max(40).default('SOAP'),
  content: z.string().min(2).max(2000),
  isShared: z.boolean().optional().default(true),
});

app.post('/api/v1/macros', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = macroSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid macro fields', issues: parsed.error.issues});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const macro = await createClinicalMacro({
      ...parsed.data,
      actorName: actor.displayName || actor.email,
      actorEmail: actor.email,
    });
    res.status(201).json({macro});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to save macro (shortcut may already exist).'});
  }
});

app.put('/api/v1/macros/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid macro ID'});
    return;
  }
  const parsed = macroSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid macro update', issues: parsed.error.issues});
    return;
  }
  try {
    const [actor, existing] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getClinicalMacroById(id),
    ]);
    if (!existing) {
      res.status(404).json({error: 'Macro not found'});
      return;
    }
    const isOwner = Boolean(
      existing.createdByEmail && existing.createdByEmail.toLowerCase() === actor.email.toLowerCase(),
    );
    const canModifyMacro =
      isOwner ||
      ['ADMIN', 'EXECUTIVE', 'PHYSICIAN', 'SURGEON'].includes(actor.role.toUpperCase());
    if (!canModifyMacro) {
      res.status(403).json({error: 'Only the macro author, Attending Physicians, or Administrators can edit macros.'});
      return;
    }
    const macro = await updateClinicalMacro(id, parsed.data);
    if (!macro) {
      res.status(404).json({error: 'Macro not found'});
      return;
    }
    res.json({macro});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to update macro'});
  }
});

app.delete('/api/v1/macros/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid macro ID'});
    return;
  }
  try {
    const [actor, existing] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getClinicalMacroById(id),
    ]);
    if (!existing) {
      res.status(404).json({error: 'Macro not found'});
      return;
    }
    const isOwner = Boolean(
      existing.createdByEmail && existing.createdByEmail.toLowerCase() === actor.email.toLowerCase(),
    );
    const canModifyMacro =
      isOwner ||
      ['ADMIN', 'EXECUTIVE', 'PHYSICIAN', 'SURGEON'].includes(actor.role.toUpperCase());
    if (!canModifyMacro) {
      res.status(403).json({error: 'Only the macro author, Attending Physicians, or Administrators can delete macros.'});
      return;
    }
    const deleted = await deleteClinicalMacro(id);
    if (!deleted) {
      res.status(404).json({error: 'Macro not found'});
      return;
    }
    res.json({deleted: true, id});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to delete macro'});
  }
});

// ---------------- Bulk CSV Import Endpoints ----------------

const bulkPatientsSchema = z.object({
  rows: z.array(patientSchema).min(1).max(500),
});

app.post('/api/v1/patients/bulk-import', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = bulkPatientsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid patient CSV batch', issues: parsed.error.issues});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const summary = await bulkImportPatients(parsed.data.rows, actor.email);
    await logAuditEvent({
      action: 'PATIENTS_BULK_IMPORTED',
      actorName: actor.displayName || actor.email,
      actorEmail: actor.email,
      details: summary,
    });
    res.status(201).json(summary);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Bulk patient import failed'});
  }
});


// ---------------- Operations Hub: Vendors, Contracts, Multi-Step Approvals, Shares ----------------

const vendorSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(160),
  category: z.string().min(2).max(60).default('MEDICAL_SUPPLIES'),
  contactName: z.string().max(120).default(''),
  contactEmail: z.string().max(160).default(''),
  contactPhone: z.string().max(60).default(''),
  taxId: z.string().max(80).default(''),
  paymentTerms: z.string().max(80).default('Net 30'),
  status: z.enum(['ACTIVE', 'PREFERRED', 'PROBATION', 'INACTIVE']).default('ACTIVE'),
  rating: z.number().int().min(1).max(5).default(4),
  contractExpiryDate: z.string().max(20).default(''),
  notes: z.string().max(2000).default(''),
});

const contractSchema = z.object({
  contractCode: z.string().min(2).max(40),
  title: z.string().min(2).max(200),
  vendorId: z.number().int().positive().nullable().optional(),
  vendorName: z.string().max(160).default(''),
  category: z.string().min(2).max(60).default('SUPPLY'),
  departmentCode: z.string().max(20).default('FIN'),
  valueAmount: z.string().max(60).default(''),
  currency: z.string().max(10).default('USD'),
  startDate: z.string().max(20).default(''),
  endDate: z.string().max(20).default(''),
  renewalNoticeDays: z.number().int().min(7).max(365).default(60),
  autoRenew: z.boolean().default(false),
  status: z.enum(['DRAFT', 'ACTIVE', 'EXPIRING_SOON', 'EXPIRED', 'TERMINATED']).default('ACTIVE'),
  ownerName: z.string().max(120).default(''),
  documentId: z.number().int().positive().nullable().optional(),
  notes: z.string().max(2000).default(''),
});

app.get('/api/v1/ops/summary', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const summary = await getOpsHubSummary({role: actor.role, email: actor.email});
    res.json(summary);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load operations summary'});
  }
});

app.get('/api/v1/ops/settings', withSeed, requireAuth, async (_req, res) => {
  try {
    const settings = await getOpsSettings();
    res.json({settings});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load operations settings'});
  }
});

app.put('/api/v1/ops/settings', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!canConfigureOpsRules(actor.role)) {
      res.status(403).json({
        error: 'Only Hospital Administrators or Executives can update approval thresholds and access policies.',
      });
      return;
    }
    const parsed = z
      .object({
        ceoThresholdAmount: z.number().min(0).max(100_000_000).optional(),
        financeThresholdAmount: z.number().min(0).max(100_000_000).optional(),
        defaultCurrency: z.string().trim().min(3).max(6).optional(),
        restrictHrFinance: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid operations settings payload', issues: parsed.error.issues});
      return;
    }
    const settings = await updateOpsSettings(parsed.data, actor.email);
    await logAuditEvent({
      action: 'OPS_SETTINGS_UPDATED',
      actorName: actor.displayName,
      actorEmail: actor.email,
      details: settings as unknown as Record<string, unknown>,
    });
    res.json({settings});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to update operations settings'});
  }
});

app.get('/api/v1/staff/mentions', withSeed, requireAuth, async (_req, res) => {
  try {
    const staff = await listStaffMentions();
    res.json({staff});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load staff list'});
  }
});

app.get('/api/v1/vendors', withSeed, requireAuth, async (req, res) => {
  try {
    const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
    const list = await listVendors(q);
    res.json({vendors: list});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load vendors'});
  }
});

app.post('/api/v1/vendors', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = vendorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid vendor payload', issues: parsed.error.issues});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const vendor = await createVendor(parsed.data, actor.email);
    await logAuditEvent({
      action: 'VENDOR_CREATED',
      actorName: actor.displayName,
      actorEmail: actor.email,
      details: {code: vendor.code, name: vendor.name},
    });
    res.status(201).json({vendor});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to create vendor'});
  }
});

app.put('/api/v1/vendors/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vendor ID'});
    return;
  }
  const parsed = vendorSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid vendor update', issues: parsed.error.issues});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const vendor = await updateVendor(id, parsed.data);
    if (!vendor) {
      res.status(404).json({error: 'Vendor not found'});
      return;
    }
    await logAuditEvent({
      action: 'VENDOR_UPDATED',
      actorName: actor.displayName,
      actorEmail: actor.email,
      details: {code: vendor.code, name: vendor.name},
    });
    res.json({vendor});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to update vendor'});
  }
});

app.delete('/api/v1/vendors/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vendor ID'});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!['ADMIN', 'EXECUTIVE', 'FINANCE_OFFICER', 'PROCUREMENT_MANAGER'].includes(actor.role.toUpperCase())) {
      res.status(403).json({
        error: 'Only Administrators, Executives, Finance Officers, or Procurement Managers can delete vendors.',
      });
      return;
    }
    const ok = await deleteVendor(id);
    if (!ok) {
      res.status(404).json({error: 'Vendor not found'});
      return;
    }
    await logAuditEvent({
      action: 'VENDOR_DELETED',
      actorName: actor.displayName,
      actorEmail: actor.email,
      details: {vendorId: id},
    });
    res.json({deleted: true, id});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to delete vendor'});
  }
});

app.get('/api/v1/contracts', withSeed, requireAuth, async (req, res) => {
  try {
    const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
    const list = await listContracts(q);
    res.json({contracts: list});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load contracts'});
  }
});

app.post('/api/v1/contracts', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = contractSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid contract payload', issues: parsed.error.issues});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const contract = await createContract(
      {...parsed.data, vendorId: parsed.data.vendorId ?? null, documentId: parsed.data.documentId ?? null},
      actor.email,
    );
    await logAuditEvent({
      action: 'CONTRACT_CREATED',
      actorName: actor.displayName,
      actorEmail: actor.email,
      details: {code: contract.contractCode, title: contract.title, endDate: contract.endDate},
    });
    res.status(201).json({contract});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to create contract'});
  }
});

app.put('/api/v1/contracts/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid contract ID'});
    return;
  }
  const parsed = contractSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid contract update', issues: parsed.error.issues});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const contract = await updateContract(id, parsed.data);
    if (!contract) {
      res.status(404).json({error: 'Contract not found'});
      return;
    }
    await logAuditEvent({
      action: 'CONTRACT_UPDATED',
      actorName: actor.displayName,
      actorEmail: actor.email,
      details: {code: contract.contractCode, status: contract.status, endDate: contract.endDate},
    });
    res.json({contract});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to update contract'});
  }
});

app.delete('/api/v1/contracts/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid contract ID'});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!['ADMIN', 'EXECUTIVE', 'FINANCE_OFFICER', 'PROCUREMENT_MANAGER'].includes(actor.role.toUpperCase())) {
      res.status(403).json({
        error: 'Only Administrators, Executives, Finance Officers, or Procurement Managers can delete contracts.',
      });
      return;
    }
    const ok = await deleteContract(id);
    if (!ok) {
      res.status(404).json({error: 'Contract not found'});
      return;
    }
    await logAuditEvent({
      action: 'CONTRACT_DELETED',
      actorName: actor.displayName,
      actorEmail: actor.email,
      details: {contractId: id},
    });
    res.json({deleted: true, id});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to delete contract'});
  }
});

app.get('/api/v1/documents/:id/approvals', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  try {
    const [actor, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!doc) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(actor, doc))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    const steps = await getApprovalSteps(id);
    res.json({steps});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load approvals'});
  }
});

app.post('/api/v1/documents/:id/approvals/initiate', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  try {
    const [actor, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!doc) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(actor, doc))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    const result = await initiateApprovalChain(id, {name: actor.displayName, email: actor.email});
    res.status(201).json(result);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to initiate approval routing'});
  }
});

app.post('/api/v1/documents/:id/approvals/:stepId/decide', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  const stepId = Number(req.params['stepId']);
  const decision = req.body?.decision === 'REJECTED' ? 'REJECTED' : req.body?.decision === 'APPROVED' ? 'APPROVED' : null;
  const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 600) : '';
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(stepId) || stepId <= 0 || !decision) {
    res.status(400).json({error: 'Invalid approval decision payload'});
    return;
  }
  try {
    const [actor, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!doc) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(actor, doc))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    const result = await decideApprovalStep({
      documentId: id,
      stepId,
      decision,
      note,
      actor: {name: actor.displayName, email: actor.email, role: actor.role},
    });
    if (!result) {
      res.status(404).json({error: 'Approval step not found'});
      return;
    }
    if ('forbidden' in result) {
      res.status(403).json({error: result.message});
      return;
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to record approval decision'});
  }
});

app.post('/api/v1/documents/:id/convert', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  const target = req.body?.target === 'GRN' ? 'GRN' : req.body?.target === 'INVOICE' ? 'INVOICE' : null;
  if (!Number.isInteger(id) || id <= 0 || !target) {
    res.status(400).json({error: 'Provide target: "GRN" or "INVOICE".'});
    return;
  }
  try {
    const [actor, sourceDoc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!sourceDoc) {
      res.status(404).json({error: 'Source document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(actor, sourceDoc))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    const result = await convertPurchaseOrder(id, target, {
      userId: actor.id,
      name: actor.displayName,
      email: actor.email,
    });
    if ('error' in result) {
      res.status(404).json({
        error:
          result.error === 'SOURCE_NOT_FOUND'
            ? 'Source order not found.'
            : 'Target GRN or Invoice template not found in catalog.',
      });
      return;
    }
    res.status(201).json(result);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to convert purchase order'});
  }
});

app.post('/api/v1/documents/:id/execute', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  try {
    const [actor, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!doc) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(actor, doc))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    const isAuthor = Boolean(doc.authorEmail && doc.authorEmail.toLowerCase() === actor.email.toLowerCase());
    const canExecute =
      isAuthor ||
      ['ADMIN', 'EXECUTIVE', 'FINANCE_OFFICER', 'PROCUREMENT_MANAGER', 'HR_MANAGER'].includes(
        actor.role.toUpperCase(),
      );
    if (!canExecute) {
      res.status(403).json({error: 'Your role is not authorized to execute this workflow document.'});
      return;
    }
    const result = await executeApprovedDocument(id, {name: actor.displayName, email: actor.email});
    if (!result) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to mark document executed'});
  }
});

app.get('/api/v1/documents/:id/shares', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  try {
    const [actor, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (doc && !(await isAllowedSensitiveDoc(actor, doc))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    const links = await listDocumentShareLinks(id);
    res.json({links});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load share links'});
  }
});

app.post('/api/v1/documents/:id/shares', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  const recipientLabel = typeof req.body?.recipientLabel === 'string' ? req.body.recipientLabel.slice(0, 120) : 'External Recipient';
  const recipientEmail = typeof req.body?.recipientEmail === 'string' ? req.body.recipientEmail.slice(0, 160) : '';
  const expiresInDays = Number(req.body?.expiresInDays ?? 7);
  const allowSign = Boolean(req.body?.allowSign);
  try {
    const [actor, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (doc && !(await isAllowedSensitiveDoc(actor, doc))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    const created = await createDocumentShareLink({
      documentId: id,
      recipientLabel,
      recipientEmail,
      expiresInDays: Number.isFinite(expiresInDays) ? expiresInDays : 7,
      allowSign,
      actor: {name: actor.displayName, email: actor.email},
    });
    res.status(201).json(created);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to create share link'});
  }
});

app.delete('/api/v1/documents/:id/shares/:shareId', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  const shareId = Number(req.params['shareId']);
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(shareId) || shareId <= 0) {
    res.status(400).json({error: 'Invalid ID'});
    return;
  }
  try {
    const [actor, doc] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getDocumentById(id),
    ]);
    if (!doc) {
      res.status(404).json({error: 'Document not found'});
      return;
    }
    if (!(await isAllowedSensitiveDoc(actor, doc))) {
      res.status(403).json({error: 'Restricted HR/Finance record.'});
      return;
    }
    const ok = await revokeDocumentShareLink(id, shareId);
    if (!ok) {
      res.status(404).json({error: 'Active share link not found'});
      return;
    }
    res.json({revoked: true, id: shareId});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to revoke share link'});
  }
});

app.get('/api/v1/shared/:token', publicVerifyLimiter, withSeed, async (req, res) => {
  try {
    const result = await resolvePublicShareLink(String(req.params['token'] ?? ''));
    if (!result) {
      res.status(404).json({error: 'Shared document link not found.'});
      return;
    }
    if ('error' in result) {
      res.status(410).json({
        error:
          result.error === 'REVOKED'
            ? 'This share link has been revoked by Opes Health DMS.'
            : 'This share link has expired. Request a fresh link from the sender.',
      });
      return;
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to open shared link'});
  }
});

app.post('/api/v1/shared/:token/sign', publicVerifyLimiter, withSeed, async (req, res) => {
  const parsed = z
    .object({
      signerName: z.string().trim().min(2).max(120),
      signerTitle: z.string().trim().max(120).default(''),
      signerEmail: z.string().trim().email().or(z.literal('')).default(''),
      signatureDataUrl: z.string().min(40).max(300_000),
      signerNote: z.string().trim().max(400).default(''),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Provide your full name and draw a valid signature.', issues: parsed.error.issues});
    return;
  }
  try {
    const result = await signPublicShareLink(String(req.params['token'] ?? ''), parsed.data);
    if ('error' in result) {
      const statusMap: Record<typeof result.error, number> = {
        NOT_FOUND: 404,
        REVOKED: 410,
        EXPIRED: 410,
        SIGNING_DISABLED: 403,
        ALREADY_SIGNED: 409,
        INVALID_SIGNATURE: 400,
      };
      const messageMap: Record<typeof result.error, string> = {
        NOT_FOUND: 'Shared link not found.',
        REVOKED: 'This share link has been revoked.',
        EXPIRED: 'This share link has expired.',
        SIGNING_DISABLED: 'This link is view-only and does not permit external e-signing.',
        ALREADY_SIGNED: 'This document has already been e-signed via this link.',
        INVALID_SIGNATURE: 'Signature must be a valid PNG image under 300 KB.',
      };
      res.status(statusMap[result.error]).json({error: messageMap[result.error]});
      return;
    }
    broadcastToDocument(result.documentId, {
      type: 'doc:external_signed',
      documentId: result.documentId,
      signerName: result.signerName,
      signerTitle: result.signerTitle,
      signedAt: result.signedAt,
      signatureHash: result.signatureHash,
    });
    res.status(201).json({receipt: result});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to record e-signature'});
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ENTERPRISE HEALTHCARE DMS ROUTES (VAULT + OCR, BINDERS, POLICIES/SOPS,
// RETENTION & LEGAL HOLDS, CHECK-OUT/IN, DEEP SEARCH, ROI PHI REDACTION)
// ═══════════════════════════════════════════════════════════════════════════

// 1. External File & Scan Vault + Gemini Multimodal OCR
app.get('/api/v1/dms/vault', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const [user, campus] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      resolveCampusFilter(extractRequestedTenantId(req), 'vault'),
    ]);
    const rawFiles = await listVaultFiles({
      category: typeof req.query['category'] === 'string' ? req.query['category'] : undefined,
      department: typeof req.query['department'] === 'string' ? req.query['department'] : undefined,
      patientMrn: typeof req.query['patientMrn'] === 'string' ? req.query['patientMrn'] : undefined,
      q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      includeArchived: req.query['includeArchived'] === 'true',
      viewerRole: user.role,
      viewerEmail: user.email,
      tenantId: campus.tenantId,
      includeNullTenant: campus.includeNullTenant,
    });
    const files = await filterListByAcl(rawFiles, user, 'VAULT_FILE');
    res.json({files});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load vault files'});
  }
});

const uploadVaultSchema = z.object({
  title: z.string().trim().min(1).max(200),
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().min(3).max(80),
  fileDataBase64: z.string().min(4).max(12_000_000),
  category: z.string().max(40).optional(),
  departmentCode: z.string().max(24).optional(),
  patientMrn: z.string().max(64).optional(),
  patientName: z.string().max(160).optional(),
  vendorName: z.string().max(160).optional(),
  tags: z.array(z.string().max(40)).max(15).optional(),
  retentionYears: z.number().int().min(1).max(30).optional(),
  runOcr: z.boolean().optional().default(true),
  binderId: z.number().int().positive().nullable().optional(),
});

app.post('/api/v1/dms/vault', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = uploadVaultSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid vault file upload payload', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const result = await uploadVaultFile({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Unable to upload file to vault'});
  }
});

app.get('/api/v1/dms/vault/:id/download', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vault file ID'});
    return;
  }
  try {
    const [user, file] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getVaultFileWithBinary(id),
    ]);
    if (!file) {
      res.status(404).json({error: 'Vault file not found'});
      return;
    }
    const opsCfg = await getOpsSettings();
    if (
      opsCfg.restrictHrFinance &&
      !canAccessSensitiveDept(
        user.role,
        file.departmentCode,
        file.uploadedByEmail.toLowerCase() === user.email.toLowerCase(),
      )
    ) {
      res.status(403).json({error: 'Restricted HR/Finance file.'});
      return;
    }
    const aclCheck = await checkResourceAclAccess({
      resourceType: 'VAULT_FILE',
      resourceId: file.id,
      viewer: {email: user.email, role: user.role},
      requiredPermission: 'VIEW',
    });
    if (!aclCheck.allowed) {
      res.status(403).json({error: aclCheck.reason || 'Access denied by Vault ACL policy.'});
      return;
    }
    const buf = await getStoredObjectBuffer({
      storageDriver: file.storageDriver,
      storageKey: file.storageKey,
      fallbackBase64: file.fileDataBase64,
    });
    if (!buf || buf.byteLength === 0) {
      res.status(404).json({error: 'Vault file binary not found in object storage.'});
      return;
    }
    const safeName = file.fileName.replace(/["\r\n]/g, '_');
    const inlineMode = String(req.query['inline'] || '') === '1';
    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${inlineMode ? 'inline' : 'attachment'}; filename="${safeName}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buf);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to download vault file'});
  }
});

app.post('/api/v1/dms/vault/:id/ocr', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vault file ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!(await requireResourceAcl(res, user, 'VAULT_FILE', id, 'EDIT'))) return;
    const file = await runOcrOnExistingVaultFile({
      id,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.json({file});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gemini OCR extraction failed';
    res.status(msg.includes('Restricted') ? 403 : 502).json({error: msg});
  }
});

app.put('/api/v1/dms/vault/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vault file ID'});
    return;
  }
  const parsed = z
    .object({
      title: z.string().trim().min(1).max(200).optional(),
      category: z.string().max(40).optional(),
      departmentCode: z.string().max(24).optional(),
      patientMrn: z.string().max(64).optional(),
      patientName: z.string().max(160).optional(),
      vendorName: z.string().max(160).optional(),
      tags: z.array(z.string().max(40)).max(15).optional(),
      retentionYears: z.number().int().min(1).max(30).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid metadata update', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!(await requireResourceAcl(res, user, 'VAULT_FILE', id, 'EDIT'))) return;
    const result = await updateVaultFileMeta({
      id,
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    if (result.forbidden) {
      res.status(403).json({error: 'Restricted HR/Finance file.'});
      return;
    }
    if (result.lockedBy) {
      res.status(423).json({
        error: `Vault file is checked out by ${result.lockedBy}. Check it in before updating metadata.`,
      });
      return;
    }
    res.json({file: result.file});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to update vault file'});
  }
});

app.delete('/api/v1/dms/vault/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vault file ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!(await requireResourceAcl(res, user, 'VAULT_FILE', id, 'ADMIN'))) return;
    const result = await deleteVaultFile({
      id,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    if (result.forbiddenReason) {
      res.status(403).json({error: result.forbiddenReason});
      return;
    }
    if (result.blockedReason) {
      res.status(423).json({error: result.blockedReason});
      return;
    }
    if (!result.deleted) {
      res.status(404).json({error: 'Vault file not found'});
      return;
    }
    res.json({deleted: true, id});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to delete vault file'});
  }
});

// 2. Formal Check-Out / Check-In
app.post('/api/v1/dms/checkout', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      itemType: z.enum(['DOCUMENT', 'VAULT_FILE']),
      id: z.number().int().positive(),
      note: z.string().max(240).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid check-out payload'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const result = await checkOutRecord({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    if (!result.ok) {
      res.status(result.forbidden ? 403 : 423).json({error: result.error});
      return;
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Check-out failed'});
  }
});

app.post('/api/v1/dms/checkin', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      itemType: z.enum(['DOCUMENT', 'VAULT_FILE']),
      id: z.number().int().positive(),
      force: z.boolean().optional().default(false),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid check-in payload'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const result = await checkInRecord({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    if (!result.ok) {
      res.status(403).json({error: result.error});
      return;
    }
    res.json({ok: true});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Check-in failed'});
  }
});

// 3. Binders & Folder Hierarchies
app.get('/api/v1/dms/binders', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const rawBinders = await listBinders({role: user.role, email: user.email});
    const binders = await filterListByAcl(rawBinders, user, 'BINDER');
    res.json({binders});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load binders'});
  }
});

app.post('/api/v1/dms/binders', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(160),
      binderType: z.string().max(40).optional(),
      departmentCode: z.string().max(24).optional(),
      patientMrn: z.string().max(64).optional(),
      description: z.string().max(500).optional(),
      colorTag: z.string().max(20).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid binder details', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const binder = await createBinder({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json({binder});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to create binder'});
  }
});

app.delete('/api/v1/dms/binders/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid binder ID'});
    return;
  }
  try {
    const [user, binder] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getBinderById(id),
    ]);
    if (!binder) {
      res.status(404).json({error: 'Binder not found'});
      return;
    }
    const isOwner = Boolean(
      binder.createdByEmail && binder.createdByEmail.toLowerCase() === user.email.toLowerCase(),
    );
    const roleUpper = user.role.trim().toUpperCase();
    if (!isOwner && roleUpper !== 'ADMIN' && roleUpper !== 'EXECUTIVE') {
      res.status(403).json({
        error: 'Only the binder creator, an Executive, or an Administrator can delete binders.',
      });
      return;
    }
    const deleted = await deleteBinder(id);
    if (!deleted) {
      res.status(404).json({error: 'Binder not found'});
      return;
    }
    res.json({deleted: true, id});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to delete binder'});
  }
});

app.get('/api/v1/dms/binders/:id/items', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid binder ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const viewer = {role: user.role, email: user.email};
    const binderAcl = await checkResourceAclAccess({resourceType: 'BINDER', resourceId: id, viewer});
    if (!binderAcl.allowed) {
      res.status(403).json({error: binderAcl.reason || 'Access denied by Binder ACL policy.'});
      return;
    }
    const rawItems = await listBinderItems(id, viewer);
    const items = [];
    for (const item of rawItems) {
      if (item.itemType === 'DOCUMENT' || item.itemType === 'VAULT_FILE') {
        const itemAcl = await checkResourceAclAccess({
          resourceType: item.itemType,
          resourceId: item.itemId,
          viewer,
        });
        if (!itemAcl.allowed) continue;
      }
      items.push(item);
    }
    res.json({items});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load binder items'});
  }
});

app.post('/api/v1/dms/binders/:id/items', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const binderId = Number(req.params['id']);
  const parsed = z
    .object({
      itemType: z.enum(['DOCUMENT', 'VAULT_FILE', 'POLICY']),
      itemId: z.number().int().positive(),
    })
    .safeParse(req.body);
  if (!Number.isInteger(binderId) || binderId <= 0 || !parsed.success) {
    res.status(400).json({error: 'Invalid binder item link'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const items = await addBinderItem({
      binderId,
      itemType: parsed.data.itemType,
      itemId: parsed.data.itemId,
      actorName: user.displayName || user.email,
      viewer: {role: user.role, email: user.email},
    });
    res.status(201).json({items});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to link item to binder';
    res.status(msg.includes('Restricted') ? 403 : 500).json({error: msg});
  }
});

app.delete('/api/v1/dms/binders/:id/items/:linkId', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const binderId = Number(req.params['id']);
  const linkId = Number(req.params['linkId']);
  if (!Number.isInteger(binderId) || !Number.isInteger(linkId)) {
    res.status(400).json({error: 'Invalid ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const items = await removeBinderItem(binderId, linkId, {role: user.role, email: user.email});
    res.json({items});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to remove binder item'});
  }
});

// 4. Policies, SOPs & Read-and-Acknowledge
app.get('/api/v1/dms/policies', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const policies = await listPolicies(user.email);
    res.json({policies});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load policies'});
  }
});

app.post('/api/v1/dms/policies', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      policyCode: z.string().max(40).optional(),
      title: z.string().trim().min(3).max(200),
      category: z.string().max(40).optional(),
      departmentCode: z.string().max(24).optional(),
      version: z.string().max(24).optional(),
      summary: z.string().max(600).optional(),
      bodyMarkdown: z.string().trim().min(10).max(20_000),
      effectiveDate: z.string().max(20).optional(),
      nextReviewDate: z.string().max(20).optional(),
      targetRoles: z.array(z.string().max(32)).max(20).optional(),
      mandatoryAck: z.boolean().optional(),
      status: z.enum(['DRAFT', 'PUBLISHED']).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid SOP / Policy details', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const policy = await createPolicy({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.status(201).json({policy});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to publish policy';
    res.status(msg.includes('Only Administrators') ? 403 : 500).json({error: msg});
  }
});

app.post('/api/v1/dms/policies/:id/acknowledge', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid policy ID'});
    return;
  }
  const note = typeof req.body?.attestationNote === 'string' ? req.body.attestationNote.slice(0, 400) : undefined;
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const policy = await acknowledgePolicy({
      policyId: id,
      attestationNote: note,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.json({policy});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to attest policy'});
  }
});

// 5. Retention Ledger, Legal Holds & Archival
app.get('/api/v1/dms/retention', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const items = await listRetentionLedger({role: user.role, email: user.email});
    res.json({items});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load retention ledger'});
  }
});

app.post('/api/v1/dms/legal-hold', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      itemType: z.enum(['DOCUMENT', 'VAULT_FILE']),
      id: z.number().int().positive(),
      hold: z.boolean(),
      reason: z.string().max(400).default(''),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid legal hold payload'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const updated = await setLegalHold({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.json({updated});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to update legal hold';
    res.status(msg.includes('Only Hospital Administrators') ? 403 : 400).json({error: msg});
  }
});

app.post('/api/v1/dms/archive', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      itemType: z.enum(['DOCUMENT', 'VAULT_FILE']),
      id: z.number().int().positive(),
      unarchive: z.boolean().optional().default(false),
      reason: z.string().max(400).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid archive payload'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const updated = await archiveRecord({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.json({updated});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to archive record';
    const status = msg.includes('Only Hospital Administrators')
      ? 403
      : msg.includes('Legal Hold')
        ? 423
        : 400;
    res.status(status).json({error: msg});
  }
});

// 6. Deep Repository-Wide Full-Text Search (PostgreSQL GIN tsvector + ts_rank_cd + ts_headline)
app.get('/api/v1/dms/search', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const q = typeof req.query['q'] === 'string' ? req.query['q'] : '';
  const startedAt = Date.now();
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    let engine: 'POSTGRES_GIN_FTS' | 'SUBSTRING_FALLBACK' = 'POSTGRES_GIN_FTS';
    let hits = await rankedFullTextDmsSearch(q, {role: user.role, email: user.email});
    if (hits.length === 0 && q.trim().length >= 2) {
      hits = await deepDmsSearch(q, {role: user.role, email: user.email});
      engine = 'SUBSTRING_FALLBACK';
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      hits,
      engine,
      query: q.trim(),
      total: hits.length,
      tookMs: Date.now() - startedAt,
    });
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Deep search failed'});
  }
});

// 7. Release of Information (ROI) & PHI Redaction
app.get('/api/v1/dms/roi', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const releases = await listRoiReleases({role: user.role, email: user.email});
    res.json({releases});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load ROI ledger'});
  }
});

app.post('/api/v1/dms/roi', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      sourceType: z.enum(['DOCUMENT', 'VAULT_FILE']),
      sourceId: z.number().int().positive(),
      recipientName: z.string().max(160).default(''),
      recipientOrg: z.string().max(160).optional().default(''),
      purpose: z.string().max(40).default('PATIENT_REQUEST'),
      redactedFields: z.array(z.string().max(40)).max(20).default([]),
      customKeywords: z.array(z.string().max(80)).max(20).optional().default([]),
      commitRelease: z.boolean().default(false),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid ROI redaction request', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const result = await generateRoiRedaction({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.status(parsed.data.commitRelease ? 201 : 200).json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'ROI redaction failed';
    res.status(msg.includes('not authorized') ? 403 : 400).json({error: msg});
  }
});

// ============================================================================
// ENTERPRISE DMS EXTENSIONS (All 8 Dedicated DMS Pillars)
// ============================================================================

// A. Hash-Chained Tamper-Evident Audit Verification & Sealing
app.get('/api/v1/audit/verify-chain', withSeed, requireAuth, async (_req, res) => {
  try {
    const report = await verifyAuditHashChain();
    res.json({verification: report});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Audit chain check failed'});
  }
});

app.post('/api/v1/audit/seal-chain', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!canConfigureOpsRules(user.role)) {
      res.status(403).json({error: 'Only Administrators or Executives can seal legacy audit rows.'});
      return;
    }
    const result = await sealUnchainedAuditEvents();
    const verification = await verifyAuditHashChain();
    res.json({sealed: result, verification});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to seal audit chain'});
  }
});

app.get('/api/v1/dms/audit-chain/export', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const role = user.role.toUpperCase();
    if (!['ADMIN', 'EXECUTIVE', 'ATTENDING', 'SURGEON', 'PHARMACIST'].includes(role) && !canConfigureOpsRules(user.role)) {
      res.status(403).json({error: 'Only Administrators, Executives, or Senior Clinicians can export Audit Compliance Packs.'});
      return;
    }
    const pack = await exportAuditCompliancePack();
    const fmt = String(req.query['format'] || 'json').toLowerCase();
    const stamp = new Date().toISOString().slice(0, 10);
    if (fmt === 'csv') {
      const header = [
        'Event ID',
        'Timestamp (UTC)',
        'Action',
        'Actor Name',
        'Actor Email',
        'Document ID',
        'Template Code',
        'Previous Hash',
        'Entry Hash',
        'Chain Verified',
        'Details JSON',
      ].join(',');
      const lines = pack.events.map((ev) =>
        [
          ev.id,
          ev.createdAt,
          ev.action,
          ev.actorName,
          ev.actorEmail,
          ev.documentId ?? '',
          ev.templateCode ?? '',
          ev.prevHash,
          ev.entryHash,
          pack.chainVerification.valid ? 'VALID' : 'TAMPER_DETECTED',
          JSON.stringify(ev.details ?? {}),
        ]
          .map(escapeCsvCell)
          .join(','),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="opes-dms-audit-pack-${stamp}.csv"`);
      res.setHeader('X-Audit-Chain-Valid', String(pack.chainVerification.valid));
      res.setHeader('X-Audit-Chain-Head', pack.chainVerification.headHash || '');
      res.send([header, ...lines].join('\r\n'));
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="opes-dms-audit-pack-${stamp}.json"`);
    res.json(pack);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to export audit compliance pack'});
  }
});

// B. Object Storage Diagnostics, Legacy Migration & Governance Summary
app.get('/api/v1/dms/storage/status', withSeed, requireAuth, async (_req, res) => {
  try {
    const storage = await getObjectStorageDiagnostics();
    res.json({storage});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to inspect storage'});
  }
});

app.post('/api/v1/dms/storage/migrate-legacy', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const role = user.role.toUpperCase();
    if (role !== 'ADMIN' && role !== 'EXECUTIVE') {
      res.status(403).json({error: 'Only Administrators or Executives can run Object Storage migrations.'});
      return;
    }
    const summary = await migrateLegacyBase64VaultFilesToObjectStorage({
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.json({summary});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Legacy storage migration failed'});
  }
});

app.get('/api/v1/dms/governance/summary', withSeed, requireAuth, async (_req, res) => {
  try {
    const summary = await getEnterpriseDmsGovernanceSummary();
    res.json({summary: {...summary, scheduler: dmsSchedulerStatus}});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load governance summary'});
  }
});

// C. Pillar 1 — Chart Deficiency & Missing-Document Tracking (OnBase HIM)
app.get('/api/v1/dms/deficiency-rules', withSeed, requireAuth, async (_req, res) => {
  try {
    const rules = await listDeficiencyRules();
    res.json({rules});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load deficiency rules'});
  }
});

app.post('/api/v1/dms/deficiency-rules', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      code: z.string().max(40).optional(),
      name: z.string().min(2).max(160),
      encounterType: z.string().min(2).max(40),
      departmentCode: z.string().min(2).max(20),
      requiredTemplateCodes: z.array(z.string().min(2).max(40)).min(1).max(20),
      requireFinalized: z.boolean().optional(),
      requireCosign: z.boolean().optional(),
      slaHours: z.number().int().min(1).max(720).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid deficiency rule', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const rule = await createDeficiencyRule({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.status(201).json({rule});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to create rule';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.patch('/api/v1/dms/deficiency-rules/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid rule ID'});
    return;
  }
  const parsed = z.object({isActive: z.boolean()}).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid payload'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const ok = await toggleDeficiencyRule({id, isActive: parsed.data.isActive, actorRole: user.role});
    res.json({updated: ok});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to update rule';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.get('/api/v1/dms/deficiencies', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const deficiencies = await listChartDeficiencies({
      status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
      assigneeEmail: typeof req.query['assignee'] === 'string' ? req.query['assignee'] : undefined,
      patientMrn: typeof req.query['mrn'] === 'string' ? req.query['mrn'] : undefined,
    });
    res.json({deficiencies});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load chart deficiencies'});
  }
});

app.post('/api/v1/dms/deficiencies/scan', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const summary = await scanChartDeficiencies({
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.json({summary});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Deficiency scan failed'});
  }
});

app.post('/api/v1/dms/deficiencies', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      patientMrn: z.string().min(1).max(60),
      patientName: z.string().min(1).max(160),
      encounterNumber: z.string().max(60).optional(),
      departmentCode: z.string().min(1).max(20),
      deficiencyType: z.enum(['MISSING_DOCUMENT', 'MISSING_SIGNATURE', 'MISSING_COSIGN', 'INCOMPLETE_FIELDS']),
      templateCode: z.string().max(40).optional(),
      templateTitle: z.string().max(160).optional(),
      documentId: z.number().int().positive().nullable().optional(),
      assignedToEmail: z.string().max(160).optional(),
      assignedToName: z.string().max(160).optional(),
      priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).optional(),
      dueHours: z.number().int().min(1).max(720).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid deficiency payload', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const deficiency = await createManualChartDeficiency({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.status(201).json({deficiency});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to create deficiency';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.patch('/api/v1/dms/deficiencies/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid deficiency ID'});
    return;
  }
  const parsed = z
    .object({
      status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'WAIVED']),
      resolutionNote: z.string().max(400).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid status update'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const updated = await updateChartDeficiencyStatus({
      id,
      status: parsed.data.status,
      resolutionNote: parsed.data.resolutionNote,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.json({updated});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to update deficiency';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

// D. Pillar 2 — Batch Scanning, Barcode Separator Splitting, Indexing Queue & Passive Ingestion
app.get('/api/v1/dms/capture/batches', withSeed, requireAuth, async (_req, res) => {
  try {
    const data = await listCaptureBatches();
    res.json(data);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load capture batches'});
  }
});

app.post('/api/v1/dms/capture/batches', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      sourceType: z.enum(['SCANNER_BATCH', 'EMAIL_INBOX', 'WATCHED_FOLDER', 'MANUAL_UPLOAD']).optional(),
      sourceLabel: z.string().max(160).optional(),
      fileName: z.string().min(1).max(200),
      mimeType: z.string().min(3).max(80),
      fileDataBase64: z.string().min(16),
      splitMode: z.enum(['RANGES', 'PER_PAGE', 'SEPARATOR_AUTO']).default('SEPARATOR_AUTO'),
      pageRanges: z.array(z.string().max(30)).max(50).optional(),
      pagesPerDoc: z.number().int().min(1).max(20).optional(),
      runOcr: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid batch capture payload', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const cleanB64 = parsed.data.fileDataBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > 12 * 1024 * 1024) {
      res.status(400).json({error: 'Batch file must be between 1 byte and 12 MB.'});
      return;
    }
    const result = await createCaptureBatchFromUpload({
      sourceType: parsed.data.sourceType,
      sourceLabel: parsed.data.sourceLabel,
      fileName: parsed.data.fileName,
      mimeType: parsed.data.mimeType,
      buffer,
      splitMode: parsed.data.splitMode,
      pageRanges: parsed.data.pageRanges,
      pagesPerDoc: parsed.data.pagesPerDoc,
      runOcr: parsed.data.runOcr,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Batch capture failed'});
  }
});

app.post('/api/v1/dms/capture/watch-scan', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const result = await ingestFromWatchedFolder({
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Watched folder scan failed'});
  }
});

// Inbound Email/Fax/Scanner Webhook (requires configured DMS_INGEST_TOKEN header)
app.post('/api/v1/dms/capture/ingest-webhook', withSeed, async (req, res) => {
  const configuredToken = (process.env['DMS_INGEST_TOKEN'] || '').trim();
  const providedToken = String(req.header('x-dms-ingest-token') || '').trim();
  if (!configuredToken || !providedToken || providedToken !== configuredToken) {
    res.status(401).json({error: 'Invalid or unconfigured DMS ingest webhook token.'});
    return;
  }
  const parsed = z
    .object({
      sourceLabel: z.string().max(160).optional(),
      fileName: z.string().min(1).max(200),
      mimeType: z.string().min(3).max(80),
      fileDataBase64: z.string().min(16),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid webhook payload'});
    return;
  }
  try {
    const buffer = Buffer.from(
      parsed.data.fileDataBase64.replace(/^data:[^;]+;base64,/, '').trim(),
      'base64',
    );
    const result = await createCaptureBatchFromUpload({
      sourceType: 'EMAIL_INBOX',
      sourceLabel: parsed.data.sourceLabel || 'Inbound Email/Fax Webhook',
      fileName: parsed.data.fileName,
      mimeType: parsed.data.mimeType,
      buffer,
      splitMode: 'SEPARATOR_AUTO',
      runOcr: false,
      actorName: 'Inbound Capture Gateway',
      actorEmail: 'capture-gateway@opes.local',
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Webhook ingestion failed'});
  }
});

// Authenticated Inbound Email/Fax Simulator (lets HIM clerks test separator-sheet ingestion from UI)
app.post('/api/v1/dms/capture/simulate-inbound', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const {PDFDocument, StandardFonts, rgb} = await import('pdf-lib');
    const pdf = await PDFDocument.create();
    const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const fontReg = await pdf.embedFont(StandardFonts.Helvetica);

    const p1 = pdf.addPage([595, 842]);
    p1.drawText('OPES HEALTH DMS - BARCODE SEPARATOR COVER SHEET', {x: 42, y: 760, size: 14, font: fontBold, color: rgb(0.06, 0.16, 0.26)});
    p1.drawText('OPES-SEP|ER|SCANNED_CONSENT|MRN-2025-1001', {x: 42, y: 720, size: 12, font: fontBold});
    const p2 = pdf.addPage([595, 842]);
    p2.drawText('INBOUND FAX: SIGNED EMERGENCY PROCEDURE CONSENT', {x: 42, y: 760, size: 13, font: fontBold});
    p2.drawText('Patient MRN: MRN-2025-1001 | Received via Hospital eFax Gateway', {x: 42, y: 730, size: 10, font: fontReg});

    const p3 = pdf.addPage([595, 842]);
    p3.drawText('OPES HEALTH DMS - BARCODE SEPARATOR COVER SHEET', {x: 42, y: 760, size: 14, font: fontBold, color: rgb(0.06, 0.16, 0.26)});
    p3.drawText('OPES-SEP|LAB|LAB_REPORT|MRN-2025-1002', {x: 42, y: 720, size: 12, font: fontBold});
    const p4 = pdf.addPage([595, 842]);
    p4.drawText('INBOUND EMAIL ATTACHMENT: EXTERNAL REFERENCE LAB PANEL', {x: 42, y: 760, size: 13, font: fontBold});
    p4.drawText('Patient MRN: MRN-2025-1002 | Received via Inbound Clinical Mailer', {x: 42, y: 730, size: 10, font: fontReg});

    const buffer = Buffer.from(await pdf.save());
    const result = await createCaptureBatchFromUpload({
      sourceType: 'EMAIL_INBOX',
      sourceLabel: 'Inbound Email/eFax Gateway (Auto-Split Test)',
      fileName: `efax-bundle-${Date.now()}.pdf`,
      mimeType: 'application/pdf',
      buffer,
      splitMode: 'SEPARATOR_AUTO',
      runOcr: false,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Inbound simulation failed'});
  }
});

app.get('/api/v1/dms/capture/items/:id/preview', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid capture item ID'});
    return;
  }
  try {
    const bin = await getCaptureItemBinary(id);
    if (!bin) {
      res.status(404).json({error: 'Capture item binary not found'});
      return;
    }
    res.setHeader('Content-Type', bin.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${bin.fileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(bin.buffer);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Preview failed'});
  }
});

app.post('/api/v1/dms/capture/items/:id/index', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid capture item ID'});
    return;
  }
  const parsed = z
    .object({
      title: z.string().min(1).max(200),
      departmentCode: z.string().min(1).max(20),
      category: z.string().min(1).max(40),
      patientMrn: z.string().max(60).default(''),
      patientName: z.string().max(160).default(''),
      tags: z.array(z.string().max(40)).max(12).optional(),
      binderId: z.number().int().positive().nullable().optional(),
      retentionYears: z.number().int().min(1).max(30).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid indexing metadata', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const result = await indexCaptureQueueItemToVault({
      itemId: id,
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Unable to index capture item'});
  }
});

app.post('/api/v1/dms/capture/items/:id/reject', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid capture item ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const ok = await rejectCaptureQueueItem({
      itemId: id,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.json({rejected: ok});
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Reject failed'});
  }
});

// E. Pillars 3 & 4 — Vault Binary Versioning, PDF Studio (Split/Merge/Rotate/Stamp/Annotate) & Visual Burn-In Redaction
app.get('/api/v1/dms/vault/:id/versions', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vault file ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const acl = await checkResourceAclAccess({
      resourceType: 'VAULT_FILE',
      resourceId: id,
      viewer: {email: user.email, role: user.role},
    });
    if (!acl.allowed) {
      res.status(403).json({error: acl.reason || 'Access denied by ACL policy.'});
      return;
    }
    const versions = await listVaultFileVersions(id);
    res.json({versions});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to list versions'});
  }
});

app.post('/api/v1/dms/vault/:id/versions', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vault file ID'});
    return;
  }
  const parsed = z
    .object({
      fileName: z.string().min(1).max(200),
      mimeType: z.string().min(3).max(80),
      fileDataBase64: z.string().min(16),
      changeNote: z.string().max(300).default('Uploaded new revision'),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid version upload payload'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!(await requireResourceAcl(res, user, 'VAULT_FILE', id, 'EDIT'))) return;
    const buffer = Buffer.from(
      parsed.data.fileDataBase64.replace(/^data:[^;]+;base64,/, '').trim(),
      'base64',
    );
    const version = await uploadNewVaultFileVersion({
      vaultFileId: id,
      buffer,
      fileName: parsed.data.fileName,
      mimeType: parsed.data.mimeType,
      changeNote: parsed.data.changeNote,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json({version});
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Version upload failed'});
  }
});

app.get(
  '/api/v1/dms/vault/:id/versions/:versionNumber/download',
  withSeed,
  requireAuth,
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const versionNumber = Number(req.params['versionNumber']);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(versionNumber) || versionNumber <= 0) {
      res.status(400).json({error: 'Invalid version download request'});
      return;
    }
    try {
      const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const acl = await checkResourceAclAccess({
        resourceType: 'VAULT_FILE',
        resourceId: id,
        viewer: {email: user.email, role: user.role},
      });
      if (!acl.allowed) {
        res.status(403).json({error: acl.reason || 'Access denied by ACL policy.'});
        return;
      }
      const bin = await getVaultVersionBinary(id, versionNumber);
      if (!bin) {
        res.status(404).json({error: 'Version binary not found'});
        return;
      }
      const safeName = bin.fileName.replace(/["\r\n]/g, '_');
      res.setHeader('Content-Type', bin.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="v${versionNumber}-${safeName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(bin.buffer);
    } catch (error) {
      res.status(500).json({error: error instanceof Error ? error.message : 'Download failed'});
    }
  },
);

app.post(
  '/api/v1/dms/vault/:id/versions/:versionNumber/restore',
  withSeed,
  requireAuth,
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const versionNumber = Number(req.params['versionNumber']);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(versionNumber) || versionNumber <= 0) {
      res.status(400).json({error: 'Invalid restore parameters'});
      return;
    }
    try {
      const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!(await requireResourceAcl(res, user, 'VAULT_FILE', id, 'EDIT'))) return;
      const version = await restoreVaultFileVersion({
        vaultFileId: id,
        versionNumber,
        actorName: user.displayName || user.email,
        actorEmail: user.email,
      });
      res.json({version});
    } catch (error) {
      res.status(400).json({error: error instanceof Error ? error.message : 'Restore failed'});
    }
  },
);

app.get('/api/v1/dms/vault/:id/pages', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vault file ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const acl = await checkResourceAclAccess({
      resourceType: 'VAULT_FILE',
      resourceId: id,
      viewer: {email: user.email, role: user.role},
    });
    if (!acl.allowed) {
      res.status(403).json({error: acl.reason || 'Access denied by ACL policy.'});
      return;
    }
    const info = await inspectVaultFilePages(id);
    res.json(info);
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Unable to inspect PDF pages'});
  }
});

app.post('/api/v1/dms/vault/:id/pdf-edit', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vault file ID'});
    return;
  }
  const parsed = z
    .object({
      pageOrder: z.array(z.number().int().min(0)).optional(),
      rotations: z.record(z.string(), z.number().int()).optional(),
      stamps: z
        .array(
          z.object({
            pageIndex: z.number().int().min(-1),
            text: z.string().min(1).max(60),
            subtext: z.string().max(80).optional(),
            xPct: z.number().optional(),
            yPct: z.number().optional(),
            color: z.enum(['RED', 'NAVY', 'EMERALD', 'SLATE']).optional(),
          }),
        )
        .optional(),
      annotations: z
        .array(
          z.object({
            pageIndex: z.number().int().min(0),
            text: z.string().min(1).max(180),
            xPct: z.number(),
            yPct: z.number(),
            author: z.string().max(80).optional(),
          }),
        )
        .optional(),
      changeNote: z.string().max(300).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid PDF Studio edit payload', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!(await requireResourceAcl(res, user, 'VAULT_FILE', id, 'EDIT'))) return;
    const rotationsNum: Record<number, number> = {};
    if (parsed.data.rotations) {
      for (const [k, v] of Object.entries(parsed.data.rotations)) {
        const idx = Number(k);
        if (Number.isInteger(idx)) rotationsNum[idx] = v;
      }
    }
    const version = await applyPdfStudioEditsToVaultFile({
      vaultFileId: id,
      pageOrder: parsed.data.pageOrder,
      rotations: rotationsNum,
      stamps: parsed.data.stamps,
      annotations: parsed.data.annotations,
      changeNote: parsed.data.changeNote,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json({version});
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'PDF Studio edit failed'});
  }
});

app.post('/api/v1/dms/vault/:id/pdf-split', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vault file ID'});
    return;
  }
  const parsed = z
    .object({
      pageRangeExpr: z.string().min(1).max(60),
      newTitle: z.string().max(200).optional().default(''),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid split range'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!(await requireResourceAcl(res, user, 'VAULT_FILE', id, 'VIEW'))) return;
    const created = await splitVaultFileToNewVaultItem({
      vaultFileId: id,
      pageRangeExpr: parsed.data.pageRangeExpr,
      newTitle: parsed.data.newTitle,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json(created);
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'PDF split failed'});
  }
});

app.post('/api/v1/dms/vault/merge', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      vaultFileIds: z.array(z.number().int().positive()).min(2).max(20),
      title: z.string().min(1).max(200),
      departmentCode: z.string().max(20).optional(),
      patientMrn: z.string().max(60).optional(),
      patientName: z.string().max(160).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Select at least 2 Vault files to merge'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    for (const vfId of parsed.data.vaultFileIds) {
      if (!(await requireResourceAcl(res, user, 'VAULT_FILE', vfId, 'VIEW'))) return;
    }
    const merged = await mergeVaultFilesIntoNewPdf({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json(merged);
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'PDF merge failed'});
  }
});

app.post('/api/v1/dms/vault/bulk', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      vaultFileIds: z.array(z.number().int().positive()).min(1).max(100),
      action: z.enum(['ADD_TAGS', 'SET_LEGAL_HOLD', 'RELEASE_LEGAL_HOLD', 'ROUTE_TO_ROLE']),
      tags: z.array(z.string().max(40)).max(12).optional(),
      reason: z.string().max(300).optional(),
      targetRole: z.string().max(40).optional(),
      slaHours: z.number().int().min(1).max(720).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid bulk Vault action payload', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const result = await bulkUpdateVaultFiles({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.json({result});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Bulk Vault action failed';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.post('/api/v1/dms/vault/:id/visual-redact', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vault file ID'});
    return;
  }
  const parsed = z
    .object({
      boxes: z
        .array(
          z.object({
            pageIndex: z.number().int().min(0),
            xPct: z.number().min(0).max(100),
            yPct: z.number().min(0).max(100),
            widthPct: z.number().min(0.5).max(100),
            heightPct: z.number().min(0.5).max(100),
            label: z.string().max(40).optional(),
          }),
        )
        .min(1)
        .max(100),
      flattenedPages: z
        .array(
          z.object({
            pageIndex: z.number().int().min(0),
            pngBase64: z.string().min(32),
          }),
        )
        .max(50)
        .optional(),
      recipientName: z.string().min(1).max(160),
      recipientOrg: z.string().max(160).optional(),
      purpose: z.string().max(40).default('LEGAL'),
      saveToVault: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Draw at least one redaction box and specify recipient', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const acl = await checkResourceAclAccess({
      resourceType: 'VAULT_FILE',
      resourceId: id,
      viewer: {email: user.email, role: user.role},
    });
    if (!acl.allowed) {
      res.status(403).json({error: acl.reason || 'Access denied by ACL policy.'});
      return;
    }
    const result = await burnInVaultRedactionsAndIssueRoi({
      vaultFileId: id,
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Visual burn-in redaction failed'});
  }
});

// F. Pillar 5 — Automated Retention Disposition & Certificates of Destruction
app.get('/api/v1/dms/disposition', withSeed, requireAuth, async (_req, res) => {
  try {
    const requests = await listDispositionRequests();
    res.json({requests});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load disposition queue'});
  }
});

app.post('/api/v1/dms/disposition/scan', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const summary = await scanEligibleForDisposition({
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.json({summary});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Disposition scan failed';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.post('/api/v1/dms/disposition', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      targetType: z.enum(['DOCUMENT', 'VAULT_FILE']),
      targetId: z.number().int().positive(),
      reason: z.string().max(300).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid disposition request'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const request = await createDispositionRequest({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.status(201).json({request});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to queue disposition';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.post('/api/v1/dms/disposition/:id/approve', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid disposition request ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const request = await approveDispositionStep({
      requestId: id,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.json({request});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Approval failed';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.post('/api/v1/dms/disposition/:id/cancel', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid disposition request ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const cancelled = await cancelDispositionRequest({
      requestId: id,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.json({cancelled});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Cancellation failed';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

// G. Pillar 6 — Event-Driven Routing Rules & SLA Escalations
app.get('/api/v1/dms/routing/rules', withSeed, requireAuth, async (_req, res) => {
  try {
    const rules = await listRoutingRules();
    res.json({rules});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load routing rules'});
  }
});

app.post('/api/v1/dms/routing/rules', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      name: z.string().min(2).max(160),
      triggerEvent: z.enum([
        'VAULT_UPLOAD',
        'DOCUMENT_CREATED',
        'DOCUMENT_SUBMITTED',
        'CONTRACT_EXPIRING',
        'CAPTURE_UNINDEXED',
      ]),
      conditionDept: z.string().max(20).optional(),
      conditionCategory: z.string().max(40).optional(),
      conditionTag: z.string().max(60).optional(),
      conditionMissingMrn: z.boolean().optional(),
      slaHours: z.number().int().min(1).max(720).optional(),
      actionType: z.enum([
        'ROUTE_TO_QUEUE',
        'AUTO_TAG',
        'AUTO_RESTRICT',
        'CREATE_ESCALATION_TASK',
        'NOTIFY_ROLE',
      ]),
      actionTarget: z.string().min(1).max(40),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid routing rule payload', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const rule = await createRoutingRule({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.status(201).json({rule});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to create rule';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.patch('/api/v1/dms/routing/rules/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  const parsed = z.object({isActive: z.boolean()}).safeParse(req.body);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    res.status(400).json({error: 'Invalid request'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const updated = await toggleRoutingRule({id, isActive: parsed.data.isActive, actorRole: user.role});
    res.json({updated});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to update rule';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.get('/api/v1/dms/routing/tasks', withSeed, requireAuth, async (req, res) => {
  try {
    const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
    const tasks = await listRoutingTasks(status);
    res.json({tasks});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load routing tasks'});
  }
});

app.post('/api/v1/dms/routing/tasks/:id/complete', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid task ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const completed = await completeRoutingTask({
      id,
      notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.json({completed});
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Unable to complete task'});
  }
});

app.post('/api/v1/dms/routing/evaluate', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const summary = await evaluateRoutingSlaAndRules({
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.json({summary});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'SLA evaluation failed'});
  }
});

// H. Pillar 7 — M-Files Saved Metadata Views, Per-Resource ACLs & Cross-Document Links
app.get('/api/v1/dms/saved-views', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const views = await listSavedMetadataViews(user.email);
    res.json({views});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load saved views'});
  }
});

app.post('/api/v1/dms/saved-views', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      name: z.string().min(2).max(140),
      description: z.string().max(300).optional(),
      entityType: z.enum(['ALL', 'DOCUMENTS', 'VAULT_FILES', 'POLICIES']).default('ALL'),
      filtersJson: z
        .object({
          departmentCode: z.string().max(20).optional(),
          status: z.string().max(40).optional(),
          category: z.string().max(40).optional(),
          tag: z.string().max(60).optional(),
          legalHoldOnly: z.boolean().optional(),
          requiresCosignOnly: z.boolean().optional(),
          expiringWithinDays: z.number().int().min(1).max(365).optional(),
          query: z.string().max(120).optional(),
        })
        .default({}),
      isShared: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid saved view', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const view = await createSavedMetadataView({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json({view});
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Unable to create saved view'});
  }
});

app.delete('/api/v1/dms/saved-views/:id', withSeed, requireAuth, async (req, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid view ID'});
    return;
  }
  const deleted = await deleteSavedMetadataView(id);
  res.json({deleted});
});

app.get('/api/v1/dms/saved-views/:id/run', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid view ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const result = await executeSavedMetadataView({
      viewId: id,
      viewer: {email: user.email, role: user.role},
    });
    res.json(result);
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Failed to run saved view'});
  }
});

app.get('/api/v1/dms/acls', withSeed, requireAuth, async (req, res) => {
  try {
    const resourceType =
      req.query['resourceType'] === 'DOCUMENT' ||
      req.query['resourceType'] === 'VAULT_FILE' ||
      req.query['resourceType'] === 'BINDER'
        ? req.query['resourceType']
        : undefined;
    const resourceId = req.query['resourceId'] ? Number(req.query['resourceId']) : undefined;
    const acls = await listResourceAcls(resourceType, resourceId);
    res.json({acls});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load ACLs'});
  }
});

app.post('/api/v1/dms/acls', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      resourceType: z.enum(['DOCUMENT', 'VAULT_FILE', 'BINDER']),
      resourceId: z.number().int().positive(),
      granteeType: z.enum(['USER_EMAIL', 'ROLE']),
      granteeValue: z.string().min(2).max(160),
      permission: z.enum(['VIEW', 'EDIT', 'ADMIN', 'DENY']),
      isRestrictedMode: z.boolean().optional(),
      expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
      reason: z.string().max(300).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid ACL payload', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const acl = await grantResourceAcl({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.status(201).json({acl});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to grant ACL';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.delete('/api/v1/dms/acls/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid ACL ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const revoked = await revokeResourceAcl({
      id,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.json({revoked});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to revoke ACL';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.get('/api/v1/dms/links', withSeed, requireAuth, async (req, res) => {
  try {
    const sourceType =
      req.query['sourceType'] === 'DOCUMENT' || req.query['sourceType'] === 'VAULT_FILE'
        ? req.query['sourceType']
        : undefined;
    const sourceId = req.query['sourceId'] ? Number(req.query['sourceId']) : undefined;
    const links = await listDocumentLinks(
      sourceType && sourceId ? {sourceType, sourceId} : undefined,
    );
    res.json({links});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load document links'});
  }
});

app.post('/api/v1/dms/links', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      sourceType: z.enum(['DOCUMENT', 'VAULT_FILE']),
      sourceId: z.number().int().positive(),
      targetType: z.enum(['DOCUMENT', 'VAULT_FILE']),
      targetId: z.number().int().positive(),
      relationType: z.enum([
        'REFERS_TO',
        'SUPPORTS',
        'SUPERSEDES',
        'CONSENT_FOR',
        'ATTACHMENT_OF',
        'COUNTER_REFERRAL',
      ]),
      notes: z.string().max(300).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid link payload', issues: parsed.error.issues});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const link = await createDocumentLink({
      ...parsed.data,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json({link});
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Unable to create document link'});
  }
});

app.delete('/api/v1/dms/links/:id', withSeed, requireAuth, async (req, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid link ID'});
    return;
  }
  const deleted = await deleteDocumentLink(id);
  res.json({deleted});
});

// I. Pillar 8 — X.509 / PKI Cryptographic PDF Signing & Offline/Online Verification
app.get('/api/v1/dms/pki/certificate', withSeed, async (_req, res) => {
  try {
    const certificate = await getPublicPkiCertificateInfo();
    res.json({certificate});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load PKI certificate'});
  }
});

app.get('/api/v1/dms/pki/certificates', withSeed, async (_req, res) => {
  try {
    const certificates = await listPkiCertificatesHistory();
    res.json({certificates});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load PKI CA history'});
  }
});

app.post('/api/v1/dms/pki/rotate', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const certificate = await rotateHospitalPkiCaWithAudit({
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
      commonName: typeof req.body?.commonName === 'string' ? req.body.commonName : undefined,
    });
    res.status(201).json({certificate});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'PKI CA rotation failed';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.post('/api/v1/dms/pki/sign-vault/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid vault file ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!(await requireResourceAcl(res, user, 'VAULT_FILE', id, 'EDIT'))) return;
    const result = await signVaultFileWithPki({
      vaultFileId: id,
      reason: typeof req.body?.reason === 'string' ? req.body.reason : 'Official Hospital PKI Seal',
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.status(201).json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'PKI signing failed';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.post('/api/v1/dms/pki/sign-document/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!(await requireResourceAcl(res, user, 'DOCUMENT', id, 'EDIT'))) return;
    const result = await signDocumentRecordWithPki({
      documentId: id,
      reason: typeof req.body?.reason === 'string' ? req.body.reason : 'Official Clinical Record PKI Attestation',
      actorName: user.displayName || user.email,
      actorEmail: user.email,
      actorRole: user.role,
    });
    res.status(201).json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'PKI signing failed';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

app.post('/api/v1/dms/pki/verify', withSeed, publicVerifyLimiter, async (req, res) => {
  const parsed = z.object({pdfBase64: z.string().min(32)}).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Please upload a valid PDF payload to verify.'});
    return;
  }
  try {
    const cleanB64 = parsed.data.pdfBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.byteLength > 12 * 1024 * 1024) {
      res.status(400).json({error: 'PDF exceeds 12 MB limit.'});
      return;
    }
    const result = await verifySignedPdfBuffer(buffer);
    res.json({verification: result});
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Verification failed'});
  }
});

app.use(createAdminPlatformRouter(withSeed, publicVerifyLimiter, staffAuthLimiter));
app.use(createClinicalOpsRouter(withSeed, publicVerifyLimiter));
app.use(createDoctorHealthRouter(withSeed));
app.use(createEnterpriseSuiteRouter(withSeed));
app.use(createSeoAndPublicRouter(withSeed));

const httpServer = http.createServer(app);
const collabWss = attachCollaborationServer(httpServer);

// Global JSON parse & unhandled error middleware (avoids HTML/stack traces on API clients)
app.use(
  (
    err: unknown,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const syntaxErr = err as {type?: string; status?: number};
    if (syntaxErr?.type === 'entity.parse.failed' || syntaxErr?.status === 400) {
      res.status(400).json({error: 'Invalid JSON request payload.'});
      return;
    }
    console.error(`Unhandled error on ${req.method} ${req.originalUrl}:`, err);
    res.status(500).json({error: 'Internal server error.'});
  },
);

async function start() {
  app.use('/api', (_req, res) => {
    res.status(404).json({error: 'API endpoint not found'});
  });

  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const disableHmr = process.env['DISABLE_HMR'] === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: disableHmr ? false : {server: httpServer},
        ws: disableHmr ? false : {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexHtmlPath)) {
      console.warn(
        `[Opes Health DMS] Production build missing at "${distPath}". Run "npm run build" before starting in production.`,
      );
    }
    app.use(express.static(distPath));
    app.get('*', async (req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(503).send('Application bundle missing. Run "npm run build" first.');
        return;
      }
      try {
        const baseHtml = fs.readFileSync(indexHtmlPath, 'utf8');
        const configured = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
        const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0]?.trim() || 'https';
        const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0]?.trim() || 'localhost:3000';
        const origin = configured && /^https?:\/\//i.test(configured) ? configured : `${proto}://${host}`;
        const seoHtml = await injectRouteSeoHtml(baseHtml, req.originalUrl, origin);
        res.type('text/html; charset=utf-8').send(seoHtml);
      } catch {
        res.sendFile(indexHtmlPath);
      }
    });
  }

  const port = Number(process.env['PORT'] ?? 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Opes Health DMS server listening on http://0.0.0.0:${port}`);
  });

  // Enterprise DMS Background Automation Daemons (Watched-Folder Scanner + SLA Escalation Engine)
  let watchedPollTimer: NodeJS.Timeout | null = null;
  let slaSweepTimer: NodeJS.Timeout | null = null;
  let watchedPollBusy = false;
  let slaSweepBusy = false;

  if (dmsSchedulerStatus.enabled) {
    const runWatchedPoll = async () => {
      if (watchedPollBusy) return;
      watchedPollBusy = true;
      try {
        await ensureSeeded();
        const res = await ingestFromWatchedFolder({
          actorName: 'DMS Watched-Folder Daemon',
          actorEmail: 'daemon@opeshealthsystems.org',
        });
        dmsSchedulerStatus.lastWatchedPollAt = new Date().toISOString();
        dmsSchedulerStatus.lastWatchedIngestedCount = res.filesIngested;
      } catch (err) {
        console.warn('[DMS Scheduler] Watched-folder poll skipped:', err instanceof Error ? err.message : err);
      } finally {
        watchedPollBusy = false;
      }
    };

    const runSlaSweep = async () => {
      if (slaSweepBusy) return;
      slaSweepBusy = true;
      try {
        await ensureSeeded();
        const res = await evaluateRoutingSlaAndRules({
          actorName: 'DMS SLA Escalation Daemon',
          actorEmail: 'daemon@opeshealthsystems.org',
        });
        dmsSchedulerStatus.lastSlaSweepAt = new Date().toISOString();
        dmsSchedulerStatus.lastSlaEscalatedCount = res.escalatedCount;
      } catch (err) {
        console.warn('[DMS Scheduler] SLA escalation sweep skipped:', err instanceof Error ? err.message : err);
      } finally {
        slaSweepBusy = false;
      }
    };

    watchedPollTimer = setInterval(() => {
      void runWatchedPoll();
    }, dmsSchedulerStatus.watchedFolderIntervalSec * 1000);
    watchedPollTimer.unref();

    slaSweepTimer = setInterval(() => {
      void runSlaSweep();
    }, dmsSchedulerStatus.slaSweepIntervalSec * 1000);
    slaSweepTimer.unref();
  }

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Opes Health DMS] Received ${signal}. Shutting down gracefully...`);
    if (watchedPollTimer) clearInterval(watchedPollTimer);
    if (slaSweepTimer) clearInterval(slaSweepTimer);
    for (const client of collabWss.clients) {
      client.close(1001, 'Server shutting down');
    }
    collabWss.close();
    httpServer.close(async () => {
      try {
        await pool.end();
      } catch (err) {
        console.error('Error closing PostgreSQL pool:', err);
      }
      process.exit(0);
    });
    setTimeout(() => {
      process.exit(1);
    }, 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('Failed to start Opes Health DMS server:', err);
  process.exit(1);
});
