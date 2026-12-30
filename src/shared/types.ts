import type {CertificateSealConfig} from './hospital-seals.ts';

export type DocumentTypeCode =
  | 'NOTE'
  | 'FORM'
  | 'CONSENT'
  | 'REPORT'
  | 'ORDER'
  | 'CHECKLIST'
  | 'ASSESSMENT'
  | 'CERTIFICATE'
  | 'PRESCRIPTION'
  | 'DISCHARGE'
  | 'CHART';

export type PaperSize = 'A4' | 'A5' | 'A6' | 'THERMAL_80' | 'THERMAL_58' | 'LONG_3X' | 'LONG_4X';

export interface PaperSizeSpec {
  id: PaperSize;
  shortLabel: string;
  label: string;
  widthMm: number;
  heightMm: number;
  forcedLandscape: boolean;
  description: string;
}

export const PAPER_SIZE_LIST: PaperSize[] = ['A4', 'A5', 'A6', 'THERMAL_80', 'THERMAL_58', 'LONG_3X', 'LONG_4X'];

export const PAPER_SIZE_SPECS: Record<PaperSize, PaperSizeSpec> = {
  A4: {
    id: 'A4',
    shortLabel: 'A4',
    label: 'A4 Standard (210 × 297 mm)',
    widthMm: 210,
    heightMm: 297,
    forcedLandscape: false,
    description: 'Standard international clinical & invoice sheet',
  },
  A5: {
    id: 'A5',
    shortLabel: 'A5',
    label: 'A5 Compact (148 × 210 mm)',
    widthMm: 148,
    heightMm: 210,
    forcedLandscape: false,
    description: 'Compact prescription, delivery note & half-page receipt',
  },
  A6: {
    id: 'A6',
    shortLabel: 'A6 Slip',
    label: 'A6 Receipt / Voucher (105 × 148 mm)',
    widthMm: 105,
    heightMm: 148,
    forcedLandscape: false,
    description: 'Compact cashier receipt & payment voucher slip',
  },
  THERMAL_80: {
    id: 'THERMAL_80',
    shortLabel: '80mm Roll',
    label: 'Thermal Receipt 80mm (80 × 297 mm)',
    widthMm: 80,
    heightMm: 297,
    forcedLandscape: false,
    description: 'Standard POS / pharmacy thermal roll receipt',
  },
  THERMAL_58: {
    id: 'THERMAL_58',
    shortLabel: '58mm Roll',
    label: 'Thermal Receipt 58mm (58 × 297 mm)',
    widthMm: 58,
    heightMm: 297,
    forcedLandscape: false,
    description: 'Compact handheld POS thermal roll receipt',
  },
  LONG_3X: {
    id: 'LONG_3X',
    shortLabel: '3×A4 Long',
    label: 'Long Book 3×A4 Landscape (891 × 210 mm)',
    widthMm: 891,
    heightMm: 210,
    forcedLandscape: true,
    description: 'Hospital consultation & admission register book (3× A4 landscape width)',
  },
  LONG_4X: {
    id: 'LONG_4X',
    shortLabel: '4×A4 Long',
    label: 'Extra-Long Book 4×A4 Landscape (1188 × 210 mm)',
    widthMm: 1188,
    heightMm: 210,
    forcedLandscape: true,
    description: 'Extra-wide panoramic hospital ledger book (4× A4 landscape width)',
  },
};

export function isLongBookPaper(size?: PaperSize | string | null): boolean {
  return size === 'LONG_3X' || size === 'LONG_4X';
}

export function normalizePaperSize(raw?: string | null): PaperSize {
  if (
    raw === 'A5' ||
    raw === 'A6' ||
    raw === 'THERMAL_80' ||
    raw === 'THERMAL_58' ||
    raw === 'LONG_3X' ||
    raw === 'LONG_4X'
  ) {
    return raw;
  }
  return 'A4';
}

export function formatPaperDimensionsLabel(
  size: PaperSize,
  orientation: 'PORTRAIT' | 'LANDSCAPE' = 'PORTRAIT',
): string {
  const spec = PAPER_SIZE_SPECS[size] ?? PAPER_SIZE_SPECS.A4;
  if (spec.forcedLandscape) {
    return `${spec.shortLabel} LANDSCAPE (${spec.widthMm} × ${spec.heightMm} mm)`;
  }
  const isLand = orientation === 'LANDSCAPE';
  const w = isLand ? spec.heightMm : spec.widthMm;
  const h = isLand ? spec.widthMm : spec.heightMm;
  return `${spec.shortLabel} ${isLand ? 'LANDSCAPE' : 'Portrait'} (${w} × ${h} mm)`;
}

