import {STANDARD_HOSPITAL_WARDS} from '../shared/ocr-ward-types.ts';
import type {TemplateField, TemplateSection} from '../shared/types.ts';
import type {SeedTemplate} from './catalog-data.ts';

const WARD_OPTIONS = [...STANDARD_HOSPITAL_WARDS];

const SHIFT_OPTIONS = [
  'Day Shift (07:00–15:00)',
  'Evening Shift (15:00–23:00)',
  'Night Shift (23:00–07:00)',
  '12-Hour Day (07:00–19:00)',
  '12-Hour Night (19:00–07:00)',
];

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

/**
 * 5 Flagship Hospital-Wide Ward & Complete Master Chart Templates:
 *  1. NURS-ROUND-WARD-01  — Ward Nursing Round Sheet (Hourly / 4Ps Multi-Bed)
 *  2. NURS-HUDDLE-WARD-01 — Charge Nurse Shift Huddle & Ward Census Handover Sheet
 *  3. NURS-TASK-SHIFT-01  — Nursing Shift Task Delegation & Completion Board
 *  4. NOTES-ROUND-MDR-01  — Multidisciplinary Ward Round Summary Sheet
 *  5. IM-CHART-MASTER-01  — Complete Master Patient Chart & Comprehensive Clinical Record
 */
