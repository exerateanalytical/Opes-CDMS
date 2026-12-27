/**
 * @module shared/certificate-borders
 *
 * Precision-measured ISO 216 millimeter vector geometry engine for 24 unique,
 * security-print-grade hospital certificate border designs.
 *
 * Every border is computed in exact millimeters for both A4 (210 × 297 mm) and
 * A5 (148 × 210 mm) — portrait or landscape — and emits pure vector primitives
 * consumed identically by both the React SVG overlay and the jsPDF vector engine.
 */

export type IntaglioCertificateBorderId =
  | 'intaglio-caduceus-sovereign'
  | 'intaglio-royal-navy-gold'
  | 'intaglio-emerald-treasury'
  | 'intaglio-crimson-diploma'
  | 'intaglio-sapphire-birth'
  | 'intaglio-obsidian-meander'
  | 'intaglio-amber-sovereign';

export type CertificateBorderId =
  | IntaglioCertificateBorderId
  | 'sovereign-guilloche'
  | 'hellenic-meander'
  | 'imperial-laurel'
  | 'art-deco-sunburst'
  | 'swiss-banknote-moire'
  | 'celtic-interlace'
  | 'neoclassical-dentil'
  | 'victorian-filigree'
  | 'byzantine-octagram'
  | 'heraldic-trellis'
  | 'treasury-double-braid'
  | 'renaissance-arcade'
  | 'cathedral-rose-tracery'
  | 'seigaiha-wave-crest'
  | 'roman-egg-and-dart'
  | 'diplomatic-ribbon-sash'
  | 'nordic-hex-chain'
  | 'baroque-acanthus-scroll'
  | 'bauhaus-precision-rail'
  | 'spirograph-hypotrochoid'
  | 'sovereign-scallop-pearl'
  | 'checkered-security-weave'
  | 'olive-branch-peace'
  | 'charter-royal-finial';

export interface CertificateBorderSpec {
  id: CertificateBorderId;
  index: number;
  kind?: 'intaglio-plate' | 'vector-svg';
  name: string;
  heritage: string;
  description: string;
  autoMatchHint: string;
  keywords: string[];
  pitchMmA4: number;
  rosetteDiameterMmA4: number;
  strokeRangeMm: string;
}

export interface CertificateMetricGrid {
  pageW: number;
  pageH: number;
  scale: number;
  outerRuleMm: number;
  outerHairlineMm: number;
  bandOuterMm: number;
  bandInnerMm: number;
  bandCenterMm: number;
  bandWidthMm: number;
  microprintCenterMm: number;
  innerRuleMm: number;
  contentSafeMarginMm: number;
  rosetteRadiusMm: number;
  rosetteDiameterMm: number;
  cornerClearMm: number;
}

export type CertTone = 'primary' | 'accent' | 'primarySoft' | 'accentSoft' | 'white';

export type CertVectorPrimitive =
  | {
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      strokeWidth: number;
      tone: CertTone;
      opacity?: number;
      dash?: [number, number];
    }
  | {
      kind: 'rect';
      x: number;
      y: number;
      w: number;
      h: number;
      strokeWidth?: number;
      strokeTone?: CertTone;
      fillTone?: CertTone;
      opacity?: number;
      fillOpacity?: number;
    }
  | {
      kind: 'circle';
      cx: number;
      cy: number;
      r: number;
      strokeWidth?: number;
      strokeTone?: CertTone;
      fillTone?: CertTone;
      opacity?: number;
      fillOpacity?: number;
      dash?: [number, number];
    }
  | {
      kind: 'polyline';
      points: Array<[number, number]>;
      closed?: boolean;
      strokeWidth: number;
      tone: CertTone;
      fillTone?: CertTone;
      opacity?: number;
      fillOpacity?: number;
    };

