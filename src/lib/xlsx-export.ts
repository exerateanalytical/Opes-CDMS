import JSZip from 'jszip';

export interface XlsxSheetInput {
  name: string;
  rows: Array<Array<string | number | boolean | null | undefined>>;
}

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetName(raw: string, fallback: string, used: Set<string>): string {
  let clean = String(raw || fallback || 'Sheet')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31);
  if (!clean) clean = fallback || 'Sheet';
  let candidate = clean;
  let i = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` ${i++}`;
    candidate = clean.slice(0, 31 - suffix.length) + suffix;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function colLetter(index: number): string {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function buildWorksheetXml(rows: XlsxSheetInput['rows']): string {
  const safeRows = rows.length ? rows : [['No data']];
  const widths: number[] = [];
  for (const row of safeRows) {
    row.forEach((cell, c) => {
      widths[c] = Math.min(Math.max(widths[c] || 12, String(cell ?? '').length + 4), 56);
    });
  }
  const colsXml = widths.length
    ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    : '';
  const rowsXml = safeRows
    .map((row, rIdx) => {
      const isHeader = rIdx === 0;
      const cellsXml = row
        .map((cell, cIdx) => {
          const ref = `${colLetter(cIdx)}${rIdx + 1}`;
          const styleAttr = isHeader ? ' s="1"' : ' s="0"';
          if (typeof cell === 'number' && Number.isFinite(cell)) {
            return `<c r="${ref}"${styleAttr}><v>${cell}</v></c>`;
          }
          const rawStr = String(cell ?? '');
          const safeStr =
            rawStr.length > 0 && /^[=+\-@\t\r]/.test(rawStr) && !/^-?\d+(\.\d+)?$/.test(rawStr.trim())
              ? `'${rawStr}`
              : rawStr;
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(safeStr)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rIdx + 1}"${isHeader ? ' ht="22" customHeight="1"' : ''}>${cellsXml}</row>`;
    })
    .join('');

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    colsXml +
    `<sheetData>${rowsXml}</sheetData>` +
    `</worksheet>`
  );
}

/**
 * Generates and triggers a browser download of a genuine Microsoft Excel (.xlsx) workbook
 * using JSZip (styled OPES navy header row, multi-sheet support, formula-injection safe).
 */
export async function downloadXlsxWorkbook(filename: string, sheets: XlsxSheetInput[]): Promise<void> {
  const used = new Set<string>();
  const normalized = (sheets.length ? sheets : [{name: 'Document', rows: [['Empty']]}]).map((s, i) => ({
    name: sanitizeSheetName(s.name, `Sheet${i + 1}`, used),
    rows: s.rows,
  }));

  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      normalized
        .map(
          (_s, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join('') +
      `</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`,
  );
  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets>` +
      normalized.map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
      `</sheets></workbook>`,
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      normalized
        .map(
          (_s, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join('') +
      `<Relationship Id="rId${normalized.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `</Relationships>`,
  );
  zip.file(
    'xl/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<fonts count="2"><font><sz val="10"/><color rgb="FF17202A"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>` +
      `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B2545"/><bgColor indexed="64"/></patternFill></fill></fills>` +
      `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD5DFE3"/></left><right style="thin"><color rgb="FFD5DFE3"/></right><top style="thin"><color rgb="FFD5DFE3"/></top><bottom style="thin"><color rgb="FFD5DFE3"/></bottom><diagonal/></border></borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs>` +
      `</styleSheet>`,
  );
  normalized.forEach((s, i) => {
    zip.file(`xl/worksheets/sheet${i + 1}.xml`, buildWorksheetXml(s.rows));
  });

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Helper to turn any structured clinical/billing form record into a multi-sheet workbook
 * (Sheet 1: Document Details & Fields; Sheet 2+: each line-item table / grid).
 */
export function formRecordToSheets(opts: {
  title: string;
  code?: string;
  department?: string;
  pageSize?: string;
  patientName?: string;
  patientMrn?: string;
  formData?: Record<string, unknown>;
}): XlsxSheetInput[] {
  const summaryRows: Array<Array<string | number>> = [
    ['Field', 'Value'],
    ['Document Title', opts.title],
    ['Template Code', opts.code || ''],
    ['Department', opts.department || ''],
    ['Paper Size', opts.pageSize || 'A4'],
    ['Patient / Client', opts.patientName || ''],
    ['MRN / Reference', opts.patientMrn || ''],
    ['Exported At', new Date().toISOString()],
  ];
  const sheets: XlsxSheetInput[] = [{name: 'Summary', rows: summaryRows}];
  const data = opts.formData || {};
  for (const [key, val] of Object.entries(data)) {
    if (Array.isArray(val)) {
      const tableRows: Array<Array<string | number>> = [];
      if (val.length > 0 && val[0] && typeof val[0] === 'object') {
        const cols = Object.keys(val[0] as Record<string, unknown>);
        tableRows.push(cols);
        for (const item of val) {
          const obj = (item || {}) as Record<string, unknown>;
          tableRows.push(
            cols.map((c) => {
              const v = obj[c];
              return typeof v === 'number' ? v : String(v ?? '');
            }),
          );
        }
      } else {
        tableRows.push(['Value']);
        for (const item of val) tableRows.push([String(item ?? '')]);
      }
      sheets.push({name: key.replace(/_/g, ' '), rows: tableRows});
      summaryRows.push([key, `${val.length} row(s) — see sheet "${key.replace(/_/g, ' ')}"`]);
    } else if (val && typeof val === 'object') {
      summaryRows.push([key, JSON.stringify(val)]);
    } else {
      const str = String(val ?? '');
      const num = str.trim() !== '' && /^-?\d+(\.\d+)?$/.test(str.trim()) ? Number(str) : null;
      summaryRows.push([key, num !== null && Number.isFinite(num) ? num : str]);
    }
  }
  return sheets;
}