export const WARD_AND_MASTER_TEMPLATES: SeedTemplate[] = [
  // ── 1. Ward Nursing Round Sheet (Multi-Bed 4Ps Hourly Rounding) ──────────
  {
    code: 'NURS-ROUND-WARD-01',
    title: 'Ward Nursing Round Sheet (Hourly / 4Ps Multi-Bed)',
    departmentCode: 'NURS',
    documentType: 'CHART',
    category: 'Nursing Care',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'LANDSCAPE',
    description:
      'Ward-level multi-bed hourly and 4Ps nursing rounding sheet with 12-ward picker, shift selection, staffing counts, bedside safety sweep, 5-column bed-by-bed rounding matrix, escalation log, and dual sign-off.',
    retentionYears: 7,
    requiresCosign: false,
    schemaJson: {
      hospitalBanner: 'Department of Nursing · Ward-Level Hourly & 4Ps Rounding Sheet',
      footerNote:
        'Complete every 1 hour (07:00–22:00) and every 2 hours (22:00–07:00). Escalate any NEWS2 ≥5, unrelieved pain, or fall/line event immediately.',
      sections: [
        {
          id: 'round-ward-meta',
          title: 'Ward Selection, Shift & Rounding Team Identification',
          columns: 4,
          fields: [
            f('round_ward', 'Hospital Ward / Clinical Unit', 'select', {
              options: WARD_OPTIONS,
              span: 2,
              required: true,
            }),
            f('round_shift', 'Duty Shift', 'select', {
              options: SHIFT_OPTIONS,
              required: true,
            }),
            f('round_date', 'Rounding Date', 'date', {required: true}),
            f('round_start_time', 'Round Start Time', 'time', {required: true}),
            f('round_end_time', 'Round Completion Time', 'time'),
            f('rounding_rn_name', 'Rounding Nurse / CNA Name', 'text', {required: true}),
            f('charge_rn_name', 'Charge Nurse on Duty', 'text', {required: true}),
            f('total_beds_assigned', 'Assigned Beds Count', 'number', {required: true}),
            f('high_fall_risk_cnt', 'High Fall-Risk Patients (#)', 'number'),
            f('isolation_beds_cnt', 'Isolation Beds (#)', 'number'),
            f('watch_critical_cnt', 'Watch / Critical Acuity (#)', 'number'),
          ],
        },
        {
          id: 'round-ward-sweep',
          title: 'Unit-Wide Bedside Safety & Environment Sweep (4Ps Standards)',
          columns: 4,
          fields: [
            f('chk_call_bells', 'Call bells, water & personal items within reach', 'checkbox', {span: 2}),
            f('chk_bed_low', 'Beds in lowest position, brakes locked, rails set', 'checkbox', {span: 2}),
            f('chk_oxygen_suction', 'Bedside O₂, suction & monitor alarms tested', 'checkbox', {span: 2}),
            f('chk_hand_hygiene', 'Alcohol rub & PPE stocked at isolation doors', 'checkbox', {span: 2}),
            f('chk_crash_cart', 'Crash cart seal, defibrillator & glucometer QC checked', 'checkbox', {span: 2}),
            f('chk_lighting_path', 'Floors clear, dry & night lighting safe for ambulation', 'checkbox', {span: 2}),
          ],
        },
        {
          id: 'round-4ps-matrix',
          title: 'Multi-Bed 4Ps Nursing Rounding Matrix (Pain · Position · Potty · Possessions)',
          columns: 4,
          fields: [
            tbl(
              'round_beds_table',
              'Bed-by-Bed Rounding Log (One Row per Bed / Patient)',
              [
                'Bed / Patient & Acuity',
                'Time & NEWS2 / Pain (0–10)',
                '4Ps Check (Pain/Pos/Potty/Poss)',
                'Lines, Drains, Skin & Safety',
                'Action Needed / Initials',
              ],
              {required: true},
            ),
            tbl(
              'round_escalations_table',
              'Urgent Bedside Escalations, Provider Notifications & Follow-Up Log',
              [
                'Time & Bed / MRN',
                'Trigger / Abnormal Finding',
                'Clinician / Rapid Response Called',
                'Order / Intervention Given',
                'Re-Check Time & Status',
              ],
            ),
            f('round_summary_notes', 'Shift Rounding Summary, Unmet Needs & Equipment Faults', 'textarea', {rows: 2, span: 4}),
          ],
        },
        {
          id: 'round-ward-signoff',
          title: 'Rounding Authentication & Charge Nurse Review',
          columns: 4,
          fields: [
            f('round_rn_printed', 'Rounding Nurse Printed Name & License', 'text', {span: 2, required: true}),
            f('round_charge_printed', 'Charge Nurse Printed Name & License', 'text', {span: 2, required: true}),
            f('round_rn_sig', 'Rounding Nurse Signature', 'signature', {span: 2, required: true}),
            f('round_charge_sig', 'Charge Nurse Verification Signature', 'signature', {span: 2, required: true}),
          ],
        },
      ],
    },
  },

  // ── 2. Charge Nurse Shift Huddle & Ward Census Handover Sheet ────────────
  {
    code: 'NURS-HUDDLE-WARD-01',
    title: 'Charge Nurse Shift Huddle & Ward Census Handover Sheet',
    departmentCode: 'NURS',
    documentType: 'FORM',
    category: 'Nursing Care',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Comprehensive ward-level Charge Nurse shift change huddle capturing ward selection, census counts, staffing ratios, controlled drugs/cold-chain checks, high-acuity watch list, admissions/discharges/transfers, and dual Charge RN sign-off.',
    retentionYears: 7,
    requiresCosign: true,
    schemaJson: {
      hospitalBanner: 'Department of Nursing · Charge Nurse Shift Huddle & Ward Census Handover',
      footerNote:
        'Mandatory safety huddle at every shift change. Retain signed ward census handover per hospital governance policy.',
      sections: [
        {
          id: 'huddle-meta',
          title: 'Ward Selection, Shift & Charge Nurse Contacts',
          columns: 4,
          fields: [
            f('huddle_ward', 'Hospital Ward / Clinical Unit', 'select', {
              options: WARD_OPTIONS,
              span: 2,
              required: true,
            }),
            f('huddle_shift', 'Handover Shift', 'select', {
              options: SHIFT_OPTIONS,
              required: true,
            }),
            f('huddle_date', 'Handover Date', 'date', {required: true}),
            f('huddle_time', 'Huddle Time', 'time', {required: true}),
            f('nurse_patient_ratio', 'Staffing Ratio (RN : Patient)', 'text', {placeholder: 'e.g. 1:4'}),
            f('outgoing_charge_name', 'Outgoing Charge RN & Ext.', 'text', {required: true}),
            f('incoming_charge_name', 'Incoming Charge RN & Ext.', 'text', {required: true}),
          ],
        },
        {
          id: 'huddle-census',
          title: 'Live Ward Bed Census, Flow & Staffing Summary',
          columns: 4,
          fields: [
            f('census_total_beds', 'Total Licensed Beds', 'number', {required: true}),
            f('census_occupied', 'Occupied Beds', 'number', {required: true}),
            f('census_available', 'Clean / Available Beds', 'number', {required: true}),
            f('census_isolation', 'Isolation Beds Active', 'number', {required: true}),
            f('census_cleaning_maint', 'Cleaning / Maintenance Beds', 'number'),
            f('census_pending_admits', 'Pending Admissions (ED/OR)', 'number'),
            f('census_pending_disch', 'Expected Discharges Today', 'number'),
            f('census_staff_on_duty', 'Total Staff (RN / CNA / Float)', 'text', {placeholder: 'e.g. 5 RN / 3 CNA / 1 Float'}),
          ],
        },
        {
          id: 'huddle-safety',
          title: 'Controlled Drugs, Cold-Chain, Emergency Equipment & Staffing Safety',
          columns: 4,
          fields: [
            f('chk_narcotics_count', 'Controlled substances count reconciled by 2 RNs', 'checkbox', {span: 2}),
            f('chk_crash_cart_seal', 'Crash cart lock seal, meds expiry & defib tested', 'checkbox', {span: 2}),
            f('chk_fridge_temp', 'Medication fridge 2–8°C temperature logged & in range', 'checkbox', {span: 2}),
            f('chk_ppe_oxygen', 'PPE, O₂ cylinders, suction & IV pumps adequate', 'checkbox', {span: 2}),
            f('huddle_safety_events', 'Incidents, Falls, Medication Errors, Restraints or Code Events (Last 12h)', 'textarea', {rows: 2, span: 4}),
          ],
        },
        {
          id: 'huddle-patients-flow',
          title: 'High-Acuity Watch List & Admissions / Discharges / Transfers Queue',
          columns: 4,
          fields: [
            tbl(
              'huddle_watchlist_table',
              'High-Acuity, Deteriorating, DNR, Suicide-Precaution & Watch-List Patients',
              [
                'Bed / Patient / MRN',
                'Acuity / Code / Isolation',
                'Key Clinical Risk / Alert',
                'Active Escort / Monitoring',
                'Escalation Trigger & MD',
              ],
              {required: true},
            ),
            tbl(
              'huddle_flow_table',
              'Pending Admissions, Discharges, Transfers, Procedures & Equipment Issues',
              [
                'Bed / Patient / Item',
                'Event (Admit/Disch/Xfer/Equip)',
                'Target Time / Dest Unit',
                'Barriers / Transport / Lab',
                'Assigned Owner & Status',
              ],
            ),
          ],
        },
        {
          id: 'huddle-signoff',
          title: 'Charge Nurse Dual Handover & Supervisor Sign-Off',
          columns: 4,
          fields: [
            f('huddle_outgoing_sig', 'Outgoing Charge RN Signature', 'signature', {span: 2, required: true}),
            f('huddle_incoming_sig', 'Incoming Charge RN Signature', 'signature', {span: 2, required: true}),
            f('huddle_sup_name', 'Nursing Supervisor Name / Review Note', 'text', {span: 2}),
            f('huddle_sup_sig', 'Nursing Supervisor / Matron Signature', 'signature', {span: 2}),
          ],
        },
      ],
    },
  },

  // ── 3. Nursing Shift Task Delegation & Completion Board ──────────────────
  {
    code: 'NURS-TASK-SHIFT-01',
    title: 'Nursing Shift Task Delegation & Completion Board',
    departmentCode: 'NURS',
    documentType: 'FORM',
    category: 'Nursing Care',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Ward-based nursing shift task sheet for assigning, prioritizing, and signing off bedside nursing tasks, medications, labs, dressings, vitals, turns, discharges, and carry-over items across RNs and care assistants.',
    retentionYears: 5,
    requiresCosign: false,
    schemaJson: {
      hospitalBanner: 'Department of Nursing · Shift Task Delegation & Completion Board',
      footerNote:
        'Assign every time-critical task with a clear owner and due time. Unfinished tasks MUST be carried over to the incoming shift table.',
      sections: [
        {
          id: 'task-meta',
          title: 'Ward, Shift & Staffing Assignment Header',
          columns: 4,
          fields: [
            f('task_ward', 'Hospital Ward / Clinical Unit', 'select', {
              options: WARD_OPTIONS,
              span: 2,
              required: true,
            }),
            f('task_shift', 'Duty Shift', 'select', {
              options: SHIFT_OPTIONS,
              required: true,
            }),
            f('task_date', 'Shift Date', 'date', {required: true}),
            f('task_charge_rn', 'Assigning Charge Nurse', 'text', {span: 2, required: true}),
            f('task_team_roster', 'Assigned Team (RN / CNA / Student)', 'text', {span: 2, required: true, placeholder: 'e.g. A. Bello (RN), M. Ngu (CNA)'}),
            f('task_shift_priorities', 'Top Ward Priorities & Time-Critical Deadlines This Shift', 'textarea', {rows: 2, span: 4}),
          ],
        },
        {
          id: 'task-delegation-log',
          title: 'Assigned Bedside & Unit Tasks Matrix',
          columns: 4,
          fields: [
            tbl(
              'shift_tasks_table',
              'Primary Shift Task Delegation & Completion Ledger',
              [
                'Bed / Patient ID',
                'Task / Procedure / Medication',
                'Priority & Due Time',
                'Assigned Staff (RN / CNA)',
                'Status (Done/Pending) & Initials',
              ],
              {required: true},
            ),
            tbl(
              'shift_carryover_table',
              'Overdue, Deferred & Carry-Over Tasks for Next Shift',
              [
                'Bed / Patient ID',
                'Uncompleted Task / Order',
                'Reason Deferred / Barrier',
                'New Target Time / Priority',
                'Accepted By (Incoming Initials)',
              ],
            ),
            f('task_missed_care_note', 'Staffing Constraints, Missed Care Escalations or Supply Shortages', 'textarea', {rows: 2, span: 4}),
          ],
        },
        {
          id: 'task-signoff',
          title: 'Outgoing & Incoming Shift Verification',
          columns: 4,
          fields: [
            f('task_out_name', 'Outgoing Shift Lead Printed Name', 'text', {span: 2, required: true}),
            f('task_in_name', 'Incoming Shift Lead Printed Name', 'text', {span: 2, required: true}),
            f('task_out_sig', 'Outgoing Shift Lead Signature', 'signature', {span: 2, required: true}),
            f('task_in_sig', 'Incoming Shift Lead Signature', 'signature', {span: 2, required: true}),
          ],
        },
      ],
    },
  },

  // ── 4. Multidisciplinary Ward Round Summary Sheet ────────────────────────
  {
    code: 'NOTES-ROUND-MDR-01',
    title: 'Multidisciplinary Ward Round Summary Sheet',
    departmentCode: 'NOTES',
    documentType: 'NOTE',
    category: 'Progress Notes',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'LANDSCAPE',
    description:
      'Panoramic multi-patient multidisciplinary ward round sheet with ward picker, team roster, bed-by-bed diagnosis/plan/pending results/discharge barrier matrix, follow-up action items, and attending + charge nurse sign-off.',
    retentionYears: 10,
    requiresCosign: true,
    schemaJson: {
      hospitalBanner: 'Clinical Services · Multidisciplinary Ward Round Summary Sheet',
      footerNote:
        'Record daily bed-by-bed goals, antibiotic review, VTE prophylaxis, pending investigations, and expected discharge date (EDD).',
      sections: [
        {
          id: 'mdr-meta',
          title: 'Ward Selection, Round Timing & Multidisciplinary Team',
          columns: 4,
          fields: [
            f('mdr_ward', 'Hospital Ward / Clinical Unit', 'select', {
              options: WARD_OPTIONS,
              span: 2,
              required: true,
            }),
            f('mdr_date', 'Ward Round Date', 'date', {required: true}),
            f('mdr_shift', 'Rounding Session', 'select', {
              options: ['Morning Round', 'Afternoon Review', 'Evening Board Round', 'Weekend / On-Call Round'],
              required: true,
            }),
            f('mdr_start_time', 'Start Time', 'time', {required: true}),
            f('mdr_end_time', 'End Time', 'time'),
            f('mdr_attending', 'Lead Attending Physician', 'text', {required: true}),
            f('mdr_charge_rn', 'Charge / Bedside Nurse', 'text', {required: true}),
            f('mdr_team_members', 'Other Team Present (Residents, Pharmacy, PT/OT, Dietitian, Social Work)', 'text', {span: 4}),
          ],
        },
        {
          id: 'mdr-matrix',
          title: 'Bed-by-Bed Multidisciplinary Round Summary & Action Tracker',
          columns: 4,
          fields: [
            tbl(
              'mdr_patients_table',
              'Ward Round Bed-by-Bed Clinical Plan Matrix',
              [
                'Bed / Patient & Code Status',
                'Working Dx & Acuity / NEWS2',
                'Today’s Plan (Meds/Abx/VTE/Diet)',
                'Pending Labs / Imaging / Consults',
                'EDD, Discharge Barrier & Owner',
              ],
              {required: true},
            ),
            tbl(
              'mdr_actions_table',
              'Post-Round Urgent Orders, Consults & Family Meeting Action Items',
              [
                'Bed / Patient ID',
                'Action Item / Order / Consult',
                'Priority (STAT/Today/Routine)',
                'Responsible Clinician',
                'Target Time & Completion Check',
              ],
            ),
            f('mdr_safety_themes', 'Antibiotic Stewardship, Line Removal, Code-Status & Escalation Highlights', 'textarea', {rows: 2, span: 4}),
          ],
        },
        {
          id: 'mdr-signoff',
          title: 'Rounding Lead & Nursing Authentication',
          columns: 4,
          fields: [
            f('mdr_md_printed', 'Attending Physician Name & License', 'text', {span: 2, required: true}),
            f('mdr_rn_printed', 'Charge RN Name & License', 'text', {span: 2, required: true}),
            f('mdr_md_sig', 'Attending Physician Signature', 'signature', {span: 2, required: true}),
            f('mdr_rn_sig', 'Charge Nurse Signature', 'signature', {span: 2, required: true}),
          ],
        },
      ],
    },
  },

  // ── 5. Complete Master Patient Chart & Comprehensive Clinical Record ─────
  {
    code: 'IM-CHART-MASTER-01',
    title: 'Complete Master Patient Chart & Comprehensive Clinical Record',
    departmentCode: 'IM',
    documentType: 'CHART',
    category: 'Internal Medicine',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'All-in-one comprehensive master patient chart uniting demographics, ward/bed picker, contacts, insurance, code status, allergies, safety alerts, problem list, PMH/PSH, family & social history, vitals, risk scores, head-to-toe exam, medications, labs/imaging, procedures/LDA/implants, immunizations, orders/tasks, course timeline, discharge plan, and dual authentication.',
    retentionYears: 20,
    requiresCosign: true,
    schemaJson: {
      hospitalBanner: 'Medical Records · Complete Master Patient Chart & Comprehensive Clinical Record',
      footerNote:
        'Master single-document patient record combining clinical, nursing, medication, diagnostic, safety, and transition-of-care data. SHA-256 tamper sealed upon sign-off.',
      sections: [
        {
          id: 'master-demographics',
          title: '1. Patient Identification, Ward Assignment, Contacts & Coverage',
          columns: 4,
          fields: [
            f('patient_name', 'Patient Full Legal Name', 'text', {span: 2, required: true}),
            f('patient_mrn', 'Medical Record Number (MRN)', 'text', {required: true}),
            f('encounter_no', 'Encounter / Visit ID', 'text', {required: true}),
            f('patient_dob', 'Date of Birth', 'date', {required: true}),
            f('patient_age', 'Age', 'text'),
            f('patient_sex', 'Biological Sex', 'select', {options: ['Female', 'Male', 'Intersex', 'Unknown'], required: true}),
            f('blood_group_rh', 'Blood Group & Rh', 'select', {options: ['A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−', 'Unknown / Pending']}),
            f('national_id', 'National ID / Passport No.', 'text'),
            f('patient_phone', 'Primary Phone Number', 'text'),
            f('patient_address', 'Residential Address', 'text', {span: 2}),
            f('assigned_ward', 'Assigned Hospital Ward / Unit', 'select', {options: WARD_OPTIONS, span: 2, required: true}),
            f('bed_room_no', 'Room / Bed / Bay No.', 'text', {required: true}),
            f('admission_date', 'Admission / Chart Opening Date', 'date', {required: true}),
            f('attending_physician', 'Attending / Responsible Physician', 'text', {span: 2, required: true}),
            f('primary_nurse', 'Primary Nurse / Care Coordinator', 'text', {span: 2}),
            f('emergency_contact_name', 'Emergency Contact / Next of Kin', 'text', {span: 2}),
            f('emergency_contact_phone', 'Next of Kin Relation & Phone', 'text', {span: 2}),
            f('insurance_payer', 'Insurance / Payer & Policy No.', 'text', {span: 2}),
            f('preferred_language', 'Preferred Language / Interpreter', 'text', {span: 2}),
            f('code_status', 'Code Status / Resuscitation Order', 'select', {options: ['Full Code', 'DNR', 'DNR / DNI', 'Comfort Measures Only', 'Pending Review'], required: true}),
            f('advance_directive', 'Advance Directive / Proxy On File', 'select', {options: ['No', 'Yes — Copy Attached', 'Patient Declined', 'Pending Discussion']}),
            f('isolation_precautions', 'Isolation Precautions', 'select', {options: ['Standard Only', 'Contact', 'Droplet', 'Airborne', 'Protective / Neutropenic', 'Multiple — Specify']}),
            f('marital_occupation', 'Marital Status & Occupation', 'text'),
          ],
        },
        {
          id: 'master-safety-allergies',
          title: '2. Allergies, Adverse Reactions & Critical Safety Alerts',
          columns: 4,
          fields: [
            f('allergies', 'Allergy Banner Summary (CRITICAL)', 'text', {span: 2, required: true, placeholder: 'NKDA or specify allergen + severity'}),
            f('alert_fall_risk', 'Fall Risk Flag', 'select', {options: ['Low', 'Moderate', 'High — Precautions Active']}),
            f('alert_suicide_risk', 'Self-Harm / Behavioral Safety Flag', 'select', {options: ['None', 'Watch / Screen Positive', '1:1 Constant Observation']}),
            f('alert_pressure_risk', 'Pressure Injury / Skin Alert', 'select', {options: ['Intact — Low Risk', 'Moderate / High Risk', 'Active Wound / Stage ≥1']}),
            f('alert_pregnancy_lact', 'Pregnancy / Lactation Status', 'select', {options: ['N/A', 'Negative', 'Pregnant', 'Postpartum / Lactating', 'Pending']}),
            f('alert_infect_mdro', 'MDRO / Notifiable Pathogen Flag', 'select', {options: ['None Known', 'MRSA / VRE / ESBL / CRE', 'TB / Viral Hemorrhagic / COVID', 'Pending']}),
            f('alert_implant_mri', 'Implant / Pacemaker / MRI Caution', 'select', {options: ['None', 'MRI-Conditional Device', 'MRI-Unsafe / Caution', 'Unknown']}),
            tbl(
              'master_allergies_table',
              'Structured Allergy & Adverse Drug Reaction Table',
              [
                'Allergen (Drug / Food / Latex)',
                'Reaction & Severity',
                'Type (Allergy / Intolerance)',
                'Verified Date',
                'Source / Status',
              ],
            ),
          ],
        },
        {
          id: 'master-history-problems',
          title: '3. Chief Complaint, Active Problems, PMH/PSH, Family & Social History',
          columns: 4,
          fields: [
            f('chief_complaint', 'Chief Complaint & Reason for Visit / Admission', 'textarea', {rows: 2, span: 4, required: true}),
            f('history_present_illness', 'History of Present Illness (Onset, Course, Associated Symptoms, Prior Care)', 'textarea', {rows: 3, span: 4, required: true}),
            tbl(
              'master_problems_table',
              'Active Problem List & ICD-10 Diagnoses',
              [
                'Problem / Diagnosis',
                'ICD-10 Code',
                'Onset / Acuity',
                'Primary / Secondary',
                'Status & Treating Clinician',
              ],
              {required: true},
            ),
            f('past_medical_hx', 'Past Medical History (Chronic Illnesses, Prior Admissions, Transfusions)', 'textarea', {rows: 2, span: 4}),
            f('past_surgical_hx', 'Past Surgical / Procedural History & Anesthesia Complications', 'textarea', {rows: 2, span: 4}),
            f('family_hx', 'Family History (CV, DM, Cancer, Inherited / Infectious Conditions)', 'textarea', {rows: 2, span: 4}),
            f('social_tobacco', 'Tobacco / Vaping Use', 'select', {options: ['Never', 'Former', 'Current', 'Unknown']}),
            f('social_alcohol', 'Alcohol Use', 'select', {options: ['None', 'Occasional / Moderate', 'Heavy / AUD History', 'Unknown']}),
            f('social_substances', 'Illicit / Recreational Substances', 'text'),
            f('social_living', 'Living Situation / Caregiver Support', 'text'),
          ],
        },
        {
          id: 'master-vitals-scores',
          title: '4. Vital Signs, Anthropometrics & Clinical Risk Scores',
          columns: 4,
          fields: [
            f('vitals', 'Current Vital Signs Panel', 'vitals_grid', {span: 4}),
            f('weight_kg', 'Weight', 'number', {unit: 'kg'}),
            f('height_cm', 'Height / Length', 'number', {unit: 'cm'}),
            f('bmi_value', 'BMI (kg/m²)', 'number', {unit: 'kg/m²'}),
            f('bsa_m2', 'Body Surface Area (BSA)', 'number', {unit: 'm²'}),
            f('gcs_score', 'GCS Total (3–15)', 'number'),
            f('pain_score', 'Pain Score (0–10)', 'number'),
            f('news2_score', 'NEWS2 / MEWS Score', 'number'),
            f('morse_score', 'Morse Fall Score (0–125)', 'number'),
            f('braden_score', 'Braden Skin Score (6–23)', 'number'),
            f('must_nutrition_score', 'Malnutrition / MUST Score', 'select', {options: ['0 — Low Risk', '1 — Medium Risk', '≥2 — High Risk', 'Not Screened']}),
            f('functional_status', 'Baseline Mobility / ADLs', 'select', {options: ['Independent', 'Assists / Walker / Cane', 'Wheelchair', 'Bedbound / Total Care'], span: 2}),
          ],
        },
        {
          id: 'master-ros-exam',
          title: '5. Review of Systems & Comprehensive Head-to-Toe Physical Exam',
          columns: 4,
          fields: [
            f('ros_summary', 'Review of Systems (Constitutional, Eyes/ENT, CV, Resp, GI, GU, MSK, Neuro, Psych, Skin)', 'textarea', {rows: 3, span: 4}),
            f('exam_general', 'General Appearance & Distress', 'text', {span: 2}),
            f('exam_heent', 'HEENT / Oral / Neck / JVP / Lymph', 'text', {span: 2}),
            f('exam_cv', 'Cardiovascular (Rate, Rhythm, Murmurs, Pulses, Edema)', 'text', {span: 2}),
            f('exam_resp', 'Respiratory (Effort, Breath Sounds, Work of Breathing)', 'text', {span: 2}),
            f('exam_gi', 'Abdomen / GI (Inspection, Bowel Sounds, Tenderness, Masses)', 'text', {span: 2}),
            f('exam_gu', 'Genitourinary / Renal / Catheter / Urine', 'text', {span: 2}),
            f('exam_neuro', 'Neurologic (Orientation, CN, Motor, Sensory, Speech, Gait)', 'text', {span: 2}),
            f('exam_msk_skin', 'Musculoskeletal, Skin Integrity, Wounds & Pressure Areas', 'text', {span: 2}),
            f('exam_psych', 'Mental Status / Mood / Affect / Insight / Judgment', 'textarea', {rows: 2, span: 4}),
          ],
        },
        {
          id: 'master-medications',
          title: '6. Active Medications, Infusions & Reconciliation',
          columns: 4,
          fields: [
            f('med_rec_status', 'Medication Reconciliation Status', 'select', {options: ['Complete — Verified', 'Partial — Follow-Up Needed', 'Unable to Verify (See Notes)'], span: 2, required: true}),
            f('med_high_alert_flag', 'High-Alert Meds Active (Anticoagulant / Insulin / Opioid / Chemo)', 'text', {span: 2, placeholder: 'None or list drug + monitoring'}),
            f('master_medications', 'Active Home, Inpatient & PRN Medications', 'medication_table', {span: 4}),
            f('abx_stewardship_note', 'Antimicrobial Stewardship (Drug, Indication, Day #, Stop/Review Date)', 'textarea', {rows: 2, span: 4}),
          ],
        },
        {
          id: 'master-diagnostics',
          title: '7. Laboratory, Imaging, Pathology & Diagnostic Results',
          columns: 4,
          fields: [
            f('master_labs', 'Key Laboratory Results Panel', 'lab_grid', {span: 4}),
            tbl(
              'master_imaging_table',
              'Imaging, ECG, Pathology, Microbiology & Pending Diagnostics',
              [
                'Date / Time',
                'Modality / Study / Culture',
                'Key Findings / Impression',
                'Critical / Abnormal Flag',
                'Action / Reviewer Initials',
              ],
            ),
          ],
        },
        {
          id: 'master-lda-procedures',
          title: '8. Procedures, Lines, Drains, Airways (LDA) & Implantable Devices',
          columns: 4,
          fields: [
            f('consent_procedures_verified', 'Invasive Procedure Consent & Time-Out Verified', 'select', {options: ['Yes — Verified & Signed', 'Emergency Waiver / Implied Consent', 'No Active Invasive Procedures'], span: 2}),
            f('implant_device_registry_id', 'Implantable Device / Prosthesis UDI / Registry Lot', 'text', {placeholder: 'None or UDI / pacemaker / stent serial'}),
            f('lda_next_review_date', 'Daily Line/Catheter Necessity Review Date', 'date'),
            tbl(
              'master_lda_table',
              'Active Invasive Lines, Drains, Airways, Implants & Procedures',
              [
                'Type (IV/CVC/Foley/ETT/Implant)',
                'Site / Size / Serial / Lot #',
                'Inserted Date / By Whom',
                'Dressing / Patency / Infection Check',
                'Removal Target / Status',
              ],
            ),
          ],
        },
        {
          id: 'master-orders-imm',
          title: '9. Immunizations, Active Orders, Consults & Care-Plan Tasks',
          columns: 4,
          fields: [
            f('immunizations_summary', 'Immunization History (Tetanus, HepB, Influenza, COVID, Pneumococcal, Childhood)', 'textarea', {rows: 2, span: 4}),
            tbl(
              'master_orders_table',
              'Active Care Plan, Orders, Specialty Consults & Open Tasks',
              [
                'Category (Order/Consult/Task)',
                'Description & Clinical Goal',
                'Priority / Due Date',
                'Assigned Owner / Service',
                'Status / Verified Initials',
              ],
            ),
          ],
        },
        {
          id: 'master-course-discharge',
          title: '10. Clinical Course Timeline, Family Communication & Discharge Plan',
          columns: 4,
          fields: [
            tbl(
              'master_course_table',
              'Key Hospital Course Events, Progress Notes & Escalations Timeline',
              [
                'Date / Time',
                'Service / Author',
                'Clinical Event / Progress Summary',
                'Intervention / Order Change',
                'Outcome / Next Review',
              ],
            ),
            f('goals_family_comm', 'Goals of Care, Patient/Family Updates & Teach-Back Summary', 'textarea', {rows: 2, span: 4}),
            f('expected_discharge_date', 'Expected Discharge Date (EDD)', 'date'),
            f('discharge_destination', 'Planned Disposition', 'select', {options: ['Home — Independent', 'Home Health / Outpatient', 'Rehab / Skilled Nursing', 'Transfer to Another Facility', 'Pending Assessment']}),
            f('discharge_barriers', 'Active Discharge Barriers / Social Needs', 'text', {span: 2}),
            f('followup_plan', 'Follow-Up Appointments, Pending Results to Track & Red-Flag Return Precautions', 'textarea', {rows: 2, span: 4}),
          ],
        },
        {
          id: 'master-signoff',
          title: '11. Master Chart Authentication & Dual Sign-Off',
          columns: 4,
          fields: [
            f('master_rn_name', 'Primary Nurse Printed Name & License', 'text', {span: 2, required: true}),
            f('master_md_name', 'Attending Physician Printed Name & License', 'text', {span: 2, required: true}),
            f('master_rn_date', 'Nurse Review Date', 'date', {required: true}),
            f('master_md_date', 'Physician Review Date', 'date', {required: true}),
            f('master_chart_status', 'Chart Record Status', 'select', {options: ['Active — Inpatient Working Chart', 'Updated — Shift Review', 'Finalized — Discharge Complete', 'Transferred / Archived'], span: 2, required: true}),
            f('master_rn_sig', 'Primary Nurse Signature', 'signature', {span: 2, required: true}),
            f('master_md_sig', 'Attending Physician Signature', 'signature', {span: 2, required: true}),
          ],
        },
      ],
    },
  },
];

