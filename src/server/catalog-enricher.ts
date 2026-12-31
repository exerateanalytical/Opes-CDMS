import type {
  DocumentTypeCode,
  TemplateField,
  TemplateSchema,
  TemplateSection,
} from '../shared/types.ts';
import type {SeedTemplate} from './catalog-data.ts';

function existingKeys(sections: TemplateSection[]): Set<string> {
  const keys = new Set<string>();
  for (const s of sections) {
    for (const f of s.fields) {
      keys.add(f.key);
    }
  }
  return keys;
}

function existingLabels(sections: TemplateSection[]): Set<string> {
  const labels = new Set<string>();
  for (const s of sections) {
    for (const f of s.fields) {
      const nl = String(f.label || '').trim().toLowerCase();
      if (nl) labels.add(nl);
    }
  }
  return labels;
}

function appendMissingFields(
  section: TemplateSection,
  candidates: TemplateField[],
  keys: Set<string>,
): void {
  for (const field of candidates) {
    if (!keys.has(field.key)) {
      section.fields.push(field);
      keys.add(field.key);
    }
  }
}

function hasSectionIdOrTitle(sections: TemplateSection[], id: string, titleNeedle: string): boolean {
  const lower = titleNeedle.toLowerCase();
  return sections.some((s) => s.id === id || s.title.toLowerCase().includes(lower));
}

