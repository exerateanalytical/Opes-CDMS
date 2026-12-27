/**
 * @module tests/interoperability.test
 *
 * Unit tests verifying healthcare interoperability exports (FHIR R4, HL7 v2.5.1)
 * and CSV formula-injection neutralization.
 */
import {describe, expect, it} from 'vitest';
import {
  buildFhirBundle,
  buildFlatCsv,
  buildHl7v2Message,
} from '../src/server/interoperability.ts';
import type {DocumentInstance, DocumentTemplate, HospitalBranding} from '../src/shared/types.ts';

const sampleTemplate: DocumentTemplate = {
  id: 1,
  code: 'ER-TRIAGE-01',
  title: 'Emergency Triage Note',
  departmentCode: 'ER',
  category: 'Emergency',
  documentType: 'NOTE',
  currentVersion: '1.0',
  status: 'PUBLISHED',
  description: 'Initial triage sheet',
  pageSize: 'A4',
  orientation: 'PORTRAIT',
  requiresCosign: false,
  isCustom: false,
  retentionYears: 7,
  downloadCount: 0,
  schemaJson: {
    sections: [
      {
        id: 'sec_assessment',
        title: 'Assessment',
        columns: 2,
        fields: [
          {key: 'chief_complaint', label: 'Chief Complaint', type: 'text'},
          {key: 'balance_delta', label: 'Delta', type: 'text'},
        ],
      },
    ],
  },
};

const sampleDoc: DocumentInstance = {
  id: 42,
  uid: 'OPES-2026-000042',
  templateId: 1,
  templateCode: 'ER-TRIAGE-01',
  templateVersion: '1.0',
  title: 'Emergency Triage Note',
  departmentCode: 'ER',
  documentType: 'NOTE',
  status: 'FINALIZED',
  patientName: 'Jane Doe',
  patientMrn: 'MRN-10042',
  patientDob: '1990-05-12',
  encounterNumber: 'ENC-9001',
  authorName: 'Dr. Clara M.',
  authorEmail: 'physician@opeshealth.demo',
  cosignedByName: null,
  cosignedAt: null,
  versionNumber: 1,
  verificationCode: 'MCV-TEST123456',
  contentHash: 'abc123def456',
  formData: {
    chief_complaint: '=CMD("calc")',
    balance_delta: '-12.5',
  },
  printCount: 0,
  createdAt: '2026-01-10T10:00:00.000Z',
  updatedAt: '2026-01-10T10:05:00.000Z',
};

const sampleBranding: HospitalBranding = {
  hospitalName: 'OPES Reference Hospital',
  tagline: 'Clinical Excellence',
  address: '100 Health Way',
  phone: '+237 600 000 000',
  emergencyPhone: '119',
  email: 'him@opeshealth.demo',
  website: 'https://opeshealth.demo',
  licenseNumber: 'LIC-001',
  authorizationNumber: 'AUTH-001',
  primaryColor: '#0F2942',
  accentColor: '#0F6B66',
  logoDataUrl: '',
  watermarkDataUrl: '',
  watermarkEnabled: false,
  watermarkOpacity: 8,
  signatureDataUrl: '',
  signatureName: '',
  signatureTitle: '',
  stampDataUrl: '',
  headerLayout: 'CLASSIC',
  defaultPaperSize: 'A4',
  footerDisclaimer: '',
};

describe('Interoperability Exports & CSV Safety', () => {
  it('neutralizes spreadsheet formula triggers while preserving plain negative numbers', () => {
    const csv = buildFlatCsv(sampleDoc, sampleTemplate);
    expect(csv).toContain(`"'=CMD(""calc"")"`);
    expect(csv).toContain('-12.5');
    expect(csv).not.toContain(`"'-12.5"`);
  });

  it('produces valid HL7 FHIR R4 Document Bundle with Composition and Patient', () => {
    const bundle = buildFhirBundle(sampleDoc, sampleTemplate, sampleBranding) as {
      resourceType: string;
      entry: Array<{resource: {resourceType: string}}>;
    };
    expect(bundle.resourceType).toBe('Bundle');
    const types = bundle.entry.map((e) => e.resource.resourceType);
    expect(types).toContain('Composition');
    expect(types).toContain('Patient');
  });

  it('produces HL7 v2.5.1 MDM^T02 message with MSH and PID segments', () => {
    const hl7 = buildHl7v2Message(sampleDoc, sampleTemplate, sampleBranding);
    expect(hl7).toContain('MSH|^~\\&|');
    expect(hl7).toContain('PID|1||MRN-10042');
  });
});
