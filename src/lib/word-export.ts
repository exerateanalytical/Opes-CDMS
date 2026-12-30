/**
 * @module lib/word-export
 *
 * Exports clinician-reviewed OCR & Ward records as:
 * 1. Native Microsoft Word Open XML (.docx) via JSZip (zero compatibility prompts)
 * 2. Legacy Word-compatible HTML (.doc)
 * 3. Direct A4 / A5 Print or Save-as-PDF via isolated hidden print iframe (no window.open)
 */
import JSZip from 'jszip';
import type {ExtractedClinicalDocument} from '../shared/ocr-ward-types.ts';

export interface ClinicalExportParams {
  hospitalName: string;
  wardUnit: string;
  bedLabel: string;
  documentUid?: string;
  verificationCode?: string;
  extracted: ExtractedClinicalDocument;
}

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildSafeSlug(params: ClinicalExportParams): string {
  const slug = (params.extracted.patientMrn || params.extracted.documentTitle || 'clinical-record')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'record';
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

export function buildClinicalWordHtml(
  params: ClinicalExportParams & {paperSize?: 'A4' | 'A5'},
): string {
  const {hospitalName, wardUnit, bedLabel, documentUid, verificationCode, extracted, paperSize = 'A4'} =
    params;
  const generatedAt = new Date().toLocaleString();

  const labRowsHtml = extracted.labResults.length
    ? extracted.labResults
        .map((r) => {
          const isCritical = r.flag === 'CRITICAL';
          const isAbnormal = r.flag === 'HIGH' || r.flag === 'LOW';
          const flagBg = isCritical ? '#fee2e2' : isAbnormal ? '#fef3c7' : '#ffffff';
          const flagColor = isCritical ? '#991b1b' : isAbnormal ? '#92400e' : '#0f2942';
          return `
          <tr style="background:${flagBg};">
            <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(r.testName)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:bold;color:${flagColor};">${escapeHtml(r.result)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(r.unit)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(r.referenceRange)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:bold;color:${flagColor};">${escapeHtml(r.flag || 'NORMAL')}</td>
          </tr>`;
        })
        .join('')
    : '';

  const medRowsHtml = extracted.medications.length
    ? extracted.medications
        .map(
          (m) => `
          <tr>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:bold;">${escapeHtml(m.medication)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(m.dose)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(m.route)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(m.frequency)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(m.instructions)}</td>
          </tr>`,
        )
        .join('')
    : '';

  const vitalsEntries = [
    ['Blood Pressure', extracted.vitals.bp],
    ['Heart Rate', extracted.vitals.hr],
    ['Resp. Rate', extracted.vitals.rr],
    ['Temperature', extracted.vitals.temp],
    ['SpO2', extracted.vitals.spo2],
    ['Weight', extracted.vitals.weight],
    ['Height', extracted.vitals.height],
  ].filter(([, val]) => Boolean(val && val.trim()));

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(extracted.documentTitle || 'Clinical Ward Record')}</title>
  <style>
    @page { size: ${paperSize}; margin: ${paperSize === 'A5' ? '10mm' : '14mm'}; }
    body { font-family: Calibri, Arial, sans-serif; color: #0f2942; font-size: ${paperSize === 'A5' ? '9.5pt' : '11pt'}; line-height: 1.45; margin: 16pt; }
    h1 { font-size: ${paperSize === 'A5' ? '13.5pt' : '16pt'}; margin: 0 0 4pt 0; color: #0f2942; }
    h2 { font-size: ${paperSize === 'A5' ? '10.5pt' : '12pt'}; margin: 14pt 0 6pt 0; padding-bottom: 3pt; border-bottom: 1px solid #0f2942; color: #0f2942; text-transform: uppercase; letter-spacing: 0.4pt; }
    table { width: 100%; border-collapse: collapse; margin-top: 6pt; font-size: ${paperSize === 'A5' ? '8.5pt' : '10pt'}; }
    th { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; color: #0f2942; }
    .meta { font-size: 9pt; color: #475569; margin-bottom: 10pt; }
    .box { border: 1px solid #cbd5e1; padding: 8pt 10pt; background: #f8fafc; margin-top: 6pt; }
    pre { white-space: pre-wrap; font-family: Consolas, monospace; font-size: 8.5pt; color: #334155; }
  </style>
</head>
<body>
  <div style="border-bottom: 2px solid #0f2942; padding-bottom: 8pt; margin-bottom: 12pt;">
    <h1>${escapeHtml(hospitalName || 'OPES CDMS')}</h1>
    <div class="meta">
      <strong>${escapeHtml(extracted.documentTitle)}</strong> &middot; Type: ${escapeHtml(extracted.documentType)}
      ${documentUid ? ` &middot; Record UID: ${escapeHtml(documentUid)}` : ''}
      ${verificationCode ? ` &middot; Verify: ${escapeHtml(verificationCode)}` : ''}
    </div>
  </div>

  <h2>Patient &amp; Ward Assignment</h2>
  <table>
    <tr>
      <th>Patient Name</th>
      <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(extracted.patientName || 'Not specified')}</td>
      <th>MRN</th>
      <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(extracted.patientMrn || 'Pending')}</td>
    </tr>
    <tr>
      <th>Date of Birth / Sex</th>
      <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml([extracted.patientDob, extracted.patientSex].filter(Boolean).join(' · ') || 'Not specified')}</td>
      <th>Assigned Ward / Bed</th>
      <td style="border:1px solid #cbd5e1;padding:6px 8px;"><strong>${escapeHtml(wardUnit)}</strong>${bedLabel ? ` (${escapeHtml(bedLabel)})` : ''}</td>
    </tr>
    <tr>
      <th>Source Facility</th>
      <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(extracted.sourceFacility || 'Scanned Document')}</td>
      <th>Document Date</th>
      <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(extracted.documentDate || generatedAt)}</td>
    </tr>
  </table>

  ${
    extracted.chiefComplaintOrReason
      ? `<h2>Chief Complaint / Clinical Indication</h2><div class="box">${escapeHtml(extracted.chiefComplaintOrReason)}</div>`
      : ''
  }

  ${
    extracted.diagnoses.length
      ? `<h2>Diagnoses &amp; Impressions</h2><ul>${extracted.diagnoses.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}</ul>`
      : ''
  }

  ${
    vitalsEntries.length
      ? `<h2>Vital Signs</h2><table><tr>${vitalsEntries.map(([k]) => `<th>${escapeHtml(k)}</th>`).join('')}</tr><tr>${vitalsEntries.map(([, v]) => `<td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(v)}</td>`).join('')}</tr></table>`
      : ''
  }

  ${
    labRowsHtml
      ? `<h2>Laboratory &amp; Diagnostic Results</h2><table><tr><th>Test</th><th>Result</th><th>Unit</th><th>Reference</th><th>Flag</th></tr>${labRowsHtml}</table>`
      : ''
  }

  ${
    medRowsHtml
      ? `<h2>Medications &amp; Orders</h2><table><tr><th>Medication</th><th>Dose</th><th>Route</th><th>Frequency</th><th>Instructions</th></tr>${medRowsHtml}</table>`
      : ''
  }

  ${
    extracted.clinicalSummary
      ? `<h2>Clinical Summary</h2><div class="box">${escapeHtml(extracted.clinicalSummary)}</div>`
      : ''
  }

  ${
    extracted.recommendations
      ? `<h2>Recommendations &amp; Ward Plan</h2><div class="box">${escapeHtml(extracted.recommendations)}</div>`
      : ''
  }

  ${
    extracted.rawText
      ? `<h2>Verbatim OCR Transcription</h2><div class="box"><pre>${escapeHtml(extracted.rawText)}</pre></div>`
      : ''
  }

  <p class="meta" style="margin-top:16pt;border-top:1px solid #e2e8f0;padding-top:6pt;">
    Reviewed &amp; exported via OPES CDMS Clinical Document Scanner (${escapeHtml(generatedAt)}).
  </p>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Native Office Open XML (.docx) Generator
// ---------------------------------------------------------------------------

function wParagraph(
  text: string,
  opts?: {bold?: boolean; sizePt?: number; color?: string; spaceBefore?: number; spaceAfter?: number; borderBottom?: boolean},
): string {
  const sz = Math.round((opts?.sizePt ?? 10.5) * 2);
  const color = opts?.color ?? '0F2942';
  const pPrParts: string[] = [];
  if (opts?.spaceBefore !== undefined || opts?.spaceAfter !== undefined) {
    pPrParts.push(
      `<w:spacing w:before="${opts?.spaceBefore ?? 60}" w:after="${opts?.spaceAfter ?? 80}"/>`,
    );
  }
  if (opts?.borderBottom) {
    pPrParts.push(
      '<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="0F2942"/></w:pBdr>',
    );
  }
  const rPr = `<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>${opts?.bold ? '<w:b/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${sz}"/></w:rPr>`;
  const lines = String(text || '').split('\n');
  const runs = lines
    .map((line, i) => `${i > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
    .join('');
  return `<w:p>${pPrParts.length ? `<w:pPr>${pPrParts.join('')}</w:pPr>` : ''}<w:r>${rPr}${runs}</w:r></w:p>`;
}

function wSectionHeading(title: string): string {
  return wParagraph(title.toUpperCase(), {
    bold: true,
    sizePt: 11,
    color: '0F2942',
    spaceBefore: 220,
    spaceAfter: 90,
    borderBottom: true,
  });
}

function wTable(headers: string[], rows: string[][]): string {
  const cellBorders =
    '<w:tcBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:color="CBD5E1"/></w:tcBorders>';
  const cellMargins =
    '<w:tcMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar>';

  const headerRow = `<w:tr>${headers
    .map(
      (h) =>
        `<w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>${cellBorders}${cellMargins}</w:tcPr>${wParagraph(h, {bold: true, sizePt: 9.5, spaceBefore: 0, spaceAfter: 0})}</w:tc>`,
    )
    .join('')}</w:tr>`;

  const bodyRows = rows
    .map(
      (row) =>
        `<w:tr>${row
          .map(
            (cell) =>
              `<w:tc><w:tcPr>${cellBorders}${cellMargins}</w:tcPr>${wParagraph(cell || '—', {sizePt: 9.5, spaceBefore: 0, spaceAfter: 0})}</w:tc>`,
          )
          .join('')}</w:tr>`,
    )
    .join('');

  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr>${headerRow}${bodyRows}</w:tbl>`;
}

export function buildClinicalDocxDocumentXml(params: ClinicalExportParams): string {
  const {hospitalName, wardUnit, bedLabel, documentUid, verificationCode, extracted} = params;
  const generatedAt = new Date().toLocaleString();
  const bodyParts: string[] = [];

  bodyParts.push(
    wParagraph(hospitalName || 'OPES CDMS', {
      bold: true,
      sizePt: 16,
      color: '0F2942',
      spaceBefore: 0,
      spaceAfter: 40,
    }),
  );
  bodyParts.push(
    wParagraph(
      [
        extracted.documentTitle || 'Clinical Ward Record',
        `Type: ${extracted.documentType}`,
        documentUid ? `Record UID: ${documentUid}` : '',
        verificationCode ? `Verify: ${verificationCode}` : '',
      ]
        .filter(Boolean)
        .join('  |  '),
      {sizePt: 9.5, color: '475569', spaceBefore: 0, spaceAfter: 160, borderBottom: true},
    ),
  );

  bodyParts.push(wSectionHeading('Patient & Ward Assignment'));
  bodyParts.push(
    wTable(
      ['Field', 'Value', 'Field', 'Value'],
      [
        ['Patient Name', extracted.patientName || 'Not specified', 'MRN', extracted.patientMrn || 'Pending'],
        [
          'DOB / Sex',
          [extracted.patientDob, extracted.patientSex].filter(Boolean).join(' · ') || 'Not specified',
          'Assigned Ward / Bed',
          `${wardUnit}${bedLabel ? ` (${bedLabel})` : ''}`,
        ],
        [
          'Source Facility',
          extracted.sourceFacility || 'Scanned Document',
          'Document Date',
          extracted.documentDate || generatedAt,
        ],
      ],
    ),
  );

  if (extracted.chiefComplaintOrReason) {
    bodyParts.push(wSectionHeading('Chief Complaint / Clinical Indication'));
    bodyParts.push(wParagraph(extracted.chiefComplaintOrReason));
  }

  if (extracted.diagnoses.length > 0) {
    bodyParts.push(wSectionHeading('Diagnoses & Impressions'));
    for (const d of extracted.diagnoses) {
      bodyParts.push(wParagraph(`• ${d}`, {spaceBefore: 30, spaceAfter: 30}));
    }
  }

  const vitalsEntries = [
    ['Blood Pressure', extracted.vitals.bp],
    ['Heart Rate', extracted.vitals.hr],
    ['Resp. Rate', extracted.vitals.rr],
    ['Temperature', extracted.vitals.temp],
    ['SpO2', extracted.vitals.spo2],
    ['Weight', extracted.vitals.weight],
    ['Height', extracted.vitals.height],
  ].filter(([, val]) => Boolean(val && val.trim()));

  if (vitalsEntries.length > 0) {
    bodyParts.push(wSectionHeading('Vital Signs'));
    bodyParts.push(
      wTable(
        vitalsEntries.map(([k]) => k),
        [vitalsEntries.map(([, v]) => v)],
      ),
    );
  }

  if (extracted.labResults.length > 0) {
    bodyParts.push(wSectionHeading('Laboratory & Diagnostic Results'));
    bodyParts.push(
      wTable(
        ['Test', 'Result', 'Unit', 'Reference Range', 'Flag'],
        extracted.labResults.map((r) => [
          r.testName,
          r.result,
          r.unit,
          r.referenceRange,
          r.flag || 'NORMAL',
        ]),
      ),
    );
  }

  if (extracted.medications.length > 0) {
    bodyParts.push(wSectionHeading('Medications & Orders'));
    bodyParts.push(
      wTable(
        ['Medication', 'Dose', 'Route', 'Frequency', 'Instructions'],
        extracted.medications.map((m) => [m.medication, m.dose, m.route, m.frequency, m.instructions]),
      ),
    );
  }

  if (extracted.clinicalSummary) {
    bodyParts.push(wSectionHeading('Clinical Summary'));
    bodyParts.push(wParagraph(extracted.clinicalSummary));
  }

  if (extracted.recommendations) {
    bodyParts.push(wSectionHeading('Recommendations & Ward Plan'));
    bodyParts.push(wParagraph(extracted.recommendations));
  }

  if (extracted.rawText) {
    bodyParts.push(wSectionHeading('Verbatim OCR Transcription'));
    bodyParts.push(wParagraph(extracted.rawText, {sizePt: 9, color: '334155'}));
  }

  bodyParts.push(
    wParagraph(`Reviewed & exported via OPES CDMS Clinical Document Scanner (${generatedAt}).`, {
      sizePt: 8.5,
      color: '64748B',
      spaceBefore: 200,
    }),
  );

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/>
    </w:sectPr>
  </w:body>
</w:document>`;
}

export async function buildClinicalDocxBytes(params: ClinicalExportParams): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );
  zip.file('word/document.xml', buildClinicalDocxDocumentXml(params));
  return zip.generateAsync({type: 'uint8array', compression: 'DEFLATE'});
}

export async function downloadClinicalDocxDocument(params: ClinicalExportParams): Promise<void> {
  const bytes = await buildClinicalDocxBytes(params);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  triggerBlobDownload(blob, `opes-ward-${buildSafeSlug(params)}.docx`);
}

export function downloadClinicalWordDocument(params: ClinicalExportParams): void {
  const html = buildClinicalWordHtml(params);
  const blob = new Blob(['\ufeff', html], {type: 'application/msword;charset=utf-8'});
  triggerBlobDownload(blob, `opes-ward-${buildSafeSlug(params)}.doc`);
}

/**
 * Prints or saves an A4 / A5 PDF directly from an isolated hidden iframe
 * without popup windows (safe inside embedded iframes and mobile browsers).
 */
export function printClinicalOcrDocument(
  params: ClinicalExportParams,
  paperSize: 'A4' | 'A5' = 'A4',
): void {
  const html = buildClinicalWordHtml({...params, paperSize});
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1500);
  };

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    cleanup();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  iframe.contentWindow.focus();
  window.setTimeout(() => {
    try {
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  }, 220);
}
