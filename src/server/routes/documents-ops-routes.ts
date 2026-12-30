/**
 * @module server/routes/documents-ops-routes — Clinical Documents Lifecycle, Versioning, Comments, Verify, Audit, Macros, Ops, Vendors & Approvals
 */
import express from 'express';
import {createHash, randomBytes} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import QRCode from 'qrcode';
import {z} from 'zod';
import {and, desc, eq, inArray, or} from 'drizzle-orm';
import {db, pool} from '../../db/index.ts';
import {documentAcls, documentInstances} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {appendChainedAuditEvent} from '../audit-chain.ts';
import {attachCollaborationServer, broadcastRealtimeAlert, broadcastToDocument} from '../collab.ts';
import {recordFailedLoginAttempt} from '../cpanel-ops-service.ts';
import {getReadNotificationIds} from '../services/clinical-operations-service.ts';
import {checkRoutingCosignRequirement} from '../services/opes-routing-enforcer.ts';
import {verifySecret} from '../staff-auth.ts';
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
  cosignAndLockDocumentForBatch,
  cosignDocument,
  createBatchRequisitionPacket,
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
  getPatientChartLauncherData,
  getRequisitionPacketById,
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
  listRequisitionTemplates,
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
  isReadOnlyInspectorRole,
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
  patientSchema,
  publicVerifyLimiter,
  requireResourceAcl,
  safeImageUrl,
  sanitizeUserProfile,
  staffAuthLimiter,
  updateDocumentSchema,
  withSeed,
} from './route-context.ts';


/**
 * Mounts the server/routes/documents-ops-routes — Clinical Documents Lifecycle, Versioning, Comments, Verify, Audit, Macros, Ops, Vendors & Approvals Express router.
 */
export function createDocumentsOpsRouter(): express.Router {
  const router = express.Router();

// Document Instances
router.get('/api/v1/documents', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

// Forms explicitly shared with the signed-in practitioner (via email or role grants)
router.get('/api/v1/documents/shared-with-me', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const emailLower = user.email.trim().toLowerCase();
    const roleUpper = user.role.trim().toUpperCase();
    const aclRows = await db
      .select()
      .from(documentAcls)
      .where(
        and(
          eq(documentAcls.resourceType, 'DOCUMENT'),
          or(
            and(eq(documentAcls.granteeType, 'USER_EMAIL'), eq(documentAcls.granteeValue, emailLower)),
            and(eq(documentAcls.granteeType, 'ROLE'), eq(documentAcls.granteeValue, roleUpper)),
          ),
        ),
      )
      .orderBy(desc(documentAcls.createdAt))
      .limit(200);

    const now = Date.now();
    const grantByDocId = new Map<number, {permission: string; grantedByName: string; reason: string; createdAt: string; expiresAt: string | null}>();
    const deniedIds = new Set<number>();
    for (const r of aclRows) {
      if (r.expiresAt && r.expiresAt.getTime() <= now) continue;
      if (r.permission === 'DENY') {
        deniedIds.add(r.resourceId);
        continue;
      }
      if (!grantByDocId.has(r.resourceId)) {
        grantByDocId.set(r.resourceId, {
          permission: r.permission,
          grantedByName: r.grantedByName,
          reason: r.reason,
          createdAt: r.createdAt.toISOString(),
          expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
        });
      }
    }

    const docIds = Array.from(grantByDocId.keys()).filter((id) => !deniedIds.has(id));
    if (docIds.length === 0) {
      res.json({documents: []});
      return;
    }

    const docs = await db
      .select()
      .from(documentInstances)
      .where(inArray(documentInstances.id, docIds))
      .orderBy(desc(documentInstances.updatedAt));

    const enriched = docs.map((d) => ({
      ...d,
      sharedGrant: grantByDocId.get(d.id) ?? null,
    }));
    res.json({documents: enriched});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load shared forms'});
  }
});

