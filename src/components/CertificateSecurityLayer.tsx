import {useId, useMemo} from 'react';
import {ShieldCheck} from 'lucide-react';

interface CertificateSecurityOverlayProps {
  primaryColor: string;
  accentColor: string;
  hospitalName: string;
  verificationCode: string;
  isA5: boolean;
}

/** Generate a smooth SVG polyline path for a sinusoidal guilloché wave. */
function buildWavePath(
  width: number,
  yCenter: number,
  amplitude: number,
  cycles: number,
  phase: number,
  samples = 140,
): string {
  const pts: string[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const x = t * width;
    const y = yCenter + Math.sin(t * cycles * Math.PI * 2 + phase) * amplitude;
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

/** Generate a spirograph / guilloché rosette centered at (cx, cy). */
function buildRosettePath(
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
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return `${pts.join(' ')} Z`;
}

export function CertificateSecurityOverlay({
  primaryColor,
  accentColor,
  hospitalName,
  verificationCode,
  isA5,
}: CertificateSecurityOverlayProps) {
  const uid = useId().replace(/:/g, '');
  const hatchId = `cert-micro-hatch-${uid}`;
  const dotId = `cert-dot-matrix-${uid}`;
  const vw = 800;
  const vh = isA5 ? 1130 : 1130;

  const {
    bgWavePaths,
    topBorderWaves,
    bottomBorderWaves,
    leftBorderWaves,
    rightBorderWaves,
    centerRosettes,
    cornerRosettes,
    microprintText,
  } = useMemo(() => {
    // Full-sheet banknote-style subtle wave interference field
    const bg: Array<{d: string; color: string; opacity: number}> = [];
    const bandYs = [170, 290, 410, 565, 720, 850, 965];
    bandYs.forEach((yc, bi) => {
      for (let i = 0; i < 4; i += 1) {
        bg.push({
          d: buildWavePath(vw, yc + (i - 1.5) * 9, 20 + (i % 2) * 8, 3.5 + (bi % 2) * 0.5, i * 0.9 + bi * 0.4, 120),
          color: i % 2 === 0 ? primaryColor : accentColor,
          opacity: 0.055,
        });
      }
    });

    // Horizontal guilloché border weave (top & bottom)
    const buildHBorder = (yc: number) =>
      [0, 1, 2].map((i) =>
        buildWavePath(vw - 28, yc, 5.2, 26, i * ((Math.PI * 2) / 3), 240),
      );

    // Vertical guilloché border weave (left & right)
    const buildVBorder = (xc: number) =>
      [0, 1, 2].map((i) => {
        const pts: string[] = [];
        const samples = 260;
        const phase = i * ((Math.PI * 2) / 3);
        for (let s = 0; s <= samples; s += 1) {
          const t = s / samples;
          const y = 14 + t * (vh - 28);
          const x = xc + Math.sin(t * 36 * Math.PI * 2 + phase) * 5.2;
          pts.push(`${s === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
        }
        return pts.join(' ');
      });

    // Center lathe-work security rosette behind watermark
    const cRosettes = [
      buildRosettePath(vw / 2, vh / 2, 215, 22, 18, 0, 180),
      buildRosettePath(vw / 2, vh / 2, 215, 22, 18, Math.PI / 18, 180),
      buildRosettePath(vw / 2, vh / 2, 180, 14, 24, 0, 180),
      buildRosettePath(vw / 2, vh / 2, 150, 9, 12, Math.PI / 12, 140),
    ];

    // Engraved rosettes at all 4 corners
    const corners: Array<{cx: number; cy: number; paths: string[]}> = [
      {cx: 24, cy: 24, paths: []},
      {cx: vw - 24, cy: 24, paths: []},
      {cx: 24, cy: vh - 24, paths: []},
      {cx: vw - 24, cy: vh - 24, paths: []},
    ];
    for (const c of corners) {
      c.paths = [
        buildRosettePath(c.cx, c.cy, 15, 4.5, 10, 0, 90),
        buildRosettePath(c.cx, c.cy, 15, 4.5, 10, Math.PI / 10, 90),
        buildRosettePath(c.cx, c.cy, 8, 2, 6, 0, 60),
      ];
    }

    const mp = `OFFICIAL CERTIFIED RECORD • ${hospitalName.toUpperCase()} • ${verificationCode} • VERIFY VIA QR • OPES HEALTH SYSTEMS • `.repeat(4);

    return {
      bgWavePaths: bg,
      topBorderWaves: buildHBorder(24),
      bottomBorderWaves: buildHBorder(vh - 24),
      leftBorderWaves: buildVBorder(24),
      rightBorderWaves: buildVBorder(vw - 24),
      centerRosettes: cRosettes,
      cornerRosettes: corners,
      microprintText: mp,
    };
  }, [primaryColor, accentColor, hospitalName, verificationCode, vh]);

  return (
    <div
      aria-hidden="true"
      className="cert-security-layer pointer-events-none select-none absolute inset-0 z-0 overflow-hidden"
    >
      {/* Subtle crosshatch anti-copy tint pattern */}
      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        preserveAspectRatio="none"
        className="w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id={hatchId}
            width="10"
            height="10"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="10" stroke={primaryColor} strokeWidth="0.45" strokeOpacity="0.055" />
          </pattern>
          <pattern
            id={dotId}
            width="14"
            height="14"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="2" cy="2" r="0.6" fill={accentColor} fillOpacity="0.08" />
          </pattern>
        </defs>

        {/* Layer 1: Subtle ivory-cool security background matrix */}
        <rect x="0" y="0" width={vw} height={vh} fill={`url(#${dotId})`} />
        <rect x="12" y="12" width={vw - 24} height={24} fill={`url(#${hatchId})`} />
        <rect x="12" y={vh - 36} width={vw - 24} height="24" fill={`url(#${hatchId})`} />

        {/* Layer 2: Multi-band fine-line guilloché waves across certificate body */}
        <g fill="none" strokeWidth="0.85">
          {bgWavePaths.map((w, i) => (
            <path key={`bw-${i}`} d={w.d} stroke={w.color} strokeOpacity={w.opacity} />
          ))}
        </g>

        {/* Layer 3: Centered concentric lathe-work security rosette behind watermark */}
        <g fill="none" strokeWidth="0.9">
          {centerRosettes.map((d, i) => (
            <path
              key={`cr-${i}`}
              d={d}
              stroke={i % 2 === 0 ? primaryColor : accentColor}
              strokeOpacity="0.09"
            />
          ))}
          <circle cx={vw / 2} cy={vh / 2} r="236" stroke={primaryColor} strokeOpacity="0.08" strokeDasharray="3 3" />
          <circle cx={vw / 2} cy={vh / 2} r="134" stroke={accentColor} strokeOpacity="0.08" />
        </g>

        {/* Layer 4: Outer & inner interlocking triple security border frame */}
        <rect
          x="8"
          y="8"
          width={vw - 16}
          height={vh - 16}
          fill="none"
          stroke={primaryColor}
          strokeWidth="2.2"
          strokeOpacity="0.85"
        />
        <rect
          x="14"
          y="14"
          width={vw - 28}
          height={vh - 28}
          fill="none"
          stroke={primaryColor}
          strokeWidth="0.8"
          strokeOpacity="0.5"
        />
        <rect
          x="34"
          y="34"
          width={vw - 68}
          height={vh - 68}
          fill="none"
          stroke={accentColor}
          strokeWidth="1.0"
          strokeOpacity="0.6"
        />
        <rect
          x="38"
          y="38"
          width={vw - 76}
          height={vh - 76}
          fill="none"
          stroke={primaryColor}
          strokeWidth="0.65"
          strokeOpacity="0.38"
        />

        {/* Woven sinusoidal guilloché border rails */}
        <g fill="none" strokeWidth="0.7" transform="translate(14, 0)">
          {topBorderWaves.map((d, i) => (
            <path key={`tb-${i}`} d={d} stroke={i === 1 ? accentColor : primaryColor} strokeOpacity="0.42" />
          ))}
          {bottomBorderWaves.map((d, i) => (
            <path key={`bb-${i}`} d={d} stroke={i === 1 ? accentColor : primaryColor} strokeOpacity="0.42" />
          ))}
        </g>
        <g fill="none" strokeWidth="0.7">
          {leftBorderWaves.map((d, i) => (
            <path key={`lb-${i}`} d={d} stroke={i === 1 ? accentColor : primaryColor} strokeOpacity="0.42" />
          ))}
          {rightBorderWaves.map((d, i) => (
            <path key={`rb-${i}`} d={d} stroke={i === 1 ? accentColor : primaryColor} strokeOpacity="0.42" />
          ))}
        </g>

        {/* Layer 5: Engraved spirograph rosettes at all 4 corners */}
        {cornerRosettes.map((corner, ci) => (
          <g key={`corner-${ci}`}>
            <circle
              cx={corner.cx}
              cy={corner.cy}
              r="18"
              fill="#FFFFFF"
              stroke={primaryColor}
              strokeWidth="1.2"
              strokeOpacity="0.82"
            />
            {corner.paths.map((d, pi) => (
              <path
                key={`cp-${pi}`}
                d={d}
                fill="none"
                stroke={pi === 1 ? accentColor : primaryColor}
                strokeWidth="0.75"
                strokeOpacity="0.72"
              />
            ))}
            <circle cx={corner.cx} cy={corner.cy} r="2.2" fill={primaryColor} fillOpacity="0.8" />
          </g>
        ))}

        {/* Layer 6: Repeating microprint border text lines (top & bottom rails) */}
        <text
          x="52"
          y="46.5"
          fontSize="5.2"
          fontFamily="IBM Plex Mono, ui-monospace, monospace"
          fill={primaryColor}
          fillOpacity="0.58"
          letterSpacing="0.8"
        >
          {microprintText.slice(0, 148)}
        </text>
        <text
          x="52"
          y={vh - 41.5}
          fontSize="5.2"
          fontFamily="IBM Plex Mono, ui-monospace, monospace"
          fill={primaryColor}
          fillOpacity="0.58"
          letterSpacing="0.8"
        >
          {microprintText.slice(0, 148)}
        </text>
      </svg>
    </div>
  );
}

interface CertificateSecurityStripProps {
  primaryColor: string;
  accentColor: string;
  verificationCode: string;
  templateCode: string;
  contentHash?: string | null;
  isA5: boolean;
}

/** Crisp engraved starburst seal + security features verification strip for certificates. */
export function CertificateSecurityStrip({
  primaryColor,
  accentColor,
  verificationCode,
  templateCode,
  contentHash,
  isA5,
}: CertificateSecurityStripProps) {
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
      className={`print-section relative z-10 ${isA5 ? 'mt-4 p-2.5' : 'mt-6 p-3.5'} border rounded-sm bg-white/85 flex flex-col @sm:flex-row print:flex-row items-start @sm:items-center print:items-center justify-between gap-3`}
      style={{
        borderColor: primaryColor,
        backgroundImage:
          'repeating-linear-gradient(-45deg, rgba(15,41,66,0.025) 0px, rgba(15,41,66,0.025) 3px, transparent 3px, transparent 7px)',
      }}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <ShieldCheck className={`${isA5 ? 'w-4 h-4' : 'w-5 h-5'} text-[#0F2942] shrink-0 mt-0.5`} />
        <div className="min-w-0 space-y-1">
          <div
            className={`font-bold uppercase tracking-wider ${isA5 ? 'text-[9px]' : 'text-[10px]'}`}
            style={{color: primaryColor}}
          >
            Certificate Security &amp; Anti-Counterfeit Layers Verified
          </div>
          <div className={`text-slate-600 leading-snug ${isA5 ? 'text-[8.5px]' : 'text-[9.5px]'}`}>
            Protected by fine-line guilloché wave field, interlocking corner rosettes, microprint rails, embossed watermark seal, and live QR registry verification.
          </div>
          <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono tabular-nums ${isA5 ? 'text-[8px]' : 'text-[9px]'}`}>
            <span style={{color: primaryColor}}>
              <strong>Serial:</strong> {verificationCode}
            </span>
            <span className="text-slate-500">
              <strong>Fingerprint:</strong> {shortHash}
            </span>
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
