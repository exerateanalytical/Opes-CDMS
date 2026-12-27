import crypto from 'node:crypto';
import {and, desc, eq, inArray, or, sql} from 'drizzle-orm';
import {db, pool} from '../db/index.ts';
import {
  auditEvents,
  captureBatches,
  captureQueueItems,
  chartDeficiencies,
  chartDeficiencyRules,
  contracts,
  dispositionRequests,
  dmsBinderItems,
  dmsBinders,
  documentAcls,
  documentInstances,
  documentLinks,
  documentTemplates,
  hospitalBranding,
  opsSettings,
  policyDocuments,
  roiReleases,
  routingRules,
  routingTasks,
  savedMetadataViews,
  users,
  vaultFiles,
  vaultFileVersions,
} from '../db/schema.ts';
import type {
  AuditCompliancePack,
  BulkVaultActionResult,
  BulkVaultActionType,
  CaptureBatch,
  CaptureQueueItem,
  ChartDeficiencyRecord,
  ChartDeficiencyRule,
  CodVerificationResult,
  DispositionRequest,
  DmsSearchHit,
  DocumentAclRecord,
  DocumentLinkRecord,
  PatientChartDossier,
  PatientDossierTimelineItem,
  PdfRedactionBox,
  PdfStampSpec,
  PkiCertificateHistoryItem,
  PkiSignatureMeta,
  RoutingRule,
  RoutingTask,
  SavedMetadataView,
  SavedMetadataViewFilters,
  VaultFileRecord,
  VaultFileVersion,
} from '../shared/types.ts';
import {
  canAccessSensitiveDept,
  canApproveDisposition,
  canManageDeficiencies,
  canManageDeficiencyRules,
  canManageResourceAcls,
  canManageRoutingRules,
  canSignPki,
  normalizeRole,
} from '../shared/permissions.ts';
import {appendChainedAuditEvent, verifyAuditHashChain} from './audit-chain.ts';
import {extractDocumentOcr} from './gemini.ts';
import {
  deleteStoredObject,
  getActiveStorageStatus,
  getStoredObjectBuffer,
  putStoredObject,
  scanWatchedInboxFolder,
} from './object-storage.ts';
import {
  burnInVisualRedactions,
  inspectPdfBuffer,
  manipulatePdfPages,
  mergePdfBuffers,
  parsePageRangeExpression,
  splitPdfIntoBatchDocuments,
} from './pdf-studio.ts';
import {
  listHospitalPkiCertificates,
  rotateHospitalPkiCertificate,
  signPdfBufferWithPki,
} from './pki-signer.ts';

let enterpriseSeedPromise: Promise<void> | null = null;

