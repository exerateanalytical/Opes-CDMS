/**
 * @module server/routes/core-platform-routes — Health, OpenAPI, QR, Staff Auth, Accounts, Patients, Registers, Search, Branding & Catalog
 */
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import QRCode from 'qrcode';
import {z} from 'zod';
import {pool} from '../../db/index.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {attachCollaborationServer, broadcastToDocument} from '../collab.ts';
import {suggestFormFieldValues} from '../gemini.ts';
import {
  buildCanonicalExport,
  buildErpCsvExport,
  buildFhirBundle,
  buildFlatCsv,
  buildHl7v2Message,
} from '../interoperability.ts';
import {buildOpenApiSpec, SPRING_BOOT_MODULES, SPRING_BOOT_SNIPPET} from '../openapi.ts';
import {createAdminPlatformRouter} from '../admin-platform-routes.ts';
import {createClinicalOpsRouter, extractRequestedTenantId} from '../clinical-ops-routes.ts';
import {resolveCampusFilter} from '../clinical-ops-service.ts';
import {createDoctorHealthRouter} from '../doctor-health-routes.ts';
import {queueFhirPushForDocument} from '../health-network-service.ts';
import {createEnterpriseSuiteRouter} from '../enterprise-suite-routes.ts';
import {createSeoAndPublicRouter, injectRouteSeoHtml} from '../seo-routes.ts';
import {
  getCpanelOpsSettings,
  recordFailedLoginAttempt,
  recordStaffSession,
} from '../cpanel-ops-service.ts';
import {appendChainedAuditEvent} from '../audit-chain.ts';
import {verifyStaffSessionToken} from '../staff-auth.ts';
import {
  deleteCampusBrandingOverride,
  listCampusBrandingSlugs,
} from '../repository.ts';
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
} from '../repository.ts';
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
} from '../../shared/permissions.ts';
import {
  authenticateDemoLogin,
  authenticateStaffLogin,
  authenticateStaffPinSwitch,
  provisionStaffCredential,
  setOwnWardPin,
} from '../staff-repository.ts';
import {ensureSeeded} from '../seed.ts';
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
} from '../ops-repository.ts';
import {
  ALLOWED_VAULT_MIMES,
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
} from '../dms-repository.ts';
import {sealUnchainedAuditEvents, verifyAuditHashChain} from '../audit-chain.ts';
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
} from '../enterprise-dms-repository.ts';
import {getStoredObjectBuffer} from '../object-storage.ts';
import {getPublicPkiCertificateInfo, verifySignedPdfBuffer} from '../pki-signer.ts';

import {
  SAFE_INLINE_MIMES,
  accountUpdateSchema,
  aiSuggestLimiter,
  aiSuggestSchema,
  brandingSchema,
  commentSchema,
  createDocumentSchema,
  dmsSchedulerStatus,
  enforceRecordTenantBoundary,
  escapeCsvCell,
  filterListByAcl,
  isAllowedSensitiveDoc,
  publicVerifyLimiter,
  requireResourceAcl,
  safeImageUrl,
  sanitizeUserProfile,
  staffAuthLimiter,
  updateDocumentSchema,
  withSeed,
} from './route-context.ts';


/**
 * Mounts the server/routes/core-platform-routes — Health, OpenAPI, QR, Staff Auth, Accounts, Patients, Registers, Search, Branding & Catalog Express router.
 */
