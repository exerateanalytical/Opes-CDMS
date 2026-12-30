import type {SeedTemplate} from './catalog-data.ts';
import type {TemplateField, TemplateSection} from '../shared/types.ts';

function patientHeader(): TemplateSection {
  return {
    id: 'patient-ident',
    title: 'Patient Identification & Safety Header',
    columns: 4,
    fields: [
      {key: 'patient_name', label: 'Patient Full Name', type: 'text', required: true, span: 2},
      {key: 'patient_mrn', label: 'MRN', type: 'text', required: true},
      {key: 'patient_dob', label: 'Date of Birth', type: 'date', required: true},
      {key: 'patient_sex', label: 'Sex', type: 'select', options: ['Female', 'Male', 'Intersex', 'Unknown']},
      {key: 'encounter_no', label: 'Encounter Number', type: 'text'},
      {key: 'ward_unit', label: 'Ward / Clinic Unit', type: 'text'},
      {key: 'allergies', label: 'Known Allergies', type: 'text', placeholder: 'NKDA if none'},
    ],
  };
}

function adminHeader(): TemplateSection {
  return {
    id: 'admin-ref',
    title: 'Reference & Control Details',
    columns: 4,
    fields: [
      {key: 'reference_no', label: 'Reference / Control #', type: 'text', required: true},
      {key: 'issue_date', label: 'Issue Date', type: 'date', required: true},
      {key: 'department_name', label: 'Department', type: 'text', required: true},
      {key: 'priority', label: 'Priority', type: 'select', options: ['Routine', 'Urgent', 'STAT']},
      {key: 'prepared_by', label: 'Prepared By', type: 'text', required: true, span: 2},
      {key: 'cost_center', label: 'Cost Center', type: 'text'},
      {key: 'status', label: 'Status', type: 'select', options: ['Draft', 'Pending Review', 'Approved', 'Closed']},
    ],
  };
}

function consentSignOff(includeWitness = true): TemplateSection {
  const fields: TemplateField[] = [
    {key: 'interpreter_used', label: 'Interpreter Used', type: 'select', options: ['No — Proficient', 'Yes — Qualified Interpreter', 'Declined']},
    {key: 'interpreter_name', label: 'Interpreter Name / Language', type: 'text'},
    {key: 'patient_signature', label: 'Patient / Legal Guardian Signature', type: 'signature', required: true, span: 2},
    {key: 'consent_date', label: 'Date', type: 'date', required: true},
    {key: 'consent_time', label: 'Time', type: 'text', placeholder: 'HH:MM'},
  ];
  if (includeWitness) {
    fields.push(
      {key: 'witness_name', label: 'Witness Full Name', type: 'text', required: true},
      {key: 'witness_signature', label: 'Witness Signature', type: 'signature', required: true},
    );
  }
  fields.push(
    {key: 'clinician_name', label: 'Attending Physician / Clinician', type: 'text', required: true},
    {key: 'clinician_license', label: 'License No.', type: 'text'},
    {key: 'clinician_signature', label: 'Signature', type: 'signature', required: true, span: 2},
  );
  return {
    id: 'consent-signoff',
    title: 'Interpreter, Consent & Witness Sign-Off',
    columns: 2,
    fields,
  };
}

function standardClinicalSignOff(roleLabel = 'Attending Physician'): TemplateSection {
  return {
    id: 'clinical-signoff',
    title: 'Sign-Off & Verification',
    columns: 2,
    fields: [
      {key: 'clinician_name', label: roleLabel, type: 'text', required: true},
      {key: 'clinician_license', label: 'License No.', type: 'text'},
      {key: 'signed_date', label: 'Date', type: 'date', required: true},
      {key: 'signed_time', label: 'Time', type: 'text', placeholder: 'HH:MM'},
      {key: 'clinician_signature', label: 'Signature', type: 'signature', required: true, span: 2},
    ],
  };
}