function makeCode(prefix: string): string {
  const year = new Date().getFullYear();
  const hex = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${year}-${hex}`;
}

function addHours(from: Date, hours: number): Date {
  return new Date(from.getTime() + Math.max(1, hours) * 3_600_000);
}

function addYears(from: Date, years: number): Date {
  const d = new Date(from.getTime());
  d.setFullYear(d.getFullYear() + Math.max(1, years));
  return d;
}

export async function ensureEnterpriseDmsSeeded(): Promise<void> {
  if (enterpriseSeedPromise) return enterpriseSeedPromise;
  enterpriseSeedPromise = (async () => {
    try {
      const existingDefRules = await db
        .select({id: chartDeficiencyRules.id})
        .from(chartDeficiencyRules)
        .limit(1);
      if (existingDefRules.length === 0) {
        await db
          .insert(chartDeficiencyRules)
          .values([
            {
              code: 'DEF-RULE-SURG',
              name: 'Surgical / OR Encounter Completeness',
              encounterType: 'SURGICAL',
              departmentCode: 'SURG',
              requiredTemplateCodes: ['SURG-CONS-001', 'SURG-OPR-001', 'IP-DIS-001'],
              requireFinalized: true,
              requireCosign: true,
              slaHours: 24,
              isActive: true,
              createdByEmail: 'system@opeshealthsystems.org',
            },
            {
              code: 'DEF-RULE-INPAT',
              name: 'Inpatient Admission & Discharge Completeness',
              encounterType: 'INPATIENT',
              departmentCode: 'IP',
              requiredTemplateCodes: ['IP-ADM-001', 'IP-DIS-001'],
              requireFinalized: true,
              requireCosign: false,
              slaHours: 48,
              isActive: true,
              createdByEmail: 'system@opeshealthsystems.org',
            },
            {
              code: 'DEF-RULE-ER',
              name: 'Emergency Triage & Physician Sign-Off',
              encounterType: 'EMERGENCY',
              departmentCode: 'ER',
              requiredTemplateCodes: ['ER-TRI-001'],
              requireFinalized: true,
              requireCosign: false,
              slaHours: 12,
              isActive: true,
              createdByEmail: 'system@opeshealthsystems.org',
            },
            {
              code: 'DEF-RULE-MAT',
              name: 'Maternity Delivery & Newborn Documentation',
              encounterType: 'MATERNITY',
              departmentCode: 'OBGYN',
              requiredTemplateCodes: ['OB-DEL-001', 'OB-NB-001'],
              requireFinalized: true,
              requireCosign: false,
              slaHours: 24,
              isActive: true,
              createdByEmail: 'system@opeshealthsystems.org',
            },
          ])
          .onConflictDoNothing();
      }

      const existingRoutingRules = await db
        .select({id: routingRules.id})
        .from(routingRules)
        .limit(1);
      if (existingRoutingRules.length === 0) {
        await db
          .insert(routingRules)
          .values([
            {
              code: 'RULE-MISSING-MRN',
              name: 'Route Unindexed Vault Scans Missing MRN to HIM Queue',
              triggerEvent: 'VAULT_UPLOAD',
              conditionDept: 'ALL',
              conditionCategory: 'ALL',
              conditionTag: '',
              conditionMissingMrn: true,
              slaHours: 24,
              actionType: 'CREATE_ESCALATION_TASK',
              actionTarget: 'ADMIN',
              isActive: true,
              createdByEmail: 'system@opeshealthsystems.org',
            },
            {
              code: 'RULE-VIP-RESTRICT',
              name: 'Auto-Restrict VIP or Litigation Tagged Records',
              triggerEvent: 'VAULT_UPLOAD',
              conditionDept: 'ALL',
              conditionCategory: 'ALL',
              conditionTag: 'vip',
              conditionMissingMrn: false,
              slaHours: 12,
              actionType: 'AUTO_RESTRICT',
              actionTarget: 'ADMIN',
              isActive: true,
              createdByEmail: 'system@opeshealthsystems.org',
            },
            {
              code: 'RULE-CONTRACT-60D',
              name: 'Auto-Create Renewal Review Task 60 Days Before Contract Expiry',
              triggerEvent: 'CONTRACT_EXPIRING',
              conditionDept: 'ALL',
              conditionCategory: 'ALL',
              conditionTag: '',
              conditionMissingMrn: false,
              slaHours: 72,
              actionType: 'CREATE_ESCALATION_TASK',
              actionTarget: 'PROCUREMENT_MANAGER',
              isActive: true,
              createdByEmail: 'system@opeshealthsystems.org',
            },
            {
              code: 'RULE-REVIEW-SLA',
              name: 'Escalate Clinical Documents Pending Review > 24 Hours',
              triggerEvent: 'DOCUMENT_SUBMITTED',
              conditionDept: 'ALL',
              conditionCategory: 'ALL',
              conditionTag: '',
              conditionMissingMrn: false,
              slaHours: 24,
              actionType: 'CREATE_ESCALATION_TASK',
              actionTarget: 'EXECUTIVE',
              isActive: true,
              createdByEmail: 'system@opeshealthsystems.org',
            },
          ])
          .onConflictDoNothing();
      }

      const existingViews = await db
        .select({id: savedMetadataViews.id})
        .from(savedMetadataViews)
        .limit(1);
      if (existingViews.length === 0) {
        await db
          .insert(savedMetadataViews)
          .values([
            {
              name: 'Unsigned & Pending Co-Sign Clinical Records',
              description: 'All clinical records currently in review or awaiting attending co-signature.',
              entityType: 'DOCUMENTS',
              filtersJson: {status: 'IN_REVIEW', requiresCosignOnly: false},
              isShared: true,
              ownerEmail: 'system@opeshealthsystems.org',
              ownerName: 'HIM Governance',
            },
            {
              name: 'Active Legal Hold & Litigation Dossier',
              description: 'Documents and Vault scans currently frozen under an active Legal Hold.',
              entityType: 'ALL',
              filtersJson: {legalHoldOnly: true},
              isShared: true,
              ownerEmail: 'system@opeshealthsystems.org',
              ownerName: 'Compliance & Legal',
            },
            {
              name: 'Scanned Consents & Referral Packets',
              description: 'External patient consents and incoming referral PDFs stored in the Vault.',
              entityType: 'VAULT_FILES',
              filtersJson: {category: 'SCANNED_CONSENT'},
              isShared: true,
              ownerEmail: 'system@opeshealthsystems.org',
              ownerName: 'Medical Records',
            },
            {
              name: 'Policies Approaching Annual Review (60 Days)',
              description: 'Published hospital SOPs and policies due for regulatory review soon.',
              entityType: 'POLICIES',
              filtersJson: {expiringWithinDays: 60},
              isShared: true,
              ownerEmail: 'system@opeshealthsystems.org',
              ownerName: 'Quality & Accreditation',
            },
          ])
          .onConflictDoNothing();
      }
    } catch (err) {
      enterpriseSeedPromise = null;
      throw err;
    }
  })();
  return enterpriseSeedPromise;
}

// ============================================================================
// PILLAR 7A: PER-RESOURCE ACL ENFORCEMENT (M-Files Granular Security)
// ============================================================================
export async function checkResourceAclAccess(input: {
  resourceType: 'DOCUMENT' | 'VAULT_FILE' | 'BINDER';
  resourceId: number;
  viewer: {email: string; role: string};
  requiredPermission?: 'VIEW' | 'EDIT' | 'ADMIN';
}): Promise<{allowed: boolean; reason?: string; restrictedMode: boolean}> {
  const role = normalizeRole(input.viewer.role);
  if (role === 'ADMIN') {
    return {allowed: true, restrictedMode: false};
  }

  const rows = await db
    .select()
    .from(documentAcls)
    .where(
      and(
        eq(documentAcls.resourceType, input.resourceType),
        eq(documentAcls.resourceId, input.resourceId),
      ),
    );

  if (rows.length === 0) {
    return {allowed: true, restrictedMode: false};
  }

  const now = Date.now();
  const activeRows = rows.filter(
    (r) => !r.expiresAt || r.expiresAt.getTime() > now,
  );
  if (activeRows.length === 0) {
    return {allowed: true, restrictedMode: false};
  }

  const emailLower = input.viewer.email.trim().toLowerCase();
  const matchesViewer = (r: typeof documentAcls.$inferSelect) => {
    if (r.granteeType === 'USER_EMAIL') {
      return r.granteeValue.trim().toLowerCase() === emailLower;
    }
    return normalizeRole(r.granteeValue) === role;
  };

  // Explicit DENY always wins
  const denyMatch = activeRows.find((r) => r.permission === 'DENY' && matchesViewer(r));
  if (denyMatch) {
    return {
      allowed: false,
      restrictedMode: true,
      reason: denyMatch.reason || 'Access explicitly denied by document ACL policy.',
    };
  }

  const restrictedMode = activeRows.some((r) => r.isRestrictedMode);
  const viewerGrants = activeRows.filter((r) => r.permission !== 'DENY' && matchesViewer(r));

  if (restrictedMode && viewerGrants.length === 0) {
    return {
      allowed: false,
      restrictedMode: true,
      reason: 'This record is sealed under VIP / Restricted ACL mode. Explicit grant is required.',
    };
  }

  const reqPerm = input.requiredPermission || 'VIEW';
  if (restrictedMode && reqPerm !== 'VIEW') {
    const rank = {VIEW: 1, EDIT: 2, ADMIN: 3} as const;
    const best = Math.max(
      0,
      ...viewerGrants.map((g) => rank[g.permission as keyof typeof rank] ?? 0),
    );
    if (best < rank[reqPerm]) {
      return {
        allowed: false,
        restrictedMode: true,
        reason: `ACL grants read-only access; ${reqPerm} permission is required.`,
      };
    }
  }

  return {allowed: true, restrictedMode};
}

export async function listResourceAcls(
  resourceType?: 'DOCUMENT' | 'VAULT_FILE' | 'BINDER',
  resourceId?: number,
): Promise<DocumentAclRecord[]> {
  const conds = [];
  if (resourceType) conds.push(eq(documentAcls.resourceType, resourceType));
  if (typeof resourceId === 'number' && Number.isFinite(resourceId)) {
    conds.push(eq(documentAcls.resourceId, resourceId));
  }
  const rows = await db
    .select()
    .from(documentAcls)
    .where(conds.length > 0 ? and(...conds) : undefined)
    .orderBy(desc(documentAcls.createdAt))
    .limit(200);

  return rows.map((r) => ({
    id: r.id,
    resourceType: r.resourceType as 'DOCUMENT' | 'VAULT_FILE' | 'BINDER',
    resourceId: r.resourceId,
    granteeType: r.granteeType as 'USER_EMAIL' | 'ROLE',
    granteeValue: r.granteeValue,
    permission: r.permission as 'VIEW' | 'EDIT' | 'ADMIN' | 'DENY',
    isRestrictedMode: r.isRestrictedMode,
    expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
    reason: r.reason,
    grantedByName: r.grantedByName,
    grantedByEmail: r.grantedByEmail,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function grantResourceAcl(input: {
  resourceType: 'DOCUMENT' | 'VAULT_FILE' | 'BINDER';
  resourceId: number;
  granteeType: 'USER_EMAIL' | 'ROLE';
  granteeValue: string;
  permission: 'VIEW' | 'EDIT' | 'ADMIN' | 'DENY';
  isRestrictedMode?: boolean;
  expiresInDays?: number | null;
  reason?: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<DocumentAclRecord> {
  if (!canManageResourceAcls(input.actorRole)) {
    throw new Error('FORBIDDEN_ACL_MANAGE');
  }
  const expiresAt =
    input.expiresInDays && input.expiresInDays > 0
      ? new Date(Date.now() + input.expiresInDays * 86_400_000)
      : null;

  const [created] = await db
    .insert(documentAcls)
    .values({
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      granteeType: input.granteeType,
      granteeValue:
        input.granteeType === 'ROLE'
          ? normalizeRole(input.granteeValue)
          : input.granteeValue.trim().toLowerCase(),
      permission: input.permission,
      isRestrictedMode: Boolean(input.isRestrictedMode),
      expiresAt,
      reason: (input.reason || '').trim(),
      grantedByName: input.actorName,
      grantedByEmail: input.actorEmail,
    })
    .returning();

  await appendChainedAuditEvent({
    documentId: input.resourceType === 'DOCUMENT' ? input.resourceId : null,
    action: 'ACL_POLICY_GRANTED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      aclId: created.id,
      resourceType: created.resourceType,
      resourceId: created.resourceId,
      grantee: `${created.granteeType}:${created.granteeValue}`,
      permission: created.permission,
      isRestrictedMode: created.isRestrictedMode,
    },
  });

  return {
    id: created.id,
    resourceType: created.resourceType as 'DOCUMENT' | 'VAULT_FILE' | 'BINDER',
    resourceId: created.resourceId,
    granteeType: created.granteeType as 'USER_EMAIL' | 'ROLE',
    granteeValue: created.granteeValue,
    permission: created.permission as 'VIEW' | 'EDIT' | 'ADMIN' | 'DENY',
    isRestrictedMode: created.isRestrictedMode,
    expiresAt: created.expiresAt ? created.expiresAt.toISOString() : null,
    reason: created.reason,
    grantedByName: created.grantedByName,
    grantedByEmail: created.grantedByEmail,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function revokeResourceAcl(input: {
  id: number;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<boolean> {
  if (!canManageResourceAcls(input.actorRole)) {
    throw new Error('FORBIDDEN_ACL_MANAGE');
  }
  const deleted = await db
    .delete(documentAcls)
    .where(eq(documentAcls.id, input.id))
    .returning({id: documentAcls.id, resourceType: documentAcls.resourceType, resourceId: documentAcls.resourceId});
  if (deleted.length > 0) {
    await appendChainedAuditEvent({
      documentId: deleted[0]!.resourceType === 'DOCUMENT' ? deleted[0]!.resourceId : null,
      action: 'ACL_POLICY_REVOKED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {aclId: input.id, ...deleted[0]},
    });
    return true;
  }
  return false;
}

// ============================================================================
// PILLAR 1: CHART DEFICIENCY & MISSING-DOCUMENT TRACKING (Hyland OnBase HIM)
// ============================================================================
export async function listDeficiencyRules(): Promise<ChartDeficiencyRule[]> {
  await ensureEnterpriseDmsSeeded();
  const rows = await db
    .select()
    .from(chartDeficiencyRules)
    .orderBy(desc(chartDeficiencyRules.updatedAt));
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    encounterType: r.encounterType,
    departmentCode: r.departmentCode,
    requiredTemplateCodes: Array.isArray(r.requiredTemplateCodes)
      ? r.requiredTemplateCodes.map(String)
      : [],
    requireFinalized: r.requireFinalized,
    requireCosign: r.requireCosign,
    slaHours: r.slaHours,
    isActive: r.isActive,
    createdByEmail: r.createdByEmail,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function createDeficiencyRule(input: {
  code?: string;
  name: string;
  encounterType: string;
  departmentCode: string;
  requiredTemplateCodes: string[];
  requireFinalized?: boolean;
  requireCosign?: boolean;
  slaHours?: number;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<ChartDeficiencyRule> {
  if (!canManageDeficiencyRules(input.actorRole)) {
    throw new Error('FORBIDDEN_DEFICIENCY_RULES');
  }
  const code = (input.code || makeCode('DEF-RULE')).trim().toUpperCase();
  const [created] = await db
    .insert(chartDeficiencyRules)
    .values({
      code,
      name: input.name.trim(),
      encounterType: input.encounterType.trim().toUpperCase(),
      departmentCode: input.departmentCode.trim().toUpperCase(),
      requiredTemplateCodes: input.requiredTemplateCodes.map((c) => c.trim().toUpperCase()).filter(Boolean),
      requireFinalized: input.requireFinalized ?? true,
      requireCosign: input.requireCosign ?? false,
      slaHours: Math.max(1, Math.min(720, Number(input.slaHours) || 48)),
      isActive: true,
      createdByEmail: input.actorEmail,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'DEFICIENCY_RULE_CREATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {ruleId: created.id, code: created.code, name: created.name},
  });

  return {
    id: created.id,
    code: created.code,
    name: created.name,
    encounterType: created.encounterType,
    departmentCode: created.departmentCode,
    requiredTemplateCodes: (created.requiredTemplateCodes as string[]) ?? [],
    requireFinalized: created.requireFinalized,
    requireCosign: created.requireCosign,
    slaHours: created.slaHours,
    isActive: created.isActive,
    createdByEmail: created.createdByEmail,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function toggleDeficiencyRule(input: {
  id: number;
  isActive: boolean;
  actorRole: string;
}): Promise<boolean> {
  if (!canManageDeficiencyRules(input.actorRole)) {
    throw new Error('FORBIDDEN_DEFICIENCY_RULES');
  }
  const updated = await db
    .update(chartDeficiencyRules)
    .set({isActive: input.isActive, updatedAt: new Date()})
    .where(eq(chartDeficiencyRules.id, input.id))
    .returning({id: chartDeficiencyRules.id});
  return updated.length > 0;
}

export async function listChartDeficiencies(filters?: {
  status?: string;
  assigneeEmail?: string;
  patientMrn?: string;
}): Promise<ChartDeficiencyRecord[]> {
  await ensureEnterpriseDmsSeeded();
  const conds = [];
  if (filters?.status && filters.status !== 'ALL') {
    conds.push(eq(chartDeficiencies.status, filters.status));
  }
  if (filters?.assigneeEmail) {
    conds.push(eq(chartDeficiencies.assignedToEmail, filters.assigneeEmail.trim().toLowerCase()));
  }
  if (filters?.patientMrn) {
    conds.push(eq(chartDeficiencies.patientMrn, filters.patientMrn.trim().toUpperCase()));
  }

  const rows = await db
    .select()
    .from(chartDeficiencies)
    .where(conds.length > 0 ? and(...conds) : undefined)
    .orderBy(desc(chartDeficiencies.createdAt))
    .limit(200);

  const now = Date.now();
  return rows.map((r) => {
    const agingHours = Math.max(0, Math.round((now - r.createdAt.getTime()) / 3_600_000));
    const isOverdue = Boolean(
      r.status !== 'RESOLVED' &&
        r.status !== 'WAIVED' &&
        r.dueAt &&
        r.dueAt.getTime() < now,
    );
    return {
      id: r.id,
      deficiencyCode: r.deficiencyCode,
      patientMrn: r.patientMrn,
      patientName: r.patientName,
      encounterNumber: r.encounterNumber,
      departmentCode: r.departmentCode,
      ruleId: r.ruleId,
      deficiencyType: r.deficiencyType,
      templateCode: r.templateCode,
      templateTitle: r.templateTitle,
      documentId: r.documentId,
      assignedToEmail: r.assignedToEmail,
      assignedToName: r.assignedToName,
      status: r.status,
      priority: r.priority,
      dueAt: r.dueAt ? r.dueAt.toISOString() : null,
      resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      resolvedByName: r.resolvedByName,
      resolutionNote: r.resolutionNote,
      isOverdue,
      agingHours,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  });
}

export async function scanChartDeficiencies(input: {
  actorName: string;
  actorEmail: string;
}): Promise<{createdCount: number; autoResolvedCount: number; totalOpen: number}> {
  await ensureEnterpriseDmsSeeded();
  const [rules, docs, existingDefs, tplRows] = await Promise.all([
    db.select().from(chartDeficiencyRules).where(eq(chartDeficiencyRules.isActive, true)),
    db.select().from(documentInstances).orderBy(desc(documentInstances.updatedAt)).limit(400),
    db.select().from(chartDeficiencies),
    db.select({code: documentTemplates.code, title: documentTemplates.title}).from(documentTemplates),
  ]);

  const tplTitleMap = new Map(tplRows.map((t) => [t.code.toUpperCase(), t.title]));
  let createdCount = 0;
  let autoResolvedCount = 0;
  const now = new Date();

  const existingOpenKey = new Set(
    existingDefs
      .filter((d) => d.status === 'OPEN' || d.status === 'IN_PROGRESS')
      .map((d) => `${d.patientMrn}|${d.encounterNumber}|${d.deficiencyType}|${d.templateCode}|${d.documentId ?? ''}`),
  );

  // 1. Check existing documents missing signature or co-signature
  for (const doc of docs) {
    if (doc.status === 'VOID' || doc.dispositionStatus === 'DESTROYED') continue;
    if (!doc.patientMrn) continue;

    // Missing finalization signature
    if (doc.status === 'DRAFT' || doc.status === 'IN_REVIEW') {
      const key = `${doc.patientMrn}|${doc.encounterNumber}|MISSING_SIGNATURE|${doc.templateCode}|${doc.id}`;
      if (!existingOpenKey.has(key)) {
        await db.insert(chartDeficiencies).values({
          deficiencyCode: makeCode('DEF'),
          patientMrn: doc.patientMrn,
          patientName: doc.patientName,
          encounterNumber: doc.encounterNumber,
          departmentCode: doc.departmentCode,
          deficiencyType: 'MISSING_SIGNATURE',
          templateCode: doc.templateCode,
          templateTitle: doc.title,
          documentId: doc.id,
          assignedToEmail: doc.authorEmail,
          assignedToName: doc.authorName,
          status: 'OPEN',
          priority: doc.status === 'IN_REVIEW' ? 'URGENT' : 'ROUTINE',
          dueAt: addHours(doc.createdAt, 48),
        });
        existingOpenKey.add(key);
        createdCount++;
      }
    }

    // Missing required attending co-signature
    if (doc.status === 'FINALIZED' && doc.requiresCosign && !doc.cosignedAt) {
      const key = `${doc.patientMrn}|${doc.encounterNumber}|MISSING_COSIGN|${doc.templateCode}|${doc.id}`;
      if (!existingOpenKey.has(key)) {
        await db.insert(chartDeficiencies).values({
          deficiencyCode: makeCode('DEF'),
          patientMrn: doc.patientMrn,
          patientName: doc.patientName,
          encounterNumber: doc.encounterNumber,
          departmentCode: doc.departmentCode,
          deficiencyType: 'MISSING_COSIGN',
          templateCode: doc.templateCode,
          templateTitle: doc.title,
          documentId: doc.id,
          assignedToEmail: doc.authorEmail,
          assignedToName: doc.authorName,
          status: 'OPEN',
          priority: 'URGENT',
          dueAt: addHours(doc.lockedAt ?? doc.updatedAt, 24),
        });
        existingOpenKey.add(key);
        createdCount++;
      }
    }
  }

  // 2. Check encounter-level missing required documents against active completeness rules
  const encounters = new Map<
    string,
    {patientMrn: string; patientName: string; encounterNumber: string; dept: string; authorEmail: string; authorName: string; templateCodes: Set<string>}
  >();
  for (const doc of docs) {
    if (!doc.patientMrn || doc.status === 'VOID') continue;
    const encKey = `${doc.patientMrn}::${doc.encounterNumber || 'GENERAL'}::${doc.departmentCode}`;
    const existing = encounters.get(encKey) ?? {
      patientMrn: doc.patientMrn,
      patientName: doc.patientName,
      encounterNumber: doc.encounterNumber || 'GENERAL',
      dept: doc.departmentCode,
      authorEmail: doc.authorEmail,
      authorName: doc.authorName,
      templateCodes: new Set<string>(),
    };
    existing.templateCodes.add(doc.templateCode.toUpperCase());
    encounters.set(encKey, existing);
  }

  for (const enc of encounters.values()) {
    for (const rule of rules) {
      if (rule.departmentCode !== 'ALL' && rule.departmentCode !== enc.dept) continue;
      const reqCodes = Array.isArray(rule.requiredTemplateCodes)
        ? rule.requiredTemplateCodes.map((c) => String(c).toUpperCase())
        : [];
      for (const reqCode of reqCodes) {
        if (enc.templateCodes.has(reqCode)) continue;
        const key = `${enc.patientMrn}|${enc.encounterNumber}|MISSING_DOCUMENT|${reqCode}|`;
        if (!existingOpenKey.has(key)) {
          await db.insert(chartDeficiencies).values({
            deficiencyCode: makeCode('DEF'),
            patientMrn: enc.patientMrn,
            patientName: enc.patientName,
            encounterNumber: enc.encounterNumber,
            departmentCode: enc.dept,
            ruleId: rule.id,
            deficiencyType: 'MISSING_DOCUMENT',
            templateCode: reqCode,
            templateTitle: tplTitleMap.get(reqCode) || `Required Form ${reqCode}`,
            assignedToEmail: enc.authorEmail,
            assignedToName: enc.authorName,
            status: 'OPEN',
            priority: rule.slaHours <= 24 ? 'URGENT' : 'ROUTINE',
            dueAt: addHours(now, rule.slaHours),
          });
          existingOpenKey.add(key);
          createdCount++;
        }
      }
    }
  }

  // 3. Auto-resolve open deficiencies whose underlying document is now finalized / co-signed
  const docById = new Map(docs.map((d) => [d.id, d]));
  for (const def of existingDefs) {
    if (def.status !== 'OPEN' && def.status !== 'IN_PROGRESS') continue;
    if (def.documentId) {
      const d = docById.get(def.documentId);
      if (
        d &&
        ((def.deficiencyType === 'MISSING_SIGNATURE' && d.status === 'FINALIZED') ||
          (def.deficiencyType === 'MISSING_COSIGN' && Boolean(d.cosignedAt)))
      ) {
        await db
          .update(chartDeficiencies)
          .set({
            status: 'RESOLVED',
            resolvedAt: now,
            resolvedByName: 'Auto-Verified by HIM Scanner',
            resolutionNote: 'Underlying document was finalized / co-signed.',
            updatedAt: now,
          })
          .where(eq(chartDeficiencies.id, def.id));
        autoResolvedCount++;
      }
    }
  }

  const openRows = await db
    .select({id: chartDeficiencies.id})
    .from(chartDeficiencies)
    .where(or(eq(chartDeficiencies.status, 'OPEN'), eq(chartDeficiencies.status, 'IN_PROGRESS')));

  await appendChainedAuditEvent({
    action: 'CHART_DEFICIENCY_SCAN_RUN',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {createdCount, autoResolvedCount, totalOpen: openRows.length},
  });

  return {createdCount, autoResolvedCount, totalOpen: openRows.length};
}

export async function createManualChartDeficiency(input: {
  patientMrn: string;
  patientName: string;
  encounterNumber?: string;
  departmentCode: string;
  deficiencyType: string;
  templateCode?: string;
  templateTitle?: string;
  documentId?: number | null;
  assignedToEmail?: string;
  assignedToName?: string;
  priority?: string;
  dueHours?: number;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<ChartDeficiencyRecord> {
  if (!canManageDeficiencies(input.actorRole)) {
    throw new Error('FORBIDDEN_DEFICIENCY');
  }
  const [created] = await db
    .insert(chartDeficiencies)
    .values({
      deficiencyCode: makeCode('DEF'),
      patientMrn: input.patientMrn.trim().toUpperCase(),
      patientName: input.patientName.trim(),
      encounterNumber: (input.encounterNumber || '').trim(),
      departmentCode: (input.departmentCode || 'ADMIN').trim().toUpperCase(),
      deficiencyType: (input.deficiencyType || 'MISSING_DOCUMENT').trim().toUpperCase(),
      templateCode: (input.templateCode || '').trim().toUpperCase(),
      templateTitle: (input.templateTitle || input.templateCode || 'Clinical Record').trim(),
      documentId: input.documentId ?? null,
      assignedToEmail: (input.assignedToEmail || '').trim().toLowerCase(),
      assignedToName: (input.assignedToName || '').trim(),
      status: 'OPEN',
      priority: (input.priority || 'ROUTINE').trim().toUpperCase(),
      dueAt: addHours(new Date(), input.dueHours || 48),
    })
    .returning();

  await appendChainedAuditEvent({
    documentId: created.documentId,
    action: 'CHART_DEFICIENCY_ASSIGNED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      deficiencyCode: created.deficiencyCode,
      patientMrn: created.patientMrn,
      deficiencyType: created.deficiencyType,
      assignedToEmail: created.assignedToEmail,
    },
  });

  return {
    id: created.id,
    deficiencyCode: created.deficiencyCode,
    patientMrn: created.patientMrn,
    patientName: created.patientName,
    encounterNumber: created.encounterNumber,
    departmentCode: created.departmentCode,
    ruleId: created.ruleId,
    deficiencyType: created.deficiencyType,
    templateCode: created.templateCode,
    templateTitle: created.templateTitle,
    documentId: created.documentId,
    assignedToEmail: created.assignedToEmail,
    assignedToName: created.assignedToName,
    status: created.status,
    priority: created.priority,
    dueAt: created.dueAt ? created.dueAt.toISOString() : null,
    resolvedAt: null,
    resolvedByName: '',
    resolutionNote: '',
    isOverdue: false,
    agingHours: 0,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function updateChartDeficiencyStatus(input: {
  id: number;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'WAIVED';
  resolutionNote?: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<boolean> {
  if (!canManageDeficiencies(input.actorRole)) {
    throw new Error('FORBIDDEN_DEFICIENCY');
  }
  const isClosed = input.status === 'RESOLVED' || input.status === 'WAIVED';
  const updated = await db
    .update(chartDeficiencies)
    .set({
      status: input.status,
      resolutionNote: (input.resolutionNote || '').trim(),
      resolvedAt: isClosed ? new Date() : null,
      resolvedByName: isClosed ? input.actorName : '',
      updatedAt: new Date(),
    })
    .where(eq(chartDeficiencies.id, input.id))
    .returning({id: chartDeficiencies.id, deficiencyCode: chartDeficiencies.deficiencyCode});

  if (updated.length > 0) {
    await appendChainedAuditEvent({
      action: `CHART_DEFICIENCY_${input.status}`,
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {deficiencyId: input.id, deficiencyCode: updated[0]!.deficiencyCode, note: input.resolutionNote || ''},
    });
    return true;
  }
  return false;
}

// ============================================================================
// PILLAR 2: BATCH SCANNING, BARCODE SEPARATOR SPLITTING & INDEXING QUEUE
// ============================================================================
function parseSeparatorMetadata(sepCode: string) {
  // Format: OPES-SEP|<DEPT>|<CATEGORY>|<MRN>
  const parts = sepCode.split('|');
  return {
    dept: parts[1] && parts[1] !== 'ANY' ? parts[1] : 'ADMIN',
    category: parts[2] && parts[2] !== 'ANY' ? parts[2] : 'SCANNED_CONSENT',
    mrn: parts[3] || '',
  };
}

export async function createCaptureBatchFromUpload(input: {
  sourceType?: 'SCANNER_BATCH' | 'EMAIL_INBOX' | 'WATCHED_FOLDER' | 'MANUAL_UPLOAD';
  sourceLabel?: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  splitMode: 'RANGES' | 'PER_PAGE' | 'SEPARATOR_AUTO';
  pageRanges?: string[];
  pagesPerDoc?: number;
  runOcr?: boolean;
  actorName: string;
  actorEmail: string;
}): Promise<{batch: CaptureBatch; items: CaptureQueueItem[]}> {
  const inspected = await inspectPdfBuffer(input.buffer, input.mimeType);
  const splits = await splitPdfIntoBatchDocuments({
    buffer: input.buffer,
    mimeType: input.mimeType,
    splitMode: input.splitMode,
    pageRanges: input.pageRanges,
    pagesPerDoc: input.pagesPerDoc,
  });

  const [batch] = await db
    .insert(captureBatches)
    .values({
      batchUid: makeCode('CAP'),
      sourceType: input.sourceType || 'SCANNER_BATCH',
      sourceLabel: input.sourceLabel || input.fileName,
      originalFileName: input.fileName.replace(/[^\w.\-() ]+/g, '_').slice(0, 160),
      totalPages: inspected.pageCount,
      splitCount: splits.length,
      indexedCount: 0,
      status: 'INDEXING',
      uploadedByName: input.actorName,
      uploadedByEmail: input.actorEmail,
    })
    .returning();

  const createdItems: CaptureQueueItem[] = [];
  for (let i = 0; i < splits.length; i++) {
    const seg = splits[i]!;
    const stored = await putStoredObject({
      buffer: seg.buffer,
      prefix: 'capture',
      mimeType: 'application/pdf',
    });

    let detectedSeparatorCode = seg.detectedSeparatorCode;
    const sepMeta = detectedSeparatorCode
      ? parseSeparatorMetadata(detectedSeparatorCode)
      : {dept: 'ADMIN', category: 'SCANNED_CONSENT', mrn: ''};

    let extractedMrn = sepMeta.mrn;
    let extractedPatientName = '';
    let suggestedCategory = sepMeta.category;
    let suggestedDepartment = sepMeta.dept;
    let ocrText = '';

    if (input.runOcr) {
      try {
        const ocr = await extractDocumentOcr({
          base64Data: seg.buffer.toString('base64'),
          mimeType: 'application/pdf',
          fileName: `${batch.batchUid}-part-${i + 1}.pdf`,
        });
        ocrText = ocr.ocrText;
        // Scanned raster separator fallback: recover OPES-SEP|<DEPT>|<CAT>|<MRN> from OCR text
        if (!detectedSeparatorCode && ocrText) {
          const ocrSepMatch = ocrText.match(/OPES-SEP\|[A-Z0-9_-]+\|[A-Z0-9_-]+\|[A-Z0-9_-]*/i);
          if (ocrSepMatch) {
            detectedSeparatorCode = ocrSepMatch[0]!.toUpperCase();
            const parsedOcrSep = parseSeparatorMetadata(detectedSeparatorCode);
            if (parsedOcrSep.dept) suggestedDepartment = parsedOcrSep.dept;
            if (parsedOcrSep.category) suggestedCategory = parsedOcrSep.category;
            if (parsedOcrSep.mrn && !extractedMrn) extractedMrn = parsedOcrSep.mrn.toUpperCase();
          }
        }
        if (!extractedMrn && ocr.detectedPatientMrn) extractedMrn = ocr.detectedPatientMrn.toUpperCase();
        if (!extractedPatientName && ocr.detectedPatientName) extractedPatientName = ocr.detectedPatientName;
        if (!detectedSeparatorCode && ocr.suggestedCategory) suggestedCategory = ocr.suggestedCategory;
      } catch {
        // OCR optional; clerk can still manually index
      }
    }

    const [item] = await db
      .insert(captureQueueItems)
      .values({
        batchId: batch.id,
        itemUid: `${batch.batchUid}-D${String(i + 1).padStart(2, '0')}`,
        pageRange: seg.pageRange,
        pageCount: seg.pageCount,
        detectedSeparatorCode,
        extractedMrn,
        extractedPatientName,
        suggestedCategory,
        suggestedDepartment,
        suggestedTitle: `${input.fileName.replace(/\.pdf$/i, '')} — Pages ${seg.pageRange}`,
        ocrText,
        storageDriver: stored.storageDriver,
        storageKey: stored.storageKey,
        fileDataBase64: '',
        mimeType: 'application/pdf',
        fileSizeBytes: stored.byteSize,
        status: 'NEEDS_INDEXING',
      })
      .returning();

    createdItems.push({
      id: item.id,
      batchId: item.batchId,
      itemUid: item.itemUid,
      pageRange: item.pageRange,
      pageCount: item.pageCount,
      detectedSeparatorCode: item.detectedSeparatorCode,
      extractedMrn: item.extractedMrn,
      extractedPatientName: item.extractedPatientName,
      suggestedCategory: item.suggestedCategory,
      suggestedDepartment: item.suggestedDepartment,
      suggestedTitle: item.suggestedTitle,
      ocrText: item.ocrText,
      mimeType: item.mimeType,
      fileSizeBytes: item.fileSizeBytes,
      status: item.status,
      assignedToEmail: item.assignedToEmail,
      indexedVaultFileId: item.indexedVaultFileId,
      indexedByName: item.indexedByName,
      indexedAt: null,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    });
  }

  await appendChainedAuditEvent({
    action: 'CAPTURE_BATCH_CREATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      batchUid: batch.batchUid,
      sourceType: batch.sourceType,
      totalPages: batch.totalPages,
      splitCount: batch.splitCount,
    },
  });

  return {
    batch: {
      ...batch,
      createdAt: batch.createdAt.toISOString(),
      updatedAt: batch.updatedAt.toISOString(),
    },
    items: createdItems,
  };
}

export async function ingestFromWatchedFolder(input: {
  actorName: string;
  actorEmail: string;
}): Promise<{filesIngested: number; batchesCreated: CaptureBatch[]}> {
  const files = await scanWatchedInboxFolder();
  const batchesCreated: CaptureBatch[] = [];
  for (const f of files) {
    const res = await createCaptureBatchFromUpload({
      sourceType: 'WATCHED_FOLDER',
      sourceLabel: `Watched Scanner Inbox (${f.fileName})`,
      fileName: f.fileName,
      mimeType: f.mimeType,
      buffer: f.buffer,
      splitMode: 'SEPARATOR_AUTO',
      runOcr: false,
      actorName: input.actorName,
      actorEmail: input.actorEmail,
    });
    batchesCreated.push(res.batch);
  }
  return {filesIngested: files.length, batchesCreated};
}

export async function listCaptureBatches(): Promise<{
  batches: CaptureBatch[];
  queueItems: CaptureQueueItem[];
}> {
  const [batches, items] = await Promise.all([
    db.select().from(captureBatches).orderBy(desc(captureBatches.createdAt)).limit(50),
    db.select().from(captureQueueItems).orderBy(desc(captureQueueItems.createdAt)).limit(150),
  ]);
  return {
    batches: batches.map((b) => ({
      ...b,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    })),
    queueItems: items.map((i) => ({
      id: i.id,
      batchId: i.batchId,
      itemUid: i.itemUid,
      pageRange: i.pageRange,
      pageCount: i.pageCount,
      detectedSeparatorCode: i.detectedSeparatorCode,
      extractedMrn: i.extractedMrn,
      extractedPatientName: i.extractedPatientName,
      suggestedCategory: i.suggestedCategory,
      suggestedDepartment: i.suggestedDepartment,
      suggestedTitle: i.suggestedTitle,
      ocrText: i.ocrText,
      mimeType: i.mimeType,
      fileSizeBytes: i.fileSizeBytes,
      status: i.status,
      assignedToEmail: i.assignedToEmail,
      indexedVaultFileId: i.indexedVaultFileId,
      indexedByName: i.indexedByName,
      indexedAt: i.indexedAt ? i.indexedAt.toISOString() : null,
      createdAt: i.createdAt.toISOString(),
      updatedAt: i.updatedAt.toISOString(),
    })),
  };
}

export async function getCaptureItemBinary(itemId: number): Promise<{
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  suggestedDepartment: string;
} | null> {
  const [item] = await db
    .select()
    .from(captureQueueItems)
    .where(eq(captureQueueItems.id, itemId))
    .limit(1);
  if (!item) return null;
  const buffer = await getStoredObjectBuffer({
    storageDriver: item.storageDriver,
    storageKey: item.storageKey,
    fallbackBase64: item.fileDataBase64,
  });
  if (!buffer) return null;
  return {
    buffer,
    fileName: `${item.itemUid}.pdf`,
    mimeType: item.mimeType || 'application/pdf',
    suggestedDepartment: item.suggestedDepartment || 'HIM',
  };
}

export async function indexCaptureQueueItemToVault(input: {
  itemId: number;
  title: string;
  departmentCode: string;
  category: string;
  patientMrn: string;
  patientName: string;
  tags?: string[];
  binderId?: number | null;
  retentionYears?: number;
  actorName: string;
  actorEmail: string;
}): Promise<{vaultFileId: number; vaultUid: string}> {
  const [item] = await db
    .select()
    .from(captureQueueItems)
    .where(eq(captureQueueItems.id, input.itemId))
    .limit(1);
  if (!item) throw new Error('CAPTURE_ITEM_NOT_FOUND');

  const buffer = await getStoredObjectBuffer({
    storageDriver: item.storageDriver,
    storageKey: item.storageKey,
    fallbackBase64: item.fileDataBase64,
  });
  if (!buffer) throw new Error('CAPTURE_BINARY_MISSING');

  const stored = await putStoredObject({
    buffer,
    prefix: 'vault',
    mimeType: item.mimeType || 'application/pdf',
  });

  const retentionYears = Math.min(Math.max(Number(input.retentionYears) || 7, 1), 30);
  const now = new Date();
  const vaultUid = makeCode('VLT');
  const fileName = `${item.itemUid}.pdf`;

  const [createdVault] = await db
    .insert(vaultFiles)
    .values({
      uid: vaultUid,
      title: input.title.trim() || item.suggestedTitle,
      fileName,
      mimeType: item.mimeType || 'application/pdf',
      fileSizeBytes: stored.byteSize,
      fileDataBase64: '',
      storageDriver: stored.storageDriver,
      storageKey: stored.storageKey,
      currentVersion: 1,
      pageCount: item.pageCount,
      sha256Hash: stored.sha256Hash,
      category: (input.category || item.suggestedCategory || 'SCANNED_CONSENT').toUpperCase(),
      departmentCode: (input.departmentCode || item.suggestedDepartment || 'ADMIN').toUpperCase(),
      patientMrn: input.patientMrn.trim().toUpperCase(),
      patientName: input.patientName.trim(),
      tags: Array.isArray(input.tags) ? input.tags.filter(Boolean) : ['batch-capture'],
      ocrText: item.ocrText,
      ocrSummary: item.ocrText ? item.ocrText.slice(0, 240) : '',
      ocrStatus: item.ocrText ? 'COMPLETED' : 'SKIPPED',
      retentionYears,
      retentionUntil: addYears(now, retentionYears),
      uploadedByName: input.actorName,
      uploadedByEmail: input.actorEmail,
    })
    .returning();

  await db.insert(vaultFileVersions).values({
    vaultFileId: createdVault.id,
    versionNumber: 1,
    fileName,
    mimeType: createdVault.mimeType,
    fileSizeBytes: stored.byteSize,
    pageCount: item.pageCount,
    storageDriver: stored.storageDriver,
    storageKey: stored.storageKey,
    fileDataBase64: '',
    sha256Hash: stored.sha256Hash,
    changeNote: `Indexed from Batch Capture item ${item.itemUid} (pages ${item.pageRange})`,
    uploadedByName: input.actorName,
    uploadedByEmail: input.actorEmail,
  });

  if (input.binderId && Number.isFinite(input.binderId)) {
    await db
      .insert(dmsBinderItems)
      .values({
        binderId: input.binderId,
        itemType: 'VAULT_FILE',
        itemId: createdVault.id,
        addedByName: input.actorName,
      })
      .onConflictDoNothing();
  }

  await db
    .update(captureQueueItems)
    .set({
      status: 'INDEXED',
      indexedVaultFileId: createdVault.id,
      indexedByName: input.actorName,
      indexedAt: now,
      updatedAt: now,
    })
    .where(eq(captureQueueItems.id, item.id));

  // Update batch progress counters
  const siblings = await db
    .select({status: captureQueueItems.status})
    .from(captureQueueItems)
    .where(eq(captureQueueItems.batchId, item.batchId));
  const indexedCount = siblings.filter((s) => s.status === 'INDEXED').length;
  const pendingCount = siblings.filter((s) => s.status === 'NEEDS_INDEXING').length;
  await db
    .update(captureBatches)
    .set({
      indexedCount,
      status: pendingCount === 0 ? 'COMPLETED' : 'INDEXING',
      updatedAt: now,
    })
    .where(eq(captureBatches.id, item.batchId));

  await triggerRoutingRulesForEvent({
    triggerEvent: 'VAULT_UPLOAD',
    targetType: 'VAULT_FILE',
    targetId: createdVault.id,
    targetLabel: `${createdVault.uid} · ${createdVault.title}`,
    departmentCode: createdVault.departmentCode,
    category: createdVault.category,
    tags: (createdVault.tags as string[]) ?? [],
    missingMrn: !createdVault.patientMrn,
    actorName: input.actorName,
    actorEmail: input.actorEmail,
  });

  await appendChainedAuditEvent({
    action: 'CAPTURE_ITEM_INDEXED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {itemUid: item.itemUid, vaultFileId: createdVault.id, vaultUid: createdVault.uid},
  });

  return {vaultFileId: createdVault.id, vaultUid: createdVault.uid};
}

export async function rejectCaptureQueueItem(input: {
  itemId: number;
  actorName: string;
  actorEmail: string;
}): Promise<boolean> {
  const [item] = await db
    .update(captureQueueItems)
    .set({status: 'REJECTED', indexedByName: input.actorName, updatedAt: new Date()})
    .where(eq(captureQueueItems.id, input.itemId))
    .returning();
  if (!item) return false;
  await deleteStoredObject({storageDriver: item.storageDriver, storageKey: item.storageKey});
  return true;
}

// ============================================================================
// PILLAR 3 & 4: VAULT BINARY VERSIONING, PDF STUDIO & VISUAL BURN-IN REDACTION
// ============================================================================
export async function listVaultFileVersions(vaultFileId: number): Promise<VaultFileVersion[]> {
  const rows = await db
    .select()
    .from(vaultFileVersions)
    .where(eq(vaultFileVersions.vaultFileId, vaultFileId))
    .orderBy(desc(vaultFileVersions.versionNumber));

  return rows.map((r) => ({
    id: r.id,
    vaultFileId: r.vaultFileId,
    versionNumber: r.versionNumber,
    fileName: r.fileName,
    mimeType: r.mimeType,
    fileSizeBytes: r.fileSizeBytes,
    pageCount: r.pageCount,
    storageDriver: r.storageDriver,
    storageKey: r.storageKey,
    sha256Hash: r.sha256Hash,
    changeNote: r.changeNote,
    annotationsJson: Array.isArray(r.annotationsJson) ? r.annotationsJson : [],
    uploadedByName: r.uploadedByName,
    uploadedByEmail: r.uploadedByEmail,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function uploadNewVaultFileVersion(input: {
  vaultFileId: number;
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  changeNote: string;
  annotationsJson?: unknown[];
  actorName: string;
  actorEmail: string;
}): Promise<VaultFileVersion> {
  const [parent] = await db
    .select()
    .from(vaultFiles)
    .where(eq(vaultFiles.id, input.vaultFileId))
    .limit(1);
  if (!parent) throw new Error('VAULT_FILE_NOT_FOUND');
  if (parent.legalHold) throw new Error('LEGAL_HOLD_ACTIVE');

  // Ensure v1 exists in version table if this was a legacy row
  const existingVersions = await db
    .select({versionNumber: vaultFileVersions.versionNumber})
    .from(vaultFileVersions)
    .where(eq(vaultFileVersions.vaultFileId, parent.id));
  if (existingVersions.length === 0) {
    await db.insert(vaultFileVersions).values({
      vaultFileId: parent.id,
      versionNumber: 1,
      fileName: parent.fileName,
      mimeType: parent.mimeType,
      fileSizeBytes: parent.fileSizeBytes,
      pageCount: parent.pageCount || 1,
      storageDriver: parent.storageDriver || 'local',
      storageKey: parent.storageKey || '',
      fileDataBase64: parent.storageKey ? '' : parent.fileDataBase64,
      sha256Hash: parent.sha256Hash,
      changeNote: 'Initial vaulted binary (v1)',
      uploadedByName: parent.uploadedByName,
      uploadedByEmail: parent.uploadedByEmail,
      createdAt: parent.createdAt,
    });
  }

  const maxVer = Math.max(
    parent.currentVersion || 1,
    ...existingVersions.map((v) => v.versionNumber),
  );
  const nextVersion = maxVer + 1;

  const stored = await putStoredObject({
    buffer: input.buffer,
    prefix: 'vault',
    mimeType: input.mimeType,
  });
  const inspected = await inspectPdfBuffer(input.buffer, input.mimeType);

  const [createdVer] = await db
    .insert(vaultFileVersions)
    .values({
      vaultFileId: parent.id,
      versionNumber: nextVersion,
      fileName: input.fileName || parent.fileName,
      mimeType: input.mimeType,
      fileSizeBytes: stored.byteSize,
      pageCount: inspected.pageCount,
      storageDriver: stored.storageDriver,
      storageKey: stored.storageKey,
      fileDataBase64: '',
      sha256Hash: stored.sha256Hash,
      changeNote: input.changeNote.trim() || `Uploaded revision v${nextVersion}`,
      annotationsJson: input.annotationsJson ?? [],
      uploadedByName: input.actorName,
      uploadedByEmail: input.actorEmail,
    })
    .returning();

  await db
    .update(vaultFiles)
    .set({
      fileName: createdVer.fileName,
      mimeType: createdVer.mimeType,
      fileSizeBytes: stored.byteSize,
      pageCount: inspected.pageCount,
      storageDriver: stored.storageDriver,
      storageKey: stored.storageKey,
      fileDataBase64: '',
      sha256Hash: stored.sha256Hash,
      currentVersion: nextVersion,
      updatedAt: new Date(),
    })
    .where(eq(vaultFiles.id, parent.id));

  await appendChainedAuditEvent({
    action: 'VAULT_VERSION_SAVED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      vaultFileId: parent.id,
      uid: parent.uid,
      versionNumber: nextVersion,
      sha256Hash: stored.sha256Hash,
      changeNote: createdVer.changeNote,
    },
  });

  return {
    id: createdVer.id,
    vaultFileId: createdVer.vaultFileId,
    versionNumber: createdVer.versionNumber,
    fileName: createdVer.fileName,
    mimeType: createdVer.mimeType,
    fileSizeBytes: createdVer.fileSizeBytes,
    pageCount: createdVer.pageCount,
    storageDriver: createdVer.storageDriver,
    storageKey: createdVer.storageKey,
    sha256Hash: createdVer.sha256Hash,
    changeNote: createdVer.changeNote,
    annotationsJson: Array.isArray(createdVer.annotationsJson) ? createdVer.annotationsJson : [],
    uploadedByName: createdVer.uploadedByName,
    uploadedByEmail: createdVer.uploadedByEmail,
    createdAt: createdVer.createdAt.toISOString(),
  };
}

export async function getVaultVersionBinary(vaultFileId: number, versionNumber: number) {
  const [ver] = await db
    .select()
    .from(vaultFileVersions)
    .where(
      and(
        eq(vaultFileVersions.vaultFileId, vaultFileId),
        eq(vaultFileVersions.versionNumber, versionNumber),
      ),
    )
    .limit(1);
  if (!ver) return null;
  const buffer = await getStoredObjectBuffer({
    storageDriver: ver.storageDriver,
    storageKey: ver.storageKey,
    fallbackBase64: ver.fileDataBase64,
  });
  if (!buffer) return null;
  return {buffer, fileName: ver.fileName, mimeType: ver.mimeType};
}

export async function restoreVaultFileVersion(input: {
  vaultFileId: number;
  versionNumber: number;
  actorName: string;
  actorEmail: string;
}): Promise<VaultFileVersion> {
  const bin = await getVaultVersionBinary(input.vaultFileId, input.versionNumber);
  if (!bin) throw new Error('VERSION_BINARY_NOT_FOUND');
  return uploadNewVaultFileVersion({
    vaultFileId: input.vaultFileId,
    buffer: bin.buffer,
    fileName: bin.fileName,
    mimeType: bin.mimeType,
    changeNote: `Restored binary content from v${input.versionNumber}`,
    actorName: input.actorName,
    actorEmail: input.actorEmail,
  });
}

export async function inspectVaultFilePages(vaultFileId: number) {
  const [row] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, vaultFileId)).limit(1);
  if (!row) throw new Error('VAULT_FILE_NOT_FOUND');
  const buffer = await getStoredObjectBuffer({
    storageDriver: row.storageDriver,
    storageKey: row.storageKey,
    fallbackBase64: row.fileDataBase64,
  });
  if (!buffer) throw new Error('VAULT_BINARY_MISSING');
  return inspectPdfBuffer(buffer, row.mimeType);
}

export async function applyPdfStudioEditsToVaultFile(input: {
  vaultFileId: number;
  pageOrder?: number[];
  rotations?: Record<number, number>;
  stamps?: PdfStampSpec[];
  annotations?: Array<{pageIndex: number; text: string; xPct: number; yPct: number; author?: string}>;
  changeNote?: string;
  actorName: string;
  actorEmail: string;
}): Promise<VaultFileVersion> {
  const [row] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, input.vaultFileId)).limit(1);
  if (!row) throw new Error('VAULT_FILE_NOT_FOUND');
  const buffer = await getStoredObjectBuffer({
    storageDriver: row.storageDriver,
    storageKey: row.storageKey,
    fallbackBase64: row.fileDataBase64,
  });
  if (!buffer) throw new Error('VAULT_BINARY_MISSING');

  const edited = await manipulatePdfPages({
    buffer,
    mimeType: row.mimeType,
    pageOrder: input.pageOrder,
    rotations: input.rotations,
    stamps: input.stamps,
    annotations: input.annotations,
  });

  const pdfName = row.fileName.toLowerCase().endsWith('.pdf')
    ? row.fileName
    : `${row.fileName}.pdf`;

  return uploadNewVaultFileVersion({
    vaultFileId: row.id,
    buffer: edited.buffer,
    fileName: pdfName,
    mimeType: 'application/pdf',
    changeNote: input.changeNote || 'Edited pages/stamps/annotations in PDF Studio',
    annotationsJson: input.annotations ?? [],
    actorName: input.actorName,
    actorEmail: input.actorEmail,
  });
}

export async function splitVaultFileToNewVaultItem(input: {
  vaultFileId: number;
  pageRangeExpr: string;
  newTitle: string;
  actorName: string;
  actorEmail: string;
}): Promise<{id: number; uid: string; pageCount: number}> {
  const [row] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, input.vaultFileId)).limit(1);
  if (!row) throw new Error('VAULT_FILE_NOT_FOUND');
  const buffer = await getStoredObjectBuffer({
    storageDriver: row.storageDriver,
    storageKey: row.storageKey,
    fallbackBase64: row.fileDataBase64,
  });
  if (!buffer) throw new Error('VAULT_BINARY_MISSING');

  const inspected = await inspectPdfBuffer(buffer, row.mimeType);
  const indices = parsePageRangeExpression(input.pageRangeExpr, inspected.pageCount);
  if (indices.length === 0) throw new Error('INVALID_PAGE_RANGE');

  const edited = await manipulatePdfPages({
    buffer,
    mimeType: row.mimeType,
    pageOrder: indices,
  });
  const stored = await putStoredObject({
    buffer: edited.buffer,
    prefix: 'vault',
    mimeType: 'application/pdf',
  });

  const uid = makeCode('VLT');
  const fileName = `${uid}-pages-${input.pageRangeExpr.replace(/[^0-9,-]/g, '')}.pdf`;
  const [created] = await db
    .insert(vaultFiles)
    .values({
      uid,
      title: input.newTitle.trim() || `${row.title} (Pages ${input.pageRangeExpr})`,
      fileName,
      mimeType: 'application/pdf',
      fileSizeBytes: stored.byteSize,
      fileDataBase64: '',
      storageDriver: stored.storageDriver,
      storageKey: stored.storageKey,
      currentVersion: 1,
      pageCount: edited.pageCount,
      sha256Hash: stored.sha256Hash,
      category: row.category,
      departmentCode: row.departmentCode,
      patientMrn: row.patientMrn,
      patientName: row.patientName,
      vendorName: row.vendorName,
      tags: Array.from(new Set([...((row.tags as string[]) ?? []), 'split-extract'])),
      ocrStatus: 'SKIPPED',
      retentionYears: row.retentionYears,
      retentionUntil: row.retentionUntil,
      uploadedByName: input.actorName,
      uploadedByEmail: input.actorEmail,
    })
    .returning();

  await db.insert(vaultFileVersions).values({
    vaultFileId: created.id,
    versionNumber: 1,
    fileName,
    mimeType: 'application/pdf',
    fileSizeBytes: stored.byteSize,
    pageCount: edited.pageCount,
    storageDriver: stored.storageDriver,
    storageKey: stored.storageKey,
    fileDataBase64: '',
    sha256Hash: stored.sha256Hash,
    changeNote: `Split from ${row.uid} (pages ${input.pageRangeExpr})`,
    uploadedByName: input.actorName,
    uploadedByEmail: input.actorEmail,
  });

  // Automatically create cross-document relationship link!
  await db
    .insert(documentLinks)
    .values({
      sourceType: 'VAULT_FILE',
      sourceId: created.id,
      targetType: 'VAULT_FILE',
      targetId: row.id,
      relationType: 'ATTACHMENT_OF',
      notes: `Split pages ${input.pageRangeExpr} from ${row.uid}`,
      createdByName: input.actorName,
      createdByEmail: input.actorEmail,
    })
    .onConflictDoNothing();

  await appendChainedAuditEvent({
    action: 'VAULT_PDF_SPLIT',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {sourceUid: row.uid, newUid: created.uid, pageRange: input.pageRangeExpr},
  });

  return {id: created.id, uid: created.uid, pageCount: edited.pageCount};
}

export async function mergeVaultFilesIntoNewPdf(input: {
  vaultFileIds: number[];
  title: string;
  departmentCode?: string;
  patientMrn?: string;
  patientName?: string;
  actorName: string;
  actorEmail: string;
}): Promise<{id: number; uid: string; pageCount: number}> {
  if (input.vaultFileIds.length < 2) throw new Error('AT_LEAST_TWO_FILES_REQUIRED');
  const rows = await db
    .select()
    .from(vaultFiles)
    .where(inArray(vaultFiles.id, input.vaultFileIds));
  const rowMap = new Map(rows.map((r) => [r.id, r]));

  const buffers: Array<{buffer: Buffer; mimeType: string}> = [];
  for (const id of input.vaultFileIds) {
    const r = rowMap.get(id);
    if (!r) continue;
    const buf = await getStoredObjectBuffer({
      storageDriver: r.storageDriver,
      storageKey: r.storageKey,
      fallbackBase64: r.fileDataBase64,
    });
    if (buf) buffers.push({buffer: buf, mimeType: r.mimeType});
  }
  if (buffers.length < 2) throw new Error('AT_LEAST_TWO_FILES_REQUIRED');

  const merged = await mergePdfBuffers(buffers);
  const stored = await putStoredObject({
    buffer: merged.buffer,
    prefix: 'vault',
    mimeType: 'application/pdf',
  });

  const first = rowMap.get(input.vaultFileIds[0]!)!;
  const uid = makeCode('VLT');
  const fileName = `${uid}-merged.pdf`;
  const [created] = await db
    .insert(vaultFiles)
    .values({
      uid,
      title: input.title.trim() || `Merged PDF (${buffers.length} files)`,
      fileName,
      mimeType: 'application/pdf',
      fileSizeBytes: stored.byteSize,
      fileDataBase64: '',
      storageDriver: stored.storageDriver,
      storageKey: stored.storageKey,
      currentVersion: 1,
      pageCount: merged.pageCount,
      sha256Hash: stored.sha256Hash,
      category: first.category,
      departmentCode: (input.departmentCode || first.departmentCode || 'ADMIN').toUpperCase(),
      patientMrn: (input.patientMrn || first.patientMrn || '').toUpperCase(),
      patientName: input.patientName || first.patientName || '',
      tags: ['merged-pdf'],
      ocrStatus: 'SKIPPED',
      retentionYears: first.retentionYears || 7,
      retentionUntil: addYears(new Date(), first.retentionYears || 7),
      uploadedByName: input.actorName,
      uploadedByEmail: input.actorEmail,
    })
    .returning();

  await db.insert(vaultFileVersions).values({
    vaultFileId: created.id,
    versionNumber: 1,
    fileName,
    mimeType: 'application/pdf',
    fileSizeBytes: stored.byteSize,
    pageCount: merged.pageCount,
    storageDriver: stored.storageDriver,
    storageKey: stored.storageKey,
    fileDataBase64: '',
    sha256Hash: stored.sha256Hash,
    changeNote: `Merged ${buffers.length} Vault PDFs`,
    uploadedByName: input.actorName,
    uploadedByEmail: input.actorEmail,
  });

  await appendChainedAuditEvent({
    action: 'VAULT_PDF_MERGED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {newUid: created.uid, mergedIds: input.vaultFileIds, pageCount: merged.pageCount},
  });

  return {id: created.id, uid: created.uid, pageCount: merged.pageCount};
}

export async function burnInVaultRedactionsAndIssueRoi(input: {
  vaultFileId: number;
  boxes: PdfRedactionBox[];
  flattenedPages?: Array<{pageIndex: number; pngBase64: string}>;
  recipientName: string;
  recipientOrg?: string;
  purpose: string;
  saveToVault?: boolean;
  actorName: string;
  actorEmail: string;
}): Promise<{
  releaseCode: string;
  redactionCount: number;
  flatteningMode: 'RASTER_IRREVERSIBLE' | 'VECTOR_SCRUBBED';
  sha256Hash: string;
  pdfBase64: string;
  savedVaultUid?: string;
}> {
  if (!Array.isArray(input.boxes) || input.boxes.length === 0) {
    throw new Error('NO_REDACTION_BOXES');
  }
  const [row] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, input.vaultFileId)).limit(1);
  if (!row) throw new Error('VAULT_FILE_NOT_FOUND');

  const buffer = await getStoredObjectBuffer({
    storageDriver: row.storageDriver,
    storageKey: row.storageKey,
    fallbackBase64: row.fileDataBase64,
  });
  if (!buffer) throw new Error('VAULT_BINARY_MISSING');

  const releaseCode = makeCode('ROI');
  const burned = await burnInVisualRedactions({
    buffer,
    mimeType: row.mimeType,
    boxes: input.boxes,
    flattenedPages: input.flattenedPages,
    releaseCode,
    recipientName: input.recipientName.trim() || 'Authorized Recipient',
    purpose: input.purpose || 'LEGAL',
  });

  let savedVaultUid: string | undefined;
  if (input.saveToVault) {
    const stored = await putStoredObject({
      buffer: burned.redactedBuffer,
      prefix: 'roi',
      mimeType: 'application/pdf',
    });
    const uid = makeCode('VLT');
    await db.insert(vaultFiles).values({
      uid,
      title: `[REDACTED ROI] ${row.title}`,
      fileName: `${releaseCode}-${row.fileName.replace(/\.pdf$/i, '')}.pdf`,
      mimeType: 'application/pdf',
      fileSizeBytes: stored.byteSize,
      fileDataBase64: '',
      storageDriver: stored.storageDriver,
      storageKey: stored.storageKey,
      currentVersion: 1,
      pageCount: burned.pageCount,
      sha256Hash: stored.sha256Hash,
      category: row.category,
      departmentCode: row.departmentCode,
      patientMrn: '',
      patientName: 'REDACTED',
      tags: ['roi-redacted', 'burn-in', burned.flatteningMode.toLowerCase()],
      ocrStatus: 'SKIPPED',
      retentionYears: row.retentionYears,
      retentionUntil: row.retentionUntil,
      uploadedByName: input.actorName,
      uploadedByEmail: input.actorEmail,
    });
    savedVaultUid = uid;
  }

  await db.insert(roiReleases).values({
    releaseCode,
    recipientName: input.recipientName.trim() || 'Authorized Recipient',
    recipientOrg: (input.recipientOrg || '').trim(),
    purpose: (input.purpose || 'LEGAL').toUpperCase(),
    sourceType: 'VAULT_FILE',
    sourceId: row.id,
    sourceUid: row.uid,
    redactedFields: ['visual_burn_in_boxes', burned.flatteningMode],
    customKeywords: input.boxes.map((b) => b.label || 'PHI_REGION'),
    redactionCount: burned.redactionCount,
    contentHash: burned.sha256Hash,
    releasedByName: input.actorName,
    releasedByEmail: input.actorEmail,
  });

  await appendChainedAuditEvent({
    action: 'ROI_VISUAL_BURN_IN_RELEASED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      releaseCode,
      vaultFileId: row.id,
      vaultUid: row.uid,
      redactionCount: burned.redactionCount,
      flatteningMode: burned.flatteningMode,
      sha256Hash: burned.sha256Hash,
      recipientName: input.recipientName,
    },
  });

  return {
    releaseCode,
    redactionCount: burned.redactionCount,
    flatteningMode: burned.flatteningMode,
    sha256Hash: burned.sha256Hash,
    pdfBase64: burned.redactedBuffer.toString('base64'),
    savedVaultUid,
  };
}

// ============================================================================
// PILLAR 5: RETENTION DISPOSITION WORKFLOW & CERTIFICATES OF DESTRUCTION
// ============================================================================
export async function listDispositionRequests(): Promise<DispositionRequest[]> {
  const rows = await db
    .select()
    .from(dispositionRequests)
    .orderBy(desc(dispositionRequests.createdAt))
    .limit(150);
  return rows.map((r) => ({
    id: r.id,
    dispositionCode: r.dispositionCode,
    targetType: r.targetType as 'DOCUMENT' | 'VAULT_FILE',
    targetId: r.targetId,
    targetUid: r.targetUid,
    targetTitle: r.targetTitle,
    departmentCode: r.departmentCode,
    retentionUntil: r.retentionUntil ? r.retentionUntil.toISOString() : null,
    status: r.status,
    reason: r.reason,
    firstApproverName: r.firstApproverName,
    firstApproverEmail: r.firstApproverEmail,
    firstApprovedAt: r.firstApprovedAt ? r.firstApprovedAt.toISOString() : null,
    secondApproverName: r.secondApproverName,
    secondApproverEmail: r.secondApproverEmail,
    secondApprovedAt: r.secondApprovedAt ? r.secondApprovedAt.toISOString() : null,
    destroyedAt: r.destroyedAt ? r.destroyedAt.toISOString() : null,
    certificateCode: r.certificateCode,
    certificateHash: r.certificateHash,
    createdByName: r.createdByName,
    createdByEmail: r.createdByEmail,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function scanEligibleForDisposition(input: {
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<{queuedCount: number; blockedByLegalHoldCount: number}> {
  if (!canApproveDisposition(input.actorRole)) {
    throw new Error('FORBIDDEN_DISPOSITION');
  }
  const now = new Date();
  const [docs, files, existingReqs] = await Promise.all([
    db.select().from(documentInstances),
    db.select().from(vaultFiles),
    db.select().from(dispositionRequests),
  ]);

  const activeSet = new Set(
    existingReqs
      .filter((r) => r.status === 'QUEUED' || r.status === 'FIRST_APPROVED' || r.status === 'DESTROYED')
      .map((r) => `${r.targetType}:${r.targetId}`),
  );

  let queuedCount = 0;
  let blockedByLegalHoldCount = 0;

  for (const d of docs) {
    if (d.dispositionStatus === 'DESTROYED') continue;
    if (!d.retentionUntil || d.retentionUntil.getTime() > now.getTime()) continue;
    if (d.legalHold) {
      blockedByLegalHoldCount++;
      continue;
    }
    if (activeSet.has(`DOCUMENT:${d.id}`)) continue;
    await db.insert(dispositionRequests).values({
      dispositionCode: makeCode('DSP'),
      targetType: 'DOCUMENT',
      targetId: d.id,
      targetUid: d.uid,
      targetTitle: d.title,
      departmentCode: d.departmentCode,
      retentionUntil: d.retentionUntil,
      status: 'QUEUED',
      reason: 'Scheduled retention period expired',
      createdByName: input.actorName,
      createdByEmail: input.actorEmail,
    });
    queuedCount++;
  }

  for (const f of files) {
    if (f.dispositionStatus === 'DESTROYED') continue;
    if (!f.retentionUntil || f.retentionUntil.getTime() > now.getTime()) continue;
    if (f.legalHold) {
      blockedByLegalHoldCount++;
      continue;
    }
    if (activeSet.has(`VAULT_FILE:${f.id}`)) continue;
    await db.insert(dispositionRequests).values({
      dispositionCode: makeCode('DSP'),
      targetType: 'VAULT_FILE',
      targetId: f.id,
      targetUid: f.uid,
      targetTitle: f.title,
      departmentCode: f.departmentCode,
      retentionUntil: f.retentionUntil,
      status: 'QUEUED',
      reason: 'Scheduled retention period expired',
      createdByName: input.actorName,
      createdByEmail: input.actorEmail,
    });
    queuedCount++;
  }

  return {queuedCount, blockedByLegalHoldCount};
}

export async function createDispositionRequest(input: {
  targetType: 'DOCUMENT' | 'VAULT_FILE';
  targetId: number;
  reason?: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<DispositionRequest> {
  if (!canApproveDisposition(input.actorRole)) {
    throw new Error('FORBIDDEN_DISPOSITION');
  }
  let targetUid = '';
  let targetTitle = '';
  let departmentCode = 'ADMIN';
  let retentionUntil: Date | null = null;

  if (input.targetType === 'DOCUMENT') {
    const [d] = await db
      .select()
      .from(documentInstances)
      .where(eq(documentInstances.id, input.targetId))
      .limit(1);
    if (!d) throw new Error('TARGET_NOT_FOUND');
    if (d.legalHold) throw new Error('LEGAL_HOLD_BLOCKS_DISPOSITION');
    targetUid = d.uid;
    targetTitle = d.title;
    departmentCode = d.departmentCode;
    retentionUntil = d.retentionUntil;
  } else {
    const [f] = await db
      .select()
      .from(vaultFiles)
      .where(eq(vaultFiles.id, input.targetId))
      .limit(1);
    if (!f) throw new Error('TARGET_NOT_FOUND');
    if (f.legalHold) throw new Error('LEGAL_HOLD_BLOCKS_DISPOSITION');
    targetUid = f.uid;
    targetTitle = f.title;
    departmentCode = f.departmentCode;
    retentionUntil = f.retentionUntil;
  }

  const [created] = await db
    .insert(dispositionRequests)
    .values({
      dispositionCode: makeCode('DSP'),
      targetType: input.targetType,
      targetId: input.targetId,
      targetUid,
      targetTitle,
      departmentCode,
      retentionUntil,
      status: 'QUEUED',
      reason: (input.reason || 'Authorized scheduled records disposition').trim(),
      createdByName: input.actorName,
      createdByEmail: input.actorEmail,
    })
    .returning();

  await appendChainedAuditEvent({
    documentId: input.targetType === 'DOCUMENT' ? input.targetId : null,
    action: 'DISPOSITION_QUEUED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {dispositionCode: created.dispositionCode, targetType: input.targetType, targetUid},
  });

  return (await listDispositionRequests()).find((r) => r.id === created.id)!;
}

export async function approveDispositionStep(input: {
  requestId: number;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<DispositionRequest> {
  if (!canApproveDisposition(input.actorRole)) {
    throw new Error('FORBIDDEN_DISPOSITION');
  }
  const [req] = await db
    .select()
    .from(dispositionRequests)
    .where(eq(dispositionRequests.id, input.requestId))
    .limit(1);
  if (!req) throw new Error('DISPOSITION_NOT_FOUND');
  if (req.status === 'DESTROYED' || req.status === 'CANCELLED') {
    throw new Error('DISPOSITION_ALREADY_CLOSED');
  }

  // Re-verify Legal Hold before either approval step
  if (req.targetType === 'DOCUMENT') {
    const [d] = await db
      .select({legalHold: documentInstances.legalHold})
      .from(documentInstances)
      .where(eq(documentInstances.id, req.targetId))
      .limit(1);
    if (d?.legalHold) throw new Error('LEGAL_HOLD_BLOCKS_DISPOSITION');
  } else {
    const [f] = await db
      .select({legalHold: vaultFiles.legalHold})
      .from(vaultFiles)
      .where(eq(vaultFiles.id, req.targetId))
      .limit(1);
    if (f?.legalHold) throw new Error('LEGAL_HOLD_BLOCKS_DISPOSITION');
  }

  const now = new Date();
  if (req.status === 'QUEUED') {
    await db
      .update(dispositionRequests)
      .set({
        status: 'FIRST_APPROVED',
        firstApproverName: input.actorName,
        firstApproverEmail: input.actorEmail,
        firstApprovedAt: now,
        updatedAt: now,
      })
      .where(eq(dispositionRequests.id, req.id));

    await appendChainedAuditEvent({
      documentId: req.targetType === 'DOCUMENT' ? req.targetId : null,
      action: 'DISPOSITION_FIRST_APPROVED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {dispositionCode: req.dispositionCode, targetUid: req.targetUid},
    });
  } else if (req.status === 'FIRST_APPROVED') {
    // Enforce strict 4-eyes dual-control principle
    if (
      req.firstApproverEmail &&
      req.firstApproverEmail.toLowerCase() === input.actorEmail.toLowerCase()
    ) {
      throw new Error('DUAL_APPROVAL_REQUIRES_SECOND_OFFICER');
    }

    // Permanently purge binary / scrub PHI payload while retaining immutable metadata stub
    if (req.targetType === 'VAULT_FILE') {
      const [f] = await db
        .select()
        .from(vaultFiles)
        .where(eq(vaultFiles.id, req.targetId))
        .limit(1);
      if (f) {
        await deleteStoredObject({storageDriver: f.storageDriver, storageKey: f.storageKey});
        const versions = await db
          .select()
          .from(vaultFileVersions)
          .where(eq(vaultFileVersions.vaultFileId, f.id));
        for (const v of versions) {
          await deleteStoredObject({storageDriver: v.storageDriver, storageKey: v.storageKey});
        }
        await db.delete(vaultFileVersions).where(eq(vaultFileVersions.vaultFileId, f.id));
        await db
          .update(vaultFiles)
          .set({
            fileDataBase64: '',
            storageKey: '',
            ocrText: '[PURGED PER RETENTION DISPOSITION]',
            ocrSummary: '[PURGED]',
            patientName: '[PURGED]',
            patientMrn: '',
            dispositionStatus: 'DESTROYED',
            archivedAt: now,
            updatedAt: now,
          })
          .where(eq(vaultFiles.id, f.id));
      }
    } else {
      await db
        .update(documentInstances)
        .set({
          formData: {_disposed: true, disposedAt: now.toISOString()},
          patientName: '[PURGED]',
          patientMrn: '',
          patientDob: '',
          dispositionStatus: 'DESTROYED',
          status: 'VOID',
          voidReason: `Destroyed under Retention Disposition ${req.dispositionCode}`,
          voidedByName: input.actorName,
          voidedAt: now,
          archivedAt: now,
          updatedAt: now,
        })
        .where(eq(documentInstances.id, req.targetId));
    }

    const certificateCode = makeCode('COD');
    const certificateHash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          certificateCode,
          dispositionCode: req.dispositionCode,
          targetType: req.targetType,
          targetUid: req.targetUid,
          firstApproverEmail: req.firstApproverEmail,
          secondApproverEmail: input.actorEmail,
          destroyedAt: now.toISOString(),
        }),
      )
      .digest('hex');

    await db
      .update(dispositionRequests)
      .set({
        status: 'DESTROYED',
        secondApproverName: input.actorName,
        secondApproverEmail: input.actorEmail,
        secondApprovedAt: now,
        destroyedAt: now,
        certificateCode,
        certificateHash,
        updatedAt: now,
      })
      .where(eq(dispositionRequests.id, req.id));

    await appendChainedAuditEvent({
      documentId: req.targetType === 'DOCUMENT' ? req.targetId : null,
      action: 'CERTIFICATE_OF_DESTRUCTION_ISSUED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {
        dispositionCode: req.dispositionCode,
        certificateCode,
        certificateHash,
        targetType: req.targetType,
        targetUid: req.targetUid,
        firstApprover: req.firstApproverEmail,
        secondApprover: input.actorEmail,
      },
    });
  }

  return (await listDispositionRequests()).find((r) => r.id === req.id)!;
}

export async function cancelDispositionRequest(input: {
  requestId: number;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<boolean> {
  if (!canApproveDisposition(input.actorRole)) {
    throw new Error('FORBIDDEN_DISPOSITION');
  }
  const updated = await db
    .update(dispositionRequests)
    .set({status: 'CANCELLED', updatedAt: new Date()})
    .where(
      and(
        eq(dispositionRequests.id, input.requestId),
        or(eq(dispositionRequests.status, 'QUEUED'), eq(dispositionRequests.status, 'FIRST_APPROVED')),
      ),
    )
    .returning({id: dispositionRequests.id});
  return updated.length > 0;
}

// ============================================================================
// PILLAR 6: EVENT-DRIVEN DOCUMENT ROUTING RULES & SLA ESCALATIONS
// ============================================================================
export async function listRoutingRules(): Promise<RoutingRule[]> {
  await ensureEnterpriseDmsSeeded();
  const rows = await db.select().from(routingRules).orderBy(desc(routingRules.createdAt));
  return rows.map((r) => ({
    ...r,
    lastRunAt: r.lastRunAt ? r.lastRunAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function createRoutingRule(input: {
  name: string;
  triggerEvent: string;
  conditionDept?: string;
  conditionCategory?: string;
  conditionTag?: string;
  conditionMissingMrn?: boolean;
  slaHours?: number;
  actionType: string;
  actionTarget: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<RoutingRule> {
  if (!canManageRoutingRules(input.actorRole)) {
    throw new Error('FORBIDDEN_ROUTING_RULES');
  }
  const [created] = await db
    .insert(routingRules)
    .values({
      code: makeCode('RULE'),
      name: input.name.trim(),
      triggerEvent: input.triggerEvent.trim().toUpperCase(),
      conditionDept: (input.conditionDept || 'ALL').trim().toUpperCase(),
      conditionCategory: (input.conditionCategory || 'ALL').trim().toUpperCase(),
      conditionTag: (input.conditionTag || '').trim().toLowerCase(),
      conditionMissingMrn: Boolean(input.conditionMissingMrn),
      slaHours: Math.max(1, Math.min(720, Number(input.slaHours) || 24)),
      actionType: input.actionType.trim().toUpperCase(),
      actionTarget: input.actionTarget.trim().toUpperCase(),
      isActive: true,
      createdByEmail: input.actorEmail,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'ROUTING_RULE_CREATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {ruleCode: created.code, name: created.name, triggerEvent: created.triggerEvent},
  });

  return {
    ...created,
    lastRunAt: null,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function toggleRoutingRule(input: {
  id: number;
  isActive: boolean;
  actorRole: string;
}): Promise<boolean> {
  if (!canManageRoutingRules(input.actorRole)) {
    throw new Error('FORBIDDEN_ROUTING_RULES');
  }
  const res = await db
    .update(routingRules)
    .set({isActive: input.isActive, updatedAt: new Date()})
    .where(eq(routingRules.id, input.id))
    .returning({id: routingRules.id});
  return res.length > 0;
}

export async function triggerRoutingRulesForEvent(input: {
  triggerEvent: string;
  targetType: 'DOCUMENT' | 'VAULT_FILE' | 'CONTRACT' | 'CAPTURE_ITEM';
  targetId: number;
  targetLabel: string;
  departmentCode: string;
  category?: string;
  tags?: string[];
  missingMrn?: boolean;
  actorName: string;
  actorEmail: string;
}): Promise<number> {
  await ensureEnterpriseDmsSeeded();
  const rules = await db
    .select()
    .from(routingRules)
    .where(and(eq(routingRules.isActive, true), eq(routingRules.triggerEvent, input.triggerEvent)));

  const tagsLower = (input.tags ?? []).map((t) => t.toLowerCase());
  const now = new Date();
  let triggered = 0;

  for (const rule of rules) {
    if (rule.conditionDept !== 'ALL' && rule.conditionDept !== input.departmentCode.toUpperCase()) {
      continue;
    }
    if (
      rule.conditionCategory !== 'ALL' &&
      input.category &&
      rule.conditionCategory !== input.category.toUpperCase()
    ) {
      continue;
    }
    if (rule.conditionTag && !tagsLower.includes(rule.conditionTag.toLowerCase())) {
      continue;
    }
    if (rule.conditionMissingMrn && !input.missingMrn) {
      continue;
    }

    if (
      rule.actionType === 'AUTO_RESTRICT' &&
      (input.targetType === 'VAULT_FILE' || input.targetType === 'DOCUMENT')
    ) {
      await db.insert(documentAcls).values({
        resourceType: input.targetType,
        resourceId: input.targetId,
        granteeType: 'ROLE',
        granteeValue: normalizeRole(rule.actionTarget || 'ADMIN'),
        permission: 'ADMIN',
        isRestrictedMode: true,
        reason: `Auto-restricted by Routing Rule ${rule.code}: ${rule.name}`,
        grantedByName: 'DMS Routing Engine',
        grantedByEmail: input.actorEmail,
      });
    } else if (
      rule.actionType === 'AUTO_TAG' &&
      (input.targetType === 'VAULT_FILE' || input.targetType === 'DOCUMENT')
    ) {
      const tagToAdd = (rule.actionTarget || 'auto-routed').trim().toLowerCase();
      if (tagToAdd) {
        if (input.targetType === 'VAULT_FILE') {
          const [vf] = await db
            .select({tags: vaultFiles.tags})
            .from(vaultFiles)
            .where(eq(vaultFiles.id, input.targetId))
            .limit(1);
          if (vf) {
            const currentTags = Array.isArray(vf.tags) ? vf.tags.map(String) : [];
            if (!currentTags.some((t) => t.toLowerCase() === tagToAdd)) {
              const nextTags = [...currentTags, tagToAdd];
              await db
                .update(vaultFiles)
                .set({tags: nextTags, updatedAt: now})
                .where(eq(vaultFiles.id, input.targetId));
            }
          }
        } else {
          const [doc] = await db
            .select({tags: documentInstances.tags})
            .from(documentInstances)
            .where(eq(documentInstances.id, input.targetId))
            .limit(1);
          if (doc) {
            const currentTags = Array.isArray(doc.tags) ? doc.tags.map(String) : [];
            if (!currentTags.some((t) => t.toLowerCase() === tagToAdd)) {
              const nextTags = [...currentTags, tagToAdd];
              await db
                .update(documentInstances)
                .set({tags: nextTags, updatedAt: now})
                .where(eq(documentInstances.id, input.targetId));
            }
          }
        }
        await appendChainedAuditEvent({
          documentId: input.targetType === 'DOCUMENT' ? input.targetId : null,
          action: 'ROUTING_RULE_AUTO_TAGGED',
          actorName: 'DMS Routing Engine',
          actorEmail: input.actorEmail,
          details: {
            ruleCode: rule.code,
            targetType: input.targetType,
            targetId: input.targetId,
            tagAdded: tagToAdd,
          },
        });
      }
    } else if (rule.actionType === 'NOTIFY_ROLE') {
      const targetRole = normalizeRole(rule.actionTarget || 'ADMIN');
      const allActiveStaff = await db
        .select({email: users.email, displayName: users.displayName, role: users.role})
        .from(users)
        .where(eq(users.isActive, true));
      const matchedStaff = allActiveStaff.filter((u) => normalizeRole(u.role) === targetRole);

      if (matchedStaff.length > 0) {
        for (const staff of matchedStaff.slice(0, 12)) {
          await db.insert(routingTasks).values({
            taskCode: makeCode('NTF'),
            ruleId: rule.id,
            ruleName: rule.name,
            targetType: input.targetType,
            targetId: input.targetId,
            targetLabel: input.targetLabel,
            assignedRole: targetRole,
            assignedEmail: staff.email,
            status: 'OPEN',
            dueAt: addHours(now, rule.slaHours),
            notes: `[ROLE NOTIFICATION] Rule ${rule.code} notified ${staff.displayName || staff.email} (${targetRole}).`,
          });
        }
      } else {
        await db.insert(routingTasks).values({
          taskCode: makeCode('NTF'),
          ruleId: rule.id,
          ruleName: rule.name,
          targetType: input.targetType,
          targetId: input.targetId,
          targetLabel: input.targetLabel,
          assignedRole: targetRole,
          assignedEmail: '',
          status: 'OPEN',
          dueAt: addHours(now, rule.slaHours),
          notes: `[ROLE NOTIFICATION] Rule ${rule.code} broadcast to role ${targetRole}.`,
        });
      }

      await appendChainedAuditEvent({
        documentId: input.targetType === 'DOCUMENT' ? input.targetId : null,
        action: 'ROUTING_RULE_ROLE_NOTIFIED',
        actorName: 'DMS Routing Engine',
        actorEmail: input.actorEmail,
        details: {
          ruleCode: rule.code,
          targetRole,
          notifiedCount: Math.max(1, matchedStaff.length),
          targetType: input.targetType,
          targetId: input.targetId,
        },
      });
    } else {
      await db.insert(routingTasks).values({
        taskCode: makeCode('TSK'),
        ruleId: rule.id,
        ruleName: rule.name,
        targetType: input.targetType,
        targetId: input.targetId,
        targetLabel: input.targetLabel,
        assignedRole: normalizeRole(rule.actionTarget || 'ADMIN'),
        status: 'OPEN',
        dueAt: addHours(now, rule.slaHours),
        notes: `Triggered automatically by rule ${rule.code}`,
      });
    }

    await db
      .update(routingRules)
      .set({lastRunAt: now, updatedAt: now})
      .where(eq(routingRules.id, rule.id));
    triggered++;
  }
  return triggered;
}

export async function evaluateRoutingSlaAndRules(input: {
  actorName: string;
  actorEmail: string;
}): Promise<{escalatedCount: number; contractTasksCreated: number; reviewTasksCreated: number}> {
  await ensureEnterpriseDmsSeeded();
  const now = new Date();
  let escalatedCount = 0;
  let contractTasksCreated = 0;
  let reviewTasksCreated = 0;

  // 1. Escalate overdue open routing tasks
  const openTasks = await db.select().from(routingTasks).where(eq(routingTasks.status, 'OPEN'));
  for (const t of openTasks) {
    if (t.dueAt && t.dueAt.getTime() < now.getTime()) {
      await db
        .update(routingTasks)
        .set({status: 'ESCALATED', escalatedAt: now, updatedAt: now})
        .where(eq(routingTasks.id, t.id));
      escalatedCount++;
    }
  }

  // 2. Check contracts expiring within 60 days
  const [contractRule] = await db
    .select()
    .from(routingRules)
    .where(and(eq(routingRules.isActive, true), eq(routingRules.triggerEvent, 'CONTRACT_EXPIRING')))
    .limit(1);

  if (contractRule) {
    const allContracts = await db.select().from(contracts);
    const existingContractTaskIds = new Set(
      openTasks.filter((t) => t.targetType === 'CONTRACT').map((t) => t.targetId),
    );
    const cutoff = now.getTime() + 60 * 86_400_000;
    for (const c of allContracts) {
      if (c.status === 'TERMINATED' || !c.endDate || existingContractTaskIds.has(c.id)) continue;
      const endMs = Date.parse(c.endDate);
      if (Number.isFinite(endMs) && endMs <= cutoff) {
        await db.insert(routingTasks).values({
          taskCode: makeCode('TSK'),
          ruleId: contractRule.id,
          ruleName: contractRule.name,
          targetType: 'CONTRACT',
          targetId: c.id,
          targetLabel: `${c.contractCode} · ${c.title} (expires ${c.endDate})`,
          assignedRole: contractRule.actionTarget || 'PROCUREMENT_MANAGER',
          status: 'OPEN',
          dueAt: addHours(now, contractRule.slaHours),
          notes: 'Contract renewal review triggered by 60-day expiry window.',
        });
        contractTasksCreated++;
      }
    }
  }

  // 3. Check clinical documents sitting IN_REVIEW past SLA
  const [reviewRule] = await db
    .select()
    .from(routingRules)
    .where(and(eq(routingRules.isActive, true), eq(routingRules.triggerEvent, 'DOCUMENT_SUBMITTED')))
    .limit(1);

  if (reviewRule) {
    const reviewDocs = await db
      .select()
      .from(documentInstances)
      .where(eq(documentInstances.status, 'IN_REVIEW'));
    const existingDocTaskIds = new Set(
      openTasks.filter((t) => t.targetType === 'DOCUMENT').map((t) => t.targetId),
    );
    for (const d of reviewDocs) {
      if (existingDocTaskIds.has(d.id)) continue;
      const ageHrs = (now.getTime() - d.updatedAt.getTime()) / 3_600_000;
      if (ageHrs >= reviewRule.slaHours) {
        await db.insert(routingTasks).values({
          taskCode: makeCode('TSK'),
          ruleId: reviewRule.id,
          ruleName: reviewRule.name,
          targetType: 'DOCUMENT',
          targetId: d.id,
          targetLabel: `${d.uid} · ${d.title}`,
          assignedRole: reviewRule.actionTarget || 'EXECUTIVE',
          status: 'ESCALATED',
          dueAt: addHours(d.updatedAt, reviewRule.slaHours),
          escalatedAt: now,
          notes: `Pending review for ${Math.round(ageHrs)} hours (SLA: ${reviewRule.slaHours}h).`,
        });
        reviewTasksCreated++;
      }
    }
  }

  await appendChainedAuditEvent({
    action: 'ROUTING_SLA_EVALUATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {escalatedCount, contractTasksCreated, reviewTasksCreated},
  });

  return {escalatedCount, contractTasksCreated, reviewTasksCreated};
}

export async function listRoutingTasks(status?: string): Promise<RoutingTask[]> {
  await ensureEnterpriseDmsSeeded();
  const rows = await db
    .select()
    .from(routingTasks)
    .where(status && status !== 'ALL' ? eq(routingTasks.status, status) : undefined)
    .orderBy(desc(routingTasks.createdAt))
    .limit(150);
  const now = Date.now();
  return rows.map((r) => ({
    ...r,
    dueAt: r.dueAt ? r.dueAt.toISOString() : null,
    escalatedAt: r.escalatedAt ? r.escalatedAt.toISOString() : null,
    completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    isOverdue: Boolean(r.status !== 'COMPLETED' && r.dueAt && r.dueAt.getTime() < now),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function completeRoutingTask(input: {
  id: number;
  notes?: string;
  actorName: string;
  actorEmail: string;
}): Promise<boolean> {
  const updated = await db
    .update(routingTasks)
    .set({
      status: 'COMPLETED',
      completedByName: input.actorName,
      completedAt: new Date(),
      notes: input.notes?.trim() || 'Completed',
      updatedAt: new Date(),
    })
    .where(eq(routingTasks.id, input.id))
    .returning({id: routingTasks.id});
  return updated.length > 0;
}

// ============================================================================
// PILLAR 7B: M-FILES SAVED METADATA VIEWS & CROSS-DOCUMENT RELATIONSHIP LINKS
// ============================================================================
export async function listSavedMetadataViews(viewerEmail: string): Promise<SavedMetadataView[]> {
  await ensureEnterpriseDmsSeeded();
  const rows = await db
    .select()
    .from(savedMetadataViews)
    .where(
      or(
        eq(savedMetadataViews.isShared, true),
        eq(savedMetadataViews.ownerEmail, viewerEmail.trim().toLowerCase()),
      ),
    )
    .orderBy(desc(savedMetadataViews.createdAt));

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    entityType: r.entityType,
    filtersJson: (r.filtersJson as SavedMetadataViewFilters) ?? {},
    isShared: r.isShared,
    ownerEmail: r.ownerEmail,
    ownerName: r.ownerName,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function createSavedMetadataView(input: {
  name: string;
  description?: string;
  entityType: 'ALL' | 'DOCUMENTS' | 'VAULT_FILES' | 'POLICIES';
  filtersJson: SavedMetadataViewFilters;
  isShared?: boolean;
  actorName: string;
  actorEmail: string;
}): Promise<SavedMetadataView> {
  const [created] = await db
    .insert(savedMetadataViews)
    .values({
      name: input.name.trim(),
      description: (input.description || '').trim(),
      entityType: input.entityType || 'ALL',
      filtersJson: input.filtersJson ?? {},
      isShared: input.isShared ?? true,
      ownerEmail: input.actorEmail.trim().toLowerCase(),
      ownerName: input.actorName,
    })
    .returning();

  return {
    id: created.id,
    name: created.name,
    description: created.description,
    entityType: created.entityType,
    filtersJson: (created.filtersJson as SavedMetadataViewFilters) ?? {},
    isShared: created.isShared,
    ownerEmail: created.ownerEmail,
    ownerName: created.ownerName,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function deleteSavedMetadataView(
  id: number,
  actor?: {email: string; role: string},
): Promise<boolean> {
  const [existing] = await db
    .select({id: savedMetadataViews.id, ownerEmail: savedMetadataViews.ownerEmail})
    .from(savedMetadataViews)
    .where(eq(savedMetadataViews.id, id))
    .limit(1);
  if (!existing) return false;
  if (actor) {
    const roleUpper = normalizeRole(actor.role);
    const isOwner = existing.ownerEmail.toLowerCase() === actor.email.toLowerCase();
    if (!isOwner && roleUpper !== 'ADMIN' && roleUpper !== 'EXECUTIVE') {
      throw new Error('FORBIDDEN_SAVED_VIEW_DELETE');
    }
  }
  const res = await db
    .delete(savedMetadataViews)
    .where(eq(savedMetadataViews.id, id))
    .returning({id: savedMetadataViews.id});
  return res.length > 0;
}

export async function executeSavedMetadataView(input: {
  viewId: number;
  viewer: {email: string; role: string};
}): Promise<{view: SavedMetadataView; results: DmsSearchHit[]}> {
  const [row] = await db
    .select()
    .from(savedMetadataViews)
    .where(eq(savedMetadataViews.id, input.viewId))
    .limit(1);
  if (!row) throw new Error('SAVED_VIEW_NOT_FOUND');

  const f = (row.filtersJson as SavedMetadataViewFilters) ?? {};
  const results: DmsSearchHit[] = [];
  const qLower = (f.query || '').trim().toLowerCase();

  if (row.entityType === 'ALL' || row.entityType === 'DOCUMENTS') {
    const docs = await db
      .select()
      .from(documentInstances)
      .orderBy(desc(documentInstances.updatedAt))
      .limit(200);
    for (const d of docs) {
      if (f.departmentCode && f.departmentCode !== 'ALL' && d.departmentCode !== f.departmentCode) continue;
      if (f.status && f.status !== 'ALL' && d.status !== f.status) continue;
      if (f.legalHoldOnly && !d.legalHold) continue;
      if (f.requiresCosignOnly && !(d.requiresCosign && !d.cosignedAt)) continue;
      const tags = Array.isArray(d.tags) ? d.tags.map(String) : [];
      if (f.tag && !tags.some((t) => t.toLowerCase().includes(f.tag!.toLowerCase()))) continue;
      if (qLower && !`${d.uid} ${d.title} ${d.patientName} ${d.patientMrn}`.toLowerCase().includes(qLower)) continue;
      const acl = await checkResourceAclAccess({
        resourceType: 'DOCUMENT',
        resourceId: d.id,
        viewer: input.viewer,
      });
      if (!acl.allowed) continue;
      results.push({
        sourceType: 'DOCUMENT',
        id: d.id,
        uidOrCode: d.uid,
        title: d.title,
        departmentCode: d.departmentCode,
        status: d.status,
        patientName: d.patientName,
        patientMrn: d.patientMrn,
        tags,
        snippet: d.legalHold ? `Legal Hold: ${d.legalHoldReason}` : `${d.templateCode} · v${d.versionNumber}`,
        matchedIn: 'Metadata View',
        updatedAt: d.updatedAt.toISOString(),
      });
    }
  }

  if (row.entityType === 'ALL' || row.entityType === 'VAULT_FILES') {
    const files = await db
      .select()
      .from(vaultFiles)
      .orderBy(desc(vaultFiles.updatedAt))
      .limit(200);
    for (const vf of files) {
      if (f.departmentCode && f.departmentCode !== 'ALL' && vf.departmentCode !== f.departmentCode) continue;
      if (f.category && f.category !== 'ALL' && vf.category !== f.category) continue;
      if (f.legalHoldOnly && !vf.legalHold) continue;
      const tags = Array.isArray(vf.tags) ? vf.tags.map(String) : [];
      if (f.tag && !tags.some((t) => t.toLowerCase().includes(f.tag!.toLowerCase()))) continue;
      if (qLower && !`${vf.uid} ${vf.title} ${vf.fileName} ${vf.ocrSummary}`.toLowerCase().includes(qLower)) continue;
      const acl = await checkResourceAclAccess({
        resourceType: 'VAULT_FILE',
        resourceId: vf.id,
        viewer: input.viewer,
      });
      if (!acl.allowed) continue;
      results.push({
        sourceType: 'VAULT_FILE',
        id: vf.id,
        uidOrCode: vf.uid,
        title: vf.title,
        departmentCode: vf.departmentCode,
        status: vf.category,
        patientName: vf.patientName,
        patientMrn: vf.patientMrn,
        tags,
        snippet: vf.ocrSummary || vf.fileName,
        matchedIn: 'Vault Metadata View',
        updatedAt: vf.updatedAt.toISOString(),
      });
    }
  }

  if (row.entityType === 'ALL' || row.entityType === 'POLICIES') {
    const pols = await db
      .select()
      .from(policyDocuments)
      .orderBy(desc(policyDocuments.updatedAt))
      .limit(100);
    const now = Date.now();
    for (const p of pols) {
      if (f.departmentCode && f.departmentCode !== 'ALL' && p.departmentCode !== f.departmentCode) continue;
      if (f.expiringWithinDays && p.nextReviewDate) {
        const revMs = Date.parse(p.nextReviewDate);
        if (!Number.isFinite(revMs) || revMs > now + f.expiringWithinDays * 86_400_000) continue;
      }
      if (qLower && !`${p.policyCode} ${p.title} ${p.summary}`.toLowerCase().includes(qLower)) continue;
      results.push({
        sourceType: 'POLICY',
        id: p.id,
        uidOrCode: `${p.policyCode} v${p.version}`,
        title: p.title,
        departmentCode: p.departmentCode,
        status: p.status,
        snippet: p.nextReviewDate ? `Next Review: ${p.nextReviewDate} — ${p.summary}` : p.summary,
        matchedIn: 'Policy Governance View',
        updatedAt: p.updatedAt.toISOString(),
      });
    }
  }

  return {
    view: {
      id: row.id,
      name: row.name,
      description: row.description,
      entityType: row.entityType,
      filtersJson: f,
      isShared: row.isShared,
      ownerEmail: row.ownerEmail,
      ownerName: row.ownerName,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    },
    results: results.slice(0, 80),
  };
}

export async function listDocumentLinks(filter?: {
  sourceType?: 'DOCUMENT' | 'VAULT_FILE';
  sourceId?: number;
}): Promise<DocumentLinkRecord[]> {
  const rows =
    filter?.sourceType && filter?.sourceId
      ? await db
          .select()
          .from(documentLinks)
          .where(
            or(
              and(
                eq(documentLinks.sourceType, filter.sourceType),
                eq(documentLinks.sourceId, filter.sourceId),
              ),
              and(
                eq(documentLinks.targetType, filter.sourceType),
                eq(documentLinks.targetId, filter.sourceId),
              ),
            ),
          )
          .orderBy(desc(documentLinks.createdAt))
      : await db.select().from(documentLinks).orderBy(desc(documentLinks.createdAt)).limit(120);

  if (rows.length === 0) return [];

  const docIds = new Set<number>();
  const vaultIds = new Set<number>();
  for (const r of rows) {
    if (r.sourceType === 'DOCUMENT') docIds.add(r.sourceId);
    else vaultIds.add(r.sourceId);
    if (r.targetType === 'DOCUMENT') docIds.add(r.targetId);
    else vaultIds.add(r.targetId);
  }

  const [docRows, vaultRows] = await Promise.all([
    docIds.size > 0
      ? db
          .select({id: documentInstances.id, uid: documentInstances.uid, title: documentInstances.title})
          .from(documentInstances)
          .where(inArray(documentInstances.id, Array.from(docIds)))
      : Promise.resolve([]),
    vaultIds.size > 0
      ? db
          .select({id: vaultFiles.id, uid: vaultFiles.uid, title: vaultFiles.title})
          .from(vaultFiles)
          .where(inArray(vaultFiles.id, Array.from(vaultIds)))
      : Promise.resolve([]),
  ]);

  const docMap = new Map(docRows.map((d) => [d.id, d]));
  const vaultMap = new Map(vaultRows.map((v) => [v.id, v]));

  return rows.map((r) => {
    const src = r.sourceType === 'DOCUMENT' ? docMap.get(r.sourceId) : vaultMap.get(r.sourceId);
    const tgt = r.targetType === 'DOCUMENT' ? docMap.get(r.targetId) : vaultMap.get(r.targetId);
    return {
      id: r.id,
      sourceType: r.sourceType as 'DOCUMENT' | 'VAULT_FILE',
      sourceId: r.sourceId,
      targetType: r.targetType as 'DOCUMENT' | 'VAULT_FILE',
      targetId: r.targetId,
      relationType: r.relationType,
      notes: r.notes,
      sourceTitle: src?.title || `${r.sourceType} #${r.sourceId}`,
      sourceUid: src?.uid || `#${r.sourceId}`,
      targetTitle: tgt?.title || `${r.targetType} #${r.targetId}`,
      targetUid: tgt?.uid || `#${r.targetId}`,
      createdByName: r.createdByName,
      createdByEmail: r.createdByEmail,
      createdAt: r.createdAt.toISOString(),
    };
  });
}

