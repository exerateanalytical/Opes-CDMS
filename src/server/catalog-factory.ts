import type {DocumentTypeCode, TemplateSchema, TemplateSection} from '../shared/types.ts';
import type {SeedDepartment, SeedTemplate} from './catalog-data.ts';
import {PATIENT_BANNER_FULL} from './catalog-part-1.ts';

export const EXTENDED_DEPARTMENTS: SeedDepartment[] = [
  {code: 'NOTES', name: "Doctors' Notes & Rounds", description: 'SOAP notes, progress notes, ward rounds, cross-cover, admission, transfer, family conference, and addendum notes.', floorWing: 'All Clinical Units', sortOrder: 1},
  {code: 'ER', name: 'Emergency Medicine', description: 'Triage, acute resuscitation, trauma activation, chest pain, stroke, and emergency admission records.', floorWing: 'Ground Floor · East Wing', sortOrder: 2},
  {code: 'SURG', name: 'Surgery & Perioperative', description: 'Surgical consents, WHO safety checklists, operative reports, wound logs, and discharge instructions.', floorWing: 'Level 3 · North Block', sortOrder: 3},
  {code: 'ANES', name: 'Anesthesiology & Pain', description: 'Pre-anesthesia evaluations, airway logs, regional blocks, sedation charts, and acute pain rounds.', floorWing: 'Level 3 · Perioperative', sortOrder: 4},
  {code: 'ICU', name: 'Intensive Care Unit', description: 'Critical care daily flowsheets, ventilator charts, sedation/delirium tools, and intensivist notes.', floorWing: 'Level 4 · West Wing', sortOrder: 5},
  {code: 'IM', name: 'Internal Medicine', description: 'Comprehensive H&P assessments, inpatient consults, chronic disease plans, and discharge summaries.', floorWing: 'Level 5 · Central Tower', sortOrder: 6},
  {code: 'NURS', name: 'Nursing & Inpatient Care', description: 'Nursing admissions, MAR charts, SBAR handovers, fall/skin/wound tracking, and care plans.', floorWing: 'Levels 2–6 · All Wards', sortOrder: 7},
  {code: 'CARD', name: 'Cardiology & Vascular', description: '12-lead ECG, echocardiography, cath lab, Holter, heart failure, and anticoagulation records.', floorWing: 'Level 4 · East Wing', sortOrder: 8},
  {code: 'RESP', name: 'Pulmonology & Respiratory', description: 'Pulmonary function, bronchoscopy, sleep studies, ABG logs, and asthma/COPD management forms.', floorWing: 'Level 4 · Central', sortOrder: 9},
  {code: 'NEUR', name: 'Neurology & Stroke', description: 'NIHSS stroke scales, EEG, lumbar puncture, seizure logs, and neuro-rehabilitation assessments.', floorWing: 'Level 5 · North Wing', sortOrder: 10},
  {code: 'GAST', name: 'Gastroenterology & Endoscopy', description: 'EGD/colonoscopy reports, bowel prep checklists, liver clinic records, and GI bleeding protocols.', floorWing: 'Level 3 · East Wing', sortOrder: 11},
  {code: 'NEPH', name: 'Nephrology & Dialysis', description: 'Hemodialysis/PD flowsheets, vascular access logs, transplant follow-up, and CKD clinic records.', floorWing: 'Level 2 · West Wing', sortOrder: 12},
  {code: 'ENDO', name: 'Endocrinology & Diabetes', description: 'Insulin titration charts, DKA/HHS protocols, thyroid clinic notes, and metabolic assessments.', floorWing: 'Level 5 · East Wing', sortOrder: 13},
  {code: 'ONCO', name: 'Oncology & Hematology', description: 'Chemotherapy orders, staging reports, infusion monitoring, neutropenia, and palliative records.', floorWing: 'Level 6 · Cancer Center', sortOrder: 14},
  {code: 'ID', name: 'Infectious Disease & IPC', description: 'Antimicrobial stewardship, isolation checklists, outbreak tracing, HIV/TB clinic, and sepsis bundles.', floorWing: 'Level 6 · West Wing', sortOrder: 15},
  {code: 'PEDS', name: 'Pediatrics & Neonatology', description: 'Newborn Apgar records, NICU charts, growth monitoring, developmental screens, and vaccines.', floorWing: 'Level 2 · Family Pavilion', sortOrder: 16},
  {code: 'OBGYN', name: 'Obstetrics & Gynecology', description: 'Labor & delivery partograms, prenatal assessments, postpartum care, and gynecologic procedures.', floorWing: 'Level 2 · Maternity Wing', sortOrder: 17},
  {code: 'ORTHO', name: 'Orthopedics & Rehab', description: 'Fracture immobilization, PT/OT evaluations, joint arthroplasty pathways, and gait charts.', floorWing: 'Level 3 · Rehab Wing', sortOrder: 18},
  {code: 'PSYCH', name: 'Psychiatry & Behavioral Health', description: 'Mental status exams, suicide/violence risk screens, capacity evaluations, and therapy notes.', floorWing: 'Level 6 · South Pavilion', sortOrder: 19},
  {code: 'ENT', name: 'ENT, Dental & Ophthalmology', description: 'Audiology, slit-lamp, dental charting, airway endoscopy, and specialty outpatient procedure forms.', floorWing: 'Level 2 · Specialty Suites', sortOrder: 20},
  {code: 'LAB', name: 'Laboratory & Pathology', description: 'Diagnostic requisitions, hematology/chemistry/pathology reports, and blood bank records.', floorWing: 'Level 1 · Diagnostic Hub', sortOrder: 21},
  {code: 'RAD', name: 'Radiology & Imaging', description: 'Imaging orders with MRI/contrast safety screens, structured reports, and intervention logs.', floorWing: 'Level 1 · Imaging Suite', sortOrder: 22},
  {code: 'PHARM', name: 'Pharmacy & Therapeutics', description: 'Discharge prescriptions, medication reconciliation, ADR reports, and controlled drug registers.', floorWing: 'Ground Floor · Central', sortOrder: 23},
  {code: 'ADMIN', name: 'Health Info, Quality & Legal', description: 'Release of information, advance directives, AMA refusals, certificates, safety, and billing forms.', floorWing: 'Ground Floor · Atrium', sortOrder: 24},
];