function buildTypeMandatorySections(
  docType: DocumentTypeCode,
  requiresCosign: boolean,
  keys: Set<string>,
  sections: TemplateSection[],
): TemplateSection[] {
  const extra: TemplateSection[] = [];

  const labels = existingLabels(sections);
  const countFields = (secs: TemplateSection[]) => secs.reduce((a, s) => a + s.fields.length, 0);
  const existingTotalFields = countFields(sections);
  const existingSigCount = sections.reduce(
    (acc, s) => acc + s.fields.filter((f) => f.type === 'signature').length,
    0,
  );
  const isAlreadyRichFlagship = existingTotalFields >= 34 && sections.length >= 4;

  const filterNew = (fields: TemplateField[]): TemplateField[] =>
    fields.filter((f) => {
      if (keys.has(f.key)) return false;
      const nl = String(f.label || '').trim().toLowerCase();
      if (nl && labels.has(nl)) return false;
      keys.add(f.key);
      if (nl) labels.add(nl);
      return true;
    });

  const balanceRowSpans = (fields: TemplateField[], cols = 4): TemplateField[] => {
    const out: TemplateField[] = fields.map((x) => ({...x}));
    let i = 0;
    while (i < out.length) {
      let rowStart = i;
      let sum = 0;
      while (i < out.length) {
        const sp = Math.min(cols, out[i].span || 1);
        if (sum + sp > cols) break;
        sum += sp;
        i++;
        if (sum === cols) break;
      }
      if (sum > 0 && sum < cols && i > rowStart) {
        const lastIdx = i - 1;
        const lastSpan = Math.min(cols, out[lastIdx].span || 1);
        out[lastIdx] = {
          ...out[lastIdx],
          span: Math.min(cols, lastSpan + (cols - sum)) as 1 | 2 | 3 | 4,
        };
      }
    }
    return out;
  };

  if (docType === 'NOTE' && !isAlreadyRichFlagship) {
    const hasCodeStatus = labels.has('code status verified');
    const fields = filterNew([
      {key: 'note_history_source', label: 'History Source & Reliability', type: 'text', placeholder: 'Patient, family, EHR, EMS'},
      {key: 'note_chief_complaint', label: 'Chief Complaint / Interval Focus', type: 'text', span: hasCodeStatus ? 3 : 2},
      ...(hasCodeStatus
        ? []
        : [{key: 'note_code_status', label: 'Code Status Verified', type: 'select' as const, options: ['Full Code', 'DNR', 'DNR / DNI', 'Comfort Measures Only', 'Pending Review']}]),
      {key: 'note_pmh_meds', label: 'Active Problem List, PMH/PSH & Key Active Medications', type: 'textarea', rows: 2, span: 4},
      {key: 'note_ros', label: 'Pertinent Review of Systems (Constitutional, CV, Resp, GI, GU, Neuro)', type: 'textarea', rows: 2, span: 4},
      {key: 'note_differential', label: 'Differential Diagnosis & Escalation Criteria', type: 'textarea', rows: 2, span: 4},
      {key: 'note_patient_counsel', label: 'Patient / Family Update & Teach-Back Summary', type: 'textarea', rows: 2, span: 4},
      {key: 'note_author_printed', label: 'Author Printed Name & Credentials', type: 'text', span: 2, required: true},
      {key: 'note_author_license', label: 'Medical License / ID No.', type: 'text'},
      {key: 'note_time_spent', label: 'Time Spent (Minutes)', type: 'number', unit: 'min'},
    ]);
    if (fields.length > 0 && !hasSectionIdOrTitle(sections, 'note-mandatory', 'Clinical History, ROS')) {
      extra.push({
        id: 'note-mandatory',
        title: 'Complete Clinical History, ROS & Authentication Details',
        columns: 4,
        fields,
      });
    }
  } else if (docType === 'CONSENT') {
    const hasConsentTime = keys.has('consent_time');
    const fields = filterNew([
      {key: 'consent_date', label: 'Date of Consent Discussion', type: 'date', required: true},
      {key: 'consent_time', label: 'Time of Consent', type: 'time', required: true},
      {key: 'consent_capacity', label: 'Patient Decision-Making Capacity', type: 'select', options: ['Intact Capacity', 'Legally Authorized Rep Signing', 'Parent / Legal Guardian', 'Emergency Implied'], required: true},
      {key: 'consent_guardian_name', label: 'Guardian / Proxy Name & Relationship (if applicable)', type: 'text', ...(hasConsentTime ? {span: 2} : {})},
      {key: 'consent_interpreter_lang', label: 'Interpreter Language & Agency / ID', type: 'text', span: 2},
      {key: 'consent_id_method', label: 'Identity Verification Method', type: 'select', options: ['Wristband + Verbal', 'Photo ID / Passport', 'Family Verification'], span: 2},
      {key: 'consent_blood_opt', label: 'Consent to medically necessary blood products / transfusion if indicated', type: 'checkbox', span: 2},
      {key: 'consent_photo_opt', label: 'Consent to de-identified clinical photography/imaging for treatment & quality record', type: 'checkbox', span: 2},
      {key: 'consent_revocation_ack', label: 'Patient understands consent may be withdrawn prior to the procedure at any time', type: 'checkbox', span: 4},
      {key: 'consent_clinician_printed', label: 'Explaining Clinician Printed Name & License', type: 'text', span: 2, required: true},
      {key: 'consent_witness_printed', label: 'Witness Printed Name, Role & ID', type: 'text', span: 2, required: true},
    ]);
    if (fields.length > 0 && !hasSectionIdOrTitle(sections, 'consent-legal-add', 'Legal Capacity')) {
      extra.push({
        id: 'consent-legal-add',
        title: 'Legal Capacity, Interpreter & Revocation Disclosures',
        columns: 4,
        fields,
      });
    }
  } else if (docType === 'CHECKLIST') {
    const fields = filterNew([
      {key: 'chk_team_lead', label: 'Team Lead / Responsible Clinician Name', type: 'text', span: 2, required: true},
      {key: 'chk_verifier_name', label: 'Independent Verifier Name & Role', type: 'text', span: 2},
      {key: 'chk_timeout_time', label: 'Time-Out / Final Pause Verified At', type: 'time'},
      {key: 'chk_site_marking', label: 'Anatomical Site Marked / N/A Confirmed', type: 'select', options: ['Marked & Visible', 'Not Applicable', 'Missing — Stopped']},
      {key: 'chk_allergy_check', label: 'Allergies, Medication Hold & Prophylaxis Reviewed', type: 'select', options: ['Verified', 'Issue Escalated', 'N/A']},
      {key: 'chk_equipment_lot', label: 'Critical Equipment / Sterile Lot Verified', type: 'text'},
      {key: 'chk_specimen_label', label: 'Specimens labeled with 2 identifiers at bedside (or N/A)', type: 'checklist_row', span: 4},
      {key: 'chk_escalation_done', label: 'Safety concerns, deviations & handover plan communicated to receiving team', type: 'checklist_row', span: 4},
      {key: 'chk_completion_date', label: 'Checklist Completion Date', type: 'date', required: true},
      {key: 'chk_completion_time', label: 'Checklist Completion Time', type: 'time', required: true},
      {key: 'chk_patient_status', label: 'Post-Action Patient Status', type: 'select', options: ['Stable', 'Requires Close Monitoring', 'Escalated / Rapid Response', 'Transferred'], span: 2},
    ]);
    if (fields.length > 0 && !hasSectionIdOrTitle(sections, 'checklist-complete', 'Safety Governance')) {
      extra.push({
        id: 'checklist-complete',
        title: 'Safety Governance, Team Verification & Completion Log',
        columns: 4,
        fields,
      });
    }
  } else if (docType === 'ORDER') {
    const fields = filterNew([
      {key: 'ord_provider_printed', label: 'Ordering Provider Printed Name & License', type: 'text', span: 2, required: true},
      {key: 'ord_callback_phone', label: 'Provider Callback / Pager #', type: 'text'},
      {key: 'ord_verbal_mode', label: 'Order Entry Mode', type: 'select', options: ['Written / Direct Entry', 'Verbal Read-Back Confirmed', 'Telephone Read-Back Confirmed', 'Protocol / Standing Order']},
      {key: 'ord_start_date', label: 'Effective Start Date / Time', type: 'text', span: 2},
      {key: 'ord_stop_date', label: 'Stop / Expiration / Review Date', type: 'text', span: 2},
      {key: 'ord_patient_weight', label: 'Dosing Weight (kg)', type: 'number', unit: 'kg'},
      {key: 'ord_patient_height', label: 'Height (cm)', type: 'number', unit: 'cm'},
      {key: 'ord_renal_status', label: 'Latest Cr / eGFR', type: 'text'},
      {key: 'ord_allergy_verified', label: 'Allergies & Contraindications Checked', type: 'select', options: ['Verified Clear', 'Precaution Noted', 'Allergy Override Approved']},
      {key: 'ord_readback_ack', label: 'If verbal/telephone order: read-back verified by two licensed clinicians', type: 'checkbox', span: 4},
      {key: 'ord_completed_by', label: 'Executed / Received By (Printed Name & Role)', type: 'text', span: 2},
      {key: 'ord_completed_at', label: 'Execution Date & Time', type: 'text', span: 2},
    ]);
    if (fields.length > 0 && !hasSectionIdOrTitle(sections, 'order-governance', 'Order Safety Parameters')) {
      extra.push({
        id: 'order-governance',
        title: 'Order Safety Parameters, Dosing Check & Completion Tracking',
        columns: 4,
        fields,
      });
    }
  } else if (docType === 'REPORT') {
    const fields = filterNew([
      {key: 'rep_referring_md', label: 'Ordering / Referring Physician', type: 'text', span: 2},
      {key: 'rep_start_time', label: 'Start Time', type: 'time'},
      {key: 'rep_end_time', label: 'Completion Time', type: 'time'},
      {key: 'rep_comparison', label: 'Comparison / Prior Studies Reviewed', type: 'text', span: 2},
      {key: 'rep_specimen_quality', label: 'Study / Specimen Quality & Adequacy', type: 'select', options: ['Diagnostic / Adequate', 'Suboptimal / Limited', 'Incomplete', 'Rejected / Repeat Needed'], span: 2},
      {key: 'rep_critical_flag', label: 'Critical / Panic Result Alert', type: 'select', options: ['None', 'Actionable Non-Critical', 'Critical — Read-Back Completed']},
      {key: 'rep_notified_name', label: 'Notified Recipient Name & Role', type: 'text', span: 2},
      {key: 'rep_notified_time', label: 'Notification Date & Time', type: 'text'},
      {key: 'rep_addendum', label: 'Addendum / Amended Findings (with Timestamp & Initials)', type: 'textarea', rows: 2, span: 4},
      {key: 'rep_author_printed', label: 'Reporting Specialist Printed Name & License', type: 'text', span: 2, required: true},
      {key: 'rep_verified_date', label: 'Report Verified / Released Date', type: 'date', required: true},
      {key: 'rep_verified_time', label: 'Verified Time', type: 'time'},
    ]);
    if (fields.length > 0 && !hasSectionIdOrTitle(sections, 'report-governance', 'Quality, Critical Notification')) {
      extra.push({
        id: 'report-governance',
        title: 'Quality, Critical Notification & Report Verification',
        columns: 4,
        fields,
      });
    }
  } else if (docType === 'PRESCRIPTION') {
    const fields = filterNew([
      {key: 'rx_allergy_check', label: 'Allergies & Severe Drug Interactions Reviewed', type: 'select', options: ['Verified Clear', 'NKDA Confirmed', 'Interaction Addressed'], required: true},
      {key: 'rx_renal_hepatic', label: 'Renal / Hepatic Dose Adjusted', type: 'select', options: ['Standard Dose', 'Renally Adjusted', 'Hepatically Adjusted', 'Pediatric Weight-Based']},
      {key: 'rx_days_supply', label: 'Total Days Supply', type: 'number', unit: 'days'},
      {key: 'rx_refills_count', label: 'Authorized Refills', type: 'number'},
      {key: 'rx_pharmacy_dest', label: 'Receiving Pharmacy Name / Phone / Location', type: 'text', span: 2},
      {key: 'rx_controlled_id', label: 'Controlled Substance ID Verified (Type / Ref #)', type: 'text', span: 2},
      {key: 'rx_prescriber_printed', label: 'Prescriber Printed Name & Credentials', type: 'text', span: 2, required: true},
      {key: 'rx_dispenser_printed', label: 'Dispensing Pharmacist Printed Name & License', type: 'text', span: 2},
      {key: 'rx_dispense_date', label: 'Date Dispensed', type: 'date'},
      {key: 'rx_dispense_qty', label: 'Actual Quantity Dispensed', type: 'text'},
      {key: 'rx_label_checked', label: 'Five Rights, auxiliary labels & patient counseling verified at pickup', type: 'checkbox', span: 2},
    ]);
    if (fields.length > 0 && !hasSectionIdOrTitle(sections, 'rx-safety-dispense', 'Dispensing Safety')) {
      extra.push({
        id: 'rx-safety-dispense',
        title: 'Prescribing & Dispensing Safety Controls',
        columns: 4,
        fields,
      });
    }
  } else if (docType === 'CHART' && !isAlreadyRichFlagship) {
    const fields = filterNew([
      {key: 'cht_code_status', label: 'Code Status', type: 'select', options: ['Full Code', 'DNR', 'DNR / DNI', 'Comfort Measures']},
      {key: 'cht_isolation', label: 'Isolation Precautions', type: 'select', options: ['Standard', 'Contact', 'Droplet', 'Airborne']},
      {key: 'cht_weight_kg', label: 'Dosing / Baseline Weight', type: 'number', unit: 'kg'},
      {key: 'cht_device_alarms', label: 'Monitoring Device & Alarm Limits Checked', type: 'select', options: ['Verified Active', 'Not Applicable', 'Adjusted (See Note)']},
      {key: 'cht_io_intake', label: 'Total Intake (IV / PO / Enteral)', type: 'number', unit: 'mL'},
      {key: 'cht_io_output', label: 'Total Output (Urine / Drains / Stool)', type: 'number', unit: 'mL'},
      {key: 'cht_io_net', label: 'Net Fluid Balance', type: 'text', unit: 'mL'},
      {key: 'cht_pain_sedation', label: 'Pain / Sedation / GCS / RASS', type: 'text'},
      {key: 'cht_lines_skin', label: 'Invasive Lines, Tubing, Site Integrity & Skin Check', type: 'textarea', rows: 2, span: 4},
      {key: 'cht_handover_summary', label: 'Shift Handover Summary & Pending Tasks', type: 'textarea', rows: 2, span: 4},
      {key: 'cht_clinician_printed', label: 'Primary Clinician Printed Name & License', type: 'text', span: 2, required: true},
      {key: 'cht_verifier_printed', label: 'Independent Checker / Charge RN (if high-alert)', type: 'text', span: 2},
    ]);
    if (fields.length > 0 && !hasSectionIdOrTitle(sections, 'chart-safety-io', 'Bedside Safety, Fluid Balance')) {
      extra.push({
        id: 'chart-safety-io',
        title: 'Bedside Safety, Fluid Balance & Shift Handover Summary',
        columns: 4,
        fields,
      });
    }
  } else if (docType === 'DISCHARGE') {
    const fields = filterNew([
      {key: 'dis_admit_time', label: 'Admission Time', type: 'time'},
      {key: 'dis_discharge_time', label: 'Discharge Time', type: 'time'},
      {key: 'dis_attending_md', label: 'Attending Physician Name', type: 'text', span: 2},
      {key: 'dis_pcp_contact', label: 'Primary Care Provider / Clinic Phone', type: 'text', span: 2},
      {key: 'dis_code_status', label: 'Code Status at Discharge', type: 'select', options: ['Full Code', 'DNR', 'DNR / DNI', 'Comfort Measures']},
      {key: 'dis_mobility', label: 'Mobility / Assistive Devices / Oxygen', type: 'text'},
      ...(labels.has('secondary diagnoses & comorbidities')
        ? []
        : [{key: 'dis_secondary_dx', label: 'Secondary Diagnoses & Comorbidities', type: 'textarea' as const, rows: 2, span: 4 as const}]),
      {key: 'dis_pending_results', label: 'Pending Lab / Imaging / Culture / Pathology Results', type: 'textarea', rows: 2, span: 4},
      {key: 'dis_followup_appts', label: 'Follow-Up Appointments (Specialty, Provider, Date, Phone)', type: 'textarea', rows: 2, span: 4},
      {key: 'dis_vitals', label: 'Discharge Vital Signs', type: 'vitals_grid', span: 4},
      {key: 'dis_teachback_ok', label: 'Patient / caregiver demonstrated understanding of medications, diet & red flags', type: 'checkbox', span: 4},
      {key: 'dis_patient_sig', label: 'Patient / Caregiver Receipt Signature', type: 'signature', span: 2},
      {key: 'dis_nurse_sig', label: 'Discharge Nurse Signature & License', type: 'signature', span: 2},
    ]);
    if (fields.length > 0 && !hasSectionIdOrTitle(sections, 'discharge-complete', 'Transition of Care')) {
      extra.push({
        id: 'discharge-complete',
        title: 'Transition of Care, Pending Results & Patient Acknowledgment',
        columns: 4,
        fields,
      });
    }
  } else if (docType === 'CERTIFICATE') {
    const fields = filterNew([
      {key: 'cert_purpose', label: 'Certificate Classification / Purpose', type: 'text', span: 2, required: true},
      {key: 'cert_exam_date', label: 'Clinical Examination Date', type: 'date', required: true},
      {key: 'cert_id_checked', label: 'Patient Photo ID Verified', type: 'select', options: ['National ID', 'Passport', 'Driver License', 'Hospital MRN Band', 'Guardian ID']},
      {key: 'cert_clinical_basis', label: 'Supporting Examination Findings / Immunization / Clinical Basis', type: 'textarea', rows: 2, span: 4},
      {key: 'cert_limitations', label: 'Functional Limitations / Travel or Duty Accommodations', type: 'textarea', rows: 2, span: 4},
      {key: 'cert_issuer_printed', label: 'Issuing Clinician Printed Name & Specialty', type: 'text', span: 2, required: true},
      {key: 'cert_issuer_license', label: 'Official Medical License / Reg #', type: 'text', required: true},
      {key: 'cert_issue_time', label: 'Issue Time', type: 'time'},
      {key: 'cert_facility_contact', label: 'Issuing Facility Direct Phone / Verification Email', type: 'text', span: 2},
      {key: 'cert_seal_applied', label: 'Official Hospital Stamp / Seal Applied & Serial Logged', type: 'checkbox', span: 2},
    ]);
    if (fields.length > 0 && !hasSectionIdOrTitle(sections, 'cert-verification', 'Official Verification')) {
      extra.push({
        id: 'cert-verification',
        title: 'Official Verification, Clinical Basis & Issuer Credentials',
        columns: 4,
        fields,
      });
    }
  } else if (!isAlreadyRichFlagship && docType !== 'NOTE' && docType !== 'CHART') {
    // ASSESSMENT & FORM
    const fields = filterNew([
      {key: 'fm_informant', label: 'Information Source / Informant', type: 'text', span: 2},
      {key: 'fm_referral_src', label: 'Referral Source / Unit', type: 'text', span: 2},
      {key: 'fm_pmh_psh', label: 'Past Medical & Surgical History', type: 'textarea', rows: 2, span: 2},
      {key: 'fm_meds_allergy', label: 'Active Medications & Allergy Reconciliation', type: 'textarea', rows: 2, span: 2},
      {key: 'fm_pain_score', label: 'Pain Score (0–10)', type: 'number'},
      {key: 'fm_fall_risk', label: 'Fall Risk Screen', type: 'select', options: ['Low', 'Moderate', 'High (Precautions Active)']},
      {key: 'fm_nutrition_risk', label: 'Nutrition / Swallow Screen', type: 'select', options: ['No Risk', 'At Risk · Consult Ordered', 'Dysphagia Precautions']},
      {key: 'fm_psych_screen', label: 'Psychosocial / Safety Screen', type: 'select', options: ['Low Risk', 'Support Needed', 'Escalated']},
      {key: 'fm_followup_date', label: 'Scheduled Reassessment / Follow-Up', type: 'date'},
      {key: 'fm_clinician_printed', label: 'Clinician Printed Name & License', type: 'text', span: 2, required: true},
      {key: 'fm_completion_time', label: 'Documentation Completion Time', type: 'time'},
    ]);
    if (fields.length > 0 && !hasSectionIdOrTitle(sections, 'form-comprehensive', 'History, Risk Screening')) {
      extra.push({
        id: 'form-comprehensive',
        title: 'Complete History, Risk Screening & Sign-Off Metadata',
        columns: 4,
        fields,
      });
    }
  }

  if (requiresCosign && existingSigCount < 2) {
    const cosignFields = filterNew([
      {key: 'cosign_attending_name', label: 'Co-Signing Attending / Supervisor Printed Name & License', type: 'text', span: 2, required: true},
      {key: 'cosign_date', label: 'Co-Sign Date', type: 'date', required: true},
      {key: 'cosign_time', label: 'Co-Sign Time', type: 'time'},
      {key: 'cosign_attending_sig', label: 'Attending / Supervisor Co-Signature', type: 'signature', span: 4, required: true},
      {key: 'cosign_attestation', label: 'Co-signer reviewed patient record, key findings, and approves this clinical document.', type: 'checkbox', span: 4},
    ]);
    if (cosignFields.length > 0 && !hasSectionIdOrTitle(sections, 'mandatory-cosign', 'Co-Signature')) {
      extra.push({
        id: 'mandatory-cosign',
        title: 'Attending / Supervisory Co-Signature Verification',
        columns: 4,
        fields: cosignFields,
      });
    }
  }

  for (const sec of extra) {
    if ((sec.columns || 4) === 4) {
      sec.fields = balanceRowSpans(sec.fields, 4);
    }
  }
  void countFields;
  return extra;
}

