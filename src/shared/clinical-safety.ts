/**
 * @module shared/clinical-safety
 *
 * Pure clinical safety helpers shared across server & web clients:
 * - Drug-allergy cross-reactivity screening (beta-lactams, sulfas, NSAIDs, opioids, macrolides)
 * - Medication lot expiry classification (Expired, Expiring Soon <= 90 days, OK)
 */

export type AllergyAlertSeverity = 'NONE' | 'CAUTION' | 'HIGH';

export interface DrugAllergyAlert {
  severity: AllergyAlertSeverity;
  matchedAllergen: string;
  reason: string;
}

interface CrossReactivityRule {
  allergenKeywords: string[];
  drugKeywords: string[];
  severity: 'CAUTION' | 'HIGH';
  label: string;
}

const CROSS_REACTIVITY_RULES: CrossReactivityRule[] = [
  {
    allergenKeywords: ['penicillin', 'pcn', 'amoxicillin', 'ampicillin', 'augmentin', 'beta-lactam'],
    drugKeywords: ['penicillin', 'amoxicillin', 'amox', 'ampicillin', 'co-amoxiclav', 'clavulanate', 'piperacillin', 'flucloxacillin', 'oxacillin'],
    severity: 'HIGH',
    label: 'Direct penicillin / beta-lactam allergy match',
  },
  {
    allergenKeywords: ['penicillin', 'pcn', 'amoxicillin', 'beta-lactam'],
    drugKeywords: ['ceftriaxone', 'cefotaxime', 'cefuroxime', 'cefixime', 'cephalexin', 'cefazolin', 'cefepime'],
    severity: 'CAUTION',
    label: 'Potential beta-lactam cross-reactivity (cephalosporin)',
  },
  {
    allergenKeywords: ['cephalosporin', 'ceftriaxone', 'cefixime', 'cephalexin'],
    drugKeywords: ['ceftriaxone', 'cefotaxime', 'cefuroxime', 'cefixime', 'cephalexin', 'cefazolin', 'cefepime'],
    severity: 'HIGH',
    label: 'Direct cephalosporin allergy match',
  },
  {
    allergenKeywords: ['sulfa', 'sulfonamide', 'cotrimoxazole', 'bactrim', 'septrin'],
    drugKeywords: ['cotrimoxazole', 'sulfamethoxazole', 'trimethoprim', 'sulfadiazine', 'bactrim', 'septrin', 'sulfadoxine', 'fansidar'],
    severity: 'HIGH',
    label: 'Sulfonamide antibiotic cross-reactivity',
  },
  {
    allergenKeywords: ['nsaid', 'aspirin', 'ibuprofen', 'diclofenac', 'naproxen', 'salicylate'],
    drugKeywords: ['ibuprofen', 'diclofenac', 'naproxen', 'aspirin', 'ketorolac', 'meloxicam', 'indomethacin', 'piroxicam'],
    severity: 'HIGH',
    label: 'NSAID / salicylate hypersensitivity risk',
  },
  {
    allergenKeywords: ['opioid', 'morphine', 'codeine', 'tramadol', 'pethidine'],
    drugKeywords: ['morphine', 'codeine', 'tramadol', 'fentanyl', 'pethidine', 'oxycodone', 'hydromorphone'],
    severity: 'CAUTION',
    label: 'Opioid class allergy / intolerance noted',
  },
  {
    allergenKeywords: ['macrolide', 'erythromycin', 'azithromycin', 'clarithromycin'],
    drugKeywords: ['erythromycin', 'azithromycin', 'clarithromycin', 'roxithromycin'],
    severity: 'HIGH',
    label: 'Macrolide antibiotic allergy match',
  },
  {
    allergenKeywords: ['quinolone', 'fluoroquinolone', 'ciprofloxacin', 'levofloxacin'],
    drugKeywords: ['ciprofloxacin', 'levofloxacin', 'moxifloxacin', 'ofloxacin'],
    severity: 'HIGH',
    label: 'Fluoroquinolone allergy match',
  },
];

const NO_ALLERGY_TOKENS = new Set(['', 'none', 'nkda', 'nka', 'no known allergies', 'nil', 'na', 'n/a', '-']);

export function normalizeAllergyList(raw?: string | null): string[] {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || NO_ALLERGY_TOKENS.has(s)) return [];
  return s
    .split(/[,;/\n]+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 2 && !NO_ALLERGY_TOKENS.has(part));
}

