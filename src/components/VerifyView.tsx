import {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FileKey2,
  Link2,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type {CodVerificationResult, VerificationResult} from '../shared/types.ts';
import {buildVerifyUrl, extractVerificationCode} from '../shared/verification.ts';
import {ClinicalQrCode} from './ClinicalQrCode.tsx';
import {DocumentStatusBadge} from './DocumentStatusBadge.tsx';
import {HospitalSeal} from './HospitalSeal.tsx';
import {useLanguage} from '../contexts/LanguageContext.tsx';

interface DetectedQrBarcode {
  rawValue?: string;
}

interface NativeBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<DetectedQrBarcode[]>;
}

interface NativeBarcodeDetectorConstructor {
  new (options?: {formats?: string[]}): NativeBarcodeDetector;
}

interface VerifyViewProps {
  initialCode?: string;
  autoStartScanner?: number;
}

interface PkiVerifyResponse {
  valid: boolean;
  signatureValid: boolean;
  contentIntegrityValid: boolean;
  certificateValid: boolean;
  trustedByHospitalCa: boolean;
  reason: string;
  details: {
    documentUid?: string;
    signerName?: string;
    signerEmail?: string;
    signerRole?: string;
    signedAt?: string;
    signReason?: string;
    certificateCommonName?: string;
    certificateSerial?: string;
    certificateFingerprint?: string;
    payloadSha256?: string;
    pagesContentSha256?: string;
    protocolVersion?: string;
  } | null;
}

const SAMPLE_CODES = [
  'MCV-IM9033D4E1',
  'MCV-ER4821A90F',
  'MCV-RX7715F8A4',
];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      const idx = str.indexOf(',');
      resolve(idx >= 0 ? str.slice(idx + 1) : str);
    };
    reader.onerror = () => reject(new Error('Could not read uploaded PDF file.'));
    reader.readAsDataURL(file);
  });
}