function buildSpecialtySection(
  deptCode: string,
  keys: Set<string>,
  sections: TemplateSection[],
): TemplateSection | null {
  const specs: Record<string, {title: string; fields: TemplateField[]}> = {
    ER: {
      title: 'Emergency Core Measures & Acuity Parameters',
      fields: [
        {key: 'sp_er_esi', label: 'ESI Acuity Level', type: 'select', options: ['ESI 1 · Resuscitation', 'ESI 2 · Emergent', 'ESI 3 · Urgent', 'ESI 4 · Less Urgent', 'ESI 5 · Non-Urgent']},
        {key: 'sp_er_arrival_mode', label: 'Arrival Mode', type: 'select', options: ['Walk-in', 'EMS / Ambulance', 'Transfer', 'Police / Escort', 'Air EMS']},
        {key: 'sp_er_time_zero', label: 'Core Measure Time Zero (Door-to-ECG/CT/Abx)', type: 'time'},
        {key: 'sp_er_gcs', label: 'GCS Total (3–15)', type: 'number'},
        {key: 'sp_er_disposition', label: 'ED Disposition', type: 'select', options: ['Discharge Home', 'Admit Ward', 'Admit ICU', 'OR Direct', 'Transfer', 'AMA', 'Deceased'], span: 2},
        {key: 'sp_er_reassess_time', label: 'Next Reassessment Due', type: 'time', span: 2},
      ],
    },
    SURG: {
      title: 'Perioperative Surgical Parameters & Safety Counts',
      fields: [
        {key: 'sp_surg_asa', label: 'ASA Physical Status', type: 'select', options: ['ASA I', 'ASA II', 'ASA III', 'ASA IV', 'ASA V', 'Emergency (E)']},
        {key: 'sp_surg_npo', label: 'NPO Since (Date / Time)', type: 'text'},
        {key: 'sp_surg_laterality', label: 'Operative Site & Laterality', type: 'select', options: ['Right', 'Left', 'Bilateral', 'Midline', 'N/A']},
        {key: 'sp_surg_ebl', label: 'Estimated Blood Loss (EBL)', type: 'number', unit: 'mL'},
        {key: 'sp_surg_wound_class', label: 'CDC Wound Classification', type: 'select', options: ['I · Clean', 'II · Clean-Contaminated', 'III · Contaminated', 'IV · Dirty/Infected']},
        {key: 'sp_surg_counts', label: 'Sponge / Needle / Instrument Count', type: 'select', options: ['Correct ×2', 'Discrepancy Resolved', 'X-Ray Ordered', 'N/A']},
        {key: 'sp_surg_implants', label: 'Implants / Devices (Type, Serial & Lot #)', type: 'text', span: 2},
        {key: 'sp_surg_specimens', label: 'Specimens / Pathology Sent & Labeling Verified', type: 'text', span: 2},
        {key: 'sp_surg_team', label: 'Surgical Team (Surgeon, Assistant, Anesthesia, Scrub, Circulator)', type: 'text', span: 2},
      ],
    },
    ANES: {
      title: 'Airway Assessment, ASA & Anesthesia Parameters',
      fields: [
        {key: 'sp_anes_asa', label: 'ASA Class', type: 'select', options: ['I', 'II', 'III', 'IV', 'V', 'E']},
        {key: 'sp_anes_mallampati', label: 'Mallampati Airway Class', type: 'select', options: ['Class I', 'Class II', 'Class III', 'Class IV']},
        {key: 'sp_anes_npo', label: 'Last Solid / Liquid Intake', type: 'text'},
        {key: 'sp_anes_dentition', label: 'Dentition / Neck ROM / Thyromental', type: 'text'},
        {key: 'sp_anes_device', label: 'Airway Device, Size & Depth', type: 'text', span: 2},
        {key: 'sp_anes_monitors', label: 'Monitors (ECG/SpO2/NIBP/EtCO2/Temp/BIS)', type: 'text', span: 2},
        {key: 'sp_anes_aldrete', label: 'PACU Aldrete Recovery Score (0–10)', type: 'number'},
        {key: 'sp_anes_fluids_ebl', label: 'IV Fluids / Blood / Urine Output', type: 'text', span: 3},
      ],
    },
    ICU: {
      title: 'Critical Care Organ-Support & ICU Liberation Metrics',
      fields: [
        {key: 'sp_icu_day', label: 'ICU Day #', type: 'number'},
        {key: 'sp_icu_vent_day', label: 'Ventilator Day #', type: 'number'},
        {key: 'sp_icu_rass', label: 'RASS Score / Target', type: 'text'},
        {key: 'sp_icu_cam', label: 'CAM-ICU Delirium Screen', type: 'select', options: ['Negative', 'Positive', 'Unable to Assess']},
        {key: 'sp_icu_vent_settings', label: 'Ventilator Mode / TV / RR / PEEP / FiO2 / Pplat', type: 'text', span: 2},
        {key: 'sp_icu_abg', label: 'Latest ABG (pH / PaCO2 / PaO2 / HCO3 / Lactate)', type: 'text', span: 2},
        {key: 'sp_icu_pressors', label: 'Vasopressors / Inotropes & Active Rates', type: 'text', span: 2},
        {key: 'sp_icu_proph', label: 'VTE / Stress Ulcer / Line Necessity Reviewed', type: 'text', span: 2},
      ],
    },
    IM: {
      title: 'Internal Medicine Inpatient Care & Prophylaxis Checks',
      fields: [
        {key: 'sp_im_source', label: 'Admission / Encounter Source', type: 'select', options: ['Emergency Dept', 'Direct Clinic Admit', 'Outside Transfer', 'Outpatient Follow-Up']},
        {key: 'sp_im_code', label: 'Code Status', type: 'select', options: ['Full Code', 'DNR', 'DNR / DNI', 'Comfort Measures']},
        {key: 'sp_im_vte', label: 'VTE Prophylaxis Order', type: 'select', options: ['Pharmacologic (LMWH/UFH)', 'Mechanical (SCDs)', 'Contraindicated / Bleeding', 'N/A (Outpatient)']},
        {key: 'sp_im_diet', label: 'Diet & Activity Order', type: 'text'},
        {key: 'sp_im_discharge_barriers', label: 'Anticipated Discharge Plan & Barriers', type: 'text', span: 4},
      ],
    },
    NURS: {
      title: 'Nursing Bedside Safety, Risk Scales & Bundle Checks',
      fields: [
        {key: 'sp_nurs_morse', label: 'Morse Fall Risk Score (0–125)', type: 'number'},
        {key: 'sp_nurs_braden', label: 'Braden Skin Score (6–23)', type: 'number'},
        {key: 'sp_nurs_pain', label: 'Pain Score (0–10) & Goal', type: 'text'},
        {key: 'sp_nurs_allergy_band', label: 'ID & Allergy Wristband Verified', type: 'select', options: ['Yes · Intact', 'Replaced', 'Missing — Escalated']},
        {key: 'sp_nurs_safety_checks', label: 'Bed Low, Brakes Locked, Call Bell in Reach & Skin Intact', type: 'text', span: 4},
      ],
    },
    CARD: {
      title: 'Cardiovascular Rhythm, Intervals & Hemodynamics',
      fields: [
        {key: 'sp_card_rhythm', label: 'Primary Rhythm / Rate', type: 'text', span: 2},
        {key: 'sp_card_intervals', label: 'PR / QRS / QT / QTc (ms)', type: 'text', span: 2},
        {key: 'sp_card_lvef', label: 'Known / Measured LVEF', type: 'number', unit: '%'},
        {key: 'sp_card_markers', label: 'Troponin / BNP / INR', type: 'text'},
        {key: 'sp_card_access', label: 'Access Site / Telemetry / Hemostasis', type: 'text', span: 2},
      ],
    },
    RESP: {
      title: 'Respiratory Mechanics, Oxygenation & Spirometry',
      fields: [
        {key: 'sp_resp_o2', label: 'O2 Device & Flow / FiO2', type: 'text'},
        {key: 'sp_resp_spo2', label: 'SpO2 at Rest / Exertion', type: 'text', unit: '%'},
        {key: 'sp_resp_abg', label: 'ABG (pH / PaCO2 / PaO2 / HCO3)', type: 'text', span: 2},
        {key: 'sp_resp_pft', label: 'FEV1 / FVC / Ratio / Peak Flow', type: 'text', span: 2},
        {key: 'sp_resp_sounds', label: 'Breath Sounds & Work of Breathing', type: 'text', span: 2},
      ],
    },
    NEUR: {
      title: 'Neurological Localization, Stroke & Seizure Metrics',
      fields: [
        {key: 'sp_neur_lkw', label: 'Last Known Well (Date / Time)', type: 'text', span: 2},
        {key: 'sp_neur_nihss', label: 'NIHSS Total Score (0–42)', type: 'number'},
        {key: 'sp_neur_gcs', label: 'GCS E / V / M & Total', type: 'text'},
        {key: 'sp_neur_pupils', label: 'Pupils / Visual Fields / Speech', type: 'text', span: 2},
        {key: 'sp_neur_motor', label: 'Motor Strength (RUE / LUE / RLE / LLE 0–5)', type: 'text', span: 2},
      ],
    },
    GAST: {
      title: 'Gastroenterology / Endoscopy Procedure Parameters',
      fields: [
        {key: 'sp_gast_npo', label: 'NPO Verified / Prep Quality (Boston Score)', type: 'text', span: 2},
        {key: 'sp_gast_scope', label: 'Endoscope / Depth / Withdrawal Time', type: 'text', span: 2},
        {key: 'sp_gast_sedation', label: 'Sedation Agents & Recovery Score', type: 'text', span: 2},
        {key: 'sp_gast_biopsy', label: 'Biopsies / Polyps / Hemostasis / Specimen Jar #', type: 'text', span: 2},
      ],
    },
    NEPH: {
      title: 'Nephrology & Dialysis Treatment Parameters',
      fields: [
        {key: 'sp_neph_dry_wt', label: 'Dry Weight', type: 'number', unit: 'kg'},
        {key: 'sp_neph_pre_wt', label: 'Pre-Session Weight', type: 'number', unit: 'kg'},
        {key: 'sp_neph_post_wt', label: 'Post-Session Weight', type: 'number', unit: 'kg'},
        {key: 'sp_neph_uf', label: 'Target / Achieved UF', type: 'text', unit: 'mL'},
        {key: 'sp_neph_access', label: 'Access (AVF / AVG / CVC) & Thrill/Bruit', type: 'text', span: 2},
        {key: 'sp_neph_rx', label: 'Dialyzer / Qb / Qd / Heparin / Bath', type: 'text', span: 2},
      ],
    },
    ENDO: {
      title: 'Endocrine & Glycemic Monitoring Parameters',
      fields: [
        {key: 'sp_endo_bg', label: 'Capillary / Serum Glucose', type: 'number', unit: 'mg/dL'},
        {key: 'sp_endo_hba1c', label: 'Latest HbA1c', type: 'number', unit: '%'},
        {key: 'sp_endo_ketones', label: 'Ketones / Anion Gap / pH', type: 'text', span: 2},
        {key: 'sp_endo_insulin', label: 'Insulin Regimen (Basal / Bolus / Correction)', type: 'text', span: 2},
        {key: 'sp_endo_hypo', label: 'Hypoglycemia Episodes & Foot/Eye Screen', type: 'text', span: 2},
      ],
    },
    ONCO: {
      title: 'Oncology Staging, BSA & Cytotoxic Safety Parameters',
      fields: [
        {key: 'sp_onco_stage', label: 'Primary Site, Histology & TNM Stage', type: 'text', span: 2},
        {key: 'sp_onco_ecog', label: 'ECOG Performance Status', type: 'select', options: ['0', '1', '2', '3', '4']},
        {key: 'sp_onco_bsa', label: 'Body Surface Area (BSA)', type: 'number', unit: 'm²'},
        {key: 'sp_onco_regimen', label: 'Regimen / Cycle # / Day #', type: 'text', span: 2},
        {key: 'sp_onco_labs', label: 'ANC / Platelets / Renal & Hepatic Hold Check', type: 'text', span: 2},
      ],
    },
    ID: {
      title: 'Infection Control, Microbiology & Stewardship Data',
      fields: [
        {key: 'sp_id_isolation', label: 'Isolation Precautions & PPE', type: 'select', options: ['Standard', 'Contact', 'Droplet', 'Airborne', 'Enhanced / Protective']},
        {key: 'sp_id_onset', label: 'Infection Onset / Source', type: 'text'},
        {key: 'sp_id_cultures', label: 'Cultures & Sensitivities (Blood / Urine / Wound / PCR)', type: 'text', span: 2},
        {key: 'sp_id_abx', label: 'Antimicrobial Agent(s), Start Date, Day # & Planned Stop', type: 'text', span: 4},
      ],
    },
    PEDS: {
      title: 'Pediatric Guardian, Weight-Based Dosing & Growth Metrics',
      fields: [
        {key: 'sp_peds_guardian', label: 'Parent / Legal Guardian Name & Phone', type: 'text', span: 2},
        {key: 'sp_peds_wt', label: 'Exact Dosing Weight', type: 'number', unit: 'kg'},
        {key: 'sp_peds_ht', label: 'Length / Height', type: 'number', unit: 'cm'},
        {key: 'sp_peds_hc', label: 'Head Circumference (if <3 yrs)', type: 'number', unit: 'cm'},
        {key: 'sp_peds_pct', label: 'Growth Percentile (WHO / CDC)', type: 'text'},
        {key: 'sp_peds_imm', label: 'Immunization Status / Catch-Up Check', type: 'text', span: 2},
      ],
    },
    OBGYN: {
      title: 'Obstetric & Gynecologic Baseline Parameters',
      fields: [
        {key: 'sp_ob_gp', label: 'Gravida / Para (G_P____)', type: 'text'},
        {key: 'sp_ob_lmp_edd', label: 'LMP / EDD / Gestational Age', type: 'text', span: 2},
        {key: 'sp_ob_rh_gbs', label: 'Blood Type / Rh / GBS Status', type: 'text'},
        {key: 'sp_ob_fundal_fhr', label: 'Fundal Height (cm) / FHR (bpm)', type: 'text', span: 2},
        {key: 'sp_ob_rom', label: 'Presentation / Membranes / ROM Time', type: 'text', span: 2},
      ],
    },
    ORTHO: {
      title: 'Orthopedic Mobility, Laterality & Neurovascular CMS Check',
      fields: [
        {key: 'sp_ortho_side', label: 'Affected Site & Laterality', type: 'select', options: ['Right', 'Left', 'Bilateral', 'Spine / Axial']},
        {key: 'sp_ortho_wb', label: 'Weight-Bearing Status', type: 'select', options: ['Full WB', 'WBAT', 'Partial WB', 'Toe-Touch WB', 'Non-WB']},
        {key: 'sp_ortho_device', label: 'Assistive Device / Immobilizer', type: 'text', span: 2},
        {key: 'sp_ortho_cms', label: 'Neurovascular CMS (Pulses, Cap Refill, Motor, Sensory)', type: 'text', span: 2},
        {key: 'sp_ortho_rom', label: 'ROM / Strength (0–5) / Surgical Precautions', type: 'text', span: 2},
      ],
    },
    PSYCH: {
      title: 'Mental Status Exam & Behavioral Safety Screening',
      fields: [
        {key: 'sp_psy_legal', label: 'Admission / Legal Status', type: 'select', options: ['Voluntary', 'Involuntary Hold', 'Court Ordered', 'Outpatient']},
        {key: 'sp_psy_cssrs', label: 'Suicide Risk (C-SSRS)', type: 'select', options: ['Low / None', 'Moderate', 'High (1:1 Sitter)']},
        {key: 'sp_psy_violence', label: 'Violence / Agitation Risk', type: 'select', options: ['Low', 'Moderate', 'High']},
        {key: 'sp_psy_sud', label: 'Substance Use Screen', type: 'select', options: ['Negative', 'Positive (Specify)', 'Declined']},
        {key: 'sp_psy_mse', label: 'MSE (Appearance, Mood, Affect, Speech, Thought, Perceptions, Insight)', type: 'textarea', rows: 2, span: 4},
      ],
    },
    ENT: {
      title: 'ENT, Dental & Ophthalmology Specialty Metrics',
      fields: [
        {key: 'sp_ent_side', label: 'Laterality / Site / Tooth #', type: 'text', span: 2},
        {key: 'sp_ent_metric', label: 'Visual Acuity / IOP / Audiometry / Airway Score', type: 'text', span: 2},
        {key: 'sp_ent_anes', label: 'Topical / Local Anesthetic & Dose', type: 'text', span: 2},
        {key: 'sp_ent_post', label: 'Hemostasis / Dressing / Post-Care Instructions', type: 'text', span: 2},
      ],
    },
    LAB: {
      title: 'Laboratory Specimen Integrity & Chain of Custody',
      fields: [
        {key: 'sp_lab_accession', label: 'Accession / Barcode ID', type: 'text', span: 2},
        {key: 'sp_lab_container', label: 'Container / Tube Type & Volume', type: 'text', span: 2},
        {key: 'sp_lab_collected_by', label: 'Collected By (Name & Time)', type: 'text', span: 2},
        {key: 'sp_lab_integrity', label: 'Transport Temp / Seal / Adequacy Check', type: 'select', options: ['Intact · Acceptable', 'On Ice · Verified', 'Hemolyzed / Compromised', 'Rejected'], span: 2},
      ],
    },
    RAD: {
      title: 'Radiology Safety, Contrast & Dose Tracking',
      fields: [
        {key: 'sp_rad_modality', label: 'Modality & Body Region / Views', type: 'text', span: 2},
        {key: 'sp_rad_contrast', label: 'Contrast Type / Volume / Route', type: 'text'},
        {key: 'sp_rad_egfr', label: 'Latest eGFR / Creatinine', type: 'text'},
        {key: 'sp_rad_preg', label: 'Pregnancy Screen', type: 'select', options: ['N/A', 'Negative', 'Positive', 'Pending']},
        {key: 'sp_rad_mri', label: 'MRI Implant / Ferromagnetic Check', type: 'select', options: ['Cleared Safe', 'N/A (Non-MRI)', 'Hold — Review Required']},
        {key: 'sp_rad_dose', label: 'Radiation Dose (CTDIvol / DLP / kVp)', type: 'text', span: 2},
      ],
    },
    PHARM: {
      title: 'Pharmacy Quality, Cold-Chain & High-Alert Verification',
      fields: [
        {key: 'sp_ph_lot', label: 'Lot / Batch Number & Expiry Date', type: 'text', span: 2},
        {key: 'sp_ph_storage', label: 'Storage Temp / Cold-Chain Verified', type: 'text'},
        {key: 'sp_ph_high_alert', label: 'High-Alert Independent Double-Check', type: 'select', options: ['Verified by 2 Staff', 'Not High-Alert', 'Pending']},
        {key: 'sp_ph_adr', label: 'ADR / Interaction / Counseling Action', type: 'text', span: 4},
      ],
    },
    ADMIN: {
      title: 'Governance, Legal Compliance & Tracking Metadata',
      fields: [
        {key: 'sp_adm_ref', label: 'Case / Reference / Serial No.', type: 'text', span: 2},
        {key: 'sp_adm_id_verify', label: 'Identity / Authority Verified', type: 'text', span: 2},
        {key: 'sp_adm_retention', label: 'Retention / Privacy Classification', type: 'select', options: ['Standard Clinical (10y)', 'Statutory Legal (20y)', 'Confidential Quality Review', 'Public Verification Copy'], span: 2},
        {key: 'sp_adm_deadline', label: 'Response / Regulatory Deadline', type: 'date', span: 2},
      ],
    },
  };

  const spec = specs[deptCode];
  if (!spec) return null;
  if (hasSectionIdOrTitle(sections, `spec-${deptCode.toLowerCase()}`, spec.title)) return null;

  const labels = existingLabels(sections);
  const filtered = spec.fields
    .filter((f) => {
      if (keys.has(f.key)) return false;
      const nl = String(f.label || '').trim().toLowerCase();
      if (nl && labels.has(nl)) return false;
      keys.add(f.key);
      if (nl) labels.add(nl);
      return true;
    });
  const filteredKeys = new Set(filtered.map((f) => f.key));
  const balanced: TemplateField[] = filtered.map((f): TemplateField => {
    if (f.key === 'sp_surg_npo' && !filteredKeys.has('sp_surg_asa')) return {...f, span: 2};
    if (f.key === 'sp_ob_rh_gbs' && !filteredKeys.has('sp_ob_gp')) return {...f, span: 2};
    if (f.key === 'sp_icu_abg' && !filteredKeys.has('sp_icu_vent_settings')) return {...f, span: 4};
    if (f.key === 'sp_icu_proph' && !filteredKeys.has('sp_icu_day') && !filteredKeys.has('sp_icu_vent_day')) return {...f, span: 4};
    if (f.key === 'sp_ortho_device' && (!filteredKeys.has('sp_ortho_wb') || !filteredKeys.has('sp_ortho_side'))) return {...f, span: 3};
    return f;
  });
  if (balanced.length === 0) return null;

  return {
    id: `spec-${deptCode.toLowerCase()}`,
    title: spec.title,
    columns: 4,
    fields: balanced,
  };
}

