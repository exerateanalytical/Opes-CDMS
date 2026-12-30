import crypto from 'node:crypto';
import {and, desc, eq, inArray, isNull, or, sql, type SQL} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {
  auditEvents,
  dmsBinderItems,
  dmsBinders,
  documentInstances,
  documentTemplates,
  opsSettings,
  policyAcknowledgements,
  policyDocuments,
  roiReleases,
  users,
  vaultFiles,
  vaultFileVersions,
} from '../db/schema.ts';
import type {
  DmsBinder,
  DmsBinderItem,
  DmsSearchHit,
  PkiSignatureMeta,
  PolicyAcknowledgement,
  PolicyDocument,
  RetentionLedgerItem,
  RoiReleaseRecord,
  VaultFileRecord,
} from '../shared/types.ts';
import {
  canAccessSensitiveDept,
  canForceCheckIn,
  canManageLegalHold,
  canManagePolicies,
  canManageRoiRelease,
} from '../shared/permissions.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {
  checkResourceAclAccess,
  rankedFullTextDmsSearch,
  triggerRoutingRulesForEvent,
} from './enterprise-dms-repository.ts';
import {extractDocumentOcr} from './gemini.ts';
import {getStoredObjectBuffer, putStoredObject} from './object-storage.ts';
import {inspectPdfBuffer} from './pdf-studio.ts';

