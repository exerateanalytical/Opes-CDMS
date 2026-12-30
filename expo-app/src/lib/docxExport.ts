/**
 * Pure TypeScript OpenXML (.docx) generator for Expo Mobile & Node.
 * Builds a standards-compliant Store-mode PKZIP archive containing:
 *   - [Content_Types].xml
 *   - _rels/.rels
 *   - word/document.xml
 * Opens cleanly in Microsoft Word, LibreOffice, Apple Pages, and Google Docs.
 */

export interface MobileDocxInput {
  documentTitle: string;
  patientName?: string;
  patientMrn?: string;
  wardUnit?: string;
  bedLabel?: string;
  documentDate?: string;
  sourceFacility?: string;
  diagnoses?: string[];
  vitals?: {
    bp?: string;
    hr?: string;
    rr?: string;
    temp?: string;
    spo2?: string;
  };
  labResults?: Array<{
    testName: string;
    result: string;
    unit?: string;
    referenceRange?: string;
    flag?: string;
  }>;
  medications?: Array<{
    medication: string;
    dose?: string;
    route?: string;
    frequency?: string;
  }>;
  clinicalSummary?: string;
  recommendations?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) out.push(code);
    else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(out);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeU16(buf: Uint8Array, offset: number, val: number) {
  buf[offset] = val & 0xff;
  buf[offset + 1] = (val >>> 8) & 0xff;
}

function writeU32(buf: Uint8Array, offset: number, val: number) {
  buf[offset] = val & 0xff;
  buf[offset + 1] = (val >>> 8) & 0xff;
  buf[offset + 2] = (val >>> 16) & 0xff;
  buf[offset + 3] = (val >>> 24) & 0xff;
}

function createStoreZip(entries: Array<{name: string; data: Uint8Array}>): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = utf8ToBytes(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length + data.length);
    writeU32(local, 0, 0x04034b50); // local file header signature
    writeU16(local, 4, 20); // version needed
    writeU16(local, 6, 0x0800); // UTF-8 flag
    writeU16(local, 8, 0); // compression method: store
    writeU16(local, 10, 0); // mod time
    writeU16(local, 12, 0x5421); // mod date
    writeU32(local, 14, crc);
    writeU32(local, 18, data.length);
    writeU32(local, 22, data.length);
    writeU16(local, 26, nameBytes.length);
    writeU16(local, 28, 0);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    writeU32(central, 0, 0x02014b50); // central dir signature
    writeU16(central, 4, 20);
    writeU16(central, 6, 20);
    writeU16(central, 8, 0x0800);
    writeU16(central, 10, 0);
    writeU16(central, 12, 0);
    writeU16(central, 14, 0x5421);
    writeU32(central, 16, crc);
    writeU32(central, 20, data.length);
    writeU32(central, 24, data.length);
    writeU16(central, 28, nameBytes.length);
    writeU16(central, 30, 0);
    writeU16(central, 32, 0);
    writeU16(central, 34, 0);
    writeU16(central, 36, 0);
    writeU32(central, 38, 0);
    writeU32(central, 42, offset);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  writeU32(eocd, 0, 0x06054b50);
  writeU16(eocd, 4, 0);
  writeU16(eocd, 6, 0);
  writeU16(eocd, 8, entries.length);
  writeU16(eocd, 10, entries.length);
  writeU32(eocd, 12, centralSize);
  writeU32(eocd, 16, offset);
  writeU16(eocd, 20, 0);

  const totalSize = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of localParts) {
    result.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    result.set(part, pos);
    pos += part.length;
  }
  result.set(eocd, pos);
  return result;
}

function bytesToBase64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (a << 16) | (b << 8) | c;
    output += alphabet[(triplet >> 18) & 0x3f];
    output += alphabet[(triplet >> 12) & 0x3f];
    output += i + 1 < bytes.length ? alphabet[(triplet >> 6) & 0x3f] : '=';
    output += i + 2 < bytes.length ? alphabet[triplet & 0x3f] : '=';
  }
  return output;
}

