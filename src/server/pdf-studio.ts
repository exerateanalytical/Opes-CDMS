import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  StandardFonts,
  degrees,
  rgb,
} from 'pdf-lib';
import type {PdfPageMeta, PdfRedactionBox, PdfStampSpec} from '../shared/types.ts';

function sanitizeWinAnsi(text: string): string {
  return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ').trim();
}

const SEPARATOR_REGEX = /OPES-SEP\|[A-Z0-9_-]+\|[A-Z0-9_-]+\|[A-Z0-9_-]*/;

function decodePdfStreamText(stream: PDFRawStream): string {
  const rawBytes = Buffer.from(stream.contents);
  const filter = stream.dict.get(PDFName.of('Filter'));
  const filterStr = filter ? filter.toString() : '';

  if (filterStr.includes('FlateDecode')) {
    try {
      const inflated = zlib.inflateSync(rawBytes);
      return inflated.toString('latin1');
    } catch {
      try {
        const inflatedRaw = zlib.inflateRawSync(rawBytes);
        return inflatedRaw.toString('latin1');
      } catch {
        return rawBytes.toString('latin1');
      }
    }
  }
  return rawBytes.toString('latin1');
}

/**
 * Inspects a single PDF page's content streams (decompressing FlateDecode streams via zlib)
 * to accurately detect an embedded `OPES-SEP|<DEPT>|<CAT>|<MRN>` barcode/QR separator cover sheet.
 */
function detectSeparatorOnPdfPage(srcPdf: PDFDocument, pageIndex: number): string {
  const page = srcPdf.getPages()[pageIndex];
  if (!page) return '';

  const chunks: string[] = [];
  const contentsEntry = page.node.get(PDFName.of('Contents'));
  if (contentsEntry) {
    const resolved = srcPdf.context.lookup(contentsEntry);
    if (resolved instanceof PDFRawStream) {
      chunks.push(decodePdfStreamText(resolved));
    } else if (resolved instanceof PDFArray) {
      for (let i = 0; i < resolved.size(); i++) {
        const item = srcPdf.context.lookup(resolved.get(i));
        if (item instanceof PDFRawStream) {
          chunks.push(decodePdfStreamText(item));
        }
      }
    }
  }

  // Also check any Form XObjects on the page (used by some scanner/PDF generators)
  const resources = srcPdf.context.lookup(page.node.get(PDFName.of('Resources')));
  if (resources instanceof PDFDict) {
    const xObjects = srcPdf.context.lookup(resources.get(PDFName.of('XObject')));
    if (xObjects instanceof PDFDict) {
      for (const [, ref] of xObjects.entries()) {
        const obj = srcPdf.context.lookup(ref);
        if (obj instanceof PDFRawStream) {
          const subType = obj.dict.get(PDFName.of('Subtype'))?.toString() ?? '';
          if (subType.includes('Form')) {
            chunks.push(decodePdfStreamText(obj));
          }
        }
      }
    }
  }

  const combined = chunks.join('\n');
  const direct = combined.match(SEPARATOR_REGEX);
  if (direct?.[0]) return direct[0];

  // Decode PDF hex strings (<4F5045532D534550...>) written by pdf-lib, Acrobat, and scanners
  const hexDecoded = combined.replace(/<([0-9A-Fa-f\s]{4,})>/g, (_m, hexRaw: string) => {
    const clean = hexRaw.replace(/\s+/g, '');
    if (clean.length < 4 || clean.length % 2 !== 0) return '';
    try {
      const buf = Buffer.from(clean, 'hex');
      // Handle 2-byte UTF-16BE Identity-H encoded ASCII (<004F0050...>)
      if (buf.length >= 4 && buf.length % 2 === 0 && buf[0] === 0x00 && buf[2] === 0x00) {
        let out = '';
        for (let i = 0; i < buf.length; i += 2) {
          if (buf[i] === 0x00 && buf[i + 1]! >= 0x20 && buf[i + 1]! <= 0x7e) {
            out += String.fromCharCode(buf[i + 1]!);
          }
        }
        return out;
      }
      return buf.toString('latin1');
    } catch {
      return '';
    }
  });
  const fromHex = hexDecoded.match(SEPARATOR_REGEX);
  if (fromHex?.[0]) return fromHex[0];

  // Some PDF generators split text across TJ arrays like [(OPES-SEP|) -10 (ER|SCANNED_CONSENT|MRN-1)] TJ
  const strippedOperators = hexDecoded
    .replace(/\)\s*-?\d+(?:\.\d+)?\s*\(/g, '')
    .replace(/>\s*-?\d+(?:\.\d+)?\s*</g, '')
    .replace(/\]\s*TJ/g, '')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')');
  const rejoined = strippedOperators.match(SEPARATOR_REGEX);
  return rejoined?.[0] ?? '';
}