export const CERTIFICATE_BORDERS: readonly CertificateBorderSpec[] = [
  // ── 7 Museum-Grade Banknote Intaglio Engraved Plates (Default Tier) ────────
  {
    id: 'intaglio-caduceus-sovereign',
    index: 1,
    kind: 'intaglio-plate',
    name: 'Caduceus Sovereign Guilloché',
    heritage: 'Banknote Intaglio Plate · Slate, Sage & Gold',
    description:
      'Multi-layered cross-hatched wave ribbons with acanthus scroll brackets and four engraved Caduceus corner rosettes.',
    autoMatchHint: 'Medical Fitness, General Health & Clinical Clearances',
    keywords: ['fitness', 'medical certificate', 'general', 'health certificate', 'clean bill', 'travel', 'visa'],
    pitchMmA4: 6.0,
    rosetteDiameterMmA4: 24.0,
    strokeRangeMm: 'Intaglio 1200-DPI Plate',
  },
  {
    id: 'intaglio-royal-navy-gold',
    index: 2,
    kind: 'intaglio-plate',
    name: 'Royal Navy & Gold Medical Cross',
    heritage: 'Swiss Banknote Intaglio · Imperial Navy & Gold',
    description:
      'Interlocking braided navy-and-gold security mesh with baroque corner scrolls and laurel-crowned medical cross medallions.',
    autoMatchHint: 'Medical Licensing, Surgical & Board Credentials',
    keywords: ['license', 'credential', 'privilege', 'practitioner', 'surgery', 'surgical', 'board', 'specialist', 'council'],
    pitchMmA4: 6.2,
    rosetteDiameterMmA4: 25.0,
    strokeRangeMm: 'Intaglio 1200-DPI Plate',
  },
  {
    id: 'intaglio-emerald-treasury',
    index: 3,
    kind: 'intaglio-plate',
    name: 'Emerald Treasury Asclepius',
    heritage: 'Treasury Bond Intaglio · Deep Emerald & Champagne Gold',
    description:
      'Deep emerald sinusoidal guilloché lathe-work ribbons paired with scalloped octagonal corner Caduceus medallions.',
    autoMatchHint: 'Sick Leave, Immunization, Vaccine & Lab Attestations',
    keywords: ['sick', 'leave', 'excuse', 'immunization', 'vaccine', 'vaccination', 'lab', 'laboratory', 'toxicology', 'drug', 'screening'],
    pitchMmA4: 6.4,
    rosetteDiameterMmA4: 24.0,
    strokeRangeMm: 'Intaglio 1200-DPI Plate',
  },
  {
    id: 'intaglio-crimson-diploma',
    index: 4,
    kind: 'intaglio-plate',
    name: 'Imperial Crimson Academic Diploma',
    heritage: 'Copperplate Diploma Intaglio · Burgundy & Antique Gold',
    description:
      'Braided antique-gold laurel rails framed in deep crimson crosshatching with diamond heraldic shield corner crests.',
    autoMatchHint: 'Residency, Fellowship, Internship & Training Diplomas',
    keywords: ['residency', 'fellowship', 'diploma', 'graduation', 'internship', 'training', 'course', 'achievement', 'cme'],
    pitchMmA4: 6.8,
    rosetteDiameterMmA4: 28.0,
    strokeRangeMm: 'Intaglio 1200-DPI Plate',
  },
  {
    id: 'intaglio-sapphire-birth',
    index: 5,
    kind: 'intaglio-plate',
    name: 'Sapphire Moiré Civil Registry',
    heritage: 'Civil Vital Intaglio · Sapphire Blue, Silver-Teal & Gold',
    description:
      'Flowing sapphire moiré wave rails accented by delicate gold botanical filigree arches and 16-petal star rosette medallions.',
    autoMatchHint: 'Birth Certificates, Maternity & Pediatric Registry',
    keywords: ['birth', 'live birth', 'newborn', 'maternity', 'obstetric', 'pediatric', 'natality', 'delivery'],
    pitchMmA4: 5.8,
    rosetteDiameterMmA4: 25.0,
    strokeRangeMm: 'Intaglio 1200-DPI Plate',
  },
  {
    id: 'intaglio-obsidian-meander',
    index: 6,
    kind: 'intaglio-plate',
    name: 'Obsidian Hellenic Meander Charter',
    heritage: 'State Vital Intaglio · Charcoal Slate & Silver-Gold',
    description:
      'Dignified Greek meander fretwork layered over fine guilloché mesh with solemn octagonal star-rosette corner seals.',
    autoMatchHint: 'Cause of Death, Forensic & Official State Records',
    keywords: ['death', 'cause of death', 'mortality', 'stillbirth', 'burial', 'vital', 'forensic', 'autopsy', 'legal', 'court'],
    pitchMmA4: 5.4,
    rosetteDiameterMmA4: 25.0,
    strokeRangeMm: 'Intaglio 1200-DPI Plate',
  },
  {
    id: 'intaglio-amber-sovereign',
    index: 7,
    kind: 'intaglio-plate',
    name: 'Gilded Art Deco Sovereign Charter',
    heritage: 'Institutional Charter Intaglio · Forest Teal, Navy & Bronze Gold',
    description:
      'Architectural Art Deco fan-chevron bands with sculpted foliate flourishes and gilded circular sunburst corner medallions.',
    autoMatchHint: 'Hospital Accreditation, Awards & Executive Endorsements',
    keywords: ['accreditation', 'quality', 'award', 'excellence', 'honorary', 'distinction', 'director', 'executive', 'ministry', 'charter'],
    pitchMmA4: 6.5,
    rosetteDiameterMmA4: 27.0,
    strokeRangeMm: 'Intaglio 1200-DPI Plate',
  },

  // ── 24 Precision-Measured Vector SVG Security Frames ───────────────────────
  {
    id: 'sovereign-guilloche',
    index: 8,
    kind: 'vector-svg',
    name: 'Sovereign Guilloché Lattice (Vector)',
    heritage: 'Banknote Security Engraving',
    description: '4-strand phase-shifted cycloid weave anchored by 16-petal rose-engine corner medallions.',
    autoMatchHint: 'Medical Fitness & Official Attestations',
    keywords: ['fitness', 'medical certificate', 'general', 'health certificate', 'clean bill'],
    pitchMmA4: 6.4,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.12–0.45 mm',
  },
  {
    id: 'hellenic-meander',
    index: 2,
    name: 'Hellenic Meander Key',
    heritage: 'Classical Greek Architectural Frieze',
    description: 'Precision-stepped interlocking Greek key fretwork with mitered labyrinth corner blocks.',
    autoMatchHint: 'Medical Licensing & Practice Credentials',
    keywords: ['license', 'credential', 'privilege', 'practitioner', 'registration', 'council'],
    pitchMmA4: 5.2,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.18–0.45 mm',
  },
  {
    id: 'imperial-laurel',
    index: 3,
    name: 'Imperial Laurel & Wreath',
    heritage: 'Academic Diploma & Charter Craft',
    description: 'Symmetrical paired bay-leaf botanical vine along all four rails with crossed-laurel corner crests.',
    autoMatchHint: 'Residency, Fellowship & Academic Diplomas',
    keywords: ['residency', 'fellowship', 'diploma', 'graduation', 'internship', 'achievement'],
    pitchMmA4: 5.6,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.14–0.42 mm',
  },
  {
    id: 'art-deco-sunburst',
    index: 4,
    name: 'Art Deco Sunburst Chevron',
    heritage: '1920s Institutional Architectural Metalwork',
    description: 'Stepped geometric fan chevrons bordered by twin rails and radiating quarter-sun corner medallions.',
    autoMatchHint: 'Hospital Accreditation & Quality Awards',
    keywords: ['accreditation', 'quality', 'award', 'excellence', 'recognition', 'compliance'],
    pitchMmA4: 5.4,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.15–0.45 mm',
  },
  {
    id: 'swiss-banknote-moire',
    index: 5,
    name: 'Swiss Banknote Moiré Wave',
    heritage: 'High-Security Treasury Intaglio',
    description: 'Dual-frequency fine-line interference moiré ribbons with oval banknote guilloché corner counters.',
    autoMatchHint: 'Birth Certificates & Civil Registry',
    keywords: ['birth', 'live birth', 'newborn', 'civil', 'registry', 'natality'],
    pitchMmA4: 4.8,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.10–0.42 mm',
  },
  {
    id: 'celtic-interlace',
    index: 6,
    name: 'Celtic Endless Interlace',
    heritage: 'Insular Illuminated Charter Knotwork',
    description: 'Continuous figure-eight woven ribbon plait framed in double fillets with triquetra corner clasps.',
    autoMatchHint: 'Death & Vital Statistics Certificates',
    keywords: ['death', 'cause of death', 'mortality', 'stillbirth', 'burial', 'vital'],
    pitchMmA4: 5.8,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.14–0.44 mm',
  },
  {
    id: 'neoclassical-dentil',
    index: 7,
    name: 'Neoclassical Dentil & Bead',
    heritage: 'Beaux-Arts Civic Cornice',
    description: 'Architectural frieze alternating measured rectangular dentil blocks with bead-and-reel inner trim.',
    autoMatchHint: 'Surgical & Specialist Board Certifications',
    keywords: ['surgery', 'surgical', 'board', 'specialist', 'competency', 'anesthesia'],
    pitchMmA4: 4.4,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.16–0.45 mm',
  },
  {
    id: 'victorian-filigree',
    index: 8,
    name: 'Victorian Filigree Scroll',
    heritage: '19th-Century Engraved Stock & Bond Frame',
    description: 'Repeating mirrored S-curve filigree scrolls anchored by diamond cartouche corner ornaments.',
    autoMatchHint: 'Honorary & Institutional Distinctions',
    keywords: ['honorary', 'distinction', 'commemorative', 'service', 'appreciation', 'merit'],
    pitchMmA4: 6.2,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.13–0.42 mm',
  },
  {
    id: 'byzantine-octagram',
    index: 9,
    name: 'Byzantine Octagram Star-Tile',
    heritage: 'Mediterranean Geometric Tessellation',
    description: 'Interlocking 8-pointed star polygons linked by lozenge bridges and stepped octagonal corner seals.',
    autoMatchHint: 'International Travel & Yellow Fever Vaccination',
    keywords: ['yellow fever', 'travel', 'international', 'port health', 'quarantine', 'visa'],
    pitchMmA4: 6.4,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.14–0.44 mm',
  },
  {
    id: 'heraldic-trellis',
    index: 10,
    name: 'Heraldic Diamond Trellis',
    heritage: 'Royal Charter Latticework',
    description: 'Precision-measured diamond lattice studded with centered micro-lozenges and heraldic shield corners.',
    autoMatchHint: 'Immunization & Public Health Clearances',
    keywords: ['immunization', 'vaccination', 'vaccine', 'covid', 'polio', 'public health'],
    pitchMmA4: 5.0,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.14–0.45 mm',
  },
  {
    id: 'treasury-double-braid',
    index: 11,
    name: 'Treasury Double-Spire Braid',
    heritage: 'Sovereign Bond Engraving',
    description: 'Tight double-helix twisted rope braid paired with concentric banknote coin corner medallions.',
    autoMatchHint: 'Sick Leave & Medical Excuse Certificates',
    keywords: ['sick', 'leave', 'excuse', 'absence', 'rest', 'convalescence', 'temporary'],
    pitchMmA4: 4.6,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.12–0.42 mm',
  },
  {
    id: 'renaissance-arcade',
    index: 12,
    name: 'Renaissance Arch & Arcade',
    heritage: 'Florentine Collegiate Diploma Border',
    description: 'Continuous miniature semi-circular colonnade arches resting on crisp piers with domed corner pavilions.',
    autoMatchHint: 'Clinical Training & CME Completion',
    keywords: ['cme', 'training', 'course', 'workshop', 'seminar', 'education', 'continuing'],
    pitchMmA4: 5.4,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.15–0.44 mm',
  },
  {
    id: 'cathedral-rose-tracery',
    index: 13,
    name: 'Cathedral Rose Tracery',
    heritage: 'Gothic Pointed-Arch Geometry',
    description: 'Repeating pointed lancet arches crowned with trefoil oculi and 12-spoke stained-glass corner roses.',
    autoMatchHint: 'Maternity & Neonatal Discharge Certificates',
    keywords: ['maternity', 'neonatal', 'delivery', 'obstetric', 'postnatal', 'antenatal', 'pregnancy'],
    pitchMmA4: 5.8,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.14–0.44 mm',
  },
  {
    id: 'seigaiha-wave-crest',
    index: 14,
    name: 'Seigaiha Wave Crest',
    heritage: 'Classical Concentric Arc Pattern',
    description: 'Layered triple-concentric wave crests arranged with geometric precision and circular mon-crest corners.',
    autoMatchHint: 'Occupational Health & Aviation Medicals',
    keywords: ['occupational', 'aviation', 'maritime', 'seafarer', 'pilot', 'driver', 'industrial'],
    pitchMmA4: 6.0,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.13–0.42 mm',
  },
  {
    id: 'roman-egg-and-dart',
    index: 15,
    name: 'Roman Egg-and-Dart Frieze',
    heritage: 'Imperial Classical Molding',
    description: 'Alternating sculpted ovoids and crisp spearhead darts framed by twin architectural fillets.',
    autoMatchHint: 'Forensic & Medico-Legal Attestations',
    keywords: ['forensic', 'legal', 'medico-legal', 'court', 'police', 'injury', 'assault', 'autopsy'],
    pitchMmA4: 5.2,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.15–0.45 mm',
  },
  {
    id: 'diplomatic-ribbon-sash',
    index: 16,
    name: 'Diplomatic Ribbon & Sash',
    heritage: 'Embassy & Ministry Protocol Stationery',
    description: 'Crisp twin-striped diagonal protocol ribbon interwoven with knotted heraldic corner buckles.',
    autoMatchHint: 'International Referral & Repatriation Certificates',
    keywords: ['repatriation', 'embassy', 'evacuation', 'referral', 'transfer', 'fit to fly', 'flight'],
    pitchMmA4: 4.8,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.16–0.45 mm',
  },
  {
    id: 'nordic-hex-chain',
    index: 17,
    name: 'Nordic Geometric Hex Chain',
    heritage: 'Scandinavian Precision Molecular Geometry',
    description: 'Interlocking hexagonal links with micro-centered nodes and faceted diamond corner anchors.',
    autoMatchHint: 'Laboratory & Diagnostic Clearance Certificates',
    keywords: ['lab', 'laboratory', 'diagnostic', 'pathology', 'negative', 'screening', 'toxicology', 'drug'],
    pitchMmA4: 5.6,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.15–0.44 mm',
  },
  {
    id: 'baroque-acanthus-scroll',
    index: 18,
    name: 'Baroque Cartouche & Acanthus',
    heritage: 'European Royal Decree Framing',
    description: 'Symmetrical ogee brackets alternating with stylized acanthus buds and stepped scroll corner cartouches.',
    autoMatchHint: 'Blood Donor & Transplant Clearance',
    keywords: ['blood', 'donor', 'transfusion', 'transplant', 'organ', 'tissue', 'hematology'],
    pitchMmA4: 6.4,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.14–0.44 mm',
  },
  {
    id: 'bauhaus-precision-rail',
    index: 19,
    name: 'Bauhaus Architectural Rail',
    heritage: 'Swiss International Typographic Grid',
    description: 'Ultra-clean stepped triple architectural bars with measured rhythm notches and compass corner quadrants.',
    autoMatchHint: 'Digital Health & Telemedicine Certificates',
    keywords: ['telemedicine', 'digital', 'e-health', 'remote', 'electronic', 'verification'],
    pitchMmA4: 6.0,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.16–0.48 mm',
  },
  {
    id: 'spirograph-hypotrochoid',
    index: 20,
    name: 'Spirograph Hypotrochoid Crown',
    heritage: 'Rose-Engine Lathe Security Mathematics',
    description: 'True parametric hypotrochoid loop chain paired with nested dual-phase gear-rosette corners.',
    autoMatchHint: 'Pharmacy & Controlled Substance Authorizations',
    keywords: ['pharmacy', 'controlled', 'narcotic', 'prescription', 'dispensing', 'medication'],
    pitchMmA4: 6.0,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.11–0.42 mm',
  },
  {
    id: 'sovereign-scallop-pearl',
    index: 21,
    name: 'Sovereign Scallop & Pearl',
    heritage: 'Fine Stationery & Pediatric Charter Frame',
    description: 'Repeating measured scalloped shell arches lined with equidistant 0.9 mm pearl dots and rosette corners.',
    autoMatchHint: 'Pediatric & School Health Certificates',
    keywords: ['pediatric', 'child', 'school', 'student', 'sports', 'camp', 'university', 'college'],
    pitchMmA4: 5.0,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.14–0.42 mm',
  },
  {
    id: 'checkered-security-weave',
    index: 22,
    name: 'Checkered Security Weave',
    heritage: 'Anti-Photocopy Micro-Hatch Basketwork',
    description: 'Alternating orthogonal basket-weave security blocks engineered to defeat scanning, with cross-hatch corners.',
    autoMatchHint: 'Pre-Employment & Corporate Medicals',
    keywords: ['employment', 'pre-employment', 'corporate', 'workplace', 'food handler', 'hygiene'],
    pitchMmA4: 4.8,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.14–0.44 mm',
  },
  {
    id: 'olive-branch-peace',
    index: 23,
    name: 'Olive Branch Peace Frame',
    heritage: 'International Humanitarian & Clinical Charter',
    description: 'Delicate alternating olive sprigs along a fine stem with circular seal-ready laurel corner rings.',
    autoMatchHint: 'Mental Health & Rehabilitation Clearances',
    keywords: ['mental', 'psychiatric', 'rehabilitation', 'therapy', 'disability', 'recovery', 'psychology'],
    pitchMmA4: 6.0,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.13–0.42 mm',
  },
  {
    id: 'charter-royal-finial',
    index: 24,
    name: 'Charter Royal Crowned Corner',
    heritage: 'High-Court & Executive Medical Seal Frame',
    description: 'Stately double-framed treasury rule accented by diagonal miter chevrons and flared royal corner finials.',
    autoMatchHint: 'Executive & Medical Director Endorsements',
    keywords: ['director', 'executive', 'ministry', 'charter', 'endorsement', 'hospital', 'discharge'],
    pitchMmA4: 5.6,
    rosetteDiameterMmA4: 16.0,
    strokeRangeMm: '0.15–0.48 mm',
  },
] as const;