export const AUDIT_MISSING_FORMS: SeedTemplate[] = [
  // ── 1. Blood Transfusion Consent ──
  {
    code: 'LAB-CONS-BT-01',
    title: 'Blood Transfusion Informed Consent & Type Verification',
    departmentCode: 'LAB',
    documentType: 'CONSENT',
    category: 'Transfusion Medicine',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Standardized informed consent for packed RBC, plasma, platelet, or cryoprecipitate transfusion with risks, benefits, alternatives, and blood-group verification.',
    retentionYears: 15,
    requiresCosign: true,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'bt-details',
          title: 'Transfusion Product & Crossmatch Verification',
          columns: 3,
          fields: [
            {key: 'blood_group', label: 'Patient ABO / Rh Blood Group', type: 'text', required: true},
            {key: 'product_type', label: 'Blood Product', type: 'select', options: ['Packed RBCs', 'Fresh Frozen Plasma', 'Platelets', 'Cryoprecipitate', 'Whole Blood'], required: true},
            {key: 'units_ordered', label: 'Units Ordered', type: 'number', required: true},
            {key: 'clinical_indication', label: 'Clinical Indication', type: 'text', required: true, span: 3},
            {key: 'benefits', label: 'Expected Benefits', type: 'textarea', defaultValue: 'Restore oxygen-carrying capacity, clotting factors, or platelet count.', span: 3},
            {key: 'risks', label: 'Material Risks Explained', type: 'textarea', defaultValue: 'Fever, allergic reaction, volume overload, hemolytic reaction, and rare blood-borne infection.', span: 3},
            {key: 'alternatives', label: 'Alternatives Discussed', type: 'textarea', defaultValue: 'Iron therapy, erythropoiesis agents, autologous salvage, or watchful observation.', span: 3},
          ],
        },
        consentSignOff(true),
      ],
    },
  },
  // ── 2. Blood Transfusion Reaction Report ──
  {
    code: 'LAB-RPT-BTR-02',
    title: 'Blood Transfusion Reaction Investigation Report',
    departmentCode: 'LAB',
    documentType: 'REPORT',
    category: 'Hemovigilance',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Hemovigilance report documenting suspected acute or delayed blood transfusion reactions, vitals changes, clerical checks, and blood bank investigation.',
    retentionYears: 20,
    requiresCosign: true,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'btr-event',
          title: 'Reaction Details & Unit Traceability',
          columns: 3,
          fields: [
            {key: 'unit_number', label: 'Donor Unit / Lot Number', type: 'text', required: true},
            {key: 'volume_infused', label: 'Volume Infused (mL)', type: 'number', required: true},
            {key: 'reaction_type', label: 'Suspected Reaction Type', type: 'select', options: ['Febrile Non-Hemolytic', 'Allergic / Urticarial', 'Acute Hemolytic', 'TACO', 'TRALI', 'Septic', 'Delayed Hemolytic'], required: true},
            {key: 'vitals_pre', label: 'Pre-Transfusion Vitals', type: 'text', span: 3},
            {key: 'vitals_reaction', label: 'Vitals at Reaction Onset', type: 'text', span: 3},
            {key: 'symptoms', label: 'Clinical Signs & Symptoms', type: 'textarea', required: true, span: 3},
            {key: 'immediate_action', label: 'Immediate Management Taken', type: 'textarea', span: 3},
            {key: 'lab_findings', label: 'Blood Bank Workup / DAT / Repeat Crossmatch', type: 'textarea', span: 3},
          ],
        },
        standardClinicalSignOff('Pathologist / Blood Bank Officer'),
      ],
    },
  },
  // ── 3. Morgue / Mortuary Release Form ──
  {
    code: 'ADMIN-REL-MORG-01',
    title: 'Morgue Custody & Mortuary Release Authorization',
    departmentCode: 'ADMIN',
    documentType: 'FORM',
    category: 'Legal & Decedent Affairs',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Chain-of-custody authorization for receiving, identifying, refrigerating, and releasing deceased remains to next of kin or licensed funeral director.',
    retentionYears: 25,
    requiresCosign: true,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'morgue-details',
          title: 'Decedent Identification & Release Details',
          columns: 3,
          fields: [
            {key: 'date_of_death', label: 'Date of Death', type: 'date', required: true},
            {key: 'time_of_death', label: 'Time of Death', type: 'text', required: true},
            {key: 'death_cert_no', label: 'Death Certificate No.', type: 'text'},
            {key: 'recipient_name', label: 'Receiving Next of Kin / Funeral Director', type: 'text', required: true, span: 2},
            {key: 'recipient_id', label: 'Government ID / License No.', type: 'text', required: true},
            {key: 'relationship', label: 'Relationship to Deceased', type: 'text'},
            {key: 'release_date', label: 'Release Date', type: 'date', required: true},
            {key: 'bay_number', label: 'Cold Room / Compartment No.', type: 'text'},
            {key: 'belongings_note', label: 'Personal Effects Handed Over', type: 'textarea', span: 3},
          ],
        },
        consentSignOff(true),
      ],
    },
  },
  // ── 4. Organ & Tissue Donation Consent ──
  {
    code: 'SURG-CONS-ORG-01',
    title: 'Organ & Tissue Donation Consent & Authorization',
    departmentCode: 'SURG',
    documentType: 'CONSENT',
    category: 'Transplant & Legal',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Formal authorization for living or deceased organ/tissue donation specifying scope, medical evaluation risks, alternatives, and dual witness sign-off.',
    retentionYears: 30,
    requiresCosign: true,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'org-scope',
          title: 'Donation Scope & Informed Disclosure',
          columns: 2,
          fields: [
            {key: 'donation_type', label: 'Donation Category', type: 'select', options: ['Deceased Donor', 'Living Related Donor', 'Living Unrelated Donor'], required: true},
            {key: 'organs_authorized', label: 'Organs / Tissues Authorized', type: 'text', required: true},
            {key: 'risks', label: 'Risks & Considerations Explained', type: 'textarea', span: 2},
            {key: 'alternatives', label: 'Right to Decline / Alternatives', type: 'textarea', span: 2},
            {key: 'restrictions', label: 'Specific Limitations or Conditions', type: 'textarea', span: 2},
          ],
        },
        consentSignOff(true),
      ],
    },
  },
  // ── 5. HIPAA / Privacy Authorization ──
  {
    code: 'ADMIN-AUTH-HIPAA-01',
    title: 'Patient Privacy, HIPAA & Data Protection Authorization',
    departmentCode: 'ADMIN',
    documentType: 'CONSENT',
    category: 'Privacy & Compliance',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Authorization acknowledging hospital privacy practices, permitted health-data disclosures, re-disclosure risks, revocation rights, and designated family contacts.',
    retentionYears: 10,
    requiresCosign: false,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'privacy-terms',
          title: 'Authorized Recipients & Privacy Notice',
          columns: 2,
          fields: [
            {key: 'authorized_contact', label: 'Designated Family / Caregiver Contact', type: 'text', span: 2},
            {key: 'purpose', label: 'Purpose of Data Sharing', type: 'select', options: ['Continuity of Care', 'Insurance / Billing', 'Legal Representative', 'Research (De-identified)', 'Personal Copy']},
            {key: 'valid_until', label: 'Authorization Valid Until', type: 'date'},
            {key: 'risks', label: 'Re-Disclosure & Privacy Risk Notice', type: 'textarea', defaultValue: 'Information disclosed to a third party may no longer be protected under hospital privacy regulations.', span: 2},
            {key: 'alternatives', label: 'Right to Revoke & Alternatives', type: 'textarea', defaultValue: 'You may revoke this authorization in writing at any time without affecting access to medical care.', span: 2},
          ],
        },
        consentSignOff(true),
      ],
    },
  },
  // ── 6. Telemedicine / Telehealth Consent ──
  {
    code: 'ADMIN-CONS-TELE-01',
    title: 'Telemedicine & Virtual Consultation Informed Consent',
    departmentCode: 'ADMIN',
    documentType: 'CONSENT',
    category: 'Digital Health',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Informed consent covering remote audio/video clinical consultations, technology risks, privacy safeguards, emergency escalation, and in-person alternatives.',
    retentionYears: 7,
    requiresCosign: false,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'tele-scope',
          title: 'Virtual Care Disclosures',
          columns: 2,
          fields: [
            {key: 'modality', label: 'Consultation Modality', type: 'select', options: ['Encrypted Video', 'Audio Telephone', 'Store-and-Forward'], required: true},
            {key: 'patient_location', label: 'Patient Physical Location', type: 'text', required: true},
            {key: 'risks', label: 'Technical & Clinical Limitations / Risks', type: 'textarea', defaultValue: 'Limited physical examination, potential connectivity interruption, and rare electronic security risk.', span: 2},
            {key: 'alternatives', label: 'Alternatives Available', type: 'textarea', defaultValue: 'In-person clinic visit or emergency department evaluation at any time.', span: 2},
            {key: 'emergency_plan', label: 'Emergency Escalation Instructions', type: 'textarea', span: 2},
          ],
        },
        consentSignOff(false),
      ],
    },
  },
  // ── 7. Emergency Crash Cart Daily Inspection ──
  {
    code: 'ER-CHK-CRASH-01',
    title: 'Emergency Crash Cart & Defibrillator Daily Inspection Checklist',
    departmentCode: 'ER',
    documentType: 'CHECKLIST',
    category: 'Resuscitation Readiness',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Shift-by-shift readiness audit for defibrillator self-test, tamper-seal lock number, airway equipment, oxygen cylinders, and emergency drug expiry dates.',
    retentionYears: 5,
    requiresCosign: false,
    schemaJson: {
      sections: [
        adminHeader(),
        {
          id: 'cart-audit',
          title: 'Resuscitation Cart & Equipment Checks',
          columns: 3,
          fields: [
            {key: 'cart_id', label: 'Crash Cart ID / Location', type: 'text', required: true},
            {key: 'seal_number', label: 'Tamper Seal Lock Number', type: 'text', required: true},
            {key: 'defib_test', label: 'Defibrillator Daily Self-Test', type: 'select', options: ['PASS', 'FAIL — Replaced'], required: true},
            {key: 'pads_expiry', label: 'Defib Pads Expiry Date', type: 'date'},
            {key: 'o2_pressure', label: 'O₂ Cylinder Pressure (PSI/Bar)', type: 'text'},
            {key: 'next_drug_expiry', label: 'Earliest Medication Expiry Date', type: 'date'},
            {key: 'chk_airway', label: 'Airway / BVM / Laryngoscope Complete', type: 'checkbox'},
            {key: 'chk_suction', label: 'Suction Unit Operational', type: 'checkbox'},
            {key: 'chk_drugs', label: 'Emergency Drugs Intact & Unexpired', type: 'checkbox'},
            {key: 'deficiencies', label: 'Deficiencies & Corrective Action', type: 'textarea', span: 3},
          ],
        },
        standardClinicalSignOff('Inspecting Nurse / Officer'),
      ],
    },
  },
  // ── 8. Autoclave / CSSD Sterilization Cycle Log ──
  {
    code: 'SURG-CHK-CSSD-01',
    title: 'CSSD Autoclave & Sterilization Cycle Validation Log',
    departmentCode: 'SURG',
    documentType: 'CHECKLIST',
    category: 'Infection Prevention & CSSD',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Central sterile supply department log tracking autoclave temperature, pressure, Bowie-Dick test, chemical/biological indicators, and load release sign-off.',
    retentionYears: 10,
    requiresCosign: true,
    schemaJson: {
      sections: [
        adminHeader(),
        {
          id: 'cssd-cycle',
          title: 'Sterilizer Parameters & Indicator Results',
          columns: 3,
          fields: [
            {key: 'autoclave_id', label: 'Sterilizer Unit ID', type: 'text', required: true},
            {key: 'cycle_number', label: 'Cycle / Batch Number', type: 'text', required: true},
            {key: 'temp_c', label: 'Peak Temperature (°C)', type: 'number', required: true},
            {key: 'pressure_bar', label: 'Pressure (Bar / kPa)', type: 'text'},
            {key: 'exposure_min', label: 'Exposure Time (Minutes)', type: 'number'},
            {key: 'bowie_dick', label: 'Bowie-Dick Test Result', type: 'select', options: ['PASS', 'FAIL', 'N/A']},
            {key: 'chem_indicator', label: 'Chemical Indicator Class', type: 'select', options: ['PASS', 'FAIL']},
            {key: 'bio_indicator', label: 'Biological Spore Test', type: 'select', options: ['Negative (PASS)', 'Positive (QUARANTINE)', 'Pending']},
            {key: 'released_status', label: 'Load Release Status', type: 'select', options: ['Released for Clinical Use', 'Quarantined — Re-Sterilize', 'Pending Spore Result']},
            {key: 'load_contents', label: 'Tray / Instrument Pack Contents', type: 'textarea', span: 3},
          ],
        },
        standardClinicalSignOff('CSSD Technician / Supervisor'),
      ],
    },
  },
  // ── 9. Patient Belongings & Valuables Inventory ──
  {
    code: 'NURS-FORM-BEL-01',
    title: 'Patient Belongings, Valuables & Prosthetics Inventory',
    departmentCode: 'NURS',
    documentType: 'FORM',
    category: 'Inpatient Admission',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Itemized custody sheet logging clothing, jewelry, phones, cash, dentures, eyeglasses, and hearing aids on admission and discharge return.',
    retentionYears: 5,
    requiresCosign: false,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'bel-items',
          title: 'Itemized Custody Record',
          columns: 2,
          fields: [
            {key: 'cash_amount', label: 'Cash Amount & Currency', type: 'text'},
            {key: 'electronics', label: 'Phones / Laptops / Chargers', type: 'text'},
            {key: 'jewelry', label: 'Jewelry / Watch / Rings', type: 'text'},
            {key: 'prosthetics', label: 'Glasses / Dentures / Hearing Aids', type: 'text'},
            {key: 'storage_loc', label: 'Storage Safe / Bag Number', type: 'text'},
            {key: 'released_to', label: 'Returned To (Admission / Discharge)', type: 'text'},
            {key: 'notes', label: 'Condition Notes & Witness Comments', type: 'textarea', span: 2},
          ],
        },
        consentSignOff(true),
      ],
    },
  },
  // ── 10. Medical Interpreter Services Consent / Refusal ──
  {
    code: 'ADMIN-CONS-INT-01',
    title: 'Medical Interpreter Services Request, Consent & Waiver',
    departmentCode: 'ADMIN',
    documentType: 'CONSENT',
    category: 'Language Access & Equity',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Documents preferred spoken/signed language, qualified medical interpreter assignment, or informed patient refusal/waiver of free interpretation services.',
    retentionYears: 7,
    requiresCosign: false,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'int-details',
          title: 'Language Preference & Access Choice',
          columns: 2,
          fields: [
            {key: 'preferred_lang', label: 'Preferred Language / Dialect', type: 'text', required: true},
            {key: 'decision', label: 'Service Decision', type: 'select', options: ['Accepted — Qualified Interpreter', 'Accepted — Video/Phone Interpreter', 'Declined — Signed Waiver'], required: true},
            {key: 'risks', label: 'Risks of Declining Qualified Interpretation', type: 'textarea', defaultValue: 'Using untrained family members or declining interpretation may lead to miscommunication affecting diagnosis or consent.', span: 2},
            {key: 'alternatives', label: 'Right to Request Interpreter Anytime', type: 'textarea', defaultValue: 'A free qualified interpreter may be requested at any point during care regardless of this waiver.', span: 2},
          ],
        },
        consentSignOff(true),
      ],
    },
  },
  // ── 11. Medical Referral & Transfer Letter ──
  {
    code: 'NOTES-REF-001',
    title: 'Official Inter-Facility Medical Referral & Transfer Letter',
    departmentCode: 'NOTES',
    documentType: 'FORM',
    category: 'Continuity of Care',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Formal physician referral letter summarizing presenting complaint, key investigations, treatment initiated, stability status, and reason for specialist transfer.',
    retentionYears: 10,
    requiresCosign: false,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'ref-details',
          title: 'Receiving Facility & Clinical Summary',
          columns: 2,
          fields: [
            {key: 'receiving_facility', label: 'Receiving Hospital / Clinic', type: 'text', required: true},
            {key: 'receiving_specialty', label: 'Receiving Specialty / Doctor', type: 'text', required: true},
            {key: 'urgency', label: 'Priority', type: 'select', options: ['Routine', 'Urgent', 'STAT'], required: true},
            {key: 'primary_diagnosis', label: 'Primary Diagnosis', type: 'text', required: true},
            {key: 'clinical_indication', label: 'Reason for Referral / Clinical Indication', type: 'textarea', required: true, span: 2},
            {key: 'summary', label: 'History, Physical Exam & Vital Signs', type: 'textarea', span: 2},
            {key: 'investigations', label: 'Key Lab / Imaging Findings Attached', type: 'textarea', span: 2},
            {key: 'treatment_given', label: 'Medications & Treatment Administered', type: 'textarea', span: 2},
          ],
        },
        standardClinicalSignOff('Referring Physician'),
      ],
    },
  },
  // ── 12. Chemotherapy Extravasation Report ──
  {
    code: 'ONCO-RPT-EXT-01',
    title: 'Chemotherapy & Vesicant Extravasation Incident Report',
    departmentCode: 'ONCO',
    documentType: 'REPORT',
    category: 'Oncology Safety',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Oncology safety event record capturing vesicant agent, IV site assessment, infiltration area dimensions, antidote/thermal therapy, and surgical follow-up.',
    retentionYears: 15,
    requiresCosign: true,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'ext-event',
          title: 'Agent, Site Assessment & Immediate Protocol',
          columns: 3,
          fields: [
            {key: 'drug_name', label: 'Suspected Agent / Drug Name', type: 'text', required: true},
            {key: 'drug_class', label: 'Classification', type: 'select', options: ['Vesicant', 'Irritant', 'Non-Vesicant']},
            {key: 'access_site', label: 'IV / Port Site Location', type: 'text', required: true},
            {key: 'area_size', label: 'Affected Area (cm × cm)', type: 'text'},
            {key: 'antidote_given', label: 'Antidote / Compress Applied', type: 'text', span: 2},
            {key: 'symptoms', label: 'Pain, Erythema, Swelling or Blistering', type: 'textarea', span: 3},
            {key: 'followup_plan', label: 'Follow-Up & Plastic Surgery Escalation', type: 'textarea', span: 3},
          ],
        },
        standardClinicalSignOff('Oncology Nurse / Physician'),
      ],
    },
  },
  // ── 13. Morse Fall Risk Scale Assessment ──
  {
    code: 'NURS-ASS-MORSE-01',
    title: 'Morse Fall Risk Scale Assessment & Prevention Plan',
    departmentCode: 'NURS',
    documentType: 'ASSESSMENT',
    category: 'Patient Safety',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Validated 6-item Morse Fall Scale scoring sheet with automatic risk stratification and bedside fall-prevention nursing interventions.',
    retentionYears: 7,
    requiresCosign: false,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'morse-items',
          title: 'Morse Fall Scale Items',
          columns: 2,
          fields: [
            {key: 'fall_history', label: '1. History of Falling (0 / 25)', type: 'select', options: ['0 — No', '25 — Yes'], required: true},
            {key: 'secondary_dx', label: '2. Secondary Diagnosis (0 / 15)', type: 'select', options: ['0 — No', '15 — Yes'], required: true},
            {key: 'ambulatory_aid', label: '3. Ambulatory Aid (0 / 15 / 30)', type: 'select', options: ['0 — None / Bed rest', '15 — Crutches / Cane / Walker', '30 — Furniture'], required: true},
            {key: 'iv_therapy', label: '4. IV Therapy / Heparin Lock (0 / 20)', type: 'select', options: ['0 — No', '20 — Yes'], required: true},
            {key: 'gait', label: '5. Gait (0 / 10 / 20)', type: 'select', options: ['0 — Normal / Bedrest', '10 — Weak', '20 — Impaired'], required: true},
            {key: 'mental_status', label: '6. Mental Status (0 / 15)', type: 'select', options: ['0 — Oriented to ability', '15 — Forgets limitations'], required: true},
            {key: 'total_score', label: 'Total Score (0–125)', type: 'number', required: true},
            {key: 'risk_level', label: 'Risk Tier', type: 'select', options: ['Low (0–24)', 'Moderate (25–44)', 'High (≥45)']},
            {key: 'interventions', label: 'Fall Prevention Interventions Implemented', type: 'textarea', span: 2},
          ],
        },
        standardClinicalSignOff('Assessing Nurse'),
      ],
    },
  },
  // ── 14. Braden Pressure Injury Risk Assessment ──
  {
    code: 'NURS-ASS-BRADEN-01',
    title: 'Braden Pressure Injury Risk Assessment & Skin Care Plan',
    departmentCode: 'NURS',
    documentType: 'ASSESSMENT',
    category: 'Wound & Skin Integrity',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Standard 6-subscale Braden Scale evaluating sensory perception, moisture, activity, mobility, nutrition, and friction/shear with skin bundle plan.',
    retentionYears: 7,
    requiresCosign: false,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'braden-items',
          title: 'Braden Subscale Scores (1–4)',
          columns: 3,
          fields: [
            {key: 'sensory', label: 'Sensory Perception (1–4)', type: 'number', required: true},
            {key: 'moisture', label: 'Moisture (1–4)', type: 'number', required: true},
            {key: 'activity', label: 'Activity (1–4)', type: 'number', required: true},
            {key: 'mobility', label: 'Mobility (1–4)', type: 'number', required: true},
            {key: 'nutrition', label: 'Nutrition (1–4)', type: 'number', required: true},
            {key: 'friction', label: 'Friction & Shear (1–3)', type: 'number', required: true},
            {key: 'total_score', label: 'Total Braden Score (6–23)', type: 'number', required: true},
            {key: 'risk_tier', label: 'Risk Classification', type: 'select', options: ['No Risk (19–23)', 'Mild (15–18)', 'Moderate (13–14)', 'High (10–12)', 'Severe (≤9)']},
            {key: 'reposition_freq', label: 'Repositioning Schedule', type: 'text', placeholder: 'Every 2 hours'},
            {key: 'skin_notes', label: 'Existing Skin Findings & Bundle Plan', type: 'textarea', span: 3},
          ],
        },
        standardClinicalSignOff('Assessing Nurse'),
      ],
    },
  },
  // ── 15. Postpartum Hemorrhage (PPH) Checklist ──
  {
    code: 'OBGYN-CHK-PPH-01',
    title: 'Postpartum Hemorrhage (PPH) Emergency Response Checklist',
    departmentCode: 'OBGYN',
    documentType: 'CHECKLIST',
    category: 'Obstetric Emergencies',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Rapid obstetric emergency protocol for quantitative blood loss (QBL), uterotonic escalation, TXA timing, balloon tamponade, and massive transfusion.',
    retentionYears: 20,
    requiresCosign: true,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'pph-steps',
          title: 'Acute PPH Management & Escalation',
          columns: 3,
          fields: [
            {key: 'qbl_ml', label: 'Estimated / Quantified Blood Loss (mL)', type: 'number', required: true},
            {key: 'stage', label: 'PPH Stage', type: 'select', options: ['Stage 1 (≥500–999 mL)', 'Stage 2 (1000–1499 mL)', 'Stage 3 (≥1500 mL)'], required: true},
            {key: 'cause_4ts', label: 'Suspected Cause (4 Ts)', type: 'select', options: ['Tone (Atony)', 'Trauma', 'Tissue (Retained)', 'Thrombin']},
            {key: 'chk_massage', label: 'Fundal Massage & Bladder Empty', type: 'checkbox'},
            {key: 'chk_oxytocin', label: 'Oxytocin / Uterotonics Given', type: 'checkbox'},
            {key: 'chk_txa', label: 'Tranexamic Acid (1 g IV) Given', type: 'checkbox'},
            {key: 'chk_mtp', label: 'Blood Products / MTP Activated', type: 'checkbox'},
            {key: 'chk_tamponade', label: 'Balloon Tamponade / Surgical Consult', type: 'checkbox'},
            {key: 'chk_uterine_explore', label: 'Manual Uterine / Tract Exploration Done', type: 'checkbox'},
            {key: 'event_notes', label: 'Timeline & Escalation Summary', type: 'textarea', span: 3},
          ],
        },
        standardClinicalSignOff('Obstetrician / Midwife'),
      ],
    },
  },
  // ── 16. Ophthalmology Visual Acuity Chart ──
  {
    code: 'ENT-CHART-VIS-01',
    title: 'Ophthalmology Visual Acuity & Eye Examination Chart',
    departmentCode: 'ENT',
    documentType: 'CHART',
    category: 'Ophthalmology',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Structured OD/OS eye examination chart recording visual acuity, pinhole, intraocular pressure, slit-lamp findings, refraction, and funduscopy.',
    retentionYears: 10,
    requiresCosign: false,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'eye-exam',
          title: 'OD (Right Eye) / OS (Left Eye) Findings',
          columns: 2,
          fields: [
            {key: 'va_od', label: 'OD Visual Acuity (Uncorrected / Corrected)', type: 'text', required: true},
            {key: 'va_os', label: 'OS Visual Acuity (Uncorrected / Corrected)', type: 'text', required: true},
            {key: 'iop_od', label: 'OD Intraocular Pressure (mmHg)', type: 'text'},
            {key: 'iop_os', label: 'OS Intraocular Pressure (mmHg)', type: 'text'},
            {key: 'pupils', label: 'Pupils / RAPD Assessment', type: 'text'},
            {key: 'motility', label: 'Extraocular Motility / Fields', type: 'text'},
            {key: 'slit_lamp', label: 'Anterior Segment / Slit-Lamp Findings', type: 'textarea', span: 2},
            {key: 'fundus', label: 'Fundus / Optic Disc / Macula', type: 'textarea', span: 2},
          ],
        },
        standardClinicalSignOff('Ophthalmologist / Optometrist'),
      ],
    },
  },
  // ── 17. Dental Odontogram & Treatment Consent ──
  {
    code: 'ENT-CHART-DENT-01',
    title: 'Dental Odontogram, Periodontal Chart & Treatment Consent',
    departmentCode: 'ENT',
    documentType: 'CHART',
    category: 'Dentistry & Oral Surgery',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Comprehensive dental charting sheet documenting FDI/Universal tooth findings, periodontal index, planned restorations/extractions, risks, and consent.',
    retentionYears: 10,
    requiresCosign: false,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'dental-chart',
          title: 'Odontogram & Planned Procedures',
          columns: 2,
          fields: [
            {key: 'numbering_system', label: 'Tooth Numbering System', type: 'select', options: ['FDI Two-Digit (ISO)', 'Universal (1–32)']},
            {key: 'oral_hygiene', label: 'Oral Hygiene & Periodontal Status', type: 'select', options: ['Good', 'Fair — Gingivitis', 'Poor — Periodontitis']},
            {key: 'findings', label: 'Charted Caries, Missing & Restored Teeth', type: 'textarea', required: true, span: 2},
            {key: 'treatment_plan', label: 'Treatment Plan & Materials', type: 'textarea', span: 2},
            {key: 'risks', label: 'Procedure Risks Explained', type: 'textarea', defaultValue: 'Local anesthesia reaction, temporary sensitivity, bleeding, infection, or rare nerve injury.', span: 2},
            {key: 'alternatives', label: 'Alternatives Discussed', type: 'textarea', span: 2},
          ],
        },
        consentSignOff(false),
      ],
    },
  },
  // ── 18. Physiotherapy & Rehab Treatment Plan ──
  {
    code: 'ORTHO-PLAN-PT-01',
    title: 'Physiotherapy & Rehabilitation Treatment Plan & Progress',
    departmentCode: 'ORTHO',
    documentType: 'FORM',
    category: 'Rehabilitation Medicine',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Structured rehab care plan detailing functional baseline, range of motion, pain score, SMART mobility goals, therapy modalities, and session frequency.',
    retentionYears: 7,
    requiresCosign: false,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'pt-plan',
          title: 'Functional Assessment & Therapy Plan',
          columns: 2,
          fields: [
            {key: 'diagnosis', label: 'Primary Diagnosis / Injury', type: 'text', required: true},
            {key: 'pain_score', label: 'Baseline Pain Score (0–10)', type: 'number'},
            {key: 'rom_strength', label: 'Range of Motion & Muscle Strength (MMT)', type: 'textarea', span: 2},
            {key: 'smart_goals', label: 'Functional Rehabilitation Goals', type: 'textarea', required: true, span: 2},
            {key: 'modalities', label: 'Exercise & Modalities Prescribed', type: 'textarea', span: 2},
            {key: 'frequency', label: 'Frequency & Planned Sessions', type: 'text', placeholder: '3× / week for 6 weeks'},
            {key: 'review_date', label: 'Re-Evaluation Date', type: 'date'},
          ],
        },
        standardClinicalSignOff('Physiotherapist / Rehab Specialist'),
      ],
    },
  },
  // ── 19. Clinical Research & IRB Informed Consent ──
  {
    code: 'ADMIN-CONS-IRB-01',
    title: 'Clinical Research & IRB Study Informed Consent Form',
    departmentCode: 'ADMIN',
    documentType: 'CONSENT',
    category: 'Clinical Research & Ethics',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Ethics-compliant participant consent for IRB-approved clinical studies covering protocol purpose, voluntary participation, risks, benefits, and privacy.',
    retentionYears: 25,
    requiresCosign: true,
    schemaJson: {
      sections: [
        patientHeader(),
        {
          id: 'irb-details',
          title: 'Protocol & Voluntary Consent Disclosures',
          columns: 2,
          fields: [
            {key: 'protocol_id', label: 'IRB Protocol Number', type: 'text', required: true},
            {key: 'pi_name', label: 'Principal Investigator', type: 'text', required: true},
            {key: 'study_purpose', label: 'Study Purpose & Procedures', type: 'textarea', required: true, span: 2},
            {key: 'risks', label: 'Foreseeable Risks & Discomforts', type: 'textarea', required: true, span: 2},
            {key: 'benefits', label: 'Potential Benefits', type: 'textarea', span: 2},
            {key: 'alternatives', label: 'Alternatives to Participation', type: 'textarea', defaultValue: 'Standard clinical care remains available without joining this study.', span: 2},
          ],
        },
        consentSignOff(true),
      ],
    },
  },
  // ── 20. IT User Access Provisioning Form ──
  {
    code: 'IT-FORM-ACC-01',
    title: 'IT User Access Provisioning & Role Change Request',
    departmentCode: 'IT',
    documentType: 'FORM',
    category: 'Identity & Access Governance',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Auditable access request governing EHR, CDMS, PACS, LIS, and privileged role provisioning, modification, or immediate offboarding revocation.',
    retentionYears: 7,
    requiresCosign: true,
    schemaJson: {
      sections: [
        adminHeader(),
        {
          id: 'it-access',
          title: 'Account & Permission Scope',
          columns: 2,
          fields: [
            {key: 'employee_name', label: 'Staff Full Name', type: 'text', required: true},
            {key: 'staff_id', label: 'Staff ID / Username', type: 'text', required: true},
            {key: 'request_type', label: 'Request Type', type: 'select', options: ['New Account', 'Role Modification', 'Temporary Access', 'Emergency Revocation'], required: true},
            {key: 'requested_role', label: 'System Role / Group', type: 'text', required: true},
            {key: 'systems', label: 'Systems Requested (CDMS, EHR, PACS, LIS)', type: 'textarea', required: true, span: 2},
            {key: 'justification', label: 'Business / Clinical Justification', type: 'textarea', span: 2},
          ],
        },
        standardClinicalSignOff('IT Security Officer / Approver'),
      ],
    },
  },
  // ── 21. Data Breach & Cybersecurity Incident Report ──
  {
    code: 'IT-RPT-BRCH-01',
    title: 'Data Breach & Cybersecurity Incident Report',
    departmentCode: 'IT',
    documentType: 'REPORT',
    category: 'Information Security',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Structured security incident and PHI breach report capturing discovery timestamp, attack vector, affected records, containment, and regulatory notification.',
    retentionYears: 10,
    requiresCosign: true,
    schemaJson: {
      sections: [
        adminHeader(),
        {
          id: 'breach-details',
          title: 'Incident Scope & Containment',
          columns: 3,
          fields: [
            {key: 'severity', label: 'Severity Level', type: 'select', options: ['Low', 'Medium', 'High', 'Critical'], required: true},
            {key: 'records_affected', label: 'Est. Records / Users Affected', type: 'number'},
            {key: 'phi_involved', label: 'Patient PHI Involved', type: 'select', options: ['No', 'Suspected', 'Confirmed']},
            {key: 'summary', label: 'Incident Description & Vector', type: 'textarea', required: true, span: 3},
            {key: 'containment', label: 'Containment & Eradication Actions', type: 'textarea', span: 3},
            {key: 'regulatory_note', label: 'Regulator / Legal Notification Status', type: 'textarea', span: 3},
          ],
        },
        standardClinicalSignOff('CISO / Data Protection Officer'),
      ],
    },
  },
  // ── 22. Fire Safety & Emergency Evacuation Drill Log ──
  {
    code: 'FAC-CHK-FIRE-01',
    title: 'Fire Safety & Emergency Evacuation Drill Log',
    departmentCode: 'FAC',
    documentType: 'CHECKLIST',
    category: 'Facility Life Safety',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Facility compliance log verifying fire alarm activation, extinguisher seals, clear exit routes, muster headcount, evacuation timing, and lessons learned.',
    retentionYears: 10,
    requiresCosign: false,
    schemaJson: {
      sections: [
        adminHeader(),
        {
          id: 'fire-drill',
          title: 'Drill Execution & Safety Checks',
          columns: 3,
          fields: [
            {key: 'wing_zone', label: 'Building Wing / Floor', type: 'text', required: true},
            {key: 'evac_seconds', label: 'Evacuation Duration (Seconds)', type: 'number'},
            {key: 'headcount', label: 'Staff / Patients Accounted For', type: 'number'},
            {key: 'chk_alarm', label: 'Alarm Audible Across All Zones', type: 'checkbox'},
            {key: 'chk_exits', label: 'Emergency Exits Clear & Lit', type: 'checkbox'},
            {key: 'chk_extinguishers', label: 'Extinguishers Inspected & Pressurized', type: 'checkbox'},
            {key: 'observations', label: 'Bottlenecks & Corrective Action Plan', type: 'textarea', span: 3},
          ],
        },
        standardClinicalSignOff('Safety & Facilities Officer'),
      ],
    },
  },
  // ── 23. Staff Disciplinary Notice & Corrective Action Plan ──
  {
    code: 'HR-FORM-DISC-01',
    title: 'Staff Disciplinary Notice & Corrective Action Plan',
    departmentCode: 'HR',
    documentType: 'FORM',
    category: 'Employee Relations',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Formal HR record documenting policy infraction facts, prior coaching, corrective action expectations, review date, employee response, and dual signatures.',
    retentionYears: 10,
    requiresCosign: true,
    schemaJson: {
      sections: [
        adminHeader(),
        {
          id: 'disc-body',
          title: 'Incident Summary & Improvement Plan',
          columns: 2,
          fields: [
            {key: 'employee_name', label: 'Employee Full Name', type: 'text', required: true},
            {key: 'staff_id', label: 'Staff ID', type: 'text', required: true},
            {key: 'action_level', label: 'Warning Stage', type: 'select', options: ['Verbal Coaching Record', 'First Written Warning', 'Final Written Warning', 'Performance Plan'], required: true},
            {key: 'review_date', label: 'Follow-Up Review Date', type: 'date', required: true},
            {key: 'facts', label: 'Objective Facts & Policy Violated', type: 'textarea', required: true, span: 2},
            {key: 'corrective_plan', label: 'Required Corrective Actions', type: 'textarea', required: true, span: 2},
            {key: 'employee_comments', label: 'Employee Statement / Comments', type: 'textarea', span: 2},
          ],
        },
        standardClinicalSignOff('HR Manager / Supervisor'),
      ],
    },
  },
  // ── 24. Petty Cash Disbursement & Reimbursement Voucher ──
  {
    code: 'FIN-FORM-PETTY-01',
    title: 'Petty Cash Disbursement & Reimbursement Voucher',
    departmentCode: 'FIN',
    documentType: 'FORM',
    category: 'Treasury & Expenses',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description: 'Auditable minor-expenditure reimbursement voucher capturing payee, receipt attachments, cost center coding, tax/amount total, and finance approval.',
    retentionYears: 10,
    requiresCosign: true,
    schemaJson: {
      sections: [
        adminHeader(),
        {
          id: 'petty-body',
          title: 'Disbursement & Accounting Breakdown',
          columns: 3,
          fields: [
            {key: 'payee_name', label: 'Payee / Claimant Name', type: 'text', required: true},
            {key: 'currency', label: 'Currency', type: 'select', options: ['USD', 'XAF', 'EUR', 'GBP', 'NGN', 'KES']},
            {key: 'amount', label: 'Total Amount Claimed', type: 'number', required: true},
            {key: 'receipt_ref', label: 'Original Receipt / Invoice Ref #', type: 'text', required: true},
            {key: 'expense_cat', label: 'Expense Category', type: 'text', span: 2},
            {key: 'purpose', label: 'Business Purpose & Justification', type: 'textarea', required: true, span: 3},
          ],
        },
        standardClinicalSignOff('Finance Officer / Approved By'),
      ],
    },
  },
];
