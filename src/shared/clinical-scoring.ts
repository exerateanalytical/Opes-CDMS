export type ClinicalSeverity = 'normal' | 'caution' | 'high' | 'critical';

export interface ClinicalScoreCard {
  id: 'NEWS2' | 'MAP' | 'BMI' | 'GCS' | 'APGAR';
  label: string;
  value: string;
  severity: ClinicalSeverity;
  interpretation: string;
  detail: string;
}

export interface AllergyConflict {
  allergen: string;
  matchedMedication: string;
  message: string;
}

export interface ClinicalSafetyAnalysis {
  scores: ClinicalScoreCard[];
  allergyConflicts: AllergyConflict[];
  summaryText: string;
}

function parseFirstNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return null;
  const m = raw.replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

function parseBloodPressure(raw: unknown): {sbp: number; dbp: number} | null {
  if (typeof raw !== 'string') return null;
  const m = raw.match(/(\d{2,3})\s*[/\\-]\s*(\d{2,3})/);
  if (!m) return null;
  const sbp = Number(m[1]);
  const dbp = Number(m[2]);
  if (!Number.isFinite(sbp) || !Number.isFinite(dbp) || sbp < 40 || dbp < 20) return null;
  return {sbp, dbp};
}

function extractVitals(formData: Record<string, unknown>) {
  const vitalsObj =
    typeof formData['vitals'] === 'object' && formData['vitals'] !== null
      ? (formData['vitals'] as Record<string, unknown>)
      : {};

  const bp =
    parseBloodPressure(vitalsObj['bp']) ||
    parseBloodPressure(formData['bp']) ||
    parseBloodPressure(formData['blood_pressure']);

  const sbp = bp?.sbp ?? parseFirstNumber(formData['systolic_bp'] ?? formData['sbp']);
  const dbp = bp?.dbp ?? parseFirstNumber(formData['diastolic_bp'] ?? formData['dbp']);
  const hr = parseFirstNumber(vitalsObj['hr'] ?? formData['hr'] ?? formData['heart_rate'] ?? formData['pulse']);
  const rr = parseFirstNumber(vitalsObj['rr'] ?? formData['rr'] ?? formData['respiratory_rate']);
  const temp = parseFirstNumber(vitalsObj['temp'] ?? formData['temp'] ?? formData['temperature']);
  const spo2 = parseFirstNumber(vitalsObj['spo2'] ?? formData['spo2'] ?? formData['oxygen_saturation']);
  const weightKg = parseFirstNumber(vitalsObj['weight'] ?? formData['weight'] ?? formData['weight_kg']);
  const heightRaw = parseFirstNumber(vitalsObj['height'] ?? formData['height'] ?? formData['height_cm']);

  return {sbp, dbp, hr, rr, temp, spo2, weightKg, heightRaw};
}

function computeNews2(v: ReturnType<typeof extractVitals>, gcsTotal: number | null): ClinicalScoreCard | null {
  let paramsScored = 0;
  let total = 0;
  let hasSingleThree = false;
  const parts: string[] = [];

  const add = (label: string, pts: number) => {
    paramsScored++;
    total += pts;
    if (pts >= 3) hasSingleThree = true;
    if (pts > 0) parts.push(`${label}+${pts}`);
  };

  if (v.rr !== null) {
    let pts = 0;
    if (v.rr <= 8 || v.rr >= 25) pts = 3;
    else if (v.rr >= 21) pts = 2;
    else if (v.rr <= 11) pts = 1;
    add('RR', pts);
  }
  if (v.spo2 !== null) {
    let pts = 0;
    if (v.spo2 <= 91) pts = 3;
    else if (v.spo2 <= 93) pts = 2;
    else if (v.spo2 <= 95) pts = 1;
    add('SpO2', pts);
  }
  if (v.sbp !== null) {
    let pts = 0;
    if (v.sbp <= 90 || v.sbp >= 220) pts = 3;
    else if (v.sbp <= 100) pts = 2;
    else if (v.sbp <= 110) pts = 1;
    add('SBP', pts);
  }
  if (v.hr !== null) {
    let pts = 0;
    if (v.hr <= 40 || v.hr >= 131) pts = 3;
    else if (v.hr >= 111) pts = 2;
    else if (v.hr <= 50 || v.hr >= 91) pts = 1;
    add('HR', pts);
  }
  if (v.temp !== null) {
    const tempC = v.temp > 45 ? ((v.temp - 32) * 5) / 9 : v.temp;
    let pts = 0;
    if (tempC <= 35.0) pts = 3;
    else if (tempC >= 39.1) pts = 2;
    else if (tempC <= 36.0 || tempC >= 38.1) pts = 1;
    add('Temp', pts);
  }
  if (gcsTotal !== null) {
    add('Neuro', gcsTotal < 15 ? 3 : 0);
  }

  if (paramsScored < 3) return null;

  let severity: ClinicalSeverity = 'normal';
  let interpretation = 'Low Risk — Routine ward monitoring';
  if (total >= 7) {
    severity = 'critical';
    interpretation = 'High Risk — Emergency clinical review required';
  } else if (total >= 5) {
    severity = 'high';
    interpretation = 'Medium Risk — Urgent clinician review';
  } else if (hasSingleThree) {
    severity = 'caution';
    interpretation = 'Low-Medium Risk — Single parameter red score (3)';
  }

  return {
    id: 'NEWS2',
    label: 'NEWS2',
    value: `${total}`,
    severity,
    interpretation,
    detail: parts.length > 0 ? parts.join(', ') : `${paramsScored} vitals in normal range`,
  };
}

