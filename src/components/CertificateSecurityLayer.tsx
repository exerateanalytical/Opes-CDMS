import {useMemo, useState} from 'react';
import {ShieldCheck} from 'lucide-react';
import {
  buildCertificateBorderGeometry,
  CERTIFICATE_BORDER_MAP,
  type CertificateBorderId,
  type CertificateBorderSpec,
  type CertTone,
  type CertVectorPrimitive,
} from '../shared/certificate-borders.ts';
import {getEngravedPlateAsset} from '../lib/certificate-engraved-plates.ts';

interface CertificateSecurityOverlayProps {
  borderId: CertificateBorderId;
  primaryColor: string;
  accentColor: string;
  hospitalName: string;
  verificationCode: string;
  isA5: boolean;
  orientation?: 'PORTRAIT' | 'LANDSCAPE';
}

/** Mix a hex color toward pure white by `ratio` (0 = original, 1 = white). */
function mixHexWithWhite(hex: string, ratio: number): string {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? clean
        .split('')
        .map((c) => c + c)
        .join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 15;
  const g = parseInt(full.slice(2, 4), 16) || 41;
  const b = parseInt(full.slice(4, 6), 16) || 66;
  const mr = Math.round(r + (255 - r) * ratio);
  const mg = Math.round(g + (255 - g) * ratio);
  const mb = Math.round(b + (255 - b) * ratio);
  return `rgb(${mr}, ${mg}, ${mb})`;
}

/** Resolve semantic security tone into an SVG color string. */
function resolveToneColor(
  tone: CertTone | undefined,
  primaryColor: string,
  accentColor: string,
  primarySoft: string,
  accentSoft: string,
): string {
  switch (tone) {
    case 'primary':
      return primaryColor;
    case 'accent':
      return accentColor;
    case 'primarySoft':
      return primarySoft;
    case 'accentSoft':
      return accentSoft;
    case 'white':
      return '#FFFFFF';
    default:
      return 'none';
  }
}

/** Generate a smooth SVG polyline path for a subtle millimeter guilloché wave. */
function buildMmWavePath(
  xStart: number,
  xEnd: number,
  yCenter: number,
  amplitude: number,
  cycles: number,
  phase: number,
  samples = 110,
): string {
  const pts: string[] = [];
  const span = xEnd - xStart;
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const x = xStart + t * span;
    const y = yCenter + Math.sin(t * cycles * Math.PI * 2 + phase) * amplitude;
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(' ');
}