export function evaluateDrugAllergySafety(
  medication?: string | null,
  patientAllergies?: string | null,
): DrugAllergyAlert {
  const med = String(medication || '').trim().toLowerCase();
  const allergens = normalizeAllergyList(patientAllergies);
  if (!med || allergens.length === 0) {
    return {severity: 'NONE', matchedAllergen: '', reason: ''};
  }

  // 1. Direct token match first (highest precision)
  for (const allergen of allergens) {
    const cleanAllergen = allergen.replace(/\(.*?\)/g, '').trim();
    if (cleanAllergen.length >= 4 && med.includes(cleanAllergen)) {
      return {
        severity: 'HIGH',
        matchedAllergen: allergen,
        reason: `Patient has documented allergy to "${allergen}".`,
      };
    }
  }

  // 2. Class cross-reactivity rules
  let bestCaution: DrugAllergyAlert | null = null;
  for (const rule of CROSS_REACTIVITY_RULES) {
    const matched = allergens.find((a) => rule.allergenKeywords.some((kw) => a.includes(kw)));
    if (!matched) continue;
    if (rule.drugKeywords.some((dw) => med.includes(dw))) {
      const alert: DrugAllergyAlert = {
        severity: rule.severity,
        matchedAllergen: matched,
        reason: `${rule.label} (on file: ${matched}).`,
      };
      if (rule.severity === 'HIGH') return alert;
      if (!bestCaution) bestCaution = alert;
    }
  }

  return bestCaution ?? {severity: 'NONE', matchedAllergen: '', reason: ''};
}

export type ExpiryStatus = 'OK' | 'EXPIRING_SOON' | 'EXPIRED' | 'UNKNOWN';

export function evaluateExpiryStatus(
  expiryDate?: string | null,
  nowMs = Date.now(),
  soonWindowDays = 90,
): {status: ExpiryStatus; daysRemaining: number | null} {
  const raw = String(expiryDate || '').trim();
  if (!raw) return {status: 'UNKNOWN', daysRemaining: null};
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return {status: 'UNKNOWN', daysRemaining: null};
  const diffDays = Math.ceil((parsed - nowMs) / (24 * 60 * 60 * 1000));
  if (diffDays < 0) return {status: 'EXPIRED', daysRemaining: diffDays};
  if (diffDays <= soonWindowDays) return {status: 'EXPIRING_SOON', daysRemaining: diffDays};
  return {status: 'OK', daysRemaining: diffDays};
}

/* ============================================================================
 * 2. DRUG-DRUG INTERACTION SCREENING
 * ============================================================================ */
export interface DrugInteractionAlert {
  severity: 'CAUTION' | 'HIGH';
  drugA: string;
  drugB: string;
  mechanism: string;
  recommendation: string;
}

interface InteractionRule {
  groupA: string[];
  groupB: string[];
  severity: 'CAUTION' | 'HIGH';
  mechanism: string;
  recommendation: string;
}

const DRUG_INTERACTION_RULES: InteractionRule[] = [
  {
    groupA: ['warfarin', 'acenocoumarol'],
    groupB: ['ibuprofen', 'diclofenac', 'aspirin', 'naproxen', 'ketorolac', 'metronidazole', 'cotrimoxazole', 'ciprofloxacin'],
    severity: 'HIGH',
    mechanism: 'Increased major bleeding risk / INR elevation',
    recommendation: 'Avoid combination or monitor INR closely and consider gastroprotection.',
  },
  {
    groupA: ['morphine', 'tramadol', 'codeine', 'pethidine', 'fentanyl'],
    groupB: ['diazepam', 'lorazepam', 'midazolam', 'clonazepam', 'alprazolam', 'phenobarbital'],
    severity: 'HIGH',
    mechanism: 'Additive CNS and respiratory depression',
    recommendation: 'Avoid concurrent opioid + benzodiazepine unless closely monitored with naloxone available.',
  },
  {
    groupA: ['enalapril', 'lisinopril', 'captopril', 'ramipril', 'losartan'],
    groupB: ['spironolactone', 'potassium', 'kcl', 'ibuprofen', 'diclofenac'],
    severity: 'CAUTION',
    mechanism: 'Hyperkalemia or acute kidney injury (triple-whammy risk)',
    recommendation: 'Check serum potassium and creatinine within 48–72 hours.',
  },
  {
    groupA: ['gentamicin', 'amikacin', 'vancomycin'],
    groupB: ['furosemide', 'ibuprofen', 'diclofenac', 'ketorolac'],
    severity: 'HIGH',
    mechanism: 'Additive nephrotoxicity and ototoxicity',
    recommendation: 'Monitor renal function, urine output, and avoid NSAIDs.',
  },
  {
    groupA: ['azithromycin', 'erythromycin', 'clarithromycin', 'ciprofloxacin', 'levofloxacin'],
    groupB: ['artemether', 'lumefantrine', 'amiodarone', 'haloperidol', 'ondansetron', 'chloroquine'],
    severity: 'CAUTION',
    mechanism: 'Additive QT-interval prolongation / arrhythmia risk',
    recommendation: 'Review ECG baseline and electrolytes (K+, Mg2+) before co-administration.',
  },
  {
    groupA: ['rifampicin', 'rifampin'],
    groupB: ['artemether', 'nevirapine', 'lopinavir', 'warfarin', 'levonorgestrel', 'ethinylestradiol'],
    severity: 'HIGH',
    mechanism: 'Potent CYP450 enzyme induction reducing therapeutic efficacy',
    recommendation: 'Consult infectious disease / pharmacy for dose adjustment or alternative regimen.',
  },
  {
    groupA: ['tramadol', 'pethidine'],
    groupB: ['fluoxetine', 'sertraline', 'amitriptyline', 'citalopram'],
    severity: 'CAUTION',
    mechanism: 'Serotonin syndrome and lowered seizure threshold',
    recommendation: 'Use non-serotonergic analgesic alternative where possible.',
  },
];

