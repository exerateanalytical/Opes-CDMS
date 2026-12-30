import {STANDARD_HOSPITAL_WARDS} from '../shared/ocr-ward-types.ts';
import type {DocumentTypeCode, TemplateField, TemplateSchema, TemplateSection} from '../shared/types.ts';
import type {SeedTemplate} from './catalog-data.ts';

const WARDS = [...STANDARD_HOSPITAL_WARDS];

const f = (
  key: string,
  label: string,
  type: TemplateField['type'],
  extra: Partial<TemplateField> = {},
): TemplateField => ({key, label, type, ...extra});

const tbl = (
  key: string,
  label: string,
  tableHeaders: [string, string, string, string, string],
  extra: Partial<TemplateField> = {},
): TemplateField => ({
  key,
  label,
  type: 'items_table',
  span: 4,
  tableHeaders,
  ...extra,
});

function patientBannerSection(bannerPrefix = 'Encounter'): TemplateSection {
  return {
    id: 'patient-header',
    title: `Patient Identification & ${bannerPrefix} Location`,
    columns: 4,
    fields: [
      f('patient_name', 'Patient Full Legal Name', 'text', {span: 2, required: true}),
      f('patient_mrn', 'Medical Record Number (MRN)', 'text', {required: true}),
      f('patient_dob', 'Date of Birth', 'date', {required: true}),
      f('assigned_ward', 'Hospital Ward / Clinical Unit', 'select', {options: WARDS, span: 2, required: true}),
      f('bed_room_no', 'Room / Bed / Clinic Bay', 'text'),
      f('encounter_no', 'Encounter / Visit ID', 'text'),
      f('allergies', 'Known Allergies & Critical Alerts', 'text', {span: 2, placeholder: 'NKDA or specify drug + reaction'}),
      f('attending_physician', 'Attending / Responsible Clinician', 'text', {span: 2}),
    ],
  };
}

function facilityHeaderSection(docLabel: string, refPlaceholder: string): TemplateSection {
  return {
    id: 'office-header',
    title: `${docLabel} — Facility, Department & Control Identification`,
    columns: 4,
    fields: [
      f('control_ref_no', 'Document Control / Case Ref #', 'text', {required: true, placeholder: refPlaceholder}),
      f('record_date', 'Record Date', 'date', {required: true}),
      f('record_time', 'Time Logged', 'time', {required: true}),
      f('facility_campus', 'Hospital Campus / Building', 'text', {defaultValue: 'Main Hospital Campus', required: true}),
      f('assigned_ward', 'Ward / Department / Unit', 'select', {options: [...WARDS, 'Hospital Kitchen & Nutrition Services', 'Central Laundry & Linen Services', 'Biomedical Engineering & Loaner Desk', 'Medical Records / HIM Vault', 'Legal, Risk & Compliance Office', 'Communications & PR Office'], span: 2, required: true}),
      f('responsible_officer', 'Responsible Officer / Coordinator', 'text', {span: 2, required: true}),
    ],
  };
}

function dualSignOffSection(role1: string, role2: string): TemplateSection {
  return {
    id: 'auth-signoff',
    title: 'Verification, Authentication & Dual Sign-Off',
    columns: 4,
    fields: [
      f('signoff_name_1', `${role1} Printed Name & License/ID`, 'text', {span: 2, required: true}),
      f('signoff_name_2', `${role2} Printed Name & License/ID`, 'text', {span: 2}),
      f('signoff_date_1', `${role1} Date`, 'date', {required: true}),
      f('signoff_time_1', `${role1} Time`, 'time'),
      f('signoff_date_2', `${role2} Review Date`, 'date'),
      f('signoff_status', 'Record Finalization Status', 'select', {options: ['Verified & Complete', 'Pending Supervisor Countersign', 'Escalated / CAPA Open'], required: true}),
      f('signoff_sig_1', `${role1} Signature`, 'signature', {span: 2, required: true}),
      f('signoff_sig_2', `${role2} Signature`, 'signature', {span: 2}),
    ],
  };
}

function makeTpl(params: {
  code: string;
  title: string;
  departmentCode: string;
  documentType: DocumentTypeCode;
  category: string;
  pageSize?: SeedTemplate['pageSize'];
  orientation?: SeedTemplate['orientation'];
  description: string;
  retentionYears?: number;
  requiresCosign?: boolean;
  hospitalBanner: string;
  footerNote: string;
  sections: TemplateSection[];
}): SeedTemplate {
  return {
    code: params.code,
    title: params.title,
    departmentCode: params.departmentCode,
    documentType: params.documentType,
    category: params.category,
    currentVersion: '1.0',
    pageSize: params.pageSize ?? 'A4',
    orientation: params.orientation ?? 'PORTRAIT',
    description: params.description,
    retentionYears: params.retentionYears ?? 10,
    requiresCosign: params.requiresCosign ?? false,
    schemaJson: {
      hospitalBanner: params.hospitalBanner,
      footerNote: params.footerNote,
      sections: params.sections,
    } satisfies TemplateSchema,
  };
}

/**
 * 45 Gap-Free Clinical, Diagnostic, Ancillary & Hospital Administration Templates
 * covering 11 previously missing offices/specialties (33 templates) and
 * 4 previously thin workflows (12 templates).
 */