export type DocumentStatus = 'DRAFT' | 'IN_REVIEW' | 'FINALIZED' | 'PRINTED' | 'VOID';

export type FieldType =
  | 'text'
  | 'textarea'
  | 'date'
  | 'time'
  | 'number'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'vitals_grid'
  | 'medication_table'
  | 'lab_grid'
  | 'items_table'
  | 'admission_register_table'
  | 'consultation_register_table'
  | 'checklist_row'
  | 'signature';

export interface TemplateField {
  key: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  options?: string[];
  required?: boolean;
  unit?: string;
  span?: 1 | 2 | 3 | 4;
  rows?: number;
  defaultValue?: string | boolean;
  helperText?: string;
  tableHeaders?: string[];
}

export const NON_PATIENT_DEPARTMENTS = ['HR', 'INV', 'FIN', 'FAC', 'IT'] as const;
export const ADMIN_OPS_DEPARTMENTS = ['HR', 'INV', 'FIN', 'FAC', 'IT', 'ADMIN', 'PHARM'] as const;

export function isNonPatientDepartment(deptCode?: string | null): boolean {
  if (!deptCode) return false;
  return (NON_PATIENT_DEPARTMENTS as readonly string[]).includes(deptCode.toUpperCase());
}

export type WorkflowStage =
  | 'DRAFT'
  | 'PENDING_MANAGER'
  | 'PENDING_FINANCE'
  | 'PENDING_CEO'
  | 'APPROVED'
  | 'EXECUTED'
  | 'REJECTED';

export const WORKFLOW_STAGE_LABELS: Record<WorkflowStage, string> = {
  DRAFT: 'Draft',
  PENDING_MANAGER: 'Pending Manager',
  PENDING_FINANCE: 'Pending Finance',
  PENDING_CEO: 'Pending Executive / CEO',
  APPROVED: 'Approved',
  EXECUTED: 'Executed & Locked',
  REJECTED: 'Rejected',
};

export interface TemplateSection {
  id: string;
  title: string;
  description?: string;
  columns: 1 | 2 | 3 | 4;
  fields: TemplateField[];
}

export interface TemplateSchema {
  sections: TemplateSection[];
  footerNote?: string;
  hospitalBanner?: string;
}

export interface CustomFieldDef extends TemplateField {
  sectionId: string;
}

export const CUSTOM_FIELDS_KEY = '__customFields';
export const EXTRA_LINES_KEY = '__extraLines';

export interface HospitalBranding {
  hospitalName: string;
  tagline: string;
  address: string;
  phone: string;
  emergencyPhone: string;
  email: string;
  website: string;
  licenseNumber: string;
  authorizationNumber: string;
  regionalDelegation?: string;
  healthDistrict?: string;
  healthArea?: string;
  facilityCategory?: string;
  facilityStatus?: string;
  primaryColor: string;
  accentColor: string;
  logoDataUrl: string;
  watermarkDataUrl: string;
  watermarkEnabled: boolean;
  watermarkOpacity: number;
  signatureDataUrl: string;
  signatureName: string;
  signatureTitle: string;
  stampDataUrl: string;
  certificateLogoDataUrl?: string;
  defaultCertificateBorderId?: string;
  certificateSealConfig?: CertificateSealConfig | null;
  headerLayout: 'CLASSIC' | 'CENTERED' | 'MINIMAL';
  defaultPaperSize: PaperSize;
  footerDisclaimer: string;
}

export const DEFAULT_LOGO_URL = '';

export const DEFAULT_BRANDING: HospitalBranding = {
  hospitalName: 'OPES CDMS',
  tagline: 'Clinical Document Management System',
  address: 'Plot 14, Medical Innovation Boulevard, Central District',
  phone: '+1 (800) 555-0194',
  emergencyPhone: '+1 (800) 555-0911',
  email: 'records@opescdms.com',
  website: 'www.opescdms.com',
  licenseNumber: 'MOH-FAC-2026-0842',
  authorizationNumber: 'AUTH-OHS-2026-4410',
  regionalDelegation: '',
  healthDistrict: '',
  healthArea: '',
  facilityCategory: '',
  facilityStatus: '',
  primaryColor: '#0B2545',
  accentColor: '#0D7A6E',
  logoDataUrl: DEFAULT_LOGO_URL,
  watermarkDataUrl: '',
  watermarkEnabled: true,
  watermarkOpacity: 7,
  signatureDataUrl: '',
  signatureName: '',
  signatureTitle: 'Medical Director / Authorized Signatory',
  stampDataUrl: '',
  certificateLogoDataUrl: '',
  defaultCertificateBorderId: '',
  certificateSealConfig: null,
  headerLayout: 'CLASSIC',
  defaultPaperSize: 'A4',
  footerDisclaimer:
    'Official clinical document. Unauthorized alteration voids authenticity. Verify via QR code.',
};

