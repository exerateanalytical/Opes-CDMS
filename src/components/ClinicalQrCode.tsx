import {useEffect, useState} from 'react';
import QRCode from 'qrcode';

export async function generateQrDataUrl(value: string, pixelSize = 512): Promise<string> {
  return QRCode.toDataURL(value || 'OPES-CLINICAL', {
    margin: 2,
    width: Math.max(pixelSize, 192),
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0B2545',
      light: '#FFFFFF',
    },
  });
}

export async function generateQrSvgString(value: string): Promise<string> {
  return QRCode.toString(value || 'OPES-CLINICAL', {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0B2545',
      light: '#FFFFFF',
    },
  });
}

interface ClinicalQrCodeProps {
  value: string;
  size?: number;
  className?: string;
  onClick?: () => void;
  title?: string;
}

export function ClinicalQrCode({value, size = 84, className = '', onClick, title}: ClinicalQrCodeProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    generateQrDataUrl(value, Math.max(size * 2, 192))
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className={`flex items-center justify-center border border-slate-300 bg-white text-xs font-mono text-slate-400 ${className}`}
        style={{width: size, height: size}}
      >
        QR
      </div>
    );
  }

  const imgEl = (
    <img
      src={dataUrl}
      alt={`QR verification code for ${value}`}
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      className={`block bg-white border border-slate-200 p-0.5 ${onClick ? '' : className}`}
      style={{width: size, height: size}}
    />
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title || 'Inspect QR code & verify live authenticity'}
        className={`inline-block rounded-sm transition-transform hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-navy cursor-pointer ${className}`}
      >
        {imgEl}
      </button>
    );
  }

  return imgEl;
}