export async function createDocumentLink(input: {
  sourceType: 'DOCUMENT' | 'VAULT_FILE';
  sourceId: number;
  targetType: 'DOCUMENT' | 'VAULT_FILE';
  targetId: number;
  relationType: string;
  notes?: string;
  actorName: string;
  actorEmail: string;
}): Promise<DocumentLinkRecord> {
  if (input.sourceType === input.targetType && input.sourceId === input.targetId) {
    throw new Error('CANNOT_LINK_TO_SELF');
  }
  const [created] = await db
    .insert(documentLinks)
    .values({
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      targetType: input.targetType,
      targetId: input.targetId,
      relationType: (input.relationType || 'SUPPORTS').trim().toUpperCase(),
      notes: (input.notes || '').trim(),
      createdByName: input.actorName,
      createdByEmail: input.actorEmail,
    })
    .onConflictDoNothing()
    .returning();

  const list = await listDocumentLinks({sourceType: input.sourceType, sourceId: input.sourceId});
  const match = list.find(
    (l) =>
      (created && l.id === created.id) ||
      (l.targetType === input.targetType && l.targetId === input.targetId),
  );
  if (!match) throw new Error('LINK_CREATE_FAILED');
  return match;
}

export async function deleteDocumentLink(
  id: number,
  actor?: {email: string; role: string},
): Promise<boolean> {
  const [existing] = await db
    .select({id: documentLinks.id, createdByEmail: documentLinks.createdByEmail})
    .from(documentLinks)
    .where(eq(documentLinks.id, id))
    .limit(1);
  if (!existing) return false;
  if (actor) {
    const roleUpper = normalizeRole(actor.role);
    const isCreator = existing.createdByEmail.toLowerCase() === actor.email.toLowerCase();
    if (!isCreator && roleUpper !== 'ADMIN' && roleUpper !== 'EXECUTIVE') {
      throw new Error('FORBIDDEN_LINK_DELETE');
    }
  }
  const res = await db
    .delete(documentLinks)
    .where(eq(documentLinks.id, id))
    .returning({id: documentLinks.id});
  return res.length > 0;
}

