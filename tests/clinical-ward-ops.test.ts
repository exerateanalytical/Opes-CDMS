import {describe, expect, it} from 'vitest';
import {
  computeNews2Score,
  parseBloodPressure,
  parseLeadingNumber,
} from '../src/shared/clinical-ops-types.ts';
import {computeOcrContentFingerprint} from '../src/server/services/clinical-ocr-service.ts';
import {
  getMessagingProviderSummary,
  normalizePhoneNumber,
} from '../src/server/services/sms-messaging-service.ts';
import {buildMobileDocxBase64, buildMobileDocxBytes} from '../expo-app/src/lib/docxExport.ts';

describe('Clinical Ward Operations, NEWS2, OCR Dedupe, SMS & Mobile DOCX', () => {
  it('computes Royal College NEWS2 Early Warning Scores accurately across all risk bands', () => {
    const low = computeNews2Score({
      respirationRate: 16,
      spo2Pct: 98,
      systolicBp: 120,
      heartRate: 76,
      temperatureC: 36.8,
      onSupplementalOxygen: false,
    });
    expect(low?.score).toBe(0);
    expect(low?.riskBand).toBe('LOW');

    const singleRed = computeNews2Score({
      respirationRate: 16,
      spo2Pct: 90, // score 3 alone
      systolicBp: 122,
      heartRate: 78,
      temperatureC: 37.0,
    });
    expect(singleRed?.score).toBe(3);
    expect(singleRed?.hasSingleParameterRedScore).toBe(true);
    expect(singleRed?.riskBand).toBe('LOW_MEDIUM');

    const medium = computeNews2Score({
      respirationRate: 22, // 2
      spo2Pct: 94, // 1
      systolicBp: 105, // 1
      heartRate: 100, // 1
      temperatureC: 37.2, // 0
    });
    expect(medium?.score).toBe(5);
    expect(medium?.riskBand).toBe('MEDIUM');

    const highWithFahrenheit = computeNews2Score({
      respirationRate: 28, // 3
      spo2Pct: 88, // 3
      systolicBp: 85, // 3
      heartRate: 136, // 3
      temperatureC: 103.1, // ~39.5 C -> 2
      onSupplementalOxygen: true, // 2
    });
    expect(highWithFahrenheit?.score).toBe(16);
    expect(highWithFahrenheit?.riskBand).toBe('HIGH');
  });

  it('parses flexible clinical vital strings and blood pressures', () => {
    expect(parseLeadingNumber('98% on RA')).toBe(98);
    expect(parseLeadingNumber('38.4 °C')).toBe(38.4);
    expect(parseBloodPressure('132/84 mmHg')).toEqual({systolic: 132, diastolic: 84});
  });

  it('computes deterministic SHA-256 OCR content fingerprints for duplicate scan detection', () => {
    const base = {
      documentTitle: 'CBC Panel',
      documentType: 'LAB' as const,
      sourceFacility: 'Central Lab',
      documentDate: '2026-12-28',
      patientName: 'Jane Doe',
      patientMrn: 'MRN-10042',
      patientDob: '1988-04-12',
      patientSex: 'Female',
      suggestedWard: 'General Medical Ward',
      suggestedDepartmentCode: 'LAB',
      bedLabel: 'Bed 2',
      chiefComplaintOrReason: '',
      diagnoses: ['Anemia'],
      vitals: {bp: '118/74', hr: '82', rr: '16', temp: '36.9', spo2: '98%', weight: '', height: ''},
      labResults: [
        {testName: 'Hemoglobin', result: '6.2', unit: 'g/dL', referenceRange: '12-16', flag: 'CRITICAL' as const},
      ],
      medications: [],
      clinicalSummary: 'Severe anemia noted.',
      recommendations: 'Transfuse PRBCs.',
      rawText: 'CBC Hemoglobin 6.2 g/dL',
      confidenceNotes: '',
    };

    const fp1 = computeOcrContentFingerprint(base);
    const fp2 = computeOcrContentFingerprint({
      ...base,
      patientMrn: '  mrn-10042 ',
      patientName: '  jane doe ',
    });
    const fpChanged = computeOcrContentFingerprint({
      ...base,
      labResults: [
        {testName: 'Hemoglobin', result: '9.4', unit: 'g/dL', referenceRange: '12-16', flag: 'LOW' as const},
      ],
    });

    expect(fp1).toMatch(/^[a-f0-9]{32}$/);
    expect(fp1).toBe(fp2);
    expect(fp1).not.toBe(fpChanged);
  });

  it('normalizes international phone numbers and exposes safe SMS gateway diagnostics', () => {
    expect(normalizePhoneNumber('+237 677-12-34-56')).toBe('+237677123456');
    expect(normalizePhoneNumber('0044 7700 900123')).toBe('+447700900123');
    expect(normalizePhoneNumber('123')).toBeNull();

    const summary = getMessagingProviderSummary();
    expect(summary).toHaveProperty('smsProvider');
    expect(summary).toHaveProperty('smsConfigured');
    expect(summary).toHaveProperty('whatsappConfigured');
    expect(summary).toHaveProperty('expoPushEnabled');
  });

  it('generates valid OpenXML .docx PKZIP archives on Expo mobile without native dependencies', () => {
    const bytes = buildMobileDocxBytes({
      documentTitle: 'Electrolyte & CBC Report <Urgent>',
      patientName: 'Amina & Co.',
      patientMrn: 'MRN-901',
      wardUnit: 'ICU',
      bedLabel: 'Bed 1',
      labResults: [
        {testName: 'Potassium', result: '6.8', unit: 'mmol/L', referenceRange: '3.5-5.1', flag: 'CRITICAL'},
      ],
      medications: [{medication: 'Calcium Gluconate', dose: '1g', route: 'IV', frequency: 'STAT'}],
      clinicalSummary: 'Hyperkalemia protocol initiated.',
    });

    // PKZIP Local File Header magic: 0x50 0x4b 0x03 0x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('[Content_Types].xml');
    expect(decoded).toContain('_rels/.rels');
    expect(decoded).toContain('word/document.xml');
    expect(decoded).toContain('Electrolyte &amp; CBC Report &lt;Urgent&gt;');
    expect(decoded).toContain('Potassium: 6.8 mmol/L');

    const b64 = buildMobileDocxBase64({documentTitle: 'Quick Test'});
    expect(b64.startsWith('UEsDB')).toBe(true); // Base64 for PK\x03\x04
  });
});
