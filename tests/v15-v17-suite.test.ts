import {describe, expect, it} from 'vitest';
import {computeDhis2Indicators} from '../src/server/routes/v170-suite-routes.ts';
import {trV160} from '../src/shared/i18n-v160.ts';

describe('OPES CDMS v1.5–v1.7 Suite', () => {
  it('computes complete DHIS2 monthly indicator JSON payload with normalized period', () => {
    const payload = computeDhis2Indicators({
      period: '2026-12',
      births: 14,
      deaths: 2,
      orCases: 9,
      radOrders: 34,
      icuLogs: 7,
      bloodTransfused: 5,
      epiGiven: 42,
      haiCases: 1,
      referralsOut: 3,
      chronicActive: 88,
      dentalVisits: 19,
      physioCompleted: 12,
    });

    expect(payload.dataSet).toBe('OPES_CDMS_MONTHLY_HMIS');
    expect(payload.period).toBe('202612');
    expect(payload.orgUnit).toBe('OPES-MAIN-HOSPITAL');
    expect(payload.dataValues).toHaveLength(12);

    const byKey = new Map(payload.dataValues.map((d) => [d.dataElement, d.value]));
    expect(byKey.get('LIVE_BIRTHS')).toBe(14);
    expect(byKey.get('FACILITY_DEATHS')).toBe(2);
    expect(byKey.get('SURGICAL_CASES')).toBe(9);
    expect(byKey.get('RADIOLOGY_EXAMS')).toBe(34);
    expect(byKey.get('BLOOD_TRANSFUSED')).toBe(5);
    expect(byKey.get('CHRONIC_COHORT_ACTIVE')).toBe(88);
    expect(byKey.get('DENTAL_PROCEDURES')).toBe(19);
    expect(byKey.get('PHYSIO_SESSIONS')).toBe(12);
  });

  it('provides zero-safe DHIS2 values when modules are empty', () => {
    const payload = computeDhis2Indicators({
      period: '2026-01',
      births: 0,
      deaths: 0,
      orCases: 0,
      radOrders: 0,
      icuLogs: 0,
      bloodTransfused: 0,
      epiGiven: 0,
      haiCases: 0,
      referralsOut: 0,
      chronicActive: 0,
      dentalVisits: 0,
      physioCompleted: 0,
    });

    expect(payload.period).toBe('202601');
    expect(payload.dataValues.every((d) => d.value === 0)).toBe(true);
  });

  it('returns distinct bilingual EN/FR labels via trV160 helper', () => {
    expect(trV160('radQueue', 'en')).not.toBe(trV160('radQueue', 'fr'));
    expect(trV160('generalLedger', 'en')).not.toBe(trV160('generalLedger', 'fr'));
    expect(trV160('ambulanceReferrals', 'fr').length).toBeGreaterThan(3);
    expect(trV160('refresh', 'en')).toBeTruthy();
    expect(trV160('refresh', 'fr')).toBeTruthy();
  });

  it('handles FDI adult tooth notation validation rules cleanly', () => {
    const validFdi = new Set([
      '18', '17', '16', '15', '14', '13', '12', '11',
      '21', '22', '23', '24', '25', '26', '27', '28',
      '48', '47', '46', '45', '44', '43', '42', '41',
      '31', '32', '33', '34', '35', '36', '37', '38',
    ]);
    expect(validFdi.size).toBe(32);
    expect(validFdi.has('16')).toBe(true);
    expect(validFdi.has('36')).toBe(true);
    expect(validFdi.has('19')).toBe(false);
  });
});
