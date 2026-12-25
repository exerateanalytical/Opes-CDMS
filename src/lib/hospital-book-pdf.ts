import jsPDF from 'jspdf';
import type {HospitalBranding, PatientRecord} from '../shared/types.ts';

export type HospitalBookFormat = 'A5' | 'A5_2UP_SIDE_BY_SIDE' | 'A5_2UP_BOOKLET';
export type HospitalBookLanguage = 'BOTH' | 'EN' | 'FR';
export type HospitalBookTheme = 'navy' | 'teal' | 'burgundy' | 'forest' | 'mono' | 'brand';
export type WatermarkStyle = 'logo' | 'text' | 'cross' | 'none';
export type NotesLayoutStyle = 'cards' | 'lined';
export type CoverStyle = 'executive' | 'editorial';

export interface HospitalBookConfig {
  hospitalName: string;
  tagline: string;
  address: string;
  phone: string;
  emergencyPhone: string;
  email: string;
  website: string;
  licenseNumber: string;
  regionalDelegation: string;
  healthDistrict: string;
  healthArea: string;
  showMinistryHeader: boolean;
  countryHeaderFr: string;
  countryHeaderEn: string;
  mottoFr: string;
  mottoEn: string;
  ministryHeaderFr: string;
  ministryHeaderEn: string;
  bookTitleFr: string;
  bookTitleEn: string;
  bookSubtitleFr: string;
  bookSubtitleEn: string;
  clinicHoursFr: string;
  clinicHoursEn: string;
  departmentsNoteFr: string;
  departmentsNoteEn: string;
  footerNoticeFr: string;
  footerNoticeEn: string;
  logoDataUrl: string;
  theme: HospitalBookTheme;
  primaryColor: string;
  language: HospitalBookLanguage;
  format: HospitalBookFormat;
  coverStyle: CoverStyle;
  notesLayout: NotesLayoutStyle;
  consultationPages: number;
  includeEmergencyPage: boolean;
  includeHistoryPage: boolean;
  includeVitalsPage: boolean;
  includeLabsPage: boolean;
  includeAppointmentsPage: boolean;
  includeBackCover: boolean;
  showCutGuide: boolean;
  showPageNumbers: boolean;
  watermarkStyle: WatermarkStyle;
  watermarkOpacity: number; // 0.03 to 0.14
  prefilledPatient?: PatientRecord | null;
}

export type BookPageKind =
  | 'cover'
  | 'emergency'
  | 'history'
  | 'notes'
  | 'vitals'
  | 'labs'
  | 'appointments'
  | 'back';

export interface BookPageSpec {
  pageNumber: number;
  kind: BookPageKind;
  notesIndex?: number;
}

export interface BookSheetPair {
  sheetIndex: number;
  left: BookPageSpec | null;
  right: BookPageSpec | null;
  sideLabel?: string;
}

export interface BookPalette {
  id: HospitalBookTheme;
  label: string;
  primary: string;
  primaryDark: string;
  accent: string;
  tint: string;
  tintAlt: string;
  border: string;
  borderLight: string;
  ink: string;
  inkMuted: string;
  inkFaint: string;
  alertBg: string;
  alertBorder: string;
  alertInk: string;
  isMono: boolean;
}

export const BOOK_PALETTE_OPTIONS: Array<{id: HospitalBookTheme; label: string; swatch: string; accent: string}> = [
  {id: 'navy', label: 'Navy', swatch: '#0F2942', accent: '#3B5B78'},
  {id: 'teal', label: 'Teal', swatch: '#115E59', accent: '#2C7A75'},
  {id: 'burgundy', label: 'Burgundy', swatch: '#6B1D2F', accent: '#8F3F52'},
  {id: 'forest', label: 'Forest', swatch: '#14532D', accent: '#2D6A4F'},
  {id: 'mono', label: 'B&W Print', swatch: '#111827', accent: '#4B5563'},
  {id: 'brand', label: 'Brand', swatch: '#0F2942', accent: '#475569'},
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-f]{6}$/i.test(clean)) return [15, 41, 66];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

/** Mixes a foreground color with white (amount 0 = foreground, 1 = pure white). */
function mixWithWhite(hex: string, whiteRatio: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(
    r + (255 - r) * whiteRatio,
    g + (255 - g) * whiteRatio,
    b + (255 - b) * whiteRatio,
  );
}

/** Darkens a color safely if it is too light for white text (prevents contrast collision). */
function ensureDarkInstitutional(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum <= 0.44) return rgbToHex(r, g, b);
  const factor = 0.40 / Math.max(lum, 0.01);
  return rgbToHex(r * factor, g * factor, b * factor);
}

/** Resolves a print-safe, zero-collision institutional palette shared by Preview & jsPDF. */
export function resolveBookPalette(config: Pick<HospitalBookConfig, 'theme' | 'primaryColor'>): BookPalette {
  if (config.theme === 'mono') {
    return {
      id: 'mono',
      label: 'Archival B&W',
      primary: '#111827',
      primaryDark: '#030712',
      accent: '#374151',
      tint: '#F3F4F6',
      tintAlt: '#F9FAFB',
      border: '#6B7280',
      borderLight: '#D1D5DB',
      ink: '#0F172A',
      inkMuted: '#374151',
      inkFaint: '#6B7280',
      alertBg: '#F3F4F6',
      alertBorder: '#111827',
      alertInk: '#111827',
      isMono: true,
    };
  }

  if (config.theme === 'teal') {
    return {
      id: 'teal',
      label: 'Clinical Teal',
      primary: '#115E59',
      primaryDark: '#0D433F',
      accent: '#1E293B',
      tint: '#F0F9F8',
      tintAlt: '#F7FCFB',
      border: '#8ABAB5',
      borderLight: '#CBD5E1',
      ink: '#0F172A',
      inkMuted: '#334155',
      inkFaint: '#64748B',
      alertBg: '#FEF2F2',
      alertBorder: '#991B1B',
      alertInk: '#7F1D1D',
      isMono: false,
    };
  }

  if (config.theme === 'burgundy') {
    return {
      id: 'burgundy',
      label: 'Royal Burgundy',
      primary: '#6B1D2F',
      primaryDark: '#4D1321',
      accent: '#334155',
      tint: '#FAF4F6',
      tintAlt: '#FCF8F9',
      border: '#CFA9B2',
      borderLight: '#D8CDD0',
      ink: '#111827',
      inkMuted: '#374151',
      inkFaint: '#6B7280',
      alertBg: '#FEF2F2',
      alertBorder: '#991B1B',
      alertInk: '#7F1D1D',
      isMono: false,
    };
  }

  if (config.theme === 'forest') {
    return {
      id: 'forest',
      label: 'Forest Green',
      primary: '#14532D',
      primaryDark: '#0E3B20',
      accent: '#334155',
      tint: '#F2F8F4',
      tintAlt: '#F8FCF9',
      border: '#A7C7B2',
      borderLight: '#CBD5E1',
      ink: '#0F172A',
      inkMuted: '#334155',
      inkFaint: '#64748B',
      alertBg: '#FEF2F2',
      alertBorder: '#991B1B',
      alertInk: '#7F1D1D',
      isMono: false,
    };
  }

  if (config.theme === 'brand' && /^#[0-9a-f]{6}$/i.test(config.primaryColor || '')) {
    const safePrimary = ensureDarkInstitutional(config.primaryColor);
    const [r, g, b] = hexToRgb(safePrimary);
    return {
      id: 'brand',
      label: 'Hospital Brand',
      primary: safePrimary,
      primaryDark: rgbToHex(r * 0.78, g * 0.78, b * 0.78),
      accent: '#334155',
      tint: mixWithWhite(safePrimary, 0.94),
      tintAlt: mixWithWhite(safePrimary, 0.97),
      border: mixWithWhite(safePrimary, 0.65),
      borderLight: '#CBD5E1',
      ink: '#0F172A',
      inkMuted: '#334155',
      inkFaint: '#64748B',
      alertBg: '#FEF2F2',
      alertBorder: '#991B1B',
      alertInk: '#7F1D1D',
      isMono: false,
    };
  }

  // Default: Institutional Navy + refined steel-blue tonal rule
  return {
    id: 'navy',
    label: 'Institutional Navy',
    primary: '#0F2942',
    primaryDark: '#091A2B',
    accent: '#3B5B78',
    tint: '#F1F5F9',
    tintAlt: '#F8FAFC',
    border: '#94A3B8',
    borderLight: '#CBD5E1',
    ink: '#0F172A',
    inkMuted: '#334155',
    inkFaint: '#64748B',
    alertBg: '#FEF2F2',
    alertBorder: '#991B1B',
    alertInk: '#7F1D1D',
    isMono: false,
  };
}

/** Backwards-compatible helper for light consumers. */
export function getBookThemeHex(config: HospitalBookConfig): {primary: string; accent: string; softBg: string} {
  const pal = resolveBookPalette(config);
  return {primary: pal.primary, accent: pal.accent, softBg: pal.tint};
}

export function buildDefaultHospitalBookConfig(branding: HospitalBranding): HospitalBookConfig {
  return {
    hospitalName: branding.hospitalName || 'OPES CDMS',
    tagline: branding.tagline || 'Compassion, Precision & Trust / Compassion, Précision & Confiance',
    address: branding.address || '',
    phone: branding.phone || '',
    emergencyPhone: branding.emergencyPhone || '',
    email: branding.email || '',
    website: branding.website || '',
    licenseNumber: branding.licenseNumber || '',
    regionalDelegation: branding.regionalDelegation || '',
    healthDistrict: branding.healthDistrict || '',
    healthArea: branding.healthArea || '',
    showMinistryHeader: true,
    countryHeaderFr: 'RÉPUBLIQUE DU CAMEROUN',
    countryHeaderEn: 'REPUBLIC OF CAMEROON',
    mottoFr: 'Paix – Travail – Patrie',
    mottoEn: 'Peace – Work – Fatherland',
    ministryHeaderFr: 'Ministère de la Santé Publique',
    ministryHeaderEn: 'Ministry of Public Health',
    bookTitleFr: 'CARNET DE SANTÉ',
    bookTitleEn: 'HOSPITAL CONSULTATION BOOK',
    bookSubtitleFr: 'Suivi Médical, Constantes & Prescriptions',
    bookSubtitleEn: 'Clinical Record, Vitals & Prescriptions',
    clinicHoursFr: 'Consultations : Lun – Sam 07h30 – 17h00 · Urgences : 24h/24',
    clinicHoursEn: 'Outpatient: Mon – Sat 07:30 – 17:00 · Emergency: 24/7',
    departmentsNoteFr: 'Médecine Générale · Pédiatrie · Maternité · Chirurgie · Laboratoire · Pharmacie',
    departmentsNoteEn: 'General Medicine · Pediatrics · Maternity · Surgery · Laboratory · Pharmacy',
    footerNoticeFr: 'Veuillez apporter ce carnet à chaque consultation et le conserver en lieu sûr.',
    footerNoticeEn: 'Please bring this book to every hospital visit and keep it in a safe place.',
    logoDataUrl: branding.logoDataUrl || '',
    theme: 'navy',
    primaryColor: branding.primaryColor || '#0F2942',
    language: 'BOTH',
    format: 'A5_2UP_BOOKLET',
    coverStyle: 'executive',
    notesLayout: 'cards',
    consultationPages: 5, // 1+1+1+5+1+1+1+1 = 12 pages exact (0 blank fillers!)
    includeEmergencyPage: true,
    includeHistoryPage: true,
    includeVitalsPage: true,
    includeLabsPage: true,
    includeAppointmentsPage: true,
    includeBackCover: true,
    showCutGuide: true,
    showPageNumbers: true,
    watermarkStyle: 'logo',
    watermarkOpacity: 0.06,
    prefilledPatient: null,
  };
}