// ============================================================================
// PILLAR 8A: RANKED POSTGRESQL FULL-TEXT SEARCH (tsvector + websearch_to_tsquery)
// ============================================================================
export async function rankedFullTextDmsSearch(
  query: string,
  viewer: {role: string; email: string},
): Promise<DmsSearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const [opsRow] = await db
    .select({restrictHrFinance: opsSettings.restrictHrFinance})
    .from(opsSettings)
    .where(eq(opsSettings.slug, 'default'))
    .limit(1);
  const restrictHrFin = opsRow?.restrictHrFinance ?? true;
  const emailLower = viewer.email.toLowerCase();

  // Parameterized PostgreSQL websearch_to_tsquery supports quoted phrases, AND/OR, and -exclusions!
  const [docRes, vaultRes, polRes] = await Promise.all([
    pool.query<{
      id: number;
      uid: string;
      title: string;
      department_code: string;
      status: string;
      patient_name: string;
      patient_mrn: string;
      author_email: string;
      tags: unknown;
      updated_at: Date;
      rank: number;
      snippet: string;
    }>(
      `SELECT id, uid, title, department_code, status, patient_name, patient_mrn, author_email, tags, updated_at,
              ts_rank_cd(
                (to_tsvector('english', coalesce(uid,'') || ' ' || coalesce(title,'') || ' ' || coalesce(template_code,'') || ' ' || coalesce(patient_name,'') || ' ' || coalesce(patient_mrn,'')) || to_tsvector('english', form_data)),
                websearch_to_tsquery('english', $1)
              )::float8 AS rank,
              ts_headline(
                'english',
                coalesce(title,'') || ' — ' || coalesce(patient_name,'') || ' ' || coalesce(form_data::text,''),
                websearch_to_tsquery('english', $1),
                'MaxWords=28, MinWords=10, StartSel=[[, StopSel=]]'
              ) AS snippet
       FROM document_instances
       WHERE disposition_status != 'DESTROYED'
         AND (
           (to_tsvector('english', coalesce(uid,'') || ' ' || coalesce(title,'') || ' ' || coalesce(template_code,'') || ' ' || coalesce(patient_name,'') || ' ' || coalesce(patient_mrn,'')) || to_tsvector('english', form_data))
           @@ websearch_to_tsquery('english', $1)
           OR uid ILIKE $2
           OR patient_mrn ILIKE $2
           OR template_code ILIKE $2
         )
       ORDER BY rank DESC, updated_at DESC
       LIMIT 30`,
      [q, `%${q}%`],
    ),
    pool.query<{
      id: number;
      uid: string;
      title: string;
      file_name: string;
      department_code: string;
      category: string;
      patient_name: string;
      patient_mrn: string;
      uploaded_by_email: string;
      tags: unknown;
      updated_at: Date;
      rank: number;
      snippet: string;
    }>(
      `SELECT id, uid, title, file_name, department_code, category, patient_name, patient_mrn, uploaded_by_email, tags, updated_at,
              ts_rank_cd(
                (to_tsvector('english', coalesce(uid,'') || ' ' || coalesce(title,'') || ' ' || coalesce(file_name,'') || ' ' || coalesce(patient_name,'') || ' ' || coalesce(patient_mrn,'') || ' ' || coalesce(ocr_summary,'') || ' ' || coalesce(ocr_text,'')) || to_tsvector('english', tags)),
                websearch_to_tsquery('english', $1)
              )::float8 AS rank,
              ts_headline(
                'english',
                coalesce(ocr_text, '') || ' ' || coalesce(ocr_summary, '') || ' ' || coalesce(title, ''),
                websearch_to_tsquery('english', $1),
                'MaxWords=28, MinWords=10, StartSel=[[, StopSel=]]'
              ) AS snippet
       FROM vault_files
       WHERE disposition_status != 'DESTROYED'
         AND (
           (to_tsvector('english', coalesce(uid,'') || ' ' || coalesce(title,'') || ' ' || coalesce(file_name,'') || ' ' || coalesce(patient_name,'') || ' ' || coalesce(patient_mrn,'') || ' ' || coalesce(ocr_summary,'') || ' ' || coalesce(ocr_text,'')) || to_tsvector('english', tags))
           @@ websearch_to_tsquery('english', $1)
           OR uid ILIKE $2
           OR patient_mrn ILIKE $2
           OR file_name ILIKE $2
         )
       ORDER BY rank DESC, updated_at DESC
       LIMIT 30`,
      [q, `%${q}%`],
    ),
    pool.query<{
      id: number;
      policy_code: string;
      version: string;
      title: string;
      department_code: string;
      status: string;
      updated_at: Date;
      rank: number;
      snippet: string;
    }>(
      `SELECT id, policy_code, version, title, department_code, status, updated_at,
              ts_rank_cd(
                to_tsvector('english', coalesce(policy_code,'') || ' ' || coalesce(title,'') || ' ' || coalesce(summary,'') || ' ' || coalesce(body_markdown,'')),
                websearch_to_tsquery('english', $1)
              )::float8 AS rank,
              ts_headline(
                'english',
                coalesce(summary,'') || ' ' || coalesce(body_markdown,''),
                websearch_to_tsquery('english', $1),
                'MaxWords=28, MinWords=10, StartSel=[[, StopSel=]]'
              ) AS snippet
       FROM policy_documents
       WHERE to_tsvector('english', coalesce(policy_code,'') || ' ' || coalesce(title,'') || ' ' || coalesce(summary,'') || ' ' || coalesce(body_markdown,''))
             @@ websearch_to_tsquery('english', $1)
          OR policy_code ILIKE $2
       ORDER BY rank DESC, updated_at DESC
       LIMIT 20`,
      [q, `%${q}%`],
    ),
  ]);

  const hits: DmsSearchHit[] = [];

  for (const d of docRes.rows) {
    if (
      restrictHrFin &&
      !canAccessSensitiveDept(
        viewer.role,
        d.department_code,
        Boolean(d.author_email && d.author_email.toLowerCase() === emailLower),
      )
    ) {
      continue;
    }
    const acl = await checkResourceAclAccess({resourceType: 'DOCUMENT', resourceId: d.id, viewer});
    if (!acl.allowed) continue;
    hits.push({
      sourceType: 'DOCUMENT',
      id: d.id,
      uidOrCode: d.uid,
      title: d.title,
      departmentCode: d.department_code,
      status: d.status,
      patientName: d.patient_name,
      patientMrn: d.patient_mrn,
      tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
      snippet: (d.snippet || d.title).replace(/["{}[\]]/g, ' '),
      matchedIn: 'PostgreSQL Ranked Full-Text (Document)',
      rankScore: Number((d.rank || 0.05).toFixed(4)),
      updatedAt: new Date(d.updated_at).toISOString(),
    });
  }

  for (const f of vaultRes.rows) {
    if (
      restrictHrFin &&
      !canAccessSensitiveDept(
        viewer.role,
        f.department_code,
        Boolean(f.uploaded_by_email && f.uploaded_by_email.toLowerCase() === emailLower),
      )
    ) {
      continue;
    }
    const acl = await checkResourceAclAccess({resourceType: 'VAULT_FILE', resourceId: f.id, viewer});
    if (!acl.allowed) continue;
    hits.push({
      sourceType: 'VAULT_FILE',
      id: f.id,
      uidOrCode: f.uid,
      title: f.title,
      departmentCode: f.department_code,
      status: f.category,
      patientName: f.patient_name,
      patientMrn: f.patient_mrn,
      tags: Array.isArray(f.tags) ? f.tags.map(String) : [],
      snippet: f.snippet || f.file_name,
      matchedIn: 'PostgreSQL Ranked Full-Text (Vault OCR)',
      rankScore: Number((f.rank || 0.05).toFixed(4)),
      updatedAt: new Date(f.updated_at).toISOString(),
    });
  }

  for (const p of polRes.rows) {
    hits.push({
      sourceType: 'POLICY',
      id: p.id,
      uidOrCode: `${p.policy_code} v${p.version}`,
      title: p.title,
      departmentCode: p.department_code,
      status: p.status,
      snippet: p.snippet || p.title,
      matchedIn: 'PostgreSQL Ranked Full-Text (Policy/SOP)',
      rankScore: Number((p.rank || 0.05).toFixed(4)),
      updatedAt: new Date(p.updated_at).toISOString(),
    });
  }

  hits.sort((a, b) => (b.rankScore ?? 0) - (a.rankScore ?? 0));
  return hits.slice(0, 60);
}

// ============================================================================
// PILLAR 8B: PKI X.509 SIGNING FOR VAULT FILES & CLINICAL DOCUMENTS
// ============================================================================
export async function signVaultFileWithPki(input: {
  vaultFileId: number;
  reason: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<{pkiMeta: PkiSignatureMeta; newVersion: VaultFileVersion; signedPdfBase64: string}> {
  if (!canSignPki(input.actorRole)) {
    throw new Error('FORBIDDEN_PKI_SIGN');
  }
  const [row] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, input.vaultFileId)).limit(1);
  if (!row) throw new Error('VAULT_FILE_NOT_FOUND');

  const buffer = await getStoredObjectBuffer({
    storageDriver: row.storageDriver,
    storageKey: row.storageKey,
    fallbackBase64: row.fileDataBase64,
  });
  if (!buffer) throw new Error('VAULT_BINARY_MISSING');

  const signed = await signPdfBufferWithPki({
    buffer,
    mimeType: row.mimeType,
    documentUid: row.uid,
    signerName: input.actorName,
    signerEmail: input.actorEmail,
    signerRole: input.actorRole,
    reason: input.reason || 'Official Hospital PKI Seal',
  });

  const pdfName = row.fileName.toLowerCase().endsWith('.pdf')
    ? row.fileName
    : `${row.fileName}.pdf`;

  const newVersion = await uploadNewVaultFileVersion({
    vaultFileId: row.id,
    buffer: signed.signedPdfBuffer,
    fileName: pdfName,
    mimeType: 'application/pdf',
    changeNote: `Digitally signed via X.509 PKI (${signed.pkiMeta.certificateSerial.slice(0, 12)})`,
    actorName: input.actorName,
    actorEmail: input.actorEmail,
  });

  await db
    .update(vaultFiles)
    .set({pkiSignatureJson: signed.pkiMeta, updatedAt: new Date()})
    .where(eq(vaultFiles.id, row.id));

  await appendChainedAuditEvent({
    action: 'PKI_PDF_SIGNED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      vaultFileId: row.id,
      uid: row.uid,
      certificateSerial: signed.pkiMeta.certificateSerial,
      payloadSha256: signed.pkiMeta.payloadSha256,
    },
  });

  return {
    pkiMeta: signed.pkiMeta,
    newVersion,
    signedPdfBase64: signed.signedPdfBuffer.toString('base64'),
  };
}

