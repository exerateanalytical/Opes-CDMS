/**
 * @module server/services/clinical-ocr-service
 *
 * Server-side multimodal clinical health-document OCR & structured field extraction
 * using the @google/genai Interactions API (`gemini-helium`) and deterministic
 * mapping from clinician-reviewed OCR payloads onto OPES CDMS ward form templates.
 */
import crypto from 'node:crypto';
import {GoogleGenAI} from '@google/genai';
import {PDFDocument} from 'pdf-lib';
import type {
  ClinicalOcrDocumentType,
  ExtractedClinicalDocument,
  ExtractedLabRow,
  ExtractedMedicationRow,
} from '../../shared/ocr-ward-types.ts';
import type {DocumentTemplate} from '../../shared/types.ts';

export const ALLOWED_CLINICAL_OCR_MIMES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export const MAX_CLINICAL_OCR_BYTES = 10 * 1024 * 1024; // 10 MB per page
export const MAX_CLINICAL_OCR_PAGES = 6;
export const MAX_CLINICAL_OCR_TOTAL_BYTES = 20 * 1024 * 1024; // 20 MB combined batch

export class ClinicalOcrError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 500, code = 'OCR_ERROR') {
    super(message);
    this.name = 'ClinicalOcrError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const VALID_DOC_TYPES = new Set<ClinicalOcrDocumentType>([
  'LAB',
  'RADIOLOGY',
  'DISCHARGE',
  'PRESCRIPTION',
  'NOTE',
  'CONSENT',
  'REFERRAL',
  'OTHER',
]);

const VALID_LAB_FLAGS = new Set(['', 'LOW', 'HIGH', 'CRITICAL', 'NORMAL']);

function getGenAiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey) {
    throw new ClinicalOcrError(
      'Clinical OCR service is not configured on this server (missing GEMINI_API_KEY).',
      503,
      'OCR_NOT_CONFIGURED',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });
}

function normalizeFlag(val: unknown): ExtractedLabRow['flag'] {
  const upper = String(val ?? '').trim().toUpperCase();
  if (VALID_LAB_FLAGS.has(upper)) {
    return upper as ExtractedLabRow['flag'];
  }
  if (upper === 'H' || upper === 'ABNORMAL') return 'HIGH';
  if (upper === 'L') return 'LOW';
  if (upper === 'CRIT' || upper === 'PANIC') return 'CRITICAL';
  if (upper === 'N') return 'NORMAL';
  return '';
}