function normalizeSignatureSections(sections: TemplateSection[]): TemplateSection[] {
  const balance4 = (fields: TemplateField[]): TemplateField[] => {
    const out: TemplateField[] = fields.map((x) => ({...x}));
    let i = 0;
    while (i < out.length) {
      const rowStart = i;
      let sum = 0;
      while (i < out.length) {
        const sp = Math.min(4, out[i].span || 1);
        if (sum + sp > 4) break;
        sum += sp;
        i++;
        if (sum === 4) break;
      }
      if (sum > 0 && sum < 4 && i > rowStart) {
        const lastIdx = i - 1;
        const lastSpan = Math.min(4, out[lastIdx].span || 1);
        out[lastIdx] = {
          ...out[lastIdx],
          span: Math.min(4, lastSpan + (4 - sum)) as 1 | 2 | 3 | 4,
        };
      }
    }
    return out;
  };

  return sections.map((sec) => {
    const cols = sec.columns || 4;
    if (cols < 3) return sec;
    const hasNarrowSig = sec.fields.some((f) => f.type === 'signature' && (f.span || 1) === 1);
    if (!hasNarrowSig) return sec;

    if (sec.fields.every((f) => f.type === 'signature')) {
      const sigs = sec.fields.map((f, idx) => ({
        ...f,
        span: (sec.fields.length % 2 === 1 && idx === sec.fields.length - 1 ? 2 : 1) as 1 | 2,
      }));
      return {...sec, columns: 2, fields: sigs};
    }

    const mapped = sec.fields.map((f): TemplateField => {
      const sp = f.span || 1;
      if (f.type === 'signature') {
        return {...f, span: (sp >= cols ? 4 : Math.max(2, sp)) as 1 | 2 | 3 | 4};
      }
      if (cols === 3) {
        return {...f, span: (sp >= 3 ? 4 : sp === 2 ? 3 : 1) as 1 | 2 | 3 | 4};
      }
      return {...f, span: Math.min(4, sp) as 1 | 2 | 3 | 4};
    });
    return {
      ...sec,
      columns: 4,
      fields: balance4(mapped),
    };
  });
}