// External Software Document Ingestion / Import
router.post('/api/v1/documents/import', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/documents/:id/export', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/documents/by-uid/:uid', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/documents/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
    if (!enforceRecordTenantBoundary(res, (doc as {tenantId?: number | null}).tenantId)) {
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

router.post('/api/v1/documents', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.put('/api/v1/documents/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.delete('/api/v1/documents/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/documents/:id/versions', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/documents/:id/versions/:versionNumber/restore', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/documents/:id/submit-review', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/documents/:id/addendum', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/documents/:id/void', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/documents/:id/finalize', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

const batchRequisitionSchema = z.object({
  templateCodes: z.array(z.string().trim().min(2).max(64)).min(1).max(20),
  patientName: z.string().trim().max(180).optional().default(''),
  patientMrn: z.string().trim().max(80).optional().default(''),
  patientDob: z.string().trim().max(40).optional().default(''),
  patientSex: z.string().trim().max(40).optional().default(''),
  patientPhone: z.string().trim().max(60).optional().default(''),
  allergies: z.string().trim().max(300).optional().default(''),
  encounterNumber: z.string().trim().max(80).optional().default(''),
  wardRoom: z.string().trim().max(100).optional().default(''),
  orderingDepartment: z.string().trim().max(100).optional().default(''),
  priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).default('ROUTINE'),
  clinicalIndication: z.string().trim().min(2).max(600),
  itemNotes: z.record(z.string().trim().max(64), z.string().trim().max(300)).optional(),
  submitToQueue: z.boolean().optional().default(true),
});

router.get('/api/v1/requisitions/templates', withSeed, requireAuth, async (_req: AuthRequest, res) => {
  try {
    const data = await listRequisitionTemplates();
    res.json(data);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load diagnostic requisition templates.',
    });
  }
});

const SAFE_PACKET_ID_RE = /^REQ-[A-Z0-9-]{4,48}$/i;

router.get(
  '/api/v1/requisitions/packets/:packetId',
  withSeed,
  requireAuth,
  async (req: AuthRequest, res) => {
    const packetId = String(req.params['packetId'] || '').trim().toUpperCase();
    if (!SAFE_PACKET_ID_RE.test(packetId)) {
      res.status(400).json({error: 'Invalid requisition packet ID format.'});
      return;
    }
    try {
      const user = await upsertUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name ?? undefined,
      );
      const packet = await getRequisitionPacketById(packetId, {
        role: user.role,
        email: user.email,
      });
      if (!packet) {
        res.status(404).json({error: 'Requisition packet not found.'});
        return;
      }
      const allowedDocs = await filterListByAcl(
        packet.documents,
        {email: user.email, role: user.role},
        'DOCUMENT',
      );
      if (allowedDocs.length === 0) {
        res.status(403).json({error: 'Access denied by document ACL policy.'});
        return;
      }
      const usedCodes = new Set(allowedDocs.map((d) => d.templateCode));
      const templatesByCode: Record<string, unknown> = {};
      for (const code of usedCodes) {
        if (packet.templatesByCode[code]) {
          templatesByCode[code] = packet.templatesByCode[code];
        }
      }
      res.json({
        packetId: packet.packetId,
        meta: packet.meta,
        documents: allowedDocs,
        templatesByCode,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load requisition packet.',
      });
    }
  },
);

router.get(
  '/api/v1/patients/:mrn/chart-launcher',
  withSeed,
  requireAuth,
  async (req: AuthRequest, res) => {
    const mrn = String(req.params['mrn'] || '').trim();
    if (!mrn || mrn.length > 80) {
      res.status(400).json({error: 'Invalid patient MRN.'});
      return;
    }
    try {
      const user = await upsertUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name ?? undefined,
      );
      const data = await getPatientChartLauncherData({
        mrn,
        userEmail: user.email,
        userRole: user.role,
      });
      if (!data) {
        res.status(404).json({error: 'Patient chart data not found.'});
        return;
      }
      const allowedDocs = await filterListByAcl(
        data.recentDocuments,
        {email: user.email, role: user.role},
        'DOCUMENT',
      );
      const allowedIds = new Set(allowedDocs.map((d) => d.id));
      const filteredPackets = data.recentPackets.filter((p) =>
        p.documentIds.some((id) => allowedIds.has(id)),
      );
      res.json({
        ...data,
        recentDocuments: allowedDocs,
        recentPackets: filteredPackets,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load patient chart launcher.',
      });
    }
  },
);

