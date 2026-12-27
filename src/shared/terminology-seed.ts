export type TerminologySystem = 'ICD10' | 'LOINC' | 'SNOMED' | 'RXNORM';

export interface TerminologySeedEntry {
  system: TerminologySystem;
  code: string;
  display: string;
  category: string;
  isNotifiableIdsr?: boolean;
  defaultSeverity?: 'NORMAL' | 'CAUTION' | 'HIGH' | 'CRITICAL';
  unit?: string;
  refRange?: string;
  synonyms?: string;
}

export const CURATED_TERMINOLOGY_CODES: TerminologySeedEntry[] = [
  // ── ICD-10: WHO IDSR & Infectious Priority Diseases + Hospital Acute Care ──
  {system: 'ICD10', code: 'B50.0', display: 'Plasmodium falciparum malaria with cerebral complications', category: 'IDSR Priority', isNotifiableIdsr: true, defaultSeverity: 'CRITICAL', synonyms: 'cerebral malaria paludisme grave'},
  {system: 'ICD10', code: 'B50.9', display: 'Plasmodium falciparum malaria, unspecified', category: 'IDSR Priority', isNotifiableIdsr: true, defaultSeverity: 'HIGH', synonyms: 'malaria paludisme rdt smear'},
  {system: 'ICD10', code: 'B54', display: 'Unspecified malaria', category: 'IDSR Priority', isNotifiableIdsr: true, defaultSeverity: 'CAUTION', synonyms: 'malaria paludisme'},
  {system: 'ICD10', code: 'A98.4', display: 'Ebola virus disease', category: 'IDSR Epidemic Alert', isNotifiableIdsr: true, defaultSeverity: 'CRITICAL', synonyms: 'ebola evd viral hemorrhagic fever'},
  {system: 'ICD10', code: 'B04', display: 'Mpox (Monkeypox)', category: 'IDSR Epidemic Alert', isNotifiableIdsr: true, defaultSeverity: 'CRITICAL', synonyms: 'monkeypox mpox orthopoxvirus'},
  {system: 'ICD10', code: 'A95.9', display: 'Yellow fever, unspecified', category: 'IDSR Epidemic Alert', isNotifiableIdsr: true, defaultSeverity: 'CRITICAL', synonyms: 'yellow fever fievre jaune'},
  {system: 'ICD10', code: 'A00.9', display: 'Cholera, unspecified', category: 'IDSR Epidemic Alert', isNotifiableIdsr: true, defaultSeverity: 'CRITICAL', synonyms: 'cholera acute watery diarrhea'},
  {system: 'ICD10', code: 'A96.2', display: 'Lassa fever', category: 'IDSR Epidemic Alert', isNotifiableIdsr: true, defaultSeverity: 'CRITICAL', synonyms: 'lassa viral hemorrhagic fever'},
  {system: 'ICD10', code: 'B05.9', display: 'Measles without complication', category: 'IDSR Priority', isNotifiableIdsr: true, defaultSeverity: 'HIGH', synonyms: 'measles rougeole'},
  {system: 'ICD10', code: 'A39.0', display: 'Meningococcal meningitis', category: 'IDSR Epidemic Alert', isNotifiableIdsr: true, defaultSeverity: 'CRITICAL', synonyms: 'meningitis meningite csf'},
  {system: 'ICD10', code: 'B16.9', display: 'Acute hepatitis B without delta-agent', category: 'Hepatitis & HIV', isNotifiableIdsr: true, defaultSeverity: 'HIGH', synonyms: 'hepatitis b hbv hbsag'},
  {system: 'ICD10', code: 'B17.1', display: 'Acute hepatitis C', category: 'Hepatitis & HIV', isNotifiableIdsr: true, defaultSeverity: 'HIGH', synonyms: 'hepatitis c hcv'},
  {system: 'ICD10', code: 'A15.0', display: 'Tuberculosis of lung, confirmed by sputum', category: 'Infectious Disease', isNotifiableIdsr: true, defaultSeverity: 'HIGH', synonyms: 'tb tuberculosis pulmonary afb'},
  {system: 'ICD10', code: 'B20', display: 'Human immunodeficiency virus [HIV] disease', category: 'Hepatitis & HIV', isNotifiableIdsr: false, defaultSeverity: 'HIGH', synonyms: 'hiv aids art'},
  {system: 'ICD10', code: 'A01.0', display: 'Typhoid fever', category: 'IDSR Priority', isNotifiableIdsr: true, defaultSeverity: 'HIGH', synonyms: 'typhoid salmonella widal'},
  {system: 'ICD10', code: 'A33', display: 'Tetanus neonatorum (Neonatal tetanus)', category: 'IDSR Epidemic Alert', isNotifiableIdsr: true, defaultSeverity: 'CRITICAL', synonyms: 'neonatal tetanus'},
  {system: 'ICD10', code: 'A41.9', display: 'Sepsis, unspecified organism', category: 'Critical Care', defaultSeverity: 'CRITICAL', synonyms: 'sepsis septic shock'},
  {system: 'ICD10', code: 'I21.9', display: 'Acute myocardial infarction, unspecified', category: 'Cardiology', defaultSeverity: 'CRITICAL', synonyms: 'ami stemi heart attack'},
  {system: 'ICD10', code: 'I10', display: 'Essential (primary) hypertension', category: 'Internal Medicine', defaultSeverity: 'CAUTION', synonyms: 'hypertension htn high blood pressure'},
  {system: 'ICD10', code: 'E11.9', display: 'Type 2 diabetes mellitus without complications', category: 'Internal Medicine', defaultSeverity: 'CAUTION', synonyms: 'diabetes dm2'},
  {system: 'ICD10', code: 'O14.1', display: 'Severe pre-eclampsia', category: 'Maternity & ObGyn', defaultSeverity: 'CRITICAL', synonyms: 'preeclampsia eclampsia pregnancy'},
  {system: 'ICD10', code: 'O72.1', display: 'Immediate postpartum hemorrhage', category: 'Maternity & ObGyn', defaultSeverity: 'CRITICAL', synonyms: 'pph postpartum hemorrhage'},
  {system: 'ICD10', code: 'J18.9', display: 'Pneumonia, unspecified organism', category: 'Pulmonology', defaultSeverity: 'HIGH', synonyms: 'pneumonia cap respiratory'},
  {system: 'ICD10', code: 'N17.9', display: 'Acute kidney failure, unspecified', category: 'Nephrology', defaultSeverity: 'HIGH', synonyms: 'aki renal failure creatinine'},
  {system: 'ICD10', code: 'I63.9', display: 'Cerebral infarction, unspecified (Stroke)', category: 'Neurology', defaultSeverity: 'CRITICAL', synonyms: 'stroke cva avc'},

  // ── LOINC: Laboratory Observations & Bedside Vitals ──
  {system: 'LOINC', code: '718-7', display: 'Hemoglobin [Mass/volume] in Blood', category: 'Hematology', unit: 'g/dL', refRange: '12.0 - 17.5', synonyms: 'hb hgb hemoglobin'},
  {system: 'LOINC', code: '777-3', display: 'Platelets [#/volume] in Blood', category: 'Hematology', unit: '10*3/uL', refRange: '150 - 450', synonyms: 'platelet plt thrombocytes'},
  {system: 'LOINC', code: '6690-2', display: 'Leukocytes [#/volume] in Blood (WBC)', category: 'Hematology', unit: '10*3/uL', refRange: '4.0 - 11.0', synonyms: 'wbc white blood cell'},
  {system: 'LOINC', code: '2823-3', display: 'Potassium [Moles/volume] in Serum or Plasma', category: 'Electrolytes', unit: 'mmol/L', refRange: '3.5 - 5.1', synonyms: 'k+ potassium'},
  {system: 'LOINC', code: '2951-2', display: 'Sodium [Moles/volume] in Serum or Plasma', category: 'Electrolytes', unit: 'mmol/L', refRange: '136 - 145', synonyms: 'na+ sodium'},
  {system: 'LOINC', code: '2160-0', display: 'Creatinine [Mass/volume] in Serum or Plasma', category: 'Renal Panel', unit: 'mg/dL', refRange: '0.6 - 1.3', synonyms: 'creatinine cr renal'},
  {system: 'LOINC', code: '2345-7', display: 'Glucose [Mass/volume] in Serum or Plasma', category: 'Chemistry', unit: 'mg/dL', refRange: '70 - 110', synonyms: 'glucose blood sugar glycemia'},
  {system: 'LOINC', code: '2524-7', display: 'Lactate [Moles/volume] in Serum or Plasma', category: 'Critical Care', unit: 'mmol/L', refRange: '0.5 - 2.0', synonyms: 'lactate lactic acid'},
  {system: 'LOINC', code: '10839-9', display: 'Troponin I.cardiac [Mass/volume] in Serum or Plasma', category: 'Cardiac Biomarkers', unit: 'ng/mL', refRange: '< 0.04', synonyms: 'troponin cardiac'},
  {system: 'LOINC', code: '1975-2', display: 'Bilirubin.total [Mass/volume] in Serum or Plasma', category: 'Liver Panel', unit: 'mg/dL', refRange: '0.2 - 1.2', synonyms: 'bilirubin tbil'},
  {system: 'LOINC', code: '1742-6', display: 'Alanine aminotransferase (ALT/SGPT)', category: 'Liver Panel', unit: 'U/L', refRange: '7 - 56', synonyms: 'alt sgpt transaminase'},
  {system: 'LOINC', code: '5196-1', display: 'Hepatitis B virus surface Ag [Presence] in Serum', category: 'Serology', unit: 'Qualitative', refRange: 'Non-Reactive', synonyms: 'hbsag hepatitis b'},
  {system: 'LOINC', code: '70569-9', display: 'Plasmodium falciparum Ag [Presence] by Rapid immunoassay', category: 'Parasitology', unit: 'Qualitative', refRange: 'Negative', synonyms: 'malaria rdt tdr palu'},
  {system: 'LOINC', code: '85354-9', display: 'Blood pressure panel with all children optional', category: 'Vital Signs', unit: 'mmHg', refRange: '90-129 / 60-84', synonyms: 'bp blood pressure tension'},
  {system: 'LOINC', code: '8867-4', display: 'Heart rate', category: 'Vital Signs', unit: '/min', refRange: '60 - 100', synonyms: 'hr pulse heart rate pouls'},
  {system: 'LOINC', code: '59408-5', display: 'Oxygen saturation in Arterial blood by Pulse oximetry', category: 'Vital Signs', unit: '%', refRange: '95 - 100', synonyms: 'spo2 oxygen saturation'},
  {system: 'LOINC', code: '8310-5', display: 'Body temperature', category: 'Vital Signs', unit: 'Cel', refRange: '36.1 - 37.5', synonyms: 'temp temperature fievre'},

  // ── SNOMED CT: Clinical Findings & Procedures ──
  {system: 'SNOMED', code: '386661006', display: 'Fever (finding)', category: 'Clinical Finding', synonyms: 'fever pyrexia fievre'},
  {system: 'SNOMED', code: '29857009', display: 'Chest pain (finding)', category: 'Cardiopulmonary', synonyms: 'chest pain thoracic pain'},
  {system: 'SNOMED', code: '267036007', display: 'Dyspnea (shortness of breath)', category: 'Cardiopulmonary', synonyms: 'dyspnea sob breathlessness'},
  {system: 'SNOMED', code: '91302008', display: 'Sepsis (disorder)', category: 'Critical Care', synonyms: 'sepsis bacteremia'},
  {system: 'SNOMED', code: '404684003', display: 'Clinical finding — Trauma / Acute injury', category: 'Emergency', synonyms: 'trauma injury wound'},
  {system: 'SNOMED', code: '387713003', display: 'Surgical procedure', category: 'Surgery', synonyms: 'surgery operation theatre'},
  {system: 'SNOMED', code: '116859006', display: 'Transfusion of blood product', category: 'Blood Bank', synonyms: 'transfusion blood unit'},
  {system: 'SNOMED', code: '169826009', display: 'Single live birth (Normal Vaginal Delivery)', category: 'Maternity', synonyms: 'delivery birth accouchement'},

  // ── RXNORM / WHO Essential Medicines ──
  {system: 'RXNORM', code: '723', display: 'Amoxicillin 500 mg Oral Capsule', category: 'Antibiotics', synonyms: 'amoxicillin clamoxyl'},
  {system: 'RXNORM', code: '2193', display: 'Ceftriaxone 1 g IV/IM Injection', category: 'Antibiotics', synonyms: 'ceftriaxone rocephin'},
  {system: 'RXNORM', code: '161', display: 'Paracetamol (Acetaminophen) 500 mg / 1 g IV', category: 'Analgesic / Antipyretic', synonyms: 'paracetamol acetaminophen perfalgan'},
  {system: 'RXNORM', code: '5640', display: 'Ibuprofen 400 mg Tablet', category: 'NSAID', synonyms: 'ibuprofen brufen'},
  {system: 'RXNORM', code: '197361', display: 'Artemether 20 mg / Lumefantrine 120 mg Tablet (AL)', category: 'Antimalarial', synonyms: 'coartem artemether lumefantrine'},
  {system: 'RXNORM', code: '1729', display: 'Artesunate 60 mg IV/IM Injectable', category: 'Antimalarial', synonyms: 'artesunate severe malaria'},
  {system: 'RXNORM', code: '7806', display: 'Oxytocin 10 IU/mL Injectable Solution', category: 'Maternal Health', synonyms: 'oxytocin syntocinon pph'},
  {system: 'RXNORM', code: '6585', display: 'Magnesium Sulfate 50% Injectable (Eclampsia)', category: 'Maternal Health', synonyms: 'magnesium sulfate mgso4 eclampsia'},
  {system: 'RXNORM', code: '6809', display: 'Metformin 500 mg / 850 mg Oral Tablet', category: 'Endocrine', synonyms: 'metformin glucophage'},
  {system: 'RXNORM', code: '3992', display: 'Epinephrine (Adrenaline) 1 mg/mL Resuscitation', category: 'Resuscitation', synonyms: 'epinephrine adrenaline anaphylaxis'},
];