export function evaluateDrugInteractions(medications: string[]): DrugInteractionAlert[] {
  const cleaned = medications.map((m) => String(m || '').trim()).filter(Boolean);
  if (cleaned.length < 2) return [];
  const alerts: DrugInteractionAlert[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < cleaned.length; i++) {
    for (let j = i + 1; j < cleaned.length; j++) {
      const a = cleaned[i]!;
      const b = cleaned[j]!;
      const aLow = a.toLowerCase();
      const bLow = b.toLowerCase();
      for (const rule of DRUG_INTERACTION_RULES) {
        const matchAB =
          rule.groupA.some((kw) => aLow.includes(kw)) && rule.groupB.some((kw) => bLow.includes(kw));
        const matchBA =
          rule.groupA.some((kw) => bLow.includes(kw)) && rule.groupB.some((kw) => aLow.includes(kw));
        if (matchAB || matchBA) {
          const dedup = `${[aLow, bLow].sort().join('|')}::${rule.mechanism}`;
          if (!seen.has(dedup)) {
            seen.add(dedup);
            alerts.push({
              severity: rule.severity,
              drugA: a,
              drugB: b,
              mechanism: rule.mechanism,
              recommendation: rule.recommendation,
            });
          }
        }
      }
    }
  }
  return alerts;
}

/* ============================================================================
 * 3. PEDIATRIC WEIGHT-BASED DOSE-RANGE GUARDRAILS
 * ============================================================================ */
export interface PediatricDoseAlert {
  severity: 'CAUTION' | 'HIGH';
  medication: string;
  message: string;
  recommendedRange: string;
}

interface PediatricDoseRule {
  keywords: string[];
  maxSingleMgPerKg?: number;
  minSingleMgPerKg?: number;
  maxAdultSingleMg?: number;
  contraindicatedUnderAge?: number;
  contraindicationReason?: string;
  rangeLabel: string;
}

const PEDIATRIC_DOSE_RULES: PediatricDoseRule[] = [
  {
    keywords: ['aspirin', 'acetylsalicylic'],
    contraindicatedUnderAge: 16,
    contraindicationReason: 'Contraindicated in children/adolescents < 16 yrs due to Reye syndrome risk.',
    rangeLabel: 'Avoid < 16 yrs (use Paracetamol or Ibuprofen)',
  },
  {
    keywords: ['ciprofloxacin', 'levofloxacin', 'ofloxacin'],
    contraindicatedUnderAge: 14,
    contraindicationReason: 'Fluoroquinolones carry pediatric arthropathy/cartilage toxicity warning.',
    rangeLabel: 'Reserve only for specialist-approved pediatric indications',
  },
  {
    keywords: ['paracetamol', 'acetaminophen'],
    minSingleMgPerKg: 10,
    maxSingleMgPerKg: 15,
    maxAdultSingleMg: 1000,
    rangeLabel: '10–15 mg/kg/dose (max 60 mg/kg/day or 1000 mg/dose)',
  },
  {
    keywords: ['amoxicillin', 'amox'],
    minSingleMgPerKg: 15,
    maxSingleMgPerKg: 45,
    maxAdultSingleMg: 1000,
    rangeLabel: '15–45 mg/kg/dose (max 90 mg/kg/day)',
  },
  {
    keywords: ['ibuprofen'],
    minSingleMgPerKg: 5,
    maxSingleMgPerKg: 10,
    maxAdultSingleMg: 400,
    rangeLabel: '5–10 mg/kg/dose (avoid < 6 months or dehydration)',
  },
  {
    keywords: ['ceftriaxone'],
    minSingleMgPerKg: 50,
    maxSingleMgPerKg: 100,
    maxAdultSingleMg: 2000,
    rangeLabel: '50–80 mg/kg/day (up to 100 mg/kg/day in meningitis)',
  },
  {
    keywords: ['gentamicin'],
    minSingleMgPerKg: 3,
    maxSingleMgPerKg: 7.5,
    maxAdultSingleMg: 320,
    rangeLabel: '5–7.5 mg/kg/day once daily (monitor renal function)',
  },
];

