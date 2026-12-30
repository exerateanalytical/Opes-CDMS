import type {DocumentTypeCode, TemplateSchema} from '../shared/types.ts';
import {ADMIN_DEPARTMENTS, generateAdminCatalog} from './catalog-admin.ts';
import {RICH_OPS_TEMPLATES} from './catalog-ops-rich.ts';
import {OFFICIAL_REGISTER_TEMPLATES} from './catalog-registers.ts';
import {AUDIT_MISSING_FORMS} from './catalog-missing-forms.ts';
import {enrichAllCatalogTemplates} from './catalog-enricher.ts';
import {EXTENDED_DEPARTMENTS, generateExtendedCatalog} from './catalog-factory.ts';
import {CATALOG_PART_1} from './catalog-part-1.ts';
import {CATALOG_PART_2} from './catalog-part-2.ts';
import {FACILITY_PACK_TEMPLATES} from './facility-pack-templates.ts';
import {BILLING_PACK_TEMPLATES} from './billing-pack-templates.ts';
import {INFECTIOUS_PACK_TEMPLATES} from './infectious-pack-templates.ts';
import {RESEARCH_DEPARTMENTS, RESEARCH_SUITE_TEMPLATES} from './research-suite-templates.ts';
import {WARD_AND_MASTER_TEMPLATES, applyWardShiftUpgrades} from './ward-master-templates.ts';
import {HOSPITAL_GAPS_PACK_TEMPLATES} from './hospital-gaps-pack.ts';
import {HOSPITAL_SPECIALTIES_COMPLETE_PACK} from './hospital-specialties-complete-pack.ts';

export interface SeedDepartment {
  code: string;
  name: string;
  description: string;
  floorWing: string;
  sortOrder: number;
}

export interface SeedTemplate {
  code: string;
  title: string;
  departmentCode: string;
  documentType: DocumentTypeCode;
  category: string;
  currentVersion: string;
  pageSize: 'A4' | 'A5' | 'A6' | 'Letter' | 'THERMAL_80' | 'THERMAL_58' | 'LONG_3X' | 'LONG_4X';
  orientation: 'PORTRAIT' | 'LANDSCAPE';
  description: string;
  retentionYears: number;
  requiresCosign: boolean;
  schemaJson: TemplateSchema;
}

const baseTemplates: SeedTemplate[] = [...CATALOG_PART_1, ...CATALOG_PART_2];
const existingCodes = new Set([
  ...OFFICIAL_REGISTER_TEMPLATES.map((t) => t.code),
  ...baseTemplates.map((t) => t.code),
  ...RICH_OPS_TEMPLATES.map((t) => t.code),
  ...AUDIT_MISSING_FORMS.map((t) => t.code),
  ...FACILITY_PACK_TEMPLATES.map((t) => t.code),
  ...BILLING_PACK_TEMPLATES.map((t) => t.code),
  ...INFECTIOUS_PACK_TEMPLATES.map((t) => t.code),
  ...RESEARCH_SUITE_TEMPLATES.map((t) => t.code),
  ...WARD_AND_MASTER_TEMPLATES.map((t) => t.code),
  ...HOSPITAL_GAPS_PACK_TEMPLATES.map((t) => t.code),
  ...HOSPITAL_SPECIALTIES_COMPLETE_PACK.map((t) => t.code),
]);
const clinicalTemplates: SeedTemplate[] = [
  ...baseTemplates,
  ...generateExtendedCatalog(existingCodes),
];
const adminTemplates = generateAdminCatalog(existingCodes);

export const SEED_DEPARTMENTS: SeedDepartment[] = [
  ...EXTENDED_DEPARTMENTS,
  ...ADMIN_DEPARTMENTS,
  ...RESEARCH_DEPARTMENTS,
];
function patchAuditMissingFields(templates: SeedTemplate[]): SeedTemplate[] {
  return templates.map((tpl) => {
    const sections = tpl.schemaJson.sections.map((s) => ({
      ...s,
      fields: [...s.fields],
    }));
    const hasKey = (key: string) => sections.some((s) => s.fields.some((f) => f.key === key));
    const addFieldToSection = (
      sectionId: string,
      field: SeedTemplate['schemaJson']['sections'][number]['fields'][number],
    ) => {
      if (hasKey(field.key)) return;
      const target = sections.find((s) => s.id === sectionId) ?? sections[0];
      if (target) target.fields.push(field);
    };

    switch (tpl.code) {
      case 'NOTES-REG-CONS-01':
        addFieldToSection('consultation_book_cover', {
          key: 'opening_date',
          label: 'Register Opening Date',
          type: 'date',
          required: true,
          span: 2,
        });
        addFieldToSection('consultation_book_cover', {
          key: 'closing_date',
          label: 'Register Closing / Period End Date',
          type: 'date',
          span: 2,
        });
        break;
      case 'PEDS-IMM-002':
        addFieldToSection('imm-guardian', {
          key: 'valid_until',
          label: 'Valid Until / Next Booster Due Date',
          type: 'date',
          span: 3,
        });
        break;
      case 'ADMIN-DNR-002':
        addFieldToSection('dnr-status', {
          key: 'valid_from_review',
          label: 'Effective From / Review Due Date',
          type: 'date',
          required: true,
          span: 2,
        });
        break;
      case 'ADMIN-ROI-001':
        addFieldToSection('consent-legal-add', {
          key: 'risks_redisclosure',
          label: 'Re-Disclosure Risk Notice',
          type: 'textarea',
          rows: 2,
          span: 4,
          placeholder:
            'Information disclosed to a third party may no longer be protected by health privacy regulations and could be subject to re-disclosure.',
        });
        addFieldToSection('consent-legal-add', {
          key: 'alternatives_revoke',
          label: 'Right to Revoke & Alternative Access',
          type: 'textarea',
          rows: 2,
          span: 4,
          placeholder:
            'I understand I may revoke this authorization in writing at any time, and treatment is not conditioned on signing this release.',
        });
        break;
      case 'PRO-PO-101':
        addFieldToSection('po-vendor', {
          key: 'clinical_indication',
          label: 'Clinical / Operational Justification',
          type: 'textarea',
          required: true,
          rows: 2,
          span: 4,
        });
        break;
      case 'PHARM-ORD-101':
        addFieldToSection('drug-vendor', {
          key: 'clinical_indication',
          label: 'Clinical / Operational Justification',
          type: 'textarea',
          required: true,
          rows: 2,
          span: 4,
        });
        break;
      default:
        return tpl;
    }

    return {
      ...tpl,
      schemaJson: {
        ...tpl.schemaJson,
        sections,
      },
    };
  });
}

export const SEED_TEMPLATES: SeedTemplate[] = applyWardShiftUpgrades(
  patchAuditMissingFields(
    enrichAllCatalogTemplates([
      ...OFFICIAL_REGISTER_TEMPLATES,
      ...RICH_OPS_TEMPLATES,
      ...AUDIT_MISSING_FORMS,
      ...FACILITY_PACK_TEMPLATES,
      ...BILLING_PACK_TEMPLATES,
      ...INFECTIOUS_PACK_TEMPLATES,
      ...RESEARCH_SUITE_TEMPLATES,
      ...WARD_AND_MASTER_TEMPLATES,
      ...HOSPITAL_GAPS_PACK_TEMPLATES,
      ...HOSPITAL_SPECIALTIES_COMPLETE_PACK,
      ...clinicalTemplates,
      ...adminTemplates,
    ]),
  ),
);

