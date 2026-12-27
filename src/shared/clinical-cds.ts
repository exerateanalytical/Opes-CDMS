import {analyzeClinicalSafety, type ClinicalSafetyAnalysis} from './clinical-scoring.ts';

export interface CriticalValueCandidate {
  parameterName: string;
  observedValue: string;
  unit: string;
  thresholdRule: string;
  severity: 'CRITICAL' | 'HIGH';
}

export interface DosingAlert {
  id: string;
  medication: string;
  category: 'PEDIATRIC_DOSE' | 'RENAL_ADJUSTMENT' | 'DUPLICATE_THERAPY';
  severity: 'CRITICAL' | 'HIGH' | 'CAUTION';
  message: string;
  recommendation: string;
}

export interface FullCdsEvaluation {
  safety: ClinicalSafetyAnalysis;
  criticalValues: CriticalValueCandidate[];
  dosingAlerts: DosingAlert[];
  patientContext: {
    weightKg: number | null;
    ageYears: number | null;
    creatinineMgDl: number | null;
    egfrMlMin: number | null;
    isPediatric: boolean;
  };
}

interface ParsedMed {
  raw: string;
  nameLower: string;
  singleDoseMg: number | null;
  freqPerDay: number;
}

const THERAPEUTIC_CLASSES: Array<{className: string; drugs: string[]}> = [
  {
    className: 'NSAID / Anti-inflammatory',
    drugs: ['ibuprofen', 'diclofenac', 'naproxen', 'ketorolac', 'indomethacin', 'meloxicam', 'celecoxib'],
  },
  {
    className: 'Beta-Lactam Antibiotic',
    drugs: ['amoxicillin', 'ampicillin', 'augmentin', 'cloxacillin', 'penicillin', 'ceftriaxone', 'cefazolin', 'cefuroxime'],
  },
  {
    className: 'Opioid Analgesic',
    drugs: ['morphine', 'tramadol', 'codeine', 'fentanyl', 'oxycodone', 'pethidine'],
  },
  {
    className: 'Antihypertensive ACEi/ARB',
    drugs: ['lisinopril', 'enalapril', 'captopril', 'ramipril', 'losartan', 'valsartan', 'telmisartan'],
  },
];

const PEDIATRIC_MAX_MG_KG_DAY: Array<{
  drug: string;
  maxMgPerKgDay: number;
  standardRegimen: string;
}> = [
  {drug: 'paracetamol', maxMgPerKgDay: 60, standardRegimen: '10–15 mg/kg/dose q6h (max 60 mg/kg/day)'},
  {drug: 'acetaminophen', maxMgPerKgDay: 60, standardRegimen: '10–15 mg/kg/dose q6h (max 60 mg/kg/day)'},
  {drug: 'amoxicillin', maxMgPerKgDay: 90, standardRegimen: '40–90 mg/kg/day divided q8–12h'},
  {drug: 'ceftriaxone', maxMgPerKgDay: 100, standardRegimen: '50–100 mg/kg/day (max 4 g/day)'},
  {drug: 'ibuprofen', maxMgPerKgDay: 40, standardRegimen: '5–10 mg/kg/dose q6–8h (max 40 mg/kg/day)'},
  {drug: 'artesunate', maxMgPerKgDay: 6, standardRegimen: '2.4 mg/kg IV/IM (3.0 mg/kg if <20 kg) at 0, 12, 24 h'},
  {drug: 'gentamicin', maxMgPerKgDay: 7.5, standardRegimen: '5–7.5 mg/kg/day OD with renal monitoring'},
];

const RENAL_CAUTION_DRUGS: Array<{drug: string; egfrCutoff: number; crCutoff: number; advice: string}> = [
  {
    drug: 'metformin',
    egfrCutoff: 30,
    crCutoff: 1.8,
    advice: 'Contraindicated when eGFR < 30 mL/min (lactic acidosis risk). Hold or reduce if eGFR 30–45.',
  },
  {
    drug: 'gentamicin',
    egfrCutoff: 60,
    crCutoff: 1.5,
    advice: 'Nephrotoxic aminoglycoside: extend dosing interval and monitor trough levels + creatinine.',
  },
  {
    drug: 'ibuprofen',
    egfrCutoff: 45,
    crCutoff: 1.6,
    advice: 'NSAID reduces renal perfusion: avoid in AKI/CKD; switch to paracetamol if appropriate.',
  },
  {
    drug: 'diclofenac',
    egfrCutoff: 45,
    crCutoff: 1.6,
    advice: 'NSAID nephrotoxicity risk: avoid in elevated creatinine / reduced eGFR.',
  },
  {
    drug: 'ketorolac',
    egfrCutoff: 50,
    crCutoff: 1.5,
    advice: 'Contraindicated in renal impairment or volume depletion.',
  },
  {
    drug: 'vancomycin',
    egfrCutoff: 60,
    crCutoff: 1.5,
    advice: 'Requires renal dose adjustment and therapeutic trough monitoring.',
  },
];