export async function signDocumentRecordWithPki(input: {
  documentId: number;
  reason: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<{pkiMeta: PkiSignatureMeta; signedPdfBase64: string; fileName: string}> {
  if (!canSignPki(input.actorRole)) {
    throw new Error('FORBIDDEN_PKI_SIGN');
  }
  const [doc] = await db
    .select()
    .from(documentInstances)
    .where(eq(documentInstances.id, input.documentId))
    .limit(1);
  if (!doc) throw new Error('DOCUMENT_NOT_FOUND');

  // Generate clean PDF representation of the official clinical document using pdf-lib, then apply X.509 PKI signature
  const {PDFDocument, StandardFonts, rgb} = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdf.embedFont(StandardFonts.Helvetica);

  const safe = (s: string) => s.replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ').trim();
  page.drawText('OPES HEALTH DMS — OFFICIAL PKI-SIGNED CLINICAL RECORD', {
    x: 42,
    y: 792,
    size: 12,
    font: fontBold,
    color: rgb(0.06, 0.16, 0.26),
  });
  page.drawLine({
    start: {x: 42, y: 782},
    end: {x: 553, y: 782},
    thickness: 1.2,
    color: rgb(0.06, 0.16, 0.26),
  });

  const metaLines = [
    `Document UID: ${doc.uid}   |   Template: ${doc.templateCode} v${doc.templateVersion}`,
    `Title: ${doc.title}`,
    `Department: ${doc.departmentCode}   |   Status: ${doc.status}   |   Verification Code: ${doc.verificationCode}`,
    `Patient: ${doc.patientName || 'N/A'}   |   MRN: ${doc.patientMrn || 'N/A'}   |   DOB: ${doc.patientDob || 'N/A'}`,
    `Author: ${doc.authorName} (${doc.authorEmail})   |   Content SHA-256: ${doc.contentHash}`,
  ];
  let y = 760;
  for (const line of metaLines) {
    page.drawText(safe(line).slice(0, 96), {
      x: 42,
      y,
      size: 9,
      font: fontReg,
      color: rgb(0.15, 0.2, 0.28),
    });
    y -= 16;
  }

  y -= 10;
  page.drawText('RECORD FIELDS:', {
    x: 42,
    y,
    size: 9.5,
    font: fontBold,
    color: rgb(0.06, 0.16, 0.26),
  });
  y -= 16;

  const entries = Object.entries((doc.formData as Record<string, unknown>) ?? {});
  for (const [k, v] of entries.slice(0, 32)) {
    if (y < 100) break;
    const valStr = typeof v === 'object' ? JSON.stringify(v) : String(v ?? '');
    if (!valStr.trim()) continue;
    page.drawText(safe(`${k}: ${valStr}`).slice(0, 94), {
      x: 46,
      y,
      size: 8.5,
      font: fontReg,
      color: rgb(0.18, 0.23, 0.31),
    });
    y -= 14;
  }

  const rawPdf = Buffer.from(await pdf.save());
  const signed = await signPdfBufferWithPki({
    buffer: rawPdf,
    mimeType: 'application/pdf',
    documentUid: doc.uid,
    signerName: input.actorName,
    signerEmail: input.actorEmail,
    signerRole: input.actorRole,
    reason: input.reason || 'Official Clinical Record PKI Attestation',
  });

  await db
    .update(documentInstances)
    .set({pkiSignatureJson: signed.pkiMeta, updatedAt: new Date()})
    .where(eq(documentInstances.id, doc.id));

  await appendChainedAuditEvent({
    documentId: doc.id,
    templateCode: doc.templateCode,
    action: 'PKI_DOCUMENT_SIGNED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      uid: doc.uid,
      certificateSerial: signed.pkiMeta.certificateSerial,
      payloadSha256: signed.pkiMeta.payloadSha256,
    },
  });

  return {
    pkiMeta: signed.pkiMeta,
    signedPdfBase64: signed.signedPdfBuffer.toString('base64'),
    fileName: `${doc.uid}-PKI-SIGNED.pdf`,
  };
}

// ============================================================================
// REAL-TIME AUTO-RESOLUTION OF CHART DEFICIENCIES ON DOCUMENT LIFECYCLE EVENTS
// ============================================================================
export async function autoResolveDeficienciesForDocument(input: {
  event: 'CREATED' | 'FINALIZED' | 'COSIGNED';
  documentId: number;
  patientMrn: string;
  encounterNumber?: string;
  templateCode: string;
  actorName: string;
  actorEmail: string;
}): Promise<number> {
  const now = new Date();
  let resolvedCount = 0;

  if (input.event === 'FINALIZED') {
    const updated = await db
      .update(chartDeficiencies)
      .set({
        status: 'RESOLVED',
        resolvedAt: now,
        resolvedByName: input.actorName,
        resolutionNote: 'Auto-resolved upon cryptographic document finalization.',
        updatedAt: now,
      })
      .where(
        and(
          eq(chartDeficiencies.documentId, input.documentId),
          eq(chartDeficiencies.deficiencyType, 'MISSING_SIGNATURE'),
          or(eq(chartDeficiencies.status, 'OPEN'), eq(chartDeficiencies.status, 'IN_PROGRESS')),
        ),
      )
      .returning({id: chartDeficiencies.id});
    resolvedCount += updated.length;
  }

  if (input.event === 'COSIGNED') {
    const updated = await db
      .update(chartDeficiencies)
      .set({
        status: 'RESOLVED',
        resolvedAt: now,
        resolvedByName: input.actorName,
        resolutionNote: 'Auto-resolved upon attending physician co-signature.',
        updatedAt: now,
      })
      .where(
        and(
          eq(chartDeficiencies.documentId, input.documentId),
          eq(chartDeficiencies.deficiencyType, 'MISSING_COSIGN'),
          or(eq(chartDeficiencies.status, 'OPEN'), eq(chartDeficiencies.status, 'IN_PROGRESS')),
        ),
      )
      .returning({id: chartDeficiencies.id});
    resolvedCount += updated.length;
  }

  if (input.patientMrn && input.templateCode) {
    const mrnUpper = input.patientMrn.trim().toUpperCase();
    const tplUpper = input.templateCode.trim().toUpperCase();
    const updatedMissing = await db
      .update(chartDeficiencies)
      .set({
        status: 'RESOLVED',
        documentId: input.documentId,
        resolvedAt: now,
        resolvedByName: input.actorName,
        resolutionNote: `Auto-resolved when required template ${tplUpper} was filed.`,
        updatedAt: now,
      })
      .where(
        and(
          eq(chartDeficiencies.patientMrn, mrnUpper),
          eq(chartDeficiencies.templateCode, tplUpper),
          eq(chartDeficiencies.deficiencyType, 'MISSING_DOCUMENT'),
          or(eq(chartDeficiencies.status, 'OPEN'), eq(chartDeficiencies.status, 'IN_PROGRESS')),
        ),
      )
      .returning({id: chartDeficiencies.id});
    resolvedCount += updatedMissing.length;
  }

  if (resolvedCount > 0) {
    await appendChainedAuditEvent({
      documentId: input.documentId,
      templateCode: input.templateCode,
      action: 'CHART_DEFICIENCY_AUTO_RESOLVED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {event: input.event, resolvedCount, patientMrn: input.patientMrn},
    });
  }

  return resolvedCount;
}

// ============================================================================
// OBJECT STORAGE DIAGNOSTICS & LEGACY BASE64 MIGRATION
// ============================================================================
export async function getObjectStorageDiagnostics() {
  await ensureEnterpriseDmsSeeded();
  const base = getActiveStorageStatus();
  const rows = await db
    .select({
      storageKey: vaultFiles.storageKey,
      fileDataBase64: vaultFiles.fileDataBase64,
      fileSizeBytes: vaultFiles.fileSizeBytes,
      dispositionStatus: vaultFiles.dispositionStatus,
    })
    .from(vaultFiles);

  let totalVaultFiles = 0;
  let objectStorageCount = 0;
  let legacyBase64Count = 0;
  let totalBytes = 0;

  for (const r of rows) {
    if (r.dispositionStatus === 'DESTROYED') continue;
    totalVaultFiles++;
    totalBytes += r.fileSizeBytes || 0;
    if (r.storageKey && !r.fileDataBase64) {
      objectStorageCount++;
    } else if (r.fileDataBase64) {
      legacyBase64Count++;
    }
  }

  const ftsIndexRes = await pool.query<{indexname: string}>(
    `SELECT indexname FROM pg_indexes WHERE indexname IN (
       'idx_fts_document_instances_gin',
       'idx_fts_vault_files_gin',
       'idx_fts_policy_documents_gin'
     )`,
  );

  return {
    driver: base.driver,
    location: base.locationLabel,
    locationLabel: base.locationLabel,
    watchDir: base.watchDir,
    s3Configured: base.driver === 's3',
    totalVaultFiles,
    objectStorageCount,
    legacyBase64Count,
    totalBytes,
    ftsGinIndexesActive: ftsIndexRes.rows.length,
  };
}

export async function migrateLegacyBase64VaultFilesToObjectStorage(input: {
  actorName: string;
  actorEmail: string;
}): Promise<{migratedCount: number; skippedCount: number; freedBytes: number}> {
  const legacyRows = await db
    .select()
    .from(vaultFiles)
    .where(sql`coalesce(${vaultFiles.fileDataBase64}, '') != ''`);

  let migratedCount = 0;
  let skippedCount = 0;
  let freedBytes = 0;

  for (const row of legacyRows) {
    if (row.dispositionStatus === 'DESTROYED' || !row.fileDataBase64) {
      skippedCount++;
      continue;
    }
    const cleanB64 = row.fileDataBase64.includes(',')
      ? row.fileDataBase64.split(',')[1]!
      : row.fileDataBase64;
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.length === 0) {
      skippedCount++;
      continue;
    }

    const stored = await putStoredObject({
      buffer,
      prefix: 'vault',
      mimeType: row.mimeType || 'application/pdf',
    });

    await db
      .update(vaultFiles)
      .set({
        storageDriver: stored.storageDriver,
        storageKey: stored.storageKey,
        fileDataBase64: '',
        fileSizeBytes: stored.byteSize,
        sha256Hash: stored.sha256Hash,
        updatedAt: new Date(),
      })
      .where(eq(vaultFiles.id, row.id));

    const existingVer = await db
      .select({id: vaultFileVersions.id})
      .from(vaultFileVersions)
      .where(eq(vaultFileVersions.vaultFileId, row.id))
      .limit(1);
    if (existingVer.length === 0) {
      await db.insert(vaultFileVersions).values({
        vaultFileId: row.id,
        versionNumber: row.currentVersion || 1,
        fileName: row.fileName,
        mimeType: row.mimeType,
        fileSizeBytes: stored.byteSize,
        pageCount: row.pageCount || 1,
        storageDriver: stored.storageDriver,
        storageKey: stored.storageKey,
        fileDataBase64: '',
        sha256Hash: stored.sha256Hash,
        changeNote: 'Migrated from legacy inline Base64 column into Object Storage',
        uploadedByName: input.actorName,
        uploadedByEmail: input.actorEmail,
      });
    }

    migratedCount++;
    freedBytes += row.fileDataBase64.length;
  }

  await appendChainedAuditEvent({
    action: 'OBJECT_STORAGE_LEGACY_MIGRATION',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {migratedCount, skippedCount, freedBytes},
  });

  return {migratedCount, skippedCount, freedBytes};
}

