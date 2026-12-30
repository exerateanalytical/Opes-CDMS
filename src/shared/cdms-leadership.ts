/**
 * @module shared/cdms-leadership
 *
 * Pure shared definitions, regulatory pack catalogs, SLA/routing evaluators,
 * redaction checklists, and executive impact calculators for the OPES CDMS
 * Compliance & Leadership Command Center. Zero EMR bloat—pure clinical
 * document governance, portability, audit defense, and interoperability.
 */

export type AccreditationFrameworkCode =
  | 'JCI'
  | 'ISO_15189'
  | 'MOH_MINSANTE'
  | 'WHO_PATIENT_SAFETY'
  | 'MALPRACTICE_DEFENSE';

export interface AccreditationFrameworkDef {
  code: AccreditationFrameworkCode;
  label: string;
  shortLabel: string;
  description: string;
  badgeColor: string;
  requiredSections: string[];
}

export const ACCREDITATION_FRAMEWORKS: AccreditationFrameworkDef[] = [
  {
    code: 'JCI',
    label: 'JCI Hospital Accreditation',
    shortLabel: 'JCI',
    description: 'Informed consents, surgical safety checklists, handover attestations, and co-sign audit trails.',
    badgeColor: 'bg-teal-100 text-teal-800 border-teal-200',
    requiredSections: ['Patient Identification', 'Informed Consent', 'Universal Protocol', 'Discharge Summary'],
  },
  {
    code: 'ISO_15189',
    label: 'ISO 15189 Quality & Laboratory Governance',
    shortLabel: 'ISO 15189',
    description: 'Controlled SOP revisions, chain-of-custody logs, non-conformity reviews, and approval stamps.',
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    requiredSections: ['Document Control', 'Calibration & QC', 'Staff Competency', 'Audit Chain'],
  },
  {
    code: 'MOH_MINSANTE',
    label: 'Ministry of Health / MINSANTE Audit',
    shortLabel: 'MOH / MINSANTE',
    description: 'Statutory clinical registers, notifiable disease notifications, birth/death certificates, and seals.',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    requiredSections: ['Statutory Registers', 'Certificates & Seals', 'Notifiable Reporting', 'Retention Status'],
  },
  {
    code: 'WHO_PATIENT_SAFETY',
    label: 'WHO Patient Safety Core Pack',
    shortLabel: 'WHO Safety',
    description: 'Surgical safety, hand hygiene, medication reconciliation, and adverse event documentation.',
    badgeColor: 'bg-sky-100 text-sky-800 border-sky-200',
    requiredSections: ['Surgical Safety', 'Incident Logs', 'Consent Verification', 'Risk Controls'],
  },
  {
    code: 'MALPRACTICE_DEFENSE',
    label: 'Legal & Malpractice Defense Bundle',
    shortLabel: 'Legal Defense',
    description: 'Tamper-evident chronological chart packet with SHA-256 hashes, legal holds, and version diffs.',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-200',
    requiredSections: ['Document Snapshots', 'Version History', 'Share & Access Logs', 'Legal Hold Proof'],
  },
];

export interface RegulatoryTemplatePack {
  packCode: string;
  title: string;
  authority: string;
  latestVersion: string;
  previousVersion: string;
  summary: string;
  departmentCodes: string[];
  formCount: number;
  highlightChanges: string[];
  keyForms: string[];
}