function parseDoseMg(doseStr?: string | null): number | null {
  const s = String(doseStr || '').trim().toLowerCase();
  if (!s) return null;
  const gMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gram)\b/);
  if (gMatch) return Number(gMatch[1]) * 1000;
  const mgMatch = s.match(/(\d+(?:\.\d+)?)\s*mg\b/);
  if (mgMatch) return Number(mgMatch[1]);
  return null;
}

export function computeAgeYears(dob?: string | null, nowMs = Date.now()): number | null {
  const raw = String(dob || '').trim();
  if (!raw) return null;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return null;
  const years = (nowMs - parsed) / (365.25 * 24 * 60 * 60 * 1000);
  if (years < 0 || years > 130) return null;
  return Math.round(years * 10) / 10;
}

export function evaluatePediatricDoseSafety(input: {
  medication: string;
  dose?: string | null;
  ageYears?: number | null;
  weightKg?: number | null;
}): PediatricDoseAlert | null {
  const med = String(input.medication || '').trim();
  if (!med) return null;
  const age = input.ageYears;
  if (age === null || age === undefined || age >= 18) return null;
  const medLow = med.toLowerCase();
  const rule = PEDIATRIC_DOSE_RULES.find((r) => r.keywords.some((kw) => medLow.includes(kw)));
  if (!rule) return null;

  if (rule.contraindicatedUnderAge && age < rule.contraindicatedUnderAge) {
    return {
      severity: 'HIGH',
      medication: med,
      message: `${med} for age ${age}y: ${rule.contraindicationReason}`,
      recommendedRange: rule.rangeLabel,
    };
  }

  const doseMg = parseDoseMg(input.dose);
  const weightKg = input.weightKg && input.weightKg > 0 ? input.weightKg : null;
  if (doseMg !== null && weightKg !== null && rule.maxSingleMgPerKg) {
    const maxSafe = Math.min(
      Math.round(weightKg * rule.maxSingleMgPerKg * 10) / 10,
      rule.maxAdultSingleMg ?? Infinity,
    );
    if (doseMg > maxSafe * 1.1) {
      return {
        severity: 'HIGH',
        medication: med,
        message: `Pediatric overdose risk: ${doseMg} mg exceeds max ${maxSafe} mg for ${weightKg} kg child.`,
        recommendedRange: rule.rangeLabel,
      };
    }
    if (rule.minSingleMgPerKg && doseMg < weightKg * rule.minSingleMgPerKg * 0.75) {
      return {
        severity: 'CAUTION',
        medication: med,
        message: `Potential sub-therapeutic dose: ${doseMg} mg is below usual range for ${weightKg} kg child.`,
        recommendedRange: rule.rangeLabel,
      };
    }
  } else if (doseMg !== null && rule.maxAdultSingleMg && doseMg >= rule.maxAdultSingleMg && age < 12) {
    return {
      severity: 'CAUTION',
      medication: med,
      message: `Adult-strength dose (${doseMg} mg) ordered for child age ${age}y — verify weight (kg).`,
      recommendedRange: rule.rangeLabel,
    };
  }
  return null;
}

/* ============================================================================
 * 4. RCP NEWS2 EARLY WARNING SCORE & AUTOMATIC ESCALATION
 * ============================================================================ */
