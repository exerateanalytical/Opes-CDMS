import {describe, expect, it} from 'vitest';
import {
  canApproveAmsReview,
  deriveOxygenStatus,
  evaluateFleetReadiness,
} from '../src/server/routes/v190-executive-logistics-routes.ts';
import {trV190} from '../src/shared/i18n-v190.ts';

describe('OPES CDMS v1.9.0 Executive Board Pack, Oxygen, Fleet & AMS Suite', () => {
  it('derives accurate oxygen cylinder status bands from fill percentage', () => {
    expect(deriveOxygenStatus(0)).toBe('EMPTY');
    expect(deriveOxygenStatus(18)).toBe('LOW');
    expect(deriveOxygenStatus(55)).toBe('IN_USE');
    expect(deriveOxygenStatus(95)).toBe('FULL');
  });

  it('evaluates ambulance fleet readiness and flags missing critical items', () => {
    const ok = evaluateFleetReadiness({
      fuelLevelPct: 80,
      oxygenReady: true,
      defibrillatorReady: true,
      medsKitReady: true,
      status: 'READY',
    });
    expect(ok.ready).toBe(true);
    expect(ok.alerts).toHaveLength(0);

    const bad = evaluateFleetReadiness({
      fuelLevelPct: 20,
      oxygenReady: true,
      defibrillatorReady: false,
      medsKitReady: true,
      status: 'MAINTENANCE',
    });
    expect(bad.ready).toBe(false);
    expect(bad.alerts.length).toBeGreaterThanOrEqual(3);
  });

  it('validates allowed antimicrobial stewardship approval states', () => {
    expect(canApproveAmsReview('APPROVED')).toBe(true);
    expect(canApproveAmsReview('DE_ESCALATE')).toBe(true);
    expect(canApproveAmsReview('INVALID_STATE')).toBe(false);
  });

  it('provides distinct EN/FR translations for v1.7–v1.9 operational labels', () => {
    expect(trV190('boardPackTab', 'en')).not.toBe(trV190('boardPackTab', 'fr'));
    expect(trV190('oxygenTab', 'en')).not.toBe(trV190('oxygenTab', 'fr'));
    expect(trV190('nightMode', 'en')).not.toBe(trV190('nightMode', 'fr'));
  });
});