export const INTAGLIO_CERTIFICATE_BORDERS: readonly CertificateBorderSpec[] =
  CERTIFICATE_BORDERS.filter((b) => b.kind === 'intaglio-plate');

export const VECTOR_CERTIFICATE_BORDERS: readonly CertificateBorderSpec[] =
  CERTIFICATE_BORDERS.filter((b) => b.kind !== 'intaglio-plate');

export const CERTIFICATE_BORDER_MAP = new Map<CertificateBorderId, CertificateBorderSpec>(
  CERTIFICATE_BORDERS.map((b) => [b.id, b]),
);

export function isValidCertificateBorderId(value: unknown): value is CertificateBorderId {
  return typeof value === 'string' && CERTIFICATE_BORDER_MAP.has(value as CertificateBorderId);
}

export function isIntaglioCertificateBorder(borderId: CertificateBorderId): boolean {
  return CERTIFICATE_BORDER_MAP.get(borderId)?.kind === 'intaglio-plate';
}

/**
 * Deterministically assigns a tailored Museum-Grade Intaglio Engraved Plate
 * based on certificate title/code keywords, respecting manual per-document overrides
 * and hospital-configured default certificate borders.
 */
export function resolveCertificateBorderId(
  templateCode: string,
  templateTitle: string,
  manualOverride?: unknown,
  hospitalDefaultBorderId?: unknown,
): CertificateBorderId {
  if (isValidCertificateBorderId(manualOverride)) {
    return manualOverride;
  }
  if (isValidCertificateBorderId(hospitalDefaultBorderId)) {
    return hospitalDefaultBorderId;
  }
  const haystack = `${templateCode} ${templateTitle}`.toLowerCase();
  for (const spec of INTAGLIO_CERTIFICATE_BORDERS) {
    if (spec.keywords.some((kw) => haystack.includes(kw))) {
      return spec.id;
    }
  }
  // Stable FNV-1a hash across the 7 intaglio engraved plates so every certificate gets rich banknote artwork by default
  let hash = 2166136261;
  for (let i = 0; i < haystack.length; i += 1) {
    hash ^= haystack.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = Math.abs(hash) % INTAGLIO_CERTIFICATE_BORDERS.length;
  return INTAGLIO_CERTIFICATE_BORDERS[idx]!.id;
}

/**
 * Computes exact ISO 216 millimeter layout coordinates for A4 or A5 certificates.
 * Every inset, track width, rosette diameter, and safety margin is locked to prevent
 * any overlap between ornamental rails and clinical content.
 */
export function computeCertificateMetricGrid(
  pageW: number,
  pageH: number,
  isA5: boolean,
): CertificateMetricGrid {
  const scale = isA5 ? 0.74 : 1.0;
  const outerRuleMm = Number((5.0 * scale).toFixed(2));
  const outerHairlineMm = Number((6.2 * scale).toFixed(2));
  const bandOuterMm = Number((6.8 * scale).toFixed(2));
  const bandInnerMm = Number((14.8 * scale).toFixed(2));
  const bandCenterMm = Number(((bandOuterMm + bandInnerMm) / 2).toFixed(2));
  const bandWidthMm = Number((bandInnerMm - bandOuterMm).toFixed(2));
  const microprintCenterMm = Number((15.45 * scale).toFixed(2));
  const innerRuleMm = Number((16.4 * scale).toFixed(2));
  const contentSafeMarginMm = Number((19.5 * scale).toFixed(2));
  const rosetteRadiusMm = Number((8.0 * scale).toFixed(2));
  const rosetteDiameterMm = Number((rosetteRadiusMm * 2).toFixed(2));
  const cornerClearMm = Number((bandCenterMm + rosetteRadiusMm + 0.6 * scale).toFixed(2));

  return {
    pageW,
    pageH,
    scale,
    outerRuleMm,
    outerHairlineMm,
    bandOuterMm,
    bandInnerMm,
    bandCenterMm,
    bandWidthMm,
    microprintCenterMm,
    innerRuleMm,
    contentSafeMarginMm,
    rosetteRadiusMm,
    rosetteDiameterMm,
    cornerClearMm,
  };
}

/** Transform a local rail coordinate (u along rail, v across rail from center) into page (x, y) mm. */
type RailSide = 'top' | 'bottom' | 'left' | 'right';

function mapRailPoint(
  side: RailSide,
  u: number,
  v: number,
  grid: CertificateMetricGrid,
): [number, number] {
  const c = grid.bandCenterMm;
  switch (side) {
    case 'top':
      return [u, c + v];
    case 'bottom':
      return [u, grid.pageH - c - v];
    case 'left':
      return [c + v, u];
    case 'right':
      return [grid.pageW - c - v, u];
  }
}

function buildRailPolyline(
  side: RailSide,
  localPts: Array<[number, number]>,
  grid: CertificateMetricGrid,
  strokeWidth: number,
  tone: CertTone,
  opacity = 0.85,
  closed = false,
  fillTone?: CertTone,
  fillOpacity?: number,
): CertVectorPrimitive {
  return {
    kind: 'polyline',
    points: localPts.map(([u, v]) => mapRailPoint(side, u, v, grid)),
    closed,
    strokeWidth,
    tone,
    opacity,
    fillTone,
    fillOpacity,
  };
}

function buildRosettePts(
  cx: number,
  cy: number,
  baseR: number,
  amp: number,
  petals: number,
  phase: number,
  samples = 72,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= samples; i += 1) {
    const theta = (i / samples) * Math.PI * 2;
    const r = baseR + Math.sin(theta * petals + phase) * amp;
    pts.push([cx + Math.cos(theta) * r, cy + Math.sin(theta) * r]);
  }
  return pts;
}