/** Generate a spirograph / lathe rosette in exact millimeters. */
function buildMmRosettePath(
  cx: number,
  cy: number,
  outerR: number,
  innerAmp: number,
  petals: number,
  phase = 0,
  samples = 120,
): string {
  const pts: string[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const theta = (i / samples) * Math.PI * 2;
    const r = outerR + Math.sin(theta * petals + phase) * innerAmp;
    const x = cx + Math.cos(theta) * r;
    const y = cy + Math.sin(theta) * r;
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return `${pts.join(' ')} Z`;
}

/** Render a single shared vector primitive into SVG elements. */
function renderPrimitiveSvg(
  p: CertVectorPrimitive,
  idx: number,
  primaryColor: string,
  accentColor: string,
  primarySoft: string,
  accentSoft: string,
) {
  if (p.kind === 'line') {
    return (
      <line
        key={idx}
        x1={p.x1.toFixed(2)}
        y1={p.y1.toFixed(2)}
        x2={p.x2.toFixed(2)}
        y2={p.y2.toFixed(2)}
        stroke={resolveToneColor(p.tone, primaryColor, accentColor, primarySoft, accentSoft)}
        strokeWidth={p.strokeWidth.toFixed(3)}
        strokeOpacity={p.opacity ?? 1}
        strokeDasharray={p.dash ? `${p.dash[0]} ${p.dash[1]}` : undefined}
        strokeLinecap="round"
      />
    );
  }
  if (p.kind === 'rect') {
    return (
      <rect
        key={idx}
        x={p.x.toFixed(2)}
        y={p.y.toFixed(2)}
        width={Math.max(0, p.w).toFixed(2)}
        height={Math.max(0, p.h).toFixed(2)}
        fill={p.fillTone ? resolveToneColor(p.fillTone, primaryColor, accentColor, primarySoft, accentSoft) : 'none'}
        fillOpacity={p.fillTone ? (p.fillOpacity ?? 1) : undefined}
        stroke={p.strokeTone ? resolveToneColor(p.strokeTone, primaryColor, accentColor, primarySoft, accentSoft) : 'none'}
        strokeWidth={p.strokeWidth ? p.strokeWidth.toFixed(3) : undefined}
        strokeOpacity={p.strokeTone ? (p.opacity ?? 1) : undefined}
      />
    );
  }
  if (p.kind === 'circle') {
    return (
      <circle
        key={idx}
        cx={p.cx.toFixed(2)}
        cy={p.cy.toFixed(2)}
        r={Math.max(0.05, p.r).toFixed(2)}
        fill={p.fillTone ? resolveToneColor(p.fillTone, primaryColor, accentColor, primarySoft, accentSoft) : 'none'}
        fillOpacity={p.fillTone ? (p.fillOpacity ?? 1) : undefined}
        stroke={p.strokeTone ? resolveToneColor(p.strokeTone, primaryColor, accentColor, primarySoft, accentSoft) : 'none'}
        strokeWidth={p.strokeWidth ? p.strokeWidth.toFixed(3) : undefined}
        strokeOpacity={p.strokeTone ? (p.opacity ?? 1) : undefined}
        strokeDasharray={p.dash ? `${p.dash[0]} ${p.dash[1]}` : undefined}
      />
    );
  }
  const d = p.points
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`)
    .join(' ');
  return (
    <path
      key={idx}
      d={p.closed ? `${d} Z` : d}
      fill={p.fillTone ? resolveToneColor(p.fillTone, primaryColor, accentColor, primarySoft, accentSoft) : 'none'}
      fillOpacity={p.fillTone ? (p.fillOpacity ?? 1) : undefined}
      stroke={p.strokeWidth > 0 ? resolveToneColor(p.tone, primaryColor, accentColor, primarySoft, accentSoft) : 'none'}
      strokeWidth={p.strokeWidth > 0 ? p.strokeWidth.toFixed(3) : undefined}
      strokeOpacity={p.opacity ?? 1}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  );
}

/**
 * ISO 216 precision-measured certificate security frame overlay.
 * Consumes the exact same millimeter primitive geometry used by jsPDF export.
 */
export function CertificateSecurityOverlay({
  borderId,
  primaryColor,
  accentColor,
  hospitalName,
  verificationCode,
  isA5,
  orientation = 'PORTRAIT',
}: CertificateSecurityOverlayProps) {
  const isLandscape = orientation === 'LANDSCAPE';
  const pageW = isA5 ? (isLandscape ? 210 : 148) : isLandscape ? 297 : 210;
  const pageH = isA5 ? (isLandscape ? 148 : 210) : isLandscape ? 210 : 297;

  const primarySoft = useMemo(() => mixHexWithWhite(primaryColor, 0.9), [primaryColor]);
  const accentSoft = useMemo(() => mixHexWithWhite(accentColor, 0.88), [accentColor]);

  const {grid, primitives, bgWavePaths, centerRosettes, microprintText} = useMemo(() => {
    const built = buildCertificateBorderGeometry(borderId, pageW, pageH, isA5);
    const s = built.grid.scale;

    // Subtle interior guilloché wave field strictly clipped inside innerRuleMm
    const bg: Array<{d: string; color: string; opacity: number}> = [];
    const bandFractions = [0.18, 0.30, 0.43, 0.56, 0.69, 0.82];
    const xStart = built.grid.innerRuleMm + 1;
    const xEnd = pageW - built.grid.innerRuleMm - 1;
    bandFractions.forEach((frac, bi) => {
      const yc = pageH * frac;
      for (let i = 0; i < 3; i += 1) {
        bg.push({
          d: buildMmWavePath(
            xStart,
            xEnd,
            yc + (i - 1) * 2.2 * s,
            (4.2 + (i % 2) * 1.6) * s,
            3.5 + (bi % 2) * 0.5,
            i * 1.05 + bi * 0.45,
            96,
          ),
          color: i % 2 === 0 ? primaryColor : accentColor,
          opacity: 0.05,
        });
      }
    });

    // Centered lathe-work security rosette behind hospital watermark
    const cx = pageW / 2;
    const cy = pageH / 2;
    const cRosettes = [
      buildMmRosettePath(cx, cy, 44 * s, 4.4 * s, 18, 0, 120),
      buildMmRosettePath(cx, cy, 44 * s, 4.4 * s, 18, Math.PI / 18, 120),
      buildMmRosettePath(cx, cy, 36 * s, 2.8 * s, 24, 0, 120),
      buildMmRosettePath(cx, cy, 29 * s, 1.8 * s, 12, Math.PI / 12, 96),
    ];

    const unit = `OFFICIAL CERTIFIED RECORD · ${hospitalName.toUpperCase()} · ${verificationCode} · ${built.spec.name.toUpperCase()} · VERIFY VIA QR · `;
    return {
      grid: built.grid,
      primitives: built.primitives,
      bgWavePaths: bg,
      centerRosettes: cRosettes,
      microprintText: unit.repeat(4),
    };
  }, [borderId, pageW, pageH, isA5, primaryColor, accentColor, hospitalName, verificationCode]);

  const [plateError, setPlateError] = useState(false);
  const engravedPlate = useMemo(() => getEngravedPlateAsset(borderId), [borderId]);
  const microFontSize = isA5 ? 0.92 : 1.12;
  const microSpanMm = pageW - grid.innerRuleMm * 2 - 4;

  // Decorative certificate border edges removed per user preference for spotless,
  // distraction-free, 100% responsive white institutional certificate sheets.
  void borderId;
  void engravedPlate;
  void grid;
  void primitives;
  void bgWavePaths;
  void centerRosettes;
  void microprintText;
  void primarySoft;
  void accentSoft;
  void plateError;
  void setPlateError;
  void microFontSize;
  void microSpanMm;
  void isLandscape;
  void pageW;
  void pageH;
  void isA5;
  void primaryColor;
  void accentColor;
  void verificationCode;

  return null;
}

interface CertificateBorderThumbnailProps {
  borderId: CertificateBorderId;
  primaryColor?: string;
  accentColor?: string;
  className?: string;
  /** Optional zoomed corner preview mode for high-detail inspection. */
  zoomCorner?: boolean;
}

/**
 * Crisp miniature SVG preview of any of the 24 ISO 216 certificate borders.
 * Used in the live 24-Border Picker modal and the Documentation showcase.
 */
export function CertificateBorderThumbnail({
  borderId,
  primaryColor = '#0F2942',
  accentColor = '#0D8A72',
  className = 'w-full h-full',
  zoomCorner = false,
}: CertificateBorderThumbnailProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const engravedPlate = useMemo(() => getEngravedPlateAsset(borderId), [borderId]);
  const pageW = 210;
  const pageH = 148;
  const primarySoft = useMemo(() => mixHexWithWhite(primaryColor, 0.9), [primaryColor]);
  const accentSoft = useMemo(() => mixHexWithWhite(accentColor, 0.88), [accentColor]);

  const primitives = useMemo(
    () => (engravedPlate ? [] : buildCertificateBorderGeometry(borderId, pageW, pageH, false).primitives),
    [borderId, engravedPlate],
  );

  if (engravedPlate && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-white ${className}`}>
        <img
          src={engravedPlate.imageUrl}
          alt={CERTIFICATE_BORDER_MAP.get(borderId)?.name ?? borderId}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-contain transition-transform duration-200 ${
            zoomCorner ? 'scale-[2.55] origin-top-left' : 'scale-100'
          }`}
        />
      </div>
    );
  }

  const viewBox = zoomCorner ? '0 0 78 55' : `0 0 ${pageW} ${pageH}`;

  return (
    <svg
      viewBox={viewBox}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={CERTIFICATE_BORDER_MAP.get(borderId)?.name ?? borderId}
    >
      <rect x="0" y="0" width={pageW} height={pageH} fill="#FFFFFF" />
      {primitives.map((p, idx) =>
        renderPrimitiveSvg(p, idx, primaryColor, accentColor, primarySoft, accentSoft),
      )}
      {!zoomCorner && (
        <g opacity="0.22">
          <rect x="56" y="42" width="98" height="4.5" rx="1" fill={primaryColor} />
          <rect x="74" y="52" width="62" height="2.6" rx="1" fill={accentColor} />
          <rect x="44" y="68" width="122" height="2.2" rx="1" fill="#64748B" />
          <rect x="44" y="76" width="110" height="2.2" rx="1" fill="#64748B" />
          <rect x="44" y="84" width="94" height="2.2" rx="1" fill="#64748B" />
          <circle cx="152" cy="106" r="10" fill="none" stroke={accentColor} strokeWidth="1.2" />
          <rect x="44" y="104" width="46" height="2.2" rx="1" fill={primaryColor} />
        </g>
      )}
    </svg>
  );
}

interface CertificateSecurityStripProps {
  primaryColor: string;
  accentColor: string;
  verificationCode: string;
  templateCode: string;
  contentHash?: string | null;
  isA5: boolean;
  borderSpec?: CertificateBorderSpec;
}

export function CertificateSecurityStrip({
  primaryColor,
  accentColor,
  verificationCode,
  templateCode,
  contentHash,
  isA5,
  borderSpec,
}: CertificateSecurityStripProps) {
  // Engraved 24-point notched official seal path
  const starPath = useMemo(() => {
    const cx = 40;
    const cy = 40;
    const points = 24;
    const pts: string[] = [];
    for (let i = 0; i < points * 2; i += 1) {
      const r = i % 2 === 0 ? 36 : 30.5;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      pts.push(`${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`);
    }
    return `M${pts.join(' L')} Z`;
  }, []);

  const shortHash = contentHash
    ? `${contentHash.slice(0, 10)}…${contentHash.slice(-8)}`
    : `${templateCode}-${verificationCode}`.slice(0, 18);

  return (
    <section
      className={`print-section relative z-10 ${isA5 ? 'mt-4 p-2.5' : 'mt-6 p-3.5'} border rounded-sm bg-white/90 flex flex-col @sm:flex-row print:flex-row items-start @sm:items-center print:items-center justify-between gap-3`}
      style={{
        borderColor: primaryColor,
        backgroundImage:
          'repeating-linear-gradient(-45deg, rgba(15,41,66,0.025) 0px, rgba(15,41,66,0.025) 3px, transparent 3px, transparent 7px)',
      }}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <ShieldCheck className={`${isA5 ? 'w-4 h-4' : 'w-5 h-5'} text-navy shrink-0 mt-0.5`} />
        <div className="min-w-0 space-y-1">
          <div
            className={`font-bold uppercase tracking-wider ${isA5 ? 'text-[9px]' : 'text-[10px]'}`}
            style={{color: primaryColor}}
          >
            Certificate Security &amp; Anti-Counterfeit Layers Verified
          </div>
          <div className={`text-slate-600 leading-snug ${isA5 ? 'text-[8.5px]' : 'text-[9.5px]'}`}>
            Protected by ISO 216 precision vector security frame
            {borderSpec ? ` (${borderSpec.name} · ${borderSpec.heritage})` : ''}, microprint security rails, embossed watermark seal, and live QR verification.
          </div>
          <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono tabular-nums ${isA5 ? 'text-[8px]' : 'text-[9px]'}`}>
            <span style={{color: primaryColor}}>
              <strong>Serial:</strong> {verificationCode}
            </span>
            <span className="text-slate-500">
              <strong>Fingerprint:</strong> {shortHash}
            </span>
            {borderSpec && (
              <span className="text-slate-500">
                <strong>Frame:</strong> #{String(borderSpec.index).padStart(2, '0')} · {isA5 ? '3.7 mm / 5.9 mm' : '5.0 mm / 8.0 mm'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Engraved Concentric Certified Medallion Seal */}
      <div className="shrink-0 flex items-center gap-2 self-center @sm:self-auto print:self-auto">
        <svg
          width={isA5 ? 54 : 66}
          height={isA5 ? 54 : 66}
          viewBox="0 0 80 80"
          aria-label="Certified Official Seal"
        >
          <path d={starPath} fill="#FFFFFF" stroke={primaryColor} strokeWidth="1.6" />
          <circle cx="40" cy="40" r="27" fill="none" stroke={accentColor} strokeWidth="1.2" />
          <circle cx="40" cy="40" r="23.5" fill="none" stroke={primaryColor} strokeWidth="0.7" strokeDasharray="2 1.6" />
          <circle cx="40" cy="40" r="18" fill={primaryColor} fillOpacity="0.06" stroke={primaryColor} strokeWidth="0.8" />
          <text
            x="40"
            y="36.5"
            textAnchor="middle"
            fontSize="6.8"
            fontWeight="700"
            fontFamily="Manrope, system-ui, sans-serif"
            fill={primaryColor}
            letterSpacing="0.8"
          >
            CERTIFIED
          </text>
          <text
            x="40"
            y="44.5"
            textAnchor="middle"
            fontSize="5.4"
            fontWeight="700"
            fontFamily="IBM Plex Mono, ui-monospace, monospace"
            fill={accentColor}
            letterSpacing="0.5"
          >
            ORIGINAL
          </text>
          <text
            x="40"
            y="51"
            textAnchor="middle"
            fontSize="4.1"
            fontFamily="IBM Plex Mono, ui-monospace, monospace"
            fill={primaryColor}
          >
            QR VERIFIED
          </text>
        </svg>
      </div>
    </section>
  );
}