function buildSpecialtySchema(
  deptName: string,
  title: string,
  docType: DocumentTypeCode,
  focusTopic: string,
): TemplateSchema {
  const banner = `${deptName} · ${title}`;
  const footerNote = `Official ${deptName} clinical record (${focusTopic}). Retain per institutional policy.`;

  if (docType === 'NOTE') {
    const sections: TemplateSection[] = [
      PATIENT_BANNER_FULL,
      {
        id: 'note-header',
        title: 'Encounter Metadata & Service Details',
        columns: 4,
        fields: [
          {key: 'note_date', label: 'Note Date', type: 'date', required: true},
          {key: 'note_time', label: 'Note Time', type: 'time', required: true},
          {key: 'note_author_role', label: 'Clinician Role', type: 'select', options: ['Attending Physician', 'Consultant', 'Fellow', 'Resident', 'Registrar', 'Medical Officer', 'NP / PA']},
          {key: 'note_setting', label: 'Care Setting', type: 'select', options: ['Inpatient Ward', 'ICU / High Dependency', 'Emergency Dept', 'Outpatient Clinic', 'Day Unit', 'Telemedicine']},
          {key: 'reason_visit', label: `Primary Focus / Reason (${focusTopic})`, type: 'text', span: 4, required: true},
        ],
      },
      {
        id: 'soap-so',
        title: 'Subjective & Objective Findings',
        columns: 2,
        fields: [
          {key: 'subjective', label: 'S — Subjective (Symptoms, Interval Events, Patient Concerns)', type: 'textarea', rows: 4, span: 2, required: true},
          {key: 'vitals', label: 'Current Vital Signs', type: 'vitals_grid', span: 2},
          {key: 'physical_exam', label: `O — Objective Focused Physical Exam (${focusTopic})`, type: 'textarea', rows: 3, span: 2},
          {key: 'labs_imaging', label: 'Pertinent Labs, Cultures, ECG & Imaging Reviewed', type: 'textarea', rows: 2, span: 2},
        ],
      },
      {
        id: 'soap-ap',
        title: 'Assessment, Plan & Physician Authentication',
        columns: 2,
        fields: [
          {key: 'assessment', label: 'A — Assessment, Working Diagnoses (ICD-10) & Differential', type: 'textarea', rows: 3, span: 2, required: true},
          {key: 'plan', label: 'P — Plan (Diagnostics, Medications, Consults, Monitoring, Disposition)', type: 'textarea', rows: 4, span: 2, required: true},
          {key: 'code_status', label: 'Code Status Verified', type: 'select', options: ['Full Code', 'DNR', 'DNR / DNI', 'Comfort Measures']},
          {key: 'followup_target', label: 'Next Review / Follow-Up Target', type: 'text'},
          {key: 'physician_sig', label: 'Physician Signature, Credentials & License', type: 'signature', span: 2, required: true},
        ],
      },
    ];
    return {hospitalBanner: banner, sections, footerNote};
  }

  if (docType === 'CONSENT') {
    const sections: TemplateSection[] = [
      PATIENT_BANNER_FULL,
      {
        id: 'consent-scope',
        title: 'Procedure / Intervention & Informed Disclosure',
        columns: 3,
        fields: [
          {key: 'intervention_name', label: `Proposed ${focusTopic}`, type: 'text', span: 3, required: true},
          {key: 'laterality', label: 'Site / Laterality', type: 'select', options: ['Not Applicable', 'Right', 'Left', 'Bilateral', 'Midline']},
          {key: 'planned_date', label: 'Planned Date', type: 'date'},
          {key: 'clinician_name', label: 'Explaining Clinician', type: 'text'},
          {key: 'indication', label: 'Clinical Indication & Diagnosis', type: 'textarea', rows: 2, span: 3, required: true},
          {key: 'benefits', label: 'Expected Benefits', type: 'textarea', rows: 2, span: 3},
          {key: 'risks', label: 'Material Risks, Side Effects & Possible Complications', type: 'textarea', rows: 3, span: 3, required: true},
          {key: 'alternatives', label: 'Alternatives & Risks of Declining', type: 'textarea', rows: 2, span: 3},
        ],
      },
      {
        id: 'consent-checks',
        title: 'Patient Authorizations',
        columns: 1,
        fields: [
          {key: 'chk_understood', label: 'I understand the nature, purpose, benefits, risks, and alternatives explained to me.', type: 'checkbox'},
          {key: 'chk_questions', label: 'I had the opportunity to ask questions and all questions were answered satisfactorily.', type: 'checkbox'},
          {key: 'chk_sedation', label: 'I consent to clinically indicated analgesia, sedation, or local/regional anesthesia.', type: 'checkbox'},
          {key: 'chk_specimens', label: 'I authorize necessary laboratory or pathological testing of obtained samples.', type: 'checkbox'},
          {key: 'interpreter', label: 'Interpreter Name / ID (if utilized)', type: 'text'},
        ],
      },
      {
        id: 'consent-sigs',
        title: 'Signatures & Witness Verification',
        columns: 2,
        fields: [
          {key: 'patient_sig', label: 'Patient / Guardian Signature', type: 'signature', required: true},
          {key: 'clinician_sig', label: 'Provider Signature', type: 'signature', required: true},
          {key: 'witness_sig', label: 'Independent Witness Signature', type: 'signature', span: 2, required: true},
        ],
      },
    ];
    return {hospitalBanner: banner, sections, footerNote};
  }

  if (docType === 'CHECKLIST') {
    const sections: TemplateSection[] = [
      PATIENT_BANNER_FULL,
      {
        id: 'chk-meta',
        title: 'Verification Session Details',
        columns: 3,
        fields: [
          {key: 'check_date', label: 'Date', type: 'date', required: true},
          {key: 'check_time', label: 'Time Started', type: 'time', required: true},
          {key: 'unit_location', label: 'Unit / Room / Bay', type: 'text'},
        ],
      },
      {
        id: 'chk-pre',
        title: `Pre-Action Safety Verification (${focusTopic})`,
        columns: 1,
        fields: [
          {key: 'pre_1', label: 'Two patient identifiers confirmed against wristband and active record', type: 'checklist_row'},
          {key: 'pre_2', label: 'Indication, allergy profile, and contraindications reviewed with team', type: 'checklist_row'},
          {key: 'pre_3', label: 'Written consent verified where clinically or legally required', type: 'checklist_row'},
          {key: 'pre_4', label: 'Equipment, supplies, sterile indicators, and emergency backup ready', type: 'checklist_row'},
        ],
      },
      {
        id: 'chk-intra',
        title: 'Execution & Post-Action Verification',
        columns: 1,
        fields: [
          {key: 'intra_1', label: 'Standard infection prevention and PPE protocols followed throughout', type: 'checklist_row'},
          {key: 'intra_2', label: 'Continuous physiological monitoring maintained and documented', type: 'checklist_row'},
          {key: 'post_1', label: 'Patient tolerated procedure/care; post-action vitals and comfort verified', type: 'checklist_row'},
          {key: 'post_2', label: 'Documentation completed, specimens labeled, and handoff communicated', type: 'checklist_row'},
          {key: 'exceptions_note', label: 'Deviations / Exceptions / Action Taken', type: 'textarea', rows: 2},
        ],
      },
      {
        id: 'chk-sigs',
        title: 'Dual Verification Sign-Off',
        columns: 2,
        fields: [
          {key: 'lead_sig', label: 'Primary Clinician Signature', type: 'signature', required: true},
          {key: 'verify_sig', label: 'Verifier / Observer Signature', type: 'signature'},
        ],
      },
    ];
    return {hospitalBanner: banner, sections, footerNote};
  }

  if (docType === 'ORDER') {
    const sections: TemplateSection[] = [
      PATIENT_BANNER_FULL,
      {
        id: 'ord-meta',
        title: 'Order Priority & Clinical Indication',
        columns: 4,
        fields: [
          {key: 'order_date', label: 'Order Date', type: 'date', required: true},
          {key: 'order_time', label: 'Order Time', type: 'time', required: true},
          {key: 'priority', label: 'Priority', type: 'select', options: ['Routine', 'Urgent', 'STAT (Immediate)'], required: true},
          {key: 'ordering_dept', label: 'Ordering Unit', type: 'text'},
          {key: 'indication', label: `Clinical Indication / ICD-10 (${focusTopic})`, type: 'text', span: 4, required: true},
          {key: 'specific_request', label: 'Detailed Order Specifications / Parameters / Frequency', type: 'textarea', rows: 3, span: 4, required: true},
        ],
      },
      {
        id: 'ord-safety',
        title: 'Safety Screening & Execution Tracking',
        columns: 2,
        fields: [
          {key: 'chk_allergy', label: 'Allergies & drug/contrast interactions verified', type: 'checkbox'},
          {key: 'chk_renal', label: 'Renal / hepatic / weight dosing checked', type: 'checkbox'},
          {key: 'chk_prep', label: 'Patient preparation / NPO / consent complete', type: 'checkbox', span: 2},
          {key: 'special_instructions', label: 'Special Precautions, Transport or Specimen Handling', type: 'textarea', rows: 2, span: 2},
          {key: 'ordering_sig', label: 'Ordering Provider Signature & License', type: 'signature', required: true},
          {key: 'executor_sig', label: 'Received / Completed By (Time & Initials)', type: 'signature'},
        ],
      },
    ];
    return {hospitalBanner: banner, sections, footerNote};
  }

  if (docType === 'REPORT') {
    const sections: TemplateSection[] = [
      PATIENT_BANNER_FULL,
      {
        id: 'rep-meta',
        title: 'Study / Event Metadata',
        columns: 4,
        fields: [
          {key: 'report_date', label: 'Date Performed', type: 'date', required: true},
          {key: 'report_time', label: 'Time Performed', type: 'time'},
          {key: 'accession_ref', label: 'Accession / Case Ref #', type: 'text'},
          {key: 'urgency', label: 'Urgency', type: 'select', options: ['Routine', 'Urgent', 'Critical / STAT']},
          {key: 'indication', label: 'Clinical Indication / History', type: 'text', span: 4, required: true},
          {key: 'technique', label: `Technique / Method / Protocol (${focusTopic})`, type: 'textarea', rows: 2, span: 4},
        ],
      },
      {
        id: 'rep-findings',
        title: 'Findings, Measurements & Interpretation',
        columns: 2,
        fields: [
          {key: 'findings', label: 'Detailed Structured Findings', type: 'textarea', rows: 5, span: 2, required: true},
          {key: 'impression', label: 'Impression / Conclusion', type: 'textarea', rows: 3, span: 2, required: true},
          {key: 'recommendations', label: 'Recommendations & Follow-Up Interval', type: 'textarea', rows: 2, span: 2},
          {key: 'critical_callback', label: 'Critical Result Notification (Recipient / Date / Time)', type: 'text', span: 2},
          {key: 'author_sig', label: 'Reporting Specialist Signature & License', type: 'signature', span: 2, required: true},
        ],
      },
    ];
    return {hospitalBanner: banner, sections, footerNote};
  }

  if (docType === 'PRESCRIPTION') {
    const sections: TemplateSection[] = [
      PATIENT_BANNER_FULL,
      {
        id: 'rx-meta',
        title: 'Prescription Header',
        columns: 4,
        fields: [
          {key: 'rx_date', label: 'Issue Date', type: 'date', required: true},
          {key: 'rx_expiry', label: 'Valid Until', type: 'date'},
          {key: 'weight_kg', label: 'Dosing Weight (kg)', type: 'number', unit: 'kg'},
          {key: 'diagnosis_icd', label: `Indication / ICD-10 (${focusTopic})`, type: 'text'},
        ],
      },
      {
        id: 'rx-body',
        title: 'Medication Line Items',
        columns: 1,
        fields: [
          {key: 'medications', label: 'Medications (Drug, Dose, Route, Frequency, Quantity / Refills)', type: 'medication_table'},
          {key: 'substitution', label: 'Substitution Policy', type: 'radio', options: ['Generic substitution permitted', 'Dispense as written']},
          {key: 'counseling', label: 'Pharmacist Counseling & Red-Flag Warnings', type: 'textarea', rows: 2},
        ],
      },
      {
        id: 'rx-sigs',
        title: 'Prescriber & Dispensing Verification',
        columns: 2,
        fields: [
          {key: 'license_no', label: 'Prescriber License / Reg #', type: 'text', span: 2, required: true},
          {key: 'prescriber_sig', label: 'Prescriber Signature', type: 'signature', required: true},
          {key: 'pharmacist_sig', label: 'Dispensing Pharmacist Stamp', type: 'signature'},
        ],
      },
    ];
    return {hospitalBanner: banner, sections, footerNote};
  }

  if (docType === 'CHART') {
    const sections: TemplateSection[] = [
      PATIENT_BANNER_FULL,
      {
        id: 'chart-vitals',
        title: `Monitoring Period & Observations (${focusTopic})`,
        columns: 4,
        fields: [
          {key: 'chart_date', label: 'Chart Date', type: 'date', required: true},
          {key: 'shift', label: 'Shift / Interval', type: 'select', options: ['Day (07–15)', 'Evening (15–23)', 'Night (23–07)', '24-Hour Continuous']},
          {key: 'monitoring_freq', label: 'Monitoring Frequency', type: 'select', options: ['Q15 min', 'Q30 min', 'Q1h', 'Q2h', 'Q4h', 'Q6h', 'PRN']},
          {key: 'target_range', label: 'Escalation Trigger / Target', type: 'text'},
          {key: 'vitals', label: 'Bedside Vital Signs', type: 'vitals_grid', span: 4},
        ],
      },
      {
        id: 'chart-grid',
        title: 'Tracked Clinical Parameters & Interventions',
        columns: 1,
        fields: [
          {key: 'medications', label: 'Timed Observations / Infusions / Interventions Log', type: 'medication_table'},
          {key: 'io_summary', label: 'Cumulative Fluid Balance / Trend Summary', type: 'textarea', rows: 2},
          {key: 'escalation_notes', label: 'Abnormal Values, Physician Notifications & Response', type: 'textarea', rows: 2},
          {key: 'nurse_sig', label: 'Responsible Clinician / Nurse Signature', type: 'signature', required: true},
        ],
      },
    ];
    return {hospitalBanner: banner, sections, footerNote};
  }

  if (docType === 'DISCHARGE') {
    const sections: TemplateSection[] = [
      PATIENT_BANNER_FULL,
      {
        id: 'dis-core',
        title: `Discharge Summary (${focusTopic})`,
        columns: 4,
        fields: [
          {key: 'admit_date', label: 'Admission Date', type: 'date', required: true},
          {key: 'discharge_date', label: 'Discharge Date', type: 'date', required: true},
          {key: 'condition', label: 'Condition at Discharge', type: 'select', options: ['Improved', 'Stable', 'Unchanged', 'Transferred', 'Comfort Care']},
          {key: 'destination', label: 'Destination', type: 'select', options: ['Home', 'Home Health', 'Rehab / SNF', 'Transfer', 'Hospice']},
          {key: 'principal_dx', label: 'Principal Diagnosis (ICD-10)', type: 'text', span: 4, required: true},
          {key: 'hospital_course', label: 'Clinical Course, Interventions & Results', type: 'textarea', rows: 4, span: 4, required: true},
          {key: 'medications', label: 'Reconciled Discharge Medications', type: 'medication_table', span: 4},
          {key: 'instructions', label: 'Activity, Diet, Wound & Follow-Up Instructions', type: 'textarea', rows: 3, span: 2},
          {key: 'warning_signs', label: 'Red-Flag Return Precautions', type: 'textarea', rows: 3, span: 2},
          {key: 'physician_sig', label: 'Discharging Physician Signature', type: 'signature', span: 4, required: true},
        ],
      },
    ];
    return {hospitalBanner: banner, sections, footerNote};
  }

  if (docType === 'CERTIFICATE') {
    const sections: TemplateSection[] = [
      PATIENT_BANNER_FULL,
      {
        id: 'cert-body',
        title: 'Official Certification & Verification Statement',
        columns: 3,
        fields: [
          {key: 'issue_date', label: 'Issue Date', type: 'date', required: true},
          {key: 'valid_from', label: 'Effective From', type: 'date'},
          {key: 'valid_to', label: 'Valid Until / Review Date', type: 'date'},
          {key: 'addressed_to', label: 'Addressed To / Institution', type: 'text', span: 2},
          {key: 'serial_no', label: 'Certificate Serial No.', type: 'text'},
          {key: 'statement', label: `Official Attestation (${focusTopic})`, type: 'textarea', rows: 4, span: 3, required: true},
          {key: 'conditions', label: 'Restrictions / Conditions / Remarks', type: 'textarea', rows: 2, span: 3},
          {key: 'license_no', label: 'Issuer License / Registration No.', type: 'text', required: true},
          {key: 'issuer_sig', label: 'Authorized Signature & Official Seal', type: 'signature', span: 2, required: true},
        ],
      },
    ];
    return {hospitalBanner: banner, sections, footerNote};
  }

  // ASSESSMENT & FORM
  const sections: TemplateSection[] = [
    PATIENT_BANNER_FULL,
    {
      id: 'clinical-core',
      title: `${focusTopic} — Intake & Focused Assessment`,
      columns: 3,
      fields: [
        {key: 'eval_date', label: 'Assessment Date', type: 'date', required: true},
        {key: 'eval_time', label: 'Assessment Time', type: 'time'},
        {key: 'priority', label: 'Acuity / Priority', type: 'select', options: ['Routine', 'Priority', 'Urgent', 'Emergent']},
        {key: 'chief_concern', label: 'Chief Concern / Reason for Documentation', type: 'textarea', rows: 2, span: 3, required: true},
        {key: 'vitals', label: 'Vital Signs & Measurements', type: 'vitals_grid', span: 3},
        {key: 'history_details', label: 'Relevant Clinical History & Risk Factors', type: 'textarea', rows: 3, span: 3},
        {key: 'exam_findings', label: `Objective Findings / Functional Status (${focusTopic})`, type: 'textarea', rows: 3, span: 3},
      ],
    },
    {
      id: 'clinical-plan',
      title: 'Evaluation, Actions & Sign-Off',
      columns: 2,
      fields: [
        {key: 'assessment_summary', label: 'Clinical Impression / Working Score / Category', type: 'textarea', rows: 2, span: 2},
        {key: 'action_plan', label: 'Recommended Care Plan, Orders & Follow-Up', type: 'textarea', rows: 3, span: 2},
        {key: 'patient_edu', label: 'Patient / caregiver informed and care plan reviewed', type: 'checkbox'},
        {key: 'handoff_done', label: 'Relevant multidisciplinary team notified', type: 'checkbox'},
        {key: 'clinician_sig', label: 'Clinician Signature, Credentials & License', type: 'signature', span: 2, required: true},
      ],
    },
  ];
  return {hospitalBanner: banner, sections, footerNote};
}