export function createCorePlatformRouter(): express.Router {
  const router = express.Router();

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

router.get('/api/v1/health', handleHealthCheck);
router.get('/api/health', handleHealthCheck);
router.get('/healthz', handleHealthCheck);

// OpenAPI 3.1 Contract & Spring Boot Reference
router.get('/api/v1/openapi.json', (req, res) => {
  const host = req.get('host');
  const proto = req.protocol;
  res.json(buildOpenApiSpec(host ? `${proto}://${host}` : '/'));
});

router.get('/api/v1/architecture', (_req, res) => {
  res.json({
    pattern: 'API-First Modular Monolith (Domain-Driven Design)',
    activeRuntime: 'Node.js / Express + Cloud SQL PostgreSQL + Drizzle ORM + WebSockets',
    springBootModules: SPRING_BOOT_MODULES,
    springBootControllerExample: SPRING_BOOT_SNIPPET,
  });
});

// QR Code SVG Renderer
router.get('/api/v1/qr', publicVerifyLimiter, async (req, res) => {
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
function trackIssuedSession(token: string | undefined, authType: string, req: express.Request) {
  if (!token) return;
  const payload = verifyStaffSessionToken(token);
  if (!payload?.jti) return;
  void recordStaffSession({
    jti: payload.jti,
    userUid: payload.uid,
    userEmail: payload.email,
    userName: payload.name,
    userRole: payload.role,
    authType,
    ipAddress: req.ip || String(req.headers['x-forwarded-for'] || '').split(',')[0] || '',
    userAgent: String(req.headers['user-agent'] || ''),
    expiresAt: new Date(payload.exp * 1000),
  });
}

router.post('/api/v1/auth/staff-login', staffAuthLimiter, withSeed, async (req, res) => {
  const rawBody =
    req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const normalizedBody = {
    identifier: rawBody['identifier'] ?? rawBody['email'],
    password: rawBody['password'],
  };
  const parsed = z
    .object({
      identifier: z.string().trim().min(2).max(160),
      password: z.string().min(4).max(128),
    })
    .safeParse(normalizedBody);
  if (!parsed.success) {
    res.status(400).json({error: 'Enter your Staff ID or Email and password.'});
    return;
  }
  try {
    const auth = await authenticateStaffLogin(parsed.data);
    if (!auth) {
      void recordFailedLoginAttempt({
        identifier: parsed.data.identifier,
        ipAddress: req.ip || String(req.headers['x-forwarded-for'] || '').split(',')[0] || '',
        userAgent: String(req.headers['user-agent'] || ''),
        authChannel: 'PASSWORD',
        reason: 'INVALID_CREDENTIALS',
      });
      res.status(401).json({error: 'Invalid Staff ID / Email or password, or account disabled.'});
      return;
    }
    if ('token' in auth && typeof auth.token === 'string') {
      trackIssuedSession(auth.token, 'staff-password', req);
    }
    res.json(auth);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to sign in.'});
  }
});

router.post('/api/v1/auth/staff-pin-login', staffAuthLimiter, withSeed, async (req, res) => {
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
      void recordFailedLoginAttempt({
        identifier: parsed.data.identifier,
        ipAddress: req.ip || String(req.headers['x-forwarded-for'] || '').split(',')[0] || '',
        userAgent: String(req.headers['user-agent'] || ''),
        authChannel: 'PIN',
        reason: 'INVALID_PIN',
      });
      res.status(401).json({error: 'Invalid Username / Staff ID or PIN, or account disabled.'});
      return;
    }
    trackIssuedSession(auth.token, 'pin-switch', req);
    res.json(auth);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to sign in with PIN.'});
  }
});

router.post('/api/v1/auth/demo-login', staffAuthLimiter, withSeed, async (req, res) => {
  const parsed = z
    .object({
      role: z.enum([
        'ADMIN',
        'PHYSICIAN',
        'NURSE',
        'EXECUTIVE',
        'PRINCIPAL_INVESTIGATOR',
        'CRA_MONITOR',
        'DATA_MANAGER',
        'REGULATORY_INSPECTOR',
        'API_DEVELOPER',
      ]),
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
    trackIssuedSession(auth.token, 'demo', req);
    res.json(auth);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to start demo session.'});
  }
});

router.post('/api/v1/auth/pin-switch', staffAuthLimiter, withSeed, requireAuth, async (req: AuthRequest, res) => {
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
      void recordFailedLoginAttempt({
        identifier: parsed.data.identifier,
        ipAddress: req.ip || String(req.headers['x-forwarded-for'] || '').split(',')[0] || '',
        userAgent: String(req.headers['user-agent'] || ''),
        authChannel: 'PIN',
        reason: 'INVALID_WARD_PIN',
      });
      res.status(401).json({error: 'Invalid Staff ID / Email or Ward PIN.'});
      return;
    }
    trackIssuedSession(auth.token, 'pin-switch', req);
    res.json(auth);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to switch ward user.'});
  }
});