const ALLERGY_CROSS_REACTIVITY: Array<{group: string; triggers: string[]; meds: string[]}> = [
  {
    group: 'Penicillin / Beta-Lactam',
    triggers: ['penicillin', 'amoxicillin', 'ampicillin', 'augmentin', 'beta-lactam', 'beta lactam'],
    meds: ['penicillin', 'amoxicillin', 'ampicillin', 'augmentin', 'piperacillin', 'tazobactam', 'nafcillin', 'cloxacillin', 'flucloxacillin'],
  },
  {
    group: 'Sulfonamides (Sulfa)',
    triggers: ['sulfa', 'sulfonamide', 'bactrim', 'cotrimoxazole', 'sulfamethoxazole'],
    meds: ['sulfamethoxazole', 'trimethoprim-sulfa', 'bactrim', 'septra', 'cotrimoxazole', 'sulfadiazine', 'sulfasalazine'],
  },
  {
    group: 'NSAID / Aspirin',
    triggers: ['nsaid', 'aspirin', 'ibuprofen', 'naproxen', 'diclofenac', 'ketorolac'],
    meds: ['aspirin', 'ibuprofen', 'naproxen', 'diclofenac', 'ketorolac', 'indomethacin', 'meloxicam', 'celecoxib'],
  },
  {
    group: 'Cephalosporins',
    triggers: ['cephalosporin', 'ceftriaxone', 'cefazolin', 'cephalexin', 'cefuroxime'],
    meds: ['ceftriaxone', 'cefazolin', 'cephalexin', 'cefuroxime', 'cefepime', 'ceftazidime', 'cefixime'],
  },
  {
    group: 'Opioids / Morphine',
    triggers: ['morphine', 'codeine', 'opioid', 'tramadol', 'fentanyl', 'oxycodone'],
    meds: ['morphine', 'codeine', 'tramadol', 'fentanyl', 'oxycodone', 'hydromorphone', 'pethidine', 'meperidine'],
  },
  {
    group: 'Iodine / IV Contrast',
    triggers: ['iodine', 'contrast', 'povidone'],
    meds: ['iohexol', 'iopamidol', 'contrast', 'povidone', 'amiodarone'],
  },
];

function collectMedicationStrings(formData: Record<string, unknown>): string[] {
  const found: string[] = [];
  const meds = formData['medications'];
  if (Array.isArray(meds)) {
    for (const row of meds) {
      if (row && typeof row === 'object') {
        const name = String((row as Record<string, unknown>)['medication'] ?? (row as Record<string, unknown>)['drug'] ?? '').trim();
        if (name) found.push(name);
      } else if (typeof row === 'string' && row.trim()) {
        found.push(row.trim());
      }
    }
  }
  for (const [k, v] of Object.entries(formData)) {
    if (typeof v === 'string' && v.trim() && /(med|drug|rx|prescrip|order|antibiotic|plan|treatment)/i.test(k)) {
      found.push(v.trim());
    }
  }
  return found;
}

