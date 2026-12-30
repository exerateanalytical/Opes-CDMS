/**
 * @module server/routes/clinical-ocr-routes
 *
 * End-to-end Clinical Document Scan -> OCR Extraction -> Clinician Review ->
 * Ward & System Commit routes, plus the Expo OTA mobile manifest endpoint.
 */
import express from 'express';
import {and, desc, eq, inArray, ne} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../../db/index.ts';
import {documentInstances} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {validateVisitPacketConsistency} from '../../shared/cdms-leadership.ts';
import {
  STANDARD_HOSPITAL_WARDS,
  type CommitOcrToWardResponse,
  type MobileOtaManifest,
  type RecentOcrScanItem,
  type ScanDocumentOcrResponse,
} from '../../shared/ocr-ward-types.ts';
import {extractRequestedTenantId} from '../clinical-ops-routes.ts';
import {syncCriticalAlertsForDocument} from '../clinical-cds-interop.ts';
import {broadcastRealtimeAlert} from '../collab.ts';
import {uploadVaultFile} from '../dms-repository.ts';
import {
  createDocumentFromTemplate,
  getTemplateByCode,
  listDocuments,
  listTemplates,
  logAuditEvent,
  upsertPatientRecord,
  upsertUser,
} from '../repository.ts';
import {
  createEmarOrder,
  notifyMobileCliniciansPush,
} from '../services/clinical-operations-service.ts';
import {
  ClinicalOcrError,
  computeOcrContentFingerprint,
  extractClinicalHealthDocument,
  mapReviewedOcrToTemplateFormData,
  mergeScannedPagesToPdf,
  splitAndExtractClinicalBatch,
} from '../services/clinical-ocr-service.ts';
import {ocrScanLimiter, withSeed} from './route-context.ts';

const scanPageSchema = z.object({
  fileName: z.string().trim().min(1).max(180).default('scanned-clinical-document.jpg'),
  mimeType: z.string().trim().min(3).max(80),
  fileDataBase64: z.string().min(16).max(15_000_000),
});

const scanDocumentSchema = z.union([
  z.object({
    pages: z.array(scanPageSchema).min(1).max(6),
    autoSplit: z.boolean().optional(),
  }),
  scanPageSchema,
]);

const extractedSchema = z.object({
  documentTitle: z.string().trim().min(1).max(180),
  documentType: z.enum([
    'LAB',
    'RADIOLOGY',
    'DISCHARGE',
    'PRESCRIPTION',
    'NOTE',
    'CONSENT',
    'REFERRAL',
    'OTHER',
  ]),
  sourceFacility: z.string().max(160).default(''),
  documentDate: z.string().max(40).default(''),
  patientName: z.string().max(140).default(''),
  patientMrn: z.string().max(64).default(''),
  patientDob: z.string().max(40).default(''),
  patientSex: z.string().max(24).default(''),
  suggestedWard: z.string().max(100).default('General Medical Ward'),
  suggestedDepartmentCode: z.string().max(20).default('MED'),
  bedLabel: z.string().max(40).default(''),
  chiefComplaintOrReason: z.string().max(400).default(''),
  diagnoses: z.array(z.string().max(200)).max(20).default([]),
  vitals: z
    .object({
      bp: z.string().max(32).default(''),
      hr: z.string().max(32).default(''),
      rr: z.string().max(32).default(''),
      temp: z.string().max(32).default(''),
      spo2: z.string().max(32).default(''),
      weight: z.string().max(32).default(''),
      height: z.string().max(32).default(''),
    })
    .default({bp: '', hr: '', rr: '', temp: '', spo2: '', weight: '', height: ''}),
  labResults: z
    .array(
      z.object({
        testName: z.string().max(120),
        result: z.string().max(80),
        unit: z.string().max(40).default(''),
        referenceRange: z.string().max(80).default(''),
        flag: z.enum(['', 'LOW', 'HIGH', 'CRITICAL', 'NORMAL']).default(''),
      }),
    )
    .max(40)
    .default([]),
  medications: z
    .array(
      z.object({
        medication: z.string().max(140),
        dose: z.string().max(60).default(''),
        route: z.string().max(40).default(''),
        frequency: z.string().max(60).default(''),
        instructions: z.string().max(160).default(''),
      }),
    )
    .max(30)
    .default([]),
  clinicalSummary: z.string().max(2000).default(''),
  recommendations: z.string().max(1500).default(''),
  rawText: z.string().max(25000).default(''),
  confidenceNotes: z.string().max(500).default(''),
});

