import 'dotenv/config';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {eq, inArray} from 'drizzle-orm';
import {PDFDocument, StandardFonts} from 'pdf-lib';
import {db, pool} from '../src/db/index.ts';
import {
  auditEvents,
  breakTheGlassGrants,
  captureBatches,
  captureChannels,
  captureQueueItems,
  chartDeficiencies,
  chartDeficiencyRules,
  dispositionRequests,
  documentAcls,
  documentComments,
  documentInstances,
  documentLinks,
  documentVersions,
  envelopeSigners,
  interopMessages,
  legalMatterItems,
  legalMatters,
  mfaSecrets,
  outboundMessages,
  patientMerges,
  patients,
  physicalCustodyEvents,
  physicalLocations,
  physicalRecords,
  retentionEventRules,
  roiReleases,
  roiRequests,
  routingRules,
  routingTasks,
  savedMetadataViews,
  signatureEnvelopes,
  ssoProviders,
  users,
  vaultFiles,
  vaultFileVersions,
  workflowDefinitions,
  workflowInstances,
  zonalOcrTemplates,
} from '../src/db/schema.ts';
import {computeTotpCode} from '../src/server/enterprise-suite-identity.ts';
import {sealUnchainedAuditEvents, verifyAuditHashChain} from '../src/server/audit-chain.ts';
import {
  applyPdfStudioEditsToVaultFile,
  approveDispositionStep,
  burnInVaultRedactionsAndIssueRoi,
  checkResourceAclAccess,
  createCaptureBatchFromUpload,
  createDispositionRequest,
  createDocumentLink,
  createManualChartDeficiency,
  createRoutingRule,
  createSavedMetadataView,
  deleteDocumentLink,
  deleteSavedMetadataView,
  ensureEnterpriseDmsSeeded,
  evaluateRoutingSlaAndRules,
  executeSavedMetadataView,
  getEnterpriseDmsGovernanceSummary,
  getObjectStorageDiagnostics,
  grantResourceAcl,
  indexCaptureQueueItemToVault,
  inspectVaultFilePages,
  listChartDeficiencies,
  listVaultFileVersions,
  mergeVaultFilesIntoNewPdf,
  rankedFullTextDmsSearch,
  restoreVaultFileVersion,
  revokeResourceAcl,
  rotateHospitalPkiCaWithAudit,
  scanChartDeficiencies,
  signDocumentRecordWithPki,
  signVaultFileWithPki,
  updateChartDeficiencyStatus,
  uploadNewVaultFileVersion,
} from '../src/server/enterprise-dms-repository.ts';
import {setLegalHold, uploadVaultFile} from '../src/server/dms-repository.ts';
import {getPublicPkiCertificateInfo, verifySignedPdfBuffer} from '../src/server/pki-signer.ts';
import {
  buildBookPageSequence,
  buildBookSheetPairs,
  buildDefaultHospitalBookConfig,
  resolveBookPalette,
} from '../src/lib/hospital-book-pdf.ts';
import {
  buildCanonicalExport,
  buildErpCsvExport,
  buildFhirBundle,
  buildFlatCsv,
  buildHl7v2Message,
} from '../src/server/interoperability.ts';
import {
  cosignDocument,
  createDocumentFromTemplate,
  deleteDraftDocument,
  deletePatientRecord,
  finalizeDocument,
  getCatalogSummary,
  getHospitalBranding,
  getTemplateByCode,
  issueAddendumDocument,
  listDepartmentsWithCounts,
  listDocumentVersions,
  listPatients,
  restoreDocumentVersion,
  submitDocumentForReview,
  unifiedSearch,
  updateDocumentContent,
  upsertPatientRecord,
  verifyByCode,
  voidDocumentRecord,
} from '../src/server/repository.ts';
import {ensureSeeded} from '../src/server/seed.ts';
import {verifyStaffSessionToken} from '../src/server/staff-auth.ts';
import {
  authenticateStaffLogin,
  authenticateStaffPinSwitch,
  provisionStaffCredential,
} from '../src/server/staff-repository.ts';
import {
  canAccessSensitiveDept,
  canApproveStep,
  canCosignDocument,
  canEditBranding,
  canFinalizeDocument,
  canManageRoles,
  canPublishTemplate,
  canVoidDocument,
  getDefaultRouteForRole,
} from '../src/shared/permissions.ts';
import type {DocumentInstance, DocumentTemplate} from '../src/shared/types.ts';

const BASE_URL = process.env['E2E_BASE_URL'] ?? 'http://localhost:3000';

const REMOVED_EMR_TABLES = [
  'alert_rules',
  'alert_acknowledgements',
  'handover_tasks',
  'handover_signoffs',
  'pharmacy_catalog',
  'clinical_invoices',
  'invoice_line_items',
  'pharmacy_dispensings',
  'patient_notices',
  'diagnostic_orders',
  'cashier_shift_closes',
  'patient_vitals',
  'patient_problems',
  'ward_beds',
  'shift_handoffs',
  'clinical_orders',
];

interface StepResult {
  name: string;
  ms: number;
}

const passed: StepResult[] = [];

async function runStep(name: string, fn: () => Promise<void> | void) {
  const start = Date.now();
  await fn();
  const ms = Date.now() - start;
  passed.push({name, ms});
  console.log(`  [PASS] ${name} (${ms}ms)`);
}

async function fetchWithCheck(urlPath: string, init?: RequestInit) {
  return fetch(`${BASE_URL}${urlPath}`, init);
}