export function VerifyView({initialCode = '', autoStartScanner = 0}: VerifyViewProps) {
  const {t, dir} = useLanguage();
  const [mode, setMode] = useState<'qr' | 'pki'>('qr');
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [codResult, setCodResult] = useState<CodVerificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [pkiBusy, setPkiBusy] = useState(false);
  const [pkiFileName, setPkiFileName] = useState<string | null>(null);
  const [pkiResult, setPkiResult] = useState<PkiVerifyResponse | null>(null);
  const [pkiError, setPkiError] = useState<string | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const qrImageInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const stopCameraScanner = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setScannerOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCameraScanner();
    };
  }, []);

  const runVerify = async (rawCode: string) => {
    const trimmed = extractVerificationCode(rawCode);
    if (!trimmed) return;
    setCode(trimmed);
    setLoading(true);
    setError(null);
    setResult(null);
    setCodResult(null);
    try {
      const res = await fetch(`/api/v1/verify/${encodeURIComponent(trimmed)}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        setError(body.error ?? t('ver.notFound'));
        return;
      }
      const data = (await res.json()) as {
        verificationType?: string;
        verification?: VerificationResult;
        certificate?: CodVerificationResult;
      };
      if (data.verificationType === 'CERTIFICATE_OF_DESTRUCTION' && data.certificate) {
        setCodResult(data.certificate);
      } else if (data.verification) {
        setResult(data.verification);
      } else {
        setError(t('ver.unrecognized'));
      }
    } catch {
      setError(t('ver.offline'));
    } finally {
      setLoading(false);
    }
  };

  const runVerifyPkiPdf = async (file: File) => {
    setPkiBusy(true);
    setPkiError(null);
    setPkiResult(null);
    setPkiFileName(file.name);
    try {
      const pdfBase64 = await readFileAsBase64(file);
      const res = await fetch('/api/v1/dms/pki/verify', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({pdfBase64}),
      });
      const body = (await res.json().catch(() => ({}))) as {
        verification?: PkiVerifyResponse;
        error?: string;
      };
      if (!res.ok || !body.verification) {
        setPkiError(body.error ?? t('ver.pkiErrTitle'));
        return;
      }
      setPkiResult(body.verification);
    } catch (err) {
      setPkiError(err instanceof Error ? err.message : t('ver.offline'));
    } finally {
      setPkiBusy(false);
    }
  };

  const decodeQrFromImageFile = async (file: File) => {
    setScanError(null);
    const Detector = (window as unknown as {BarcodeDetector?: NativeBarcodeDetectorConstructor})
      .BarcodeDetector;
    if (!Detector) {
      setScanError(
        'Direct QR image decoding is not supported in this browser. Paste the printed MCV-/COD- code or verification URL into the field above.',
      );
      return;
    }
    try {
      const detector = new Detector({formats: ['qr_code']});
      const bitmap = await createImageBitmap(file);
      const codes = await detector.detect(bitmap);
      bitmap.close?.();
      const rawValue = codes.find((c) => Boolean(c.rawValue))?.rawValue;
      if (!rawValue) {
        setScanError('No readable QR code was detected in that image. Try cropping closer to the QR square.');
        return;
      }
      const extracted = extractVerificationCode(rawValue);
      setCode(extracted);
      void runVerify(extracted);
    } catch {
      setScanError('Could not read QR code from the uploaded image.');
    }
  };

  const startCameraScanner = async () => {
    setScanError(null);
    const Detector = (window as unknown as {BarcodeDetector?: NativeBarcodeDetectorConstructor})
      .BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setScanError(
        'Live camera QR scanning requires Chrome/Edge/Android WebView camera permissions. Use "Upload QR Image" or enter the printed code above.',
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: 'environment'},
        audio: false,
      });
      streamRef.current = stream;
      setScannerOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 60);

      const detector = new Detector({formats: ['qr_code']});
      const poll = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          if (videoRef.current.readyState >= 2) {
            const detected = await detector.detect(videoRef.current);
            const rawValue = detected.find((d) => Boolean(d.rawValue))?.rawValue;
            if (rawValue) {
              const extracted = extractVerificationCode(rawValue);
              stopCameraScanner();
              setCode(extracted);
              void runVerify(extracted);
              return;
            }
          }
        } catch {
          // keep polling frame-by-frame until stopped
        }
        if (streamRef.current) {
          window.setTimeout(() => void poll(), 320);
        }
      };
      window.setTimeout(() => void poll(), 350);
    } catch {
      setScanError('Camera access was blocked or unavailable on this device.');
      stopCameraScanner();
    }
  };

  useEffect(() => {
    if (initialCode) {
      setMode('qr');
      const normalized = extractVerificationCode(initialCode);
      setCode(normalized);
      void runVerify(normalized);
    }
  }, [initialCode]);

  useEffect(() => {
    let shouldAutoStart = autoStartScanner > 0;
    try {
      if (window.sessionStorage.getItem('opes.autoStartQrScan') === '1') {
        window.sessionStorage.removeItem('opes.autoStartQrScan');
        shouldAutoStart = true;
      }
    } catch {
      // ignore storage errors
    }
    if (shouldAutoStart) {
      setMode('qr');
      void startCameraScanner();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartScanner]);

  return (
    <div dir={dir} className="w-full max-w-4xl mx-auto px-3 sm:px-5 lg:px-6 py-5 sm:py-8">
      <div className="flex items-start gap-3 sm:gap-4 mb-5">
        <HospitalSeal size={40} />
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-navy tracking-tight leading-tight">
            {t('ver.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
            {t('ver.subtitle')}
          </p>
        </div>
      </div>

      {/* Mode Switcher — clean flat white tabs */}
      <div className="grid grid-cols-2 sm:inline-grid border border-slate-200 bg-white rounded-md overflow-hidden mb-4">
        <button
          type="button"
          onClick={() => setMode('qr')}
          className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 h-10 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            mode === 'qr' ? 'bg-navy text-white' : 'bg-white text-slate-700 hover:text-navy'
          }`}
        >
          <Search className={`w-3.5 h-3.5 shrink-0 ${mode === 'qr' ? 'text-white' : 'text-blue-600'}`} />
          <span>{t('ver.tabQr')}</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('pki')}
          className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 h-10 border-s border-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            mode === 'pki' ? 'bg-navy text-white' : 'bg-white text-slate-700 hover:text-navy'
          }`}
        >
          <FileKey2 className={`w-3.5 h-3.5 shrink-0 ${mode === 'pki' ? 'text-white' : 'text-indigo-600'}`} />
          <span>{t('ver.tabPki')}</span>
        </button>
      </div>

      {mode === 'qr' && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runVerify(code);
            }}
            className="flex flex-col sm:flex-row gap-2.5 bg-white border border-slate-200 rounded-md p-3"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-blue-600 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                dir="ltr"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t('ver.placeholder')}
                className="w-full h-11 rounded-md border border-slate-300 bg-white ps-9 pe-3 text-sm font-mono uppercase text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none text-start"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !code.trim()}
              className="h-11 px-5 rounded-md bg-navy text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading ? t('ver.verifying') : t('ver.verifyCode')}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span>{t('ver.samples')}</span>
              {SAMPLE_CODES.map((sampleCode) => (
                <button
                  key={sampleCode}
                  type="button"
                  dir="ltr"
                  onClick={() => {
                    setCode(sampleCode);
                    void runVerify(sampleCode);
                  }}
                  className="font-mono text-teal-clinical hover:underline cursor-pointer"
                >
                  {sampleCode}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={qrImageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void decodeQrFromImageFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => qrImageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-teal-clinical" />
                Upload QR Image
              </button>
              <button
                type="button"
                onClick={() => {
                  if (scannerOpen) stopCameraScanner();
                  else void startCameraScanner();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-navy" />
                {scannerOpen ? 'Stop Camera' : 'Scan with Camera'}
              </button>
            </div>
          </div>

          {scannerOpen && (
            <div className="mt-4 bg-white border border-slate-200 rounded-md p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-navy">Point camera at clinical document QR code</span>
                <button
                  type="button"
                  onClick={stopCameraScanner}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-slate-200 text-slate-600 hover:text-navy cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Close
                </button>
              </div>
              <video
                ref={videoRef}
                muted
                playsInline
                className="w-full max-h-64 rounded-md bg-slate-950 object-cover"
              />
            </div>
          )}

          {scanError && (
            <div className="mt-3 border border-amber-200 bg-amber-50/70 rounded-md px-3.5 py-2.5 text-xs text-amber-900">
              {scanError}
            </div>
          )}

          {error && (
            <div className="mt-5 border border-red-200 bg-white rounded-md p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-red-900">{t('ver.failed')}</h2>
                <p className="text-xs sm:text-sm text-red-700 mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {result && (
            <div className="mt-5 bg-white border border-slate-200 rounded-md overflow-hidden">
              <div
                className={`px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 ${
                  result.status === 'VOID' || !result.valid ? 'bg-red-50/50' : 'bg-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {result.valid && result.status !== 'VOID' ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-6 h-6 text-red-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <h2 className={`text-sm font-bold ${result.status === 'VOID' ? 'text-red-900' : 'text-navy'}`}>
                      {result.status === 'VOID'
                        ? t('ver.voidTitle')
                        : result.valid
                          ? t('ver.validTitle')
                          : t('ver.warnTitle')}
                    </h2>
                    <p className={`text-xs ${result.status === 'VOID' ? 'text-red-800' : 'text-slate-600'}`}>
                      {result.status === 'VOID'
                        ? t('ver.voidDesc')
                        : result.computedHashMatch
                          ? t('ver.hashOk')
                          : t('ver.hashBad')}
                      {result.verifiedAt ? ` · Live checked ${new Date(result.verifiedAt).toLocaleTimeString()}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const link = buildVerifyUrl(result.verificationCode || code);
                      void navigator.clipboard?.writeText(link).then(() => {
                        setCopiedLink(true);
                        window.setTimeout(() => setCopiedLink(false), 1600);
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Link2 className="w-3.5 h-3.5 text-teal-clinical" />}
                    {copiedLink ? 'Link Copied' : 'Copy Verify Link'}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void runVerify(result.verificationCode || code)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    Re-verify Live
                  </button>
                </div>
              </div>

              {result.status === 'VOID' && (
                <div className="mx-6 mt-5 rounded-sm border border-red-200 bg-red-50/80 px-4 py-3 text-xs text-red-900 space-y-1">
                  <div className="font-bold">{t('ver.voidNotice')}</div>
                  <div>{t('ver.reason')} {result.voidReason || '—'}</div>
                  <div className="text-xs font-mono tabular-nums text-red-800">
                    {t('ver.voidedBy')} {result.voidedByName || '—'}
                    {result.voidedAt ? ` · ${new Date(result.voidedAt).toLocaleString()}` : ''}
                  </div>
                </div>
              )}

              {result.parentUid && (
                <div className="mx-4 sm:mx-6 mt-5 rounded-sm border border-slate-200 bg-white px-4 py-3 text-xs text-slate-800 space-y-1">
                  <div className="font-semibold text-navy">
                    {t('ver.linkedAddendum')} <span className="font-mono" dir="ltr">{result.parentUid}</span>
                  </div>
                  {result.amendmentReason && (
                    <div className="text-slate-600">{t('ver.reason')} {result.amendmentReason}</div>
                  )}
                </div>
              )}

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 p-6 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.docTitle')}</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">{result.title}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.registryRef')}</dt>
                  <dd className="font-mono text-slate-900 tabular-nums mt-0.5" dir="ltr">{result.documentUid}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.codeVersion')}</dt>
                  <dd className="font-mono text-slate-900 tabular-nums mt-0.5" dir="ltr">
                    {result.templateCode} · v{result.templateVersion} · Rev v{result.versionNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.status')}</dt>
                  <dd className="mt-1">
                    <DocumentStatusBadge
                      recordKey={result.documentUid}
                      status={result.status}
                      size="md"
                    />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.patientMasked')}</dt>
                  <dd className="text-slate-900 mt-0.5">
                    {result.patientMasked} <span className="text-slate-400">·</span>{' '}
                    <span className="font-mono tabular-nums" dir="ltr">{result.patientMrnMasked}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.author')}</dt>
                  <dd className="text-slate-900 mt-0.5">
                    {result.authorName}
                    {result.cosignedByName ? ` · ${result.cosignedByName}` : ''}
                  </dd>
                </div>
                <div className="sm:col-span-2 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <dt className="text-xs text-slate-500">{t('ver.sha256')}</dt>
                    <dd className="font-mono text-xs text-slate-700 break-all mt-1" dir="ltr">
                      {result.contentHash}
                    </dd>
                    {result.hospitalName && (
                      <p className="text-xs text-slate-600 mt-1.5">
                        Issuing Facility: <span className="font-semibold text-navy">{result.hospitalName}</span>
                        {result.hospitalLicense ? ` · ${result.hospitalLicense}` : ''}
                        {result.hasPkiSeal ? ' · X.509 PKI Sealed' : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <ClinicalQrCode value={buildVerifyUrl(result.verificationCode || code)} size={72} />
                  </div>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.printedCopies')}</dt>
                  <dd className="font-mono tabular-nums text-slate-900 mt-0.5">
                    {result.printCount} · {result.verificationCount ?? 1} live verification(s)
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.lastUpdated')}</dt>
                  <dd className="font-mono tabular-nums text-slate-900 mt-0.5">
                    {new Date(result.updatedAt).toLocaleString()}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {codResult && (
            <div className="mt-6 bg-white border border-slate-200 rounded-md overflow-hidden">
              <div
                className={`px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center gap-3 ${
                  codResult.valid ? 'bg-white' : 'bg-red-50/50'
                }`}
              >
                {codResult.valid ? (
                  <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0" />
                ) : (
                  <ShieldAlert className="w-6 h-6 text-red-600 shrink-0" />
                )}
                <div>
                  <h2 className="text-sm font-bold text-navy">
                    {codResult.valid ? t('ver.codValid') : t('ver.codWarn')}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {codResult.computedHashMatch ? t('ver.codHashOk') : t('ver.codHashBad')}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 p-6 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.certCode')}</dt>
                  <dd className="font-mono font-bold text-navy mt-0.5" dir="ltr">
                    {codResult.certificateCode}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.dispOrder')}</dt>
                  <dd className="font-mono text-slate-900 mt-0.5" dir="ltr">
                    {codResult.dispositionCode} · {codResult.status}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.purgedRef')}</dt>
                  <dd className="font-mono text-slate-900 mt-0.5" dir="ltr">
                    {codResult.targetType} · {codResult.targetUid}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.origTitle')}</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">
                    {codResult.targetTitle} (<span dir="ltr">{codResult.departmentCode}</span>)
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.officer1')}</dt>
                  <dd className="text-slate-900 mt-0.5 text-xs">
                    <span className="font-semibold">{codResult.firstApproverName}</span> (<span dir="ltr">{codResult.firstApproverEmail}</span>)
                    {codResult.firstApprovedAt && (
                      <div className="font-mono text-xs text-slate-500">
                        {new Date(codResult.firstApprovedAt).toLocaleString()}
                      </div>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.officer2')}</dt>
                  <dd className="text-slate-900 mt-0.5 text-xs">
                    <span className="font-semibold">{codResult.secondApproverName}</span> (<span dir="ltr">{codResult.secondApproverEmail}</span>)
                    {codResult.secondApprovedAt && (
                      <div className="font-mono text-xs text-slate-500">
                        {new Date(codResult.secondApprovedAt).toLocaleString()}
                      </div>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.destroyedAt')}</dt>
                  <dd className="font-mono tabular-nums text-slate-900 mt-0.5">
                    {codResult.destroyedAt ? new Date(codResult.destroyedAt).toLocaleString() : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.authBasis')}</dt>
                  <dd className="text-slate-900 mt-0.5 text-xs">{codResult.reason}</dd>
                </div>
                <div className="sm:col-span-2 pt-3 border-t border-slate-100">
                  <dt className="text-xs text-slate-500">{t('ver.certHash')}</dt>
                  <dd className="font-mono text-xs text-slate-700 break-all mt-1" dir="ltr">
                    {codResult.certificateHash}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </>
      )}

      {mode === 'pki' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-md p-6 text-center space-y-3">
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void runVerifyPkiPdf(f);
                e.target.value = '';
              }}
            />
            <FileKey2 className="w-8 h-8 text-indigo-600 mx-auto" />
            <div>
              <h2 className="text-sm font-bold text-navy">
                {t('ver.pkiHeading')}
              </h2>
              <p className="text-xs text-slate-600 mt-1 max-w-lg mx-auto">
                {t('ver.pkiDesc')}
              </p>
            </div>
            <button
              type="button"
              disabled={pkiBusy}
              onClick={() => pdfInputRef.current?.click()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 h-11 rounded-md bg-navy text-xs sm:text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-white" />
              {pkiBusy ? t('ver.pkiBusy') : t('ver.selectPdf')}
            </button>
            {pkiFileName && (
              <div className="text-xs font-mono text-slate-500">
                {t('ver.fileChecked')} <span dir="ltr">{pkiFileName}</span>
              </div>
            )}
          </div>

          {pkiError && (
            <div className="border border-red-200 bg-white rounded-md p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-red-900">{t('ver.pkiErrTitle')}</h3>
                <p className="text-xs text-red-700 mt-0.5">{pkiError}</p>
              </div>
            </div>
          )}

          {pkiResult && (
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
              <div
                className={`px-4 sm:px-6 py-4 border-b border-slate-200 flex items-start gap-3 ${
                  pkiResult.valid ? 'bg-white' : 'bg-red-50/50'
                }`}
              >
                {pkiResult.valid ? (
                  <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <h2 className={`text-sm font-bold ${pkiResult.valid ? 'text-navy' : 'text-red-900'}`}>
                    {pkiResult.valid
                      ? t('ver.pkiValid')
                      : !pkiResult.contentIntegrityValid && pkiResult.signatureValid
                        ? t('ver.pkiTamper')
                        : t('ver.pkiInvalid')}
                  </h2>
                  <p className={`text-xs mt-0.5 ${pkiResult.valid ? 'text-slate-700' : 'text-red-800'}`}>
                    {pkiResult.reason}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-slate-200 border-b border-slate-200 text-xs">
                <div className="bg-white p-3">
                  <div className="text-xs uppercase text-slate-500">{t('ver.rsaSig')}</div>
                  <div className={`font-mono font-bold mt-0.5 ${pkiResult.signatureValid ? 'text-teal-clinical' : 'text-red-700'}`}>
                    {pkiResult.signatureValid ? t('ver.validWord') : t('ver.failedWord')}
                  </div>
                </div>
                <div className="bg-white p-3">
                  <div className="text-xs uppercase text-slate-500">{t('ver.pageContent')}</div>
                  <div className={`font-mono font-bold mt-0.5 ${pkiResult.contentIntegrityValid ? 'text-teal-clinical' : 'text-red-700'}`}>
                    {pkiResult.contentIntegrityValid ? t('ver.intactWord') : t('ver.tamperedWord')}
                  </div>
                </div>
                <div className="bg-white p-3">
                  <div className="text-xs uppercase text-slate-500">{t('ver.caTrust')}</div>
                  <div className={`font-mono font-bold mt-0.5 ${pkiResult.trustedByHospitalCa ? 'text-teal-clinical' : 'text-red-700'}`}>
                    {pkiResult.trustedByHospitalCa ? t('ver.trustedWord') : t('ver.untrustedWord')}
                  </div>
                </div>
                <div className="bg-white p-3">
                  <div className="text-xs uppercase text-slate-500">{t('ver.certDates')}</div>
                  <div className={`font-mono font-bold mt-0.5 ${pkiResult.certificateValid ? 'text-teal-clinical' : 'text-red-700'}`}>
                    {pkiResult.certificateValid ? t('ver.activeWord') : t('ver.expiredWord')}
                  </div>
                </div>
              </div>

              {pkiResult.details && (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 p-6 text-xs">
                  <div>
                    <dt className="text-slate-500">{t('ver.registryRef')}</dt>
                    <dd className="font-mono font-semibold text-navy mt-0.5" dir="ltr">
                      {pkiResult.details.documentUid || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Protocol</dt>
                    <dd className="font-mono text-slate-900 mt-0.5" dir="ltr">
                      {pkiResult.details.protocolVersion || 'OPES-PKI-V2'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t('ver.signedBy')}</dt>
                    <dd className="font-semibold text-slate-900 mt-0.5">
                      {pkiResult.details.signerName} ({pkiResult.details.signerRole})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t('ver.signedAt')}</dt>
                    <dd className="font-mono tabular-nums text-slate-900 mt-0.5">
                      {pkiResult.details.signedAt
                        ? new Date(pkiResult.details.signedAt).toLocaleString()
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t('ver.attestReason')}</dt>
                    <dd className="text-slate-900 mt-0.5">{pkiResult.details.signReason || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t('ver.issuingCa')}</dt>
                    <dd className="text-slate-900 mt-0.5" dir="ltr">
                      {pkiResult.details.certificateCommonName || 'OPES CDMS CA'}
                    </dd>
                  </div>
                  <div className="sm:col-span-2 pt-3 border-t border-slate-100">
                    <dt className="text-slate-500">SHA-256</dt>
                    <dd className="font-mono text-xs text-slate-700 break-all mt-1" dir="ltr">
                      {pkiResult.details.certificateSerial} · {pkiResult.details.certificateFingerprint}
                    </dd>
                  </div>
                  {pkiResult.details.pagesContentSha256 && (
                    <div className="sm:col-span-2">
                      <dt className="text-slate-500">{t('ver.sha256')}</dt>
                      <dd className="font-mono text-xs text-slate-700 break-all mt-1" dir="ltr">
                        {pkiResult.details.pagesContentSha256}
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

