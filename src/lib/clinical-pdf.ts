import {jsPDF} from 'jspdf';
import QRCode from 'qrcode';
import type {
  CustomFieldDef,
  DocumentInstance,
  DocumentTemplate,
  HospitalBranding,
  LabResultRow,
  MedicationRow,
  PaperSize,
  TemplateField,
  VitalsData,
} from '../shared/types.ts';
import {
  CUSTOM_FIELDS_KEY,
  DEFAULT_BRANDING,
  DOCUMENT_TYPE_LABELS,
  EXTRA_LINES_KEY,
  PAPER_SIZE_SPECS,
  formatPaperDimensionsLabel,
  isLongBookPaper,
} from '../shared/types.ts';
import {
  ADMISSION_REGISTER_COLUMNS,
  MINSANTE_COL2_ROLLOVER_EXAMPLES,
  MINSANTE_EXPLOITATION_SECTION,
  MINSANTE_GENERAL_PRESENTATION,
  REGISTER_ROWS_PER_PAGE,
  computeRegisterSummary,
  createEmptyAdmissionRow,
  type AdmissionRegisterRow,
  type RegisterColumnSpec,
} from '../shared/admission-register.ts';
import {
  CONSULTATION_REGISTER_COLUMNS,
  CONSULTATION_ROWS_PER_PAGE,
  computeConsultationSummary,
  createEmptyConsultationRow,
  type ConsultationRegisterRow,
} from '../shared/consultation-register.ts';

import {
  formatFormLabel,
  isValidFormLanguage,
  requiresComplexScriptPdf,
  type FormLanguageCode,
} from '../shared/form-languages.ts';
import {exportSheetElementAsMultipagePdf} from './clinical-pdf-snapshot.ts';

export interface ExportClinicalPdfOptions {
  template: DocumentTemplate;
  document?: DocumentInstance | null;
  formData: Record<string, unknown>;
  mode: 'fill' | 'blank';
  branding?: HospitalBranding;
  paperSize?: PaperSize;
  copyLabel?: string;
  primaryLang?: FormLanguageCode;
  secondaryLang?: FormLanguageCode | null;
  sheetElement?: HTMLElement | null;
}

interface LoadedImage {
  dataUrl: string;
  width: number;
  height: number;
}

function hexToRgb(hex: string, fallback: [number, number, number] = [15, 41, 66]): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return fallback;
}

async function loadImageAsPngDataUrl(
  src: string | undefined | null,
  opacity = 1,
  circular = false,
): Promise<LoadedImage | null> {
  if (!src) return null;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = src;
    });

    const natW = img.naturalWidth || 256;
    const natH = img.naturalHeight || 256;
    const maxDim = 900;
    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, w, h);
    if (circular) {
      const size = Math.min(w, h);
      ctx.save();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, size / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
    }
    ctx.globalAlpha = opacity;
    ctx.drawImage(img, 0, 0, w, h);
    if (circular) {
      ctx.restore();
    }

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: w,
      height: h,
    };
  } catch {
    return null;
  }
}

function fitWithin(
  imgW: number,
  imgH: number,
  maxW: number,
  maxH: number,
): {w: number; h: number} {
  if (imgW <= 0 || imgH <= 0) return {w: maxW, h: maxH};
  const ratio = Math.min(maxW / imgW, maxH / imgH);
  return {w: imgW * ratio, h: imgH * ratio};
}

