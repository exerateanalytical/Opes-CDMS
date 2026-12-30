import type {TemplateField, TemplateSection} from '../shared/types.ts';

const f = (
  key: string,
  label: string,
  type: TemplateField['type'] = 'text',
  extra: Partial<TemplateField> = {},
): TemplateField => ({key, label, type, ...extra});

const tbl = (
  key: string,
  label: string,
  tableHeaders: [string, string, string, string, string],
  helperText?: string,
): TemplateField => ({
  key,
  label,
  type: 'items_table',
  span: 4,
  tableHeaders,
  ...(helperText ? {helperText} : {}),
});

/**
 * Second-pass deep completion layer ensuring EVERY SINGLE ONE of the 88
 * EDC (40) & eTMF (48) forms has:
 *  - Zero pipe-delimited fake-table textareas
 *  - At least 1 structured 5-column `items_table` log/checklist/matrix
 *  - At least 14+ authentic, form-specific body fields (zero filler)
 *  - Complete ICH-GCP E6(R3), 21 CFR Part 11, CDISC SDTM/CDASH & DIA TMF v3.3.1 coverage
 */
export const RESEARCH_DEEP_FILL_SECTIONS: Record<string, TemplateSection[]> = {
  // ─── EDC Forms Needing Tables or Deeper Body Field Coverage ────────────────
  'EDC-CRF-004': [
    {
      id: 'dm-locator-contacts',
      title: 'Confidential Site Locator & Baseline Household Factors (CDISC SC)',
      columns: 4,
      fields: [
        f('dm_household_size', 'Household Size (People)', 'number'),
        f('dm_urban_travel_min', 'Travel Time to Clinic', 'number', {unit: 'min'}),
        f('dm_water_sanitation', 'Primary Water / Sanitation Access', 'select', {options: ['Piped / Safe Improved', 'Protected Well / Borehole', 'Unimproved / Surface', 'Not Collected'], span: 2}),
        tbl('dm_contacts_table', 'Authorized Follow-Up & Emergency Contact Preferences (Site Confidential)', [
          'Contact Type (Primary / Backup / CHW)',
          'Relationship',
          'Preferred Channel (Call / SMS / Visit)',
          'Best Time Window',
          'Consent to Contact (Y/N)',
        ]),
      ],
    },
  ],
  'EDC-CRF-011': [
    {
      id: 'lb-ua-structured-table',
      title: 'Structured Urinalysis, Pregnancy & Serology Results Table (CDISC LB)',
      columns: 4,
      fields: [
        f('ser_confirmatory_done', 'Confirmatory Assay Performed (if Reactive)?', 'select', {options: ['Not Applicable', 'Yes — Positive Confirmed', 'Yes — Indeterminate / Repeat', 'Pending Central Lab'], span: 2}),
        f('preg_repeat_required', 'Scheduled Repeat β-hCG Required Before Next Dose?', 'select', {options: ['Not Applicable', 'Yes — Every Visit / Cycle', 'No'], span: 2}),
        tbl('lb_ua_serology_table', 'Urinalysis, β-hCG & Infectious Serology Structured Results', [
          'Test / Assay (LOINC)',
          'Specimen Matrix',
          'Collection Date',
          'Result / Cutoff / Unit',
          'CS/NCS & Action Taken',
        ]),
      ],
    },
  ],
  'EDC-CRF-012': [
    {
      id: 'pc-bioanalytical-qc',
      title: 'Bioanalytical Chain-of-Custody & Protocol Window Deviations (CDISC PC)',
      columns: 4,
      fields: [
        f('pc_meal_end_time', 'Standardized Meal Finish Time (if Fed)', 'time'),
        f('pc_dose_route_ref', 'Linked IP Dose Route & Formulation', 'text'),
        f('pc_tube_type', 'Collection Tube Type & Additive', 'select', {options: ['K2-EDTA Purple', 'Lithium Heparin Green', 'Serum SST Gold', 'Plain Red', 'Sodium Citrate Blue', 'DBS Filter Card']}),
        f('pc_tube_lot_exp', 'Tube Lot & Expiry Date', 'text'),
        f('pc_window_dev_count', 'Timepoints Drawn Outside Protocol Window', 'number'),
        f('pc_temp_transfer', 'Dry-Ice / Cold-Box Transfer Temp (°C)', 'text'),
        f('pc_lab_ship_manifest', 'Central Bioanalytical Manifest Ref', 'text', {span: 2}),
      ],
    },
  ],
  'EDC-CRF-014': [
    {
      id: 'vac-safety-followup',
      title: 'Post-Vaccination Anaphylaxis Kit, Concomitant Meds & Immune Sample Check',
      columns: 4,
      fields: [
        f('vac_admin_by', 'Vaccinator Name & Credentials', 'text', {span: 2, required: true}),
        f('vac_time_given', 'Exact Time Administered (HH:MM)', 'time', {required: true}),
        f('vac_epinephrine_ready', 'Emergency Anaphylaxis Kit Immediately Available', 'checkbox'),
        f('vac_diary_returned', '7-Day Subject Diary Card Returned & Reviewed?', 'select', {options: ['Yes — Verified Complete', 'Pending Day 7 Visit', 'Lost — Verbal Recall Documented'], span: 2}),
        f('vac_max_fever_c', 'Peak Fever Recorded During Days 0–7', 'number', {unit: '°C'}),
        f('vac_fever_onset_day', 'Fever Onset Day (D0–D7)', 'text'),
      ],
    },
  ],
  'EDC-CRF-015': [
    {
      id: 'cm-safety-review',
      title: 'Pharmacist / Investigator Drug-Drug Interaction & Prohibited-Med Check',
      columns: 4,
      fields: [
        f('cm_ddi_screened', 'Screened for Strong CYP / QTc / IP Drug-Drug Interactions?', 'select', {options: ['Yes — No Interaction Found', 'Yes — Potential Interaction Noted', 'Not Applicable'], span: 2, required: true}),
        f('cm_dose_changed_count', 'Concomitant Meds Started/Modified Post-Baseline', 'number'),
        f('cm_ongoing_count', 'Total Ongoing Concomitant Meds at Visit', 'number'),
        f('cm_vaccine_recent', 'Non-Study Vaccine Received Within 30 Days?', 'select', {options: ['No', 'Yes — Documented in Table'], span: 2}),
        f('cm_transfusion_flag', 'Blood / Immunoglobulin Product Within 90 Days?', 'select', {options: ['No', 'Yes — Link PR eCRF'], span: 2}),
        f('cm_reviewer_notes', 'Investigator Medication Reconciliation & Clinical Notes', 'textarea', {rows: 2, span: 4}),
      ],
    },
  ],
  'EDC-CRF-018': [
    {
      id: 'preg-prenatal-details',
      title: 'Prenatal Ultrasound, Screening Labs & Partner Exposure Verification',
      columns: 4,
      fields: [
        f('preg_confirmed_date', 'Date Pregnancy Confirmed (β-hCG / Ultrasound)', 'date', {required: true}),
        f('preg_us_ga_weeks', 'Dating Ultrasound Gestational Age (Weeks)', 'number', {unit: 'wk'}),
        f('preg_fetal_heartbeat', 'Fetal Cardiac Activity Confirmed?', 'select', {options: ['Yes', 'Not Yet Visualized', 'No', 'N/A']}),
        f('preg_prenatal_care', 'Referred to Routine Obstetrics / ANC Care?', 'select', {options: ['Yes — Active ANC', 'Declined', 'Pending']}),
        f('preg_concom_teratogens', 'Other Potential Teratogen / Alcohol / Illness Exposure?', 'text', {span: 2}),
        f('preg_irb_sponsor_dt', 'Date Pregnancy Report Filed With Sponsor PV (≤24h)', 'date', {span: 2}),
      ],
    },
  ],
  'EDC-CRF-019': [
    {
      id: 'unsch-disposition',
      title: 'Unscheduled Encounter Clinical History, Exam & Disposition Plan',
      columns: 4,
      fields: [
        f('unsch_chief_complaint', 'Presenting Chief Complaint / Symptoms', 'text', {span: 2, required: true}),
        f('unsch_exam_findings', 'Targeted Physical Exam Abnormalities', 'text', {span: 2}),
        f('unsch_sae_screen', 'Meets Serious Adverse Event (SAE) Criteria?', 'select', {options: ['No', 'Yes — File EDC-CRF-017 Within 24h'], span: 2, required: true}),
        f('unsch_next_visit', 'Next Scheduled Protocol Visit Date / Plan', 'date', {span: 2}),
      ],
    },
  ],
  'EDC-CRF-020': [
    {
      id: 'eff-supporting-evidence',
      title: 'Confounding Factors, Intercurrent Events & Central Source Confirmation',
      columns: 4,
      fields: [
        f('eff_rescue_used', 'Any Rescue / Prohibited Therapy Affecting Endpoint?', 'select', {options: ['No', 'Yes — Flag Sensitivity Analysis'], span: 2}),
        f('eff_compliance_ok', 'Subject Met Minimum IP Adherence Threshold?', 'select', {options: ['Yes', 'No — Document Deviation'], span: 2}),
        f('eff_evaluable_pop', 'Investigator Assessment of Evaluability', 'select', {options: ['ITT & Per-Protocol Evaluable', 'ITT Only (Major Deviation)', 'Non-Evaluable / Missing'], span: 2}),
        f('eff_central_lab_ref', 'Central Lab / Core Imaging Confirmation ID', 'text', {span: 2}),
      ],
    },
  ],
  'EDC-CRF-021': [
    {
      id: 'mal-parasitology-qa',
      title: 'Microscopy Staining QC, Fever Clearance & Hemoglobin Drop Assessment',
      columns: 4,
      fields: [
        f('mal_fever_cleared_hrs', 'Time to Sustained Fever Clearance (Hours)', 'number', {unit: 'hrs'}),
        f('mal_para_cleared_hrs', 'Time to Parasite Clearance (Hours)', 'number', {unit: 'hrs'}),
        f('mal_slide_id', 'Giemsa Blood Smear Slide Barcode ID', 'text'),
        f('mal_hb_drop_gt2', 'Hemoglobin Drop >2.0 g/dL From Day 0?', 'select', {options: ['No', 'Yes — Evaluate Hemolysis / AE']}),
        f('mal_gametocyte_day', 'Gametocytes Present on Day 7/14/28?', 'select', {options: ['No', 'Yes — Count Entered in Table'], span: 2}),
        f('mal_severe_signs', 'Any WHO Severe Malaria Danger Signs Developed?', 'select', {options: ['No', 'Yes — Admit & File SAE'], span: 2}),
      ],
    },
  ],
  'EDC-CRF-022': [
    {
      id: 'isaric-clinical-severity',
      title: 'Organ Failure Scores, Lab Inflammatory Markers & Isolation Exit',
      columns: 4,
      fields: [
        f('outbreak_sofa_score', 'Baseline / Peak SOFA Score (0–24)', 'number'),
        f('outbreak_crp_ferritin', 'CRP / Ferritin / D-Dimer Peak Values', 'text'),
        f('outbreak_neg_pcr_date', 'Date of First Negative Confirmatory PCR', 'date'),
        f('outbreak_discharge_safe', 'Met National IPC Isolation Release Criteria?', 'select', {options: ['Yes', 'Still Isolated', 'N/A — Deceased']}),
        f('outbreak_contact_trace', 'Public Health Contact Tracing Notified (IDSR)?', 'select', {options: ['Yes — Reported', 'Not Required'], span: 2}),
        f('outbreak_sequelae', 'Post-Acute Sequelae / Organ Dysfunction at Discharge', 'text', {span: 2}),
      ],
    },
  ],
  'EDC-CRF-024': [
    {
      id: 'pro-recall-longitudinal',
      title: 'Symptom Burden, Caregiver Assistance & Longitudinal PRO Score History',
      columns: 4,
      fields: [
        f('pro_recall_period', 'Protocol Recall Period Confirmed ("Your Health Today")', 'checkbox', {span: 2}),
        f('pro_caregiver_present', 'Was a Caregiver / Family Member Assisting?', 'select', {options: ['No — Independent', 'Yes — Read Only (No Prompting)', 'Yes — Proxy'], span: 2}),
        f('pro_work_days_lost', 'Days Unable to Work / School Since Last Visit', 'number', {unit: 'days'}),
        f('pro_sleep_quality', 'Overall Sleep Quality (Past 7 Days)', 'select', {options: ['Very Good', 'Good', 'Fair', 'Poor', 'Very Poor']}),
        f('pro_global_change', 'Patient Global Impression of Change (PGIC)', 'select', {options: ['Much Better', 'Somewhat Better', 'No Change', 'Somewhat Worse', 'Much Worse'], span: 2}),
        tbl('pro_history_table', 'Longitudinal EQ-5D-5L & VAS Score Progression Table', [
          'Visit (Baseline / D7 / D28 / EOS)',
          'Date & Time Completed',
          'Mode & Language',
          '5-Digit Profile / Utility Index',
          'VAS (/100) & Change vs Baseline',
        ]),
      ],
    },
  ],
  'EDC-CRF-026': [
    {
      id: 'hosp-clinical-course',
      title: 'Discharge Diagnoses, Vasopressor / RRT Use & Length of Stay Metrics',
      columns: 4,
      fields: [
        f('hosp_total_los_days', 'Total Hospital Length of Stay (Days)', 'number', {unit: 'days'}),
        f('hosp_vasopressor_days', 'Vasopressor / Inotrope Days', 'number', {unit: 'days'}),
        f('hosp_rrt_days', 'Dialysis / CRRT Days', 'number', {unit: 'days'}),
        f('hosp_readmission_30d', '30-Day Unplanned Readmission?', 'select', {options: ['No', 'Yes — New Form Required', 'N/A']}),
        f('hosp_primary_icd10', 'Primary Discharge Diagnosis (ICD-10 Code)', 'text', {span: 2}),
        f('hosp_nosocomial_inf', 'Hospital-Acquired / Nosocomial Infection Occurred?', 'select', {options: ['No', 'Yes — Link AE/SAE'], span: 2}),
      ],
    },
  ],
  'EDC-CRF-027': [
    {
      id: 'ds-eos-final-checks',
      title: 'End-of-Study Final Safety, Record Archival & Future Contact Checks',
      columns: 4,
      fields: [
        f('ds_eos_visit_date', 'Actual End-of-Study Visit Date', 'date'),
        f('ds_total_doses_rec', 'Total Protocol Doses Received', 'number'),
        f('ds_all_ae_resolved', 'All AEs/SAEs Followed to Resolution or Stabilization?', 'select', {options: ['Yes', 'No — Ongoing Safety Follow-Up'], span: 2}),
        f('ds_future_data_use', 'Consent Retained for De-Identified Future Research?', 'select', {options: ['Yes', 'No — Exclude From Future Reuse', 'Not Offered'], span: 2}),
        f('ds_summary_given', 'Subject Given Post-Trial Care / Referral Summary?', 'select', {options: ['Yes', 'Not Required'], span: 2}),
      ],
    },
  ],
  'EDC-CRF-028': [
    {
      id: 'death-timeline-details',
      title: 'Pre-Terminal Clinical Course, Resuscitation & Regulatory Notifications',
      columns: 4,
      fields: [
        f('death_days_post_last_ip', 'Days Elapsed Since Last IP Dose', 'number', {unit: 'days'}),
        f('death_cpr_attempted', 'CPR / Resuscitation Attempted?', 'select', {options: ['Yes', 'No (DNAR / Palliative)', 'Unknown']}),
        f('death_autopsy_findings', 'Key Autopsy / Verbal Autopsy Findings Summary', 'text', {span: 2}),
        f('death_susar_7day_due', '7-Day Fatal SUSAR Regulatory Deadline (if Related/Unexpected)', 'date', {span: 2}),
        f('death_irb_notified_dt', 'Date Death Reported to Local IRB / Ethics', 'date', {span: 2}),
      ],
    },
  ],
  'EDC-CRF-029': [
    {
      id: 'qry-impact-verification',
      title: 'Downstream Impact, CDISC Rule Reference & Database Lock Clearance',
      columns: 4,
      fields: [
        f('qry_edit_check_id', 'Automated Edit-Check / Rule ID (if applicable)', 'text'),
        f('qry_severity', 'Query Priority Level', 'select', {options: ['Critical (Safety / Primary Endpoint)', 'Major (Key Analysis Variable)', 'Minor (Administrative / Formatting)']}),
        f('qry_affects_lock', 'Blocks Database Soft-Lock / Hard-Lock?', 'select', {options: ['Yes — Must Resolve Prior to Lock', 'No']}),
        f('qry_source_verified', 'Correction Re-Verified Against Source Document?', 'select', {options: ['Yes — CRA Verified', 'Pending Next SDV', 'N/A']}),
        f('qry_related_crfs', 'Other Affected eCRF Pages Updated for Consistency', 'text', {span: 2}),
        f('qry_age_days', 'Query Resolution Turnaround (Calendar Days)', 'number', {unit: 'days', span: 2}),
      ],
    },
  ],
  'EDC-CRF-030': [
    {
      id: 'sdv-integrity-summary',
      title: 'Monitoring Metrics, Deviation Cross-Check & Next Visit Plan',
      columns: 4,
      fields: [
        f('sdv_queries_opened', 'New Queries Opened During SDV', 'number'),
        f('sdv_queries_closed', 'Prior Queries Verified & Closed', 'number'),
        f('sdv_new_ae_found', 'Unreported AEs/SAEs Identified in Source?', 'select', {options: ['No — 100% Reconciled', 'Yes — Entered & Escalated']}),
        f('sdv_new_pd_found', 'Unreported Protocol Deviations Identified?', 'select', {options: ['No', 'Yes — DV eCRF Created']}),
        f('sdv_source_loc', 'Original Source Record System / Chart Location', 'text', {span: 2}),
        f('sdv_next_review_dt', 'Target Next SDV / Close-Out Review Date', 'date', {span: 2}),
      ],
    },
  ],
  'EDC-CRF-031': [
    {
      id: 'pi-module-matrix',
      title: 'Module-by-Module Principal Investigator Casebook Review Matrix',
      columns: 4,
      fields: [
        f('pi_review_cutoff_dt', 'Casebook Review Cut-Off Date', 'date', {required: true}),
        f('pi_total_forms_signed', 'Total eCRF Pages Covered by This Sign-Off', 'number', {required: true}),
        f('pi_delegation_verified', 'Confirmed PI Is Active on Current Site DOA Log', 'checkbox', {span: 2}),
        tbl('pi_module_checklist_table', 'Subject Casebook Module Verification Table', [
          'eCRF Module Group (ICF/IE · DM/MH · PE/VS · Labs/ECG · EX/CM · AE/SAE · Endpoints · DV/DS)',
          'All Visits Complete (Y/N)',
          'Open Queries (=0)',
          'SDV Status',
          'PI Initials / Exception Note',
        ]),
      ],
    },
  ],
  'EDC-CRF-033': [
    {
      id: 'sf-consort-summary',
      title: 'CONSORT Participant Flow & Ethics/Sponsor Notification Metadata',
      columns: 4,
      fields: [
        f('sf_site_log_updated', 'Site Screening & Enrollment Master Log Updated?', 'checkbox', {span: 2}),
        f('sf_iwrs_updated', 'Screen Failure Entered in IWRS / IRT System?', 'checkbox', {span: 2}),
        f('sf_any_sae_screen', 'Any SAE Occurred Between Consent & Screen Failure?', 'select', {options: ['No', 'Yes — File 24h SAE Report'], span: 2}),
        f('sf_data_retention', 'Screening Data Retained per ICF Terms?', 'select', {options: ['Yes — De-Identified CONSORT Record', 'No — Purged per Consent Withdrawal'], span: 2}),
      ],
    },
  ],
  'EDC-CRF-034': [
    {
      id: 'unblind-post-actions',
      title: 'Post-Unblinding Clinical Care, Subject Disposition & Deviation Link',
      columns: 4,
      fields: [
        f('unblind_treated_action', 'Emergency Clinical Management Administered', 'text', {span: 2}),
        f('unblind_subject_informed', 'Was Subject Informed of Allocation?', 'select', {options: ['Yes — Documented in Source', 'No — Clinically Inappropriate / Unconscious', 'Pending']}),
        f('unblind_pd_filed', 'Protocol Deviation Filed (if Non-Emergent)?', 'select', {options: ['Not Applicable — True Emergency', 'Yes — DV eCRF Linked']}),
        f('unblind_arm_sealed_ref', 'Sealed Envelope / Audit Trail Archive Reference', 'text', {span: 2}),
        f('unblind_qa_reviewed', 'Sponsor QA Reviewed Unblinding Appropriateness?', 'select', {options: ['Pending Review', 'Confirmed Appropriate', 'CAPA Initiated'], span: 2}),
      ],
    },
  ],
  'EDC-CRF-035': [
    {
      id: 'diag-sample-metadata',
      title: 'Diagnostic Timing, Protocol Window & Blinded Central Review',
      columns: 4,
      fields: [
        f('diag_specimen_time', 'Collection / Scan Time (HH:MM)', 'time'),
        f('diag_protocol_req', 'Scheduled Protocol vs Unscheduled?', 'select', {options: ['Scheduled Protocol', 'Unscheduled Safety', 'Repeat Confirmation']}),
        f('diag_contrast_used', 'Contrast Agent / Dose (if Imaging)', 'text'),
        f('diag_central_read_req', 'Requires Blinded Central Reader Over-Read?', 'select', {options: ['No', 'Yes — Sent to Core Lab', 'Completed']}),
        f('diag_quality_adequate', 'Diagnostic Quality Adequate for Interpretation?', 'select', {options: ['Yes — Diagnostic', 'Suboptimal — Repeat Ordered'], span: 2}),
        f('diag_linked_ae_id', 'Linked AE / SAE / Endpoint ID (if Abnormal CS)', 'text', {span: 2}),
      ],
    },
  ],
  'EDC-CRF-036': [
    {
      id: 'reconsent-history-table',
      title: 'Cumulative Re-Consent Version Tracking & Copy Verification Log',
      columns: 4,
      fields: [
        f('reconsent_comprehension', 'Participant Questions Answered & Comprehension Confirmed?', 'select', {options: ['Yes — Confirmed', 'Repeat Discussion Completed'], span: 2, required: true}),
        f('reconsent_pi_notified', 'PI Verified Re-Consent Completed Before Next Study Procedure?', 'checkbox', {span: 2}),
        tbl('reconsent_history_table', 'Amendment Re-Consent Chronological Audit Log', [
          'Amendment # & Trigger',
          'Prior → New ICF Version',
          'IRB Approval Date',
          'Date & Time Re-Consented',
          'Copy Given & Obtained By',
        ]),
      ],
    },
  ],
  'EDC-CRF-037': [
    {
      id: 'lar-signatories-table',
      title: 'Proxy / Guardian / Witness / Pediatric Assent Signatories Table',
      columns: 4,
      fields: [
        f('lar_copy_given', 'Signed Copy Provided to LAR / Guardian / Witness?', 'checkbox', {span: 2}),
        f('lar_language_used', 'Language / Certified Interpreter Details', 'text', {span: 2}),
        tbl('lar_participants_table', 'All Consenting, Witnessing & Assenting Parties Log', [
          'Role (Parent 1 / Parent 2 / Guardian / LAR / Impartial Witness / Minor)',
          'Full Name',
          'Legal Relationship / Independence',
          'Signature or Thumbprint Verified',
          'Date & Time Signed',
        ]),
      ],
    },
  ],
  'EDC-CRF-038': [
    {
      id: 'biobank-shipping-qc',
      title: 'Pre-Analytical Variables & Long-Term Storage Governance (CDISC BS)',
      columns: 4,
      fields: [
        f('biobank_deidentified', 'Aliquots Labeled With Coded Study ID Only (No PII)?', 'checkbox', {span: 2}),
        f('biobank_optout_check', 'Confirmed Optional Sample Only Drawn After Separate Opt-In?', 'checkbox', {span: 2}),
        f('biobank_freezer_id', 'Site Ultra-Low Freezer Asset ID & Alarm Status', 'text', {span: 2}),
        f('biobank_ship_date', 'Date Shipped to Central Biobank (if dispatched)', 'date', {span: 2}),
      ],
    },
  ],
  'EDC-CRF-039': [
    {
      id: 'proc-clinical-impact',
      title: 'Hospitalization Linkage, Recovery Status & Protocol Compliance Impact',
      columns: 4,
      fields: [
        f('proc_anesthesia_type', 'Anesthesia / Sedation Used (if Invasive)', 'select', {options: ['None', 'Local', 'Regional / Spinal', 'General', 'Moderate Sedation']}),
        f('proc_complication', 'Any Procedure-Related Complication (Link AE)?', 'select', {options: ['No', 'Yes — AE/SAE eCRF Created']}),
        f('proc_performed_by', 'Performing Unit / External Hospital Name', 'text', {span: 2}),
        f('proc_outcome_summary', 'Post-Procedure Recovery / Outcome Summary', 'text', {span: 2}),
        f('proc_source_doc_ref', 'Operative / Transfusion Note Source Ref', 'text', {span: 2}),
      ],
    },
  ],
  'EDC-CRF-040': [
    {
      id: 'dosemod-safety-followup',
      title: 'Post-Adjustment Safety Monitoring & Restart Authorization',
      columns: 4,
      fields: [
        f('dosemod_linked_ae_id', 'Triggering AE / SAE / Lab Report ID', 'text', {span: 2}),
        f('dosemod_max_hold_days', 'Total Duration of Hold / Interruption (Days)', 'number', {unit: 'days'}),
        f('dosemod_perm_stop', 'Met Protocol Permanent Stopping Rule?', 'select', {options: ['No', 'Yes — Discontinued IP']}),
        f('dosemod_lab_repeat_plan', 'Increased Lab / ECG Monitoring Cadence Post-Adjustment', 'text', {span: 2}),
        f('dosemod_pharmacy_notified', 'Site Pharmacy / IWRS Updated With New Dose?', 'select', {options: ['Yes — Confirmed', 'Not Applicable'], span: 2}),
      ],
    },
  ],

  // ─── eTMF DIA Zones 01–11 Forms Needing Deeper Fields & Missing Tables ─────
  'ETMF-Z01-001': [
    {
      id: 'z01-001-sop-refs',
      title: 'Naming Conventions, Certified Copy SOPs & Disaster Recovery',
      columns: 4,
      fields: [
        f('z0101_naming_sop', 'Document Naming & Metadata SOP Reference', 'text', {span: 2}),
        f('z0101_cert_copy_sop', 'Certified Copy Verification SOP Reference', 'text', {span: 2}),
        f('z0101_migration_plan', 'Sponsor End-of-Trial TMF Transfer Format (XML/PDF)', 'text', {span: 2}),
        f('z0101_next_review_dt', 'Next Annual TMF Plan Review Date', 'date', {span: 2}),
      ],
    },
  ],
  'ETMF-Z01-002': [
    {
      id: 'z01-002-charter-terms',
      title: 'Charter Approval, Conflict-of-Interest Rules & Publication Governance',
      columns: 4,
      fields: [
        f('z0102_coi_policy', 'Steering Committee COI Disclosure Filed?', 'select', {options: ['Yes — All Members Filed', 'Pending'], span: 2}),
        f('z0102_pub_policy', 'Publication / Authorship Committee Charter Ref', 'text', {span: 2}),
        f('z0102_minutes_sla', 'Meeting Minutes Distribution SLA (Days)', 'number', {unit: 'days'}),
        f('z0102_escalation_tier2', 'Executive Sponsor Escalation Contact', 'text', {span: 2}),
        f('z0102_charter_ver', 'Governance Charter Version', 'text'),
      ],
    },
  ],
  'ETMF-Z01-003': [
    {
      id: 'z01-003-rbqm-metrics',
      title: 'Centralized Statistical Monitoring & Quality Tolerance Escalations',
      columns: 4,
      fields: [
        f('z0103_qtl_ip_temp', 'QTL 5: IP Excursion Rate Limit (%)', 'number', {unit: '%'}),
        f('z0103_qtl_tmf_lag', 'QTL 6: eTMF Late Filing Threshold (%)', 'number', {unit: '%'}),
        f('z0103_csm_vendor', 'Centralized Monitoring Tool / Analytics Lead', 'text', {span: 2}),
        f('z0103_breach_action', 'Historical QTL Breach & CAPA Summary (if any)', 'textarea', {rows: 2, span: 4}),
      ],
    },
  ],
  'ETMF-Z01-004': [
    {
      id: 'z01-004-visit-specs',
      title: 'Site Activation, Visit Duration & Remote Monitoring Security Controls',
      columns: 4,
      fields: [
        f('z0104_siv_duration_hrs', 'Planned SIV Duration (Hours)', 'number', {unit: 'hrs'}),
        f('z0104_cov_sla_days', 'Close-Out Visit Window Post-LPO (Days)', 'number', {unit: 'days'}),
        f('z0104_remote_vpn', 'Approved Remote eSource Review Security Method', 'text', {span: 2}),
        f('z0104_sdr_focus', 'Key Source Data Review (SDR) Trend Indicators', 'text', {span: 2}),
        f('z0104_escalate_contact', 'CRA Escalation Contact (Line Manager / CTM)', 'text', {span: 2}),
      ],
    },
  ],
  'ETMF-Z01-005': [
    {
      id: 'z01-005-logistics',
      title: 'Emergency Coverage, Holidays & Kick-Off Distribution List',
      columns: 4,
      fields: [
        f('z0105_safety_fax_email', 'Dedicated 24/7 Safety Reporting Email', 'text', {span: 2}),
        f('z0105_helpdesk_email', 'EDC / IWRS Technical Support Helpdesk', 'text', {span: 2}),
        f('z0105_minutes_sent_dt', 'Date Final Kick-Off Minutes Distributed', 'date', {span: 2}),
        f('z0105_next_update_due', 'Roster Quarterly Verification Due Date', 'date', {span: 2}),
      ],
    },
  ],
  'ETMF-Z02-002': [
    {
      id: 'z02-002-ib-details',
      title: 'Pharmacological Class, Non-Clinical / Clinical Updates & Translation',
      columns: 4,
      fields: [
        f('z0202_imp_name', 'Investigational Product Name / Code', 'text', {span: 2, required: true}),
        f('z0202_ib_lang', 'IB Language / Summary Translation', 'text'),
        f('z0202_annual_review_due', 'Next Annual IB Update Due Date', 'date'),
        f('z0202_dsmb_sent', 'Updated IB / RSI Transmitted to DSMB & Regulators?', 'checkbox', {span: 2}),
        f('z0202_training_updated', 'Site Staff Safety Briefing Completed?', 'checkbox', {span: 2}),
      ],
    },
  ],
  'ETMF-Z02-003': [
    {
      id: 'z02-003-versions-table',
      title: 'Additional ICH-GCP 4.8 Elements & Master ICF Version Register',
      columns: 4,
      fields: [
        f('z0203_chk_costs', 'Additional costs or subject payment/reimbursement amounts disclosed', 'checkbox', {span: 2}),
        f('z0203_chk_early_term', 'Foreseeable reasons for sponsor/PI early termination explained', 'checkbox', {span: 2}),
        f('z0203_chk_new_findings', 'Commitment to promptly inform participants of significant new findings', 'checkbox', {span: 2}),
        f('z0203_chk_subjects_n', 'Approximate total number of participants in trial stated', 'checkbox', {span: 2}),
        tbl('z0203_versions_table', 'Master & Local Adapted ICF Version Control Register', [
          'ICF Version & Type (Adult / Assent / LAR / Biobank)',
          'Language(s)',
          'IRB Stamp / Approval Date',
          'Re-Consent Trigger (Y/N)',
          'Status (Active / Superseded)',
        ]),
      ],
    },
  ],
  'ETMF-Z02-004': [
    {
      id: 'z02-004-legal-checks',
      title: 'Broker Contacts, Exclusions Review & Renewal Alert Controls',
      columns: 4,
      fields: [
        f('z0204_broker_name', 'Insurance Broker Name & Contact', 'text', {span: 2}),
        f('z0204_exclusions_ok', 'Key Exclusions Reviewed by Sponsor Legal?', 'checkbox', {span: 2}),
        f('z0204_renewal_alert_days', 'Pre-Expiry Renewal Alert Lead Time (Days)', 'number', {unit: 'days', span: 2}),
        f('z0204_tail_coverage_yrs', 'Post-Trial Extended Reporting (Tail) Years', 'number', {unit: 'yrs', span: 2}),
      ],
    },
  ],
  'ETMF-Z02-005': [
    {
      id: 'z02-005-conventions-detail',
      title: 'Units, Audit-Trail Entry Rules, Coding Dictionaries & Query Timelines',
      columns: 4,
      fields: [
        f('z0205_unit_standard', 'Primary Reporting Units (SI / Conventional / Both)', 'text', {span: 2}),
        f('z0205_entry_sla_hrs', 'Source-to-eCRF Data Entry SLA (Hours/Days)', 'text', {span: 2}),
        f('z0205_partial_date_rule', 'Partial Date Convention (e.g. UNK-MMM-YYYY)', 'text', {span: 2}),
        f('z0205_ae_term_rule', 'Diagnosis vs Symptom Recording Rule Defined', 'checkbox', {span: 2}),
        f('z0205_coding_meddra', 'MedDRA Version & Coding Guidelines Ref', 'text', {span: 2}),
        f('z0205_coding_whodd', 'WHO-DD Version & Herbal Remedy Rule Ref', 'text', {span: 2}),
      ],
    },
  ],
  'ETMF-Z02-006': [
    {
      id: 'z02-006-impact-checks',
      title: 'Downstream Impact Review Across Protocol, ICF, eCRF, SAP & Supplies',
      columns: 4,
      fields: [
        f('z0206_prior_version', 'Prior Superseded Protocol Version', 'text', {required: true}),
        f('z0206_moh_required', 'Prior Regulatory Authority Approval Required?', 'select', {options: ['Yes — Before Implementation', 'Notification Only', 'No — Urgent Safety Measure'], required: true}),
        f('z0206_sap_impact', 'Requires Statistical Analysis Plan (SAP) Update?', 'select', {options: ['No', 'Yes — SAP Amendment Logged']}),
        f('z0206_ip_label_impact', 'Requires IP Labeling / Supply Update?', 'select', {options: ['No', 'Yes']}),
        f('z0206_training_done_dt', 'All Active Sites Re-Trained Date', 'date', {span: 2}),
        f('z0206_sponsor_author', 'Sponsor Medical Lead Approving Amendment', 'text', {span: 2}),
      ],
    },
  ],
  'ETMF-Z03-001': [
    {
      id: 'z03-001-submission-meta',
      title: 'Regulatory Contact, Delivery Proof & Deficiency Clock Tracking',
      columns: 4,
      fields: [
        f('z0301_submission_method', 'Filing Channel (Portal / Courier / eCTD)', 'select', {options: ['National Online Portal', 'Physical Courier Dossier', 'eCTD Gateway', 'Email Official Receipt'], span: 2}),
        f('z0301_reviewer_contact', 'Assigned Authority Desk / Contact Name', 'text', {span: 2}),
        f('z0301_rfi_received', 'Request for Information (RFI) Received?', 'select', {options: ['No', 'Yes — Response Pending', 'Yes — Resolved'], span: 2}),
        f('z0301_rfi_due_date', 'RFI Response Due Date', 'date', {span: 2}),
      ],
    },
  ],
  'ETMF-Z03-002': [
    {
      id: 'z03-002-customs-clearance',
      title: 'Customs Release, Cold-Chain Clearance & Notification Proof',
      columns: 4,
      fields: [
        f('z0302_port_of_entry', 'Authorized Port / Airport of Entry', 'text', {span: 2}),
        f('z0302_issuing_official', 'Signing Authority Official Name & Title', 'text', {span: 2}),
        f('z0302_import_qty_used', 'Cumulative Quantity Cleared vs Authorized Cap', 'text', {span: 2}),
        f('z0302_archived_wetink', 'Original Stamped Visa/Permit Archived?', 'checkbox', {span: 2}),
      ],
    },
  ],
  'ETMF-Z03-003': [
    {
      id: 'z03-003-updates-table',
      title: 'Public Trial Registry Synchronization & Change History Log',
      columns: 4,
      fields: [
        f('z0303_responsible_party', 'Registry Responsible Party / Sponsor Contact', 'text', {span: 2}),
        f('z0303_protocol_synced', 'Primary Outcome & Arms Match Approved Protocol?', 'checkbox', {span: 2}),
        tbl('z0303_updates_table', 'Registry Record Update & Results Posting Audit Log', [
          'Update Date',
          'Milestone (Initial / Amend / Status / Results)',
          'Sections Modified',
          'Submitted By',
          'Registry QA / Approval Ref',
        ]),
      ],
    },
  ],
  'ETMF-Z03-004': [
    {
      id: 'z03-004-metrics-table',
      title: 'Annual Progress Quantitative Metrics & Submitted Attachments Table',
      columns: 4,
      fields: [
        f('z0304_amendments_yr', 'Amendments Filed During Reporting Period', 'text', {span: 2}),
        f('z0304_major_pd_yr', 'Major Protocol Deviations Summary Count', 'number', {span: 2}),
        tbl('z0304_metrics_table', 'Annual Regulatory Authority Progress Metrics Matrix', [
          'Metric (Sites / Screened / Enrolled / Completed / SAEs / SUSARs)',
          'Prior Cumulative',
          'Current Reporting Year',
          'New Cumulative Total',
          'Commentary / Trend',
        ]),
      ],
    },
  ],
  'ETMF-Z04-001': [
    {
      id: 'z04-001-approval-details',
      title: 'IRB Contact Details, Payment Receipt & Renewal Reminder Controls',
      columns: 4,
      fields: [
        f('z0401_irb_contact', 'Ethics Committee Secretariat Email & Phone', 'text', {span: 2}),
        f('z0401_fee_paid_ref', 'Ethics Review Fee Receipt Ref', 'text'),
        f('z0401_renewal_lead_days', 'Pre-Expiry Renewal Filing Lead (Days)', 'number', {unit: 'days'}),
        f('z0401_recruitment_ok', 'Recruitment Materials / Ads Explicitly Approved?', 'select', {options: ['Yes — Listed in Table', 'None Used', 'Pending'], span: 2}),
        f('z0401_stamped_icf_filed', 'IRB-Stamped ICF Cross-Filed in Zone 02/05?', 'checkbox', {span: 2}),
      ],
    },
  ],
  'ETMF-Z04-002': [
    {
      id: 'z04-002-gcp-checks',
      title: 'ICH-GCP 3.2 IRB/IEC Constitution & Written SOP Attestation',
      columns: 4,
      fields: [
        f('z0402_written_sops', 'Committee Operates Under Written Standard Operating Procedures', 'checkbox', {span: 2}),
        f('z0402_indep_member', 'At Least 1 Member Independent of Trial Institution', 'checkbox', {span: 2}),
        f('z0402_expiry_date', 'Roster Validity / Annual Update Due Date', 'date', {span: 2}),
        f('z0402_country_reg', 'National Ethics Accreditation / Renewal Ref', 'text', {span: 2}),
        f('z0402_quorum_note', 'Quorum Policy & Alternative/Substitute Member Rule', 'text', {span: 4}),
      ],
    },
  ],
  'ETMF-Z04-003': [
    {
      id: 'z04-003-governance',
      title: 'Charter Approval, Stopping Rules & Distribution Controls',
      columns: 4,
      fields: [
        f('z0403_charter_ver', 'Signed DSMB Charter Version', 'text', {span: 2}),
        f('z0403_stopping_rules', 'Pre-Specified Safety / Futility Boundaries Applied?', 'select', {options: ['Yes — Per Charter/SAP', 'Not Applicable (Open Review)'], span: 2}),
        f('z0403_irb_notified', 'DSMB Recommendation Letter Distributed to IRBs/Authorities?', 'select', {options: ['Yes', 'Pending', 'Not Required'], span: 2}),
        f('z0403_dsmb_stat', 'Independent Unblinded Biostatistician Name', 'text', {span: 2}),
      ],
    },
  ],
  'ETMF-Z04-004': [
    {
      id: 'z04-004-docs-table',
      title: 'Continuing Review Renewed Documents & Committee Conditions Table',
      columns: 4,
      fields: [
        f('z0404_submission_dt', 'Continuing Review Filing Date', 'date', {span: 2}),
        f('z0404_approval_ref', 'Renewed Ethics Approval Reference No.', 'text', {span: 2}),
        tbl('z0404_review_table', 'Reviewed Documents, Progress & Ethics Conditions Log', [
          'Document / Progress Report Item',
          'Version & Date',
          'Review Outcome (Approved / Modified / Deferred)',
          'New Expiry Date',
          'Stipulations / Follow-Up',
        ]),
      ],
    },
  ],
  'ETMF-Z05-001': [
    {
      id: 'z05-001-regulatory-fit',
      title: 'Ethics Timeline, Contracting Readiness & Recommendation Rationale',
      columns: 4,
      fields: [
        f('z0501_est_irb_days', 'Estimated Local IRB Turnaround (Days)', 'number', {unit: 'days'}),
        f('z0501_est_cta_days', 'Estimated Legal/CTA Execution (Days)', 'number', {unit: 'days'}),
        f('z0501_cra_assessor', 'Assessing CRA / Feasibility Lead Name', 'text', {span: 2}),
        f('z0501_prior_inspections', 'Prior Regulatory Inspections / Warning Letters?', 'text', {span: 4}),
      ],
    },
  ],
  'ETMF-Z05-002': [
    {
      id: 'z05-002-handover',
      title: 'Site Activation Communication & Outstanding Pre-Enrollment Items',
      columns: 4,
      fields: [
        f('z0502_siv_lead', 'Lead CRA Conducting SIV', 'text', {span: 2}),
        f('z0502_pi_present', 'Principal Investigator Attended Full SIV?', 'select', {options: ['Yes', 'No — Separate Makeup Logged'], span: 2}),
        f('z0502_open_items', 'Remaining Pre-Green-Light Action Items (0 if Active)', 'number'),
        f('z0502_followup_dt', 'SIV Follow-Up Letter Issue Date', 'date'),
        f('z0502_first_screen_target', 'Planned First Subject Screened Date', 'date', {span: 2}),
      ],
    },
  ],
  'ETMF-Z05-003': [
    {
      id: 'z05-003-governance',
      title: 'DOA Change Control, Signature Specimen & Remote Access Alignment',
      columns: 4,
      fields: [
        f('z0503_doa_version', 'DOA Log Version Number', 'text', {required: true}),
        f('z0503_site_id_code', 'Site Identifier', 'text', {required: true}),
        f('z0503_edc_matched', 'EDC / IWRS Permissions Match Delegated Task Codes?', 'checkbox', {span: 2}),
        f('z0503_departed_revoked', 'System Access Revoked ≤24h for All Ended Staff?', 'checkbox', {span: 2}),
        f('z0503_cra_verified_dt', 'Last CRA Verification Date Against CVs/GCP/Training', 'date', {span: 2}),
      ],
    },
  ],
  'ETMF-Z05-004': [
    {
      id: 'z05-004-history-table',
      title: 'Complete Credential Renewal History & Evidence Filing Log',
      columns: 4,
      fields: [
        f('z0504_institution', 'Primary Hospital / Affiliated Department', 'text', {span: 2}),
        f('z0504_gcp_provider', 'GCP Training Provider (e.g. CITI / NIDA / TGHN)', 'text', {span: 2}),
        tbl('z0504_history_table', 'Investigator CV, Medical License, Board & GCP History Log', [
          'Credential Type (CV / License / GCP / Board / BLS-ACLS)',
          'Issuer / Registration No.',
          'Issue / Signed Date',
          'Expiry / Renewal Due Date',
          'eTMF Certified Copy Ref',
        ]),
      ],
    },
  ],
  'ETMF-Z05-005': [
    {
      id: 'z05-005-commitments',
      title: 'Sponsor-PI Regulatory Commitments & Disclosure Update Dates',
      columns: 4,
      fields: [
        f('z0505_disclosure_period', 'Disclosure Period Covered (Start → End)', 'text', {span: 2}),
        f('z0505_mitigation_plan', 'COI Management / Recusal Plan (if Disclosed)', 'text', {span: 2}),
        f('z0505_chk_protocol_comp', 'Commits to conduct trial strictly per protocol & IRB approvals', 'checkbox', {span: 2}),
        f('z0505_chk_supervise', 'Commits to personally supervise delegated staff & maintain accurate records', 'checkbox', {span: 2}),
        f('z0505_1572_effective', 'Form 1572 Effective / Update Date', 'date', {span: 2}),
        f('z0505_sponsor_review_dt', 'Sponsor Legal / QA Review Date', 'date', {span: 2}),
      ],
    },
  ],
  'ETMF-Z05-006': [
    {
      id: 'z05-006-reconcil',
      title: 'Monitoring Checklist Sign-Offs (IP, Labs, eTMF, Safety & PI Meeting)',
      columns: 4,
      fields: [
        f('z0506_pi_met', 'Debrief Meeting Held With Principal Investigator?', 'select', {options: ['Yes — In Person', 'Yes — Virtual', 'Scheduled'], span: 2}),
        f('z0506_ip_reconciled', 'Pharmacy IP Accountability Reconciled This Visit?', 'select', {options: ['Yes — No Discrepancy', 'Discrepancy Logged', 'Not Applicable'], span: 2}),
        f('z0506_isf_reviewed', 'Investigator Site File (ISF) Compared to eTMF?', 'checkbox', {span: 2}),
        f('z0506_next_imv_date', 'Projected Next Monitoring Visit Date', 'date', {span: 2}),
      ],
    },
  ],
  'ETMF-Z05-007': [
    {
      id: 'z05-007-controls',
      title: 'Log Reconciliation With EDC/IWRS & Privacy Safeguards',
      columns: 4,
      fields: [
        f('z0507_edc_match_ok', 'Counts Match EDC & IWRS Reports 100%?', 'select', {options: ['Yes — Verified', 'Variance Explained Below'], span: 2}),
        f('z0507_locked_cabinet', 'Unredacted PII Copy Stored in Locked Restricted Cabinet?', 'checkbox', {span: 2}),
        f('z0507_screen_fail_rate', 'Site Screen Failure Rate (%)', 'number', {unit: '%'}),
        f('z0507_cra_check_dt', 'Last CRA Log Review Date', 'date'),
        f('z0507_variance_notes', 'Variance / Re-Screening Notes', 'text', {span: 2}),
      ],
    },
  ],
  'ETMF-Z05-008': [
    {
      id: 'z05-008-retention-terms',
      title: 'Long-Term Access, Destruction Authorization & Final Site Contact',
      columns: 4,
      fields: [
        f('z0508_sponsor_notice_req', 'Prior Written Sponsor Permission Required Before Destruction', 'checkbox', {span: 2}),
        f('z0508_pi_change_duty', 'PI agrees to notify Sponsor of any archive move or loss', 'checkbox', {span: 2}),
        f('z0508_final_edc_export', 'Final Read-Only Site PDF Casebook Export Delivered?', 'select', {options: ['Yes — Confirmed Received', 'Pending Hard Lock'], span: 2}),
        f('z0508_cov_letter_dt', 'Close-Out Confirmation Letter Sent Date', 'date', {span: 2}),
      ],
    },
  ],
  'ETMF-Z05-009': [
    {
      id: 'z05-009-compliance',
      title: 'Pre-Duty Completion Check, Make-Up Sessions & Retraining Scope',
      columns: 4,
      fields: [
        f('z0509_training_type', 'Training Event Type', 'select', {options: ['Initial SIV / Onboarding', 'Protocol Amendment Update', 'Safety / SAE Refresher', 'CAPA Retraining'], span: 2}),
        f('z0509_new_staff_only', 'Confirmed All Staff Trained BEFORE First Delegated Duty?', 'select', {options: ['Yes — 100% Compliant', 'Deviation Logged'], span: 2}),
        f('z0509_makeup_needed', 'Absent Staff Requiring Make-Up Session', 'text', {span: 2}),
        f('z0509_isf_filed_dt', 'Signed Attendance Sheet Filed Date', 'date', {span: 2}),
      ],
    },
  ],
  'ETMF-Z05-010': [
    {
      id: 'z05-010-legal-refs',
      title: 'Authorized Signatories, Overhead Rate & Archival Reimbursement',
      columns: 4,
      fields: [
        f('z0510_sponsor_signer', 'Sponsor Authorized Signatory & Title', 'text', {span: 2}),
        f('z0510_inst_signer', 'Hospital / Institution Legal Signatory & Title', 'text', {span: 2}),
        f('z0510_overhead_pct', 'Institutional Overhead / Indirect Cost (%)', 'number', {unit: '%'}),
        f('z0510_archival_fee', 'Long-Term Archive Retention Fee Included?', 'select', {options: ['Yes', 'Billed Separately', 'N/A']}),
        f('z0510_data_ownership', 'Clinical Data Ownership & GDPR/HIPAA Addendum Verified?', 'checkbox', {span: 2}),
      ],
    },
  ],
  'ETMF-Z05-011': [
    {
      id: 'z05-011-facility-checks',
      title: 'Physical Security, Climate Control & Archival Readiness Checklist',
      columns: 4,
      fields: [
        f('z0511_access_log_ok', 'Pharmacy / Freezer Restricted Access Log Active', 'checkbox', {span: 2}),
        f('z0511_generator_ok', 'Backup Generator / UPS Connected to Cold-Chain Units', 'checkbox', {span: 2}),
        f('z0511_fire_pest_ok', 'ISF Archive Room Protected From Fire, Water & Pests', 'checkbox', {span: 2}),
        f('z0511_last_inspect_dt', 'Date of Facility Inspection', 'date', {required: true}),
        f('z0511_next_inspect_dt', 'Next Scheduled Re-Inspection Date', 'date'),
        f('z0511_cert_folder_ref', 'Calibration Certificates Binder / Folder Ref', 'text', {span: 2}),
        f('z0511_temp_map_ref', 'Temperature Mapping Report Ref & Date', 'text'),
        f('z0511_qual_status', 'Facility Qualification Status', 'select', {options: ['Qualified — Active', 'Qualified With Conditions', 'Pending Qualification', 'Suspended']}),
      ],
    },
  ],
  'ETMF-Z06-001': [
    {
      id: 'z06-001-controls',
      title: 'Accountability Reconciliation Verification & Discrepancy Notes',
      columns: 4,
      fields: [
        f('z0601_destroyed_qty', 'Total Units Destroyed (With Cert)', 'number'),
        f('z0601_lost_dmg_qty', 'Total Units Lost / Damaged', 'number'),
        f('z0601_reconcil_match', 'Rec − Disp + Ret − Dest = Physical Balance?', 'select', {options: ['Yes — 100% Reconciled', 'No — Investigate & CAPA'], span: 2, required: true}),
        f('z0601_last_cra_dt', 'Last CRA Accountability Check Date', 'date', {span: 2}),
        f('z0601_pharmacist_name', 'Responsible Study Pharmacist Name', 'text', {span: 2}),
      ],
    },
  ],
  'ETMF-Z06-002': [
    {
      id: 'z06-002-logger-controls',
      title: 'Alarm Response Contacts, Backup Unit & Excursion Escalation',
      columns: 4,
      fields: [
        f('z0602_download_freq', 'Data Logger Download & Review Cadence', 'select', {options: ['Daily', 'Weekly', 'Bi-Weekly', 'Continuous Cloud Alert'], span: 2}),
        f('z0602_alarm_recipient', '24/7 Excursion Alarm Contact Name & Phone', 'text', {span: 2}),
        f('z0602_backup_fridge', 'Qualified Backup Storage Unit Available?', 'select', {options: ['Yes — Validated', 'No — Contingency Plan Noted'], span: 2}),
        f('z0602_sponsor_ref', 'Sponsor Stability Assessment Case Ref (if excursion)', 'text', {span: 2}),
      ],
    },
  ],
  'ETMF-Z06-003': [
    {
      id: 'z06-003-logistics',
      title: 'Origin/Destination Depots, Courier Temperature Control & Approvals',
      columns: 4,
      fields: [
        f('z0603_origin_depot', 'Dispatching Depot / Sponsor Facility', 'text', {span: 2}),
        f('z0603_dest_site', 'Receiving Site / Licensed Incineration Vendor', 'text', {span: 2}),
        f('z0603_tx_date', 'Shipment Receipt or Destruction Date', 'date', {required: true}),
        f('z0603_sponsor_auth_dt', 'Sponsor Written Authorization Date (for Destruction)', 'date'),
        f('z0603_receipt_ack_ok', 'Signed Receipt / Destruction Cert Sent to Sponsor?', 'checkbox', {span: 2}),
      ],
    },
  ],
  'ETMF-Z06-004': [
    {
      id: 'z06-004-label-table',
      title: 'GMP Annex 13 Label Content Matrix & Blinding Firewall Verification',
      columns: 4,
      fields: [
        f('z0604_master_rand_cust', 'Unblinded Master Randomization List Custodian', 'text', {span: 2, required: true}),
        f('z0604_retest_policy', 'Label Retest / Expiry Extension SOP Ref', 'text', {span: 2}),
        tbl('z0604_label_items_table', 'Approved Clinical Trial Label Element Verification (GMP Annex 13)', [
          'Annex 13 Required Element (Sponsor / Trial Code / Lot / Expiry / Route / Caution)',
          'Approved Language(s)',
          'Sample Text / Placeholder',
          'Blind-Preserving (Y/N)',
          'QP / QA Verified (Y/N)',
        ]),
      ],
    },
  ],
  'ETMF-Z07-001': [
    {
      id: 'z07-001-governance',
      title: 'E2B(R3) Electronic Gateway, RSI Source & Safety Committee Interface',
      columns: 4,
      fields: [
        f('z0701_e2b_gateway', 'Safety Submission Gateway (e.g. EudraVigilance / FAERS / MoH)', 'text', {span: 2}),
        f('z0701_rsi_ref', 'Authoritative RSI Reference Document & Version', 'text', {span: 2}),
        f('z0701_unblind_pv_rule', 'Blind-Broken SUSAR Access Restricted to PV Firewall', 'checkbox', {span: 2}),
        f('z0701_dsur_due_dt', 'Annual DSUR Reporting Anniversary Date', 'date', {span: 2}),
        f('z0701_aesi_list_ref', 'Protocol AESI Definition & Form Ref', 'text', {span: 2}),
        f('z0701_preg_fu_rule', 'Pregnancy Exposure Follow-Up SOP Ref', 'text', {span: 2}),
      ],
    },
  ],
  'ETMF-Z07-002': [
    {
      id: 'z07-002-case-meta',
      title: 'Blinding Status, Narrative Summary & Regulatory Filing Confirmation',
      columns: 4,
      fields: [
        f('z0702_blinded_status', 'Case Blinding Status in Distributed Copy', 'select', {options: ['Unblinded (Regulator / Ethics Only)', 'Blinded Aggregate / Redacted', 'DSUR Annual Report'], span: 2}),
        f('z0702_followup_type', 'Initial vs Follow-Up Safety Report', 'select', {options: ['Initial Expedited Report', 'Follow-Up #1', 'Follow-Up #2 / Final', 'Annual DSUR'], span: 2}),
        f('z0702_meddra_pt', 'MedDRA Preferred Term / System Organ Class', 'text', {span: 2}),
        f('z0702_ib_update_req', 'Triggers Investigator’s Brochure / RSI Amendment?', 'select', {options: ['No', 'Yes — Logged'], span: 2}),
      ],
    },
  ],
  'ETMF-Z07-003': [
    {
      id: 'z07-003-letter-meta',
      title: 'Safety Letter Identification, Source Case & Expedited Distribution SLA',
      columns: 4,
      fields: [
        f('z0703_letter_date', 'Safety Letter Issue Date', 'date', {required: true}),
        f('z0703_event_pt', 'Reported Event Term (MedDRA PT)', 'text', {required: true}),
        f('z0703_dist_method', 'Distribution Channel (Portal / Email / Courier)', 'text', {span: 2}),
        f('z0703_sites_total', 'Total Active Sites Notified', 'number'),
        f('z0703_sites_acked', 'Sites With Signed PI Acknowledgment', 'number'),
        f('z0703_pi_impact_note', 'Summary of New Safety Signal & Subject Communication Need', 'text', {span: 2}),
      ],
    },
  ],
  'ETMF-Z08-001': [
    {
      id: 'z08-001-cert-details',
      title: 'Accreditation Body, Prior Range Retention & Critical Value Reporting',
      columns: 4,
      fields: [
        f('z0801_accred_body', 'Issuing Accreditation Body', 'text', {span: 2}),
        f('z0801_panic_sla_min', 'Critical / Panic Value Alert SLA (Minutes)', 'number', {unit: 'min'}),
        f('z0801_prior_archived', 'Superseded Reference Ranges Retained for Historical Labs', 'checkbox'),
        f('z0801_scope_notes', 'Any Outsourced Sub-Tests & Linked Sub-Lab Accreditation Refs', 'text', {span: 4}),
      ],
    },
  ],
  'ETMF-Z08-002': [
    {
      id: 'z08-002-transport-qc',
      title: 'Hazardous Materials Cert, Transit Temp Monitor & Receipt Exceptions',
      columns: 4,
      fields: [
        f('z0802_shipper_cert', 'Shipper IATA / UN3373 Training Valid?', 'checkbox', {span: 2}),
        f('z0802_temp_logger_id', 'In-Transit Temp Logger ID (if used)', 'text', {span: 2}),
        f('z0802_discrepancies', 'Missing, Broken, Thawed or Hemolyzed Aliquots Count', 'number'),
        f('z0802_receiver_name', 'Receiving Lab Accessioner Name & Signature Ref', 'text', {span: 3}),
      ],
    },
  ],
  'ETMF-Z08-003': [
    {
      id: 'z08-003-qc-governance',
      title: 'Calibration Certificates, Unacceptable Survey CAPA & Investigator Review',
      columns: 4,
      fields: [
        f('z0803_failed_analytes', 'Any Unsatisfactory EQA Analyte Affecting Trial Endpoints?', 'select', {options: ['No — All Satisfactory', 'Yes — Impact Assessment Filed'], span: 2}),
        f('z0803_lab_dir_signed', 'EQA Report Reviewed & Signed by Laboratory Director', 'checkbox', {span: 2}),
        f('z0803_backup_analyzer', 'Validated Backup Analyzer / Referral Lab Available?', 'text', {span: 2}),
        f('z0803_cert_archive_ref', 'Archived Certificate Bundle Reference', 'text', {span: 2}),
      ],
    },
  ],
  'ETMF-Z09-001': [
    {
      id: 'z09-001-due-diligence',
      title: 'Vendor Contact, Data Residency & Insurance / Business Continuity Check',
      columns: 4,
      fields: [
        f('z0901_vendor_contact', 'Vendor Account Lead / QA Director Contact', 'text', {span: 2}),
        f('z0901_data_residency', 'Cloud / Data Storage Region & Residency', 'text', {span: 2}),
        f('z0901_dr_tested', 'Vendor Business Continuity & Disaster Recovery Verified?', 'checkbox', {span: 2}),
        f('z0901_insurance_ok', 'Vendor Professional Liability / Cyber Insurance Filed?', 'checkbox', {span: 2}),
      ],
    },
  ],
  'ETMF-Z09-002': [
    {
      id: 'z09-002-summary-counts',
      title: 'Audit Classification Counts, Report Circulation & Effectiveness Date',
      columns: 4,
      fields: [
        f('z0902_critical_cnt', 'Critical Findings (#)', 'number'),
        f('z0902_major_cnt', 'Major Findings (#)', 'number'),
        f('z0902_minor_cnt', 'Minor / Observations (#)', 'number'),
        f('z0902_lead_auditor', 'Lead QA Auditor Name & Organization', 'text'),
        f('z0902_report_issue_dt', 'Final QA Audit Report Issue Date', 'date', {span: 2}),
        f('z0902_cert_issued_dt', 'Audit Certificate Filed in eTMF Date', 'date', {span: 2}),
      ],
    },
  ],
  'ETMF-Z10-001': [
    {
      id: 'z10-001-dm-ops',
      title: 'Database Backup, Data Transfer Specs (DTA) & Archival Plan',
      columns: 4,
      fields: [
        f('z1001_dta_signed', 'External Lab / Vendor Data Transfer Agreements (DTA) Signed?', 'checkbox', {span: 2}),
        f('z1001_dm_sop_ref', 'Core Data Management & Lock SOP Ref', 'text', {span: 2}),
        f('z1001_backup_freq', 'Automated Encrypted Backup Schedule', 'text', {span: 2}),
        f('z1001_query_sla_days', 'Standard Data Query Resolution SLA (Days)', 'number', {unit: 'days', span: 2}),
      ],
    },
  ],
  'ETMF-Z10-002': [
    {
      id: 'z10-002-scripts-table',
      title: 'CSV Validation Protocol / Test Scripts Execution Summary (IQ/OQ/PQ)',
      columns: 4,
      fields: [
        f('z1002_val_plan_ref', 'Validation Plan (VP) & Summary Report (VSR) Ref', 'text', {span: 2}),
        f('z1002_open_defects', 'Open Critical/Major Validation Defects (Must = 0)', 'number', {span: 2}),
        tbl('z1002_test_scripts_table', 'IQ / OQ / PQ Test Script Execution Traceability Matrix', [
          'Phase (IQ / OQ / PQ) & Script ID',
          'Requirement / Control Tested',
          'Expected Result',
          'Pass / Fail / Deviation Ref',
          'Executed By & Date',
        ]),
      ],
    },
  ],
  'ETMF-Z10-003': [
    {
      id: 'z10-003-qa-controls',
      title: 'Auto-Coding Rules, Manual Medical Review & Pre-Lock Sign-Off',
      columns: 4,
      fields: [
        f('z1003_autocoder_rule', 'Auto-Coder Tool & Exact Match Validation SOP', 'text', {span: 2}),
        f('z1003_version_upgrade', 'Mid-Study Dictionary Up-Versioning Policy', 'text', {span: 2}),
        f('z1003_pv_lead_name', 'Pharmacovigilance Reconciliation Lead', 'text', {span: 2}),
        f('z1003_final_lock_ready', '100% Cleared for Study Database Hard-Lock?', 'select', {options: ['Yes — Cleared', 'No — Resolve Listed Items'], span: 2}),
      ],
    },
  ],
  'ETMF-Z11-001': [
    {
      id: 'z11-001-sensitivity',
      title: 'Missing Data Strategy, Estimands & Blinding Protection',
      columns: 4,
      fields: [
        f('z1101_estimand_ref', 'ICH E9(R1) Primary Estimand Defined?', 'checkbox', {span: 2}),
        f('z1101_blinded_sap_sign', 'SAP Signed & Locked PRIOR to Unblinding?', 'checkbox', {span: 2}),
        f('z1101_stat_software', 'Validated Statistical Software (R / SAS / Stata Version)', 'text', {span: 2}),
        f('z1101_missing_method', 'Primary Missing Data Handling Method', 'text', {span: 2}),
      ],
    },
  ],
  'ETMF-Z11-002': [
    {
      id: 'z11-002-distribution',
      title: 'Sponsor Final Approval, Authority Submission & Participant Lay Notice',
      columns: 4,
      fields: [
        f('z1102_moh_submit_dt', 'Date Final CSR Submitted to Regulators', 'date', {span: 2}),
        f('z1102_irb_summary_dt', 'Date End-of-Study Summary Sent to IRBs', 'date', {span: 2}),
        f('z1102_lay_sent_sites', 'Lay Summary Approved & Distributed to Sites?', 'checkbox', {span: 2}),
        f('z1102_publication_ref', 'Peer-Reviewed Publication / Preprint DOI (if published)', 'text', {span: 2}),
      ],
    },
  ],
  'ETMF-Z11-003': [
    {
      id: 'z11-003-qc-signoff',
      title: 'Attendees, Double-Programming Verification & Unblinding Ticket',
      columns: 4,
      fields: [
        f('z1103_attendees', 'BDRM Key Attendees (PI / Med Monitor / DM / Stat / PV)', 'text', {span: 2}),
        f('z1103_lead_qc_prog', 'Independent QC Programmer Name & Software', 'text', {span: 2}),
        f('z1103_unlock_req_ref', 'Database Hard-Lock Certificate Ref (EDC-CRF-032)', 'text', {span: 2}),
        f('z1103_unblind_dt', 'Scheduled Controlled Unblinding Date/Time', 'text', {span: 2}),
      ],
    },
  ],
};
