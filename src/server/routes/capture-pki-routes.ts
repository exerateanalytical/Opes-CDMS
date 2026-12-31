/**
 * @module server/routes/capture-pki-routes — Batch Capture, Vault Versioning, PDF Studio, Redaction, Disposition, Routing, Views, ACLs & X.509 PKI
 */
import express from 'express';
import crypto from 'node:crypto';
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
 * Mounts the server/routes/capture-pki-routes — Batch Capture, Vault Versioning, PDF Studio, Redaction, Disposition, Routing, Views, ACLs & X.509 PKI Express router.
 */
export function createCapturePkiRouter(): express.Router {
  const router = express.Router();

// D. Pillar 2 — Batch Scanning, Barcode Separator Splitting, Indexing Queue & Passive Ingestion
router.get('/api/v1/dms/capture/batches', withSeed, requireAuth, async (_req, res) => {
  try {
    const data = await listCaptureBatches();
    res.json(data);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load capture batches'});
  }
});

router.post('/api/v1/dms/capture/batches', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/capture/watch-scan', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.post('/api/v1/dms/capture/ingest-webhook', withSeed, async (req, res) => {
  const configuredToken = (process.env['DMS_INGEST_TOKEN'] || '').trim();
  const providedToken = String(req.header('x-dms-ingest-token') || '').trim();
  const expectedBuf = Buffer.from(configuredToken, 'utf8');
  const providedBuf = Buffer.from(providedToken, 'utf8');
  const tokenValid =
    configuredToken.length > 0 &&
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf);
  if (!tokenValid) {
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
router.post('/api/v1/dms/capture/simulate-inbound', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/dms/capture/items/:id/preview', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid capture item ID'});
    return;
  }
  try {
    const [user, settings, bin] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getOpsSettings(),
      getCaptureItemBinary(id),
    ]);
    if (!bin) {
      res.status(404).json({error: 'Capture item binary not found'});
      return;
    }
    if (
      settings.restrictHrFinance &&
      !canAccessSensitiveDept(user.role, bin.suggestedDepartment, false)
    ) {
      res.status(403).json({error: 'Restricted HR/Finance capture item.'});
      return;
    }
    const safeName = bin.fileName.replace(/["\r\n]/g, '_');
    const mimeLower = (bin.mimeType || 'application/octet-stream').toLowerCase();
    const allowInline = SAFE_INLINE_MIMES.has(mimeLower);
    res.setHeader('Content-Type', mimeLower);
    res.setHeader('Content-Disposition', `${allowInline ? 'inline' : 'attachment'}; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.send(bin.buffer);
  } catch (error) {
    console.error('Capture preview error:', error);
    res.status(500).json({error: 'Preview failed'});
  }
});

router.post('/api/v1/dms/capture/items/:id/index', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/capture/items/:id/reject', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/dms/vault/:id/versions', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/vault/:id/versions', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
  const normalizedMime = parsed.data.mimeType.trim().toLowerCase();
  if (!ALLOWED_VAULT_MIMES.has(normalizedMime)) {
    res.status(400).json({error: 'Only PDF, PNG, JPEG, or WebP files can be uploaded as Vault revisions.'});
    return;
  }
  try {
    const [user, settings, parentFile] = await Promise.all([
      upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
      getOpsSettings(),
      getVaultFileWithBinary(id),
    ]);
    if (!parentFile) {
      res.status(404).json({error: 'Vault file not found'});
      return;
    }
    if (
      settings.restrictHrFinance &&
      !canAccessSensitiveDept(
        user.role,
        parentFile.departmentCode,
        parentFile.uploadedByEmail.toLowerCase() === user.email.toLowerCase(),
      )
    ) {
      res.status(403).json({error: 'Restricted HR/Finance file.'});
      return;
    }
    if (!(await requireResourceAcl(res, user, 'VAULT_FILE', id, 'EDIT'))) return;
    const buffer = Buffer.from(
      parsed.data.fileDataBase64.replace(/^data:[^;]+;base64,/, '').trim(),
      'base64',
    );
    const version = await uploadNewVaultFileVersion({
      vaultFileId: id,
      buffer,
      fileName: parsed.data.fileName,
      mimeType: normalizedMime,
      changeNote: parsed.data.changeNote,
      actorName: user.displayName || user.email,
      actorEmail: user.email,
    });
    res.status(201).json({version});
  } catch (error) {
    res.status(400).json({error: error instanceof Error ? error.message : 'Version upload failed'});
  }
});

router.get(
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
      const [user, settings, parentFile] = await Promise.all([
        upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined),
        getOpsSettings(),
        getVaultFileWithBinary(id),
      ]);
      if (!parentFile) {
        res.status(404).json({error: 'Vault file not found'});
        return;
      }
      if (
        settings.restrictHrFinance &&
        !canAccessSensitiveDept(
          user.role,
          parentFile.departmentCode,
          parentFile.uploadedByEmail.toLowerCase() === user.email.toLowerCase(),
        )
      ) {
        res.status(403).json({error: 'Restricted HR/Finance file.'});
        return;
      }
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
      res.setHeader('Content-Type', (bin.mimeType || 'application/octet-stream').toLowerCase());
      res.setHeader('Content-Disposition', `attachment; filename="v${versionNumber}-${safeName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.send(bin.buffer);
    } catch (error) {
      console.error('Vault version download error:', error);
      res.status(500).json({error: 'Download failed'});
    }
  },
);