export interface Department {
  id: number;
  code: string;
  name: string;
  description: string;
  floorWing: string;
  sortOrder: number;
  templateCount?: number;
}

export interface DocumentTemplate {
  id: number;
  code: string;
  title: string;
  departmentCode: string;
  documentType: DocumentTypeCode;
  category: string;
  currentVersion: string;
  status: string;
  pageSize: 'A4' | 'A5' | 'A6' | 'Letter' | 'THERMAL_80' | 'THERMAL_58' | 'LONG_3X' | 'LONG_4X';
  orientation: 'PORTRAIT' | 'LANDSCAPE';
  description: string;
  retentionYears: number;
  requiresCosign: boolean;
  downloadCount?: number;
  isCustom?: boolean;
  clonedFromCode?: string | null;
  createdByEmail?: string;
  schemaJson: TemplateSchema;
  createdAt?: string;
  updatedAt?: string;
}

export const COPY_LABEL_OPTIONS = [
  {value: '', label: 'No Copy Label'},
  {value: 'FILE COPY', label: 'FILE COPY'},
  {value: 'CONFIDENTIAL', label: 'CONFIDENTIAL'},
  {value: 'PATIENT COPY', label: 'PATIENT COPY'},
  {value: 'DUPLICATE', label: 'DUPLICATE'},
  {value: 'INTERNAL USE ONLY', label: 'INTERNAL USE ONLY'},
] as const;

export interface AnalyticsSummary {
  windowDays: number;
  totals: {
    documents: number;
    drafts: number;
    inReview: number;
    finalized: number;
    printed: number;
    voided: number;
    addendums: number;
    awaitingCosign: number;
    avgFinalizeHours: number | null;
    avgCosignHours: number | null;
    voidRatePercent: number;
    printTotal: number;
    templatesTotal: number;
    customTemplates: number;
    draftTemplates: number;
  };
  byDepartment: Array<{
    departmentCode: string;
    departmentName: string;
    total: number;
    finalized: number;
    inReview: number;
    draft: number;
    voided: number;
    avgFinalizeHours: number | null;
  }>;
  byDocumentType: Array<{
    documentType: string;
    label: string;
    count: number;
  }>;
  byStatus: Array<{
    status: string;
    label: string;
    count: number;
  }>;
  dailyTrend: Array<{
    date: string;
    created: number;
    finalized: number;
  }>;
}

export interface MedicationRow {
  medication: string;
  dose: string;
  route: string;
  frequency: string;
  instructions: string;
}

export interface LabResultRow {
  testName: string;
  result: string;
  unit: string;
  referenceRange: string;
  flag: string;
}

export interface VitalsData {
  bp?: string;
  hr?: string;
  rr?: string;
  temp?: string;
  spo2?: string;
  pain?: string;
  weight?: string;
  height?: string;
}