export function buildBookPageSequence(config: HospitalBookConfig): BookPageSpec[] {
  const pages: BookPageSpec[] = [{pageNumber: 1, kind: 'cover'}];
  if (config.includeEmergencyPage) {
    pages.push({pageNumber: pages.length + 1, kind: 'emergency'});
  }
  if (config.includeHistoryPage) {
    pages.push({pageNumber: pages.length + 1, kind: 'history'});
  }
  const notesCount = Math.max(1, Math.min(40, Math.round(config.consultationPages || 5)));
  for (let i = 1; i <= notesCount; i++) {
    pages.push({pageNumber: pages.length + 1, kind: 'notes', notesIndex: i});
  }
  if (config.includeVitalsPage) {
    pages.push({pageNumber: pages.length + 1, kind: 'vitals'});
  }
  if (config.includeLabsPage) {
    pages.push({pageNumber: pages.length + 1, kind: 'labs'});
  }
  if (config.includeAppointmentsPage) {
    pages.push({pageNumber: pages.length + 1, kind: 'appointments'});
  }
  if (config.includeBackCover) {
    pages.push({pageNumber: pages.length + 1, kind: 'back'});
  }
  return pages;
}

export function buildBookSheetPairs(config: HospitalBookConfig): BookSheetPair[] {
  const pages = buildBookPageSequence(config);
  if (config.format === 'A5_2UP_SIDE_BY_SIDE') {
    const pairs: BookSheetPair[] = [];
    for (let i = 0; i < pages.length; i += 2) {
      pairs.push({
        sheetIndex: pairs.length + 1,
        left: pages[i] ?? null,
        right: pages[i + 1] ?? null,
      });
    }
    return pairs;
  }

  // Saddle-stitch booklet imposition (pads to multiple of 4, keeping Back Cover last)
  const padded: Array<BookPageSpec | null> = [...pages];
  if (config.includeBackCover && padded.length % 4 !== 0) {
    const backCover = padded.pop()!;
    while ((padded.length + 1) % 4 !== 0) {
      padded.push(null);
    }
    padded.push(backCover);
  } else {
    while (padded.length % 4 !== 0) {
      padded.push(null);
    }
  }

  const total = padded.length;
  const pairs: BookSheetPair[] = [];
  for (let i = 0; i < total / 2; i++) {
    const isFront = i % 2 === 0;
    const sheetNo = Math.floor(i / 2) + 1;
    const left = isFront ? padded[total - 1 - i] : padded[i];
    const right = isFront ? padded[i] : padded[total - 1 - i];
    pairs.push({
      sheetIndex: i + 1,
      left,
      right,
      sideLabel:
        config.language === 'FR'
          ? `Feuille ${sheetNo} · ${isFront ? 'Recto (Ext.)' : 'Verso (Int.)'}`
          : config.language === 'EN'
            ? `Sheet ${sheetNo} · ${isFront ? 'Front (Outside)' : 'Back (Inside)'}`
            : `Feuille/Sheet ${sheetNo} · ${isFront ? 'Recto/Front' : 'Verso/Back'}`,
    });
  }
  return pairs;
}

/** Bilingual text helper (never leaks untranslated words). */
export function biText(lang: HospitalBookLanguage, fr: string, en: string, sep = ' / '): string {
  if (lang === 'FR') return fr;
  if (lang === 'EN') return en;
  if (fr === en) return fr;
  return `${fr}${sep}${en}`;
}

// ---------------- Image & Watermark Asset Loading ----------------

interface LoadedLogoAsset {
  dataUrl: string;
  format: 'PNG' | 'JPEG';
  width: number;
  height: number;
  watermarkDataUrl?: string;
}

async function rasterizeToPngAndWatermark(
  src: string,
  watermarkOpacity: number,
): Promise<LoadedLogoAsset | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width || 240;
        const natH = img.naturalHeight || img.height || 240;
        const scale = Math.max(1, Math.min(4, 480 / Math.max(natW, natH)));
        const cw = Math.max(1, Math.round(natW * scale));
        const ch = Math.max(1, Math.round(natH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        const dataUrl = canvas.toDataURL('image/png');

        // Pre-composite watermark on pure white so printers render exact subtle opacity without GState bugs
        const wCanvas = document.createElement('canvas');
        wCanvas.width = cw;
        wCanvas.height = ch;
        const wCtx = wCanvas.getContext('2d');
        let watermarkDataUrl: string | undefined;
        if (wCtx) {
          wCtx.fillStyle = '#FFFFFF';
          wCtx.fillRect(0, 0, cw, ch);
          wCtx.globalAlpha = Math.max(0.03, Math.min(0.18, watermarkOpacity));
          wCtx.drawImage(img, 0, 0, cw, ch);
          watermarkDataUrl = wCanvas.toDataURL('image/png');
        }

        resolve({dataUrl, format: 'PNG', width: natW, height: natH, watermarkDataUrl});
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadLogoAsset(src: string, watermarkOpacity: number): Promise<LoadedLogoAsset | null> {
  if (!src) return null;
  if (src.startsWith('data:image/')) {
    const measured = await rasterizeToPngAndWatermark(src, watermarkOpacity);
    if (measured) return measured;
    const lower = src.slice(0, 40).toLowerCase();
    if (lower.startsWith('data:image/svg') || lower.startsWith('data:image/webp')) return null;
    const isJpeg = lower.startsWith('data:image/jpeg') || lower.startsWith('data:image/jpg');
    return {dataUrl: src, format: isJpeg ? 'JPEG' : 'PNG', width: 1, height: 1};
  }
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    const mime = (blob.type || '').toLowerCase();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('read failed'));
      reader.readAsDataURL(blob);
    });
    const measured = await rasterizeToPngAndWatermark(dataUrl, watermarkOpacity);
    if (measured) return measured;
    if (mime.includes('svg') || mime.includes('webp')) return null;
    const isJpeg = mime.includes('jpeg') || mime.includes('jpg');
    return {dataUrl, format: isJpeg ? 'JPEG' : 'PNG', width: 1, height: 1};
  } catch {
    return null;
  }
}

// ---------------- Vector Icon & Ornament Drawing Helpers ----------------

type MiniIconKind =
  | 'phone'
  | 'pin'
  | 'mail'
  | 'globe'
  | 'alert'
  | 'heart'
  | 'flask'
  | 'calendar'
  | 'user'
  | 'clipboard'
  | 'shield'
  | 'clock'
  | 'cross';

function drawCrossEmblem(
  pdf: jsPDF,
  cx: number,
  cy: number,
  radius: number,
  ringColor: [number, number, number],
  crossColor: [number, number, number],
  fillBg?: [number, number, number],
) {
  if (fillBg) {
    pdf.setFillColor(...fillBg);
    pdf.circle(cx, cy, radius, 'F');
  }
  pdf.setDrawColor(...ringColor);
  pdf.setLineWidth(Math.max(0.25, radius * 0.09));
  pdf.circle(cx, cy, radius, 'S');
  pdf.setLineWidth(Math.max(0.15, radius * 0.03));
  pdf.circle(cx, cy, radius * 0.84, 'S');

  // Crisp Swiss medical cross
  const armW = radius * 0.34;
  const armL = radius * 1.12;
  pdf.setFillColor(...crossColor);
  pdf.rect(cx - armW / 2, cy - armL / 2, armW, armL, 'F');
  pdf.rect(cx - armL / 2, cy - armW / 2, armL, armW, 'F');
}

function drawMiniIcon(
  pdf: jsPDF,
  kind: MiniIconKind,
  cx: number,
  cy: number,
  r: number,
  color: [number, number, number],
) {
  pdf.setDrawColor(...color);
  pdf.setFillColor(...color);
  pdf.setLineWidth(Math.max(0.2, r * 0.17));

  if (kind === 'cross') {
    const w = r * 0.55;
    pdf.rect(cx - w / 2, cy - r, w, r * 2, 'F');
    pdf.rect(cx - r, cy - w / 2, r * 2, w, 'F');
    return;
  }
  if (kind === 'phone') {
    pdf.roundedRect(cx - r * 0.65, cy - r * 0.85, r * 1.3, r * 1.7, r * 0.25, r * 0.25, 'S');
    pdf.circle(cx, cy + r * 0.52, r * 0.14, 'F');
    pdf.line(cx - r * 0.3, cy - r * 0.55, cx + r * 0.3, cy - r * 0.55);
    return;
  }
  if (kind === 'pin') {
    pdf.circle(cx, cy - r * 0.25, r * 0.58, 'S');
    pdf.line(cx - r * 0.42, cy + r * 0.15, cx, cy + r * 0.92);
    pdf.line(cx + r * 0.42, cy + r * 0.15, cx, cy + r * 0.92);
    pdf.circle(cx, cy - r * 0.25, r * 0.2, 'F');
    return;
  }
  if (kind === 'mail') {
    pdf.rect(cx - r * 0.9, cy - r * 0.62, r * 1.8, r * 1.24, 'S');
    pdf.line(cx - r * 0.9, cy - r * 0.62, cx, cy + r * 0.1);
    pdf.line(cx + r * 0.9, cy - r * 0.62, cx, cy + r * 0.1);
    return;
  }
  if (kind === 'globe') {
    pdf.circle(cx, cy, r * 0.85, 'S');
    pdf.ellipse(cx, cy, r * 0.42, r * 0.85, 'S');
    pdf.line(cx - r * 0.85, cy, cx + r * 0.85, cy);
    return;
  }
  if (kind === 'alert') {
    pdf.line(cx, cy - r * 0.9, cx - r * 0.92, cy + r * 0.78);
    pdf.line(cx, cy - r * 0.9, cx + r * 0.92, cy + r * 0.78);
    pdf.line(cx - r * 0.92, cy + r * 0.78, cx + r * 0.92, cy + r * 0.78);
    pdf.line(cx, cy - r * 0.35, cx, cy + r * 0.25);
    pdf.circle(cx, cy + r * 0.52, r * 0.11, 'F');
    return;
  }
  if (kind === 'heart') {
    // ECG pulse line
    pdf.line(cx - r * 0.95, cy, cx - r * 0.45, cy);
    pdf.line(cx - r * 0.45, cy, cx - r * 0.2, cy - r * 0.75);
    pdf.line(cx - r * 0.2, cy - r * 0.75, cx + r * 0.15, cy + r * 0.75);
    pdf.line(cx + r * 0.15, cy + r * 0.75, cx + r * 0.4, cy);
    pdf.line(cx + r * 0.4, cy, cx + r * 0.95, cy);
    return;
  }
  if (kind === 'flask') {
    pdf.line(cx - r * 0.32, cy - r * 0.85, cx + r * 0.32, cy - r * 0.85);
    pdf.line(cx - r * 0.25, cy - r * 0.85, cx - r * 0.25, cy - r * 0.25);
    pdf.line(cx + r * 0.25, cy - r * 0.85, cx + r * 0.25, cy - r * 0.25);
    pdf.line(cx - r * 0.25, cy - r * 0.25, cx - r * 0.82, cy + r * 0.78);
    pdf.line(cx + r * 0.25, cy - r * 0.25, cx + r * 0.82, cy + r * 0.78);
    pdf.line(cx - r * 0.82, cy + r * 0.78, cx + r * 0.82, cy + r * 0.78);
    pdf.line(cx - r * 0.52, cy + r * 0.3, cx + r * 0.52, cy + r * 0.3);
    return;
  }
  if (kind === 'calendar') {
    pdf.rect(cx - r * 0.82, cy - r * 0.65, r * 1.64, r * 1.45, 'S');
    pdf.line(cx - r * 0.82, cy - r * 0.18, cx + r * 0.82, cy - r * 0.18);
    pdf.line(cx - r * 0.42, cy - r * 0.92, cx - r * 0.42, cy - r * 0.48);
    pdf.line(cx + r * 0.42, cy - r * 0.92, cx + r * 0.42, cy - r * 0.48);
    return;
  }
  if (kind === 'user') {
    pdf.circle(cx, cy - r * 0.35, r * 0.38, 'S');
    pdf.line(cx - r * 0.72, cy + r * 0.8, cx - r * 0.45, cy + r * 0.22);
    pdf.line(cx + r * 0.72, cy + r * 0.8, cx + r * 0.45, cy + r * 0.22);
    pdf.line(cx - r * 0.45, cy + r * 0.22, cx + r * 0.45, cy + r * 0.22);
    return;
  }
  if (kind === 'clipboard') {
    pdf.rect(cx - r * 0.72, cy - r * 0.68, r * 1.44, r * 1.56, 'S');
    pdf.rect(cx - r * 0.32, cy - r * 0.9, r * 0.64, r * 0.38, 'FD');
    pdf.line(cx - r * 0.42, cy - r * 0.1, cx + r * 0.42, cy - r * 0.1);
    pdf.line(cx - r * 0.42, cy + r * 0.32, cx + r * 0.42, cy + r * 0.32);
    return;
  }
  if (kind === 'shield') {
    pdf.line(cx, cy - r * 0.88, cx + r * 0.75, cy - r * 0.55);
    pdf.line(cx, cy - r * 0.88, cx - r * 0.75, cy - r * 0.55);
    pdf.line(cx - r * 0.75, cy - r * 0.55, cx - r * 0.58, cy + r * 0.25);
    pdf.line(cx + r * 0.75, cy - r * 0.55, cx + r * 0.58, cy + r * 0.25);
    pdf.line(cx - r * 0.58, cy + r * 0.25, cx, cy + r * 0.9);
    pdf.line(cx + r * 0.58, cy + r * 0.25, cx, cy + r * 0.9);
    pdf.line(cx - r * 0.35, cy, cx + r * 0.35, cy);
    pdf.line(cx, cy - r * 0.35, cx, cy + r * 0.35);
    return;
  }
  if (kind === 'clock') {
    pdf.circle(cx, cy, r * 0.85, 'S');
    pdf.line(cx, cy, cx, cy - r * 0.48);
    pdf.line(cx, cy, cx + r * 0.38, cy + r * 0.18);
  }
}