router.post(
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

router.get('/api/v1/dms/vault/:id/pages', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/vault/:id/pdf-edit', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/vault/:id/pdf-split', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/vault/merge', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/vault/bulk', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/vault/:id/visual-redact', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/dms/disposition', withSeed, requireAuth, async (_req, res) => {
  try {
    const requests = await listDispositionRequests();
    res.json({requests});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load disposition queue'});
  }
});

router.post('/api/v1/dms/disposition/scan', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/disposition', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/disposition/:id/approve', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/disposition/:id/cancel', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/dms/routing/rules', withSeed, requireAuth, async (_req, res) => {
  try {
    const rules = await listRoutingRules();
    res.json({rules});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load routing rules'});
  }
});

router.post('/api/v1/dms/routing/rules', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.patch('/api/v1/dms/routing/rules/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/dms/routing/tasks', withSeed, requireAuth, async (req, res) => {
  try {
    const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
    const tasks = await listRoutingTasks(status);
    res.json({tasks});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load routing tasks'});
  }
});

router.post('/api/v1/dms/routing/tasks/:id/complete', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/routing/evaluate', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/dms/saved-views', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const views = await listSavedMetadataViews(user.email);
    res.json({views});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load saved views'});
  }
});

router.post('/api/v1/dms/saved-views', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.delete('/api/v1/dms/saved-views/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid view ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const deleted = await deleteSavedMetadataView(id, {email: user.email, role: user.role});
    res.json({deleted});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to delete saved view';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

router.get('/api/v1/dms/saved-views/:id/run', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/dms/acls', withSeed, requireAuth, async (req, res) => {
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

router.post('/api/v1/dms/acls', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.delete('/api/v1/dms/acls/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/dms/links', withSeed, requireAuth, async (req, res) => {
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

router.post('/api/v1/dms/links', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.delete('/api/v1/dms/links/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid link ID'});
    return;
  }
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const deleted = await deleteDocumentLink(id, {email: user.email, role: user.role});
    res.json({deleted});
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to delete document link';
    res.status(msg.includes('FORBIDDEN') ? 403 : 400).json({error: msg});
  }
});

// I. Pillar 8 — X.509 / PKI Cryptographic PDF Signing & Offline/Online Verification
router.get('/api/v1/dms/pki/certificate', withSeed, async (_req, res) => {
  try {
    const certificate = await getPublicPkiCertificateInfo();
    res.json({certificate});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load PKI certificate'});
  }
});

router.get('/api/v1/dms/pki/certificates', withSeed, requireAuth, async (_req, res) => {
  try {
    const certificates = await listPkiCertificatesHistory();
    res.json({certificates});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load PKI CA history'});
  }
});

router.post('/api/v1/dms/pki/rotate', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/pki/sign-vault/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/pki/sign-document/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/pki/verify', withSeed, publicVerifyLimiter, async (req, res) => {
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

  return router;
}