export const HOSPITAL_GAPS_PACK_TEMPLATES: SeedTemplate[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // 1. RHEUMATOLOGY (3 Templates · IM)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'IM-RHEUM-001',
    title: 'Rheumatology Assessment & 28-Joint Disease Activity (DAS28 / CDAI)',
    departmentCode: 'IM',
    documentType: 'ASSESSMENT',
    category: 'Specialty Care',
    requiresCosign: true,
    description:
      'Complete rheumatology outpatient/inpatient assessment covering inflammatory arthritis & connective tissue disease screening, 28 tender/swollen joint count (DAS28/CDAI), extra-articular manifestations, autoantibodies (RF/anti-CCP/ANA/dsDNA), and DMARD/steroid plan.',
    hospitalBanner: 'Division of Rheumatology · Comprehensive Joint & Autoimmune Assessment',
    footerNote: 'Document DAS28-CRP / CDAI at every visit to guide treat-to-target DMARD escalation.',
    sections: [
      patientBannerSection('Rheumatology Clinic'),
      {
        id: 'rheum-activity',
        title: 'Disease Activity Metrics (DAS28 / CDAI / Morning Stiffness)',
        columns: 4,
        fields: [
          f('rheum_primary_dx', 'Primary Rheumatic Diagnosis', 'select', {options: ['Rheumatoid Arthritis (RA)', 'Systemic Lupus Erythematosus (SLE)', 'Gout / Crystal Arthropathy', 'Psoriatic Arthritis / SpA', 'Vasculitis / Myositis', 'Osteoarthritis / Other'], span: 2, required: true}),
          f('rheum_tjc28', '28-Tender Joint Count (TJC28)', 'number', {required: true}),
          f('rheum_sjc28', '28-Swollen Joint Count (SJC28)', 'number', {required: true}),
          f('rheum_pt_global', 'Patient Global VAS (0–100 mm)', 'number', {unit: 'mm'}),
          f('rheum_md_global', 'Evaluator Global VAS (0–10)', 'number'),
          f('rheum_das28_score', 'Calculated DAS28 (CRP / ESR)', 'number'),
          f('rheum_cdai_tier', 'CDAI Activity Tier', 'select', {options: ['Remission (≤2.8)', 'Low (2.9–10)', 'Moderate (10.1–22)', 'High (>22)']}),
          f('rheum_morning_stiff', 'Morning Stiffness Duration', 'number', {unit: 'min'}),
          f('rheum_esr_crp', 'Latest ESR / hs-CRP', 'text', {placeholder: 'e.g. ESR 34 mm/h · CRP 14 mg/L'}),
          f('rheum_autoab_panel', 'Serology (RF, Anti-CCP, ANA, dsDNA, C3/C4, Uric Acid)', 'text', {span: 2}),
          f('rheum_extra_articular', 'Extra-Articular Involvement (Skin, Renal Proteinuria, Serositis, Uveitis, ILD)', 'textarea', {rows: 2, span: 4}),
          tbl('rheum_joints_table', 'Symptomatic Joint, Tendon & Treatment Plan Log', [
            'Anatomical Joint / Region',
            'Tenderness / Swelling / Effusion',
            'ROM Limitation / Deformity',
            'Imaging (X-Ray/US Erosions)',
            'Targeted Intervention / Notes',
          ]),
        ],
      },
      dualSignOffSection('Evaluating Rheumatologist', 'Attending Consultant'),
    ],
  }),

  makeTpl({
    code: 'IM-RHEUM-002',
    title: 'Arthrocentesis (Joint Aspiration) & Intra-Articular Injection Record',
    departmentCode: 'IM',
    documentType: 'REPORT',
    category: 'Specialty Care',
    requiresCosign: false,
    description:
      'Procedural record for diagnostic/therapeutic arthrocentesis and corticosteroid/hyaluronic injection including consent, coagulation/anticoagulant check, synovial fluid appearance, polarized microscopy crystals, Gram stain/culture, and post-procedure care.',
    hospitalBanner: 'Rheumatology & Procedure Suite · Arthrocentesis & Intra-Articular Record',
    footerNote: 'Send synovial fluid urgently for cell count with diff, Gram stain/culture, and crystal microscopy whenever septic arthritis is possible.',
    sections: [
      patientBannerSection('Procedure'),
      {
        id: 'arthro-proc',
        title: 'Pre-Procedure Safety, Site Laterality & Synovial Fluid Analysis',
        columns: 4,
        fields: [
          f('arthro_joint', 'Target Joint & Laterality', 'select', {options: ['Right Knee', 'Left Knee', 'Right Shoulder', 'Left Shoulder', 'Wrist / Ankle / Elbow', 'Other Joint'], required: true}),
          f('arthro_other_joint', 'Other Joint / Approach (Specify)', 'text'),
          f('arthro_indication', 'Indication', 'select', {options: ['Rule Out Septic Arthritis', 'Crystal Evaluation (Gout/CPPD)', 'Therapeutic Drainage', 'Steroid Injection'], required: true}),
          f('arthro_anticoag', 'Anticoagulants / INR Verified', 'select', {options: ['No Anticoagulant', 'INR ≤2.5 Cleared', 'DOAC Held / Low-Risk', 'Hold — Review'], required: true}),
          f('arthro_skin_prep', 'Aseptic Skin Prep & Ultrasound Guidance', 'text', {span: 2, placeholder: 'Chlorhexidine 2% · US in-plane'}),
          f('arthro_vol_ml', 'Synovial Fluid Aspirated Volume', 'number', {unit: 'mL', required: true}),
          f('arthro_appearance', 'Gross Fluid Appearance', 'select', {options: ['Clear Straw (Non-Inflam)', 'Turbid Yellow (Inflammatory)', 'Purulent (Septic Suspect)', 'Hemorrhagic / Bloody', 'Dry Tap'], required: true}),
          f('arthro_injectate', 'Medication & Dose Injected (e.g. Triamcinolone + Lidocaine)', 'text', {span: 2}),
          f('arthro_crystals', 'Polarized Microscopy Crystals', 'select', {options: ['None Seen', 'MSU (Negative Birefringent — Gout)', 'CPPD (Positive Birefringent)', 'Pending Lab']}),
          f('arthro_culture_sent', 'Synovial Cell Count & Culture Sent?', 'select', {options: ['Yes — STAT', 'Cell Count Only', 'Not Indicated'], required: true}),
          tbl('arthro_specimens_table', 'Synovial Fluid Specimens & Post-Procedure Monitoring', [
            'Tube / Specimen Label',
            'Ordered Assay (WBC/Gram/Crystals)',
            'Batch / Lot of Injectate',
            'Post-Proc Pain / Bleeding Check',
            'Follow-Up & Results Plan',
          ]),
        ],
      },
      dualSignOffSection('Performing Clinician', 'Assisting Nurse'),
    ],
  }),

  makeTpl({
    code: 'IM-RHEUM-003',
    title: 'Biologic & Targeted DMARD Pre-Infusion Screening & Flowsheet',
    departmentCode: 'IM',
    documentType: 'CHART',
    category: 'Specialty Care',
    requiresCosign: true,
    description:
      'Mandatory safety screening (IGRA/TST latent TB, HBsAg/Anti-HBc, HCV, pregnancy, active infection, live vaccine check) plus pre-medications, step-wise biologic infusion rate log, and infusion reaction management.',
    hospitalBanner: 'Rheumatology Day Unit · Biologic / Targeted DMARD Screening & Infusion Chart',
    footerNote: 'DO NOT initiate TNF-i, Rituximab, Tocilizumab, or JAKi infusion without documented negative/treated TB & HBV screen.',
    sections: [
      patientBannerSection('Infusion Unit'),
      {
        id: 'bio-screen',
        title: 'Pre-Biologic Infectious, Vaccination & Baseline Lab Clearance',
        columns: 4,
        fields: [
          f('bio_agent', 'Biologic / DMARD Agent & Dose', 'text', {span: 2, required: true, placeholder: 'e.g. Rituximab 1000 mg IV / Infliximab 5 mg/kg'}),
          f('bio_tb_screen', 'Latent TB Screen (IGRA / CXR)', 'select', {options: ['Negative (Within 12 Mo)', 'LTBI Treated & Cleared', 'Positive — HOLD Biologic'], required: true}),
          f('bio_hbv_screen', 'HBV (HBsAg + Anti-HBc) & HCV', 'select', {options: ['All Negative', 'Resolved HBV — Prophylaxis Active', 'Positive / Pending — HOLD'], required: true}),
          f('bio_active_inf', 'Active Fever / Infection Screen Today', 'select', {options: ['No Active Infection — Cleared', 'Active Infection — DEFER Infusion'], required: true}),
          f('bio_live_vax', 'Live Vaccines Given Within 4 Weeks?', 'select', {options: ['No', 'Yes — DEFER Infusion'], required: true}),
          f('bio_cbc_lft', 'Recent CBC / ANC / ALT Cleared?', 'select', {options: ['Within Safe Parameters', 'Abnormal — MD Reviewed', 'HOLD — Lab Out of Range'], span: 2, required: true}),
          f('bio_premeds', 'Pre-Medications Given (Acetaminophen, Antihistamine, Methylprednisolone)', 'text', {span: 4}),
          tbl('bio_infusion_table', 'Step-Wise Biologic Infusion Rate & Reaction Monitoring Log', [
            'Time & Step Rate (mL/hr)',
            'Vital Signs (BP/HR/Temp/SpO2)',
            'Lot # / Expiry / Bag Vol',
            'Infusion Reaction Signs?',
            'Nurse Initials & Action',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Infusion Nurse', 'Supervising Physician'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. SOCIAL WORK, CASE MANAGEMENT & SAFEGUARDING (3 Templates · ADMIN)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'ADMIN-SW-001',
    title: 'Clinical Social Work & Psychosocial Case Management Assessment',
    departmentCode: 'ADMIN',
    documentType: 'ASSESSMENT',
    category: 'Continuity of Care',
    requiresCosign: false,
    description:
      'Holistic inpatient/outpatient social work intake covering household composition, housing stability, food/financial barriers, caregiver capacity, transportation, substance/mental stressors, and community resource referrals.',
    hospitalBanner: 'Medical Social Work & Case Management · Psychosocial Assessment',
    footerNote: 'Maintain strict confidentiality. Trigger Safeguarding Report (ADMIN-SW-002) immediately if abuse, neglect, or exploitation is suspected.',
    sections: [
      patientBannerSection('Social Work'),
      {
        id: 'sw-psychosocial',
        title: 'Social Determinants of Health (SDOH) & Support Network',
        columns: 4,
        fields: [
          f('sw_referral_reason', 'Reason for Social Work Referral', 'select', {options: ['Complex Discharge / Placement', 'Financial / Insurance Aid', 'Family Crisis / Coping', 'Suspected Abuse / Neglect', 'Homelessness / Food Insecurity', 'Other'], span: 2, required: true}),
          f('sw_other_reason', 'Other Referral Reason (Specify)', 'text', {span: 2}),
          f('sw_housing', 'Housing Stability', 'select', {options: ['Stable Home', 'Unstable / Risk of Eviction', 'Unhoused / Shelter', 'Unsafe Living Conditions'], required: true}),
          f('sw_food_access', 'Food & Medication Affordability', 'select', {options: ['Adequate', 'Food Insecurity', 'Cannot Afford Meds', 'Severe Deprivation'], required: true}),
          f('sw_caregiver', 'Primary Caregiver & Reliability', 'text', {span: 2}),
          f('sw_insurance_aid', 'Coverage / Charity Care / Waiver Status', 'text', {span: 2}),
          f('sw_transport_barriers', 'Transportation & Mobility Barriers', 'text', {span: 2}),
          f('sw_mental_stress', 'Coping, Trauma & Psychosocial Stressors', 'textarea', {rows: 3, span: 4, required: true}),
          tbl('sw_interventions_table', 'Social Work Action Plan, Agency Referrals & Financial Aid Tracker', [
            'Identified Barrier / Need',
            'Intervention / Resource Linked',
            'External Agency / Contact',
            'Target Completion Date',
            'Outcome & Follow-Up Status',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Medical Social Worker', 'Case Management Supervisor'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-SW-002',
    title: 'Mandatory Safeguarding, Child/Elder Abuse & Domestic Violence Report',
    departmentCode: 'ADMIN',
    documentType: 'REPORT',
    category: 'Patient Safety',
    retentionYears: 25,
    requiresCosign: true,
    description:
      'Confidential statutory safeguarding report for suspected child abuse/neglect, elder maltreatment, intimate partner violence, or human trafficking with body-map injury documentation, safety plan, statutory agency notification ID, and forensic evidence custody.',
    hospitalBanner: 'Safeguarding & Protection Team · Mandatory Abuse / Neglect Report (CONFIDENTIAL)',
    footerNote: 'RESTRICTED FILE: File separately from routine billing portals. Notify statutory Child/Adult Protective Services and Hospital Safeguarding Lead immediately.',
    sections: [
      patientBannerSection('Safeguarding'),
      {
        id: 'sw-safeguard',
        title: 'Concern Category, Risk Assessment & Statutory Reporting',
        columns: 4,
        fields: [
          f('sg_category', 'Type of Suspected Harm / Concern', 'select', {options: ['Child Physical / Sexual Abuse', 'Child Neglect / Abandonment', 'Intimate Partner / Domestic Violence', 'Elder Abuse / Financial Exploitation', 'Human Trafficking', 'Other Maltreatment'], span: 2, required: true}),
          f('sg_other_specify', 'Other Safeguarding Concern (Specify)', 'text', {span: 2}),
          f('sg_immediate_danger', 'Patient Currently in Immediate Danger?', 'select', {options: ['Yes — Security & Hold Activated', 'Moderate Risk — Safety Plan Active', 'Safe in Hospital — Pending Placement'], span: 2, required: true}),
          f('sg_alleged_perp', 'Alleged Perpetrator Relationship (NO Speculation)', 'text', {span: 2}),
          f('sg_objective_findings', 'Verbatim Disclosure Statements & Objective Physical / Behavioral Findings', 'textarea', {rows: 3, span: 4, required: true}),
          f('sg_agency_name', 'Statutory CPS / APS / Police Agency Notified', 'text', {span: 2, required: true}),
          f('sg_agency_case_id', 'Official External Case / Hotline Reference #', 'text', {required: true}),
          f('sg_reported_dt', 'Date & Time Agency Notified', 'text', {required: true}),
          tbl('sg_protection_table', 'Protective Actions, Forensic Evidence & Custody Chain', [
            'Protective Action / Exam / Photo',
            'Performed By (Role)',
            'Date & Time',
            'Agency / Security Acknowledge',
            'Safe Disposition / Shelter Plan',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Reporting Clinician / SW', 'Hospital Safeguarding Lead'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-SW-003',
    title: 'Complex Discharge Placement, Guardianship & Community Support Plan',
    departmentCode: 'ADMIN',
    documentType: 'FORM',
    category: 'Continuity of Care',
    requiresCosign: true,
    description:
      'Interdisciplinary transition plan for patients needing skilled nursing facility (SNF), rehab bed, home nursing, durable medical equipment (DME), legal guardianship, or repatriation/social placement.',
    hospitalBanner: 'Case Management · Complex Discharge Placement & Community Care Plan',
    footerNote: 'Confirm accepting facility bed hold, signed medical transfer orders, and transport escort prior to hospital discharge.',
    sections: [
      patientBannerSection('Transition'),
      {
        id: 'sw-placement',
        title: 'Placement Target, Legal Capacity & Barrier Resolution',
        columns: 4,
        fields: [
          f('pl_target_setting', 'Recommended Post-Acute Setting', 'select', {options: ['Skilled Nursing Facility (SNF)', 'Inpatient Rehab (IRF)', 'Long-Term Acute Care (LTAC)', 'Home With Home Health / Nursing', 'Assisted Living / Shelter', 'Hospice Facility'], span: 2, required: true}),
          f('pl_decision_cap', 'Decision-Making Capacity / Legal Proxy', 'select', {options: ['Has Capacity — Self-Consents', 'Healthcare Proxy / POA Active', 'Court-Appointed Guardian', 'Pending Guardianship Petition'], span: 2, required: true}),
          f('pl_dme_needs', 'Durable Medical Equipment (O₂, Wheelchair, Hospital Bed, Suction)', 'text', {span: 2}),
          f('pl_target_edd', 'Target Discharge / Transfer Date', 'date', {required: true}),
          f('pl_funding_status', 'Facility Funding / Pre-Auth Approved?', 'select', {options: ['Approved', 'Pending Insurance / Medicaid', 'Charity Waiver Granted', 'Denied — Appealing']}),
          tbl('pl_facilities_table', 'Facility Referrals, Acceptances & Community Handoff Log', [
            'Facility / Agency Name',
            'Date Referred & Contact',
            'Clinical / Payer Packet Sent?',
            'Bed Offer / Acceptance Date',
            'Transport & Handover Owner',
          ], {required: true}),
          f('pl_family_agreement', 'Family / Guardian Consensus & Contingencies Notes', 'textarea', {rows: 2, span: 4}),
        ],
      },
      dualSignOffSection('Case Manager / SW', 'Attending Physician'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. SPIRITUAL CARE & CHAPLAINCY (3 Templates · ADMIN)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'ADMIN-CHAP-001',
    title: 'Spiritual Care Assessment & Pastoral Visit Record',
    departmentCode: 'ADMIN',
    documentType: 'NOTE',
    category: 'Continuity of Care',
    requiresCosign: false,
    description:
      'Respectful multi-faith spiritual assessment capturing religious/cultural preference, spiritual distress or coping sources, family support wishes, pastoral counseling provided, and clinical team communication (non-proselytizing).',
    hospitalBanner: 'Spiritual Care & Chaplaincy Services · Pastoral Assessment & Visit Note',
    footerNote: 'Document only information relevant to holistic patient care and respectful accommodation of faith/values.',
    sections: [
      patientBannerSection('Pastoral Care'),
      {
        id: 'chap-visit',
        title: 'Faith Preference, Spiritual Needs & Visit Summary',
        columns: 4,
        fields: [
          f('chap_visit_type', 'Visit Trigger', 'select', {options: ['Patient / Family Request', 'ICU / Critical Acuity Screen', 'New Diagnosis / Goals of Care', 'Pre-Op Blessing', 'Routine Ward Round'], span: 2, required: true}),
          f('chap_tradition', 'Faith / Spiritual / Cultural Tradition', 'text', {span: 2, placeholder: 'e.g. Christian, Muslim, Jewish, Hindu, Secular/Humanist, Declined'}),
          f('chap_clergy_external', 'External Community Clergy Contact Requested?', 'select', {options: ['No', 'Yes — Contacted Below', 'Hospital Chaplain Only'], span: 2}),
          f('chap_distress_lvl', 'Spiritual Distress Screen', 'select', {options: ['Peaceful / Supported', 'Mild Distress', 'Moderate — Follow-Up Needed', 'Severe — Urgent Interdisciplinary Alert'], span: 2, required: true}),
          f('chap_encounter_note', 'Spiritual Themes, Hopes, Values & Pastoral Support Provided', 'textarea', {rows: 3, span: 4, required: true}),
          tbl('chap_followup_table', 'Spiritual Care Visits, Prayers, Rites & Interdisciplinary Actions', [
            'Visit Date & Time',
            'Participants Present',
            'Pastoral Intervention / Rite',
            'Clinical Team Notification',
            'Next Visit Plan / Initials',
          ]),
        ],
      },
      dualSignOffSection('Board-Certified / Duty Chaplain', 'Bedside Nurse / Referral Lead'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-CHAP-002',
    title: 'Cultural, End-of-Life & Sacred Rite Care Request Form',
    departmentCode: 'ADMIN',
    documentType: 'FORM',
    category: 'Legal & Decedent Affairs',
    requiresCosign: false,
    description:
      'Operational ward coordination form honoring faith-based dietary, modesty, Sabbath/prayer timing, anointing/sacrament, Qibla/direction, post-mortem body handling, and sacred ritual requests while maintaining IPC/clinical safety.',
    hospitalBanner: 'Spiritual Care & Patient Experience · Cultural & Sacred Rite Care Request',
    footerNote: 'Communicate all approved accommodations across nursing shifts and respect modesty/body-handling traditions promptly.',
    sections: [
      patientBannerSection('Cultural Accommodation'),
      {
        id: 'chap-rites',
        title: 'Requested Religious, Cultural & Post-Mortem Accommodations',
        columns: 4,
        fields: [
          f('rite_category', 'Primary Accommodation Category', 'select', {options: ['Sacrament / Anointing / Prayer Rite', 'Halal / Kosher / Fasting Care', 'Same-Gender Clinician / Modesty', 'End-of-Life / Bedside Vigil', 'Post-Mortem Ritual Washing / Release', 'Other'], span: 2, required: true}),
          f('rite_other_specify', 'Other Accommodation (Specify)', 'text', {span: 2}),
          f('rite_urgency', 'Timing / Urgency', 'select', {options: ['Immediate / Imminent End-of-Life', 'Scheduled Rite Time', 'Ongoing Throughout Admission'], span: 2, required: true}),
          f('rite_officiant', 'Requested Faith Leader / Family Contact & Phone', 'text', {span: 2}),
          f('rite_ipc_clearance', 'IPC / Oxygen Flame / Incense Safety Cleared?', 'select', {options: ['Yes — Safe Protocol Agreed', 'Alternative Used (No Open Flame Near O₂)', 'Pending Charge RN Check'], span: 2, required: true}),
          f('rite_body_handling', 'Specific Post-Mortem / Autopsy / Organ Tradition Instructions', 'text', {span: 2}),
          tbl('rite_actions_table', 'Ward & Spiritual Care Accommodation Checklist', [
            'Accommodation / Ritual Item',
            'Clinical / IPC Adaptation',
            'Assigned Unit Staff',
            'Scheduled Date/Time',
            'Confirmed Met (Initials)',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Patient / Family / Proxy', 'Chaplain / Charge RN'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-CHAP-003',
    title: 'Family Bereavement Support & Grief Follow-Up Log',
    departmentCode: 'ADMIN',
    documentType: 'FORM',
    category: 'Legal & Decedent Affairs',
    requiresCosign: false,
    description:
      'Compassionate bereavement support record documenting immediate bedside grief care, keepsakes/handprints, mortuary/funeral guidance booklet, belongings return confirmation, and scheduled 2-week/3-month family sympathy outreach.',
    hospitalBanner: 'Spiritual Care & Decedent Affairs · Family Bereavement Support Record',
    footerNote: 'Ensure personal valuables are signed back to next-of-kin and schedule 14-day compassionate check-in call.',
    sections: [
      patientBannerSection('Bereavement'),
      {
        id: 'chap-bereave',
        title: 'Immediate Family Support & Longitudinal Bereavement Outreach',
        columns: 4,
        fields: [
          f('brv_date_death', 'Date of Passing', 'date', {required: true}),
          f('brv_nok_name', 'Primary Bereaved Contact & Relation', 'text', {span: 2, required: true}),
          f('brv_nok_phone', 'Bereaved Contact Phone / Email', 'text', {required: true}),
          f('brv_packet_given', 'Bereavement Booklet & Support Hotlines Given?', 'select', {options: ['Yes — In Person', 'Yes — Mailed / Digital', 'Family Declined'], span: 2, required: true}),
          f('brv_belongings_done', 'Belongings, Keepsakes & Coroner Guidance Verified?', 'select', {options: ['Yes — Signed Custody Complete', 'Pending Collection', 'N/A'], span: 2}),
          tbl('brv_outreach_table', 'Sympathy Card & Structured Grief Check-In Log', [
            'Milestone (Day 1 / Wk 2 / Mo 3)',
            'Contact Method (Visit/Call/Card)',
            'Chaplain / Social Worker',
            'Coping / Depression / Resource Need',
            'Referral Sent & Status',
          ], {required: true}),
          f('brv_notes', 'Special Family Needs, Anniversary Notes or Cultural Considerations', 'textarea', {rows: 2, span: 4}),
        ],
      },
      dualSignOffSection('Chaplain / Grief Coordinator', 'Nursing / Decedent Lead'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. PATIENT TRANSPORT & PORTERING (3 Templates · NURS)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'NURS-TRANS-001',
    title: 'Intra-Hospital Patient Portering & Transport Handover Ticket',
    departmentCode: 'NURS',
    documentType: 'FORM',
    category: 'Nursing Care',
    requiresCosign: false,
    description:
      'Safe intra-hospital transfer ticket linking origin ward, destination unit (CT/MRI/OR/Dialysis/Ward), 2-identifier check, isolation precaution, mode (wheelchair/stretcher/bed), IV/drain readiness, and sender + receiver sign-off.',
    hospitalBanner: 'Patient Transport & Portering · Intra-Hospital Transfer Ticket',
    footerNote: 'Never move a patient without two-identifier wristband confirmation and destination receiving confirmation.',
    sections: [
      patientBannerSection('Origin Ward'),
      {
        id: 'trans-ticket',
        title: 'Destination Routing, Mode & Safety Handoff Checks',
        columns: 4,
        fields: [
          f('tr_dest_ward', 'Destination Unit / Imaging / Theater', 'select', {options: [...WARDS, 'Operating Theater (OR)', 'Dialysis Unit', 'Endoscopy Suite', 'Discharge Lobby'], span: 2, required: true}),
          f('tr_mode', 'Transport Mode', 'select', {options: ['Wheelchair', 'Stretcher / Trolley', 'Inpatient Bed', 'Ambulatory With Escort'], required: true}),
          f('tr_isolation', 'Isolation Precaution', 'select', {options: ['Standard', 'Contact (Gown/Gloves)', 'Droplet (Mask)', 'Airborne (N95 + Negative)'], required: true}),
          f('tr_depart_time', 'Departure Time', 'time', {required: true}),
          f('tr_arrive_time', 'Destination Arrival Time', 'time'),
          f('tr_porter_name', 'Assigned Porter / Escort Name', 'text', {required: true}),
          f('tr_id_band_ok', '2-Identifier Wristband & Chart Verified?', 'select', {options: ['Yes — Verified', 'Hold — Discrepancy'], required: true}),
          tbl('tr_handoff_table', 'Pre-Transport Readiness, Equipment & Destination Return Log', [
            'Check Item (ID / IV / Catheter / O₂ / Chart)',
            'Origin Nurse Verified',
            'Porter / Escort Status',
            'Receiving Unit Verified',
            'Return Time & Notes',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Sending Ward Nurse / Porter', 'Receiving Unit Staff'),
    ],
  }),

  makeTpl({
    code: 'NURS-TRANS-002',
    title: 'Oxygen-Escort & High-Acuity Stretcher Transport Safety Checklist',
    departmentCode: 'NURS',
    documentType: 'CHECKLIST',
    category: 'Nursing Care',
    requiresCosign: true,
    description:
      'Mandatory critical-care intra-hospital road-trip checklist for unstable, ventilated, or O₂-dependent patients moving to CT/MRI/OR: cylinder PSI reserve check, battery backup on monitor/pumps, airway bag, emergency drugs, and RN/MD escort.',
    hospitalBanner: 'Nursing & Critical Care · High-Acuity & Oxygen Transport Checklist',
    footerNote: 'Confirm ≥2× expected transport duration of O₂ cylinder reserve and ≥75% monitor/pump battery before leaving unit.',
    sections: [
      patientBannerSection('High-Acuity Transfer'),
      {
        id: 'trans-acuity',
        title: 'Airway, Oxygen Reserve, Pump Battery & Escort Readiness',
        columns: 4,
        fields: [
          f('ha_dest', 'Destination (CT / MRI / IR / OR / ICU)', 'select', {options: WARDS, span: 2, required: true}),
          f('ha_escort_team', 'Clinical Escort Required', 'select', {options: ['RN Only', 'RN + Respiratory Therapist', 'RN + Physician', 'Code / Anesthesia Team'], span: 2, required: true}),
          f('ha_o2_source', 'Supplemental O₂ / Ventilator Support', 'text', {span: 2, placeholder: 'e.g. 6 L/min NC or Portable Vent FiO2 0.5'}),
          f('ha_o2_psi', 'Cylinder Pressure Check (PSI / Bar)', 'number', {unit: 'PSI', required: true}),
          f('ha_est_min', 'Estimated Round-Trip Duration', 'number', {unit: 'min', required: true}),
          f('ha_chk_bagvalve', 'Ambu bag, PEEP valve, suction & spare airway pack carried', 'checkbox', {span: 2}),
          f('ha_chk_batteries', 'Portable monitor, vent & syringe pumps ≥75% battery', 'checkbox', {span: 2}),
          f('ha_chk_mri_safe', 'MRI ferromagnetic safety cleared (if MRI destination)', 'checkbox', {span: 2}),
          f('ha_chk_emerg_meds', 'Emergency meds (Epi, Atropine, Sedation, Push pressors) ready', 'checkbox', {span: 2}),
          tbl('ha_vitals_table', 'Pre-Departure, In-Transit & Return Arrival Vital Signs Log', [
            'Timepoint (Pre / Dest / Return)',
            'BP / MAP & HR',
            'SpO2 (%) & O₂ Flow / Vent',
            'Neuro / Sedation / RASS',
            'Events & Escort RN Initials',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Transporting RN / Clinician', 'Receiving Clinician'),
    ],
  }),

  makeTpl({
    code: 'NURS-TRANS-003',
    title: 'Ward Portering Dispatch & Turnaround Time Master Log',
    departmentCode: 'NURS',
    documentType: 'FORM',
    category: 'Inpatient Care',
    requiresCosign: false,
    description:
      'Shift-level portering dispatch log tracking patient transfers, STAT lab/blood specimens, medical gas cylinders, equipment moves, SLA turnaround minutes, and shift handover.',
    hospitalBanner: 'Central Portering & Transport Desk · Shift Dispatch & SLA Log',
    footerNote: 'Flag STAT transfers exceeding 10-minute pickup SLA to Dispatch Supervisor immediately.',
    sections: [
      facilityHeaderSection('Portering Dispatch Shift Log', 'PORT-2026-001'),
      {
        id: 'trans-dispatch',
        title: 'Shift KPIs & Multi-Trip Dispatch Register',
        columns: 4,
        fields: [
          f('pt_shift', 'Duty Shift', 'select', {options: ['Day (07:00–15:00)', 'Evening (15:00–23:00)', 'Night (23:00–07:00)'], required: true}),
          f('pt_porters_cnt', 'Porters on Duty (#)', 'number', {required: true}),
          f('pt_trips_total', 'Total Completed Dispatches (#)', 'number'),
          f('pt_avg_sla_min', 'Average Pickup Turnaround', 'number', {unit: 'min'}),
          tbl('pt_dispatch_table', 'Patient, Specimen & Equipment Portering Run Sheet', [
            'Job # & Priority (STAT/Routine)',
            'From Unit → Destination',
            'Type (Patient/Blood/Spec/Equip)',
            'Requested / Picked Up / Arrived',
            'Porter Name & Remarks',
          ], {required: true}),
          f('pt_shift_issues', 'Elevator Outages, Stretcher Faults & Uncompleted Jobs', 'textarea', {rows: 2, span: 4}),
        ],
      },
      dualSignOffSection('Lead Dispatcher', 'Portering Supervisor'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. DIETARY, KITCHEN & FOOD SAFETY / HACCP (3 Templates · FAC)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'FAC-DIET-001',
    title: 'Inpatient Therapeutic Diet Order, Allergy & Dysphagia Meal Card',
    departmentCode: 'FAC',
    documentType: 'ORDER',
    category: 'Nursing Care',
    requiresCosign: false,
    description:
      'Patient-specific clinical dietary tray order linking nursing/dietitian dysphagia texture (IDDSI levels), food allergies, renal/diabetic/sodium restrictions, NPO hold status, and kitchen tray verification.',
    hospitalBanner: 'Clinical Nutrition & Dietary Kitchen · Therapeutic Diet & Dysphagia Order',
    footerNote: 'Verify patient ID band and food allergy strip before placing any tray at the bedside.',
    sections: [
      patientBannerSection('Dietary Ward'),
      {
        id: 'diet-order',
        title: 'Therapeutic Diet Prescription, IDDSI Texture & Allergy Safeguards',
        columns: 4,
        fields: [
          f('diet_npo_status', 'Oral Intake / NPO Status', 'select', {options: ['Active Oral Diet', 'NPO — Fasting for Procedure', 'NPO — Strict Dysphagia/Aspiration', 'Clear Liquids Only'], span: 2, required: true}),
          f('diet_therapeutic', 'Therapeutic Diet Prescription', 'select', {options: ['Regular Balanced', 'Diabetic / Carb-Controlled', 'Renal (Low K⁺ / PO₄ / Na⁺)', 'Cardiac / Low Sodium (<2g)', 'High Protein / High Calorie', 'Halal / Vegetarian / Other'], span: 2, required: true}),
          f('diet_other_specify', 'Other / Cultural Diet Details (Specify)', 'text', {span: 2}),
          f('diet_iddsi_food', 'IDDSI Food Texture Level', 'select', {options: ['Level 7 — Regular', 'Level 6 — Soft & Bite-Sized', 'Level 5 — Minced & Moist', 'Level 4 — Pureed', 'NPO'], required: true}),
          f('diet_iddsi_liq', 'IDDSI Liquid Thickness', 'select', {options: ['Level 0 — Thin', 'Level 1 — Slightly Thick', 'Level 2 — Mildly Thick', 'Level 3 — Moderately Thick', 'NPO'], required: true}),
          f('diet_food_allergies', 'CRITICAL Food Allergies & Aversions (e.g. Peanut, Shellfish, Dairy, Gluten)', 'text', {span: 4, required: true}),
          tbl('diet_tray_table', 'Daily Tray Assembly, Caloric Supplements & Intake Verification', [
            'Meal Period (Breakfast/Lunch/Dinner/Snack)',
            'Tray Card Verified vs Diet Order',
            'Supplements / Thickener Included',
            'Kitchen Checker Initials',
            'Bedside Delivery & % Consumed',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Dietitian / Ordering RN', 'Dietary Kitchen Supervisor'),
    ],
  }),

  makeTpl({
    code: 'FAC-DIET-002',
    title: 'Hospital Kitchen Cooking, Blast-Chilling & Holding Temp Log (HACCP)',
    departmentCode: 'FAC',
    documentType: 'FORM',
    category: 'Facility Life Safety',
    requiresCosign: false,
    description:
      'HACCP critical control point (CCP) food safety temperature register tracking receiving dock cold-chain, cooking core temps (≥75°C), hot-holding (≥63°C), cold storage (≤5°C), blast chilling, and corrective discard actions.',
    hospitalBanner: 'Hospital Catering & Kitchen · HACCP Food Temperature Control Log',
    footerNote: 'CRITICAL LIMITS: Hot food ≥63°C · Cold food ≤5°C · Cooked poultry/reheat ≥75°C. Discard food held >2 hours in danger zone (5–63°C).',
    sections: [
      facilityHeaderSection('Kitchen HACCP Temperature Log', 'KITCH-TEMP-2026-01'),
      {
        id: 'haccp-temps',
        title: 'Probe Calibration & Critical Control Point (CCP) Measurements',
        columns: 4,
        fields: [
          f('hc_probe_id', 'Calibrated Food Probe ID', 'text', {required: true}),
          f('hc_ice_check_c', 'Ice-Water Check (Target 0°C)', 'number', {unit: '°C', required: true}),
          f('hc_boil_check_c', 'Boiling Check (Target 100°C)', 'number', {unit: '°C'}),
          f('hc_meal_batch', 'Meal Service Batch', 'select', {options: ['Breakfast', 'Lunch', 'Dinner', 'Patient Supplements / Formula'], required: true}),
          tbl('hc_ccp_table', 'HACCP Cold Storage, Cooking, Hot-Hold & Plating Temperature Log', [
            'Menu Item / Fridge / Bay',
            'CCP Stage (Cook/Chill/Hold/Tray)',
            'Time & Core Temp (°C)',
            'Pass / Deviation (>2h Rule)',
            'Corrective Action (Reheat/Discard) & Initials',
          ], {required: true}),
          f('hc_corrective_notes', 'Thermometer Battery, Walk-In Cooler Excursion or Supplier Rejection Notes', 'textarea', {rows: 2, span: 4}),
        ],
      },
      dualSignOffSection('Duty Head Chef', 'Food Safety / IPC Auditor'),
    ],
  }),

  makeTpl({
    code: 'FAC-DIET-003',
    title: 'Food Service Hygiene, Sanitization & Kitchen Audit Checklist',
    departmentCode: 'FAC',
    documentType: 'CHECKLIST',
    category: 'Facility Life Safety',
    requiresCosign: true,
    description:
      'Daily & weekly hospital kitchen sanitation inspection covering staff PPE/illness exclusion, allergen-free prep zoning, dishwasher rinse temp (≥82°C) / sanitizer ppm, grease traps, dry store FIFO expiry, and pest control.',
    hospitalBanner: 'Food Safety & IPC · Hospital Kitchen Hygiene & Sanitization Audit',
    footerNote: 'Exclude any food handler with diarrhea, vomiting, fever, or uncovered skin lesions immediately per hospital IPC policy.',
    sections: [
      facilityHeaderSection('Kitchen Sanitation Audit', 'KITCH-HYG-2026-01'),
      {
        id: 'kitchen-hyg',
        title: 'IPC Handler Compliance, Sanitizer Concentration & Allergen Controls',
        columns: 4,
        fields: [
          f('kh_chk_staff', 'All kitchen staff wear clean aprons, hairnets, no jewelry & illness-free', 'checkbox', {span: 2}),
          f('kh_chk_boards', 'Color-coded chopping boards (raw meat vs veg vs allergen-free) enforced', 'checkbox', {span: 2}),
          f('kh_chk_dishwash', 'Commercial dishwasher final rinse temp ≥82°C & sanitizer verified', 'checkbox', {span: 2}),
          f('kh_chk_pest', 'Zero rodent/insect evidence; fly screens, drains & waste lids intact', 'checkbox', {span: 2}),
          f('kh_sanitizer_ppm', 'Quat / Chlorine Sanitizer Test Strip Reading', 'number', {unit: 'ppm', required: true}),
          f('kh_rinse_temp_c', 'Dishwasher Final Rinse Temp', 'number', {unit: '°C', required: true}),
          f('kh_audit_rating', 'Overall Inspection Score / Grade', 'select', {options: ['Pass — 100% Compliant', 'Conditional — Minor Fix (<24h)', 'FAIL — Immediate Remediation Required'], span: 2, required: true}),
          tbl('kh_findings_table', 'Kitchen Zone Audit & Deficiency Remediation Tracker', [
            'Zone (Prep/Dish/Dry/Cooler/Carts)',
            'Inspection Item Checked',
            'Status (Pass / Fail / Minor)',
            'Corrective Action Required',
            'Owner & Verified Closed',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Food Service Supervisor', 'IPC / Environmental Health Officer'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. LAUNDRY & LINEN SERVICES (3 Templates · FAC)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'FAC-LAUND-001',
    title: 'Infectious & Soiled Hospital Linen Biohazard Dispatch Manifest',
    departmentCode: 'FAC',
    documentType: 'FORM',
    category: 'Infection Prevention & CSSD',
    requiresCosign: false,
    description:
      'IPC-compliant chain-of-custody manifest tracking ward collection of regular soiled vs red/alginate-bagged infectious/isolation linen, sharps-free attestation, weight/bag count, and closed-cart dispatch.',
    hospitalBanner: 'Laundry & Infection Prevention · Soiled & Infectious Linen Dispatch Manifest',
    footerNote: 'NEVER shake soiled linen or overfill bags (>2/3 full). Red water-soluble alginate bags are mandatory for all isolation/blood-soaked linen.',
    sections: [
      facilityHeaderSection('Soiled Linen Manifest', 'LAUND-SOIL-2026-01'),
      {
        id: 'laund-soiled',
        title: 'Ward Collection, Color-Bag Segregation & Sharps-Free Check',
        columns: 4,
        fields: [
          f('ln_bag_tier', 'Primary Bag Classification', 'select', {options: ['Standard Soiled (White/Blue Bag)', 'Infectious / Isolation (Red Alginate Bag)', 'Mixed Manifest (Itemized Below)'], span: 2, required: true}),
          f('ln_total_bags', 'Total Sealed Bags Collected (#)', 'number', {required: true}),
          f('ln_total_kg', 'Total Soiled Linen Weight', 'number', {unit: 'kg'}),
          f('ln_sharps_attest', 'Confirmed zero sharps, instruments or medical waste placed in linen bags', 'checkbox', {span: 4}),
          tbl('ln_soiled_table', 'Ward-by-Ward Soiled & Infectious Linen Collection Ledger', [
            'Origin Ward / OR / ICU',
            'Bag Color (Standard / Red Alginate)',
            'Bag Count / Weight (kg)',
            'Sealed & Labeled (Y/N)',
            'Collected By & Cart #',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Ward Dispatch Staff', 'Laundry Receiving Attendant'),
    ],
  }),

  makeTpl({
    code: 'FAC-LAUND-002',
    title: 'Ward Clean Linen Par-Level Issue & Exchange Voucher',
    departmentCode: 'FAC',
    documentType: 'ORDER',
    category: 'Inventory & Stocks',
    requiresCosign: false,
    description:
      'Clean-zone ward linen replenishment voucher tracking par targets vs issued quantities across sheets, blankets, surgical scrubs, patient gowns, towels, and pediatric blankets in covered clean-linen carts.',
    hospitalBanner: 'Central Linen Services · Clean Linen Par-Level Issue Voucher',
    footerNote: 'Transport clean linen only in sanitized, covered carts physically separated from soiled-linen corridors and elevators.',
    sections: [
      facilityHeaderSection('Clean Linen Issue Voucher', 'LAUND-CLN-2026-01'),
      {
        id: 'laund-clean',
        title: 'Clean Cart Verification & Itemized Linen Replenishment',
        columns: 4,
        fields: [
          f('lc_cart_covered', 'Clean Transport Cart Sanitized & Poly-Covered?', 'select', {options: ['Yes — Verified Clean', 'Hold — Re-Sanitize Cart'], span: 2, required: true}),
          f('lc_shift', 'Delivery Run', 'select', {options: ['Morning Par Run (06:00)', 'Afternoon Top-Up (14:00)', 'Emergency / STAT Restock'], span: 2, required: true}),
          tbl('lc_issue_table', 'Ward Clean Linen Par-Level Issue & Rejection Log', [
            'Linen Item (Sheets/Gowns/Scrubs/Towels)',
            'Ward Par Target',
            'On-Hand Count',
            'Issued Qty (Clean)',
            'Damaged / Rejected & Initials',
          ], {required: true}),
          f('lc_notes', 'Shortages, Torn Linen Condemned or Special Beddings Requested', 'textarea', {rows: 2, span: 4}),
        ],
      },
      dualSignOffSection('Linen Distribution Clerk', 'Ward Charge Nurse / Aide'),
    ],
  }),

  makeTpl({
    code: 'FAC-LAUND-003',
    title: 'Thermal Disinfection Wash-Cycle & Linen Quality Verification Log',
    departmentCode: 'FAC',
    documentType: 'CHECKLIST',
    category: 'Infection Prevention & CSSD',
    requiresCosign: true,
    description:
      'Industrial barrier-washer quality assurance log verifying thermal disinfection hold times (≥71°C for ≥3 min or ≥65°C for ≥10 min per EN 14065/CDC), bleach/peracetic dosing, pH neutrality, and ATP/bioburden checks.',
    hospitalBanner: 'Hospital Laundry Plant · Thermal Disinfection & EN 14065 QA Log',
    footerNote: 'Quarantine and re-wash any batch failing minimum thermal hold temperature/duration or final rinse pH check.',
    sections: [
      facilityHeaderSection('Thermal Wash QA Log', 'LAUND-QA-2026-01'),
      {
        id: 'laund-thermal',
        title: 'Barrier Washer Cycle Parameters & Chemical Dosing Audit',
        columns: 4,
        fields: [
          f('lt_washer_id', 'Barrier Washer Machine ID', 'text', {required: true}),
          f('lt_standard', 'Disinfection Standard Applied', 'select', {options: ['≥71°C for ≥3 min (Thermal)', '≥65°C for ≥10 min (Thermal)', 'Low-Temp Chemical / Peracetic Validation'], span: 2, required: true}),
          f('lt_water_ph', 'Final Rinse pH (Target 6.0–7.5)', 'number', {unit: 'pH'}),
          f('lt_chk_barrier', 'Soiled-side to clean-side negative/positive airflow barrier intact', 'checkbox', {span: 2}),
          f('lt_chk_chem', 'Detergent, alkali, peroxide/bleach & sour pumps calibrated', 'checkbox', {span: 2}),
          tbl('lt_cycles_table', 'Daily Washer Disinfection Batch & Temperature Printout Log', [
            'Batch / Load # & Category',
            'Washer Temp (°C) & Hold (min)',
            'Chemical / Disinfectant Verified',
            'Dryer Temp & Visual Stain Check',
            'Release Pass/Rewash & Initials',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Laundry Plant Operator', 'Quality / IPC Inspector'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. LEGAL, SUBPOENA & MALPRACTICE (3 Templates · ADMIN)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'ADMIN-LEG-001',
    title: 'Subpoena, Court Order & Regulatory Record Request Intake Log',
    departmentCode: 'ADMIN',
    documentType: 'FORM',
    category: 'Contracts & Legal',
    retentionYears: 25,
    requiresCosign: true,
    description:
      'Legal office intake and deadline-tracking form for served judicial subpoenas, court orders, police warrants, and ministry/regulatory inspections with privilege check (substance use / HIV / mental health / peer-review protections) and counsel sign-off.',
    hospitalBanner: 'Office of General Counsel & HIM · Subpoena & Court Order Intake Log',
    footerNote: 'DO NOT release medical records solely on an attorney subpoena without verified patient authorization or signed Judge Court Order.',
    sections: [
      facilityHeaderSection('Subpoena / Court Order Intake', 'LEG-SUB-2026-001'),
      {
        id: 'leg-subpoena',
        title: 'Process Service Details, Privilege Screening & Statutory Deadline',
        columns: 4,
        fields: [
          f('sub_instrument', 'Legal Instrument Served', 'select', {options: ['Signed Judge Court Order', 'Attorney Subpoena Duces Tecum', 'Deposition / Witness Subpoena', 'Police / Prosecutor Warrant', 'Regulatory Audit Demand'], span: 2, required: true}),
          f('sub_docket_no', 'Court / Case Docket Number', 'text', {required: true}),
          f('sub_due_date', 'Response Deadline Date', 'date', {required: true}),
          f('sub_court_issuing', 'Issuing Court / Authority & Requesting Counsel', 'text', {span: 2, required: true}),
          f('sub_patient_mrn', 'Subject Patient Name & MRN (or Staff Witness)', 'text', {span: 2, required: true}),
          f('sub_privilege_check', 'Sensitive Privilege Check (HIV / Psych / SUD / Peer Review)', 'select', {options: ['None Present', 'Redacted — Privilege Shielded', 'Special Court Order Required — Hold'], span: 2, required: true}),
          f('sub_counsel_action', 'General Counsel Legal Determination', 'select', {options: ['Produce Certified Records', 'File Motion to Quash / Object', 'Patient Notice & 14-Day Wait', 'Legal Appearance Scheduled'], span: 2, required: true}),
          tbl('sub_production_table', 'Record Production, Certification & Chain-of-Custody Log', [
            'Item / Record Date Range',
            'Privilege / Redaction Applied',
            'Bates Range / Page Count',
            'Delivery Method & Tracking #',
            'Counsel Verified & Date',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Legal Intake Officer / HIM', 'General Counsel / Risk Officer'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-LEG-002',
    title: 'Medico-Legal Claim, Litigation Hold & Privileged Incident Review',
    departmentCode: 'ADMIN',
    documentType: 'REPORT',
    category: 'Contracts & Legal',
    retentionYears: 30,
    requiresCosign: true,
    description:
      'Attorney-client privileged litigation hold notice and malpractice claim dossier locking EMR audit trails, paper charts, imaging DICOMs, fetal strips, CCTV, and equipment logs, plus insurer notice and witness preservation.',
    hospitalBanner: 'Legal & Risk Management · Litigation Hold & Malpractice Claim Review (PRIVILEGED)',
    footerNote: 'ATTORNEY-CLIENT PRIVILEGED WORK PRODUCT: Suspend auto-purge/destruction of all listed records, telemetry strips, and CCTV immediately.',
    sections: [
      facilityHeaderSection('Litigation Hold & Claim Dossier', 'LEG-HOLD-2026-001'),
      {
        id: 'leg-hold',
        title: 'Claim Classification, Preservation Scope & Insurer Notification',
        columns: 4,
        fields: [
          f('lh_trigger', 'Hold Trigger Event', 'select', {options: ['Notice of Intent / Lawsuit', 'Sentinel Patient Safety Event', 'Preservation Letter from Counsel', 'Regulatory Investigation', 'Pre-Litigation Complaint'], span: 2, required: true}),
          f('lh_patient_mrn', 'Subject Patient MRN / Incident ID', 'text', {required: true}),
          f('lh_event_date', 'Date of Underlying Clinical Event', 'date', {required: true}),
          f('lh_insurer_notified', 'Malpractice Insurer / Carrier Notified?', 'select', {options: ['Yes — Claim # Assigned', 'Pending <24h Submission', 'Self-Insured Reserve Opened'], span: 2, required: true}),
          f('lh_claim_no', 'Insurer Claim / Reserve Reference #', 'text', {span: 2}),
          f('lh_scope_summary', 'Protected Clinical Areas, Involved Staff & Preserved Electronic Systems (EMR, PACS, Monitors, CCTV)', 'textarea', {rows: 3, span: 4, required: true}),
          tbl('lh_custody_table', 'Litigation Hold Custodians & Evidence Lock Verification', [
            'Custodian / Department (IT/HIM/Biomed/Ward)',
            'Record / Strip / Device Preserved',
            'Hold Notice Issued Date',
            'Written Acknowledgment Received',
            'SHA-256 Archive / Vault Ref',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Risk Management Director', 'Chief Legal Counsel'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-LEG-003',
    title: 'Coroner / Medical Examiner Death Notification & Case Referral Form',
    departmentCode: 'ADMIN',
    documentType: 'FORM',
    category: 'Legal & Decedent Affairs',
    retentionYears: 30,
    requiresCosign: true,
    description:
      'Mandatory medico-legal death referral for deaths within 24h of admission/surgery, trauma/poisoning/suicide/homicide, workplace injury, unknown cause, or custody deaths—preserving all IV lines, tubes, and specimens intact.',
    hospitalBanner: 'Medical Examiner / Coroner Liaison · Statutory Death Referral Form',
    footerNote: 'CORONER CASE RULE: Leave ALL endotracheal tubes, IV lines, catheters, and dressings IN PLACE until Coroner/ME gives written release.',
    sections: [
      patientBannerSection('Decedent'),
      {
        id: 'coroner-ref',
        title: 'Statutory Jurisdiction Criteria, Evidence Preservation & ME Decision',
        columns: 4,
        fields: [
          f('cr_date_death', 'Date Pronounced Dead', 'date', {required: true}),
          f('cr_time_death', 'Time Pronounced', 'time', {required: true}),
          f('cr_trigger', 'Statutory Referral Criterion', 'select', {options: ['Trauma / Violence / Accident / Suicide', 'Death <24h of Admission or Procedure', 'Peri-Operative / Anesthesia Death', 'Suspected Toxicity / Unattended / Unknown', 'Inmate / Ward of State / Custody', 'Public Health / Notifiable Pathogen'], span: 2, required: true}),
          f('cr_pronouncing_md', 'Pronouncing Physician Name & License', 'text', {span: 2, required: true}),
          f('cr_coroner_office', 'Coroner / Medical Examiner Office & Duty Officer', 'text', {span: 2, required: true}),
          f('cr_case_no', 'Coroner / ME Case Reference #', 'text', {span: 2, required: true}),
          f('cr_jurisdiction', 'Coroner Decision', 'select', {options: ['Jurisdiction Accepted — ME Autopsy', 'Jurisdiction Declined — MD May Sign DC', 'Pending Review — Hold Body'], span: 2, required: true}),
          f('cr_lines_intact', 'Confirmed ALL lines, tubes, catheters & dressings left undisturbed for ME exam', 'checkbox', {span: 4}),
          tbl('cr_chain_table', 'Blood Specimens, X-Rays, Property & Body Release Chain', [
            'Item (Admission Blood/Chart/Jewelry/Body)',
            'Seal / Security Tag #',
            'Released By (Staff Name)',
            'Received By (ME Investigator/Funeral)',
            'Date/Time & Receipt Signature',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Attending / Pronouncing MD', 'Mortuary / Legal Liaison'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 8. COMMUNICATIONS, PR, MEDIA & VIP PRIVACY (3 Templates · ADMIN)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'ADMIN-PR-001',
    title: 'Patient Media, Photography, Video & Testimonial Consent Form',
    departmentCode: 'ADMIN',
    documentType: 'CONSENT',
    category: 'Privacy & Compliance',
    retentionYears: 15,
    requiresCosign: true,
    description:
      'Voluntary HIPAA/GDPR-compliant media authorization separating internal medical education from public journalism, documentary, social media, and fundraising use, with explicit right to revoke without affecting care.',
    hospitalBanner: 'Communications & Privacy Office · Patient Media & Photography Authorization',
    footerNote: 'Clinical care is NEVER conditioned on signing media consent. Obtain independent guardian consent for minors.',
    sections: [
      patientBannerSection('Media Consent'),
      {
        id: 'pr-consent',
        title: 'Authorized Media Scope, Channels & Identifiability Election',
        columns: 4,
        fields: [
          f('pr_project_title', 'Campaign / Broadcast / Publication Title', 'text', {span: 2, required: true}),
          f('pr_outlet', 'Media Outlet / Hospital Communications Team', 'text', {span: 2, required: true}),
          f('pr_identifiable', 'Permitted Identifiability Level', 'select', {options: ['Fully De-Identified Only (No Face/Name/Voice)', 'First Name / Silhouette Only', 'Full Name, Photo & Video Likeness Permitted'], span: 2, required: true}),
          f('pr_expiry_date', 'Authorization Expiration Date', 'date', {span: 2, required: true}),
          f('pr_chk_print', 'Website, annual report & hospital print publications', 'checkbox', {span: 2}),
          f('pr_chk_social', 'Official hospital social media & broadcast press', 'checkbox', {span: 2}),
          f('pr_chk_voluntary', 'Confirmed participation is 100% voluntary and revocable anytime in writing', 'checkbox', {span: 4}),
          tbl('pr_assets_table', 'Captured Media Assets, Escort Verification & Revocation Log', [
            'Media Asset ID / Format (Photo/Video)',
            'Date Captured & Location',
            'Communications Escort Name',
            'De-Identification / Blur Check',
            'Approval / Archive Status',
          ]),
        ],
      },
      dualSignOffSection('Patient / Legal Guardian', 'Communications / Privacy Officer'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-PR-002',
    title: 'Public Relations Press Release & External Media Statement Approval',
    departmentCode: 'ADMIN',
    documentType: 'FORM',
    category: 'Administration',
    requiresCosign: true,
    description:
      'Governance clearance form for official hospital press releases, crisis communications, outbreak statements, and media interviews verifying clinical accuracy, zero PHI exposure, legal clearance, and CEO/CMO sign-off.',
    hospitalBanner: 'Communications & Executive Office · Press Release & Media Approval',
    footerNote: 'Verify ZERO Protected Health Information (PHI) or unconfirmed incident details appear in any external release.',
    sections: [
      facilityHeaderSection('Press & Media Release Clearance', 'PR-REL-2026-001'),
      {
        id: 'pr-release',
        title: 'Statement Scope, Crisis Tier & Multi-Department Review',
        columns: 4,
        fields: [
          f('rel_headline', 'Proposed Press Release / Statement Headline', 'text', {span: 4, required: true}),
          f('rel_type', 'Communication Category', 'select', {options: ['Clinical Milestone / Research', 'Public Health / Outbreak Update', 'Crisis / Safety Holding Statement', 'Executive / Accreditation News', 'Media Interview Talking Points'], span: 2, required: true}),
          f('rel_spokesperson', 'Designated Official Spokesperson', 'text', {span: 2, required: true}),
          f('rel_chk_nophi', 'Confirmed ZERO patient identifiers / PHI included without signed PR-001', 'checkbox', {span: 2}),
          f('rel_chk_facts', 'Clinical metrics & statistics verified by Chief Medical Officer / Lead', 'checkbox', {span: 2}),
          f('rel_statement_text', 'Approved Key Messages, Q&A & Embargo Timeframe', 'textarea', {rows: 4, span: 4, required: true}),
          tbl('pr_approvers_table', 'Cross-Functional Media Clearance Sign-Off Matrix', [
            'Reviewer Office (CMO / Legal / IPC / Comms)',
            'Reviewer Name & Title',
            'Review Timestamp',
            'Edits Requested / Cleared',
            'Final Clearance Status',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Head of Communications', 'CEO / Chief Medical Officer'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-PR-003',
    title: 'VIP / High-Profile Patient Privacy Restriction & Alias Access Plan',
    departmentCode: 'ADMIN',
    documentType: 'FORM',
    category: 'Privacy & Compliance',
    retentionYears: 15,
    requiresCosign: true,
    description:
      'Break-the-glass EHR privacy lock, admission alias assignment, directory opt-out, dedicated security escort, and unauthorized chart-snooping audit log for VIPs, public figures, staff patients, or protected witnesses.',
    hospitalBanner: 'Privacy, Security & IT · VIP / Restricted-Access Privacy Plan',
    footerNote: 'ALL EHR chart accesses on restricted records trigger real-time Privacy Officer audit. Terminate access immediately for unauthorized lookups.',
    sections: [
      patientBannerSection('Privacy Protected'),
      {
        id: 'vip-privacy',
        title: 'Alias Assignment, EHR Break-the-Glass Lock & Security Controls',
        columns: 4,
        fields: [
          f('vip_tier', 'Protection Classification', 'select', {options: ['VIP / Public Figure Alias', 'Hospital Staff / Family Privacy', 'Witness / Law Enforcement Hold', 'Domestic Violence Safe-Location Hold'], span: 2, required: true}),
          f('vip_alias_name', 'Authorized Bedside / Directory Alias Code', 'text', {span: 2, required: true}),
          f('vip_directory_opt', 'Hospital Directory & Switchboard Policy', 'select', {options: ['Strict Opt-Out — Confirm Nothing', 'Code-Word Inquiries Only', 'Designated Liaison Only'], span: 2, required: true}),
          f('vip_ehr_btg', 'EHR Break-the-Glass Password Lock Active?', 'select', {options: ['Yes — Activated by IT', 'Pending <15 min Escalation'], span: 2, required: true}),
          f('vip_security_post', 'Security Officer Post / Visitor Passcode Protocol', 'text', {span: 4}),
          tbl('vip_access_table', 'Authorized Care Team Roster & Chart Audit Review', [
            'Authorized Clinician / Staff',
            'Role & Clinical Need',
            'Access Granted Date/Time',
            'Privacy / BTG Audit Result',
            'Revoked at Discharge (Initials)',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Privacy / Security Officer', 'Charge Nurse / IT Admin'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 9. HOSPITAL CONTROLLED DRUGS / NARCOTICS VAULT (3 Templates · PHARM)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'PHARM-CTRL-001',
    title: 'Schedule II Controlled Drugs Vault Balance & Shift Handover Register',
    departmentCode: 'PHARM',
    documentType: 'FORM',
    category: 'Medication',
    retentionYears: 10,
    requiresCosign: true,
    description:
      'Dual-witness shift-to-shift controlled substances (morphine, fentanyl, midazolam, ketamine, pethidine, oxycodone) perpetual inventory count reconciling opening balance, vault receipts, patient administrations, witnessed waste, and physical lock count.',
    hospitalBanner: 'Pharmacy & Nursing · Schedule II Controlled Drugs Shift Count Register',
    footerNote: 'DEA / MOH MANDATORY: Two licensed clinicians MUST visually verify every ampoule/vial/tablet at every shift change. Report any variance IMMEDIATELY.',
    sections: [
      facilityHeaderSection('Controlled Drugs Shift Register', 'NARC-SHF-2026-01'),
      {
        id: 'ctrl-shift',
        title: 'Vault Lock Integrity, Key Custody & Dual-Count Discrepancy Check',
        columns: 4,
        fields: [
          f('cd_shift', 'Shift Count Period', 'select', {options: ['Day Open (07:00)', 'Evening Handover (15:00)', 'Night Handover (23:00)', 'Central Vault Daily Audit'], required: true}),
          f('cd_key_custody', 'Narcotic Vault Key / Biometric Lock Holder', 'text', {required: true}),
          f('cd_seal_intact', 'Tamper Lock & Camera Active?', 'select', {options: ['Yes — Intact', 'Fault — Reported Immediately'], required: true}),
          f('cd_variance_found', 'Any Physical vs Ledger Variance?', 'select', {options: ['Zero Variance — Reconciled', 'VARIANCE — File PHARM-CTRL-003 Now'], required: true}),
          tbl('cd_register_table', 'Drug-by-Drug Opening, Dispensed, Wasted & Physical Closing Count', [
            'Controlled Drug, Strength & Form',
            'Batch / Expiry & Opening Bal',
            'Added / Dispensed (MRN & Rx)',
            'Witnessed Waste (Qty)',
            'Physical Closing Bal & Match?',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Outgoing Nurse / Pharmacist', 'Incoming Witnessing Nurse / RPh'),
    ],
  }),

  makeTpl({
    code: 'PHARM-CTRL-002',
    title: 'Witnessed Controlled Substance Wastage & Partial-Dose Destruction Log',
    departmentCode: 'PHARM',
    documentType: 'FORM',
    category: 'Medication',
    retentionYears: 10,
    requiresCosign: true,
    description:
      'Dual-witnessed destruction record for unused partial ampoules, PCA syringes, patches, or expired Schedule II–IV medications using an approved non-retrievable destruction container (Cactus/RxDestroyer) with zero-diversion attestation.',
    hospitalBanner: 'Pharmacy & Ward Safety · Witnessed Controlled Drug Wastage Log',
    footerNote: 'NEVER waste controlled drugs into a sink or trash alone. Destruction MUST be witnessed simultaneously by two licensed staff.',
    sections: [
      facilityHeaderSection('Controlled Drug Wastage Log', 'NARC-WST-2026-01'),
      {
        id: 'ctrl-waste',
        title: 'Destruction Method & Multi-Transaction Witnessed Wastage Ledger',
        columns: 4,
        fields: [
          f('cw_method', 'Approved Non-Retrievable Destruction Method', 'select', {options: ['Chemical Neutralizer (RxDestroyer / Cactus)', 'Activated Charcoal Narcotic Bin', 'Reverse Distributor / Vault Quarantine', 'Incineration Witnessed Batch'], span: 2, required: true}),
          f('cw_container_id', 'Destruction Container / Seal ID', 'text', {required: true}),
          f('cw_total_entries', 'Total Wastage Entries This Sheet (#)', 'number', {required: true}),
          tbl('cw_waste_table', 'Patient-Linked Partial Dose & Expired Controlled Drug Wastage Ledger', [
            'Date/Time & Patient MRN',
            'Drug, Strength & Batch/Lot',
            'Dose Administered vs Wasted',
            'Administering Clinician',
            'Witnessing RN/RPh & Destroyed?',
          ], {required: true}),
          f('cw_notes', 'Spillage, Broken Ampoule Incident Ref or Pharmacy Return Notes', 'textarea', {rows: 2, span: 4}),
        ],
      },
      dualSignOffSection('Administering Clinician', 'Witnessing RN / Pharmacist'),
    ],
  }),

  makeTpl({
    code: 'PHARM-CTRL-003',
    title: 'Controlled Drug Count Discrepancy Investigation & Pharmacy CAPA Report',
    departmentCode: 'PHARM',
    documentType: 'REPORT',
    category: 'Quality & Safety',
    retentionYears: 15,
    requiresCosign: true,
    description:
      'Urgent root-cause investigation and regulatory reconciliation report for missing, miscounted, tampered, or undocumented controlled substance doses covering ADC cabinet logs, eMAR audit trails, camera review, and regulatory notification.',
    hospitalBanner: 'Pharmacy Diversion Prevention · Controlled Drug Discrepancy & CAPA Report',
    footerNote: 'Unresolved Schedule II shortages MUST be reported immediately to Chief Pharmacist, Nursing Director, and Security/Regulator per statutory timelines.',
    sections: [
      facilityHeaderSection('Controlled Drug Discrepancy Investigation', 'NARC-INV-2026-01'),
      {
        id: 'ctrl-disc',
        title: 'Discrepancy Quantification, ADC/eMAR Audit & Root Cause',
        columns: 4,
        fields: [
          f('di_drug_name', 'Controlled Drug, Strength & Formulation', 'text', {span: 2, required: true}),
          f('di_expected_qty', 'Expected Ledger Quantity', 'number', {unit: 'units', required: true}),
          f('di_actual_qty', 'Actual Physical Count', 'number', {unit: 'units', required: true}),
          f('di_variance_type', 'Variance Classification', 'select', {options: ['Clerical / Uncharted Administration', 'Unwitnessed Waste Error', 'Broken / Damaged Container', 'Unexplained Shortage (Diversion Risk)', 'Suspected Tampering / Dilution'], span: 2, required: true}),
          f('di_adc_reviewed', 'ADC Drawer Logs & CCTV Camera Reviewed?', 'select', {options: ['Yes — Reconciled', 'Yes — Unexplained Gap Remains', 'Pending Security / IT Pull'], span: 2, required: true}),
          f('di_timeline', 'Chronological Audit Findings (eMAR vs Pyxis/Vault vs Shift Counts)', 'textarea', {rows: 3, span: 4, required: true}),
          tbl('di_capa_table', 'Corrective Actions, Staff Retraining & Regulatory Reporting Log', [
            'Root Cause / System Gap',
            'Immediate Containment Action',
            'CAPA Owner',
            'Regulatory / Board Notified?',
            'Target Date & Resolved Status',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Investigating Pharmacist / Nurse Lead', 'Chief Pharmacist / Diversion Officer'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 10. MEDICAL RECORDS (HIM) & ICD-10 CODING AUDIT (3 Templates · ADMIN)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'ADMIN-HIM-001',
    title: 'Medical Record Deficiency Notice & Clinician Chart Completion Tracker',
    departmentCode: 'ADMIN',
    documentType: 'FORM',
    category: 'Administration',
    requiresCosign: false,
    description:
      'HIM quantitative deficiency audit tracking missing H&P (<24h), operative notes, informed consents, unsigned verbal orders (<48h), and discharge summaries (>14 days) with suspension escalation warnings.',
    hospitalBanner: 'Health Information Management (HIM) · Medical Record Deficiency Notice',
    footerNote: 'Regulatory Accreditation Standard: Complete H&P within 24h, Operative Reports immediately post-op, and Discharge Summaries within 14 days.',
    sections: [
      facilityHeaderSection('HIM Chart Deficiency Notice', 'HIM-DEF-2026-001'),
      {
        id: 'him-deficiency',
        title: 'Clinician Assignment, Delinquency Tier & Missing Documentation List',
        columns: 4,
        fields: [
          f('hd_clinician', 'Responsible Physician / Provider', 'text', {span: 2, required: true}),
          f('hd_notice_tier', 'Deficiency Escalation Tier', 'select', {options: ['1st Courtesy Notice (Day 7)', '2nd Warning (Day 14)', 'Final Delinquency Notice (Day 21)', 'Privilege Suspension Escalation (Day 30)'], required: true}),
          f('hd_due_date', 'Mandatory Completion Deadline', 'date', {required: true}),
          f('hd_total_charts', 'Incomplete Charts Pending (#)', 'number', {required: true}),
          f('hd_missing_hp_op', 'Missing H&Ps or Operative Notes (#)', 'number'),
          f('hd_missing_disch', 'Overdue Discharge Summaries (#)', 'number'),
          f('hd_unsigned_orders', 'Unsigned Verbal / Telephone Orders (#)', 'number'),
          tbl('hd_charts_table', 'Incomplete Medical Record Deficiency Register', [
            'Patient MRN & Discharge Date',
            'Missing Document / Signature',
            'Statutory / JCI Timeframe',
            'Days Overdue',
            'Completed Date & HIM Verified',
          ], {required: true}),
        ],
      },
      dualSignOffSection('HIM Chart Auditor', 'Responsible Clinician / CMO'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-HIM-002',
    title: 'ICD-10 / DRG Clinical Coding Accuracy & Documentation Audit Sheet',
    departmentCode: 'ADMIN',
    documentType: 'REPORT',
    category: 'Quality',
    requiresCosign: true,
    description:
      'Dual-coder and physician CDI (Clinical Documentation Integrity) audit reviewing principal diagnosis selection, Present-on-Admission (POA) indicators, CC/MCC comorbidity capture, CPT/ICD-10-PCS procedure codes, and DRG variance.',
    hospitalBanner: 'HIM & Clinical Documentation Integrity · ICD-10 / DRG Coding Audit',
    footerNote: 'Submit formal Physician Queries ONLY using non-leading clinical indicator language.',
    sections: [
      patientBannerSection('Audited Chart'),
      {
        id: 'him-coding',
        title: 'Coder vs Auditor Code Comparison, DRG Impact & Physician Queries',
        columns: 4,
        fields: [
          f('cd_orig_drg', 'Original Billed DRG / Severity', 'text', {required: true}),
          f('cd_audit_drg', 'Audited Verified DRG / Severity', 'text', {required: true}),
          f('cd_accuracy_pct', 'Overall Coding Accuracy Score', 'number', {unit: '%', required: true}),
          f('cd_query_needed', 'CDI Physician Query Required?', 'select', {options: ['No — Documentation Complete', 'Yes — Specificity / Acuity Query', 'Yes — POA Status Clarification'], required: true}),
          f('cd_coder_name', 'Original Coder ID', 'text', {span: 2}),
          f('cd_auditor_name', 'Lead HIM / CDI Auditor Name', 'text', {span: 2, required: true}),
          tbl('cd_codes_table', 'Diagnosis & Procedure ICD-10 Code Audit Breakdown', [
            'Clinical Condition / Procedure',
            'Original ICD-10 / CPT Code',
            'Audited Correct Code & POA',
            'Error Type (Missed CC / Specificity)',
            'DRG Impact & Query Outcome',
          ], {required: true}),
        ],
      },
      dualSignOffSection('HIM / CDI Coding Auditor', 'Coding Manager / Physician Advisor'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-HIM-003',
    title: 'Statutory Medical Record Retention Expiry & Witnessed Destruction Cert',
    departmentCode: 'ADMIN',
    documentType: 'CERTIFICATE',
    category: 'Legal & Decedent Affairs',
    retentionYears: 30,
    requiresCosign: true,
    description:
      'Official certificate authorizing secure cross-cut shredding, pulping, or NIST SP 800-88 digital purge of records that have exceeded statutory/minor age-21 retention periods—confirming ZERO active litigation holds or open appeals.',
    hospitalBanner: 'Health Information Management & Legal · Certificate of Record Destruction',
    footerNote: 'MANDATORY GATE: Cross-check EVERY box/file against Legal Litigation Hold logs before destruction. Never destroy minor records before age 21–25 per law.',
    sections: [
      facilityHeaderSection('Certificate of Record Destruction', 'HIM-DEST-2026-01'),
      {
        id: 'him-destroy',
        title: 'Statutory Eligibility Gate, Litigation Hold Clearance & Vendor Custody',
        columns: 4,
        fields: [
          f('ds_media_type', 'Record Medium Destroyed', 'select', {options: ['Paper Charts / Microfilm', 'Diagnostic Films / Slips', 'Electronic Storage / Backup (NIST 800-88)', 'Mixed Archive Batch'], span: 2, required: true}),
          f('ds_method', 'Certified Destruction Method', 'select', {options: ['Cross-Cut Shredding (DIN P-4+)', 'Pulping / Incineration', 'Cryptographic Erase / Degaussing', 'Physical Crushing'], span: 2, required: true}),
          f('ds_year_range', 'Record Closure Year Range (e.g. 2001–2010)', 'text', {span: 2, required: true}),
          f('ds_box_count', 'Total Archive Boxes / Volumes Destroyed (#)', 'number', {required: true}),
          f('ds_hold_cleared', 'ZERO Legal Holds / Minors Verified?', 'select', {options: ['CLEARED by General Counsel', 'HOLD — Pause Batch'], required: true}),
          f('ds_vendor_name', 'Bonded Destruction Contractor & Certificate #', 'text', {span: 4, required: true}),
          tbl('ds_manifest_table', 'Authorized Record Series & Witnessed Destruction Batch Manifest', [
            'Archive Box / Dataset ID',
            'Record Type & Patient Year Span',
            'Statutory Retention Rule Met',
            'Litigation Hold Check Cleared',
            'Destruction Date & Witness Initials',
          ], {required: true}),
        ],
      },
      dualSignOffSection('HIM Director / Archivist', 'General Counsel / Destruction Witness'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 11. MEDICAL EQUIPMENT LOANER / RENTAL TRACKING (3 Templates · FAC)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'FAC-LOAN-001',
    title: 'Vendor Loaner / Rental Medical Equipment Intake & Biomed Clearance',
    departmentCode: 'FAC',
    documentType: 'FORM',
    category: 'Facilities & Biomed',
    requiresCosign: true,
    description:
      'Mandatory Biomedical Engineering safety inspection and electrical leakage test BEFORE any vendor demo, trial, or rental medical device (ventilator, pump, C-arm, laser, surgical console) enters patient-care areas.',
    hospitalBanner: 'Biomedical Engineering & Supply Chain · Vendor Loaner Equipment Intake',
    footerNote: 'PROHIBITED FROM CLINICAL USE until Biomedical Engineering attaches a dated Green Electrical Safety & Inspection tag.',
    sections: [
      facilityHeaderSection('Loaner Equipment Intake', 'BIOM-LOAN-2026-01'),
      {
        id: 'loan-intake',
        title: 'Vendor Details, Rental Terms & Biomed Electrical Safety Check',
        columns: 4,
        fields: [
          f('ln_vendor', 'Vendor / Manufacturer Company & Rep Phone', 'text', {span: 2, required: true}),
          f('ln_purpose', 'Loan Purpose', 'select', {options: ['Paid Patient Rental', 'Clinical Evaluation / Demo', 'Repair Loaner / Replacement', 'Surgeon Consignment Case'], span: 2, required: true}),
          f('ln_po_contract', 'PO / Rental Agreement Ref #', 'text', {required: true}),
          f('ln_return_due', 'Authorized Return Due Date', 'date', {required: true}),
          f('ln_leakage_ua', 'Electrical Earth Leakage (<500 µA)', 'number', {unit: 'µA', required: true}),
          f('ln_cleared_use', 'Biomed Clinical Clearance Decision', 'select', {options: ['CLEARED — Tagged Safe', 'HOLD — Fails Inspection / Missing Manual'], required: true}),
          f('ln_chk_manual', 'Operator manual, clean status cert & power cords verified', 'checkbox', {span: 2}),
          f('ln_chk_battery', 'Battery hold, self-test & alarm volume passed', 'checkbox', {span: 2}),
          tbl('ln_devices_table', 'Loaner / Rental Equipment Serial, Asset Tag & Accessory Ledger', [
            'Device Name & Model',
            'Manufacturer Serial #',
            'Temp Biomed Tag #',
            'Included Probes / Cables / Batteries',
            'Target Ward & Biomed Initials',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Biomedical Engineer', 'Vendor Rep / Receiving Dept Lead'),
    ],
  }),

  makeTpl({
    code: 'FAC-LOAN-002',
    title: 'Loaner Surgical Instrument Tray Sterilization & OR Tracking Log',
    departmentCode: 'FAC',
    documentType: 'CHECKLIST',
    category: 'Perioperative',
    requiresCosign: true,
    description:
      '48-hour advance CSSD intake, count-sheet reconciliation, manufacturer IFU verification, biological spore sterilization, OR case utilization, and post-op decontamination log for vendor loaner ortho/spine/neuro instrument trays.',
    hospitalBanner: 'CSSD & Perioperative Services · Loaner Surgical Tray Tracking Log',
    footerNote: 'MANDATORY 48-HOUR RULE: Vendor loaner surgical trays must arrive in CSSD ≥48 hours before surgery for full decontamination & sterilization.',
    sections: [
      facilityHeaderSection('Loaner Surgical Tray Tracker', 'CSSD-LOAN-2026-01'),
      {
        id: 'loan-tray',
        title: 'Vendor Delivery Lead Time, IFU Compliance & OR Case Assignment',
        columns: 4,
        fields: [
          f('lt_vendor_rep', 'Vendor / Rep Name & Mobile', 'text', {span: 2, required: true}),
          f('lt_surgeon_case', 'Scheduled Surgeon & OR Procedure', 'text', {span: 2, required: true}),
          f('lt_surgery_date', 'Scheduled Surgery Date', 'date', {required: true}),
          f('lt_arrived_48h', 'Arrived ≥48h Prior to Surgery?', 'select', {options: ['Yes — Standard Processing', 'Late (<48h) — OR Director Approved', 'Rejected — Too Late'], required: true}),
          f('lt_ifu_verified', 'Validated Sterilization IFU Attached?', 'select', {options: ['Yes — Verified', 'Missing — Held From Processing'], required: true}),
          f('lt_spore_result', 'Autoclave Biological Indicator', 'select', {options: ['Negative (PASS)', 'Pending — Do Not Implant', 'Positive — QUARANTINE'], required: true}),
          tbl('lt_trays_table', 'Loaner Instrument & Implant Tray Chain-of-Custody Log', [
            'Tray ID & Vendor Count Sheet #',
            'Pre-Op Wash & Sterilizer Load #',
            'Intact Filter / Indicator Check',
            'Post-Op Decontam Complete?',
            'Vendor Pickup Date & Initials',
          ], {required: true}),
        ],
      },
      dualSignOffSection('CSSD Sterilization Lead', 'OR Scrub Nurse / Coordinator'),
    ],
  }),

  makeTpl({
    code: 'FAC-LOAN-003',
    title: 'Equipment Rental Return, Damage Inspection & Final Invoice Sign-Off',
    departmentCode: 'FAC',
    documentType: 'FORM',
    category: 'Finance & Procurement',
    requiresCosign: true,
    description:
      'End-of-rental close-out sign-off stopping daily vendor billing charges, confirming decontamination/sanitization, zero patient PHI left in device memory, physical accessory check, and mutual off-hire custody signature.',
    hospitalBanner: 'Materials Management & Biomed · Equipment Rental Off-Hire & Return Receipt',
    footerNote: 'Verify ALL patient waveforms/names are wiped from device memory and surface is disinfected prior to vendor handover.',
    sections: [
      facilityHeaderSection('Rental Return & Off-Hire Receipt', 'FIN-OFFHIRE-2026-01'),
      {
        id: 'loan-return',
        title: 'Off-Hire Billing Stop Time, PHI Wipe & Condition Inspection',
        columns: 4,
        fields: [
          f('lr_vendor', 'Vendor Company & Collecting Driver', 'text', {span: 2, required: true}),
          f('lr_offhire_dt', 'Confirmed Billing Stop Date/Time', 'text', {required: true}),
          f('lr_total_days', 'Total Billable Rental Days (#)', 'number', {unit: 'days', required: true}),
          f('lr_chk_clean', 'Device cleaned & disinfected per IPC policy with clean tag', 'checkbox', {span: 2}),
          f('lr_chk_wiped', 'Patient PHI & logs cleared from device internal memory', 'checkbox', {span: 2}),
          f('lr_damage_status', 'Physical & Functional Return Condition', 'select', {options: ['Intact — Zero Damage', 'Minor Wear — Normal', 'Damaged / Missing Accessory — Detail Below'], span: 2, required: true}),
          f('lr_invoice_cap', 'Approved Rental Invoice Reference', 'text', {span: 2}),
          tbl('lr_items_table', 'Returned Rental Devices, Serial Numbers & Accessories Checklist', [
            'Device / Accessory Description',
            'Serial / Asset #',
            'Cosmetic & Functional Check',
            'Missing Parts / Damage Note',
            'Vendor Driver Initials',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Hospital Supply / Biomed Lead', 'Vendor Representative'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 12. THIN WORKFLOW A: TELEMEDICINE / VIRTUAL CARE (3 Templates · ADMIN/NOTES)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'ADMIN-TELE-002',
    title: 'Telemedicine / Virtual Consultation Clinical Encounter Note',
    departmentCode: 'NOTES',
    documentType: 'NOTE',
    category: 'Digital Health',
    requiresCosign: false,
    description:
      'Structured telehealth encounter SOAP note documenting patient physical location (for emergency EMS dispatch), two-identifier verification, audiovisual quality, remote physical exam observations, red-flag safety netting, and e-prescription.',
    hospitalBanner: 'Digital Health Services · Telemedicine Clinical Encounter Note',
    footerNote: 'ALWAYS confirm the patient’s exact physical street address & local emergency phone number at start of every virtual visit.',
    sections: [
      patientBannerSection('Telehealth'),
      {
        id: 'tele-note',
        title: 'Virtual Visit Verification, Location Safety & Remote SOAP Exam',
        columns: 4,
        fields: [
          f('tl_modality', 'Telehealth Modality', 'select', {options: ['Live Encrypted Video + Audio', 'Audio-Only Telephone (Video Unavailable)', 'Store-and-Forward + Video'], span: 2, required: true}),
          f('tl_patient_state', 'Patient Physical Address / City Today', 'text', {span: 2, required: true}),
          f('tl_consent_verif', 'Telemedicine Consent & ID Verified?', 'select', {options: ['Yes — Verbal & Chart Consent', 'Written Portal Consent Signed'], span: 2, required: true}),
          f('tl_session_min', 'Total Clinical Time Spent', 'number', {unit: 'min', span: 2, required: true}),
          f('tl_av_quality', 'Audio/Video Quality Sufficient for Care?', 'select', {options: ['Clear — Adequate for Decision', 'Degraded — In-Person Escalation Advised'], span: 2}),
          f('tl_vitals_reported', 'Patient-Reported Vitals (BP / HR / Temp / SpO2)', 'text', {span: 2}),
          f('tl_subjective', 'History of Present Illness, Reported Vitals & Home Symptoms', 'textarea', {rows: 3, span: 4, required: true}),
          f('tl_remote_exam', 'Virtual Physical Exam (Appearance, Respiratory Effort, Skin, Neuro, Limitations)', 'textarea', {rows: 2, span: 4}),
          tbl('tl_plan_table', 'Telehealth Diagnoses, Prescriptions, Labs & In-Person Escalation Plan', [
            'Diagnosis / Problem',
            'Medication / Order Issued',
            'Red-Flag Escalation Trigger',
            'Follow-Up Mode & Window',
            'Patient Teach-Back Confirmed',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Consulting Telehealth Clinician', 'Clinical Moderator / Nurse'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-TELE-003',
    title: 'Remote Patient Monitoring (RPM) Escalation & Home Safety Plan',
    departmentCode: 'ADMIN',
    documentType: 'FORM',
    category: 'Digital Health',
    requiresCosign: true,
    description:
      'RPM telemetry management plan for home BP cuffs, pulse oximeters, glucometers, and smart scales defining personalized alert thresholds, automated triage callbacks, red-flag emergency actions, and 30-day review.',
    hospitalBanner: 'Digital Health & Population Care · Remote Patient Monitoring Plan',
    footerNote: 'Verify patient/caregiver demonstrates correct device cuff/sensor placement and knows when to call local Emergency Services directly.',
    sections: [
      patientBannerSection('RPM Program'),
      {
        id: 'tele-rpm',
        title: 'Connected Devices, Threshold Alerts & Escalation Ladder',
        columns: 4,
        fields: [
          f('rpm_program', 'RPM Clinical Pathway', 'select', {options: ['Hypertension / Heart Failure', 'Post-COVID / COPD Oximetry', 'Gestational / Type-2 Diabetes', 'Post-Discharge 30-Day Watch'], span: 2, required: true}),
          f('rpm_kit_serial', 'Provisioned RPM Gateway / Hub Serial #', 'text', {required: true}),
          f('rpm_freq', 'Required Reading Cadence', 'select', {options: ['Daily AM + PM', 'Once Daily', '3× Weekly', 'Continuous Patch'], required: true}),
          f('rpm_sys_bp_hi', 'Systolic BP Red-Alert Cutoff', 'number', {unit: 'mmHg', required: true}),
          f('rpm_spo2_lo', 'SpO2 Red-Alert Cutoff', 'number', {unit: '%', required: true}),
          f('rpm_callback_sla', 'Triage Nurse Callback SLA', 'select', {options: ['≤15 Min (Critical Alert)', '≤2 Hours (Amber Alert)', 'Next Business Day'], span: 2, required: true}),
          tbl('rpm_alerts_table', 'RPM Telemetry Alert Events, Nurse Outreach & MD Escalation Log', [
            'Alert Date/Time & Metric',
            'Device Reading vs Baseline',
            'Nurse Triage Call & Symptoms',
            'MD Medication / ED Escalation',
            'Resolution & Device Check',
          ], {required: true}),
        ],
      },
      dualSignOffSection('RPM Triage Nurse', 'Enrolling Physician'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-TELE-004',
    title: 'Telemedicine Equipment Readiness, Encryption & Privacy Audit',
    departmentCode: 'ADMIN',
    documentType: 'CHECKLIST',
    category: 'Digital Health',
    requiresCosign: false,
    description:
      'Monthly clinic telehealth cart and clinician workstation compliance checklist verifying HIPAA/GDPR end-to-end encryption, private soundproof consult room, camera/otoscope sanitization, bandwidth stability, and downtime fallback.',
    hospitalBanner: 'Digital Health & Information Security · Telehealth Station Readiness Audit',
    footerNote: 'Do not conduct telehealth encounters on unencrypted consumer messaging apps or in public/shared workspaces.',
    sections: [
      facilityHeaderSection('Telehealth Readiness Audit', 'TELE-QA-2026-01'),
      {
        id: 'tele-qa',
        title: 'Encryption, Acoustic Privacy, Bandwidth & Peripheral Verification',
        columns: 4,
        fields: [
          f('tq_station_id', 'Telehealth Cart / Clinic Room ID', 'text', {span: 2, required: true}),
          f('tq_mbps_down', 'Measured Download Bandwidth', 'number', {unit: 'Mbps', required: true}),
          f('tq_mbps_up', 'Measured Upload Bandwidth', 'number', {unit: 'Mbps', required: true}),
          f('tq_chk_encrypt', 'Platform uses verified AES-256 / HIPAA-compliant E2EE with waiting room', 'checkbox', {span: 2}),
          f('tq_chk_acoustic', 'Private closed door, headset & no bystander screen visibility verified', 'checkbox', {span: 2}),
          f('tq_chk_periph', 'Digital stethoscope, otoscope, camera & mic cleaned & synced', 'checkbox', {span: 2}),
          f('tq_chk_fallback', 'Posted downtime phone script & local emergency directory on wall', 'checkbox', {span: 2}),
          tbl('tq_checks_table', 'Telehealth Station Hardware, Audio/Video & Security Verification Log', [
            'Component (Camera/Mic/Scope/Cart)',
            'Test Performed',
            'Bandwidth / Latency Result',
            'Pass / Defect Found',
            'IT Remedy & Next Audit Date',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Telehealth Coordinator', 'IT Security / Clinic Lead'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 13. THIN WORKFLOW B: AMA / ELOPEMENT / MISSING PATIENT (3 Templates · ADMIN)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'ADMIN-ELOP-001',
    title: 'Missing Patient / Elopement (Code Silver) Search & Security Log',
    departmentCode: 'ADMIN',
    documentType: 'REPORT',
    category: 'Patient Safety',
    retentionYears: 15,
    requiresCosign: true,
    description:
      'Emergency Code Silver response protocol when an inpatient/ED patient leaves without discharge or cannot be located: exact time last seen, clothing description, medical/suicide risk level, systematic campus zone sweep, police/family notification, and safe recovery.',
    hospitalBanner: 'Hospital Security & Nursing · Missing Patient / Elopement Search Log',
    footerNote: 'TIME CRITICAL: Initiate immediate Code Silver internal perimeter check within 5 minutes; call Police & family within 15–30 minutes if high risk.',
    sections: [
      patientBannerSection('Last Known Unit'),
      {
        id: 'elop-search',
        title: 'Last Seen Profile, Clinical Risk Tier & External Notifications',
        columns: 4,
        fields: [
          f('el_last_seen_dt', 'Exact Date & Time Last Seen', 'text', {span: 2, required: true}),
          f('el_risk_tier', 'Clinical Danger / Vulnerability Level', 'select', {options: ['CRITICAL — Suicidal / Lacks Capacity / ICU Line In', 'HIGH — Dementia / Pediatric / Acute Psych', 'MODERATE — Stable / Mobile'], span: 2, required: true}),
          f('el_clothing', 'Clothing Description, Footwear, Height, Hair & Identifying Marks', 'textarea', {rows: 2, span: 4, required: true}),
          f('el_lines_left', 'Any IV Cannula, Catheter or Monitor Leads Still Attached?', 'text', {span: 2}),
          f('el_police_ref', 'Police / 911 / Emergency Case # & Time Called', 'text', {span: 2, required: true}),
          f('el_family_notified', 'Next of Kin / Guardian Notified (Name, Phone & Time)', 'text', {span: 2, required: true}),
          f('el_outcome', 'Search Outcome', 'select', {options: ['Found Safe On Campus', 'Located Off-Site by Police/Family', 'Confirmed Intentional LAMA / Safe at Home', 'Active Search Ongoing'], span: 2, required: true}),
          tbl('el_sweep_table', 'Systematic Campus Zone, CCTV & Perimeter Search Matrix', [
            'Search Zone / Gate / CCTV Feed',
            'Assigned Searcher / Security',
            'Time Started → Cleared',
            'Findings / Leads',
            'Command Center Initials',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Charge Nurse / Incident Lead', 'Hospital Security Supervisor'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-ELOP-002',
    title: 'Elopement High-Risk Prevention Assessment & Wandering Care Plan',
    departmentCode: 'ADMIN',
    documentType: 'ASSESSMENT',
    category: 'Patient Safety',
    requiresCosign: false,
    description:
      'Proactive nursing/psych screening on admission to identify patients at high risk of wandering or absconding (delirium, dementia, involuntary hold, withdrawal, agitation) and deploy non-restraint protective measures (wander band, room placement, sitter).',
    hospitalBanner: 'Nursing & Behavioral Safety · Elopement Risk & Prevention Plan',
    footerNote: 'Identify high-risk wandering patients early and apply dignified least-restrictive monitoring near nursing stations.',
    sections: [
      patientBannerSection('Inpatient Unit'),
      {
        id: 'elop-prevent',
        title: 'Elopement Risk Factors & Least-Restrictive Protective Bundle',
        columns: 4,
        fields: [
          f('ep_trigger', 'Primary Clinical Risk Factor', 'select', {options: ['Dementia / Delirium / Wandering', 'Involuntary Psych / Suicide Watch', 'Acute Alcohol / Opioid Withdrawal', 'Prior Elopement / Exit-Seeking Statements', 'Low Risk — Routine Screening'], span: 2, required: true}),
          f('ep_risk_level', 'Assigned Elopement Risk Score', 'select', {options: ['Low — Standard Monitoring', 'Moderate — High-Visibility Room', 'High — Wander Band + Q15m / 1:1 Watch'], span: 2, required: true}),
          f('ep_chk_room', 'Assigned high-visibility bed near nursing desk away from stairwell/exits', 'checkbox', {span: 2}),
          f('ep_chk_band', 'High-vis colored wristband / RFID wander alarm & clothing documented', 'checkbox', {span: 2}),
          f('ep_chk_sitter', '1:1 safety sitter / Q15m rounding & meaningful daytime activity active', 'checkbox', {span: 2}),
          f('ep_chk_family', 'Family educated not to bypass unit doors without notifying nurse', 'checkbox', {span: 2}),
          tbl('ep_rounding_table', 'Shift-by-Shift Elopement Prevention & De-Escalation Check Log', [
            'Shift / Date & Time',
            'Room / Exit Door Alarm Status',
            'Behavioral Cues / Exit-Seeking?',
            'De-Escalation / Sitter Support',
            'Nurse Initials',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Assessing Nurse', 'Charge RN / Psych Lead'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-ELOP-003',
    title: 'Patient Refusal of Diagnostic Test, Medication or Blood Transfusion',
    departmentCode: 'ADMIN',
    documentType: 'CONSENT',
    category: 'Legal & Discharge',
    requiresCosign: true,
    description:
      'Informed refusal form distinct from full AMA discharge—allowing a capacitated inpatient/outpatient to decline a specific blood product, imaging scan, vaccine, or medication while continuing other hospital care, documenting full risk disclosure.',
    hospitalBanner: 'Medical Ethics & Legal · Specific Treatment / Intervention Refusal Form',
    footerNote: 'Confirm full decision-making capacity. Document specific clinical consequences explained in plain language without coercion.',
    sections: [
      patientBannerSection('Clinical Care'),
      {
        id: 'refusal-core',
        title: 'Capacity Verification, Declined Intervention & Risk Disclosure',
        columns: 4,
        fields: [
          f('rf_item_type', 'Refused Intervention Category', 'select', {options: ['Blood / Blood Product Transfusion', 'Diagnostic CT / MRI / Biopsy / LP', 'High-Risk Medication / Anticoagulant / Abx', 'Surgery / Invasive Procedure', 'Monitoring / Screening Test'], span: 2, required: true}),
          f('rf_capacity_ok', 'Decision-Making Capacity Confirmed?', 'select', {options: ['Yes — Alert, Oriented, Understands Risks', 'Signed by Authorized Proxy / Guardian', 'No Capacity — DO NOT Use Refusal Form'], span: 2, required: true}),
          f('rf_exact_item', 'Exact Treatment / Medication / Product Declined', 'text', {span: 4, required: true}),
          f('rf_risks_stated', 'Specific Medical Risks Explained (Including Death, Organ Loss, Sepsis, Progression)', 'textarea', {rows: 3, span: 4, required: true}),
          f('rf_alternatives', 'Accepted Alternative Plan & Continuing Care Agreement', 'textarea', {rows: 2, span: 4}),
          tbl('rf_witness_table', 'Witnessed Discussion & Alternative Monitoring Orders', [
            'Participant (Patient/MD/Witness)',
            'Language / Interpreter Used',
            'Alternative Care Accepted',
            'Date & Time',
            'Re-Offer Schedule / Notes',
          ]),
        ],
      },
      dualSignOffSection('Patient / Legal Proxy', 'Explaining Physician & Witness'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 14. THIN WORKFLOW C: FIRE SAFETY / DISASTER / MASS CASUALTY (3 Templates · FAC/ER)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'FAC-MCI-001',
    title: 'Mass Casualty Incident (MCI) Command Center & Bed Surge Log',
    departmentCode: 'FAC',
    documentType: 'FORM',
    category: 'Facility Life Safety',
    retentionYears: 20,
    requiresCosign: true,
    description:
      'Hospital Incident Command System (HICS) Code Orange activation sheet logging incident commander, OR/ICU/ED surge bed clearance, blood bank & trauma pack mobilization, elective surgery cancellation, and situation reports.',
    hospitalBanner: 'Hospital Incident Command (HICS) · Mass Casualty & Surge Activation Log',
    footerNote: 'Assign clear HICS Incident Commander, Triage Officer, Operations, Logistics, and Blood Bank leads within 10 minutes of Code Orange.',
    sections: [
      facilityHeaderSection('HICS Code Orange Command Log', 'HICS-MCI-2026-01'),
      {
        id: 'mci-command',
        title: 'HICS Leadership Roster, Bed Surge Capacity & Resource Mobilization',
        columns: 4,
        fields: [
          f('mc_incident_type', 'External / Internal Disaster Trigger', 'select', {options: ['Mass Road / Rail Crash', 'Building Collapse / Blast / Fire', 'Mass Poisoning / Chemical Spill', 'Epidemic / Sudden Surge', 'Hospital Utility Failure'], span: 2, required: true}),
          f('mc_surge_tier', 'HICS Activation Level', 'select', {options: ['Tier 1 — Alert / Standby', 'Tier 2 — Partial Surge (5–15 Pts)', 'Tier 3 — Full Hospital Lockdown (>15 Pts)'], span: 2, required: true}),
          f('mc_commander', 'Hospital Incident Commander', 'text', {span: 2, required: true}),
          f('mc_triage_lead', 'ED Medical Triage Officer', 'text', {span: 2, required: true}),
          f('mc_red_beds', 'Red / Resuscitation Bays Cleared (#)', 'number', {required: true}),
          f('mc_or_rooms', 'Immediate OR Suites Held (#)', 'number', {required: true}),
          f('mc_icu_beds', 'ICU Surge Beds Available (#)', 'number', {required: true}),
          f('mc_blood_units', 'O-Neg / Massive Transfusion Packs Ready (#)', 'number'),
          tbl('mci_sitrep_table', 'Chronological HICS Command Decisions, Resource Requests & SitReps', [
            'Time (HH:MM)',
            'Section (Ops/Log/Pharm/Blood/Sec)',
            'Directive / Resource Action',
            'Assigned Lead',
            'Verified Status',
          ], {required: true}),
        ],
      },
      dualSignOffSection('HICS Incident Commander', 'Medical / Operations Chief'),
    ],
  }),

  makeTpl({
    code: 'FAC-MCI-002',
    title: 'MCI START / JumpSTART Field & ED Triage Tracking Ledger',
    departmentCode: 'ER',
    documentType: 'FORM',
    category: 'Acute Care',
    orientation: 'LANDSCAPE',
    retentionYears: 20,
    requiresCosign: true,
    description:
      'Disaster triage master register tracking START/JumpSTART color tags (Red/Immediate, Yellow/Delayed, Green/Minor, Black/Expectant-Deceased), temporary disaster alias IDs, decontamination status, and OR/ICU/ward destination.',
    hospitalBanner: 'Emergency & Disaster Medicine · MCI START / JumpSTART Triage Ledger',
    footerNote: 'Assign a permanent pre-numbered Disaster Tag ID immediately to every unidentified MCI casualty; link to hospital MRN once stabilized.',
    sections: [
      facilityHeaderSection('MCI Triage Master Ledger', 'MCI-TAG-2026-01'),
      {
        id: 'mci-triage',
        title: 'Color-Tier Casualty Tally & Casualty-by-Casualty Tracking Table',
        columns: 4,
        fields: [
          f('mt_red_cnt', 'RED — Immediate Casualties (#)', 'number', {required: true}),
          f('mt_yellow_cnt', 'YELLOW — Delayed Casualties (#)', 'number', {required: true}),
          f('mt_green_cnt', 'GREEN — Minor Casualties (#)', 'number', {required: true}),
          f('mt_black_cnt', 'BLACK — Deceased / Expectant (#)', 'number', {required: true}),
          tbl('mt_casualties_table', 'MCI Tagged Casualties Master Identification & Disposition Ledger', [
            'Disaster Tag # / Temp Alias',
            'Age/Sex & Triage Color (R/Y/G/B)',
            'Primary Injuries & Decon (Y/N)',
            'Initial Resuscitation / Blood',
            'Destination (OR/ICU/Ward/Morgue)',
          ], {required: true}),
          f('mt_handoff_notes', 'Missing Persons Desk Liaison & EMS Radio Channel Notes', 'textarea', {rows: 2, span: 4}),
        ],
      },
      dualSignOffSection('ED Triage Officer', 'Disaster Nursing Supervisor'),
    ],
  }),

  makeTpl({
    code: 'FAC-MCI-003',
    title: 'Hospital Fire Drill, Evacuation Roster & Life-Safety Debrief Report',
    departmentCode: 'FAC',
    documentType: 'REPORT',
    category: 'Facility Life Safety',
    retentionYears: 10,
    requiresCosign: true,
    description:
      'Accreditation-ready Code Red fire drill or real evacuation after-action report capturing RACE/PASS execution, alarm audibility, med-gas shutoff readiness, patient horizontal evacuation headcount, time to clear, and corrective actions.',
    hospitalBanner: 'Life Safety & Emergency Preparedness · Fire Drill & Evacuation Debrief',
    footerNote: 'Verify fire doors closed automatically, corridors remained unobstructed, and oxygen zone valves are clearly mapped.',
    sections: [
      facilityHeaderSection('Fire Drill & Evacuation Debrief', 'FIRE-DRILL-2026-01'),
      {
        id: 'fire-debrief',
        title: 'Alarm Performance, RACE/PASS Execution & Headcount Metrics',
        columns: 4,
        fields: [
          f('fd_drill_type', 'Event Classification', 'select', {options: ['Scheduled Announced Fire Drill', 'Unannounced Code Red Drill', 'Actual Smoke / Fire Response', 'Horizontal Patient Evacuation Drill'], span: 2, required: true}),
          f('fd_shift', 'Shift Tested', 'select', {options: ['Day Shift', 'Evening Shift', 'Night Shift'], required: true}),
          f('fd_clear_sec', 'Time From Alarm to All-Zones Accounted', 'number', {unit: 'sec', required: true}),
          f('fd_chk_race', 'Staff correctly demonstrated RACE (Rescue, Alarm, Contain, Extinguish)', 'checkbox', {span: 2}),
          f('fd_chk_doors', 'Magnetic smoke/fire doors released & corridors 100% clear', 'checkbox', {span: 2}),
          f('fd_chk_alarms', 'Strobes, PA announcements & panel zone readout audible everywhere', 'checkbox', {span: 2}),
          f('fd_chk_headcount', '100% staff & patient roster accounted at assembly/safe compartment', 'checkbox', {span: 2}),
          tbl('fd_zones_table', 'Zone-by-Zone Fire Response Timing & Deficiencies Tracker', [
            'Unit / Wing / Assembly Point',
            'Alarm Heard (Y/N) & Response Time',
            'Headcount Match (Staff + Pts)',
            'Deficiency / Blocked Exit Observed',
            'CAPA Owner & Due Date',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Fire Safety Officer', 'Facility / Hospital Director'),
    ],
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // 15. THIN WORKFLOW D: INTERPRETER / LANGUAGE ACCESS (3 Templates · ADMIN)
  // ═══════════════════════════════════════════════════════════════════════════
  makeTpl({
    code: 'ADMIN-INT-002',
    title: 'Certified Medical Interpreter Encounter & Translation Log',
    departmentCode: 'ADMIN',
    documentType: 'FORM',
    category: 'Language Access & Equity',
    requiresCosign: false,
    description:
      'Audit trail documenting provision of qualified medical interpretation (in-person, video remote VRI, or phone OPI) for Limited English Proficiency (LEP) or Deaf/hard-of-hearing patients during consent, triage, or discharge teaching.',
    hospitalBanner: 'Language Access & Health Equity · Medical Interpreter Encounter Log',
    footerNote: 'NEVER use minor children or untrained visitors to interpret complex clinical diagnoses or informed consents.',
    sections: [
      patientBannerSection('Clinical Encounter'),
      {
        id: 'int-encounter',
        title: 'Language Requested, Interpreter Credentials & Encounter Verification',
        columns: 4,
        fields: [
          f('ie_language', 'Patient Preferred Language / Sign Language', 'text', {span: 2, required: true, placeholder: 'e.g. French, Arabic, Fulfulde, ASL'}),
          f('ie_mode', 'Interpretation Modality', 'select', {options: ['In-Person Qualified Medical Interpreter', 'Video Remote Interpreting (VRI)', 'Over-the-Phone (OPI)', 'Certified Bilingual Clinician'], span: 2, required: true}),
          f('ie_interp_id', 'Interpreter Name, Agency & Certification ID #', 'text', {span: 2, required: true}),
          f('ie_duration_min', 'Session Duration', 'number', {unit: 'min', required: true}),
          f('ie_wait_min', 'Wait Time From Request to Connection', 'number', {unit: 'min'}),
          tbl('ie_sessions_table', 'Interpreted Clinical Events & Patient Comprehension Check', [
            'Clinical Event (Consent/Rounding/Disch)',
            'Interpreter ID & Language',
            'Start → End Time',
            'Teach-Back Understood? (Y/N)',
            'Clinician Verified Initials',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Qualified Interpreter / VRI Vendor', 'Requesting Clinician'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-INT-003',
    title: 'Patient Refusal of Qualified Medical Interpreter Waiver',
    departmentCode: 'ADMIN',
    documentType: 'CONSENT',
    category: 'Language Access & Equity',
    requiresCosign: true,
    description:
      'Formal waiver documented IN THE PATIENT’S LANGUAGE confirming a free hospital medical interpreter was offered at zero cost and declined in favor of an adult family member/friend—recording clinician safety check.',
    hospitalBanner: 'Language Access & Equity · Waiver Declining Qualified Medical Interpreter',
    footerNote: 'Clinicians retain the authority to insist on a neutral qualified interpreter whenever clinical safety, safeguarding, or surgical consent requires it.',
    sections: [
      patientBannerSection('Language Access'),
      {
        id: 'int-waiver',
        title: 'Zero-Cost Offer Attestation, Chosen Adult Companion & Safety Gate',
        columns: 4,
        fields: [
          f('iw_pref_lang', 'Patient Native / Preferred Language', 'text', {span: 2, required: true}),
          f('iw_free_offered', 'Free Qualified Interpreter Offered via Translated Notice?', 'select', {options: ['Yes — Patient Read Translated Offer & Declined', 'Yes — Explained via Brief OPI Before Declining'], span: 2, required: true}),
          f('iw_adult_helper', 'Chosen Adult Companion Name & Relationship (MUST BE ≥18)', 'text', {span: 2, required: true}),
          f('iw_md_override', 'Clinician Safety Override Needed?', 'select', {options: ['No — Companion Adequate for Routine Visit', 'YES — Hospital Interpreter Used Alongside Companion'], span: 2, required: true}),
          f('iw_ack_rights', 'I understand a free medical interpreter remains available anytime if I change my mind.', 'checkbox', {span: 4}),
          tbl('iw_log_table', 'Witnessed Refusal & Scope of Encounter Covered', [
            'Encounter Type',
            'Notice Language Provided',
            'Adult Companion Verified ≥18',
            'Safeguarding Conflict Absent?',
            'Date & Witness Initials',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Patient / Declining Adult', 'Attending Clinician & Witness'),
    ],
  }),

  makeTpl({
    code: 'ADMIN-INT-004',
    title: 'Clinical Document & Consent Translation Quality Verification Cert',
    departmentCode: 'ADMIN',
    documentType: 'CERTIFICATE',
    category: 'Language Access & Equity',
    retentionYears: 15,
    requiresCosign: true,
    description:
      'Dual-linguist forward translation and independent back-translation/reconciliation certificate for hospital consent forms, discharge sheets, and patient leaflets verifying cultural equivalence and medical terminology accuracy.',
    hospitalBanner: 'Language Access & Quality · Certified Medical Translation Verification',
    footerNote: 'Do not distribute translated clinical consents or leaflets without documented independent reconciliation sign-off.',
    sections: [
      facilityHeaderSection('Translation QA Certificate', 'TRANS-QA-2026-01'),
      {
        id: 'int-trans-qa',
        title: 'Source Document Version, Forward/Back-Translation & Cultural Review',
        columns: 4,
        fields: [
          f('tq_source_code', 'Source Document Code & Title', 'text', {span: 2, required: true}),
          f('tq_source_ver', 'Source Version Date', 'text', {required: true}),
          f('tq_target_lang', 'Target Language & Script/Locale', 'text', {required: true}),
          f('tq_translator_1', 'Forward Certified Medical Translator & ID', 'text', {span: 2, required: true}),
          f('tq_reviewer_2', 'Independent Back-Translator / Proofreader & ID', 'text', {span: 2, required: true}),
          f('tq_readability', 'Plain-Language Reading Level Cleared (≤Grade 6–8 Equivalent)', 'checkbox', {span: 4}),
          tbl('tq_reconcile_table', 'Forward vs Back-Translation Discrepancy & Reconciliation Log', [
            'Section / Clause',
            'Medical Term / Risk Phrase',
            'Back-Translation Variance',
            'Final Reconciled Wording',
            'Approved By & Date',
          ], {required: true}),
        ],
      },
      dualSignOffSection('Lead Medical Translator', 'Independent Linguist / Language Access Lead'),
    ],
  }),
];