function insertAdditionsBeforeTrailingSignatures(
  sections: TemplateSection[],
  additions: TemplateSection[],
): TemplateSection[] {
  if (additions.length === 0) return sections;
  const cosignAdditions = additions.filter((s) => s.id === 'mandatory-cosign');
  const bodyAdditions = additions.filter((s) => s.id !== 'mandatory-cosign');

  let insertIdx = sections.length;
  while (
    insertIdx > 0 &&
    sections[insertIdx - 1].fields.some((f) => f.type === 'signature')
  ) {
    insertIdx--;
  }

  return [
    ...sections.slice(0, insertIdx),
    ...bodyAdditions,
    ...sections.slice(insertIdx),
    ...cosignAdditions,
  ];
}

export function enrichTemplateSchema(tpl: SeedTemplate): TemplateSchema {
  const sections: TemplateSection[] = tpl.schemaJson.sections.map((s) => ({
    ...s,
    fields: [...s.fields],
  }));
  const keys = existingKeys(sections);
  const labels = existingLabels(sections);

  // Guarantee complete patient banner fields if patient-ident exists
  const banner = sections.find((s) => s.id === 'patient-ident' || s.id === 'patient-header');
  if (banner) {
    const bannerCandidates: TemplateField[] = [
      {key: 'patient_name', label: 'Patient Full Legal Name', type: 'text', required: true, span: 2},
      {key: 'patient_mrn', label: 'Medical Record Number (MRN)', type: 'text', required: true},
      {key: 'patient_dob', label: 'Date of Birth', type: 'date', required: true},
      {key: 'allergies', label: 'Known Allergies & Reaction', type: 'text', span: 2},
    ];
    appendMissingFields(
      banner,
      bannerCandidates.filter((f) => !labels.has(f.label.toLowerCase())),
      keys,
    );
  }

  // Only inject specialty section if not already well-covered by a rich handcrafted template
  const currentNonBannerCount = sections
    .filter((s) => s.id !== 'patient-ident' && s.id !== 'patient-header')
    .reduce((acc, s) => acc + s.fields.length, 0);

  const additions: TemplateSection[] = [];

  if (currentNonBannerCount < 24 || tpl.code.match(/-[A-Z]{3}-1\d\d$/)) {
    const specSection = buildSpecialtySection(tpl.departmentCode, keys, sections);
    if (specSection) {
      additions.push(specSection);
    }
  }

  const typeSections = buildTypeMandatorySections(
    tpl.documentType,
    tpl.requiresCosign,
    keys,
    [...sections, ...additions],
  );
  additions.push(...typeSections);

  const totalAfter = [...sections, ...additions].reduce((a, s) => a + s.fields.length, 0);
  if (totalAfter < 32 && !hasSectionIdOrTitle([...sections, ...additions], 'clinical-continuity-audit', 'Continuity, Escalation')) {
    const addLabelSafe = (fields: TemplateField[]): TemplateField[] =>
      fields.filter((f) => {
        if (keys.has(f.key)) return false;
        const nl = f.label.trim().toLowerCase();
        if (labels.has(nl)) return false;
        keys.add(f.key);
        labels.add(nl);
        return true;
      });
    const contFields = addLabelSafe([
      {key: 'cont_unit_loc', label: 'Primary Unit / Ward / Suite Verification', type: 'text', span: 2, required: true},
      {key: 'cont_acuity_tier', label: 'Acuity / Priority Stratification', type: 'select', options: ['Routine / Standard', 'Elevated Watch', 'High Priority / Urgent', 'Critical Escalation'], span: 2, required: true},
      {key: 'cont_escalated_to', label: 'Escalation Physician / Supervisor Notified', type: 'text', span: 2},
      {key: 'cont_escalated_time', label: 'Notification Date & Time', type: 'text', span: 2},
      {key: 'cont_handoff_notes', label: 'Continuity of Care, Exception Handling & Audit Remarks', type: 'textarea', rows: 2, span: 4},
      {key: 'cont_ipc_verified', label: 'Infection prevention, equipment readiness & two-identifier safety checks verified', type: 'checkbox', span: 2},
      {key: 'cont_audit_complete', label: 'All mandatory clinical fields, timestamps & signatures reviewed prior to lock', type: 'checkbox', span: 2},
    ]);
    if (contFields.length >= 2 && contFields.length % 2 === 0) {
      additions.push({
        id: 'clinical-continuity-audit',
        title: 'Continuity, Escalation & Quality Completeness Verification',
        columns: 4,
        fields: contFields,
      });
    }
  }

  return {
    ...tpl.schemaJson,
    sections: normalizeSignatureSections(
      insertAdditionsBeforeTrailingSignatures(sections, additions),
    ),
  };
}