interface DeptSpec {
  code: string;
  name: string;
  topics: string[];
  variants: Array<{suffix: string; type: DocumentTypeCode; category: string; cosign?: boolean; retention?: number}>;
}

const DEPT_SPECS: DeptSpec[] = [
  {
    code: 'NOTES',
    name: "Doctors' Notes & Rounds",
    topics: [
      'SOAP Clinical Progress',
      'Inpatient Admission',
      'Daily Ward Round',
      'Attending Co-Sign',
      'Night Cross-Cover',
      'Emergency Re-Evaluation',
      'Transfer Acceptance',
      'Transfer Handoff',
      'Family Conference',
      'Goals of Care & Serious Illness',
    ],
    variants: [
      {suffix: 'Physician Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Structured Addendum Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Multidisciplinary Round Note', type: 'NOTE', category: 'Clinical Notes', cosign: true},
      {suffix: 'Follow-Up Review Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Escalation & Action Summary', type: 'NOTE', category: 'Clinical Notes', cosign: true},
    ],
  },
  {
    code: 'ER',
    name: 'Emergency Medicine',
    topics: [
      'Chest Pain & ACS Pathway',
      'Acute Stroke Code',
      'Sepsis Bundle',
      'Anaphylaxis & Airway',
      'Major Burn Resuscitation',
      'Toxicology & Overdose',
      'Acute Asthma / COPD',
      'GI Hemorrhage',
      'Minor Laceration & Wound',
      'Head Injury & Concussion',
      'Procedural Sedation',
    ],
    variants: [
      {suffix: 'Rapid Assessment', type: 'ASSESSMENT', category: 'Acute Care'},
      {suffix: "Doctor's Progress Note", type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Safety Checklist', type: 'CHECKLIST', category: 'Critical Care'},
      {suffix: 'Management Order Set', type: 'ORDER', category: 'Acute Care'},
      {suffix: 'Discharge Advice Form', type: 'DISCHARGE', category: 'Legal & Discharge'},
    ],
  },
  {
    code: 'SURG',
    name: 'Surgery & Perioperative',
    topics: [
      'Appendectomy',
      'Cholecystectomy',
      'Hernia Repair',
      'Bowel Resection',
      'Mastectomy',
      'Thyroidectomy',
      'Vascular Access',
      'Chest Tube Insertion',
      'Wound Debridement',
      'Laparotomy',
      'Skin Biopsy & Excision',
      'Amputation',
    ],
    variants: [
      {suffix: 'Informed Consent', type: 'CONSENT', category: 'Perioperative', cosign: true, retention: 20},
      {suffix: 'Pre-Op Checklist', type: 'CHECKLIST', category: 'Perioperative'},
      {suffix: 'Operative Note', type: 'NOTE', category: 'Clinical Notes', cosign: true},
      {suffix: 'Procedure Report', type: 'REPORT', category: 'Perioperative', cosign: true, retention: 20},
      {suffix: 'Post-Op Recovery Form', type: 'FORM', category: 'Perioperative'},
    ],
  },
  {
    code: 'ANES',
    name: 'Anesthesiology & Pain',
    topics: [
      'General Anesthesia',
      'Spinal Anesthesia',
      'Epidural Analgesia',
      'Peripheral Nerve Block',
      'Difficult Airway',
      'Moderate Sedation',
      'PCA Opioid Therapy',
      'Chronic Pain Clinic',
    ],
    variants: [
      {suffix: 'Pre-Procedure Assessment', type: 'ASSESSMENT', category: 'Perioperative'},
      {suffix: 'Informed Consent', type: 'CONSENT', category: 'Perioperative', cosign: true},
      {suffix: 'Intra-Op Monitoring Chart', type: 'CHART', category: 'Perioperative'},
      {suffix: 'Procedure Report', type: 'REPORT', category: 'Perioperative'},
      {suffix: 'Acute Pain Round Note', type: 'NOTE', category: 'Clinical Notes'},
    ],
  },
  {
    code: 'ICU',
    name: 'Intensive Care Unit',
    topics: [
      'Mechanical Ventilation',
      'Vasopressor Titration',
      'CRRT Renal Replacement',
      'Intracranial Pressure',
      'Targeted Temperature',
      'Proning Protocol',
      'Central Line Insertion',
      'Arterial Line Placement',
      'Extubation Readiness',
      'Brain Death Determination',
    ],
    variants: [
      {suffix: '24-Hour Flowsheet', type: 'CHART', category: 'Critical Care'},
      {suffix: 'Bundle Checklist', type: 'CHECKLIST', category: 'Critical Care'},
      {suffix: 'Intensivist Note', type: 'NOTE', category: 'Clinical Notes', cosign: true},
      {suffix: 'Management Order Sheet', type: 'ORDER', category: 'Critical Care'},
      {suffix: 'Procedure Report', type: 'REPORT', category: 'Critical Care', cosign: true},
    ],
  },
  {
    code: 'IM',
    name: 'Internal Medicine',
    topics: [
      'Hypertension Management',
      'Community Pneumonia',
      'Heart Failure Admission',
      'Acute Kidney Injury',
      'Electrolyte Disorder',
      'Deep Vein Thrombosis',
      'Fever of Unknown Origin',
      'Syncope Evaluation',
      'Anemia Workup',
      'Delirium Evaluation',
      'Geriatric Comprehensive',
    ],
    variants: [
      {suffix: 'Admission Assessment', type: 'ASSESSMENT', category: 'Inpatient Care'},
      {suffix: "Doctor's Daily Note", type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Consult Request', type: 'ORDER', category: 'Diagnostics'},
      {suffix: 'Discharge Summary', type: 'DISCHARGE', category: 'Legal & Discharge', cosign: true},
      {suffix: 'Care Plan Form', type: 'FORM', category: 'Inpatient Care'},
    ],
  },
  {
    code: 'NURS',
    name: 'Nursing & Inpatient Care',
    topics: [
      'Pressure Injury Prevention',
      'Falls Prevention Bundle',
      'Catheter Care (CAUTI)',
      'Central Line Care (CLABSI)',
      'Restraint Monitoring',
      'Pain Reassessment',
      'Enteral Feeding Tube',
      'Tracheostomy Care',
      'Wound Measurement',
      'Fluid Balance I/O',
      'Hourly Rounding',
    ],
    variants: [
      {suffix: 'Bedside Flowsheet', type: 'CHART', category: 'Nursing Care'},
      {suffix: 'Safety Checklist', type: 'CHECKLIST', category: 'Nursing Care'},
      {suffix: 'Nursing Assessment', type: 'ASSESSMENT', category: 'Nursing Care'},
      {suffix: 'Shift Handover Form', type: 'FORM', category: 'Nursing Care'},
      {suffix: 'Interdisciplinary Note', type: 'NOTE', category: 'Clinical Notes'},
    ],
  },
  {
    code: 'CARD',
    name: 'Cardiology & Vascular',
    topics: [
      'Coronary Angiography',
      'Pacemaker Implantation',
      'Stress Testing',
      'Holter Monitor',
      'Atrial Fibrillation',
      'Valve Clinic',
      'Heart Failure Titration',
      'Cardioversion',
      'Vascular Doppler',
    ],
    variants: [
      {suffix: 'Diagnostic Report', type: 'REPORT', category: 'Diagnostics'},
      {suffix: 'Procedure Consent', type: 'CONSENT', category: 'Perioperative', cosign: true},
      {suffix: 'Clinic Assessment', type: 'ASSESSMENT', category: 'Cardiology'},
      {suffix: 'Cardiologist Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Requisition Order', type: 'ORDER', category: 'Diagnostics'},
    ],
  },
  {
    code: 'RESP',
    name: 'Pulmonology & Respiratory',
    topics: [
      'Spirometry & PFT',
      'Fiberoptic Bronchoscopy',
      'Thoracentesis',
      'Polysomnography Sleep',
      'Non-Invasive BiPAP',
      'Asthma Action Plan',
      'COPD Exacerbation',
      'Oxygen Therapy Home',
    ],
    variants: [
      {suffix: 'Diagnostic Report', type: 'REPORT', category: 'Diagnostics'},
      {suffix: 'Procedure Consent', type: 'CONSENT', category: 'Perioperative', cosign: true},
      {suffix: 'Respiratory Chart', type: 'CHART', category: 'Critical Care'},
      {suffix: 'Pulmonologist Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Order Form', type: 'ORDER', category: 'Diagnostics'},
    ],
  },
  {
    code: 'NEUR',
    name: 'Neurology & Stroke',
    topics: [
      'NIHSS Stroke Scale',
      'Thrombolysis (tPA/TNK)',
      'Lumbar Puncture',
      'EEG Interpretation',
      'Seizure Observation',
      'Epilepsy Clinic',
      'Parkinson & Movement',
      'Cognitive & Dementia',
    ],
    variants: [
      {suffix: 'Clinical Assessment', type: 'ASSESSMENT', category: 'Neurology'},
      {suffix: 'Neurologist Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Diagnostic Report', type: 'REPORT', category: 'Diagnostics'},
      {suffix: 'Procedure Consent', type: 'CONSENT', category: 'Perioperative', cosign: true},
      {suffix: 'Safety Checklist', type: 'CHECKLIST', category: 'Acute Care'},
    ],
  },
  {
    code: 'GAST',
    name: 'Gastroenterology & Endoscopy',
    topics: [
      'Upper GI Endoscopy (EGD)',
      'Screening Colonoscopy',
      'ERCP Procedure',
      'Liver Biopsy',
      'Paracentesis',
      'Inflammatory Bowel',
      'Hepatitis Clinic',
      'Bowel Prep Verification',
    ],
    variants: [
      {suffix: 'Procedure Consent', type: 'CONSENT', category: 'Perioperative', cosign: true},
      {suffix: 'Endoscopy Report', type: 'REPORT', category: 'Diagnostics'},
      {suffix: 'Safety Checklist', type: 'CHECKLIST', category: 'Perioperative'},
      {suffix: 'GI Progress Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Requisition Order', type: 'ORDER', category: 'Diagnostics'},
    ],
  },
  {
    code: 'NEPH',
    name: 'Nephrology & Dialysis',
    topics: [
      'Hemodialysis Session',
      'Peritoneal Dialysis',
      'AV Fistula Access',
      'Renal Biopsy',
      'CKD Outpatient',
      'Transplant Follow-Up',
      'Electrolyte Replacement',
    ],
    variants: [
      {suffix: 'Treatment Flowsheet', type: 'CHART', category: 'Renal Care'},
      {suffix: 'Procedure Consent', type: 'CONSENT', category: 'Perioperative', cosign: true},
      {suffix: 'Nephrologist Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Clinic Assessment', type: 'ASSESSMENT', category: 'Renal Care'},
      {suffix: 'Order Sheet', type: 'ORDER', category: 'Diagnostics'},
    ],
  },
  {
    code: 'ENDO',
    name: 'Endocrinology & Diabetes',
    topics: [
      'Diabetic Ketoacidosis (DKA)',
      'Insulin Sliding Scale',
      'Glucose Monitoring Log',
      'Thyroid Nodule Clinic',
      'Adrenal Insufficiency',
      'Osteoporosis Screening',
      'Diabetic Foot Exam',
    ],
    variants: [
      {suffix: 'Monitoring Chart', type: 'CHART', category: 'Metabolic Care'},
      {suffix: 'Clinical Assessment', type: 'ASSESSMENT', category: 'Metabolic Care'},
      {suffix: 'Endocrine Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Prescription Sheet', type: 'PRESCRIPTION', category: 'Medication'},
      {suffix: 'Follow-Up Form', type: 'FORM', category: 'Metabolic Care'},
    ],
  },
  {
    code: 'ONCO',
    name: 'Oncology & Hematology',
    topics: [
      'Chemotherapy Protocol',
      'Infusion Reaction',
      'Tumor Board Summary',
      'Bone Marrow Biopsy',
      'Febrile Neutropenia',
      'Radiation Planning',
      'Port-a-Cath Access',
      'Palliative Symptom',
      'Blood Disorder Clinic',
    ],
    variants: [
      {suffix: 'Treatment Order', type: 'ORDER', category: 'Oncology', cosign: true},
      {suffix: 'Informed Consent', type: 'CONSENT', category: 'Perioperative', cosign: true, retention: 20},
      {suffix: 'Oncologist Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Infusion Flowsheet', type: 'CHART', category: 'Oncology'},
      {suffix: 'Clinical Report', type: 'REPORT', category: 'Diagnostics'},
    ],
  },
  {
    code: 'ID',
    name: 'Infectious Disease & IPC',
    topics: [
      'Antimicrobial Stewardship',
      'Isolation Precaution',
      'Tuberculosis Screening',
      'HIV Care & ART',
      'Needlestick Exposure',
      'Outbreak Investigation',
      'Hand Hygiene Audit',
      'Surgical Site Surveillance',
    ],
    variants: [
      {suffix: 'IPC Checklist', type: 'CHECKLIST', category: 'Infection Control'},
      {suffix: 'Clinical Assessment', type: 'ASSESSMENT', category: 'Infectious Disease'},
      {suffix: 'ID Consult Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Reporting Form', type: 'REPORT', category: 'Infection Control'},
      {suffix: 'Tracking Log', type: 'FORM', category: 'Infection Control'},
    ],
  },
  {
    code: 'PEDS',
    name: 'Pediatrics & Neonatology',
    topics: [
      'Well-Child Checkup',
      'NICU Daily Care',
      'Phototherapy Jaundice',
      'Pediatric Asthma',
      'Fever & Sepsis Infant',
      'Growth & Nutrition',
      'Developmental Screen',
      'Pediatric Fluid Calc',
      'School Health Clearance',
      'Discharge Education',
    ],
    variants: [
      {suffix: 'Assessment Form', type: 'ASSESSMENT', category: 'Maternal & Neonatal'},
      {suffix: 'Pediatrician Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Observation Chart', type: 'CHART', category: 'Maternal & Neonatal'},
      {suffix: 'Prescription Sheet', type: 'PRESCRIPTION', category: 'Medication'},
      {suffix: 'Health Certificate', type: 'CERTIFICATE', category: 'Legal & Discharge'},
    ],
  },
  {
    code: 'OBGYN',
    name: 'Obstetrics & Gynecology',
    topics: [
      'Antenatal Follow-Up',
      'High-Risk Pregnancy',
      'Cesarean Delivery',
      'Postpartum Ward Care',
      'Preeclampsia / Eclampsia',
      'Colposcopy Procedure',
      'Cervical Screening',
      'Contraception Counseling',
      'Pelvic Ultrasound',
      'Hysteroscopy',
    ],
    variants: [
      {suffix: 'Clinical Assessment', type: 'ASSESSMENT', category: 'Maternal & Neonatal'},
      {suffix: 'OB/GYN Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Informed Consent', type: 'CONSENT', category: 'Perioperative', cosign: true},
      {suffix: 'Care Flowsheet', type: 'CHART', category: 'Maternal & Neonatal'},
      {suffix: 'Procedure Report', type: 'REPORT', category: 'Diagnostics'},
    ],
  },
  {
    code: 'ORTHO',
    name: 'Orthopedics & Rehab',
    topics: [
      'Total Knee Arthroplasty',
      'Total Hip Arthroplasty',
      'Spine Fusion Pathway',
      'ACL Reconstruction',
      'Rotator Cuff Repair',
      'Occupational Therapy',
      'Speech & Swallow',
      'Prosthetics & Orthotics',
      'Sports Injury Clinic',
    ],
    variants: [
      {suffix: 'Rehab Assessment', type: 'ASSESSMENT', category: 'Rehabilitation'},
      {suffix: 'Clinical Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Safety Checklist', type: 'CHECKLIST', category: 'Perioperative'},
      {suffix: 'Therapy Progress Form', type: 'FORM', category: 'Rehabilitation'},
      {suffix: 'Discharge Rehab Plan', type: 'DISCHARGE', category: 'Legal & Discharge'},
    ],
  },
  {
    code: 'PSYCH',
    name: 'Psychiatry & Behavioral Health',
    topics: [
      'Mental Status Exam',
      'Suicide Risk (C-SSRS)',
      'Substance Withdrawal',
      'Involuntary Hold Review',
      'Psychotherapy Session',
      'Capacity Evaluation',
      'Pediatric Behavioral',
      'Crisis Stabilization',
    ],
    variants: [
      {suffix: 'Evaluation Form', type: 'ASSESSMENT', category: 'Behavioral Health'},
      {suffix: 'Psychiatrist Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Treatment Consent', type: 'CONSENT', category: 'Legal & Discharge', cosign: true},
      {suffix: 'Safety Observation Chart', type: 'CHART', category: 'Behavioral Health'},
      {suffix: 'Safety Plan Form', type: 'FORM', category: 'Behavioral Health'},
    ],
  },
  {
    code: 'ENT',
    name: 'ENT, Dental & Ophthalmology',
    topics: [
      'Audiometry & Hearing',
      'Tonsillectomy Pathway',
      'Nasal Endoscopy',
      'Slit-Lamp Eye Exam',
      'Cataract Surgery',
      'Retinal Screening',
      'Comprehensive Dental',
      'Oral Extraction',
    ],
    variants: [
      {suffix: 'Clinic Assessment', type: 'ASSESSMENT', category: 'Specialty Care'},
      {suffix: 'Diagnostic Report', type: 'REPORT', category: 'Diagnostics'},
      {suffix: 'Procedure Consent', type: 'CONSENT', category: 'Perioperative', cosign: true},
      {suffix: 'Specialist Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Prescription Sheet', type: 'PRESCRIPTION', category: 'Medication'},
    ],
  },
  {
    code: 'LAB',
    name: 'Laboratory & Pathology',
    topics: [
      'Hematology & Coag',
      'Clinical Chemistry',
      'Microbiology & Culture',
      'Histopathology Biopsy',
      'Cytology & Pap',
      'Molecular PCR',
      'Toxicology Screen',
      'Immunology & Autoimmune',
      'Point-of-Care QC',
      'Autopsy & Post-Mortem',
    ],
    variants: [
      {suffix: 'Test Requisition', type: 'ORDER', category: 'Diagnostics'},
      {suffix: 'Diagnostic Report', type: 'REPORT', category: 'Diagnostics', cosign: true},
      {suffix: 'Chain of Custody Form', type: 'FORM', category: 'Diagnostics'},
      {suffix: 'Specimen Rejection Check', type: 'CHECKLIST', category: 'Quality'},
      {suffix: 'Critical Value Log', type: 'CHART', category: 'Quality'},
    ],
  },
  {
    code: 'RAD',
    name: 'Radiology & Imaging',
    topics: [
      'Chest & Skeletal X-Ray',
      'CT Brain & Trauma',
      'CT Chest / Abdomen',
      'MRI Brain & Spine',
      'Mammography Screening',
      'Obstetric Ultrasound',
      'Abdominal Ultrasound',
      'PET / Nuclear Medicine',
      'Fluoroscopy & IR',
    ],
    variants: [
      {suffix: 'Imaging Order', type: 'ORDER', category: 'Diagnostics'},
      {suffix: 'Radiology Report', type: 'REPORT', category: 'Diagnostics'},
      {suffix: 'Safety Screen Checklist', type: 'CHECKLIST', category: 'Diagnostics'},
      {suffix: 'Contrast Consent', type: 'CONSENT', category: 'Perioperative'},
      {suffix: 'Radiation Dose Log', type: 'CHART', category: 'Quality'},
    ],
  },
  {
    code: 'PHARM',
    name: 'Pharmacy & Therapeutics',
    topics: [
      'Controlled Substances',
      'Anticoagulation Clinic',
      'TPN Parenteral Nutrition',
      'Pediatric Dosing',
      'Adverse Drug Reaction',
      'Medication Error Review',
      'Cold Chain Storage',
      'Compounding Verification',
    ],
    variants: [
      {suffix: 'Prescription Form', type: 'PRESCRIPTION', category: 'Medication'},
      {suffix: 'Reconciliation Form', type: 'FORM', category: 'Medication'},
      {suffix: 'Dispensing Checklist', type: 'CHECKLIST', category: 'Medication'},
      {suffix: 'Pharmacist Note', type: 'NOTE', category: 'Clinical Notes'},
      {suffix: 'Safety Report', type: 'REPORT', category: 'Quality'},
    ],
  },
  {
    code: 'ADMIN',
    name: 'Health Info, Quality & Legal',
    topics: [
      'Medical Records Request',
      'Birth Certificate Prep',
      'Death Certificate Prep',
      'Morbidity & Mortality',
      'Root Cause Analysis',
      'Patient Grievance Log',
      'Insurance Pre-Auth',
      'Charity Care / Waiver',
      'Equipment Failure Log',
    ],
    variants: [
      {suffix: 'Official Form', type: 'FORM', category: 'Administration'},
      {suffix: 'Compliance Checklist', type: 'CHECKLIST', category: 'Quality'},
      {suffix: 'Verification Certificate', type: 'CERTIFICATE', category: 'Legal & Discharge'},
      {suffix: 'Governance Report', type: 'REPORT', category: 'Quality'},
      {suffix: 'Authorization Consent', type: 'CONSENT', category: 'Legal & Discharge'},
    ],
  },
];

export function generateExtendedCatalog(existingCodes: Set<string>): SeedTemplate[] {
  const generated: SeedTemplate[] = [];

  for (const dept of DEPT_SPECS) {
    let idx = 100;
    for (const topic of dept.topics) {
      for (const variant of dept.variants) {
        idx += 1;
        const code = `${dept.code}-${variant.type.slice(0, 3)}-${idx}`;
        if (existingCodes.has(code)) continue;
        existingCodes.add(code);

        const title = `${topic} — ${variant.suffix}`;
        generated.push({
          code,
          title,
          departmentCode: dept.code,
          documentType: variant.type,
          category: variant.category,
          currentVersion: '1.0',
          pageSize: variant.type === 'CHART' ? 'A4' : 'A4',
          orientation: variant.type === 'CHART' ? 'LANDSCAPE' : 'PORTRAIT',
          description: `Complete ${dept.name} ${variant.suffix.toLowerCase()} template for ${topic}, structured for digital fill, real-time collaboration, A4/A5 printing, and QR verification.`,
          retentionYears: variant.retention ?? (variant.type === 'CONSENT' ? 15 : 10),
          requiresCosign: Boolean(variant.cosign),
          schemaJson: buildSpecialtySchema(dept.name, title, variant.type, topic),
        });
      }
    }
  }

  return generated;
}
