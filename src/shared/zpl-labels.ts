export type ThermalLabelType = 'WRISTBAND' | 'SPECIMEN' | 'PHARMACY';

export interface ThermalLabelRequest {
  labelType: ThermalLabelType;
  hospitalName: string;
  patientName: string;
  patientMrn: string;
  patientDob?: string;
  patientSex?: string;
  wardRoom?: string;
  specimenType?: string;
  collectionTime?: string;
  orderNumber?: string;
  medicationName?: string;
  dosageInstructions?: string;
  prescriberName?: string;
  verificationCode?: string;
}

export interface GeneratedThermalLabel {
  labelType: ThermalLabelType;
  zpl: string;
  escPosBase64: string;
  escPosTextPreview: string;
  barcodeValue: string;
  dimensionsLabel: string;
}

function sanitizeZplText(raw: string): string {
  return raw.replace(/[\^~]/g, ' ').replace(/\s+/g, ' ').trim();
}

function encodeEscPosToBase64(lines: string[]): {text: string; base64: string} {
  // Build standard ESC/POS initialization + bold title + barcode text + partial cut
  const chunks: number[] = [
    0x1b, 0x40, // ESC @ initialize
    0x1b, 0x61, 0x00, // Left align
  ];
  const textBody = `${lines.join('\n')}\n\n`;
  for (let i = 0; i < textBody.length; i++) {
    const code = textBody.charCodeAt(i);
    chunks.push(code <= 0x7f ? code : 0x3f);
  }
  chunks.push(0x1d, 0x56, 0x42, 0x00); // GS V B 0 partial cut
  const bytes = new Uint8Array(chunks);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]!);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(bin)
      : Buffer.from(chunks).toString('base64');
  return {text: textBody.trim(), base64};
}

export function generateThermalLabel(input: ThermalLabelRequest): GeneratedThermalLabel {
  const hospital = sanitizeZplText(input.hospitalName || 'OPES CDMS Hospital').slice(0, 40);
  const name = sanitizeZplText(input.patientName || 'Unknown Patient').slice(0, 38);
  const mrn = sanitizeZplText(input.patientMrn || 'UNASSIGNED').slice(0, 24);
  const dob = sanitizeZplText(input.patientDob || 'N/A').slice(0, 16);
  const sex = sanitizeZplText(input.patientSex || '').slice(0, 10);
  const barcodeValue = sanitizeZplText(input.orderNumber || input.verificationCode || mrn).slice(0, 28);

  let zpl = '';
  let lines: string[] = [];
  let dimensionsLabel = '';

  if (input.labelType === 'WRISTBAND') {
    dimensionsLabel = 'Adult Thermal Wristband (25 × 279 mm)';
    const ward = sanitizeZplText(input.wardRoom || 'Inpatient Ward').slice(0, 28);
    zpl = [
      '^XA',
      '^PW400',
      '^LL1200',
      '^LH10,10',
      `^FO25,30^A0R,28,28^FD${hospital}^FS`,
      `^FO60,30^A0R,42,40^FD${name}^FS`,
      `^FO105,30^A0R,26,26^FDMRN: ${mrn}  DOB: ${dob} ${sex ? `(${sex})` : ''}^FS`,
      `^FO138,30^A0R,24,24^FDWard: ${ward}^FS`,
      `^FO175,30^BY2,3,65^BCR,65,Y,N,N^FD${barcodeValue}^FS`,
      `^FO260,30^BQR,2,4^FDQA,${barcodeValue}|${mrn}^FS`,
      '^XZ',
    ].join('\n');
    lines = [
      hospital,
      `PATIENT: ${name}`,
      `MRN: ${mrn}  |  DOB: ${dob} ${sex}`,
      `WARD: ${ward}`,
      `BARCODE: ${barcodeValue}`,
    ];
  } else if (input.labelType === 'SPECIMEN') {
    dimensionsLabel = 'Specimen Cryo Tube Label (50 × 25 mm)';
    const specimen = sanitizeZplText(input.specimenType || 'EDTA Whole Blood').slice(0, 28);
    const collected = sanitizeZplText(input.collectionTime || new Date().toISOString().slice(0, 16).replace('T', ' '));
    zpl = [
      '^XA',
      '^PW406',
      '^LL203',
      `^FO16,14^A0N,22,22^FD${hospital}^FS`,
      `^FO16,40^A0N,26,24^FD${name}^FS`,
      `^FO16,70^A0N,20,20^FDMRN: ${mrn}  DOB: ${dob}^FS`,
      `^FO16,95^A0N,20,20^FDSpecimen: ${specimen}^FS`,
      `^FO16,120^A0N,18,18^FDCollected: ${collected}^FS`,
      `^FO16,145^BY2,2,42^BCN,42,Y,N,N^FD${barcodeValue}^FS`,
      '^XZ',
    ].join('\n');
    lines = [
      hospital,
      `${name} (${mrn})`,
      `Specimen: ${specimen}`,
      `Collected: ${collected}`,
      `ACCESSION: ${barcodeValue}`,
    ];
  } else {
    dimensionsLabel = 'Pharmacy Bottle Label (76 × 51 mm)';
    const med = sanitizeZplText(input.medicationName || 'Prescribed Medication').slice(0, 38);
    const sig = sanitizeZplText(input.dosageInstructions || 'Take as directed by clinician').slice(0, 56);
    const rx = sanitizeZplText(input.prescriberName || 'Hospital Pharmacy').slice(0, 32);
    zpl = [
      '^XA',
      '^PW609',
      '^LL406',
      `^FO24,20^A0N,24,24^FD${hospital} — PHARMACY^FS`,
      `^FO24,52^A0N,28,28^FD${name}  |  MRN: ${mrn}^FS`,
      `^FO24,96^A0N,34,32^FD${med}^FS`,
      `^FO24,145^A0N,24,24^FDSIG: ${sig}^FS`,
      `^FO24,205^A0N,20,20^FDPrescriber: ${rx}^FS`,
      `^FO24,250^BY2,3,60^BCN,60,Y,N,N^FD${barcodeValue}^FS`,
      `^FO460,240^BQN,2,4^FDQA,${barcodeValue}|${mrn}^FS`,
      '^XZ',
    ].join('\n');
    lines = [
      `${hospital} - PHARMACY`,
      `Patient: ${name} (MRN: ${mrn})`,
      `Rx: ${med}`,
      `Sig: ${sig}`,
      `Prescriber: ${rx}`,
      `Rx Barcode: ${barcodeValue}`,
    ];
  }

  const escPos = encodeEscPosToBase64(lines);
  return {
    labelType: input.labelType,
    zpl,
    escPosBase64: escPos.base64,
    escPosTextPreview: escPos.text,
    barcodeValue,
    dimensionsLabel,
  };
}
