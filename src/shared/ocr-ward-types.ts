/**
 * @module shared/ocr-ward-types
 *
 * Shared TypeScript contracts for Clinical Document OCR Scanning,
 * Clinician Review & Verification, Ward Admission/Chart Commit,
 * and Expo OTA Auto-Update Manifest.
 */

export type ClinicalOcrDocumentType =
  | 'LAB'
  | 'RADIOLOGY'
  | 'DISCHARGE'
  | 'PRESCRIPTION'
  | 'NOTE'
  | 'CONSENT'
  | 'REFERRAL'
  | 'OTHER';

export interface ExtractedVitals {
  bp: string;
  hr: string;
  rr: string;
  temp: string;
  spo2: string;
  weight: string;
  height: string;
}

export interface ExtractedLabRow {
  testName: string;
  result: string;
  unit: string;
  referenceRange: string;
  flag: '' | 'LOW' | 'HIGH' | 'CRITICAL' | 'NORMAL';
}

export interface ExtractedMedicationRow {
  medication: string;
  dose: string;
  route: string;
  frequency: string;
  instructions: string;
}

export interface ExtractedClinicalDocument {
  documentTitle: string;
  documentType: ClinicalOcrDocumentType;
  sourceFacility: string;
  documentDate: string;
  patientName: string;
  patientMrn: string;
  patientDob: string;
  patientSex: string;
  suggestedWard: string;
  suggestedDepartmentCode: string;
  bedLabel: string;
  chiefComplaintOrReason: string;
  diagnoses: string[];
  vitals: ExtractedVitals;
  labResults: ExtractedLabRow[];
  medications: ExtractedMedicationRow[];
  clinicalSummary: string;
  recommendations: string;
  rawText: string;
  confidenceNotes: string;
}

export interface ScanDocumentPageInput {
  fileName: string;
  mimeType: string;
  fileDataBase64: string;
}

export interface OcrPrefillPatient {
  fullName?: string;
  mrn?: string;
  dateOfBirth?: string;
  sex?: string;
  wardUnit?: string;
  bedLabel?: string;
}

export interface RecentOcrScanItem {
  id: number;
  uid: string;
  title: string;
  templateCode: string;
  departmentCode: string;
  patientName: string;
  patientMrn: string;
  wardUnit: string;
  bedLabel: string;
  documentType: string;
  verificationCode: string;
  status: string;
  criticalFlagCount: number;
  createdAt: string;
}

export interface ScanDocumentTemplateSuggestion {
  code: string;
  title: string;
  departmentCode: string;
  documentType: string;
}

export interface OcrDuplicateMatch {
  documentId: number;
  documentUid: string;
  title: string;
  patientMrn: string;
  createdAt: string;
}

export interface SplitOcrBatchItem {
  pageIndices: number[];
  extracted: ExtractedClinicalDocument;
  contentFingerprint: string;
}

export interface ScanDocumentOcrResponse {
  extracted: ExtractedClinicalDocument;
  suggestedTemplates: ScanDocumentTemplateSuggestion[];
  availableWards: string[];
  modelUsed: string;
  scannedAt: string;
  pageCount?: number;
  contentFingerprint?: string;
  duplicateMatch?: OcrDuplicateMatch | null;
  splitDocuments?: SplitOcrBatchItem[];
}

export interface CommitOcrToWardPayload {
  confirmedByClinician: true;
  templateCode: string;
  departmentCode: string;
  wardUnit: string;
  bedLabel: string;
  encounterNumber?: string;
  extracted: ExtractedClinicalDocument;
  archiveToVault: boolean;
  sourceFileName?: string;
  sourceMimeType?: string;
  sourceFileBase64?: string;
  sourcePages?: ScanDocumentPageInput[];
  allowDuplicate?: boolean;
  syncMedicationsToEmar?: boolean;
  packetDocumentIds?: number[];
  autoFillPacketForms?: boolean;
}

export interface CommitOcrToWardResponse {
  ok: true;
  document: {
    id: number;
    uid: string;
    title: string;
    templateCode: string;
    departmentCode: string;
    patientName: string;
    patientMrn: string;
    verificationCode: string;
    status: string;
  };
  patient: {
    id: number;
    mrn: string;
    fullName: string;
    wardUnit: string;
    bedLabel: string;
  } | null;
  vaultFile: {
    id: number;
    uid: string;
    title: string;
  } | null;
  wardUnit: string;
  savedAt: string;
  criticalAlertsCreated?: number;
  emarOrdersCreated?: number;
  packetValidation?: {
    valid: boolean;
    linkedCount: number;
    autofilledCount: number;
    issues: Array<{
      severity: 'ERROR' | 'WARNING';
      code: string;
      documentUid: string;
      message: string;
    }>;
  } | null;
}

export interface MobileOtaManifest {
  appName: string;
  slug: string;
  apiBaseUrl: string;
  runtimeVersion: string;
  minSupportedVersion: string;
  otaChannel: string;
  otaAutoCheckOnLoad: boolean;
  capabilities: string[];
  updatedAt: string;
}

export const STANDARD_HOSPITAL_WARDS: string[] = [
  'General Medical Ward',
  'Surgical Ward',
  'Emergency & Trauma Ward',
  'Intensive Care Unit (ICU)',
  'Maternity & OB-GYN Ward',
  'Pediatrics & NICU Ward',
  'Cardiology Telemetry Ward',
  'Orthopedics & Rehab Ward',
  'Oncology & Hematology Ward',
  'Outpatient & Diagnostics Clinic',
  'Laboratory & Pathology Unit',
  'Radiology & Imaging Unit',
];
