import type {DocumentTypeCode, TemplateField, TemplateSchema, TemplateSection} from '../shared/types.ts';
import type {SeedDepartment, SeedTemplate} from './catalog-data.ts';
import {RESEARCH_EXTRA_SECTIONS} from './research-suite-enrichment.ts';
import {RESEARCH_DEEP_FILL_SECTIONS} from './research-suite-deep-fill.ts';

export const RESEARCH_DEPARTMENTS: SeedDepartment[] = [
  {
    code: 'EDC',
    name: 'Clinical Data Management (EDC & eCRFs)',
    description:
      'Electronic Case Report Forms (eCRFs) for clinical trials, screening, randomization, labs, MedDRA/CTCAE adverse events, SAEs, efficacy endpoints, SDV, and database lock.',
    floorWing: 'Clinical Research Unit · Level 4',
    sortOrder: 36,
  },
  {
    code: 'ETMF',
    name: 'Trial Master File & Regulatory (eTMF — DIA Zones 01–11)',
    description:
      'ICH-GCP E6(R3) & DIA TMF Reference Model v3.3.1 essential regulatory documents covering Protocols, IRB/Ethics, Investigator CVs, Delegation Logs, IP Accountability, Safety, and Inspection Readiness.',
    floorWing: 'Regulatory & Compliance Office · Level 4',
    sortOrder: 37,
  },
];

const EDC_HEADER_SECTION: TemplateSection = {
  id: 'edc-study-header',
  title: 'Clinical Study, Site & Subject Identification (eSource Linked)',
  columns: 4,
  fields: [
    {key: 'protocol_id', label: 'Study Protocol ID', type: 'text', required: true, placeholder: 'e.g. OPES-MAL-2026-01'},
    {key: 'site_number', label: 'Clinical Site No. & Name', type: 'text', required: true, placeholder: 'e.g. SITE-001 · Yaoundé Teaching'},
    {key: 'subject_id', label: 'Subject Screening / Randomization ID', type: 'text', required: true, placeholder: 'e.g. SUBJ-001-001'},
    {key: 'subject_initials', label: 'Subject Initials / Blinded Code', type: 'text', required: true, placeholder: 'e.g. J.M. or ---'},
    {key: 'patient_mrn', label: 'Linked Hospital MRN (eSource)', type: 'text', placeholder: 'Optional EHR-to-EDC bridge'},
    {key: 'source_doc_verified_ref', label: 'Source Chart / Visit Ref (ALCOA+)', type: 'text', placeholder: 'e.g. OPD-2026-00412'},
    {key: 'visit_name', label: 'Protocol Visit Name & Code', type: 'text', required: true, placeholder: 'e.g. V2 · Day 0 Baseline'},
    {key: 'visit_date', label: 'Actual Assessment Date', type: 'date', required: true},
    {key: 'study_arm', label: 'Assigned Study Arm / Cohort', type: 'text', span: 2, placeholder: 'Blinded or Arm A / Arm B'},
    {
      key: 'visit_status',
      label: 'Visit Window Status',
      type: 'select',
      span: 2,
      options: ['Within Protocol Window', 'Out of Window — Minor Deviation', 'Unscheduled / Rescue Visit', 'Missed Visit'],
    },
    {key: 'protocol_version', label: 'Protocol Version / Amendment #', type: 'text', required: true, placeholder: 'e.g. v2.0 · Amend 1'},
    {key: 'country_code', label: 'Country / Region (ISO-3)', type: 'text', placeholder: 'e.g. CMR'},
    {
      key: 'crf_page_status',
      label: 'eCRF Completion Status',
      type: 'select',
      required: true,
      options: ['Initial Draft', 'Complete — Ready for SDV', 'Not Done — Reason Recorded', 'Query Pending', 'Locked'],
    },
    {key: 'alcoa_data_entry_dt', label: 'Source-to-EDC Entry Date/Time', type: 'text', placeholder: 'YYYY-MM-DD HH:MM'},
    {key: 'data_entry_user', label: 'Entered By (Name & Delegated Role)', type: 'text', span: 2},
    {key: 'cdisc_domain_ref', label: 'CDISC SDTM / CDASH Domain Ref', type: 'text', span: 2, placeholder: 'e.g. DM / MH / VS / LB / EX / AE'},
  ],
};

const EDC_PART11_SIGNOFF: TemplateSection = {
  id: 'edc-part11-signoff',
  title: '21 CFR Part 11 / ICH-GCP Attestation, SDV & Investigator Sign-Off',
  columns: 4,
  fields: [
    {
      key: 'sdv_status',
      label: 'CRA Source Data Verification (SDV)',
      type: 'select',
      options: ['Pending SDV', 'SDV Verified Against Hospital Source', 'SDV Query Raised', 'Not Applicable (100% Direct eSource)'],
      span: 2,
    },
    {
      key: 'part11_meaning',
      label: '21 CFR Part 11 Signature Meaning',
      type: 'select',
      options: [
        'Authorship — Accurate Clinical Data Entry',
        'Principal Investigator Approval (ICH-GCP)',
        'CRA Source Data Verification (SDV)',
        'Data Management Review & Lock',
      ],
      span: 2,
      required: true,
    },
    {key: 'pi_sign_date', label: 'Investigator Review / Sign-Off Date', type: 'date'},
    {key: 'audit_change_reason', label: '21 CFR Part 11 Reason for Modification (if edited post-save)', type: 'text', span: 3, placeholder: 'Required when modifying previously submitted values'},
    {key: 'sdv_cra_name', label: 'Monitoring CRA Name & ID', type: 'text'},
    {key: 'signoff_sdv_date', label: 'CRA SDV Date', type: 'date'},
    {
      key: 'dm_review_status',
      label: 'Data Management Review',
      type: 'select',
      options: ['Pending DM Review', 'DM Verified — Clean', 'DM Query Issued', 'Ready for DB Lock'],
    },
    {
      key: 'query_status',
      label: 'Open Data Queries',
      type: 'select',
      options: ['0 Open Queries', 'Open Query — Awaiting Site', 'Answered — Awaiting DM Closure'],
    },
    {key: 'crc_name_credentials', label: 'Coordinator Printed Name & Role', type: 'text', span: 2},
    {key: 'crc_sign_date', label: 'Coordinator Entry Date', type: 'date'},
    {key: 'pi_name_credentials', label: 'Investigator Printed Name & License', type: 'text'},
    {key: 'crc_signature', label: 'Clinical Research Coordinator / Data Entry Signature', type: 'signature', span: 2, required: true},
    {key: 'pi_signature', label: 'Principal Investigator / Sub-Investigator Signature', type: 'signature', span: 2},
  ],
};

const ETMF_HEADER_SECTION = (zoneCode: string, artifactCode: string, level: 'TRIAL' | 'COUNTRY' | 'SITE'): TemplateSection => ({
  id: 'etmf-artifact-meta',
  title: `DIA TMF Reference Model Metadata · Zone ${zoneCode} (${artifactCode})`,
  columns: 4,
  fields: [
    {key: 'protocol_id', label: 'Study Protocol Number', type: 'text', required: true, placeholder: 'e.g. OPES-MAL-2026-01'},
    {key: 'sponsor_name', label: 'Trial Sponsor / Institution', type: 'text', required: true, placeholder: 'e.g. OPES Global Health Research Consortium'},
    {key: 'tmf_zone_artifact', label: 'DIA TMF Zone & Artifact Code', type: 'text', required: true, placeholder: `Zone ${zoneCode} · ${artifactCode}`},
    {
      key: 'tmf_level',
      label: 'Filing Hierarchy Level',
      type: 'select',
      options: ['Trial Level (Global)', 'Country Level', 'Site Level'],
      required: true,
      placeholder: level,
    },
    {key: 'country_site_ref', label: 'Country / Clinical Site Identifier', type: 'text', placeholder: 'e.g. Cameroon · SITE-001'},
    {key: 'document_version', label: 'Artifact Version & Effective Date', type: 'text', required: true, placeholder: 'v1.0 · YYYY-MM-DD'},
    {key: 'expiry_date', label: 'Expiration / Renewal Due Date (if applicable)', type: 'date'},
    {
      key: 'tmf_qc_status',
      label: 'eTMF Quality Control (QC) Filing Status',
      type: 'select',
      options: ['Draft — In Preparation', 'Submitted for TMF QC Review', 'QC Approved — Inspection Ready', 'Superseded / Archived'],
      required: true,
    },
    {
      key: 'study_phase',
      label: 'Trial Phase & Registry ID',
      type: 'text',
      placeholder: 'e.g. Phase III · PACTR2026...',
    },
    {
      key: 'document_language',
      label: 'Document Language / Translation',
      type: 'select',
      options: ['English (Original)', 'French (Original)', 'Bilingual EN / FR', 'Certified Translation Attached'],
    },
    {key: 'original_doc_date', label: 'Document Creation / Signed Date', type: 'date', required: true},
    {key: 'filing_date', label: 'Date Filed Into eTMF (SLA Check)', type: 'date', required: true},
    {key: 'artifact_effective_date', label: 'Effective / Implementation Date', type: 'date'},
    {key: 'superseded_version_ref', label: 'Prior Superseded Version Ref', type: 'text', placeholder: 'e.g. None or v0.9 archived'},
    {
      key: 'artifact_confidentiality',
      label: 'Access & Blinding Firewall Tier',
      type: 'select',
      options: ['Standard Site & Sponsor Team', 'Sponsor / QA Restricted', 'Unblinded Firewall Only', 'Public / Registry Copy'],
    },
    {key: 'physical_archive_ref', label: 'Physical Wet-Ink / ISF Binder Location', type: 'text', placeholder: 'e.g. ISF Binder A · Tab 05'},
  ],
});

const ETMF_SIGNOFF_SECTION: TemplateSection = {
  id: 'etmf-part11-signoff',
  title: 'ICH-GCP E6(R3) & 21 CFR Part 11 Regulatory Approval Sign-Off',
  columns: 4,
  fields: [
    {key: 'qc_reviewer_name', label: 'TMF QC Reviewer / CRA Name & Role', type: 'text', span: 2},
    {key: 'qc_review_date', label: 'QC Verification Date', type: 'date'},
    {
      key: 'inspection_critical',
      label: 'Regulatory Inspection Priority',
      type: 'select',
      options: ['Inspection-Critical (Tier 1)', 'Essential ICH-GCP Document (Tier 2)', 'Supporting Operational Record'],
    },
    {key: 'author_name_title', label: 'Prepared By Name, Role & Organization', type: 'text', span: 2},
    {key: 'author_sign_date', label: 'Author Sign-Off Date', type: 'date'},
    {key: 'approver_sign_date', label: 'Approver Sign-Off Date', type: 'date'},
    {key: 'approver_name_title', label: 'Approver Name, Role & Organization', type: 'text', span: 2},
    {
      key: 'wet_ink_verified',
      label: 'Certified Copy verified true, complete & legible against original (ICH-GCP 4.9 / 5.5)',
      type: 'checkbox',
      span: 2,
    },
    {key: 'qc_deficiencies_note', label: 'QC Findings / Missing Elements / Remediation Due Date', type: 'text', span: 4},
    {key: 'author_sig', label: 'Prepared By / Site Investigator Signature', type: 'signature', span: 2, required: true},
    {key: 'approver_sig', label: 'Sponsor / QA / Regulatory Approver Signature', type: 'signature', span: 2, required: true},
  ],
};

function makeEdcTemplate(cfg: {
  code: string;
  title: string;
  documentType?: DocumentTypeCode;
  category?: string;
  description: string;
  requiresCosign?: boolean;
  sections: TemplateSection[];
}): SeedTemplate {
  const schemaJson: TemplateSchema = {
    hospitalBanner: `OPES Research Suite · Clinical Data Management (EDC) · ${cfg.code}`,
    sections: [
      EDC_HEADER_SECTION,
      ...cfg.sections,
      ...(RESEARCH_EXTRA_SECTIONS[cfg.code] ?? []),
      ...(RESEARCH_DEEP_FILL_SECTIONS[cfg.code] ?? []),
      EDC_PART11_SIGNOFF,
    ],
    footerNote:
      'ICH-GCP E6(R3) & 21 CFR Part 11 Electronic Case Report Form (eCRF) · Audit-trailed & SHA-256 tamper sealed.',
  };
  return {
    code: cfg.code,
    title: cfg.title,
    departmentCode: 'EDC',
    documentType: cfg.documentType ?? 'FORM',
    category: cfg.category ?? 'Clinical Trial EDC (eCRF)',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: cfg.description,
    retentionYears: 25,
    requiresCosign: cfg.requiresCosign ?? true,
    schemaJson,
  };
}

function makeEtmfTemplate(cfg: {
  code: string;
  zoneCode: string;
  artifactCode: string;
  level: 'TRIAL' | 'COUNTRY' | 'SITE';
  title: string;
  documentType?: DocumentTypeCode;
  description: string;
  sections: TemplateSection[];
}): SeedTemplate {
  const schemaJson: TemplateSchema = {
    hospitalBanner: `OPES Research Suite · electronic Trial Master File (eTMF · DIA Zone ${cfg.zoneCode}) · ${cfg.artifactCode}`,
    sections: [
      ETMF_HEADER_SECTION(cfg.zoneCode, cfg.artifactCode, cfg.level),
      ...cfg.sections,
      ...(RESEARCH_EXTRA_SECTIONS[cfg.code] ?? []),
      ...(RESEARCH_DEEP_FILL_SECTIONS[cfg.code] ?? []),
      ETMF_SIGNOFF_SECTION,
    ],
    footerNote: `DIA TMF Reference Model v3.3.1 (${cfg.artifactCode}) · 21 CFR Part 11 / EU Annex 11 Inspection-Ready Record.`,
  };
  return {
    code: cfg.code,
    title: cfg.title,
    departmentCode: 'ETMF',
    documentType: cfg.documentType ?? 'CERTIFICATE',
    category: `eTMF · DIA Zone ${cfg.zoneCode}`,
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: cfg.description,
    retentionYears: 25,
    requiresCosign: true,
    schemaJson,
  };
}

const f = (
  key: string,
  label: string,
  type: TemplateField['type'] = 'text',
  extra: Partial<TemplateField> = {},
): TemplateField => ({key, label, type, ...extra});

