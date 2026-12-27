import {describe, expect, it} from 'vitest';
import {
  DEFAULT_STUDY_VISIT_SCHEDULE,
  DIA_TMF_ZONES,
  PART_11_SIGNATURE_MEANINGS,
  RESEARCH_SUITE_PLANS,
} from '../src/shared/research-suite.ts';
import {
  RESEARCH_DEPARTMENTS,
  RESEARCH_SUITE_TEMPLATES,
} from '../src/server/research-suite-templates.ts';
import {auditResearchCatalogIntegrity} from '../src/server/research-suite-service.ts';
import {FAQ_CATEGORY_META, PUBLIC_FAQS} from '../src/shared/public-seo-data.ts';
import {
  ALL_DEMO_ROLES,
  canDeleteDraft,
  canFinalizeDocument,
  getDefaultResearchTabForRole,
  getDefaultRouteForRole,
  isReadOnlyInspectorRole,
  isResearchRole,
} from '../src/shared/permissions.ts';
import {DEMO_ACCOUNT_SPECS} from '../src/server/staff-repository.ts';

describe('OPES Research & Trials Suite (EDC + DIA eTMF v3.3.1)', () => {
  it('defines all 11 canonical DIA TMF Reference Model v3.3.1 zones (01 through 11) with 48 artifacts', () => {
    expect(DIA_TMF_ZONES).toHaveLength(11);
    const zoneCodes = DIA_TMF_ZONES.map((z) => z.code);
    expect(zoneCodes).toEqual(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11']);

    let totalArtifacts = 0;
    for (const zone of DIA_TMF_ZONES) {
      expect(zone.name.length).toBeGreaterThan(4);
      expect(zone.coreArtifacts.length).toBeGreaterThan(0);
      totalArtifacts += zone.coreArtifacts.length;
      for (const art of zone.coreArtifacts) {
        expect(art.artifactCode.startsWith(`${zone.code}.`)).toBe(true);
        expect(['TRIAL', 'COUNTRY', 'SITE']).toContain(art.level);
      }
    }
    expect(totalArtifacts).toBe(48);
  });

  it('ships 88 gap-free trial templates (40 EDC eCRFs + 48 DIA eTMF templates) with unique codes and valid schemas', () => {
    expect(RESEARCH_DEPARTMENTS.map((d) => d.code)).toEqual(['EDC', 'ETMF']);
    expect(RESEARCH_SUITE_TEMPLATES).toHaveLength(88);

    const edcTemplates = RESEARCH_SUITE_TEMPLATES.filter((t) => t.departmentCode === 'EDC');
    const etmfTemplates = RESEARCH_SUITE_TEMPLATES.filter((t) => t.departmentCode === 'ETMF');
    expect(edcTemplates).toHaveLength(40);
    expect(etmfTemplates).toHaveLength(48);

    const uniqueCodes = new Set(RESEARCH_SUITE_TEMPLATES.map((t) => t.code));
    expect(uniqueCodes.size).toBe(88);

    // Newly gap-closed critical EDC & eTMF templates exist
    for (const requiredCode of [
      'EDC-CRF-037',
      'EDC-CRF-038',
      'EDC-CRF-039',
      'EDC-CRF-040',
      'ETMF-Z01-005',
      'ETMF-Z02-006',
      'ETMF-Z03-004',
      'ETMF-Z04-004',
      'ETMF-Z05-010',
      'ETMF-Z05-011',
      'ETMF-Z06-004',
      'ETMF-Z07-003',
      'ETMF-Z08-003',
      'ETMF-Z09-002',
      'ETMF-Z10-003',
      'ETMF-Z11-003',
    ]) {
      expect(uniqueCodes.has(requiredCode)).toBe(true);
    }

    // Every DIA zone 01..11 has at least one dedicated eTMF template
    for (const zone of DIA_TMF_ZONES) {
      const prefix = `ETMF-Z${zone.code}-`;
      const matches = etmfTemplates.filter((t) => t.code.startsWith(prefix));
      expect(matches.length).toBeGreaterThan(0);
    }

    // Every template has structured sections and typed fields
    for (const tpl of RESEARCH_SUITE_TEMPLATES) {
      expect(tpl.schemaJson.sections.length).toBeGreaterThanOrEqual(2);
      const totalFields = tpl.schemaJson.sections.reduce((acc, s) => acc + s.fields.length, 0);
      expect(totalFields).toBeGreaterThanOrEqual(4);
    }
  });

  it('passes automated catalog gap audit with zero missing forms, zero duplicate keys, and all critical regulatory fields present', () => {
    const audit = auditResearchCatalogIntegrity();
    expect(audit.totalTemplates).toBe(88);
    expect(audit.edcTemplatesCount).toBe(40);
    expect(audit.etmfTemplatesCount).toBe(48);
    expect(audit.gapsCount).toBe(0);
    expect(audit.status).toBe('PASS_ZERO_GAPS');

    const fieldsByCode = (code: string) => {
      const tpl = RESEARCH_SUITE_TEMPLATES.find((t) => t.code === code);
      expect(tpl).toBeDefined();
      return new Set(tpl!.schemaJson.sections.flatMap((s) => s.fields.map((f) => f.key)));
    };

    // Verify gap-closed fields across Hy's Law labs, SAE 24h, IRB/License expiry, and Part 11 sign-off
    const labFields = fieldsByCode('EDC-CRF-010');
    expect(labFields.has('alt_uln')).toBe(true);
    expect(labFields.has('tbili_uln')).toBe(true);
    expect(labFields.has('egfr_ml_min')).toBe(true);
    expect(labFields.has('subject_initials')).toBe(true);
    expect(labFields.has('audit_change_reason')).toBe(true);

    const saeFields = fieldsByCode('EDC-CRF-017');
    expect(saeFields.has('sae_onset_date')).toBe(true);
    expect(saeFields.has('sae_sponsor_notified_dt')).toBe(true);
    expect(saeFields.has('sae_irb_notified_date')).toBe(true);

    const irbFields = fieldsByCode('ETMF-Z04-001');
    expect(irbFields.has('irb_expiry_date')).toBe(true);

    const cvFields = fieldsByCode('ETMF-Z05-004');
    expect(cvFields.has('license_expiry_date')).toBe(true);
    expect(cvFields.has('gcp_expiry_date')).toBe(true);
  });

  it('maps every default study visit schedule eCRF code to an existing EDC template', () => {
    const templateCodeSet = new Set(RESEARCH_SUITE_TEMPLATES.map((t) => t.code));
    expect(DEFAULT_STUDY_VISIT_SCHEDULE.length).toBeGreaterThanOrEqual(5);
    for (const visit of DEFAULT_STUDY_VISIT_SCHEDULE) {
      expect(visit.crfTemplateCodes.length).toBeGreaterThan(0);
      for (const crfCode of visit.crfTemplateCodes) {
        expect(templateCodeSet.has(crfCode)).toBe(true);
      }
    }
  });

  it('provides all 9 demo accounts (4 Hospital CDMS + 5 Research/API) with tailored dashboards and Read-Only Inspector guards', () => {
    expect(ALL_DEMO_ROLES).toHaveLength(9);
    expect(DEMO_ACCOUNT_SPECS).toHaveLength(9);
    expect(DEMO_ACCOUNT_SPECS.filter((s) => s.category === 'HOSPITAL_CDMS')).toHaveLength(4);
    expect(DEMO_ACCOUNT_SPECS.filter((s) => s.category === 'RESEARCH_AND_API')).toHaveLength(5);

    expect(getDefaultRouteForRole('PRINCIPAL_INVESTIGATOR')).toBe('research-suite');
    expect(getDefaultRouteForRole('CRA_MONITOR')).toBe('research-suite');
    expect(getDefaultRouteForRole('DATA_MANAGER')).toBe('research-suite');
    expect(getDefaultRouteForRole('REGULATORY_INSPECTOR')).toBe('research-suite');
    expect(getDefaultRouteForRole('API_DEVELOPER')).toBe('api');
    expect(getDefaultRouteForRole('PHYSICIAN')).toBe('dashboard');

    expect(getDefaultResearchTabForRole('PRINCIPAL_INVESTIGATOR')).toBe('overview');
    expect(getDefaultResearchTabForRole('CRA_MONITOR')).toBe('gaps');
    expect(getDefaultResearchTabForRole('DATA_MANAGER')).toBe('queries');
    expect(getDefaultResearchTabForRole('REGULATORY_INSPECTOR')).toBe('etmf');

    expect(isResearchRole('CRA_MONITOR')).toBe(true);
    expect(isReadOnlyInspectorRole('REGULATORY_INSPECTOR')).toBe(true);
    expect(canFinalizeDocument('REGULATORY_INSPECTOR')).toBe(false);
    expect(canDeleteDraft('REGULATORY_INSPECTOR', true)).toBe(false);
  });

  it('provides 21 CFR Part 11 signature meanings, 3× cheaper pricing plans, and ResearchTrials FAQ coverage', () => {
    expect(PART_11_SIGNATURE_MEANINGS.length).toBeGreaterThanOrEqual(4);
    expect(RESEARCH_SUITE_PLANS).toHaveLength(3);

    for (const plan of RESEARCH_SUITE_PLANS) {
      expect(plan.monthlyUsd).toBeGreaterThan(0);
      expect(plan.monthlyXaf).toBeGreaterThan(0);
      expect(plan.competitorMonthlyUsd).toBeGreaterThanOrEqual(plan.monthlyUsd * 3);
      expect(plan.highlights.length).toBeGreaterThanOrEqual(4);
    }

    expect(FAQ_CATEGORY_META.some((c) => c.id === 'ResearchTrials')).toBe(true);
    const researchFaqs = PUBLIC_FAQS.filter((f) => f.category === 'ResearchTrials');
    expect(researchFaqs.length).toBeGreaterThanOrEqual(8);
  });
});