function drawCornerBrackets(
  pdf: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  color: [number, number, number],
) {
  pdf.setDrawColor(...color);
  pdf.setLineWidth(0.55);
  // Top-left
  pdf.line(x, y, x + len, y);
  pdf.line(x, y, x, y + len);
  // Top-right
  pdf.line(x + w, y, x + w - len, y);
  pdf.line(x + w, y, x + w, y + len);
  // Bottom-left
  pdf.line(x, y + h, x + len, y + h);
  pdf.line(x, y + h, x, y + h - len);
  // Bottom-right
  pdf.line(x + w, y + h, x + w - len, y + h);
  pdf.line(x + w, y + h, x + w, y + h - len);
}

function drawWatermark(
  pdf: jsPDF,
  offsetX: number,
  W: number,
  H: number,
  config: HospitalBookConfig,
  pal: BookPalette,
  logoAsset: LoadedLogoAsset | null,
) {
  if (config.watermarkStyle === 'none') return;
  const cx = offsetX + W / 2;
  const cy = H / 2 + 4;
  const alpha = Math.max(0.03, Math.min(0.16, config.watermarkOpacity || 0.06));
  // Pre-blend with white so laser & inkjet printers render crisp uniform watermarks
  const wmRgb = hexToRgb(mixWithWhite(pal.primary, 1 - alpha * 1.45));

  if (config.watermarkStyle === 'logo' && logoAsset?.watermarkDataUrl) {
    try {
      const maxSize = 62;
      const ratio = logoAsset.width > 0 && logoAsset.height > 0 ? logoAsset.width / logoAsset.height : 1;
      let drawW = maxSize;
      let drawH = drawW / ratio;
      if (drawH > maxSize) {
        drawH = maxSize;
        drawW = drawH * ratio;
      }
      pdf.addImage(logoAsset.watermarkDataUrl, 'PNG', cx - drawW / 2, cy - drawH / 2, drawW, drawH);
      return;
    } catch {
      // Fallback to vector cross emblem
    }
  }

  if (config.watermarkStyle === 'text') {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(17);
    pdf.setTextColor(...wmRgb);
    const label = (config.hospitalName || 'HOSPITAL').toUpperCase().slice(0, 26);
    pdf.text(label, cx, cy, {align: 'center', angle: 34});
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    pdf.text(
      biText(config.language, 'DOSSIER MÉDICAL CONFIDENTIEL', 'CONFIDENTIAL MEDICAL RECORD', ' · '),
      cx,
      cy + 14,
      {align: 'center', angle: 34},
    );
    return;
  }

  // Vector circular medical seal crest (default for 'cross' and 'logo' without uploaded image)
  drawCrossEmblem(pdf, cx, cy, 27, wmRgb, wmRgb);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(5.5);
  pdf.setTextColor(...wmRgb);
  pdf.text(
    pdf.splitTextToSize((config.hospitalName || 'MEDICAL RECORD').toUpperCase(), 58)[0] ?? '',
    cx,
    cy + 32,
    {align: 'center'},
  );
}

// ---------------- A5 Page Renderer ----------------