function p(text: string, opts?: {bold?: boolean; size?: number; color?: string}): string {
  const rPr = [
    opts?.bold ? '<w:b/>' : '',
    opts?.size ? `<w:sz w:val="${opts.size}"/>` : '<w:sz w:val="22"/>',
    opts?.color ? `<w:color w:val="${opts.color}"/>` : '',
  ]
    .filter(Boolean)
    .join('');
  return `<w:p><w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

export function buildMobileDocxBytes(input: MobileDocxInput): Uint8Array {
  const bodyParagraphs: string[] = [
    p('OPES CDMS — CLINICAL WARD DOCUMENT', {bold: true, size: 18, color: '0F2942'}),
    p(input.documentTitle || 'Scanned Clinical Report', {bold: true, size: 32, color: '0F2942'}),
    p(
      `Patient: ${input.patientName || '—'}   |   MRN: ${input.patientMrn || '—'}   |   Ward: ${input.wardUnit || 'General Medical Ward'}${input.bedLabel ? ` (${input.bedLabel})` : ''}`,
      {size: 20},
    ),
    p(
      `Date: ${input.documentDate || new Date().toISOString().slice(0, 10)}   |   Source: ${input.sourceFacility || 'OPES CDMS Mobile OCR'}`,
      {size: 18, color: '475569'},
    ),
  ];

  if (input.diagnoses?.length) {
    bodyParagraphs.push(p('Diagnoses', {bold: true, size: 24, color: '0F2942'}));
    bodyParagraphs.push(p(input.diagnoses.join('; ')));
  }

  if (input.vitals) {
    const vParts = [
      input.vitals.bp ? `BP: ${input.vitals.bp}` : '',
      input.vitals.hr ? `HR: ${input.vitals.hr}` : '',
      input.vitals.rr ? `RR: ${input.vitals.rr}` : '',
      input.vitals.temp ? `Temp: ${input.vitals.temp}` : '',
      input.vitals.spo2 ? `SpO2: ${input.vitals.spo2}` : '',
    ].filter(Boolean);
    if (vParts.length > 0) {
      bodyParagraphs.push(p('Vitals', {bold: true, size: 24, color: '0F2942'}));
      bodyParagraphs.push(p(vParts.join('  ·  ')));
    }
  }

  if (input.labResults?.length) {
    bodyParagraphs.push(p('Laboratory Results', {bold: true, size: 24, color: '0F2942'}));
    for (const lab of input.labResults) {
      const flag = lab.flag ? ` [${lab.flag}]` : '';
      const ref = lab.referenceRange ? ` (Ref: ${lab.referenceRange})` : '';
      bodyParagraphs.push(
        p(`• ${lab.testName}: ${lab.result} ${lab.unit || ''}${ref}${flag}`.trim(), {
          bold: lab.flag === 'CRITICAL',
          color: lab.flag === 'CRITICAL' ? 'B91C1C' : undefined,
        }),
      );
    }
  }

  if (input.medications?.length) {
    bodyParagraphs.push(p('Medications', {bold: true, size: 24, color: '0F2942'}));
    for (const m of input.medications) {
      bodyParagraphs.push(
        p(`• ${m.medication} ${m.dose || ''} ${m.route || ''} ${m.frequency || ''}`.trim()),
      );
    }
  }

  if (input.clinicalSummary) {
    bodyParagraphs.push(p('Clinical Summary', {bold: true, size: 24, color: '0F2942'}));
    bodyParagraphs.push(p(input.clinicalSummary));
  }

  if (input.recommendations) {
    bodyParagraphs.push(p('Recommendations / Plan', {bold: true, size: 24, color: '0F2942'}));
    bodyParagraphs.push(p(input.recommendations));
  }

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParagraphs.join('\n    ')}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>
  </w:body>
</w:document>`;

  return createStoreZip([
    {name: '[Content_Types].xml', data: utf8ToBytes(contentTypesXml)},
    {name: '_rels/.rels', data: utf8ToBytes(relsXml)},
    {name: 'word/document.xml', data: utf8ToBytes(documentXml)},
  ]);
}

export function buildMobileDocxBase64(input: MobileDocxInput): string {
  return bytesToBase64(buildMobileDocxBytes(input));
}
