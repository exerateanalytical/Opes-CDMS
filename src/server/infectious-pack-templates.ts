import type {TemplateSchema, TemplateSection} from '../shared/types.ts';
import type {SeedTemplate} from './catalog-data.ts';
import {PATIENT_BANNER_FULL} from './catalog-part-1.ts';

function makeSchema(
  hospitalBanner: string,
  sections: TemplateSection[],
  footerNote?: string,
): TemplateSchema {
  return {hospitalBanner, sections, footerNote};
}

const IDSR_AUTHORITY_SECTION: TemplateSection = {
  id: 'idsr-reporting',
  title: 'Public Health IDSR Notification & Clinician Sign-Off',
  columns: 4,
  fields: [
    {
      key: 'idsr_notified',
      label: 'Minsante / WHO IDSR Immediate Notification Status',
      type: 'select',
      options: [
        'Notified within 24 Hours (District Health Office)',
        'Pending Immediate Phone Alert (<2 Hours)',
        'Weekly Integrated IDSR Line List Only',
      ],
      span: 2,
      required: true,
    },
    {key: 'district_officer_contact', label: 'District Surveillance Officer Notified & Time', type: 'text', span: 2},
    {key: 'epid_week_id', label: 'IDSR Case / Epi-Week Reference No.', type: 'text', span: 2},
    {
      key: 'case_disposition',
      label: 'Disposition / Clinical Outcome',
      type: 'select',
      options: [
        'Admitted — Isolation Ward / ETC',
        'Admitted — General Medical / Pediatric Ward',
        'Referred to Tertiary Reference Center',
        'Outpatient Supervised Quarantine',
        'Recovered & Discharged',
        'Deceased (Safe Burial Protocol Activated)',
      ],
      span: 2,
    },
    {key: 'investigator_sig', label: 'Investigating Clinician / Surveillance Officer Signature', type: 'signature', span: 2, required: true},
    {key: 'medical_director_sig', label: 'Medical Director / IPC Lead Verification', type: 'signature', span: 2, required: true},
  ],
};