export const ALLOWED_VAULT_MIMES = new Set<string>([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const MAX_VAULT_FILE_BYTES = 8 * 1024 * 1024; // 8 MB

let dmsSeedPromise: Promise<void> | null = null;

function makeCode(prefix: string): string {
  const year = new Date().getFullYear();
  const hex = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${year}-${hex}`;
}

function addYears(from: Date, years: number): Date {
  const d = new Date(from.getTime());
  d.setFullYear(d.getFullYear() + Math.max(1, years));
  return d;
}

function addDaysIso(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

function mapVaultRow(row: Omit<typeof vaultFiles.$inferSelect, 'fileDataBase64'>): VaultFileRecord {
  return {
    id: row.id,
    uid: row.uid,
    title: row.title,
    fileName: row.fileName,
    mimeType: row.mimeType,
    fileSizeBytes: row.fileSizeBytes,
    storageDriver: row.storageDriver,
    storageKey: row.storageKey,
    currentVersion: row.currentVersion,
    pageCount: row.pageCount,
    sha256Hash: row.sha256Hash,
    category: row.category,
    departmentCode: row.departmentCode,
    patientMrn: row.patientMrn,
    patientName: row.patientName,
    vendorName: row.vendorName,
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    ocrText: row.ocrText,
    ocrSummary: row.ocrSummary,
    ocrStatus: row.ocrStatus,
    retentionYears: row.retentionYears,
    retentionUntil: row.retentionUntil ? row.retentionUntil.toISOString() : null,
    legalHold: row.legalHold,
    legalHoldReason: row.legalHoldReason,
    legalHoldByName: row.legalHoldByName,
    legalHoldAt: row.legalHoldAt ? row.legalHoldAt.toISOString() : null,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    dispositionStatus: row.dispositionStatus,
    pkiSignature: (row.pkiSignatureJson as PkiSignatureMeta | null) ?? null,
    checkedOutByEmail: row.checkedOutByEmail,
    checkedOutByName: row.checkedOutByName,
    checkedOutAt: row.checkedOutAt ? row.checkedOutAt.toISOString() : null,
    checkedOutNote: row.checkedOutNote,
    uploadedByName: row.uploadedByName,
    uploadedByEmail: row.uploadedByEmail,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildMinimalSamplePdfBase64(lines: string[]): string {
  // Valid minimal single-page PDF 1.4 so downloaded sample vault files open cleanly in any PDF viewer
  const escaped = lines
    .map((line, i) => {
      const clean = line.replace(/[()\\]/g, ' ').slice(0, 92);
      const y = 760 - i * 18;
      return `BT /F1 11 Tf 48 ${y} Td (${clean}) Tj ET`;
    })
    .join('\n');
  const stream = `${escaped}\n`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}endstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];
  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += obj;
  }
  const xrefStart = Buffer.byteLength(body, 'utf8');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(body, 'utf8').toString('base64');
}

export async function ensureDmsSeeded(): Promise<void> {
  if (dmsSeedPromise) return dmsSeedPromise;
  dmsSeedPromise = (async () => {
    try {
      const existingPolicies = await db.select({id: policyDocuments.id}).from(policyDocuments).limit(1);
      if (existingPolicies.length === 0) {
        const now = new Date();
        await db
          .insert(policyDocuments)
          .values([
            {
              policyCode: 'SOP-IPC-001',
              title: 'Hand Hygiene, PPE & Isolation Precautions Protocol',
              category: 'INFECTION_CONTROL',
              departmentCode: 'NURS',
              version: '2.4',
              summary:
                'Mandatory WHO 5-Moments hand hygiene, airborne/droplet/contact isolation signage, and PPE donning/doffing sequence across all clinical wards.',
              bodyMarkdown:
                '## 1. Purpose\nPrevent healthcare-associated infections (HAIs) across all inpatient, outpatient, and procedural areas of OPES CDMS.\n\n## 2. WHO Five Moments of Hand Hygiene\n1. Before touching a patient\n2. Before clean/aseptic procedures\n3. After body fluid exposure risk\n4. After touching a patient\n5. After touching patient surroundings\n\n## 3. Isolation Precautions\n- **Contact**: Gown + gloves on entry; dedicated stethoscope/BP cuff.\n- **Droplet**: Surgical mask + eye protection within 2 meters.\n- **Airborne**: Fit-tested N95 respirator + negative-pressure AIIR room.\n\n## 4. Compliance Audit\nInfection Prevention & Control conducts unannounced weekly compliance audits. All clinical staff must attest annually.',
              effectiveDate: addDaysIso(-340),
              nextReviewDate: addDaysIso(22), // Approaching review date for alert visibility!
              targetRoles: ['ALL'],
              mandatoryAck: true,
              status: 'PUBLISHED',
              authorName: 'Infection Control Committee',
              authorEmail: 'ipc@opeshealthsystems.org',
              publishedAt: now,
            },
            {
              policyCode: 'SOP-MED-002',
              title: 'High-Alert Medication Independent Double-Check SOP',
              category: 'MEDICATION_SAFETY',
              departmentCode: 'PHARM',
              version: '3.1',
              summary:
                'Requires independent two-clinician verification for insulin, heparin, opioids, concentrated electrolytes, and chemotherapy prior to administration.',
              bodyMarkdown:
                '## 1. Scope\nApplies to all physicians, pharmacists, and registered nurses handling ISMP High-Alert Medications.\n\n## 2. Covered Drug Classes\n- Intravenous anticoagulants (unfractionated heparin, enoxaparin infusions)\n- Insulin (IV and subcutaneous)\n- Concentrated potassium chloride / hypertonic saline\n- Opioids and neuromuscular blocking agents\n\n## 3. Independent Verification Protocol\nTwo licensed clinicians must independently verify: (a) patient identity (two identifiers), (b) drug name & concentration, (c) dose calculation, (d) infusion pump rate, and (e) route of administration before initiating infusion.',
              effectiveDate: addDaysIso(-120),
              nextReviewDate: addDaysIso(245),
              targetRoles: ['PHYSICIAN', 'SURGEON', 'NURSE', 'PHARMACIST', 'CLINICIAN', 'ADMIN'],
              mandatoryAck: true,
              status: 'PUBLISHED',
              authorName: 'Pharmacy & Therapeutics Committee',
              authorEmail: 'pharmacy@opeshealthsystems.org',
              publishedAt: now,
            },
            {
              policyCode: 'POL-PRIV-003',
              title: 'Patient Privacy, PHI Redaction & Release of Information (ROI) Policy',
              category: 'HIPAA_PRIVACY',
              departmentCode: 'ADMIN',
              version: '1.8',
              summary:
                'Governs minimum-necessary disclosure, mandatory PHI redaction before external legal/insurance/audit release, and immutable ROI audit logging.',
              bodyMarkdown:
                '## 1. Minimum Necessary Standard\nAll external disclosures of Protected Health Information (PHI) must be strictly scoped to the authorized request.\n\n## 2. Mandatory ROI Redaction\nBefore transmitting any record to legal counsel, insurers, external auditors, or researchers without explicit patient waiver, Health Information Management (HIM) staff must redact:\n- Patient full name, MRN, Date of Birth, phone, residential address\n- Government/insurance identifiers and handwritten signatures\n\n## 3. Audit Trail & Legal Holds\nEvery ROI packet issued via OPES CDMS generates an immutable SHA-256 hash receipt in the ROI ledger. Records subject to active Legal/Litigation Hold must never be altered, archived, or disposed.',
              effectiveDate: addDaysIso(-90),
              nextReviewDate: addDaysIso(275),
              targetRoles: ['ALL'],
              mandatoryAck: true,
              status: 'PUBLISHED',
              authorName: 'Health Information Management & Privacy Officer',
              authorEmail: 'privacy@opeshealthsystems.org',
              publishedAt: now,
            },
            {
              policyCode: 'SOP-EM-004',
              title: 'Sepsis 1-Hour Bundle & NEWS2 Rapid Response Escalation',
              category: 'EMERGENCY_PROTOCOL',
              departmentCode: 'ED',
              version: '2.0',
              summary:
                'Defines mandatory escalation timelines when NEWS2 >= 5 or single red parameter triggers, including lactate, blood cultures, broad-spectrum antibiotics, and IV fluids.',
              bodyMarkdown:
                '## 1. Trigger Criteria\n- Aggregate NEWS2 score >= 5, OR\n- Any single vital parameter scoring 3 (Red Parameter), OR\n- Suspected infection with qSOFA >= 2.\n\n## 2. Immediate Escalation\nBedside clinician must acknowledge alert within 15 minutes and notify Attending Physician / Rapid Response Team.\n\n## 3. Sepsis 1-Hour Bundle\n1. Measure serum lactate\n2. Obtain two sets of blood cultures prior to antibiotics\n3. Administer empiric broad-spectrum IV antibiotics\n4. Begin 30 mL/kg crystalloid bolus for hypotension or lactate >= 4 mmol/L.',
              effectiveDate: addDaysIso(-60),
              nextReviewDate: addDaysIso(305),
              targetRoles: ['PHYSICIAN', 'SURGEON', 'NURSE', 'CLINICIAN', 'ADMIN'],
              mandatoryAck: true,
              status: 'PUBLISHED',
              authorName: 'Emergency & Critical Care Governance Board',
              authorEmail: 'ed@opeshealthsystems.org',
              publishedAt: now,
            },
            {
              policyCode: 'POL-HR-005',
              title: 'Clinical Credentialing, License Renewal & Mandatory Annual Training',
              category: 'HR_POLICY',
              departmentCode: 'HR',
              version: '1.3',
              summary:
                'Requires active verification of medical/nursing/pharmacy board licenses 60 days prior to expiry and documented annual policy attestation.',
              bodyMarkdown:
                '## 1. Credential Verification\nAll clinical staff must upload current board licensure and malpractice certificates to HR prior to start date and 60 days before renewal.\n\n## 2. Annual Policy Attestation\nFailure to complete mandatory Read-and-Acknowledge SOP attestations within 30 days of publication triggers supervisor notification and accreditation exception tracking.',
              effectiveDate: addDaysIso(-180),
              nextReviewDate: addDaysIso(185),
              targetRoles: ['ALL'],
              mandatoryAck: false,
              status: 'PUBLISHED',
              authorName: 'Human Resources & Medical Staff Affairs',
              authorEmail: 'hr@opeshealthsystems.org',
              publishedAt: now,
            },
          ])
          .onConflictDoNothing();
      }

      const existingBinders = await db.select({id: dmsBinders.id}).from(dmsBinders).limit(1);
      if (existingBinders.length === 0) {
        await db
          .insert(dmsBinders)
          .values([
            {
              code: 'BND-JCI-2026',
              name: 'JCI & MOH Hospital Accreditation Binder 2026',
              binderType: 'ACCREDITATION',
              departmentCode: 'ADMIN',
              patientMrn: '',
              description:
                'Central inspection binder grouping active clinical SOPs, facility licenses, infection control audits, and accreditation certificates.',
              colorTag: '#0F2942',
              createdByName: 'Quality & Compliance Office',
              createdByEmail: 'quality@opeshealthsystems.org',
            },
            {
              code: 'BND-IPC-2026',
              name: 'Infection Control & Patient Safety Dossier',
              binderType: 'DEPARTMENT',
              departmentCode: 'NURS',
              patientMrn: '',
              description: 'Isolation protocols, hand hygiene audit logs, and sterile processing validation sheets.',
              colorTag: '#0D8A72',
              createdByName: 'Infection Control Committee',
              createdByEmail: 'ipc@opeshealthsystems.org',
            },
            {
              code: 'BND-VND-2026',
              name: 'Critical Vendor Contracts & Cold-Chain Certificates',
              binderType: 'VENDOR_DOSSIER',
              departmentCode: 'INV',
              patientMrn: '',
              description: 'Signed supplier MSAs, ISO-13485 certificates, pharmacy cold-chain validations, and SLAs.',
              colorTag: '#1D4ED8',
              createdByName: 'Supply Chain & Procurement',
              createdByEmail: 'procurement@opeshealthsystems.org',
            },
            {
              code: 'BND-LEGAL-2026',
              name: 'Risk Management & Litigation Hold Case Files',
              binderType: 'LEGAL_CASE',
              departmentCode: 'ADMIN',
              patientMrn: '',
              description: 'Preserved clinical charts, scanned consents, and ROI disclosure logs under legal oversight.',
              colorTag: '#B45309',
              createdByName: 'Hospital Risk & Legal Office',
              createdByEmail: 'legal@opeshealthsystems.org',
            },
          ])
          .onConflictDoNothing();
      }

      const existingVault = await db.select({id: vaultFiles.id}).from(vaultFiles).limit(1);
      if (existingVault.length === 0) {
        const now = new Date();
        const consentLines = [
          'OPES HEALTH DMS - SCANNED INFORMED SURGICAL CONSENT',
          'Patient Name: Elena Rostova | MRN: MRN-2026-1042 | DOB: 1978-04-12',
          'Procedure: Laparoscopic Cholecystectomy under General Anesthesia',
          'Attending Surgeon: Dr. Marcus Vance, MD FACS',
          'Risks, benefits, and alternatives discussed in plain language.',
          'Patient Signature: [Wet Ink Signed on Paper Form] Date: 2026-04-02',
          'Witness Signature: RN Sarah Lin, BSN',
        ];
        const consentPdf = buildMinimalSamplePdfBase64(consentLines);
        const consentBuf = Buffer.from(consentPdf, 'base64');

        const certLines = [
          'MINISTRY OF HEALTH - FACILITY ACCREDITATION & PHARMACY LICENSE',
          'Facility: OPES CDMS - Main Campus',
          'License Number: MOH-FAC-2026-0842 | Cold-Chain Compliance: CERTIFIED',
          'Vendor Audit Partner: MedCore Diagnostics & Sterile Supply Ltd.',
          'Valid Through: 2027-12-31 | Scope: Acute Inpatient, Surgical, ICU & Pharmacy',
        ];
        const certPdf = buildMinimalSamplePdfBase64(certLines);
        const certBuf = Buffer.from(certPdf, 'base64');

        const insertedFiles = await db
          .insert(vaultFiles)
          .values([
            {
              uid: 'VLT-2026-CS01',
              title: 'Signed Surgical Informed Consent — Elena Rostova',
              fileName: 'signed-consent-elena-rostova-MRN-2026-1042.pdf',
              mimeType: 'application/pdf',
              fileSizeBytes: consentBuf.byteLength,
              fileDataBase64: consentPdf,
              sha256Hash: crypto.createHash('sha256').update(consentBuf).digest('hex'),
              category: 'SCANNED_CONSENT',
              departmentCode: 'SURG',
              patientMrn: 'MRN-2026-1042',
              patientName: 'Elena Rostova',
              vendorName: '',
              tags: ['consent', 'surgery', 'wet-ink', 'laparoscopic'],
              ocrText: consentLines.join('\n'),
              ocrSummary:
                'Wet-ink signed surgical informed consent for laparoscopic cholecystectomy for patient Elena Rostova (MRN-2026-1042), witnessed by RN Sarah Lin.',
              ocrStatus: 'COMPLETED',
              retentionYears: 10,
              retentionUntil: addYears(now, 10),
              uploadedByName: 'Health Information Management',
              uploadedByEmail: 'records@opescdms.org',
            },
            {
              uid: 'VLT-2026-AC02',
              title: 'Ministry of Health Facility License & Cold-Chain Certificate',
              fileName: 'moh-facility-accreditation-2026.pdf',
              mimeType: 'application/pdf',
              fileSizeBytes: certBuf.byteLength,
              fileDataBase64: certPdf,
              sha256Hash: crypto.createHash('sha256').update(certBuf).digest('hex'),
              category: 'ACCREDITATION',
              departmentCode: 'ADMIN',
              patientMrn: '',
              patientName: '',
              vendorName: 'MedCore Diagnostics & Sterile Supply Ltd.',
              tags: ['accreditation', 'moh', 'license', 'cold-chain', 'jci'],
              ocrText: certLines.join('\n'),
              ocrSummary:
                'Official Ministry of Health facility accreditation certificate MOH-FAC-2026-0842 covering acute inpatient, surgical, ICU, and cold-chain pharmacy operations.',
              ocrStatus: 'COMPLETED',
              retentionYears: 7,
              retentionUntil: addYears(now, 7),
              uploadedByName: 'Quality & Compliance Office',
              uploadedByEmail: 'quality@opeshealthsystems.org',
            },
          ])
          .onConflictDoNothing()
          .returning();

        // Attach seeded accreditation certificate & policies to the JCI Accreditation Binder
        const [jciBinder] = await db
          .select()
          .from(dmsBinders)
          .where(eq(dmsBinders.code, 'BND-JCI-2026'))
          .limit(1);
        if (jciBinder) {
          const allPols = await db.select({id: policyDocuments.id}).from(policyDocuments).limit(3);
          const binderRows: Array<{
            binderId: number;
            itemType: string;
            itemId: number;
            addedByName: string;
          }> = allPols.map((p) => ({
            binderId: jciBinder.id,
            itemType: 'POLICY',
            itemId: p.id,
            addedByName: 'Quality & Compliance Office',
          }));
          const certFile = insertedFiles.find((f) => f.uid === 'VLT-2026-AC02');
          if (certFile) {
            binderRows.push({
              binderId: jciBinder.id,
              itemType: 'VAULT_FILE',
              itemId: certFile.id,
              addedByName: 'Quality & Compliance Office',
            });
          }
          if (binderRows.length > 0) {
            await db.insert(dmsBinderItems).values(binderRows).onConflictDoNothing();
          }
        }
      }
    } catch (err) {
      console.error('ensureDmsSeeded warning:', err);
      dmsSeedPromise = null;
    }
  })();
  return dmsSeedPromise;
}

// ─── 1. EXTERNAL FILE & SCAN VAULT + GEMINI OCR ─────────────────────────────

export async function listVaultFiles(filters: {
  category?: string;
  department?: string;
  patientMrn?: string;
  q?: string;
  includeArchived?: boolean;
  viewerRole?: string;
  viewerEmail?: string;
  tenantId?: number | null;
  includeNullTenant?: boolean;
}): Promise<VaultFileRecord[]> {
  await ensureDmsSeeded();

  const conditions: SQL[] = [];
  if (!filters.includeArchived) {
    conditions.push(isNull(vaultFiles.archivedAt));
  }
  if (filters.tenantId) {
    const cond = filters.includeNullTenant
      ? or(eq(vaultFiles.tenantId, filters.tenantId), isNull(vaultFiles.tenantId))
      : eq(vaultFiles.tenantId, filters.tenantId);
    if (cond) conditions.push(cond);
  }
  if (filters.category && filters.category !== 'ALL') {
    conditions.push(eq(vaultFiles.category, filters.category));
  }
  if (filters.department && filters.department !== 'ALL') {
    conditions.push(eq(vaultFiles.departmentCode, filters.department));
  }
  if (filters.patientMrn) {
    conditions.push(eq(vaultFiles.patientMrn, filters.patientMrn.trim().toUpperCase()));
  }

  const tokens = (filters.q || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
  for (const tok of tokens) {
    const escaped = tok.replace(/[\\%_]/g, '\\$&');
    const pat = `%${escaped}%`;
    const c = or(
      sql`${vaultFiles.uid} ILIKE ${pat} ESCAPE '\\'`,
      sql`${vaultFiles.title} ILIKE ${pat} ESCAPE '\\'`,
      sql`${vaultFiles.fileName} ILIKE ${pat} ESCAPE '\\'`,
      sql`${vaultFiles.patientName} ILIKE ${pat} ESCAPE '\\'`,
      sql`${vaultFiles.patientMrn} ILIKE ${pat} ESCAPE '\\'`,
      sql`${vaultFiles.vendorName} ILIKE ${pat} ESCAPE '\\'`,
      sql`${vaultFiles.ocrText} ILIKE ${pat} ESCAPE '\\'`,
      sql`${vaultFiles.ocrSummary} ILIKE ${pat} ESCAPE '\\'`,
      sql`${vaultFiles.tags}::text ILIKE ${pat} ESCAPE '\\'`,
    );
    if (c) conditions.push(c);
  }

  const [rows, opsRows] = await Promise.all([
    db
      .select({
        id: vaultFiles.id,
        uid: vaultFiles.uid,
        title: vaultFiles.title,
        fileName: vaultFiles.fileName,
        mimeType: vaultFiles.mimeType,
        fileSizeBytes: vaultFiles.fileSizeBytes,
        storageDriver: vaultFiles.storageDriver,
        storageKey: vaultFiles.storageKey,
        currentVersion: vaultFiles.currentVersion,
        pageCount: vaultFiles.pageCount,
        sha256Hash: vaultFiles.sha256Hash,
        category: vaultFiles.category,
        departmentCode: vaultFiles.departmentCode,
        patientMrn: vaultFiles.patientMrn,
        patientName: vaultFiles.patientName,
        vendorName: vaultFiles.vendorName,
        tags: vaultFiles.tags,
        ocrText: vaultFiles.ocrText,
        ocrSummary: vaultFiles.ocrSummary,
        ocrStatus: vaultFiles.ocrStatus,
        retentionYears: vaultFiles.retentionYears,
        retentionUntil: vaultFiles.retentionUntil,
        legalHold: vaultFiles.legalHold,
        legalHoldReason: vaultFiles.legalHoldReason,
        legalHoldByName: vaultFiles.legalHoldByName,
        legalHoldAt: vaultFiles.legalHoldAt,
        archivedAt: vaultFiles.archivedAt,
        dispositionStatus: vaultFiles.dispositionStatus,
        pkiSignatureJson: vaultFiles.pkiSignatureJson,
        checkedOutByEmail: vaultFiles.checkedOutByEmail,
        checkedOutByName: vaultFiles.checkedOutByName,
        checkedOutAt: vaultFiles.checkedOutAt,
        checkedOutNote: vaultFiles.checkedOutNote,
        uploadedByName: vaultFiles.uploadedByName,
        uploadedByEmail: vaultFiles.uploadedByEmail,
        tenantId: vaultFiles.tenantId,
        createdAt: vaultFiles.createdAt,
        updatedAt: vaultFiles.updatedAt,
      })
      .from(vaultFiles)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(vaultFiles.updatedAt))
      .limit(200),
    db.select({restrictHrFinance: opsSettings.restrictHrFinance}).from(opsSettings).where(eq(opsSettings.slug, 'default')).limit(1),
  ]);

  const restrictHrFin = opsRows[0]?.restrictHrFinance ?? true;
  const viewerEmailLower = (filters.viewerEmail || '').toLowerCase();

  const filtered: VaultFileRecord[] = [];
  for (const r of rows) {
    if (r.dispositionStatus === 'DESTROYED') continue;
    if (
      restrictHrFin &&
      filters.viewerRole &&
      !canAccessSensitiveDept(
        filters.viewerRole,
        r.departmentCode,
        Boolean(r.uploadedByEmail && r.uploadedByEmail.toLowerCase() === viewerEmailLower),
      )
    ) {
      continue;
    }
    if (filters.viewerEmail && filters.viewerRole) {
      const acl = await checkResourceAclAccess({
        resourceType: 'VAULT_FILE',
        resourceId: r.id,
        viewer: {email: filters.viewerEmail, role: filters.viewerRole},
      });
      if (!acl.allowed) continue;
    }
    filtered.push(mapVaultRow(r));
  }
  return filtered;
}

export async function getVaultFileWithBinary(id: number) {
  await ensureDmsSeeded();
  const [row] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, id)).limit(1);
  return row ?? null;
}

export async function uploadVaultFile(input: {
  title: string;
  fileName: string;
  mimeType: string;
  fileDataBase64: string;
  category?: string;
  departmentCode?: string;
  patientMrn?: string;
  patientName?: string;
  vendorName?: string;
  tags?: string[];
  retentionYears?: number;
  runOcr?: boolean;
  precomputedOcr?: {
    ocrText: string;
    summary: string;
  };
  binderId?: number | null;
  actorName: string;
  actorEmail: string;
}): Promise<{file: VaultFileRecord; ocrError?: string}> {
  await ensureDmsSeeded();
  const mime = input.mimeType.trim().toLowerCase();
  if (!ALLOWED_VAULT_MIMES.has(mime)) {
    throw new Error('Unsupported file format. Allowed formats: PDF, PNG, JPEG, WebP.');
  }
  const cleanBase64 = input.fileDataBase64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64) {
    throw new Error('Uploaded file payload is empty.');
  }
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_VAULT_FILE_BYTES) {
    throw new Error('File must be between 1 byte and 8 MB.');
  }

  const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');
  const retentionYears = Math.min(Math.max(Number(input.retentionYears) || 7, 1), 30);
  const now = new Date();

  let ocrText = '';
  let ocrSummary = '';
  let ocrStatus: 'PENDING' | 'COMPLETED' | 'FAILED' | 'SKIPPED' = input.runOcr ? 'PENDING' : 'SKIPPED';
  let ocrError: string | undefined;
  let detectedCategory = input.category?.trim().toUpperCase() || 'SCANNED_CONSENT';
  let patientMrn = input.patientMrn?.trim().toUpperCase() || '';
  let patientName = input.patientName?.trim() || '';
  let vendorName = input.vendorName?.trim() || '';
  let tags = Array.isArray(input.tags)
    ? input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)
    : [];

  if (input.precomputedOcr && (input.precomputedOcr.ocrText.trim() || input.precomputedOcr.summary.trim())) {
    ocrText = input.precomputedOcr.ocrText.trim();
    ocrSummary = input.precomputedOcr.summary.trim();
    ocrStatus = 'COMPLETED';
  } else if (input.runOcr) {
    try {
      const ocr = await extractDocumentOcr({
        base64Data: cleanBase64,
        mimeType: mime,
        fileName: input.fileName,
      });
      ocrText = ocr.ocrText;
      ocrSummary = ocr.summary;
      ocrStatus = 'COMPLETED';
      if (!input.category || input.category === 'AUTO') {
        detectedCategory = ocr.suggestedCategory;
      }
      if (!patientName && ocr.detectedPatientName) patientName = ocr.detectedPatientName;
      if (!patientMrn && ocr.detectedPatientMrn) patientMrn = ocr.detectedPatientMrn.toUpperCase();
      if (!vendorName && ocr.detectedVendorName) vendorName = ocr.detectedVendorName;
      tags = Array.from(new Set([...tags, ...ocr.suggestedTags])).slice(0, 12);
    } catch (err) {
      ocrStatus = 'FAILED';
      ocrError = err instanceof Error ? err.message : 'OCR extraction failed.';
    }
  }

  const safeFileName = input.fileName.replace(/[^\w.\-() ]+/g, '_').slice(0, 160) || 'document.pdf';
  const stored = await putStoredObject({buffer, prefix: 'vault', mimeType: mime});
  let pageCount = 1;
  try {
    const inspected = await inspectPdfBuffer(buffer, mime);
    pageCount = inspected.pageCount;
  } catch {
    pageCount = 1;
  }

  const [inserted] = await db
    .insert(vaultFiles)
    .values({
      uid: makeCode('VLT'),
      title: input.title.trim() || safeFileName,
      fileName: safeFileName,
      mimeType: mime,
      fileSizeBytes: stored.byteSize,
      fileDataBase64: '',
      storageDriver: stored.storageDriver,
      storageKey: stored.storageKey,
      currentVersion: 1,
      pageCount,
      sha256Hash: stored.sha256Hash,
      category: detectedCategory === 'AUTO' ? 'OTHER' : detectedCategory,
      departmentCode: (input.departmentCode || 'ADMIN').trim().toUpperCase(),
      patientMrn,
      patientName,
      vendorName,
      tags,
      ocrText,
      ocrSummary,
      ocrStatus,
      retentionYears,
      retentionUntil: addYears(now, retentionYears),
      uploadedByName: input.actorName,
      uploadedByEmail: input.actorEmail,
    })
    .returning();

  await db.insert(vaultFileVersions).values({
    vaultFileId: inserted.id,
    versionNumber: 1,
    fileName: safeFileName,
    mimeType: mime,
    fileSizeBytes: stored.byteSize,
    pageCount,
    storageDriver: stored.storageDriver,
    storageKey: stored.storageKey,
    fileDataBase64: '',
    sha256Hash: stored.sha256Hash,
    changeNote: 'Initial upload (v1)',
    uploadedByName: input.actorName,
    uploadedByEmail: input.actorEmail,
  });

  if (input.binderId && Number.isFinite(input.binderId)) {
    await db
      .insert(dmsBinderItems)
      .values({
        binderId: input.binderId,
        itemType: 'VAULT_FILE',
        itemId: inserted.id,
        addedByName: input.actorName,
      })
      .onConflictDoNothing();
  }

  await triggerRoutingRulesForEvent({
    triggerEvent: 'VAULT_UPLOAD',
    targetType: 'VAULT_FILE',
    targetId: inserted.id,
    targetLabel: `${inserted.uid} · ${inserted.title}`,
    departmentCode: inserted.departmentCode,
    category: inserted.category,
    tags,
    missingMrn: !inserted.patientMrn,
    actorName: input.actorName,
    actorEmail: input.actorEmail,
  });

  await appendChainedAuditEvent({
    documentId: null,
    action: 'VAULT_FILE_UPLOADED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      vaultFileId: inserted.id,
      uid: inserted.uid,
      fileName: inserted.fileName,
      storageDriver: stored.storageDriver,
      ocrStatus,
      sha256Hash: inserted.sha256Hash,
    },
  });

  return {file: mapVaultRow(inserted), ocrError};
}

async function isViewerAllowedSensitive(
  departmentCode: string,
  ownerEmail: string | null | undefined,
  viewer: {role: string; email: string},
): Promise<boolean> {
  const dept = (departmentCode || '').trim().toUpperCase();
  if (dept !== 'HR' && dept !== 'FIN') return true;
  const [opsRow] = await db
    .select({restrictHrFinance: opsSettings.restrictHrFinance})
    .from(opsSettings)
    .where(eq(opsSettings.slug, 'default'))
    .limit(1);
  if (!(opsRow?.restrictHrFinance ?? true)) return true;
  const isOwner = Boolean(
    ownerEmail && viewer.email && ownerEmail.toLowerCase() === viewer.email.toLowerCase(),
  );
  return canAccessSensitiveDept(viewer.role, dept, isOwner);
}

export async function runOcrOnExistingVaultFile(input: {
  id: number;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<VaultFileRecord> {
  const [existing] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, input.id)).limit(1);
  if (!existing) throw new Error('Vault file not found.');
  if (
    !(await isViewerAllowedSensitive(existing.departmentCode, existing.uploadedByEmail, {
      role: input.actorRole,
      email: input.actorEmail,
    }))
  ) {
    throw new Error('Restricted HR/Finance file.');
  }
  const binaryBuf = await getStoredObjectBuffer({
    storageDriver: existing.storageDriver,
    storageKey: existing.storageKey,
    fallbackBase64: existing.fileDataBase64,
  });
  if (!binaryBuf || binaryBuf.byteLength === 0) throw new Error('Stored file binary is empty.');

  const ocr = await extractDocumentOcr({
    base64Data: binaryBuf.toString('base64'),
    mimeType: existing.mimeType,
    fileName: existing.fileName,
  });

  const existingTags = Array.isArray(existing.tags) ? existing.tags.map(String) : [];
  const mergedTags = Array.from(new Set([...existingTags, ...ocr.suggestedTags])).slice(0, 12);

  const [updated] = await db
    .update(vaultFiles)
    .set({
      ocrText: ocr.ocrText,
      ocrSummary: ocr.summary,
      ocrStatus: 'COMPLETED',
      patientName: existing.patientName || ocr.detectedPatientName,
      patientMrn: existing.patientMrn || ocr.detectedPatientMrn.toUpperCase(),
      vendorName: existing.vendorName || ocr.detectedVendorName,
      tags: mergedTags,
      updatedAt: new Date(),
    })
    .where(eq(vaultFiles.id, input.id))
    .returning();

  await appendChainedAuditEvent({
    documentId: null,
    action: 'VAULT_OCR_EXTRACTED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {vaultFileId: updated.id, uid: updated.uid, chars: ocr.ocrText.length},
  });

  return mapVaultRow(updated);
}

export async function updateVaultFileMeta(input: {
  id: number;
  title?: string;
  category?: string;
  departmentCode?: string;
  patientMrn?: string;
  patientName?: string;
  vendorName?: string;
  tags?: string[];
  retentionYears?: number;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<{file?: VaultFileRecord; lockedBy?: string; forbidden?: boolean}> {
  const [existing] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, input.id)).limit(1);
  if (!existing) throw new Error('Vault file not found.');

  if (
    !(await isViewerAllowedSensitive(existing.departmentCode, existing.uploadedByEmail, {
      role: input.actorRole,
      email: input.actorEmail,
    }))
  ) {
    return {forbidden: true};
  }

  if (
    existing.checkedOutByEmail &&
    existing.checkedOutByEmail.toLowerCase() !== input.actorEmail.toLowerCase()
  ) {
    return {lockedBy: existing.checkedOutByName || existing.checkedOutByEmail};
  }

  const nextRetentionYears =
    input.retentionYears !== undefined
      ? Math.min(Math.max(Number(input.retentionYears) || 7, 1), 30)
      : existing.retentionYears;

  const [updated] = await db
    .update(vaultFiles)
    .set({
      title: input.title?.trim() || existing.title,
      category: input.category?.trim().toUpperCase() || existing.category,
      departmentCode: input.departmentCode?.trim().toUpperCase() || existing.departmentCode,
      patientMrn: input.patientMrn !== undefined ? input.patientMrn.trim().toUpperCase() : existing.patientMrn,
      patientName: input.patientName !== undefined ? input.patientName.trim() : existing.patientName,
      vendorName: input.vendorName !== undefined ? input.vendorName.trim() : existing.vendorName,
      tags: input.tags !== undefined ? input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean) : existing.tags,
      retentionYears: nextRetentionYears,
      retentionUntil: addYears(existing.createdAt, nextRetentionYears),
      updatedAt: new Date(),
    })
    .where(eq(vaultFiles.id, input.id))
    .returning();

  return {file: mapVaultRow(updated)};
}

export async function deleteVaultFile(input: {
  id: number;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<{deleted: boolean; blockedReason?: string; forbiddenReason?: string}> {
  const [existing] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, input.id)).limit(1);
  if (!existing) return {deleted: false};
  if (
    !(await isViewerAllowedSensitive(existing.departmentCode, existing.uploadedByEmail, {
      role: input.actorRole,
      email: input.actorEmail,
    }))
  ) {
    return {deleted: false, forbiddenReason: 'Restricted HR/Finance file.'};
  }
  const roleUpper = input.actorRole.trim().toUpperCase();
  const isUploader = Boolean(
    existing.uploadedByEmail && existing.uploadedByEmail.toLowerCase() === input.actorEmail.toLowerCase(),
  );
  if (!isUploader && roleUpper !== 'ADMIN' && roleUpper !== 'EXECUTIVE') {
    return {
      deleted: false,
      forbiddenReason: 'Only the file uploader, an Executive, or an Administrator can delete vault files.',
    };
  }
  if (existing.legalHold) {
    return {
      deleted: false,
      blockedReason: `File is protected under active Legal Hold (${existing.legalHoldReason || 'Litigation preservation'}). Release Legal Hold first.`,
    };
  }
  await db.delete(vaultFiles).where(eq(vaultFiles.id, input.id));
  await db
    .delete(dmsBinderItems)
    .where(and(eq(dmsBinderItems.itemType, 'VAULT_FILE'), eq(dmsBinderItems.itemId, input.id)));

  await appendChainedAuditEvent({
    documentId: null,
    action: 'VAULT_FILE_DELETED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {vaultFileId: existing.id, uid: existing.uid, fileName: existing.fileName},
  });
  return {deleted: true};
}

// ─── 2. FORMAL CHECK-OUT / CHECK-IN ─────────────────────────────────────────

export async function checkOutRecord(input: {
  itemType: 'DOCUMENT' | 'VAULT_FILE';
  id: number;
  note?: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<{ok: boolean; forbidden?: boolean; error?: string; checkedOutByName?: string; checkedOutAt?: string}> {
  const now = new Date();
  if (input.itemType === 'DOCUMENT') {
    const [doc] = await db
      .select()
      .from(documentInstances)
      .where(eq(documentInstances.id, input.id))
      .limit(1);
    if (!doc) return {ok: false, error: 'Document not found.'};
    if (
      !(await isViewerAllowedSensitive(doc.departmentCode, doc.authorEmail, {
        role: input.actorRole,
        email: input.actorEmail,
      }))
    ) {
      return {ok: false, forbidden: true, error: 'Restricted HR/Finance record.'};
    }
    if (
      doc.checkedOutByEmail &&
      doc.checkedOutByEmail.toLowerCase() !== input.actorEmail.toLowerCase()
    ) {
      return {
        ok: false,
        error: `Already checked out by ${doc.checkedOutByName || doc.checkedOutByEmail}.`,
        checkedOutByName: doc.checkedOutByName,
      };
    }
    await db
      .update(documentInstances)
      .set({
        checkedOutByEmail: input.actorEmail,
        checkedOutByName: input.actorName,
        checkedOutAt: now,
        checkedOutNote: (input.note || '').trim().slice(0, 240),
        updatedAt: now,
      })
      .where(eq(documentInstances.id, input.id));
    await appendChainedAuditEvent({
      documentId: doc.id,
      templateCode: doc.templateCode,
      action: 'DOCUMENT_CHECKED_OUT',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {note: input.note || ''},
    });
    return {ok: true, checkedOutByName: input.actorName, checkedOutAt: now.toISOString()};
  }

  const [vf] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, input.id)).limit(1);
  if (!vf) return {ok: false, error: 'Vault file not found.'};
  if (
    !(await isViewerAllowedSensitive(vf.departmentCode, vf.uploadedByEmail, {
      role: input.actorRole,
      email: input.actorEmail,
    }))
  ) {
    return {ok: false, forbidden: true, error: 'Restricted HR/Finance file.'};
  }
  if (
    vf.checkedOutByEmail &&
    vf.checkedOutByEmail.toLowerCase() !== input.actorEmail.toLowerCase()
  ) {
    return {
      ok: false,
      error: `Already checked out by ${vf.checkedOutByName || vf.checkedOutByEmail}.`,
      checkedOutByName: vf.checkedOutByName,
    };
  }
  await db
    .update(vaultFiles)
    .set({
      checkedOutByEmail: input.actorEmail,
      checkedOutByName: input.actorName,
      checkedOutAt: now,
      checkedOutNote: (input.note || '').trim().slice(0, 240),
      updatedAt: now,
    })
    .where(eq(vaultFiles.id, input.id));
  await appendChainedAuditEvent({
    documentId: null,
    action: 'VAULT_FILE_CHECKED_OUT',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {vaultFileId: vf.id, uid: vf.uid, note: input.note || ''},
  });
  return {ok: true, checkedOutByName: input.actorName, checkedOutAt: now.toISOString()};
}

export async function checkInRecord(input: {
  itemType: 'DOCUMENT' | 'VAULT_FILE';
  id: number;
  force?: boolean;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<{ok: boolean; error?: string}> {
  const now = new Date();
  if (input.itemType === 'DOCUMENT') {
    const [doc] = await db
      .select()
      .from(documentInstances)
      .where(eq(documentInstances.id, input.id))
      .limit(1);
    if (!doc) return {ok: false, error: 'Document not found.'};
    if (
      !(await isViewerAllowedSensitive(doc.departmentCode, doc.authorEmail, {
        role: input.actorRole,
        email: input.actorEmail,
      }))
    ) {
      return {ok: false, error: 'Restricted HR/Finance record.'};
    }
    const isHolder =
      doc.checkedOutByEmail &&
      doc.checkedOutByEmail.toLowerCase() === input.actorEmail.toLowerCase();
    if (doc.checkedOutByEmail && !isHolder) {
      if (!input.force || !canForceCheckIn(input.actorRole)) {
        return {
          ok: false,
          error: `Checked out by ${doc.checkedOutByName || doc.checkedOutByEmail}. Only they or an Admin/Executive can force check-in.`,
        };
      }
    }
    await db
      .update(documentInstances)
      .set({
        checkedOutByEmail: '',
        checkedOutByName: '',
        checkedOutAt: null,
        checkedOutNote: '',
        updatedAt: now,
      })
      .where(eq(documentInstances.id, input.id));
    await appendChainedAuditEvent({
      documentId: doc.id,
      templateCode: doc.templateCode,
      action: isHolder ? 'DOCUMENT_CHECKED_IN' : 'DOCUMENT_FORCE_CHECKED_IN',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {previousHolder: doc.checkedOutByName},
    });
    return {ok: true};
  }

  const [vf] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, input.id)).limit(1);
  if (!vf) return {ok: false, error: 'Vault file not found.'};
  if (
    !(await isViewerAllowedSensitive(vf.departmentCode, vf.uploadedByEmail, {
      role: input.actorRole,
      email: input.actorEmail,
    }))
  ) {
    return {ok: false, error: 'Restricted HR/Finance file.'};
  }
  const isHolder =
    vf.checkedOutByEmail &&
    vf.checkedOutByEmail.toLowerCase() === input.actorEmail.toLowerCase();
  if (vf.checkedOutByEmail && !isHolder) {
    if (!input.force || !canForceCheckIn(input.actorRole)) {
      return {
        ok: false,
        error: `Checked out by ${vf.checkedOutByName || vf.checkedOutByEmail}. Only they or an Admin/Executive can force check-in.`,
      };
    }
  }
  await db
    .update(vaultFiles)
    .set({
      checkedOutByEmail: '',
      checkedOutByName: '',
      checkedOutAt: null,
      checkedOutNote: '',
      updatedAt: now,
    })
    .where(eq(vaultFiles.id, input.id));
  await appendChainedAuditEvent({
    documentId: null,
    action: isHolder ? 'VAULT_FILE_CHECKED_IN' : 'VAULT_FILE_FORCE_CHECKED_IN',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {vaultFileId: vf.id, uid: vf.uid, previousHolder: vf.checkedOutByName},
  });
  return {ok: true};
}

// ─── 3. BINDERS / FOLDER HIERARCHIES ────────────────────────────────────────

export async function getBinderById(id: number) {
  await ensureDmsSeeded();
  const [binder] = await db.select().from(dmsBinders).where(eq(dmsBinders.id, id)).limit(1);
  return binder ?? null;
}

export async function listBinders(viewer?: {role: string; email: string}): Promise<DmsBinder[]> {
  await ensureDmsSeeded();
  const [binders, items, opsRows] = await Promise.all([
    db.select().from(dmsBinders).orderBy(desc(dmsBinders.updatedAt)),
    db.select({binderId: dmsBinderItems.binderId}).from(dmsBinderItems),
    db.select({restrictHrFinance: opsSettings.restrictHrFinance}).from(opsSettings).where(eq(opsSettings.slug, 'default')).limit(1),
  ]);
  const restrictHrFin = opsRows[0]?.restrictHrFinance ?? true;
  const emailLower = (viewer?.email || '').toLowerCase();
  const visibleBinders =
    restrictHrFin && viewer
      ? binders.filter((b) =>
          canAccessSensitiveDept(
            viewer.role,
            b.departmentCode,
            Boolean(b.createdByEmail && b.createdByEmail.toLowerCase() === emailLower),
          ),
        )
      : binders;
  const counts = new Map<number, number>();
  for (const it of items) {
    counts.set(it.binderId, (counts.get(it.binderId) || 0) + 1);
  }
  return visibleBinders.map((b) => ({
    id: b.id,
    code: b.code,
    name: b.name,
    binderType: b.binderType,
    departmentCode: b.departmentCode,
    patientMrn: b.patientMrn,
    description: b.description,
    colorTag: b.colorTag,
    itemCount: counts.get(b.id) || 0,
    createdByName: b.createdByName,
    createdByEmail: b.createdByEmail,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  }));
}

export async function createBinder(input: {
  name: string;
  binderType?: string;
  departmentCode?: string;
  patientMrn?: string;
  description?: string;
  colorTag?: string;
  actorName: string;
  actorEmail: string;
}): Promise<DmsBinder> {
  await ensureDmsSeeded();
  const [row] = await db
    .insert(dmsBinders)
    .values({
      code: makeCode('BND'),
      name: input.name.trim(),
      binderType: (input.binderType || 'DEPARTMENT').trim().toUpperCase(),
      departmentCode: (input.departmentCode || 'ADMIN').trim().toUpperCase(),
      patientMrn: (input.patientMrn || '').trim().toUpperCase(),
      description: (input.description || '').trim(),
      colorTag: (input.colorTag || '#0F2942').trim(),
      createdByName: input.actorName,
      createdByEmail: input.actorEmail,
    })
    .returning();

  return {
    id: row.id,
    code: row.code,
    name: row.name,
    binderType: row.binderType,
    departmentCode: row.departmentCode,
    patientMrn: row.patientMrn,
    description: row.description,
    colorTag: row.colorTag,
    itemCount: 0,
    createdByName: row.createdByName,
    createdByEmail: row.createdByEmail,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function deleteBinder(id: number): Promise<boolean> {
  const [deleted] = await db.delete(dmsBinders).where(eq(dmsBinders.id, id)).returning();
  return Boolean(deleted);
}

export async function listBinderItems(
  binderId: number,
  viewer?: {role: string; email: string},
): Promise<DmsBinderItem[]> {
  const links = await db
    .select()
    .from(dmsBinderItems)
    .where(eq(dmsBinderItems.binderId, binderId))
    .orderBy(desc(dmsBinderItems.addedAt));

  if (links.length === 0) return [];

  const docIds = links.filter((l) => l.itemType === 'DOCUMENT').map((l) => l.itemId);
  const fileIds = links.filter((l) => l.itemType === 'VAULT_FILE').map((l) => l.itemId);
  const policyIds = links.filter((l) => l.itemType === 'POLICY').map((l) => l.itemId);

  const [docs, files, pols, opsRows] = await Promise.all([
    docIds.length
      ? db.select().from(documentInstances).where(inArray(documentInstances.id, docIds))
      : Promise.resolve([]),
    fileIds.length
      ? db.select().from(vaultFiles).where(inArray(vaultFiles.id, fileIds))
      : Promise.resolve([]),
    policyIds.length
      ? db.select().from(policyDocuments).where(inArray(policyDocuments.id, policyIds))
      : Promise.resolve([]),
    db.select({restrictHrFinance: opsSettings.restrictHrFinance}).from(opsSettings).where(eq(opsSettings.slug, 'default')).limit(1),
  ]);

  const restrictHrFin = opsRows[0]?.restrictHrFinance ?? true;
  const emailLower = (viewer?.email || '').toLowerCase();

  const docMap = new Map(docs.map((d) => [d.id, d]));
  const fileMap = new Map(files.map((f) => [f.id, f]));
  const polMap = new Map(pols.map((p) => [p.id, p]));

  const resolved: DmsBinderItem[] = [];
  for (const link of links) {
    if (link.itemType === 'DOCUMENT') {
      const d = docMap.get(link.itemId);
      if (!d) continue;
      if (
        restrictHrFin &&
        viewer &&
        !canAccessSensitiveDept(
          viewer.role,
          d.departmentCode,
          Boolean(d.authorEmail && d.authorEmail.toLowerCase() === emailLower),
        )
      ) {
        continue;
      }
      resolved.push({
        id: link.id,
        binderId: link.binderId,
        itemType: 'DOCUMENT',
        itemId: d.id,
        title: d.title,
        codeOrUid: d.uid,
        departmentCode: d.departmentCode,
        status: d.status,
        addedByName: link.addedByName,
        addedAt: link.addedAt.toISOString(),
      });
    } else if (link.itemType === 'VAULT_FILE') {
      const f = fileMap.get(link.itemId);
      if (!f) continue;
      if (
        restrictHrFin &&
        viewer &&
        !canAccessSensitiveDept(
          viewer.role,
          f.departmentCode,
          Boolean(f.uploadedByEmail && f.uploadedByEmail.toLowerCase() === emailLower),
        )
      ) {
        continue;
      }
      resolved.push({
        id: link.id,
        binderId: link.binderId,
        itemType: 'VAULT_FILE',
        itemId: f.id,
        title: f.title,
        codeOrUid: f.uid,
        departmentCode: f.departmentCode,
        status: f.legalHold ? 'LEGAL_HOLD' : f.archivedAt ? 'ARCHIVED' : f.ocrStatus,
        addedByName: link.addedByName,
        addedAt: link.addedAt.toISOString(),
      });
    } else if (link.itemType === 'POLICY') {
      const p = polMap.get(link.itemId);
      if (!p) continue;
      resolved.push({
        id: link.id,
        binderId: link.binderId,
        itemType: 'POLICY',
        itemId: p.id,
        title: p.title,
        codeOrUid: `${p.policyCode} v${p.version}`,
        departmentCode: p.departmentCode,
        status: p.status,
        addedByName: link.addedByName,
        addedAt: link.addedAt.toISOString(),
      });
    }
  }
  return resolved;
}

export async function addBinderItem(input: {
  binderId: number;
  itemType: 'DOCUMENT' | 'VAULT_FILE' | 'POLICY';
  itemId: number;
  actorName: string;
  viewer?: {role: string; email: string};
}) {
  if (input.viewer && input.itemType === 'DOCUMENT') {
    const [d] = await db
      .select({departmentCode: documentInstances.departmentCode, authorEmail: documentInstances.authorEmail})
      .from(documentInstances)
      .where(eq(documentInstances.id, input.itemId))
      .limit(1);
    if (!d) throw new Error('Referenced document not found.');
    if (!(await isViewerAllowedSensitive(d.departmentCode, d.authorEmail, input.viewer))) {
      throw new Error('Restricted HR/Finance record.');
    }
  } else if (input.viewer && input.itemType === 'VAULT_FILE') {
    const [f] = await db
      .select({departmentCode: vaultFiles.departmentCode, uploadedByEmail: vaultFiles.uploadedByEmail})
      .from(vaultFiles)
      .where(eq(vaultFiles.id, input.itemId))
      .limit(1);
    if (!f) throw new Error('Referenced vault file not found.');
    if (!(await isViewerAllowedSensitive(f.departmentCode, f.uploadedByEmail, input.viewer))) {
      throw new Error('Restricted HR/Finance file.');
    }
  }

  await db
    .insert(dmsBinderItems)
    .values({
      binderId: input.binderId,
      itemType: input.itemType,
      itemId: input.itemId,
      addedByName: input.actorName,
    })
    .onConflictDoNothing();
  await db
    .update(dmsBinders)
    .set({updatedAt: new Date()})
    .where(eq(dmsBinders.id, input.binderId));
  return listBinderItems(input.binderId, input.viewer);
}

export async function removeBinderItem(
  binderId: number,
  linkId: number,
  viewer?: {role: string; email: string},
) {
  await db
    .delete(dmsBinderItems)
    .where(and(eq(dmsBinderItems.binderId, binderId), eq(dmsBinderItems.id, linkId)));
  return listBinderItems(binderId, viewer);
}

// ─── 4. POLICIES, SOPS & READ-AND-ACKNOWLEDGE ───────────────────────────────

export async function listPolicies(viewerEmail: string): Promise<PolicyDocument[]> {
  await ensureDmsSeeded();
  const [pols, acks, staffRows] = await Promise.all([
    db.select().from(policyDocuments).orderBy(desc(policyDocuments.updatedAt)),
    db.select().from(policyAcknowledgements).orderBy(desc(policyAcknowledgements.acknowledgedAt)),
    db.select({id: users.id, email: users.email, role: users.role}).from(users),
  ]);

  const totalStaff = Math.max(staffRows.length, 1);
  const viewerEmailLower = viewerEmail.toLowerCase();

  return pols.map((p) => {
    const versionAcks = acks.filter(
      (a) => a.policyId === p.id && a.policyVersion === p.version,
    );
    const mine = versionAcks.find((a) => a.userEmail.toLowerCase() === viewerEmailLower);
    const mappedAcks: PolicyAcknowledgement[] = versionAcks.map((a) => ({
      id: a.id,
      policyId: a.policyId,
      policyVersion: a.policyVersion,
      userEmail: a.userEmail,
      userName: a.userName,
      userRole: a.userRole,
      attestationNote: a.attestationNote,
      signatureHash: a.signatureHash,
      acknowledgedAt: a.acknowledgedAt.toISOString(),
    }));

    return {
      id: p.id,
      policyCode: p.policyCode,
      title: p.title,
      category: p.category,
      departmentCode: p.departmentCode,
      version: p.version,
      summary: p.summary,
      bodyMarkdown: p.bodyMarkdown,
      effectiveDate: p.effectiveDate,
      nextReviewDate: p.nextReviewDate,
      targetRoles: Array.isArray(p.targetRoles) ? p.targetRoles.map(String) : ['ALL'],
      mandatoryAck: p.mandatoryAck,
      status: p.status,
      authorName: p.authorName,
      authorEmail: p.authorEmail,
      publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
      acknowledgedByMe: Boolean(mine),
      myAckAt: mine ? mine.acknowledgedAt.toISOString() : null,
      myAckHash: mine ? mine.signatureHash : null,
      ackCount: versionAcks.length,
      totalStaffCount: totalStaff,
      acknowledgements: mappedAcks,
    };
  });
}

export async function createPolicy(input: {
  policyCode?: string;
  title: string;
  category?: string;
  departmentCode?: string;
  version?: string;
  summary?: string;
  bodyMarkdown: string;
  effectiveDate?: string;
  nextReviewDate?: string;
  targetRoles?: string[];
  mandatoryAck?: boolean;
  status?: 'DRAFT' | 'PUBLISHED';
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<PolicyDocument> {
  if (!canManagePolicies(input.actorRole)) {
    throw new Error('Only Administrators, Executives, HR Managers, or Attending Physicians can publish SOPs and Policies.');
  }
  await ensureDmsSeeded();
  const status = input.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
  const now = new Date();
  const [inserted] = await db
    .insert(policyDocuments)
    .values({
      policyCode: (input.policyCode || makeCode('SOP')).trim().toUpperCase(),
      title: input.title.trim(),
      category: (input.category || 'CLINICAL_SOP').trim().toUpperCase(),
      departmentCode: (input.departmentCode || 'ADMIN').trim().toUpperCase(),
      version: (input.version || '1.0').trim(),
      summary: (input.summary || '').trim(),
      bodyMarkdown: input.bodyMarkdown.trim(),
      effectiveDate: input.effectiveDate?.trim() || addDaysIso(0),
      nextReviewDate: input.nextReviewDate?.trim() || addDaysIso(365),
      targetRoles:
        Array.isArray(input.targetRoles) && input.targetRoles.length > 0
          ? input.targetRoles
          : ['ALL'],
      mandatoryAck: input.mandatoryAck ?? true,
      status,
      authorName: input.actorName,
      authorEmail: input.actorEmail,
      publishedAt: status === 'PUBLISHED' ? now : null,
    })
    .returning();

  await appendChainedAuditEvent({
    documentId: null,
    action: 'POLICY_PUBLISHED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {policyId: inserted.id, policyCode: inserted.policyCode, version: inserted.version},
  });

  const all = await listPolicies(input.actorEmail);
  return all.find((p) => p.id === inserted.id)!;
}

export async function acknowledgePolicy(input: {
  policyId: number;
  attestationNote?: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<PolicyDocument> {
  const [pol] = await db
    .select()
    .from(policyDocuments)
    .where(eq(policyDocuments.id, input.policyId))
    .limit(1);
  if (!pol) throw new Error('Policy not found.');

  const nowIso = new Date().toISOString();
  const signatureHash = crypto
    .createHash('sha256')
    .update(
      `${pol.policyCode}|v${pol.version}|${input.actorEmail.toLowerCase()}|${nowIso}|${input.attestationNote || ''}`,
    )
    .digest('hex');

  await db
    .insert(policyAcknowledgements)
    .values({
      policyId: pol.id,
      policyVersion: pol.version,
      userEmail: input.actorEmail.toLowerCase(),
      userName: input.actorName,
      userRole: input.actorRole,
      attestationNote: (input.attestationNote || 'I have read, understood, and agree to comply with this policy.').trim(),
      signatureHash,
    })
    .onConflictDoNothing();

  await appendChainedAuditEvent({
    documentId: null,
    action: 'POLICY_ACKNOWLEDGED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      policyId: pol.id,
      policyCode: pol.policyCode,
      version: pol.version,
      signatureHash,
    },
  });

  const all = await listPolicies(input.actorEmail);
  return all.find((p) => p.id === pol.id)!;
}

export async function getPolicyAlertsForUser(user: {email: string; role: string}) {
  await ensureDmsSeeded();
  const policies = await listPolicies(user.email);
  const roleUpper = user.role.toUpperCase();
  const todayMs = new Date().setHours(0, 0, 0, 0);
  const alerts: Array<{
    id: string;
    kind: 'POLICY_ACK_NEEDED' | 'POLICY_REVIEW_DUE';
    title: string;
    subtitle: string;
    departmentCode: string | null;
    actionRequired: boolean;
    createdAt: string;
  }> = [];

  for (const p of policies) {
    if (p.status !== 'PUBLISHED') continue;
    const targeted =
      p.targetRoles.includes('ALL') || p.targetRoles.map((r) => r.toUpperCase()).includes(roleUpper);
    if (p.mandatoryAck && targeted && !p.acknowledgedByMe) {
      alerts.push({
        id: `policy-ack:${p.id}:${p.version}`,
        kind: 'POLICY_ACK_NEEDED',
        title: `Read & Attest Required: ${p.title}`,
        subtitle: `${p.policyCode} v${p.version} · Mandatory compliance attestation`,
        departmentCode: p.departmentCode,
        actionRequired: true,
        createdAt: p.publishedAt || p.updatedAt,
      });
    }
    if (p.nextReviewDate) {
      const reviewMs = new Date(`${p.nextReviewDate}T00:00:00`).getTime();
      if (!Number.isNaN(reviewMs)) {
        const daysLeft = Math.ceil((reviewMs - todayMs) / (1000 * 60 * 60 * 24));
        if (daysLeft <= 30 && canManagePolicies(user.role)) {
          alerts.push({
            id: `policy-review:${p.id}:${p.nextReviewDate}`,
            kind: 'POLICY_REVIEW_DUE',
            title:
              daysLeft < 0
                ? `SOP Review Overdue: ${p.title}`
                : `SOP Annual Review Due in ${daysLeft}d: ${p.title}`,
            subtitle: `${p.policyCode} v${p.version} · Review date ${p.nextReviewDate}`,
            departmentCode: p.departmentCode,
            actionRequired: daysLeft <= 14,
            createdAt: p.updatedAt,
          });
        }
      }
    }
  }
  return alerts;
}

// ─── 5. RETENTION ENFORCEMENT, LEGAL HOLDS & ARCHIVAL ───────────────────────

export async function listRetentionLedger(viewer: {
  role: string;
  email: string;
}): Promise<RetentionLedgerItem[]> {
  await ensureDmsSeeded();
  const [docs, templates, files, opsRows] = await Promise.all([
    db.select().from(documentInstances).orderBy(desc(documentInstances.updatedAt)).limit(250),
    db
      .select({id: documentTemplates.id, retentionYears: documentTemplates.retentionYears})
      .from(documentTemplates),
    db.select().from(vaultFiles).orderBy(desc(vaultFiles.updatedAt)).limit(250),
    db.select().from(opsSettings).where(eq(opsSettings.slug, 'default')).limit(1),
  ]);

  const restrictHrFin = opsRows[0]?.restrictHrFinance ?? true;
  const emailLower = viewer.email.toLowerCase();
  const tplRetention = new Map(templates.map((t) => [t.id, t.retentionYears]));
  const nowMs = Date.now();
  const ledger: RetentionLedgerItem[] = [];

  for (const d of docs) {
    if (
      restrictHrFin &&
      !canAccessSensitiveDept(
        viewer.role,
        d.departmentCode,
        Boolean(d.authorEmail && d.authorEmail.toLowerCase() === emailLower),
      )
    ) {
      continue;
    }
    const years = tplRetention.get(d.templateId) || 7;
    const until = d.retentionUntil ?? addYears(d.createdAt, years);
    const daysRemaining = Math.ceil((until.getTime() - nowMs) / (1000 * 60 * 60 * 24));
    const retentionState: RetentionLedgerItem['retentionState'] = d.legalHold
      ? 'LEGAL_HOLD'
      : d.archivedAt
        ? 'ARCHIVED'
        : daysRemaining <= 0
          ? 'EXPIRED'
          : daysRemaining <= 180
            ? 'DUE_SOON'
            : 'ACTIVE';

    ledger.push({
      itemType: 'DOCUMENT',
      id: d.id,
      uid: d.uid,
      title: d.title,
      departmentCode: d.departmentCode,
      patientName: d.patientName,
      patientMrn: d.patientMrn,
      status: d.status,
      retentionYears: years,
      retentionUntil: until.toISOString(),
      daysRemaining,
      retentionState,
      legalHold: d.legalHold,
      legalHoldReason: d.legalHoldReason,
      legalHoldByName: d.legalHoldByName,
      legalHoldAt: d.legalHoldAt ? d.legalHoldAt.toISOString() : null,
      archivedAt: d.archivedAt ? d.archivedAt.toISOString() : null,
      createdAt: d.createdAt.toISOString(),
    });
  }

  for (const f of files) {
    if (
      restrictHrFin &&
      !canAccessSensitiveDept(
        viewer.role,
        f.departmentCode,
        Boolean(f.uploadedByEmail && f.uploadedByEmail.toLowerCase() === emailLower),
      )
    ) {
      continue;
    }
    const until = f.retentionUntil ?? addYears(f.createdAt, f.retentionYears || 7);
    const daysRemaining = Math.ceil((until.getTime() - nowMs) / (1000 * 60 * 60 * 24));
    const retentionState: RetentionLedgerItem['retentionState'] = f.legalHold
      ? 'LEGAL_HOLD'
      : f.archivedAt
        ? 'ARCHIVED'
        : daysRemaining <= 0
          ? 'EXPIRED'
          : daysRemaining <= 180
            ? 'DUE_SOON'
            : 'ACTIVE';

    ledger.push({
      itemType: 'VAULT_FILE',
      id: f.id,
      uid: f.uid,
      title: f.title,
      departmentCode: f.departmentCode,
      patientName: f.patientName,
      patientMrn: f.patientMrn,
      status: f.category,
      retentionYears: f.retentionYears || 7,
      retentionUntil: until.toISOString(),
      daysRemaining,
      retentionState,
      legalHold: f.legalHold,
      legalHoldReason: f.legalHoldReason,
      legalHoldByName: f.legalHoldByName,
      legalHoldAt: f.legalHoldAt ? f.legalHoldAt.toISOString() : null,
      archivedAt: f.archivedAt ? f.archivedAt.toISOString() : null,
      createdAt: f.createdAt.toISOString(),
    });
  }

  return ledger.sort((a, b) => {
    if (a.legalHold !== b.legalHold) return a.legalHold ? -1 : 1;
    return a.daysRemaining - b.daysRemaining;
  });
}

export async function setLegalHold(input: {
  itemType: 'DOCUMENT' | 'VAULT_FILE';
  id: number;
  hold: boolean;
  reason: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}) {
  if (!canManageLegalHold(input.actorRole)) {
    throw new Error('Only Hospital Administrators or Executives can place or release Legal Holds.');
  }
  const now = new Date();
  const cleanReason = input.reason.trim();
  if (input.hold && cleanReason.length < 4) {
    throw new Error('A documented legal / compliance reason is required to place a Legal Hold.');
  }

  if (input.itemType === 'DOCUMENT') {
    const [updated] = await db
      .update(documentInstances)
      .set({
        legalHold: input.hold,
        legalHoldReason: input.hold ? cleanReason : '',
        legalHoldByName: input.hold ? input.actorName : '',
        legalHoldAt: input.hold ? now : null,
        updatedAt: now,
      })
      .where(eq(documentInstances.id, input.id))
      .returning();
    if (!updated) throw new Error('Document not found.');
    await appendChainedAuditEvent({
      documentId: updated.id,
      templateCode: updated.templateCode,
      action: input.hold ? 'LEGAL_HOLD_PLACED' : 'LEGAL_HOLD_RELEASED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {reason: cleanReason},
    });
    return updated;
  }

  const [updated] = await db
    .update(vaultFiles)
    .set({
      legalHold: input.hold,
      legalHoldReason: input.hold ? cleanReason : '',
      legalHoldByName: input.hold ? input.actorName : '',
      legalHoldAt: input.hold ? now : null,
      updatedAt: now,
    })
    .where(eq(vaultFiles.id, input.id))
    .returning();
  if (!updated) throw new Error('Vault file not found.');
  await appendChainedAuditEvent({
    documentId: null,
    action: input.hold ? 'LEGAL_HOLD_PLACED' : 'LEGAL_HOLD_RELEASED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {vaultFileId: updated.id, uid: updated.uid, reason: cleanReason},
  });
  return mapVaultRow(updated);
}

export async function archiveRecord(input: {
  itemType: 'DOCUMENT' | 'VAULT_FILE';
  id: number;
  unarchive?: boolean;
  reason?: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}) {
  if (!canManageLegalHold(input.actorRole)) {
    throw new Error('Only Hospital Administrators or Executives can archive or restore records.');
  }
  const now = new Date();
  if (input.itemType === 'DOCUMENT') {
    const [doc] = await db
      .select()
      .from(documentInstances)
      .where(eq(documentInstances.id, input.id))
      .limit(1);
    if (!doc) throw new Error('Document not found.');
    if (!input.unarchive && doc.legalHold) {
      throw new Error('Record is under active Legal Hold and cannot be archived or disposed.');
    }
    const [updated] = await db
      .update(documentInstances)
      .set({archivedAt: input.unarchive ? null : now, updatedAt: now})
      .where(eq(documentInstances.id, input.id))
      .returning();
    await appendChainedAuditEvent({
      documentId: doc.id,
      templateCode: doc.templateCode,
      action: input.unarchive ? 'RECORD_RESTORED' : 'RECORD_ARCHIVED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {reason: input.reason || ''},
    });
    return updated;
  }

  const [vf] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, input.id)).limit(1);
  if (!vf) throw new Error('Vault file not found.');
  if (!input.unarchive && vf.legalHold) {
    throw new Error('Vault file is under active Legal Hold and cannot be archived or disposed.');
  }
  const [updated] = await db
    .update(vaultFiles)
    .set({archivedAt: input.unarchive ? null : now, updatedAt: now})
    .where(eq(vaultFiles.id, input.id))
    .returning();
  await appendChainedAuditEvent({
    documentId: null,
    action: input.unarchive ? 'RECORD_RESTORED' : 'RECORD_ARCHIVED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {vaultFileId: vf.id, uid: vf.uid, reason: input.reason || ''},
  });
  return mapVaultRow(updated);
}

// ─── 6. DEEP FULL-TEXT SEARCH & ROI PHI REDACTION ───────────────────────────

function extractSnippet(text: string, query: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const idx = clean.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return clean.slice(0, 160);
  const start = Math.max(0, idx - 55);
  const end = Math.min(clean.length, idx + query.length + 95);
  return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`;
}

export async function deepDmsSearch(
  query: string,
  viewer: {role: string; email: string},
): Promise<DmsSearchHit[]> {
  await ensureDmsSeeded();
  const q = query.trim();
  if (q.length < 2) return [];

  // Primary engine: PostgreSQL Ranked Full-Text Search (tsvector + websearch_to_tsquery + ts_headline)
  try {
    const rankedHits = await rankedFullTextDmsSearch(q, viewer);
    if (rankedHits.length > 0) {
      return rankedHits;
    }
  } catch {
    // Fallback below if query syntax has unusual symbols
  }

  const qLower = q.toLowerCase();

  const [docs, files, pols, opsRows] = await Promise.all([
    db.select().from(documentInstances).orderBy(desc(documentInstances.updatedAt)).limit(300),
    db.select().from(vaultFiles).orderBy(desc(vaultFiles.updatedAt)).limit(300),
    db.select().from(policyDocuments).orderBy(desc(policyDocuments.updatedAt)).limit(150),
    db.select().from(opsSettings).where(eq(opsSettings.slug, 'default')).limit(1),
  ]);

  const restrictHrFin = opsRows[0]?.restrictHrFinance ?? true;
  const emailLower = viewer.email.toLowerCase();
  const hits: DmsSearchHit[] = [];

  for (const d of docs) {
    if (
      restrictHrFin &&
      !canAccessSensitiveDept(
        viewer.role,
        d.departmentCode,
        Boolean(d.authorEmail && d.authorEmail.toLowerCase() === emailLower),
      )
    ) {
      continue;
    }
    const headerBlob = `${d.uid} ${d.title} ${d.templateCode} ${d.patientName} ${d.patientMrn} ${d.encounterNumber} ${(Array.isArray(d.tags) ? d.tags : []).join(' ')}`;
    const formText = JSON.stringify(d.formData ?? {});
    if (headerBlob.toLowerCase().includes(qLower)) {
      hits.push({
        sourceType: 'DOCUMENT',
        id: d.id,
        uidOrCode: d.uid,
        title: d.title,
        departmentCode: d.departmentCode,
        status: d.status,
        patientName: d.patientName,
        patientMrn: d.patientMrn,
        tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
        snippet: extractSnippet(headerBlob, q),
        matchedIn: 'Document Header / Metadata',
        updatedAt: d.updatedAt.toISOString(),
      });
    } else if (formText.toLowerCase().includes(qLower)) {
      hits.push({
        sourceType: 'DOCUMENT',
        id: d.id,
        uidOrCode: d.uid,
        title: d.title,
        departmentCode: d.departmentCode,
        status: d.status,
        patientName: d.patientName,
        patientMrn: d.patientMrn,
        tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
        snippet: extractSnippet(formText.replace(/["{}[\]]/g, ' '), q),
        matchedIn: 'Inside Form Field Content',
        updatedAt: d.updatedAt.toISOString(),
      });
    }
  }

  for (const f of files) {
    if (
      restrictHrFin &&
      !canAccessSensitiveDept(
        viewer.role,
        f.departmentCode,
        Boolean(f.uploadedByEmail && f.uploadedByEmail.toLowerCase() === emailLower),
      )
    ) {
      continue;
    }
    const metaBlob = `${f.uid} ${f.title} ${f.fileName} ${f.patientName} ${f.patientMrn} ${f.vendorName} ${(Array.isArray(f.tags) ? f.tags : []).join(' ')}`;
    if (metaBlob.toLowerCase().includes(qLower)) {
      hits.push({
        sourceType: 'VAULT_FILE',
        id: f.id,
        uidOrCode: f.uid,
        title: f.title,
        departmentCode: f.departmentCode,
        status: f.category,
        patientName: f.patientName,
        patientMrn: f.patientMrn,
        tags: Array.isArray(f.tags) ? f.tags.map(String) : [],
        snippet: extractSnippet(metaBlob, q),
        matchedIn: 'Vault File Metadata / Tags',
        updatedAt: f.updatedAt.toISOString(),
      });
    } else if (
      f.ocrText.toLowerCase().includes(qLower) ||
      f.ocrSummary.toLowerCase().includes(qLower)
    ) {
      hits.push({
        sourceType: 'VAULT_FILE',
        id: f.id,
        uidOrCode: f.uid,
        title: f.title,
        departmentCode: f.departmentCode,
        status: f.category,
        patientName: f.patientName,
        patientMrn: f.patientMrn,
        tags: Array.isArray(f.tags) ? f.tags.map(String) : [],
        snippet: extractSnippet(f.ocrText || f.ocrSummary, q),
        matchedIn: 'OCR Extracted Scan Text',
        updatedAt: f.updatedAt.toISOString(),
      });
    }
  }

  for (const p of pols) {
    const combined = `${p.policyCode} ${p.title} ${p.summary} ${p.bodyMarkdown}`;
    if (combined.toLowerCase().includes(qLower)) {
      hits.push({
        sourceType: 'POLICY',
        id: p.id,
        uidOrCode: `${p.policyCode} v${p.version}`,
        title: p.title,
        departmentCode: p.departmentCode,
        status: p.status,
        snippet: extractSnippet(p.bodyMarkdown || p.summary, q),
        matchedIn: 'Hospital Policy / SOP',
        updatedAt: p.updatedAt.toISOString(),
      });
    }
  }

  return hits.slice(0, 60);
}

function escapeRegex(val: string): string {
  return val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applyTextRedactions(
  text: string,
  tokens: Array<{value: string; label: string}>,
): {redacted: string; count: number} {
  let out = text;
  let count = 0;
  for (const tk of tokens) {
    const clean = tk.value.trim();
    if (clean.length < 2) continue;
    const re = new RegExp(escapeRegex(clean), 'gi');
    out = out.replace(re, () => {
      count += 1;
      return `[REDACTED:${tk.label}]`;
    });
  }
  return {redacted: out, count};
}

export async function generateRoiRedaction(input: {
  sourceType: 'DOCUMENT' | 'VAULT_FILE';
  sourceId: number;
  recipientName: string;
  recipientOrg?: string;
  purpose: string;
  redactedFields: string[];
  customKeywords?: string[];
  commitRelease: boolean;
  actorName: string;
  actorEmail: string;
  actorRole: string;
}): Promise<{
  release?: RoiReleaseRecord;
  sourceUid: string;
  sourceTitle: string;
  departmentCode: string;
  redactionCount: number;
  redactedText: string;
  redactedPayload: Record<string, unknown>;
  contentHash: string;
}> {
  if (!canManageRoiRelease(input.actorRole)) {
    throw new Error('Your role is not authorized to preview or issue Release of Information (ROI) packets.');
  }

  const fieldsSet = new Set(input.redactedFields.map((f) => f.trim().toLowerCase()));
  const customKeywords = (input.customKeywords || []).map((k) => k.trim()).filter((k) => k.length >= 2);
  let redactionCount = 0;

  let sourceUid = '';
  let sourceTitle = '';
  let departmentCode = 'ADMIN';
  let redactedPayload: Record<string, unknown> = {};
  let redactedText = '';

  const tokensToScrub: Array<{value: string; label: string}> = customKeywords.map((kw) => ({
    value: kw,
    label: 'CUSTOM',
  }));

  if (input.sourceType === 'DOCUMENT') {
    const [doc] = await db
      .select()
      .from(documentInstances)
      .where(eq(documentInstances.id, input.sourceId))
      .limit(1);
    if (!doc) throw new Error('Source document not found.');
    if (
      !(await isViewerAllowedSensitive(doc.departmentCode, doc.authorEmail, {
        role: input.actorRole,
        email: input.actorEmail,
      }))
    ) {
      throw new Error('Your role is not authorized to access restricted HR/Finance records for ROI.');
    }
    sourceUid = doc.uid;
    sourceTitle = doc.title;
    departmentCode = doc.departmentCode;

    if (fieldsSet.has('patient_name') && doc.patientName) {
      tokensToScrub.push({value: doc.patientName, label: 'PATIENT_NAME'});
    }
    if (fieldsSet.has('patient_mrn') && doc.patientMrn) {
      tokensToScrub.push({value: doc.patientMrn, label: 'MRN'});
    }
    if (fieldsSet.has('patient_dob') && doc.patientDob) {
      tokensToScrub.push({value: doc.patientDob, label: 'DOB'});
    }

    const rawForm = (doc.formData || {}) as Record<string, unknown>;
    const sanitizedForm: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawForm)) {
      if (k.startsWith('__')) continue;
      const kLower = k.toLowerCase();
      if (
        (fieldsSet.has('signatures') && (kLower.includes('sig') || String(v).startsWith('data:image/'))) ||
        (fieldsSet.has('phone') && (kLower.includes('phone') || kLower.includes('tel') || kLower.includes('mobile'))) ||
        (fieldsSet.has('address') && (kLower.includes('address') || kLower.includes('residence'))) ||
        (fieldsSet.has('patient_name') && kLower.includes('patient') && kLower.includes('name')) ||
        (fieldsSet.has('patient_mrn') && kLower.includes('mrn')) ||
        (fieldsSet.has('patient_dob') && (kLower.includes('dob') || kLower.includes('birth'))) ||
        (fieldsSet.has('id_number') && (kLower.includes('ssn') || kLower.includes('national') || kLower.includes('insurance')))
      ) {
        sanitizedForm[k] = '[REDACTED:PHI]';
        redactionCount += 1;
      } else if (typeof v === 'string') {
        const res = applyTextRedactions(v, tokensToScrub);
        // Also scrub phone / email patterns if requested
        let txt = res.redacted;
        redactionCount += res.count;
        if (fieldsSet.has('phone')) {
          txt = txt.replace(/\+?\d[\d\s\-()]{7,}\d/g, () => {
            redactionCount += 1;
            return '[REDACTED:PHONE]';
          });
        }
        if (fieldsSet.has('email')) {
          txt = txt.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, () => {
            redactionCount += 1;
            return '[REDACTED:EMAIL]';
          });
        }
        sanitizedForm[k] = txt;
      } else {
        sanitizedForm[k] = v;
      }
    }

    const maskedHeader = {
      uid: doc.uid,
      title: doc.title,
      templateCode: doc.templateCode,
      departmentCode: doc.departmentCode,
      status: doc.status,
      patientName: fieldsSet.has('patient_name') ? '[REDACTED:PATIENT_NAME]' : doc.patientName,
      patientMrn: fieldsSet.has('patient_mrn') ? '[REDACTED:MRN]' : doc.patientMrn,
      patientDob: fieldsSet.has('patient_dob') ? '[REDACTED:DOB]' : doc.patientDob,
      encounterNumber: fieldsSet.has('patient_mrn') ? '[REDACTED:ENCOUNTER]' : doc.encounterNumber,
      authorName: doc.authorName,
      createdAt: doc.createdAt.toISOString(),
    };
    if (fieldsSet.has('patient_name') && doc.patientName) redactionCount += 1;
    if (fieldsSet.has('patient_mrn') && doc.patientMrn) redactionCount += 1;
    if (fieldsSet.has('patient_dob') && doc.patientDob) redactionCount += 1;

    redactedPayload = {header: maskedHeader, formData: sanitizedForm};
    const lines = [
      `DOCUMENT: ${maskedHeader.title} (${maskedHeader.uid})`,
      `DEPARTMENT: ${maskedHeader.departmentCode} | STATUS: ${maskedHeader.status}`,
      `PATIENT: ${maskedHeader.patientName || 'N/A'} | MRN: ${maskedHeader.patientMrn || 'N/A'} | DOB: ${maskedHeader.patientDob || 'N/A'}`,
      '--- FORM CONTENT ---',
      ...Object.entries(sanitizedForm).map(
        ([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`,
      ),
    ];
    redactedText = lines.join('\n');
  } else {
    const [vf] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, input.sourceId)).limit(1);
    if (!vf) throw new Error('Source vault file not found.');
    if (
      !(await isViewerAllowedSensitive(vf.departmentCode, vf.uploadedByEmail, {
        role: input.actorRole,
        email: input.actorEmail,
      }))
    ) {
      throw new Error('Your role is not authorized to access restricted HR/Finance files for ROI.');
    }
    sourceUid = vf.uid;
    sourceTitle = vf.title;
    departmentCode = vf.departmentCode;

    if (fieldsSet.has('patient_name') && vf.patientName) {
      tokensToScrub.push({value: vf.patientName, label: 'PATIENT_NAME'});
    }
    if (fieldsSet.has('patient_mrn') && vf.patientMrn) {
      tokensToScrub.push({value: vf.patientMrn, label: 'MRN'});
    }
    const baseText = vf.ocrText || vf.ocrSummary || '[No OCR text available — run Gemini OCR on this file first]';
    const res = applyTextRedactions(baseText, tokensToScrub);
    let txt = res.redacted;
    redactionCount += res.count;
    if (fieldsSet.has('patient_dob')) {
      txt = txt.replace(/\b(19|20)\d{2}[-/]\d{2}[-/]\d{2}\b/g, () => {
        redactionCount += 1;
        return '[REDACTED:DOB]';
      });
    }
    if (fieldsSet.has('phone')) {
      txt = txt.replace(/\+?\d[\d\s\-()]{7,}\d/g, () => {
        redactionCount += 1;
        return '[REDACTED:PHONE]';
      });
    }
    if (fieldsSet.has('email')) {
      txt = txt.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, () => {
        redactionCount += 1;
        return '[REDACTED:EMAIL]';
      });
    }
    if (fieldsSet.has('signatures')) {
      txt = txt.replace(/Signature:.*$/gim, () => {
        redactionCount += 1;
        return 'Signature: [REDACTED:SIGNATURE]';
      });
    }

    const header = {
      uid: vf.uid,
      title: vf.title,
      fileName: vf.fileName,
      category: vf.category,
      departmentCode: vf.departmentCode,
      patientName: fieldsSet.has('patient_name') ? '[REDACTED:PATIENT_NAME]' : vf.patientName,
      patientMrn: fieldsSet.has('patient_mrn') ? '[REDACTED:MRN]' : vf.patientMrn,
    };
    redactedPayload = {header, ocrText: txt};
    redactedText = [
      `VAULT FILE: ${header.title} (${header.uid})`,
      `PATIENT: ${header.patientName || 'N/A'} | MRN: ${header.patientMrn || 'N/A'}`,
      '--- REDACTED EXTRACTED TEXT ---',
      txt,
    ].join('\n');
  }

  const contentHash = crypto.createHash('sha256').update(redactedText).digest('hex');

  if (!input.commitRelease) {
    return {
      sourceUid,
      sourceTitle,
      departmentCode,
      redactionCount,
      redactedText,
      redactedPayload,
      contentHash,
    };
  }

  if (!input.recipientName.trim()) {
    throw new Error('Recipient name is required to log a formal ROI release.');
  }

  const [created] = await db
    .insert(roiReleases)
    .values({
      releaseCode: makeCode('ROI'),
      recipientName: input.recipientName.trim(),
      recipientOrg: (input.recipientOrg || '').trim(),
      purpose: (input.purpose || 'PATIENT_REQUEST').trim().toUpperCase(),
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      sourceUid,
      redactedFields: input.redactedFields,
      customKeywords,
      redactionCount,
      contentHash,
      releasedByName: input.actorName,
      releasedByEmail: input.actorEmail,
    })
    .returning();

  await appendChainedAuditEvent({
    documentId: input.sourceType === 'DOCUMENT' ? input.sourceId : null,
    action: 'ROI_RELEASED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      releaseCode: created.releaseCode,
      recipientName: created.recipientName,
      recipientOrg: created.recipientOrg,
      purpose: created.purpose,
      sourceType: created.sourceType,
      sourceUid,
      redactionCount,
      contentHash,
    },
  });

  return {
    release: {
      id: created.id,
      releaseCode: created.releaseCode,
      recipientName: created.recipientName,
      recipientOrg: created.recipientOrg,
      purpose: created.purpose,
      sourceType: created.sourceType as 'DOCUMENT' | 'VAULT_FILE',
      sourceId: created.sourceId,
      sourceUid: created.sourceUid,
      redactedFields: Array.isArray(created.redactedFields) ? created.redactedFields.map(String) : [],
      customKeywords: Array.isArray(created.customKeywords) ? created.customKeywords.map(String) : [],
      redactionCount: created.redactionCount,
      contentHash: created.contentHash,
      releasedByName: created.releasedByName,
      releasedByEmail: created.releasedByEmail,
      releasedAt: created.releasedAt.toISOString(),
    },
    sourceUid,
    sourceTitle,
    departmentCode,
    redactionCount,
    redactedText,
    redactedPayload,
    contentHash,
  };
}

export async function listRoiReleases(viewer?: {
  role: string;
  email: string;
}): Promise<RoiReleaseRecord[]> {
  await ensureDmsSeeded();
  if (viewer && !canManageRoiRelease(viewer.role)) {
    return [];
  }
  const rows = await db.select().from(roiReleases).orderBy(desc(roiReleases.releasedAt)).limit(100);
  return rows.map((r) => ({
    id: r.id,
    releaseCode: r.releaseCode,
    recipientName: r.recipientName,
    recipientOrg: r.recipientOrg,
    purpose: r.purpose,
    sourceType: r.sourceType as 'DOCUMENT' | 'VAULT_FILE',
    sourceId: r.sourceId,
    sourceUid: r.sourceUid,
    redactedFields: Array.isArray(r.redactedFields) ? r.redactedFields.map(String) : [],
    customKeywords: Array.isArray(r.customKeywords) ? r.customKeywords.map(String) : [],
    redactionCount: r.redactionCount,
    contentHash: r.contentHash,
    releasedByName: r.releasedByName,
    releasedByEmail: r.releasedByEmail,
    releasedAt: r.releasedAt.toISOString(),
  }));
}