function buildPolygonPts(
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  rotation = 0,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < sides; i += 1) {
    const a = rotation + (i / sides) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]);
  }
  return pts;
}

function buildStarPts(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  rotation = -Math.PI / 2,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rotation + (i / (points * 2)) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function emitCornerOrnament(
  out: CertVectorPrimitive[],
  borderId: CertificateBorderId,
  cx: number,
  cy: number,
  grid: CertificateMetricGrid,
  cornerIndex: number,
) {
  const R = grid.rosetteRadiusMm;
  const s = grid.scale;

  // Crisp white backing shield clears rail ends so corners miter with zero visual overlap
  if (
    borderId === 'hellenic-meander' ||
    borderId === 'neoclassical-dentil' ||
    borderId === 'bauhaus-precision-rail' ||
    borderId === 'checkered-security-weave' ||
    borderId === 'diplomatic-ribbon-sash'
  ) {
    out.push({
      kind: 'rect',
      x: cx - R,
      y: cy - R,
      w: R * 2,
      h: R * 2,
      fillTone: 'white',
      strokeTone: 'primary',
      strokeWidth: 0.34 * s,
      opacity: 0.95,
      fillOpacity: 1,
    });
  } else {
    out.push({
      kind: 'circle',
      cx,
      cy,
      r: R,
      fillTone: 'white',
      strokeTone: 'primary',
      strokeWidth: 0.32 * s,
      opacity: 0.95,
      fillOpacity: 1,
    });
  }

  switch (borderId) {
    case 'hellenic-meander': {
      // Stepped Greek labyrinth square corner
      out.push({kind: 'rect', x: cx - R * 0.78, y: cy - R * 0.78, w: R * 1.56, h: R * 1.56, strokeTone: 'accent', strokeWidth: 0.24 * s, opacity: 0.85});
      out.push({kind: 'rect', x: cx - R * 0.54, y: cy - R * 0.54, w: R * 1.08, h: R * 1.08, strokeTone: 'primary', strokeWidth: 0.28 * s, opacity: 0.9});
      out.push({kind: 'rect', x: cx - R * 0.26, y: cy - R * 0.26, w: R * 0.52, h: R * 0.52, fillTone: 'accent', fillOpacity: 0.75, strokeTone: 'primary', strokeWidth: 0.18 * s});
      break;
    }
    case 'art-deco-sunburst': {
      out.push({kind: 'circle', cx, cy, r: R * 0.82, strokeTone: 'accent', strokeWidth: 0.22 * s, opacity: 0.85});
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        out.push({
          kind: 'line',
          x1: cx + Math.cos(a) * R * 0.25,
          y1: cy + Math.sin(a) * R * 0.25,
          x2: cx + Math.cos(a) * R * 0.8,
          y2: cy + Math.sin(a) * R * 0.8,
          strokeWidth: (i % 2 === 0 ? 0.24 : 0.14) * s,
          tone: i % 2 === 0 ? 'primary' : 'accent',
          opacity: 0.85,
        });
      }
      out.push({kind: 'polyline', points: buildPolygonPts(cx, cy, R * 0.34, 4, 0), closed: true, strokeWidth: 0.24 * s, tone: 'primary', fillTone: 'accentSoft', fillOpacity: 0.9});
      break;
    }
    case 'byzantine-octagram': {
      out.push({kind: 'polyline', points: buildPolygonPts(cx, cy, R * 0.84, 8, Math.PI / 8), closed: true, strokeWidth: 0.24 * s, tone: 'accent', opacity: 0.85});
      out.push({kind: 'polyline', points: buildStarPts(cx, cy, R * 0.72, R * 0.36, 8), closed: true, strokeWidth: 0.22 * s, tone: 'primary', fillTone: 'primarySoft', fillOpacity: 0.85});
      out.push({kind: 'circle', cx, cy, r: R * 0.2, fillTone: 'accent', fillOpacity: 0.85});
      break;
    }
    case 'heraldic-trellis': {
      out.push({kind: 'polyline', points: buildPolygonPts(cx, cy, R * 0.84, 4, 0), closed: true, strokeWidth: 0.28 * s, tone: 'primary', fillTone: 'primarySoft', fillOpacity: 0.7});
      out.push({kind: 'polyline', points: buildPolygonPts(cx, cy, R * 0.56, 4, 0), closed: true, strokeWidth: 0.22 * s, tone: 'accent', opacity: 0.9});
      out.push({kind: 'polyline', points: buildPolygonPts(cx, cy, R * 0.26, 4, 0), closed: true, strokeWidth: 0.2 * s, tone: 'primary', fillTone: 'primary', fillOpacity: 0.8});
      break;
    }
    case 'neoclassical-dentil': {
      out.push({kind: 'rect', x: cx - R * 0.76, y: cy - R * 0.76, w: R * 1.52, h: R * 1.52, strokeTone: 'accent', strokeWidth: 0.2 * s, opacity: 0.85});
      out.push({kind: 'circle', cx, cy, r: R * 0.52, strokeTone: 'primary', strokeWidth: 0.24 * s, fillTone: 'primarySoft', fillOpacity: 0.7});
      out.push({kind: 'polyline', points: buildStarPts(cx, cy, R * 0.42, R * 0.18, 8), closed: true, strokeWidth: 0.18 * s, tone: 'accent', opacity: 0.9});
      break;
    }
    case 'bauhaus-precision-rail': {
      const rot = [0, Math.PI / 2, -Math.PI / 2, Math.PI][cornerIndex] ?? 0;
      out.push({kind: 'rect', x: cx - R * 0.72, y: cy - R * 0.72, w: R * 1.44, h: R * 1.44, strokeTone: 'primary', strokeWidth: 0.26 * s, opacity: 0.9});
      out.push({kind: 'circle', cx, cy, r: R * 0.46, strokeTone: 'accent', strokeWidth: 0.3 * s, opacity: 0.9});
      out.push({kind: 'line', x1: cx - Math.cos(rot) * R * 0.7, y1: cy - Math.sin(rot) * R * 0.7, x2: cx + Math.cos(rot) * R * 0.7, y2: cy + Math.sin(rot) * R * 0.7, strokeWidth: 0.24 * s, tone: 'primary', opacity: 0.85});
      out.push({kind: 'circle', cx, cy, r: R * 0.16, fillTone: 'primary', fillOpacity: 0.95});
      break;
    }
    case 'checkered-security-weave': {
      const cells = 4;
      const cell = (R * 1.6) / cells;
      const startX = cx - R * 0.8;
      const startY = cy - R * 0.8;
      for (let gx = 0; gx < cells; gx += 1) {
        for (let gy = 0; gy < cells; gy += 1) {
          if ((gx + gy) % 2 === 0) {
            out.push({
              kind: 'rect',
              x: startX + gx * cell,
              y: startY + gy * cell,
              w: cell,
              h: cell,
              fillTone: (gx + gy) % 4 === 0 ? 'primary' : 'accent',
              fillOpacity: 0.28,
              strokeTone: 'primary',
              strokeWidth: 0.12 * s,
              opacity: 0.7,
            });
          }
        }
      }
      out.push({kind: 'circle', cx, cy, r: R * 0.36, fillTone: 'white', strokeTone: 'primary', strokeWidth: 0.26 * s, fillOpacity: 1});
      out.push({kind: 'circle', cx, cy, r: R * 0.16, fillTone: 'accent', fillOpacity: 0.9});
      break;
    }
    case 'diplomatic-ribbon-sash': {
      out.push({kind: 'rect', x: cx - R * 0.76, y: cy - R * 0.76, w: R * 1.52, h: R * 1.52, strokeTone: 'accent', strokeWidth: 0.24 * s, opacity: 0.9});
      out.push({kind: 'line', x1: cx - R * 0.76, y1: cy - R * 0.76, x2: cx + R * 0.76, y2: cy + R * 0.76, strokeWidth: 0.22 * s, tone: 'primary', opacity: 0.8});
      out.push({kind: 'line', x1: cx + R * 0.76, y1: cy - R * 0.76, x2: cx - R * 0.76, y2: cy + R * 0.76, strokeWidth: 0.22 * s, tone: 'primary', opacity: 0.8});
      out.push({kind: 'polyline', points: buildPolygonPts(cx, cy, R * 0.42, 4, 0), closed: true, strokeWidth: 0.24 * s, tone: 'primary', fillTone: 'white', fillOpacity: 1});
      out.push({kind: 'circle', cx, cy, r: R * 0.16, fillTone: 'accent', fillOpacity: 0.9});
      break;
    }
    case 'nordic-hex-chain': {
      out.push({kind: 'polyline', points: buildPolygonPts(cx, cy, R * 0.82, 6, Math.PI / 6), closed: true, strokeWidth: 0.26 * s, tone: 'primary', fillTone: 'primarySoft', fillOpacity: 0.75});
      out.push({kind: 'polyline', points: buildPolygonPts(cx, cy, R * 0.54, 6, 0), closed: true, strokeWidth: 0.22 * s, tone: 'accent', opacity: 0.9});
      out.push({kind: 'circle', cx, cy, r: R * 0.18, fillTone: 'primary', fillOpacity: 0.9});
      break;
    }
    case 'cathedral-rose-tracery': {
      out.push({kind: 'circle', cx, cy, r: R * 0.84, strokeTone: 'accent', strokeWidth: 0.2 * s, opacity: 0.85});
      out.push({kind: 'polyline', points: buildRosettePts(cx, cy, R * 0.58, R * 0.22, 12, 0, 72), closed: true, strokeWidth: 0.2 * s, tone: 'primary', opacity: 0.9});
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        out.push({kind: 'circle', cx: cx + Math.cos(a) * R * 0.46, cy: cy + Math.sin(a) * R * 0.46, r: R * 0.16, strokeTone: 'accent', strokeWidth: 0.16 * s, opacity: 0.85});
      }
      out.push({kind: 'circle', cx, cy, r: R * 0.18, fillTone: 'primary', fillOpacity: 0.85});
      break;
    }
    case 'imperial-laurel':
    case 'olive-branch-peace': {
      out.push({kind: 'circle', cx, cy, r: R * 0.82, strokeTone: 'accent', strokeWidth: 0.2 * s, dash: [1.1 * s, 0.7 * s], opacity: 0.85});
      // Mini botanical wreath around corner circle
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        const lx = cx + Math.cos(a) * R * 0.56;
        const ly = cy + Math.sin(a) * R * 0.56;
        const tipX = cx + Math.cos(a + 0.22) * R * 0.76;
        const tipY = cy + Math.sin(a + 0.22) * R * 0.76;
        out.push({kind: 'line', x1: lx, y1: ly, x2: tipX, y2: tipY, strokeWidth: 0.22 * s, tone: i % 2 === 0 ? 'primary' : 'accent', opacity: 0.9});
      }
      out.push({kind: 'circle', cx, cy, r: R * 0.26, strokeTone: 'primary', strokeWidth: 0.22 * s, fillTone: 'accentSoft', fillOpacity: 0.85});
      break;
    }
    case 'charter-royal-finial': {
      out.push({kind: 'polyline', points: buildStarPts(cx, cy, R * 0.86, R * 0.44, 8, Math.PI / 8), closed: true, strokeWidth: 0.24 * s, tone: 'primary', fillTone: 'primarySoft', fillOpacity: 0.8});
      out.push({kind: 'polyline', points: buildStarPts(cx, cy, R * 0.62, R * 0.3, 4, 0), closed: true, strokeWidth: 0.22 * s, tone: 'accent', fillTone: 'accent', fillOpacity: 0.65});
      out.push({kind: 'circle', cx, cy, r: R * 0.16, fillTone: 'white', strokeTone: 'primary', strokeWidth: 0.2 * s, fillOpacity: 1});
      break;
    }
    default: {
      // Multi-phase rose-engine banknote corner rosette (Sovereign, Swiss, Spirograph, Treasury, etc.)
      const petals =
        borderId === 'spirograph-hypotrochoid'
          ? 16
          : borderId === 'sovereign-scallop-pearl'
            ? 12
            : borderId === 'celtic-interlace'
              ? 8
              : 14;
      out.push({kind: 'circle', cx, cy, r: R * 0.86, strokeTone: 'accent', strokeWidth: 0.16 * s, opacity: 0.75});
      out.push({
        kind: 'polyline',
        points: buildRosettePts(cx, cy, R * 0.64, R * 0.19, petals, 0, 72),
        closed: true,
        strokeWidth: 0.18 * s,
        tone: 'primary',
        opacity: 0.92,
      });
      out.push({
        kind: 'polyline',
        points: buildRosettePts(cx, cy, R * 0.64, R * 0.19, petals, Math.PI / petals, 72),
        closed: true,
        strokeWidth: 0.16 * s,
        tone: 'accent',
        opacity: 0.85,
      });
      out.push({
        kind: 'polyline',
        points: buildRosettePts(cx, cy, R * 0.34, R * 0.09, Math.max(6, Math.floor(petals / 2)), 0, 48),
        closed: true,
        strokeWidth: 0.18 * s,
        tone: 'primary',
        fillTone: 'primarySoft',
        fillOpacity: 0.85,
      });
      out.push({kind: 'circle', cx, cy, r: R * 0.14, fillTone: 'primary', fillOpacity: 0.9});
      break;
    }
  }
}