export function analyzeClinicalSafety(
  formData: Record<string, unknown>,
  linkedPatientAllergies = '',
): ClinicalSafetyAnalysis {
  const scores: ClinicalScoreCard[] = [];
  const v = extractVitals(formData);

  // 1. GCS
  let gcsTotal = parseFirstNumber(formData['gcs_total'] ?? formData['gcs']);
  const gcsE = parseFirstNumber(formData['gcs_eye'] ?? formData['gcs_e']);
  const gcsV = parseFirstNumber(formData['gcs_verbal'] ?? formData['gcs_v']);
  const gcsM = parseFirstNumber(formData['gcs_motor'] ?? formData['gcs_m']);
  if (gcsTotal === null && gcsE !== null && gcsV !== null && gcsM !== null) {
    gcsTotal = gcsE + gcsV + gcsM;
  }
  if (gcsTotal !== null && gcsTotal >= 3 && gcsTotal <= 15) {
    const severity: ClinicalSeverity =
      gcsTotal <= 8 ? 'critical' : gcsTotal <= 12 ? 'high' : gcsTotal <= 14 ? 'caution' : 'normal';
    scores.push({
      id: 'GCS',
      label: 'GCS',
      value: `${gcsTotal}/15`,
      severity,
      interpretation:
        gcsTotal <= 8
          ? 'Severe impairment — Airway protection check'
          : gcsTotal <= 12
            ? 'Moderate neurologic impairment'
            : gcsTotal <= 14
              ? 'Mild alteration in consciousness'
              : 'Fully alert & oriented',
      detail: gcsE !== null && gcsV !== null && gcsM !== null ? `E${gcsE} V${gcsV} M${gcsM}` : 'Glasgow Coma Scale',
    });
  }

  // 2. NEWS2
  const news2 = computeNews2(v, gcsTotal);
  if (news2) scores.push(news2);

  // 3. MAP
  if (v.sbp !== null && v.dbp !== null) {
    const map = Math.round((v.sbp + 2 * v.dbp) / 3);
    const severity: ClinicalSeverity =
      map < 60 ? 'critical' : map < 65 ? 'high' : map >= 115 ? 'caution' : 'normal';
    scores.push({
      id: 'MAP',
      label: 'MAP',
      value: `${map} mmHg`,
      severity,
      interpretation:
        map < 65
          ? 'Low organ perfusion (<65 mmHg)'
          : map >= 115
            ? 'Elevated arterial pressure'
            : 'Adequate perfusion (65–114 mmHg)',
      detail: `BP ${v.sbp}/${v.dbp} mmHg`,
    });
  }

  // 4. BMI
  if (v.weightKg !== null && v.heightRaw !== null && v.weightKg > 1 && v.heightRaw > 0) {
    const heightM = v.heightRaw > 3 ? v.heightRaw / 100 : v.heightRaw;
    if (heightM >= 0.4 && heightM <= 2.5) {
      const bmi = Number((v.weightKg / (heightM * heightM)).toFixed(1));
      const severity: ClinicalSeverity =
        bmi < 16 || bmi >= 40 ? 'high' : bmi < 18.5 || bmi >= 30 ? 'caution' : 'normal';
      const category =
        bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal weight' : bmi < 30 ? 'Overweight' : 'Obese';
      scores.push({
        id: 'BMI',
        label: 'BMI',
        value: `${bmi} kg/m²`,
        severity,
        interpretation: `WHO: ${category}`,
        detail: `${v.weightKg} kg · ${Math.round(heightM * 100)} cm`,
      });
    }
  }

  // 5. APGAR
  const apgar1 = parseFirstNumber(formData['apgar_1min'] ?? formData['apgar_1']);
  const apgar5 = parseFirstNumber(formData['apgar_5min'] ?? formData['apgar_5']);
  const apgarScore = apgar5 ?? apgar1;
  if (apgarScore !== null && apgarScore >= 0 && apgarScore <= 10) {
    const severity: ClinicalSeverity =
      apgarScore <= 3 ? 'critical' : apgarScore <= 6 ? 'high' : 'normal';
    scores.push({
      id: 'APGAR',
      label: apgar5 !== null ? 'APGAR (5m)' : 'APGAR (1m)',
      value: `${apgarScore}/10`,
      severity,
      interpretation:
        apgarScore <= 3
          ? 'Critically low — Immediate neonatal resuscitation'
          : apgarScore <= 6
            ? 'Moderately abnormal — Active respiratory support'
            : 'Reassuring neonatal adaptation',
      detail: apgar1 !== null && apgar5 !== null ? `1m: ${apgar1}/10 · 5m: ${apgar5}/10` : 'Newborn assessment',
    });
  }

  // 6. Medication vs Allergy Safety Cross-Check
  const rawAllergies = [String(formData['allergies'] ?? ''), linkedPatientAllergies]
    .join(' ')
    .trim();
  const allergyLower = rawAllergies.toLowerCase();
  const allergyConflicts: AllergyConflict[] = [];

  if (allergyLower && !/^(nkda|none|no known|nil|n\/a)$/i.test(allergyLower.trim())) {
    const medStrings = collectMedicationStrings(formData);
    const seen = new Set<string>();
    for (const medRaw of medStrings) {
      const medLower = medRaw.toLowerCase();
      for (const rule of ALLERGY_CROSS_REACTIVITY) {
        const patientAllergic = rule.triggers.some((t) => allergyLower.includes(t));
        if (!patientAllergic) continue;
        const matchedDrug = rule.meds.find((m) => medLower.includes(m));
        if (matchedDrug) {
          const dedupKey = `${rule.group}:${matchedDrug}`;
          if (!seen.has(dedupKey)) {
            seen.add(dedupKey);
            allergyConflicts.push({
              allergen: rule.group,
              matchedMedication: matchedDrug,
              message: `Allergy Alert: Patient allergy (${rule.group}) conflicts with "${matchedDrug}". Verify before prescribing/administering.`,
            });
          }
        }
      }
    }
  }

  const summaryParts = scores.map((s) => `${s.label}: ${s.value} (${s.interpretation})`);
  if (allergyConflicts.length > 0) {
    summaryParts.push(`ALLERGY CHECK: ${allergyConflicts.map((c) => c.message).join(' ')}`);
  }

  return {
    scores,
    allergyConflicts,
    summaryText: summaryParts.join(' | '),
  };
}
