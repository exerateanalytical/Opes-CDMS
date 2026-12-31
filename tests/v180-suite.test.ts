import {describe, expect, it} from 'vitest';
import {buildCsvContent, escapeCsvCell} from '../src/lib/csv-export.ts';
import {
  canClearChemoInfusion,
  computeDialysisWeightDeltaKg,
  toPublicBookingConfirmation,
} from '../src/server/routes/v180-quality-facility-routes.ts';

describe('OPES CDMS v1.8.0 Quality, Facility, Clinics & Public Booking', () => {
  it('neutralizes CSV spreadsheet formula injection prefixes and escapes commas/quotes', () => {
    expect(escapeCsvCell('=CMD|calc')).toBe("'=CMD|calc");
    expect(escapeCsvCell('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    expect(escapeCsvCell('-100')).toBe("'-100");
    expect(escapeCsvCell('@evil')).toBe("'@evil");
    expect(escapeCsvCell('Normal, "Quoted"')).toBe('"Normal, ""Quoted"""');

    const csv = buildCsvContent(['Patient', 'Note'], [['Marie', '=HYPERLINK("bad")']]);
    expect(csv).toBe('Patient,Note\nMarie,"\x27=HYPERLINK(""bad"")"');
  });

  it('computes hemodialysis pre/post weight delta accurately and rejects invalid inputs', () => {
    expect(computeDialysisWeightDeltaKg('68.4', '66.1')).toBe(-2.3);
    expect(computeDialysisWeightDeltaKg('70', '70')).toBe(0);
    expect(computeDialysisWeightDeltaKg('', '66')).toBeNull();
    expect(computeDialysisWeightDeltaKg('abc', '66')).toBeNull();
  });

  it('enforces all 3 oncology safety gates before clearing chemotherapy infusion', () => {
    expect(canClearChemoInfusion({preMedsChecked: true, consentVerified: true, labsVerified: true})).toBe(true);
    expect(canClearChemoInfusion({preMedsChecked: false, consentVerified: true, labsVerified: true})).toBe(false);
    expect(canClearChemoInfusion({preMedsChecked: true, consentVerified: false, labsVerified: true})).toBe(false);
    expect(canClearChemoInfusion({preMedsChecked: true, consentVerified: true, labsVerified: false})).toBe(false);
  });

  it('projects public booking confirmation with zero private name, phone, or reason fields', () => {
    const row = {
      requestCode: 'APT-261231-ABCD',
      patientName: 'Secret Name',
      phone: '+237 600 000 000',
      reason: 'Private symptom',
      department: 'Dental Clinic',
      preferredDate: '2027-01-03',
      preferredTime: '10:30',
      status: 'PENDING',
      createdAt: '2026-12-31T10:00:00Z',
    };
    const safe = toPublicBookingConfirmation(row) as Record<string, unknown>;
    expect(safe.requestCode).toBe('APT-261231-ABCD');
    expect(safe.department).toBe('Dental Clinic');
    expect(safe.status).toBe('PENDING');
    expect(safe.patientName).toBeUndefined();
    expect(safe.phone).toBeUndefined();
    expect(safe.reason).toBeUndefined();
  });
});
