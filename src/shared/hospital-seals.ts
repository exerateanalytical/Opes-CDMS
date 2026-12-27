/**
 * @module shared/hospital-seals
 *
 * 10 pre-designed, customizable vector hospital official seals & crests.
 * Hospitals pick a seal style, type their institution name, city/motto,
 * license number, established year, and ink colors, and apply it directly
 * to every clinical certificate, letterhead, and downloaded PDF.
 */

export type HospitalSealPresetId =
  | 'caduceus-gold-ribbon'
  | 'asclepius-double-ring'
  | 'royal-laurel-shield'
  | 'star-of-life-accreditation'
  | 'ministry-guilloche-rosette'
  | 'university-teaching-charter'
  | 'vital-olive-wreath'
  | 'surgical-board-octagon'
  | 'classic-oval-registry'
  | 'modern-clinical-cross';

export interface CertificateSealConfig {
  presetId: HospitalSealPresetId;
  topArcText: string;
  bottomArcText: string;
  centerMotto: string;
  licenseLine: string;
  establishedYear: string;
  inkColor: string;
  accentColor: string;
  showStars: boolean;
}

export interface HospitalSealPresetSpec {
  id: HospitalSealPresetId;
  name: string;
  category: string;
  description: string;
  defaultInk: string;
  defaultAccent: string;
  shape: 'circle' | 'starburst' | 'octagon' | 'oval' | 'rosette';
}

export const SEAL_INK_PALETTES: ReadonlyArray<{
  label: string;
  ink: string;
  accent: string;
}> = [
  {label: 'Imperial Navy & Gold', ink: '#0F2942', accent: '#B08A3C'},
  {label: 'Burnished Gold Foil', ink: '#8C6823', accent: '#C8A24B'},
  {label: 'Sovereign Emerald', ink: '#14533C', accent: '#B08A3C'},
  {label: 'Academic Crimson', ink: '#6F1D2B', accent: '#B08A3C'},
  {label: 'Clinical Teal & Navy', ink: '#0D6E62', accent: '#0F2942'},
  {label: 'Official Charcoal', ink: '#1E293B', accent: '#64748B'},
];

export const HOSPITAL_SEAL_PRESETS: readonly HospitalSealPresetSpec[] = [
  {
    id: 'caduceus-gold-ribbon',
    name: 'Caduceus Sovereign Foil',
    category: 'Medical Fitness & Official',
    description: '28-point notched gold-foil starburst enclosing a winged Caduceus and curved institutional lettering.',
    defaultInk: '#0F2942',
    defaultAccent: '#B08A3C',
    shape: 'starburst',
  },
  {
    id: 'asclepius-double-ring',
    name: 'Asclepius Classical Seal',
    category: 'General & Clinical Care',
    description: 'Traditional double-bead perimeter surrounding the single-serpent Rod of Asclepius medical staff.',
    defaultInk: '#14533C',
    defaultAccent: '#B08A3C',
    shape: 'circle',
  },
  {
    id: 'royal-laurel-shield',
    name: 'Heraldic Shield & Laurel',
    category: 'Residency & Teaching',
    description: 'Quartered medical crest flanked by symmetrical bay-laurel wreaths inside a ceremonial double ring.',
    defaultInk: '#6F1D2B',
    defaultAccent: '#B08A3C',
    shape: 'starburst',
  },
  {
    id: 'star-of-life-accreditation',
    name: 'Star of Life Clinical Crest',
    category: 'Emergency & Trauma',
    description: 'Six-barred clinical Star of Life centerpiece ringed by security micro-ticks and registration code.',
    defaultInk: '#0F2942',
    defaultAccent: '#0D7A6E',
    shape: 'circle',
  },
  {
    id: 'ministry-guilloche-rosette',
    name: 'Treasury Guilloché Rosette',
    category: 'Government & Licensing',
    description: '16-lobe banknote rosette contour with concentric security hatch ring and official license plate.',
    defaultInk: '#0D6E62',
    defaultAccent: '#B08A3C',
    shape: 'rosette',
  },
  {
    id: 'university-teaching-charter',
    name: 'Academic Codex & Torch',
    category: 'University Medical Centers',
    description: 'Open medical charter book crowned with a ceremonial flame for residency and fellowship diplomas.',
    defaultInk: '#6F1D2B',
    defaultAccent: '#9A7428',
    shape: 'circle',
  },
  {
    id: 'vital-olive-wreath',
    name: 'Civil Registry Olive Wreath',
    category: 'Birth & Vital Records',
    description: 'Delicate olive-branch crown and starburst seal tailored for birth certificates and vital registries.',
    defaultInk: '#1D4E89',
    defaultAccent: '#B08A3C',
    shape: 'rosette',
  },
  {
    id: 'surgical-board-octagon',
    name: 'Octagonal Board Stamp',
    category: 'Surgical & Specialist',
    description: 'Precision 8-sided architectural stamp with beveled inner rules and central medical cross.',
    defaultInk: '#1E293B',
    defaultAccent: '#B08A3C',
    shape: 'octagon',
  },
  {
    id: 'classic-oval-registry',
    name: 'Classic Oval Ink Stamp',
    category: 'Medical Records & HIM',
    description: 'Authentic institutional oval registry rubber stamp displaying hospital name, motto, and license ID.',
    defaultInk: '#0F2942',
    defaultAccent: '#1D4ED8',
    shape: 'oval',
  },
  {
    id: 'modern-clinical-cross',
    name: 'Modern Swiss Medical Cross',
    category: 'Private Clinics & Diagnostics',
    description: 'Crisp contemporary Swiss medical cross flanked by minimal hairline rings and balanced typography.',
    defaultInk: '#0F2942',
    defaultAccent: '#0D8A72',
    shape: 'circle',
  },
];

