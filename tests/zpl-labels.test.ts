import {describe, expect, it} from 'vitest';
import {generateThermalLabel} from '../src/shared/zpl-labels.ts';

describe('Zebra ZPL-II & ESC/POS Thermal Label Engine', () => {
  it('generates valid ZPL wristband with QR and Code128 while stripping ZPL control injection', () => {
    const out = generateThermalLabel({
      labelType: 'WRISTBAND',
      hospitalName: 'OPES^Hospital~Center',
      patientName: 'Amina^Bello',
      patientMrn: 'MRN-2026-99',
      patientDob: '1994-08-15',
      patientSex: 'F',
      wardRoom: 'Maternity B-12',
      verificationCode: 'MCV-WRIST99',
    });

    expect(out.zpl.startsWith('^XA')).toBe(true);
    expect(out.zpl.endsWith('^XZ')).toBe(true);
    expect(out.zpl).toContain('^BCR');
    expect(out.zpl).toContain('^BQR');
    // Injection chars ^ and ~ inside hospital/patient names must be sanitized before ^FD
    expect(out.zpl).toContain('^FDOPES Hospital Center^FS');
    expect(out.zpl).toContain('^FDAmina Bello^FS');
    expect(out.escPosTextPreview).toContain('MRN-2026-99');
    expect(Buffer.from(out.escPosBase64, 'base64').length).toBeGreaterThan(20);
  });

  it('generates SPECIMEN cryo label and PHARMACY bottle label formats', () => {
    const spec = generateThermalLabel({
      labelType: 'SPECIMEN',
      hospitalName: 'OPES Lab',
      patientName: 'Paul Biya Test',
      patientMrn: 'MRN-3301',
      specimenType: 'EDTA Plasma',
      orderNumber: 'ACC-8812',
    });
    expect(spec.dimensionsLabel).toContain('Specimen');
    expect(spec.zpl).toContain('^FDSpecimen: EDTA Plasma^FS');
    expect(spec.barcodeValue).toBe('ACC-8812');

    const rx = generateThermalLabel({
      labelType: 'PHARMACY',
      hospitalName: 'OPES Pharmacy',
      patientName: 'Paul Biya Test',
      patientMrn: 'MRN-3301',
      medicationName: 'Artemether-Lumefantrine 20/120mg',
      dosageInstructions: '4 tablets BID for 3 days with food',
      prescriberName: 'Dr. Moyo',
    });
    expect(rx.dimensionsLabel).toContain('Pharmacy');
    expect(rx.zpl).toContain('PHARMACY');
    expect(rx.escPosTextPreview).toContain('Artemether-Lumefantrine');
  });
});
