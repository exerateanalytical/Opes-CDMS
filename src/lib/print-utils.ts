import {PAPER_SIZE_SPECS, type PaperSize} from '../shared/types.ts';

const PAGE_STYLE_ID = 'opes-dynamic-page-size';

export function buildCssPageRule(
  paperSize: PaperSize,
  orientation: 'PORTRAIT' | 'LANDSCAPE' = 'PORTRAIT',
): string {
  const spec = PAPER_SIZE_SPECS[paperSize] ?? PAPER_SIZE_SPECS.A4;
  if (spec.forcedLandscape) {
    return `@page { size: ${spec.widthMm}mm ${spec.heightMm}mm; margin: 7mm 8mm 8mm 8mm; }`;
  }
  if (paperSize === 'THERMAL_80' || paperSize === 'THERMAL_58') {
    return `@page { size: ${spec.widthMm}mm ${spec.heightMm}mm; margin: 3mm 3mm 4mm 3mm; }`;
  }
  if (paperSize === 'A6') {
    const orient = orientation === 'LANDSCAPE' ? 'landscape' : 'portrait';
    return `@page { size: A6 ${orient}; margin: 5mm 5mm 6mm 5mm; }`;
  }
  const margin =
    paperSize === 'A5'
      ? '6mm 6mm 7mm 6mm'
      : orientation === 'LANDSCAPE'
        ? '7mm 8mm 8mm 8mm'
        : '11mm 11mm 13mm 11mm';
  const orient = orientation === 'LANDSCAPE' ? 'landscape' : 'portrait';
  return `@page { size: ${paperSize} ${orient}; margin: ${margin}; }`;
}

export function applyPrintPageSize(
  paperSize: PaperSize,
  orientation: 'PORTRAIT' | 'LANDSCAPE' = 'PORTRAIT',
) {
  let styleEl = document.getElementById(PAGE_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = PAGE_STYLE_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `@media print { ${buildCssPageRule(paperSize, orientation)} }`;
}