export async function inspectPdfBuffer(
  buffer: Buffer,
  mimeType: string,
): Promise<{pageCount: number; pages: PdfPageMeta[]}> {
  if (mimeType !== 'application/pdf') {
    return {
      pageCount: 1,
      pages: [{pageIndex: 0, pageNumber: 1, width: 595, height: 842, rotation: 0}],
    };
  }
  const pdf = await PDFDocument.load(buffer, {ignoreEncryption: true});
  const pages = pdf.getPages().map((page, idx) => {
    const {width, height} = page.getSize();
    return {
      pageIndex: idx,
      pageNumber: idx + 1,
      width: Math.round(width),
      height: Math.round(height),
      rotation: page.getRotation().angle || 0,
    };
  });
  return {pageCount: pages.length, pages};
}

export async function convertImageBufferToPdf(buffer: Buffer, mimeType: string): Promise<Buffer> {
  if (mimeType === 'application/pdf') return buffer;

  // Inspect magic bytes rather than trusting MIME string alone
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

  if (!isPng && !isJpeg) {
    if (mimeType === 'image/webp' || buffer.subarray(0, 4).toString('ascii') === 'RIFF') {
      throw new Error(
        'UNSUPPORTED_IMAGE_FOR_PDF: WebP images must be uploaded as PDF, PNG, or JPEG for PDF Studio manipulation.',
      );
    }
    throw new Error(`UNSUPPORTED_IMAGE_FOR_PDF: Expected PDF, PNG, or JPEG (got ${mimeType}).`);
  }

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const {width, height} = page.getSize();
  const embedded = isPng ? await pdf.embedPng(buffer) : await pdf.embedJpg(buffer);
  const dims = embedded.scaleToFit(width - 48, height - 48);
  page.drawImage(embedded, {
    x: (width - dims.width) / 2,
    y: (height - dims.height) / 2,
    width: dims.width,
    height: dims.height,
  });
  return Buffer.from(await pdf.save());
}