async function main() {
  console.log(`Starting OPES CDMS End-to-End Verification against ${BASE_URL}...\n`);

  await runStep('1. Drizzle SQL migration artifacts exist', () => {
    const drizzleDir = path.resolve(process.cwd(), 'drizzle');
    assert.equal(fs.existsSync(drizzleDir), true, 'Missing /drizzle directory');
    const sqlFiles = fs.readdirSync(drizzleDir).filter((f) => f.endsWith('.sql'));
    assert.ok(sqlFiles.length >= 1, 'Expected at least one .sql migration in /drizzle');
    const journalPath = path.join(drizzleDir, 'meta', '_journal.json');
    assert.equal(fs.existsSync(journalPath), true, 'Missing /drizzle/meta/_journal.json');
    const sqlBody = fs.readFileSync(path.join(drizzleDir, sqlFiles[0]!), 'utf8');
    assert.ok(sqlBody.includes('CREATE TABLE'), 'Migration SQL should contain CREATE TABLE statements');
  });

  await runStep('2. Pure DMS PostgreSQL schema (34 tables) & catalog seeding (1,299+ templates, 29+ depts)', async () => {
    await ensureSeeded();
    await ensureEnterpriseDmsSeeded();
    const res = await pool.query<{table_name: string}>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
    );
    const tableNames = res.rows.map((r) => r.table_name);
    assert.ok(tableNames.length >= 60, `Expected >= 60 PostgreSQL tables, got ${tableNames.length}`);
    for (const removed of REMOVED_EMR_TABLES) {
      assert.equal(
        tableNames.includes(removed),
        false,
        `Non-DMS table "${removed}" should have been removed from PostgreSQL`,
      );
    }

    const [summary, depts] = await Promise.all([
      getCatalogSummary(),
      listDepartmentsWithCounts(),
    ]);
    assert.ok(summary.totalTemplates >= 1299, `Expected >= 1299 templates, got ${summary.totalTemplates}`);
    assert.ok(summary.byType.length >= 10, `Expected >= 10 document types, got ${summary.byType.length}`);
    assert.ok(depts.length >= 29, `Expected >= 29 departments, got ${depts.length}`);
  });

  await runStep('3. RBAC permission matrix, sensitive department isolation & role landing routes', () => {
    assert.equal(canEditBranding('ADMIN'), true);
    assert.equal(canEditBranding('PHYSICIAN'), false);
    assert.equal(canManageRoles('ADMIN'), true);
    assert.equal(canManageRoles('NURSE'), false);
    assert.equal(canPublishTemplate('ADMIN'), true);
    assert.equal(canPublishTemplate('CLINICIAN'), false);

    assert.equal(canFinalizeDocument('PHYSICIAN'), true);
    assert.equal(canFinalizeDocument('NURSE'), false);
    assert.equal(canCosignDocument('PHYSICIAN', true), false, 'Author must NOT self co-sign');
    assert.equal(canCosignDocument('PHYSICIAN', false), true);
    assert.equal(canCosignDocument('NURSE', false), false);
    assert.equal(canVoidDocument('ADMIN'), true);
    assert.equal(canVoidDocument('STAFF'), false);

    assert.equal(canAccessSensitiveDept('NURSE', 'HR', false), false);
    assert.equal(canAccessSensitiveDept('NURSE', 'HR', true), true);
    assert.equal(canAccessSensitiveDept('HR_MANAGER', 'HR', false), true);
    assert.equal(canAccessSensitiveDept('FINANCE_OFFICER', 'FIN', false), true);
    assert.equal(canAccessSensitiveDept('NURSE', 'FIN', false), false);
    assert.equal(canApproveStep('EXECUTIVE', 'CEO'), true);
    assert.equal(canApproveStep('NURSE', 'FINANCE'), false);

    assert.equal(getDefaultRouteForRole('HR_MANAGER'), 'ops-hub');
    assert.equal(getDefaultRouteForRole('PROCUREMENT_MANAGER'), 'ops-hub');
    assert.equal(getDefaultRouteForRole('FINANCE_OFFICER'), 'ops-hub');
    assert.equal(getDefaultRouteForRole('PHYSICIAN'), 'dashboard');
    assert.equal(getDefaultRouteForRole('SURGEON'), 'dashboard');
    assert.equal(getDefaultRouteForRole('NURSE'), 'dashboard');
    assert.equal(getDefaultRouteForRole('ADMIN'), 'dashboard');
  });

  await runStep('4. Live HTTP health, branding, catalog, verify, OpenAPI, auth guards & JSON 404', async () => {
    const health = await fetchWithCheck('/api/health');
    assert.equal(health.status, 200);
    const healthJson = (await health.json()) as {status: string};
    assert.equal(healthJson.status, 'ok');

    const v1Health = await fetchWithCheck('/api/v1/health');
    assert.equal(v1Health.status, 200);

    const brandingRes = await fetchWithCheck('/api/v1/branding');
    assert.equal(brandingRes.status, 200);
    const brandingJson = (await brandingRes.json()) as {branding?: {hospitalName?: string}};
    assert.ok(brandingJson.branding?.hospitalName && brandingJson.branding.hospitalName.length > 0);

    const catalogRes = await fetchWithCheck('/api/v1/catalog/summary');
    assert.equal(catalogRes.status, 200);
    const catalogJson = (await catalogRes.json()) as {totalTemplates: number; byType: unknown[]};
    assert.ok(catalogJson.totalTemplates >= 1299);
    assert.ok(Array.isArray(catalogJson.byType) && catalogJson.byType.length >= 10);

    const deptRes = await fetchWithCheck('/api/v1/departments');
    assert.equal(deptRes.status, 200);
    const deptJson = (await deptRes.json()) as {departments?: unknown[]};
    assert.ok(Array.isArray(deptJson.departments) && deptJson.departments.length >= 29);

    const verifyRes = await fetchWithCheck('/api/v1/verify/MCV-RX7715F8A4');
    assert.equal(verifyRes.status, 200);
    const verifyJson = (await verifyRes.json()) as {
      verification?: {valid: boolean; computedHashMatch: boolean};
    };
    assert.equal(verifyJson.verification?.valid, true);
    assert.equal(verifyJson.verification?.computedHashMatch, true);

    const badVerify = await fetchWithCheck('/api/v1/verify/MCV-DOESNOTEXIST');
    assert.equal(badVerify.status, 404);

    const openApiRes = await fetchWithCheck('/api/v1/openapi.json');
    assert.equal(openApiRes.status, 200);
    const spec = (await openApiRes.json()) as {openapi: string};
    assert.ok(spec.openapi.startsWith('3.'));

    const unknownApi = await fetchWithCheck('/api/v1/unknown-e2e-route');
    assert.equal(unknownApi.status, 404);
    const unknownCt = unknownApi.headers.get('content-type') ?? '';
    assert.ok(unknownCt.includes('application/json'), `Expected JSON 404, got ${unknownCt}`);

    for (const protectedPath of [
      '/api/v1/documents',
      '/api/v1/patients',
      '/api/v1/search?q=triage',
      '/api/v1/templates',
      '/api/v1/dms/vault',
      '/api/v1/ops/summary',
      '/api/v1/registers/dhis2-export',
    ]) {
      const guardRes = await fetchWithCheck(protectedPath);
      assert.equal(guardRes.status, 401, `Expected 401 on unauthenticated ${protectedPath}`);
    }

    const publicBookRes = await fetchWithCheck('/hospital-book');
    assert.equal(publicBookRes.status, 200);
    const publicBookHtml = await publicBookRes.text();
    assert.ok(publicBookHtml.includes('<!doctype html>') || publicBookHtml.includes('<html'));

    const publicFormRes = await fetchWithCheck('/forms/ER-TRI-001');
    assert.equal(publicFormRes.status, 200);
  });

  const createdDocIds: number[] = [];
  const createdVaultIds: number[] = [];
  const createdBatchIds: number[] = [];
  const createdDeficiencyIds: number[] = [];
  const createdDispositionIds: number[] = [];
  const createdRoutingRuleIds: number[] = [];
  const createdRoutingTaskIds: number[] = [];
  const createdSavedViewIds: number[] = [];
  const createdAclIds: number[] = [];
  const createdLinkIds: number[] = [];
  const createdRoiIds: number[] = [];
  let createdPatientId: number | null = null;
  let createdStaffUserId: number | null = null;
  let createdClinicianUserId: number | null = null;
  let adminToken = '';
  let clinicianToken = '';
  let clinicianEmail = '';
  let lastCodCertificateCode = '';

  try {
    await runStep('5. End-to-End Clinical Document, Versioning, Locking, Co-Sign, Addendum & Void Lifecycle', async () => {
      const testMrn = `E2E-MRN-${Date.now()}`;
      const patient = await upsertPatientRecord({
        mrn: testMrn,
        fullName: '[E2E] Clinical Test Patient',
        dateOfBirth: '1988-04-12',
        sex: 'Female',
        phone: '+237 600 000 000',
        wardUnit: 'Emergency Bay 1',
        bedLabel: 'Bed 1A',
        allergies: 'Penicillin',
        actorEmail: 'e2e@opes.local',
      });
      assert.ok(patient?.id);
      createdPatientId = patient.id;

      const foundPatients = await listPatients(testMrn);
      assert.equal(foundPatients.length, 1);

      const draft = await createDocumentFromTemplate({
        templateCode: 'ER-TRI-001',
        patientName: patient.fullName,
        patientMrn: patient.mrn,
        patientDob: patient.dateOfBirth,
        encounterNumber: 'ENC-E2E-001',
        formData: {
          chief_complaint: '=SUM(1+1) Persistent chest tightness',
          pain_score: 6,
          triage_level: '2 - Emergent',
        },
        authorName: 'Dr. E2E Author',
        authorEmail: 'e2e-author@opes.local',
      });
      assert.ok(draft?.id);
      createdDocIds.push(draft.id);
      assert.equal(draft.status, 'DRAFT');
      assert.equal(draft.versionNumber, 1);

      const updatedV2 = await updateDocumentContent({
        id: draft.id,
        formData: {
          ...(draft.formData as Record<string, unknown>),
          chief_complaint: 'Chest tightness & mild dyspnea',
          pain_score: 7,
        },
        createVersionSnapshot: true,
        summary: 'E2E V2 revision',
        editorName: 'Dr. E2E Author',
        editorEmail: 'e2e-author@opes.local',
      });
      assert.equal(updatedV2?.versionNumber, 2);

      const restoredV3 = await restoreDocumentVersion({
        documentId: draft.id,
        versionNumber: 1,
        editorName: 'Dr. E2E Author',
        editorEmail: 'e2e-author@opes.local',
      });
      assert.equal(restoredV3?.versionNumber, 3);
      const versions = await listDocumentVersions(draft.id);
      assert.equal(versions.length, 3);

      const reviewRes = await submitDocumentForReview({
        id: draft.id,
        actorName: 'Dr. E2E Author',
        actorEmail: 'e2e-author@opes.local',
      });
      assert.equal(reviewRes.outcome, 'updated');
      assert.equal(reviewRes.document.status, 'IN_REVIEW');

      const finalized = await finalizeDocument({
        id: draft.id,
        actorName: 'Dr. E2E Attending',
        actorEmail: 'e2e-attending@opes.local',
      });
      assert.ok(finalized?.lockedAt);
      assert.equal(finalized.status, 'FINALIZED');

      await assert.rejects(
        () =>
          updateDocumentContent({
            id: draft.id,
            formData: {chief_complaint: 'Tamper attempt'},
            createVersionSnapshot: false,
            editorName: 'Dr. Tamper',
            editorEmail: 'tamper@opes.local',
          }),
        /LOCKED_DOCUMENT/,
      );

      const cosigned = await cosignDocument({
        id: draft.id,
        actorName: 'Dr. E2E Senior',
        actorEmail: 'e2e-senior@opes.local',
      });
      assert.equal(cosigned?.cosignedByName, 'Dr. E2E Senior');

      const verified = await verifyByCode(finalized.verificationCode);
      assert.ok(verified);
      assert.equal(verified.valid, true);
      assert.equal(verified.computedHashMatch, true);
      assert.equal(verified.cosignedByName, 'Dr. E2E Senior');

      const addendumRes = await issueAddendumDocument({
        parentId: draft.id,
        reason: 'E2E allergy clarification addendum',
        actorName: 'Dr. E2E Attending',
        actorEmail: 'e2e-attending@opes.local',
      });
      assert.equal(addendumRes.outcome, 'created');
      const addendumId = addendumRes.document.id;
      createdDocIds.push(addendumId);
      assert.equal(addendumRes.document.parentUid, finalized.uid);

      const voidRes = await voidDocumentRecord({
        id: addendumId,
        reason: 'E2E void verification test',
        actorName: 'Dr. E2E Admin',
        actorEmail: 'e2e-admin@opes.local',
      });
      assert.equal(voidRes.outcome, 'voided');

      const verifiedVoid = await verifyByCode(addendumRes.document.verificationCode);
      assert.ok(verifiedVoid);
      assert.equal(verifiedVoid.valid, false);
      assert.equal(verifiedVoid.status, 'VOID');

      const tempDraft = await createDocumentFromTemplate({
        templateCode: 'ER-TRI-001',
        patientName: patient.fullName,
        patientMrn: patient.mrn,
        patientDob: patient.dateOfBirth,
        encounterNumber: 'ENC-E2E-DEL',
        formData: {},
        authorName: 'Dr. E2E Author',
        authorEmail: 'e2e-author@opes.local',
      });
      assert.ok(tempDraft?.id);
      const delOutcome = await deleteDraftDocument({
        id: tempDraft.id,
        actorName: 'Dr. E2E Author',
        actorEmail: 'e2e-author@opes.local',
      });
      assert.equal(delOutcome.outcome, 'deleted');

      const deletedPatient = await deletePatientRecord(patient.id);
      assert.equal(deletedPatient?.id, patient.id);
      createdPatientId = null;
    });

    await runStep('6. Interoperability Exports (Canonical JSON, FHIR R4, HL7 v2, CSV Safety) & Unified Search', async () => {
      const [docRow] = await db
        .select()
        .from(documentInstances)
        .where(eq(documentInstances.id, createdDocIds[0]!));
      assert.ok(docRow);
      const templateRow = await getTemplateByCode('ER-TRI-001');
      assert.ok(templateRow);
      const branding = await getHospitalBranding();

      const docDto = {
        ...docRow,
        formData: docRow.formData as Record<string, unknown>,
        createdAt: docRow.createdAt.toISOString(),
        updatedAt: docRow.updatedAt.toISOString(),
        lockedAt: docRow.lockedAt?.toISOString() ?? null,
        cosignedAt: docRow.cosignedAt?.toISOString() ?? null,
        voidedAt: docRow.voidedAt?.toISOString() ?? null,
      } as unknown as DocumentInstance;

      const tplDto = templateRow as unknown as DocumentTemplate;

      const canonical = buildCanonicalExport(docDto, tplDto, branding);
      assert.equal(canonical.schema, 'opes.clinical.document/v1');
      assert.equal(canonical.document.uid, docDto.uid);

      const fhir = buildFhirBundle(docDto, tplDto, branding);
      assert.equal(fhir.resourceType, 'Bundle');
      assert.ok(Array.isArray(fhir.entry) && fhir.entry.length >= 2);

      const hl7 = buildHl7v2Message(docDto, tplDto, branding);
      assert.ok(hl7.includes('MSH|'));
      assert.ok(hl7.includes('PID|'));
      assert.ok(hl7.includes('OBX|'));

      const flatCsv = buildFlatCsv(docDto, tplDto);
      assert.ok(!flatCsv.includes(',=SUM('), 'CSV formula injection must be neutralized');

      const erpCsv = buildErpCsvExport(docDto, tplDto);
      assert.ok(erpCsv.includes(docDto.uid));

      const searchAll = await unifiedSearch({
        q: 'triage',
        scope: 'ALL',
        limit: 5,
        viewer: {role: 'ADMIN', email: 'e2e@opes.local'},
      });
      assert.ok(searchAll.templates.length > 0);
      assert.ok(searchAll.counts.templates > 0);
    });

    await runStep('7. Hospital Book Designer, Booklet Imposition & Brand Contrast Protection', async () => {
      const branding = await getHospitalBranding();
      const baseCfg = buildDefaultHospitalBookConfig(branding);

      const pages12 = buildBookPageSequence(baseCfg);
      assert.equal(pages12.length, 12);
      assert.equal(pages12[0]?.kind, 'cover');
      assert.equal(pages12[pages12.length - 1]?.kind, 'back');

      const bookletPairs = buildBookSheetPairs({...baseCfg, format: 'A5_2UP_BOOKLET'});
      assert.equal(bookletPairs.length, 6, '12-page booklet should require 6 A4 sides (3 sheets duplex)');
      assert.equal(bookletPairs[0]?.left?.kind, 'back', 'Sheet 1 front left must be Back Cover');
      assert.equal(bookletPairs[0]?.right?.kind, 'cover', 'Sheet 1 front right must be Front Cover');

      const oddBookletPairs = buildBookSheetPairs({
        ...baseCfg,
        format: 'A5_2UP_BOOKLET',
        consultationPages: 6,
      });
      assert.equal(oddBookletPairs[0]?.left?.kind, 'back', 'Back cover stays on Sheet 1 front left when padded');
      assert.equal(oddBookletPairs.length % 2, 0);

      const cutPairs = buildBookSheetPairs({...baseCfg, format: 'A5_2UP_SIDE_BY_SIDE'});
      assert.equal(cutPairs.length, 6);
      assert.equal(cutPairs[0]?.left?.pageNumber, 1);
      assert.equal(cutPairs[0]?.right?.pageNumber, 2);

      const safePalette = resolveBookPalette({theme: 'brand', primaryColor: '#FDE047'});
      assert.notEqual(safePalette.primary.toUpperCase(), '#FDE047', 'Light primary colors must be darkened for contrast');
    });

    await runStep('8. Staff Credentials, Ward PIN Switch, MINSANTE/DHIS2 Export & Optimistic 409 Conflict Sync', async () => {
      const suffix = Date.now().toString().slice(-6);
      const staffEmail = `e2e-records-${suffix}@opes.local`;
      const staffId = `REC-${suffix}`;
      const provisioned = await provisionStaffCredential({
        email: staffEmail,
        staffId,
        displayName: 'E2E Medical Records Officer',
        role: 'ADMIN',
        departmentCode: 'ADM',
        jobTitle: 'Health Information & DMS Lead',
        password: 'E2E-Password-99!',
        pin: '4829',
        isActive: true,
        actorName: 'E2E Runner',
        actorEmail: 'e2e@opes.local',
      });
      createdStaffUserId = provisioned.id ?? null;
      assert.equal(provisioned.staffId, staffId);
      assert.equal(provisioned.hasPassword, true);
      assert.equal(provisioned.hasPin, true);

      const badLogin = await authenticateStaffLogin({
        identifier: staffId,
        password: 'wrong-password',
      });
      assert.equal(badLogin, null, 'Wrong password must return null');

      const okLogin = await authenticateStaffLogin({
        identifier: staffId,
        password: 'E2E-Password-99!',
      });
      assert.ok(okLogin && !('mfaRequired' in okLogin && okLogin.mfaRequired));
      assert.ok(okLogin.token);
      const verifiedToken = verifyStaffSessionToken(okLogin.token);
      assert.equal(verifiedToken?.email, staffEmail);

      const pinSession = await authenticateStaffPinSwitch({
        identifier: staffEmail,
        pin: '4829',
      });
      assert.ok(pinSession?.token);
      assert.equal(pinSession.profile.id, provisioned.id);

      const badHttpLogin = await fetchWithCheck('/api/v1/auth/staff-login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({identifier: staffId, password: 'wrong-password'}),
      });
      assert.equal(badHttpLogin.status, 401);

      const httpLoginRes = await fetchWithCheck('/api/v1/auth/staff-login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({identifier: staffId, password: 'E2E-Password-99!'}),
      });
      assert.equal(httpLoginRes.status, 200);
      const httpLoginData = (await httpLoginRes.json()) as {token: string};
      assert.ok(httpLoginData.token.startsWith('opes1.'));

      const httpPinRes = await fetchWithCheck('/api/v1/auth/pin-switch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${httpLoginData.token}`,
        },
        body: JSON.stringify({identifier: staffEmail, pin: '4829'}),
      });
      assert.equal(httpPinRes.status, 200);
      const httpPinData = (await httpPinRes.json()) as {token: string};
      assert.ok(httpPinData.token.startsWith('opes1.'));
      adminToken = httpPinData.token;

      const meHttp = await fetchWithCheck('/api/v1/me', {
        headers: {Authorization: `Bearer ${httpPinData.token}`},
      });
      assert.equal(meHttp.status, 200);

      const dhisHttp = await fetchWithCheck('/api/v1/registers/dhis2-export', {
        headers: {Authorization: `Bearer ${httpPinData.token}`},
      });
      assert.equal(dhisHttp.status, 200);
      const dhisCsv = await dhisHttp.text();
      assert.ok(dhisCsv.includes('DataElementCode'));

      const staleDraft = await createDocumentFromTemplate({
        templateCode: 'ER-TRI-001',
        patientName: '[E2E] Conflict Patient',
        patientMrn: `E2E-CF-${suffix}`,
        patientDob: '1990-01-01',
        encounterNumber: 'ENC-CF-1',
        formData: {chief_complaint: 'Initial complaint'},
        authorName: 'Dr. E2E Author',
        authorEmail: staffEmail,
      });
      assert.ok(staleDraft?.id);
      createdDocIds.push(staleDraft.id);

      const staleTimestamp = new Date(Date.now() - 120_000).toISOString();
      await assert.rejects(
        () =>
          updateDocumentContent({
            id: staleDraft.id,
            formData: {chief_complaint: 'Offline conflicting edit'},
            createVersionSnapshot: false,
            expectedUpdatedAt: staleTimestamp,
            editorName: 'Offline Clinician',
            editorEmail: staffEmail,
          }),
        /CONFLICT_DOCUMENT/,
      );
    });

    await runStep('9. Enterprise DMS Pillars 1–4: Chart Deficiencies, Batch Capture & Indexing, Object Storage Versioning, PDF Studio & Visual Burn-In Redaction', async () => {
      // Build a real 2-page PDF in memory for batch split, PDF Studio, merge, and visual redaction
      const makeSamplePdf = async (lines: string[]) => {
        const pdf = await PDFDocument.create();
        const font = await pdf.embedFont(StandardFonts.Helvetica);
        for (const text of lines) {
          const page = pdf.addPage([595, 842]);
          page.drawText(text, {x: 48, y: 760, size: 12, font});
        }
        return Buffer.from(await pdf.save());
      };

      // Pillar 1: Chart Deficiencies scan + manual create + resolve
      const scanSummary = await scanChartDeficiencies({
        actorName: 'E2E HIM Officer',
        actorEmail: 'e2e-him@opes.local',
      });
      assert.ok(scanSummary.totalOpen >= 0);

      const def = await createManualChartDeficiency({
        patientMrn: 'E2E-DEF-MRN',
        patientName: 'E2E Deficiency Patient',
        departmentCode: 'ER',
        deficiencyType: 'MISSING_SIGNATURE',
        templateCode: 'ER-TRI-001',
        templateTitle: 'Emergency Triage Note',
        assignedToEmail: 'e2e-physician@opes.local',
        assignedToName: 'Dr. E2E Physician',
        priority: 'URGENT',
        dueHours: 24,
        actorName: 'E2E HIM Officer',
        actorEmail: 'e2e-him@opes.local',
        actorRole: 'ADMIN',
      });
      assert.ok(def.id);
      createdDeficiencyIds.push(def.id);

      const resolvedOk = await updateChartDeficiencyStatus({
        id: def.id,
        status: 'RESOLVED',
        resolutionNote: 'Signed during E2E check',
        actorName: 'Dr. E2E Physician',
        actorEmail: 'e2e-physician@opes.local',
        actorRole: 'PHYSICIAN',
      });
      assert.equal(resolvedOk, true);

      // Pillar 2: Batch PDF upload & split -> Clerk Indexing Queue -> Vault
      const batchPdf = await makeSamplePdf([
        'Page 1 — Patient Informed Surgical Consent MRN-8801',
        'Page 2 — External Cardiology Lab Fax MRN-8802',
      ]);
      const batchRes = await createCaptureBatchFromUpload({
        sourceType: 'SCANNER_BATCH',
        sourceLabel: 'E2E High-Speed Duplex Scanner',
        fileName: 'e2e-batch-scan.pdf',
        mimeType: 'application/pdf',
        buffer: batchPdf,
        splitMode: 'PER_PAGE',
        pagesPerDoc: 1,
        runOcr: false,
        actorName: 'E2E Scan Clerk',
        actorEmail: 'e2e-clerk@opes.local',
      });
      assert.ok(batchRes.batch.id);
      createdBatchIds.push(batchRes.batch.id);
      assert.equal(batchRes.items.length, 2, '2-page PDF with PER_PAGE=1 must split into 2 indexing queue items');

      const indexed = await indexCaptureQueueItemToVault({
        itemId: batchRes.items[0]!.id,
        title: '[E2E] Indexed Surgical Consent',
        departmentCode: 'SURG',
        category: 'SCANNED_CONSENT',
        patientMrn: 'MRN-8801',
        patientName: 'E2E Consent Patient',
        retentionYears: 7,
        actorName: 'E2E Scan Clerk',
        actorEmail: 'e2e-clerk@opes.local',
      });
      assert.ok(indexed.vaultFileId);
      createdVaultIds.push(indexed.vaultFileId);

      // Pillar 3 & 4: Upload second Vault PDF, binary versioning v1 -> v2 -> restore v3, PDF Studio edit, Merge, and Visual Burn-In Redaction
      const secondPdf = await makeSamplePdf(['External Imaging Report — Patient Jane E2E', 'Radiology Addendum']);
      const uploaded2 = await uploadVaultFile({
        title: '[E2E] External Imaging PDF',
        fileName: 'e2e-imaging.pdf',
        mimeType: 'application/pdf',
        fileDataBase64: secondPdf.toString('base64'),
        category: 'LAB_IMAGING_SCAN',
        departmentCode: 'RAD',
        patientMrn: 'MRN-8801',
        patientName: 'E2E Consent Patient',
        tags: ['e2e-radiology'],
        retentionYears: 5,
        runOcr: false,
        actorName: 'E2E Admin',
        actorEmail: 'e2e-admin@opes.local',
      });
      assert.ok(uploaded2.file.id);
      createdVaultIds.push(uploaded2.file.id);

      const pageInfo = await inspectVaultFilePages(uploaded2.file.id);
      assert.equal(pageInfo.pageCount, 2);

      // Upload v2 binary revision
      const rev2Pdf = await makeSamplePdf(['Revised Imaging Report v2', 'Signed Radiologist Addendum']);
      const v2 = await uploadNewVaultFileVersion({
        vaultFileId: uploaded2.file.id,
        buffer: rev2Pdf,
        fileName: 'e2e-imaging-v2.pdf',
        mimeType: 'application/pdf',
        changeNote: 'E2E revision 2 upload',
        actorName: 'E2E Admin',
        actorEmail: 'e2e-admin@opes.local',
      });
      assert.equal(v2.versionNumber, 2);

      // Apply PDF Studio edit (rotate + stamp + annotation -> v3)
      const v3 = await applyPdfStudioEditsToVaultFile({
        vaultFileId: uploaded2.file.id,
        pageOrder: [1, 0],
        rotations: {0: 90},
        stamps: [{pageIndex: -1, text: 'CERTIFIED TRUE COPY', color: 'EMERALD'}],
        annotations: [{pageIndex: 0, text: 'Reviewed by HIM E2E', xPct: 10, yPct: 15, author: 'E2E Admin'}],
        changeNote: 'E2E PDF Studio reorder & stamp',
        actorName: 'E2E Admin',
        actorEmail: 'e2e-admin@opes.local',
      });
      assert.equal(v3.versionNumber, 3);

      // Restore v1 -> v4
      const v4 = await restoreVaultFileVersion({
        vaultFileId: uploaded2.file.id,
        versionNumber: 1,
        actorName: 'E2E Admin',
        actorEmail: 'e2e-admin@opes.local',
      });
      assert.equal(v4.versionNumber, 4);
      const allVers = await listVaultFileVersions(uploaded2.file.id);
      assert.equal(allVers.length, 4);

      // Merge 2 Vault PDFs into a new packet
      const merged = await mergeVaultFilesIntoNewPdf({
        vaultFileIds: [indexed.vaultFileId, uploaded2.file.id],
        title: '[E2E] Merged Patient Packet',
        departmentCode: 'SURG',
        patientMrn: 'MRN-8801',
        patientName: 'E2E Consent Patient',
        actorName: 'E2E Admin',
        actorEmail: 'e2e-admin@opes.local',
      });
      assert.ok(merged.id);
      assert.equal(merged.pageCount, 3, '1-page consent + 2-page imaging must merge into 3 pages');
      createdVaultIds.push(merged.id);

      // Visual burn-in black redaction box + ROI log
      const redacted = await burnInVaultRedactionsAndIssueRoi({
        vaultFileId: uploaded2.file.id,
        boxes: [{pageIndex: 0, xPct: 8, yPct: 8, widthPct: 45, heightPct: 10, label: 'PATIENT NAME'}],
        recipientName: 'E2E Legal Counsel',
        recipientOrg: 'E2E Law LLP',
        purpose: 'LEGAL',
        saveToVault: false,
        actorName: 'E2E Privacy Officer',
        actorEmail: 'e2e-privacy@opes.local',
      });
      assert.ok(redacted.releaseCode.startsWith('ROI-'));
      assert.ok(redacted.pdfBase64.length > 100);
      const [roiRow] = await db
        .select({id: roiReleases.id})
        .from(roiReleases)
        .where(eq(roiReleases.releaseCode, redacted.releaseCode))
        .limit(1);
      if (roiRow?.id) createdRoiIds.push(roiRow.id);
    });

    await runStep('10. Enterprise DMS Pillars 5–8: 4-Eyes Disposition, Routing Rules/SLA, Saved Views/ACLs/Links, Ranked FTS, Audit Hash Chain & X.509 PKI Signing', async () => {
      assert.ok(createdVaultIds.length >= 2);
      assert.ok(createdDocIds.length >= 1);
      const targetVaultId = createdVaultIds[0]!;
      const holdVaultId = createdVaultIds[1]!;
      const targetDocId = createdDocIds[0]!;

      // Pillar 5: Legal Hold must block disposition, while non-held record succeeds with 4-eyes dual-officer sign-off
      await setLegalHold({
        itemType: 'VAULT_FILE',
        id: holdVaultId,
        hold: true,
        reason: 'E2E Litigation Preservation Hold',
        actorName: 'E2E Legal',
        actorEmail: 'e2e-legal@opes.local',
        actorRole: 'ADMIN',
      });
      await assert.rejects(
        () =>
          createDispositionRequest({
            targetType: 'VAULT_FILE',
            targetId: holdVaultId,
            reason: 'Should fail due to legal hold',
            actorName: 'E2E Officer 1',
            actorEmail: 'e2e-officer1@opes.local',
            actorRole: 'ADMIN',
          }),
        /LEGAL_HOLD/i,
      );

      const dispReq = await createDispositionRequest({
        targetType: 'VAULT_FILE',
        targetId: targetVaultId,
        reason: 'E2E retention disposition verification',
        actorName: 'E2E Officer 1',
        actorEmail: 'e2e-officer1@opes.local',
        actorRole: 'ADMIN',
      });
      createdDispositionIds.push(dispReq.id);

      const step1 = await approveDispositionStep({
        requestId: dispReq.id,
        actorName: 'E2E Officer 1',
        actorEmail: 'e2e-officer1@opes.local',
        actorRole: 'ADMIN',
      });
      assert.equal(step1.status, 'FIRST_APPROVED');

      // Same officer MUST be blocked by 4-eyes policy
      await assert.rejects(
        () =>
          approveDispositionStep({
            requestId: dispReq.id,
            actorName: 'E2E Officer 1',
            actorEmail: 'e2e-officer1@opes.local',
            actorRole: 'ADMIN',
          }),
        /4-EYES|second/i,
      );

      // Distinct second officer completes destruction & issues SHA-256 Certificate of Destruction
      const step2 = await approveDispositionStep({
        requestId: dispReq.id,
        actorName: 'E2E Officer 2',
        actorEmail: 'e2e-officer2@opes.local',
        actorRole: 'EXECUTIVE',
      });
      assert.equal(step2.status, 'DESTROYED');
      assert.ok(step2.certificateCode.startsWith('COD-'));
      assert.equal(step2.certificateHash.length, 64);
      lastCodCertificateCode = step2.certificateCode;

      // Pillar 6: Routing Rule + SLA evaluator
      const rRule = await createRoutingRule({
        name: '[E2E] Cardiology Escalation Rule',
        triggerEvent: 'VAULT_UPLOAD',
        conditionDept: 'RAD',
        conditionCategory: 'ALL',
        slaHours: 12,
        actionType: 'CREATE_ESCALATION_TASK',
        actionTarget: 'ADMIN',
        actorName: 'E2E Admin',
        actorEmail: 'e2e-admin@opes.local',
        actorRole: 'ADMIN',
      });
      createdRoutingRuleIds.push(rRule.id);

      const slaEval = await evaluateRoutingSlaAndRules({
        actorName: 'E2E Admin',
        actorEmail: 'e2e-admin@opes.local',
      });
      assert.ok(typeof slaEval.escalatedCount === 'number');

      // Pillar 7: Saved Metadata View + Per-Resource ACL DENY & VIP enforcement + Cross-Document Links
      const sView = await createSavedMetadataView({
        name: '[E2E] Legal Hold Dynamic View',
        description: 'E2E verification view',
        entityType: 'VAULT_FILES',
        filtersJson: {legalHoldOnly: true},
        isShared: true,
        actorName: 'E2E Admin',
        actorEmail: 'e2e-admin@opes.local',
      });
      createdSavedViewIds.push(sView.id);

      const viewRun = await executeSavedMetadataView({
        viewId: sView.id,
        viewer: {email: 'e2e-admin@opes.local', role: 'ADMIN'},
      });
      assert.ok(viewRun.results.some((it) => it.sourceType === 'VAULT_FILE' && it.id === holdVaultId));

      const denyAcl = await grantResourceAcl({
        resourceType: 'DOCUMENT',
        resourceId: targetDocId,
        granteeType: 'USER_EMAIL',
        granteeValue: 'blocked-nurse@opes.local',
        permission: 'DENY',
        isRestrictedMode: false,
        reason: 'E2E confidentiality block',
        actorName: 'E2E Privacy Officer',
        actorEmail: 'e2e-privacy@opes.local',
        actorRole: 'ADMIN',
      });
      createdAclIds.push(denyAcl.id);

      const deniedCheck = await checkResourceAclAccess({
        resourceType: 'DOCUMENT',
        resourceId: targetDocId,
        viewer: {email: 'blocked-nurse@opes.local', role: 'NURSE'},
      });
      assert.equal(deniedCheck.allowed, false, 'Explicit DENY ACL must block viewer');

      const allowedCheck = await checkResourceAclAccess({
        resourceType: 'DOCUMENT',
        resourceId: targetDocId,
        viewer: {email: 'other-doctor@opes.local', role: 'PHYSICIAN'},
      });
      assert.equal(allowedCheck.allowed, true);

      const revokedOk = await revokeResourceAcl({
        id: denyAcl.id,
        actorName: 'E2E Privacy Officer',
        actorEmail: 'e2e-privacy@opes.local',
        actorRole: 'ADMIN',
      });
      assert.equal(revokedOk, true);

      const link = await createDocumentLink({
        sourceType: 'DOCUMENT',
        sourceId: targetDocId,
        targetType: 'VAULT_FILE',
        targetId: holdVaultId,
        relationType: 'SUPPORTS',
        notes: 'E2E clinical imaging link',
        actorName: 'E2E Admin',
        actorEmail: 'e2e-admin@opes.local',
      });
      createdLinkIds.push(link.id);
      assert.equal(link.relationType, 'SUPPORTS');

      // Pillar 8: Ranked PostgreSQL Full-Text Search, Audit Hash Chain & X.509 PKI Signing + Tamper Detection
      const ftsHits = await rankedFullTextDmsSearch('triage OR imaging', {
        role: 'ADMIN',
        email: 'e2e-admin@opes.local',
      });
      assert.ok(Array.isArray(ftsHits) && ftsHits.length >= 1, 'Ranked PostgreSQL FTS should return matches');

      await sealUnchainedAuditEvents();
      const chainCheck = await verifyAuditHashChain();
      assert.equal(chainCheck.valid, true, `Audit hash chain should be valid, broke at ${chainCheck.brokenAtEventId}: ${chainCheck.brokenReason}`);
      assert.ok(chainCheck.chainedCount > 0, 'Audit hash chain must have chained entries');

      const caCert = await getPublicPkiCertificateInfo();
      assert.ok(caCert.certificatePem.includes('BEGIN CERTIFICATE'));
      assert.equal(caCert.fingerprintSha256.replace(/:/g, '').length, 64);

      const signedDoc = await signDocumentRecordWithPki({
        documentId: targetDocId,
        reason: 'E2E Official X.509 Hospital Seal',
        actorName: 'Dr. E2E Chief Medical Officer',
        actorEmail: 'cmo@opes.local',
        actorRole: 'ADMIN',
      });
      assert.ok(signedDoc.signedPdfBase64.length > 200);

      const signedBuf = Buffer.from(signedDoc.signedPdfBase64, 'base64');
      const verifyOk = await verifySignedPdfBuffer(signedBuf);
      assert.equal(verifyOk.valid, true, `Expected valid RSA-2048-SHA256 signature, got: ${verifyOk.reason}`);
      assert.equal(verifyOk.signatureValid, true);
      assert.equal(verifyOk.trustedByHospitalCa, true);

      // Tamper with a byte inside the signed PDF and confirm verification detects it
      const tampered = Buffer.from(signedBuf);
      const mid = Math.floor(tampered.length / 2);
      tampered[mid] = tampered[mid]! ^ 0xff;
      const verifyTampered = await verifySignedPdfBuffer(tampered);
      assert.equal(verifyTampered.signatureValid, false, 'Tampered PDF must fail cryptographic verification');

      // Release legal hold before applying a new PKI-signed binary version to holdVaultId
      await setLegalHold({
        itemType: 'VAULT_FILE',
        id: holdVaultId,
        hold: false,
        reason: 'E2E hold release for PKI sealing',
        actorName: 'E2E Legal',
        actorEmail: 'e2e-legal@opes.local',
        actorRole: 'ADMIN',
      });

      const signedVault = await signVaultFileWithPki({
        vaultFileId: holdVaultId,
        reason: 'E2E Vault X.509 Seal',
        actorName: 'Dr. E2E Chief Medical Officer',
        actorEmail: 'cmo@opes.local',
        actorRole: 'ADMIN',
      });
      assert.ok(signedVault.newVersion.versionNumber >= 1);

      // Verify delete helpers
      await deleteDocumentLink(link.id);
      await deleteSavedMetadataView(sView.id);
    });

    await runStep('11. Gap-Closure Verification: FlateDecode Separator Auto-Split, Irreversible Raster Burn-In, PKI V2 Page Tamper Check, CA Rotation, Auto-Deficiency Resolution & GIN FTS', async () => {
      const makePdf = async (pages: string[]) => {
        const pdf = await PDFDocument.create();
        const font = await pdf.embedFont(StandardFonts.Helvetica);
        for (const text of pages) {
          const page = pdf.addPage([595, 842]);
          page.drawText(text, {x: 48, y: 760, size: 12, font});
        }
        return Buffer.from(await pdf.save());
      };

      // 1. Per-page FlateDecode separator splitting (4-page stack -> 2 documents, cover sheets stripped)
      const sepStack = await makePdf([
        'OPES-SEP|ER|SCANNED_CONSENT|MRN-SEP-901',
        'Emergency Triage Consent Signed by Patient',
        'OPES-SEP|LAB|LAB_IMAGING_SCAN|MRN-SEP-902',
        'External Hematology Panel Result',
      ]);
      const sepBatch = await createCaptureBatchFromUpload({
        sourceType: 'EMAIL_INBOX',
        sourceLabel: 'E2E Separator Stack',
        fileName: 'e2e-separator-stack.pdf',
        mimeType: 'application/pdf',
        buffer: sepStack,
        splitMode: 'SEPARATOR_AUTO',
        runOcr: false,
        actorName: 'E2E Capture Officer',
        actorEmail: 'e2e-capture@opes.local',
      });
      createdBatchIds.push(sepBatch.batch.id);
      assert.equal(sepBatch.items.length, 2, 'Separator auto-split must yield exactly 2 documents');
      assert.equal(sepBatch.items[0]?.suggestedDepartment, 'ER');
      assert.equal(sepBatch.items[0]?.extractedMrn, 'MRN-SEP-901');
      assert.equal(sepBatch.items[0]?.pageCount, 1, 'Cover sheet 1 must be stripped');
      assert.equal(sepBatch.items[1]?.suggestedDepartment, 'LAB');
      assert.equal(sepBatch.items[1]?.extractedMrn, 'MRN-SEP-902');
      assert.equal(sepBatch.items[1]?.pageCount, 1, 'Cover sheet 2 must be stripped');

      // 2. Irreversible raster burn-in redaction (zero raw PHI text layer remaining)
      const phiVaultId = createdVaultIds[1]!;
      // Minimal valid 1x1 black PNG
      const blackPixelPngBase64 =
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const rasterRedacted = await burnInVaultRedactionsAndIssueRoi({
        vaultFileId: phiVaultId,
        boxes: [{pageIndex: 0, xPct: 5, yPct: 5, widthPct: 80, heightPct: 20, label: 'REDACTED PHI'}],
        flattenedPages: [{pageIndex: 0, pngBase64: blackPixelPngBase64}],
        recipientName: 'E2E External Auditor',
        recipientOrg: 'Health Privacy Board',
        purpose: 'AUDIT',
        saveToVault: false,
        actorName: 'E2E Privacy Officer',
        actorEmail: 'e2e-privacy@opes.local',
      });
      assert.equal(rasterRedacted.flatteningMode, 'RASTER_IRREVERSIBLE');
      const redactedBytes = Buffer.from(rasterRedacted.pdfBase64, 'base64');
      assert.ok(
        !redactedBytes.toString('latin1').includes('External Imaging Report'),
        'Irreversible rasterized PDF must not contain original unredacted PHI text',
      );
      const [rasterRoi] = await db
        .select({id: roiReleases.id})
        .from(roiReleases)
        .where(eq(roiReleases.releaseCode, rasterRedacted.releaseCode))
        .limit(1);
      if (rasterRoi?.id) createdRoiIds.push(rasterRoi.id);

      // 3. OPES-PKI-V2 cryptographic page-content tamper detection (forged text edit while leaving RSA metadata untouched)
      const signedBeforeRotate = await signDocumentRecordWithPki({
        documentId: createdDocIds[0]!,
        reason: 'E2E Pre-Rotation V2 Attestation',
        actorName: 'Dr. E2E CMO',
        actorEmail: 'cmo@opes.local',
        actorRole: 'ADMIN',
      });
      const signedV2Buf = Buffer.from(signedBeforeRotate.signedPdfBase64, 'base64');
      const v2Check = await verifySignedPdfBuffer(signedV2Buf);
      assert.equal(v2Check.valid, true);
      assert.equal(v2Check.contentIntegrityValid, true);
      assert.equal(v2Check.details?.protocolVersion, 'OPES-PKI-V2');

      // Forge a text modification on page 0 without touching the Subject PKI envelope!
      const forgedPdf = await PDFDocument.load(signedV2Buf);
      const forgedFont = await forgedPdf.embedFont(StandardFonts.HelveticaBold);
      forgedPdf.getPages()[0]!.drawText('FORGED POST-SIGNING EDIT', {
        x: 50,
        y: 200,
        size: 14,
        font: forgedFont,
      });
      const forgedBuf = Buffer.from(await forgedPdf.save());
      const forgedCheck = await verifySignedPdfBuffer(forgedBuf);
      assert.equal(forgedCheck.signatureValid, true, 'RSA claim itself was untouched');
      assert.equal(forgedCheck.contentIntegrityValid, false, 'OPES-PKI-V2 MUST detect post-signing page edit');
      assert.equal(forgedCheck.valid, false, 'Forged PDF must fail overall verification');

      // 4. Hospital CA rotation preserves verification trust for historically signed PDFs
      const beforeCert = await getPublicPkiCertificateInfo();
      const rotatedCert = await rotateHospitalPkiCaWithAudit({
        actorName: 'E2E Security Officer',
        actorEmail: 'security@opes.local',
        actorRole: 'ADMIN',
      });
      assert.notEqual(rotatedCert.serialNumber, beforeCert.serialNumber, 'Rotated CA must issue new serial');
      const historicalCheck = await verifySignedPdfBuffer(signedV2Buf);
      assert.equal(
        historicalCheck.valid,
        true,
        `PDF signed before CA rotation must remain trusted: ${historicalCheck.reason}`,
      );
      assert.equal(historicalCheck.trustedByHospitalCa, true);

      // 5. Auto-resolution of MISSING_SIGNATURE deficiency upon document finalization
      const autoDefDraft = await createDocumentFromTemplate({
        templateCode: 'ER-TRI-001',
        patientName: '[E2E] Auto-Resolve Patient',
        patientMrn: `E2E-AR-${Date.now().toString().slice(-5)}`,
        patientDob: '1988-03-15',
        encounterNumber: 'ENC-AR-1',
        formData: {chief_complaint: 'Chest tightness'},
        authorName: 'Dr. E2E Auto',
        authorEmail: 'e2e-auto@opes.local',
      });
      assert.ok(autoDefDraft?.id);
      createdDocIds.push(autoDefDraft.id);

      const linkedDef = await createManualChartDeficiency({
        patientMrn: autoDefDraft.patientMrn,
        patientName: autoDefDraft.patientName,
        departmentCode: autoDefDraft.departmentCode,
        deficiencyType: 'MISSING_SIGNATURE',
        documentId: autoDefDraft.id,
        templateCode: 'ER-TRI-001',
        templateTitle: autoDefDraft.title,
        assignedToEmail: 'e2e-auto@opes.local',
        assignedToName: 'Dr. E2E Auto',
        priority: 'NORMAL',
        dueHours: 24,
        actorName: 'E2E HIM',
        actorEmail: 'e2e-him@opes.local',
        actorRole: 'ADMIN',
      });
      createdDeficiencyIds.push(linkedDef.id);

      await finalizeDocument({
        id: autoDefDraft.id,
        actorName: 'Dr. E2E Auto',
        actorEmail: 'e2e-auto@opes.local',
      });
      const defsAfterFinalize = await listChartDeficiencies({patientMrn: autoDefDraft.patientMrn});
      const updatedLinkedDef = defsAfterFinalize.find((d) => d.id === linkedDef.id);
      assert.equal(
        updatedLinkedDef?.status,
        'RESOLVED',
        'Finalizing a document must automatically resolve its open MISSING_SIGNATURE chart deficiency',
      );

      // 6. GIN FTS index & Governance summary diagnostics
      const storageDiag = await getObjectStorageDiagnostics();
      assert.equal(storageDiag.ftsGinIndexesActive, 3, 'All 3 PostgreSQL GIN full-text search indexes must be active');
      const govSummary = await getEnterpriseDmsGovernanceSummary();
      assert.equal(typeof govSummary.openDeficiencies, 'number');
      assert.equal(typeof govSummary.pendingCaptureItems, 'number');
      assert.equal(typeof govSummary.pendingDispositions, 'number');
      assert.equal(typeof govSummary.activeLegalHolds, 'number');
    });

    await runStep('12. Final Zero-Gap Parity Verification: Public COD Verify, AUTO_TAG & NOTIFY_ROLE Rules, GIN FTS Search, Complete HTTP ACL Isolation, CA History, Audit Pack Export & Scheduler Telemetry', async () => {
      assert.ok(adminToken.startsWith('opes1.'), 'Admin session token must be available from Step 8');
      assert.ok(lastCodCertificateCode.startsWith('COD-'), 'COD certificate code must be available from Step 10');

      const adminHeaders = {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      };

      // 1. Public unauthenticated verification of 4-Eyes Certificate of Destruction (COD-*)
      const codVerifyRes = await fetchWithCheck(`/api/v1/verify/${encodeURIComponent(lastCodCertificateCode)}`);
      assert.equal(codVerifyRes.status, 200, 'Public /api/v1/verify/COD-* must return 200 without auth');
      const codVerifyJson = (await codVerifyRes.json()) as {
        verificationType?: string;
        certificate?: {
          valid: boolean;
          computedHashMatch: boolean;
          certificateCode: string;
          firstApproverName?: string;
          secondApproverName?: string;
        };
      };
      assert.equal(codVerifyJson.verificationType, 'CERTIFICATE_OF_DESTRUCTION');
      assert.equal(codVerifyJson.certificate?.valid, true);
      assert.equal(codVerifyJson.certificate?.computedHashMatch, true);
      assert.equal(codVerifyJson.certificate?.certificateCode, lastCodCertificateCode);
      assert.ok(codVerifyJson.certificate?.firstApproverName);
      assert.ok(codVerifyJson.certificate?.secondApproverName);

      // 2. Provision a non-admin CLINICIAN staff user for NOTIFY_ROLE and HTTP ACL DENY testing
      const clinSuffix = Date.now().toString().slice(-6);
      clinicianEmail = `e2e-clinician-${clinSuffix}@opes.local`;
      const clinicianStaffId = `CLN-${clinSuffix}`;
      const clinicianUser = await provisionStaffCredential({
        email: clinicianEmail,
        staffId: clinicianStaffId,
        displayName: 'Dr. E2E Clinician',
        role: 'CLINICIAN',
        departmentCode: 'ER',
        jobTitle: 'Emergency Physician',
        password: 'E2E-Clinician-88!',
        pin: '3141',
        isActive: true,
        actorName: 'E2E Runner',
        actorEmail: 'e2e@opes.local',
      });
      createdClinicianUserId = clinicianUser.id ?? null;

      const clinLoginRes = await fetchWithCheck('/api/v1/auth/staff-login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({identifier: clinicianStaffId, password: 'E2E-Clinician-88!'}),
      });
      assert.equal(clinLoginRes.status, 200);
      const clinLoginJson = (await clinLoginRes.json()) as {token: string};
      clinicianToken = clinLoginJson.token;
      const clinicianHeaders = {
        Authorization: `Bearer ${clinicianToken}`,
        'Content-Type': 'application/json',
      };

      // 3. Event-Driven Routing Rules: AUTO_TAG + NOTIFY_ROLE executed live on POST /api/v1/dms/vault
      const autoTagRuleRes = await fetchWithCheck('/api/v1/dms/routing/rules', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          name: '[E2E] Auto-Tag Radiology Uploads',
          triggerEvent: 'VAULT_UPLOAD',
          conditionDept: 'RAD',
          conditionCategory: 'ALL',
          slaHours: 24,
          actionType: 'AUTO_TAG',
          actionTarget: 'e2e-autotag',
        }),
      });
      assert.equal(autoTagRuleRes.status, 201);
      const {rule: autoTagRule} = (await autoTagRuleRes.json()) as {rule: {id: number}};
      createdRoutingRuleIds.push(autoTagRule.id);

      const notifyRuleRes = await fetchWithCheck('/api/v1/dms/routing/rules', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          name: '[E2E] Notify Clinicians on Radiology Uploads',
          triggerEvent: 'VAULT_UPLOAD',
          conditionDept: 'RAD',
          conditionCategory: 'ALL',
          slaHours: 12,
          actionType: 'NOTIFY_ROLE',
          actionTarget: 'CLINICIAN',
        }),
      });
      assert.equal(notifyRuleRes.status, 201);
      const {rule: notifyRule} = (await notifyRuleRes.json()) as {rule: {id: number}};
      createdRoutingRuleIds.push(notifyRule.id);

      const samplePdf = await PDFDocument.create();
      const font = await samplePdf.embedFont(StandardFonts.Helvetica);
      const page = samplePdf.addPage([595, 842]);
      page.drawText('E2E Zero-Gap Verification Radiology Document', {x: 48, y: 760, size: 12, font});
      const samplePdfBase64 = Buffer.from(await samplePdf.save()).toString('base64');

      const uploadVaultRes = await fetchWithCheck('/api/v1/dms/vault', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          title: '[E2E] ZeroGapAutoTag Radiology Packet',
          fileName: 'e2e-zerogap-rad.pdf',
          mimeType: 'application/pdf',
          fileDataBase64: samplePdfBase64,
          category: 'LAB_IMAGING_SCAN',
          departmentCode: 'RAD',
          patientMrn: 'MRN-ZG-100',
          patientName: 'E2E ZeroGap Patient',
          tags: ['baseline-tag'],
          retentionYears: 5,
          runOcr: false,
        }),
      });
      assert.equal(uploadVaultRes.status, 201);
      const uploadedVaultJson = (await uploadVaultRes.json()) as {file: {id: number; tags: string[]}};
      const aclVaultId = uploadedVaultJson.file.id;
      createdVaultIds.push(aclVaultId);

      // Verify AUTO_TAG persisted onto vault_files.tags
      const [refreshedVaultRow] = await db
        .select({tags: vaultFiles.tags})
        .from(vaultFiles)
        .where(eq(vaultFiles.id, aclVaultId))
        .limit(1);
      const persistedTags = Array.isArray(refreshedVaultRow?.tags) ? refreshedVaultRow.tags : [];
      assert.ok(
        persistedTags.includes('e2e-autotag'),
        `Expected AUTO_TAG 'e2e-autotag' in vault_files.tags, got: ${JSON.stringify(persistedTags)}`,
      );

      // Verify NOTIFY_ROLE generated an NTF-* routing notification task targeting that vault file
      const tasksRes = await fetchWithCheck('/api/v1/dms/routing/tasks', {headers: adminHeaders});
      assert.equal(tasksRes.status, 200);
      const {tasks} = (await tasksRes.json()) as {
        tasks: Array<{id: number; taskCode: string; targetType: string; targetId: number; assignedEmail: string}>;
      };
      const matchingTasks = tasks.filter((t) => t.targetType === 'VAULT_FILE' && t.targetId === aclVaultId);
      for (const mt of matchingTasks) createdRoutingTaskIds.push(mt.id);
      assert.ok(
        matchingTasks.some((t) => t.taskCode.startsWith('NTF-')),
        'Expected NOTIFY_ROLE rule to emit at least one NTF-* role notification task',
      );

      // 4. Primary GIN FTS engine on GET /api/v1/dms/search
      const ftsSearchRes = await fetchWithCheck('/api/v1/dms/search?q=ZeroGapAutoTag', {headers: adminHeaders});
      assert.equal(ftsSearchRes.status, 200);
      const ftsSearchJson = (await ftsSearchRes.json()) as {
        engine: string;
        hits: Array<{id: number; sourceType: string}>;
      };
      assert.equal(ftsSearchJson.engine, 'POSTGRES_GIN_FTS');
      assert.ok(ftsSearchJson.hits.length >= 1, 'GIN FTS must find the newly uploaded Vault document');

      // 5. Complete Per-Resource ACL Enforcement across Vault & Document routes for non-Admin user
      const aclDocId = createdDocIds[0]!;
      const grantVaultDenyRes = await fetchWithCheck('/api/v1/dms/acls', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          resourceType: 'VAULT_FILE',
          resourceId: aclVaultId,
          granteeType: 'USER_EMAIL',
          granteeValue: clinicianEmail,
          permission: 'DENY',
          reason: 'E2E Vault confidentiality enforcement test',
        }),
      });
      assert.equal(grantVaultDenyRes.status, 201);
      const {acl: vaultDenyAcl} = (await grantVaultDenyRes.json()) as {acl: {id: number}};
      createdAclIds.push(vaultDenyAcl.id);

      const grantDocDenyRes = await fetchWithCheck('/api/v1/dms/acls', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          resourceType: 'DOCUMENT',
          resourceId: aclDocId,
          granteeType: 'USER_EMAIL',
          granteeValue: clinicianEmail,
          permission: 'DENY',
          reason: 'E2E Document confidentiality enforcement test',
        }),
      });
      assert.equal(grantDocDenyRes.status, 201);
      const {acl: docDenyAcl} = (await grantDocDenyRes.json()) as {acl: {id: number}};
      createdAclIds.push(docDenyAcl.id);

      // Vault list must hide the denied file from the clinician
      const clinVaultListRes = await fetchWithCheck('/api/v1/dms/vault', {headers: clinicianHeaders});
      assert.equal(clinVaultListRes.status, 200);
      const clinVaultList = (await clinVaultListRes.json()) as {files: Array<{id: number}>};
      assert.equal(
        clinVaultList.files.some((f) => f.id === aclVaultId),
        false,
        'Denied Vault file must be hidden from non-admin GET /api/v1/dms/vault',
      );

      // Direct Vault mutations must return HTTP 403
      const clinVaultUpdateRes = await fetchWithCheck(`/api/v1/dms/vault/${aclVaultId}`, {
        method: 'PUT',
        headers: clinicianHeaders,
        body: JSON.stringify({title: 'Unauthorized Rename'}),
      });
      assert.equal(clinVaultUpdateRes.status, 403, 'Denied user must receive 403 on PUT /api/v1/dms/vault/:id');

      const clinPdfEditRes = await fetchWithCheck(`/api/v1/dms/vault/${aclVaultId}/pdf-edit`, {
        method: 'POST',
        headers: clinicianHeaders,
        body: JSON.stringify({pageOrder: [0], rotations: {}, stamps: [], annotations: []}),
      });
      assert.equal(clinPdfEditRes.status, 403, 'Denied user must receive 403 on POST /api/v1/dms/vault/:id/pdf-edit');

      // Direct Document versions & comments must return HTTP 403
      const clinDocVersionsRes = await fetchWithCheck(`/api/v1/documents/${aclDocId}/versions`, {
        headers: clinicianHeaders,
      });
      assert.equal(clinDocVersionsRes.status, 403, 'Denied user must receive 403 on GET /api/v1/documents/:id/versions');

      const clinDocCommentRes = await fetchWithCheck(`/api/v1/documents/${aclDocId}/comments`, {
        method: 'POST',
        headers: clinicianHeaders,
        body: JSON.stringify({body: 'Unauthorized comment attempt'}),
      });
      assert.equal(clinDocCommentRes.status, 403, 'Denied user must receive 403 on POST /api/v1/documents/:id/comments');

      // Revoke ACLs and confirm clinician access is restored
      assert.equal(
        (await fetchWithCheck(`/api/v1/dms/acls/${vaultDenyAcl.id}`, {method: 'DELETE', headers: adminHeaders})).status,
        200,
      );
      assert.equal(
        (await fetchWithCheck(`/api/v1/dms/acls/${docDenyAcl.id}`, {method: 'DELETE', headers: adminHeaders})).status,
        200,
      );
      const restoredVersionsRes = await fetchWithCheck(`/api/v1/documents/${aclDocId}/versions`, {
        headers: clinicianHeaders,
      });
      assert.equal(restoredVersionsRes.status, 200, 'Clinician access must be restored after ACL revocation');

      // 6. PKI CA Trust Chain History (Active + Archived CAs)
      const caHistoryRes = await fetchWithCheck('/api/v1/dms/pki/certificates');
      assert.equal(caHistoryRes.status, 200);
      const {certificates: caHistory} = (await caHistoryRes.json()) as {
        certificates: Array<{slug: string; isActive: boolean; certificatePem: string; fingerprintSha256: string}>;
      };
      assert.ok(caHistory.length >= 2, `Expected >= 2 CA certs (active + archived), got ${caHistory.length}`);
      assert.ok(caHistory.some((c) => c.isActive), 'Expected at least 1 active CA');
      assert.ok(caHistory.some((c) => !c.isActive), 'Expected at least 1 archived historical CA');
      assert.ok(caHistory.every((c) => c.certificatePem.includes('BEGIN CERTIFICATE')));

      // 7. Audit Compliance Pack Export (JSON + CSV)
      const auditJsonRes = await fetchWithCheck('/api/v1/dms/audit-chain/export', {headers: adminHeaders});
      assert.equal(auditJsonRes.status, 200);
      const auditPack = (await auditJsonRes.json()) as {
        hospitalName: string;
        totalEvents: number;
        chainVerification: {valid: boolean};
        events: unknown[];
      };
      assert.equal(auditPack.chainVerification.valid, true, 'Exported audit compliance pack chain must be valid');
      assert.ok(auditPack.totalEvents > 0 && auditPack.events.length > 0);

      const auditCsvRes = await fetchWithCheck('/api/v1/dms/audit-chain/export?format=csv', {headers: adminHeaders});
      assert.equal(auditCsvRes.status, 200);
      assert.ok((auditCsvRes.headers.get('content-type') ?? '').includes('text/csv'));
      const auditCsvText = await auditCsvRes.text();
      assert.ok(auditCsvText.includes('Event ID,Timestamp (UTC),Action,Actor Name'));
      assert.ok(auditCsvText.includes('Entry Hash'));

      // 8. Background DMS Scheduler Telemetry on /api/v1/dms/governance/summary
      const govHttpRes = await fetchWithCheck('/api/v1/dms/governance/summary', {headers: adminHeaders});
      assert.equal(govHttpRes.status, 200);
      const govHttpJson = (await govHttpRes.json()) as {
        summary: {
          scheduler?: {
            enabled: boolean;
            watchedFolderIntervalSec: number;
            slaSweepIntervalSec: number;
          };
        };
      };
      assert.equal(govHttpJson.summary.scheduler?.enabled, true, 'Background DMS scheduler must be enabled');
      assert.equal(govHttpJson.summary.scheduler?.watchedFolderIntervalSec, 120);
      assert.equal(govHttpJson.summary.scheduler?.slaSweepIntervalSec, 300);
    });

    await runStep('13. HIM Productivity APIs: Bulk Vault Actions (Tagging, Legal Hold, Routing, ACL Guard) & Unified Chronological Patient Chart Dossier', async () => {
      assert.ok(adminToken.startsWith('opes1.'), 'Admin session token must be available');
      assert.ok(clinicianToken.startsWith('opes1.'), 'Clinician session token must be available');

      const adminHeaders = {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      };
      const clinicianHeaders = {
        Authorization: `Bearer ${clinicianToken}`,
        'Content-Type': 'application/json',
      };

      const dossierMrn = `E2E-DOS-${Date.now().toString().slice(-6)}`;

      // Create a Clinical Document, a Vault PDF Scan, and a Chart Deficiency under the same MRN
      const dossierDoc = await createDocumentFromTemplate({
        templateCode: 'ER-TRI-001',
        patientName: '[E2E] Dossier Patient',
        patientMrn: dossierMrn,
        patientDob: '1991-06-12',
        encounterNumber: 'ENC-DOS-1',
        formData: {chief_complaint: 'Follow-up review'},
        authorName: 'Dr. E2E HIM',
        authorEmail: 'e2e-him@opes.local',
      });
      assert.ok(dossierDoc?.id);
      createdDocIds.push(dossierDoc.id);

      const dossierPdf = await PDFDocument.create();
      const dFont = await dossierPdf.embedFont(StandardFonts.Helvetica);
      const dPage = dossierPdf.addPage([595, 842]);
      dPage.drawText(`Patient Dossier Scan ${dossierMrn}`, {x: 48, y: 760, size: 12, font: dFont});
      const dossierPdfBase64 = Buffer.from(await dossierPdf.save()).toString('base64');

      const uploadDossierVaultRes = await fetchWithCheck('/api/v1/dms/vault', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          title: '[E2E] Dossier Signed Consent Scan',
          fileName: 'e2e-dossier-consent.pdf',
          mimeType: 'application/pdf',
          fileDataBase64: dossierPdfBase64,
          category: 'SIGNED_CONSENT',
          departmentCode: 'ER',
          patientMrn: dossierMrn,
          patientName: '[E2E] Dossier Patient',
          tags: ['intake'],
          retentionYears: 7,
          runOcr: false,
        }),
      });
      assert.equal(uploadDossierVaultRes.status, 201);
      const {file: dossierVault} = (await uploadDossierVaultRes.json()) as {
        file: {id: number; uid: string};
      };
      createdVaultIds.push(dossierVault.id);

      const dossierDef = await createManualChartDeficiency({
        patientMrn: dossierMrn,
        patientName: '[E2E] Dossier Patient',
        departmentCode: 'ER',
        deficiencyType: 'MISSING_SIGNATURE',
        documentId: dossierDoc.id,
        templateCode: 'ER-TRI-001',
        templateTitle: dossierDoc.title,
        assignedToEmail: clinicianEmail,
        assignedToName: 'Dr. E2E Clinician',
        priority: 'URGENT',
        dueHours: 24,
        actorName: 'E2E HIM',
        actorEmail: 'e2e-him@opes.local',
        actorRole: 'ADMIN',
      });
      createdDeficiencyIds.push(dossierDef.id);

      // 1. Bulk Vault ADD_TAGS
      const bulkTagRes = await fetchWithCheck('/api/v1/dms/vault/bulk', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          vaultFileIds: [dossierVault.id],
          action: 'ADD_TAGS',
          tags: ['him-verified', 'roi-ready'],
        }),
      });
      assert.equal(bulkTagRes.status, 200);
      const {result: tagRes} = (await bulkTagRes.json()) as {
        result: {updatedIds: number[]; skippedIds: number[]};
      };
      assert.deepEqual(tagRes.updatedIds, [dossierVault.id]);

      const [taggedRow] = await db
        .select({tags: vaultFiles.tags})
        .from(vaultFiles)
        .where(eq(vaultFiles.id, dossierVault.id))
        .limit(1);
      assert.ok(Array.isArray(taggedRow?.tags) && taggedRow.tags.includes('him-verified'));
      assert.ok(Array.isArray(taggedRow?.tags) && taggedRow.tags.includes('roi-ready'));

      // 2. Bulk Vault SET_LEGAL_HOLD & RELEASE_LEGAL_HOLD (+ 403 check for non-admin clinician)
      const clinHoldRes = await fetchWithCheck('/api/v1/dms/vault/bulk', {
        method: 'POST',
        headers: clinicianHeaders,
        body: JSON.stringify({
          vaultFileIds: [dossierVault.id],
          action: 'SET_LEGAL_HOLD',
          reason: 'Unauthorized hold attempt',
        }),
      });
      assert.equal(clinHoldRes.status, 403, 'Non-admin clinician must be blocked from bulk Legal Hold');

      const holdOnRes = await fetchWithCheck('/api/v1/dms/vault/bulk', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          vaultFileIds: [dossierVault.id],
          action: 'SET_LEGAL_HOLD',
          reason: 'E2E Litigation Hold Docket 2026-09',
        }),
      });
      assert.equal(holdOnRes.status, 200);

      // 3. Bulk Vault ROUTE_TO_ROLE
      const routeRes = await fetchWithCheck('/api/v1/dms/vault/bulk', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          vaultFileIds: [dossierVault.id],
          action: 'ROUTE_TO_ROLE',
          targetRole: 'DEPT_HEAD',
          slaHours: 12,
        }),
      });
      assert.equal(routeRes.status, 200);
      const {result: routeResult} = (await routeRes.json()) as {
        result: {createdTaskCount: number; updatedIds: number[]};
      };
      assert.equal(routeResult.createdTaskCount, 1);

      const bulkTasks = await db
        .select({id: routingTasks.id})
        .from(routingTasks)
        .where(eq(routingTasks.targetId, dossierVault.id));
      for (const t of bulkTasks) createdRoutingTaskIds.push(t.id);

      // 4. Unified Patient Chart Dossier as Admin (sees Document, Vault File with Legal Hold, and Open Deficiency)
      const adminDossierRes = await fetchWithCheck(
        `/api/v1/patients/${encodeURIComponent(dossierMrn)}/dossier`,
        {headers: adminHeaders},
      );
      assert.equal(adminDossierRes.status, 200);
      const {dossier: adminDossier} = (await adminDossierRes.json()) as {
        dossier: {
          mrn: string;
          counts: {
            documents: number;
            vaultFiles: number;
            openDeficiencies: number;
            legalHolds: number;
          };
          timeline: Array<{kind: string; id: number; timestamp: string}>;
        };
      };
      assert.equal(adminDossier.mrn, dossierMrn);
      assert.ok(adminDossier.counts.documents >= 1, 'Dossier must include Clinical Form');
      assert.ok(adminDossier.counts.vaultFiles >= 1, 'Dossier must include Vault Scan');
      assert.ok(adminDossier.counts.openDeficiencies >= 1, 'Dossier must include Open Deficiency');
      assert.ok(adminDossier.counts.legalHolds >= 1, 'Dossier must reflect active Legal Hold');
      assert.ok(adminDossier.timeline.some((i) => i.kind === 'DOCUMENT' && i.id === dossierDoc.id));
      assert.ok(adminDossier.timeline.some((i) => i.kind === 'VAULT_FILE' && i.id === dossierVault.id));
      assert.ok(adminDossier.timeline.some((i) => i.kind === 'DEFICIENCY' && i.id === dossierDef.id));

      // Verify chronological descending order
      for (let idx = 1; idx < adminDossier.timeline.length; idx++) {
        const prevTs = new Date(adminDossier.timeline[idx - 1]!.timestamp).getTime();
        const currTs = new Date(adminDossier.timeline[idx]!.timestamp).getTime();
        assert.ok(prevTs >= currTs, 'Patient dossier timeline must be sorted reverse-chronologically');
      }

      // 5. ACL DENY Enforcement across both Bulk Vault and Patient Chart Dossier for non-admin clinician
      const denyDossierVaultRes = await fetchWithCheck('/api/v1/dms/acls', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          resourceType: 'VAULT_FILE',
          resourceId: dossierVault.id,
          granteeType: 'USER_EMAIL',
          granteeValue: clinicianEmail,
          permission: 'DENY',
          reason: 'E2E Step 13 dossier & bulk ACL check',
        }),
      });
      assert.equal(denyDossierVaultRes.status, 201);
      const {acl: denyDossierAcl} = (await denyDossierVaultRes.json()) as {acl: {id: number}};
      createdAclIds.push(denyDossierAcl.id);

      const clinBulkTagRes = await fetchWithCheck('/api/v1/dms/vault/bulk', {
        method: 'POST',
        headers: clinicianHeaders,
        body: JSON.stringify({
          vaultFileIds: [dossierVault.id],
          action: 'ADD_TAGS',
          tags: ['should-be-skipped'],
        }),
      });
      assert.equal(clinBulkTagRes.status, 200);
      const {result: clinBulkResult} = (await clinBulkTagRes.json()) as {
        result: {updatedIds: number[]; skippedIds: number[]};
      };
      assert.deepEqual(clinBulkResult.updatedIds, []);
      assert.deepEqual(clinBulkResult.skippedIds, [dossierVault.id]);

      const clinDossierRes = await fetchWithCheck(
        `/api/v1/patients/${encodeURIComponent(dossierMrn)}/dossier`,
        {headers: clinicianHeaders},
      );
      assert.equal(clinDossierRes.status, 200);
      const {dossier: clinDossier} = (await clinDossierRes.json()) as {
        dossier: {timeline: Array<{kind: string; id: number}>};
      };
      assert.equal(
        clinDossier.timeline.some((i) => i.kind === 'VAULT_FILE' && i.id === dossierVault.id),
        false,
        'Denied Vault file must be hidden from non-admin Patient Chart Dossier',
      );

      // Release Legal Hold so cleanup is clean
      const holdOffRes = await fetchWithCheck('/api/v1/dms/vault/bulk', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          vaultFileIds: [dossierVault.id],
          action: 'RELEASE_LEGAL_HOLD',
          reason: 'E2E cleanup',
        }),
      });
      assert.equal(holdOffRes.status, 200);
    });

    // ─── Step 14: Enterprise Suite (MFA, SCIM, BTG, Physical, Retention, Legal eDiscovery ZIP, Workflows, Capture, HL7, EMPI, E-Sign, ROI Portal, Multi-Tenancy) ───
    const e2eSuiteIds: {
      ssoProviderId?: number;
      btgId?: number;
      locationId?: number;
      physRecordId?: number;
      retRuleId?: number;
      matterId?: number;
      channelId?: number;
      zonalId?: number;
      wfId?: number;
      wfInstId?: number;
      hl7MsgId?: number;
      hl7PatientMrn?: string;
      empiDupMrn?: string;
      mergeId?: number;
      envelopeId?: number;
      roiReqId?: number;
      tenantId?: number;
      scimEmail?: string;
      suiteVaultId?: number;
    } = {};

    try {
      await runStep('14. Enterprise Suite (MFA, SCIM, BTG, Physical, Legal ZIP, Workflows, HL7, EMPI, E-Sign, ROI, Tenants)', async () => {
        const adminHeaders = {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        };
        const clinicianHeaders = {
          Authorization: `Bearer ${clinicianToken}`,
          'Content-Type': 'application/json',
        };
        // 14a. RFC 6238 TOTP MFA enroll -> enable -> verify -> disable
        const enrollRes = await fetchWithCheck('/api/v1/enterprise/mfa/enroll', {method: 'POST', headers: adminHeaders});
        assert.equal(enrollRes.status, 200);
        const enrollBody = (await enrollRes.json()) as {secret: string; otpauthUri: string; recoveryCodes: string[]};
        assert.ok(enrollBody.secret.length >= 16);
        assert.ok(enrollBody.otpauthUri.startsWith('otpauth://totp/'));
        const liveTotp = computeTotpCode(enrollBody.secret);
        const enableRes = await fetchWithCheck('/api/v1/enterprise/mfa/enable', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({code: liveTotp}),
        });
        assert.equal(enableRes.status, 200);
        const verifyRes = await fetchWithCheck('/api/v1/enterprise/mfa/verify', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({code: liveTotp}),
        });
        assert.equal(verifyRes.status, 200);
        assert.equal(((await verifyRes.json()) as {verified: boolean}).verified, true);
        const disableRes = await fetchWithCheck('/api/v1/enterprise/mfa/disable', {method: 'POST', headers: adminHeaders});
        assert.equal(disableRes.status, 200);

        // 14b. SSO/SCIM provider + SCIM 2.0 Bearer auth
        const scimUnauth = await fetchWithCheck('/api/scim/v2/Users');
        assert.equal(scimUnauth.status, 401);
        const ssoRes = await fetchWithCheck('/api/v1/enterprise/sso/providers', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            name: 'E2E Okta OIDC',
            protocol: 'OIDC',
            issuerUrl: 'https://idp.e2e.local',
            scimEnabled: true,
          }),
        });
        assert.equal(ssoRes.status, 201);
        const ssoBody = (await ssoRes.json()) as {provider: {id: number}; scimBearerTokenOnce: string};
        e2eSuiteIds.ssoProviderId = ssoBody.provider.id;
        assert.ok(ssoBody.scimBearerTokenOnce.length > 16);

        const scimListRes = await fetchWithCheck('/api/scim/v2/Users', {
          headers: {Authorization: `Bearer ${ssoBody.scimBearerTokenOnce}`},
        });
        assert.equal(scimListRes.status, 200);
        const scimEmail = `e2e-scim-${Date.now()}@hospital.local`;
        e2eSuiteIds.scimEmail = scimEmail;
        const scimCreateRes = await fetchWithCheck('/api/scim/v2/Users', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${ssoBody.scimBearerTokenOnce}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({userName: scimEmail, displayName: 'SCIM E2E Nurse', active: true}),
        });
        assert.equal(scimCreateRes.status, 201);

        // 14c. Break-the-Glass emergency override create + revoke
        const btgRes = await fetchWithCheck('/api/v1/enterprise/break-the-glass', {
          method: 'POST',
          headers: clinicianHeaders,
          body: JSON.stringify({
            targetType: 'PATIENT_MRN',
            targetRef: 'MRN-E2E-BTG',
            justification: 'Emergency resuscitation chart access verification',
            durationMinutes: 15,
          }),
        });
        assert.equal(btgRes.status, 201);
        e2eSuiteIds.btgId = ((await btgRes.json()) as {grant: {id: number}}).grant.id;
        const btgRevoke = await fetchWithCheck(`/api/v1/enterprise/break-the-glass/${e2eSuiteIds.btgId}/revoke`, {
          method: 'POST',
          headers: adminHeaders,
        });
        assert.equal(btgRevoke.status, 200);

        // 14d. Diagnostics & RFC 3161 TSA timestamp proof
        const diagRes = await fetchWithCheck('/api/v1/enterprise/diagnostics', {headers: adminHeaders});
        assert.equal(diagRes.status, 200);
        const tsaRes = await fetchWithCheck('/api/v1/enterprise/tsa/timestamp', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({documentHash: 'a'.repeat(64)}),
        });
        assert.equal(tsaRes.status, 200);
        assert.ok(((await tsaRes.json()) as {timestampProof: {messageImprint: string}}).timestampProof.messageImprint);

        // 14e. Physical Records Management (location -> barcoded record -> checkout/checkin/hold)
        const locRes = await fetchWithCheck('/api/v1/enterprise/physical/locations', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            code: `LOC-E2E-${Date.now().toString(36).slice(-4).toUpperCase()}`,
            facility: 'Main Hospital',
            room: 'Vault B2',
            storageType: 'ONSITE_ARCHIVE',
            capacity: 200,
          }),
        });
        assert.equal(locRes.status, 201);
        e2eSuiteIds.locationId = ((await locRes.json()) as {location: {id: number}}).location.id;

        const physRes = await fetchWithCheck('/api/v1/enterprise/physical/records', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            title: 'E2E Surgical Archive Box',
            recordType: 'BOX',
            departmentCode: 'HIM',
            locationId: e2eSuiteIds.locationId,
          }),
        });
        assert.equal(physRes.status, 201);
        const physRec = ((await physRes.json()) as {record: {id: number; barcode: string}}).record;
        e2eSuiteIds.physRecordId = physRec.id;
        assert.ok(physRec.barcode.startsWith('PHY-'));

        const coRes = await fetchWithCheck(`/api/v1/enterprise/physical/records/${physRec.id}/custody`, {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({action: 'CHECK_OUT', custodianName: 'HIM Clerk', dueDays: 5}),
        });
        assert.equal(coRes.status, 200);
        const ciRes = await fetchWithCheck(`/api/v1/enterprise/physical/records/${physRec.id}/custody`, {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({action: 'CHECK_IN'}),
        });
        assert.equal(ciRes.status, 200);

        // 14f. Event-Based Retention rule + calculate
        const retRes = await fetchWithCheck('/api/v1/enterprise/retention-events', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            name: 'E2E Pediatric Discharge Rule',
            triggerEvent: 'DISCHARGE_DATE',
            yearsAfterEvent: 7,
            dispositionAction: 'FOUR_EYES_REVIEW',
          }),
        });
        assert.equal(retRes.status, 201);
        e2eSuiteIds.retRuleId = ((await retRes.json()) as {rule: {id: number}}).rule.id;
        const calcRes = await fetchWithCheck('/api/v1/enterprise/retention-events/calculate', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({eventDate: '2026-01-15', yearsAfterEvent: 7}),
        });
        assert.equal(calcRes.status, 200);

        // 14g. Legal Matter + auto-hold + defensible eDiscovery ZIP + close
        const {file: suiteVault} = await uploadVaultFile({
          title: 'E2E Legal Matter PDF',
          fileName: 'e2e-legal.pdf',
          mimeType: 'application/pdf',
          fileDataBase64: Buffer.from('%PDF-1.4\n%E2E\n').toString('base64'),
          category: 'SCANNED_CONSENT',
          departmentCode: 'HIM',
          runOcr: false,
          actorName: 'E2E Admin',
          actorEmail: 'e2e-admin@hospital.local',
        });
        e2eSuiteIds.suiteVaultId = suiteVault.id;

        const matterRes = await fetchWithCheck('/api/v1/enterprise/legal-matters', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({title: 'E2E Litigation Hold Matter', docketNumber: 'CIV-2026-E2E'}),
        });
        assert.equal(matterRes.status, 201);
        const matterId = ((await matterRes.json()) as {matter: {id: number}}).matter.id;
        e2eSuiteIds.matterId = matterId;

        const attachRes = await fetchWithCheck(`/api/v1/enterprise/legal-matters/${matterId}/items`, {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({targetType: 'VAULT_FILE', targetId: suiteVault.id}),
        });
        assert.equal(attachRes.status, 201);
        const [heldVf] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, suiteVault.id)).limit(1);
        assert.equal(heldVf?.legalHold, true, 'Attaching to a Legal Matter must auto-enable Legal Hold');

        const zipRes = await fetchWithCheck(`/api/v1/enterprise/legal-matters/${matterId}/export`, {
          headers: adminHeaders,
        });
        assert.equal(zipRes.status, 200);
        assert.ok((zipRes.headers.get('content-type') || '').includes('application/zip'));
        const zipBuf = Buffer.from(await zipRes.arrayBuffer());
        assert.ok(zipBuf.length > 100 && zipBuf[0] === 0x50 && zipBuf[1] === 0x4b, 'Expected valid ZIP header');

        const closeRes = await fetchWithCheck(`/api/v1/enterprise/legal-matters/${matterId}/close`, {
          method: 'POST',
          headers: adminHeaders,
        });
        assert.equal(closeRes.status, 200);
        const [releasedVf] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, suiteVault.id)).limit(1);
        assert.equal(releasedVf?.legalHold, false, 'Closing Legal Matter must release Legal Hold');

        // 14h. Omnichannel Capture + Zonal OCR Template
        const chanRes = await fetchWithCheck('/api/v1/enterprise/capture/channels', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({name: 'E2E Fax Inbox', channelType: 'EFAX', endpoint: 'fax@e2e.local'}),
        });
        assert.equal(chanRes.status, 201);
        e2eSuiteIds.channelId = ((await chanRes.json()) as {channel: {id: number}}).channel.id;
        const chanTest = await fetchWithCheck(`/api/v1/enterprise/capture/channels/${e2eSuiteIds.channelId}/test`, {
          method: 'POST',
          headers: adminHeaders,
        });
        assert.equal(chanTest.status, 200);

        const zocrRes = await fetchWithCheck('/api/v1/enterprise/capture/zonal-templates', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            name: 'E2E Lab Header Zone',
            minConfidence: 85,
            zones: [{fieldKey: 'mrn', label: 'MRN', pageIndex: 0, xPct: 5, yPct: 5, widthPct: 30, heightPct: 10}],
          }),
        });
        assert.equal(zocrRes.status, 201);
        e2eSuiteIds.zonalId = ((await zocrRes.json()) as {template: {id: number}}).template.id;

        // 14i. Visual Workflow Designer -> run -> advance to COMPLETED
        const wfRes = await fetchWithCheck('/api/v1/enterprise/workflows', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            name: 'E2E Fast Approval Flow',
            triggerEvent: 'MANUAL',
            nodes: [
              {id: 'start', type: 'START', label: 'Start', x: 20, y: 40},
              {id: 'end', type: 'END', label: 'Done', x: 220, y: 40},
            ],
            edges: [{from: 'start', to: 'end'}],
          }),
        });
        assert.equal(wfRes.status, 201);
        e2eSuiteIds.wfId = ((await wfRes.json()) as {workflow: {id: number}}).workflow.id;
        const runRes = await fetchWithCheck(`/api/v1/enterprise/workflows/${e2eSuiteIds.wfId}/run`, {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({targetType: 'VAULT_FILE', targetId: suiteVault.id, targetLabel: suiteVault.uid}),
        });
        assert.equal(runRes.status, 201);
        e2eSuiteIds.wfInstId = ((await runRes.json()) as {instance: {id: number}}).instance.id;
        const advRes = await fetchWithCheck(`/api/v1/enterprise/workflows/instances/${e2eSuiteIds.wfInstId}/advance`, {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({note: 'E2E advance'}),
        });
        assert.equal(advRes.status, 200);
        assert.equal(((await advRes.json()) as {instance: {status: string}}).instance.status, 'COMPLETED');

        // 14j. HL7 v2 Inbound Parser (ADT^A01 + MSA|AA ACK)
        const hl7Mrn = `E2E-HL7-${Date.now().toString(36).slice(-5).toUpperCase()}`;
        e2eSuiteIds.hl7PatientMrn = hl7Mrn;
        const rawHl7 = `MSH|^~\\&|EHR|HOSP|OPES_DMS|HOSP|20261224010000||ADT^A01|MSG${Date.now()}|P|2.5\rPID|1||${hl7Mrn}|||Doe^JaneE2E||19900412|F|||123 Main^^City||5550199`;
        const hl7Res = await fetchWithCheck('/api/v1/enterprise/interop/hl7/ingest', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({rawHl7}),
        });
        assert.equal(hl7Res.status, 201);
        const hl7Body = (await hl7Res.json()) as {message: {id: number; ack: string}};
        e2eSuiteIds.hl7MsgId = hl7Body.message.id;
        assert.ok(hl7Body.message.ack.includes('MSA|AA|'), 'HL7 ACK must contain MSA|AA');

        // 14k. EMPI Duplicate Detection + Merge + Unmerge
        const dupMrn = `${hl7Mrn}-DUP`;
        e2eSuiteIds.empiDupMrn = dupMrn;
        await db.insert(patients).values({
          mrn: dupMrn,
          fullName: 'JaneE2E Doe',
          dateOfBirth: '1990-04-12',
          phone: '5550199',
        });
        const dupRes = await fetchWithCheck('/api/v1/enterprise/empi/duplicates', {headers: adminHeaders});
        assert.equal(dupRes.status, 200);
        const mergeRes = await fetchWithCheck('/api/v1/enterprise/empi/merge', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({survivingMrn: hl7Mrn, retiredMrn: dupMrn, reason: 'E2E merge check'}),
        });
        assert.equal(mergeRes.status, 201);
        e2eSuiteIds.mergeId = ((await mergeRes.json()) as {merge: {id: number}}).merge.id;
        const unmergeRes = await fetchWithCheck(`/api/v1/enterprise/empi/merges/${e2eSuiteIds.mergeId}/unmerge`, {
          method: 'POST',
          headers: adminHeaders,
        });
        assert.equal(unmergeRes.status, 200);

        // 14l. External E-Signature Envelope with OTP -> Public Sign -> COMPLETED
        const envRes = await fetchWithCheck('/api/v1/enterprise/envelopes', {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            title: 'E2E Surgical Consent Envelope',
            targetType: 'VAULT_FILE',
            targetId: suiteVault.id,
            targetUid: suiteVault.uid,
            requireOtp: true,
            signers: [{signerName: 'Jane E2E', signerEmail: 'jane-e2e@example.com', signerRole: 'PATIENT'}],
          }),
        });
        assert.equal(envRes.status, 201);
        const envBody = (await envRes.json()) as {
          envelope: {id: number};
          signers: Array<{accessToken: string; otpCodeOnce?: string}>;
        };
        e2eSuiteIds.envelopeId = envBody.envelope.id;
        const token = envBody.signers[0]!.accessToken;
        const otpCode = envBody.signers[0]!.otpCodeOnce;
        assert.ok(token && otpCode);

        const pubGet = await fetchWithCheck(`/api/v1/public/sign/${encodeURIComponent(token)}`);
        assert.equal(pubGet.status, 200);
        const pubSign = await fetchWithCheck(`/api/v1/public/sign/${encodeURIComponent(token)}`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({signatureDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', otpCode}),
        });
        assert.equal(pubSign.status, 200);
        assert.equal(((await pubSign.json()) as {envelopeStatus: string}).envelopeStatus, 'COMPLETED');

        // 14m. Public Patient ROI Portal -> Lookup -> Staff Update
        const roiEmail = 'patient-roi-e2e@example.com';
        const roiPost = await fetchWithCheck('/api/v1/public/roi-requests', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            requesterName: 'Jane E2E',
            requesterEmail: roiEmail,
            patientMrn: hl7Mrn,
            patientName: 'JaneE2E Doe',
          }),
        });
        assert.equal(roiPost.status, 201);
        const roiReq = ((await roiPost.json()) as {request: {requestCode: string}}).request;

        const roiLookup = await fetchWithCheck(
          `/api/v1/public/roi-requests/status?code=${encodeURIComponent(roiReq.requestCode)}&email=${encodeURIComponent(roiEmail)}`,
        );
        assert.equal(roiLookup.status, 200);
        const roiStaffListRes = await fetchWithCheck('/api/v1/enterprise/roi-requests', {headers: adminHeaders});
        assert.equal(roiStaffListRes.status, 200);
        const roiStaffList = ((await roiStaffListRes.json()) as {requests: Array<{id: number; requestCode: string}>}).requests;
        const staffRoiRow = roiStaffList.find((r) => r.requestCode === roiReq.requestCode);
        assert.ok(staffRoiRow, 'Newly submitted ROI request must appear in staff queue');
        e2eSuiteIds.roiReqId = staffRoiRow.id;

        const roiStaffUpdate = await fetchWithCheck(`/api/v1/enterprise/roi-requests/${staffRoiRow.id}`, {
          method: 'PATCH',
          headers: adminHeaders,
          body: JSON.stringify({status: 'APPROVED_READY', reviewerNotes: 'Ready for pickup'}),
        });
        assert.equal(roiStaffUpdate.status, 200);

        // 14n. Multi-Tenancy + Compliance Readiness Snapshot
        const tenantRes = await fetchWithCheck('/api/v1/enterprise/tenants', {headers: adminHeaders});
        assert.equal(tenantRes.status, 200);
        const snapRes = await fetchWithCheck('/api/v1/enterprise/compliance-snapshot', {headers: adminHeaders});
        assert.equal(snapRes.status, 200);
        const snap = ((await snapRes.json()) as {snapshot: {auditChain: {valid: boolean}}}).snapshot;
        assert.equal(snap.auditChain.valid, true, 'Audit chain must remain valid after all Enterprise Suite writes');
      });
    } finally {
      if (e2eSuiteIds.envelopeId) {
        await db.delete(envelopeSigners).where(eq(envelopeSigners.envelopeId, e2eSuiteIds.envelopeId));
        await db.delete(signatureEnvelopes).where(eq(signatureEnvelopes.id, e2eSuiteIds.envelopeId));
      }
      if (e2eSuiteIds.roiReqId) await db.delete(roiRequests).where(eq(roiRequests.id, e2eSuiteIds.roiReqId));
      if (e2eSuiteIds.mergeId) await db.delete(patientMerges).where(eq(patientMerges.id, e2eSuiteIds.mergeId));
      if (e2eSuiteIds.hl7MsgId) await db.delete(interopMessages).where(eq(interopMessages.id, e2eSuiteIds.hl7MsgId));
      if (e2eSuiteIds.empiDupMrn) await db.delete(patients).where(eq(patients.mrn, e2eSuiteIds.empiDupMrn));
      if (e2eSuiteIds.hl7PatientMrn) await db.delete(patients).where(eq(patients.mrn, e2eSuiteIds.hl7PatientMrn));
      if (e2eSuiteIds.wfInstId) await db.delete(workflowInstances).where(eq(workflowInstances.id, e2eSuiteIds.wfInstId));
      if (e2eSuiteIds.wfId) await db.delete(workflowDefinitions).where(eq(workflowDefinitions.id, e2eSuiteIds.wfId));
      if (e2eSuiteIds.zonalId) await db.delete(zonalOcrTemplates).where(eq(zonalOcrTemplates.id, e2eSuiteIds.zonalId));
      if (e2eSuiteIds.channelId) await db.delete(captureChannels).where(eq(captureChannels.id, e2eSuiteIds.channelId));
      if (e2eSuiteIds.matterId) {
        await db.delete(legalMatterItems).where(eq(legalMatterItems.matterId, e2eSuiteIds.matterId));
        await db.delete(legalMatters).where(eq(legalMatters.id, e2eSuiteIds.matterId));
      }
      if (e2eSuiteIds.retRuleId) await db.delete(retentionEventRules).where(eq(retentionEventRules.id, e2eSuiteIds.retRuleId));
      if (e2eSuiteIds.physRecordId) {
        await db.delete(physicalCustodyEvents).where(eq(physicalCustodyEvents.physicalRecordId, e2eSuiteIds.physRecordId));
        await db.delete(physicalRecords).where(eq(physicalRecords.id, e2eSuiteIds.physRecordId));
      }
      if (e2eSuiteIds.locationId) await db.delete(physicalLocations).where(eq(physicalLocations.id, e2eSuiteIds.locationId));
      if (e2eSuiteIds.btgId) await db.delete(breakTheGlassGrants).where(eq(breakTheGlassGrants.id, e2eSuiteIds.btgId));
      if (e2eSuiteIds.ssoProviderId) await db.delete(ssoProviders).where(eq(ssoProviders.id, e2eSuiteIds.ssoProviderId));
      if (e2eSuiteIds.scimEmail) await db.delete(users).where(eq(users.email, e2eSuiteIds.scimEmail));
      if (e2eSuiteIds.suiteVaultId) {
        await db.delete(vaultFileVersions).where(eq(vaultFileVersions.vaultFileId, e2eSuiteIds.suiteVaultId));
        await db.delete(vaultFiles).where(eq(vaultFiles.id, e2eSuiteIds.suiteVaultId));
      }
      if (createdStaffUserId !== null) {
        const [u] = await db.select({email: users.email}).from(users).where(eq(users.id, createdStaffUserId)).limit(1);
        if (u?.email) await db.delete(mfaSecrets).where(eq(mfaSecrets.userEmail, u.email.toLowerCase()));
      }
      await db.delete(outboundMessages).where(eq(outboundMessages.recipient, 'jane-e2e@example.com'));
    }
  } finally {
    if (createdLinkIds.length > 0) {
      await db.delete(documentLinks).where(inArray(documentLinks.id, createdLinkIds));
    }
    if (createdAclIds.length > 0) {
      await db.delete(documentAcls).where(inArray(documentAcls.id, createdAclIds));
    }
    if (createdSavedViewIds.length > 0) {
      await db.delete(savedMetadataViews).where(inArray(savedMetadataViews.id, createdSavedViewIds));
    }
    if (createdRoutingTaskIds.length > 0) {
      await db.delete(routingTasks).where(inArray(routingTasks.id, createdRoutingTaskIds));
    }
    if (createdRoutingRuleIds.length > 0) {
      await db.delete(routingRules).where(inArray(routingRules.id, createdRoutingRuleIds));
    }
    if (createdDispositionIds.length > 0) {
      await db.delete(dispositionRequests).where(inArray(dispositionRequests.id, createdDispositionIds));
    }
    if (createdDeficiencyIds.length > 0) {
      await db.delete(chartDeficiencies).where(inArray(chartDeficiencies.id, createdDeficiencyIds));
    }
    if (createdRoiIds.length > 0) {
      await db.delete(roiReleases).where(inArray(roiReleases.id, createdRoiIds));
    }
    if (createdBatchIds.length > 0) {
      await db.delete(captureQueueItems).where(inArray(captureQueueItems.batchId, createdBatchIds));
      await db.delete(captureBatches).where(inArray(captureBatches.id, createdBatchIds));
    }
    if (createdVaultIds.length > 0) {
      await db.delete(vaultFileVersions).where(inArray(vaultFileVersions.vaultFileId, createdVaultIds));
      await db.delete(vaultFiles).where(inArray(vaultFiles.id, createdVaultIds));
    }
    if (createdDocIds.length > 0) {
      await db.delete(documentComments).where(inArray(documentComments.documentId, createdDocIds));
      await db.delete(documentVersions).where(inArray(documentVersions.documentId, createdDocIds));
      await db.delete(documentInstances).where(inArray(documentInstances.id, createdDocIds));
    }
    if (createdStaffUserId !== null) {
      await db.delete(users).where(eq(users.id, createdStaffUserId));
    }
    if (createdClinicianUserId !== null) {
      await db.delete(users).where(eq(users.id, createdClinicianUserId));
    }
    if (createdPatientId !== null) {
      await db.delete(patients).where(eq(patients.id, createdPatientId));
    }
    await pool.end();
  }

  console.log(`\nAll ${passed.length} end-to-end checks passed successfully!`);
}

main().catch((err) => {
  console.error('\n[E2E FAILURE]:', err);
  process.exitCode = 1;
});