function renderA5Page(
  pdf: jsPDF,
  offsetX: number,
  gutterSide: 'left' | 'right' | 'none',
  config: HospitalBookConfig,
  page: BookPageSpec | null,
  totalPages: number,
  logoAsset: LoadedLogoAsset | null,
) {
  const W = 148;
  const H = 210;
  // Subtle binding gutter so stapling/folding never clips text
  const padLeft = gutterSide === 'left' ? 9.5 : 6.5;
  const padRight = gutterSide === 'right' ? 9.5 : 6.5;
  const x0 = offsetX + padLeft;
  const innerW = W - padLeft - padRight; // 132 mm exactly on all pages
  const pal = resolveBookPalette(config);
  const lang = config.language;
  const pat = config.prefilledPatient ?? null;

  const primaryRgb = hexToRgb(pal.primary);
  const primaryDarkRgb = hexToRgb(pal.primaryDark);
  const accentRgb = hexToRgb(pal.accent);
  const tintRgb = hexToRgb(pal.tint);
  const tintAltRgb = hexToRgb(pal.tintAlt);
  const borderRgb = hexToRgb(pal.border);
  const borderLightRgb = hexToRgb(pal.borderLight);
  const inkRgb = hexToRgb(pal.ink);
  const inkMutedRgb = hexToRgb(pal.inkMuted);
  const inkFaintRgb = hexToRgb(pal.inkFaint);
  const alertBgRgb = hexToRgb(pal.alertBg);
  const alertBorderRgb = hexToRgb(pal.alertBorder);
  const alertInkRgb = hexToRgb(pal.alertInk);

  // Subtle background watermark on every interior clinical page (keeps covers crisp & pure)
  if (!page || (page.kind !== 'cover' && page.kind !== 'back')) {
    drawWatermark(pdf, offsetX, W, H, config, pal, logoAsset);
  }

  // Blank filler sheet for saddle-stitch padding (formatted clinical notes sheet — never looks broken)
  if (!page) {
    pdf.setFillColor(...primaryRgb);
    pdf.rect(x0, 7, innerW, 9, 'F');
    drawMiniIcon(pdf, 'clipboard', x0 + 4.5, 11.5, 2.2, [255, 255, 255]);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.6);
    pdf.setTextColor(255, 255, 255);
    pdf.text(biText(lang, 'NOTES COMPLÉMENTAIRES', 'ADDITIONAL NOTES'), x0 + 8.5, 12.6);
    pdf.setDrawColor(...borderLightRgb);
    pdf.setLineWidth(0.2);
    for (let y = 24; y <= H - 14; y += 7.2) {
      pdf.line(x0, y, x0 + innerW, y);
    }
    return;
  }

  const drawFooter = (overrideText?: string) => {
    pdf.setDrawColor(...borderRgb);
    pdf.setLineWidth(0.25);
    pdf.line(x0, H - 11.5, x0 + innerW, H - 11.5);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(5.4);
    pdf.setTextColor(...inkFaintRgb);
    const leftTxt = overrideText || `${config.hospitalName}${config.phone ? ` · ${config.phone}` : ''}`;
    pdf.text(pdf.splitTextToSize(leftTxt, innerW - 26)[0] ?? '', x0, H - 7.8);
    if (config.showPageNumbers) {
      pdf.setFillColor(...tintRgb);
      pdf.setDrawColor(...borderRgb);
      pdf.setLineWidth(0.2);
      pdf.rect(x0 + innerW - 16, H - 10.3, 16, 4.3, 'FD');
      pdf.setFont('courier', 'bold');
      pdf.setFontSize(5.6);
      pdf.setTextColor(...primaryRgb);
      pdf.text(`${page.pageNumber} / ${totalPages}`, x0 + innerW - 8, H - 7.3, {align: 'center'});
    }
  };

  const drawRunningHeader = (icon: MiniIconKind, title: string, rightTag?: string) => {
    pdf.setFillColor(...primaryRgb);
    pdf.rect(x0, 6.5, innerW, 10, 'F');
    pdf.setFillColor(...accentRgb);
    pdf.rect(x0, 16.5, innerW, 0.9, 'F');
    drawMiniIcon(pdf, icon, x0 + 4.8, 11.5, 2.3, [255, 255, 255]);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.4);
    pdf.setTextColor(255, 255, 255);
    pdf.text(pdf.splitTextToSize(title.toUpperCase(), innerW - 38)[0] ?? title, x0 + 9, 12.6);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(5.4);
    pdf.setTextColor(226, 232, 240);
    pdf.text(
      pdf.splitTextToSize(rightTag || config.hospitalName, 44)[0] ?? '',
      x0 + innerW - 2.5,
      12.4,
      {align: 'right'},
    );
  };

  const drawPatientMiniBar = (y: number) => {
    pdf.setFillColor(...tintRgb);
    pdf.setDrawColor(...borderRgb);
    pdf.setLineWidth(0.2);
    pdf.rect(x0, y, innerW, 5.5, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(5);
    pdf.setTextColor(...primaryRgb);
    const nameLbl = biText(lang, 'Patient :', 'Patient:');
    const mrnLbl = biText(lang, 'N° Dossier :', 'MRN:');
    pdf.text(nameLbl, x0 + 2, y + 3.6);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(...inkRgb);
    if (pat?.fullName) {
      pdf.text(pdf.splitTextToSize(pat.fullName, 64)[0] ?? '', x0 + 13, y + 3.6);
    }
    pdf.setDrawColor(...borderLightRgb);
    pdf.line(x0 + 12.5, y + 4.3, x0 + 82, y + 4.3);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(...primaryRgb);
    pdf.text(mrnLbl, x0 + 85, y + 3.6);
    pdf.setFont('courier', 'normal');
    pdf.setTextColor(...inkRgb);
    if (pat?.mrn) {
      pdf.text(pat.mrn.slice(0, 18), x0 + 99, y + 3.6);
    }
    pdf.line(x0 + 98.5, y + 4.3, x0 + innerW - 2, y + 4.3);
    return y + 7.2;
  };

  // ==================== 1. FRONT COVER (PRESTIGE EDITORIAL) ====================
  if (page.kind === 'cover') {
    const isExec = config.coverStyle !== 'editorial';
    const marginX = 14;
    const cx = offsetX + W / 2;
    const contentX = offsetX + marginX;
    const contentW = W - marginX * 2; // 120 mm generous margins

    const drawOpenLine = (lx: number, ly: number, lw: number, lbl: string, val = '', isMono = false) => {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(5.0);
      pdf.setTextColor(...inkFaintRgb);
      pdf.text(lbl.toUpperCase(), lx, ly);
      pdf.setDrawColor(...borderLightRgb);
      pdf.setLineWidth(0.24);
      pdf.line(lx, ly + 6.4, lx + lw, ly + 6.4);
      if (val) {
        pdf.setFont(isMono ? 'courier' : 'helvetica', isMono ? 'bold' : 'normal');
        pdf.setFontSize(7.6);
        pdf.setTextColor(...inkRgb);
        pdf.text(pdf.splitTextToSize(val, lw)[0] ?? '', lx, ly + 5.1);
      }
    };

    if (isExec) {
      // ---- EXECUTIVE SPLIT COVER: deep uninterrupted top panel + pure white bottom ----
      const splitY = 98;
      pdf.setFillColor(...primaryRgb);
      pdf.rect(offsetX, 0, W, splitY, 'F');
      pdf.setFillColor(...accentRgb);
      pdf.rect(offsetX, splitY, W, 1.0, 'F');

      let y = 13;
      if (config.showMinistryHeader) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(4.6);
        pdf.setTextColor(210, 222, 234);
        if (lang !== 'EN') pdf.text(config.countryHeaderFr, contentX, y, {align: 'left'});
        if (lang !== 'FR') pdf.text(config.countryHeaderEn, lang === 'EN' ? cx : contentX + contentW, y, {align: lang === 'EN' ? 'center' : 'right'});
        y += 2.8;
        pdf.setFontSize(4.4);
        pdf.setTextColor(180, 196, 212);
        if (lang !== 'EN') pdf.text(config.ministryHeaderFr, contentX, y, {align: 'left'});
        if (lang !== 'FR') pdf.text(config.ministryHeaderEn, lang === 'EN' ? cx : contentX + contentW, y, {align: lang === 'EN' ? 'center' : 'right'});
        y += 10;
      } else {
        y += 9;
      }

      // Clean white emblem / logo centered in breathing space
      if (logoAsset) {
        try {
          const maxW = 28;
          const maxH = 20;
          const ratio = logoAsset.width > 0 && logoAsset.height > 0 ? logoAsset.width / logoAsset.height : 1;
          let drawW = maxW;
          let drawH = drawW / ratio;
          if (drawH > maxH) {
            drawH = maxH;
            drawW = drawH * ratio;
          }
          pdf.setFillColor(255, 255, 255);
          pdf.roundedRect(cx - drawW / 2 - 2.5, y - 2, drawW + 5, drawH + 4, 1.5, 1.5, 'F');
          pdf.addImage(logoAsset.dataUrl, logoAsset.format, cx - drawW / 2, y, drawW, drawH);
          y += drawH + 9;
        } catch {
          drawCrossEmblem(pdf, cx, y + 7.5, 8.5, [255, 255, 255], [255, 255, 255]);
          y += 23;
        }
      } else {
        drawCrossEmblem(pdf, cx, y + 8, 8.5, [255, 255, 255], [255, 255, 255]);
        y += 24;
      }

      // Dignified Hospital Name
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(13.5);
      pdf.setTextColor(255, 255, 255);
      const nameLines = pdf.splitTextToSize((config.hospitalName || 'Hospital').toUpperCase(), contentW);
      pdf.text(nameLines.slice(0, 2), cx, y, {align: 'center'});
      y += Math.min(nameLines.length, 2) * 5.4 + 2.5;

      // Subtle short divider
      pdf.setDrawColor(190, 206, 222);
      pdf.setLineWidth(0.35);
      pdf.line(cx - 14, y, cx + 14, y);
      y += 7;

      // Calm stacked bilingual title hierarchy (zero slash clutter!)
      if (lang === 'FR') {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(14);
        pdf.setTextColor(255, 255, 255);
        pdf.text(config.bookTitleFr.toUpperCase(), cx, y, {align: 'center'});
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.2);
        pdf.setTextColor(203, 213, 225);
        pdf.text(config.bookSubtitleFr, cx, y + 5.2, {align: 'center'});
      } else if (lang === 'EN') {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(12.5);
        pdf.setTextColor(255, 255, 255);
        pdf.text(config.bookTitleEn.toUpperCase(), cx, y, {align: 'center'});
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.2);
        pdf.setTextColor(203, 213, 225);
        pdf.text(config.bookSubtitleEn, cx, y + 5.2, {align: 'center'});
      } else {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(12.5);
        pdf.setTextColor(255, 255, 255);
        pdf.text(config.bookTitleFr.toUpperCase(), cx, y, {align: 'center'});
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8.0);
        pdf.setTextColor(214, 224, 235);
        pdf.text(config.bookTitleEn, cx, y + 5.5, {align: 'center'});
      }

      // ---- LOWER PURE WHITE PATIENT SECTION ----
      let py = splitY + 13;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(5.4);
      pdf.setTextColor(...primaryRgb);
      pdf.text(biText(lang, 'IDENTIFICATION DU PATIENT', 'PATIENT IDENTIFICATION'), contentX, py);
      pdf.setFont('courier', 'normal');
      pdf.setFontSize(4.9);
      pdf.setTextColor(...inkFaintRgb);
      pdf.text(`${biText(lang, 'N° Carnet', 'Book No.')}: ___________`, contentX + contentW, py, {align: 'right'});
      pdf.setDrawColor(...primaryRgb);
      pdf.setLineWidth(0.35);
      pdf.line(contentX, py + 2.2, contentX + contentW, py + 2.2);
      py += 11.5;

      const rowGap = 14.2;
      const halfW = (contentW - 8) / 2;
      drawOpenLine(contentX, py, contentW, biText(lang, 'Nom & Prénoms', 'Full Name'), pat?.fullName ?? '');
      py += rowGap;
      drawOpenLine(contentX, py, halfW, biText(lang, 'N° Dossier', 'Hospital No. / MRN'), pat?.mrn ?? '', true);
      drawOpenLine(contentX + halfW + 8, py, halfW, biText(lang, 'Date de naissance · Sexe', 'Date of Birth · Sex'), [pat?.dateOfBirth, pat?.sex].filter(Boolean).join(' · '));
      py += rowGap;
      drawOpenLine(contentX, py, halfW, biText(lang, 'Téléphone', 'Phone'), pat?.phone ?? '');
      drawOpenLine(contentX + halfW + 8, py, halfW, biText(lang, 'Adresse / Quartier', 'Residence'), pat?.address ?? '');
      py += rowGap;
      drawOpenLine(contentX, py, contentW, biText(lang, 'Personne à prévenir (Nom & Tél.)', 'Emergency Contact (Name & Tel.)'), pat?.emergencyContact ?? '');

      // Quiet Institutional Colophon Footer
      pdf.setDrawColor(...borderLightRgb);
      pdf.setLineWidth(0.22);
      pdf.line(contentX, H - 20, contentX + contentW, H - 20);
      const col1 = [
        config.address,
        config.phone ? `${biText(lang, 'Tél', 'Tel')}: ${config.phone}` : '',
        config.emergencyPhone ? `${biText(lang, 'Urgences 24h', '24h Emerg.')}: ${config.emergencyPhone}` : '',
      ].filter(Boolean).join('  ·  ');
      const col2 = [
        config.healthDistrict ? `${config.healthDistrict}` : '',
        config.licenseNumber ? `${biText(lang, 'Agrément', 'License')}: ${config.licenseNumber}` : '',
        config.website || config.email,
      ].filter(Boolean).join('  ·  ');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(5.0);
      pdf.setTextColor(...inkMutedRgb);
      if (col1) pdf.text(pdf.splitTextToSize(col1, contentW)[0] ?? '', cx, H - 14.5, {align: 'center'});
      pdf.setFontSize(4.6);
      pdf.setTextColor(...inkFaintRgb);
      if (col2) pdf.text(pdf.splitTextToSize(col2, contentW)[0] ?? '', cx, H - 10.5, {align: 'center'});
      return;
    }

    // ---- EDITORIAL SPINE COVER: crisp white publication cover + 7mm spine band ----
    pdf.setFillColor(...primaryRgb);
    pdf.rect(offsetX, 0, 7.5, H, 'F');
    pdf.setFillColor(...accentRgb);
    pdf.rect(offsetX + 7.5, 0, 0.7, H, 'F');

    const ex = offsetX + 18;
    const ew = W - 30;
    const ecx = ex + ew / 2;
    let y = 16;

    if (config.showMinistryHeader) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(4.6);
      pdf.setTextColor(...inkFaintRgb);
      if (lang !== 'EN') pdf.text(config.countryHeaderFr, ex, y);
      if (lang !== 'FR') pdf.text(config.countryHeaderEn, lang === 'EN' ? ecx : ex + ew, y, {align: lang === 'EN' ? 'center' : 'right'});
      y += 2.8;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(4.6);
      pdf.setTextColor(...inkMutedRgb);
      if (lang !== 'EN') pdf.text(config.ministryHeaderFr, ex, y);
      if (lang !== 'FR') pdf.text(config.ministryHeaderEn, lang === 'EN' ? ecx : ex + ew, y, {align: lang === 'EN' ? 'center' : 'right'});
      y += 14;
    } else {
      y += 12;
    }

    if (logoAsset) {
      try {
        const maxW = 28;
        const maxH = 22;
        const ratio = logoAsset.width > 0 && logoAsset.height > 0 ? logoAsset.width / logoAsset.height : 1;
        let drawW = maxW;
        let drawH = drawW / ratio;
        if (drawH > maxH) {
          drawH = maxH;
          drawW = drawH * ratio;
        }
        pdf.addImage(logoAsset.dataUrl, logoAsset.format, ecx - drawW / 2, y, drawW, drawH);
        y += drawH + 8;
      } catch {
        drawCrossEmblem(pdf, ecx, y + 9, 9.5, primaryRgb, primaryRgb);
        y += 25;
      }
    } else {
      drawCrossEmblem(pdf, ecx, y + 9, 9.5, primaryRgb, primaryRgb);
      y += 25;
    }

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13.5);
    pdf.setTextColor(...primaryDarkRgb);
    const eNameLines = pdf.splitTextToSize((config.hospitalName || 'Hospital').toUpperCase(), ew);
    pdf.text(eNameLines.slice(0, 2), ecx, y, {align: 'center'});
    y += Math.min(eNameLines.length, 2) * 5.2 + 2;
    if (config.tagline.trim()) {
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(6.2);
      pdf.setTextColor(...inkFaintRgb);
      pdf.text(pdf.splitTextToSize(config.tagline, ew)[0] ?? '', ecx, y, {align: 'center'});
      y += 8;
    } else {
      y += 5;
    }

    // Minimalist hairline-framed Title Block
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.5);
    pdf.line(ex, y, ex + ew, y);
    y += 9;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    pdf.setTextColor(...primaryRgb);
    pdf.text((lang === 'EN' ? config.bookTitleEn : config.bookTitleFr).toUpperCase(), ecx, y, {align: 'center'});
    if (lang === 'BOTH') {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.2);
      pdf.setTextColor(...inkMutedRgb);
      pdf.text(config.bookTitleEn, ecx, y + 5.8, {align: 'center'});
      y += 12;
    } else {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6.8);
      pdf.setTextColor(...inkFaintRgb);
      pdf.text(lang === 'FR' ? config.bookSubtitleFr : config.bookSubtitleEn, ecx, y + 5.5, {align: 'center'});
      y += 11;
    }
    pdf.setDrawColor(...borderRgb);
    pdf.setLineWidth(0.25);
    pdf.line(ex, y, ex + ew, y);

    // Calm 5-line open patient block
    let py = y + 13;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(5.2);
    pdf.setTextColor(...primaryRgb);
    pdf.text(biText(lang, 'PATIENT', 'PATIENT'), ex, py);
    pdf.setFont('courier', 'normal');
    pdf.setFontSize(4.9);
    pdf.setTextColor(...inkFaintRgb);
    pdf.text(`${biText(lang, 'N° Carnet', 'Book No.')}: __________`, ex + ew, py, {align: 'right'});
    py += 10;

    const eRowGap = 13.8;
    const eHalf = (ew - 7) / 2;
    drawOpenLine(ex, py, ew, biText(lang, 'Nom & Prénoms', 'Full Name'), pat?.fullName ?? '');
    py += eRowGap;
    drawOpenLine(ex, py, eHalf, biText(lang, 'N° Dossier', 'MRN'), pat?.mrn ?? '', true);
    drawOpenLine(ex + eHalf + 7, py, eHalf, biText(lang, 'Date de naissance · Sexe', 'DOB · Sex'), [pat?.dateOfBirth, pat?.sex].filter(Boolean).join(' · '));
    py += eRowGap;
    drawOpenLine(ex, py, eHalf, biText(lang, 'Téléphone', 'Phone'), pat?.phone ?? '');
    drawOpenLine(ex + eHalf + 7, py, eHalf, biText(lang, 'Adresse / Quartier', 'Residence'), pat?.address ?? '');
    py += eRowGap;
    drawOpenLine(ex, py, ew, biText(lang, 'Personne à prévenir', 'Emergency Contact'), pat?.emergencyContact ?? '');

    // Clean colophon
    const ecol = [
      config.address,
      config.phone ? `${biText(lang, 'Tél', 'Tel')}: ${config.phone}` : '',
      config.emergencyPhone ? `${biText(lang, 'Urgences 24h', '24h Emerg.')}: ${config.emergencyPhone}` : '',
    ].filter(Boolean).join('  ·  ');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(4.9);
    pdf.setTextColor(...inkMutedRgb);
    if (ecol) pdf.text(pdf.splitTextToSize(ecol, ew)[0] ?? '', ecx, H - 14.5, {align: 'center'});
    if (config.website || config.email || config.licenseNumber) {
      pdf.setFontSize(4.5);
      pdf.setTextColor(...inkFaintRgb);
      pdf.text(
        pdf.splitTextToSize([config.licenseNumber, config.email, config.website].filter(Boolean).join('  ·  '), ew)[0] ?? '',
        ecx,
        H - 10.5,
        {align: 'center'},
      );
    }
    return;
  }

  // ==================== 2. EMERGENCY SNAPSHOT & IMMUNIZATIONS ====================
  if (page.kind === 'emergency') {
    drawRunningHeader(
      'shield',
      biText(lang, 'FICHE D’URGENCE & VACCINATIONS', 'EMERGENCY CARD & IMMUNIZATIONS'),
    );
    let y = drawPatientMiniBar(19);

    // Critical Medical Alert Box
    pdf.setFillColor(...alertBgRgb);
    pdf.setDrawColor(...alertBorderRgb);
    pdf.setLineWidth(0.35);
    pdf.rect(x0, y, innerW, 20, 'FD');
    drawMiniIcon(pdf, 'alert', x0 + 4.2, y + 4.2, 1.8, alertBorderRgb);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(6.1);
    pdf.setTextColor(...alertInkRgb);
    pdf.text(
      biText(lang, 'ALERTES MÉDICALES CRITIQUES & ALLERGIES', 'CRITICAL MEDICAL ALERTS & ALLERGIES'),
      x0 + 8,
      y + 4.9,
    );
    pdf.setDrawColor(...alertBorderRgb);
    pdf.setLineWidth(0.16);
    pdf.line(x0 + 3, y + 10.6, x0 + innerW - 3, y + 10.6);
    pdf.line(x0 + 3, y + 15.8, x0 + innerW - 3, y + 15.8);
    if (pat?.allergies) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(6.8);
      pdf.text(pdf.splitTextToSize(pat.allergies, innerW - 6)[0] ?? '', x0 + 3, y + 9.6);
    }
    y += 23.5;

    // 2×2 Quick Info Grid (Blood/Genotype, Emergency Contact, Primary MD, Insurance)
    const gw = (innerW - 3) / 2;
    const gh = 18;
    const cards = [
      {
        title: biText(lang, 'GROUPE SANGUIN / ÉLECTROPHORÈSE', 'BLOOD GROUP / GENOTYPE'),
        val: pat?.bloodGroup ? `Groupe: ${pat.bloodGroup}` : '',
        lines: 2,
      },
      {
        title: biText(lang, 'CONTACTS D’URGENCE (1 & 2)', 'EMERGENCY CONTACTS (1 & 2)'),
        val: pat?.emergencyContact ?? '',
        lines: 2,
      },
      {
        title: biText(lang, 'MÉDECIN TRAITANT / SERVICE', 'PRIMARY CLINICIAN / DEPT'),
        val: '',
        lines: 2,
      },
      {
        title: biText(lang, 'ASSURANCE / MUTUELLE / CNPS', 'INSURANCE / COVERAGE ID'),
        val: '',
        lines: 2,
      },
    ];
    cards.forEach((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = x0 + col * (gw + 3);
      const by = y + row * (gh + 2.5);
      pdf.setFillColor(...tintAltRgb);
      pdf.setDrawColor(...borderRgb);
      pdf.setLineWidth(0.22);
      pdf.rect(bx, by, gw, gh, 'FD');
      pdf.setFillColor(...tintRgb);
      pdf.rect(bx + 0.1, by + 0.1, gw - 0.2, 5, 'F');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(4.7);
      pdf.setTextColor(...primaryRgb);
      pdf.text(pdf.splitTextToSize(c.title, gw - 3)[0] ?? '', bx + 2, by + 3.5);
      pdf.setDrawColor(...borderLightRgb);
      pdf.line(bx + 2, by + 10.6, bx + gw - 2, by + 10.6);
      pdf.line(bx + 2, by + 15.2, bx + gw - 2, by + 15.2);
      if (c.val) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6.2);
        pdf.setTextColor(...inkRgb);
        pdf.text(pdf.splitTextToSize(c.val, gw - 4)[0] ?? '', bx + 2, by + 9.7);
      }
    });
    y += gh * 2 + 7.5;

    // Immunization / Vaccination Record Table
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(6.4);
    pdf.setTextColor(...primaryRgb);
    pdf.text(biText(lang, 'CALENDRIER / SUIVI VACCINAL', 'IMMUNIZATION & VACCINATION RECORD'), x0, y);
    y += 2;
    const vCols = [
      {l: biText(lang, 'Vaccin', 'Vaccine'), w: 38},
      {l: biText(lang, 'Dose', 'Dose'), w: 14},
      {l: biText(lang, 'Date', 'Date'), w: 20},
      {l: biText(lang, 'N° Lot', 'Lot/Batch'), w: 22},
      {l: biText(lang, 'Rappel', 'Next Due'), w: 20},
      {l: biText(lang, 'Visa', 'Sign'), w: innerW - 114},
    ];
    const vaccines = [
      'BCG',
      biText(lang, 'Polio (VPO / VPI)', 'Polio (OPV / IPV)'),
      'DTC-HepB-Hib (Penta)',
      biText(lang, 'Pneumocoque / Rota', 'Pneumococcal / Rota'),
      biText(lang, 'Rougeole-Rubéole (RR)', 'Measles-Rubella (MR)'),
      biText(lang, 'Fièvre Jaune (VAA)', 'Yellow Fever'),
      biText(lang, 'Tétanos (VAT / Td)', 'Tetanus (TT / Td)'),
      biText(lang, 'Hépatite B', 'Hepatitis B'),
      biText(lang, 'Méningite / Grippe', 'Meningitis / Flu'),
      biText(lang, 'COVID-19 / Autre', 'COVID-19 / Other'),
    ];
    const vHeaderH = 6.5;
    const vRowH = 7.4;
    pdf.setFillColor(...tintRgb);
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.28);
    pdf.rect(x0, y, innerW, vHeaderH, 'FD');
    let cx = x0;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(4.9);
    pdf.setTextColor(...primaryRgb);
    vCols.forEach((c, i) => {
      if (i > 0) pdf.line(cx, y, cx, y + vHeaderH + vaccines.length * vRowH);
      pdf.text(c.l, cx + 1.4, y + 4.2);
      cx += c.w;
    });
    vaccines.forEach((name, idx) => {
      const ry = y + vHeaderH + idx * vRowH;
      if (idx % 2 === 1) {
        pdf.setFillColor(...tintAltRgb);
        pdf.rect(x0, ry, innerW, vRowH, 'F');
      }
      pdf.setDrawColor(...borderLightRgb);
      pdf.setLineWidth(0.16);
      pdf.line(x0, ry + vRowH, x0 + innerW, ry + vRowH);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(5.3);
      pdf.setTextColor(...inkRgb);
      pdf.text(name, x0 + 1.5, ry + 4.7);
    });
    pdf.setDrawColor(...borderRgb);
    pdf.setLineWidth(0.28);
    pdf.rect(x0, y, innerW, vHeaderH + vaccines.length * vRowH, 'S');
    // Redraw vertical separators sharply
    cx = x0;
    pdf.setDrawColor(...borderLightRgb);
    pdf.setLineWidth(0.16);
    vCols.forEach((c, i) => {
      if (i > 0) pdf.line(cx, y + vHeaderH, cx, y + vHeaderH + vaccines.length * vRowH);
      cx += c.w;
    });
    y += vHeaderH + vaccines.length * vRowH + 5;

    // Patient Care Rules Strip (fills bottom cleanly)
    const ruleH = Math.max(14, H - 15 - y);
    pdf.setFillColor(...tintRgb);
    pdf.setDrawColor(...borderRgb);
    pdf.setLineWidth(0.22);
    pdf.rect(x0, y, innerW, ruleH, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(5.1);
    pdf.setTextColor(...primaryRgb);
    pdf.text(biText(lang, 'RECOMMANDATIONS IMPORTANTES', 'IMPORTANT PATIENT INSTRUCTIONS'), x0 + 2.5, y + 4.2);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(4.9);
    pdf.setTextColor(...inkMutedRgb);
    const rules = biText(
      lang,
      '• Apportez ce carnet à chaque consultation, urgence ou hospitalisation.  • Ne jamais arracher de pages ni modifier une prescription.  • Conservez à l’abri de l’humidité et de la portée des enfants.  • En cas de perte, informez immédiatement l’hôpital.',
      '• Bring this booklet to every visit, emergency, or admission.  • Never tear out pages or alter a prescription.  • Keep dry, clean, and out of reach of children.  • If lost, notify the hospital immediately.',
      '\n',
    );
    const rLines = pdf.splitTextToSize(rules, innerW - 5);
    pdf.text(rLines.slice(0, 4), x0 + 2.5, y + 8);

    drawFooter();
    return;
  }

  // ==================== 3. MEDICAL HISTORY & BASELINE ====================
  if (page.kind === 'history') {
    drawRunningHeader(
      'clipboard',
      biText(lang, 'ANTÉCÉDENTS MÉDICAUX & TERRAIN', 'MEDICAL HISTORY & BASELINE'),
    );
    let y = drawPatientMiniBar(19);

    // 1. Drug / Food Allergies Table
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(5.8);
    pdf.setTextColor(...alertInkRgb);
    pdf.text(biText(lang, '1. ALLERGIES CONNUES (MÉDICAMENTS / ALIMENTS)', '1. KNOWN ALLERGIES (DRUG / FOOD)'), x0, y + 2);
    y += 3.5;
    const aCols = [
      {l: biText(lang, 'Substance', 'Agent'), w: 38},
      {l: biText(lang, 'Réaction', 'Reaction'), w: 46},
      {l: biText(lang, 'Gravité', 'Severity'), w: 24},
      {l: biText(lang, 'Date', 'Date'), w: innerW - 108},
    ];
    pdf.setFillColor(...alertBgRgb);
    pdf.setDrawColor(...alertBorderRgb);
    pdf.setLineWidth(0.24);
    pdf.rect(x0, y, innerW, 5.5, 'FD');
    let cx = x0;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(4.7);
    pdf.setTextColor(...alertInkRgb);
    aCols.forEach((c, i) => {
      if (i > 0) pdf.line(cx, y, cx, y + 5.5 + 3 * 6.5);
      pdf.text(c.l, cx + 1.4, y + 3.6);
      cx += c.w;
    });
    for (let r = 1; r <= 3; r++) {
      pdf.setDrawColor(...borderLightRgb);
      pdf.line(x0, y + 5.5 + r * 6.5, x0 + innerW, y + 5.5 + r * 6.5);
    }
    pdf.setDrawColor(...alertBorderRgb);
    pdf.rect(x0, y, innerW, 5.5 + 3 * 6.5, 'S');
    if (pat?.allergies) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(5.8);
      pdf.setTextColor(...alertInkRgb);
      pdf.text(pdf.splitTextToSize(pat.allergies, 36)[0] ?? '', x0 + 1.5, y + 10);
    }
    y += 5.5 + 3 * 6.5 + 4.5;

    // 2. Chronic Conditions (3-column compact grid — 12 conditions)
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(5.8);
    pdf.setTextColor(...primaryRgb);
    pdf.text(biText(lang, '2. MALADIES CHRONIQUES', '2. CHRONIC CONDITIONS'), x0, y + 1.5);
    y += 3;
    const conds = [
      biText(lang, 'HTA', 'Hypertension'),
      biText(lang, 'Diabète', 'Diabetes'),
      biText(lang, 'Asthme', 'Asthma'),
      biText(lang, 'Drépanocytose', 'Sickle Cell'),
      biText(lang, 'Cardiopathie', 'Heart Disease'),
      biText(lang, 'Épilepsie', 'Epilepsy'),
      biText(lang, 'Tuberculose', 'TB History'),
      biText(lang, 'Insuff. Rénale', 'Renal Disease'),
      biText(lang, 'Ulcère', 'Peptic Ulcer'),
      biText(lang, 'Hépatite', 'Hepatitis'),
      biText(lang, 'Thyroïde', 'Thyroid'),
      biText(lang, 'Autre', 'Other'),
    ];
    pdf.setFillColor(...tintAltRgb);
    pdf.setDrawColor(...borderRgb);
    pdf.setLineWidth(0.2);
    pdf.rect(x0, y, innerW, 24, 'FD');
    const colW3 = innerW / 3;
    conds.forEach((lbl, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const bx = x0 + 2 + col * colW3;
      const by = y + 2 + row * 5.6;
      pdf.setDrawColor(...primaryRgb);
      pdf.setLineWidth(0.2);
      pdf.rect(bx, by, 3, 3, 'S');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(5);
      pdf.setTextColor(...inkRgb);
      pdf.text(pdf.splitTextToSize(lbl, colW3 - 7)[0] ?? lbl, bx + 4.3, by + 2.4);
    });
    y += 28;

    // 3. Past Surgeries & Hospitalizations Table
    const drawMiniTable = (
      title: string,
      cols: Array<{l: string; w: number}>,
      rows: number,
      rowH: number,
    ) => {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(5.8);
      pdf.setTextColor(...primaryRgb);
      pdf.text(title, x0, y + 1.5);
      y += 3;
      pdf.setFillColor(...tintRgb);
      pdf.setDrawColor(...primaryRgb);
      pdf.setLineWidth(0.24);
      pdf.rect(x0, y, innerW, 5.5, 'FD');
      let tcx = x0;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(4.7);
      pdf.setTextColor(...primaryRgb);
      cols.forEach((c, i) => {
        if (i > 0) pdf.line(tcx, y, tcx, y + 5.5 + rows * rowH);
        pdf.text(c.l, tcx + 1.3, y + 3.6);
        tcx += c.w;
      });
      pdf.setDrawColor(...borderLightRgb);
      pdf.setLineWidth(0.16);
      for (let r = 1; r <= rows; r++) {
        pdf.line(x0, y + 5.5 + r * rowH, x0 + innerW, y + 5.5 + r * rowH);
      }
      pdf.setDrawColor(...borderRgb);
      pdf.setLineWidth(0.24);
      pdf.rect(x0, y, innerW, 5.5 + rows * rowH, 'S');
      y += 5.5 + rows * rowH + 4.5;
    };

    drawMiniTable(
      biText(lang, '3. CHIRURGIES & HOSPITALISATIONS ANTÉRIEURES', '3. PAST SURGERIES & HOSPITALIZATIONS'),
      [
        {l: biText(lang, 'Date / Année', 'Date / Year'), w: 22},
        {l: biText(lang, 'Intervention / Motif', 'Procedure / Reason'), w: 54},
        {l: biText(lang, 'Hôpital', 'Facility'), w: 32},
        {l: biText(lang, 'Issue', 'Outcome'), w: innerW - 108},
      ],
      4,
      6.8,
    );

    drawMiniTable(
      biText(lang, '4. TRAITEMENTS AU LONG COURS', '4. LONG-TERM MEDICATIONS'),
      [
        {l: biText(lang, 'Médicament (DCI)', 'Medication'), w: 46},
        {l: biText(lang, 'Dose', 'Dose'), w: 22},
        {l: biText(lang, 'Posologie', 'Frequency'), w: 34},
        {l: biText(lang, 'Depuis', 'Start Date'), w: innerW - 102},
      ],
      4,
      6.8,
    );

    // 5. Family & Social History + OB/GYN Notes (fills remaining space cleanly!)
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(5.8);
    pdf.setTextColor(...primaryRgb);
    pdf.text(biText(lang, '5. ANTÉCÉDENTS FAMILIAUX, MODE DE VIE & NOTES', '5. FAMILY, SOCIAL HISTORY & NOTES'), x0, y + 1.5);
    y += 3;
    const habitY = y + 3.2;
    const habits = [
      biText(lang, 'Tabac : Non / Oui', 'Tobacco: No / Yes'),
      biText(lang, 'Alcool : Non / Oui', 'Alcohol: No / Yes'),
      biText(lang, 'Grossesse : N/A / Oui', 'Pregnancy: N/A / Yes'),
    ];
    habits.forEach((h, i) => {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(4.9);
      pdf.setTextColor(...inkMutedRgb);
      pdf.text(h, x0 + i * 44, habitY);
    });
    y += 5;
    pdf.setDrawColor(...borderLightRgb);
    pdf.setLineWidth(0.18);
    while (y < H - 15) {
      y += 6.6;
      if (y >= H - 14) break;
      pdf.line(x0, y, x0 + innerW, y);
    }

    drawFooter();
    return;
  }

  // ==================== 4. CONSULTATION & CLINICAL NOTES ====================
  if (page.kind === 'notes') {
    drawRunningHeader(
      'clipboard',
      biText(lang, 'CONSULTATIONS & NOTES CLINIQUES', 'CONSULTATION & CLINICAL NOTES'),
      `${biText(lang, 'Feuille', 'Sheet')} #${page.notesIndex ?? page.pageNumber}`,
    );
    let y = drawPatientMiniBar(19);

    if (config.notesLayout === 'cards') {
      // 3 dense, print-authentic Clinical Encounter Blocks filling the full A5 page
      const availH = H - 13.5 - y;
      const gap = 3;
      const blockCount = 3;
      const blockH = (availH - gap * (blockCount - 1)) / blockCount;

      for (let b = 0; b < blockCount; b++) {
        const by = y + b * (blockH + gap);
        pdf.setDrawColor(...borderRgb);
        pdf.setLineWidth(0.28);
        pdf.rect(x0, by, innerW, blockH, 'S');

        // Top vitals ribbon per consultation block
        const stripH = 6.2;
        pdf.setFillColor(...tintRgb);
        pdf.rect(x0, by, innerW, stripH, 'F');
        pdf.setDrawColor(...primaryRgb);
        pdf.setLineWidth(0.22);
        pdf.line(x0, by + stripH, x0 + innerW, by + stripH);

        const cells = [
          {l: 'DATE', w: 25},
          {l: biText(lang, 'PDS (kg)', 'WT (kg)'), w: 19},
          {l: biText(lang, 'TA (mmHg)', 'BP (mmHg)'), w: 24},
          {l: 'T° (°C)', w: 18},
          {l: biText(lang, 'POULS', 'PULSE'), w: 19},
          {l: 'SpO₂ (%)', w: innerW - 105},
        ];
        let cx = x0;
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(4.4);
        pdf.setTextColor(...primaryRgb);
        cells.forEach((c, idx) => {
          if (idx > 0) {
            pdf.setDrawColor(...borderRgb);
            pdf.setLineWidth(0.16);
            pdf.line(cx, by, cx, by + stripH);
          }
          pdf.text(c.l, cx + 1.2, by + 2.5);
          cx += c.w;
        });

        // Body ruled writing lines with subtle clinical section prompts
        const footerH = 6.4;
        const bodyTop = by + stripH;
        const bodyH = blockH - stripH - footerH;
        const numLines = 5;
        const lineGap = bodyH / numLines;
        const prompts = [
          biText(lang, 'Motif', 'CC'),
          biText(lang, 'Exam.', 'Exam'),
          'Dx',
          'Rx',
          biText(lang, 'Plan', 'Plan'),
        ];
        pdf.setDrawColor(...borderLightRgb);
        pdf.setLineWidth(0.16);
        for (let ln = 1; ln <= numLines; ln++) {
          const ly = bodyTop + ln * lineGap;
          pdf.line(x0 + 10.5, ly, x0 + innerW - 1.5, ly);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(4.1);
          pdf.setTextColor(...inkFaintRgb);
          pdf.text(prompts[ln - 1] ?? '', x0 + 1.4, ly - 1.5);
        }

        // Bottom signature & next-visit strip
        const ftY = by + blockH - footerH;
        pdf.setFillColor(...tintAltRgb);
        pdf.rect(x0, ftY, innerW, footerH, 'F');
        pdf.setDrawColor(...borderLightRgb);
        pdf.line(x0, ftY, x0 + innerW, ftY);
        pdf.line(x0 + 48, ftY, x0 + 48, by + blockH);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(4.3);
        pdf.setTextColor(...inkMutedRgb);
        pdf.text(biText(lang, 'Prochain RDV :', 'Next Visit:'), x0 + 1.5, ftY + 4.0);
        pdf.text(biText(lang, 'Médecin / Signature & Cachet :', 'Clinician / Signature & Stamp:'), x0 + 50, ftY + 4.0);
      }
    } else {
      // Classic full-page ruled ledger format
      const cols = [
        {label: 'DATE', w: 18},
        {label: biText(lang, 'PDS/TA/T°', 'WT/BP/T°'), w: 22},
        {label: biText(lang, 'OBSERVATIONS, DIAGNOSTIC & TRAITEMENT (Rx)', 'CLINICAL NOTES, DIAGNOSIS & Rx'), w: innerW - 40},
      ];
      const headerY = y;
      pdf.setFillColor(...tintRgb);
      pdf.setDrawColor(...primaryRgb);
      pdf.setLineWidth(0.28);
      pdf.rect(x0, headerY, innerW, 6.8, 'FD');

      let cx = x0;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(4.8);
      pdf.setTextColor(...primaryRgb);
      cols.forEach((c, idx) => {
        if (idx > 0) pdf.line(cx, headerY, cx, H - 14.5);
        pdf.text(pdf.splitTextToSize(c.label, c.w - 2)[0] ?? c.label, cx + 1.4, headerY + 4.4);
        cx += c.w;
      });

      pdf.setDrawColor(...borderRgb);
      pdf.setLineWidth(0.24);
      pdf.rect(x0, headerY, innerW, H - 14.5 - headerY, 'S');

      let ly = headerY + 6.8 + 6.8;
      let idx = 0;
      while (ly < H - 14.5) {
        pdf.setDrawColor(...((idx + 1) % 4 === 0 ? borderRgb : borderLightRgb));
        pdf.setLineWidth((idx + 1) % 4 === 0 ? 0.24 : 0.15);
        pdf.line(x0, ly, x0 + innerW, ly);
        ly += 6.8;
        idx++;
      }
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(4.8);
      pdf.setTextColor(...inkFaintRgb);
      pdf.text(
        biText(lang, 'Signature et cachet du médecin après chaque note', 'Clinician signature & stamp after each entry'),
        x0,
        H - 12.6,
      );
    }

    drawFooter();
    return;
  }

  // ==================== 5. VITAL SIGNS TRACKER ====================
  if (page.kind === 'vitals') {
    drawRunningHeader(
      'heart',
      biText(lang, 'SUIVI DES CONSTANTES VITALES', 'VITAL SIGNS & MONITORING CHART'),
    );
    const startY = drawPatientMiniBar(19);
    const cols = [
      {l: biText(lang, 'Date/Hr', 'Date/Tm'), w: 20},
      {l: biText(lang, 'TA (mmHg)', 'BP'), w: 19},
      {l: 'T°C', w: 12},
      {l: biText(lang, 'Pouls', 'Pulse'), w: 13},
      {l: biText(lang, 'FR', 'RR'), w: 11},
      {l: 'SpO₂', w: 12},
      {l: biText(lang, 'Poids', 'Wt'), w: 13},
      {l: biText(lang, 'Glyc./Notes', 'RBS/Notes'), w: innerW - 112},
      {l: biText(lang, 'Visa', 'Sign'), w: 12},
    ];
    const tableH = H - 23 - startY;
    const headerH = 7;
    const rowH = 7.4;
    const rows = Math.floor((tableH - headerH) / rowH);

    pdf.setFillColor(...tintRgb);
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.28);
    pdf.rect(x0, startY, innerW, headerH, 'FD');

    let cx = x0;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(4.7);
    pdf.setTextColor(...primaryRgb);
    cols.forEach((c, idx) => {
      if (idx > 0) pdf.line(cx, startY, cx, startY + headerH + rows * rowH);
      pdf.text(pdf.splitTextToSize(c.l, c.w - 1.2)[0] ?? c.l, cx + 1.0, startY + 4.5);
      cx += c.w;
    });

    for (let r = 0; r < rows; r++) {
      const ry = startY + headerH + r * rowH;
      if (r % 2 === 1) {
        pdf.setFillColor(...tintAltRgb);
        pdf.rect(x0, ry, innerW, rowH, 'F');
      }
      pdf.setDrawColor(...borderLightRgb);
      pdf.setLineWidth(0.15);
      pdf.line(x0, ry + rowH, x0 + innerW, ry + rowH);
    }
    cx = x0;
    cols.forEach((c, idx) => {
      if (idx > 0) pdf.line(cx, startY + headerH, cx, startY + headerH + rows * rowH);
      cx += c.w;
    });
    pdf.setDrawColor(...borderRgb);
    pdf.setLineWidth(0.26);
    pdf.rect(x0, startY, innerW, headerH + rows * rowH, 'S');

    // Reference range strip at bottom
    const refY = startY + headerH + rows * rowH + 2.2;
    pdf.setFillColor(...tintRgb);
    pdf.setDrawColor(...borderLightRgb);
    pdf.rect(x0, refY, innerW, 5.5, 'FD');
    pdf.setFont('courier', 'normal');
    pdf.setFontSize(4.4);
    pdf.setTextColor(...inkMutedRgb);
    pdf.text(
      biText(
        lang,
        'Normes adulte : TA 90–120/60–80 · Pouls 60–100 · FR 12–20 · T° 36,1–37,5°C · SpO₂ ≥95% · Glyc. 0,7–1,1 g/L',
        'Adult ref.: BP 90–120/60–80 · HR 60–100 · RR 12–20 · T° 36.1–37.5°C · SpO₂ ≥95% · RBS 0.7–1.1 g/L',
      ),
      x0 + innerW / 2,
      refY + 3.6,
      {align: 'center'},
    );

    drawFooter();
    return;
  }

  // ==================== 6. LAB & INVESTIGATIONS LOG ====================
  if (page.kind === 'labs') {
    drawRunningHeader(
      'flask',
      biText(lang, 'EXAMENS, LABORATOIRE & IMAGERIE', 'LAB & INVESTIGATIONS LOG'),
    );
    const startY = drawPatientMiniBar(19);
    const cols = [
      {l: biText(lang, 'Date', 'Date'), w: 18},
      {l: biText(lang, 'Type', 'Spec.'), w: 16},
      {l: biText(lang, 'Examen Demandé', 'Exam / Test'), w: 34},
      {l: biText(lang, 'Résultat', 'Result'), w: 31},
      {l: biText(lang, 'Réf./Unité', 'Ref / Unit'), w: 19},
      {l: biText(lang, 'Visa', 'Sign'), w: innerW - 118},
    ];
    const tableH = H - 25 - startY;
    const headerH = 7;
    const rowH = 8.4;
    const rows = Math.floor((tableH - headerH) / rowH);

    pdf.setFillColor(...tintRgb);
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.28);
    pdf.rect(x0, startY, innerW, headerH, 'FD');

    let cx = x0;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(4.8);
    pdf.setTextColor(...primaryRgb);
    cols.forEach((c, idx) => {
      if (idx > 0) pdf.line(cx, startY, cx, startY + headerH + rows * rowH);
      pdf.text(pdf.splitTextToSize(c.l, c.w - 1.2)[0] ?? c.l, cx + 1.1, startY + 4.5);
      cx += c.w;
    });

    for (let r = 0; r < rows; r++) {
      const ry = startY + headerH + r * rowH;
      if (r % 2 === 1) {
        pdf.setFillColor(...tintAltRgb);
        pdf.rect(x0, ry, innerW, rowH, 'F');
      }
      pdf.setDrawColor(...borderLightRgb);
      pdf.setLineWidth(0.15);
      pdf.line(x0, ry + rowH, x0 + innerW, ry + rowH);
    }
    cx = x0;
    cols.forEach((c, idx) => {
      if (idx > 0) pdf.line(cx, startY + headerH, cx, startY + headerH + rows * rowH);
      cx += c.w;
    });
    pdf.setDrawColor(...borderRgb);
    pdf.setLineWidth(0.26);
    pdf.rect(x0, startY, innerW, headerH + rows * rowH, 'S');

    // Quick common tests reference box
    const refY = startY + headerH + rows * rowH + 2.2;
    pdf.setFillColor(...tintRgb);
    pdf.setDrawColor(...borderLightRgb);
    pdf.rect(x0, refY, innerW, 7.2, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(4.5);
    pdf.setTextColor(...primaryRgb);
    pdf.text(
      biText(lang, 'Examens courants :', 'Common tests:'),
      x0 + 2,
      refY + 3.0,
    );
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(4.5);
    pdf.setTextColor(...inkMutedRgb);
    pdf.text(
      biText(
        lang,
        'NFS · GE / TDR Palu · Glycémie · BU / ECBU · Widal · CRP · Créat. · VIH / AgHBs · Radio · Écho',
        'CBC · Malaria RDT/Smear · Blood Glucose · Urinalysis · Widal · CRP · Creat. · HIV/HBsAg · X-Ray · US',
      ),
      x0 + 2,
      refY + 5.7,
    );

    drawFooter();
    return;
  }

  // ==================== 7. APPOINTMENTS, REFERRALS & ADMISSIONS ====================
  if (page.kind === 'appointments') {
    drawRunningHeader(
      'calendar',
      biText(lang, 'RENDEZ-VOUS, RÉFÉRENCES & SÉJOURS', 'APPOINTMENTS & REFERRALS'),
    );
    let y = drawPatientMiniBar(19);

    // Follow-up Appointments Table
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(5.8);
    pdf.setTextColor(...primaryRgb);
    pdf.text(biText(lang, '1. CALENDRIER DES RENDEZ-VOUS / CONTRÔLES', '1. FOLLOW-UP APPOINTMENTS SCHEDULE'), x0, y + 1.5);
    y += 3;
    const cols = [
      {l: biText(lang, 'Date / Heure', 'Date / Time'), w: 24},
      {l: biText(lang, 'Service / Unité', 'Clinic / Dept'), w: 30},
      {l: biText(lang, 'Motif / Consignes', 'Reason / Instructions'), w: 50},
      {l: biText(lang, 'Médecin / Visa', 'Clinician / Sign'), w: innerW - 104},
    ];
    const headerH = 6.5;
    const rowH = 9.0;
    const appRows = 10;
    pdf.setFillColor(...tintRgb);
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.26);
    pdf.rect(x0, y, innerW, headerH, 'FD');
    let cx = x0;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(4.8);
    pdf.setTextColor(...primaryRgb);
    cols.forEach((c, idx) => {
      if (idx > 0) pdf.line(cx, y, cx, y + headerH + appRows * rowH);
      pdf.text(c.l, cx + 1.3, y + 4.3);
      cx += c.w;
    });
    for (let r = 0; r < appRows; r++) {
      const ry = y + headerH + r * rowH;
      if (r % 2 === 1) {
        pdf.setFillColor(...tintAltRgb);
        pdf.rect(x0, ry, innerW, rowH, 'F');
      }
      pdf.setDrawColor(...borderLightRgb);
      pdf.setLineWidth(0.15);
      pdf.line(x0, ry + rowH, x0 + innerW, ry + rowH);
    }
    cx = x0;
    cols.forEach((c, idx) => {
      if (idx > 0) pdf.line(cx, y + headerH, cx, y + headerH + appRows * rowH);
      cx += c.w;
    });
    pdf.setDrawColor(...borderRgb);
    pdf.rect(x0, y, innerW, headerH + appRows * rowH, 'S');
    y += headerH + appRows * rowH + 6;

    // 2. Referrals & Hospitalizations Summary Table
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(5.8);
    pdf.setTextColor(...primaryRgb);
    pdf.text(biText(lang, '2. RÉFÉRENCES & HOSPITALISATIONS', '2. SPECIALIST REFERRALS & ADMISSIONS'), x0, y + 1.5);
    y += 3;
    const rCols = [
      {l: biText(lang, 'Entrée – Sortie', 'Admit – Disch.'), w: 28},
      {l: biText(lang, 'Service / Hôpital', 'Ward / Facility'), w: 34},
      {l: biText(lang, 'Diagnostic de sortie / Motif', 'Discharge Dx / Reason'), w: 46},
      {l: biText(lang, 'Visa / Réf.', 'Sign / Ref'), w: innerW - 108},
    ];
    const refRows = 5;
    const refRowH = 9.0;
    pdf.setFillColor(...tintRgb);
    pdf.setDrawColor(...primaryRgb);
    pdf.setLineWidth(0.26);
    pdf.rect(x0, y, innerW, headerH, 'FD');
    cx = x0;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(4.7);
    pdf.setTextColor(...primaryRgb);
    rCols.forEach((c, idx) => {
      if (idx > 0) pdf.line(cx, y, cx, y + headerH + refRows * refRowH);
      pdf.text(c.l, cx + 1.2, y + 4.3);
      cx += c.w;
    });
    for (let r = 0; r < refRows; r++) {
      const ry = y + headerH + r * refRowH;
      if (r % 2 === 1) {
        pdf.setFillColor(...tintAltRgb);
        pdf.rect(x0, ry, innerW, refRowH, 'F');
      }
      pdf.setDrawColor(...borderLightRgb);
      pdf.setLineWidth(0.15);
      pdf.line(x0, ry + refRowH, x0 + innerW, ry + refRowH);
    }
    cx = x0;
    rCols.forEach((c, idx) => {
      if (idx > 0) pdf.line(cx, y + headerH, cx, y + headerH + refRows * refRowH);
      cx += c.w;
    });
    pdf.setDrawColor(...borderRgb);
    pdf.rect(x0, y, innerW, headerH + refRows * refRowH, 'S');
    y += headerH + refRows * refRowH + 4;

    // Preparation note
    if (y < H - 20) {
      pdf.setFillColor(...tintRgb);
      pdf.setDrawColor(...borderLightRgb);
      pdf.rect(x0, y, innerW, H - 15 - y, 'FD');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(4.7);
      pdf.setTextColor(...inkMutedRgb);
      pdf.text(
        biText(
          lang,
          'Rappel : Présentez-vous 15 min avant votre rendez-vous avec vos anciens bilans, ordonnances et ce carnet.',
          'Reminder: Arrive 15 minutes before your appointment with prior lab results, prescriptions, and this book.',
        ),
        x0 + innerW / 2,
        y + (H - 15 - y) / 2 + 1.2,
        {align: 'center', maxWidth: innerW - 6},
      );
    }

    drawFooter();
    return;
  }

  // ==================== 8. BACK COVER (CALM EDITORIAL) ====================
  const isExecBack = config.coverStyle !== 'editorial';
  const bm = 16;
  const bx = offsetX + bm;
  const bw = W - bm * 2;
  const bcx = offsetX + W / 2;

  if (isExecBack) {
    pdf.setFillColor(...primaryRgb);
    pdf.rect(offsetX, 0, W, 6, 'F');
    pdf.rect(offsetX, H - 5, W, 5, 'F');
  } else {
    pdf.setFillColor(...primaryRgb);
    pdf.rect(offsetX + W - 7.5, 0, 7.5, H, 'F');
    pdf.setFillColor(...accentRgb);
    pdf.rect(offsetX + W - 8.2, 0, 0.7, H, 'F');
  }

  let by = 26;
  drawCrossEmblem(pdf, bcx, by, 5.5, primaryRgb, primaryRgb);
  by += 13;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.setTextColor(...primaryDarkRgb);
  pdf.text(biText(lang, 'HORAIRES & SERVICES', 'CLINIC HOURS & DEPARTMENTS'), bcx, by, {align: 'center'});
  by += 4.5;
  pdf.setDrawColor(...borderLightRgb);
  pdf.setLineWidth(0.25);
  pdf.line(bcx - 16, by, bcx + 16, by);
  by += 9;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(6.2);
  pdf.setTextColor(...inkRgb);
  if (lang !== 'EN') {
    pdf.text(pdf.splitTextToSize(config.clinicHoursFr, bw)[0] ?? '', bcx, by, {align: 'center'});
    by += 4.2;
  }
  if (lang !== 'FR') {
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(...inkMutedRgb);
    pdf.text(pdf.splitTextToSize(config.clinicHoursEn, bw)[0] ?? '', bcx, by, {align: 'center'});
    by += 4.2;
  }
  by += 4;

  // Clean dot-separated departments (no gray box grid!)
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(5.5);
  pdf.setTextColor(...inkFaintRgb);
  const deptTxt = biText(lang, config.departmentsNoteFr, config.departmentsNoteEn, '\n');
  const dLines = pdf.splitTextToSize(deptTxt, bw - 6);
  pdf.text(dLines.slice(0, 3), bcx, by, {align: 'center'});
  by += Math.min(dLines.length, 3) * 3.6 + 12;

  // One unmistakable, dignified 24/7 Emergency Callout
  pdf.setFillColor(...primaryRgb);
  pdf.rect(bx, by, bw, 27, 'F');
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(5.4);
  pdf.setTextColor(210, 222, 234);
  pdf.text(biText(lang, 'URGENCES & AMBULANCE 24H/24', '24/7 EMERGENCY & AMBULANCE'), bcx, by + 8.5, {align: 'center'});
  pdf.setFont('courier', 'bold');
  pdf.setFontSize(13.5);
  pdf.setTextColor(255, 255, 255);
  pdf.text(config.emergencyPhone || config.phone || '—', bcx, by + 17.5, {align: 'center'});
  if (config.phone && config.emergencyPhone && config.phone !== config.emergencyPhone) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(5.1);
    pdf.setTextColor(200, 214, 228);
    pdf.text(`${biText(lang, 'Accueil', 'Reception')}: ${config.phone}`, bcx, by + 23.0, {align: 'center'});
  }
  by += 40;

  // Calm Return-To Block
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(5.0);
  pdf.setTextColor(...inkFaintRgb);
  pdf.text(biText(lang, 'EN CAS DE PERTE, VEUILLEZ RETOURNER À', 'IF FOUND, PLEASE RETURN TO'), bcx, by, {align: 'center'});
  by += 6;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.8);
  pdf.setTextColor(...primaryDarkRgb);
  pdf.text(pdf.splitTextToSize(config.hospitalName, bw)[0] ?? '', bcx, by, {align: 'center'});
  by += 4.8;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(5.6);
  pdf.setTextColor(...inkMutedRgb);
  if (config.address) {
    pdf.text(pdf.splitTextToSize(config.address, bw)[0] ?? '', bcx, by, {align: 'center'});
    by += 4.0;
  }
  const webEmail = [config.email, config.website].filter(Boolean).join('  ·  ');
  if (webEmail) {
    pdf.text(pdf.splitTextToSize(webEmail, bw)[0] ?? '', bcx, by, {align: 'center'});
  }

  // Subtle Bottom Issuance & Stamp Area
  const stampY = H - 52;
  pdf.setDrawColor(...borderLightRgb);
  pdf.setLineWidth(0.24);
  pdf.line(bx, stampY, bx + bw, stampY);
  const stTop = stampY + 5;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(5.0);
  pdf.setTextColor(...inkMutedRgb);
  pdf.text(`${biText(lang, 'Délivré le', 'Issued')}: __________________`, bx, stTop + 4);
  pdf.text(`${biText(lang, 'N° Carnet', 'Book No.')}: _________________`, bx, stTop + 10.5);
  pdf.text(`${biText(lang, 'Établi par', 'Issued by')}: ________________`, bx, stTop + 17);

  pdf.setDrawColor(...borderRgb);
  pdf.setLineDashPattern([1.2, 1.2], 0);
  pdf.rect(bx + bw - 38, stTop - 1, 38, 22, 'S');
  pdf.setLineDashPattern([], 0);
  pdf.setFontSize(4.4);
  pdf.setTextColor(...inkFaintRgb);
  pdf.text(
    biText(lang, 'Cachet Officiel', 'Hospital Stamp'),
    bx + bw - 19,
    stTop + 11,
    {align: 'center'},
  );

  // Quiet Footer
  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(4.7);
  pdf.setTextColor(...inkFaintRgb);
  pdf.text(
    pdf.splitTextToSize(biText(lang, config.footerNoticeFr, config.footerNoticeEn, ' · '), bw)[0] ?? '',
    bcx,
    H - 16.5,
    {align: 'center'},
  );
  if (config.showPageNumbers) {
    pdf.setFont('courier', 'normal');
    pdf.setFontSize(5.0);
    pdf.setTextColor(...inkFaintRgb);
    pdf.text(`${page.pageNumber} / ${totalPages}`, bcx, H - 10.8, {align: 'center'});
  }
}

