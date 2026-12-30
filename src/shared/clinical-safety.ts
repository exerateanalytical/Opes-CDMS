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
