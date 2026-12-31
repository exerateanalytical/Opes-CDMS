import {describe, expect, it} from 'vitest';
import {
  calculateNews2Score,
  evaluateDrugAllergySafety,
  evaluateDrugInteractions,
  evaluatePediatricDoseSafety,
  findDuplicatePatientCandidates,
  phoneticSoundex,
} from '../src/shared/clinical-safety.ts';

describe('OPES CDMS v1.3.0 Clinical Patient-Safety Guardrails', () => {
  it('detects high-severity drug-drug interactions and deduplicates pairs', () => {
    const high = evaluateDrugInteractions(['Warfarin 5mg', 'Ibuprofen 400mg', 'Paracetamol 500mg']);
    expect(high.length).toBeGreaterThanOrEqual(1);
    expect(high[0]?.severity).toBe('HIGH');
    expect(high[0]?.mechanism).toMatch(/bleeding/i);

    const qtPair = evaluateDrugInteractions(['Ciprofloxacin 500mg', 'Ondansetron 4mg']);
    expect(qtPair.some((i) => i.severity === 'CAUTION')).toBe(true);

    const safe = evaluateDrugInteractions(['Paracetamol 500mg', 'Oral Rehydration Salts']);
    expect(safe.length).toBe(0);
  });

  it('flags pediatric contraindications and weight-based dose excesses', () => {
    const aspirinChild = evaluatePediatricDoseSafety({
      medication: 'Aspirin 300mg',
      dose: '300 mg',
      ageYears: 6,
      weightKg: 20,
    });
    expect(aspirinChild?.severity).toBe('HIGH');
    expect(aspirinChild?.message).toMatch(/Reye/i);

    const paracetamolOverdose = evaluatePediatricDoseSafety({
      medication: 'Paracetamol Syrup',
      dose: '500 mg',
      ageYears: 3,
      weightKg: 12, // max 15mg/kg = 180mg
    });
    expect(paracetamolOverdose?.severity).toBe('HIGH');
    expect(paracetamolOverdose?.message).toContain('180');

    const safePediatricDose = evaluatePediatricDoseSafety({
      medication: 'Paracetamol Syrup',
      dose: '150 mg',
      ageYears: 3,
      weightKg: 12,
    });
    expect(safePediatricDose).toBeNull();
  });

  it('evaluates penicillin cross-reactivity allergies cleanly', () => {
    const hit = evaluateDrugAllergySafety('Amoxicillin 500mg', 'Severe Penicillin rash');
    expect(hit.severity).toBe('HIGH');
    expect(hit.matchedAllergen).toMatch(/penicillin/i);
  });

  it('calculates RCP NEWS2 score and escalation tiers accurately', () => {
    const low = calculateNews2Score({
      respiratoryRate: 16,
      spo2: 98,
      supplementalO2: false,
      systolicBp: 122,
      heartRate: 74,
      temperatureC: 36.8,
      consciousness: 'A',
    });
    expect(low.totalScore).toBe(0);
    expect(low.riskLevel).toBe('LOW');
    expect(low.requiresUrgentEscalation).toBe(false);

    const singleRed = calculateNews2Score({
      respiratoryRate: 16,
      spo2: 98,
      supplementalO2: false,
      systolicBp: 122,
      heartRate: 74,
      temperatureC: 36.8,
      consciousness: 'V', // 3 points single parameter
    });
    expect(singleRed.totalScore).toBe(3);
    expect(singleRed.maxSingleParamScore).toBe(3);
    expect(singleRed.riskLevel).toBe('LOW_MEDIUM');
    expect(singleRed.requiresUrgentEscalation).toBe(true);

    const critical = calculateNews2Score({
      respiratoryRate: 28, // 3
      spo2: 89, // 3
      supplementalO2: true, // 2
      systolicBp: 85, // 3
      heartRate: 135, // 3
      temperatureC: 39.4, // 2
      consciousness: 'P', // 3
    });
    expect(critical.totalScore).toBeGreaterThanOrEqual(7);
    expect(critical.riskLevel).toBe('HIGH');
    expect(critical.requiresUrgentEscalation).toBe(true);
  });

  it('detects duplicate front-desk patients by exact MRN, phone, DOB, and phonetic Soundex', () => {
    expect(phoneticSoundex('Ngono')).toBe(phoneticSoundex('Ngonno'));

    const existing = [
      {id: 1, mrn: 'MRN-2026-101', fullName: 'Marie Ngono', dateOfBirth: '1988-04-19', phone: '+237 677 112 233'},
      {id: 2, mrn: 'MRN-2026-102', fullName: 'Jean Mbarga', dateOfBirth: '1975-09-02', phone: '+237 699 554 433'},
    ];

    const byMrn = findDuplicatePatientCandidates({mrn: 'mrn-2026-101'}, existing);
    expect(byMrn.length).toBe(1);
    expect(byMrn[0]?.id).toBe(1);
    expect(byMrn[0]?.score).toBeGreaterThanOrEqual(95);

    const byPhoneticAndDob = findDuplicatePatientCandidates(
      {fullName: 'Mary Ngonno', dateOfBirth: '1988-04-19'},
      existing,
    );
    expect(byPhoneticAndDob.some((c) => c.id === 1)).toBe(true);

    const byPhone = findDuplicatePatientCandidates({phone: '699554433'}, existing);
    expect(byPhone[0]?.id).toBe(2);
  });
});