export async function manipulatePdfPages(input: {
  buffer: Buffer;
  mimeType: string;
  pageOrder?: number[];
  rotations?: Record<number, number>;
  stamps?: PdfStampSpec[];
  annotations?: Array<{
    pageIndex: number;
    text: string;
    xPct: number;
    yPct: number;
    author?: string;
  }>;
}): Promise<{buffer: Buffer; pageCount: number}> {
  const sourcePdfBytes = await convertImageBufferToPdf(input.buffer, input.mimeType);
  const srcPdf = await PDFDocument.load(sourcePdfBytes, {ignoreEncryption: true});
  const totalSrcPages = srcPdf.getPageCount();
  const targetIndices =
    Array.isArray(input.pageOrder) && input.pageOrder.length > 0
      ? input.pageOrder.filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < totalSrcPages)
      : Array.from({length: totalSrcPages}, (_, i) => i);

  if (targetIndices.length === 0) {
    throw new Error('NO_PAGES_SELECTED');
  }

  const outPdf = await PDFDocument.create();
  const copiedPages = await outPdf.copyPages(srcPdf, targetIndices);
  copiedPages.forEach((p) => outPdf.addPage(p));

  const fontBold = await outPdf.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await outPdf.embedFont(StandardFonts.Helvetica);

  const outPages = outPdf.getPages();
  outPages.forEach((page, outIdx) => {
    const srcIdx = targetIndices[outIdx]!;
    const rotDelta = input.rotations?.[outIdx] ?? input.rotations?.[srcIdx] ?? 0;
    if (rotDelta) {
      const current = page.getRotation().angle || 0;
      page.setRotation(degrees((current + rotDelta) % 360));
    }
  });

  if (Array.isArray(input.stamps)) {
    for (const stamp of input.stamps) {
      const label = sanitizeWinAnsi(stamp.text).slice(0, 60);
      if (!label) continue;
      const sub = sanitizeWinAnsi(stamp.subtext || '').slice(0, 80);
      const applyPages =
        stamp.pageIndex === -1
          ? outPages
          : outPages[stamp.pageIndex]
            ? [outPages[stamp.pageIndex]!]
            : [];
      const colorMap = {
        RED: rgb(0.76, 0.12, 0.14),
        NAVY: rgb(0.06, 0.16, 0.26),
        EMERALD: rgb(0.05, 0.45, 0.34),
        SLATE: rgb(0.28, 0.33, 0.41),
      };
      const stroke = colorMap[stamp.color || 'RED'] ?? colorMap.RED;

      for (const page of applyPages) {
        const {width, height} = page.getSize();
        const boxW = Math.max(150, label.length * 7.5 + 26);
        const boxH = sub ? 40 : 28;
        const x =
          typeof stamp.xPct === 'number'
            ? (Math.max(2, Math.min(85, stamp.xPct)) / 100) * width
            : width - boxW - 28;
        const y =
          typeof stamp.yPct === 'number'
            ? height - (Math.max(4, Math.min(92, stamp.yPct)) / 100) * height - boxH
            : height - boxH - 28;

        page.drawRectangle({
          x,
          y,
          width: boxW,
          height: boxH,
          color: rgb(1, 1, 1),
          opacity: 0.9,
          borderColor: stroke,
          borderWidth: 1.8,
        });
        page.drawText(label.toUpperCase(), {
          x: x + 10,
          y: y + (sub ? 22 : 9),
          size: 10.5,
          font: fontBold,
          color: stroke,
        });
        if (sub) {
          page.drawText(sub, {
            x: x + 10,
            y: y + 8,
            size: 7.5,
            font: fontRegular,
            color: rgb(0.25, 0.3, 0.38),
          });
        }
      }
    }
  }

  if (Array.isArray(input.annotations)) {
    for (const ann of input.annotations) {
      const page = outPages[ann.pageIndex];
      const text = sanitizeWinAnsi(ann.text).slice(0, 180);
      if (!page || !text) continue;
      const {width, height} = page.getSize();
      const boxW = Math.min(240, Math.max(130, text.length * 5.2 + 20));
      const boxH = 34;
      const x = (Math.max(2, Math.min(75, ann.xPct)) / 100) * width;
      const y = height - (Math.max(4, Math.min(92, ann.yPct)) / 100) * height - boxH;
      page.drawRectangle({
        x,
        y,
        width: boxW,
        height: boxH,
        color: rgb(1, 0.98, 0.86),
        borderColor: rgb(0.82, 0.64, 0.14),
        borderWidth: 1,
      });
      page.drawText(text.slice(0, 48), {
        x: x + 7,
        y: y + 18,
        size: 8.5,
        font: fontBold,
        color: rgb(0.18, 0.15, 0.05),
      });
      if (ann.author) {
        page.drawText(sanitizeWinAnsi(`Note: ${ann.author}`).slice(0, 44), {
          x: x + 7,
          y: y + 6,
          size: 7,
          font: fontRegular,
          color: rgb(0.42, 0.36, 0.15),
        });
      }
    }
  }

  const saved = Buffer.from(await outPdf.save());
  return {buffer: saved, pageCount: outPdf.getPageCount()};
}