export const REGULATORY_TEMPLATE_PACKS: RegulatoryTemplatePack[] = [
  {
    packCode: 'WHO-SAFE-SURG-2026',
    title: 'WHO Surgical Safety & Infection Control Pack',
    authority: 'World Health Organization',
    latestVersion: '2026.2',
    previousVersion: '2025.4',
    summary: 'Sign-in / Time-out / Sign-out checklists, perioperative consent, and IPC audit logs.',
    departmentCodes: ['SURG', 'ANES', 'ICU', 'IPC'],
    formCount: 28,
    highlightChanges: [
      'Added antimicrobial prophylaxis timing confirmation field before incision',
      'Aligned blood loss escalation threshold with WHO 2026 guidance',
      'Updated translated bilingual witness attestation block',
    ],
    keyForms: ['Surgical Safety Checklist', 'Pre-Operative Informed Consent', 'Anesthesia Evaluation', 'IPC Hand Hygiene Audit'],
  },
  {
    packCode: 'JCI-CONSENT-8E',
    title: 'JCI 8th Edition Consent, Handover & Rights Pack',
    authority: 'Joint Commission International',
    latestVersion: '8.1.0',
    previousVersion: '8.0.0',
    summary: 'Patient rights disclosures, high-risk procedure consent, and structured SBAR handover sheets.',
    departmentCodes: ['GEN', 'SURG', 'ER', 'OBG'],
    formCount: 34,
    highlightChanges: [
      'Added mandatory interpreter/translator signature block when language differs',
      'Added two-identifier read-back verification checkbox prior to final sign-off',
      'Tightened SLA metadata tag to 2 hours for high-risk procedural consents',
    ],
    keyForms: ['High-Risk Procedure Consent', 'Patient & Family Rights', 'Blood Transfusion Consent', 'AMA Discharge Form'],
  },
  {
    packCode: 'ISO-15189-QMS-2026',
    title: 'ISO 15189:2022 Medical Laboratory Governance Pack',
    authority: 'ISO / Quality Management',
    latestVersion: '2026.1',
    previousVersion: '2024.3',
    summary: 'Controlled document registers, specimen rejection notices, CAPA logs, and proficiency records.',
    departmentCodes: ['LAB', 'PATH', 'QA'],
    formCount: 22,
    highlightChanges: [
      'Added critical-value read-back timestamp field for statutory reporting',
      'Added external quality assessment (EQA) discrepancy sign-off block',
      'Updated retention tag default to 10 years for pathology reports',
    ],
    keyForms: ['Specimen Rejection Report', 'CAPA Investigation Form', 'Critical Value Read-Back Log', 'Analyzer QC Record'],
  },
  {
    packCode: 'MINSANTE-NAT-2026',
    title: 'National Health Ministry & Insurance Forms Pack',
    authority: 'MOH / MINSANTE Standard',
    latestVersion: '2026.3',
    previousVersion: '2025.2',
    summary: 'Bilingual statutory registers, medical certificates, IDSR reporting sheets, and insurer claim covers.',
    departmentCodes: ['HIM', 'GEN', 'OPD', 'MAT'],
    formCount: 41,
    highlightChanges: [
      'Refreshed bilingual EN/FR certificate seal layout with QR verification slot',
      'Added national health ID cross-reference field for referral portability',
      'Standardized insurance pre-authorization attachment checklist',
    ],
    keyForms: ['Medical Certificate', 'Birth Notification', 'Death Certificate', 'Insurance Pre-Auth Cover Sheet'],
  },
  {
    packCode: 'MAT-NEWBORN-SAFETY-2026',
    title: 'Maternal, Perinatal & Newborn Safety Pack',
    authority: 'WHO / FIGO / UNICEF',
    latestVersion: '2026.1',
    previousVersion: '2025.1',
    summary: 'Labour care guides, postpartum hemorrhage bundles, neonatal ID tags, and discharge counseling.',
    departmentCodes: ['MAT', 'OBG', 'NICU', 'PEDS'],
    formCount: 19,
    highlightChanges: [
      'Replaced legacy partograph block with WHO Labour Care Guide thresholds',
      'Added newborn wristband verification photo/witness field',
      'Added postpartum danger-sign patient handout acknowledgement',
    ],
    keyForms: ['Labour Care Guide', 'PPH Response Checklist', 'Newborn Identification Record', 'Postpartum Discharge Sheet'],
  },
];

export interface RedactionCheckItem {
  key: string;
  label: string;
  checked: boolean;
}

export const DEFAULT_ROI_REDACTION_ITEMS: RedactionCheckItem[] = [
  {key: 'patient_id_verified', label: 'Requester identity & authorization form verified', checked: false},
  {key: 'third_party_names', label: 'Third-party / family member PII redacted where required', checked: false},
  {key: 'sensitive_psych_hiv', label: 'Protected behavioral health / HIV / substance notes screened', checked: false},
  {key: 'minor_consent', label: 'Minor / guardianship authority confirmed (if applicable)', checked: false},
  {key: 'billing_account_mask', label: 'Internal billing & banking account identifiers masked', checked: false},
];