function sanitizeString(val: unknown, maxLen = 600): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function normalizeExtractedClinicalDocument(
  raw: Record<string, unknown>,
  fallbackTitle = 'Scanned Clinical Document',
): ExtractedClinicalDocument {
  const docTypeRaw = sanitizeString(raw['documentType'], 32).toUpperCase() as ClinicalOcrDocumentType;
  const documentType: ClinicalOcrDocumentType = VALID_DOC_TYPES.has(docTypeRaw)
    ? docTypeRaw
    : 'OTHER';

  const vitalsRaw =
    raw['vitals'] && typeof raw['vitals'] === 'object'
      ? (raw['vitals'] as Record<string, unknown>)
      : {};

  const diagnoses = Array.isArray(raw['diagnoses'])
    ? raw['diagnoses']
        .map((d) => sanitizeString(d, 200))
        .filter((d) => d.length > 0)
        .slice(0, 20)
    : [];

  const labResults: ExtractedLabRow[] = Array.isArray(raw['labResults'])
    ? raw['labResults']
        .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
        .map((row) => ({
          testName: sanitizeString(row['testName'], 120),
          result: sanitizeString(row['result'], 80),
          unit: sanitizeString(row['unit'], 40),
          referenceRange: sanitizeString(row['referenceRange'], 80),
          flag: normalizeFlag(row['flag']),
        }))
        .filter((r) => r.testName.length > 0 || r.result.length > 0)
        .slice(0, 40)
    : [];

  const medications: ExtractedMedicationRow[] = Array.isArray(raw['medications'])
    ? raw['medications']
        .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
        .map((row) => ({
          medication: sanitizeString(row['medication'], 140),
          dose: sanitizeString(row['dose'], 60),
          route: sanitizeString(row['route'], 40),
          frequency: sanitizeString(row['frequency'], 60),
          instructions: sanitizeString(row['instructions'], 160),
        }))
        .filter((m) => m.medication.length > 0)
        .slice(0, 30)
    : [];

  return {
    documentTitle: sanitizeString(raw['documentTitle'], 180) || fallbackTitle,
    documentType,
    sourceFacility: sanitizeString(raw['sourceFacility'], 160),
    documentDate: sanitizeString(raw['documentDate'], 40),
    patientName: sanitizeString(raw['patientName'], 140),
    patientMrn: sanitizeString(raw['patientMrn'], 64).toUpperCase(),
    patientDob: sanitizeString(raw['patientDob'], 40),
    patientSex: sanitizeString(raw['patientSex'], 24),
    suggestedWard: sanitizeString(raw['suggestedWard'], 100) || 'General Medical Ward',
    suggestedDepartmentCode: sanitizeString(raw['suggestedDepartmentCode'], 20).toUpperCase() || 'MED',
    bedLabel: sanitizeString(raw['bedLabel'], 40),
    chiefComplaintOrReason: sanitizeString(raw['chiefComplaintOrReason'], 400),
    diagnoses,
    vitals: {
      bp: sanitizeString(vitalsRaw['bp'], 32),
      hr: sanitizeString(vitalsRaw['hr'], 32),
      rr: sanitizeString(vitalsRaw['rr'], 32),
      temp: sanitizeString(vitalsRaw['temp'], 32),
      spo2: sanitizeString(vitalsRaw['spo2'], 32),
      weight: sanitizeString(vitalsRaw['weight'], 32),
      height: sanitizeString(vitalsRaw['height'], 32),
    },
    labResults,
    medications,
    clinicalSummary: sanitizeString(raw['clinicalSummary'], 2000),
    recommendations: sanitizeString(raw['recommendations'], 1500),
    rawText: sanitizeString(raw['rawText'], 25000),
    confidenceNotes: sanitizeString(raw['confidenceNotes'], 500),
  };
}

/**
 * Extracts structured clinical data from one or more photographed/uploaded health,
 * lab, radiology, or discharge pages using Gemini Vision (`gemini-helium`) via the
 * Interactions API. Multi-page scans are merged into one unified clinical record.
 */