export interface News2VitalsInput {
  respiratoryRate?: number | null;
  spo2?: number | null;
  supplementalO2?: boolean;
  hypercapnicScale2?: boolean;
  systolicBp?: number | null;
  heartRate?: number | null;
  temperatureC?: number | null;
  consciousness?: 'A' | 'C' | 'V' | 'P' | 'U' | string;
}

export interface News2Result {
  totalScore: number;
  maxSingleParamScore: number;
  parametersScored: number;
  breakdown: Record<string, number>;
  riskLevel: 'LOW' | 'LOW_MEDIUM' | 'MEDIUM' | 'HIGH';
  requiresUrgentEscalation: boolean;
  escalationProtocol: string;
}

export function calculateNews2Score(v: News2VitalsInput): News2Result {
  const breakdown: Record<string, number> = {};
  let parametersScored = 0;

  if (typeof v.respiratoryRate === 'number' && Number.isFinite(v.respiratoryRate)) {
    const rr = v.respiratoryRate;
    let s = 0;
    if (rr <= 8 || rr >= 25) s = 3;
    else if (rr >= 21) s = 2;
    else if (rr <= 11) s = 1;
    breakdown['respiratoryRate'] = s;
    parametersScored += 1;
  }

  if (typeof v.spo2 === 'number' && Number.isFinite(v.spo2)) {
    const o2 = v.spo2;
    let s = 0;
    if (v.hypercapnicScale2) {
      if (o2 <= 83 || (o2 >= 97 && v.supplementalO2)) s = 3;
      else if ((o2 >= 84 && o2 <= 85) || (o2 >= 95 && o2 <= 96 && v.supplementalO2)) s = 2;
      else if ((o2 >= 86 && o2 <= 87) || (o2 >= 93 && o2 <= 94 && v.supplementalO2)) s = 1;
    } else {
      if (o2 <= 91) s = 3;
      else if (o2 <= 93) s = 2;
      else if (o2 <= 95) s = 1;
    }
    breakdown['spo2'] = s;
    parametersScored += 1;
  }

  if (v.supplementalO2 !== undefined) {
    breakdown['supplementalO2'] = v.supplementalO2 ? 2 : 0;
    parametersScored += 1;
  }

  if (typeof v.systolicBp === 'number' && Number.isFinite(v.systolicBp)) {
    const sbp = v.systolicBp;
    let s = 0;
    if (sbp <= 90 || sbp >= 220) s = 3;
    else if (sbp <= 100) s = 2;
    else if (sbp <= 110) s = 1;
    breakdown['systolicBp'] = s;
    parametersScored += 1;
  }

  if (typeof v.heartRate === 'number' && Number.isFinite(v.heartRate)) {
    const hr = v.heartRate;
    let s = 0;
    if (hr <= 40 || hr >= 131) s = 3;
    else if (hr >= 111) s = 2;
    else if (hr <= 50 || hr >= 91) s = 1;
    breakdown['heartRate'] = s;
    parametersScored += 1;
  }

  if (typeof v.temperatureC === 'number' && Number.isFinite(v.temperatureC)) {
    const temp = v.temperatureC;
    let s = 0;
    if (temp <= 35.0) s = 3;
    else if (temp >= 39.1) s = 2;
    else if (temp <= 36.0 || temp >= 38.1) s = 1;
    breakdown['temperatureC'] = s;
    parametersScored += 1;
  }

  if (v.consciousness) {
    const c = String(v.consciousness).trim().toUpperCase().charAt(0);
    const s = c === 'A' ? 0 : 3;
    breakdown['consciousness'] = s;
    parametersScored += 1;
  }

  const values = Object.values(breakdown);
  const totalScore = values.reduce((acc, n) => acc + n, 0);
  const maxSingleParamScore = values.length ? Math.max(...values) : 0;

  let riskLevel: News2Result['riskLevel'] = 'LOW';
  let escalationProtocol = 'Routine ward monitoring every 4–6 hours.';
  let requiresUrgentEscalation = false;

  if (totalScore >= 7) {
    riskLevel = 'HIGH';
    requiresUrgentEscalation = true;
    escalationProtocol = 'EMERGENCY RESPONSE: Immediate critical-care/physician bedside review and continuous monitoring.';
  } else if (totalScore >= 5) {
    riskLevel = 'MEDIUM';
    requiresUrgentEscalation = true;
    escalationProtocol = 'URGENT REVIEW: Escalate immediately to attending physician; increase observations to hourly.';
  } else if (maxSingleParamScore >= 3) {
    riskLevel = 'LOW_MEDIUM';
    requiresUrgentEscalation = true;
    escalationProtocol = 'RED SINGLE PARAMETER (Score 3): Urgent bedside review by ward nurse/clinician within 30 minutes.';
  }

  return {
    totalScore,
    maxSingleParamScore,
    parametersScored,
    breakdown,
    riskLevel,
    requiresUrgentEscalation,
    escalationProtocol,
  };
}