export const REFERRAL_STATUS_LABELS: Record<string, string> = {
  SENT: 'Sent · Awaiting Receipt',
  VIEWED: 'Viewed by Receiving Clinic',
  ACKNOWLEDGED: 'Receipt Acknowledged',
  REVOKED: 'Revoked',
  EXPIRED: 'Expired',
};

export const BRIDGE_STATUS_LABELS: Record<string, string> = {
  RECEIVED: 'Received · Unsealed',
  SEALED: 'QR Sealed & Verified',
  LINKED: 'Linked to Record',
  PUSHED_BACK: 'Pushed Back to EMR',
  REJECTED: 'Rejected',
};

export interface RoutingRuleMatchInput {
  departmentCode: string;
  documentType: string;
  riskLevel?: string;
}

export interface RoutingRuleLike {
  departmentCode: string;
  documentType: string;
  riskLevel: string;
  priority: number;
  isActive: boolean;
}

/**
 * Determines whether a conditional routing rule applies to a clinical document.
 */
export function doesRoutingRuleMatch(
  rule: RoutingRuleLike,
  input: RoutingRuleMatchInput,
): boolean {
  if (!rule.isActive) return false;
  const dept = (rule.departmentCode || 'ALL').trim().toUpperCase();
  const docType = (rule.documentType || 'ALL').trim().toUpperCase();
  const risk = (rule.riskLevel || 'ANY').trim().toUpperCase();
  const targetDept = (input.departmentCode || '').trim().toUpperCase();
  const targetType = (input.documentType || '').trim().toUpperCase();
  const targetRisk = (input.riskLevel || 'STANDARD').trim().toUpperCase();

  if (dept !== 'ALL' && dept !== targetDept) return false;
  if (docType !== 'ALL' && docType !== targetType) return false;
  if (risk !== 'ANY' && risk !== targetRisk) return false;
  return true;
}

/**
 * Picks the highest-priority active escalation rule (lowest priority number wins).
 */
export function pickEffectiveRoutingRule<T extends RoutingRuleLike>(
  rules: T[],
  input: RoutingRuleMatchInput,
): T | null {
  const matches = rules.filter((r) => doesRoutingRuleMatch(r, input));
  if (matches.length === 0) return null;
  return matches.sort((a, b) => a.priority - b.priority)[0] ?? null;
}

/**
 * Evaluates SLA health given creation timestamp and SLA hour budget.
 */
export function computeSlaStatus(
  createdAtIso: string,
  slaHours: number,
  nowMs = Date.now(),
): {status: 'ON_TRACK' | 'AT_RISK' | 'BREACHED'; elapsedHours: number; remainingHours: number} {
  const createdMs = Date.parse(createdAtIso);
  if (Number.isNaN(createdMs) || slaHours <= 0) {
    return {status: 'ON_TRACK', elapsedHours: 0, remainingHours: Math.max(0, slaHours)};
  }
  const elapsedHours = Math.max(0, (nowMs - createdMs) / (1000 * 60 * 60));
  const remainingHours = slaHours - elapsedHours;
  if (remainingHours < 0) {
    return {status: 'BREACHED', elapsedHours: round1(elapsedHours), remainingHours: round1(remainingHours)};
  }
  if (remainingHours <= Math.max(1, slaHours * 0.25)) {
    return {status: 'AT_RISK', elapsedHours: round1(elapsedHours), remainingHours: round1(remainingHours)};
  }
  return {status: 'ON_TRACK', elapsedHours: round1(elapsedHours), remainingHours: round1(remainingHours)};
}

/**
 * Estimates paper pages saved and clinician/admin hours reclaimed from digital CDMS workflows.
 * Conservative industry benchmarks: 3.5 pages/doc, 6.5 min/signed doc, 18 min/digital referral.
 */
export function computePaperAndHoursSaved(input: {
  digitalDocuments: number;
  finalizedDocuments: number;
  referralPackets: number;
  roiFulfilled: number;
}): {paperPagesSaved: number; adminHoursSaved: number; estimatedCostSavedUsd: number} {
  const paperPagesSaved = Math.round(
    Math.max(0, input.digitalDocuments) * 3.5 +
      Math.max(0, input.referralPackets) * 8 +
      Math.max(0, input.roiFulfilled) * 14,
  );
  const minutesSaved =
    Math.max(0, input.finalizedDocuments) * 6.5 +
    Math.max(0, input.referralPackets) * 18 +
    Math.max(0, input.roiFulfilled) * 25;
  const adminHoursSaved = round1(minutesSaved / 60);
  // Conservative $0.08/page printing+filing + $12/hr blended admin cost
  const estimatedCostSavedUsd = Math.round(paperPagesSaved * 0.08 + adminHoursSaved * 12);
  return {paperPagesSaved, adminHoursSaved, estimatedCostSavedUsd};
}