function emitRailMotif(
  out: CertVectorPrimitive[],
  borderId: CertificateBorderId,
  side: RailSide,
  grid: CertificateMetricGrid,
) {
  const s = grid.scale;
  const totalLen = side === 'top' || side === 'bottom' ? grid.pageW : grid.pageH;
  const startU = grid.cornerClearMm;
  const endU = totalLen - grid.cornerClearMm;
  const span = Math.max(10, endU - startU);
  const halfB = grid.bandWidthMm / 2 - 0.55 * s; // leaves 0.55mm clean gutter inside band rails

  const spec = CERTIFICATE_BORDER_MAP.get(borderId) ?? CERTIFICATE_BORDERS[0]!;
  const rawPitch = spec.pitchMmA4 * s;
  const count = Math.max(4, Math.round(span / rawPitch));
  const pitch = span / count;

  switch (borderId) {
    case 'sovereign-guilloche': {
      // 4-strand phase-shifted cycloid weave
      const samples = Math.max(96, count * 8);
      for (let strand = 0; strand < 4; strand += 1) {
        const phase = (strand / 4) * Math.PI * 2;
        const pts: Array<[number, number]> = [];
        for (let i = 0; i <= samples; i += 1) {
          const t = i / samples;
          const u = startU + t * span;
          const v = Math.sin(t * count * Math.PI * 2 + phase) * halfB * 0.88;
          pts.push([u, v]);
        }
        out.push(
          buildRailPolyline(
            side,
            pts,
            grid,
            0.16 * s,
            strand % 2 === 0 ? 'primary' : 'accent',
            0.78,
          ),
        );
      }
      break;
    }

    case 'hellenic-meander': {
      // Precision stepped Greek key meander
      const pts: Array<[number, number]> = [];
      const h = halfB * 0.85;
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch;
        const p = pitch;
        pts.push(
          [u0, h],
          [u0, -h],
          [u0 + p * 0.78, -h],
          [u0 + p * 0.78, h * 0.35],
          [u0 + p * 0.28, h * 0.35],
          [u0 + p * 0.28, -h * 0.32],
          [u0 + p * 0.54, -h * 0.32],
          [u0 + p * 0.54, h * 0.05],
          [u0 + p * 0.54, h],
          [u0 + p, h],
        );
      }
      out.push(buildRailPolyline(side, pts, grid, 0.24 * s, 'primary', 0.88));
      out.push(
        buildRailPolyline(
          side,
          [
            [startU, 0],
            [endU, 0],
          ],
          grid,
          0.1 * s,
          'accent',
          0.45,
        ),
      );
      break;
    }

    case 'imperial-laurel': {
      // Central stem + symmetrical bay leaves
      out.push(buildRailPolyline(side, [[startU, 0], [endU, 0]], grid, 0.2 * s, 'primary', 0.85));
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch;
        const uMid = u0 + pitch * 0.45;
        const uTip = u0 + pitch * 0.86;
        const leafUpper: Array<[number, number]> = [
          [u0 + pitch * 0.12, 0],
          [uMid, -halfB * 0.88],
          [uTip, -halfB * 0.35],
          [uMid, -halfB * 0.18],
        ];
        const leafLower: Array<[number, number]> = [
          [u0 + pitch * 0.12, 0],
          [uMid, halfB * 0.88],
          [uTip, halfB * 0.35],
          [uMid, halfB * 0.18],
        ];
        out.push(
          buildRailPolyline(side, leafUpper, grid, 0.16 * s, 'primary', 0.85, true, 'primarySoft', 0.8),
        );
        out.push(
          buildRailPolyline(side, leafLower, grid, 0.16 * s, 'accent', 0.85, true, 'accentSoft', 0.8),
        );
      }
      break;
    }

    case 'art-deco-sunburst': {
      // Nested chevron fans along the band
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch;
        const uMid = u0 + pitch * 0.5;
        const u1 = u0 + pitch;
        out.push(
          buildRailPolyline(
            side,
            [
              [u0, halfB],
              [uMid, -halfB],
              [u1, halfB],
            ],
            grid,
            0.22 * s,
            'primary',
            0.88,
          ),
        );
        out.push(
          buildRailPolyline(
            side,
            [
              [u0 + pitch * 0.18, halfB],
              [uMid, -halfB * 0.42],
              [u1 - pitch * 0.18, halfB],
            ],
            grid,
            0.16 * s,
            'accent',
            0.85,
          ),
        );
        out.push(
          buildRailPolyline(
            side,
            [
              [uMid, -halfB],
              [uMid, halfB],
            ],
            grid,
            0.13 * s,
            'accent',
            0.65,
          ),
        );
      }
      break;
    }

    case 'swiss-banknote-moire': {
      // Dual-frequency fine-line banknote interference waves (5 strands)
      const samples = Math.max(120, count * 10);
      for (let k = 0; k < 5; k += 1) {
        const pts: Array<[number, number]> = [];
        for (let i = 0; i <= samples; i += 1) {
          const t = i / samples;
          const u = startU + t * span;
          const carrier = Math.sin(t * count * Math.PI * 2 + k * 0.55);
          const mod = Math.cos(t * count * Math.PI * 0.5 + k * 0.9);
          const v = (carrier * 0.65 + mod * 0.35) * halfB * 0.92;
          pts.push([u, v]);
        }
        out.push(
          buildRailPolyline(side, pts, grid, 0.12 * s, k % 2 === 0 ? 'primary' : 'accent', 0.72),
        );
      }
      break;
    }

    case 'celtic-interlace': {
      // Interwoven figure-8 plait with alternating inner ribbons
      const samples = Math.max(100, count * 10);
      for (const offset of [-0.45 * s, 0.45 * s]) {
        const ptsA: Array<[number, number]> = [];
        const ptsB: Array<[number, number]> = [];
        for (let i = 0; i <= samples; i += 1) {
          const t = i / samples;
          const u = startU + t * span;
          const vA = Math.sin(t * count * Math.PI * 2) * (halfB * 0.75) + offset;
          const vB = Math.sin(t * count * Math.PI * 2 + Math.PI) * (halfB * 0.75) + offset;
          ptsA.push([u, vA]);
          ptsB.push([u, vB]);
        }
        out.push(buildRailPolyline(side, ptsA, grid, 0.16 * s, 'primary', 0.85));
        out.push(buildRailPolyline(side, ptsB, grid, 0.16 * s, 'accent', 0.82));
      }
      break;
    }

    case 'neoclassical-dentil': {
      // Measured architectural dentil blocks + inner bead pearls
      const blockW = pitch * 0.54;
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch + pitch * 0.23;
        out.push(
          buildRailPolyline(
            side,
            [
              [u0, -halfB * 0.85],
              [u0 + blockW, -halfB * 0.85],
              [u0 + blockW, halfB * 0.15],
              [u0, halfB * 0.15],
            ],
            grid,
            0.18 * s,
            'primary',
            0.88,
            true,
            'primarySoft',
            0.9,
          ),
        );
        const [bx, by] = mapRailPoint(side, u0 + blockW / 2, halfB * 0.62, grid);
        out.push({kind: 'circle', cx: bx, cy: by, r: 0.55 * s, fillTone: 'accent', fillOpacity: 0.85});
      }
      break;
    }

    case 'victorian-filigree': {
      // Mirrored S-curve filigree scrolls with center floral dots
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch;
        const pts1: Array<[number, number]> = [];
        const pts2: Array<[number, number]> = [];
        const steps = 12;
        for (let k = 0; k <= steps; k += 1) {
          const t = k / steps;
          const u = u0 + t * pitch;
          const wave = Math.sin(t * Math.PI * 2) * halfB * 0.82;
          const env = Math.sin(t * Math.PI);
          pts1.push([u, wave * (0.4 + 0.6 * env)]);
          pts2.push([u, -wave * (0.4 + 0.6 * env)]);
        }
        out.push(buildRailPolyline(side, pts1, grid, 0.16 * s, 'primary', 0.84));
        out.push(buildRailPolyline(side, pts2, grid, 0.14 * s, 'accent', 0.78));
        const [dx, dy] = mapRailPoint(side, u0 + pitch * 0.5, 0, grid);
        out.push({kind: 'circle', cx: dx, cy: dy, r: 0.45 * s, fillTone: 'accent', fillOpacity: 0.8});
      }
      break;
    }

    case 'byzantine-octagram': {
      // Linked 8-point star tiles along the rail
      const rOuter = Math.min(halfB * 0.9, pitch * 0.44);
      const rInner = rOuter * 0.46;
      for (let i = 0; i < count; i += 1) {
        const uMid = startU + (i + 0.5) * pitch;
        const [cx, cy] = mapRailPoint(side, uMid, 0, grid);
        out.push({
          kind: 'polyline',
          points: buildStarPts(cx, cy, rOuter, rInner, 8),
          closed: true,
          strokeWidth: 0.16 * s,
          tone: i % 2 === 0 ? 'primary' : 'accent',
          fillTone: i % 2 === 0 ? 'primarySoft' : 'accentSoft',
          fillOpacity: 0.7,
          opacity: 0.88,
        });
      }
      break;
    }

    case 'heraldic-trellis': {
      // Crisscross diamond lattice studded with inner diamonds
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch;
        const uMid = u0 + pitch * 0.5;
        const u1 = u0 + pitch;
        out.push(
          buildRailPolyline(
            side,
            [
              [u0, 0],
              [uMid, -halfB * 0.9],
              [u1, 0],
              [uMid, halfB * 0.9],
            ],
            grid,
            0.18 * s,
            'primary',
            0.85,
            true,
          ),
        );
        out.push(
          buildRailPolyline(
            side,
            [
              [u0 + pitch * 0.25, 0],
              [uMid, -halfB * 0.42],
              [u1 - pitch * 0.25, 0],
              [uMid, halfB * 0.42],
            ],
            grid,
            0.14 * s,
            'accent',
            0.85,
            true,
            'accentSoft',
            0.85,
          ),
        );
      }
      break;
    }

    case 'treasury-double-braid': {
      // Tight double-helix rope twist
      const samples = Math.max(120, count * 10);
      for (let k = 0; k < 3; k += 1) {
        const pts: Array<[number, number]> = [];
        for (let i = 0; i <= samples; i += 1) {
          const t = i / samples;
          const u = startU + t * span;
          const v = Math.sin(t * count * Math.PI * 2 + k * ((Math.PI * 2) / 3)) * halfB * 0.72;
          pts.push([u, v]);
        }
        out.push(
          buildRailPolyline(side, pts, grid, 0.2 * s, k === 1 ? 'accent' : 'primary', 0.82),
        );
      }
      break;
    }

    case 'renaissance-arcade': {
      // Continuous semi-circular colonnade arches
      out.push(buildRailPolyline(side, [[startU, halfB * 0.85], [endU, halfB * 0.85]], grid, 0.22 * s, 'primary', 0.88));
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch;
        const uMid = u0 + pitch * 0.5;
        const archPts: Array<[number, number]> = [];
        for (let k = 0; k <= 10; k += 1) {
          const a = Math.PI + (k / 10) * Math.PI;
          const u = uMid + Math.cos(a) * (pitch * 0.46);
          const v = halfB * 0.2 + Math.sin(a) * (halfB * 1.0);
          archPts.push([u, v]);
        }
        out.push(buildRailPolyline(side, archPts, grid, 0.18 * s, 'primary', 0.86));
        out.push(
          buildRailPolyline(
            side,
            [
              [u0 + pitch * 0.04, halfB * 0.2],
              [u0 + pitch * 0.04, halfB * 0.85],
            ],
            grid,
            0.2 * s,
            'accent',
            0.85,
          ),
        );
      }
      break;
    }

    case 'cathedral-rose-tracery': {
      // Gothic pointed arches with circular trefoil oculus
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch;
        const uMid = u0 + pitch * 0.5;
        const u1 = u0 + pitch;
        out.push(
          buildRailPolyline(
            side,
            [
              [u0, halfB * 0.85],
              [u0 + pitch * 0.14, -halfB * 0.25],
              [uMid, -halfB * 0.92],
              [u1 - pitch * 0.14, -halfB * 0.25],
              [u1, halfB * 0.85],
            ],
            grid,
            0.18 * s,
            'primary',
            0.86,
          ),
        );
        const [ox, oy] = mapRailPoint(side, uMid, halfB * 0.12, grid);
        out.push({kind: 'circle', cx: ox, cy: oy, r: halfB * 0.42, strokeTone: 'accent', strokeWidth: 0.15 * s, opacity: 0.85});
      }
      break;
    }

    case 'seigaiha-wave-crest': {
      // Triple-concentric overlapping wave arcs
      for (let i = 0; i < count; i += 1) {
        const uMid = startU + (i + 0.5) * pitch;
        for (const frac of [0.92, 0.62, 0.34]) {
          const pts: Array<[number, number]> = [];
          for (let k = 0; k <= 10; k += 1) {
            const a = Math.PI + (k / 10) * Math.PI;
            pts.push([
              uMid + Math.cos(a) * (pitch * 0.5 * frac),
              halfB * 0.82 + Math.sin(a) * (halfB * 1.65 * frac),
            ]);
          }
          out.push(
            buildRailPolyline(side, pts, grid, 0.15 * s, frac === 0.62 ? 'accent' : 'primary', 0.82),
          );
        }
      }
      break;
    }

    case 'roman-egg-and-dart': {
      // Alternating ovoids & spearhead darts
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch;
        const uMid = u0 + pitch * 0.42;
        const uDart = u0 + pitch * 0.88;
        const ovalPts: Array<[number, number]> = [];
        for (let k = 0; k <= 14; k += 1) {
          const a = (k / 14) * Math.PI * 2;
          ovalPts.push([
            uMid + Math.cos(a) * (pitch * 0.28),
            Math.sin(a) * (halfB * 0.82),
          ]);
        }
        out.push(buildRailPolyline(side, ovalPts, grid, 0.17 * s, 'primary', 0.86, true, 'primarySoft', 0.75));
        out.push(
          buildRailPolyline(
            side,
            [
              [uDart, -halfB * 0.82],
              [uDart, halfB * 0.82],
            ],
            grid,
            0.16 * s,
            'accent',
            0.88,
          ),
        );
        out.push(
          buildRailPolyline(
            side,
            [
              [uDart - pitch * 0.1, halfB * 0.3],
              [uDart, halfB * 0.85],
              [uDart + pitch * 0.1, halfB * 0.3],
            ],
            grid,
            0.15 * s,
            'accent',
            0.88,
          ),
        );
      }
      break;
    }

    case 'diplomatic-ribbon-sash': {
      // Diagonal parallel protocol sash stripes
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch;
        out.push(
          buildRailPolyline(
            side,
            [
              [u0, halfB * 0.9],
              [u0 + pitch * 0.65, -halfB * 0.9],
            ],
            grid,
            0.24 * s,
            i % 2 === 0 ? 'primary' : 'accent',
            0.82,
          ),
        );
        out.push(
          buildRailPolyline(
            side,
            [
              [u0 + pitch * 0.32, halfB * 0.9],
              [u0 + pitch * 0.97, -halfB * 0.9],
            ],
            grid,
            0.12 * s,
            'primary',
            0.55,
          ),
        );
      }
      break;
    }

    case 'nordic-hex-chain': {
      // Interlocking hexagonal chain with center pins
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch;
        const u1 = u0 + pitch;
        out.push(
          buildRailPolyline(
            side,
            [
              [u0, 0],
              [u0 + pitch * 0.25, -halfB * 0.82],
              [u0 + pitch * 0.75, -halfB * 0.82],
              [u1, 0],
              [u0 + pitch * 0.75, halfB * 0.82],
              [u0 + pitch * 0.25, halfB * 0.82],
            ],
            grid,
            0.18 * s,
            'primary',
            0.86,
            true,
          ),
        );
        const [px, py] = mapRailPoint(side, u0 + pitch * 0.5, 0, grid);
        out.push({kind: 'circle', cx: px, cy: py, r: 0.52 * s, fillTone: 'accent', fillOpacity: 0.85});
      }
      break;
    }

    case 'baroque-acanthus-scroll': {
      // Symmetrical ogee cartouche brackets with acanthus buds
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch;
        const uMid = u0 + pitch * 0.5;
        const u1 = u0 + pitch;
        out.push(
          buildRailPolyline(
            side,
            [
              [u0, 0],
              [u0 + pitch * 0.2, -halfB * 0.85],
              [uMid, -halfB * 0.35],
              [u1 - pitch * 0.2, -halfB * 0.85],
              [u1, 0],
              [u1 - pitch * 0.2, halfB * 0.85],
              [uMid, halfB * 0.35],
              [u0 + pitch * 0.2, halfB * 0.85],
            ],
            grid,
            0.17 * s,
            'primary',
            0.85,
            true,
            'primarySoft',
            0.65,
          ),
        );
        const [bx, by] = mapRailPoint(side, uMid, 0, grid);
        out.push({kind: 'circle', cx: bx, cy: by, r: 0.55 * s, strokeTone: 'accent', strokeWidth: 0.16 * s, fillTone: 'accent', fillOpacity: 0.75});
      }
      break;
    }

    case 'bauhaus-precision-rail': {
      // Stepped triple architectural bars with rhythmic perpendicular ticks
      out.push(buildRailPolyline(side, [[startU, -halfB * 0.65], [endU, -halfB * 0.65]], grid, 0.36 * s, 'primary', 0.92));
      out.push(buildRailPolyline(side, [[startU, 0], [endU, 0]], grid, 0.16 * s, 'accent', 0.85));
      out.push(buildRailPolyline(side, [[startU, halfB * 0.65], [endU, halfB * 0.65]], grid, 0.24 * s, 'primary', 0.85));
      for (let i = 0; i <= count; i += 1) {
        const u = startU + i * pitch;
        out.push(
          buildRailPolyline(
            side,
            [
              [u, -halfB * 0.65],
              [u, halfB * 0.65],
            ],
            grid,
            (i % 2 === 0 ? 0.22 : 0.12) * s,
            i % 2 === 0 ? 'primary' : 'accent',
            0.78,
          ),
        );
      }
      break;
    }

    case 'spirograph-hypotrochoid': {
      // Parametric cycloidal loop chain
      const pts: Array<[number, number]> = [];
      const steps = Math.max(160, count * 14);
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const theta = t * count * Math.PI * 2;
        const u = startU + t * span + Math.cos(theta) * (pitch * 0.24);
        const v = Math.sin(theta) * (halfB * 0.86);
        pts.push([Math.max(startU, Math.min(endU, u)), v]);
      }
      out.push(buildRailPolyline(side, pts, grid, 0.15 * s, 'primary', 0.85));
      const pts2: Array<[number, number]> = [];
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const theta = t * count * Math.PI * 2 + Math.PI;
        const u = startU + t * span + Math.cos(theta) * (pitch * 0.24);
        const v = Math.sin(theta) * (halfB * 0.62);
        pts2.push([Math.max(startU, Math.min(endU, u)), v]);
      }
      out.push(buildRailPolyline(side, pts2, grid, 0.13 * s, 'accent', 0.8));
      break;
    }

    case 'sovereign-scallop-pearl': {
      // Repeating scalloped arches + equidistant 0.9 mm pearl dots
      for (let i = 0; i < count; i += 1) {
        const uMid = startU + (i + 0.5) * pitch;
        const arcPts: Array<[number, number]> = [];
        for (let k = 0; k <= 10; k += 1) {
          const a = Math.PI + (k / 10) * Math.PI;
          arcPts.push([
            uMid + Math.cos(a) * (pitch * 0.48),
            halfB * 0.5 + Math.sin(a) * (halfB * 1.25),
          ]);
        }
        out.push(buildRailPolyline(side, arcPts, grid, 0.18 * s, 'primary', 0.86));
        const [px, py] = mapRailPoint(side, uMid, halfB * 0.35, grid);
        out.push({kind: 'circle', cx: px, cy: py, r: 0.45 * s, fillTone: 'accent', fillOpacity: 0.9});
      }
      break;
    }

    case 'checkered-security-weave': {
      // Alternating basket-weave blocks
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + i * pitch;
        const topRow = i % 2 === 0;
        const vTop = topRow ? -halfB * 0.88 : 0;
        const vBot = topRow ? 0 : halfB * 0.88;
        out.push(
          buildRailPolyline(
            side,
            [
              [u0, vTop],
              [u0 + pitch, vTop],
              [u0 + pitch, vBot],
              [u0, vBot],
            ],
            grid,
            0.14 * s,
            'primary',
            0.78,
            true,
            topRow ? 'primarySoft' : 'accentSoft',
            0.95,
          ),
        );
      }
      break;
    }

    case 'olive-branch-peace': {
      // Fine undulating stem with alternating slender olive leaves
      const samples = Math.max(80, count * 6);
      const stem: Array<[number, number]> = [];
      for (let i = 0; i <= samples; i += 1) {
        const t = i / samples;
        stem.push([startU + t * span, Math.sin(t * count * Math.PI) * halfB * 0.25]);
      }
      out.push(buildRailPolyline(side, stem, grid, 0.15 * s, 'primary', 0.8));
      for (let i = 0; i < count; i += 1) {
        const u0 = startU + (i + 0.2) * pitch;
        const sign = i % 2 === 0 ? -1 : 1;
        out.push(
          buildRailPolyline(
            side,
            [
              [u0, 0],
              [u0 + pitch * 0.32, sign * halfB * 0.86],
              [u0 + pitch * 0.65, sign * halfB * 0.35],
            ],
            grid,
            0.15 * s,
            i % 2 === 0 ? 'primary' : 'accent',
            0.86,
            true,
            i % 2 === 0 ? 'primarySoft' : 'accentSoft',
            0.8,
          ),
        );
      }
      break;
    }

    case 'charter-royal-finial': {
      // Stately double treasury rail with repeating crown-diamond finials
      out.push(buildRailPolyline(side, [[startU, -halfB * 0.72], [endU, -halfB * 0.72]], grid, 0.24 * s, 'primary', 0.88));
      out.push(buildRailPolyline(side, [[startU, halfB * 0.72], [endU, halfB * 0.72]], grid, 0.24 * s, 'primary', 0.88));
      for (let i = 0; i < count; i += 1) {
        const uMid = startU + (i + 0.5) * pitch;
        out.push(
          buildRailPolyline(
            side,
            [
              [uMid - pitch * 0.3, 0],
              [uMid, -halfB * 0.55],
              [uMid + pitch * 0.3, 0],
              [uMid, halfB * 0.55],
            ],
            grid,
            0.15 * s,
            'accent',
            0.88,
            true,
            'accentSoft',
            0.85,
          ),
        );
      }
      break;
    }
  }
}