function safeFileName(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function buildContactLines(branding: HospitalBranding): {contact: string; auth: string} {
  const contact = [
    branding.phone ? `Tel: ${branding.phone}` : '',
    branding.emergencyPhone ? `24h Emergency: ${branding.emergencyPhone}` : '',
    branding.email,
    branding.website,
  ]
    .filter(Boolean)
    .join('  ·  ');
  const auth = [
    branding.licenseNumber ? `License No.: ${branding.licenseNumber}` : '',
    branding.authorizationNumber ? `Auth. No.: ${branding.authorizationNumber}` : '',
  ]
    .filter(Boolean)
    .join('  ·  ');
  return {contact, auth};
}

export async function generateClinicalPdfBlob(
  opts: ExportClinicalPdfOptions,
): Promise<{blob: Blob; fileName: string}> {
  const {template, document: doc, formData, mode} = opts;
  const branding: HospitalBranding = opts.branding ?? DEFAULT_BRANDING;
  const isBlank = mode === 'blank';
  const paperSize: PaperSize = opts.paperSize ?? branding.defaultPaperSize ?? 'A4';
  const savedLang =
    formData['__lang'] && typeof formData['__lang'] === 'object'
      ? (formData['__lang'] as {primary?: unknown; secondary?: unknown})
      : null;
  const activePrimaryLang: FormLanguageCode =
    opts.primaryLang && isValidFormLanguage(opts.primaryLang)
      ? opts.primaryLang
      : savedLang && isValidFormLanguage(savedLang.primary)
        ? savedLang.primary
        : 'en';
  const activeSecondaryLang: FormLanguageCode | null =
    opts.secondaryLang !== undefined
      ? opts.secondaryLang && isValidFormLanguage(opts.secondaryLang) && opts.secondaryLang !== activePrimaryLang
        ? opts.secondaryLang
        : null
      : savedLang && isValidFormLanguage(savedLang.secondary) && savedLang.secondary !== activePrimaryLang
        ? savedLang.secondary
        : null;
  const trPdf = (raw: string): string => {
    const {primary, secondary} = formatFormLabel(raw, activePrimaryLang, activeSecondaryLang);
    return secondary ? `${primary} / ${secondary}` : primary;
  };
  const baseFileName = doc?.uid ? `${doc.uid}-${template.code}` : `${template.code}-${mode}-${paperSize}`;
  if (
    opts.sheetElement &&
    requiresComplexScriptPdf(activePrimaryLang, activeSecondaryLang)
  ) {
    return exportSheetElementAsMultipagePdf(opts.sheetElement, {
      fileName: `${safeFileName(baseFileName)}-${activePrimaryLang}${activeSecondaryLang ? `-${activeSecondaryLang}` : ''}.pdf`,
      paperSize,
      orientation: template.orientation,
    });
  }
  const paperSpec = PAPER_SIZE_SPECS[paperSize] ?? PAPER_SIZE_SPECS.A4;
  const isA5 = paperSize === 'A5';
  const isLongPaper = isLongBookPaper(paperSize);
  const isCertificate = template.documentType === 'CERTIFICATE';
  const orientation =
    isLongPaper || template.orientation === 'LANDSCAPE' ? 'landscape' : 'portrait';
  const basePageFormat: 'a4' | 'a5' | [number, number] = isLongPaper
    ? [paperSpec.widthMm, paperSpec.heightMm]
    : isA5
      ? 'a5'
      : 'a4';
  const wideRegisterPageFormat: [number, number] =
    paperSize === 'LONG_4X'
      ? [1188, 210]
      : paperSize === 'LONG_3X'
        ? [891, 210]
        : isA5
          ? [420, 148]
          : [594, 210];
  const wideRegisterDimLabel = `${wideRegisterPageFormat[0]} × ${wideRegisterPageFormat[1]} mm`;

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: basePageFormat,
    compress: true,
  });

  const hasWideRegisterEarly = template.schemaJson.sections.some((sec) =>
    sec.fields.some(
      (f) => f.type === 'admission_register_table' || f.type === 'consultation_register_table',
    ),
  );
  let pageW = pdf.internal.pageSize.getWidth();
  let pageH = pdf.internal.pageSize.getHeight();
  const marginX = isCertificate
    ? isA5
      ? 11.5
      : 15.5
    : hasWideRegisterEarly
      ? isA5
        ? 6
        : 8
      : isA5
        ? 8
        : 11;
  const marginTop = isCertificate
    ? isA5
      ? 11.5
      : 15.5
    : hasWideRegisterEarly
      ? isA5
        ? 6
        : 8
      : isA5
        ? 8
        : 11;
  const footerReserve = isCertificate
    ? isA5
      ? 21
      : 25
    : hasWideRegisterEarly
      ? isA5
        ? 12
        : 14
      : isA5
        ? 16
        : 19;
  let contentW = pageW - marginX * 2;
  let maxY = pageH - footerReserve;

  const primaryRgb = hexToRgb(branding.primaryColor || '#0F2942', [15, 41, 66]);
  const accentRgb = hexToRgb(branding.accentColor || '#0D8A72', [13, 138, 114]);
  const mixWithWhite = (rgb: [number, number, number], whiteRatio: number): [number, number, number] => [
    Math.round(rgb[0] + (255 - rgb[0]) * whiteRatio),
    Math.round(rgb[1] + (255 - rgb[1]) * whiteRatio),
    Math.round(rgb[2] + (255 - rgb[2]) * whiteRatio),
  ];
  const slate900: [number, number, number] = [15, 23, 42];
  const slate700: [number, number, number] = [51, 65, 85];
  const slate600: [number, number, number] = [71, 85, 105];
  const slate500: [number, number, number] = [100, 116, 139];
  const slate400: [number, number, number] = [148, 163, 184];
  const slate300: [number, number, number] = [203, 213, 225];
  const slate200: [number, number, number] = [226, 232, 240];
  const slate50: [number, number, number] = [248, 250, 252];

  const baseFont = isA5 ? 7.3 : 8.3;
  const labelFont = isA5 ? 6.2 : 6.9;
  const smallFont = isA5 ? 5.6 : 6.3;
  const lineH = isA5 ? 3.5 : 4.0;
  const fieldGapX = isA5 ? 2.5 : 3.2;
  const fieldGapY = isA5 ? 2.4 : 2.9;

  const verificationCode =
    doc?.verificationCode ?? `TPL-${template.code}-V${template.currentVersion}`;
  const verifyUrl = `${window.location.origin}/?verify=${encodeURIComponent(verificationCode)}`;

  const logoSrc = branding.logoDataUrl || DEFAULT_BRANDING.logoDataUrl;
  const watermarkSrc = branding.watermarkDataUrl || logoSrc;
  const watermarkOpacity = Math.min(Math.max((branding.watermarkOpacity ?? 7) / 100, 0.02), 0.22);

  // Collect any drawn signature images embedded inside form fields
  const fieldSignatureMap = new Map<string, LoadedImage>();
  const sigEntries: Array<[string, string]> = [];
  if (!isBlank) {
    for (const [k, v] of Object.entries(formData)) {
      if (typeof v === 'string' && v.startsWith('data:image/')) {
        sigEntries.push([k, v]);
      }
    }
  }

  // Preload all visual assets in parallel
  const [logoImg, watermarkImg, sigImg, stampImg, qrDataUrl, loadedFieldSigs] = await Promise.all([
    loadImageAsPngDataUrl(logoSrc, 1, true),
    branding.watermarkEnabled ? loadImageAsPngDataUrl(watermarkSrc, watermarkOpacity, true) : Promise.resolve(null),
    branding.signatureDataUrl ? loadImageAsPngDataUrl(branding.signatureDataUrl, 1, false) : Promise.resolve(null),
    branding.stampDataUrl ? loadImageAsPngDataUrl(branding.stampDataUrl, 1, false) : Promise.resolve(null),
    QRCode.toDataURL(verifyUrl, {
      margin: 1,
      width: 240,
      color: {dark: '#0F2942', light: '#FFFFFF'},
    }).catch(() => ''),
    Promise.all(
      sigEntries.map(async ([k, src]) => [k, await loadImageAsPngDataUrl(src, 1, false)] as const),
    ),
  ]);
  for (const [k, img] of loadedFieldSigs) {
    if (img) fieldSignatureMap.set(k, img);
  }

  const drawCertificateSecurityLayers = () => {
    if (!isCertificate) return;

    const scale = isA5 ? 0.72 : 1;
    const outerInset = 2.6 * scale;
    const secondInset = 4.2 * scale;
    const railMid = 6.8 * scale;
    const innerAccentInset = 9.4 * scale;
    const innerHairInset = 10.6 * scale;

    const primarySoft = mixWithWhite(primaryRgb, 0.91);
    const accentSoft = mixWithWhite(accentRgb, 0.91);
    const primaryRosette = mixWithWhite(primaryRgb, 0.87);
    const accentRosette = mixWithWhite(accentRgb, 0.87);
    const hatchInk = mixWithWhite(primaryRgb, 0.92);
    const railPrimary = mixWithWhite(primaryRgb, 0.52);
    const railAccent = mixWithWhite(accentRgb, 0.48);

    const strokePolyline = (pts: Array<[number, number]>, close = false) => {
      if (pts.length < 2) return;
      pdf.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i += 1) {
        pdf.lineTo(pts[i][0], pts[i][1]);
      }
      if (close) pdf.close();
      pdf.stroke();
    };

    const drawRosette = (
      cx: number,
      cy: number,
      outerR: number,
      amp: number,
      petals: number,
      phase: number,
      samples = 96,
    ) => {
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= samples; i += 1) {
        const theta = (i / samples) * Math.PI * 2;
        const r = outerR + Math.sin(theta * petals + phase) * amp;
        pts.push([cx + Math.cos(theta) * r, cy + Math.sin(theta) * r]);
      }
      strokePolyline(pts, true);
    };

    // Layer 1: Subtle micro-hatch top/bottom anti-copy tint rails
    pdf.setDrawColor(...hatchInk);
    pdf.setLineWidth(0.12);
    const bandTopY = secondInset;
    const bandH = innerAccentInset - secondInset;
    for (let x = secondInset; x < pageW - secondInset + bandH; x += 2.6 * scale) {
      pdf.line(Math.max(secondInset, x - bandH), bandTopY + bandH, Math.min(pageW - secondInset, x), bandTopY);
      const botY = pageH - innerAccentInset;
      pdf.line(Math.max(secondInset, x - bandH), botY + bandH, Math.min(pageW - secondInset, x), botY);
    }

    // Layer 2: Multi-band subtle guilloché interference waves across sheet body
    pdf.setLineWidth(0.18);
    const bandFractions = [0.16, 0.27, 0.39, 0.50, 0.62, 0.74, 0.85];
    bandFractions.forEach((frac, bi) => {
      const yc = pageH * frac;
      for (let i = 0; i < 4; i += 1) {
        const pts: Array<[number, number]> = [];
        const samples = 90;
        const amp = (4.6 + (i % 2) * 1.9) * scale;
        const cycles = 3.5 + (bi % 2) * 0.5;
        const phase = i * 0.9 + bi * 0.4;
        for (let s = 0; s <= samples; s += 1) {
          const t = s / samples;
          const x = innerHairInset + t * (pageW - innerHairInset * 2);
          const y = yc + (i - 1.5) * 2.1 * scale + Math.sin(t * cycles * Math.PI * 2 + phase) * amp;
          pts.push([x, y]);
        }
        pdf.setDrawColor(...(i % 2 === 0 ? primarySoft : accentSoft));
        strokePolyline(pts);
      }
    });

    // Layer 3: Centered concentric lathe-work security rosette behind watermark
    const cx = pageW / 2;
    const cy = pageH / 2;
    pdf.setLineWidth(0.2);
    pdf.setDrawColor(...primaryRosette);
    drawRosette(cx, cy, 48 * scale, 4.8 * scale, 18, 0, 120);
    pdf.setDrawColor(...accentRosette);
    drawRosette(cx, cy, 48 * scale, 4.8 * scale, 18, Math.PI / 18, 120);
    pdf.setDrawColor(...primaryRosette);
    drawRosette(cx, cy, 40 * scale, 3.1 * scale, 24, 0, 120);
    pdf.setDrawColor(...accentRosette);
    drawRosette(cx, cy, 33 * scale, 2.0 * scale, 12, Math.PI / 12, 96);

    pdf.setDrawColor(...primaryRosette);
    pdf.setLineWidth(0.18);
    pdf.circle(cx, cy, 53.5 * scale, 'S');
    pdf.setDrawColor(...accentRosette);
    pdf.circle(cx, cy, 29.5 * scale, 'S');

    // Layer 4: Interlocking triple security border frame
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.62);
    pdf.rect(outerInset, outerInset, pageW - outerInset * 2, pageH - outerInset * 2, 'S');
    pdf.setDrawColor(...mixWithWhite(primaryRgb, 0.35));
    pdf.setLineWidth(0.22);
    pdf.rect(secondInset, secondInset, pageW - secondInset * 2, pageH - secondInset * 2, 'S');
    pdf.setDrawColor(...mixWithWhite(accentRgb, 0.28));
    pdf.setLineWidth(0.28);
    pdf.rect(innerAccentInset, innerAccentInset, pageW - innerAccentInset * 2, pageH - innerAccentInset * 2, 'S');
    pdf.setDrawColor(...mixWithWhite(primaryRgb, 0.55));
    pdf.setLineWidth(0.16);
    pdf.rect(innerHairInset, innerHairInset, pageW - innerHairInset * 2, pageH - innerHairInset * 2, 'S');

    // Woven 3-strand sinusoidal guilloché border rails (all 4 sides)
    pdf.setLineWidth(0.16);
    const waveAmp = 1.35 * scale;
    const hSamples = 140;
    const vSamples = 160;
    const hCycles = orientation === 'landscape' ? 32 : 24;
    const vCycles = orientation === 'landscape' ? 22 : 34;

    for (let strand = 0; strand < 3; strand += 1) {
      const phase = strand * ((Math.PI * 2) / 3);
      pdf.setDrawColor(...(strand === 1 ? railAccent : railPrimary));

      const topPts: Array<[number, number]> = [];
      const botPts: Array<[number, number]> = [];
      for (let s = 0; s <= hSamples; s += 1) {
        const t = s / hSamples;
        const x = secondInset + t * (pageW - secondInset * 2);
        const offset = Math.sin(t * hCycles * Math.PI * 2 + phase) * waveAmp;
        topPts.push([x, railMid + offset]);
        botPts.push([x, pageH - railMid + offset]);
      }
      strokePolyline(topPts);
      strokePolyline(botPts);

      const leftPts: Array<[number, number]> = [];
      const rightPts: Array<[number, number]> = [];
      for (let s = 0; s <= vSamples; s += 1) {
        const t = s / vSamples;
        const y = secondInset + t * (pageH - secondInset * 2);
        const offset = Math.sin(t * vCycles * Math.PI * 2 + phase) * waveAmp;
        leftPts.push([railMid + offset, y]);
        rightPts.push([pageW - railMid + offset, y]);
      }
      strokePolyline(leftPts);
      strokePolyline(rightPts);
    }

    // Layer 5: 4 white-backed engraved spirograph corner rosettes
    const corners: Array<[number, number]> = [
      [railMid, railMid],
      [pageW - railMid, railMid],
      [railMid, pageH - railMid],
      [pageW - railMid, pageH - railMid],
    ];
    for (const [rx, ry] of corners) {
      pdf.setFillColor(255, 255, 255);
      pdf.setDrawColor(...primaryRgb);
      pdf.setLineWidth(0.32);
      pdf.circle(rx, ry, 4.7 * scale, 'FD');

      pdf.setLineWidth(0.18);
      pdf.setDrawColor(...mixWithWhite(primaryRgb, 0.2));
      drawRosette(rx, ry, 3.8 * scale, 1.15 * scale, 10, 0, 64);
      pdf.setDrawColor(...mixWithWhite(accentRgb, 0.15));
      drawRosette(rx, ry, 3.8 * scale, 1.15 * scale, 10, Math.PI / 10, 64);
      pdf.setDrawColor(...primaryRgb);
      drawRosette(rx, ry, 2.0 * scale, 0.5 * scale, 6, 0, 48);

      pdf.setFillColor(...primaryRgb);
      pdf.circle(rx, ry, 0.62 * scale, 'F');
    }

    // Layer 6: Repeating microprint security text rails (top & bottom)
    const microTextRaw = `OFFICIAL CERTIFIED RECORD · ${branding.hospitalName.toUpperCase()} · ${verificationCode} · VERIFY VIA QR · OPES HEALTH SYSTEMS · `.repeat(4);
    pdf.setFont('courier', 'normal');
    pdf.setFontSize(isA5 ? 2.6 : 3.1);
    pdf.setTextColor(...mixWithWhite(primaryRgb, 0.36));
    const microMaxW = pageW - innerHairInset * 2 - 4;
    const microLine = (pdf.splitTextToSize(microTextRaw, microMaxW)[0] ?? microTextRaw.slice(0, 120)) as string;
    pdf.text(microLine, pageW / 2, innerHairInset + (isA5 ? 1.5 : 1.9), {align: 'center'});
    pdf.text(microLine, pageW / 2, pageH - innerHairInset - (isA5 ? 0.65 : 0.8), {align: 'center'});
  };

  const drawWatermark = () => {
    if (!watermarkImg) return;
    const target = isA5 ? 64 : 96;
    const fitted = fitWithin(watermarkImg.width, watermarkImg.height, target, target);
    const x = (pageW - fitted.w) / 2;
    const y = (pageH - fitted.h) / 2;
    try {
      pdf.addImage(watermarkImg.dataUrl, 'PNG', x, y, fitted.w, fitted.h, undefined, 'FAST');
    } catch {
      // Ignore if image fails to embed
    }
  };

  let cursorY = marginTop;
  let pageNumber = 1;

  const drawContinuationHeader = () => {
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.45);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(smallFont + 0.6);
    pdf.setTextColor(...primaryRgb);
    pdf.text(branding.hospitalName.toUpperCase(), marginX, marginTop + 3);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(...slate600);
    const rightTxt = `${template.title}  ·  ${template.code}  ·  ${verificationCode}`;
    pdf.text(pdf.splitTextToSize(rightTxt, contentW * 0.62)[0] ?? rightTxt, pageW - marginX, marginTop + 3, {
      align: 'right',
    });
    pdf.line(marginX, marginTop + 4.8, pageW - marginX, marginTop + 4.8);
    cursorY = marginTop + 9;
  };

  const startNewPage = (customFormat?: [number, number]) => {
    pdf.addPage(customFormat ?? basePageFormat, customFormat ? 'landscape' : orientation);
    pageW = pdf.internal.pageSize.getWidth();
    pageH = pdf.internal.pageSize.getHeight();
    contentW = pageW - marginX * 2;
    maxY = pageH - footerReserve;
    pageNumber += 1;
    drawCertificateSecurityLayers();
    drawWatermark();
    drawContinuationHeader();
  };

  const ensureSpace = (needed: number) => {
    if (cursorY + needed > maxY) {
      startNewPage();
    }
  };

  // First page security layers & watermark
  drawCertificateSecurityLayers();
  drawWatermark();

  // ---- LETTERHEAD & TWO-TIER RESPONSIVE FORM HEADER ----
  const {contact: contactLine, auth: authLine} = buildContactLines(branding);
  const metaParts = [
    template.code,
    DOCUMENT_TYPE_LABELS[template.documentType],
    `Template v${template.currentVersion}`,
    formatPaperDimensionsLabel(paperSize, orientation === 'landscape' ? 'LANDSCAPE' : 'PORTRAIT'),
    doc ? `Rev v${doc.versionNumber}` : null,
    isBlank ? 'Blank Print Copy' : null,
  ].filter(Boolean) as string[];
  const metaString = metaParts.join('  ·  ');

  const drawTitleBand = (showQrInline: boolean) => {
    pdf.setDrawColor(...slate200);
    pdf.setLineWidth(0.25);
    pdf.line(marginX, cursorY, pageW - marginX, cursorY);
    cursorY += isA5 ? 3 : 3.6;

    const qrSize = isA5 ? 13 : 16;
    const textMaxW = showQrInline ? contentW - qrSize - 6 : contentW;

    const titleFont = isA5 ? 10.5 : 13;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(titleFont);
    pdf.setTextColor(...primaryRgb);
    const titleLines = pdf.splitTextToSize(trPdf(template.title), textMaxW) as string[];
    pdf.text(titleLines, marginX, cursorY + titleFont * 0.34);

    let localY = cursorY + titleLines.length * (titleFont * 0.42) + 1;

    const bannerText =
      template.schemaJson.hospitalBanner ??
      `${DOCUMENT_TYPE_LABELS[template.documentType]} · Official Clinical Record`;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 6.5 : 7.5);
    pdf.setTextColor(...slate600);
    const bannerLines = pdf.splitTextToSize(bannerText, textMaxW) as string[];
    pdf.text(bannerLines, marginX, localY + 1.5);
    localY += bannerLines.length * 3.1 + 1.2;

    pdf.setFont('courier', 'bold');
    pdf.setFontSize(smallFont);
    pdf.setTextColor(...primaryRgb);
    const metaLines = pdf.splitTextToSize(metaString, textMaxW) as string[];
    pdf.text(metaLines, marginX, localY + 1.2);
    localY += metaLines.length * 2.8 + 1.2;

    if (showQrInline && qrDataUrl) {
      const qrX = pageW - marginX - qrSize;
      const qrY = cursorY - 0.5;
      pdf.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
      pdf.setFont('courier', 'normal');
      pdf.setFontSize(isA5 ? 4.8 : 5.3);
      pdf.setTextColor(...slate600);
      pdf.text(verificationCode, qrX + qrSize / 2, qrY + qrSize + 2.3, {align: 'center'});
      localY = Math.max(localY, qrY + qrSize + 3.2);
    }

    cursorY = localY + 1;
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.55);
    pdf.line(marginX, cursorY, pageW - marginX, cursorY);
    cursorY += isA5 ? 4 : 5;
  };

  if (hasWideRegisterEarly) {
    // Sleek compact institutional verification bar so the framed MINSANTE Cover Sheet owns Page 1 cleanly in A4 Landscape
    const logoSize = isA5 ? 9 : 11;
    const qrSize = isA5 ? 10 : 12;
    let textX = marginX;
    if (logoImg) {
      const f = fitWithin(logoImg.width, logoImg.height, logoSize, logoSize);
      pdf.addImage(logoImg.dataUrl, 'PNG', marginX, cursorY, f.w, f.h);
      textX = marginX + f.w + 2.5;
    }
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 7.5 : 8.8);
    pdf.setTextColor(...primaryRgb);
    pdf.text(branding.hospitalName.toUpperCase(), textX, cursorY + 4.2);
    pdf.setFont('courier', 'normal');
    pdf.setFontSize(isA5 ? 5.2 : 6.2);
    pdf.setTextColor(...slate600);
    pdf.text(
      `${template.code}  ·  ${formatPaperDimensionsLabel(paperSize, 'LANDSCAPE')}  ·  v${template.currentVersion}${isBlank ? '  ·  Blank Print Copy' : ''}`,
      textX,
      cursorY + 8.4,
    );
    if (qrDataUrl) {
      const qrX = pageW - marginX - qrSize;
      pdf.addImage(qrDataUrl, 'PNG', qrX, cursorY, qrSize, qrSize);
      pdf.setFont('courier', 'bold');
      pdf.setFontSize(isA5 ? 4.6 : 5.4);
      pdf.setTextColor(...primaryRgb);
      pdf.text(verificationCode, qrX - 2, cursorY + 6.5, {align: 'right'});
    }
    cursorY += Math.max(logoSize, qrSize) + 2.5;
  } else if (branding.headerLayout === 'CENTERED') {
    const logoSize = isA5 ? 14 : 18;
    if (logoImg) {
      const f = fitWithin(logoImg.width, logoImg.height, logoSize, logoSize);
      pdf.addImage(logoImg.dataUrl, 'PNG', (pageW - f.w) / 2, cursorY, f.w, f.h);
      cursorY += f.h + 2.5;
    }
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 8.5 : 10);
    pdf.setTextColor(...primaryRgb);
    pdf.text(branding.hospitalName.toUpperCase(), pageW / 2, cursorY + 2, {align: 'center'});
    cursorY += 4.2;

    if (branding.tagline) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(isA5 ? 6 : 7);
      pdf.setTextColor(...slate500);
      pdf.text(branding.tagline, pageW / 2, cursorY + 1.4, {align: 'center'});
      cursorY += 3.2;
    }
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 5.6 : 6.4);
    pdf.setTextColor(...slate600);
    for (const line of [branding.address, contactLine].filter(Boolean)) {
      const wrapped = pdf.splitTextToSize(line, contentW * 0.92) as string[];
      pdf.text(wrapped, pageW / 2, cursorY + 1.2, {align: 'center'});
      cursorY += wrapped.length * 2.8;
    }
    if (authLine) {
      pdf.setFont('courier', 'bold');
      pdf.setFontSize(isA5 ? 5.4 : 6.2);
      pdf.setTextColor(...primaryRgb);
      pdf.text(authLine, pageW / 2, cursorY + 1.4, {align: 'center'});
      cursorY += 3.2;
    }
    cursorY += 1;
    drawTitleBand(true);
  } else if (branding.headerLayout === 'MINIMAL') {
    const logoSize = isA5 ? 10 : 12.5;
    const qrSize = isA5 ? 12 : 15;
    let textX = marginX;
    if (logoImg) {
      const f = fitWithin(logoImg.width, logoImg.height, logoSize, logoSize);
      pdf.addImage(logoImg.dataUrl, 'PNG', marginX, cursorY, f.w, f.h);
      textX = marginX + f.w + 3;
    }
    const maxInfoW = pageW - marginX - qrSize - 6 - textX;
    let infoY = cursorY + 2.6;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 7.5 : 8.5);
    pdf.setTextColor(...primaryRgb);
    pdf.text(branding.hospitalName.toUpperCase(), textX, infoY);
    infoY += 3.0;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 5.3 : 6.0);
    pdf.setTextColor(...slate600);
    for (const line of [branding.address, contactLine].filter(Boolean)) {
      const wLines = pdf.splitTextToSize(line, maxInfoW) as string[];
      pdf.text(wLines, textX, infoY);
      infoY += wLines.length * 2.5;
    }
    if (authLine) {
      pdf.setFont('courier', 'bold');
      pdf.setTextColor(...primaryRgb);
      pdf.text(pdf.splitTextToSize(authLine, maxInfoW) as string[], textX, infoY);
      infoY += 2.6;
    }
    let qrEnd = cursorY;
    if (qrDataUrl) {
      pdf.addImage(qrDataUrl, 'PNG', pageW - marginX - qrSize, cursorY, qrSize, qrSize);
      pdf.setFont('courier', 'normal');
      pdf.setFontSize(isA5 ? 4.6 : 5.2);
      pdf.setTextColor(...slate600);
      pdf.text(verificationCode, pageW - marginX - qrSize / 2, cursorY + qrSize + 2.2, {align: 'center'});
      qrEnd = cursorY + qrSize + 3.2;
    }
    cursorY = Math.max(infoY, qrEnd, cursorY + logoSize) + 1.5;
    drawTitleBand(false);
  } else {
    // CLASSIC
    const logoSize = isA5 ? 14 : 18;
    const qrSize = isA5 ? 14 : 18;
    let textX = marginX;
    if (logoImg) {
      const f = fitWithin(logoImg.width, logoImg.height, logoSize, logoSize);
      pdf.addImage(logoImg.dataUrl, 'PNG', marginX, cursorY, f.w, f.h);
      textX = marginX + f.w + 3.5;
    }
    const maxInfoW = pageW - marginX - qrSize - 8 - textX;
    let infoY = cursorY + 3.2;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 8.2 : 9.8);
    pdf.setTextColor(...primaryRgb);
    const nameLines = pdf.splitTextToSize(branding.hospitalName.toUpperCase(), maxInfoW) as string[];
    pdf.text(nameLines, textX, infoY);
    infoY += nameLines.length * (isA5 ? 3.2 : 3.8);

    if (branding.tagline) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(isA5 ? 5.8 : 6.7);
      pdf.setTextColor(...slate500);
      const tLines = pdf.splitTextToSize(branding.tagline, maxInfoW) as string[];
      pdf.text(tLines, textX, infoY);
      infoY += tLines.length * 2.8;
    }
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 5.4 : 6.3);
    pdf.setTextColor(...slate600);
    for (const line of [branding.address, contactLine].filter(Boolean)) {
      const wLines = pdf.splitTextToSize(line, maxInfoW) as string[];
      pdf.text(wLines, textX, infoY);
      infoY += wLines.length * 2.65;
    }
    if (authLine) {
      pdf.setFont('courier', 'bold');
      pdf.setFontSize(isA5 ? 5.2 : 6.1);
      pdf.setTextColor(...primaryRgb);
      const aLines = pdf.splitTextToSize(authLine, maxInfoW) as string[];
      pdf.text(aLines, textX, infoY);
      infoY += aLines.length * 2.7;
    }

    let qrEnd = cursorY;
    if (qrDataUrl) {
      const qrX = pageW - marginX - qrSize;
      pdf.addImage(qrDataUrl, 'PNG', qrX, cursorY, qrSize, qrSize);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isA5 ? 4.4 : 5.0);
      pdf.setTextColor(...slate500);
      pdf.text('SCAN TO VERIFY', qrX + qrSize / 2, cursorY + qrSize + 2.4, {align: 'center'});
      pdf.setFont('courier', 'bold');
      pdf.setFontSize(isA5 ? 4.6 : 5.3);
      pdf.setTextColor(...primaryRgb);
      pdf.text(verificationCode, qrX + qrSize / 2, cursorY + qrSize + 4.6, {align: 'center'});
      qrEnd = cursorY + qrSize + 5.6;
    }

    cursorY = Math.max(infoY, qrEnd, cursorY + logoSize) + 2;
    drawTitleBand(false);
  }

  // ---- HELPER MAPS FOR CUSTOM FIELDS & EXTRA LINES ----
  const customFields: CustomFieldDef[] = Array.isArray(formData[CUSTOM_FIELDS_KEY])
    ? (formData[CUSTOM_FIELDS_KEY] as CustomFieldDef[])
    : [];
  const extraLinesMap: Record<string, number> =
    formData[EXTRA_LINES_KEY] && typeof formData[EXTRA_LINES_KEY] === 'object'
      ? (formData[EXTRA_LINES_KEY] as Record<string, number>)
      : {};
  const getExtraLines = (key: string) => {
    const v = extraLinesMap[key];
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  };

  // ---- FIELD HEIGHT ESTIMATION & DRAWING ----
  const drawCheckboxSquare = (x: number, y: number, size: number, checked: boolean) => {
    pdf.setDrawColor(...slate700);
    pdf.setLineWidth(0.28);
    pdf.rect(x, y, size, size);
    if (checked) {
      pdf.setDrawColor(...primaryRgb);
      pdf.setLineWidth(0.5);
      pdf.line(x + size * 0.2, y + size * 0.55, x + size * 0.42, y + size * 0.8);
      pdf.line(x + size * 0.42, y + size * 0.8, x + size * 0.82, y + size * 0.22);
    }
  };

  const measureFieldHeight = (field: TemplateField, width: number): number => {
    const rawVal = formData[field.key];
    const lblH = field.type === 'checkbox' || field.type === 'checklist_row' ? 0 : labelFont * 0.45 + 1.4;

    if (field.type === 'vitals_grid') {
      const boxH = isA5 ? 10.5 : 12;
      return lblH + boxH * 2 + 2;
    }
    if (field.type === 'medication_table' || field.type === 'lab_grid' || field.type === 'items_table') {
      const rowsArr = Array.isArray(rawVal) ? rawVal : [];
      const rowCount = rowsArr.length > 0 ? rowsArr.length : isBlank ? 6 : 3;
      const headH = isA5 ? 5.5 : 6.5;
      const rowH = isA5 ? 5.8 : 6.8;
      return lblH + headH + rowCount * rowH + 1;
    }
    if (field.type === 'admission_register_table' || field.type === 'consultation_register_table') {
      return 36;
    }
    if (field.type === 'checklist_row') {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(baseFont - 0.3);
      const lines = pdf.splitTextToSize(trPdf(field.label), width - 30) as string[];
      return Math.max(isA5 ? 6.5 : 7.5, lines.length * lineH + 2.5);
    }
    if (field.type === 'checkbox') {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(baseFont - 0.3);
      const lines = pdf.splitTextToSize(trPdf(field.label), width - 6) as string[];
      return Math.max(isA5 ? 4.8 : 5.6, lines.length * (lineH - 0.2) + 1.2);
    }
    if (field.type === 'radio') {
      const optsText = (field.options ?? []).map((o) => trPdf(o)).join('     ');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(baseFont - 0.5);
      const lines = pdf.splitTextToSize(optsText, width - 2) as string[];
      return lblH + Math.max(1, lines.length) * (isA5 ? 4.4 : 5.0) + 1.2;
    }
    if (field.type === 'signature') {
      return lblH + (isA5 ? 13 : 16);
    }
    if (field.type === 'textarea') {
      const extra = getExtraLines(field.key);
      const baseRows = Math.max((field.rows ?? 3) + extra, 1);
      if (isBlank) {
        return lblH + baseRows * (isA5 ? 4.5 : 5.4) + 1.2;
      }
      const valStr = String(rawVal ?? '');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(baseFont - 0.2);
      const lines = valStr ? (pdf.splitTextToSize(valStr, width - 4) as string[]) : [];
      const drawnLines = Math.max(baseRows, lines.length);
      return lblH + drawnLines * (isA5 ? 3.9 : 4.5) + 3.2;
    }
    if (isBlank && field.type === 'select' && field.options?.length) {
      const optsStr = field.options.map((o) => `[ ] ${o}`).join('   ');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(smallFont);
      const lines = pdf.splitTextToSize(optsStr, width - 1) as string[];
      return lblH + Math.max(1, lines.length) * 3.1 + 1.5;
    }
    // Single-line text / date / time / number / filled select
    return lblH + (isA5 ? 6.2 : 7.2);
  };

  const drawField = (field: TemplateField, x: number, y: number, width: number, allowTableBreak = false): number | void => {
    const rawVal = formData[field.key];
    const hideStandaloneLabel = field.type === 'checkbox' || field.type === 'checklist_row';
    let fy = y;

    if (!hideStandaloneLabel) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(labelFont);
      pdf.setTextColor(...slate700);
      const tLabel = trPdf(field.label);
      const lbl = field.required ? `${tLabel} *` : tLabel;
      const truncated = pdf.splitTextToSize(lbl, width)[0] ?? lbl;
      pdf.text(truncated, x, fy + labelFont * 0.34);
      fy += labelFont * 0.45 + 1.4;
    }

    if (field.type === 'vitals_grid') {
      const vitals = (rawVal as VitalsData | undefined) ?? {};
      const items: Array<{key: keyof VitalsData; label: string; unit: string}> = [
        {key: 'bp', label: 'BP', unit: 'mmHg'},
        {key: 'hr', label: 'Heart Rate', unit: 'bpm'},
        {key: 'rr', label: 'Resp. Rate', unit: '/min'},
        {key: 'temp', label: 'Temp', unit: '°C'},
        {key: 'spo2', label: 'SpO2', unit: '%'},
        {key: 'pain', label: 'Pain (0-10)', unit: 'score'},
        {key: 'weight', label: 'Weight', unit: 'kg'},
        {key: 'height', label: 'Height', unit: 'cm'},
      ];
      const cellW = (width - 6) / 4;
      const cellH = isA5 ? 10.5 : 12;
      items.forEach((item, idx) => {
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        const cx = x + col * (cellW + 2);
        const cy = fy + row * (cellH + 1.5);
        pdf.setFillColor(255, 255, 255);
        pdf.setDrawColor(...slate300);
        pdf.setLineWidth(0.25);
        pdf.rect(cx, cy, cellW, cellH);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(smallFont - 0.3);
        pdf.setTextColor(...slate500);
        pdf.text(item.label, cx + 1.6, cy + 3.2);
        pdf.setFont('courier', 'normal');
        pdf.setFontSize(smallFont - 0.6);
        pdf.setTextColor(...slate400);
        pdf.text(item.unit, cx + cellW - 1.4, cy + 3.2, {align: 'right'});
        if (isBlank) {
          pdf.setDrawColor(...slate400);
          pdf.setLineDashPattern([0.8, 0.8], 0);
          pdf.line(cx + 1.6, cy + cellH - 2.3, cx + cellW - 1.6, cy + cellH - 2.3);
          pdf.setLineDashPattern([], 0);
        } else {
          pdf.setFont('courier', 'bold');
          pdf.setFontSize(baseFont);
          pdf.setTextColor(...slate900);
          pdf.text(String(vitals[item.key] ?? '—'), cx + 1.6, cy + cellH - 2.4);
        }
      });
      return;
    }

      const drawTableHeader = (
        hy: number,
        headLabels: string[],
        fracs: number[],
        headH: number,
      ) => {
        pdf.setFillColor(...slate50);
        pdf.setDrawColor(...slate300);
        pdf.setLineWidth(0.25);
        pdf.rect(x, hy, width, headH, 'FD');
        let hcx = x;
        headLabels.forEach((h, i) => {
          const cw = width * fracs[i];
          if (i > 0) pdf.line(hcx, hy, hcx, hy + headH);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(smallFont - 0.1);
          pdf.setTextColor(...slate700);
          const hTxt = pdf.splitTextToSize(h, cw - 2.2)[0] ?? h;
          pdf.text(hTxt, hcx + 1.4, hy + headH / 2 + 1);
          hcx += cw;
        });
      };

      const renderPaginatedTable = (
        headLabels: string[],
        fracs: number[],
        headH: number,
        rowH: number,
        rowCells: Array<Array<{text: string; mono?: boolean}>>,
      ): number => {
        if (allowTableBreak && fy + headH + rowH > maxY) {
          startNewPage();
          fy = cursorY;
        }
        drawTableHeader(fy, headLabels, fracs, headH);
        fy += headH;

        for (let rIdx = 0; rIdx < rowCells.length; rIdx += 1) {
          if (allowTableBreak && fy + rowH > maxY) {
            startNewPage();
            fy = cursorY;
            drawTableHeader(fy, headLabels, fracs, headH);
            fy += headH;
          }
          const cells = rowCells[rIdx];
          pdf.setDrawColor(...slate200);
          pdf.rect(x, fy, width, rowH);
          let rcx = x;
          cells.forEach((cell, i) => {
            const cw = width * fracs[i];
            if (i > 0) pdf.line(rcx, fy, rcx, fy + rowH);
            if (!isBlank && cell.text) {
              pdf.setFont(cell.mono ? 'courier' : 'helvetica', cell.mono ? 'bold' : 'normal');
              pdf.setFontSize(smallFont + 0.3);
              pdf.setTextColor(...slate900);
              const txt = pdf.splitTextToSize(cell.text, cw - 2.4)[0] ?? '';
              pdf.text(txt, rcx + 1.3, fy + rowH / 2 + 1);
            }
            rcx += cw;
          });
          fy += rowH;
        }
        return fy;
      };

    if (field.type === 'medication_table') {
      const existing = Array.isArray(rawVal) ? (rawVal as MedicationRow[]) : [];
      const rows =
        existing.length > 0
          ? existing
          : Array.from({length: isBlank ? 6 : 3}, () => ({
              medication: '',
              dose: '',
              route: '',
              frequency: '',
              instructions: '',
            }));
      const cols: Array<{key: keyof MedicationRow; label: string; frac: number}> = [
        {key: 'medication', label: 'Medication / Vaccine', frac: 0.27},
        {key: 'dose', label: 'Dose / Strength', frac: 0.14},
        {key: 'route', label: 'Route', frac: 0.11},
        {key: 'frequency', label: 'Frequency', frac: 0.14},
        {key: 'instructions', label: 'Instructions / Lot / Notes', frac: 0.34},
      ];
      const headH = isA5 ? 5.5 : 6.5;
      const rowH = isA5 ? 5.8 : 6.8;
      return renderPaginatedTable(
        cols.map((c) => c.label),
        cols.map((c) => c.frac),
        headH,
        rowH,
        rows.map((row) => cols.map((col) => ({text: String(row[col.key] ?? '')}))),
      );
    }

    if (field.type === 'lab_grid') {
      const existing = Array.isArray(rawVal) ? (rawVal as LabResultRow[]) : [];
      const rows =
        existing.length > 0
          ? existing
          : Array.from({length: isBlank ? 6 : 3}, () => ({
              testName: '',
              result: '',
              unit: '',
              referenceRange: '',
              flag: '',
            }));
      const cols: Array<{key: keyof LabResultRow; label: string; frac: number}> = [
        {key: 'testName', label: 'Analyte / Test', frac: 0.32},
        {key: 'result', label: 'Result', frac: 0.18},
        {key: 'unit', label: 'Unit', frac: 0.14},
        {key: 'referenceRange', label: 'Reference Range', frac: 0.22},
        {key: 'flag', label: 'Flag', frac: 0.14},
      ];
      const headH = isA5 ? 5.5 : 6.5;
      const rowH = isA5 ? 5.8 : 6.8;
      return renderPaginatedTable(
        cols.map((c) => c.label),
        cols.map((c) => c.frac),
        headH,
        rowH,
        rows.map((row) =>
          cols.map((col) => ({text: String(row[col.key] ?? ''), mono: col.key === 'result'})),
        ),
      );
    }

    if (field.type === 'items_table') {
      const headers =
        field.tableHeaders && field.tableHeaders.length === 5
          ? field.tableHeaders
          : ['Code / Ref', 'Description', 'Unit / Spec', 'Qty / Value', 'Remarks / Status'];
      const colKeys = ['col0', 'col1', 'col2', 'col3', 'col4'] as const;
      const fracs = [0.16, 0.30, 0.16, 0.14, 0.24];
      const existing = Array.isArray(rawVal) ? (rawVal as Array<Record<string, string>>) : [];
      const rows =
        existing.length > 0
          ? existing
          : Array.from({length: isBlank ? 6 : 3}, () => ({
              col0: '',
              col1: '',
              col2: '',
              col3: '',
              col4: '',
            }));
      const headH = isA5 ? 5.5 : 6.5;
      const rowH = isA5 ? 5.8 : 6.8;
      return renderPaginatedTable(
        headers,
        fracs,
        headH,
        rowH,
        rows.map((row) => colKeys.map((ck) => ({text: String(row[ck] ?? '')}))),
      );
    }

    if (field.type === 'admission_register_table') {
      const rawRows = Array.isArray(rawVal) ? (rawVal as Array<Record<string, unknown>>) : [];
      const regRows: AdmissionRegisterRow[] =
        isBlank
          ? Array.from({length: REGISTER_ROWS_PER_PAGE}, () => createEmptyAdmissionRow())
          : rawRows.length > 0
            ? rawRows.map((item) => {
                const base = createEmptyAdmissionRow();
                for (const col of ADMISSION_REGISTER_COLUMNS) {
                  const v = item?.[col.key];
                  if (v !== undefined && v !== null) base[col.key] = String(v);
                }
                return base;
              })
            : Array.from({length: 8}, (_, idx) => createEmptyAdmissionRow(idx + 1));

      const drawUnified24ColTablePdf = (
        cols: RegisterColumnSpec[],
        bannerText: string,
        rowsToDraw: AdmissionRegisterRow[],
        renderAsBlank: boolean,
        startYOverride?: number,
      ): number => {
        let localFy = startYOverride ?? fy;
        const tableW = contentW;
        const tableX = marginX;
        const totalWeight = cols.reduce((acc, c) => acc + c.pdfWeight, 0);
        const rowNumW = isA5 ? 6.0 : 8.0;
        const dataW = tableW - rowNumW;
        const colWidths = cols.map((c) => (c.pdfWeight / totalWeight) * dataW);
        const bannerH = isA5 ? 4.4 : 5.0;
        const titleHeadH = isA5 ? 27.5 : 39.5;
        const numHeadH = isA5 ? 3.5 : 4.2;
        const rowH = renderAsBlank ? (isA5 ? 4.8 : 6.9) : (isA5 ? 4.6 : 6.6);
        const redInk: [number, number, number] = [185, 28, 28];

        // Helper: draws vertical bottom-to-top (angle: 90) stacked lines inside a column cell
        const drawVerticalLines = (
          centerX: number,
          anchorY: number,
          vAlign: 'bottom' | 'center' | 'top',
          lines: Array<{text: string; style: 'normal' | 'bold' | 'italic'; size: number; color: [number, number, number]}>,
          lineStep: number,
        ) => {
          const count = lines.length;
          lines.forEach((ln, idx) => {
            pdf.setFont('helvetica', ln.style);
            pdf.setFontSize(ln.size);
            pdf.setTextColor(...ln.color);
            const tw = pdf.getTextWidth(ln.text);
            const lx = centerX + (idx - (count - 1) / 2) * lineStep + ln.size * 0.13;
            const ly =
              vAlign === 'bottom'
                ? anchorY
                : vAlign === 'top'
                  ? anchorY + tw
                  : anchorY + tw / 2;
            pdf.text(ln.text, lx, ly, {angle: 90});
          });
        };

        const drawUnifiedHeaders = (hy: number): number => {
          // Navy Unified Banner
          pdf.setFillColor(...primaryRgb);
          pdf.setDrawColor(...primaryRgb);
          pdf.rect(tableX, hy, tableW, bannerH, 'FD');
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(isA5 ? 5.8 : 7.2);
          pdf.setTextColor(255, 255, 255);
          pdf.text(bannerText, tableX + 2.5, hy + bannerH / 2 + 1.0);
          pdf.setFont('courier', 'normal');
          pdf.setFontSize(isA5 ? 4.8 : 6.0);
          pdf.text(
            `HOSPITALIZATION REGISTER · ${paperSpec.shortLabel.toUpperCase()} (${wideRegisterDimLabel}) · ONE CONTINUOUS TABLE (COLS 1 → 24)`,
            tableX + tableW - 2.5,
            hy + bannerH / 2 + 1.0,
            {align: 'right'},
          );
          let cy = hy + bannerH;

          // Exact Hard-Copy Header Band (Vertical 90° vs Horizontal 0° per column matching WA0026 & WA0030)
          pdf.setFillColor(...slate50);
          pdf.setDrawColor(...slate700);
          pdf.setLineWidth(0.25);
          pdf.rect(tableX, cy, tableW, titleHeadH, 'FD');
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(isA5 ? 5.0 : 6.2);
          pdf.setTextColor(...slate700);
          pdf.text('#', tableX + rowNumW / 2, cy + titleHeadH - 2.5, {align: 'center'});

          let cx = tableX + rowNumW;
          const mainSize = isA5 ? 4.3 : 5.6;
          const subSize = isA5 ? 3.2 : 4.2;
          const vStep = isA5 ? 1.85 : 2.45;
          const subStep = isA5 ? 1.45 : 1.85;
          const padY = isA5 ? 1.4 : 2.0;

          cols.forEach((col, i) => {
            const cw = colWidths[i];
            const midX = cx + cw / 2;
            const midY = cy + titleHeadH / 2;
            pdf.setDrawColor(...(col.colNum === 14 ? primaryRgb : slate500));
            pdf.setLineWidth(col.colNum === 14 ? 0.65 : 0.22);
            pdf.line(cx, cy, cx, cy + titleHeadH);

            if (col.headerOrientation === 'vertical') {
              // Col 22: Devenir / Future + 2 parenthetical outcome lines vertically centered
              if (col.colNum === 22) {
                const lines: Array<{text: string; style: 'normal' | 'bold' | 'italic'; size: number; color: [number, number, number]}> = [
                  {text: `${col.frLabel} / ${col.enLabel}`, style: 'bold', size: mainSize, color: slate900},
                  ...(col.subLines ?? []).map((s) => ({
                    text: s,
                    style: 'normal' as const,
                    size: isA5 ? 2.9 : 3.7,
                    color: slate700,
                  })),
                ];
                drawVerticalLines(midX, midY, 'center', lines, isA5 ? 1.55 : 2.05);
              } else if ((col.colNum === 5 || col.colNum === 7 || col.colNum === 8) && col.subLines) {
                // Bottom vertical title + top vertical key lines (exact WA0026 layout)
                const titleTxt = col.singleHeaderLabel ? col.frLabel : `${col.frLabel}/ ${col.enLabel}`;
                drawVerticalLines(
                  midX,
                  cy + titleHeadH - padY,
                  'bottom',
                  [{text: titleTxt, style: 'bold', size: mainSize - 0.2, color: slate900}],
                  vStep,
                );
                drawVerticalLines(
                  midX,
                  cy + padY,
                  'top',
                  col.subLines.map((s) => ({
                    text: s,
                    style: 'normal' as const,
                    size: col.colNum === 7 ? (isA5 ? 2.6 : 3.4) : subSize - 0.2,
                    color: slate700,
                  })),
                  col.colNum === 7 ? (isA5 ? 1.3 : 1.65) : subStep,
                );
              } else if (col.colNum === 6) {
                // Col 6: Âge / Age + inline note on one bottom-to-top vertical line
                const fullAge = `${col.frLabel} / ${col.enLabel} ${col.subLines?.[0] ?? ''}`.trim();
                drawVerticalLines(
                  midX,
                  cy + titleHeadH - padY,
                  'bottom',
                  [{text: fullAge, style: 'bold', size: isA5 ? 3.2 : 4.2, color: slate900}],
                  vStep,
                );
              } else if (
                col.colNum === 2 ||
                col.colNum === 9 ||
                col.colNum === 14 ||
                col.colNum === 17
              ) {
                // Single-line vertical headers (Cols 2, 9, 14, 17)
                drawVerticalLines(
                  midX,
                  cy + titleHeadH - padY,
                  'bottom',
                  [
                    {
                      text: `${col.frLabel} / ${col.enLabel}`,
                      style: 'bold',
                      size: col.colNum === 2 ? mainSize - 0.3 : mainSize,
                      color: slate900,
                    },
                  ],
                  vStep,
                );
              } else {
                // 2-line vertical headers (Cols 15, 16, 18, 19, 20 — FR/ + italic EN bottom-aligned)
                drawVerticalLines(
                  midX,
                  cy + titleHeadH - padY,
                  'bottom',
                  [
                    {text: `${col.frLabel}/`, style: 'bold', size: mainSize, color: slate900},
                    {text: col.enLabel, style: 'italic', size: mainSize - 0.3, color: slate700},
                  ],
                  vStep,
                );
              }
            } else if (col.headerOrientation === 'horizontal_with_vertical_sub') {
              if (col.subPosition === 'top') {
                // Col 3: vertical key at TOP + horizontal "Cas / Case" in lower portion
                drawVerticalLines(
                  midX,
                  cy + padY,
                  'top',
                  (col.subLines ?? []).map((s) => ({
                    text: s,
                    style: 'normal' as const,
                    size: subSize - 0.3,
                    color: slate700,
                  })),
                  subStep,
                );
                pdf.setFont('helvetica', 'bold');
                pdf.setFontSize(mainSize - 0.2);
                pdf.setTextColor(...slate900);
                pdf.text(`${col.frLabel} /`, midX, cy + titleHeadH - 6.8, {align: 'center'});
                pdf.setFont('helvetica', 'italic');
                pdf.setTextColor(...slate700);
                pdf.text(col.enLabel, midX, cy + titleHeadH - 3.6, {align: 'center'});
              } else {
                // Cols 10 & 11: horizontal bilingual title in upper/middle + tiny vertical sub-note at bottom
                pdf.setFont('helvetica', 'bold');
                pdf.setFontSize(mainSize);
                pdf.setTextColor(...slate900);
                const topLine = col.colNum === 10 ? `${col.frLabel} /` : col.frLabel;
                const botLine = col.colNum === 11 ? `/ ${col.enLabel}` : col.enLabel;
                pdf.text(topLine, midX, cy + titleHeadH * 0.34, {align: 'center'});
                pdf.setFont('helvetica', 'italic');
                pdf.setTextColor(...slate700);
                pdf.text(botLine, midX, cy + titleHeadH * 0.34 + (isA5 ? 2.6 : 3.4), {align: 'center'});
                if (col.subLines) {
                  drawVerticalLines(
                    cx + Math.min(cw * 0.25, 4.5),
                    cy + titleHeadH - padY,
                    'bottom',
                    col.subLines.map((s) => ({
                      text: s,
                      style: 'normal' as const,
                      size: subSize - 0.3,
                      color: slate600,
                    })),
                    subStep,
                  );
                }
              }
            } else {
              // STRICTLY HORIZONTAL (0°) COLUMNS (Cols 1, 4, 12, 13, 21, 23, 24)
              if (col.colNum === 4) {
                pdf.setFont('helvetica', 'bold');
                pdf.setFontSize(mainSize + 0.5);
                pdf.setTextColor(...slate900);
                pdf.text(`${col.frLabel} / ${col.enLabel}`, midX, midY + 1.0, {align: 'center'});
              } else if (col.colNum === 23) {
                const lines23 = [
                  {txt: 'N° de reçu/', style: 'bold' as const},
                  {txt: 'Indigence /', style: 'bold' as const},
                  {txt: 'Receipt', style: 'italic' as const},
                  {txt: 'No.Indigence', style: 'italic' as const},
                ];
                const step23 = isA5 ? 2.4 : 3.2;
                const startY = midY - ((lines23.length - 1) * step23) / 2 + 1.0;
                lines23.forEach((l23, li) => {
                  pdf.setFont('helvetica', l23.style);
                  pdf.setFontSize(mainSize - 0.2);
                  pdf.setTextColor(...(l23.style === 'bold' ? slate900 : slate700));
                  pdf.text(l23.txt, midX, startY + li * step23, {align: 'center'});
                });
              } else if (col.singleHeaderLabel) {
                pdf.setFont('helvetica', 'bold');
                pdf.setFontSize(mainSize + 0.2);
                pdf.setTextColor(...slate900);
                pdf.text(col.frLabel, midX, midY + 1.0, {align: 'center'});
              } else {
                pdf.setFont('helvetica', 'bold');
                pdf.setFontSize(mainSize);
                pdf.setTextColor(...slate900);
                const frLines = (pdf.splitTextToSize(`${col.frLabel}/`, cw - 2.0) as string[]).slice(0, 2);
                pdf.setFont('helvetica', 'italic');
                pdf.setFontSize(mainSize - 0.2);
                const enLines = (pdf.splitTextToSize(col.enLabel, cw - 2.0) as string[]).slice(0, 2);
                const allLines = [
                  ...frLines.map((t) => ({t, bold: true})),
                  ...enLines.map((t) => ({t, bold: false})),
                ];
                const hStep = isA5 ? 2.5 : 3.3;
                const startY = midY - ((allLines.length - 1) * hStep) / 2 + 1.0;
                allLines.forEach((item, li) => {
                  pdf.setFont('helvetica', item.bold ? 'bold' : 'italic');
                  pdf.setFontSize(item.bold ? mainSize : mainSize - 0.2);
                  pdf.setTextColor(...(item.bold ? slate900 : slate700));
                  pdf.text(item.t, midX, startY + li * hStep, {align: 'center'});
                });
              }
            }
            cx += cw;
          });
          cy += titleHeadH;

          // Shaded Column Number Band: 1 .. 13 | 14 .. 24
          pdf.setFillColor(218, 224, 232);
          pdf.setDrawColor(...slate700);
          pdf.setLineWidth(0.25);
          pdf.rect(tableX, cy, tableW, numHeadH, 'FD');
          pdf.setFont('courier', 'bold');
          pdf.setFontSize(isA5 ? 4.8 : 5.8);
          pdf.setTextColor(...slate600);
          pdf.text('Row', tableX + rowNumW / 2, cy + numHeadH / 2 + 0.9, {align: 'center'});

          cx = tableX + rowNumW;
          cols.forEach((col, i) => {
            const cw = colWidths[i];
            pdf.setDrawColor(...(col.colNum === 14 ? primaryRgb : slate500));
            pdf.setLineWidth(col.colNum === 14 ? 0.65 : 0.22);
            pdf.line(cx, cy, cx, cy + numHeadH);
            pdf.setFont('courier', 'bold');
            pdf.setFontSize(isA5 ? 5.2 : 6.4);
            pdf.setTextColor(...(col.isRedDate ? redInk : slate900));
            pdf.text(String(col.colNum), cx + cw / 2, cy + numHeadH / 2 + 1.0, {align: 'center'});
            cx += cw;
          });
          return cy + numHeadH;
        };

        localFy = drawUnifiedHeaders(localFy);

        for (let rIdx = 0; rIdx < rowsToDraw.length; rIdx += 1) {
          if (allowTableBreak && localFy + rowH > maxY) {
            startNewPage(wideRegisterPageFormat);
            localFy = drawUnifiedHeaders(cursorY);
          }
          const row = rowsToDraw[rIdx];
          if (rIdx % 2 === 1 && !renderAsBlank) {
            pdf.setFillColor(248, 250, 252);
            pdf.rect(tableX, localFy, tableW, rowH, 'F');
          }
          // Shaded row number box matching physical register strip 1..15
          pdf.setFillColor(226, 232, 240);
          pdf.rect(tableX, localFy, rowNumW, rowH, 'F');
          pdf.setDrawColor(...slate500);
          pdf.setLineWidth(0.2);
          pdf.rect(tableX, localFy, tableW, rowH, 'S');

          pdf.setFont('courier', 'bold');
          pdf.setFontSize(isA5 ? 5.0 : 6.2);
          pdf.setTextColor(...slate900);
          pdf.text(String(rIdx + 1), tableX + rowNumW / 2, localFy + rowH / 2 + 1.1, {align: 'center'});

          let cx = tableX + rowNumW;
          cols.forEach((col, i) => {
            const cw = colWidths[i];
            pdf.setDrawColor(...(col.colNum === 14 ? primaryRgb : slate400));
            pdf.setLineWidth(col.colNum === 14 ? 0.65 : 0.2);
            pdf.line(cx, localFy, cx, localFy + rowH);
            const val = (row[col.key] ?? '').trim();
            if (renderAsBlank) {
              if (rIdx === 0 && (col.colNum === 14 || col.colNum === 18)) {
                pdf.setFont('courier', 'normal');
                pdf.setFontSize(isA5 ? 4.8 : 5.8);
                pdf.setTextColor(...slate500);
                pdf.text('--/--/--', cx + cw / 2, localFy + rowH / 2 + 1.0, {align: 'center'});
              } else if (rIdx === 0 && col.colNum === 1) {
                pdf.setFont('courier', 'normal');
                pdf.setFontSize(isA5 ? 4.8 : 5.8);
                pdf.setTextColor(...redInk);
                pdf.text('--/--/--', cx + cw / 2, localFy + rowH / 2 + 1.0, {align: 'center'});
              }
            } else if (val) {
              pdf.setFont(
                col.isRedDate || col.inputKind === 'code' || col.isDateSlash ? 'courier' : 'helvetica',
                col.isRedDate ? 'bold' : 'normal',
              );
              pdf.setFontSize(isA5 ? 4.9 : 5.8);
              pdf.setTextColor(...(col.isRedDate ? redInk : slate900));
              const wrapped = (pdf.splitTextToSize(val, cw - 1.6) as string[]).slice(0, 2);
              if (wrapped.length === 1) {
                pdf.text(wrapped[0], cx + 1.0, localFy + rowH / 2 + 1.1);
              } else {
                pdf.text(wrapped[0], cx + 1.0, localFy + rowH / 2 - 0.5);
                pdf.text(wrapped[1], cx + 1.0, localFy + rowH / 2 + 2.2);
              }
            }
            cx += cw;
          });
          localFy += rowH;
        }
        // Bottom register book footer label
        pdf.setFont('courier', 'normal');
        pdf.setFontSize(isA5 ? 4.6 : 5.4);
        pdf.setTextColor(...slate500);
        pdf.text(
          `HOSPITALIZATION REGISTER — ${renderAsBlank ? 'UNFILLED BLANK SHEET' : 'FILLED LIVE SHEET'} (${wideRegisterDimLabel}) · COLS 1 → 24`,
          tableX + 1,
          localFy + 2.8,
        );
        return localFy + 3.8;
      };

      const drawSummaryStrip = (targetY: number, blankSummary: boolean): number => {
        const summary = computeRegisterSummary(regRows);
        const sumH = isA5 ? 6.5 : 8.0;
        let sy = targetY;
        if (allowTableBreak && sy + sumH + 2 > maxY) {
          startNewPage(wideRegisterPageFormat);
          sy = cursorY;
        }
        sy += 2.0;
        pdf.setFillColor(...slate50);
        pdf.setDrawColor(...slate300);
        pdf.setLineWidth(0.25);
        pdf.rect(marginX, sy, contentW, sumH, 'FD');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(isA5 ? 5.4 : 6.4);
        pdf.setTextColor(...primaryRgb);
        pdf.text('DAILY EXPLOITATION TOTALS / SYNTHÈSE JOURNALIÈRE:', marginX + 2.5, sy + sumH / 2 + 1.0);
        const summaryLine = blankSummary
          ? 'Admissions: ____   New(1): ____   Old(2): ____   Pregnant: ____   Cured: ____   Counter Ref.: ____   Referred: ____   DAMA: ____   Run Away: ____   Died: ____'
          : `Admissions: ${summary.totalRows}   New(1): ${summary.newCases}   Old(2): ${summary.oldCases}   Pregnant: ${summary.pregnantCount}   Cured: ${summary.curedCount}   Counter Ref.: ${summary.counterReferredCount}   Referred: ${summary.referredCount}   DAMA: ${summary.damaCount}   Run Away: ${summary.runAwayCount}   Died: ${summary.diedCount}${summary.avgStayDays !== null ? `   Avg Stay: ${summary.avgStayDays}d` : ''}`;
        pdf.setFont('courier', 'bold');
        pdf.setFontSize(isA5 ? 5.0 : 6.0);
        pdf.setTextColor(...slate700);
        pdf.text(summaryLine, marginX + contentW - 2.5, sy + sumH / 2 + 1.0, {align: 'right'});
        return sy + sumH + 1.5;
      };

      if (isBlank) {
        fy = drawUnified24ColTablePdf(
          ADMISSION_REGISTER_COLUMNS,
          "UNFILLED / BLANK REGISTRE D'HOSPITALISATION — UNIFIED 24-COLUMN LEDGER (15 RULED ROWS)",
          regRows,
          true,
          fy,
        );
        return drawSummaryStrip(fy, true);
      }

      // 1. Render FILLED 24-Column Unified Register Sheet
      fy = drawUnified24ColTablePdf(
        ADMISSION_REGISTER_COLUMNS,
        "1. FILLED REGISTRE D'HOSPITALISATION / ADMISSION REGISTER — UNIFIED 24-COLUMN LEDGER",
        regRows,
        false,
        fy,
      );
      fy = drawSummaryStrip(fy, false);

      // 2. Always append UNFILLED / BLANK 15-Row Continuation Sheet on next wide-landscape page!
      startNewPage(wideRegisterPageFormat);
      const blankContinuationRows = Array.from({length: REGISTER_ROWS_PER_PAGE}, () =>
        createEmptyAdmissionRow(),
      );
      fy = drawUnified24ColTablePdf(
        ADMISSION_REGISTER_COLUMNS,
        "2. UNFILLED / BLANK REGISTRE D'HOSPITALISATION — READY FOR HANDWRITTEN WARD ENTRY (15 ROWS)",
        blankContinuationRows,
        true,
        cursorY,
      );
      return drawSummaryStrip(fy, true);
    }

    if (field.type === 'consultation_register_table') {
      const rawRows = Array.isArray(rawVal) ? (rawVal as Array<Record<string, unknown>>) : [];
      const consultRows: ConsultationRegisterRow[] =
        rawRows.length > 0
          ? rawRows.map((item) => {
              const base = createEmptyConsultationRow();
              for (const col of CONSULTATION_REGISTER_COLUMNS) {
                const v = item?.[col.key];
                if (v !== undefined && v !== null) base[col.key] = String(v);
              }
              return base;
            })
          : Array.from({length: 5}, (_, idx) => createEmptyConsultationRow(idx + 1));

      const drawConsultationSheetPdf = (
        bannerText: string,
        rowsToDraw: ConsultationRegisterRow[],
        renderAsBlank: boolean,
        startY: number,
      ): number => {
        let localFy = startY;
        const tableX = marginX;
        const tableW = contentW;
        const rowNumW = isA5 ? 6.0 : 8.5;
        const dataW = tableW - rowNumW;
        const totalWeight = CONSULTATION_REGISTER_COLUMNS.reduce((acc, c) => acc + c.pdfWeight, 0);
        const colWidths = CONSULTATION_REGISTER_COLUMNS.map((c) => (c.pdfWeight / totalWeight) * dataW);
        const bannerH = isA5 ? 4.4 : 5.2;
        const headH = isA5 ? 18 : 24;
        const numH = isA5 ? 3.5 : 4.2;
        const rowH = renderAsBlank ? (isA5 ? 6.0 : 8.6) : (isA5 ? 7.2 : 10.4);
        const redInk: [number, number, number] = [185, 28, 28];

        const drawHeader = (hy: number): number => {
          pdf.setFillColor(...(renderAsBlank ? slate700 : primaryRgb));
          pdf.setDrawColor(...primaryRgb);
          pdf.rect(tableX, hy, tableW, bannerH, 'FD');
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(isA5 ? 5.8 : 7.4);
          pdf.setTextColor(255, 255, 255);
          pdf.text(bannerText, tableX + 2.5, hy + bannerH / 2 + 1.0);
          pdf.setFont('courier', 'normal');
          pdf.setFontSize(isA5 ? 4.8 : 6.0);
          pdf.text(
            `DOCTOR'S CONSULTATION BOOK · ${paperSpec.shortLabel.toUpperCase()} (${wideRegisterDimLabel}) · COLS 1 → 18`,
            tableX + tableW - 2.5,
            hy + bannerH / 2 + 1.0,
            {align: 'right'},
          );
          let cy = hy + bannerH;

          pdf.setFillColor(...slate50);
          pdf.setDrawColor(...slate700);
          pdf.setLineWidth(0.25);
          pdf.rect(tableX, cy, tableW, headH, 'FD');
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(isA5 ? 5.0 : 6.4);
          pdf.setTextColor(...slate700);
          pdf.text('#', tableX + rowNumW / 2, cy + headH / 2 + 1.0, {align: 'center'});

          let cx = tableX + rowNumW;
          CONSULTATION_REGISTER_COLUMNS.forEach((col, i) => {
            const cw = colWidths[i];
            pdf.setDrawColor(...(col.colNum === 10 ? primaryRgb : slate500));
            pdf.setLineWidth(col.colNum === 10 ? 0.65 : 0.22);
            pdf.line(cx, cy, cx, cy + headH);
            if (col.headerOrientation === 'vertical') {
              const txt = `${col.frLabel} / ${col.enLabel}`;
              pdf.setFont('helvetica', 'bold');
              pdf.setFontSize(isA5 ? 4.4 : 5.6);
              pdf.setTextColor(...slate900);
              pdf.text(txt, cx + cw / 2 + 0.8, cy + headH - 2.0, {angle: 90});
            } else {
              pdf.setFont('helvetica', 'bold');
              pdf.setFontSize(isA5 ? 4.8 : 6.0);
              pdf.setTextColor(...slate900);
              const frLines = (pdf.splitTextToSize(`${col.frLabel} /`, cw - 2.0) as string[]).slice(0, 2);
              pdf.setFont('helvetica', 'italic');
              pdf.setFontSize(isA5 ? 4.4 : 5.5);
              const enLines = (pdf.splitTextToSize(col.enLabel, cw - 2.0) as string[]).slice(0, 2);
              const combined = [...frLines.map((t) => ({t, b: true})), ...enLines.map((t) => ({t, b: false}))];
              const step = isA5 ? 2.5 : 3.2;
              const startTextY = cy + headH / 2 - ((combined.length - 1) * step) / 2 + 1.0;
              combined.forEach((item, li) => {
                pdf.setFont('helvetica', item.b ? 'bold' : 'italic');
                pdf.setTextColor(...(item.b ? slate900 : slate700));
                pdf.text(item.t, cx + cw / 2, startTextY + li * step, {align: 'center'});
              });
            }
            cx += cw;
          });
          cy += headH;

          pdf.setFillColor(218, 224, 232);
          pdf.setDrawColor(...slate700);
          pdf.setLineWidth(0.25);
          pdf.rect(tableX, cy, tableW, numH, 'FD');
          pdf.setFont('courier', 'bold');
          pdf.setFontSize(isA5 ? 4.8 : 5.8);
          pdf.setTextColor(...slate600);
          pdf.text('Row', tableX + rowNumW / 2, cy + numH / 2 + 0.9, {align: 'center'});
          cx = tableX + rowNumW;
          CONSULTATION_REGISTER_COLUMNS.forEach((col, i) => {
            const cw = colWidths[i];
            pdf.setDrawColor(...(col.colNum === 10 ? primaryRgb : slate500));
            pdf.setLineWidth(col.colNum === 10 ? 0.65 : 0.22);
            pdf.line(cx, cy, cx, cy + numH);
            pdf.setFont('courier', 'bold');
            pdf.setFontSize(isA5 ? 5.2 : 6.4);
            pdf.setTextColor(...(col.isRedDate ? redInk : slate900));
            pdf.text(String(col.colNum), cx + cw / 2, cy + numH / 2 + 1.0, {align: 'center'});
            cx += cw;
          });
          return cy + numH;
        };

        localFy = drawHeader(localFy);

        for (let rIdx = 0; rIdx < rowsToDraw.length; rIdx += 1) {
          if (allowTableBreak && localFy + rowH > maxY) {
            startNewPage(wideRegisterPageFormat);
            localFy = drawHeader(cursorY);
          }
          const row = rowsToDraw[rIdx];
          if (rIdx % 2 === 1 && !renderAsBlank) {
            pdf.setFillColor(248, 250, 252);
            pdf.rect(tableX, localFy, tableW, rowH, 'F');
          }
          pdf.setFillColor(226, 232, 240);
          pdf.rect(tableX, localFy, rowNumW, rowH, 'F');
          pdf.setDrawColor(...slate500);
          pdf.setLineWidth(0.2);
          pdf.rect(tableX, localFy, tableW, rowH, 'S');
          pdf.setFont('courier', 'bold');
          pdf.setFontSize(isA5 ? 5.0 : 6.2);
          pdf.setTextColor(...slate900);
          pdf.text(String(rIdx + 1), tableX + rowNumW / 2, localFy + rowH / 2 + 1.0, {align: 'center'});

          let cx = tableX + rowNumW;
          CONSULTATION_REGISTER_COLUMNS.forEach((col, i) => {
            const cw = colWidths[i];
            pdf.setDrawColor(...(col.colNum === 10 ? primaryRgb : slate400));
            pdf.setLineWidth(col.colNum === 10 ? 0.65 : 0.2);
            pdf.line(cx, localFy, cx, localFy + rowH);
            const val = (row[col.key] ?? '').trim();
            if (renderAsBlank) {
              if (rIdx === 0 && col.colNum === 1) {
                pdf.setFont('courier', 'normal');
                pdf.setFontSize(isA5 ? 4.8 : 5.8);
                pdf.setTextColor(...redInk);
                pdf.text('--/--/--', cx + cw / 2, localFy + rowH / 2 + 1.0, {align: 'center'});
              }
            } else if (val) {
              pdf.setFont(
                col.isRedDate || col.inputKind === 'code' || col.isDateSlash ? 'courier' : 'helvetica',
                col.isRedDate ? 'bold' : 'normal',
              );
              pdf.setFontSize(isA5 ? 4.9 : 5.8);
              pdf.setTextColor(...(col.isRedDate ? redInk : slate900));
              const wrapped = (pdf.splitTextToSize(val, cw - 1.8) as string[]).slice(0, 3);
              wrapped.forEach((lineTxt, li) => {
                pdf.text(lineTxt, cx + 1.0, localFy + 3.0 + li * 2.8);
              });
            }
            cx += cw;
          });
          localFy += rowH;
        }

        const cSum = computeConsultationSummary(rowsToDraw);
        const sumH = isA5 ? 6.5 : 8.0;
        localFy += 2.0;
        pdf.setFillColor(...slate50);
        pdf.setDrawColor(...slate300);
        pdf.setLineWidth(0.25);
        pdf.rect(tableX, localFy, tableW, sumH, 'FD');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(isA5 ? 5.4 : 6.4);
        pdf.setTextColor(...primaryRgb);
        pdf.text(
          renderAsBlank
            ? 'UNFILLED CONSULTATION BOOK · DAILY SUMMARY:'
            : 'FILLED CONSULTATION BOOK · DAILY SUMMARY:',
          tableX + 2.5,
          localFy + sumH / 2 + 1.0,
        );
        pdf.setFont('courier', 'bold');
        pdf.setFontSize(isA5 ? 5.0 : 6.0);
        pdf.setTextColor(...slate700);
        pdf.text(
          renderAsBlank
            ? 'Consults: ____   New(1): ____   Old(2): ____   Home: ____   Admitted: ____   Referred: ____   Follow-Up: ____   Died: ____'
            : `Consults: ${cSum.totalConsults}   New(1): ${cSum.newCases}   Old(2): ${cSum.oldCases}   Home: ${cSum.homeCount}   Admitted: ${cSum.admittedCount}   Referred: ${cSum.referredCount}   Follow-Up: ${cSum.followUpCount}   Died: ${cSum.diedCount}`,
          tableX + tableW - 2.5,
          localFy + sumH / 2 + 1.0,
          {align: 'right'},
        );
        return localFy + sumH + 2.0;
      };

      const blankConsultRows = Array.from({length: CONSULTATION_ROWS_PER_PAGE}, () =>
        createEmptyConsultationRow(),
      );

      if (isBlank) {
        return drawConsultationSheetPdf(
          "UNFILLED / BLANK DOCTOR'S CONSULTATION NOTES BOOK (15 RULED ROWS)",
          blankConsultRows,
          true,
          fy,
        );
      }

      // 1. Filled Doctor's Consultation Book Sheet
      fy = drawConsultationSheetPdf(
        "1. FILLED DOCTOR'S CONSULTATION NOTES BOOK — REGISTRE DE CONSULTATION",
        consultRows,
        false,
        fy,
      );

      // 2. Always append Unfilled / Blank 15-Row Printable Consultation Book Sheet!
      startNewPage(wideRegisterPageFormat);
      return drawConsultationSheetPdf(
        "2. UNFILLED / BLANK DOCTOR'S CONSULTATION NOTES BOOK — READY FOR PRINT & HANDWRITING (15 ROWS)",
        blankConsultRows,
        true,
        cursorY,
      );
    }

    if (field.type === 'checklist_row') {
      const checked = !isBlank && Boolean(rawVal);
      const h = measureFieldHeight(field, width);
      pdf.setFillColor(255, 255, 255);
      pdf.setDrawColor(...slate200);
      pdf.setLineWidth(0.22);
      pdf.rect(x, fy, width, h);
      drawCheckboxSquare(x + 2, fy + 1.9, isA5 ? 2.8 : 3.2, checked);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(baseFont - 0.3);
      pdf.setTextColor(...slate900);
      const lines = pdf.splitTextToSize(field.label, width - 30) as string[];
      pdf.text(lines, x + 7, fy + 4.0);
      pdf.setFont('courier', 'normal');
      pdf.setFontSize(smallFont - 0.5);
      pdf.setTextColor(...(checked ? accentRgb : slate500));
      pdf.text(isBlank ? '[ ] N/A  Init: ___' : checked ? 'Verified' : 'Pending', x + width - 1.8, fy + 4.0, {
        align: 'right',
      });
      return;
    }

    if (field.type === 'checkbox') {
      const checked = !isBlank && Boolean(rawVal);
      drawCheckboxSquare(x, fy + 0.6, isA5 ? 2.8 : 3.2, checked);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(baseFont - 0.3);
      pdf.setTextColor(...slate900);
      const lines = pdf.splitTextToSize(field.label, width - 6) as string[];
      pdf.text(lines, x + 4.8, fy + 3.0);
      return;
    }

    if (field.type === 'radio') {
      let rx = x;
      let ry = fy + 2.8;
      const maxX = x + width;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(baseFont - 0.5);
      (field.options ?? []).forEach((opt) => {
        const selected = !isBlank && rawVal === opt;
        const optW = pdf.getTextWidth(opt) + 8.5;
        if (rx + optW > maxX && rx > x) {
          rx = x;
          ry += isA5 ? 4.4 : 5.0;
        }
        pdf.setDrawColor(...slate700);
        pdf.setLineWidth(0.25);
        pdf.circle(rx + 1.5, ry - 0.9, 1.35);
        if (selected) {
          pdf.setFillColor(...primaryRgb);
          pdf.circle(rx + 1.5, ry - 0.9, 0.72, 'F');
        }
        pdf.setTextColor(...slate900);
        pdf.text(opt, rx + 3.8, ry);
        rx += optW;
      });
      return;
    }

    if (field.type === 'signature') {
      const h = isA5 ? 14 : 18;
      pdf.setFillColor(...slate50);
      pdf.setDrawColor(...slate300);
      pdf.setLineWidth(0.25);
      pdf.rect(x, fy, width, h, 'FD');
      pdf.setDrawColor(...slate500);
      pdf.setLineWidth(0.28);
      pdf.line(x + 2.5, fy + h - 4.8, x + width - 2.5, fy + h - 4.8);
      const drawnSig = fieldSignatureMap.get(field.key);
      if (!isBlank && drawnSig) {
        const fitted = fitWithin(drawnSig.width, drawnSig.height, width - 6, h - 6.6);
        try {
          pdf.addImage(
            drawnSig.dataUrl,
            'PNG',
            x + 3,
            fy + h - 5.4 - fitted.h,
            fitted.w,
            fitted.h,
            undefined,
            'FAST',
          );
        } catch {
          // ignore invalid image
        }
      } else if (!isBlank && rawVal && !(typeof rawVal === 'string' && rawVal.startsWith('data:image/'))) {
        pdf.setFont('helvetica', 'bolditalic');
        pdf.setFontSize(baseFont + 0.5);
        pdf.setTextColor(...primaryRgb);
        pdf.text(pdf.splitTextToSize(String(rawVal), width - 5)[0] ?? '', x + 2.8, fy + h - 6.0);
      }
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(smallFont - 0.5);
      pdf.setTextColor(...slate500);
      pdf.text('Signature / Printed Name / ID', x + 2.5, fy + h - 1.5);
      pdf.text(
        `Date: ${isBlank ? '___/___/_____' : new Date().toLocaleDateString()}`,
        x + width - 2.5,
        fy + h - 1.5,
        {align: 'right'},
      );
      return;
    }

    if (field.type === 'textarea') {
      const extra = getExtraLines(field.key);
      const baseRows = Math.max((field.rows ?? 3) + extra, 1);
      if (isBlank) {
        const step = isA5 ? 4.5 : 5.4;
        pdf.setDrawColor(...slate400);
        pdf.setLineWidth(0.22);
        for (let i = 1; i <= baseRows; i += 1) {
          pdf.line(x, fy + i * step, x + width, fy + i * step);
        }
        return;
      }
      const valStr = String(rawVal ?? '');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(baseFont - 0.2);
      const lines = valStr ? (pdf.splitTextToSize(valStr, width - 4) as string[]) : [];
      const drawnLines = Math.max(baseRows, lines.length);
      const boxH = drawnLines * (isA5 ? 3.9 : 4.5) + 3.2;
      pdf.setFillColor(255, 255, 255);
      pdf.setDrawColor(...slate300);
      pdf.setLineWidth(0.25);
      pdf.rect(x, fy, width, boxH);
      if (lines.length > 0) {
        pdf.setTextColor(...slate900);
        pdf.text(lines, x + 2, fy + 4.1);
      }
      return;
    }

    if (isBlank && field.type === 'select' && field.options?.length) {
      let sx = x;
      let sy = fy + 2.5;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(smallFont);
      pdf.setTextColor(...slate700);
      field.options.forEach((opt) => {
        const optW = pdf.getTextWidth(opt) + 6.5;
        if (sx + optW > x + width && sx > x) {
          sx = x;
          sy += 3.2;
        }
        drawCheckboxSquare(sx, sy - 2.0, 2.1, false);
        pdf.text(opt, sx + 2.9, sy);
        sx += optW;
      });
      return;
    }

    if (isBlank) {
      pdf.setDrawColor(...slate400);
      pdf.setLineWidth(0.25);
      pdf.line(x, fy + (isA5 ? 5.2 : 6.0), x + width, fy + (isA5 ? 5.2 : 6.0));
      if (field.unit) {
        pdf.setFont('courier', 'normal');
        pdf.setFontSize(smallFont - 0.3);
        pdf.setTextColor(...slate500);
        pdf.text(field.unit, x + width, fy + (isA5 ? 4.4 : 5.1), {align: 'right'});
      }
      return;
    }

    const boxH = isA5 ? 6.2 : 7.2;
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(...slate300);
    pdf.setLineWidth(0.25);
    pdf.rect(x, fy, width, boxH);
    const valStr = rawVal === null || rawVal === undefined ? '' : String(rawVal);
    if (valStr) {
      pdf.setFont(field.type === 'date' || field.type === 'time' || field.type === 'number' ? 'courier' : 'helvetica', 'normal');
      pdf.setFontSize(baseFont - 0.1);
      pdf.setTextColor(...slate900);
      const maxTxtW = field.unit ? width - 14 : width - 3.5;
      const line = pdf.splitTextToSize(valStr, maxTxtW)[0] ?? valStr;
      pdf.text(line, x + 2, fy + boxH / 2 + 1.0);
    }
    if (field.unit) {
      pdf.setFont('courier', 'normal');
      pdf.setFontSize(smallFont - 0.3);
      pdf.setTextColor(...slate400);
      pdf.text(field.unit, x + width - 1.8, fy + boxH / 2 + 1.0, {align: 'right'});
    }
  };

  // ---- PACK & RENDER SECTIONS ----
  const renderSection = (title: string, secCols: number, fields: TemplateField[], indexLabel?: string) => {
    const effectiveCols = isA5 ? Math.min(secCols, 2) : secCols;
    const colW = (contentW - fieldGapX * (effectiveCols - 1)) / effectiveCols;

    // Group fields into rows respecting spans
    const rows: Array<Array<{field: TemplateField; span: number; width: number}>> = [];
    let currentRow: Array<{field: TemplateField; span: number; width: number}> = [];
    let usedCols = 0;

    for (const field of fields) {
      const rawSpan = Math.max(1, field.span ?? 1);
      const clampedSpan = Math.min(effectiveCols, isA5 && rawSpan >= 2 ? 2 : rawSpan);
      if (usedCols + clampedSpan > effectiveCols && currentRow.length > 0) {
        rows.push(currentRow);
        currentRow = [];
        usedCols = 0;
      }
      const w = colW * clampedSpan + fieldGapX * (clampedSpan - 1);
      currentRow.push({field, span: clampedSpan, width: w});
      usedCols += clampedSpan;
      if (usedCols >= effectiveCols) {
        rows.push(currentRow);
        currentRow = [];
        usedCols = 0;
      }
    }
    if (currentRow.length > 0) rows.push(currentRow);

    // Ensure section header stays attached to first row
    const firstRowH =
      rows.length > 0 ? Math.max(...rows[0].map((c) => measureFieldHeight(c.field, c.width))) : 10;
    const headerH = isA5 ? 6.0 : 7.0;
    ensureSpace(headerH + Math.min(firstRowH, 50));

    // Draw section title bar
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 8.0 : 9.2);
    pdf.setTextColor(...primaryRgb);
    const fullTitle = indexLabel ? `${indexLabel}. ${title}` : title;
    pdf.text(pdf.splitTextToSize(fullTitle, contentW)[0] ?? fullTitle, marginX, cursorY + 3.2);
    pdf.setDrawColor(...slate300);
    pdf.setLineWidth(0.32);
    pdf.line(marginX, cursorY + headerH - 1.6, pageW - marginX, cursorY + headerH - 1.6);
    cursorY += headerH;

    // Render each row with page-break safety (including multi-page table overflow)
    for (const row of rows) {
      const rowH = Math.max(...row.map((cell) => measureFieldHeight(cell.field, cell.width)));
      const isSingleBreakableTable =
        row.length === 1 &&
        (row[0].field.type === 'medication_table' ||
          row[0].field.type === 'lab_grid' ||
          row[0].field.type === 'items_table' ||
          row[0].field.type === 'admission_register_table' ||
          row[0].field.type === 'consultation_register_table');
      if (isSingleBreakableTable) {
        const endY = drawField(row[0].field, marginX, cursorY, row[0].width, true);
        cursorY = (typeof endY === 'number' ? endY : cursorY + rowH) + fieldGapY;
        continue;
      }
      if (cursorY + rowH > maxY && rowH < maxY - marginTop - 16) {
        startNewPage();
      }
      let rx = marginX;
      for (const cell of row) {
        drawField(cell.field, rx, cursorY, cell.width, false);
        rx += cell.width + fieldGapX;
      }
      cursorY += rowH + fieldGapY;
    }

    cursorY += isA5 ? 1.8 : 2.6;
  };

  const hasWideRegister = template.schemaJson.sections.some((sec) =>
    sec.fields.some(
      (f) => f.type === 'admission_register_table' || f.type === 'consultation_register_table',
    ),
  );

  const drawMinsanteCoverSheetPdf = () => {
    const brandingFallbacks: Record<string, string> = {
      regional_delegation: branding.regionalDelegation ?? '',
      health_district: branding.healthDistrict ?? '',
      health_area: branding.healthArea ?? '',
      health_unit_name: branding.hospitalName ?? '',
      facility_category: branding.facilityCategory ?? '',
      facility_status: branding.facilityStatus ?? '',
    };
    const val = (k: string) =>
      isBlank ? '' : String(formData[k] ?? '') || brandingFallbacks[k] || '';
    const coverH = Math.min(maxY - cursorY - 2, isA5 ? 105 : 138);
    if (coverH < 85) {
      startNewPage();
    }
    const startY = cursorY;
    const frameH = isA5 ? 96 : 126;

    // Double outer border matching physical MINSANTE register cover
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.9);
    pdf.rect(marginX, startY, contentW, frameH, 'S');
    pdf.setDrawColor(...slate500);
    pdf.setLineWidth(0.28);
    pdf.rect(marginX + 1.5, startY + 1.5, contentW - 3, frameH - 3, 'S');

    let cy = startY + (isA5 ? 6 : 8);
    const leftCx = marginX + contentW * 0.17;
    const midCx = marginX + contentW * 0.5;
    const rightCx = marginX + contentW * 0.83;

    // Bilingual Republic of Cameroon header
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 6.2 : 7.6);
    pdf.setTextColor(...slate900);
    pdf.text('RÉPUBLIQUE DU CAMEROUN', leftCx, cy, {align: 'center'});
    pdf.text('REPUBLIC OF CAMEROON', rightCx, cy, {align: 'center'});
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(isA5 ? 5.2 : 6.4);
    pdf.setTextColor(...slate700);
    pdf.text('Paix - Travail - Patrie', leftCx, cy + 3.2, {align: 'center'});
    pdf.text('Peace - Work - Fatherland', rightCx, cy + 3.2, {align: 'center'});
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 5.6 : 6.8);
    pdf.setTextColor(...slate900);
    pdf.text('Ministère de la Santé Publique', leftCx, cy + 6.8, {align: 'center'});
    pdf.text('Ministry of Public Health', rightCx, cy + 6.8, {align: 'center'});

    // Center bold title
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 11.5 : 15.5);
    pdf.setTextColor(...primaryRgb);
    pdf.text("REGISTRE D'HOSPITALISATION", midCx, cy + 2.5, {align: 'center'});
    pdf.setFontSize(isA5 ? 9.5 : 12.5);
    pdf.setTextColor(...slate700);
    pdf.text('ADMISSION REGISTER', midCx, cy + 8.0, {align: 'center'});

    cy += isA5 ? 12 : 14.5;
    const innerX = marginX + 5;
    const innerW = contentW - 10;

    // 4 Official Dark Identification Bars
    const bars: Array<{key: string; label: string; leftFrac: number}> = [
      {
        key: 'regional_delegation',
        label: 'DÉLÉGATION RÉGIONALE DE LA SANTÉ PUBLIQUE DE / REGIONAL DELEGATION OF PUBLIC HEALTH OF :',
        leftFrac: 0.56,
      },
      {key: 'health_district', label: 'DISTRICT DE SANTÉ DE / HEALTH DISTRICT OF :', leftFrac: 0.36},
      {key: 'health_area', label: 'AIRE DE SANTÉ DE / HEALTH AREA OF :', leftFrac: 0.34},
      {
        key: 'health_unit_name',
        label: 'NOM DE LA FORMATION SANITAIRE / NAME OF HEALTH UNIT :',
        leftFrac: 0.44,
      },
    ];

    const barH = isA5 ? 6.6 : 8.4;
    for (const bar of bars) {
      const lw = innerW * bar.leftFrac;
      pdf.setFillColor(43, 53, 68);
      pdf.setDrawColor(...slate700);
      pdf.setLineWidth(0.25);
      pdf.rect(innerX, cy, lw, barH, 'FD');
      pdf.setFillColor(255, 255, 255);
      pdf.rect(innerX + lw, cy, innerW - lw, barH, 'FD');

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isA5 ? 5.2 : 6.4);
      pdf.setTextColor(255, 255, 255);
      const lbl = pdf.splitTextToSize(bar.label, lw - 3)[0] ?? bar.label;
      pdf.text(lbl, innerX + 2.2, cy + barH / 2 + 1.0);

      const v = val(bar.key);
      if (v) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(isA5 ? 6.4 : 7.8);
        pdf.setTextColor(...slate900);
        pdf.text(pdf.splitTextToSize(v, innerW - lw - 4)[0] ?? v, innerX + lw + 2.5, cy + barH / 2 + 1.0);
      }
      cy += barH + (isA5 ? 2.2 : 3.0);
    }

    cy += 1.5;
    // Bottom Grid: Left = Catégorie & Statut matrix, Right = Period of Use
    const leftBoxW = innerW * 0.6;
    const rightBoxW = innerW - leftBoxW - 4;
    const rightBoxX = innerX + leftBoxW + 4;
    const matrixH = isA5 ? 24 : 30;

    // Matrix border
    pdf.setDrawColor(...slate700);
    pdf.setFillColor(255, 255, 255);
    pdf.rect(innerX, cy, leftBoxW, matrixH, 'FD');
    const halfH = matrixH / 2;
    const lblColW = leftBoxW * 0.26;
    pdf.setFillColor(226, 232, 240);
    pdf.rect(innerX, cy, lblColW, halfH, 'FD');
    pdf.rect(innerX, cy + halfH, lblColW, halfH, 'FD');
    pdf.line(innerX, cy + halfH, innerX + leftBoxW, cy + halfH);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 5.5 : 6.6);
    pdf.setTextColor(...slate900);
    pdf.text('Catégorie / Type :', innerX + 2, cy + halfH / 2 + 1);
    pdf.text('Statut / Status :', innerX + 2, cy + halfH + halfH / 2 + 1);

    const catOpts = ['CSI / IHC', 'CMA / MAC', 'Autre / Other', 'CD / DC', 'CM / MO', 'CSMS / HCC'];
    const selectedCat = val('facility_category');
    const catCellW = (leftBoxW - lblColW) / 3;
    catOpts.forEach((opt, i) => {
      const c = i % 3;
      const r = Math.floor(i / 3);
      const ox = innerX + lblColW + c * catCellW + 2;
      const oy = cy + (r === 0 ? 4.2 : halfH / 2 + 4.0);
      drawCheckboxSquare(ox, oy - 2.3, 2.4, !isBlank && selectedCat === opt);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(isA5 ? 5.0 : 6.0);
      pdf.setTextColor(...slate900);
      pdf.text(opt, ox + 3.4, oy);
    });

    const statOpts = [
      'Public / Public',
      'Para-public / Para-public',
      'Privé laïc / Lay private',
      'Privé confessionnel / Confessional private',
    ];
    const selectedStat = val('facility_status');
    const statCellW = (leftBoxW - lblColW) / 2;
    statOpts.forEach((opt, i) => {
      const c = i % 2;
      const r = Math.floor(i / 2);
      const ox = innerX + lblColW + c * statCellW + 2;
      const oy = cy + halfH + (r === 0 ? 4.2 : halfH / 2 + 4.0);
      drawCheckboxSquare(ox, oy - 2.3, 2.4, !isBlank && selectedStat === opt);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(isA5 ? 4.8 : 5.6);
      pdf.setTextColor(...slate900);
      pdf.text(pdf.splitTextToSize(opt, statCellW - 6)[0] ?? opt, ox + 3.4, oy);
    });

    // CSI/CMA legend beneath matrix
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 4.2 : 4.9);
    pdf.setTextColor(...slate600);
    pdf.text(
      'CSI: Centre de santé intégré (IHC) · CMA: Centre médical d\'arr. (MAC) · CD: Cabinet dentaire (DC) · CM: Cabinet médical (MO) · CSMS: Centre de soins médico-sanitaires (HCC)',
      innerX,
      cy + matrixH + 3.8,
    );

    // Right box: Period of Use + Ward + Volume
    pdf.setDrawColor(...slate700);
    pdf.setFillColor(255, 255, 255);
    pdf.rect(rightBoxX, cy, rightBoxW, matrixH, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 5.4 : 6.5);
    pdf.setTextColor(...primaryRgb);
    pdf.text("PÉRIODE D'UTILISATION / PERIOD OF USE", rightBoxX + 2.5, cy + 4.5);
    pdf.setDrawColor(...slate300);
    pdf.line(rightBoxX + 2, cy + 6.0, rightBoxX + rightBoxW - 2, cy + 6.0);

    const periodItems = [
      {label: 'Date de début / Opening date:', value: val('opening_date')},
      {label: 'Date de fin / Closing date:', value: val('closing_date')},
      {label: 'Service / Ward:', value: val('ward_service')},
      {label: 'N° Registre / Volume:', value: val('register_volume')},
    ];
    periodItems.forEach((item, idx) => {
      const py = cy + 10.5 + idx * (isA5 ? 4.0 : 5.2);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isA5 ? 4.8 : 5.7);
      pdf.setTextColor(...slate700);
      pdf.text(item.label, rightBoxX + 2.5, py);
      if (item.value) {
        pdf.setFont('courier', 'bold');
        pdf.setTextColor(...slate900);
        pdf.text(item.value, rightBoxX + rightBoxW - 2.5, py, {align: 'right'});
      } else {
        pdf.setDrawColor(...slate400);
        pdf.line(rightBoxX + rightBoxW * 0.56, py + 0.4, rightBoxX + rightBoxW - 2.5, py + 0.4);
      }
    });

    cursorY = startY + frameH + 4;
  };

  /**
   * Renders the verbatim 2-page bilingual MINSANTE Instructions booklet into the PDF
   * (Page 1: Section 1 + Cols 1–8 incl. Col 2 rollover sub-table; Page 2: Cols 9–24 + Section 3)
   */
  const drawMinsanteInstructionsPagesPdf = () => {
    const redInk: [number, number, number] = [185, 28, 28];
    const halfGap = 4;

    const splitEx = (ex: string, lang: 'en' | 'fr') => {
      const parts = ex.split(' / ');
      return parts.length === 2 ? (lang === 'en' ? parts[0] : parts[1]) : ex;
    };

    const drawInstTableBlock = (
      cols: RegisterColumnSpec[],
      lang: 'en' | 'fr',
      bx: number,
      by: number,
      bw: number,
      compact = false,
    ): number => {
      const c1W = bw * 0.08;
      const c2W = bw * 0.19;
      const c4W = bw * 0.21;
      const c3W = bw - c1W - c2W - c4W;
      const fSize = compact ? (isA5 ? 3.5 : 4.2) : isA5 ? 3.8 : 4.6;
      const lineStep = compact ? (isA5 ? 1.5 : 1.85) : isA5 ? 1.7 : 2.1;
      const headH = compact ? 4.0 : 4.6;

      // Table Header
      pdf.setFillColor(220, 226, 234);
      pdf.setDrawColor(...slate700);
      pdf.setLineWidth(0.2);
      pdf.rect(bx, by, bw, headH, 'FD');
      pdf.line(bx + c1W, by, bx + c1W, by + headH);
      pdf.line(bx + c1W + c2W, by, bx + c1W + c2W, by + headH);
      pdf.line(bx + c1W + c2W + c3W, by, bx + c1W + c2W + c3W, by + headH);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(fSize);
      pdf.setTextColor(...slate900);
      pdf.text(lang === 'en' ? 'Col N°' : 'N° Col', bx + c1W / 2, by + headH / 2 + 0.8, {align: 'center'});
      pdf.text(lang === 'en' ? 'Title' : 'Intitulé', bx + c1W + c2W / 2, by + headH / 2 + 0.8, {align: 'center'});
      pdf.text(lang === 'en' ? 'Instruction' : 'Instructions', bx + c1W + c2W + c3W / 2, by + headH / 2 + 0.8, {align: 'center'});
      pdf.text(lang === 'en' ? 'Example / Std' : 'Exemple / Norme', bx + c1W + c2W + c3W + c4W / 2, by + headH / 2 + 0.8, {align: 'center'});

      let ty = by + headH;

      for (const col of cols) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(fSize);
        const titleTxt = lang === 'en' ? col.enLabel : col.frLabel;
        const instTxt = lang === 'en' ? col.enInstruction : col.frInstruction;
        const exTxt = splitEx(col.example, lang);

        const titleLines = pdf.splitTextToSize(titleTxt, c2W - 1.6) as string[];
        const instLines = pdf.splitTextToSize(instTxt, c3W - 1.8) as string[];
        const exLines = pdf.splitTextToSize(exTxt, c4W - 1.6) as string[];
        const isCol2 = col.colNum === 2;
        const subTableRows = MINSANTE_COL2_ROLLOVER_EXAMPLES.length + 1;
        const minSubH = isCol2 ? subTableRows * (isA5 ? 1.8 : 2.15) + 0.6 : 0;
        const maxLines = Math.max(titleLines.length, instLines.length, exLines.length, 1);
        const rh = Math.max(maxLines * lineStep + 1.4, minSubH, compact ? 4.2 : 5.0);

        pdf.setDrawColor(...slate500);
        pdf.setLineWidth(0.16);
        pdf.rect(bx, ty, bw, rh, 'S');
        pdf.line(bx + c1W, ty, bx + c1W, ty + rh);
        pdf.line(bx + c1W + c2W, ty, bx + c1W + c2W, ty + rh);
        pdf.line(bx + c1W + c2W + c3W, ty, bx + c1W + c2W + c3W, ty + rh);

        // Col number
        pdf.setFont('courier', 'bold');
        pdf.setFontSize(fSize + 0.3);
        pdf.setTextColor(...(col.isRedDate ? redInk : slate900));
        pdf.text(String(col.colNum), bx + c1W / 2, ty + rh / 2 + 0.8, {align: 'center'});

        // Title
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(fSize);
        pdf.setTextColor(...slate900);
        titleLines.forEach((ln, idx) => {
          pdf.text(ln, bx + c1W + 0.8, ty + 2.0 + idx * lineStep);
        });

        // Instruction
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(...slate700);
        instLines.forEach((ln, idx) => {
          pdf.text(ln, bx + c1W + c2W + 0.9, ty + 2.0 + idx * lineStep);
        });

        // Example (or Col 2 Nested Rollover Sub-Table)
        const exX = bx + c1W + c2W + c3W;
        if (isCol2) {
          const subRowH = rh / subTableRows;
          const dateW = c4W * 0.66;
          pdf.setFillColor(241, 245, 249);
          pdf.rect(exX, ty, c4W, subRowH, 'F');
          pdf.setDrawColor(...slate400);
          pdf.setLineWidth(0.12);
          pdf.line(exX + dateW, ty, exX + dateW, ty + rh);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(fSize - 0.5);
          pdf.setTextColor(...slate900);
          pdf.text(lang === 'en' ? 'Date' : 'Date du jour', exX + dateW / 2, ty + subRowH * 0.72, {align: 'center'});
          pdf.text('N°', exX + dateW + (c4W - dateW) / 2, ty + subRowH * 0.72, {align: 'center'});
          MINSANTE_COL2_ROLLOVER_EXAMPLES.forEach((exItem, rI) => {
            const ry = ty + (rI + 1) * subRowH;
            pdf.line(exX, ry, exX + c4W, ry);
            pdf.setFont('courier', 'normal');
            pdf.setFontSize(fSize - 0.5);
            pdf.setTextColor(...slate700);
            pdf.text(exItem.date || '—', exX + dateW / 2, ry + subRowH * 0.72, {align: 'center'});
            pdf.setFont('courier', 'bold');
            pdf.text(exItem.num, exX + dateW + (c4W - dateW) / 2, ry + subRowH * 0.72, {align: 'center'});
          });
        } else {
          pdf.setFont(col.isRedDate ? 'courier' : 'helvetica', col.isRedDate ? 'bold' : 'normal');
          pdf.setFontSize(fSize);
          pdf.setTextColor(...(col.isRedDate ? redInk : slate900));
          exLines.forEach((ln, idx) => {
            pdf.text(ln, exX + c4W / 2, ty + 2.0 + idx * lineStep, {align: 'center'});
          });
        }

        ty += rh;
      }
      return ty;
    };

    // ---- INSTRUCTIONS PAGE 1 (A4 Landscape: EN Left / FR Right — Sec 1 + Cols 1–8) ----
    startNewPage();
    const halfW = (contentW - halfGap) / 2;
    const leftX = marginX;
    const rightX = marginX + halfW + halfGap;
    const cols1to8 = ADMISSION_REGISTER_COLUMNS.filter((c) => c.colNum <= 8);
    const cols9to24 = ADMISSION_REGISTER_COLUMNS.filter((c) => c.colNum >= 9);

    const drawPage1Half = (lang: 'en' | 'fr', hx: number) => {
      let y = cursorY;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isA5 ? 5.6 : 6.8);
      pdf.setTextColor(...primaryRgb);
      pdf.text(
        lang === 'en' ? MINSANTE_GENERAL_PRESENTATION.enTitle : MINSANTE_GENERAL_PRESENTATION.frTitle,
        hx + halfW / 2,
        y + 2.2,
        {align: 'center'},
      );
      pdf.setDrawColor(...slate700);
      pdf.setLineWidth(0.25);
      pdf.line(hx, y + 3.6, hx + halfW, y + 3.6);
      y += 5.5;

      const bodySize = isA5 ? 4.0 : 4.7;
      const bodyStep = isA5 ? 1.7 : 2.05;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(bodySize + 0.3);
      pdf.setTextColor(...slate900);
      pdf.text(
        lang === 'en' ? MINSANTE_GENERAL_PRESENTATION.enSec1Heading : MINSANTE_GENERAL_PRESENTATION.frSec1Heading,
        hx,
        y,
      );
      y += bodyStep + 0.4;

      const sec1Paras = lang === 'en'
        ? MINSANTE_GENERAL_PRESENTATION.enSec1Paragraphs
        : MINSANTE_GENERAL_PRESENTATION.frSec1Paragraphs;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(bodySize);
      pdf.setTextColor(...slate700);
      for (const para of sec1Paras) {
        const lines = pdf.splitTextToSize(para, halfW) as string[];
        pdf.text(lines, hx, y);
        y += lines.length * bodyStep + 0.8;
      }

      // Shaded Banner
      pdf.setFillColor(226, 232, 240);
      pdf.setDrawColor(...slate600);
      pdf.setLineWidth(0.2);
      pdf.rect(hx, y, halfW, 4.2, 'FD');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(bodySize + 0.5);
      pdf.setTextColor(...slate900);
      pdf.text(
        lang === 'en' ? MINSANTE_GENERAL_PRESENTATION.enBanner : MINSANTE_GENERAL_PRESENTATION.frBanner,
        hx + halfW / 2,
        y + 2.9,
        {align: 'center'},
      );
      y += 6.2;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(bodySize);
      pdf.setTextColor(...slate900);
      pdf.text(
        lang === 'en' ? MINSANTE_GENERAL_PRESENTATION.enSubLead : MINSANTE_GENERAL_PRESENTATION.frSubLead,
        hx,
        y,
      );
      y += bodyStep + 0.5;

      const wfParas = lang === 'en'
        ? MINSANTE_GENERAL_PRESENTATION.enWorkflowParagraphs
        : MINSANTE_GENERAL_PRESENTATION.frWorkflowParagraphs;
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(...slate700);
      for (const para of wfParas) {
        const lines = pdf.splitTextToSize(para, halfW) as string[];
        pdf.text(lines, hx, y);
        y += lines.length * bodyStep + 0.7;
      }

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(bodySize + 0.3);
      pdf.setTextColor(...slate900);
      pdf.text(lang === 'en' ? '2. Filling the form:' : '2. Remplissage :', hx, y + 0.8);
      y += 2.2;

      drawInstTableBlock(cols1to8, lang, hx, y, halfW, false);
    };

    drawPage1Half('en', leftX);
    pdf.setDrawColor(...slate300);
    pdf.setLineWidth(0.2);
    pdf.line(marginX + halfW + halfGap / 2, cursorY, marginX + halfW + halfGap / 2, maxY - 2);
    drawPage1Half('fr', rightX);

    // ---- INSTRUCTIONS PAGE 2 (A4 Landscape: EN Left / FR Right — Cols 9–24 + Sec 3) ----
    startNewPage();
    const drawPage2Half = (lang: 'en' | 'fr', hx: number) => {
      let y = drawInstTableBlock(cols9to24, lang, hx, cursorY, halfW, true);
      y += 2.5;
      const bodySize = isA5 ? 3.8 : 4.5;
      const bodyStep = isA5 ? 1.6 : 1.95;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(bodySize + 0.3);
      pdf.setTextColor(...slate900);
      pdf.text(
        lang === 'en' ? MINSANTE_EXPLOITATION_SECTION.enHeading : MINSANTE_EXPLOITATION_SECTION.frHeading,
        hx,
        y,
      );
      y += bodyStep + 0.4;
      const expParas = lang === 'en'
        ? MINSANTE_EXPLOITATION_SECTION.enParagraphs
        : MINSANTE_EXPLOITATION_SECTION.frParagraphs;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(bodySize);
      pdf.setTextColor(...slate700);
      for (const para of expParas) {
        const lines = pdf.splitTextToSize(para, halfW) as string[];
        pdf.text(lines, hx, y);
        y += lines.length * bodyStep + 0.8;
      }
    };

    drawPage2Half('en', leftX);
    pdf.setDrawColor(...slate300);
    pdf.setLineWidth(0.2);
    pdf.line(marginX + halfW + halfGap / 2, cursorY, marginX + halfW + halfGap / 2, maxY - 2);
    drawPage2Half('fr', rightX);
  };

  const drawConsultationCoverSheetPdf = () => {
    const brandingFallbacks: Record<string, string> = {
      regional_delegation: branding.regionalDelegation ?? '',
      health_district: branding.healthDistrict ?? '',
      health_area: branding.healthArea ?? '',
      health_unit_name: branding.hospitalName ?? '',
    };
    const val = (k: string) =>
      isBlank ? '' : String(formData[k] ?? '') || brandingFallbacks[k] || '';
    if (maxY - cursorY < 75) {
      startNewPage();
    }
    const startY = cursorY;
    const frameH = isA5 ? 74 : 92;

    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.9);
    pdf.rect(marginX, startY, contentW, frameH, 'S');
    pdf.setDrawColor(...slate500);
    pdf.setLineWidth(0.28);
    pdf.rect(marginX + 1.5, startY + 1.5, contentW - 3, frameH - 3, 'S');

    let cy = startY + (isA5 ? 6 : 8);
    const leftCx = marginX + contentW * 0.17;
    const midCx = marginX + contentW * 0.5;
    const rightCx = marginX + contentW * 0.83;

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 6.0 : 7.4);
    pdf.setTextColor(...slate900);
    pdf.text('RÉPUBLIQUE DU CAMEROUN', leftCx, cy, {align: 'center'});
    pdf.text('REPUBLIC OF CAMEROON', rightCx, cy, {align: 'center'});
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(isA5 ? 5.0 : 6.2);
    pdf.setTextColor(...slate700);
    pdf.text('Paix - Travail - Patrie', leftCx, cy + 3.2, {align: 'center'});
    pdf.text('Peace - Work - Fatherland', rightCx, cy + 3.2, {align: 'center'});
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 5.4 : 6.6);
    pdf.setTextColor(...slate900);
    pdf.text('Ministère de la Santé Publique', leftCx, cy + 6.6, {align: 'center'});
    pdf.text('Ministry of Public Health', rightCx, cy + 6.6, {align: 'center'});

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 11.0 : 14.5);
    pdf.setTextColor(...primaryRgb);
    pdf.text('REGISTRE DE CONSULTATION', midCx, cy + 2.5, {align: 'center'});
    pdf.setFontSize(isA5 ? 8.0 : 10.5);
    pdf.setTextColor(...slate700);
    pdf.text("DOCTOR'S CONSULTATION NOTES BOOK", midCx, cy + 7.5, {align: 'center'});

    cy += isA5 ? 12 : 14;
    const innerX = marginX + 5;
    const innerW = contentW - 10;
    const barH = isA5 ? 6.5 : 8.2;

    const bars: Array<{key: string; label: string; leftFrac: number}> = [
      {
        key: 'regional_delegation',
        label: 'DÉLÉGATION RÉGIONALE / REGIONAL DELEGATION :',
        leftFrac: 0.44,
      },
      {key: 'health_district', label: 'DISTRICT DE SANTÉ / HEALTH DISTRICT :', leftFrac: 0.36},
      {key: 'health_area', label: 'AIRE DE SANTÉ / HEALTH AREA :', leftFrac: 0.34},
      {key: 'health_unit_name', label: 'FORMATION SANITAIRE / HEALTH FACILITY :', leftFrac: 0.38},
    ];

    for (const bar of bars) {
      const lw = innerW * bar.leftFrac;
      pdf.setFillColor(43, 53, 68);
      pdf.setDrawColor(...slate700);
      pdf.setLineWidth(0.25);
      pdf.rect(innerX, cy, lw, barH, 'FD');
      pdf.setFillColor(255, 255, 255);
      pdf.rect(innerX + lw, cy, innerW - lw, barH, 'FD');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isA5 ? 5.2 : 6.4);
      pdf.setTextColor(255, 255, 255);
      pdf.text(pdf.splitTextToSize(bar.label, lw - 3)[0] ?? bar.label, innerX + 2.2, cy + barH / 2 + 1.0);
      const v = val(bar.key);
      if (v) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(isA5 ? 6.4 : 7.8);
        pdf.setTextColor(...slate900);
        pdf.text(pdf.splitTextToSize(v, innerW - lw - 4)[0] ?? v, innerX + lw + 2.5, cy + barH / 2 + 1.0);
      }
      cy += barH + (isA5 ? 2.0 : 2.6);
    }

    cy += 1.5;
    const cards = [
      {label: 'SERVICE / CLINIC', val: val('clinic_service')},
      {label: 'SALLE / BOX', val: val('consultation_room')},
      {label: 'MÉDECIN / LEAD MD', val: val('attending_doctor')},
      {label: 'N° VOLUME / PERIOD', val: val('book_volume')},
    ];
    const gap = 3;
    const cardW = (innerW - gap * 3) / 4;
    const cardH = isA5 ? 12 : 16;
    cards.forEach((c, i) => {
      const cx = innerX + i * (cardW + gap);
      pdf.setDrawColor(...slate700);
      pdf.setFillColor(255, 255, 255);
      pdf.rect(cx, cy, cardW, cardH, 'FD');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isA5 ? 4.8 : 5.8);
      pdf.setTextColor(...primaryRgb);
      pdf.text(c.label, cx + 2.2, cy + 4.2);
      if (c.val) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(isA5 ? 6.0 : 7.2);
        pdf.setTextColor(...slate900);
        pdf.text(pdf.splitTextToSize(c.val, cardW - 4.4)[0] ?? c.val, cx + 2.2, cy + cardH - 3.6);
      } else {
        pdf.setDrawColor(...slate400);
        pdf.line(cx + 2.2, cy + cardH - 3.2, cx + cardW - 2.2, cy + cardH - 3.2);
      }
    });

    cursorY = startY + frameH + 4;
  };

  template.schemaJson.sections.forEach((section, idx) => {
    if (hasWideRegister && section.id === 'cover_identification') {
      drawMinsanteCoverSheetPdf();
      drawMinsanteInstructionsPagesPdf();
      return;
    }
    if (hasWideRegister && section.id === 'consultation_book_cover') {
      drawConsultationCoverSheetPdf();
      return;
    }
    if (hasWideRegister && section.id === 'unified_24col_register') {
      // Open-book Long Horizontal Landscape Page (3xA4 891×210 mm / 4xA4 1188×210 mm / 2xA4 594×210 mm)
      startNewPage(wideRegisterPageFormat);
    }
    if (section.id === 'unified_consultation_book' && !isLongPaper) {
      startNewPage(wideRegisterPageFormat);
    }
    const sectionCustomFields = customFields.filter((cf) => cf.sectionId === section.id);
    const combined: TemplateField[] = [...section.fields, ...sectionCustomFields];
    renderSection(trPdf(section.title), section.columns, combined, String(idx + 1));
  });

  const knownSectionIds = new Set(template.schemaJson.sections.map((s) => s.id));
  const orphanCustom = customFields.filter((cf) => !knownSectionIds.has(cf.sectionId));
  if (orphanCustom.length > 0) {
    renderSection('Additional Clinical Fields', 4, orphanCustom);
  }

  // ---- AUTHORIZED INSTITUTIONAL SIGNATURE & STAMP BLOCK ----
  const hasAuthBlock = Boolean(sigImg || stampImg || branding.signatureName);
  if (hasAuthBlock) {
    const authH = isA5 ? 24 : 29;
    ensureSpace(authH + 4);
    pdf.setDrawColor(...slate200);
    pdf.setLineWidth(0.25);
    pdf.line(marginX, cursorY, pageW - marginX, cursorY);
    cursorY += 3;

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(smallFont - 0.3);
    pdf.setTextColor(...slate500);
    pdf.text('AUTHORIZED INSTITUTIONAL SIGNATORY', marginX, cursorY + 2);
    let sy = cursorY + 4;

    if (sigImg) {
      const f = fitWithin(sigImg.width, sigImg.height, 44, isA5 ? 10 : 13);
      pdf.addImage(sigImg.dataUrl, 'PNG', marginX, sy, f.w, f.h);
      sy += f.h + 1;
    } else {
      sy += isA5 ? 7 : 9;
    }
    pdf.setDrawColor(...slate400);
    pdf.line(marginX, sy, marginX + 52, sy);
    sy += 3;
    if (branding.signatureName) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(baseFont - 0.2);
      pdf.setTextColor(...primaryRgb);
      pdf.text(branding.signatureName, marginX, sy);
      sy += 3;
    }
    if (branding.signatureTitle) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(smallFont);
      pdf.setTextColor(...slate600);
      pdf.text(branding.signatureTitle, marginX, sy);
      sy += 2.6;
    }
    if (branding.authorizationNumber) {
      pdf.setFont('courier', 'normal');
      pdf.setFontSize(smallFont - 0.4);
      pdf.setTextColor(...slate500);
      pdf.text(`Auth. No.: ${branding.authorizationNumber}`, marginX, sy);
    }

    if (stampImg) {
      const stampMax = isA5 ? 16 : 21;
      const f = fitWithin(stampImg.width, stampImg.height, stampMax, stampMax);
      const sx = pageW - marginX - f.w;
      pdf.addImage(stampImg.dataUrl, 'PNG', sx, cursorY + 1, f.w, f.h);
      pdf.setFont('courier', 'normal');
      pdf.setFontSize(isA5 ? 4.4 : 5.0);
      pdf.setTextColor(...slate500);
      pdf.text('OFFICIAL STAMP', sx + f.w / 2, cursorY + 1 + f.h + 2.4, {align: 'center'});
    }

    cursorY += authH;
  }

  // ---- CERTIFICATE SECURITY VERIFICATION STRIP + ENGRAVED MEDALLION SEAL ----
  if (isCertificate) {
    const stripH = isA5 ? 17 : 20;
    ensureSpace(stripH + 3);
    cursorY += 2.5;

    pdf.setFillColor(...mixWithWhite(primaryRgb, 0.96));
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.32);
    pdf.rect(marginX, cursorY, contentW, stripH, 'FD');

    // Subtle diagonal anti-copy hatch inside verification strip
    pdf.setDrawColor(...mixWithWhite(primaryRgb, 0.92));
    pdf.setLineWidth(0.12);
    for (let hx = marginX; hx < marginX + contentW + stripH; hx += 3.2) {
      const x1 = Math.max(marginX, hx - stripH);
      const y1 = x1 === marginX ? cursorY + (hx - marginX) : cursorY + stripH;
      const x2 = Math.min(marginX + contentW, hx);
      const y2 = x2 === marginX + contentW ? cursorY + (hx - (marginX + contentW)) : cursorY;
      pdf.line(x1, Math.min(cursorY + stripH, y1), x2, Math.max(cursorY, y2));
    }

    const sealOuterR = isA5 ? 6.6 : 7.8;
    const sealInnerR = sealOuterR * 0.84;
    const sealCx = marginX + contentW - sealOuterR - 3.5;
    const sealCy = cursorY + stripH / 2;
    const textMaxW = sealCx - sealOuterR - marginX - 6;

    // Dark-blue shield badge box on left
    const badgeSize = isA5 ? 5.2 : 6.2;
    const badgeX = marginX + 3;
    const badgeY = cursorY + (isA5 ? 3.2 : 3.8);
    pdf.setFillColor(...primaryRgb);
    pdf.rect(badgeX, badgeY, badgeSize, badgeSize, 'F');
    pdf.setDrawColor(255, 255, 255);
    pdf.setLineWidth(0.35);
    // Crisp checkmark inside dark-blue badge
    pdf.line(badgeX + badgeSize * 0.25, badgeY + badgeSize * 0.52, badgeX + badgeSize * 0.44, badgeY + badgeSize * 0.72);
    pdf.line(badgeX + badgeSize * 0.44, badgeY + badgeSize * 0.72, badgeX + badgeSize * 0.76, badgeY + badgeSize * 0.30);

    const tx = badgeX + badgeSize + 2.8;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 5.5 : 6.3);
    pdf.setTextColor(...primaryRgb);
    pdf.text('CERTIFICATE SECURITY & ANTI-COUNTERFEIT LAYERS VERIFIED', tx, cursorY + (isA5 ? 4.8 : 5.6));

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 4.7 : 5.3);
    pdf.setTextColor(...slate600);
    const descLines = pdf.splitTextToSize(
      'Protected by fine-line guilloché wave field, interlocking corner rosettes, microprint rails, embossed watermark seal, and live QR registry verification.',
      textMaxW,
    ) as string[];
    pdf.text(descLines.slice(0, 2), tx, cursorY + (isA5 ? 7.8 : 9.1));

    const shortHash = doc?.contentHash
      ? `${doc.contentHash.slice(0, 10)}...${doc.contentHash.slice(-8)}`
      : `${template.code}-${verificationCode}`.slice(0, 18);
    pdf.setFont('courier', 'bold');
    pdf.setFontSize(isA5 ? 4.5 : 5.1);
    pdf.setTextColor(...primaryRgb);
    pdf.text(
      `Serial: ${verificationCode}   |   Fingerprint: ${shortHash}`,
      tx,
      cursorY + stripH - (isA5 ? 2.6 : 3.2),
    );

    // 24-point notched vector Certified Original Medallion Seal
    const points = 24;
    const starPts: Array<[number, number]> = [];
    for (let i = 0; i < points * 2; i += 1) {
      const r = i % 2 === 0 ? sealOuterR : sealInnerR;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      starPts.push([sealCx + Math.cos(angle) * r, sealCy + Math.sin(angle) * r]);
    }
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.32);
    pdf.moveTo(starPts[0][0], starPts[0][1]);
    for (let i = 1; i < starPts.length; i += 1) {
      pdf.lineTo(starPts[i][0], starPts[i][1]);
    }
    pdf.close();
    pdf.fillStroke();

    pdf.setDrawColor(...accentRgb);
    pdf.setLineWidth(0.26);
    pdf.circle(sealCx, sealCy, sealOuterR * 0.74, 'S');
    pdf.setFillColor(...mixWithWhite(primaryRgb, 0.93));
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.18);
    pdf.circle(sealCx, sealCy, sealOuterR * 0.56, 'FD');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 3.5 : 4.2);
    pdf.setTextColor(...primaryRgb);
    pdf.text('CERTIFIED', sealCx, sealCy - (isA5 ? 0.8 : 1.0), {align: 'center'});
    pdf.setTextColor(...accentRgb);
    pdf.setFontSize(isA5 ? 2.9 : 3.4);
    pdf.text('ORIGINAL', sealCx, sealCy + (isA5 ? 1.1 : 1.3), {align: 'center'});
    pdf.setFont('courier', 'normal');
    pdf.setTextColor(...primaryRgb);
    pdf.setFontSize(isA5 ? 2.2 : 2.6);
    pdf.text('QR VERIFIED', sealCx, sealCy + (isA5 ? 2.6 : 3.1), {align: 'center'});

    cursorY += stripH + 2;
  }

  // ---- APPLY FOOTER + PERMANENT ATTRIBUTION + PAGE NUMBERS TO ALL PAGES ----
  const totalPages = pageNumber;
  const generatedStamp = `${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;

  for (let p = 1; p <= totalPages; p += 1) {
    pdf.setPage(p);
    const curPageW = pdf.internal.pageSize.getWidth();
    const curPageH = pdf.internal.pageSize.getHeight();
    const curContentW = curPageW - marginX * 2;
    const fy = curPageH - footerReserve + 1.5;

    pdf.setDrawColor(...slate300);
    pdf.setLineWidth(0.28);
    pdf.line(marginX, fy, curPageW - marginX, fy);

    const footerNote = template.schemaJson.footerNote || branding.footerDisclaimer || '';
    let ly = fy + 2.8;
    if (footerNote && p === totalPages) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(isA5 ? 5.1 : 5.7);
      pdf.setTextColor(...slate600);
      const fn = pdf.splitTextToSize(footerNote, curContentW * 0.72)[0] ?? '';
      pdf.text(fn, marginX, ly);
      ly += 2.5;
    }

    pdf.setFont('courier', 'normal');
    pdf.setFontSize(isA5 ? 4.8 : 5.4);
    pdf.setTextColor(...slate500);
    pdf.text(
      `Ref: ${doc?.uid ?? 'MASTER-TEMPLATE'}  ·  Verify: ${verificationCode}  ·  ${Math.round(curPageW)}×${Math.round(curPageH)}mm  ·  Retain ${template.retentionYears} yrs`,
      marginX,
      ly,
    );
    pdf.text(`Generated: ${generatedStamp}`, curPageW - marginX, ly, {align: 'right'});
    ly += 2.4;

    if (doc?.contentHash && p === totalPages) {
      pdf.setFont('courier', 'normal');
      pdf.setFontSize(isA5 ? 4.2 : 4.8);
      pdf.setTextColor(...slate400);
      pdf.text(`SHA-256: ${doc.contentHash.slice(0, 72)}`, marginX, ly);
      ly += 2.3;
    }

    const attrY = curPageH - (isA5 ? 3.8 : 4.6);
    pdf.setDrawColor(...slate200);
    pdf.setLineWidth(0.2);
    pdf.line(marginX, attrY - 2.6, curPageW - marginX, attrY - 2.6);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 5.6 : 6.3);
    pdf.setTextColor(...primaryRgb);
    pdf.text('Powered by OPES CDMS', marginX, attrY);

    pdf.setFont('courier', 'normal');
    pdf.setFontSize(isA5 ? 5.0 : 5.6);
    pdf.setTextColor(...slate500);
    pdf.text(`Page ${p} of ${totalPages}`, curPageW - marginX, attrY, {align: 'right'});

    // ---- DIAGONAL LIFECYCLE STAMP (VOID / ADDENDUM) ----
    const isVoidDoc = doc?.status === 'VOID';
    const isAddendumDoc = Boolean(doc?.parentUid);
    if (isVoidDoc || isAddendumDoc) {
      const stampColor: [number, number, number] = isVoidDoc ? [185, 28, 28] : primaryRgb;
      const stampText = isVoidDoc ? 'VOID' : 'ADDENDUM';
      const stampSub = isVoidDoc
        ? `INVALIDATED${doc?.voidedByName ? ` · ${doc.voidedByName.toUpperCase()}` : ''}`
        : `AMENDS ${doc?.parentUid ?? ''}`;
      const stampOpacity = isVoidDoc ? 0.19 : 0.12;
      const GStateCtor = (pdf as unknown as {GState?: new (opts: {opacity: number}) => unknown}).GState;

      // Top metadata callout strip on page 1 so reason is always 100% readable
      if (p === 1) {
        const stripY = 2.6;
        const stripH = isA5 ? 4.4 : 5.2;
        const stripText = isVoidDoc
          ? `VOID — RECORD INVALIDATED${doc?.voidReason ? `: ${doc.voidReason}` : ''}${doc?.voidedByName ? ` (${doc.voidedByName})` : ''}`
          : `LINKED ADDENDUM TO ${doc?.parentUid}${doc?.amendmentReason ? ` — ${doc.amendmentReason}` : ''}`;
        pdf.setFillColor(...(isVoidDoc ? ([254, 242, 242] as [number, number, number]) : mixWithWhite(primaryRgb, 0.94)));
        pdf.setDrawColor(...stampColor);
        pdf.setLineWidth(0.32);
        pdf.rect(marginX, stripY, curContentW, stripH, 'FD');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(isA5 ? 4.9 : 5.6);
        pdf.setTextColor(...stampColor);
        const clipped = (pdf.splitTextToSize(stripText, curContentW - 4)[0] ?? stripText) as string;
        pdf.text(clipped, curPageW / 2, stripY + stripH / 2 + 1.0, {align: 'center'});
      }

      // Diagonal watermark stamp centered across page
      pdf.saveGraphicsState();
      if (GStateCtor) {
        try {
          pdf.setGState(new GStateCtor({opacity: stampOpacity}) as Parameters<typeof pdf.setGState>[0]);
        } catch {
          // fallback if viewer ignores GState
        }
      }
      pdf.setTextColor(...stampColor);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isVoidDoc ? (isA5 ? 58 : 82) : (isA5 ? 36 : 52));
      pdf.text(stampText, curPageW / 2, curPageH / 2 + 6, {
        align: 'center',
        angle: 35,
      });
      pdf.setFontSize(isA5 ? 8.5 : 11);
      pdf.text(
        (pdf.splitTextToSize(stampSub, 110)[0] ?? stampSub) as string,
        curPageW / 2 + 6,
        curPageH / 2 + 18,
        {
          align: 'center',
          angle: 35,
        },
      );
      pdf.restoreGraphicsState();
    }

    // ---- OPTIONAL COPY LABEL STAMP (e.g. FILE COPY / CONFIDENTIAL) ----
    const cleanCopyLabel = (opts.copyLabel ?? '').trim().toUpperCase();
    if (cleanCopyLabel) {
      const labelText = cleanCopyLabel.slice(0, 28);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isA5 ? 5.2 : 6.0);
      const badgeW = Math.max(20, pdf.getTextWidth(labelText) + 5.5);
      const badgeH = isA5 ? 3.8 : 4.4;
      const badgeX = curPageW - marginX - badgeW;
      const badgeY = isVoidDoc || isAddendumDoc ? (p === 1 ? 8.8 : 3.0) : 3.0;
      const isConf = labelText.includes('CONFIDENTIAL');
      const badgeColor: [number, number, number] = isConf ? [153, 27, 27] : primaryRgb;
      pdf.setFillColor(...(isConf ? ([254, 242, 242] as [number, number, number]) : ([241, 245, 249] as [number, number, number])));
      pdf.setDrawColor(...badgeColor);
      pdf.setLineWidth(0.3);
      pdf.roundedRect(badgeX, badgeY, badgeW, badgeH, 0.8, 0.8, 'FD');
      pdf.setTextColor(...badgeColor);
      pdf.text(labelText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.9, {align: 'center'});
    }
  }

  const baseName = doc?.uid ? `${doc.uid}-${template.code}` : `${template.code}-${mode}-${paperSize}`;
  const fileName = `${safeFileName(baseName)}.pdf`;
  return {blob: pdf.output('blob'), fileName};
}

export async function downloadClinicalPdf(opts: ExportClinicalPdfOptions): Promise<string> {
  const {blob, fileName} = await generateClinicalPdfBlob(opts);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}