export function createDefaultSealConfig(opts?: {
  hospitalName?: string;
  licenseNumber?: string;
  primaryColor?: string;
  accentColor?: string;
}): CertificateSealConfig {
  return {
    presetId: 'caduceus-gold-ribbon',
    topArcText: (opts?.hospitalName || 'OPES GENERAL HOSPITAL').toUpperCase(),
    bottomArcText: 'OFFICIAL MEDICAL SEAL · CERTIFIED',
    centerMotto: 'EXCELLENCE IN CARE',
    licenseLine: (opts?.licenseNumber || 'MOH-FAC-2026-0842').toUpperCase(),
    establishedYear: 'EST. 2026',
    inkColor: opts?.primaryColor || '#0F2942',
    accentColor: opts?.accentColor || '#B08A3C',
    showStars: true,
  };
}

function escapeXml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildStarburstPath(cx: number, cy: number, outerR: number, innerR: number, points: number): string {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(2)},${(cy + Math.sin(angle) * r).toFixed(2)}`);
  }
  return `M${pts.join(' L')} Z`;
}

function buildRosettePath(cx: number, cy: number, baseR: number, amp: number, lobes: number): string {
  const pts: string[] = [];
  const samples = lobes * 10;
  for (let i = 0; i <= samples; i += 1) {
    const t = (i / samples) * Math.PI * 2;
    const r = baseR + Math.sin(t * lobes) * amp;
    pts.push(`${(cx + Math.cos(t) * r).toFixed(2)},${(cy + Math.sin(t) * r).toFixed(2)}`);
  }
  return `M${pts.join(' L')} Z`;
}

function buildOctagonPath(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return `M${pts.join(' L')} Z`;
}

function buildCenterEmblemSvg(presetId: HospitalSealPresetId, ink: string, accent: string): string {
  switch (presetId) {
    case 'caduceus-gold-ribbon':
      return `
        <g transform="translate(150, 146)">
          <!-- Staff -->
          <line x1="0" y1="-34" x2="0" y2="34" stroke="${ink}" stroke-width="3.2" stroke-linecap="round"/>
          <circle cx="0" cy="-37" r="4.5" fill="${accent}" stroke="${ink}" stroke-width="1.3"/>
          <!-- Symmetrical Wings -->
          <path d="M-2,-24 C-16,-35 -36,-32 -40,-20 C-29,-19 -20,-16 -12,-14 C-22,-13 -31,-10 -34,-4 C-22,-5 -11,-8 -2,-12 Z" fill="${accent}" fill-opacity="0.28" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M2,-24 C16,-35 36,-32 40,-20 C29,-19 20,-16 12,-14 C22,-13 31,-10 34,-4 C22,-5 11,-8 2,-12 Z" fill="${accent}" fill-opacity="0.28" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>
          <!-- Intertwined Serpents -->
          <path d="M-8,-16 C-18,-6 18,2 -12,14 C-18,17 12,24 2,31" fill="none" stroke="${ink}" stroke-width="2.1" stroke-linecap="round"/>
          <path d="M8,-16 C18,-6 -18,2 12,14 C18,17 -12,24 -2,31" fill="none" stroke="${accent}" stroke-width="2.1" stroke-linecap="round"/>
          <circle cx="-8" cy="-16" r="2.2" fill="${ink}"/>
          <circle cx="8" cy="-16" r="2.2" fill="${accent}"/>
        </g>`;

    case 'asclepius-double-ring':
      return `
        <g transform="translate(150, 146)">
          <line x1="0" y1="-34" x2="0" y2="34" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>
          <circle cx="0" cy="-36" r="5" fill="${accent}" stroke="${ink}" stroke-width="1.4"/>
          <path d="M-12,-20 C-20,-10 18,-6 14,4 C10,14 -16,14 -10,24 C-6,29 6,31 10,28" fill="none" stroke="${accent}" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M-12,-20 C-20,-10 18,-6 14,4 C10,14 -16,14 -10,24 C-6,29 6,31 10,28" fill="none" stroke="${ink}" stroke-width="1.1" stroke-linecap="round"/>
          <circle cx="-12" cy="-21" r="3" fill="${ink}"/>
          <!-- Side Laurel Arcs -->
          <path d="M-28,24 C-38,6 -36,-14 -22,-28" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="3 3"/>
          <path d="M28,24 C38,6 36,-14 22,-28" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="3 3"/>
        </g>`;

    case 'royal-laurel-shield':
      return `
        <g transform="translate(150, 145)">
          <!-- Heraldic Shield -->
          <path d="M-24,-28 L24,-28 L24,2 C24,20 10,31 0,36 C-10,31 -24,20 -24,2 Z" fill="${accent}" fill-opacity="0.16" stroke="${ink}" stroke-width="2.2"/>
          <path d="M-19,-23 L19,-23 L19,1 C19,16 8,25 0,30 C-8,25 -19,16 -19,1 Z" fill="none" stroke="${accent}" stroke-width="1.1"/>
          <!-- Medical Cross inside Shield -->
          <rect x="-4.5" y="-14" width="9" height="28" rx="1" fill="${ink}"/>
          <rect x="-14" y="-4.5" width="28" height="9" rx="1" fill="${ink}"/>
          <!-- Laurel Sprigs -->
          <path d="M-32,26 C-42,10 -40,-12 -28,-24" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>
          <path d="M32,26 C42,10 40,-12 28,-24" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>
          <circle cx="-35" cy="14" r="3" fill="${accent}"/><circle cx="-37" cy="2" r="3" fill="${accent}"/><circle cx="-35" cy="-10" r="3" fill="${accent}"/>
          <circle cx="35" cy="14" r="3" fill="${accent}"/><circle cx="37" cy="2" r="3" fill="${accent}"/><circle cx="35" cy="-10" r="3" fill="${accent}"/>
        </g>`;

    case 'star-of-life-accreditation':
      return `
        <g transform="translate(150, 146)">
          <rect x="-6.5" y="-32" width="13" height="64" rx="1.5" fill="${ink}"/>
          <rect x="-6.5" y="-32" width="13" height="64" rx="1.5" fill="${ink}" transform="rotate(60)"/>
          <rect x="-6.5" y="-32" width="13" height="64" rx="1.5" fill="${ink}" transform="rotate(120)"/>
          <line x1="0" y1="-22" x2="0" y2="22" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M-5,-13 C-9,-7 9,-3 -6,7 C-9,10 6,15 2,19" fill="none" stroke="${accent}" stroke-width="2.1" stroke-linecap="round"/>
        </g>`;

    case 'ministry-guilloche-rosette':
      return `
        <g transform="translate(150, 145)">
          <path d="${buildRosettePath(0, 0, 31, 4.5, 12)}" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="1.4"/>
          <circle cx="0" cy="0" r="22" fill="#FFFFFF" stroke="${ink}" stroke-width="1.6"/>
          <rect x="-5" y="-14" width="10" height="28" rx="1" fill="${ink}"/>
          <rect x="-14" y="-5" width="28" height="10" rx="1" fill="${ink}"/>
          <circle cx="0" cy="0" r="4" fill="${accent}"/>
        </g>`;

    case 'university-teaching-charter':
      return `
        <g transform="translate(150, 147)">
          <!-- Torch Flame -->
          <path d="M0,-35 C7,-27 8,-19 0,-13 C-8,-19 -7,-27 0,-35 Z" fill="${accent}" stroke="${ink}" stroke-width="1.3"/>
          <!-- Open Medical Codex Book -->
          <path d="M-34,-6 C-18,-12 -6,-9 0,-2 C6,-9 18,-12 34,-6 L34,20 C18,14 6,17 0,24 C-6,17 -18,14 -34,20 Z" fill="#FFFFFF" stroke="${ink}" stroke-width="2"/>
          <line x1="0" y1="-2" x2="0" y2="24" stroke="${ink}" stroke-width="1.8"/>
          <line x1="-26" y1="2" x2="-8" y2="4" stroke="${accent}" stroke-width="1.4"/>
          <line x1="-26" y1="9" x2="-8" y2="11" stroke="${accent}" stroke-width="1.4"/>
          <line x1="8" y1="4" x2="26" y2="2" stroke="${accent}" stroke-width="1.4"/>
          <line x1="8" y1="11" x2="26" y2="9" stroke="${accent}" stroke-width="1.4"/>
        </g>`;

    case 'vital-olive-wreath':
      return `
        <g transform="translate(150, 146)">
          <path d="${buildStarburstPath(0, 0, 20, 9, 8)}" fill="${accent}" fill-opacity="0.26" stroke="${accent}" stroke-width="1.4"/>
          <circle cx="0" cy="0" r="7" fill="${ink}"/>
          <path d="M-26,26 C-42,8 -38,-18 -18,-30" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>
          <path d="M26,26 C42,8 38,-18 18,-30" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>
          <ellipse cx="-34" cy="10" rx="5" ry="2.5" transform="rotate(-35 -34 10)" fill="${accent}"/>
          <ellipse cx="-35" cy="-4" rx="5" ry="2.5" transform="rotate(-10 -35 -4)" fill="${accent}"/>
          <ellipse cx="-28" cy="-18" rx="5" ry="2.5" transform="rotate(20 -28 -18)" fill="${accent}"/>
          <ellipse cx="34" cy="10" rx="5" ry="2.5" transform="rotate(35 34 10)" fill="${accent}"/>
          <ellipse cx="35" cy="-4" rx="5" ry="2.5" transform="rotate(10 35 -4)" fill="${accent}"/>
          <ellipse cx="28" cy="-18" rx="5" ry="2.5" transform="rotate(-20 28 -18)" fill="${accent}"/>
        </g>`;

    case 'surgical-board-octagon':
      return `
        <g transform="translate(150, 145)">
          <path d="${buildOctagonPath(0, 0, 32)}" fill="${accent}" fill-opacity="0.14" stroke="${ink}" stroke-width="2"/>
          <path d="${buildOctagonPath(0, 0, 25)}" fill="none" stroke="${accent}" stroke-width="1.1"/>
          <rect x="-5" y="-15" width="10" height="30" fill="${ink}"/>
          <rect x="-15" y="-5" width="30" height="10" fill="${ink}"/>
          <rect x="-2" y="-12" width="4" height="24" fill="${accent}"/>
          <rect x="-12" y="-2" width="24" height="4" fill="${accent}"/>
        </g>`;

    case 'classic-oval-registry':
      return '';

    case 'modern-clinical-cross':
    default:
      return `
        <g transform="translate(150, 145)">
          <circle cx="0" cy="0" r="30" fill="${accent}" fill-opacity="0.1" stroke="${accent}" stroke-width="1.4"/>
          <rect x="-7" y="-20" width="14" height="40" rx="2" fill="${ink}"/>
          <rect x="-20" y="-7" width="40" height="14" rx="2" fill="${ink}"/>
          <circle cx="0" cy="0" r="3.5" fill="#FFFFFF"/>
        </g>`;
  }
}

/**
 * Generates crisp, self-contained 300×300 (or 340×210 oval) vector SVG markup
 * for any of the 10 pre-designed hospital official seals populated with the
 * hospital's own text, license number, motto, established year, and ink colors.
 */
export function renderHospitalSealSvgMarkup(
  config: CertificateSealConfig,
  idPrefix = 'seal',
): string {
  const ink = config.inkColor || '#0F2942';
  const accent = config.accentColor || '#B08A3C';
  const topText = escapeXml((config.topArcText || 'OFFICIAL HOSPITAL SEAL').trim().slice(0, 44));
  const bottomText = escapeXml((config.bottomArcText || 'CERTIFIED ORIGINAL').trim().slice(0, 44));
  const motto = escapeXml((config.centerMotto || '').trim().slice(0, 30));
  const license = escapeXml((config.licenseLine || '').trim().slice(0, 28));
  const year = escapeXml((config.establishedYear || '').trim().slice(0, 16));
  const safePrefix = idPrefix.replace(/[^a-zA-Z0-9_-]/g, '');

  // Special layout for Classic Oval Institutional Rubber Stamp
  if (config.presetId === 'classic-oval-registry') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 220" width="340" height="220">
      <ellipse cx="170" cy="110" rx="158" ry="98" fill="#FFFFFF" fill-opacity="0.92" stroke="${ink}" stroke-width="4.2"/>
      <ellipse cx="170" cy="110" rx="150" ry="90" fill="none" stroke="${accent}" stroke-width="1.4"/>
      <ellipse cx="170" cy="110" rx="142" ry="82" fill="none" stroke="${ink}" stroke-width="1.2" stroke-dasharray="3 2.5"/>
      <line x1="48" y1="82" x2="292" y2="82" stroke="${accent}" stroke-width="1.4"/>
      <line x1="48" y1="138" x2="292" y2="138" stroke="${accent}" stroke-width="1.4"/>
      <text x="170" y="64" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${topText.length > 26 ? '12.5' : '15'}" font-weight="700" letter-spacing="1.2" fill="${ink}">${topText}</text>
      <text x="170" y="106" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13.5" font-weight="800" letter-spacing="1.6" fill="${accent}">${motto || 'OFFICIAL REGISTRY'}</text>
      <text x="170" y="126" text-anchor="middle" font-family="ui-monospace, monospace" font-size="11.5" font-weight="700" letter-spacing="0.9" fill="${ink}">${license || year || 'VERIFIED RECORD'}</text>
      <text x="170" y="164" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${bottomText.length > 26 ? '10.5' : '12'}" font-weight="700" letter-spacing="1.2" fill="${ink}">${bottomText}</text>
      ${year ? `<text x="170" y="182" text-anchor="middle" font-family="ui-monospace, monospace" font-size="9.5" font-weight="700" letter-spacing="1.2" fill="${accent}">${year}</text>` : ''}
    </svg>`;
  }

  const preset = HOSPITAL_SEAL_PRESETS.find((p) => p.id === config.presetId) ?? HOSPITAL_SEAL_PRESETS[0]!;
  let outerContour = `<circle cx="150" cy="150" r="142" fill="#FFFFFF" fill-opacity="0.95" stroke="${ink}" stroke-width="3.6"/>`;
  if (preset.shape === 'starburst') {
    outerContour = `
      <path d="${buildStarburstPath(150, 150, 146, 134, 28)}" fill="#FFFFFF" fill-opacity="0.96" stroke="${accent}" stroke-width="2.6"/>
      <circle cx="150" cy="150" r="130" fill="none" stroke="${ink}" stroke-width="2.6"/>`;
  } else if (preset.shape === 'rosette') {
    outerContour = `
      <path d="${buildRosettePath(150, 150, 140, 5.5, 16)}" fill="#FFFFFF" fill-opacity="0.96" stroke="${ink}" stroke-width="2.8"/>
      <circle cx="150" cy="150" r="130" fill="none" stroke="${accent}" stroke-width="2.2"/>`;
  } else if (preset.shape === 'octagon') {
    outerContour = `
      <path d="${buildOctagonPath(150, 150, 144)}" fill="#FFFFFF" fill-opacity="0.96" stroke="${ink}" stroke-width="3.4"/>
      <path d="${buildOctagonPath(150, 150, 135)}" fill="none" stroke="${accent}" stroke-width="1.6"/>
      <circle cx="150" cy="150" r="126" fill="none" stroke="${ink}" stroke-width="1.5"/>`;
  }

  const topFontSize = topText.length > 32 ? 12.2 : topText.length > 24 ? 13.8 : 15.2;
  const bottomFontSize = bottomText.length > 32 ? 11.2 : bottomText.length > 24 ? 12.4 : 13.5;

  const emblemSvg = buildCenterEmblemSvg(config.presetId, ink, accent);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300">
    <defs>
      <path id="${safePrefix}-top-arc" d="M 42,150 A 108,108 0 1,1 258,150" fill="none"/>
      <path id="${safePrefix}-bot-arc" d="M 38,150 A 112,112 0 0,0 262,150" fill="none"/>
    </defs>

    <!-- Outer Engraved Perimeter -->
    ${outerContour}
    <circle cx="150" cy="150" r="124" fill="none" stroke="${accent}" stroke-width="1.2" stroke-dasharray="2.4 2"/>
    <circle cx="150" cy="150" r="93" fill="${accent}" fill-opacity="0.045" stroke="${ink}" stroke-width="2.2"/>
    <circle cx="150" cy="150" r="87" fill="none" stroke="${accent}" stroke-width="1.1"/>

    <!-- Top & Bottom Curved Hospital Lettering -->
    <text font-family="Georgia, 'Times New Roman', serif" font-size="${topFontSize}" font-weight="700" letter-spacing="1.6" fill="${ink}">
      <textPath href="#${safePrefix}-top-arc" startOffset="50%" text-anchor="middle">${topText}</textPath>
    </text>
    <text font-family="ui-sans-serif, system-ui, sans-serif" font-size="${bottomFontSize}" font-weight="700" letter-spacing="1.5" fill="${accent}">
      <textPath href="#${safePrefix}-bot-arc" startOffset="50%" text-anchor="middle">${bottomText}</textPath>
    </text>

    <!-- Divider Stars at 9 & 3 o'clock -->
    ${
      config.showStars
        ? `<text x="41" y="156" text-anchor="middle" font-size="14" fill="${accent}">★</text>
           <text x="259" y="156" text-anchor="middle" font-size="14" fill="${accent}">★</text>`
        : ''
    }

    <!-- Central Medical / Institutional Emblem -->
    ${emblemSvg}

    <!-- Inner Ribbon Motto / License / Year -->
    ${
      year
        ? `<text x="150" y="96" text-anchor="middle" font-family="ui-monospace, monospace" font-size="9.2" font-weight="700" letter-spacing="1.4" fill="${accent}">${year}</text>`
        : ''
    }
    ${
      motto
        ? `<text x="150" y="198" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="8.6" font-weight="700" letter-spacing="1.1" fill="${ink}">${motto}</text>`
        : ''
    }
    ${
      license
        ? `<text x="150" y="213" text-anchor="middle" font-family="ui-monospace, monospace" font-size="8.2" font-weight="700" letter-spacing="0.8" fill="${accent}">${license}</text>`
        : ''
    }
  </svg>`;
}
