import logoMarkUrl from '../assets/images/opes_cdms_logo_mark.png';
import sealOfficialUrl from '../assets/images/opes_cdms_seal_official.png';
import sealStampUrl from '../assets/images/opes_cdms_seal_stamp.png';
import sealWhiteUrl from '../assets/images/opes_cdms_seal_white.png';

export const OPES_BRAND_ASSETS = {
  logoMarkUrl,
  sealOfficialUrl,
  sealStampUrl,
  sealWhiteUrl,
} as const;

export const OPES_SEAL_SPECS = {
  viewBoxSize: 720,
  center: 360,
  colors: {
    navy: '#0B2545',
    teal: '#0D7A6E',
    goldDark: '#A8843B',
    goldBright: '#B88B2E',
    white: '#FFFFFF',
    slateStamp: '#7E8F9F',
  },
  rings: {
    outerGold: {diameter: 700, proportion: '97.2% of canvas'},
    navyBand: {outerDiameter: 658, innerDiameter: 458, width: 100},
    innerGold: {diameter: 430, proportion: '59.7% of canvas'},
    medallion: {diameter: 400, proportion: '55.6% of canvas'},
  },
  shield: {width: 248, height: 274, ratio: '1 : 1.10'},
  cross: {span: 136, armThickness: 44, coreRatio: '1 : 2.1'},
} as const;

export const OPES_LOGO_SPECS = {
  viewBoxSize: 512,
  shieldRatio: '506 × 556 trimmed (1 : 1.10)',
  paddingMargin: '12% optical white-space clearance',
  minDisplaySizePx: 16,
} as const;

interface OpesOfficialSealProps {
  size?: number;
  variant?: 'color' | 'monochrome' | 'watermark' | 'white';
  className?: string;
  ariaLabel?: string;
}

/**
 * Official studio-rendered OPES CDMS Sovereign Seal.
 * Full-color institutional authority seal, archival ink stamp, or pure-white transparent seal for dark surfaces.
 */
export function OpesOfficialSeal({
  size = 56,
  variant = 'color',
  className = '',
  ariaLabel = 'OPES CDMS Official Sovereign Seal',
}: OpesOfficialSealProps) {
  const src =
    variant === 'white'
      ? sealWhiteUrl
      : variant === 'monochrome' || variant === 'watermark'
        ? sealStampUrl
        : sealOfficialUrl;
  return (
    <img
      src={src}
      alt={ariaLabel}
      width={size}
      height={size}
      draggable={false}
      className={`object-contain shrink-0 rounded-full select-none ${
        variant === 'watermark' ? 'opacity-20' : ''
      } ${className}`}
      style={{width: size, height: size}}
    />
  );
}

interface OpesLogoMarkProps {
  size?: number;
  className?: string;
  ariaLabel?: string;
}

/**
 * Primary OPES CDMS geometric shield logo mark.
 * Ultra-clear silhouette from 16px favicons up to 512px display signage.
 */
export function OpesLogoMark({
  size = 32,
  className = '',
  ariaLabel = 'OPES CDMS logo mark',
}: OpesLogoMarkProps) {
  return (
    <img
      src={logoMarkUrl}
      alt={ariaLabel}
      width={size}
      height={size}
      draggable={false}
      className={`object-contain shrink-0 select-none ${className}`}
      style={{width: size, height: size}}
    />
  );
}

interface OpesBrandLockupProps {
  markSize?: number;
  subtitle?: string;
  inverted?: boolean;
  className?: string;
}

/**
 * Horizontal OPES CDMS institutional lockup: Shield Logo Mark + bold typographic wordmark.
 */
export function OpesBrandLockup({
  markSize = 32,
  subtitle,
  inverted = false,
  className = '',
}: OpesBrandLockupProps) {
  const textSize = Math.max(14, Math.round(markSize * 0.52));
  const subSize = Math.max(9, Math.round(markSize * 0.25));
  return (
    <span
      className={`inline-flex items-center shrink-0 ${className}`}
      style={{gap: Math.max(8, Math.round(markSize * 0.26))}}
    >
      {inverted ? (
        <OpesOfficialSeal size={markSize} variant="white" ariaLabel="OPES CDMS Official Seal" />
      ) : (
        <OpesLogoMark size={markSize} />
      )}
      <span className="flex flex-col leading-none min-w-0">
        <span
          className="font-display font-extrabold tracking-[0.03em] whitespace-nowrap"
          style={{fontSize: `${textSize}px`}}
        >
          <span className={inverted ? 'text-white' : 'text-navy'}>OPES</span>{' '}
          <span className={inverted ? 'text-slate-200' : 'text-slate-600'}>CDMS</span>
        </span>
        {subtitle && (
          <span
            className={`mt-1 uppercase font-semibold tracking-[0.12em] whitespace-nowrap truncate ${
              inverted ? 'text-slate-300' : 'text-slate-500'
            }`}
            style={{fontSize: `${subSize}px`}}
          >
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