router.post('/api/v1/auth/pin', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/me', requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/account', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.put('/api/v1/account', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/admin/users', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.put('/api/v1/admin/users/:id/role', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.post('/api/v1/staff/credentials', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/queue', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/patients', withSeed, requireAuth, async (req, res) => {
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
router.get('/api/v1/patients/:mrn/dossier', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/registers/summary', withSeed, requireAuth, async (req, res) => {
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
router.get('/api/v1/registers/dhis2-export', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/patients', withSeed, requireAuth, async (req: AuthRequest, res) => {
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


router.delete('/api/v1/patients/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/search', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.post('/api/v1/ai/suggest-fields', withSeed, requireAuth, aiSuggestLimiter, async (req: AuthRequest, res) => {
  const started = Date.now();
  try {
    const ops = await getCpanelOpsSettings();
    if (ops.featureFlags['aiAssistEnabled'] === false) {
      res.status(403).json({
        error: 'AI Assist is currently disabled by administrator policy.',
        code: 'AI_ASSIST_DISABLED',
      });
      return;
    }
  } catch {
    res.status(503).json({error: 'Unable to verify AI governance policy settings.'});
    return;
  }
  const parsed = aiSuggestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid suggestion request', issues: parsed.error.issues});
    return;
  }
  const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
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
    await appendChainedAuditEvent({
      templateCode: template.code,
      action: 'AI_GOVERNANCE_ASSIST',
      actorName: actor.displayName || actor.email,
      actorEmail: actor.email,
      details: {
        feature: 'FIELD_SUGGESTIONS',
        model: 'gemini-helium',
        store: false,
        status: 'SUCCESS',
        durationMs: Date.now() - started,
        suggestionsCount: suggestions.length,
        humanReviewRequired: true,
      },
    }).catch(() => undefined);
    res.json({suggestions});
  } catch (error) {
    await appendChainedAuditEvent({
      templateCode: parsed.data.templateCode,
      action: 'AI_GOVERNANCE_ASSIST',
      actorName: actor.displayName || actor.email,
      actorEmail: actor.email,
      details: {
        feature: 'FIELD_SUGGESTIONS',
        model: 'gemini-helium',
        store: false,
        status: 'ERROR',
        durationMs: Date.now() - started,
        humanReviewRequired: true,
      },
    }).catch(() => undefined);
    console.error('AI suggestion error:', error);
    const message = error instanceof Error ? error.message : 'Unable to generate field suggestions';
    res.status(502).json({error: message});
  }
});

// Hospital Letterhead & Per-Campus Branding
router.get('/api/v1/branding/campuses', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!canEditBranding(actor.role)) {
      res.status(403).json({error: 'Administrator privileges required.'});
      return;
    }
    const profiles = await listCampusBrandingSlugs();
    res.json({profiles});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to list campus brandings'});
  }
});

router.get('/api/v1/branding', withSeed, async (req, res) => {
  try {
    const rawTid = typeof req.query['tenantId'] === 'string' ? Number(req.query['tenantId']) : NaN;
    const tenantId = Number.isInteger(rawTid) && rawTid > 0 ? rawTid : null;
    const branding = await getHospitalBranding(tenantId);
    res.json({branding, tenantId});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load hospital branding'});
  }
});

router.put('/api/v1/branding', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const parsed = brandingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid branding configuration', issues: parsed.error.issues});
    return;
  }
  const rawTid = typeof req.query['tenantId'] === 'string' ? Number(req.query['tenantId']) : NaN;
  const tenantId = Number.isInteger(rawTid) && rawTid > 0 ? rawTid : null;
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!canEditBranding(actor.role)) {
      res.status(403).json({
        error: 'Only Hospital Administrators can modify institutional branding and letterhead.',
      });
      return;
    }
    const branding = await updateHospitalBranding(parsed.data, tenantId);
    res.json({branding, tenantId});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to update hospital branding'});
  }
});

router.delete('/api/v1/branding/campuses/:tenantId', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const tenantId = Number(req.params['tenantId']);
  if (!Number.isInteger(tenantId) || tenantId <= 0) {
    res.status(400).json({error: 'Invalid campus tenant ID.'});
    return;
  }
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    if (!canEditBranding(actor.role)) {
      res.status(403).json({error: 'Administrator privileges required.'});
      return;
    }
    const deleted = await deleteCampusBrandingOverride(tenantId);
    res.json({deleted});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to reset campus branding'});
  }
});

router.get('/api/v1/catalog/summary', withSeed, async (_req, res) => {
  try {
    const summary = await getCatalogSummary();
    res.json(summary);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load catalog summary'});
  }
});

// Department & Template Catalog
router.get('/api/v1/departments', withSeed, async (_req, res) => {
  try {
    const rows = await listDepartmentsWithCounts();
    res.json({departments: rows});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load departments'});
  }
});

router.get('/api/v1/templates', withSeed, requireAuth, async (req, res) => {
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

router.post('/api/v1/templates', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.put('/api/v1/templates/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/favorites', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const codes = await listFavoriteTemplateCodes(req.user!.email ?? '');
    res.json({codes});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load favorites'});
  }
});

router.post('/api/v1/favorites/toggle', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/analytics', withSeed, requireAuth, async (req, res) => {
  try {
    const daysRaw = req.query['days'] ? Number(req.query['days']) : 30;
    const summary = await getAnalyticsSummary(Number.isFinite(daysRaw) ? daysRaw : 30);
    res.json(summary);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load analytics'});
  }
});

router.get('/api/v1/templates/:code', withSeed, requireAuth, async (req, res) => {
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

router.post('/api/v1/templates/:code/download', withSeed, requireAuth, async (req, res) => {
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


  return router;
}