const commitToWardSchema = z.object({
  confirmedByClinician: z.literal(true),
  templateCode: z.string().trim().min(2).max(60),
  departmentCode: z.string().trim().min(2).max(24).default('MED'),
  wardUnit: z.string().trim().min(2).max(100),
  bedLabel: z.string().trim().max(40).default(''),
  encounterNumber: z.string().trim().max(60).optional(),
  extracted: extractedSchema,
  archiveToVault: z.boolean().default(true),
  sourceFileName: z.string().max(180).optional(),
  sourceMimeType: z.string().max(80).optional(),
  sourceFileBase64: z.string().max(15_000_000).optional(),
  sourcePages: z.array(scanPageSchema).max(6).optional(),
  allowDuplicate: z.boolean().optional(),
  syncMedicationsToEmar: z.boolean().optional(),
  packetDocumentIds: z.array(z.number().int().positive()).max(20).optional(),
  autoFillPacketForms: z.boolean().optional().default(true),
});

function pickRecommendedTemplates<
  T extends {code: string; title: string; departmentCode: string; documentType: string},
>(templates: T[], docType: string, deptCode: string): T[] {
  const scored = templates.map((tpl) => {
    let score = 0;
    if (tpl.documentType.toUpperCase() === docType.toUpperCase()) score += 5;
    if (tpl.departmentCode.toUpperCase() === deptCode.toUpperCase()) score += 4;
    const titleLower = tpl.title.toLowerCase();
    if (docType === 'LAB' && (titleLower.includes('lab') || titleLower.includes('result'))) score += 4;
    if (docType === 'RADIOLOGY' && (titleLower.includes('radiology') || titleLower.includes('imaging'))) score += 4;
    if (docType === 'DISCHARGE' && titleLower.includes('discharge')) score += 4;
    if (docType === 'PRESCRIPTION' && (titleLower.includes('prescription') || titleLower.includes('med'))) score += 4;
    if (titleLower.includes('admission') || titleLower.includes('ward') || titleLower.includes('progress') || titleLower.includes('soap')) {
      score += 2;
    }
    return {tpl, score};
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 12).map((item) => item.tpl);
}

export function createClinicalOcrRouter(): express.Router {
  const router = express.Router();

  /**
   * Public mobile/Expo bootstrap & OTA update manifest for https://opescdms.com
   */
  router.get('/api/v1/mobile/ota-manifest', (_req, res) => {
    const manifest: MobileOtaManifest = {
      appName: 'OPES CDMS',
      slug: 'opes-cdms',
      apiBaseUrl: 'https://opescdms.com',
      runtimeVersion: '1.0.0',
      minSupportedVersion: '1.0.0',
      otaChannel: 'production',
      otaAutoCheckOnLoad: true,
      capabilities: [
        'ocr-scan-to-ward',
        'a4-a5-print-preview',
        'qr-verify',
        'offline-sync',
        '20-lang-rtl',
        'expo-updates-ota',
      ],
      updatedAt: new Date().toISOString(),
    };
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json(manifest);
  });

  /**
   * Recent OCR-committed ward records for quick history, re-opening, and re-export.
   */
  router.get('/api/v1/ocr/recent-scans', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const tenantId = extractRequestedTenantId(req);
      const docs = await listDocuments({tenantId, includeNullTenant: true});
      const scans: RecentOcrScanItem[] = [];
      for (const doc of docs) {
        const fd = (doc.formData && typeof doc.formData === 'object'
          ? (doc.formData as Record<string, unknown>)
          : {}) as Record<string, unknown>;
        if (!fd['ocr_verified_by_clinician'] && !fd['ocr_source_title']) continue;
        const criticalFlagCount =
          typeof fd['ocr_critical_flag_count'] === 'number'
            ? (fd['ocr_critical_flag_count'] as number)
            : 0;
        scans.push({
          id: doc.id,
          uid: doc.uid,
          title: String(fd['ocr_source_title'] || doc.title),
          templateCode: doc.templateCode,
          departmentCode: doc.departmentCode,
          patientName: doc.patientName,
          patientMrn: doc.patientMrn,
          wardUnit: String(fd['ward_unit'] || fd['ward'] || 'General Medical Ward'),
          bedLabel: String(fd['bed_label'] || fd['bed_number'] || ''),
          documentType: String(fd['ocr_source_type'] || 'OTHER'),
          verificationCode: doc.verificationCode,
          status: doc.status,
          criticalFlagCount,
          createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
        });
        if (scans.length >= 25) break;
      }
      res.json({scans});
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to load recent OCR scans.',
      });
    }
  });

  /**
   * Step 1: Scan one or multiple photographed/uploaded health/lab/results pages via
   * Gemini Vision OCR and return unified structured clinical fields for clinician review.
   */
  router.post('/api/v1/ocr/scan-document', ocrScanLimiter, withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = scanDocumentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid scan payload. Provide 1 to 6 valid images or PDF documents.',
        issues: parsed.error.issues,
      });
      return;
    }

    try {
      const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const pages =
        'pages' in parsed.data
          ? parsed.data.pages.map((p) => ({
              fileName: p.fileName,
              mimeType: p.mimeType,
              base64Data: p.fileDataBase64,
            }))
          : [
              {
                fileName: parsed.data.fileName,
                mimeType: parsed.data.mimeType,
                base64Data: parsed.data.fileDataBase64,
              },
            ];

      const autoSplitRequested = 'pages' in parsed.data && Boolean(parsed.data.autoSplit) && pages.length > 1;
      let extracted;
      let modelUsed = 'gemini-2.5-flash';
      let pageCount = pages.length;
      let splitDocuments: ScanDocumentOcrResponse['splitDocuments'];

      if (autoSplitRequested) {
        const splitRes = await splitAndExtractClinicalBatch(pages);
        splitDocuments = splitRes.splitDocuments;
        extracted = splitRes.splitDocuments[0].extracted;
        modelUsed = splitRes.modelUsed;
      } else {
        const singleRes = await extractClinicalHealthDocument({pages});
        extracted = singleRes.extracted;
        modelUsed = singleRes.modelUsed;
        pageCount = singleRes.pageCount;
      }

      const contentFingerprint = computeOcrContentFingerprint(extracted);

      // Check recent documents for duplicate scan content fingerprint
      const tenantId = extractRequestedTenantId(req);
      const recentDocs = await listDocuments({tenantId, includeNullTenant: true});
      let duplicateMatch: ScanDocumentOcrResponse['duplicateMatch'] = null;
      for (const doc of recentDocs.slice(0, 100)) {
        const fd =
          doc.formData && typeof doc.formData === 'object'
            ? (doc.formData as Record<string, unknown>)
            : {};
        if (fd['ocr_content_fingerprint'] === contentFingerprint) {
          duplicateMatch = {
            documentId: doc.id,
            documentUid: doc.uid,
            title: doc.title,
            patientMrn: doc.patientMrn,
            createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
          };
          break;
        }
      }

      const {templates: allTemplates} = await listTemplates({status: 'PUBLISHED', limit: 250});
      const recommended = pickRecommendedTemplates(
        allTemplates,
        extracted.documentType,
        extracted.suggestedDepartmentCode,
      );

      await logAuditEvent({
        action: 'OCR_DOCUMENT_SCANNED',
        actorName: user.displayName || user.email,
        actorEmail: user.email,
        details: {
          fileName: pages[0].fileName,
          mimeType: pages[0].mimeType,
          pageCount,
          documentType: extracted.documentType,
          suggestedWard: extracted.suggestedWard,
          labCount: extracted.labResults.length,
          criticalLabCount: extracted.labResults.filter((r) => r.flag === 'CRITICAL').length,
          medCount: extracted.medications.length,
          duplicateDetected: Boolean(duplicateMatch),
          splitDocumentCount: splitDocuments?.length ?? 1,
        },
      });

      const response: ScanDocumentOcrResponse = {
        extracted,
        suggestedTemplates: recommended.map((t) => ({
          code: t.code,
          title: t.title,
          departmentCode: t.departmentCode,
          documentType: t.documentType,
        })),
        availableWards: Array.from(
          new Set([extracted.suggestedWard, ...STANDARD_HOSPITAL_WARDS].filter(Boolean)),
        ),
        modelUsed,
        scannedAt: new Date().toISOString(),
        pageCount,
        contentFingerprint,
        duplicateMatch,
        splitDocuments,
      };

      res.json(response);
    } catch (error) {
      if (error instanceof ClinicalOcrError) {
        res.status(error.statusCode).json({error: error.message, code: error.code});
        return;
      }
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Clinical OCR extraction failed.',
      });
    }
  });

  /**
   * Step 2: Commit clinician-reviewed & approved OCR data into the Hospital Ward & System:
   * - Upserts/assigns the Patient to the chosen Ward & Bed
   * - Creates a real structured Clinical Document Instance mapped to the target form template
   * - Optionally archives the original scanned image/PDF in the DMS Vault
   * - Records an immutable audit trail entry
   */
  router.post('/api/v1/ocr/commit-to-ward', withSeed, requireAuth, async (req: AuthRequest, res) => {
    const parsed = commitToWardSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Clinician review confirmation and valid ward assignment are required.',
        issues: parsed.error.issues,
      });
      return;
    }

    try {
      const user = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const tenantId = extractRequestedTenantId(req);
      const {extracted, wardUnit, bedLabel, templateCode} = parsed.data;

      let template = await getTemplateByCode(templateCode);
      if (!template) {
        const {templates: all} = await listTemplates({status: 'PUBLISHED', limit: 1});
        template = all[0] ?? null;
      }
      if (!template) {
        res.status(404).json({error: 'No published clinical template available for ward filing.'});
        return;
      }

      const cleanName = extracted.patientName.trim() || 'Unidentified Scanned Patient';
      const cleanMrn =
        extracted.patientMrn.trim().toUpperCase() ||
        `SCAN-${Date.now().toString(36).toUpperCase()}`;
      const encounterNo =
        parsed.data.encounterNumber?.trim() ||
        `WARD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

      // 1. Upsert Patient & assign to selected Hospital Ward + Bed
      const patientRow = await upsertPatientRecord({
        mrn: cleanMrn,
        fullName: cleanName,
        dateOfBirth: extracted.patientDob,
        sex: extracted.patientSex,
        wardUnit,
        bedLabel,
        notes: [
          `Filed via Clinical OCR Scan (${extracted.documentTitle})`,
          extracted.diagnoses.length ? `Diagnoses: ${extracted.diagnoses.join(', ')}` : '',
          extracted.sourceFacility ? `Source: ${extracted.sourceFacility}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        tenantId,
        actorEmail: user.email,
      });

      // 2. Map reviewed OCR payload onto the target hospital template fields & create Document
      const mappedFormData = mapReviewedOcrToTemplateFormData({
        extracted: {
          ...extracted,
          patientName: cleanName,
          patientMrn: cleanMrn,
        },
        wardUnit,
        bedLabel,
        template,
      });
      const contentFingerprint = computeOcrContentFingerprint({
        ...extracted,
        patientName: cleanName,
        patientMrn: cleanMrn,
      });
      const criticalLabs = extracted.labResults.filter((r) => r.flag === 'CRITICAL');
      mappedFormData['ocr_critical_flag_count'] = criticalLabs.length;
      mappedFormData['ocr_content_fingerprint'] = contentFingerprint;

      const createdDoc = await createDocumentFromTemplate({
        templateCode: template.code,
        patientName: cleanName,
        patientMrn: cleanMrn,
        patientDob: extracted.patientDob,
        encounterNumber: encounterNo,
        formData: mappedFormData,
        authorUserId: user.id,
        authorName: user.displayName || user.email,
        authorEmail: user.email,
        tenantId,
      });

      if (!createdDoc) {
        res.status(500).json({error: 'Unable to create ward clinical record from template.'});
        return;
      }

      // 3. Optionally archive original scan(s) into DMS Vault (merging 2+ pages into one PDF)
      let savedVault: {id: number; uid: string; title: string} | null = null;
      const hasMultiPages = Boolean(parsed.data.sourcePages && parsed.data.sourcePages.length > 1);
      const hasSingleSource = Boolean(
        parsed.data.sourceFileBase64 && parsed.data.sourceMimeType && parsed.data.sourceFileName,
      );
      if (parsed.data.archiveToVault && (hasMultiPages || hasSingleSource)) {
        try {
          let vaultFileName = parsed.data.sourceFileName || 'clinical-scan.jpg';
          let vaultMimeType = parsed.data.sourceMimeType || 'image/jpeg';
          let vaultBase64 = parsed.data.sourceFileBase64 || '';

          if (hasMultiPages && parsed.data.sourcePages) {
            const merged = await mergeScannedPagesToPdf(parsed.data.sourcePages);
            if (merged.pageCount > 0) {
              vaultFileName = merged.fileName;
              vaultMimeType = merged.mimeType;
              vaultBase64 = merged.fileDataBase64;
            }
          }

          const vaultCategory =
            extracted.documentType === 'LAB'
              ? 'LAB_FAX'
              : extracted.documentType === 'CONSENT'
                ? 'SCANNED_CONSENT'
                : extracted.documentType === 'REFERRAL'
                  ? 'REFERRAL'
                  : 'OTHER';
          const uploaded = await uploadVaultFile({
            title: `${extracted.documentTitle} (${wardUnit})`,
            fileName: vaultFileName,
            mimeType: vaultMimeType,
            fileDataBase64: vaultBase64,
            category: vaultCategory,
            departmentCode: template.departmentCode,
            patientMrn: cleanMrn,
            patientName: cleanName,
            vendorName: extracted.sourceFacility || undefined,
            tags: [
              'ocr-scan',
              'ward-converted',
              ...(hasMultiPages ? ['multi-page-pdf'] : []),
              extracted.documentType.toLowerCase(),
            ],
            runOcr: false,
            precomputedOcr: {
              ocrText: [
                extracted.documentTitle,
                `Ward: ${wardUnit}${bedLabel ? ` (${bedLabel})` : ''}`,
                extracted.diagnoses.length ? `Diagnoses: ${extracted.diagnoses.join(', ')}` : '',
                extracted.clinicalSummary,
                extracted.rawText,
              ]
                .filter(Boolean)
                .join('\n'),
              summary:
                extracted.clinicalSummary ||
                `Clinician-verified ${extracted.documentType} filed into ${wardUnit}.`,
            },
            actorName: user.displayName || user.email,
            actorEmail: user.email,
          });
          savedVault = {
            id: uploaded.file.id,
            uid: uploaded.file.uid,
            title: uploaded.file.title,
          };
        } catch {
          // Do not fail the committed ward record if optional vault archival hits a size/format edge case
        }
      }

      // 4. Auto-escalate CRITICAL OCR lab values into persistent CDS Critical Alerts + Real-time & Push alerts
      let criticalAlertsCreated = 0;
      if (criticalLabs.length > 0) {
        try {
          const cdsOut = await syncCriticalAlertsForDocument({
            documentId: createdDoc.id,
            documentUid: createdDoc.uid,
            patientMrn: cleanMrn,
            patientName: cleanName,
            patientDob: extracted.patientDob || undefined,
            formData: mappedFormData,
            actorEmail: user.email,
          });
          criticalAlertsCreated = Math.max(
            criticalLabs.length,
            Array.isArray((cdsOut as {createdAlerts?: unknown[]})?.createdAlerts)
              ? ((cdsOut as {createdAlerts: unknown[]}).createdAlerts.length)
              : criticalLabs.length,
          );
        } catch {
          criticalAlertsCreated = criticalLabs.length;
        }
        const summaryStr = criticalLabs
          .map((l) => `${l.testName}: ${l.result} ${l.unit}`.trim())
          .join(' · ');
        broadcastRealtimeAlert({
          kind: 'OCR_CRITICAL_LAB',
          title: `CRITICAL OCR LAB · ${cleanName} (${wardUnit})`,
          subtitle: summaryStr,
          documentId: createdDoc.id,
        });
        void notifyMobileCliniciansPush({
          title: `CRITICAL LAB · ${wardUnit}`,
          body: `${cleanName} (${cleanMrn}): ${summaryStr}`,
          data: {documentId: createdDoc.id, patientMrn: cleanMrn},
        });
      }

      // 5. Optionally queue OCR-extracted medications directly into Ward eMAR
      let emarOrdersCreated = 0;
      if (parsed.data.syncMedicationsToEmar && extracted.medications.length > 0) {
        for (const med of extracted.medications.slice(0, 15)) {
          if (!med.medication.trim()) continue;
          try {
            await createEmarOrder({
              patientMrn: cleanMrn,
              patientName: cleanName,
              wardUnit,
              bedLabel,
              medication: med.medication.trim(),
              dose: med.dose,
              route: med.route || 'PO',
              frequency: med.frequency || 'BID',
              orderedBy: user.displayName || user.email,
            });
            emarOrdersCreated++;
          } catch {
            // Non-fatal
          }
        }
      }

      // 6. Cross-Form Visit Packet Autofill & Consistency Validation
      let packetValidation: CommitOcrToWardResponse['packetValidation'] = null;
      try {
        const explicitIds = (parsed.data.packetDocumentIds ?? []).filter((pid) => pid !== createdDoc.id);
        const linkedRows =
          explicitIds.length > 0
            ? await db
                .select({
                  id: documentInstances.id,
                  uid: documentInstances.uid,
                  title: documentInstances.title,
                  templateCode: documentInstances.templateCode,
                  status: documentInstances.status,
                  lockedAt: documentInstances.lockedAt,
                  patientName: documentInstances.patientName,
                  patientMrn: documentInstances.patientMrn,
                  patientDob: documentInstances.patientDob,
                  requiresCosign: documentInstances.requiresCosign,
                  cosignedAt: documentInstances.cosignedAt,
                  formData: documentInstances.formData,
                })
                .from(documentInstances)
                .where(inArray(documentInstances.id, explicitIds))
                .limit(20)
            : cleanMrn
              ? await db
                  .select({
                    id: documentInstances.id,
                    uid: documentInstances.uid,
                    title: documentInstances.title,
                    templateCode: documentInstances.templateCode,
                    status: documentInstances.status,
                    lockedAt: documentInstances.lockedAt,
                    patientName: documentInstances.patientName,
                    patientMrn: documentInstances.patientMrn,
                    patientDob: documentInstances.patientDob,
                    requiresCosign: documentInstances.requiresCosign,
                    cosignedAt: documentInstances.cosignedAt,
                    formData: documentInstances.formData,
                  })
                  .from(documentInstances)
                  .where(
                    and(
                      eq(documentInstances.patientMrn, cleanMrn),
                      ne(documentInstances.id, createdDoc.id),
                      ne(documentInstances.status, 'VOID'),
                    ),
                  )
                  .orderBy(desc(documentInstances.updatedAt))
                  .limit(10)
              : [];

        if (linkedRows.length > 0) {
          let autofilledCount = 0;
          if (parsed.data.autoFillPacketForms !== false) {
            const ocrAutofillCandidates: Record<string, unknown> = {
              patient_name: cleanName,
              patient_mrn: cleanMrn,
              patient_dob: extracted.patientDob || undefined,
              ward_unit: wardUnit || undefined,
              bed_label: bedLabel || undefined,
              ...mappedFormData,
            };
            for (const row of linkedRows) {
              if (row.lockedAt || row.status === 'FINALIZED' || row.status === 'VOID') continue;
              const currentFd = ((row.formData ?? {}) as Record<string, unknown>);
              const nextFd = {...currentFd};
              let changed = false;
              for (const [k, v] of Object.entries(ocrAutofillCandidates)) {
                if (k.startsWith('ocr_')) continue;
                const existingVal = currentFd[k];
                const isEmpty = existingVal === undefined || existingVal === null || String(existingVal).trim() === '';
                if (isEmpty && v !== undefined && v !== null && String(v).trim() !== '' && k in currentFd) {
                  nextFd[k] = v;
                  changed = true;
                }
              }
              if (changed) {
                await db
                  .update(documentInstances)
                  .set({formData: nextFd, updatedAt: new Date()})
                  .where(eq(documentInstances.id, row.id));
                row.formData = nextFd;
                autofilledCount++;
              }
            }
          }

          const validation = validateVisitPacketConsistency([
            {
              id: createdDoc.id,
              uid: createdDoc.uid,
              title: createdDoc.title,
              templateCode: createdDoc.templateCode,
              status: createdDoc.status,
              patientName: createdDoc.patientName,
              patientMrn: createdDoc.patientMrn,
              patientDob: extracted.patientDob,
              requiresCosign: false,
              cosignedAt: null,
              formData: mappedFormData,
            },
            ...linkedRows.map((r) => ({
              id: r.id,
              uid: r.uid,
              title: r.title,
              templateCode: r.templateCode,
              status: r.status,
              patientName: r.patientName,
              patientMrn: r.patientMrn,
              patientDob: r.patientDob,
              requiresCosign: r.requiresCosign,
              cosignedAt: r.cosignedAt?.toISOString() ?? null,
              formData: (r.formData ?? {}) as Record<string, unknown>,
            })),
          ]);
          packetValidation = {
            valid: validation.valid,
            linkedCount: linkedRows.length,
            autofilledCount,
            issues: validation.issues,
          };
        }
      } catch {
        // Non-fatal: keep committed OCR document even if packet validation check fails
      }

      await logAuditEvent({
        action: 'OCR_COMMITTED_TO_WARD',
        actorName: user.displayName || user.email,
        actorEmail: user.email,
        documentId: createdDoc.id,
        templateCode: template.code,
        details: {
          documentUid: createdDoc.uid,
          wardUnit,
          bedLabel,
          patientMrn: cleanMrn,
          vaultFileId: savedVault?.id ?? null,
          sourceDocumentTitle: extracted.documentTitle,
          criticalAlertsCreated,
          emarOrdersCreated,
          packetLinkedCount: packetValidation?.linkedCount ?? 0,
          packetAutofilledCount: packetValidation?.autofilledCount ?? 0,
        },
      });

      const response: CommitOcrToWardResponse = {
        ok: true,
        document: {
          id: createdDoc.id,
          uid: createdDoc.uid,
          title: createdDoc.title,
          templateCode: createdDoc.templateCode,
          departmentCode: createdDoc.departmentCode,
          patientName: createdDoc.patientName,
          patientMrn: createdDoc.patientMrn,
          verificationCode: createdDoc.verificationCode,
          status: createdDoc.status,
        },
        patient: patientRow
          ? {
              id: patientRow.id,
              mrn: patientRow.mrn,
              fullName: patientRow.fullName,
              wardUnit: patientRow.wardUnit,
              bedLabel: patientRow.bedLabel,
            }
          : null,
        vaultFile: savedVault,
        wardUnit,
        savedAt: new Date().toISOString(),
        criticalAlertsCreated,
        emarOrdersCreated,
        packetValidation,
      };

      res.status(201).json(response);
    } catch (error) {
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Unable to save reviewed OCR record to ward.',
      });
    }
  });

  return router;
}