// ============================================================================
// ENTERPRISE DMS GOVERNANCE SUMMARY (FOR DASHBOARD & OPERATIONS HUB)
// ============================================================================
export async function getEnterpriseDmsGovernanceSummary() {
  await ensureEnterpriseDmsSeeded();
  const now = new Date();
  const [defs, capItems, disps, tasks, docHolds, vaultHolds] = await Promise.all([
    db
      .select({status: chartDeficiencies.status, dueAt: chartDeficiencies.dueAt})
      .from(chartDeficiencies)
      .where(or(eq(chartDeficiencies.status, 'OPEN'), eq(chartDeficiencies.status, 'IN_PROGRESS'))),
    db
      .select({id: captureQueueItems.id})
      .from(captureQueueItems)
      .where(eq(captureQueueItems.status, 'NEEDS_INDEXING')),
    db
      .select({id: dispositionRequests.id})
      .from(dispositionRequests)
      .where(or(eq(dispositionRequests.status, 'QUEUED'), eq(dispositionRequests.status, 'FIRST_APPROVED'))),
    db
      .select({id: routingTasks.id, status: routingTasks.status})
      .from(routingTasks)
      .where(or(eq(routingTasks.status, 'OPEN'), eq(routingTasks.status, 'ESCALATED'))),
    db
      .select({id: documentInstances.id})
      .from(documentInstances)
      .where(eq(documentInstances.legalHold, true)),
    db
      .select({id: vaultFiles.id})
      .from(vaultFiles)
      .where(eq(vaultFiles.legalHold, true)),
  ]);

  const overdueDeficiencies = defs.filter((d) => d.dueAt && d.dueAt.getTime() < now.getTime()).length;
  const escalatedTasks = tasks.filter((t) => t.status === 'ESCALATED').length;

  return {
    openDeficiencies: defs.length,
    overdueDeficiencies,
    pendingCaptureItems: capItems.length,
    pendingDispositions: disps.length,
    openRoutingTasks: tasks.length,
    escalatedTasks,
    activeLegalHolds: docHolds.length + vaultHolds.length,
  };
}