/* ============================================================================
 * 5. PHONETIC + DOB + PHONE DUPLICATE PATIENT MRN DETECTION
 * ============================================================================ */
export interface DuplicatePatientInput {
  mrn?: string;
  fullName?: string;
  dateOfBirth?: string;
  phone?: string;
}

export interface DuplicatePatientCandidate {
  id?: number;
  mrn: string;
  fullName: string;
  dateOfBirth: string;
  phone: string;
  score: number;
  reasons: string[];
}

export function phoneticSoundex(word: string): string {
  const clean = String(word || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!clean) return '';
  const map: Record<string, string> = {
    B: '1', F: '1', P: '1', V: '1',
    C: '2', G: '2', J: '2', K: '2', Q: '2', S: '2', X: '2', Z: '2',
    D: '3', T: '3',
    L: '4',
    M: '5', N: '5',
    R: '6',
  };
  let code = clean[0]!;
  let prev = map[clean[0]!] || '';
  for (let i = 1; i < clean.length && code.length < 4; i++) {
    const ch = clean[i]!;
    const digit = map[ch] || '';
    if (digit && digit !== prev) {
      code += digit;
    }
    prev = digit;
  }
  return code.padEnd(4, '0');
}

function normalizePhoneDigits(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 7 ? digits.slice(-8) : digits;
}

export function findDuplicatePatientCandidates<
  T extends {id?: number; mrn: string; fullName: string; dateOfBirth?: string | null; phone?: string | null},
>(candidate: DuplicatePatientInput, existing: T[], excludeId?: number): DuplicatePatientCandidate[] {
  const mrnClean = String(candidate.mrn || '').trim().toUpperCase();
  const nameTokens = String(candidate.fullName || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const nameCodes = nameTokens.map(phoneticSoundex).filter(Boolean);
  const dobClean = String(candidate.dateOfBirth || '').trim();
  const phoneClean = normalizePhoneDigits(candidate.phone);

  if (!mrnClean && nameTokens.length === 0 && !phoneClean) return [];

  const matches: DuplicatePatientCandidate[] = [];
  for (const row of existing) {
    if (excludeId !== undefined && row.id === excludeId) continue;
    let score = 0;
    const reasons: string[] = [];

    const rowMrn = String(row.mrn || '').trim().toUpperCase();
    const rowDob = String(row.dateOfBirth || '').trim();
    const rowPhone = normalizePhoneDigits(row.phone);
    const rowTokens = String(row.fullName || '')
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const rowCodes = rowTokens.map(phoneticSoundex).filter(Boolean);

    if (mrnClean && rowMrn === mrnClean) {
      score += 95;
      reasons.push(`Exact MRN match (${rowMrn})`);
    }
    if (phoneClean.length >= 7 && rowPhone && rowPhone === phoneClean) {
      score += 50;
      reasons.push('Same phone number');
    }
    if (dobClean && rowDob && rowDob === dobClean) {
      score += 30;
      reasons.push(`Same DOB (${rowDob})`);
    }
    if (nameTokens.length > 0 && rowTokens.length > 0) {
      const exactOverlap = nameTokens.filter((t) => rowTokens.includes(t)).length;
      const phoneticOverlap = nameCodes.filter((c) => rowCodes.includes(c)).length;
      if (exactOverlap >= 2 || (exactOverlap === nameTokens.length && exactOverlap === rowTokens.length)) {
        score += 55;
        reasons.push('Strong full-name match');
      } else if (phoneticOverlap >= 2 || (nameCodes.length === 1 && phoneticOverlap === 1 && (dobClean === rowDob || phoneClean === rowPhone))) {
        score += 40;
        reasons.push('Phonetic name similarity');
      } else if (exactOverlap === 1 && (dobClean === rowDob || phoneClean === rowPhone)) {
        score += 30;
        reasons.push('Shared surname/given name');
      }
    }

    if (score >= 50) {
      matches.push({
        id: row.id,
        mrn: rowMrn,
        fullName: row.fullName,
        dateOfBirth: rowDob,
        phone: String(row.phone || ''),
        score: Math.min(100, score),
        reasons,
      });
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, 6);
}

