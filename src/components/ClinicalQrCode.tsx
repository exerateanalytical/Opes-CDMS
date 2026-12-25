import {useEffect, useState} from 'react';
import QRCode from 'qrcode';

interface ClinicalQrCodeProps {
  value: string;
  size?: number;
  className?: string;
}

export function ClinicalQrCode({value, size = 84, className = ''}: ClinicalQrCodeProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value || 'MERIDIAN-CLINICAL', {
      margin: 1,
      width: Math.max(size * 2, 192),
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F2942',
        light: '#FFFFFF',
      },
    })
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

  return (
    <img
      src={dataUrl}
      alt={`QR verification code for ${value}`}
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      className={`block bg-white border border-slate-200 p-0.5 ${className}`}
      style={{width: size, height: size}}
    />
  );
}