export async function rotateHospitalPkiCaWithAudit(input: {
  actorName: string;
  actorEmail: string;
  actorRole: string;
  commonName?: string;
}) {
  const role = normalizeRole(input.actorRole);
  if (role !== 'ADMIN' && role !== 'EXECUTIVE') {
    throw new Error('FORBIDDEN_PKI_ROTATE');
  }
  const cert = await rotateHospitalPkiCertificate({
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    commonName: input.commonName,
  });
  await appendChainedAuditEvent({
    action: 'PKI_CA_CERTIFICATE_ROTATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      commonName: cert.commonName,
      serialNumber: cert.serialNumber,
      fingerprintSha256: cert.fingerprintSha256,
    },
  });
  return cert;
}

export async function listPkiCertificatesHistory(): Promise<PkiCertificateHistoryItem[]> {
  return listHospitalPkiCertificates();
}

export async function verifyCertificateOfDestruction(
  rawCode: string,
): Promise<CodVerificationResult | null> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return null;
  const [row] = await db
    .select()
    .from(dispositionRequests)
    .where(eq(dispositionRequests.certificateCode, code))
    .limit(1);

  if (!row) return null;

  const expectedHash = row.destroyedAt
    ? crypto
        .createHash('sha256')
        .update(
          JSON.stringify({
            certificateCode: row.certificateCode,
            dispositionCode: row.dispositionCode,
            targetType: row.targetType,
            targetUid: row.targetUid,
            firstApproverEmail: row.firstApproverEmail,
            secondApproverEmail: row.secondApproverEmail,
            destroyedAt: row.destroyedAt.toISOString(),
          }),
        )
        .digest('hex')
    : '';

  const computedHashMatch = Boolean(expectedHash && row.certificateHash === expectedHash);
  const valid = row.status === 'DESTROYED' && computedHashMatch;

  return {
    valid,
    computedHashMatch,
    certificateCode: row.certificateCode,
    dispositionCode: row.dispositionCode,
    targetType: row.targetType,
    targetUid: row.targetUid,
    targetTitle: row.targetTitle,
    departmentCode: row.departmentCode,
    status: row.status,
    reason: row.reason,
    firstApproverName: row.firstApproverName,
    firstApproverEmail: row.firstApproverEmail,
    firstApprovedAt: row.firstApprovedAt ? row.firstApprovedAt.toISOString() : null,
    secondApproverName: row.secondApproverName,
    secondApproverEmail: row.secondApproverEmail,
    secondApprovedAt: row.secondApprovedAt ? row.secondApprovedAt.toISOString() : null,
    destroyedAt: row.destroyedAt ? row.destroyedAt.toISOString() : null,
    certificateHash: row.certificateHash,
  };
}

