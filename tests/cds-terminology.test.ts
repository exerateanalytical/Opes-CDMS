import {describe, expect, it} from 'vitest';
import {evaluateFullClinicalCds} from '../src/shared/clinical-cds.ts';
import {CURATED_TERMINOLOGY_CODES, matchStandardCodingForField} from '../src/shared/terminology-seed.ts';

describe('Clinical Decision Support (CDS) & Standard Terminology', () => {
  it('flags pediatric weight-based dosing ceiling exceeded, duplicate therapeutic class, and renal caution', () => {
    const res = evaluateFullClinicalCds({
      patientDob: '2021-01-01', // ~5 years old
      formData: {
        vitals: {weight: '15', spo2: '86'},
        patient_age_years: '5',
        creatinine: '2.2', // mg/dL triggers renal caution
        medications: [
          {medication: 'Amoxicillin', dose: '600 mg', frequency: 'TID'}, // 1800 / 15 = 120 mg/kg/day > 90 max
          {medication: 'Ceftriaxone', dose: '500 mg', frequency: 'BID'}, // duplicate beta-lactam class
          {medication: 'Gentamicin', dose: '60 mg', frequency: 'OD'}, // nephrotoxic renal adjustment
        ],
        lab_results: [
          {testName: 'Serum Potassium', result: '6.4', unit: 'mmol/L'},
          {testName: 'Lactate', result: '4.8', unit: 'mmol/L'},
        ],
      },
    });

    expect(res.patientContext.isPediatric).toBe(true);
    expect(res.dosingAlerts.some((a) => a.category === 'PEDIATRIC_DOSE')).toBe(true);
    expect(res.dosingAlerts.some((a) => a.category === 'DUPLICATE_THERAPY')).toBe(true);
    expect(res.dosingAlerts.some((a) => a.category === 'RENAL_ADJUSTMENT')).toBe(true);

    const critParams = res.criticalValues.map((c) => c.parameterName);
    expect(critParams).toContain('SpO2 Oxygen Saturation');
    expect(critParams).toContain('Serum Potassium (K+)');
    expect(critParams).toContain('Serum Lactate');
  });

  it('includes curated ICD-10, LOINC, SNOMED CT, and RxNorm terminology sets and LOINC field matcher', () => {
    const systems = new Set(CURATED_TERMINOLOGY_CODES.map((c) => c.system));
    expect(systems.has('ICD10')).toBe(true);
    expect(systems.has('LOINC')).toBe(true);
    expect(systems.has('SNOMED')).toBe(true);
    expect(systems.has('RXNORM')).toBe(true);

    expect(CURATED_TERMINOLOGY_CODES.some((c) => c.system === 'ICD10' && c.code === 'A98.4' && c.isNotifiableIdsr)).toBe(true);
    const hbCode = matchStandardCodingForField('Hemoglobin (Hb)', 'hemoglobin');
    expect(hbCode?.system).toBe('http://loinc.org');
    expect(hbCode?.code).toBe('718-7');
  });
});
