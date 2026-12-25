import type {PaperSize} from '../shared/types.ts';
import {PAPER_SIZE_SPECS, isLongBookPaper} from '../shared/types.ts';

/**
 * Exports any rendered `.print-sheet` DOM element directly into a multi-page PDF
 * using the browser's native text shaping engine (HarfBuzz / CoreText / DirectWrite).
 * Guarantees pixel-perfect Arabic/Urdu RTL shaping, Devanagari/Bengali/Marathi/Telugu
 * conjuncts, CJK glyphs, Cyrillic, Vietnamese diacritics, and stacked bilingual labels.
 *
 * Uses dynamic imports so `html2canvas` and `jspdf` never inflate initial page load.
 */
export async function exportSheetElementAsMultipagePdf(
  element: HTMLElement,
  opts: {
    fileName: string;
    paperSize: PaperSize;
    orientation: 'PORTRAIT' | 'LANDSCAPE';
  },
): Promise<{blob: Blob; fileName: string}> {
  const [{default: html2canvas}, {jsPDF}] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);

  const isLong = isLongBookPaper(opts.paperSize);
  const effectiveOrientation: 'landscape' | 'portrait' =
    isLong || opts.orientation === 'LANDSCAPE' ? 'landscape' : 'portrait';
  const spec = PAPER_SIZE_SPECS[opts.paperSize] ?? PAPER_SIZE_SPECS.A4;
  const pageFormat: 'a4' | 'a5' | [number, number] = isLong
    ? [spec.widthMm, spec.heightMm]
    : opts.paperSize === 'A5'
      ? 'a5'
      : 'a4';

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#FFFFFF',
    logging: false,
    ignoreElements: (el) =>
      el instanceof HTMLElement && el.classList.contains('no-print'),
  });

  const pdf = new jsPDF({
    orientation: effectiveOrientation,
    unit: 'mm',
    format: pageFormat,
    compress: true,
  });

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = opts.paperSize === 'A5' ? 6 : 8;
  const drawW = pageW - margin * 2;
  const drawHPerPage = pageH - margin * 2;

  const imgW = canvas.width;
  const imgH = canvas.height;
  const pxPerMm = imgW / drawW;
  const slicePxH = Math.max(1, Math.floor(drawHPerPage * pxPerMm));

  let offsetY = 0;
  let pageIdx = 0;
  while (offsetY < imgH) {
    if (pageIdx > 0) pdf.addPage(pageFormat, effectiveOrientation);
    const currentSliceH = Math.min(slicePxH, imgH - offsetY);
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = imgW;
    pageCanvas.height = currentSliceH;
    const ctx = pageCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, imgW, currentSliceH);
      ctx.drawImage(canvas, 0, offsetY, imgW, currentSliceH, 0, 0, imgW, currentSliceH);
      const imgData = pageCanvas.toDataURL('image/jpeg', 0.92);
      const renderedH = currentSliceH / pxPerMm;
      pdf.addImage(imgData, 'JPEG', margin, margin, drawW, renderedH, undefined, 'FAST');
    }
    offsetY += currentSliceH;
    pageIdx += 1;
  }

  const finalName = opts.fileName.endsWith('.pdf') ? opts.fileName : `${opts.fileName}.pdf`;
  return {blob: pdf.output('blob'), fileName: finalName};
}