router.post(
  '/api/v1/documents/batch-requisition',
  withSeed,
  requireAuth,
  async (req: AuthRequest, res) => {
    const parsed = batchRequisitionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          'Select 1–20 requisition templates and enter a brief clinical indication (at least 2 characters).',
      });
      return;
    }

    try {
      const user = await upsertUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name ?? undefined,
      );
      if (isReadOnlyInspectorRole(user.role)) {
        res.status(403).json({
          error: 'Read-only Regulatory Inspectors cannot generate or submit requisition packets.',
        });
        return;
      }

      const tenantId = extractRequestedTenantId(req) ?? user.defaultTenantId ?? null;
      const result = await createBatchRequisitionPacket({
        ...parsed.data,
        authorUserId: user.id,
        authorName: user.displayName,
        authorEmail: user.email,
        tenantId,
      });

      if (result.createdCount === 0) {
        res.status(400).json({
          error: 'No eligible diagnostic requisition templates were found for the selected codes.',
          failures: result.failures,
        });
        return;
      }

      res.status(201).json(result);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to create batch requisition packet.',
      });
    }
  },
);

const SAFE_ESIG_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

const bulkCosignSchema = z.object({
  documentIds: z.array(z.number().int().positive()).min(1).max(50),
  authMethod: z.enum(['PIN', 'ESIGNATURE']),
  pin: z.string().trim().optional(),
  signatureDataUrl: z.string().trim().max(220_000).optional(),
  useSavedSignature: z.boolean().optional(),
  lockDocuments: z.boolean().optional().default(true),
  note: z.string().trim().max(400).optional(),
  attestationAccepted: z.literal(true),
});