export const INFECTIOUS_PACK_TEMPLATES: SeedTemplate[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // 1. SEVERE MALARIA INPATIENT ARTESUNATE & PARASITEMIA MONITORING CHART
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'ID-MAL-001',
    title: 'Severe Malaria Inpatient Artesunate & Parasitemia Chart',
    departmentCode: 'ID',
    documentType: 'CHART',
    category: 'Infectious Disease',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'WHO-aligned severe Plasmodium falciparum management flowsheet capturing danger signs, weight-based IV Artesunate 0h/12h/24h dosing, oral ACT transition, serial capillary glucose/Hb, parasite clearance tracking, and transfusion/convulsion alerts.',
    retentionYears: 10,
    requiresCosign: true,
    schemaJson: makeSchema(
      'Infectious Disease & Internal Medicine · Severe Malaria Care Chart',
      [
        PATIENT_BANNER_FULL,
        {
          id: 'mal-severity',
          title: 'Critical Severe Malaria Danger Signs & Red Flags',
          description: 'Any checked severity criterion mandates immediate parenteral IV Artesunate within 30 minutes.',
          columns: 4,
          fields: [
            {
              key: 'malaria_severity_class',
              label: 'Severe Malaria Classification Alert',
              type: 'select',
              options: [
                'CRITICAL — Cerebral Malaria (GCS <11 / Blantyre <3)',
                'CRITICAL — Severe Anemia (Hb <5 g/dL or Hct <15%)',
                'CRITICAL — Hypoglycemia / Acidosis / Shock',
                'CRITICAL — Acute Kidney Injury / Blackwater Fever',
                'Uncomplicated Falciparum (Unable to Tolerate Oral)',
              ],
              span: 2,
              required: true,
            },
            {key: 'patient_weight_kg', label: 'Measured Body Weight', type: 'number', unit: 'kg', required: true},
            {key: 'gcs_blantyre', label: 'GCS (Adult) / Blantyre Coma Score (Child)', type: 'text', placeholder: 'e.g. GCS 15/15 or BCS 5/5', required: true},
            {key: 'chk_coma', label: 'Impaired consciousness, prostration, or >2 convulsions in 24h', type: 'checkbox', span: 2},
            {key: 'chk_pulm_shock', label: 'Respiratory distress / pulmonary edema or circulatory shock', type: 'checkbox', span: 2},
            {key: 'chk_jaundice_bleed', label: 'Clinical jaundice (Bilirubin >3 mg/dL) or spontaneous bleeding', type: 'checkbox', span: 2},
            {key: 'chk_anuria', label: 'Oliguria / anuria or dark coca-cola urine (hemoglobinuria)', type: 'checkbox', span: 2},
          ],
        },
        {
          id: 'mal-labs',
          title: 'Baseline Parasitology, Glucose & Organ-Function Labs',
          columns: 4,
          fields: [
            {key: 'malaria_rdt', label: 'Malaria RDT (HRP2 / pLDH) Result', type: 'select', options: ['Positive — P. falciparum', 'Positive — Mixed', 'Positive — Non-falciparum', 'Negative'], required: true},
            {key: 'baseline_parasitemia', label: 'Baseline Parasite Density', type: 'number', unit: 'parasites/µL', required: true},
            {key: 'baseline_hb', label: 'Baseline Hemoglobin (Hb)', type: 'number', unit: 'g/dL', required: true},
            {key: 'baseline_glucose', label: 'Random Blood Glucose (<40 mg/dL Critical)', type: 'number', unit: 'mg/dL', required: true},
            {key: 'serum_creatinine', label: 'Creatinine / Urea', type: 'text', placeholder: 'e.g. 1.1 mg/dL'},
            {key: 'serum_lactate', label: 'Venous/Arterial Lactate', type: 'number', unit: 'mmol/L'},
            {key: 'blood_group_rh', label: 'Blood Group (ABO) & Crossmatch Status', type: 'text', placeholder: 'For urgent pRBC transfusion if Hb <5'},
            {key: 'pregnancy_test', label: 'Pregnancy Test (Women of Childbearing Age)', type: 'select', options: ['Not Applicable', 'Negative', 'Positive — High-Risk Pregnancy']},
          ],
        },
        {
          id: 'mal-rx',
          title: 'WHO Parenteral Artesunate Regimen & ACT Step-Down Plan',
          columns: 4,
          fields: [
            {
              key: 'artesunate_dose_rule',
              label: 'Weight-Based IV Artesunate Dose Rule',
              type: 'select',
              options: [
                'Child <20 kg: 3.0 mg/kg/dose IV or IM',
                'Patient >=20 kg: 2.4 mg/kg/dose IV or IM',
                'Alternative IM Artemether (3.2 mg/kg load, then 1.6 mg/kg/d)',
              ],
              span: 2,
              required: true,
            },
            {key: 'calculated_dose_mg', label: 'Calculated Single Dose', type: 'number', unit: 'mg', required: true},
            {key: 'dextrose_bolus', label: 'Hypoglycemia 10%/50% Dextrose Protocol', type: 'select', options: ['Normoglycemic — D5 Maintenance', 'Bolus Given (2–5 mL/kg D10%)']},
            {
              key: 'artesunate_log',
              label: 'Artesunate Doses (0h, 12h, 24h, Day 2+) & Oral ACT Transition',
              type: 'items_table',
              span: 4,
              tableHeaders: ['Schedule (0h/12h/24h/48h)', 'Date & Time Given', 'Dose (mg) & Route', 'Parasite Density / Hb', 'Nurse Initials'],
            },
            {key: 'oral_act_stepdown', label: 'Full 3-Day Oral ACT Step-Down Prescribed (After >=24h IV & Tolerating Oral)', type: 'text', span: 4, placeholder: 'e.g. Artemether-Lumefantrine 80/480 mg PO BID × 3 days'},
          ],
        },
        {
          id: 'mal-vitals-io',
          title: '4-Hourly Vital Signs, Coma Score & Fluid Balance Monitoring',
          columns: 4,
          fields: [
            {key: 'vitals', label: 'Current Triage / Ward Vital Signs', type: 'vitals_grid', span: 4},
            {key: 'q4h_monitoring', label: 'Serial 4-Hourly Clinical & Dextrostix Flowsheet', type: 'items_table', span: 4, tableHeaders: ['Time', 'Temp / BP / HR', 'SpO2 (%)', 'Glucose (mg/dL)', 'Urine Output (mL) / GCS']},
            {key: 'physician_sig', label: 'Attending Physician Signature', type: 'signature', span: 2, required: true},
            {key: 'nurse_sig', label: 'Primary Ward Nurse Signature', type: 'signature', span: 2, required: true},
          ],
        },
      ],
      'Clinical safety rule: Recheck capillary glucose every 4 hours during IV quinine/artesunate or altered consciousness. Follow minimum 24h IV therapy with full 3-day oral ACT.',
    ),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. VIRAL HEPATITIS (HAV / HBV / HCV / HDV / HEV) STAGING & ANTIVIRAL FLOWSHEET
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'ID-HEP-002',
    title: 'Viral Hepatitis (HAV / HBV / HCV / HEV) Staging & Antiviral Flowsheet',
    departmentCode: 'ID',
    documentType: 'ASSESSMENT',
    category: 'Infectious Disease',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Comprehensive WHO/EASL/AASLD hepatitis clinic record covering acute/chronic serology (HAV/HBV/HCV/HDV/HEV), quantitative HBV DNA & HCV RNA viral load, APRI/FIB-4 fibrosis staging, pregnancy MTCT prevention (birth-dose HBIG + Tenofovir), and antiviral treatment tracking.',
    retentionYears: 20,
    requiresCosign: true,
    schemaJson: makeSchema(
      'Hepatology & Infectious Disease · Viral Hepatitis Clinic Flowsheet',
      [
        PATIENT_BANNER_FULL,
        {
          id: 'hep-serology',
          title: 'Comprehensive Hepatitis Serology & Virology Panel',
          columns: 4,
          fields: [
            {key: 'hep_type', label: 'Primary Hepatitis Diagnosis', type: 'select', options: ['Acute Hepatitis A (HAV)', 'Acute Hepatitis B (HBV)', 'Chronic Hepatitis B (HBV)', 'Hepatitis C (HCV)', 'HBV / HDV Co-infection', 'Hepatitis E (HEV)'], span: 2, required: true},
            {key: 'hbsag_result', label: 'HBsAg Result', type: 'select', options: ['Non-Reactive', 'Reactive', 'Pending'], required: true},
            {key: 'hbeag_result', label: 'HBeAg / Anti-HBe Status', type: 'select', options: ['HBeAg Negative / Anti-HBe+', 'HBeAg Positive (High Infectivity)', 'Not Performed']},
            {key: 'anti_hbc_igm', label: 'Anti-HBc IgM / Total', type: 'select', options: ['Negative', 'IgM Positive (Acute)', 'Total+ / IgM- (Chronic)', 'Not Performed']},
            {key: 'anti_hcv_result', label: 'Anti-HCV Antibody Result', type: 'select', options: ['Non-Reactive', 'Reactive', 'Not Performed']},
            {key: 'hav_hev_igm', label: 'Anti-HAV IgM / Anti-HEV IgM Result', type: 'select', options: ['Both Negative', 'Anti-HAV IgM Positive', 'Anti-HEV IgM Positive', 'Not Performed']},
            {key: 'hdv_hiv_coinfect', label: 'HDV Antibody & HIV 1/2 Screen', type: 'select', options: ['HDV- / HIV-', 'HDV Positive', 'HIV Positive (Co-infection)', 'Pending']},
            {key: 'hbv_dna_vl', label: 'Quantitative HBV DNA Viral Load', type: 'text', unit: 'IU/mL', span: 2, placeholder: 'e.g. Undetectable or 24,500 IU/mL'},
            {key: 'hcv_rna_vl', label: 'Quantitative HCV RNA Viral Load & Genotype', type: 'text', unit: 'IU/mL', span: 2, placeholder: 'e.g. 1.2e6 IU/mL · Genotype 1/4'},
          ],
        },
        {
          id: 'hep-staging',
          title: 'Liver Injury, Fibrosis (APRI / FIB-4) & HCC Ultrasound Surveillance',
          columns: 4,
          fields: [
            {key: 'alt_val', label: 'ALT (SGPT)', type: 'number', unit: 'U/L', required: true},
            {key: 'ast_val', label: 'AST (SGOT)', type: 'number', unit: 'U/L', required: true},
            {key: 'platelets_val', label: 'Platelets (for APRI / FIB-4)', type: 'number', unit: '×10⁹/L'},
            {key: 'inr_bili', label: 'INR & Total Bilirubin (Acute Failure Alert if INR >=1.5)', type: 'text', placeholder: 'e.g. INR 1.1 · TBil 1.0 mg/dL'},
            {key: 'apri_fib4_score', label: 'APRI / FIB-4 Score & FibroScan (kPa)', type: 'text', span: 2, placeholder: 'APRI >2.0 or LSM >12.5 kPa suggests cirrhosis'},
            {key: 'afp_usg_status', label: 'Alpha-Fetoprotein (AFP) & 6-Monthly Liver Ultrasound', type: 'text', span: 2, placeholder: 'e.g. AFP 4.2 ng/mL · No focal lesion'},
            {key: 'decompensation_alert', label: 'Critical Cirrhosis / Hepatic Failure Red Flags', type: 'select', options: ['Compensated — None', 'CRITICAL — Encephalopathy / Ascites / Variceal Bleed', 'CRITICAL — Acute Liver Failure (INR >=1.5)'], span: 4},
          ],
        },
        {
          id: 'hep-mtct-precaution',
          title: 'Pregnancy MTCT Prevention & Household Precaution Alert',
          columns: 4,
          fields: [
            {key: 'pregnancy_status', label: 'Pregnancy / Maternal Prevention Precaution', type: 'select', options: ['Not Pregnant / N/A', 'Pregnant — Start TDF at Week 28 if HBV DNA >=200,000', 'Postpartum — Newborn HBIG + Birth-Dose HepB Vaccine Required'], span: 2},
            {key: 'household_vaccination', label: 'Household & Sexual Contacts Screened & Vaccinated', type: 'select', options: ['Completed', 'Scheduled — Dose 1 Given', 'Pending Referral'], span: 2},
          ],
        },
        {
          id: 'hep-rx',
          title: 'Antiviral Therapy Regimen, Adherence & Monitoring Plan',
          columns: 4,
          fields: [
            {
              key: 'antiviral_regimen',
              label: 'Selected Antiviral Treatment Plan',
              type: 'select',
              options: [
                'Tenofovir Disoproxil (TDF 300 mg Daily) — HBV',
                'Tenofovir Alafenamide (TAF 25 mg) / Entecavir 0.5 mg — HBV',
                'Sofosbuvir / Velpatasvir (400/100 mg × 12 wks) — HCV',
                'Sofosbuvir / Daclatasvir (400/60 mg × 12–24 wks) — HCV',
                'Supportive Care & Monitoring Only (No Immediate Antiviral)',
              ],
              span: 2,
              required: true,
            },
            {key: 'renal_baseline', label: 'Baseline eGFR / CrCl Verified Prior to TDF', type: 'text', span: 2},
            {key: 'medications', label: 'Prescribed Antivirals & Hepatoprotective Care', type: 'medication_table', span: 4},
            {key: 'clinician_sig', label: 'Attending Physician / Hepatologist Signature', type: 'signature', span: 2, required: true},
            {key: 'patient_sig', label: 'Patient Counseling & Follow-Up Signature', type: 'signature', span: 2},
          ],
        },
      ],
    ),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. EBOLA & VIRAL HEMORRHAGIC FEVER (EVD / MARBURG / LASSA) IDSR CASE FORM
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'ID-VHF-003',
    title: 'Ebola & Viral Hemorrhagic Fever (VHF) IDSR Case Investigation',
    departmentCode: 'ID',
    documentType: 'REPORT',
    category: 'Outbreak Surveillance',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'High-consequence Viral Hemorrhagic Fever (Ebola, Marburg, Lassa, CCHF) immediate IDSR case investigation form with Red isolation alert, 21-day epidemiological exposure history, clinical bleeding assessment, UN 2814 specimen chain-of-custody, and rapid outbreak notification.',
    retentionYears: 25,
    requiresCosign: true,
    schemaJson: makeSchema(
      'Outbreak & Biosafety Command · Viral Hemorrhagic Fever (VHF) Case Form',
      [
        PATIENT_BANNER_FULL,
        {
          id: 'vhf-red-alert',
          title: 'CRITICAL Biohazard Alert & VHF Case Classification',
          description: 'Suspected VHF requires immediate single-room isolation, zero invasive phlebotomy without full VHF PPE, and immediate District/MINSANTE alert.',
          columns: 4,
          fields: [
            {
              key: 'vhf_suspected_agent',
              label: 'Suspected Pathogen Alert',
              type: 'select',
              options: [
                'Suspected Ebola Virus Disease (EVD)',
                'Suspected Marburg Virus Disease',
                'Suspected Lassa Fever',
                'Crimean-Congo / Other VHF',
              ],
              span: 2,
              required: true,
            },
            {
              key: 'vhf_classification',
              label: 'IDSR Case Classification',
              type: 'select',
              options: [
                'SUSPECTED CASE — Immediate Isolation',
                'PROBABLE CASE — Epi-Linked',
                'CONFIRMED CASE (PCR Positive — CRITICAL)',
                'RULED OUT / Non-Case (2 Negative PCRs >=48h)',
              ],
              span: 2,
              required: true,
            },
            {key: 'isolation_unit', label: 'VHF Isolation Bay / ETC Zone Assigned', type: 'text', required: true, span: 2},
            {key: 'symptom_onset_date', label: 'Exact Date of Fever / Symptom Onset', type: 'date', required: true},
            {key: 'triage_isolation_time', label: 'Time Placed in VHF Isolation', type: 'time', required: true},
          ],
        },
        {
          id: 'vhf-epi',
          title: '21-Day Epidemiological Exposure & Precaution History',
          columns: 4,
          fields: [
            {key: 'exp_contact_case', label: 'Contact with known/suspected Ebola/VHF case or bodily fluids (<21 days)', type: 'checkbox', span: 2},
            {key: 'exp_funeral', label: 'Attended funeral or touched corpse (<21 days)', type: 'checkbox', span: 2},
            {key: 'exp_healthcare', label: 'Healthcare worker / laboratory exposure without full PPE (<21 days)', type: 'checkbox', span: 2},
            {key: 'exp_animal_travel', label: 'Bushmeat / bat / primate contact or travel to active outbreak zone', type: 'checkbox', span: 2},
            {key: 'travel_location_details', label: 'Villages, Health Facilities & Travel History (Past 21 Days)', type: 'textarea', rows: 2, span: 4, required: true},
          ],
        },
        {
          id: 'vhf-clinical',
          title: 'Clinical Presentation, Bleeding & Vital Signs',
          columns: 4,
          fields: [
            {key: 'vitals', label: 'Isolation Bedside Vital Signs', type: 'vitals_grid', span: 4},
            {key: 'bleeding_signs', label: 'Unexplained Hemorrhagic Bleeding Signs', type: 'select', options: ['None Observed', 'CRITICAL — Melena / Hematemesis', 'CRITICAL — Gingival / Nasal / IV Site Oozing', 'CRITICAL — Petechiae / Vaginal Bleeding'], span: 2, required: true},
            {key: 'gi_neuro_signs', label: 'Intense Fatigue, Vomiting, Diarrhea, Hiccups or Confusion', type: 'text', span: 2},
          ],
        },
        {
          id: 'vhf-specimen',
          title: 'VHF Reference Lab Specimen Referral (UN 2814 Category A)',
          columns: 4,
          fields: [
            {key: 'specimen_collected', label: '4 mL Whole Blood EDTA Specimen Collected (Full VHF PPE)', type: 'select', options: ['Collected — Triple-Packaged UN 2814', 'Oral Swab (Post-Mortem)', 'Pending Collection'], span: 2, required: true},
            {key: 'reference_lab_dest', label: 'Reference Laboratory (e.g. CPC Yaoundé / NCDC / INRB)', type: 'text', span: 2},
            {key: 'vhf_pcr_result', label: 'RT-PCR Diagnostic Result', type: 'select', options: ['Pending Reference Lab', 'POSITIVE — VHF Confirmed (CRITICAL)', 'Negative Day <3 (Repeat Required at 72h)', 'Negative >=72h — Ruled Out'], span: 2},
            {key: 'malaria_rdt_concurrent', label: 'Concurrent Malaria RDT / Differential Screening', type: 'select', options: ['Not Done', 'Negative', 'Positive — Treat Concurrent Malaria'], span: 2},
          ],
        },
        IDSR_AUTHORITY_SECTION,
      ],
      'CRITICAL BIOSAFETY NOTICE: Do NOT perform routine open centrifugation or unsafe needle recapping on suspected VHF samples. Activate supervised PPE buddy checks.',
    ),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. HIGH-CONSEQUENCE ISOLATION & PPE DONNING / DOFFING BIOSAFETY CHECKLIST
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'ID-PPE-004',
    title: 'High-Consequence Isolation & PPE Donning/Doffing Checklist',
    departmentCode: 'ID',
    documentType: 'CHECKLIST',
    category: 'Infection Control',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Supervised buddy-system biosafety checklist for entering Ebola/VHF, Mpox, or MDR-TB isolation zones—enforcing step-by-step PPE donning, high-risk doffing sequence, 0.5% chlorine disinfection, and biohazard waste exit verification.',
    retentionYears: 10,
    requiresCosign: true,
    schemaJson: makeSchema(
      'Infection Prevention & Control · Supervised PPE & Isolation Zone Log',
      [
        {
          id: 'ppe-zone-alert',
          title: 'Isolation Precaution Level & Zone Access Precaution',
          columns: 4,
          fields: [
            {key: 'isolation_zone', label: 'Isolation Unit / Room / Tent ID', type: 'text', required: true, span: 2},
            {
              key: 'pathogen_precaution',
              label: 'Pathogen Precaution Protocol Required',
              type: 'select',
              options: [
                'VHF Enhanced Full PPE (Ebola / Marburg / Lassa)',
                'Contact + Airborne PPE (Mpox / Avian Flu / SARS)',
                'Airborne N95/FFP2 Isolation (MDR-TB / Measles)',
              ],
              span: 2,
              required: true,
            },
            {key: 'staff_entering', label: 'Staff Member Name & Role Entering Zone', type: 'text', required: true, span: 2},
            {key: 'buddy_observer', label: 'Trained PPE Safety Observer ("Buddy") Name', type: 'text', required: true, span: 2},
            {key: 'entry_date', label: 'Date', type: 'date', required: true},
            {key: 'entry_time', label: 'Zone Entry Time', type: 'time', required: true},
            {key: 'exit_time', label: 'Zone Exit Time (Max 45–60 min Recommended)', type: 'time'},
            {key: 'patient_mrn_ref', label: 'Patient MRN / Bed Ref (Optional)', type: 'text'},
          ],
        },
        {
          id: 'ppe-donning',
          title: 'Step 1 — Supervised PPE Donning Verification (Clean Zone)',
          columns: 2,
          fields: [
            {key: 'don_hydration', label: 'Clinician hydrated, jewelry/watches/phone removed, scrubs & closed waterproof boots worn', type: 'checklist_row', span: 2},
            {key: 'don_inner_gloves', label: 'Hand hygiene performed & inner nitrile gloves applied (cuff tucked inside suit)', type: 'checklist_row', span: 2},
            {key: 'don_coverall_respirator', label: 'Fluid-impervious coverall zipped, N95/FFP2 respirator fit-checked, hood & goggles/face shield sealed', type: 'checklist_row', span: 2},
            {key: 'don_apron_outer', label: 'Heavy waterproof apron worn + outer long-cuff gloves pulled cleanly over coverall sleeves', type: 'checklist_row', span: 2},
          ],
        },
        {
          id: 'ppe-doffing',
          title: 'Step 2 — High-Risk Supervised PPE Doffing & Decontamination (Red Zone Exit)',
          description: 'CRITICAL EXPOSURE PREVENTION: Observer reads each step aloud; disinfect outer gloves with 0.5% chlorine or ABHR between EVERY removal step.',
          columns: 2,
          fields: [
            {key: 'dof_apron_boots', label: 'Visibly soiled apron wiped/removed + boots stepped through 0.5% chlorine footbath (or overshoes removed)', type: 'checklist_row', span: 2},
            {key: 'dof_outer_gloves', label: 'Outer gloves removed via glove-in-glove technique without snapping; inner gloves sanitized', type: 'checklist_row', span: 2},
            {key: 'dof_hood_suit', label: 'Hood & coverall unzipped and rolled slowly downward inside-out away from scrubs', type: 'checklist_row', span: 2},
            {key: 'dof_eye_mask', label: 'Goggles/face shield & N95 removed from back straps only (eyes closed/leaning forward); inner gloves removed + 40s soap wash', type: 'checklist_row', span: 2},
            {key: 'breach_incident', label: 'CRITICAL PPE Breach / Needle-Stick / Splash Alert', type: 'select', options: ['None — Clean Doffing Verified', 'CRITICAL — Breach Occurred (Activate Post-Exposure Protocol Immediately)'], span: 2, required: true},
          ],
        },
        {
          id: 'ppe-signoff',
          title: 'Biosafety Buddy Attestation & Signatures',
          columns: 2,
          fields: [
            {key: 'staff_sig', label: 'Clinician Signature (Post-Doffing)', type: 'signature', required: true},
            {key: 'observer_sig', label: 'Trained Safety Observer Signature', type: 'signature', required: true},
          ],
        },
      ],
    ),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. OUTBREAK CONTACT TRACING & 21-DAY DAILY SYMPTOM LINE LIST
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'ID-CT-005',
    title: 'Outbreak Contact Tracing & 21-Day Monitoring Line List',
    departmentCode: 'ID',
    documentType: 'FORM',
    category: 'Outbreak Surveillance',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'LANDSCAPE',
    description:
      'WHO IDSR contact tracing and daily active surveillance line list for Ebola, Marburg, Mpox, Cholera, Measles, or Meningitis outbreaks—mapping risk stratification, 21-day fever tracking, ring vaccination/PEP eligibility, and suspect-case isolation triggers.',
    retentionYears: 15,
    requiresCosign: true,
    schemaJson: makeSchema(
      'Epidemiology & Outbreak Response · Contact Tracing Line List',
      [
        {
          id: 'ct-index-alert',
          title: 'Index Case Reference & Pathogen Alert',
          columns: 4,
          fields: [
            {key: 'outbreak_pathogen', label: 'Outbreak Pathogen / Disease', type: 'select', options: ['Ebola / Marburg VHF (21-Day Follow-Up)', 'Mpox (21-Day Follow-Up)', 'Yellow Fever / Viral Encephalitis', 'Cholera / Meningitis', 'Measles / Respiratory Outbreak'], span: 2, required: true},
            {key: 'index_case_id', label: 'Index Case IDSR Code & Patient Name', type: 'text', required: true, span: 2},
            {key: 'health_district', label: 'Health Area / District / Community', type: 'text', required: true, span: 2},
            {key: 'follow_up_window', label: '21-Day Monitoring Window (Start – End Date)', type: 'text', required: true, span: 2},
          ],
        },
        {
          id: 'ct-matrix',
          title: 'Contact Precaution Risk Tiers & 21-Day Daily Follow-Up Matrix',
          description: 'If ANY contact develops Temp >=38.0°C, rash, bleeding, or diarrhea, trigger IMMEDIATE isolation & case investigation.',
          columns: 4,
          fields: [
            {
              key: 'contact_linelist',
              label: 'Exposed Contacts Register & Symptom Surveillance Log',
              type: 'items_table',
              span: 4,
              tableHeaders: ['Contact Name & Phone', 'Age / Sex', 'Exposure Type & Date', 'Risk Tier & Ring Vax / PEP', 'Temp ≥38°C / Days 1–21 Status'],
            },
            {key: 'symptomatic_escalations', label: 'Contacts Converted to Suspect Case (Urgent Alert Details)', type: 'textarea', rows: 2, span: 4},
          ],
        },
        {
          id: 'ct-signoff',
          title: 'Surveillance Team & District Sign-Off',
          columns: 2,
          fields: [
            {key: 'tracer_sig', label: 'Contact Tracing Supervisor Signature', type: 'signature', required: true},
            {key: 'epi_lead_sig', label: 'District Epidemiologist / ID Lead Signature', type: 'signature', required: true},
          ],
        },
      ],
    ),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. MPOX (MONKEYPOX) CASE INVESTIGATION, LESION STAGING & ISOLATION FORM
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'ID-MPOX-006',
    title: 'Mpox (Monkeypox) Case Investigation & Lesion Staging Form',
    departmentCode: 'ID',
    documentType: 'ASSESSMENT',
    category: 'Outbreak Surveillance',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Complete WHO Mpox surveillance and clinical management record covering clade/outbreak risk, prodromal lymphadenopathy, synchronized/asynchronous lesion staging (macule to crust), anatomical mapping, lesion-swab MPXV PCR collection, and isolation clearance criteria.',
    retentionYears: 15,
    requiresCosign: true,
    schemaJson: makeSchema(
      'Infectious Disease · Mpox (Monkeypox) Clinical & Surveillance Assessment',
      [
        PATIENT_BANNER_FULL,
        {
          id: 'mpox-alert',
          title: 'Mpox Case Classification, Clade & Isolation Precaution Alert',
          columns: 4,
          fields: [
            {key: 'mpox_classification', label: 'Mpox Case Classification', type: 'select', options: ['Suspected Case', 'Probable Case', 'Confirmed Case (PCR Positive — CRITICAL)', 'Discarded'], span: 2, required: true},
            {key: 'mpox_isolation', label: 'Contact & Droplet Isolation Precaution', type: 'select', options: ['Strict Inpatient Isolation Room', 'Supervised Home Isolation (Single Room / Lesions Covered)', 'Isolation Cleared (All Scabs Fallen Off)'], span: 2, required: true},
            {key: 'onset_rash_date', label: 'Date of Fever & Rash Onset', type: 'date', required: true},
            {key: 'prior_vaccine', label: 'Prior Smallpox / MVA-BN (JYNNEOS) Vaccine', type: 'select', options: ['Unvaccinated', 'Vaccinated Childhood (>20 yrs)', 'MVA-BN Dose 1/2 (<1 yr)', 'Unknown']},
            {key: 'hiv_immune_status', label: 'HIV / Immunocompromised Severity Risk', type: 'select', options: ['HIV Negative / Immunocompetent', 'HIV Positive on ART (CD4 >=200)', 'CRITICAL — Advanced HIV (CD4 <200) / Pregnant / Pediatric <8y'], span: 2},
          ],
        },
        {
          id: 'mpox-lesions',
          title: 'Vital Signs, Lymphadenopathy & Lesion Stage Mapping',
          columns: 4,
          fields: [
            {key: 'vitals', label: 'Clinical Vital Signs', type: 'vitals_grid', span: 4},
            {key: 'lesion_stage', label: 'Predominant Lesion Morphologies Present', type: 'select', options: ['Macules / Papules (Early)', 'Vesicles / Pustules (Active Infectious)', 'Umbilicated Pustules + Crusts', 'Healing Scabs / Re-epithelialization'], span: 2, required: true},
            {key: 'lesion_burden', label: 'Estimated Total Skin Lesion Count', type: 'select', options: ['Mild (<25 lesions)', 'Moderate (25–99 lesions)', 'Severe (100–250 lesions)', 'CRITICAL Grave (>250 / Confluent)'], span: 2, required: true},
            {key: 'lesion_sites', label: 'Anatomical Sites (Face, Palms/Soles, Oral, Ocular, Anogenital)', type: 'text', span: 3, placeholder: 'Specify corneal/ocular, pharyngeal, or genital involvement'},
            {key: 'lymphadenopathy', label: 'Lymphadenopathy (Cervical / Axillary / Inguinal)', type: 'select', options: ['Absent', 'Present (Classic Mpox Sign)']},
          ],
        },
        {
          id: 'mpox-lab-tx',
          title: 'Lesion Swab MPXV PCR Lab & Supportive / Antiviral Care',
          columns: 4,
          fields: [
            {key: 'swab_specimen', label: 'Paired Dry Lesion Swabs / Crusts Collected (Viral Media)', type: 'select', options: ['2 Swabs + EDTA Collected', 'Swab Only Collected', 'Pending'], span: 2, required: true},
            {key: 'mpox_pcr_result', label: 'MPXV Real-Time PCR Result', type: 'select', options: ['Pending Reference Lab', 'POSITIVE — Clade I', 'POSITIVE — Clade II', 'POSITIVE — Unspecified Clade', 'Negative'], span: 2},
            {key: 'supportive_antiviral_plan', label: 'Pain Control, Secondary Bacterial Skin Care, Ocular Drops & Tecovirimat Eligibility', type: 'textarea', rows: 2, span: 4},
          ],
        },
        IDSR_AUTHORITY_SECTION,
      ],
    ),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. YELLOW FEVER ACUTE JAUNDICE SURVEILLANCE (IDSR) & IGM LAB REQUEST
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'ID-YF-007',
    title: 'Yellow Fever Acute Jaundice Surveillance (IDSR) & Lab Request',
    departmentCode: 'ID',
    documentType: 'REPORT',
    category: 'Outbreak Surveillance',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'WHO/MINSANTE integrated disease surveillance form for acute fever and jaundice within 14 days—capturing Yellow Fever vaccination verification, hemorrhagic/renal failure signs, 2–8°C serum dispatch for IgM ELISA/RT-PCR, and vector control response.',
    retentionYears: 15,
    requiresCosign: true,
    schemaJson: makeSchema(
      'IDSR Epidemiological Surveillance · Suspected Yellow Fever Case Form',
      [
        PATIENT_BANNER_FULL,
        {
          id: 'yf-case-def',
          title: 'WHO Suspected Yellow Fever Alert & Prior Vaccination Check',
          columns: 4,
          fields: [
            {key: 'yf_case_status', label: 'Suspected Case Definition Met (Acute Fever + Jaundice <=14d)', type: 'select', options: ['SUSPECTED CASE — Alert District Lab Immediately', 'CONFIRMED — YF IgM+ / PCR+ (CRITICAL)', 'Discarded / Alternative Hepatitis or Malaria'], span: 2, required: true},
            {key: 'yf_vax_history', label: 'Prior Yellow Fever Vaccination Verified (Card / Batch)', type: 'select', options: ['Unvaccinated', 'Unknown Status', 'Vaccinated >10 Days Prior (Lot Verified)', 'Vaccinated <10 Days Ago'], span: 2, required: true},
            {key: 'fever_onset_date', label: 'Date of Fever Onset', type: 'date', required: true},
            {key: 'jaundice_onset_date', label: 'Date Jaundice Appeared', type: 'date', required: true},
            {key: 'toxic_phase_bleed', label: 'CRITICAL Toxic Phase Signs (Hematemesis / Melena / Epistaxis / Anuria)', type: 'select', options: ['Absent', 'CRITICAL — Hemorrhagic Vomiting / Bleeding', 'CRITICAL — Oliguria / Hepatorenal Dysfunction'], span: 2},
          ],
        },
        {
          id: 'yf-lab-dispatch',
          title: 'Serum Specimen Cold-Chain Dispatch (2–8°C) & Differential Labs',
          columns: 4,
          fields: [
            {key: 'serum_collection_date', label: 'Serum Collection Date (5 mL Gold SST)', type: 'date', required: true},
            {key: 'cold_chain_temp', label: 'Cold-Box Dispatch Temp (2–8°C)', type: 'text', placeholder: 'e.g. 4.2°C'},
            {key: 'yf_igm_pcr_result', label: 'Reference Lab YF IgM ELISA / RT-PCR Result', type: 'select', options: ['Pending Reference Lab', 'POSITIVE — Yellow Fever Confirmed (CRITICAL)', 'Negative — Ruled Out', 'Cross-Reactive Flavivirus — PRNT Needed'], span: 2},
            {key: 'alt_ast_bili', label: 'ALT / AST / Bilirubin / Creatinine', type: 'text', span: 2},
            {key: 'malaria_hep_exclude', label: 'Malaria Smear & Hepatitis A/B/E Screen Result', type: 'text', span: 2},
            {key: 'vector_control', label: 'Aedes Mosquito Control & Ring Vaccination Triggered', type: 'checkbox', span: 4},
          ],
        },
        IDSR_AUTHORITY_SECTION,
      ],
    ),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 8. INTERNATIONAL CERTIFICATE OF VACCINATION OR PROPHYLAXIS (ICVP YELLOW CARD)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'CERT-ICVP-008',
    title: 'International Certificate of Vaccination or Prophylaxis (ICVP Yellow Card)',
    departmentCode: 'ADMIN',
    documentType: 'CERTIFICATE',
    category: 'Legal & Discharge',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'QR-verifiable IHR (2005) compliant vaccination certificate for Yellow Fever, Meningococcal ACWY, Polio (IPV), Cholera, and Hepatitis A/B—featuring passport identity, manufacturer batch numbers, lifetime validity tracking, medical exemption section, and Hospital Seal Studio stamp.',
    retentionYears: 25,
    requiresCosign: true,
    schemaJson: makeSchema(
      'WHO IHR (2005) Authorized Vaccination Center · Official ICVP Certificate',
      [
        PATIENT_BANNER_FULL,
        {
          id: 'icvp-traveler',
          title: 'International Traveler & Passport Verification',
          columns: 4,
          fields: [
            {key: 'passport_number', label: 'Passport / Travel Document No.', type: 'text', required: true, span: 2},
            {key: 'nationality', label: 'Nationality / Issuing Country', type: 'text', required: true},
            {key: 'traveler_destination', label: 'Destination Country / Port of Entry', type: 'text'},
            {key: 'center_designation_code', label: 'Authorized Yellow Fever Vaccination Center Designation Code', type: 'text', required: true, span: 2},
            {key: 'certificate_serial', label: 'Official ICVP Certificate Serial No.', type: 'text', span: 2},
          ],
        },
        {
          id: 'icvp-vaccines',
          title: 'Administered Vaccines, Manufacturer Batch/Lot & Validity (IHR 2005)',
          columns: 4,
          fields: [
            {key: 'primary_vaccine', label: 'Primary International Vaccine Administered', type: 'select', options: ['Yellow Fever (17D Live Attenuated — Valid for Life from Day +10)', 'Meningococcal ACWY Conjugate (Hajj / Umrah / Belt)', 'Poliomyelitis IPV Booster (PHEIC Requirement)', 'Hepatitis A / Hepatitis B / Typhoid', 'Oral Cholera Vaccine'], span: 2, required: true},
            {key: 'vaccine_brand_batch', label: 'Manufacturer, Vaccine Brand & Batch/Lot No.', type: 'text', required: true, span: 2, placeholder: 'e.g. Sanofi Stamaril · Lot W3A412'},
            {key: 'admin_date', label: 'Date of Vaccination', type: 'date', required: true},
            {key: 'valid_from_date', label: 'Certificate Valid From (Date + 10 Days for YF)', type: 'date', required: true},
            {key: 'valid_until', label: 'Valid Until (Life of Person for Yellow Fever)', type: 'text', defaultValue: 'Life of person vaccinated (IHR Annex 7)', span: 2},
            {
              key: 'vaccines_table',
              label: 'Additional Travel Vaccines & Prophylaxis Record',
              type: 'items_table',
              span: 4,
              tableHeaders: ['Disease / Vaccine', 'Manufacturer & Batch No.', 'Date Given', 'Valid Until', 'Administering Clinician'],
            },
          ],
        },
        {
          id: 'icvp-exemption',
          title: 'Medical Contraindication / Precaution Waiver (If Vaccine Not Given)',
          columns: 4,
          fields: [
            {key: 'contraindication_status', label: 'Contraindication Exemption Applies', type: 'select', options: ['No — Full Vaccination Administered', 'YES — Medical Exemption (Age <9m, Egg Allergy, Thymus/Immunosuppression, Pregnancy)'], span: 2},
            {key: 'exemption_valid_until', label: 'Exemption Waiver Valid Until', type: 'date', span: 2},
            {key: 'exemption_medical_reason', label: 'Specific Clinical Contraindication & Risk Justification', type: 'textarea', rows: 2, span: 2},
            {key: 'alternative_prophylaxis', label: 'Alternative Vector/Travel Prophylaxis Counseling Given', type: 'textarea', rows: 2, span: 2},
          ],
        },
        {
          id: 'icvp-auth',
          title: 'Authorized Supervising Clinician Signature & Official Stamp Seal',
          columns: 2,
          fields: [
            {key: 'clinician_name_title', label: 'Supervising Clinician Full Name & Professional Title', type: 'text', required: true},
            {key: 'clinician_license', label: 'Medical Council Registration / License No.', type: 'text', required: true},
            {key: 'vaccinator_sig', label: 'Clinician Signature', type: 'signature', required: true},
            {key: 'director_stamp_sig', label: 'Official Center Director Co-Sign & Stamp Seal', type: 'signature', required: true},
          ],
        },
      ],
      'IHR (2005) Notice: Yellow Fever protection begins 10 days after vaccination and remains valid for life. Verify authenticity via the document QR code.',
    ),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 9. CHOLERA / ACUTE WATERY DIARRHEA (AWD) CTC TRIAGE & REHYDRATION CHART
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'ID-CHOL-009',
    title: 'Cholera & Acute Watery Diarrhea (AWD) Rehydration Chart',
    departmentCode: 'ID',
    documentType: 'CHART',
    category: 'Outbreak Surveillance',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Cholera Treatment Center (CTC/ORT) bedside chart implementing WHO Plan A/B/C fluid resuscitation (Ringer’s Lactate 100 mL/kg fast bolus for severe dehydration), rice-water stool RDT/culture confirmation, weight-based doxycycline/azithromycin, and cholera-cot I/O balance.',
    retentionYears: 10,
    requiresCosign: false,
    schemaJson: makeSchema(
      'Cholera Treatment Center (CTC) · Dehydration & Rehydration Flowsheet',
      [
        PATIENT_BANNER_FULL,
        {
          id: 'chol-triage',
          title: 'WHO Dehydration Assessment & Critical Plan C Alert',
          columns: 4,
          fields: [
            {
              key: 'dehydration_plan',
              label: 'WHO Dehydration Classification & Plan',
              type: 'select',
              options: [
                'Plan C — CRITICAL SEVERE DEHYDRATION (Lethargic / Absent Pulse -> IV 100 mL/kg)',
                'Plan B — Some Dehydration (Restless / Sunken Eyes / Thirsty -> 75 mL/kg ORS 4h)',
                'Plan A — No Clinical Dehydration (Home / Oral ORS + Zinc)',
              ],
              span: 3,
              required: true,
            },
            {key: 'patient_weight', label: 'Weight', type: 'number', unit: 'kg', required: true},
            {key: 'rice_water_stool', label: 'Profuse Rice-Water Stool & Vomiting Frequency', type: 'text', span: 2, required: true},
            {key: 'cholera_rdt', label: 'Cholera RDT / Stool Culture Result', type: 'select', options: ['Pending', 'Positive — Vibrio cholerae O1/O139 (CRITICAL)', 'Negative'], span: 2},
          ],
        },
        {
          id: 'chol-fluids-rx',
          title: 'IV Ringer’s Lactate / ORS Volume & Targeted Antibiotic Plan',
          columns: 4,
          fields: [
            {key: 'vitals', label: 'Baseline Vital Signs (Pulse Volume & Capillary Refill)', type: 'vitals_grid', span: 4},
            {key: 'iv_bolus_target', label: 'Calculated IV Ringer’s Lactate Total (100 mL/kg)', type: 'number', unit: 'mL'},
            {key: 'ors_target_ml', label: 'ORS Target Volume (75 mL/kg over 4h)', type: 'number', unit: 'mL'},
            {key: 'cholera_abx', label: 'Targeted Antibiotic & Pediatric Zinc (Severe/Pregnant/Co-morbidity)', type: 'select', options: ['Doxycycline 300 mg PO Single Dose (Adult)', 'Azithromycin 1 g PO Single Dose (Pregnant) / 20 mg/kg (Child)', 'Zinc 20 mg/d × 10–14d (Child <5y)', 'Not Indicated (Mild)'], span: 2},
            {
              key: 'cholera_io_table',
              label: 'Hourly Fluid Input (IV + ORS) vs. Cholera Cot Stool/Vomit Output Log',
              type: 'items_table',
              span: 4,
              tableHeaders: ['Hour', 'BP / Pulse / Alertness', 'IV Ringer In (mL)', 'ORS In (mL)', 'Stool + Vomit Out (mL) & Clinician'],
            },
            {key: 'ipc_chlorine', label: 'CTC Disinfection Precaution: Stool buckets treated with 2% chlorine & hands washed with 0.05% chlorine', type: 'checkbox', span: 4},
            {key: 'clinician_sig', label: 'CTC Clinician / Nurse Signature', type: 'signature', span: 4, required: true},
          ],
        },
      ],
    ),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 10. BACTERIAL MENINGITIS EPIDEMIC CASE & CSF DIAGNOSTIC REPORT
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'ID-MEN-010',
    title: 'Bacterial Meningitis Case Notification & CSF Lab Report',
    departmentCode: 'ID',
    documentType: 'REPORT',
    category: 'Outbreak Surveillance',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Meningitis belt epidemic surveillance and lumbar puncture diagnostic form tracking acute meningeal triad, petechial shock red flags, CSF macroscopic turbidity/WBC/protein/glucose/Gram stain/PCR, STAT empiric Ceftriaxone, and household Ciprofloxacin chemoprophylaxis.',
    retentionYears: 15,
    requiresCosign: true,
    schemaJson: makeSchema(
      'Emergency & IDSR Meningitis Belt · Case & CSF Diagnostic Report',
      [
        PATIENT_BANNER_FULL,
        {
          id: 'men-alert',
          title: 'CRITICAL Acute Meningitis Triad & Meningococcemia Red Flags',
          columns: 4,
          fields: [
            {key: 'meningitis_classification', label: 'Epidemic Case Classification', type: 'select', options: ['Suspected Acute Meningitis', 'Probable (Turbid CSF / Gram Diplococci)', 'CONFIRMED — N. meningitidis / S. pneumoniae / H. influenzae (CRITICAL)', 'Viral / Other Aseptic'], span: 2, required: true},
            {key: 'droplet_isolation', label: 'Droplet Isolation Precaution (First 24h Effective Antibiotics)', type: 'select', options: ['Activated — Mask & Single Room', 'Not Required (>24h Abx)'], span: 2, required: true},
            {key: 'clinical_triad', label: 'Fever, Neck Stiffness, Bulging Fontanelle, Photophobia or Seizures', type: 'text', span: 2, required: true},
            {key: 'petechiae_shock', label: 'CRITICAL Non-Blanching Petechial Rash or Septic Shock', type: 'select', options: ['Absent', 'CRITICAL — Petechial / Purpuric Rash Present'], span: 2},
          ],
        },
        {
          id: 'men-csf',
          title: 'Lumbar Puncture CSF Chemistry, Microscopy & PCR Findings',
          columns: 4,
          fields: [
            {key: 'csf_appearance', label: 'CSF Macroscopic Appearance', type: 'select', options: ['Clear / Colorless', 'Xanthochromic / Blood-Tinged', 'Turbid / Purulent (CRITICAL)'], required: true},
            {key: 'csf_wbc', label: 'CSF WBC Count & % Neutrophils', type: 'text', unit: 'cells/µL', placeholder: 'e.g. 1,450 /µL (92% PMN)'},
            {key: 'csf_protein', label: 'CSF Protein (Normal 15–45 mg/dL)', type: 'number', unit: 'mg/dL'},
            {key: 'csf_glucose', label: 'CSF Glucose (vs. Serum Glucose)', type: 'text', placeholder: 'e.g. 18 mg/dL (Serum 105)'},
            {key: 'csf_gram_stain', label: 'CSF Gram Stain Result', type: 'select', options: ['No Organisms Seen', 'CRITICAL — Gram-Negative Diplococci (Meningococcus)', 'CRITICAL — Gram-Positive Diplococci (Pneumococcus)', 'Gram-Negative Coccobacilli (Hib)'], span: 2},
            {key: 'csf_latex_pcr', label: 'Pastorex Latex Agglutination / Multiplex PCR Serogroup', type: 'text', span: 2, placeholder: 'e.g. N. meningitidis Serogroup W / A / C / X'},
          ],
        },
        {
          id: 'men-rx',
          title: 'STAT Empiric Ceftriaxone & Household Contact Chemoprophylaxis',
          columns: 4,
          fields: [
            {key: 'stat_abx_time', label: 'STAT IV Ceftriaxone Dose & Administration Timestamp', type: 'text', span: 2, required: true, placeholder: 'e.g. 2 g IV q12h (Child 100 mg/kg/d) given at HH:MM'},
            {key: 'dexamethasone_given', label: 'Adjunctive IV Dexamethasone (0.15 mg/kg q6h × 4d)', type: 'select', options: ['Given Before/With First Abx Dose', 'Not Indicated / Deferred'], span: 2},
            {key: 'contact_prophylaxis', label: 'Close-Contact Chemoprophylaxis (Ciprofloxacin 500 mg PO x1 or Rifampin)', type: 'text', span: 4, placeholder: 'Document number of household/dorm contacts treated'},
          ],
        },
        IDSR_AUTHORITY_SECTION,
      ],
    ),
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 11. ANIMAL BITE, RABIES POST-EXPOSURE PROPHYLAXIS (PEP) & TETANUS SCHEDULE
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'ID-RAB-011',
    title: 'Animal Bite, Rabies PEP & Tetanus Prophylaxis Schedule',
    departmentCode: 'ID',
    documentType: 'FORM',
    category: 'Infectious Disease',
    currentVersion: '1.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'WHO Rabies Category I/II/III exposure triage, mandatory 15-minute soap & povidone-iodine wound irrigation verification, weight-based RIG infiltration calculator, Day 0/3/7/14/28 vaccination tracker, Tetanus Toxoid status, and 10-day biting animal observation log.',
    retentionYears: 15,
    requiresCosign: false,
    schemaJson: makeSchema(
      'Emergency & Preventive Clinic · Animal Bite & Rabies PEP Tracker',
      [
        PATIENT_BANNER_FULL,
        {
          id: 'rab-exposure',
          title: 'WHO Exposure Category & Critical Category III Alert',
          columns: 4,
          fields: [
            {
              key: 'rabies_category',
              label: 'WHO Rabies Exposure Category',
              type: 'select',
              options: [
                'Category I — Touching/Licking Intact Skin (No PEP Needed)',
                'Category II — Nibbling / Minor Scratches Without Bleeding (Vaccine)',
                'CRITICAL Category III — Transdermal Bites, Saliva on Mucosa/Broken Skin, or Bat Contact (Vaccine + RIG)',
              ],
              span: 3,
              required: true,
            },
            {key: 'exposure_date', label: 'Date of Bite / Exposure', type: 'date', required: true},
            {key: 'animal_species', label: 'Biting Animal Species & Vaccination Status', type: 'text', required: true, span: 2, placeholder: 'e.g. Stray dog / Cat / Bat · Unvaccinated'},
            {key: 'bite_anatomy', label: 'Anatomical Site & Wound Severity', type: 'text', span: 2, placeholder: 'Head/neck/hand bites carry highest CNS velocity'},
          ],
        },
        {
          id: 'rab-wound-rig',
          title: 'Immediate Wound Washing Precaution, RIG Infiltration & Tetanus',
          columns: 4,
          fields: [
            {key: 'wound_wash_15m', label: 'Mandatory >=15-minute soap + running water flush + povidone-iodine/virucide completed (Avoid primary suturing unless critical)', type: 'checkbox', span: 4, required: true},
            {key: 'patient_weight_kg', label: 'Patient Weight (for RIG)', type: 'number', unit: 'kg', required: true},
            {key: 'rig_type_dose', label: 'Rabies Immunoglobulin (RIG) Dose Infiltrated Into Wounds', type: 'select', options: ['HRIG 20 IU/kg (Human)', 'ERIG 40 IU/kg (Equine)', 'Not Indicated (Cat I/II or Previously Vaccinated)'], span: 2},
            {key: 'rig_iu_calc', label: 'Total RIG Units Given', type: 'number', unit: 'IU'},
            {key: 'tetanus_prophylaxis', label: 'Tetanus Toxoid (TT / Tdap) & Antibiotic Care', type: 'select', options: ['TT / Tdap Booster Given Day 0', 'Up-to-Date (<5 yrs)', 'TT + TIG Required'], span: 2},
            {key: 'amox_clav_rx', label: 'Wound Infection Prophylaxis (e.g. Amoxicillin-Clavulanate)', type: 'text', span: 2},
          ],
        },
        {
          id: 'rab-schedule',
          title: 'Rabies Vaccine Appointment Schedule (WHO IPC/Essen) & Animal Outcome',
          columns: 4,
          fields: [
            {
              key: 'rabies_doses',
              label: 'Multi-Dose Rabies Vaccination Tracker',
              type: 'items_table',
              span: 4,
              tableHeaders: ['Visit Day (D0 / D3 / D7 / D14 / D28)', 'Due Date', 'Date Administered', 'Vaccine Lot & Route (ID/IM)', 'Nurse Signature'],
            },
            {key: 'animal_10day_status', label: '10-Day Biting Animal Observation Outcome', type: 'select', options: ['Pending Observation', 'Healthy at Day 10 — Discontinue Day 14/28', 'Killed / Escaped / Rabid (Complete Full Course)'], span: 2},
            {key: 'clinician_sig', label: 'Attending Clinician Signature', type: 'signature', span: 2, required: true},
          ],
        },
      ],
    ),
  },
];