function enrichOpsGovernanceTemplate(tpl: SeedTemplate): TemplateSchema {
  const sections: TemplateSection[] = tpl.schemaJson.sections.map((s) => ({
    ...s,
    fields: [...s.fields],
  }));
  const keys = existingKeys(sections);
  const labels = existingLabels(sections);
  const additions: TemplateSection[] = [];

  const filterOps = (fields: TemplateField[]): TemplateField[] =>
    fields.filter((f) => {
      if (keys.has(f.key)) return false;
      const nl = f.label.trim().toLowerCase();
      if (labels.has(nl)) return false;
      keys.add(f.key);
      labels.add(nl);
      return true;
    });

  const currentCount = sections.reduce((acc, s) => acc + s.fields.length, 0);
  if (currentCount < 32 && !hasSectionIdOrTitle(sections, 'ops-governance-audit', 'Operational Governance')) {
    const opsFields = filterOps([
      {key: 'ops_cost_center', label: 'Cost Center / Operational Unit Code', type: 'text', span: 2},
      {key: 'ops_fiscal_quarter', label: 'Fiscal Year / Audit Period', type: 'text', span: 2, placeholder: 'FY 2026'},
      {key: 'ops_regulatory_std', label: 'Applicable Standard (JCI / ISO / OSHA / Statutory)', type: 'text', span: 2},
      {key: 'ops_risk_rating', label: 'Operational Risk Classification', type: 'select', options: ['Low / Routine', 'Moderate — Scheduled Review', 'High — Immediate Mitigation', 'Critical Safety Hold'], span: 2},
      {key: 'ops_capa_owner', label: 'CAPA / Follow-Up Accountable Owner', type: 'text', span: 2},
      {key: 'ops_capa_due', label: 'Target Resolution / Archive Date', type: 'date', span: 2},
      {key: 'ops_retention_years', label: 'Mandatory Archive Retention Period', type: 'select', options: ['5 Years (Standard Operational)', '10 Years (Finance / Procurement)', '15 Years (Clinical Equipment / Cold Chain)', '30 Years (Statutory / Personnel)'], span: 2},
      {key: 'ops_audit_ref', label: 'Supporting Batch / Approval Ticket Reference', type: 'text', span: 2},
      {key: 'ops_audit_notes', label: 'Supporting Evidence, Exception Log & Verification Remarks', type: 'textarea', rows: 2, span: 4},
      {key: 'ops_chk_docs', label: 'All required invoices, packing slips, calibration certificates & receipts attached', type: 'checklist_row', span: 4},
      {key: 'ops_chk_segregation', label: 'Segregation of duties verified (initiator is independent from final authorizer)', type: 'checklist_row', span: 4},
      {key: 'ops_chk_budget', label: 'Budget line / inventory par tolerance / regulatory threshold confirmed within limit', type: 'checklist_row', span: 4},
      {key: 'ops_chk_escalation', label: 'Variances, defects or overdue CAPA items escalated to supervising director', type: 'checklist_row', span: 4},
      {key: 'ops_policy_chk', label: 'Verified compliance with hospital SOP, segregation of duties & retention schedule', type: 'checkbox', span: 2},
      {key: 'ops_archive_chk', label: 'Electronic DMS archival & backup audit trail reference confirmed', type: 'checkbox', span: 2},
    ]);
    if (opsFields.length > 0) {
      additions.push({
        id: 'ops-governance-audit',
        title: 'Operational Governance, Risk Rating & Compliance Verification',
        columns: 4,
        fields: opsFields,
      });
    }
  }

  const existingSigCount = sections.reduce(
    (acc, s) => acc + s.fields.filter((f) => f.type === 'signature').length,
    0,
  );
  if (tpl.requiresCosign && existingSigCount < 2 && !hasSectionIdOrTitle(sections, 'mandatory-cosign', 'Co-Signature')) {
    const cosignFields = filterOps([
      {key: 'cosign_attending_name', label: 'Supervisory Reviewer Printed Name & Role', type: 'text', span: 2, required: true},
      {key: 'cosign_date', label: 'Supervisor Review Date', type: 'date', span: 2, required: true},
      {key: 'cosign_attending_sig', label: 'Supervisory Co-Signature', type: 'signature', span: 4, required: true},
      {key: 'cosign_attestation', label: 'Supervisor audited supporting evidence, tolerances, and approves this operational record.', type: 'checkbox', span: 4},
    ]);
    if (cosignFields.length > 0) {
      additions.push({
        id: 'mandatory-cosign',
        title: 'Supervisory Audit & Co-Signature Verification',
        columns: 4,
        fields: cosignFields,
      });
    }
  }

  return {
    ...tpl.schemaJson,
    sections: normalizeSignatureSections(
      insertAdditionsBeforeTrailingSignatures(sections, additions),
    ),
  };
}

