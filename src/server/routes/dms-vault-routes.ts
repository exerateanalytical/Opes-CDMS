/**
 * @module server/routes/dms-vault-routes — Vault Files, OCR, Checkout/In, Binders, Policies, Retention, ROI, Audit Chain & Chart Deficiencies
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
 * Mounts the server/routes/dms-vault-routes — Vault Files, OCR, Checkout/In, Binders, Policies, Retention, ROI, Audit Chain & Chart Deficiencies Express router.
 */
export function createDmsVaultRouter(): express.Router {
  const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════
// ENTERPRISE HEALTHCARE DMS ROUTES (VAULT + OCR, BINDERS, POLICIES/SOPS,
// RETENTION & LEGAL HOLDS, CHECK-OUT/IN, DEEP SEARCH, ROI PHI REDACTION)
// ═══════════════════════════════════════════════════════════════════════════

// 1. External File & Scan Vault + Gemini Multimodal OCR
router.get('/api/v1/dms/vault', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/vault', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/dms/vault/:id/download', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
    if (!enforceRecordTenantBoundary(res, (file as {tenantId?: number | null}).tenantId)) {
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
    const mimeLower = (file.mimeType || 'application/octet-stream').toLowerCase();
    const inlineMode = String(req.query['inline'] || '') === '1' && SAFE_INLINE_MIMES.has(mimeLower);
    res.setHeader('Content-Type', mimeLower);
    res.setHeader(
      'Content-Disposition',
      `${inlineMode ? 'inline' : 'attachment'}; filename="${safeName}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.send(buf);
  } catch (error) {
    console.error('Vault download error:', error);
    res.status(500).json({error: 'Unable to download vault file'});
  }
});

router.post('/api/v1/dms/vault/:id/ocr', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.put('/api/v1/dms/vault/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.delete('/api/v1/dms/vault/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.post('/api/v1/dms/checkout', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/checkin', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/dms/binders', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const rawBinders = await listBinders({role: user.role, email: user.email});
    const binders = await filterListByAcl(rawBinders, user, 'BINDER');
    res.json({binders});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load binders'});
  }
});

router.post('/api/v1/dms/binders', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.delete('/api/v1/dms/binders/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/dms/binders/:id/items', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/binders/:id/items', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.delete('/api/v1/dms/binders/:id/items/:linkId', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/dms/policies', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const policies = await listPolicies(user.email);
    res.json({policies});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load policies'});
  }
});

router.post('/api/v1/dms/policies', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/policies/:id/acknowledge', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/dms/retention', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const items = await listRetentionLedger({role: user.role, email: user.email});
    res.json({items});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load retention ledger'});
  }
});

router.post('/api/v1/dms/legal-hold', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/archive', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/dms/search', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/dms/roi', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const releases = await listRoiReleases({role: user.role, email: user.email});
    res.json({releases});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load ROI ledger'});
  }
});

router.post('/api/v1/dms/roi', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/audit/verify-chain', withSeed, requireAuth, async (_req, res) => {
  try {
    const report = await verifyAuditHashChain();
    res.json({verification: report});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Audit chain check failed'});
  }
});

router.post('/api/v1/audit/seal-chain', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/dms/audit-chain/export', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/dms/storage/status', withSeed, requireAuth, async (_req, res) => {
  try {
    const storage = await getObjectStorageDiagnostics();
    res.json({storage});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to inspect storage'});
  }
});

router.post('/api/v1/dms/storage/migrate-legacy', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/dms/governance/summary', withSeed, requireAuth, async (_req, res) => {
  try {
    const summary = await getEnterpriseDmsGovernanceSummary();
    res.json({summary: {...summary, scheduler: dmsSchedulerStatus}});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load governance summary'});
  }
});

// C. Pillar 1 — Chart Deficiency & Missing-Document Tracking (OnBase HIM)
router.get('/api/v1/dms/deficiency-rules', withSeed, requireAuth, async (_req, res) => {
  try {
    const rules = await listDeficiencyRules();
    res.json({rules});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load deficiency rules'});
  }
});

router.post('/api/v1/dms/deficiency-rules', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.patch('/api/v1/dms/deficiency-rules/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/dms/deficiencies', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/deficiencies/scan', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/dms/deficiencies', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.patch('/api/v1/dms/deficiencies/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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


  return router;
}
