import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {evaluateDrugAllergySafety, evaluateExpiryStatus} from '../src/shared/clinical-safety.ts';

describe('Clinical Safety Helpers (Allergy Cross-Reactivity & Expiry)', () => {
  it('flags direct penicillin / beta-lactam matches as HIGH severity', () => {
    const alert = evaluateDrugAllergySafety('Amoxicillin-Clavulanate 625mg', 'Penicillin');
    expect(alert.severity).toBe('HIGH');
    expect(alert.matchedAllergen).toBe('penicillin');
  });

  it('flags cephalosporins for penicillin-allergic patients as CAUTION', () => {
    const alert = evaluateDrugAllergySafety('Ceftriaxone 1g IV Vial', 'Penicillin');
    expect(alert.severity).toBe('CAUTION');
  });

  it('flags sulfonamide allergy cross-reactivity for Cotrimoxazole', () => {
    const alert = evaluateDrugAllergySafety('Cotrimoxazole 960mg', 'Sulfa (Cotrimoxazole)');
    expect(alert.severity).toBe('HIGH');
  });

  it('returns NONE for NKDA or empty allergy profiles', () => {
    expect(evaluateDrugAllergySafety('Amoxicillin 500mg', 'NKDA').severity).toBe('NONE');
    expect(evaluateDrugAllergySafety('Paracetamol 500mg', '').severity).toBe('NONE');
  });

  it('classifies expiry dates accurately', () => {
    const now = Date.parse('2026-06-01T00:00:00Z');
    expect(evaluateExpiryStatus('2026-05-01', now).status).toBe('EXPIRED');
    expect(evaluateExpiryStatus('2026-07-15', now, 90).status).toBe('EXPIRING_SOON');
    expect(evaluateExpiryStatus('2027-12-01', now, 90).status).toBe('OK');
    expect(evaluateExpiryStatus('', now).status).toBe('UNKNOWN');
  });
});

import {CARE_MODULE_DEFINITIONS, DEFAULT_CARE_MODULE_FLAGS, resolveCareModuleFlags} from '../src/shared/care-modules.ts';

describe('Web Desktop Pilot Parity Modules & Routes', () => {
  it('defaults all optional EMR-style Care Modules to OFF (CDMS-first mode)', () => {
    expect(CARE_MODULE_DEFINITIONS).toHaveLength(6);
    for (const def of CARE_MODULE_DEFINITIONS) {
      expect(DEFAULT_CARE_MODULE_FLAGS[def.flagKey]).toBe(false);
    }
    expect(resolveCareModuleFlags(undefined).carePharmacyEnabled).toBe(false);
    expect(resolveCareModuleFlags(undefined).careRcmBillingEnabled).toBe(false);
    expect(resolveCareModuleFlags({carePharmacyEnabled: true}).carePharmacyEnabled).toBe(true);
    expect(resolveCareModuleFlags({carePharmacyEnabled: true}).careLabLisEnabled).toBe(false);
  });

  it('ships all five desktop pilot screens without blocking browser dialogs', () => {
    const files = [
      'src/components/PharmacyView.tsx',
      'src/components/LabLisView.tsx',
      'src/components/DoctorScheduleView.tsx',
      'src/components/MessagingHubView.tsx',
      'src/components/PilotSetupWizardView.tsx',
    ];
    for (const file of files) {
      expect(existsSync(file), `Expected ${file} to exist`).toBe(true);
      const src = readFileSync(file, 'utf8');
      expect(src).not.toMatch(/window\.(alert|confirm|open)\s*\(/);
    }
  });

  it('wires all five new routes inside App.tsx and workspace-helpers.ts', () => {
    const helpers = readFileSync('src/lib/workspace-helpers.ts', 'utf8');
    const app = readFileSync('src/App.tsx', 'utf8');
    const routes = ['pharmacy', 'lab-lis', 'schedule', 'messaging', 'pilot-setup'];
    for (const r of routes) {
      expect(helpers).toContain(`'${r}'`);
      expect(app).toContain(`route === '${r}'`);
    }
  });
});