/**
 * Counts completed items in an ROI redaction checklist.
 */
export function summarizeRedactionChecklist(items: RedactionCheckItem[]): {
  done: number;
  total: number;
  allComplete: boolean;
} {
  const total = items.length;
  const done = items.filter((item) => item.checked).length;
  return {done, total, allComplete: total > 0 && done === total};
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export interface PacketFormSummaryInput {
  id: number;
  uid: string;
  title: string;
  templateCode: string;
  status: string;
  patientName: string;
  patientMrn: string;
  patientDob?: string;
  requiresCosign?: boolean;
  cosignedAt?: string | null;
  formData?: Record<string, unknown>;
}

export interface PacketValidationIssue {
  severity: 'ERROR' | 'WARNING';
  code: 'MRN_MISMATCH' | 'NAME_MISMATCH' | 'DOB_MISMATCH' | 'UNSIGNED_DOCUMENT' | 'MISSING_COSIGN';
  documentUid: string;
  message: string;
}

/**
 * Validates identity consistency and signature completeness across linked forms
 * in a Visit Packet, and returns a merged autofill map from populated fields.
 */
export function validateVisitPacketConsistency(docs: PacketFormSummaryInput[]): {
  valid: boolean;
  issues: PacketValidationIssue[];
  autofill: Record<string, unknown>;
} {
  const issues: PacketValidationIssue[] = [];
  const autofill: Record<string, unknown> = {};
  if (docs.length === 0) return {valid: true, issues, autofill};

  const baselineMrn = docs.find((d) => d.patientMrn?.trim())?.patientMrn?.trim().toUpperCase() || '';
  const baselineName = docs.find((d) => d.patientName?.trim())?.patientName?.trim().toLowerCase() || '';
  const baselineDob = docs.find((d) => d.patientDob?.trim())?.patientDob?.trim() || '';

  for (const doc of docs) {
    const mrn = (doc.patientMrn || '').trim().toUpperCase();
    const name = (doc.patientName || '').trim().toLowerCase();
    const dob = (doc.patientDob || '').trim();

    if (baselineMrn && mrn && mrn !== baselineMrn) {
      issues.push({
        severity: 'ERROR',
        code: 'MRN_MISMATCH',
        documentUid: doc.uid,
        message: `${doc.uid} MRN (${mrn}) does not match packet MRN (${baselineMrn}).`,
      });
    }
    if (baselineName && name && name !== baselineName) {
      issues.push({
        severity: 'WARNING',
        code: 'NAME_MISMATCH',
        documentUid: doc.uid,
        message: `${doc.uid} patient name differs from the primary packet form.`,
      });
    }
    if (baselineDob && dob && dob !== baselineDob) {
      issues.push({
        severity: 'ERROR',
        code: 'DOB_MISMATCH',
        documentUid: doc.uid,
        message: `${doc.uid} DOB (${dob}) does not match packet DOB (${baselineDob}).`,
      });
    }
    if (doc.status !== 'FINALIZED' && doc.status !== 'VOIDED') {
      issues.push({
        severity: 'WARNING',
        code: 'UNSIGNED_DOCUMENT',
        documentUid: doc.uid,
        message: `${doc.uid} (${doc.title}) is still ${doc.status}.`,
      });
    }
    if (doc.requiresCosign && !doc.cosignedAt && doc.status !== 'VOIDED') {
      issues.push({
        severity: 'ERROR',
        code: 'MISSING_COSIGN',
        documentUid: doc.uid,
        message: `${doc.uid} requires attending co-signature before filing.`,
      });
    }
    for (const [k, v] of Object.entries(doc.formData ?? {})) {
      if (v !== null && v !== undefined && String(v).trim() !== '' && !(k in autofill)) {
        autofill[k] = v;
      }
    }
  }

  return {
    valid: !issues.some((i) => i.severity === 'ERROR'),
    issues,
    autofill,
  };
}

