import {describe, expect, it} from 'vitest';
import {
  buildFormBlueprintPayload,
  buildStandaloneFormHtml,
  generateRawDeveloperKey,
  hashDeveloperApiKey,
} from '../src/server/developer-forms-api.ts';
import {
  API_MONETIZATION_PLAYBOOK,
  DEVELOPER_API_PLANS,
  calculateDeveloperApiEstimate,
} from '../src/shared/developer-api-plans.ts';
import type {DocumentTemplate} from '../src/shared/types.ts';

const sampleClinicalTemplate: DocumentTemplate = {
  id: 101,
  code: 'ER-TRI-001',
  title: 'Emergency Triage Assessment',
  departmentCode: 'ER',
  category: 'Emergency',
  documentType: 'ASSESSMENT',
  currentVersion: '3.0',
  status: 'PUBLISHED',
  description: 'Rapid ED triage & resuscitation intake',
  pageSize: 'A4',
  orientation: 'PORTRAIT',
  requiresCosign: true,
  isCustom: false,
  retentionYears: 10,
  downloadCount: 0,
  schemaJson: {
    sections: [
      {
        id: 'sec_allergies',
        title: 'Critical Allergies & Red Flags',
        columns: 2,
        fields: [
          {key: 'drug_allergies', label: 'Known Drug Allergies', type: 'text', required: true},
          {key: 'spo2', label: 'SpO2 Saturation', type: 'number', unit: '%'},
        ],
      },
      {
        id: 'sec_labs',
        title: 'Point-of-Care Lab Diagnostics',
        columns: 2,
        fields: [
          {key: 'hemoglobin', label: 'Hemoglobin (Hb)', type: 'number', unit: 'g/dL'},
          {key: 'prescribed_meds', label: 'Emergency Medications', type: 'medication_table'},
        ],
      },
    ],
  },
};

describe('EMR / IHIS Clinical Forms API (Blueprint, CSS, Security & Pricing)', () => {
  it('generates prefixed developer API keys and deterministic SHA-256 hashes', () => {
    const live = generateRawDeveloperKey('LIVE');
    expect(live.keyPrefix.startsWith('opes_live_')).toBe(true);
    expect(live.rawKey.startsWith(`${live.keyPrefix}_`)).toBe(true);
    expect(live.keyHash).toBe(hashDeveloperApiKey(live.rawKey));
    expect(live.keyHash).toHaveLength(64);

    const testKey = generateRawDeveloperKey('TEST');
    expect(testKey.keyPrefix.startsWith('opes_test_')).toBe(true);
  });

  it('compiles complete form blueprint with semantic color tones, CSS, JSON Schema, and LOINC coding', () => {
    const bp = buildFormBlueprintPayload({
      template: sampleClinicalTemplate,
      origin: 'https://cdms.opeshealth.org',
      primaryLang: 'fr',
      secondaryLang: 'en',
      theme: {
        hospitalName: 'Medicuria Partner Clinic',
        primaryColor: '#1E3A8A',
        accentColor: '#0F766E',
        hidePoweredBy: true,
      },
    });

    expect(bp.schemaVersion).toBe('opes.form.blueprint/v1');
    expect(bp.template.fieldCount).toBe(4);
    expect(bp.designTokens.brand.primaryColor).toBe('#1E3A8A');
    expect(bp.designTokens.brand.hidePoweredBy).toBe(true);
    expect(bp.stylesheetCss).toContain('--opes-primary:#1E3A8A');
    expect(bp.stylesheetCss).toContain('.opes-tone-critical');
    expect(bp.stylesheetCss).toContain('@media print');

    const allergyField = bp.sections[0]!.fields[0]!;
    expect(allergyField.semanticTone).toBe('critical');
    expect(allergyField.styling.accentHex).toBe('#B91C1C');

    const hbField = bp.sections[1]!.fields[0]!;
    expect(hbField.semanticTone).toBe('lab');
    expect(hbField.standardCoding?.code).toBe('718-7');

    const schema = bp.jsonSchema as {required: string[]; properties: Record<string, unknown>};
    expect(schema.required).toContain('drug_allergies');
    expect(schema.properties['prescribed_meds']).toBeDefined();
  });

  it('escapes HTML special characters in standalone HTML5 export to prevent XSS injection', () => {
    const html = buildStandaloneFormHtml({
      template: sampleClinicalTemplate,
      origin: 'https://cdms.opeshealth.org',
      theme: {hospitalName: '<script>alert(1)</script> Hospital'},
      prefillData: {drug_allergies: '"><img src=x onerror=alert(2)>'},
    });

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; Hospital');
    expect(html).not.toContain('onerror=alert(2)>');
    expect(html).toContain('&quot;&gt;&lt;img');
  });

  it('calculates optimal developer API plan, overages, and engineering ROI', () => {
    expect(DEVELOPER_API_PLANS.length).toBe(4);
    expect(API_MONETIZATION_PLAYBOOK.length).toBe(6);

    const smallEst = calculateDeveloperApiEstimate({
      facilitiesCount: 1,
      formsPerFacilityPerMonth: 80,
      needsWhiteLabel: false,
      needsMultilingual20: false,
      billingCycle: 'monthly',
    });
    expect(smallEst.recommendedPlan.code).toBe('SANDBOX');
    expect(smallEst.totalMonthlyUsd).toBe(0);

    const growthEst = calculateDeveloperApiEstimate({
      facilitiesCount: 15,
      formsPerFacilityPerMonth: 800,
      needsWhiteLabel: true,
      needsMultilingual20: true,
      billingCycle: 'annual',
    });
    expect(growthEst.recommendedPlan.code).toBe('GROWTH');
    expect(growthEst.totalMonthlyUsd).toBeGreaterThan(200);
    expect(growthEst.annualEngineeringSavingsUsd).toBeGreaterThan(100_000);
  });
});