export async function exportAuditCompliancePack(): Promise<AuditCompliancePack> {
  const [chainVerification, brandRows, eventRows] = await Promise.all([
    verifyAuditHashChain(),
    db.select({hospitalName: hospitalBranding.hospitalName}).from(hospitalBranding).limit(1),
    db.select().from(auditEvents).orderBy(desc(auditEvents.id)).limit(5000),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    hospitalName: brandRows[0]?.hospitalName || 'OPES CDMS',
    chainVerification,
    totalEvents: eventRows.length,
    events: eventRows.map((e) => ({
      id: e.id,
      documentId: e.documentId,
      templateCode: e.templateCode,
      action: e.action,
      actorName: e.actorName,
      actorEmail: e.actorEmail,
      details: e.details,
      prevHash: e.prevHash,
      entryHash: e.entryHash,
      createdAt: e.createdAt.toISOString(),
    })),
  };
}

// ============================================================================
// HIM WORKFLOW ACCELERATORS: BULK VAULT ACTIONS & CHRONOLOGICAL PATIENT DOSSIER
// ============================================================================
export async function bulkUpdateVaultFiles(input: {
  vaultFileIds: number[];
  action: BulkVaultActionType;
  tags?: string[];
  reason?: string;
  targetRole?: string;
  slaHours?: number;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<BulkVaultActionResult> {
  const uniqueIds = Array.from(
    new Set(input.vaultFileIds.filter((n) => Number.isInteger(n) && n > 0)),
  ).slice(0, 100);
  if (uniqueIds.length === 0) {
    throw new Error('Select at least one Vault file.');
  }

  if (
    (input.action === 'SET_LEGAL_HOLD' || input.action === 'RELEASE_LEGAL_HOLD') &&
    !canApproveDisposition(input.actorRole)
  ) {
    throw new Error('FORBIDDEN: Only Administrators, Executives, or Legal/Records officers can bulk toggle Legal Holds.');
  }

  const normalizedTags = (input.tags ?? [])
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 12);
  if (input.action === 'ADD_TAGS' && normalizedTags.length === 0) {
    throw new Error('Provide at least one tag to apply.');
  }

  const targetRole = normalizeRole(input.targetRole || 'ADMIN');
  const slaHours = Math.max(1, Math.min(720, input.slaHours ?? 24));
  const reason = (input.reason || '').trim() || 'Bulk HIM Governance Update';

  const rows = await db
    .select()
    .from(vaultFiles)
    .where(inArray(vaultFiles.id, uniqueIds));

  const updatedIds: number[] = [];
  const skippedIds: number[] = [];
  let createdTaskCount = 0;

  for (const row of rows) {
    const acl = await checkResourceAclAccess({
      resourceType: 'VAULT_FILE',
      resourceId: row.id,
      requiredPermission: 'EDIT',
      viewer: {email: input.actorEmail, role: input.actorRole},
    });
    if (!acl.allowed || !canAccessSensitiveDept(input.actorRole, row.departmentCode, false)) {
      skippedIds.push(row.id);
      continue;
    }

    if (input.action === 'ADD_TAGS') {
      const existingTags = Array.isArray(row.tags) ? row.tags : [];
      const mergedTags = Array.from(new Set([...existingTags, ...normalizedTags]));
      await db
        .update(vaultFiles)
        .set({tags: mergedTags, updatedAt: new Date()})
        .where(eq(vaultFiles.id, row.id));
      updatedIds.push(row.id);
    } else if (input.action === 'SET_LEGAL_HOLD' || input.action === 'RELEASE_LEGAL_HOLD') {
      const hold = input.action === 'SET_LEGAL_HOLD';
      await db
        .update(vaultFiles)
        .set({
          legalHold: hold,
          legalHoldReason: hold ? reason : '',
          updatedAt: new Date(),
        })
        .where(eq(vaultFiles.id, row.id));
      updatedIds.push(row.id);
    } else if (input.action === 'ROUTE_TO_ROLE') {
      const dueAt = new Date(Date.now() + slaHours * 3600 * 1000);
      await db.insert(routingTasks).values({
        taskCode: makeCode('RTK'),
        ruleId: null,
        ruleName: 'Bulk HIM Routing',
        targetType: 'VAULT_FILE',
        targetId: row.id,
        targetLabel: `${row.uid} — ${row.title}`,
        assignedRole: targetRole,
        assignedEmail: '',
        status: 'OPEN',
        dueAt,
        notes: `[${row.departmentCode}] ${reason}`,
      });
      updatedIds.push(row.id);
      createdTaskCount += 1;
    }
  }

  const foundIds = new Set(rows.map((r) => r.id));
  for (const requestedId of uniqueIds) {
    if (!foundIds.has(requestedId)) skippedIds.push(requestedId);
  }

  if (updatedIds.length > 0) {
    await appendChainedAuditEvent({
      action: `VAULT_BULK_${input.action}`,
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {
        action: input.action,
        updatedCount: updatedIds.length,
        skippedCount: skippedIds.length,
        updatedIds,
        tags: input.action === 'ADD_TAGS' ? normalizedTags : undefined,
        targetRole: input.action === 'ROUTE_TO_ROLE' ? targetRole : undefined,
        reason,
      },
    });
  }

  return {
    action: input.action,
    requestedCount: uniqueIds.length,
    updatedIds,
    skippedIds,
    createdTaskCount,
  };
}

export async function getPatientChartDossier(
  rawMrn: string,
  viewer: {email: string; role: string},
): Promise<PatientChartDossier> {
  const mrn = rawMrn.trim().toUpperCase();
  if (!mrn) {
    return {
      mrn: '',
      counts: {
        total: 0,
        documents: 0,
        vaultFiles: 0,
        openDeficiencies: 0,
        overdueDeficiencies: 0,
        binders: 0,
        legalHolds: 0,
      },
      timeline: [],
      deficiencies: [],
    };
  }

  const [docRows, vaultRows, defRows, binderRows] = await Promise.all([
    db
      .select()
      .from(documentInstances)
      .where(sql`UPPER(${documentInstances.patientMrn}) = ${mrn}`)
      .orderBy(desc(documentInstances.updatedAt))
      .limit(200),
    db
      .select()
      .from(vaultFiles)
      .where(sql`UPPER(${vaultFiles.patientMrn}) = ${mrn}`)
      .orderBy(desc(vaultFiles.createdAt))
      .limit(200),
    db
      .select()
      .from(chartDeficiencies)
      .where(sql`UPPER(${chartDeficiencies.patientMrn}) = ${mrn}`)
      .orderBy(desc(chartDeficiencies.createdAt))
      .limit(100),
    db
      .select()
      .from(dmsBinders)
      .where(sql`UPPER(${dmsBinders.patientMrn}) = ${mrn}`)
      .orderBy(desc(dmsBinders.updatedAt))
      .limit(50),
  ]);

  const timeline: PatientDossierTimelineItem[] = [];
  let docCount = 0;
  let vaultCount = 0;
  let binderCount = 0;
  let legalHoldCount = 0;

  for (const d of docRows) {
    const isAuthor = d.authorEmail.toLowerCase() === viewer.email.toLowerCase();
    if (!canAccessSensitiveDept(viewer.role, d.departmentCode, isAuthor)) continue;
    const acl = await checkResourceAclAccess({
      resourceType: 'DOCUMENT',
      resourceId: d.id,
      requiredPermission: 'VIEW',
      viewer,
    });
    if (!acl.allowed) continue;
    docCount += 1;
    if (d.legalHold) legalHoldCount += 1;
    timeline.push({
      entryKey: `DOC-${d.id}`,
      kind: 'DOCUMENT',
      id: d.id,
      uid: d.uid,
      title: d.title,
      subtitle: `${d.templateCode} · ${d.authorName || d.authorEmail}`,
      departmentCode: d.departmentCode,
      status: d.status,
      timestamp: d.updatedAt.toISOString(),
      legalHold: d.legalHold,
      verificationCode: d.verificationCode,
    });
  }

  for (const vf of vaultRows) {
    if (!canAccessSensitiveDept(viewer.role, vf.departmentCode, false)) continue;
    const acl = await checkResourceAclAccess({
      resourceType: 'VAULT_FILE',
      resourceId: vf.id,
      requiredPermission: 'VIEW',
      viewer,
    });
    if (!acl.allowed) continue;
    vaultCount += 1;
    if (vf.legalHold) legalHoldCount += 1;
    timeline.push({
      entryKey: `VLT-${vf.id}`,
      kind: 'VAULT_FILE',
      id: vf.id,
      uid: vf.uid,
      title: vf.title,
      subtitle: vf.ocrSummary || vf.fileName,
      departmentCode: vf.departmentCode,
      status: vf.archivedAt ? 'ARCHIVED' : vf.pkiSignatureJson ? 'PKI_SIGNED' : 'ACTIVE',
      timestamp: vf.createdAt.toISOString(),
      legalHold: vf.legalHold,
      ocrStatus: vf.ocrStatus,
      mimeType: vf.mimeType,
      fileSizeBytes: vf.fileSizeBytes,
      tags: Array.isArray(vf.tags) ? vf.tags : [],
    });
  }

  const mappedDefs: ChartDeficiencyRecord[] = defRows.map((def) => {
    const isOverdue = Boolean(
      (def.status === 'OPEN' || def.status === 'IN_PROGRESS') &&
        def.dueAt &&
        def.dueAt.getTime() < Date.now(),
    );
    return {
      id: def.id,
      deficiencyCode: def.deficiencyCode,
      patientMrn: def.patientMrn,
      patientName: def.patientName,
      encounterNumber: def.encounterNumber,
      departmentCode: def.departmentCode,
      ruleId: def.ruleId ?? null,
      deficiencyType: def.deficiencyType,
      documentId: def.documentId,
      templateCode: def.templateCode,
      templateTitle: def.templateTitle,
      assignedToEmail: def.assignedToEmail,
      assignedToName: def.assignedToName,
      priority: def.priority,
      status: def.status,
      dueAt: def.dueAt ? def.dueAt.toISOString() : null,
      resolvedAt: def.resolvedAt ? def.resolvedAt.toISOString() : null,
      resolvedByName: def.resolvedByName,
      resolutionNote: def.resolutionNote,
      createdAt: def.createdAt.toISOString(),
      updatedAt: def.updatedAt.toISOString(),
      isOverdue,
    };
  });

  for (const def of mappedDefs) {
    timeline.push({
      entryKey: `DEF-${def.id}`,
      kind: 'DEFICIENCY',
      id: def.id,
      uid: def.deficiencyCode,
      title: def.templateTitle || def.deficiencyType.replace(/_/g, ' '),
      subtitle: `${def.deficiencyType.replace(/_/g, ' ')} · Assigned: ${def.assignedToName || def.assignedToEmail || 'Unassigned'}`,
      departmentCode: def.departmentCode,
      status: def.status,
      timestamp: def.createdAt,
      priority: def.priority,
      isOverdue: def.isOverdue,
    });
  }

  for (const b of binderRows) {
    const acl = await checkResourceAclAccess({
      resourceType: 'BINDER',
      resourceId: b.id,
      requiredPermission: 'VIEW',
      viewer,
    });
    if (!acl.allowed) continue;
    binderCount += 1;
    timeline.push({
      entryKey: `BND-${b.id}`,
      kind: 'BINDER',
      id: b.id,
      uid: b.code,
      title: b.name,
      subtitle: b.description || `${b.binderType} Binder`,
      departmentCode: b.departmentCode,
      status: 'BINDER',
      timestamp: b.updatedAt.toISOString(),
    });
  }

  timeline.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const openDeficiencies = mappedDefs.filter(
    (d) => d.status === 'OPEN' || d.status === 'IN_PROGRESS',
  ).length;
  const overdueDeficiencies = mappedDefs.filter((d) => d.isOverdue).length;

  return {
    mrn,
    counts: {
      total: timeline.length,
      documents: docCount,
      vaultFiles: vaultCount,
      openDeficiencies,
      overdueDeficiencies,
      binders: binderCount,
      legalHolds: legalHoldCount,
    },
    timeline,
    deficiencies: mappedDefs,
  };
}