/**
 * Generates the complete, precision-measured vector primitive set (in millimeters)
 * for any of the 24 bespoke certificate borders.
 */
export function buildCertificateBorderGeometry(
  borderId: CertificateBorderId,
  pageW: number,
  pageH: number,
  isA5: boolean,
): {
  grid: CertificateMetricGrid;
  primitives: CertVectorPrimitive[];
  spec: CertificateBorderSpec;
} {
  const grid = computeCertificateMetricGrid(pageW, pageH, isA5);
  const spec = CERTIFICATE_BORDER_MAP.get(borderId) ?? CERTIFICATE_BORDERS[0]!;
  const s = grid.scale;
  const out: CertVectorPrimitive[] = [];

  // 1. Subtle perimeter security tint channel inside the 8 mm ornamental band
  const bandT = grid.bandWidthMm;
  out.push({
    kind: 'rect',
    x: grid.bandOuterMm,
    y: grid.bandOuterMm,
    w: pageW - grid.bandOuterMm * 2,
    h: bandT,
    fillTone: 'primarySoft',
    fillOpacity: 0.45,
  });
  out.push({
    kind: 'rect',
    x: grid.bandOuterMm,
    y: pageH - grid.bandInnerMm,
    w: pageW - grid.bandOuterMm * 2,
    h: bandT,
    fillTone: 'primarySoft',
    fillOpacity: 0.45,
  });
  out.push({
    kind: 'rect',
    x: grid.bandOuterMm,
    y: grid.bandInnerMm,
    w: bandT,
    h: pageH - grid.bandInnerMm * 2,
    fillTone: 'primarySoft',
    fillOpacity: 0.45,
  });
  out.push({
    kind: 'rect',
    x: pageW - grid.bandInnerMm,
    y: grid.bandInnerMm,
    w: bandT,
    h: pageH - grid.bandInnerMm * 2,
    fillTone: 'primarySoft',
    fillOpacity: 0.45,
  });

  // 2. Outer architectural rule (R1) + outer hairline (R2)
  out.push({
    kind: 'rect',
    x: grid.outerRuleMm,
    y: grid.outerRuleMm,
    w: pageW - grid.outerRuleMm * 2,
    h: pageH - grid.outerRuleMm * 2,
    strokeTone: 'primary',
    strokeWidth: 0.45 * s,
    opacity: 0.92,
  });
  out.push({
    kind: 'rect',
    x: grid.outerHairlineMm,
    y: grid.outerHairlineMm,
    w: pageW - grid.outerHairlineMm * 2,
    h: pageH - grid.outerHairlineMm * 2,
    strokeTone: 'accent',
    strokeWidth: 0.16 * s,
    opacity: 0.78,
  });

  // 3. Band containment hairlines (outer & inner edges of the 8mm ornamental track)
  out.push({
    kind: 'rect',
    x: grid.bandOuterMm,
    y: grid.bandOuterMm,
    w: pageW - grid.bandOuterMm * 2,
    h: pageH - grid.bandOuterMm * 2,
    strokeTone: 'primary',
    strokeWidth: 0.14 * s,
    opacity: 0.55,
  });
  out.push({
    kind: 'rect',
    x: grid.bandInnerMm,
    y: grid.bandInnerMm,
    w: pageW - grid.bandInnerMm * 2,
    h: pageH - grid.bandInnerMm * 2,
    strokeTone: 'primary',
    strokeWidth: 0.18 * s,
    opacity: 0.72,
  });

  // 4. Inner structural closure rule (R3) protecting the clinical content safety zone
  out.push({
    kind: 'rect',
    x: grid.innerRuleMm,
    y: grid.innerRuleMm,
    w: pageW - grid.innerRuleMm * 2,
    h: pageH - grid.innerRuleMm * 2,
    strokeTone: 'accent',
    strokeWidth: 0.28 * s,
    opacity: 0.85,
  });

  // If this is a high-resolution Intaglio Engraved Plate, return clean metric grid without procedural rail primitives
  if (spec.kind === 'intaglio-plate') {
    return {grid, primitives: [], spec};
  }

  // 5. Unique bespoke ornamental motif along all 4 sides
  const sides: RailSide[] = ['top', 'bottom', 'left', 'right'];
  for (const side of sides) {
    emitRailMotif(out, borderId, side, grid);
  }

  // 6. 4 precision-centered corner medallions / rosettes (Ø 16 mm on A4, Ø 12 mm on A5)
  const c = grid.bandCenterMm;
  const corners: Array<[number, number]> = [
    [c, c],
    [pageW - c, c],
    [c, pageH - c],
    [pageW - c, pageH - c],
  ];
  corners.forEach(([cx, cy], idx) => {
    emitCornerOrnament(out, borderId, cx, cy, grid, idx);
  });

  return {grid, primitives: out, spec};
}