// ═════════════════════════════════════════════════════════════════════════════
// 40 RESEARCH CDMS / EDC ELECTRONIC CASE REPORT FORMS (eCRFs)
// ═════════════════════════════════════════════════════════════════════════════
const EDC_TEMPLATES: SeedTemplate[] = [
  makeEdcTemplate({
    code: 'EDC-CRF-001',
    title: 'Subject Pre-Screening & Informed Consent Verification eCRF',
    description: 'Verifies written/thumbprint ICH-GCP Informed Consent version, consent date/time prior to any study procedure, witness attestation, and bilingual language comprehension.',
    sections: [
      {
        id: 'icf-verify',
        title: 'Informed Consent Process Verification (ICH-GCP 4.8)',
        columns: 4,
        fields: [
          f('icf_version', 'Approved ICF Version Signed', 'text', {required: true, placeholder: 'e.g. v2.1 Master EN/FR'}),
          f('icf_irb_approval_date', 'IRB Approval Date of Signed ICF Version', 'date', {required: true}),
          f('icf_signed_date', 'Date Consent Signed', 'date', {required: true}),
          f('icf_signed_time', 'Time Signed (Before Any Procedure)', 'time', {required: true}),
          f('icf_language', 'Consent Language Provided', 'text', {span: 2, required: true, placeholder: 'e.g. English / French'}),
          f('reconsent_applicable', 'Is This an Amendment Re-Consent?', 'select', {options: ['No — Initial Consent', 'Yes — Protocol Amendment Re-Consent'], span: 2, required: true}),
          f('chk_voluntary', 'Participant had ample time for questions & signed voluntarily before trial procedures', 'checkbox', {span: 2}),
          f('chk_copy_given', 'Signed & dated copy of ICF handed to participant / legally acceptable representative', 'checkbox', {span: 2}),
          f('chk_witness_req', 'Impartial witness present (required for illiterate or visually impaired participant)', 'checkbox', {span: 2}),
          f('chk_assent', 'Pediatric Assent obtained (if minor aged 7–17 years)', 'checkbox', {span: 2}),
          f('consent_person_name', 'Name & Role of Delegated Clinician Obtaining Consent', 'text', {span: 2, required: true}),
          f('lar_witness_name', 'Legally Acceptable Representative / Witness Name', 'text', {span: 2}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-002',
    title: 'Inclusion / Exclusion Eligibility Criteria Checklist eCRF',
    description: 'Structured protocol eligibility verification ensuring every inclusion criterion is met and no exclusion criterion is triggered prior to randomization.',
    sections: [
      {
        id: 'ie-inclusion',
        title: 'Protocol Inclusion Criteria (All Must Be YES)',
        columns: 4,
        fields: [
          f('inc_01_age', 'INC-01: Meets protocol age range & signed informed consent', 'select', {options: ['YES — Met', 'NO — Screen Failure'], required: true, span: 2}),
          f('inc_02_diag', 'INC-02: Confirmed target clinical/laboratory diagnosis per protocol', 'select', {options: ['YES — Met', 'NO — Screen Failure'], required: true, span: 2}),
          f('inc_03_labs', 'INC-03: Baseline hematology, hepatic & renal function within protocol limits', 'select', {options: ['YES — Met', 'NO — Screen Failure'], required: true, span: 2}),
          f('inc_04_followup', 'INC-04: Willing & able to complete scheduled clinic follow-up visits', 'select', {options: ['YES — Met', 'NO — Screen Failure'], required: true, span: 2}),
        ],
      },
      {
        id: 'ie-exclusion',
        title: 'Protocol Exclusion Criteria (All Must Be NO)',
        columns: 4,
        fields: [
          f('exc_01_allergy', 'EXC-01: Known hypersensitivity to investigational product or excipients', 'select', {options: ['NO — Eligible', 'YES — Excluded'], required: true, span: 2}),
          f('exc_02_preg', 'EXC-02: Pregnant, breastfeeding, or positive baseline β-hCG test', 'select', {options: ['NO — Eligible', 'Not Applicable', 'YES — Excluded'], required: true, span: 2}),
          f('exc_03_other_trial', 'EXC-03: Participated in another investigational clinical trial within 30 days', 'select', {options: ['NO — Eligible', 'YES — Excluded'], required: true, span: 2}),
          f('exc_04_comorbid', 'EXC-04: Unstable cardiac, hepatic (ALT >3×ULN), or renal failure', 'select', {options: ['NO — Eligible', 'YES — Excluded'], required: true, span: 2}),
          f('eligibility_decision', 'Final Investigator Eligibility Determination', 'select', {options: ['ELIGIBLE — Proceed to Randomization', 'INELIGIBLE — Screen Failure', 'Pending Waiver / Medical Monitor Review'], required: true, span: 4}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-003',
    title: 'Subject Randomization & Stratification Allocation eCRF',
    description: 'Records IWRS/block randomization number, stratification factors (site, age band, disease severity), blinding status, and first investigational kit dispensed.',
    sections: [
      {
        id: 'rand-core',
        title: 'Randomization & Interactive Allocation Record',
        columns: 4,
        fields: [
          f('rand_number', 'Assigned Randomization Number', 'text', {required: true, placeholder: 'e.g. RND-0042'}),
          f('rand_datetime', 'Randomization Date & Time', 'text', {required: true, placeholder: 'YYYY-MM-DD HH:MM'}),
          f('stratum_site', 'Stratification Factor 1 (Site / Region)', 'text', {required: true}),
          f('stratum_severity', 'Stratification Factor 2 (Baseline Severity / Age)', 'text', {required: true}),
          f('treatment_arm', 'Allocated Arm (Blinded Kit ID or Open-Label Arm)', 'text', {required: true, span: 2}),
          f('blinding_status', 'Blinding Level', 'select', {options: ['Double-Blind', 'Single-Blind (Assessor)', 'Open-Label'], span: 2, required: true}),
          f('initial_kit_id', 'First Dispensed IP Kit / Vial Lot No.', 'text', {span: 2, required: true}),
          f('emergency_unblind_done', 'Emergency Unblinding Triggered?', 'select', {options: ['No', 'Yes — Medical Emergency (Notify Sponsor Immediately)'], span: 2}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-004',
    title: 'Demographics & Baseline Socioeconomic Profile eCRF (CDISC DM)',
    description: 'CDISC SDTM DM-aligned demographics form capturing date/year of birth, biological sex, ethnicity, childbearing potential, residence, and contact tracing readiness.',
    sections: [
      {
        id: 'dm-fields',
        title: 'CDISC DM Domain · Subject Demographics',
        columns: 4,
        fields: [
          f('brthdtc', 'Date of Birth (or Estimated Year)', 'date', {required: true}),
          f('age_years', 'Age at Screening', 'number', {unit: 'years', required: true}),
          f('sex', 'Biological Sex', 'select', {options: ['Female', 'Male', 'Undifferentiated'], required: true}),
          f('childbearing_pot', 'Childbearing Potential (if Female)', 'select', {options: ['Not Applicable', 'Yes — WOCBP', 'No — Post-menopausal / Sterile']}),
          f('race_ethnicity', 'Self-Reported Ancestry / Ethnicity', 'text', {span: 2}),
          f('residence_type', 'Residence Setting', 'select', {options: ['Urban', 'Peri-Urban', 'Rural'], span: 2}),
          f('smoking_status', 'Tobacco / Smoking History', 'select', {options: ['Never', 'Former', 'Current'], span: 2}),
          f('alcohol_history', 'Alcohol Consumption', 'select', {options: ['None', 'Occasional', 'Regular / Heavy'], span: 2}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-005',
    title: 'Baseline Medical, Surgical & Reproductive History eCRF (CDISC MH)',
    description: 'Captures relevant pre-existing medical conditions, prior surgeries, drug allergies, HIV/TB/chronic disease status, and MedDRA coding terms.',
    sections: [
      {
        id: 'mh-core',
        title: 'Medical & Surgical History Matrix (CDISC MH)',
        columns: 4,
        fields: [
          f('any_mh', 'Any Relevant Past or Ongoing Medical History?', 'select', {options: ['Yes — Documented Below', 'No Significant Medical History'], span: 2, required: true}),
          f('drug_allergies', 'Known Drug / Vaccine Allergies (CRITICAL)', 'text', {span: 2, required: true, placeholder: 'NKDA or specify drug + reaction'}),
          f('mh_entries', 'Medical Conditions & Chronic Illnesses Matrix (CDISC MH)', 'items_table', {span: 4, tableHeaders: ['Condition / Diagnosis', 'Body System (MedDRA SOC)', 'Onset Date (or Year)', 'Ongoing (Y/N) / End Date', 'Severity & Current Treatment']}),
          f('surgical_history', 'Prior Surgical Procedures & Dates', 'textarea', {rows: 2, span: 4}),
          f('reproductive_hx', 'Obstetric / Reproductive History (Gravida / Para / LMP)', 'text', {span: 4}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-006',
    title: 'Baseline & Follow-Up Physical Examination eCRF (CDISC PE)',
    description: 'Structured head-to-toe body-systems physical examination distinguishing Not Clinically Significant (NCS) vs Clinically Significant (CS) abnormalities.',
    sections: [
      {
        id: 'pe-systems',
        title: 'Body Systems Clinical Assessment (CDISC PE)',
        columns: 4,
        fields: [
          f('pe_general', 'General Appearance', 'select', {options: ['Normal', 'Abnormal — NCS', 'Abnormal — CS (Link to MH/AE)', 'Not Done'], required: true}),
          f('pe_heent', 'HEENT & Mucosa / Conjunctiva', 'select', {options: ['Normal', 'Abnormal — NCS', 'Abnormal — CS', 'Not Done'], required: true}),
          f('pe_cardio', 'Cardiovascular System', 'select', {options: ['Normal', 'Abnormal — NCS', 'Abnormal — CS', 'Not Done'], required: true}),
          f('pe_resp', 'Respiratory / Lungs', 'select', {options: ['Normal', 'Abnormal — NCS', 'Abnormal — CS', 'Not Done'], required: true}),
          f('pe_abdomen', 'Abdomen (Hepatomegaly / Splenomegaly)', 'select', {options: ['Normal', 'Abnormal — NCS', 'Abnormal — CS', 'Not Done'], required: true}),
          f('pe_neuro', 'Neurological / Mental Status', 'select', {options: ['Normal', 'Abnormal — NCS', 'Abnormal — CS', 'Not Done'], required: true}),
          f('pe_skin', 'Skin, Rash & Lymph Nodes', 'select', {options: ['Normal', 'Abnormal — NCS', 'Abnormal — CS', 'Not Done'], required: true}),
          f('pe_msk', 'Musculoskeletal & Extremities', 'select', {options: ['Normal', 'Abnormal — NCS', 'Abnormal — CS', 'Not Done'], required: true}),
          f('pe_abnormal_notes', 'Detailed Description of Any Clinically Significant Findings', 'textarea', {rows: 3, span: 4}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-007',
    title: 'Vital Signs, Anthropometrics & Orthostatic Assessment eCRF (CDISC VS)',
    description: 'Standardized clinical trial vital signs with automated range alert thresholds for fever, hypotension, tachycardia, hypoxia, and BMI calculation.',
    sections: [
      {
        id: 'vs-data',
        title: 'CDISC VS Domain · Vital Signs & Measurements',
        columns: 4,
        fields: [
          f('sysbp', 'Systolic Blood Pressure', 'number', {unit: 'mmHg', required: true}),
          f('diabp', 'Diastolic Blood Pressure', 'number', {unit: 'mmHg', required: true}),
          f('pulse', 'Heart Rate / Pulse', 'number', {unit: 'bpm', required: true}),
          f('resp_rate', 'Respiratory Rate', 'number', {unit: 'breaths/min', required: true}),
          f('temp_c', 'Body Temperature', 'number', {unit: '°C', required: true}),
          f('spo2', 'Oxygen Saturation (SpO₂)', 'number', {unit: '%', required: true}),
          f('weight_kg', 'Body Weight', 'number', {unit: 'kg', required: true}),
          f('height_cm', 'Standing Height / Length', 'number', {unit: 'cm'}),
          f('position', 'Measurement Position', 'select', {options: ['Seated (5 min rest)', 'Supine', 'Standing'], span: 2}),
          f('vs_cs_flag', 'Any Clinically Significant Vital Sign Abnormality?', 'select', {options: ['No', 'Yes — Record Adverse Event eCRF'], span: 2, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-008',
    title: '12-Lead ECG & QTcF Cardiac Safety Interval eCRF (CDISC EG)',
    description: 'Triplicate/single 12-lead ECG safety monitoring capturing PR, QRS, QT, QTcF (Fridericia) intervals and >450/480/500 ms cardiac safety alerts.',
    sections: [
      {
        id: 'eg-data',
        title: 'CDISC EG Domain · Electrocardiogram Safety Intervals',
        columns: 4,
        fields: [
          f('eg_hr', 'Ventricular Rate', 'number', {unit: 'bpm', required: true}),
          f('eg_pr', 'PR Interval', 'number', {unit: 'ms', required: true}),
          f('eg_qrs', 'QRS Duration', 'number', {unit: 'ms', required: true}),
          f('eg_qtcf', 'QTcF Interval (Fridericia — >480 ms Alert)', 'number', {unit: 'ms', required: true}),
          f('eg_rhythm', 'Primary Cardiac Rhythm', 'text', {span: 2, required: true, placeholder: 'e.g. Normal Sinus Rhythm'}),
          f('eg_interp', 'Overall ECG Interpretation', 'select', {options: ['Normal', 'Abnormal — NCS', 'Abnormal — CS (Notify Medical Monitor)'], span: 2, required: true}),
          f('eg_notes', 'Cardiologist / Investigator Findings', 'textarea', {rows: 2, span: 4}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-009',
    title: 'Hematology & Coagulation Clinical Trial Lab eCRF (CDISC LB)',
    description: 'Complete Blood Count, differential, reticulocytes, and coagulation panel with CTCAE toxicity grading and SI/Conventional unit tracking.',
    sections: [
      {
        id: 'lb-heme',
        title: 'CDISC LB · Hematology & Coagulation Panel',
        columns: 4,
        fields: [
          f('lb_hb', 'Hemoglobin (Hb)', 'number', {unit: 'g/dL', required: true}),
          f('lb_hct', 'Hematocrit (Hct)', 'number', {unit: '%'}),
          f('lb_wbc', 'White Blood Cell Count (WBC)', 'number', {unit: '×10⁹/L', required: true}),
          f('lb_anc', 'Absolute Neutrophil Count (ANC)', 'number', {unit: '×10⁹/L'}),
          f('lb_plt', 'Platelet Count (PLT)', 'number', {unit: '×10⁹/L', required: true}),
          f('lb_inr', 'INR / Prothrombin Ratio', 'number', {unit: 'ratio'}),
          f('lb_ctcae_grade', 'Highest CTCAE v5.0 Toxicity Grade', 'select', {options: ['Grade 0 (Normal)', 'Grade 1 (Mild)', 'Grade 2 (Moderate)', 'Grade 3 (Severe — Alert)', 'Grade 4 (Life-Threatening — SAE)'], span: 2, required: true}),
          f('lb_lab_id', 'Performing Laboratory & Reference Range Version', 'text', {span: 4}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-010',
    title: 'Clinical Chemistry, Hepatic (Hy’s Law) & Renal Lab eCRF (CDISC LB)',
    description: 'Tracks liver transaminases (ALT/AST), total bilirubin (Hy’s Law DILI screen), creatinine/eGFR, electrolytes, glucose, and lactate.',
    sections: [
      {
        id: 'lb-chem',
        title: 'CDISC LB · Hepatic, Renal & Metabolic Chemistry Panel',
        columns: 4,
        fields: [
          f('lb_alt', 'ALT / SGPT (Hy’s Law Screen >3×ULN)', 'number', {unit: 'U/L', required: true}),
          f('alt_uln', 'Local Lab ALT Upper Limit of Normal (ULN)', 'number', {unit: 'U/L', required: true}),
          f('lb_ast', 'AST / SGOT', 'number', {unit: 'U/L', required: true}),
          f('lb_tbili', 'Total Bilirubin (>2×ULN Alert)', 'number', {unit: 'mg/dL', required: true}),
          f('tbili_uln', 'Local Lab Bilirubin ULN', 'number', {unit: 'mg/dL', required: true}),
          f('lb_alp', 'Alkaline Phosphatase (ALP)', 'number', {unit: 'U/L'}),
          f('lb_creat', 'Serum Creatinine', 'number', {unit: 'mg/dL', required: true}),
          f('egfr_ml_min', 'Calculated eGFR (CKD-EPI)', 'number', {unit: 'mL/min/1.73m²'}),
          f('lb_k', 'Serum Potassium (K⁺)', 'number', {unit: 'mmol/L', required: true}),
          f('lb_na', 'Serum Sodium (Na⁺)', 'number', {unit: 'mmol/L'}),
          f('lb_gluc', 'Blood Glucose', 'number', {unit: 'mg/dL'}),
          f('lb_ldh', 'Lactate Dehydrogenase (LDH)', 'number', {unit: 'U/L'}),
          f('hys_law_alert', 'Potential Drug-Induced Liver Injury (Hy’s Law) Criteria Met?', 'select', {options: ['No', 'YES — Expedited 24-Hour Safety Report Required'], span: 4, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-011',
    title: 'Urinalysis, Pregnancy (β-hCG) & Serology Screening eCRF',
    description: 'Baseline and scheduled urine dipstick, microscopy, pregnancy testing for WOCBP, and viral screening (HIV, HBsAg, Anti-HCV).',
    sections: [
      {
        id: 'lb-ua-preg',
        title: 'Pregnancy Testing, Urinalysis & Baseline Serology',
        columns: 4,
        fields: [
          f('preg_test_type', 'Pregnancy Test Type', 'select', {options: ['Urine β-hCG', 'Serum β-hCG', 'Not Applicable'], required: true}),
          f('preg_test_result', 'Pregnancy Test Result', 'select', {options: ['Negative', 'Positive — Stop IP & File Pregnancy Form', 'Not Applicable'], required: true}),
          f('ua_protein', 'Urine Protein', 'select', {options: ['Negative', 'Trace', '1+', '2+', '3+ / 4+']}),
          f('ua_blood', 'Urine Blood / Hemoglobin', 'select', {options: ['Negative', 'Trace', '1+', '2+', '3+']}),
          f('ser_hiv', 'HIV 1/2 Screening', 'select', {options: ['Non-Reactive', 'Reactive', 'Not Done']}),
          f('ser_hbsag', 'Hepatitis B (HBsAg)', 'select', {options: ['Non-Reactive', 'Reactive', 'Not Done']}),
          f('ser_hcv', 'Hepatitis C (Anti-HCV)', 'select', {options: ['Non-Reactive', 'Reactive', 'Not Done']}),
          f('ua_notes', 'Microscopy / Clinical Significance Notes', 'text'),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-012',
    title: 'Pharmacokinetic (PK) & Biomarker Specimen Sampling Log eCRF (CDISC PC)',
    description: 'Precision time-stamped pre-dose and post-dose PK blood draws, centrifugation times, freezer storage temperature (-80°C), and barcode aliquot IDs.',
    sections: [
      {
        id: 'pc-sampling',
        title: 'CDISC PC · Serial PK / Biomarker Collection Log',
        columns: 4,
        fields: [
          f('last_dose_time', 'Exact Last IP Dose Date & Time', 'text', {required: true, span: 2}),
          f('sample_matrix', 'Specimen Matrix', 'select', {options: ['K2-EDTA Plasma', 'Serum', 'Whole Blood / DBS', 'Urine', 'CSF'], required: true}),
          f('storage_temp', 'Freezer Storage Temp', 'select', {options: ['-80°C Ultra-Low', '-20°C', '2–8°C', 'Ambient DBS'], required: true}),
          f('pk_timepoints', 'Serial PK / Biomarker Draw Timepoints Ledger', 'items_table', {required: true, span: 4, tableHeaders: ['Nominal Timepoint', 'Target Window', 'Actual Draw Date/Time', 'Volume (mL) / Centrifuge Time', 'Barcode ID / Freeze Time / Dev']}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-013',
    title: 'Investigational Product (IP) Dosing & Adherence eCRF (CDISC EX)',
    description: 'Records exact IP kit/batch numbers, dose administered, dosing interruptions, pill counts, % adherence, and reason for any dose modification.',
    sections: [
      {
        id: 'ex-dosing',
        title: 'CDISC EX Domain · Study Drug Exposure & Compliance',
        columns: 4,
        fields: [
          f('ip_kit_no', 'Dispensed IP Kit / Lot Number', 'text', {required: true}),
          f('ip_dose_amt', 'Dose Administered & Route', 'text', {required: true, placeholder: 'e.g. 2.4 mg/kg IV or 2 tablets PO'}),
          f('ip_start_date', 'Dosing Start Date/Time', 'text', {required: true}),
          f('ip_adherence_pct', 'Calculated Adherence (%)', 'number', {unit: '%', required: true}),
          f('ip_dispensed_qty', 'Units Dispensed', 'number'),
          f('ip_returned_qty', 'Units Returned', 'number'),
          f('ip_action', 'Dose Modification / Interruption', 'select', {options: ['None — Full Protocol Dose', 'Dose Reduced', 'Temporarily Interrupted', 'Permanently Discontinued'], span: 2, required: true}),
          f('ip_reason', 'Reason for Interruption / Discontinuation / Vomiting Re-Dose', 'textarea', {rows: 2, span: 4}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-014',
    title: 'Vaccine Administration & Solicited Local/Systemic Reactogenicity eCRF',
    description: 'Captures vaccine lot, injection site/deltoid laterality, 30-minute anaphylaxis observation, and 7-day solicited reactogenicity diary (pain, erythema, fever, myalgia).',
    sections: [
      {
        id: 'vac-reacto',
        title: 'Vaccination Record & Solicited Adverse Reactions (Days 0–7)',
        columns: 4,
        fields: [
          f('vac_dose_num', 'Dose Number', 'select', {options: ['Dose 1 (Prime)', 'Dose 2 (Boost)', 'Dose 3 (Boost)'], required: true}),
          f('vac_site', 'Anatomical Injection Site', 'select', {options: ['Left Deltoid IM', 'Right Deltoid IM', 'Left Anterolateral Thigh IM', 'Right Anterolateral Thigh IM'], required: true}),
          f('vac_lot', 'Vaccine Lot & Expiry Date', 'text', {required: true}),
          f('vac_30min_obs', '30-Minute Post-Vaccination Observation', 'select', {options: ['No Immediate Reaction', 'Mild Reaction (Grade 1)', 'Anaphylaxis / Acute Reaction (SAE)'], required: true}),
          f('local_grade', 'Max Local Reaction (Pain / Erythema / Induration mm)', 'select', {options: ['None', 'Grade 1', 'Grade 2', 'Grade 3 (>100mm / severe)', 'Grade 4 (Necrosis)'], span: 2}),
          f('systemic_grade', 'Max Systemic Reaction (Fever / Fatigue / Headache / Myalgia)', 'select', {options: ['None', 'Grade 1', 'Grade 2', 'Grade 3 (≥39.0°C)', 'Grade 4 (ER/Hospital)'], span: 2}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-015',
    title: 'Concomitant & Prior Medications eCRF (CDISC CM · WHO-DD Coded)',
    description: 'Logs all prior (30-day) and concomitant prescription, OTC, and traditional herbal medications with indication, dose, frequency, and prohibited-medication flags.',
    sections: [
      {
        id: 'cm-log',
        title: 'CDISC CM Domain · Prior & Concomitant Medications',
        columns: 4,
        fields: [
          f('any_conmeds', 'Any Prior or Concomitant Medications Taken?', 'select', {options: ['Yes — Listed Below', 'No Concomitant Medications'], span: 2, required: true}),
          f('prohibited_med_flag', 'Any Protocol-Prohibited Medication Taken?', 'select', {options: ['No', 'YES — File Protocol Deviation eCRF'], span: 2, required: true}),
          f('cm_table', 'Prior & Concomitant Medications Structured Ledger (CDISC CM)', 'items_table', {span: 4, tableHeaders: ['Generic / Brand Name (WHO-DD)', 'Indication (Linked MH / AE)', 'Dose, Unit, Route & Freq', 'Start Date → End Date / Ongoing', 'Prohibited (Y/N) & Notes']}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-016',
    title: 'Adverse Event (AE — MedDRA & CTCAE v5.0 Graded) eCRF (CDISC AE)',
    description: 'Standardized clinical trial Adverse Event form with onset/resolution dates, CTCAE v5.0 severity, causality assessment, action taken with study drug, and seriousness trigger.',
    sections: [
      {
        id: 'ae-core',
        title: 'CDISC AE Domain · Adverse Event Capture & Causality',
        columns: 4,
        fields: [
          f('aeterm', 'Adverse Event Term (Diagnosis preferred over symptoms)', 'text', {span: 2, required: true}),
          f('aestdtc', 'AE Onset Date', 'date', {required: true}),
          f('aeendtc', 'AE Resolution Date (blank if ongoing)', 'date'),
          f('aetoxgr', 'CTCAE v5.0 Severity Grade', 'select', {options: ['Grade 1 — Mild', 'Grade 2 — Moderate', 'Grade 3 — Severe', 'Grade 4 — Life-Threatening', 'Grade 5 — Fatal'], required: true}),
          f('aeser', 'Is Event Serious (SAE)?', 'select', {options: ['NO — Non-Serious AE', 'YES — CRITICAL: File 24h SAE eCRF (EDC-CRF-017)'], required: true}),
          f('aerel', 'Relationship to Investigational Product', 'select', {options: ['Not Related', 'Unlikely Related', 'Possibly Related', 'Probably Related', 'Definitely Related'], required: true}),
          f('aeacn', 'Action Taken With Study Drug', 'select', {options: ['Dose Not Changed', 'Dose Reduced', 'Drug Interrupted', 'Drug Withdrawn', 'Not Applicable'], required: true}),
          f('aeout', 'Outcome of Adverse Event', 'select', {options: ['Recovered / Resolved', 'Recovering / Resolving', 'Not Recovered / Ongoing', 'Recovered with Sequelae', 'Fatal'], span: 2, required: true}),
          f('ae_ongoing', 'Ongoing at End of Study? (CDISC AEENRF)', 'select', {options: ['No — Resolved', 'Yes — Ongoing at EOS'], required: true}),
          f('ae_dechallenge', 'Dechallenge (Abated After IP Stopped?)', 'select', {options: ['Not Applicable', 'Yes', 'No', 'Unknown']}),
          f('ae_rechallenge', 'Rechallenge (Recurred on Re-Exposure?)', 'select', {options: ['Not Applicable', 'Yes', 'No', 'Unknown'], span: 2}),
          f('ae_meddra_code', 'MedDRA Preferred Term / LLT Code', 'text', {span: 2}),
          f('ae_narrative', 'Clinical Details & Concomitant Treatment Given', 'textarea', {rows: 3, span: 4}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-017',
    title: 'Serious Adverse Event (SAE) & SUSAR 24-Hour Report eCRF',
    documentType: 'REPORT',
    description: 'Expedited 24-hour pharmacovigilance SAE / SUSAR report covering ICH E2A seriousness criteria, expectedness per IB, medical narrative, and sponsor/IRB reporting timestamps.',
    sections: [
      {
        id: 'sae-critical',
        title: 'CRITICAL: Expedited 24-Hour SAE & ICH E2A Seriousness Criteria',
        columns: 4,
        fields: [
          f('sae_report_type', 'Report Type', 'select', {options: ['Initial 24-Hour Report', 'Follow-Up Report', 'Final Resolution Report'], required: true}),
          f('sae_onset_date', 'SAE Onset Date', 'date', {required: true}),
          f('sae_aware_dt', 'Date/Time Site Became Aware', 'text', {required: true}),
          f('sae_sponsor_notified_dt', 'Date/Time Sponsor Notified (≤24h)', 'text', {required: true}),
          f('sae_term', 'Primary Serious Adverse Event Diagnosis', 'text', {span: 2, required: true}),
          f('sae_irb_notified_date', 'Date Reported to IRB / Ethics Committee', 'date'),
          f('sae_ip_action', 'Action Taken With Study Drug', 'select', {options: ['Dose Not Changed', 'Dose Reduced', 'Drug Interrupted', 'Drug Withdrawn', 'Not Applicable'], required: true}),
          f('chk_death', 'Resulted in Death', 'checkbox'),
          f('chk_life_threat', 'Life-Threatening', 'checkbox'),
          f('chk_hosp', 'Inpatient Hospitalization / Prolonged Stay', 'checkbox'),
          f('chk_disability', 'Persistent / Significant Disability or Congenital Anomaly', 'checkbox'),
          f('sae_expectedness', 'Expectedness per Current Investigator’s Brochure', 'select', {options: ['Expected (Listed in IB)', 'Unexpected — Potential SUSAR (7/15-Day Regulatory Clock)'], span: 2, required: true}),
          f('sae_causality', 'Investigator Causality Assessment', 'select', {options: ['Related / Suspected', 'Not Related'], required: true}),
          f('sae_outcome', 'SAE Clinical Outcome', 'select', {options: ['Recovered / Resolved', 'Recovering', 'Not Recovered / Ongoing', 'Recovered with Sequelae', 'Fatal'], required: true}),
          f('sae_narrative', 'Detailed Clinical Course, Relevant Labs, Hospital Treatment & Autopsy/Discharge Summary', 'textarea', {rows: 6, span: 4, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-018',
    title: 'Pregnancy & Partner Pregnancy Outcome Follow-Up eCRF',
    description: 'Tracks in-study subject or partner pregnancy exposure, gestational age at IP exposure, prenatal safety, delivery outcome, and neonatal congenital evaluation.',
    sections: [
      {
        id: 'preg-fu',
        title: 'Pregnancy Exposure & Maternal/Neonatal Outcome',
        columns: 4,
        fields: [
          f('preg_type', 'Pregnant Individual', 'select', {options: ['Trial Participant (Female)', 'Female Partner of Male Participant'], span: 2, required: true}),
          f('lmp_date', 'Last Menstrual Period (LMP)', 'date', {required: true}),
          f('edd_date', 'Estimated Date of Delivery', 'date'),
          f('preg_outcome', 'Pregnancy Outcome', 'select', {options: ['Ongoing Pregnancy', 'Live Birth — Normal', 'Live Birth — Congenital Anomaly (SAE)', 'Spontaneous Abortion / Miscarriage', 'Stillbirth', 'Elective Termination'], span: 2, required: true}),
          f('neonatal_apgar_wt', 'Birth Weight (g) & Apgar Scores', 'text', {span: 2}),
          f('preg_notes', 'Obstetric & Pediatric Follow-Up Narrative', 'textarea', {rows: 3, span: 4}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-019',
    title: 'Unscheduled / Rescue Clinical Visit Assessment eCRF',
    description: 'Captures unscheduled visits triggered by worsening symptoms, abnormal lab re-checks, rescue therapy administration, or safety re-evaluation.',
    sections: [
      {
        id: 'unsch-core',
        title: 'Unscheduled Clinical Encounter Details',
        columns: 4,
        fields: [
          f('unsch_reason', 'Primary Reason for Unscheduled Visit', 'select', {options: ['Adverse Event / Safety Check', 'Abnormal Lab Re-Test', 'Treatment Failure / Rescue Therapy', 'Subject Request / Missed Window'], span: 2, required: true}),
          f('rescue_given', 'Rescue Medication Administered?', 'select', {options: ['No', 'Yes — Document on ConMeds & Efficacy Forms'], span: 2, required: true}),
          f('unsch_summary', 'Clinical Findings, Vitals Summary & Physician Plan', 'textarea', {rows: 4, span: 4, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-020',
    title: 'Primary Efficacy Endpoint & Clinical Cure Assessment eCRF',
    description: 'Evaluates protocol-defined primary and secondary efficacy outcomes (ACPR, clinical cure, microbiological eradication, survival, or biomarker response).',
    sections: [
      {
        id: 'eff-primary',
        title: 'Protocol Primary & Secondary Efficacy Evaluation',
        columns: 4,
        fields: [
          f('primary_outcome', 'Primary Efficacy Endpoint Classification', 'select', {options: ['Complete Response / Clinical Cure', 'Partial Response / Improved', 'Treatment Failure / Non-Response', 'Recurrence / Relapse', 'Indeterminate / Not Evaluable'], span: 2, required: true}),
          f('endpoint_date', 'Date Endpoint Achieved / Assessed', 'date', {required: true}),
          f('blinded_adjudication', 'Requires Independent Adjudication Committee?', 'select', {options: ['No', 'Yes — Packet Queued']}),
          f('secondary_metrics', 'Secondary Quantitative Biomarker / Clinical Score Value', 'text', {span: 2}),
          f('relapse_confirmed', 'PCR / Lab Confirmed Recurrence vs Re-Infection', 'text', {span: 2}),
          f('eff_notes', 'Investigator Endpoint Justification & Source Reference', 'textarea', {rows: 3, span: 4}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-021',
    title: 'Malaria / Parasitemia & Fever Clearance Endpoint eCRF',
    description: 'WHO antimalarial therapeutic efficacy trial eCRF tracking Day 0/1/2/3/7/14/28/42 thick/thin blood smears, asexual parasite density, gametocytes, and PCR-corrected ACPR.',
    sections: [
      {
        id: 'mal-edc',
        title: 'WHO Antimalarial Efficacy & Parasitology Endpoint',
        columns: 4,
        fields: [
          f('parasite_species', 'Plasmodium Species (Microscopy)', 'select', {options: ['P. falciparum', 'P. vivax', 'P. ovale / malariae', 'Mixed', 'No Parasites Seen'], required: true}),
          f('asexual_density', 'Asexual Parasite Density', 'number', {unit: 'parasites/µL', required: true}),
          f('gametocyte_density', 'Gametocyte Count', 'number', {unit: 'gametocytes/µL'}),
          f('axillary_temp', 'Axillary Temperature', 'number', {unit: '°C', required: true}),
          f('who_classification', 'WHO 28/42-Day Therapeutic Outcome', 'select', {options: ['ACPR — Adequate Clinical & Parasitological Response', 'ETF — Early Treatment Failure', 'LCF — Late Clinical Failure', 'LPF — Late Parasitological Failure', 'Ongoing Follow-Up'], span: 2, required: true}),
          f('pcr_genotyping', 'MSP1/MSP2/GLURP PCR Correction', 'select', {options: ['Not Applicable', 'Recrudescence (True Failure)', 'New Infection', 'Pending Central Lab'], span: 2}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-022',
    title: 'Infectious Disease Outbreak (Ebola / Mpox / Viral) Trial Cohort eCRF',
    description: 'WHO/ISARIC harmonized outbreak research eCRF capturing viral load Ct values, WHO 10-point clinical progression ordinal scale, organ support, and Day 28 survival.',
    sections: [
      {
        id: 'isaric-outbreak',
        title: 'WHO / ISARIC Outbreak Clinical Trial Core Dataset',
        columns: 4,
        fields: [
          f('pathogen_target', 'Target Outbreak Pathogen', 'select', {options: ['Ebola / Filovirus', 'Mpox (Clade I/II)', 'Lassa / Viral Hemorrhagic Fever', 'Yellow Fever / Arbovirus', 'Cholera / Enteric', 'Novel Respiratory Virus'], span: 2, required: true}),
          f('rt_pcr_ct', 'RT-PCR Cycle Threshold (Ct Value)', 'number', {unit: 'Ct'}),
          f('who_ordinal_scale', 'WHO Clinical Progression Scale (0–10)', 'number', {unit: 'score', required: true}),
          f('oxygen_support', 'Highest Respiratory / Organ Support', 'select', {options: ['Room Air', 'Low-Flow O₂', 'High-Flow / NIV', 'Invasive Mechanical Ventilation', 'Vasopressors / RRT'], span: 2}),
          f('day28_vital_status', 'Day 28 Survival / Discharge Status', 'select', {options: ['Alive — Discharged Home', 'Alive — Still Hospitalized', 'Transferred', 'Deceased'], span: 2, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-023',
    title: 'Oncology RECIST 1.1 Tumor Response Assessment eCRF (CDISC TU/TR/RS)',
    description: 'Tracks target and non-target lesions, Sum of Diameters (SoD), new lesions, and overall RECIST 1.1 response (CR, PR, SD, PD).',
    sections: [
      {
        id: 'recist-core',
        title: 'RECIST 1.1 Imaging & Tumor Response Evaluation',
        columns: 4,
        fields: [
          f('imaging_modality', 'Imaging Modality', 'select', {options: ['CT with Contrast', 'MRI', 'PET-CT', 'Clinical Caliper'], required: true}),
          f('target_sod_mm', 'Sum of Target Lesion Diameters (SoD)', 'number', {unit: 'mm', required: true}),
          f('new_lesions', 'Unequivocal New Lesions Identified?', 'select', {options: ['No', 'Yes — Progressive Disease'], required: true}),
          f('recist_overall', 'Overall Timepoint Response (RECIST 1.1)', 'select', {options: ['CR — Complete Response', 'PR — Partial Response', 'SD — Stable Disease', 'PD — Progressive Disease', 'NE — Not Evaluable'], required: true}),
          f('lesion_measurements', 'Target Lesions Measurement Table (Max 5 Total / 2 per Organ)', 'items_table', {span: 4, tableHeaders: ['Lesion ID & Organ Site', 'Laterality / Modality', 'Baseline (mm)', 'Nadir (mm) / Current (mm)', '% Change & Node Axis Note']}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-024',
    title: 'Patient-Reported Outcome (PRO / EQ-5D-5L Quality of Life) eCRF',
    description: 'Captures validated 5-dimension patient quality-of-life responses (Mobility, Self-Care, Usual Activities, Pain/Discomfort, Anxiety/Depression) plus 0–100 Visual Analog Scale.',
    sections: [
      {
        id: 'pro-eq5d',
        title: 'EQ-5D-5L Health-Related Quality of Life Questionnaire',
        columns: 4,
        fields: [
          f('eq_mobility', '1. Mobility (1=No problems to 5=Unable)', 'select', {options: ['1 — No problems', '2 — Slight', '3 — Moderate', '4 — Severe', '5 — Unable'], required: true}),
          f('eq_selfcare', '2. Self-Care (Washing/Dressing)', 'select', {options: ['1 — No problems', '2 — Slight', '3 — Moderate', '4 — Severe', '5 — Unable'], required: true}),
          f('eq_activities', '3. Usual Activities', 'select', {options: ['1 — No problems', '2 — Slight', '3 — Moderate', '4 — Severe', '5 — Unable'], required: true}),
          f('eq_pain', '4. Pain / Discomfort', 'select', {options: ['1 — None', '2 — Slight', '3 — Moderate', '4 — Severe', '5 — Extreme'], required: true}),
          f('eq_anxiety', '5. Anxiety / Depression', 'select', {options: ['1 — None', '2 — Slight', '3 — Moderate', '4 — Severe', '5 — Extreme'], span: 2, required: true}),
          f('eq_vas', 'Health Today Visual Analog Scale (0=Worst to 100=Best)', 'number', {unit: '/100', span: 2, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-025',
    title: 'Protocol Deviation / Violation & CAPA Assessment eCRF (CDISC DV)',
    description: 'Documents protocol deviations (eligibility, visit window, IP dosing, consent, prohibited med), Major/Minor severity, IRB reportability, and Corrective/Preventive Action.',
    sections: [
      {
        id: 'dv-core',
        title: 'CDISC DV · Protocol Deviation & CAPA Record',
        columns: 4,
        fields: [
          f('dv_category', 'Deviation Category', 'select', {options: ['Informed Consent Process', 'Inclusion / Exclusion Waiver', 'Visit Out of Window', 'IP Dosing / Storage Excursion', 'Missed Safety Lab / Procedure', 'Prohibited Concomitant Medication'], span: 2, required: true}),
          f('dv_severity', 'Regulatory Severity', 'select', {options: ['Minor Deviation', 'Major / Important Deviation (Impacts Safety or Data)', 'Critical — Report to IRB & Sponsor'], span: 2, required: true}),
          f('dv_date', 'Date Deviation Occurred', 'date', {required: true}),
          f('dv_discovered', 'Date Discovered', 'date', {required: true}),
          f('dv_irb_reported', 'Reported to IRB / Ethics Committee?', 'select', {options: ['Not Required (Minor)', 'Submitted to IRB', 'Pending Submission'], span: 2}),
          f('dv_subject_safety_impact', 'Impacted Participant Safety, Rights, or Welfare?', 'select', {options: ['No', 'Yes — Immediate Medical Monitor Escalation'], span: 2, required: true}),
          f('dv_data_integrity_impact', 'Impacted Primary Endpoint Data Integrity?', 'select', {options: ['No', 'Yes — Flag for Per-Protocol Sensitivity Set'], span: 2, required: true}),
          f('dv_description', 'Root Cause Description & Corrective/Preventive Action (CAPA)', 'textarea', {rows: 4, span: 4, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-026',
    title: 'Hospitalization, ICU Admission & Concomitant Procedure eCRF',
    description: 'Logs inpatient admissions, ICU length of stay, blood transfusions, surgeries, and diagnostic procedures occurring during clinical trial participation.',
    sections: [
      {
        id: 'hosp-proc',
        title: 'Inpatient Utilization & Procedures (Link to SAE if Applicable)',
        columns: 4,
        fields: [
          f('admit_date', 'Hospital Admission Date', 'date', {required: true}),
          f('discharge_date', 'Discharge Date', 'date'),
          f('icu_required', 'ICU Admission Required?', 'select', {options: ['No', 'Yes — Specify Days & Interventions'], required: true}),
          f('linked_sae_no', 'Linked SAE Report Reference No.', 'text', {required: true}),
          f('procedures_list', 'Procedures, Transfusions & Discharge Diagnoses', 'textarea', {rows: 4, span: 4, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-027',
    title: 'Subject Withdrawal, Lost-to-Follow-Up & End-of-Study Disposition eCRF (CDISC DS)',
    description: 'Final CDISC DS disposition form capturing protocol completion, primary withdrawal reason, contact attempts for LTFU, and consent status for future data use.',
    sections: [
      {
        id: 'ds-eos',
        title: 'CDISC DS Domain · End-of-Study Subject Disposition',
        columns: 4,
        fields: [
          f('ds_status', 'Final Study Disposition', 'select', {options: ['Completed Protocol as Planned', 'Adverse Event / Safety Withdrawal', 'Withdrawal of Consent by Subject', 'Lost to Follow-Up (≥3 Contact Attempts)', 'Physician Decision / Treatment Failure', 'Protocol Non-Compliance', 'Death'], span: 2, required: true}),
          f('ds_date', 'Date of Final Contact / Disposition', 'date', {required: true}),
          f('ds_last_ip_date', 'Date of Last Investigational Product Dose', 'date'),
          f('ltfu_attempts', 'Documented Contact Attempts (Dates, Phone, Home Visit) or Withdrawal Details', 'textarea', {rows: 3, span: 4}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-028',
    title: 'Death / Fatal Outcome Narrative & Cause-of-Death Adjudication eCRF',
    description: 'Formal fatal outcome form recording exact date/time of death, primary/contributing causes, verbal autopsy or post-mortem findings, and blinded adjudication.',
    sections: [
      {
        id: 'death-core',
        title: 'Fatal Outcome & Endpoint Adjudication Record',
        columns: 4,
        fields: [
          f('death_date', 'Date of Death', 'date', {required: true}),
          f('death_location', 'Location of Death', 'select', {options: ['Study Hospital Ward / ICU', 'External Hospital', 'Home / Community', 'Unknown'], required: true}),
          f('primary_cause', 'Primary Cause of Death (ICD-10 / MedDRA)', 'text', {span: 2, required: true}),
          f('autopsy_done', 'Autopsy / Verbal Autopsy Performed?', 'select', {options: ['Yes — Report Attached to eTMF', 'Verbal Autopsy Completed', 'No'], span: 2}),
          f('death_ip_rel', 'Relationship to Study Intervention', 'select', {options: ['Not Related', 'Unlikely', 'Possibly Related', 'Probably / Definitely Related'], span: 2, required: true}),
          f('death_narrative', 'Clinical Summary & Independent Adjudication Notes', 'textarea', {rows: 4, span: 4, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-029',
    title: 'Data Query / Discrepancy Resolution & Audit Justification Form',
    description: 'Formal audit-trailed record for resolving automated range check discrepancies or manual CRA/Data Manager queries with original value, corrected value, and reason for change.',
    sections: [
      {
        id: 'qry-res',
        title: 'Data Clarification Form (DCF) · 21 CFR Part 11 Reason-for-Change',
        columns: 4,
        fields: [
          f('query_id', 'Data Query / DCF ID', 'text', {required: true}),
          f('target_crf_field', 'Affected eCRF & Field Key', 'text', {required: true}),
          f('old_value', 'Original Recorded Value', 'text', {required: true}),
          f('new_value', 'Corrected / Confirmed Value', 'text', {required: true}),
          f('change_reason', 'Audit Reason for Change', 'select', {options: ['Transcription Error Corrected per Source', 'Confirmed Accurate per Source Record', 'Unit Conversion Corrected', 'Missing Data Supplied from Hospital Chart'], span: 2, required: true}),
          f('query_resolution_status', 'Resolution Disposition', 'select', {options: ['Answered by Site — Awaiting DM Closure', 'Closed & Verified by Data Manager'], span: 2, required: true}),
          f('query_explanation', 'Site Coordinator Explanation & Source Document Citation', 'textarea', {rows: 3, span: 4, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-030',
    title: 'Source Data Verification (SDV) & CRA Monitoring Sign-Off Sheet',
    description: 'Documents CRA on-site or remote SDV completeness across consent, eligibility, primary endpoints, SAEs, and IP accountability for each subject casebook.',
    sections: [
      {
        id: 'sdv-sheet',
        title: 'Clinical Research Associate (CRA) SDV Verification Checklist',
        columns: 4,
        fields: [
          f('cra_name', 'Monitor / CRA Full Name', 'text', {span: 2, required: true}),
          f('sdv_date', 'SDV Review Date', 'date', {required: true}),
          f('sdv_mode', 'Monitoring Modality', 'select', {options: ['On-Site Source Review', 'Remote eSource Review', 'Risk-Based Targeted SDV'], required: true}),
          f('chk_sdv_icf', '100% Informed Consent & Eligibility Source Verified', 'checkbox', {span: 2}),
          f('chk_sdv_sae', '100% SAEs, Primary Endpoints & Labs Reconciled', 'checkbox', {span: 2}),
          f('sdv_findings', 'Open Action Items / Source Discrepancies Noted', 'textarea', {rows: 3, span: 4}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-031',
    title: 'Principal Investigator 21 CFR Part 11 Casebook Sign-Off eCRF',
    description: 'End-of-subject Investigator electronic signature attesting that all eCRFs, queries, AEs, and endpoint records for this participant are complete and accurate per ICH-GCP.',
    sections: [
      {
        id: 'pi-casebook',
        title: 'Principal Investigator Subject Casebook Attestation',
        columns: 4,
        fields: [
          f('pi_full_name', 'Principal Investigator Full Name & Credentials', 'text', {span: 2, required: true}),
          f('open_queries_count', 'Remaining Open Queries (Must Be 0)', 'number', {required: true}),
          f('all_visits_complete', 'All Protocol Visits & Endpoints Complete?', 'select', {options: ['Yes — Ready for Database Lock', 'No — Pending Follow-Up'], required: true}),
          f('pi_attestation_statement', 'ICH-GCP E6(R3) Attestation Statement', 'textarea', {rows: 3, span: 4, placeholder: 'I confirm that I have reviewed all case report forms for this subject and that the recorded data are complete, accurate, and supported by original clinical source documentation.'}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-032',
    title: 'Study Database Soft-Lock / Hard-Lock & CDISC Release Certificate',
    documentType: 'CERTIFICATE',
    description: 'Formal Data Management & Biostatistician sign-off certifying zero unresolved queries, 100% SAE reconciliation, MedDRA/WHO-DD coding completion, and CDISC ODM/SDTM freeze.',
    sections: [
      {
        id: 'db-lock',
        title: 'Database Lock Pre-Requisites & Release Sign-Off',
        columns: 4,
        fields: [
          f('lock_type', 'Database Lock Milestone', 'select', {options: ['Interim Analysis Soft-Lock', 'Final Study Hard-Lock', 'Authorized Unlock & Re-Lock'], span: 2, required: true}),
          f('subjects_locked', 'Total Subjects Locked', 'number', {required: true}),
          f('lock_timestamp', 'Freeze Date & UTC Timestamp', 'text', {required: true}),
          f('chk_zero_queries', 'Zero open/unanswered data queries across all sites', 'checkbox', {span: 2}),
          f('chk_sae_reconciled', '100% EDC vs Pharmacovigilance SAE database reconciliation completed', 'checkbox', {span: 2}),
          f('chk_coding_done', '100% MedDRA (AE/MH) & WHO-DD (ConMeds) medical coding approved', 'checkbox', {span: 2}),
          f('chk_cdisc_verified', 'CDISC ODM XML & SDTM datasets validated & checksum sealed', 'checkbox', {span: 2}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-033',
    title: 'Screen Failure & Exclusion Criterion Tracking eCRF (CDISC DS-SF)',
    description: 'Dedicated CONSORT-compliant Screen Failure eCRF documenting exact failed inclusion/exclusion code, clinical reason, and re-screening eligibility.',
    sections: [
      {
        id: 'sf-tracking',
        title: 'Screen Failure Determination & CONSORT Flow Record',
        columns: 4,
        fields: [
          f('sf_date', 'Date of Screen Failure Determination', 'date', {required: true}),
          f('sf_failed_criterion', 'Primary Failed Inclusion/Exclusion Code', 'text', {required: true, placeholder: 'e.g. INC-03 or EXC-02'}),
          f('sf_category', 'Screen Failure Category', 'select', {options: ['Inclusion Criterion Not Met', 'Exclusion Criterion Triggered', 'Consent Withdrawn Prior to Randomization', 'Lost to Follow-Up During Screening', 'Lab Value Out of Range'], span: 2, required: true}),
          f('sf_rescreen_eligible', 'Eligible for Future Re-Screening per Protocol?', 'select', {options: ['No — Permanently Ineligible', 'Yes — Re-Screening Permitted Once'], span: 2, required: true}),
          f('sf_clinical_referral', 'Routine Hospital Care Referral Arranged?', 'select', {options: ['Yes — Referred to Hospital OPD/Ward', 'Not Clinically Required'], span: 2, required: true}),
          f('sf_notes', 'Investigator Screen Failure Explanation', 'textarea', {rows: 3, span: 4, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-034',
    title: 'Emergency Code-Break / Unblinding Event & Medical Monitor Report eCRF',
    documentType: 'REPORT',
    description: 'Audit-trailed ICH-GCP emergency unblinding form recording acute clinical rationale, Medical Monitor authorization, code-break timestamp, and Sponsor notification.',
    sections: [
      {
        id: 'unblind-core',
        title: 'CRITICAL: Emergency Treatment Allocation Unblinding Record',
        columns: 4,
        fields: [
          f('unblind_datetime', 'Exact Date & Time of Code-Break', 'text', {required: true, placeholder: 'YYYY-MM-DD HH:MM'}),
          f('unblind_authorized_by', 'Authorizing Investigator / Medical Monitor', 'text', {span: 2, required: true}),
          f('unblind_method', 'Unblinding Mechanism', 'select', {options: ['IWRS Emergency Electronic Code-Break', 'Sealed Pharmacy Scratch Envelope', 'Sponsor Pharmacovigilance Unblinding'], required: true}),
          f('unblind_reason', 'Clinical Emergency Requiring Knowledge of Treatment Arm', 'textarea', {rows: 3, span: 4, required: true}),
          f('sponsor_notified_24h', 'Sponsor & IRB Notified Within 24 Hours?', 'select', {options: ['Yes — Timestamp Logged', 'Pending — Escalate Immediately'], span: 2, required: true}),
          f('continue_study_followup', 'Participant Continuing Safety Follow-Up?', 'select', {options: ['Yes — Off Study Drug, Continuing Follow-Up', 'No — Withdrawn'], span: 2, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-035',
    title: 'Protocol Diagnostics, Microbiology & Non-Oncology Imaging eCRF (CDISC PR/MB)',
    description: 'Captures trial-mandated diagnostic tests (Blood Culture, GeneXpert/AFB, Rapid Diagnostic Tests, Chest X-Ray, Ultrasound, Echocardiography) and clinical significance.',
    sections: [
      {
        id: 'diag-mb-pr',
        title: 'Trial-Mandated Microbiology & Diagnostic Imaging Findings',
        columns: 4,
        fields: [
          f('diag_modality', 'Diagnostic Test / Imaging Modality', 'select', {options: ['Chest X-Ray (CXR)', 'Abdominal / Point-of-Care Ultrasound', 'Echocardiogram (LVEF)', 'Blood / Sputum Culture & Sensitivity', 'GeneXpert MTB/RIF or PCR Assay', 'Rapid Diagnostic Test (RDT)'], span: 2, required: true}),
          f('diag_performed_date', 'Date Performed', 'date', {required: true}),
          f('diag_cs_status', 'Clinical Significance', 'select', {options: ['Normal / Negative', 'Abnormal — Not Clinically Significant', 'Abnormal — Clinically Significant (Link AE/MH)'], required: true}),
          f('diag_results', 'Quantitative Values, Organism Identified, Antimicrobial Susceptibility or Radiologist Impression', 'textarea', {rows: 4, span: 4, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-036',
    title: 'Subject Re-Consent & Protocol Amendment Acknowledgment eCRF',
    description: 'ICH-GCP 4.8.2 form documenting active participant re-consent following IRB approval of a revised Informed Consent Form or new safety information.',
    sections: [
      {
        id: 'reconsent-core',
        title: 'Mid-Study Re-Consent Verification (ICH-GCP 4.8.2)',
        columns: 4,
        fields: [
          f('new_icf_version', 'New IRB-Approved ICF Version', 'text', {required: true}),
          f('new_icf_irb_date', 'IRB Approval Date of New ICF', 'date', {required: true}),
          f('reconsent_date', 'Date Participant Re-Consented', 'date', {required: true}),
          f('reconsent_decision', 'Participant Decision', 'select', {options: ['Agreed & Signed New ICF — Continuing Study', 'Declined Re-Consent — Withdrawn (File DS eCRF)'], required: true}),
          f('reconsent_clinician', 'Delegated Clinician Explaining Amendments', 'text', {span: 2, required: true}),
          f('chk_new_copy_given', 'Signed copy of updated ICF given to participant', 'checkbox', {span: 2}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-037',
    title: 'Vulnerable Population, Pediatric Assent & Legally Authorized Representative (LAR) Consent eCRF',
    description: 'ICH-GCP 4.8.12/4.8.14 eCRF documenting impartial witness, pediatric assent, or LAR proxy consent for ICU, severe malaria, and minor trial participants.',
    sections: [
      {
        id: 'lar-assent-core',
        title: 'Proxy / LAR / Pediatric Assent & Impartial Witness Record',
        columns: 4,
        fields: [
          f('consent_pathway', 'Consent Pathway', 'select', {options: ['Parent / Legal Guardian + Pediatric Assent', 'Legally Authorized Representative (Incapacitated Adult)', 'Impartial Witness (Illiterate / Visually Impaired Participant)', 'Emergency Deferred Consent (IRB Pre-Approved)'], span: 2, required: true}),
          f('lar_full_name', 'LAR / Guardian / Impartial Witness Full Name', 'text', {span: 2, required: true}),
          f('lar_relationship', 'Legal Relationship to Subject', 'text', {required: true}),
          f('assent_obtained', 'Pediatric / Subject Assent Obtained?', 'select', {options: ['Yes — Signed Written Assent', 'Yes — Verbal Assent Witnessed', 'Not Applicable (Age <7 or Comatose)'], required: true}),
          f('deferred_reconsent_due', 'Deferred Subject Personal Re-Consent Target Date', 'date'),
          f('lar_interpreter_lang', 'Interpreter Language / Assent Version Date', 'text', {placeholder: 'e.g. N/A or French · v1.2'}),
          f('lar_notes', 'Capacity Assessment, Thumbprint / Witness Verification & Interpreter Details', 'textarea', {rows: 3, span: 4, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-038',
    title: 'Biobank, Pharmacogenomic & Future Research Specimen Custody eCRF (CDISC BS/PC)',
    description: 'Captures optional biobank/genomic consent opt-in, aliquot barcode IDs, centrifugation/freezing timestamps, and -80°C freezer custody for translational research.',
    sections: [
      {
        id: 'biobank-core',
        title: 'Translational Specimen Collection & Cryo-Storage Custody',
        columns: 4,
        fields: [
          f('biobank_consent', 'Optional Biobank / Future Genomic Testing Consent', 'select', {options: ['Opted In — Signed Separate Biobank ICF', 'Opted Out — Do Not Collect Optional Samples'], span: 2, required: true}),
          f('specimen_matrix', 'Specimen Matrix', 'select', {options: ['Whole Blood (EDTA / PAXgene RNA)', 'Plasma Aliquots', 'PBMC Cryovials', 'Dried Blood Spot (DBS)', 'Tissue / Biopsy Block'], required: true}),
          f('aliquot_barcode', 'Primary Aliquot Barcode / Cryovial ID', 'text', {required: true}),
          f('collection_datetime', 'Collection Date & Time (UTC/Local)', 'text', {required: true, placeholder: 'YYYY-MM-DD HH:MM'}),
          f('freeze_datetime', 'Time Placed in -80°C / LN2 Freezer', 'text', {required: true, placeholder: 'YYYY-MM-DD HH:MM'}),
          f('freezer_box_slot', 'Freezer ID / Rack / Box / Slot Coordinates', 'text', {span: 2, required: true}),
          f('biobank_notes', 'Hemolysis Check, Processing Deviations & Central Biobank Manifest Ref', 'textarea', {rows: 3, span: 4}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-039',
    title: 'Intercurrent Illness & Non-Drug Concomitant Procedure eCRF (CDISC PR/MH)',
    description: 'Documents non-pharmacological medical/surgical procedures, blood transfusions, oxygen/ventilation, dialysis, and intercurrent events impacting trial endpoints.',
    sections: [
      {
        id: 'concom-proc-core',
        title: 'Concomitant Procedure / Supportive Intervention Record',
        columns: 4,
        fields: [
          f('proc_name', 'Procedure / Intervention Name (SNOMED / ICD-10-PCS)', 'text', {span: 2, required: true}),
          f('proc_category', 'Intervention Category', 'select', {options: ['Blood / Packed RBC Transfusion', 'Supplemental O2 / Mechanical Ventilation', 'Renal Replacement / Dialysis', 'Surgical / Invasive Procedure', 'Radiotherapy / Device Intervention'], span: 2, required: true}),
          f('proc_start_date', 'Start Date', 'date', {required: true}),
          f('proc_end_date', 'End Date (if completed)', 'date'),
          f('proc_indication', 'Clinical Indication (Link AE / Medical History ID)', 'text', {span: 2, required: true}),
          f('proc_details', 'Volume / Parameters, Facility Performing Procedure & Outcome', 'textarea', {rows: 3, span: 4, required: true}),
        ],
      },
    ],
  }),
  makeEdcTemplate({
    code: 'EDC-CRF-040',
    title: 'Unscheduled Dose Modification, Interruption & Re-Challenge eCRF (CDISC EC/EX)',
    description: 'Tracks protocol-defined toxicity dose reductions, temporary treatment holds, permanent IP discontinuation due to AE/lab abnormality, and Investigator re-challenge decisions.',
    sections: [
      {
        id: 'dose-mod-core',
        title: 'Investigational Product Dose Adjustment & Toxicity Management',
        columns: 4,
        fields: [
          f('dose_action', 'Action Taken With Study Treatment', 'select', {options: ['Dose Reduced per Protocol Table', 'Temporarily Interrupted / Held', 'Re-Challenged at Reduced Dose', 'Re-Challenged at Full Dose', 'Permanently Discontinued'], span: 2, required: true}),
          f('action_date', 'Effective Date of Dose Action', 'date', {required: true}),
          f('primary_reason', 'Primary Reason', 'select', {options: ['Adverse Event / Toxicity (Link AE ID)', 'Laboratory Abnormality (Hy’s Law / Renal / Cytopenia)', 'Subject Non-Compliance / Vomiting', 'Drug-Drug Interaction', 'Pharmacy / Supply Hold'], required: true}),
          f('previous_dose', 'Prior Regimen / Dose', 'text', {span: 2, required: true}),
          f('new_dose', 'Adjusted Regimen / New Dose (or 0 if Held)', 'text', {span: 2, required: true}),
          f('rechallenge_outcome', 'Re-Challenge Tolerance / Clinical Rationale & Medical Monitor Consultation', 'textarea', {rows: 3, span: 4, required: true}),
        ],
      },
    ],
  }),
];

// ═════════════════════════════════════════════════════════════════════════════
// 48 eTMF ESSENTIAL REGULATORY FORMS COVERING ALL 11 DIA REFERENCE MODEL ZONES
// ═════════════════════════════════════════════════════════════════════════════
const ETMF_TEMPLATES: SeedTemplate[] = [
  makeEtmfTemplate({
    code: 'ETMF-Z01-001', zoneCode: '01', artifactCode: '01.01.01', level: 'TRIAL',
    title: 'Trial Master File (TMF) Management Plan & Index',
    description: 'Defines TMF structure (DIA v3.3.1), filing timelines, QC sampling thresholds, completeness KPIs, and long-term archival custody.',
    sections: [{id: 'z01-001', title: 'TMF Governance & Completeness Targets', columns: 4, fields: [
      f('tmf_owner', 'TMF Process Owner / Lead', 'text', {span: 2, required: true}),
      f('filing_sla_days', 'Target Filing Timeliness SLA (Days)', 'number', {unit: 'days', required: true}),
      f('qc_sample_pct', 'QC Review Coverage (%)', 'number', {unit: '%', required: true}),
      f('tmf_scope', 'Included DIA Zones, Archival Retention Period (Years) & Inspection Readiness Cadence', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z01-002', zoneCode: '01', artifactCode: '01.01.03', level: 'TRIAL',
    title: 'Clinical Trial Governance Charter & Communication Plan',
    description: 'Lists Trial Steering Committee members, Sponsor/CRO escalation paths, site communication cadences, and emergency safety hotlines.',
    sections: [{id: 'z01-002', title: 'Trial Governance & Escalation Directory', columns: 4, fields: [
      f('study_chair', 'Trial Steering Committee Chair', 'text', {span: 2, required: true}),
      f('medical_monitor', '24/7 Medical Monitor & Emergency Contact', 'text', {span: 2, required: true}),
      f('comm_matrix', 'Stakeholder Roles, Meeting Cadence & Escalation Thresholds', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z01-003', zoneCode: '01', artifactCode: '01.01.09', level: 'TRIAL',
    title: 'Trial Risk Management & Quality Tolerance Limits (QTL) Plan',
    description: 'ICH-GCP E6(R3) Quality-by-Design (QbD) risk register identifying critical-to-quality factors, Key Risk Indicators (KRIs), and mitigation plans.',
    sections: [{id: 'z01-003', title: 'ICH-GCP E6(R3) Critical-to-Quality Risk Register', columns: 4, fields: [
      f('qtl_consent', 'QTL 1: Informed Consent Error Tolerance (%)', 'number', {unit: '%', required: true}),
      f('qtl_ltfu', 'QTL 2: Max Lost-to-Follow-Up Threshold (%)', 'number', {unit: '%', required: true}),
      f('qtl_sae', 'QTL 3: 24-Hour SAE Reporting Timeliness Target (%)', 'number', {unit: '%', required: true}),
      f('qtl_sdv', 'Risk-Based Monitoring Strategy', 'select', {options: ['100% Targeted Critical Data + Remote KRI', '100% Full On-Site SDV', 'Centralized Statistical Monitoring'], required: true}),
      f('risk_mitigations', 'Top Trial Risks, Impact/Probability Score & Mitigation Actions', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z01-004', zoneCode: '01', artifactCode: '01.03.01', level: 'TRIAL',
    title: 'Clinical Trial Monitoring Plan (CMP) & Risk-Based SDV Strategy',
    description: 'Defines on-site/remote CRA monitoring frequency, 100% critical data SDV scope (ICF, eligibility, primary endpoints, SAEs), query turnaround SLAs, and escalation triggers.',
    sections: [{id: 'z01-004', title: 'Monitoring Cadence & Source Verification Scope', columns: 4, fields: [
      f('lead_cra', 'Lead Clinical Research Associate / Clinical Trial Manager', 'text', {span: 2, required: true}),
      f('imv_frequency', 'On-Site / Remote Monitoring Cadence', 'text', {span: 2, required: true, placeholder: 'e.g. Every 8 weeks or every 15 subjects'}),
      f('sdv_critical_scope', '100% SDV Critical Data Fields & eSource Verification Rules', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z02-001', zoneCode: '02', artifactCode: '02.01.02', level: 'TRIAL',
    title: 'Clinical Study Protocol Signature Page & Amendment History',
    description: 'Formal Sponsor and Principal Investigator agreement to conduct the study in strict compliance with the approved protocol, Declaration of Helsinki, and ICH-GCP.',
    sections: [{id: 'z02-001', title: 'Protocol Version & Investigator Commitment', columns: 4, fields: [
      f('protocol_title', 'Full Clinical Study Protocol Title', 'text', {span: 4, required: true}),
      f('protocol_phase', 'Clinical Trial Phase', 'select', {options: ['Phase I', 'Phase II', 'Phase III', 'Phase IV', 'Observational / Registry'], required: true}),
      f('amendment_no', 'Protocol Amendment Number', 'text', {required: true, placeholder: 'Original v1.0 or Amendment 1'}),
      f('ind_cta_ref', 'IND / EudraCT / PACTR / MoH Reference', 'text', {span: 2}),
      f('amendment_summary', 'Summary of Protocol Changes & Rationale', 'textarea', {rows: 4, span: 4}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z02-002', zoneCode: '02', artifactCode: '02.01.01', level: 'TRIAL',
    title: 'Investigator’s Brochure (IB) Receipt & Acknowledgment Log',
    description: 'Confirms site receipt, review, and version-controlled distribution of the current Investigator’s Brochure and Reference Safety Information (RSI).',
    sections: [{id: 'z02-002', title: 'Investigator’s Brochure & RSI Verification', columns: 4, fields: [
      f('ib_edition', 'IB Edition / Version & Release Date', 'text', {span: 2, required: true}),
      f('rsi_section', 'Reference Safety Information (RSI) Effective Date', 'date', {required: true}),
      f('ib_received_date', 'Site Receipt Date', 'date', {required: true}),
      f('ib_safety_updates', 'Key New Safety Findings or Contradictions Communicated to Site Staff', 'textarea', {rows: 3, span: 4}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z02-003', zoneCode: '02', artifactCode: '02.02.01', level: 'TRIAL',
    title: 'Master Informed Consent Form (ICF) & Patient Information Sheet',
    description: 'ICH-GCP 4.8 compliant master participant information and bilingual consent form with compensation, confidentiality, voluntary withdrawal, and ethics contact clauses.',
    sections: [{id: 'z02-003', title: 'Master ICF Regulatory Elements Checklist', columns: 4, fields: [
      f('icf_master_ver', 'Master ICF Version & Languages', 'text', {span: 2, required: true}),
      f('irb_stamp_date', 'IRB Approval Stamp Date', 'date', {required: true}),
      f('reconsent_req', 'Requires Re-Consent of Active Subjects?', 'select', {options: ['No', 'Yes — Mandatory Next Visit Re-Consent'], required: true}),
      f('icf_elements', 'Summary of Study Purpose, Risks, Benefits, Compensation & Data Privacy Terms', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z02-004', zoneCode: '02', artifactCode: '02.03.01', level: 'TRIAL',
    title: 'Clinical Trial Insurance Certificate & Sponsor Indemnity Cover',
    description: 'Tracks no-fault clinical trial subject liability insurance policy number, insurer, coverage limits, country territory, and renewal expiration alert.',
    sections: [{id: 'z02-004', title: 'Clinical Trial Liability Insurance Record', columns: 4, fields: [
      f('insurer_name', 'Underwriting Insurance Company', 'text', {span: 2, required: true}),
      f('policy_number', 'Policy / Certificate Number', 'text', {required: true}),
      f('coverage_amount', 'Aggregate Coverage Limit (USD / EUR / XAF)', 'text', {required: true}),
      f('policy_effective_date', 'Policy Effective Date', 'date', {required: true}),
      f('policy_expiry_date', 'Policy Renewal / Expiry Date', 'date', {required: true}),
      f('covered_countries', 'Covered Jurisdictions & Subject Cap', 'text', {span: 2, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z02-005', zoneCode: '02', artifactCode: '02.01.04', level: 'TRIAL',
    title: 'Case Report Form (CRF) Completion Guidelines & Annotated aCRF (CDISC)',
    description: 'Official field-by-field eCRF entry instructions and CDISC CDASH/SDTM annotation reference ensuring uniform multi-site data capture and zero missing-field conventions.',
    sections: [{id: 'z02-005', title: 'aCRF & Data Entry Conventions', columns: 4, fields: [
      f('acrf_version', 'Annotated CRF Version & Release Date', 'text', {span: 2, required: true}),
      f('cdisc_ig_ver', 'CDISC CDASH / SDTM Implementation Guide Version', 'text', {span: 2, required: true, placeholder: 'CDASH v2.2 / SDTM-IG v3.4'}),
      f('acrf_conventions', 'Missing Data Codes (ND/NK/NA), Date Formats, Unit Rules & Query Response Timelines', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z03-001', zoneCode: '03', artifactCode: '03.01.01', level: 'COUNTRY',
    title: 'National Regulatory Authority (CTA / IND / MoH) Submission Dossier',
    description: 'Records Clinical Trial Application submission to National Medicines Regulatory Authority (MINSANTE/DPML, NAFDAC, FDA, EMA, SAHPRA) with dossier checklist.',
    sections: [{id: 'z03-001', title: 'Regulatory Submission Dossier Tracking', columns: 4, fields: [
      f('reg_authority', 'National Regulatory Authority Name', 'text', {span: 2, required: true}),
      f('submission_type', 'Submission Type', 'select', {options: ['Initial CTA / IND', 'Substantial Protocol Amendment', 'Annual Safety Report (DSUR)', 'End-of-Trial Notification'], required: true}),
      f('submission_date', 'Submission Date', 'date', {required: true}),
      f('dossier_contents', 'Submitted Package Checklist (Protocol, IB, IMPD/GMP, Ethics, Insurance)', 'textarea', {rows: 3, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z03-002', zoneCode: '03', artifactCode: '03.01.02', level: 'COUNTRY',
    title: 'Regulatory Authority Approval & IP Import License Record',
    description: 'Official national authorization letter and customs import permit for investigational medicinal products and laboratory kits.',
    sections: [{id: 'z03-002', title: 'Regulatory Authorization & Import Clearance', columns: 4, fields: [
      f('auth_number', 'Official Authorization / Visa Number', 'text', {span: 2, required: true}),
      f('approval_date', 'Date Approved', 'date', {required: true}),
      f('import_permit_no', 'IP Customs Import Permit No.', 'text'),
      f('conditions_of_approval', 'Special Regulatory Conditions or Post-Approval Commitments', 'textarea', {rows: 3, span: 4}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z03-003', zoneCode: '03', artifactCode: '03.04.01', level: 'TRIAL',
    title: 'Public Trial Registry Proof (ClinicalTrials.gov / PACTR / WHO ICTRP)',
    description: 'Verifies public prospective trial registration prior to first-patient-in (FPI) per ICMJE & WHO transparency standards.',
    sections: [{id: 'z03-003', title: 'Public Registry Identification', columns: 4, fields: [
      f('registry_name', 'Primary Registry', 'select', {options: ['PACTR (Pan African Clinical Trials Registry)', 'ClinicalTrials.gov (NCT)', 'ISRCTN', 'EU CTIS', 'WHO ICTRP'], span: 2, required: true}),
      f('registry_id', 'Public Registration ID (e.g. PACTR2026... / NCT...)', 'text', {required: true}),
      f('registration_date', 'Date Publicly Registered', 'date', {required: true}),
      f('registry_notes', 'Last Registry Sync & Results Posting Due Date', 'textarea', {rows: 2, span: 4}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z04-001', zoneCode: '04', artifactCode: '04.01.02', level: 'SITE',
    title: 'IRB / Institutional Ethics Committee Submission & Approval Letter',
    description: 'Tracks National or Institutional Ethics Committee approval number, approved document versions (Protocol/ICF), continuing review expiry date, and stipulations.',
    sections: [{id: 'z04-001', title: 'IRB / Ethics Committee Approval Record', columns: 4, fields: [
      f('irb_name', 'Ethics Committee / IRB Name', 'text', {span: 2, required: true}),
      f('irb_approval_no', 'Ethical Clearance Number', 'text', {required: true}),
      f('irb_approval_date', 'Approval Date', 'date', {required: true}),
      f('irb_expiry_date', 'Continuing Review / Ethics Expiry Date', 'date', {span: 2, required: true}),
      f('irb_review_type', 'Review Pathway', 'select', {options: ['Full Board Review', 'Expedited Review', 'Continuing Renewal', 'Amendment Approval'], span: 2, required: true}),
      f('approved_docs', 'Exact Document Versions Approved (Protocol, ICF, Recruitment Ads, Questionnaires)', 'textarea', {rows: 3, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z04-002', zoneCode: '04', artifactCode: '04.01.04', level: 'SITE',
    title: 'Ethics Committee Membership Roster & ICH-GCP Compliance Statement',
    description: 'Verifies that the reviewing IRB/IEC is properly constituted (scientific, non-scientific, independent members) and operates in compliance with ICH-GCP.',
    sections: [{id: 'z04-002', title: 'IRB / IEC Quorum & GCP Constitution Verification', columns: 4, fields: [
      f('irb_chair', 'IRB / IEC Chairperson Name', 'text', {span: 2, required: true}),
      f('fwa_number', 'OHRP FWA / National Accreditation Number', 'text', {span: 2}),
      f('roster_summary', 'Voting Quorum Confirmation & Conflict-of-Interest Abstention Note', 'textarea', {rows: 3, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z04-003', zoneCode: '04', artifactCode: '04.03.01', level: 'TRIAL',
    title: 'DSMB / Data Safety Monitoring Board Charter & Meeting Minutes',
    description: 'Records independent DSMB composition, interim safety/futility stopping boundaries, open/closed session determinations, and continue/modify/stop recommendation.',
    sections: [{id: 'z04-003', title: 'Independent DSMB Review & Recommendation', columns: 4, fields: [
      f('dsmb_chair', 'Independent DSMB Chair', 'text', {span: 2, required: true}),
      f('dsmb_meeting_date', 'Review Meeting Date', 'date', {required: true}),
      f('dsmb_recommendation', 'Formal DSMB Recommendation', 'select', {options: ['Continue Study Unmodified', 'Continue With Protocol Safety Modification', 'Pause Enrollment Pending Investigation', 'Terminate Study (Efficacy / Futility / Safety)'], required: true}),
      f('dsmb_minutes', 'Open-Session Summary of Safety Data Reviewed & Action Items', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z05-001', zoneCode: '05', artifactCode: '05.01.02', level: 'SITE',
    title: 'Site Selection & Feasibility Qualification Visit Report',
    description: 'Assesses candidate hospital patient volume, PI experience, pharmacy cold-chain security, laboratory capability, internet/power backup, and archival room suitability.',
    sections: [{id: 'z05-001', title: 'Pre-Study Site Qualification Assessment', columns: 4, fields: [
      f('candidate_pi', 'Proposed Principal Investigator', 'text', {span: 2, required: true}),
      f('est_monthly_enroll', 'Projected Monthly Enrollment', 'number', {unit: 'subjects/mo'}),
      f('site_decision', 'Qualification Outcome', 'select', {options: ['Recommended for Selection', 'Conditional (Resolve Gaps)', 'Not Selected'], required: true}),
      f('facility_audit', 'Pharmacy, Cold-Chain, Lab, Emergency Backup & Archive Findings', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z05-002', zoneCode: '05', artifactCode: '05.04.01', level: 'SITE',
    title: 'Site Initiation Visit (SIV) Report & Green-Light Readiness Sign-Off',
    description: 'Confirms protocol training, EDC/eTMF system access, IP delivery, ethics approval, and formal green-light authorization to start screening subjects.',
    sections: [{id: 'z05-002', title: 'SIV Training & Activation Checklist', columns: 4, fields: [
      f('siv_date', 'Site Initiation Visit Date', 'date', {required: true}),
      f('siv_attendees_count', 'Site Staff Trained & Logged', 'number', {required: true}),
      f('greenlight_status', 'Enrollment Green-Light Status', 'select', {options: ['GREEN LIGHT — Authorized to Screen', 'HOLD — Pending Regulatory/IP Item'], span: 2, required: true}),
      f('siv_topics', 'Training Agenda Covered (Protocol, ICF, SAE 24h, EDC, IP Handling, Audit Trail)', 'textarea', {rows: 3, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z05-003', zoneCode: '05', artifactCode: '05.02.18', level: 'SITE',
    title: 'Site Delegation of Authority (DOA) & Signature Log',
    description: 'Inspection-critical master roster documenting every site staff member’s delegated trial tasks (consent, exam, eCRF entry, IP dispensing), start/end dates, initials, and PI authorization.',
    sections: [{id: 'z05-003', title: 'Site Staff Delegation & Authorized Duties Matrix', columns: 4, fields: [
      f('pi_name', 'Delegating Principal Investigator', 'text', {span: 2, required: true}),
      f('doa_last_updated', 'Last Roster Review Date', 'date', {required: true}),
      f('active_staff_count', 'Total Delegated Staff', 'number', {required: true}),
      f('doa_table', 'Site Delegation of Authority (DOA) & Signature Matrix', 'items_table', {span: 4, required: true, tableHeaders: ['Full Name, Credentials & Role', 'CV/GCP/License Valid (Y/N)', 'Delegated Task Codes (1–10)', 'Start Date → End Date', 'Handwritten Initials / PI Sign-Off Date']}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z05-004', zoneCode: '05', artifactCode: '05.02.04', level: 'SITE',
    title: 'Investigator CV, Medical License & GCP Training Certificate Record',
    description: 'Verifies current signed/dated Investigator CV (≤2 years), active medical/nursing/pharmacy council license, and valid ICH-GCP E6(R3) certification with expiry tracking.',
    sections: [{id: 'z05-004', title: 'Investigator Credentials & GCP Verification', columns: 4, fields: [
      f('inv_name', 'Investigator / Sub-I Full Name', 'text', {span: 2, required: true}),
      f('med_license_no', 'Medical / Professional License No.', 'text', {required: true}),
      f('license_expiry_date', 'Medical License Expiry Date', 'date', {required: true}),
      f('gcp_cert_date', 'ICH-GCP Training Completion Date', 'date', {required: true}),
      f('gcp_expiry_date', 'GCP Certificate Renewal Due Date', 'date', {required: true}),
      f('cv_signed_date', 'Signed CV Date (Must Be ≤2 Years Old)', 'date', {required: true}),
      f('licensing_council', 'Licensing Authority / Medical Council', 'text', {required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z05-005', zoneCode: '05', artifactCode: '05.02.02', level: 'SITE',
    title: 'Financial Disclosure (FDA Form 1572 / Conflict of Interest) Statement',
    description: 'Records Investigator statement of commitment (1572 equivalent) and disclosable financial interests or equity with the trial sponsor.',
    sections: [{id: 'z05-005', title: 'Investigator Statement & Financial Conflict Disclosure', columns: 4, fields: [
      f('inv_full_name', 'Principal / Sub-Investigator Name', 'text', {span: 2, required: true}),
      f('coi_declared', 'Any Disclosable Financial Interest?', 'select', {options: ['None — Zero Financial Conflict', 'Yes — Detailed Disclosure Attached'], span: 2, required: true}),
      f('facility_lab_list', 'Study Site Address, Clinical Labs & IRB Identified (1572 Sections 3–5)', 'textarea', {rows: 3, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z05-006', zoneCode: '05', artifactCode: '05.04.03', level: 'SITE',
    title: 'Clinical Monitoring Visit Report (IMV) & Follow-Up Action Letter',
    description: 'Structured CRA Interim Monitoring Visit report summarizing enrollment, SDV progress, consent review, SAE/deviation checks, IP reconciliation, and site follow-up actions.',
    sections: [{id: 'z05-006', title: 'Interim Monitoring Visit Findings', columns: 4, fields: [
      f('imv_number', 'Monitoring Visit Number', 'text', {required: true, placeholder: 'e.g. IMV #02'}),
      f('imv_dates', 'Visit Date(s)', 'text', {required: true}),
      f('subjects_reviewed', 'Subjects / eCRFs SDV Reviewed', 'number', {required: true}),
      f('open_action_items', 'New Action Items Raised', 'number', {required: true}),
      f('imv_summary', 'Key Findings (Consent, Source Data, IP, eTMF Gaps) & Due Dates for CAPA', 'textarea', {rows: 5, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z05-007', zoneCode: '05', artifactCode: '05.04.06', level: 'SITE',
    title: 'Site Screening, Enrollment & Subject Identification Master Log',
    description: 'Site-confidential crosswalk log linking screened/enrolled Subject IDs, dates of consent, screen failure reasons, and completion status (retained securely at site).',
    sections: [{id: 'z05-007', title: 'Confidential Subject Screening & Enrollment Roster', columns: 4, fields: [
      f('total_screened', 'Total Subjects Screened to Date', 'number', {required: true}),
      f('total_enrolled', 'Total Randomized / Enrolled', 'number', {required: true}),
      f('total_screen_fail', 'Total Screen Failures', 'number', {required: true}),
      f('log_cutoff_date', 'Log Cut-Off Date', 'date', {required: true}),
      f('roster_entries', 'Subject Identification & Status Master Log', 'items_table', {span: 4, tableHeaders: ['Screening / Subject ID', 'Initials (Site Only)', 'ICF Signed Date', 'Outcome (Enrolled + Rnd # / SF Reason)', 'Current Disposition / Notes']}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z05-008', zoneCode: '05', artifactCode: '05.04.08', level: 'SITE',
    title: 'Site Close-Out Visit (COV) & Archival Handover Report',
    description: 'Confirms final eCRF/query closure, IP return/destruction, final ethics notification, and 15–25 year Investigator Site File (ISF) retention custody.',
    sections: [{id: 'z05-008', title: 'Site Close-Out & Essential Records Archival', columns: 4, fields: [
      f('cov_date', 'Close-Out Visit Date', 'date', {required: true}),
      f('archive_location', 'Essential Records Archive Location & Custodian', 'text', {span: 2, required: true}),
      f('retention_until_yr', 'Mandatory Archive Retention Until (Year)', 'number', {required: true}),
      f('cov_checklist', 'Confirmation of Final IP Reconciliation, Query Closure, IRB Close-Out & ISF Inventory', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z05-009', zoneCode: '05', artifactCode: '05.02.10', level: 'SITE',
    title: 'Site Protocol, Amendment & EDC/eTMF Staff Training Attendance Log',
    description: 'Inspection-critical ICH-GCP record verifying every delegated site staff member completed documented protocol, amendment, SAE, and EDC/eTMF training prior to performing study duties.',
    sections: [{id: 'z05-009', title: 'Protocol & System Training Attendance Record', columns: 4, fields: [
      f('training_topic', 'Training Topic / Protocol Amendment Version', 'text', {span: 2, required: true}),
      f('trainer_name', 'Trainer / CRA / PI Full Name', 'text', {required: true}),
      f('training_date', 'Training Session Date', 'date', {required: true}),
      f('attendees_log', 'Protocol, Amendment & EDC/eTMF Staff Training Log', 'items_table', {span: 4, required: true, tableHeaders: ['Attendee Name & Role', 'Method (Live / Virtual / Self-Read)', 'Quiz / Competency Score', 'Completion Date (Pre-Duty?)', 'Signature / Initials']}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z06-001', zoneCode: '06', artifactCode: '06.02.01', level: 'SITE',
    title: 'Investigational Product (IP) Pharmacy Accountability & Dispensing Log',
    description: 'Tracks batch/lot receipt, expiry, subject-by-subject kit dispensing, returned unused tablets/vials, and running balance per ICH-GCP 4.6.',
    sections: [{id: 'z06-001', title: 'Site Pharmacy IP Inventory & Dispensing Ledger', columns: 4, fields: [
      f('ip_name_strength', 'Investigational Product Name & Strength', 'text', {span: 2, required: true}),
      f('ip_lot_expiry', 'Batch / Lot No. & Expiry Date', 'text', {span: 2, required: true}),
      f('ip_ledger', 'Site Pharmacy IP Receipt, Dispensing & Return Ledger', 'items_table', {span: 4, required: true, tableHeaders: ['Date & Transaction Type', 'Kit ID / Batch / Expiry', 'Subject ID & Visit', 'In / Out / Returned Qty', 'Running Balance & Pharmacist Initials']}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z06-002', zoneCode: '06', artifactCode: '06.02.03', level: 'SITE',
    title: 'Cold-Chain Storage Temperature Excursion & Calibration Log',
    description: 'Monitors 2–8°C / -20°C / 15–25°C IP storage conditions, NIST-traceable thermometer calibration certificates, and formal quarantine/stability assessment for any temperature excursion.',
    sections: [{id: 'z06-002', title: 'IP Temperature Monitoring & Excursion Disposition', columns: 4, fields: [
      f('storage_range', 'Required Storage Range', 'select', {options: ['2°C to 8°C (Refrigerated)', '15°C to 25°C (Ambient)', '-20°C Freezer', '-80°C Ultra-Low'], required: true}),
      f('logger_serial', 'Calibrated Data Logger Serial & Calibration Expiry', 'text', {span: 2, required: true}),
      f('excursion_occurred', 'Temperature Excursion Detected?', 'select', {options: ['No — In Range', 'YES — Quarantined Pending Sponsor Stability Ruling'], required: true}),
      f('excursion_details', 'Min/Max Temp Recorded, Duration Out-of-Range, Affected Kits & Sponsor Stability Disposition', 'textarea', {rows: 4, span: 4}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z06-003', zoneCode: '06', artifactCode: '06.02.06', level: 'SITE',
    title: 'IP Shipment, Certificate of Analysis (CoA) & Destruction Certificate',
    description: 'Verifies GMP batch release Certificate of Analysis, shipment receipt condition, and witnessed disposal/destruction of expired or returned study drug.',
    sections: [{id: 'z06-003', title: 'Shipment Receipt / Witnessed Destruction Record', columns: 4, fields: [
      f('record_mode', 'Record Type', 'select', {options: ['Shipment Receipt & CoA Verification', 'Return to Sponsor Depot', 'Witnessed On-Site Pharmacy Destruction'], span: 2, required: true}),
      f('waybill_or_dest_ref', 'Waybill / Destruction Certificate Ref No.', 'text', {span: 2, required: true}),
      f('kits_manifest', 'Kit Numbers, Quantities, Condition on Arrival / Destruction Method & Witness Name', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z07-001', zoneCode: '07', artifactCode: '07.01.01', level: 'TRIAL',
    title: 'Pharmacovigilance Safety Management Plan & CIOMS/MedWatch Log',
    description: 'Defines 24-hour SAE reporting workflows, SUSAR 7/15-day expedited timelines, MedDRA coding conventions, and unblinding procedures.',
    sections: [{id: 'z07-001', title: 'Pharmacovigilance Plan & Safety Reconciliation', columns: 4, fields: [
      f('pv_officer', 'Lead Pharmacovigilance Officer / QPPV', 'text', {span: 2, required: true}),
      f('pv_email_hotline', '24/7 Safety Reporting Email & Hotline', 'text', {span: 2, required: true}),
      f('pv_reconciliation_notes', 'EDC-to-Safety Database Reconciliation Cadence & CIOMS I / E2B(R3) Submission Rules', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z07-002', zoneCode: '07', artifactCode: '07.02.01', level: 'TRIAL',
    title: 'Expedited SUSAR / DSUR Regulatory & Site Safety Notification Log',
    description: 'Tracks all expedited 7-day fatal/life-threatening and 15-day SUSAR notifications distributed to regulators, IRBs, and all participating investigators with receipt proof.',
    sections: [{id: 'z07-002', title: 'Expedited Safety & Annual DSUR Distribution Log', columns: 4, fields: [
      f('safety_doc_type', 'Safety Communication Type', 'select', {options: ['7-Day Fatal/Life-Threatening SUSAR', '15-Day Unexpected SUSAR', 'Annual Development Safety Update Report (DSUR)', 'Urgent Safety Measure (USM)'], span: 2, required: true}),
      f('susar_case_id', 'Pharmacovigilance Case / DSUR Ref ID', 'text', {required: true}),
      f('dispatch_date', 'Date Distributed to Sites & IRBs', 'date', {required: true}),
      f('distribution_log', 'Recipients (Regulators, IRBs, All Sites) & PI Acknowledgment Status', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z08-001', zoneCode: '08', artifactCode: '08.01.01', level: 'SITE',
    title: 'Local / Central Laboratory Accreditation & Normal Reference Ranges Binder',
    description: 'Files ISO 15189 / CAP / CLIA / MoH lab accreditation certificates, Lab Director CV, and age/sex-stratified normal reference ranges (SI & Conventional) valid during study conduct.',
    sections: [{id: 'z08-001', title: 'Laboratory Certification & Reference Interval Filing', columns: 4, fields: [
      f('lab_name', 'Laboratory Name & Facility', 'text', {span: 2, required: true}),
      f('lab_accred_no', 'ISO 15189 / CAP / National Accreditation ID', 'text', {required: true}),
      f('lab_director', 'Laboratory Director Name', 'text', {required: true}),
      f('ranges_summary', 'Analytes Covered (Hematology, Chemistry, Parasitology, Serology), Units & Effective Dates', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z08-002', zoneCode: '08', artifactCode: '08.02.02', level: 'SITE',
    title: 'Biological Specimen Chain-of-Custody & Biobank Transfer Log',
    description: 'Tracks UN3373 biological sample shipping manifests, dry-ice integrity, courier handovers, and central lab / biobank accessioning.',
    sections: [{id: 'z08-002', title: 'Specimen Manifest & Chain-of-Custody', columns: 4, fields: [
      f('shipment_id', 'Shipment / Manifest Reference No.', 'text', {required: true}),
      f('destination_lab', 'Receiving Central Lab / Biobank', 'text', {span: 2, required: true}),
      f('specimen_count', 'Total Aliquots / Tubes Shipped', 'number', {required: true}),
      f('custody_details', 'Subject Barcode Range, Dry Ice Weight, Dispatch/Arrival Timestamps & Condition on Receipt', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z09-001', zoneCode: '09', artifactCode: '09.01.01', level: 'TRIAL',
    title: 'CRO / Vendor Qualification & Transfer of Regulatory Obligations (TORO)',
    description: 'Formal ICH-GCP 5.2 / 21 CFR 312.52 delegation matrix defining exact regulatory duties retained by Sponsor vs transferred to CRO or technology vendor.',
    sections: [{id: 'z09-001', title: 'Vendor Qualification & TORO Responsibility Matrix', columns: 4, fields: [
      f('vendor_name', 'CRO / Vendor Organization Name', 'text', {span: 2, required: true}),
      f('audit_outcome', 'QA Vendor Qualification Audit Status', 'select', {options: ['Qualified — Approved', 'Qualified With CAPA', 'Re-Audit Scheduled'], span: 2, required: true}),
      f('toro_matrix', 'Transferred Responsibilities (Monitoring, Data Mgmt, eTMF, Safety, Biostatistics, Medical Writing)', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z10-001', zoneCode: '10', artifactCode: '10.01.01', level: 'TRIAL',
    title: 'Clinical Data Management Plan (DMP), Edit Checks & UAT Sign-Off',
    description: 'Documents EDC build architecture, automated range/consistency edit checks, User Acceptance Testing (UAT) pass results, medical coding dictionaries, and database lock SOP.',
    sections: [{id: 'z10-001', title: 'Data Management Plan & UAT Verification', columns: 4, fields: [
      f('lead_dm', 'Lead Clinical Data Manager', 'text', {span: 2, required: true}),
      f('coding_dicts', 'MedDRA & WHO-DD Dictionary Versions', 'text', {span: 2, required: true}),
      f('uat_result', 'EDC & Edit-Check UAT Status', 'select', {options: ['100% Passed — Production Go-Live Approved', 'Conditional — Minor Fix Pending'], span: 2, required: true}),
      f('cdisc_standard', 'Export Standard', 'select', {options: ['CDISC ODM 1.3.2 & SDTM v3.4', 'HL7 FHIR R4 ResearchStudy + CSV'], span: 2, required: true}),
      f('dmp_summary', 'Edit Check Rules, SAE Reconciliation SOP & Database Lock Governance', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z10-002', zoneCode: '10', artifactCode: '10.02.01', level: 'TRIAL',
    title: 'Computer System Validation (CSV IQ/OQ/PQ) & 21 CFR Part 11 Readiness Record',
    description: 'Provides structured sponsor Computer System Validation (IQ/OQ/PQ) test summary covering RBAC, audit trails, electronic signatures, SHA-256 integrity, and backup recovery.',
    sections: [{id: 'z10-002', title: 'GAMP 5 & 21 CFR Part 11 Technical Controls Validation', columns: 4, fields: [
      f('system_version', 'Validated Platform & Release Version', 'text', {span: 2, required: true, placeholder: 'OPES Research Suite (EDC + eTMF)'}),
      f('csv_status', 'Validation Summary Status', 'select', {options: ['IQ/OQ/PQ Executed & Approved', 'In Progress (Sponsor UAT)'], span: 2, required: true}),
      f('chk_audit_trail', 'Immutable timestamped hash-chained audit trail verified', 'checkbox', {span: 2}),
      f('chk_part11_sig', 'Electronic signature meaning, attribution & tamper sealing verified', 'checkbox', {span: 2}),
      f('csv_notes', 'Validation Protocol Reference, Deviation Summary & QA Release Statement', 'textarea', {rows: 3, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z11-001', zoneCode: '11', artifactCode: '11.01.01', level: 'TRIAL',
    title: 'Statistical Analysis Plan (SAP), Randomization Code & CSR Sign-Off',
    description: 'Finalizes pre-database-lock statistical analysis populations (ITT/PP/Safety), sample size power, interim analyses, unblinding governance, and Clinical Study Report (ICH E3) sign-off.',
    sections: [{id: 'z11-001', title: 'Biostatistics SAP & Final CSR Governance', columns: 4, fields: [
      f('lead_stat', 'Lead Biostatistician Name', 'text', {span: 2, required: true}),
      f('sap_version', 'SAP Version (Signed Prior to Database Lock)', 'text', {required: true}),
      f('target_sample_n', 'Powered Target Sample Size (N)', 'number', {required: true}),
      f('sap_methods', 'Analysis Sets (ITT/mITT/PP/Safety), Primary Hypothesis Test, Missing Data & Subgroup Methods', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z11-002', zoneCode: '11', artifactCode: '11.02.01', level: 'TRIAL',
    title: 'Clinical Study Report (ICH E3 CSR) & Lay-Language Results Summary',
    description: 'Final regulatory Clinical Study Report (ICH E3) executive sign-off and public lay-language results summary for participants, registries (PACTR/ClinicalTrials.gov), and health authorities.',
    sections: [{id: 'z11-002', title: 'ICH E3 Clinical Study Report & Public Results Sign-Off', columns: 4, fields: [
      f('csr_version', 'Final CSR Version & Report Date', 'text', {span: 2, required: true}),
      f('db_lock_ref_date', 'Locked Study Database Cut-Off Date', 'date', {required: true}),
      f('registry_results_posted', 'Public Registry Results Posted?', 'select', {options: ['Yes — Posted to PACTR / ClinicalTrials.gov', 'Scheduled Within 12 Months of Primary Completion'], required: true}),
      f('csr_executive_summary', 'Primary Efficacy Outcome, Safety Summary & Principal Investigator Coordinating Sign-Off Notes', 'textarea', {rows: 5, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z01-005', zoneCode: '01', artifactCode: '01.01.05', level: 'TRIAL',
    title: 'Trial Team Roster, Master Contact Directory & Kick-Off Minutes',
    description: 'Central directory of Sponsor, CRO, Medical Monitor, Safety Desk, Data Management, Biostatistician, and Site PI contacts plus official trial kick-off minutes.',
    sections: [{id: 'z01-005', title: 'Master Study Contacts & Kick-Off Record', columns: 4, fields: [
      f('sponsor_lead', 'Sponsor Clinical Trial Director', 'text', {span: 2, required: true}),
      f('kickoff_date', 'Study Kick-Off / Investigator Meeting Date', 'date', {required: true}),
      f('emergency_phone', '24/7 Medical Monitor Hotline', 'text', {required: true}),
      f('team_roster_minutes', 'Core Trial Team Roles, Escalation Tree & Key Kick-Off Decisions', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z02-006', zoneCode: '02', artifactCode: '02.01.03', level: 'TRIAL',
    title: 'Protocol Amendment Log & Summary of Changes Matrix',
    description: 'Maintains version-controlled change history across all substantial and non-substantial protocol amendments, IRB/Regulatory approvals, and site implementation dates.',
    sections: [{id: 'z02-006', title: 'Protocol Amendment Tracking Ledger', columns: 4, fields: [
      f('amendment_id', 'Amendment Version / Number', 'text', {required: true}),
      f('amendment_type', 'Regulatory Classification', 'select', {options: ['Substantial — Requires Prior IRB & Regulatory Approval', 'Non-Substantial — Administrative Notification', 'Urgent Safety Measure — Immediate Implementation'], span: 2, required: true}),
      f('amendment_effective_date', 'Amendment Implementation Date', 'date', {required: true}),
      f('changes_matrix', 'Section-by-Section Summary of Changes, Rationale & Re-Consent Trigger Assessment', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z03-004', zoneCode: '03', artifactCode: '03.02.01', level: 'COUNTRY',
    title: 'Annual Regulatory Progress Report & CTA / IND Renewal Filing',
    description: 'Tracks statutory annual progress submissions to national medicines regulators (MoH / FDA / EMA), enrollment tallies, safety updates, and authorization expiry dates.',
    sections: [{id: 'z03-004', title: 'Annual Authority Progress & Authorization Renewal', columns: 4, fields: [
      f('authority_name', 'National Regulatory Authority', 'text', {span: 2, required: true}),
      f('reporting_period', 'Annual Reporting Period', 'text', {required: true}),
      f('renewal_expiry_date', 'Authorization Renewal / Next Due Date', 'date', {required: true}),
      f('progress_summary', 'Cumulative Subjects Screened/Enrolled, SAEs Summary & Regulatory Acknowledgment Ref', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z04-004', zoneCode: '04', artifactCode: '04.01.03', level: 'SITE',
    title: 'IRB / IEC Continuing Review, Annual Renewal & Study Closure Notice',
    description: 'Prevents lapses in ethical approval by tracking annual IRB continuing review filings, renewed expiry dates, protocol deviation summaries, and final site closure notifications.',
    sections: [{id: 'z04-004', title: 'Ethics Continuing Review & Renewal Record', columns: 4, fields: [
      f('irb_committee_name', 'IRB / Institutional Ethics Committee Name', 'text', {span: 2, required: true}),
      f('submission_type', 'Submission Milestone', 'select', {options: ['Annual Continuing Review Renewal', 'Protocol Amendment Approval', 'Site Final Closure Report'], required: true}),
      f('renewed_expiry_date', 'Renewed IRB Approval Expiry Date', 'date', {required: true}),
      f('irb_renewal_summary', 'Local Enrollment, Unanticipated Problems Summary & Committee Approval Reference', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z05-010', zoneCode: '05', artifactCode: '05.02.01', level: 'SITE',
    title: 'Executed Clinical Trial Agreement (CTA) & Site Budget Schedule',
    description: 'Files fully executed Sponsor-Institution Clinical Trial Agreement, indemnification terms, publication rights, data ownership, and per-subject milestone payment schedule.',
    sections: [{id: 'z05-010', title: 'Clinical Trial Agreement & Institutional Sign-Off', columns: 4, fields: [
      f('institution_legal_name', 'Contracting Hospital / Research Institution', 'text', {span: 2, required: true}),
      f('cta_execution_date', 'Fully Executed Contract Date', 'date', {required: true}),
      f('budget_currency', 'Approved Budget Currency & Cap', 'text', {required: true}),
      f('cta_clauses', 'Key Indemnity, Archival Retention, IP Ownership & Milestone Payment Terms', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z05-011', zoneCode: '05', artifactCode: '05.03.01', level: 'SITE',
    title: 'Site Facility, Medical Equipment Calibration & Pharmacy Inspection Checklist',
    description: 'Verifies calibration certificates for site ECGs, -80°C freezers, min/max pharmacy thermometers, centrifuges, and locked archival storage prior to and during enrollment.',
    sections: [{id: 'z05-011', title: 'Clinical Equipment Calibration & Facility Readiness', columns: 4, fields: [
      f('pharmacy_secure', 'Restricted-Access IP Pharmacy Verified?', 'select', {options: ['Yes — Locked & Access Logged', 'Remediation Required'], span: 2, required: true}),
      f('calibration_due_date', 'Earliest Equipment Calibration Expiry Date', 'date', {required: true}),
      f('inspector_name', 'Verifying CRA / Site Pharmacist Name', 'text', {required: true}),
      f('equipment_list', 'Serial Numbers & Calibration Dates (Freezer, Fridge Logger, Centrifuge, ECG, Scales, Stadiometer)', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z06-004', zoneCode: '06', artifactCode: '06.01.01', level: 'TRIAL',
    title: 'IP Labeling, Randomization Master Plan & Emergency Unblinding IWRS Spec',
    description: 'Documents GMP Annex 13 clinical trial kit labeling translations, randomization block algorithm, IWRS/IRT UAT sign-off, and 24/7 emergency code-break procedures.',
    sections: [{id: 'z06-004', title: 'GMP Annex 13 Labeling & IWRS Specification', columns: 4, fields: [
      f('blinding_design', 'Trial Blinding Design', 'select', {options: ['Double-Blind (Subject, Investigator & Sponsor)', 'Single-Blind (Assessor Blinded)', 'Open-Label Randomized'], span: 2, required: true}),
      f('iwrs_vendor', 'Randomization / IWRS System Custody', 'text', {span: 2, required: true}),
      f('labeling_languages', 'Approved Kit Label Languages & Expiry Retest Dates', 'text', {span: 4, required: true}),
      f('unblinding_sop', '24/7 Emergency Code-Break Procedure & Sealed Envelope / Electronic IWRS Governance', 'textarea', {rows: 3, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z07-003', zoneCode: '07', artifactCode: '07.02.02', level: 'SITE',
    title: 'Investigator Safety Letter (CIOMS/MedWatch) Distribution & PI Acknowledgment',
    description: 'Provides site-level proof that Principal Investigators received, reviewed, and submitted expedited external SUSAR / Investigator Safety Letters to their local IRB.',
    sections: [{id: 'z07-003', title: 'Site Safety Letter Receipt & IRB Submission Proof', columns: 4, fields: [
      f('safety_letter_ref', 'Safety Letter / CIOMS Reference ID', 'text', {span: 2, required: true}),
      f('pi_review_date', 'Date Reviewed & Signed by Principal Investigator', 'date', {required: true}),
      f('local_irb_notified', 'Submitted to Local IRB / Ethics Committee?', 'select', {options: ['Yes — Submitted & Receipt Filed', 'Not Required per Local IRB SOP (Documented)'], required: true}),
      f('pi_safety_assessment', 'PI Assessment of Impact on Local Site Participants & ICF Risk Disclosure', 'textarea', {rows: 3, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z08-003', zoneCode: '08', artifactCode: '08.01.02', level: 'SITE',
    title: 'Laboratory Equipment Calibration & EQA Proficiency Testing Certificate',
    description: 'Files External Quality Assessment (EQA / UK NEQAS / CAP / WHO-AFRO) proficiency testing scores and analyzer calibration logs supporting clinical trial lab validity.',
    sections: [{id: 'z08-003', title: 'External Quality Assessment (EQA) & Analyzer QC', columns: 4, fields: [
      f('eqa_provider', 'EQA / Proficiency Testing Program Provider', 'text', {span: 2, required: true}),
      f('eqa_score_status', 'Latest Proficiency Survey Result', 'select', {options: ['Satisfactory (100% Pass)', 'Satisfactory With Corrective Action', 'Remediation In Progress'], required: true}),
      f('eqa_expiry_date', 'Certificate Valid Through Date', 'date', {required: true}),
      f('analyzers_covered', 'Hematology, Biochemistry, Parasitology & Molecular Analyzers Covered & Corrective Actions', 'textarea', {rows: 3, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z09-002', zoneCode: '09', artifactCode: '09.02.01', level: 'TRIAL',
    title: 'Third-Party Vendor Oversight, QA Audit & CAPA Tracker',
    description: 'Demonstrates ICH-GCP E6(R3) sponsor oversight of outsourced CROs, central laboratories, IP depots, and bioanalytical vendors including KPI reviews and closed CAPAs.',
    sections: [{id: 'z09-002', title: 'Vendor KPI Oversight & Quality Audit CAPA Log', columns: 4, fields: [
      f('audited_vendor', 'Vendor / Subcontractor Name & Service Scope', 'text', {span: 2, required: true}),
      f('last_audit_date', 'Most Recent QA Audit / Governance Review Date', 'date', {required: true}),
      f('capa_status', 'Open CAPA Status', 'select', {options: ['0 Open CAPAs — Fully Compliant', 'Minor CAPAs Tracked on Schedule', 'Critical CAPA Escalated'], required: true}),
      f('oversight_notes', 'Reviewed SLAs, Audit Findings, Root Cause Analyses & Verification of Effectiveness', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z10-003', zoneCode: '10', artifactCode: '10.01.02', level: 'TRIAL',
    title: 'Medical Coding Plan (MedDRA / WHO-DD) & SAE-to-EDC Safety Reconciliation',
    description: 'Certifies consistent MedDRA/WHO-DD coding of AEs/concomitant medications and formal reconciliation verifying 100% match between EDC SAE eCRFs and the Pharmacovigilance database.',
    sections: [{id: 'z10-003', title: 'Dictionary Coding & Pre-Lock SAE Reconciliation Sign-Off', columns: 4, fields: [
      f('meddra_version', 'MedDRA Version Used (e.g. v28.0)', 'text', {required: true}),
      f('whodd_version', 'WHO-DD Global Version Used', 'text', {required: true}),
      f('sae_reconciled_count', 'Total SAEs Reconciled (EDC vs Safety DB)', 'number', {required: true}),
      f('reconciliation_result', 'Reconciliation Status', 'select', {options: ['100% Reconciled — Zero Discrepancies', 'Discrepancies Open — Queries Issued'], required: true}),
      f('coding_reconcil_notes', 'Uncoded Terms Resolution, Sponsor Medical Review Sign-Off & Reconciliation Cut-Off Date', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
  makeEtmfTemplate({
    code: 'ETMF-Z11-003', zoneCode: '11', artifactCode: '11.01.02', level: 'TRIAL',
    title: 'Blinded Data Review Meeting (BDRM) Minutes & TFL QC Sign-Off',
    description: 'Formal pre-unblinding meeting record classifying major vs minor protocol deviations, confirming ITT/Per-Protocol populations, and certifying double-programmed TFL QC.',
    sections: [{id: 'z11-003', title: 'Pre-Lock Blinded Data Review & Analysis Population Sign-Off', columns: 4, fields: [
      f('bdrm_date', 'Blinded Data Review Meeting Date', 'date', {required: true}),
      f('itt_population_n', 'Confirmed ITT / mITT Population (N)', 'number', {required: true}),
      f('pp_population_n', 'Confirmed Per-Protocol Population (N)', 'number', {required: true}),
      f('tfl_qc_status', 'Independent Double-Programming TFL QC Status', 'select', {options: ['100% Matched — Approved for CSR', 'In Progress Prior to Hard Lock'], required: true}),
      f('bdrm_decisions', 'Major Protocol Deviation Exclusions, Outliers, Missing Data Imputation & Unblinding Authorization', 'textarea', {rows: 4, span: 4, required: true}),
    ]}],
  }),
];

export const RESEARCH_SUITE_TEMPLATES: SeedTemplate[] = [
  ...EDC_TEMPLATES,
  ...ETMF_TEMPLATES,
];