function parseNum(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return null;
  const m = raw.replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

function estimateAgeYears(formData: Record<string, unknown>, explicitDob?: string): number | null {
  const ageVal = parseNum(formData['patient_age'] ?? formData['age']);
  if (ageVal !== null && ageVal >= 0 && ageVal <= 125) return ageVal;
  const dobStr = String(formData['patient_dob'] ?? explicitDob ?? '').trim();
  if (!dobStr) return null;
  const dobMs = Date.parse(dobStr);
  if (Number.isNaN(dobMs)) return null;
  const years = (Date.now() - dobMs) / (365.25 * 24 * 60 * 60 * 1000);
  return years >= 0 && years <= 125 ? Number(years.toFixed(1)) : null;
}

function parseFreqPerDay(freqText: string): number {
  const f = freqText.toLowerCase();
  if (/q4h|6x|six times/.test(f)) return 6;
  if (/q6h|qid|4x|four times/.test(f)) return 4;
  if (/q8h|tid|tds|3x|three times/.test(f)) return 3;
  if (/q12h|bid|bd|2x|twice/.test(f)) return 2;
  if (/od|qd|daily|once|stat|hs|q24h/.test(f)) return 1;
  return 1;
}

function parseDoseMg(doseText: string): number | null {
  const mG = doseText.match(/(\d+(?:\.\d+)?)\s*(g|gm|gram)\b/i);
  if (mG) return Number(mG[1]) * 1000;
  const mMg = doseText.match(/(\d+(?:\.\d+)?)\s*mg\b/i);
  if (mMg) return Number(mMg[1]);
  const num = parseNum(doseText);
  return num !== null && num > 0 && num < 5000 ? num : null;
}

function collectStructuredMeds(formData: Record<string, unknown>): ParsedMed[] {
  const out: ParsedMed[] = [];
  const meds = formData['medications'];
  if (Array.isArray(meds)) {
    for (const row of meds) {
      if (row && typeof row === 'object') {
        const obj = row as Record<string, unknown>;
        const name = String(obj['medication'] ?? obj['drug'] ?? '').trim();
        if (!name) continue;
        const doseStr = String(obj['dose'] ?? '');
        const freqStr = String(obj['frequency'] ?? '');
        out.push({
          raw: `${name} ${doseStr} ${freqStr}`.trim(),
          nameLower: name.toLowerCase(),
          singleDoseMg: parseDoseMg(doseStr),
          freqPerDay: parseFreqPerDay(freqStr),
        });
      }
    }
  }
  for (const [k, v] of Object.entries(formData)) {
    if (typeof v === 'string' && v.trim() && /(med|drug|rx|prescrip|antibiotic)/i.test(k)) {
      const lower = v.toLowerCase();
      out.push({
        raw: v.trim(),
        nameLower: lower,
        singleDoseMg: parseDoseMg(v),
        freqPerDay: parseFreqPerDay(v),
      });
    }
  }
  return out;
}

function extractLabCandidates(formData: Record<string, unknown>): Array<{name: string; value: number; rawValue: string; unit: string}> {
  const out: Array<{name: string; value: number; rawValue: string; unit: string}> = [];
  const push = (name: string, raw: unknown, unit = '') => {
    const val = parseNum(raw);
    if (val !== null) {
      out.push({name, value: val, rawValue: String(raw), unit});
    }
  };

  if (Array.isArray(formData['lab_results'])) {
    for (const row of formData['lab_results']) {
      if (row && typeof row === 'object') {
        const r = row as Record<string, unknown>;
        const testName = String(r['testName'] ?? '').trim();
        if (!testName) continue;
        push(testName, r['result'], String(r['unit'] ?? '').trim());
      }
    }
  }

  for (const [k, v] of Object.entries(formData)) {
    if (k.startsWith('_')) continue;
    if (typeof v === 'string' || typeof v === 'number') {
      if (/(potassium|k\+|sodium|na\+|hemoglobin|hb\b|hgb|platelet|plt|glucose|lactate|creatinine|bilirubin|troponin|parasit)/i.test(k)) {
        push(k.replace(/_/g, ' '), v);
      }
    }
  }
  return out;
}

export function evaluateFullClinicalCds(params: {
  formData: Record<string, unknown>;
  linkedPatientAllergies?: string;
  patientDob?: string;
}): FullCdsEvaluation {
  const formData = params.formData ?? {};
  const safety = analyzeClinicalSafety(formData, params.linkedPatientAllergies || '');

  const vitalsObj =
    typeof formData['vitals'] === 'object' && formData['vitals'] !== null
      ? (formData['vitals'] as Record<string, unknown>)
      : {};
  const weightKg = parseNum(vitalsObj['weight'] ?? formData['weight'] ?? formData['weight_kg']);
  const ageYears = estimateAgeYears(formData, params.patientDob);
  const isPediatric = ageYears !== null ? ageYears < 16 : weightKg !== null && weightKg < 40;

  const labs = extractLabCandidates(formData);
  let creatinineMgDl: number | null = null;
  let egfrMlMin: number | null = null;

  for (const lab of labs) {
    const n = lab.name.toLowerCase();
    if (/creatinine|\bcr\b/.test(n)) {
      // Convert umol/L (> 15) to mg/dL roughly if needed
      creatinineMgDl = lab.value > 15 ? Number((lab.value / 88.4).toFixed(2)) : lab.value;
    }
    if (/egfr/.test(n)) {
      egfrMlMin = lab.value;
    }
  }

  if (egfrMlMin === null && creatinineMgDl !== null && creatinineMgDl > 0 && ageYears !== null && weightKg !== null) {
    const sex = String(formData['patient_sex'] ?? formData['sex'] ?? '').toLowerCase();
    const factor = sex.startsWith('f') ? 0.85 : 1.0;
    egfrMlMin = Math.round((((140 - ageYears) * weightKg) / (72 * creatinineMgDl)) * factor);
  }

  // 1. Critical / Panic Values Detection
  const criticalValues: CriticalValueCandidate[] = [];
  const seenParams = new Set<string>();
  const addCrit = (item: CriticalValueCandidate) => {
    const k = item.parameterName.toLowerCase();
    if (seenParams.has(k)) return;
    seenParams.add(k);
    criticalValues.push(item);
  };

  for (const s of safety.scores) {
    if (s.severity === 'critical') {
      addCrit({
        parameterName: s.label,
        observedValue: s.value,
        unit: '',
        thresholdRule: s.interpretation,
        severity: 'CRITICAL',
      });
    }
  }

  const spo2 = parseNum(vitalsObj['spo2'] ?? formData['spo2'] ?? formData['oxygen_saturation']);
  if (spo2 !== null && spo2 <= 88) {
    addCrit({
      parameterName: 'SpO2 Oxygen Saturation',
      observedValue: `${spo2}%`,
      unit: '%',
      thresholdRule: 'SpO2 <= 88% (Severe Hypoxemia)',
      severity: 'CRITICAL',
    });
  }

  for (const lab of labs) {
    const n = lab.name.toLowerCase();
    if (/potassium|\bk\+?$/.test(n) && (lab.value < 2.8 || lab.value > 6.0)) {
      addCrit({
        parameterName: 'Serum Potassium (K+)',
        observedValue: String(lab.value),
        unit: lab.unit || 'mmol/L',
        thresholdRule: 'Panic range < 2.8 or > 6.0 mmol/L',
        severity: 'CRITICAL',
      });
    } else if (/sodium|\bna\+?$/.test(n) && (lab.value < 120 || lab.value > 160)) {
      addCrit({
        parameterName: 'Serum Sodium (Na+)',
        observedValue: String(lab.value),
        unit: lab.unit || 'mmol/L',
        thresholdRule: 'Panic range < 120 or > 160 mmol/L',
        severity: 'CRITICAL',
      });
    } else if (/hemoglobin|\bhb\b|\bhgb\b/.test(n) && lab.value < 6.5) {
      addCrit({
        parameterName: 'Hemoglobin (Hb)',
        observedValue: String(lab.value),
        unit: lab.unit || 'g/dL',
        thresholdRule: 'Critical anemia < 6.5 g/dL',
        severity: 'CRITICAL',
      });
    } else if (/platelet|\bplt\b/.test(n) && lab.value < 30) {
      addCrit({
        parameterName: 'Platelets',
        observedValue: String(lab.value),
        unit: lab.unit || '×10³/µL',
        thresholdRule: 'Severe thrombocytopenia < 30 ×10³/µL',
        severity: 'CRITICAL',
      });
    } else if (/glucose|glycemia|glyc/.test(n) && (lab.value < 45 || lab.value > 450)) {
      addCrit({
        parameterName: 'Blood Glucose',
        observedValue: String(lab.value),
        unit: lab.unit || 'mg/dL',
        thresholdRule: 'Panic range < 45 or > 450 mg/dL',
        severity: 'CRITICAL',
      });
    } else if (/lactate/.test(n) && lab.value >= 4.0) {
      addCrit({
        parameterName: 'Serum Lactate',
        observedValue: String(lab.value),
        unit: lab.unit || 'mmol/L',
        thresholdRule: 'Severe hyperlactatemia >= 4.0 mmol/L',
        severity: 'CRITICAL',
      });
    } else if (/troponin/.test(n) && lab.value > 0.4) {
      addCrit({
        parameterName: 'Cardiac Troponin',
        observedValue: String(lab.value),
        unit: lab.unit || 'ng/mL',
        thresholdRule: 'Elevated acute myocardial injury threshold (> 0.4 ng/mL)',
        severity: 'HIGH',
      });
    } else if (/parasit/.test(n) && lab.value >= 100000) {
      addCrit({
        parameterName: 'Malaria Parasitemia',
        observedValue: String(lab.value),
        unit: lab.unit || '/µL',
        thresholdRule: 'Severe malaria hyperparasitemia >= 100,000/µL',
        severity: 'CRITICAL',
      });
    }
  }

  // 2. Pediatric Weight-Based, Renal Dosing & Duplicate Class Alerts
  const dosingAlerts: DosingAlert[] = [];
  const meds = collectStructuredMeds(formData);

  // Duplicate therapeutic class detection
  for (const tc of THERAPEUTIC_CLASSES) {
    const matched = meds.filter((m) => tc.drugs.some((d) => m.nameLower.includes(d)));
    const uniqueDrugs = new Set<string>();
    for (const m of matched) {
      const hit = tc.drugs.find((d) => m.nameLower.includes(d));
      if (hit) uniqueDrugs.add(hit);
    }
    if (uniqueDrugs.size >= 2) {
      dosingAlerts.push({
        id: `dup-${tc.className}`,
        medication: Array.from(uniqueDrugs).join(' + '),
        category: 'DUPLICATE_THERAPY',
        severity: 'HIGH',
        message: `Duplicate ${tc.className} therapy detected (${Array.from(uniqueDrugs).join(', ')}).`,
        recommendation: 'Consolidate to a single agent in this therapeutic class unless specialist protocol dictates otherwise.',
      });
    }
  }

  // Pediatric mg/kg/day ceiling
  if (isPediatric && weightKg !== null && weightKg > 1) {
    for (const m of meds) {
      if (!m.singleDoseMg) continue;
      const totalDailyMg = m.singleDoseMg * m.freqPerDay;
      const mgPerKgDay = totalDailyMg / weightKg;
      for (const rule of PEDIATRIC_MAX_MG_KG_DAY) {
        if (m.nameLower.includes(rule.drug) && mgPerKgDay > rule.maxMgPerKgDay) {
          dosingAlerts.push({
            id: `ped-${rule.drug}`,
            medication: m.raw,
            category: 'PEDIATRIC_DOSE',
            severity: 'CRITICAL',
            message: `Pediatric weight-based ceiling exceeded for ${rule.drug}: ${mgPerKgDay.toFixed(1)} mg/kg/day exceeds max ${rule.maxMgPerKgDay} mg/kg/day (${weightKg} kg patient).`,
            recommendation: `Recommended pediatric regimen: ${rule.standardRegimen}`,
          });
        }
      }
    }
  }

  // Renal impairment caution
  if (creatinineMgDl !== null || egfrMlMin !== null) {
    for (const m of meds) {
      for (const rule of RENAL_CAUTION_DRUGS) {
        if (!m.nameLower.includes(rule.drug)) continue;
        const impairedEgfr = egfrMlMin !== null && egfrMlMin < rule.egfrCutoff;
        const impairedCr = creatinineMgDl !== null && creatinineMgDl >= rule.crCutoff;
        if (impairedEgfr || impairedCr) {
          dosingAlerts.push({
            id: `renal-${rule.drug}`,
            medication: m.raw,
            category: 'RENAL_ADJUSTMENT',
            severity: 'HIGH',
            message: `Renal dosing alert for ${rule.drug} (${egfrMlMin !== null ? `eGFR ${egfrMlMin} mL/min` : `Cr ${creatinineMgDl} mg/dL`}).`,
            recommendation: rule.advice,
          });
        }
      }
    }
  }

  return {
    safety,
    criticalValues,
    dosingAlerts,
    patientContext: {
      weightKg,
      ageYears,
      creatinineMgDl,
      egfrMlMin,
      isPediatric,
    },
  };
}