export function matchStandardCodingForField(label: string, key: string): {
  system: string;
  code: string;
  display: string;
} | null {
  const hay = `${key} ${label}`.toLowerCase();
  if (/(bp|blood pressure|tension)/.test(hay)) return {system: 'http://loinc.org', code: '85354-9', display: 'Blood pressure panel'};
  if (/(^hr$|heart_rate|heart rate|pulse|pouls)/.test(hay)) return {system: 'http://loinc.org', code: '8867-4', display: 'Heart rate'};
  if (/(spo2|oxygen_sat|saturation)/.test(hay)) return {system: 'http://loinc.org', code: '59408-5', display: 'Oxygen saturation'};
  if (/(temp|temperature)/.test(hay)) return {system: 'http://loinc.org', code: '8310-5', display: 'Body temperature'};
  if (/(hemoglobin|\bhb\b|\bhgb\b)/.test(hay)) return {system: 'http://loinc.org', code: '718-7', display: 'Hemoglobin'};
  if (/(creatinine)/.test(hay)) return {system: 'http://loinc.org', code: '2160-0', display: 'Creatinine'};
  if (/(glucose|glycemia)/.test(hay)) return {system: 'http://loinc.org', code: '2345-7', display: 'Glucose'};
  if (/(potassium)/.test(hay)) return {system: 'http://loinc.org', code: '2823-3', display: 'Potassium'};
  if (/(sodium)/.test(hay)) return {system: 'http://loinc.org', code: '2951-2', display: 'Sodium'};
  if (/(malaria|rdt|paludisme)/.test(hay)) return {system: 'http://loinc.org', code: '70569-9', display: 'Plasmodium falciparum Ag'};
  return null;
}