export async function downloadHospitalBookPdf(config: HospitalBookConfig): Promise<string> {
  const isTwoUp = config.format !== 'A5';
  const pdf = new jsPDF({
    orientation: isTwoUp ? 'landscape' : 'portrait',
    unit: 'mm',
    format: isTwoUp ? 'a4' : 'a5',
    compress: true,
  });

  const pages = buildBookPageSequence(config);
  const logoAsset = await loadLogoAsset(config.logoDataUrl, config.watermarkOpacity);

  if (!isTwoUp) {
    pages.forEach((page, idx) => {
      if (idx > 0) pdf.addPage('a5', 'portrait');
      // Alternate left/right binding margin for duplex printing
      const gutter: 'left' | 'right' = page.pageNumber % 2 === 1 ? 'left' : 'right';
      renderA5Page(pdf, 0, gutter, config, page, pages.length, logoAsset);
    });
  } else {
    const pairs = buildBookSheetPairs(config);
    pairs.forEach((pair, idx) => {
      if (idx > 0) pdf.addPage('a4', 'landscape');
      // Inside edge of each half faces the 148.5mm center spine!
      renderA5Page(pdf, 0, 'right', config, pair.left, pages.length, logoAsset);
      renderA5Page(pdf, 148.5, 'left', config, pair.right, pages.length, logoAsset);

      if (config.showCutGuide) {
        pdf.setDrawColor(148, 163, 184);
        pdf.setLineWidth(0.24);
        pdf.setLineDashPattern([2, 2], 0);
        pdf.line(148.5, 2, 148.5, 208);
        pdf.setLineDashPattern([], 0);
        pdf.setFont('courier', 'bold');
        pdf.setFontSize(4.6);
        pdf.setTextColor(100, 116, 139);
        const guideLabel = config.format === 'A5_2UP_BOOKLET' ? 'FOLD / PLIER' : 'CUT / COUPER';
        pdf.setFillColor(255, 255, 255);
        pdf.rect(140.5, 1.5, 16, 3.8, 'F');
        pdf.rect(140.5, 204.7, 16, 3.8, 'F');
        pdf.text(guideLabel, 148.5, 4.1, {align: 'center'});
        pdf.text(guideLabel, 148.5, 207.2, {align: 'center'});
      }
    });
  }

  const slug = (config.hospitalName || 'Hospital')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const suffix =
    config.format === 'A5'
      ? 'A5'
      : config.format === 'A5_2UP_BOOKLET'
        ? '2xA5-Foldable-Booklet'
        : '2xA5-SideBySide';
  const fileName = `${slug || 'Hospital'}-Book-${suffix}.pdf`;
  pdf.save(fileName);
  return fileName;
}