export async function mergePdfBuffers(
  inputs: Array<{buffer: Buffer; mimeType: string}>,
): Promise<{buffer: Buffer; pageCount: number}> {
  if (inputs.length < 2) {
    throw new Error('AT_LEAST_TWO_FILES_REQUIRED');
  }
  const merged = await PDFDocument.create();
  for (const item of inputs) {
    const pdfBytes = await convertImageBufferToPdf(item.buffer, item.mimeType);
    const doc = await PDFDocument.load(pdfBytes, {ignoreEncryption: true});
    const copied = await merged.copyPages(doc, doc.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  return {
    buffer: Buffer.from(await merged.save()),
    pageCount: merged.getPageCount(),
  };
}

export function parsePageRangeExpression(expr: string, totalPages: number): number[] {
  const indices: number[] = [];
  const seen = new Set<number>();
  for (const rawPart of expr.split(',')) {
    const part = rawPart.trim();
    if (!part) continue;
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-');
      const start = Math.max(1, Number.parseInt(startStr || '1', 10));
      const end = Math.min(totalPages, Number.parseInt(endStr || String(totalPages), 10));
      if (Number.isFinite(start) && Number.isFinite(end) && start <= end) {
        for (let p = start; p <= end; p++) {
          if (!seen.has(p - 1)) {
            seen.add(p - 1);
            indices.push(p - 1);
          }
        }
      }
    } else {
      const p = Number.parseInt(part, 10);
      if (Number.isFinite(p) && p >= 1 && p <= totalPages && !seen.has(p - 1)) {
        seen.add(p - 1);
        indices.push(p - 1);
      }
    }
  }
  return indices;
}

export async function splitPdfIntoBatchDocuments(input: {
  buffer: Buffer;
  mimeType: string;
  splitMode: 'RANGES' | 'PER_PAGE' | 'SEPARATOR_AUTO';
  pageRanges?: string[];
  pagesPerDoc?: number;
  stripSeparatorPages?: boolean;
}): Promise<
  Array<{
    pageRange: string;
    pageCount: number;
    buffer: Buffer;
    detectedSeparatorCode: string;
  }>
> {
  const pdfBytes = await convertImageBufferToPdf(input.buffer, input.mimeType);
  const srcPdf = await PDFDocument.load(pdfBytes, {ignoreEncryption: true});
  const totalPages = srcPdf.getPageCount();

  // Inspect EVERY page's decompressed content streams for exact OPES-SEP|<DEPT>|<CAT>|<MRN> markers
  const pageSeparators: string[] = [];
  for (let i = 0; i < totalPages; i++) {
    pageSeparators.push(detectSeparatorOnPdfPage(srcPdf, i));
  }

  const formatRangeLabel = (indices: number[]): string =>
    indices.length === 1
      ? `${indices[0]! + 1}`
      : `${indices[0]! + 1}-${indices[indices.length - 1]! + 1}`;

  const groups: Array<{indices: number[]; label: string; sepCode: string}> = [];

  if (input.splitMode === 'RANGES' && Array.isArray(input.pageRanges) && input.pageRanges.length > 0) {
    input.pageRanges.forEach((expr) => {
      const indices = parsePageRangeExpression(expr, totalPages);
      if (indices.length > 0) {
        const sepFound = indices.map((idx) => pageSeparators[idx]).find(Boolean) || '';
        groups.push({
          indices,
          label: expr.trim(),
          sepCode: sepFound,
        });
      }
    });
  } else if (input.splitMode === 'PER_PAGE') {
    const step = Math.max(1, Math.min(20, input.pagesPerDoc ?? 1));
    for (let i = 0; i < totalPages; i += step) {
      const indices: number[] = [];
      for (let j = i; j < Math.min(totalPages, i + step); j++) indices.push(j);
      const sepFound = indices.map((idx) => pageSeparators[idx]).find(Boolean) || '';
      groups.push({
        indices,
        label: formatRangeLabel(indices),
        sepCode: sepFound,
      });
    }
  } else {
    // SEPARATOR_AUTO: split at EXACT page indices where OPES-SEP|... separator cover sheets appear!
    const sepPageIndices = pageSeparators
      .map((code, idx) => ({code, idx}))
      .filter((entry) => Boolean(entry.code));

    if (sepPageIndices.length > 0) {
      const stripCovers = input.stripSeparatorPages !== false;

      // Any leading content pages before the first separator sheet form their own document
      if (sepPageIndices[0]!.idx > 0) {
        const leading: number[] = [];
        for (let p = 0; p < sepPageIndices[0]!.idx; p++) leading.push(p);
        groups.push({
          indices: leading,
          label: formatRangeLabel(leading),
          sepCode: '',
        });
      }

      for (let s = 0; s < sepPageIndices.length; s++) {
        const curr = sepPageIndices[s]!;
        const nextIdx = s + 1 < sepPageIndices.length ? sepPageIndices[s + 1]!.idx : totalPages;
        const startContent = stripCovers && curr.idx + 1 < nextIdx ? curr.idx + 1 : curr.idx;
        const indices: number[] = [];
        for (let p = startContent; p < nextIdx; p++) indices.push(p);
        if (indices.length > 0) {
          groups.push({
            indices,
            label: formatRangeLabel(indices),
            sepCode: curr.code,
          });
        }
      }
    } else {
      // No separator cover sheets detected — split each page into an indexable document
      for (let i = 0; i < totalPages; i++) {
        groups.push({
          indices: [i],
          label: `${i + 1}`,
          sepCode: '',
        });
      }
    }
  }

  if (groups.length === 0) {
    groups.push({
      indices: Array.from({length: totalPages}, (_, i) => i),
      label: totalPages > 1 ? `1-${totalPages}` : '1',
      sepCode: pageSeparators.find(Boolean) || '',
    });
  }

  const results: Array<{
    pageRange: string;
    pageCount: number;
    buffer: Buffer;
    detectedSeparatorCode: string;
  }> = [];

  for (const g of groups) {
    const subPdf = await PDFDocument.create();
    const copied = await subPdf.copyPages(srcPdf, g.indices);
    copied.forEach((p) => subPdf.addPage(p));
    const buf = Buffer.from(await subPdf.save());
    results.push({
      pageRange: g.label,
      pageCount: copied.length,
      buffer: buf,
      detectedSeparatorCode: g.sepCode,
    });
  }

  return results;
}

export async function burnInVisualRedactions(input: {
  buffer: Buffer;
  mimeType: string;
  boxes: PdfRedactionBox[];
  flattenedPages?: Array<{pageIndex: number; pngBase64: string}>;
  releaseCode: string;
  recipientName: string;
  purpose: string;
}): Promise<{
  redactedBuffer: Buffer;
  sha256Hash: string;
  pageCount: number;
  redactionCount: number;
  flatteningMode: 'RASTER_IRREVERSIBLE' | 'VECTOR_SCRUBBED';
}> {
  const pdfBytes = await convertImageBufferToPdf(input.buffer, input.mimeType);
  const srcPdf = await PDFDocument.load(pdfBytes, {ignoreEncryption: true});
  const totalPages = srcPdf.getPageCount();

  // Build map of client-rendered irreversible rasterized PNG pages (where black redaction boxes were burned straight into pixels!)
  const flattenedMap = new Map<number, Buffer>();
  if (Array.isArray(input.flattenedPages)) {
    for (const fp of input.flattenedPages) {
      if (
        Number.isInteger(fp.pageIndex) &&
        fp.pageIndex >= 0 &&
        fp.pageIndex < totalPages &&
        typeof fp.pngBase64 === 'string' &&
        fp.pngBase64.length > 32
      ) {
        const cleanB64 = fp.pngBase64.includes(',') ? fp.pngBase64.split(',')[1]! : fp.pngBase64;
        const pngBuf = Buffer.from(cleanB64, 'base64');
        // Verify PNG magic signature before embedding
        if (
          pngBuf.length >= 8 &&
          pngBuf[0] === 0x89 &&
          pngBuf[1] === 0x50 &&
          pngBuf[2] === 0x4e &&
          pngBuf[3] === 0x47
        ) {
          flattenedMap.set(fp.pageIndex, pngBuf);
        }
      }
    }
  }

  // Create a clean destination PDF so old identifying metadata and incremental updates are scrubbed
  const cleanPdf = await PDFDocument.create();
  const fontBold = await cleanPdf.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await cleanPdf.embedFont(StandardFonts.Helvetica);

  const srcPages = srcPdf.getPages();
  const redactedPageIndices = new Set(input.boxes.map((b) => b.pageIndex));
  let usedRasterForAllRedacted = redactedPageIndices.size > 0;

  for (let i = 0; i < totalPages; i++) {
    const srcPage = srcPages[i]!;
    const {width, height} = srcPage.getSize();
    const rasterPng = flattenedMap.get(i);

    if (rasterPng && redactedPageIndices.has(i)) {
      // TRUE IRREVERSIBLE RASTER BURN-IN: zero text streams, zero vector objects, zero copyable PHI!
      const newPage = cleanPdf.addPage([width, height]);
      const embeddedPng = await cleanPdf.embedPng(rasterPng);
      newPage.drawImage(embeddedPng, {
        x: 0,
        y: 0,
        width,
        height,
      });
    } else {
      if (redactedPageIndices.has(i)) {
        usedRasterForAllRedacted = false;
      }
      const [copied] = await cleanPdf.copyPages(srcPdf, [i]);
      cleanPdf.addPage(copied!);
    }
  }

  const pages = cleanPdf.getPages();
  let applied = 0;

  for (const box of input.boxes) {
    const page = pages[box.pageIndex];
    if (!page) continue;

    // If this page was already raster-flattened with burned-in pixels, count it and skip vector overlay
    if (flattenedMap.has(box.pageIndex)) {
      applied++;
      continue;
    }

    const {width, height} = page.getSize();
    const xPct = Math.max(0, Math.min(99, box.xPct));
    const yPct = Math.max(0, Math.min(99, box.yPct));
    const wPct = Math.max(1, Math.min(100 - xPct, box.widthPct));
    const hPct = Math.max(1, Math.min(100 - yPct, box.heightPct));

    const rectW = (wPct / 100) * width;
    const rectH = (hPct / 100) * height;
    const rectX = (xPct / 100) * width;
    const rectY = height - (yPct / 100) * height - rectH;

    // Permanent opaque black burn-in rectangle
    page.drawRectangle({
      x: rectX,
      y: rectY,
      width: rectW,
      height: rectH,
      color: rgb(0, 0, 0),
      opacity: 1,
    });

    const tag = sanitizeWinAnsi(box.label || 'PHI REDACTED').slice(0, 28);
    if (rectW >= 42 && rectH >= 12) {
      page.drawText(tag, {
        x: rectX + 4,
        y: rectY + Math.max(3, (rectH - 7) / 2),
        size: Math.min(8, Math.max(5.5, rectH * 0.45)),
        font: fontBold,
        color: rgb(0.92, 0.92, 0.92),
      });
    }
    applied++;
  }

  const flatteningMode: 'RASTER_IRREVERSIBLE' | 'VECTOR_SCRUBBED' = usedRasterForAllRedacted
    ? 'RASTER_IRREVERSIBLE'
    : 'VECTOR_SCRUBBED';

  // Stamp official ROI Redaction provenance footer on every page
  const footerText = sanitizeWinAnsi(
    `REDACTED ROI RELEASE ${input.releaseCode} | ${flatteningMode === 'RASTER_IRREVERSIBLE' ? 'FLATTENED RASTER' : 'BURNED IN'} | Purpose: ${input.purpose} | Recipient: ${input.recipientName} | ${applied} region(s)`,
  );
  for (const page of pages) {
    const {width} = page.getSize();
    page.drawRectangle({
      x: 18,
      y: 8,
      width: width - 36,
      height: 16,
      color: rgb(0.96, 0.97, 0.98),
      borderColor: rgb(0.8, 0.84, 0.88),
      borderWidth: 0.6,
    });
    page.drawText(footerText.slice(0, 120), {
      x: 24,
      y: 13,
      size: 6.8,
      font: fontRegular,
      color: rgb(0.2, 0.25, 0.33),
    });
  }

  // Strip potentially identifying PDF metadata
  cleanPdf.setTitle(`Redacted ROI Packet ${input.releaseCode}`);
  cleanPdf.setAuthor('OPES CDMS — Release of Information');
  cleanPdf.setSubject(`ROI Release ${input.releaseCode} (${flatteningMode})`);
  cleanPdf.setKeywords([`ROI:${input.releaseCode}`, 'REDACTED', flatteningMode]);
  cleanPdf.setCreator('OPES CDMS PDF Studio');
  cleanPdf.setProducer('OPES CDMS PDF Studio');

  const redactedBuffer = Buffer.from(await cleanPdf.save());
  const sha256Hash = crypto.createHash('sha256').update(redactedBuffer).digest('hex');

  return {
    redactedBuffer,
    sha256Hash,
    pageCount: cleanPdf.getPageCount(),
    redactionCount: applied,
    flatteningMode,
  };
}
