import {describe, expect, it} from 'vitest';
import {
  buildFhirR4CapabilityStatement,
  buildSmartConfiguration,
} from '../src/server/clinical-cds-interop.ts';
import {buildFhirBundle} from '../src/server/interoperability.ts';
import type {DocumentInstance, DocumentTemplate, HospitalBranding} from '../src/shared/types.ts';

const labTemplate: DocumentTemplate = {
  id: 99,
  code: 'LAB-HEM-01',
  title: 'Hematology & Malaria Report',
  departmentCode: 'LAB',
  category: 'Laboratory',
  documentType: 'REPORT',
  currentVersion: '1.0',
  status: 'PUBLISHED',
  description: 'Complete lab report',
  pageSize: 'A4',
  orientation: 'PORTRAIT',
  requiresCosign: true,
  isCustom: false,
  retentionYears: 10,
  downloadCount: 0,
  schemaJson: {
    sections: [
      {
        id: 'sec_lab',
        title: 'Hematology',
        columns: 2,
        fields: [
          {key: 'hemoglobin', label: 'Hemoglobin (Hb)', type: 'number', unit: 'g/dL'},
          {key: 'malaria_rdt', label: 'Malaria RDT', type: 'text'},
        ],
      },
    ],
  },
};

const labDoc: DocumentInstance = {
  id: 7,
  uid: 'OPES-2026-000007',
  templateId: 99,
  templateCode: 'LAB-HEM-01',
  templateVersion: '1.0',
  title: 'Hematology & Malaria Report',
  departmentCode: 'LAB',
  documentType: 'REPORT',
  status: 'FINALIZED',
  patientName: 'Jean Mbarga',
  patientMrn: 'MRN-7701',
  patientDob: '1988-03-22',
  encounterNumber: 'ENC-77',
  authorName: 'Dr. Ngu',
  authorEmail: 'lab@opeshealth.demo',
  cosignedByName: 'Dr. Chef',
  cosignedAt: '2026-05-01T12:00:00.000Z',
  versionNumber: 1,
  verificationCode: 'MCV-LAB7701',
  contentHash: 'deadbeef',
  formData: {
    hemoglobin: 13.4,
    malaria_rdt: 'Positive',
  },
  printCount: 1,
  createdAt: '2026-05-01T10:00:00.000Z',
  updatedAt: '2026-05-01T12:00:00.000Z',
};

const branding: HospitalBranding = {
  hospitalName: 'Yaounde General',
  tagline: 'Excellence',
  address: 'Yaounde',
  phone: '+237 600000',
  emergencyPhone: '119',
  email: 'him@yaounde.demo',
  website: 'https://yaounde.demo',
  licenseNumber: 'CM-001',
  authorizationNumber: 'AUTH-CM',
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

describe('FHIR R4 & SMART-on-FHIR Discovery', () => {
  it('generates valid SMART-on-FHIR well-known configuration with PKCE S256', () => {
    const smart = buildSmartConfiguration('https://cdms.hospital.org');
    expect(smart.issuer).toBe('https://cdms.hospital.org');
    expect(smart.code_challenge_methods_supported).toContain('S256');
    expect(smart.capabilities).toContain('launch-ehr');
    expect(smart.scopes_supported).toContain('patient/DocumentReference.read');
  });

  it('builds FHIR R4 CapabilityStatement advertising Patient, DocumentReference, and Bundle', () => {
    const cap = buildFhirR4CapabilityStatement('https://cdms.hospital.org');
    expect(cap.resourceType).toBe('CapabilityStatement');
    expect(cap.fhirVersion).toBe('4.0.1');
    const types = cap.rest[0]?.resource.map((r) => r.type);
    expect(types).toEqual(expect.arrayContaining(['Patient', 'DocumentReference', 'Bundle']));
  });

  it('enriches Observation entries with LOINC coding inside buildFhirBundle', () => {
    const bundle = buildFhirBundle(labDoc, labTemplate, branding) as {
      entry: Array<{resource: {resourceType: string; code?: {coding?: Array<{system?: string; code?: string}>}}}>;
    };
    const obs = bundle.entry.filter((e) => e.resource.resourceType === 'Observation');
    const codes = obs.flatMap((o) => o.resource.code?.coding ?? []).map((c) => c.code);
    expect(codes).toContain('718-7');
    expect(codes).toContain('70569-9');
  });
});
