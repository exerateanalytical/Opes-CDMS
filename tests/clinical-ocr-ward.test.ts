import {describe, expect, it} from 'vitest';
import {PDFDocument} from 'pdf-lib';
import {
  buildClinicalDocxBytes,
  buildClinicalDocxDocumentXml,
  buildClinicalWordHtml,
} from '../src/lib/word-export.ts';
import {
  extractClinicalHealthDocument,
  mapReviewedOcrToTemplateFormData,
  mergeScannedPagesToPdf,
  normalizeExtractedClinicalDocument,
} from '../src/server/services/clinical-ocr-service.ts';
import type {DocumentTemplate} from '../src/shared/types.ts';

describe('Clinical OCR Scan-to-Ward pipeline', () => {
  it('normalizes raw OCR extraction payloads cleanly without fabricating missing fields', () => {
    const normalized = normalizeExtractedClinicalDocument(
      {
        documentTitle: 'Complete Blood Count Report',
        documentType: 'lab',
        patientName: 'Amina Bello',
        patientMrn: 'mrn-20419',
        suggestedWard: 'General Medical Ward',
        suggestedDepartmentCode: 'lab',
        diagnoses: ['Microcytic anemia', ''],
        vitals: {bp: '118/76', hr: '82'},
        labResults: [
          {testName: 'Hemoglobin', result: '9.4', unit: 'g/dL', referenceRange: '12.0-15.5', flag: 'L'},
        ],
        medications: [
          {medication: 'Ferrous Sulfate', dose: '325 mg', route: 'PO', frequency: 'BID', instructions: 'With vitamin C'},
        ],
        clinicalSummary: 'Mild microcytic anemia noted on CBC.',
        rawText: 'CBC Hemoglobin 9.4 g/dL (L)',
      },
      'Fallback',
    );

    expect(normalized.documentType).toBe('LAB');
    expect(normalized.patientMrn).toBe('MRN-20419');
    expect(normalized.suggestedDepartmentCode).toBe('LAB');
    expect(normalized.diagnoses).toEqual(['Microcytic anemia']);
    expect(normalized.labResults[0]?.flag).toBe('LOW');
    expect(normalized.vitals.bp).toBe('118/76');
    expect(normalized.vitals.spo2).toBe('');
  });

  it('maps clinician-reviewed OCR values onto target ward form template fields', () => {
    const extracted = normalizeExtractedClinicalDocument({
      documentTitle: 'Chemistry Panel',
      documentType: 'LAB',
      patientName: 'Daniel Okafor',
      patientMrn: 'MRN-9910',
      patientDob: '1984-06-12',
      patientSex: 'Male',
      diagnoses: ['Hyperkalemia'],
      vitals: {bp: '134/84', hr: '74', spo2: '98%'},
      labResults: [{testName: 'Potassium', result: '5.8', unit: 'mmol/L', referenceRange: '3.5-5.0', flag: 'HIGH'}],
      medications: [{medication: 'Calcium Gluconate', dose: '1 g', route: 'IV', frequency: 'STAT', instructions: ''}],
      clinicalSummary: 'Elevated serum potassium requiring telemetry monitoring.',
      recommendations: 'Repeat BMP in 4 hours and place on cardiac telemetry.',
      rawText: 'Potassium 5.8 H',
    });

    const mockTemplate = {
      id: 1,
      code: 'MED-WARD-01',
      title: 'Ward Admission & Progress Note',
      departmentCode: 'MED',
      documentType: 'NOTE',
      currentVersion: 1,
      status: 'PUBLISHED',
      requiresCosign: false,
      schemaJson: {
        sections: [
          {
            title: 'Admission',
            fields: [
              {key: 'ward_name', label: 'Ward', type: 'text'},
              {key: 'vitals_block', label: 'Vitals', type: 'vitals_grid'},
              {key: 'lab_panel', label: 'Lab Results', type: 'lab_grid'},
              {key: 'med_orders', label: 'Medications', type: 'medication_table'},
              {key: 'primary_diagnosis', label: 'Diagnosis', type: 'text'},
              {key: 'care_plan', label: 'Recommendations / Plan', type: 'textarea'},
            ],
          },
        ],
      },
    } as unknown as DocumentTemplate;

    const mapped = mapReviewedOcrToTemplateFormData({
      extracted,
      wardUnit: 'Cardiology Telemetry Ward',
      bedLabel: 'Bed 07',
      template: mockTemplate,
    });

    expect(mapped['ward_name']).toBe('Cardiology Telemetry Ward');
    expect(mapped['primary_diagnosis']).toBe('Hyperkalemia');
    expect(mapped['care_plan']).toContain('cardiac telemetry');
    expect(mapped['ocr_verified_by_clinician']).toBe(true);
    expect(Array.isArray(mapped['lab_panel'])).toBe(true);
    expect(Array.isArray(mapped['med_orders'])).toBe(true);
  });

  it('escapes HTML safely when generating Word (.doc) clinical export', () => {
    const extracted = normalizeExtractedClinicalDocument({
      documentTitle: 'Lab <script>alert(1)</script>',
      documentType: 'LAB',
      patientName: 'Test <Patient>',
      patientMrn: 'MRN-1',
      clinicalSummary: 'Safe & verified',
      rawText: 'Raw <b>text</b>',
    });

    const html = buildClinicalWordHtml({
      hospitalName: 'OPES General Hospital',
      wardUnit: 'General Medical Ward',
      bedLabel: 'Bed 2',
      documentUid: 'DOC-123',
      verificationCode: 'VER-456',
      extracted,
    });

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('General Medical Ward');
    expect(html).toContain('DOC-123');
  });

  it('generates genuine XML-escaped native .docx ZIP archives for Word', async () => {
    const extracted = normalizeExtractedClinicalDocument({
      documentTitle: 'Electrolytes & BMP <Critical>',
      documentType: 'LAB',
      sourceFacility: 'Central Lab',
      chiefComplaintOrReason: 'Chest pain & dizziness',
      patientName: 'Amina Bello',
      patientMrn: 'MRN-20419',
      labResults: [
        {testName: 'Potassium', result: '6.8', unit: 'mmol/L', referenceRange: '3.5-5.0', flag: 'CRITICAL'},
      ],
      clinicalSummary: 'Urgent hyperkalemia',
    });

    const xml = buildClinicalDocxDocumentXml({
      hospitalName: 'OPES General Hospital',
      wardUnit: 'Intensive Care Unit (ICU)',
      bedLabel: 'ICU-03',
      documentUid: 'DOC-999',
      verificationCode: 'MCV-888',
      extracted,
    });

    expect(xml).toContain('Electrolytes &amp; BMP &lt;Critical&gt;');
    expect(xml).toContain('Intensive Care Unit (ICU)');
    expect(xml).toContain('Potassium');
    expect(xml).toContain('CRITICAL');

    const bytes = await buildClinicalDocxBytes({
      hospitalName: 'OPES General Hospital',
      wardUnit: 'Intensive Care Unit (ICU)',
      bedLabel: 'ICU-03',
      extracted,
    });

    // Standard PKZIP header signature (0x50 0x4B 0x03 0x04)
    expect(bytes.byteLength).toBeGreaterThan(200);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);
  });

  it('enforces multi-page OCR batch limits (1–6 pages)', async () => {
    const dummyPage = {
      fileName: 'p.jpg',
      mimeType: 'image/jpeg',
      base64Data: Buffer.from('fake-jpeg-bytes').toString('base64'),
    };
    await expect(
      extractClinicalHealthDocument({pages: Array.from({length: 7}, () => dummyPage)}),
    ).rejects.toThrow(/maximum of 6 pages/i);
  });

  it('merges multiple scanned pages into a single multi-page PDF for DMS Vault archival', async () => {
    const doc1 = await PDFDocument.create();
    doc1.addPage([595, 842]);
    const pdf1Base64 = Buffer.from(await doc1.save()).toString('base64');

    const doc2 = await PDFDocument.create();
    doc2.addPage([595, 842]);
    const pdf2Base64 = Buffer.from(await doc2.save()).toString('base64');

    const merged = await mergeScannedPagesToPdf([
      {fileName: 'lab-page-1.pdf', mimeType: 'application/pdf', fileDataBase64: pdf1Base64},
      {fileName: 'lab-page-2.pdf', mimeType: 'application/pdf', fileDataBase64: pdf2Base64},
    ]);

    expect(merged.pageCount).toBe(2);
    expect(merged.mimeType).toBe('application/pdf');
    expect(merged.fileName).toMatch(/\.pdf$/i);

    const mergedBytes = Buffer.from(merged.fileDataBase64, 'base64');
    expect(mergedBytes.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    const parsed = await PDFDocument.load(mergedBytes);
    expect(parsed.getPageCount()).toBe(2);
  });
});