export interface DocumentInstance {
  id: number;
  uid: string;
  templateId: number;
  templateCode: string;
  templateVersion: string;
  title: string;
  departmentCode: string;
  documentType: DocumentTypeCode;
  patientName: string;
  patientMrn: string;
  patientDob: string;
  encounterNumber: string;
  status: DocumentStatus;
  workflowStage?: WorkflowStage;
  approvalMeta?: Record<string, unknown>;
  versionNumber: number;
  formData: Record<string, unknown>;
  verificationCode: string;
  contentHash: string;
  authorName: string;
  authorEmail: string;
  requiresCosign?: boolean;
  cosignedByName?: string | null;
  cosignedAt?: string | null;
  parentDocumentId?: number | null;
  parentUid?: string | null;
  amendmentReason?: string | null;
  voidReason?: string | null;
  voidedByName?: string | null;
  voidedAt?: string | null;
  lockedAt?: string | null;
  legalHold?: boolean;
  legalHoldReason?: string;
  legalHoldByName?: string;
  legalHoldAt?: string | null;
  retentionUntil?: string | null;
  archivedAt?: string | null;
  checkedOutByEmail?: string;
  checkedOutByName?: string;
  checkedOutAt?: string | null;
  checkedOutNote?: string;
  tags?: string[];
  printCount: number;
  lastPrintedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientRecord {
  id: number;
  mrn: string;
  fullName: string;
  dateOfBirth: string;
  sex: string;
  phone: string;
  address: string;
  bloodGroup: string;
  allergies: string;
  wardUnit?: string;
  bedLabel?: string;
  maritalStatus?: string;
  occupation?: string;
  emergencyContact?: string;
  motherInitial?: string;
  indigenceStatus?: string;
  notes: string;
  opesHealthId?: string;
  healthIdConsent?: boolean;
  healthIdVerifiedAt?: string | null;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}


export interface DocumentVersion {
  id: number;
  documentId: number;
  versionNumber: number;
  summary: string;
  status: DocumentStatus;
  formData: Record<string, unknown>;
  contentHash: string;
  editedByName: string;
  createdAt: string;
}

export interface DocumentComment {
  id: number;
  documentId: number;
  parentCommentId?: number | null;
  fieldKey?: string | null;
  sectionTitle?: string | null;
  body: string;
  resolved: boolean;
  authorName: string;
  authorRole: string;
  createdAt: string;
}

export interface AuditEvent {
  id: number;
  documentId?: number | null;
  templateCode?: string | null;
  action: string;
  actorName: string;
  actorEmail: string;
  details: Record<string, unknown>;
  prevHash?: string;
  entryHash?: string;
  createdAt: string;
}

export interface CollaboratorPresence {
  clientId: string;
  name: string;
  role: string;
  color: string;
  activeFieldKey?: string | null;
  canEdit?: boolean;
  joinedAt: string;
}

export interface VerificationResult {
  valid: boolean;
  verificationCode?: string;
  documentUid: string;
  title: string;
  templateCode: string;
  templateVersion: string;
  departmentCode: string;
  documentType: string;
  status: DocumentStatus;
  workflowStage?: WorkflowStage;
  versionNumber: number;
  patientMasked: string;
  patientMrnMasked: string;
  authorName: string;
  cosignedByName?: string | null;
  requiresCosign?: boolean;
  parentUid?: string | null;
  amendmentReason?: string | null;
  voidReason?: string | null;
  voidedByName?: string | null;
  voidedAt?: string | null;
  contentHash: string;
  computedHashMatch: boolean;
  hasPkiSeal?: boolean;
  legalHold?: boolean;
  hospitalName?: string;
  hospitalLicense?: string;
  verificationCount?: number;
  lastVerifiedAt?: string | null;
  verifiedAt?: string;
  printCount: number;
  updatedAt: string;
  createdAt: string;
}

export interface UserProfile {
  id?: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  departmentCode?: string | null;
  jobTitle: string;
  facility: string;
  education: string;
  licenseNumber: string;
  licensingBody: string;
  phone: string;
  signatureDataUrl: string;
  staffId?: string;
  hasPin?: boolean;
  hasPassword?: boolean;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserWorkSummary {
  profile: UserProfile;
  stats: {
    filedCount: number;
    contributedCount: number;
    printedCount: number;
    downloadedCount: number;
  };
  authoredDocuments: DocumentInstance[];
  contributedDocuments: Array<DocumentInstance & {contributionRole: string}>;
  printedEvents: AuditEvent[];
  downloadedEvents: AuditEvent[];
  recentActivity: AuditEvent[];
}

export interface FieldSuggestionItem {
  fieldKey: string;
  label: string;
  suggestedValue: string;
  rationale: string;
}

export const DOCUMENT_TYPE_LABELS: Record<DocumentTypeCode, string> = {
  NOTE: "Doctor's Note",
  FORM: 'Clinical Form',
  CONSENT: 'Consent',
  REPORT: 'Report',
  ORDER: 'Order / Requisition',
  CHECKLIST: 'Checklist',
  ASSESSMENT: 'Assessment',
  CERTIFICATE: 'Certificate',
  PRESCRIPTION: 'Prescription',
  DISCHARGE: 'Discharge',
  CHART: 'Flowsheet / Chart',
};

export const STATUS_LABELS: Record<DocumentStatus, string> = {
  DRAFT: 'Draft',
  IN_REVIEW: 'In Review',
  FINALIZED: 'Finalized',
  PRINTED: 'Printed',
  VOID: 'Voided',
};


export interface ClinicalMacro {
  id: number;
  shortcut: string;
  title: string;
  category: string;
  content: string;
  isShared: boolean;
  createdByName: string;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}


export interface VendorRecord {
  id: number;
  code: string;
  name: string;
  category: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  taxId: string;
  paymentTerms: string;
  status: 'ACTIVE' | 'PREFERRED' | 'PROBATION' | 'INACTIVE';
  rating: number;
  contractExpiryDate: string;
  notes: string;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContractRecord {
  id: number;
  contractCode: string;
  title: string;
  vendorId: number | null;
  vendorName: string;
  category: string;
  departmentCode: string;
  valueAmount: string;
  currency: string;
  startDate: string;
  endDate: string;
  renewalNoticeDays: number;
  autoRenew: boolean;
  status: 'DRAFT' | 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'TERMINATED';
  ownerName: string;
  documentId: number | null;
  notes: string;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalStep {
  id: number;
  documentId: number;
  stepOrder: number;
  roleLabel: string;
  requiredRole: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  approverName: string;
  approverEmail: string;
  decisionNote: string;
  decidedAt: string | null;
  createdAt: string;
}

export interface DocumentShareLink {
  id: number;
  documentId: number;
  recipientLabel: string;
  recipientEmail: string;
  allowSign?: boolean;
  allowDownload?: boolean;
  hasPasscode?: boolean;
  maxViews?: number | null;
  signedAt?: string | null;
  signerName?: string;
  signerTitle?: string;
  signerEmail?: string;
  signatureHash?: string;
  signerNote?: string;
  expiresAt: string;
  revokedAt: string | null;
  viewCount: number;
  createdByName: string;
  createdAt: string;
}

export interface OpsApprovalConfig {
  ceoThresholdAmount: number;
  financeThresholdAmount: number;
  defaultCurrency: string;
  restrictHrFinance: boolean;
  updatedByEmail?: string;
  updatedAt?: string;
}

export interface StaffMentionUser {
  name: string;
  email: string;
  role: string;
  departmentCode: string | null;
}

export type VaultFileCategory =
  | 'SCANNED_CONSENT'
  | 'LAB_FAX'
  | 'REFERRAL'
  | 'INSURANCE_CARD'
  | 'VENDOR_CONTRACT'
  | 'ACCREDITATION'
  | 'OTHER';

export const VAULT_CATEGORY_LABELS: Record<VaultFileCategory, string> = {
  SCANNED_CONSENT: 'Scanned Consent',
  LAB_FAX: 'External Lab / Fax',
  REFERRAL: 'Referral Letter',
  INSURANCE_CARD: 'Insurance / ID Card',
  VENDOR_CONTRACT: 'Vendor Contract / Invoice',
  ACCREDITATION: 'Accreditation / License',
  OTHER: 'General External File',
};

export interface PkiSignatureMeta {
  signedAt: string;
  signerName: string;
  signerEmail: string;
  signerRole: string;
  reason: string;
  certificateCommonName: string;
  certificateSerial: string;
  certificateFingerprint: string;
  algorithm: string;
  payloadSha256: string;
  signatureBase64: string;
}

export interface VaultFileRecord {
  id: number;
  uid: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageDriver?: string;
  storageKey?: string;
  currentVersion?: number;
  pageCount?: number;
  sha256Hash: string;
  category: VaultFileCategory | string;
  departmentCode: string;
  patientMrn: string;
  patientName: string;
  vendorName: string;
  tags: string[];
  ocrText: string;
  ocrSummary: string;
  ocrStatus: 'PENDING' | 'COMPLETED' | 'FAILED' | 'SKIPPED' | string;
  retentionYears: number;
  retentionUntil: string | null;
  legalHold: boolean;
  legalHoldReason: string;
  legalHoldByName: string;
  legalHoldAt: string | null;
  archivedAt: string | null;
  dispositionStatus?: string;
  pkiSignature?: PkiSignatureMeta | null;
  checkedOutByEmail: string;
  checkedOutByName: string;
  checkedOutAt: string | null;
  checkedOutNote: string;
  uploadedByName: string;
  uploadedByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface OcrExtractionResult {
  ocrText: string;
  summary: string;
  suggestedCategory: VaultFileCategory;
  detectedPatientName: string;
  detectedPatientMrn: string;
  detectedVendorName: string;
  suggestedTags: string[];
}

export type DmsBinderType =
  | 'PATIENT_CHART'
  | 'ACCREDITATION'
  | 'VENDOR_DOSSIER'
  | 'DEPARTMENT'
  | 'LEGAL_CASE';

export const BINDER_TYPE_LABELS: Record<DmsBinderType, string> = {
  PATIENT_CHART: 'Patient Chart Folder',
  ACCREDITATION: 'Accreditation Binder',
  VENDOR_DOSSIER: 'Vendor Compliance Dossier',
  DEPARTMENT: 'Department Binder',
  LEGAL_CASE: 'Legal / Audit Case File',
};

export interface DmsBinder {
  id: number;
  code: string;
  name: string;
  binderType: DmsBinderType | string;
  departmentCode: string;
  patientMrn: string;
  description: string;
  colorTag: string;
  itemCount?: number;
  createdByName: string;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface DmsBinderItem {
  id: number;
  binderId: number;
  itemType: 'DOCUMENT' | 'VAULT_FILE' | 'POLICY';
  itemId: number;
  title: string;
  codeOrUid: string;
  departmentCode: string;
  status: string;
  addedByName: string;
  addedAt: string;
}

export type PolicyCategory =
  | 'CLINICAL_SOP'
  | 'INFECTION_CONTROL'
  | 'HIPAA_PRIVACY'
  | 'MEDICATION_SAFETY'
  | 'HR_POLICY'
  | 'EMERGENCY_PROTOCOL'
  | 'ACCREDITATION';

export const POLICY_CATEGORY_LABELS: Record<PolicyCategory, string> = {
  CLINICAL_SOP: 'Clinical SOP',
  INFECTION_CONTROL: 'Infection Control',
  HIPAA_PRIVACY: 'Privacy & ROI',
  MEDICATION_SAFETY: 'Medication Safety',
  HR_POLICY: 'HR & Credentialing',
  EMERGENCY_PROTOCOL: 'Emergency Protocol',
  ACCREDITATION: 'JCI / ISO Accreditation',
};

export interface PolicyAcknowledgement {
  id: number;
  policyId: number;
  policyVersion: string;
  userEmail: string;
  userName: string;
  userRole: string;
  attestationNote: string;
  signatureHash: string;
  acknowledgedAt: string;
}

export interface PolicyDocument {
  id: number;
  policyCode: string;
  title: string;
  category: PolicyCategory | string;
  departmentCode: string;
  version: string;
  summary: string;
  bodyMarkdown: string;
  effectiveDate: string;
  nextReviewDate: string;
  targetRoles: string[];
  mandatoryAck: boolean;
  status: 'DRAFT' | 'PUBLISHED' | 'RETIRED' | string;
  authorName: string;
  authorEmail: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  acknowledgedByMe?: boolean;
  myAckAt?: string | null;
  myAckHash?: string | null;
  ackCount?: number;
  totalStaffCount?: number;
  acknowledgements?: PolicyAcknowledgement[];
}

export interface RetentionLedgerItem {
  itemType: 'DOCUMENT' | 'VAULT_FILE';
  id: number;
  uid: string;
  title: string;
  departmentCode: string;
  patientName: string;
  patientMrn: string;
  status: string;
  retentionYears: number;
  retentionUntil: string;
  daysRemaining: number;
  retentionState: 'ACTIVE' | 'DUE_SOON' | 'EXPIRED' | 'LEGAL_HOLD' | 'ARCHIVED';
  legalHold: boolean;
  legalHoldReason: string;
  legalHoldByName: string;
  legalHoldAt: string | null;
  archivedAt: string | null;
  createdAt: string;
}

export interface DmsSearchHit {
  sourceType: 'DOCUMENT' | 'VAULT_FILE' | 'POLICY';
  id: number;
  uidOrCode: string;
  title: string;
  departmentCode: string;
  status: string;
  patientName?: string;
  patientMrn?: string;
  tags?: string[];
  snippet: string;
  matchedIn: string;
  rankScore?: number;
  updatedAt: string;
}

export interface RoiReleaseRecord {
  id: number;
  releaseCode: string;
  recipientName: string;
  recipientOrg: string;
  purpose: 'LEGAL' | 'INSURANCE' | 'PATIENT_REQUEST' | 'AUDIT' | 'REFERRAL' | string;
  sourceType: 'DOCUMENT' | 'VAULT_FILE';
  sourceId: number;
  sourceUid: string;
  redactedFields: string[];
  customKeywords: string[];
  redactionCount: number;
  contentHash: string;
  releasedByName: string;
  releasedByEmail: string;
  releasedAt: string;
}

export interface VaultFileVersion {
  id: number;
  vaultFileId: number;
  versionNumber: number;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  pageCount: number;
  storageDriver: string;
  storageKey: string;
  sha256Hash: string;
  changeNote: string;
  annotationsJson: unknown[];
  uploadedByName: string;
  uploadedByEmail: string;
  createdAt: string;
}

export interface PdfPageMeta {
  pageIndex: number;
  pageNumber: number;
  width: number;
  height: number;
  rotation: number;
}

export interface PdfRedactionBox {
  pageIndex: number;
  xPct: number;
  yPct: number;
  widthPct: number;
  heightPct: number;
  label?: string;
}

export interface PdfStampSpec {
  pageIndex: number; // -1 for all pages
  text: string;
  subtext?: string;
  xPct?: number;
  yPct?: number;
  color?: 'RED' | 'NAVY' | 'EMERALD' | 'SLATE';
}

export interface ChartDeficiencyRule {
  id: number;
  code: string;
  name: string;
  encounterType: string;
  departmentCode: string;
  requiredTemplateCodes: string[];
  requireFinalized: boolean;
  requireCosign: boolean;
  slaHours: number;
  isActive: boolean;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChartDeficiencyRecord {
  id: number;
  deficiencyCode: string;
  patientMrn: string;
  patientName: string;
  encounterNumber: string;
  departmentCode: string;
  ruleId: number | null;
  deficiencyType: 'MISSING_DOCUMENT' | 'MISSING_SIGNATURE' | 'MISSING_COSIGN' | 'INCOMPLETE_FIELDS' | string;
  templateCode: string;
  templateTitle: string;
  documentId: number | null;
  assignedToEmail: string;
  assignedToName: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'WAIVED' | string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT' | string;
  dueAt: string | null;
  resolvedAt: string | null;
  resolvedByName: string;
  resolutionNote: string;
  isOverdue?: boolean;
  agingHours?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CaptureBatch {
  id: number;
  batchUid: string;
  sourceType: 'SCANNER_BATCH' | 'EMAIL_INBOX' | 'WATCHED_FOLDER' | 'MANUAL_UPLOAD' | string;
  sourceLabel: string;
  originalFileName: string;
  totalPages: number;
  splitCount: number;
  indexedCount: number;
  status: 'PENDING_SPLIT' | 'INDEXING' | 'COMPLETED' | string;
  uploadedByName: string;
  uploadedByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface CaptureQueueItem {
  id: number;
  batchId: number;
  itemUid: string;
  pageRange: string;
  pageCount: number;
  detectedSeparatorCode: string;
  extractedMrn: string;
  extractedPatientName: string;
  suggestedCategory: string;
  suggestedDepartment: string;
  suggestedTitle: string;
  ocrText: string;
  mimeType: string;
  fileSizeBytes: number;
  status: 'NEEDS_INDEXING' | 'INDEXED' | 'REJECTED' | string;
  assignedToEmail: string;
  indexedVaultFileId: number | null;
  indexedByName: string;
  indexedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DispositionRequest {
  id: number;
  dispositionCode: string;
  targetType: 'DOCUMENT' | 'VAULT_FILE';
  targetId: number;
  targetUid: string;
  targetTitle: string;
  departmentCode: string;
  retentionUntil: string | null;
  status: 'QUEUED' | 'FIRST_APPROVED' | 'DESTROYED' | 'CANCELLED' | string;
  reason: string;
  firstApproverName: string;
  firstApproverEmail: string;
  firstApprovedAt: string | null;
  secondApproverName: string;
  secondApproverEmail: string;
  secondApprovedAt: string | null;
  destroyedAt: string | null;
  certificateCode: string;
  certificateHash: string;
  createdByName: string;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoutingRule {
  id: number;
  code: string;
  name: string;
  triggerEvent: 'VAULT_UPLOAD' | 'DOCUMENT_CREATED' | 'DOCUMENT_SUBMITTED' | 'CONTRACT_EXPIRING' | 'CAPTURE_UNINDEXED' | string;
  conditionDept: string;
  conditionCategory: string;
  conditionTag: string;
  conditionMissingMrn: boolean;
  slaHours: number;
  actionType: 'ROUTE_TO_QUEUE' | 'AUTO_TAG' | 'AUTO_RESTRICT' | 'CREATE_ESCALATION_TASK' | 'NOTIFY_ROLE' | string;
  actionTarget: string;
  isActive: boolean;
  lastRunAt: string | null;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoutingTask {
  id: number;
  taskCode: string;
  ruleId: number | null;
  ruleName: string;
  targetType: 'DOCUMENT' | 'VAULT_FILE' | 'CONTRACT' | 'CAPTURE_ITEM' | string;
  targetId: number;
  targetLabel: string;
  assignedRole: string;
  assignedEmail: string;
  status: 'OPEN' | 'ESCALATED' | 'COMPLETED' | string;
  dueAt: string | null;
  escalatedAt: string | null;
  completedByName: string;
  completedAt: string | null;
  notes: string;
  isOverdue?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SavedMetadataViewFilters {
  departmentCode?: string;
  status?: string;
  category?: string;
  tag?: string;
  legalHoldOnly?: boolean;
  requiresCosignOnly?: boolean;
  expiringWithinDays?: number;
  query?: string;
}

export interface SavedMetadataView {
  id: number;
  name: string;
  description: string;
  entityType: 'ALL' | 'DOCUMENTS' | 'VAULT_FILES' | 'POLICIES' | string;
  filtersJson: SavedMetadataViewFilters;
  isShared: boolean;
  ownerEmail: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentAclRecord {
  id: number;
  resourceType: 'DOCUMENT' | 'VAULT_FILE' | 'BINDER';
  resourceId: number;
  granteeType: 'USER_EMAIL' | 'ROLE';
  granteeValue: string;
  permission: 'VIEW' | 'EDIT' | 'ADMIN' | 'DENY';
  isRestrictedMode: boolean;
  expiresAt: string | null;
  reason: string;
  grantedByName: string;
  grantedByEmail: string;
  createdAt: string;
}

export interface DocumentLinkRecord {
  id: number;
  sourceType: 'DOCUMENT' | 'VAULT_FILE';
  sourceId: number;
  targetType: 'DOCUMENT' | 'VAULT_FILE';
  targetId: number;
  relationType: 'REFERS_TO' | 'SUPPORTS' | 'SUPERSEDES' | 'CONSENT_FOR' | 'ATTACHMENT_OF' | 'COUNTER_REFERRAL' | string;
  notes: string;
  sourceTitle?: string;
  sourceUid?: string;
  targetTitle?: string;
  targetUid?: string;
  createdByName: string;
  createdByEmail: string;
  createdAt: string;
}

export interface AuditChainVerification {
  valid: boolean;
  totalChecked: number;
  chainedCount: number;
  unchainedLegacyCount: number;
  brokenAtEventId: number | null;
  brokenReason: string | null;
  headHash: string;
  verifiedAt: string;
}

export interface PkiCertificateInfo {
  commonName: string;
  organization: string;
  serialNumber: string;
  fingerprintSha256: string;
  algorithm: string;
  validFrom: string;
  validUntil: string;
  certificatePem: string;
}

export interface PkiCertificateHistoryItem extends PkiCertificateInfo {
  id: number;
  slug: string;
  isActive: boolean;
  createdAt: string;
}

export interface CodVerificationResult {
  valid: boolean;
  computedHashMatch: boolean;
  certificateCode: string;
  dispositionCode: string;
  targetType: 'DOCUMENT' | 'VAULT_FILE' | string;
  targetUid: string;
  targetTitle: string;
  departmentCode: string;
  status: string;
  reason: string;
  firstApproverName: string;
  firstApproverEmail: string;
  firstApprovedAt: string | null;
  secondApproverName: string;
  secondApproverEmail: string;
  secondApprovedAt: string | null;
  destroyedAt: string | null;
  certificateHash: string;
}

export interface AuditCompliancePackEvent {
  id: number;
  documentId: number | null;
  templateCode: string | null;
  action: string;
  actorName: string;
  actorEmail: string;
  details: unknown;
  prevHash: string;
  entryHash: string;
  createdAt: string;
}

export interface AuditCompliancePack {
  exportedAt: string;
  hospitalName: string;
  chainVerification: AuditChainVerification;
  totalEvents: number;
  events: AuditCompliancePackEvent[];
}

export type BulkVaultActionType =
  | 'ADD_TAGS'
  | 'SET_LEGAL_HOLD'
  | 'RELEASE_LEGAL_HOLD'
  | 'ROUTE_TO_ROLE';

export interface BulkVaultActionResult {
  action: BulkVaultActionType;
  requestedCount: number;
  updatedIds: number[];
  skippedIds: number[];
  createdTaskCount: number;
}

export type PatientDossierEntryKind = 'DOCUMENT' | 'VAULT_FILE' | 'DEFICIENCY' | 'BINDER';

export interface PatientDossierTimelineItem {
  entryKey: string;
  kind: PatientDossierEntryKind;
  id: number;
  uid: string;
  title: string;
  subtitle: string;
  departmentCode: string;
  status: string;
  timestamp: string;
  legalHold?: boolean;
  ocrStatus?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  priority?: string;
  isOverdue?: boolean;
  tags?: string[];
  verificationCode?: string;
}

export interface PatientChartDossier {
  mrn: string;
  counts: {
    total: number;
    documents: number;
    vaultFiles: number;
    openDeficiencies: number;
    overdueDeficiencies: number;
    binders: number;
    legalHolds: number;
  };
  timeline: PatientDossierTimelineItem[];
  deficiencies: ChartDeficiencyRecord[];
}