export async function extractClinicalHealthDocument(params: {
  base64Data?: string;
  mimeType?: string;
  fileName?: string;
  pages?: Array<{base64Data: string; mimeType: string; fileName: string}>;
}): Promise<{extracted: ExtractedClinicalDocument; modelUsed: string; pageCount: number}> {
  const rawPages =
    params.pages && params.pages.length > 0
      ? params.pages
      : params.base64Data && params.mimeType
        ? [
            {
              base64Data: params.base64Data,
              mimeType: params.mimeType,
              fileName: params.fileName || 'scanned-clinical-document.jpg',
            },
          ]
        : [];

  if (rawPages.length === 0) {
    throw new ClinicalOcrError('At least one scanned document page is required.', 400, 'EMPTY_PAYLOAD');
  }
  if (rawPages.length > MAX_CLINICAL_OCR_PAGES) {
    throw new ClinicalOcrError(
      `A maximum of ${MAX_CLINICAL_OCR_PAGES} pages can be scanned in a single batch.`,
      400,
      'TOO_MANY_PAGES',
    );
  }

  let totalDecodedBytes = 0;
  const mediaParts: Array<
    | {type: 'document'; mime_type: 'application/pdf'; data: string}
    | {type: 'image'; mime_type: string; data: string}
  > = [];

  for (let i = 0; i < rawPages.length; i++) {
    const page = rawPages[i];
    const mime = page.mimeType.trim().toLowerCase();
    if (!ALLOWED_CLINICAL_OCR_MIMES.has(mime)) {
      throw new ClinicalOcrError(
        `Page ${i + 1} has an unsupported format. Scan or upload JPEG, PNG, WebP images, or PDF documents.`,
        400,
        'UNSUPPORTED_MIME',
      );
    }
    const cleanBase64 = page.base64Data.replace(/^data:[^;]+;base64,/, '').trim();
    if (!cleanBase64) {
      throw new ClinicalOcrError(`Page ${i + 1} image payload is empty.`, 400, 'EMPTY_PAYLOAD');
    }
    const decodedBytes = Buffer.from(cleanBase64, 'base64').byteLength;
    if (decodedBytes === 0 || decodedBytes > MAX_CLINICAL_OCR_BYTES) {
      throw new ClinicalOcrError(
        `Page ${i + 1} must be between 1 byte and 10 MB.`,
        400,
        'INVALID_SIZE',
      );
    }
    totalDecodedBytes += decodedBytes;
    if (totalDecodedBytes > MAX_CLINICAL_OCR_TOTAL_BYTES) {
      throw new ClinicalOcrError(
        'Combined multi-page scan exceeds the 20 MB batch limit.',
        400,
        'BATCH_TOO_LARGE',
      );
    }
    mediaParts.push(
      mime === 'application/pdf'
        ? {type: 'document' as const, mime_type: 'application/pdf', data: cleanBase64}
        : {type: 'image' as const, mime_type: mime, data: cleanBase64},
    );
  }

  const ai = getGenAiClient();
  const modelUsed = 'gemini-helium';
  const primaryFileName = rawPages[0].fileName || 'scanned-clinical-document';

  const schema = {
    type: 'object',
    properties: {
      documentTitle: {type: 'string', description: 'Title of the scanned health or results document'},
      documentType: {
        type: 'string',
        enum: ['LAB', 'RADIOLOGY', 'DISCHARGE', 'PRESCRIPTION', 'NOTE', 'CONSENT', 'REFERRAL', 'OTHER'],
      },
      sourceFacility: {type: 'string', description: 'Hospital, clinic, or laboratory name on header if present'},
      documentDate: {type: 'string', description: 'Document or collection date (YYYY-MM-DD if legible)'},
      patientName: {type: 'string', description: 'Patient full name if printed on the document, else empty string'},
      patientMrn: {type: 'string', description: 'Patient MRN, hospital number, or ID if present, else empty string'},
      patientDob: {type: 'string', description: 'Patient date of birth if present (YYYY-MM-DD if possible)'},
      patientSex: {type: 'string', description: 'Patient sex/gender if printed (Male/Female/Other)'},
      suggestedWard: {
        type: 'string',
        description: 'Best matching hospital ward for routing this record (e.g. General Medical Ward, Emergency & Trauma Ward, Surgical Ward, Maternity & OB-GYN Ward, Pediatrics & NICU Ward, Intensive Care Unit (ICU), Cardiology Telemetry Ward, Laboratory & Pathology Unit)',
      },
      suggestedDepartmentCode: {
        type: 'string',
        description: '2-5 letter hospital department code (e.g. LAB, RAD, MED, SURG, ER, ICU, OBG, PED, CARD, PHARM)',
      },
      bedLabel: {type: 'string', description: 'Ward bed or room label if printed, else empty string'},
      chiefComplaintOrReason: {type: 'string', description: 'Reason for visit, test indication, or chief complaint'},
      diagnoses: {type: 'array', items: {type: 'string'}},
      vitals: {
        type: 'object',
        properties: {
          bp: {type: 'string'},
          hr: {type: 'string'},
          rr: {type: 'string'},
          temp: {type: 'string'},
          spo2: {type: 'string'},
          weight: {type: 'string'},
          height: {type: 'string'},
        },
        required: ['bp', 'hr', 'rr', 'temp', 'spo2', 'weight', 'height'],
      },
      labResults: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            testName: {type: 'string'},
            result: {type: 'string'},
            unit: {type: 'string'},
            referenceRange: {type: 'string'},
            flag: {type: 'string', enum: ['', 'NORMAL', 'LOW', 'HIGH', 'CRITICAL']},
          },
          required: ['testName', 'result', 'unit', 'referenceRange', 'flag'],
        },
      },
      medications: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            medication: {type: 'string'},
            dose: {type: 'string'},
            route: {type: 'string'},
            frequency: {type: 'string'},
            instructions: {type: 'string'},
          },
          required: ['medication', 'dose', 'route', 'frequency', 'instructions'],
        },
      },
      clinicalSummary: {type: 'string', description: 'Structured clinical summary of key findings for clinician review'},
      recommendations: {type: 'string', description: 'Follow-up orders, recommendations, or ward action items'},
      rawText: {type: 'string', description: 'Complete verbatim OCR transcription of legible text in the document'},
      confidenceNotes: {type: 'string', description: 'Note any illegible, blurred, cropped, or handwritten fields requiring clinician verification'},
    },
    required: [
      'documentTitle',
      'documentType',
      'sourceFacility',
      'documentDate',
      'patientName',
      'patientMrn',
      'patientDob',
      'patientSex',
      'suggestedWard',
      'suggestedDepartmentCode',
      'bedLabel',
      'chiefComplaintOrReason',
      'diagnoses',
      'vitals',
      'labResults',
      'medications',
      'clinicalSummary',
      'recommendations',
      'rawText',
      'confidenceNotes',
    ],
  };

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: modelUsed,
        system_instruction:
          'You are a precision clinical medical-records OCR engine for OPES CDMS. Extract every legible clinical value faithfully from scanned paper health records, lab result sheets, radiology reports, discharge summaries, and prescriptions so a licensed clinician can review, edit, and admit/file the record directly into a hospital ward. Never fabricate missing patient identifiers or lab values; leave absent fields as empty strings or empty arrays and call out any unclear handwriting in confidenceNotes.',
        input: [
          ...mediaParts,
          {
            type: 'text',
            text:
              rawPages.length > 1
                ? `These ${rawPages.length} pages belong to the same clinical document batch (starting with "${primaryFileName}"). Scan every page in order, merge all lab result rows, medications, vitals, diagnoses, and verbatim OCR text into one unified structured JSON record without duplicating rows.`
                : `Scan and extract all clinical data, patient demographics, vitals, laboratory result rows, medications, diagnoses, and full verbatim text from "${primaryFileName}". Return strictly valid JSON matching the schema.`,
          },
        ],
        generation_config: {thinking_level: 'low'},
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });

      const output = interaction.output_text?.trim();
      if (!output) {
        throw new ClinicalOcrError(
          'OCR engine returned an empty response for this scan. Please retake the photo with clearer lighting.',
          502,
          'OCR_EMPTY_OUTPUT',
        );
      }

      const parsed = JSON.parse(output) as Record<string, unknown>;
      return {
        extracted: normalizeExtractedClinicalDocument(parsed, primaryFileName.replace(/\.[^.]+$/, '')),
        modelUsed,
        pageCount: rawPages.length,
      };
    } catch (err) {
      lastError = err;
      const status =
        typeof (err as {status?: number})?.status === 'number'
          ? (err as {status: number}).status
          : 0;
      const isTransient = status === 429 || status === 503 || status === 504;
      if (isTransient && attempt === 0) {
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }
      break;
    }
  }

  if (lastError instanceof ClinicalOcrError) {
    throw lastError;
  }

  const upstreamStatus =
    typeof (lastError as {status?: number})?.status === 'number'
      ? (lastError as {status: number}).status
      : 502;
  const upstreamMessage =
    lastError instanceof Error ? lastError.message : 'Unable to scan clinical document.';
  throw new ClinicalOcrError(
    upstreamMessage,
    upstreamStatus === 429 ? 429 : upstreamStatus === 400 ? 400 : 502,
    'OCR_UPSTREAM_FAILED',
  );
}