const WARD_UPGRADE_CODES = new Set([
  // 11 Nursing Shift Handover forms
  'NURS-FOR-104',
  'NURS-FOR-109',
  'NURS-FOR-114',
  'NURS-FOR-119',
  'NURS-FOR-124',
  'NURS-FOR-129',
  'NURS-FOR-134',
  'NURS-FOR-139',
  'NURS-FOR-144',
  'NURS-FOR-149',
  'NURS-FOR-154',
  // 5 Daily Ward Round notes
  'NOTES-NOT-111',
  'NOTES-NOT-112',
  'NOTES-NOT-113',
  'NOTES-NOT-114',
  'NOTES-NOT-115',
  // 5 Transfer Handoff notes
  'NOTES-NOT-136',
  'NOTES-NOT-137',
  'NOTES-NOT-138',
  'NOTES-NOT-139',
  'NOTES-NOT-140',
]);

/**
 * Adds a structured 12-ward picker, shift selector, bed/bay field, outgoing/incoming
 * handover owners, and 5-column shift tasks/rounding actions table to all 21 existing
 * nursing shift handover, daily ward-round, and transfer-handoff forms.
 */
export function applyWardShiftUpgrades(templates: SeedTemplate[]): SeedTemplate[] {
  return templates.map((tpl) => {
    if (!WARD_UPGRADE_CODES.has(tpl.code)) return tpl;
    const sections = tpl.schemaJson.sections;
    if (sections.some((s) => s.id === 'ward-shift-routing')) return tpl;

    const existingKeys = new Set(sections.flatMap((s) => s.fields.map((fl) => fl.key)));
    const newSection: TemplateSection = {
      id: 'ward-shift-routing',
      title: 'Ward Selection, Shift Assignment & Handover Tasks Tracker',
      columns: 4,
      fields: [
        f('assigned_ward', 'Hospital Ward / Clinical Unit', 'select', {
          options: WARD_OPTIONS,
          span: 2,
          required: true,
        }),
        f('duty_shift', 'Duty Shift', 'select', {
          options: SHIFT_OPTIONS,
          required: true,
        }),
        f('bed_bay_no', 'Bed / Bay / Room No.', 'text'),
        f('handover_from_staff', 'Outgoing / Handing-Off Staff Name & Role', 'text', {span: 2}),
        f('handover_to_staff', 'Incoming / Receiving Staff Name & Role', 'text', {span: 2}),
        tbl(
          'handover_tasks_table',
          'Pending Shift Tasks, Orders & Rounding Action Items',
          [
            'Task / Intervention / Order',
            'Priority (STAT/High/Routine)',
            'Due Time / Target',
            'Assigned Owner (RN / MD)',
            'Status & Verification Initials',
          ],
        ),
      ].filter((fl) => !existingKeys.has(fl.key)),
    };

    // Place right after patient-ident if present, otherwise at start
    const bannerIdx = sections.findIndex((s) => s.id === 'patient-ident');
    const nextSections = [...sections];
    nextSections.splice(bannerIdx >= 0 ? bannerIdx + 1 : 0, 0, newSection);

    return {
      ...tpl,
      schemaJson: {
        ...tpl.schemaJson,
        sections: nextSections,
      },
    };
  });
}