export function enrichAllTemplates(templates: SeedTemplate[]): SeedTemplate[] {
  return templates.map((tpl) => {
    if (
      tpl.departmentCode === 'HR' ||
      tpl.departmentCode === 'INV' ||
      tpl.departmentCode === 'FIN' ||
      tpl.departmentCode === 'FAC' ||
      tpl.departmentCode === 'IT'
    ) {
      return tpl;
    }
    return {
      ...tpl,
      schemaJson: enrichTemplateSchema(tpl),
    };
  });
}

const SKIP_UNIVERSAL_ENRICH_CODES = new Set([
  'NURS-REG-HOSP-01',
  'NOTES-REG-CONS-01',
  'IM-CHART-MASTER-01',
  'NURS-ROUND-WARD-01',
  'NURS-HUDDLE-WARD-01',
  'NOTES-ROUND-MDR-01',
  'NURS-TRANS-001',
  'PHARM-CTRL-001',
]);

export function enrichAllCatalogTemplates(templates: SeedTemplate[]): SeedTemplate[] {
  return templates.map((tpl) => {
    if (
      SKIP_UNIVERSAL_ENRICH_CODES.has(tpl.code) ||
      tpl.code.startsWith('EDC-') ||
      tpl.code.startsWith('ETMF-') ||
      tpl.pageSize === 'THERMAL_80' ||
      tpl.pageSize === 'THERMAL_58' ||
      tpl.pageSize === 'A6' ||
      tpl.pageSize === 'A5'
    ) {
      return tpl;
    }

    if (
      tpl.departmentCode === 'HR' ||
      tpl.departmentCode === 'INV' ||
      tpl.departmentCode === 'FIN' ||
      tpl.departmentCode === 'FAC' ||
      tpl.departmentCode === 'IT'
    ) {
      return {
        ...tpl,
        schemaJson: enrichOpsGovernanceTemplate(tpl),
      };
    }

    return {
      ...tpl,
      schemaJson: enrichTemplateSchema(tpl),
    };
  });
}