/**
 * Deterministically maps clinician-verified OCR fields onto any OPES CDMS
 * template's actual schema fields so opening the committed record in the
 * Ward Form Editor shows pre-populated structured values.
 */
export function mapReviewedOcrToTemplateFormData(params: {
  extracted: ExtractedClinicalDocument;
  wardUnit: string;
  bedLabel: string;
  template: {schemaJson?: unknown};
}): Record<string, unknown> {
  const {extracted, wardUnit, bedLabel, template} = params;
  const schemaObj =
    template.schemaJson && typeof template.schemaJson === 'object'
      ? (template.schemaJson as DocumentTemplate['schemaJson'])
      : null;
  const formData: Record<string, unknown> = {
    patient_name: extracted.patientName,
    patient_mrn: extracted.patientMrn,
    patient_dob: extracted.patientDob,
    patient_sex: extracted.patientSex,
    ward: wardUnit,
    ward_unit: wardUnit,
    bed_label: bedLabel,
    bed_number: bedLabel,
    source_facility: extracted.sourceFacility,
    document_date: extracted.documentDate || new Date().toISOString().slice(0, 10),
    ocr_source_title: extracted.documentTitle,
    ocr_source_type: extracted.documentType,
    ocr_verified_by_clinician: true,
    ocr_clinical_summary: extracted.clinicalSummary,
    ocr_raw_text: extracted.rawText,
  };

  const vitalsSummary = [
    extracted.vitals.bp ? `BP ${extracted.vitals.bp}` : '',
    extracted.vitals.hr ? `HR ${extracted.vitals.hr}` : '',
    extracted.vitals.rr ? `RR ${extracted.vitals.rr}` : '',
    extracted.vitals.temp ? `Temp ${extracted.vitals.temp}` : '',
    extracted.vitals.spo2 ? `SpO2 ${extracted.vitals.spo2}` : '',
    extracted.vitals.weight ? `Wt ${extracted.vitals.weight}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const labLines = extracted.labResults
    .map((r) =>
      [
        r.testName,
        r.result + (r.unit ? ` ${r.unit}` : ''),
        r.referenceRange ? `(Ref: ${r.referenceRange})` : '',
        r.flag ? `[${r.flag}]` : '',
      ]
        .filter(Boolean)
        .join(' '),
    )
    .join('\n');

  const medLines = extracted.medications
    .map((m) =>
      [m.medication, m.dose, m.route, m.frequency, m.instructions].filter(Boolean).join(' · '),
    )
    .join('\n');

  const diagText = extracted.diagnoses.join('; ');
  const fullFindingsText = [
    extracted.clinicalSummary,
    labLines ? `Lab Results:\n${labLines}` : '',
    medLines ? `Medications:\n${medLines}` : '',
    vitalsSummary ? `Vitals: ${vitalsSummary}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  for (const section of schemaObj?.sections ?? []) {
    for (const field of section.fields ?? []) {
      const k = field.key.toLowerCase();
      const l = field.label.toLowerCase();

      if (field.type === 'vitals_grid') {
        formData[field.key] = {
          bp: extracted.vitals.bp,
          hr: extracted.vitals.hr,
          rr: extracted.vitals.rr,
          temp: extracted.vitals.temp,
          spo2: extracted.vitals.spo2,
          weight: extracted.vitals.weight,
          height: extracted.vitals.height,
        };
        continue;
      }

      if (field.type === 'lab_grid' && extracted.labResults.length > 0) {
        formData[field.key] = extracted.labResults.map((r) => ({
          test: r.testName,
          result: r.result,
          unit: r.unit,
          reference: r.referenceRange,
          flag: r.flag || 'NORMAL',
        }));
        continue;
      }

      if (field.type === 'medication_table' && extracted.medications.length > 0) {
        formData[field.key] = extracted.medications.map((m) => ({
          drug: m.medication,
          dose: m.dose,
          route: m.route,
          frequency: m.frequency,
          notes: m.instructions,
        }));
        continue;
      }

      if (k.includes('ward') || l.includes('ward') || l.includes('unit')) {
        formData[field.key] = wardUnit;
      } else if (k.includes('bed') || l.includes('bed')) {
        if (bedLabel) formData[field.key] = bedLabel;
      } else if (k.includes('sex') || k.includes('gender') || l.includes('sex')) {
        if (extracted.patientSex) formData[field.key] = extracted.patientSex;
      } else if (
        k.includes('chief') ||
        k.includes('complaint') ||
        k.includes('indication') ||
        k.includes('reason')
      ) {
        if (extracted.chiefComplaintOrReason) formData[field.key] = extracted.chiefComplaintOrReason;
      } else if (k.includes('diagnos') || k.includes('assessment') || k.includes('impression')) {
        if (diagText || extracted.clinicalSummary) {
          formData[field.key] = diagText || extracted.clinicalSummary;
        }
      } else if (
        k.includes('plan') ||
        k.includes('recommend') ||
        k.includes('follow') ||
        k.includes('order')
      ) {
        if (extracted.recommendations) formData[field.key] = extracted.recommendations;
      } else if (k.includes('med') || k.includes('rx') || k.includes('prescription')) {
        if (medLines) formData[field.key] = medLines;
      } else if (k.includes('lab') || k.includes('result') || k.includes('finding')) {
        if (labLines || fullFindingsText) formData[field.key] = labLines || fullFindingsText;
      } else if (
        k.includes('summary') ||
        k.includes('note') ||
        k.includes('history') ||
        k.includes('subjective') ||
        k.includes('objective') ||
        k.includes('comment')
      ) {
        if (fullFindingsText) formData[field.key] = fullFindingsText;
      }
    }
  }

  return formData;
}

/**
 * Merges 2–6 scanned clinical document pages (JPEG, PNG, or PDF) into a single
 * A4 PDF document for unified archival in the DMS Document Vault.
 */
export async function mergeScannedPagesToPdf(
  pages: Array<{fileName: string; mimeType: string; fileDataBase64: string}>,
): Promise<{fileName: string; mimeType: 'application/pdf'; fileDataBase64: string; pageCount: number}> {
  const mergedPdf = await PDFDocument.create();
  const A4_WIDTH = 595.28;
  const A4_HEIGHT = 841.89;
  const MARGIN = 24;

  for (const page of pages.slice(0, MAX_CLINICAL_OCR_PAGES)) {
    const mime = page.mimeType.trim().toLowerCase();
    const cleanB64 = page.fileDataBase64.replace(/^data:[^;]+;base64,/, '').trim();
    if (!cleanB64) continue;
    const rawBytes = Buffer.from(cleanB64, 'base64');
    if (rawBytes.byteLength === 0 || rawBytes.byteLength > MAX_CLINICAL_OCR_BYTES) continue;

    if (mime === 'application/pdf') {
      const srcDoc = await PDFDocument.load(rawBytes, {ignoreEncryption: true});
      const copied = await mergedPdf.copyPages(srcDoc, srcDoc.getPageIndices());
      for (const p of copied) mergedPdf.addPage(p);
    } else if (mime === 'image/jpeg' || mime === 'image/jpg' || mime === 'image/png') {
      const embedded =
        mime === 'image/png' ? await mergedPdf.embedPng(rawBytes) : await mergedPdf.embedJpg(rawBytes);
      const dims = embedded.scale(1);
      const maxW = A4_WIDTH - MARGIN * 2;
      const maxH = A4_HEIGHT - MARGIN * 2;
      const scale = Math.min(maxW / Math.max(1, dims.width), maxH / Math.max(1, dims.height), 1);
      const drawW = dims.width * scale;
      const drawH = dims.height * scale;
      const pdfPage = mergedPdf.addPage([A4_WIDTH, A4_HEIGHT]);
      pdfPage.drawImage(embedded, {
        x: (A4_WIDTH - drawW) / 2,
        y: (A4_HEIGHT - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  const pdfBytes = await mergedPdf.save();
  const baseName = (pages[0]?.fileName || 'clinical-scan').replace(/\.[^.]+$/, '');
  return {
    fileName: `${baseName}-${mergedPdf.getPageCount()}pages.pdf`,
    mimeType: 'application/pdf',
    fileDataBase64: Buffer.from(pdfBytes).toString('base64'),
    pageCount: mergedPdf.getPageCount(),
  };
}

/**
 * Deterministic SHA-256 fingerprint of an OCR extraction's patient identity, document type/date,
 * and normalized lab/medication values to warn clinicians before committing duplicate scans.
 */
export function computeOcrContentFingerprint(extracted: ExtractedClinicalDocument): string {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const labsSig = [...extracted.labResults]
    .map((l) => `${norm(l.testName)}=${norm(l.result)}`)
    .sort()
    .join('|');
  const medsSig = [...extracted.medications]
    .map((m) => `${norm(m.medication)}:${norm(m.dose)}`)
    .sort()
    .join('|');
  const payload = [
    norm(extracted.patientMrn || extracted.patientName),
    norm(extracted.documentType),
    norm(extracted.documentDate),
    norm(extracted.documentTitle),
    labsSig || medsSig || norm(extracted.rawText).slice(0, 220),
  ].join('::');
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 32);
}

/**
 * Splits a multi-page stack (2–6 pages) into separate clinical documents whenever
 * pages belong to different patients or distinct document types.
 */
export async function splitAndExtractClinicalBatch(
  pages: Array<{fileName: string; mimeType: string; base64Data: string}>,
): Promise<{
  splitDocuments: Array<{
    pageIndices: number[];
    extracted: ExtractedClinicalDocument;
    contentFingerprint: string;
  }>;
  modelUsed: string;
}> {
  if (pages.length <= 1) {
    const single = await extractClinicalHealthDocument({pages});
    return {
      splitDocuments: [
        {
          pageIndices: [0],
          extracted: single.extracted,
          contentFingerprint: computeOcrContentFingerprint(single.extracted),
        },
      ],
      modelUsed: single.modelUsed,
    };
  }

  let modelUsed = 'gemini-2.5-flash';
  const perPage: Array<{idx: number; extracted: ExtractedClinicalDocument}> = [];
  for (let i = 0; i < Math.min(pages.length, MAX_CLINICAL_OCR_PAGES); i++) {
    const res = await extractClinicalHealthDocument({pages: [pages[i]]});
    modelUsed = res.modelUsed;
    perPage.push({idx: i, extracted: res.extracted});
  }

  // Group pages belonging to the same patient MRN/Name + document type
  const groups: Array<{pageIndices: number[]; docs: ExtractedClinicalDocument[]}> = [];
  for (const item of perPage) {
    const keyMrn = item.extracted.patientMrn.trim().toUpperCase();
    const keyName = item.extracted.patientName.trim().toLowerCase();
    const last = groups[groups.length - 1];
    const lastDoc = last?.docs[0];
    const samePatient =
      lastDoc &&
      ((keyMrn && lastDoc.patientMrn.trim().toUpperCase() === keyMrn) ||
        (!keyMrn && keyName && lastDoc.patientName.trim().toLowerCase() === keyName) ||
        (!keyMrn && !keyName));
    const sameType = lastDoc && lastDoc.documentType === item.extracted.documentType;

    if (last && samePatient && sameType) {
      last.pageIndices.push(item.idx);
      last.docs.push(item.extracted);
    } else {
      groups.push({pageIndices: [item.idx], docs: [item.extracted]});
    }
  }

  const splitDocuments = groups.map((g) => {
    const primary = g.docs[0];
    const merged: ExtractedClinicalDocument = {
      ...primary,
      diagnoses: Array.from(new Set(g.docs.flatMap((d) => d.diagnoses))),
      labResults: g.docs.flatMap((d) => d.labResults),
      medications: g.docs.flatMap((d) => d.medications),
      clinicalSummary: g.docs.map((d) => d.clinicalSummary).filter(Boolean).join('\n\n'),
      recommendations: g.docs.map((d) => d.recommendations).filter(Boolean).join('\n'),
      rawText: g.docs.map((d) => d.rawText).filter(Boolean).join('\n--- PAGE BREAK ---\n'),
    };
    return {
      pageIndices: g.pageIndices,
      extracted: merged,
      contentFingerprint: computeOcrContentFingerprint(merged),
    };
  });

  return {splitDocuments, modelUsed};
}

