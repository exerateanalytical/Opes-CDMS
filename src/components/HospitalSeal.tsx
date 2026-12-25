import {useState} from 'react';
import {OpesOfficialSeal} from './OpesBrandMark.tsx';

interface HospitalSealProps {
  size?: number;
  src?: string;
  alt?: string;
  className?: string;
  variant?: 'color' | 'monochrome' | 'watermark';
}

const LEGACY_DEFAULT_EMBLEM = '/assets/aistudio/OPES_Health_Systems_Emblem_1__77c30901.png';

export function HospitalSeal({
  size = 56,
  src,
  alt = 'OPES CDMS official seal',
  className = '',
  variant = 'color',
}: HospitalSealProps) {
  const [failed, setFailed] = useState(false);
  const trimmed = src?.trim() ?? '';
  const useCustomImage =
    Boolean(trimmed) && trimmed !== LEGACY_DEFAULT_EMBLEM && !failed;

  if (!useCustomImage) {
    return (
      <OpesOfficialSeal
        size={size}
        variant={variant}
        ariaLabel={alt}
        className={className}
      />
    );
  }

  return (
    <img
      src={trimmed}
      alt={alt}
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-contain shrink-0 rounded-full ${className}`}
      style={{width: size, height: size}}
    />
  );
}