router.post(
  '/api/v1/documents/bulk-cosign',
  staffAuthLimiter,
  withSeed,
  requireAuth,
  async (req: AuthRequest, res) => {
    const parsed = bulkCosignSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          'Provide 1–50 document IDs, choose PIN or E-Signature authentication, and confirm the legal attestation checkbox.',
      });
      return;
    }
    const body = parsed.data;
    const uniqueIds = Array.from(new Set(body.documentIds));

    try {
      const user = await upsertUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name ?? undefined,
      );

      if (!canCosignDocument(user.role, false)) {
        res.status(403).json({
          error:
            'Strict RBAC: Only Attending Physicians, Surgeons, Principal Investigators, Executives, or Administrators can apply bulk co-signatures.',
        });
        return;
      }

      if (body.lockDocuments && !canFinalizeDocument(user.role)) {
        res.status(403).json({
          error: 'Strict RBAC: Your role cannot finalize and lock clinical documents.',
        });
        return;
      }

      // Authenticate signer once for the entire batch
      let resolvedMethod: 'PIN' | 'ESIGNATURE' | 'SAVED_ESIGNATURE' = 'PIN';
      let resolvedSignatureDataUrl: string | undefined;
      let signatureDigestInput = '';

      if (body.authMethod === 'PIN') {
        const cleanPin = (body.pin ?? '').trim();
        if (!/^\d{4,6}$/.test(cleanPin)) {
          res.status(400).json({error: 'Enter your 4–6 digit signing PIN to authenticate this batch.'});
          return;
        }
        if (!user.pinHash) {
          res.status(400).json({
            error:
              'No signing PIN is configured on your account yet. Set a PIN in Account Settings or switch to E-Signature.',
          });
          return;
        }
        if (!verifySecret(cleanPin, user.pinHash)) {
          void recordFailedLoginAttempt({
            identifier: user.email,
            ipAddress: req.ip || String(req.headers['x-forwarded-for'] || '').split(',')[0] || '',
            userAgent: String(req.headers['user-agent'] || ''),
            authChannel: 'PIN',
            reason: 'INVALID_BULK_COSIGN_PIN',
          });
          res.status(401).json({error: 'Invalid signing PIN. No documents were signed or locked.'});
          return;
        }
        resolvedMethod = 'PIN';
        signatureDigestInput = `PIN:${user.email}:${user.uid}:${uniqueIds.slice().sort((a, b) => a - b).join(',')}`;
      } else {
        if (body.useSavedSignature) {
          const saved = (user.signatureDataUrl || '').trim();
          if (!saved || !SAFE_ESIG_DATA_URL_RE.test(saved)) {
            res.status(400).json({
              error:
                'No valid saved e-signature is stored on your profile. Draw a signature on the pad instead.',
            });
            return;
          }
          resolvedMethod = 'SAVED_ESIGNATURE';
          resolvedSignatureDataUrl = saved;
          signatureDigestInput = saved;
        } else {
          const drawn = (body.signatureDataUrl || '').trim();
          if (!drawn || !SAFE_ESIG_DATA_URL_RE.test(drawn)) {
            res.status(400).json({
              error: 'Draw your e-signature (PNG/JPEG/WebP image data) before signing the batch.',
            });
            return;
          }
          resolvedMethod = 'ESIGNATURE';
          resolvedSignatureDataUrl = drawn;
          signatureDigestInput = drawn;
        }
      }

      const batchId = `BCS-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
      const signatureSha256 = createHash('sha256')
        .update(`${batchId}|${user.email}|${resolvedMethod}|${signatureDigestInput}`)
        .digest('hex');

      const attestationStatement = `I, ${user.displayName}${user.licenseNumber ? ` (License: ${user.licenseNumber})` : ''}, confirm that I have reviewed all selected clinical documents and intend this ${
        resolvedMethod === 'PIN' ? 'authenticated PIN' : 'electronic signature'
      } to constitute a legally binding co-signature${body.lockDocuments ? ' and record lock' : ''}.`;

      const results: Array<{
        id: number;
        uid?: string;
        title?: string;
        status: 'signed_and_locked' | 'signed_only' | 'skipped' | 'failed';
        reason?: string;
      }> = [];

      let signedAndLocked = 0;
      let signedOnly = 0;
      let skipped = 0;
      let failed = 0;

      for (const docId of uniqueIds) {
        const existing = await getDocumentById(docId);
        if (!existing) {
          failed += 1;
          results.push({id: docId, status: 'failed', reason: 'Document not found.'});
          continue;
        }
        if (!(await isAllowedSensitiveDoc(user, existing))) {
          failed += 1;
          results.push({
            id: docId,
            uid: existing.uid,
            title: existing.title,
            status: 'failed',
            reason: 'Restricted HR/Finance record.',
          });
          continue;
        }
        const acl = await checkResourceAclAccess({
          resourceType: 'DOCUMENT',
          resourceId: docId,
          viewer: {email: user.email, role: user.role},
          requiredPermission: 'EDIT',
        });
        if (!acl.allowed) {
          failed += 1;
          results.push({
            id: docId,
            uid: existing.uid,
            title: existing.title,
            status: 'failed',
            reason: acl.reason || 'Access denied by document ACL policy.',
          });
          continue;
        }
        if (existing.status === 'VOID') {
          skipped += 1;
          results.push({
            id: docId,
            uid: existing.uid,
            title: existing.title,
            status: 'skipped',
            reason: 'Voided records cannot be co-signed.',
          });
          continue;
        }
        if (existing.cosignedAt) {
          skipped += 1;
          results.push({
            id: docId,
            uid: existing.uid,
            title: existing.title,
            status: 'skipped',
            reason: `Already co-signed by ${existing.cosignedByName || 'another reviewer'}.`,
          });
          continue;
        }
        const isAuthor = Boolean(
          existing.authorEmail && existing.authorEmail.toLowerCase() === user.email.toLowerCase(),
        );
        if (isAuthor) {
          failed += 1;
          results.push({
            id: docId,
            uid: existing.uid,
            title: existing.title,
            status: 'failed',
            reason: 'Authors cannot self co-sign their own document.',
          });
          continue;
        }

        const outcome = await cosignAndLockDocumentForBatch({
          id: docId,
          actorUserId: user.id,
          actorName: user.displayName,
          actorEmail: user.email,
          actorRole: user.role,
          actorLicense: user.licenseNumber || undefined,
          lockDocument: body.lockDocuments,
          attestation: {
            batchId,
            method: resolvedMethod,
            signatureSha256,
            signedByName: user.displayName,
            signedByEmail: user.email,
            signedByRole: user.role,
            ...(user.licenseNumber ? {signedByLicense: user.licenseNumber} : {}),
            ...(body.note ? {note: body.note} : {}),
            attestationStatement,
            ...(resolvedSignatureDataUrl ? {signatureDataUrl: resolvedSignatureDataUrl} : {}),
          },
        });

        if (outcome.outcome === 'signed_and_locked' || outcome.outcome === 'signed_only') {
          const updated = outcome.document;
          broadcastToDocument(docId, {
            type: 'doc:cosigned',
            cosignedByName: updated.cosignedByName,
            cosignedAt: updated.cosignedAt,
          });
          if (outcome.outcome === 'signed_and_locked') {
            signedAndLocked += 1;
            broadcastToDocument(docId, {
              type: 'doc:finalized',
              versionNumber: updated.versionNumber,
              contentHash: updated.contentHash,
              status: updated.status,
              authorName: user.displayName,
            });
            void queueFhirPushForDocument(updated.id, {
              name: user.displayName,
              email: user.email,
              role: user.role,
            }).catch(() => undefined);
          } else {
            signedOnly += 1;
          }
          results.push({
            id: docId,
            uid: updated.uid,
            title: updated.title,
            status: outcome.outcome,
          });
        } else if (outcome.outcome === 'already_cosigned') {
          skipped += 1;
          results.push({
            id: docId,
            uid: existing.uid,
            title: existing.title,
            status: 'skipped',
            reason: 'Already co-signed.',
          });
        } else if (outcome.outcome === 'voided') {
          skipped += 1;
          results.push({
            id: docId,
            uid: existing.uid,
            title: existing.title,
            status: 'skipped',
            reason: 'Voided records cannot be co-signed.',
          });
        } else {
          failed += 1;
          results.push({id: docId, status: 'failed', reason: 'Document not found.'});
        }
      }

      await appendChainedAuditEvent({
        documentId: null,
        action: 'BULK_COSIGN_BATCH',
        actorName: user.displayName,
        actorEmail: user.email,
        details: {
          batchId,
          method: resolvedMethod,
          signatureSha256,
          lockDocuments: body.lockDocuments,
          requestedCount: uniqueIds.length,
          signedAndLocked,
          signedOnly,
          skipped,
          failed,
        },
      });

      res.json({
        batchId,
        method: resolvedMethod,
        signatureSha256,
        summary: {
          requested: uniqueIds.length,
          signedAndLocked,
          signedOnly,
          skipped,
          failed,
        },
        results,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Bulk co-signature failed.',
      });
    }
  },
);

router.post('/api/v1/documents/:id/cosign', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
    const ruleCheck = checkRoutingCosignRequirement({
      approvalMeta: existing.approvalMeta,
      signerRole: user.role,
      signerEmail: user.email,
    });
    if (!ruleCheck.allowed) {
      res.status(403).json({error: ruleCheck.reason || 'Co-signer does not satisfy active routing rule requirement.'});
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

router.post('/api/v1/documents/:id/print-log', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/documents/:id/download-log', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
router.get('/api/v1/documents/:id/comments', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/documents/:id/comments', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
    let validParentId: number | null = null;
    if (parsed.data.parentCommentId) {
      const parent = await getCommentById(parsed.data.parentCommentId);
      if (!parent || parent.documentId !== id) {
        res.status(400).json({error: 'Parent comment not found on this document.'});
        return;
      }
      validParentId = parent.id;
    }
    const comment = await addComment({
      documentId: id,
      parentCommentId: validParentId,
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

router.patch('/api/v1/comments/:commentId', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

// Public Verification & Audit (Supports MCV-* QR Codes, DOC-* Registry UIDs & COD-* 4-Eyes Certificates of Destruction)
router.get('/api/v1/verify/:code', publicVerifyLimiter, withSeed, async (req, res) => {
  try {
    const rawParam = (req.params['code'] ?? '').trim();
    const match = rawParam.match(/\b(MCV-[A-Z0-9-]+|COD-[A-Z0-9-]+|DOC-\d{4}-[A-Z0-9]+)\b/i);
    const cleanCode = (match?.[1] ?? rawParam).toUpperCase();
    res.setHeader('Cache-Control', 'no-store');
    if (cleanCode.startsWith('COD-')) {
      const cert = await verifyCertificateOfDestruction(cleanCode);
      if (!cert) {
        res.status(404).json({error: 'Certificate of Destruction code not found in hospital disposition ledger.'});
        return;
      }
      res.json({verificationType: 'CERTIFICATE_OF_DESTRUCTION', certificate: cert});
      return;
    }
    const result = await verifyByCode(cleanCode);
    if (!result) {
      res.status(404).json({error: 'Verification code not found in hospital registry.'});
      return;
    }
    res.json({verificationType: 'DOCUMENT_RECORD', verification: result});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Verification failed'});
  }
});

router.get('/api/v1/notifications', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const [notifications, readIds] = await Promise.all([
      listNotificationsForUser({email: actor.email, role: actor.role}),
      getReadNotificationIds(actor.email),
    ]);
    res.json({notifications, readIds});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Failed to load notifications'});
  }
});

router.get('/api/v1/audit', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/macros', withSeed, requireAuth, async (req, res) => {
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

router.post('/api/v1/macros', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.put('/api/v1/macros/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.delete('/api/v1/macros/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/patients/bulk-import', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/ops/summary', withSeed, requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const summary = await getOpsHubSummary({role: actor.role, email: actor.email});
    res.json(summary);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load operations summary'});
  }
});

router.get('/api/v1/ops/settings', withSeed, requireAuth, async (_req, res) => {
  try {
    const settings = await getOpsSettings();
    res.json({settings});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load operations settings'});
  }
});

router.put('/api/v1/ops/settings', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/staff/mentions', withSeed, requireAuth, async (_req, res) => {
  try {
    const staff = await listStaffMentions();
    res.json({staff});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load staff list'});
  }
});

router.get('/api/v1/vendors', withSeed, requireAuth, async (req, res) => {
  try {
    const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
    const list = await listVendors(q);
    res.json({vendors: list});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load vendors'});
  }
});

router.post('/api/v1/vendors', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.put('/api/v1/vendors/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.delete('/api/v1/vendors/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/contracts', withSeed, requireAuth, async (req, res) => {
  try {
    const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
    const list = await listContracts(q);
    res.json({contracts: list});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load contracts'});
  }
});

router.post('/api/v1/contracts', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.put('/api/v1/contracts/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.delete('/api/v1/contracts/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/documents/:id/approvals', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/documents/:id/approvals/initiate', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/documents/:id/approvals/:stepId/decide', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/documents/:id/convert', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.post('/api/v1/documents/:id/execute', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

// Internal Practitioner Collaboration Shares (per-document ACL grants)
router.get('/api/v1/documents/:id/collaborators', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
    if (!(await requireResourceAcl(res, actor, 'DOCUMENT', id, 'VIEW'))) return;
    const acls = await listResourceAcls('DOCUMENT', id);
    const now = Date.now();
    const collaborators = acls.filter(
      (a) => a.permission !== 'DENY' && (!a.expiresAt || new Date(a.expiresAt).getTime() > now),
    );
    res.json({collaborators});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load collaborators'});
  }
});

router.post('/api/v1/documents/:id/collaborators', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  const parsed = z
    .object({
      granteeType: z.enum(['USER_EMAIL', 'ROLE']).default('USER_EMAIL'),
      granteeValue: z.string().trim().min(2).max(160),
      permission: z.enum(['VIEW', 'EDIT', 'ADMIN']).default('VIEW'),
      expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
      note: z.string().trim().max(240).optional().default(''),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid collaborator share request', issues: parsed.error.issues});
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
    if (!(await requireResourceAcl(res, actor, 'DOCUMENT', id, 'VIEW'))) return;
    const isAuthor = Boolean(doc.authorEmail && doc.authorEmail.toLowerCase() === actor.email.toLowerCase());
    const roleUpper = actor.role.toUpperCase();
    const canShare =
      isAuthor ||
      ['ADMIN', 'ATTENDING', 'PHYSICIAN', 'SURGEON', 'RECORDS_OFFICER', 'DEPT_HEAD', 'MANAGER'].includes(roleUpper);
    if (!canShare) {
      res.status(403).json({error: 'Only the document author, attending clinicians, records officers, or admins can share access.'});
      return;
    }

    const normalizedGrantee =
      parsed.data.granteeType === 'ROLE'
        ? parsed.data.granteeValue.toUpperCase()
        : parsed.data.granteeValue.toLowerCase();

    const expiresAt =
      parsed.data.expiresInDays && parsed.data.expiresInDays > 0
        ? new Date(Date.now() + parsed.data.expiresInDays * 86_400_000)
        : null;

    // Replace any existing matching grant for this grantee so permissions stay single & predictable
    await db
      .delete(documentAcls)
      .where(
        and(
          eq(documentAcls.resourceType, 'DOCUMENT'),
          eq(documentAcls.resourceId, id),
          eq(documentAcls.granteeType, parsed.data.granteeType),
          eq(documentAcls.granteeValue, normalizedGrantee),
        ),
      );

    const [created] = await db
      .insert(documentAcls)
      .values({
        resourceType: 'DOCUMENT',
        resourceId: id,
        granteeType: parsed.data.granteeType,
        granteeValue: normalizedGrantee,
        permission: parsed.data.permission,
        isRestrictedMode: false,
        expiresAt,
        reason: parsed.data.note || `Shared by ${actor.displayName}`,
        grantedByName: actor.displayName,
        grantedByEmail: actor.email,
      })
      .returning();

    await appendChainedAuditEvent({
      documentId: id,
      action: 'DOCUMENT_SHARED',
      actorName: actor.displayName,
      actorEmail: actor.email,
      details: {
        aclId: created.id,
        granteeType: created.granteeType,
        granteeValue: created.granteeValue,
        permission: created.permission,
        note: parsed.data.note || '',
        expiresAt: expiresAt ? expiresAt.toISOString() : null,
      },
    });

    broadcastToDocument(id, {type: 'collab:updated', documentId: id});
    broadcastRealtimeAlert({
      kind: 'SHARED',
      title: `${actor.displayName} shared ${doc.uid}`,
      subtitle: `${doc.title} · ${parsed.data.permission} access`,
      documentId: id,
    });

    res.status(201).json({
      collaborator: {
        id: created.id,
        resourceType: 'DOCUMENT',
        resourceId: id,
        granteeType: created.granteeType,
        granteeValue: created.granteeValue,
        permission: created.permission,
        isRestrictedMode: created.isRestrictedMode,
        expiresAt: created.expiresAt ? created.expiresAt.toISOString() : null,
        reason: created.reason,
        grantedByName: created.grantedByName,
        grantedByEmail: created.grantedByEmail,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to share form with colleague'});
  }
});

router.delete('/api/v1/documents/:id/collaborators/:aclId', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  const aclId = Number(req.params['aclId']);
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(aclId) || aclId <= 0) {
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
    const isAuthor = Boolean(doc.authorEmail && doc.authorEmail.toLowerCase() === actor.email.toLowerCase());
    const roleUpper = actor.role.toUpperCase();
    if (!isAuthor && !['ADMIN', 'RECORDS_OFFICER', 'DEPT_HEAD', 'MANAGER'].includes(roleUpper)) {
      res.status(403).json({error: 'Only the document author or an authorized manager can revoke collaborator access.'});
      return;
    }
    const deleted = await db
      .delete(documentAcls)
      .where(
        and(
          eq(documentAcls.id, aclId),
          eq(documentAcls.resourceType, 'DOCUMENT'),
          eq(documentAcls.resourceId, id),
        ),
      )
      .returning({id: documentAcls.id, granteeValue: documentAcls.granteeValue});
    if (deleted.length === 0) {
      res.status(404).json({error: 'Collaborator access grant not found'});
      return;
    }
    await appendChainedAuditEvent({
      documentId: id,
      action: 'ACL_POLICY_REVOKED',
      actorName: actor.displayName,
      actorEmail: actor.email,
      details: {aclId, granteeValue: deleted[0]!.granteeValue},
    });
    broadcastToDocument(id, {type: 'collab:updated', documentId: id});
    res.json({revoked: true, id: aclId});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to revoke collaborator access'});
  }
});

router.get('/api/v1/documents/:id/shares', withSeed, requireAuth, async (req: AuthRequest, res) => {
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
    if (!(await requireResourceAcl(res, actor, 'DOCUMENT', id, 'VIEW'))) return;
    const links = await listDocumentShareLinks(id);
    res.json({links});
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to load share links'});
  }
});

router.post('/api/v1/documents/:id/shares', withSeed, requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({error: 'Invalid document ID'});
    return;
  }
  const parsed = z
    .object({
      recipientLabel: z.string().trim().max(120).optional().default('External Recipient'),
      recipientEmail: z.string().trim().email().or(z.literal('')).optional().default(''),
      expiresInDays: z.number().int().min(1).max(90).optional().default(7),
      allowSign: z.boolean().optional().default(false),
      allowDownload: z.boolean().optional().default(true),
      passcode: z.string().trim().max(64).optional().default(''),
      maxViews: z.number().int().min(1).max(1000).nullable().optional().default(null),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid share link options', issues: parsed.error.issues});
    return;
  }
  if (parsed.data.passcode && parsed.data.passcode.length < 4) {
    res.status(400).json({error: 'Share link passcode must be at least 4 characters.'});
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
    if (!(await requireResourceAcl(res, actor, 'DOCUMENT', id, 'VIEW'))) return;
    const created = await createDocumentShareLink({
      documentId: id,
      recipientLabel: parsed.data.recipientLabel || 'External Recipient',
      recipientEmail: parsed.data.recipientEmail,
      expiresInDays: parsed.data.expiresInDays,
      allowSign: parsed.data.allowSign,
      allowDownload: parsed.data.allowDownload,
      passcode: parsed.data.passcode,
      maxViews: parsed.data.maxViews,
      actor: {name: actor.displayName, email: actor.email},
    });
    res.status(201).json(created);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to create share link'});
  }
});

router.delete('/api/v1/documents/:id/shares/:shareId', withSeed, requireAuth, async (req: AuthRequest, res) => {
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

router.get('/api/v1/shared/:token', publicVerifyLimiter, withSeed, async (req, res) => {
  try {
    // Passcode is read strictly from HTTP header so it is never leaked in URL query logs
    const passcodeHeader = req.headers['x-share-passcode'];
    const passcode = typeof passcodeHeader === 'string' ? passcodeHeader : '';
    const result = await resolvePublicShareLink(String(req.params['token'] ?? ''), passcode);
    if (!result) {
      res.status(404).json({error: 'Shared document link not found.'});
      return;
    }
    if ('error' in result) {
      if (result.error === 'PASSCODE_REQUIRED' || result.error === 'INVALID_PASSCODE') {
        res.status(401).json({
          code: result.error,
          recipientLabel: result.recipientLabel,
          expiresAt: result.expiresAt,
          error:
            result.error === 'INVALID_PASSCODE'
              ? 'Incorrect passcode. Please check and try again.'
              : 'This shared document is protected with an access passcode.',
        });
        return;
      }
      const message =
        result.error === 'REVOKED'
          ? 'This share link has been revoked by Opes Health DMS.'
          : result.error === 'LIMIT_REACHED'
            ? 'This one-time or limited-view share link has reached its maximum view count.'
            : 'This share link has expired. Request a fresh link from the sender.';
      res.status(410).json({code: result.error, error: message});
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(result);
  } catch (error) {
    res.status(500).json({error: error instanceof Error ? error.message : 'Unable to open shared link'});
  }
});

router.post('/api/v1/shared/:token/sign', publicVerifyLimiter, withSeed, async (req, res) => {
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
    const passcodeHeader = req.headers['x-share-passcode'];
    const passcode = typeof passcodeHeader === 'string' ? passcodeHeader : '';
    const result = await signPublicShareLink(String(req.params['token'] ?? ''), {
      ...parsed.data,
      passcode,
    });
    if ('error' in result) {
      const statusMap: Record<typeof result.error, number> = {
        NOT_FOUND: 404,
        REVOKED: 410,
        EXPIRED: 410,
        SIGNING_DISABLED: 403,
        ALREADY_SIGNED: 409,
        INVALID_SIGNATURE: 400,
        PASSCODE_REQUIRED: 401,
        INVALID_PASSCODE: 401,
      };
      const messageMap: Record<typeof result.error, string> = {
        NOT_FOUND: 'Shared link not found.',
        REVOKED: 'This share link has been revoked.',
        EXPIRED: 'This share link has expired.',
        SIGNING_DISABLED: 'This link is view-only and does not permit external e-signing.',
        ALREADY_SIGNED: 'This document has already been e-signed via this link.',
        INVALID_SIGNATURE: 'Signature must be a valid PNG image under 300 KB.',
        PASSCODE_REQUIRED: 'Access passcode is required to sign this document.',
        INVALID_PASSCODE: 'Incorrect passcode. Please unlock the document first.',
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


  return router;
}
