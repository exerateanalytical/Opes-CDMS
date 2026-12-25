import {useEffect, useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, FileKey2, Search, ShieldAlert, ShieldCheck, Upload} from 'lucide-react';
import type {CodVerificationResult, VerificationResult} from '../shared/types.ts';
import {STATUS_LABELS} from '../shared/types.ts';
import {HospitalSeal} from './HospitalSeal.tsx';
import {useLanguage} from '../contexts/LanguageContext.tsx';

interface VerifyViewProps {
  initialCode?: string;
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

export function VerifyView({initialCode = ''}: VerifyViewProps) {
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

  const runVerify = async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setCodResult(null);
    try {
      const res = await fetch(`/api/v1/verify/${encodeURIComponent(trimmed)}`);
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

  useEffect(() => {
    if (initialCode) {
      setMode('qr');
      setCode(initialCode);
      void runVerify(initialCode);
    }
  }, [initialCode]);

  return (
    <div dir={dir} className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-10">
      <div className="flex items-start gap-3 sm:gap-4 mb-5">
        <HospitalSeal size={40} />
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2942] tracking-tight leading-tight">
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
            mode === 'qr' ? 'bg-[#0F2942] text-white' : 'bg-white text-slate-700 hover:text-[#0F2942]'
          }`}
        >
          <Search className={`w-3.5 h-3.5 shrink-0 ${mode === 'qr' ? 'text-white' : 'text-blue-600'}`} />
          <span>{t('ver.tabQr')}</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('pki')}
          className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 h-10 border-s border-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            mode === 'pki' ? 'bg-[#0F2942] text-white' : 'bg-white text-slate-700 hover:text-[#0F2942]'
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
                className="w-full h-11 rounded-md border border-slate-300 bg-white ps-9 pe-3 text-sm font-mono uppercase text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:outline-none text-start"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !code.trim()}
              className="h-11 px-5 rounded-md bg-[#0F2942] text-sm font-semibold text-white hover:bg-[#173A5C] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading ? t('ver.verifying') : t('ver.verifyCode')}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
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
                className="font-mono text-[#0F6B66] hover:underline cursor-pointer"
              >
                {sampleCode}
              </button>
            ))}
          </div>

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
                className={`px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center gap-3 ${
                  result.status === 'VOID' || !result.valid ? 'bg-red-50/50' : 'bg-white'
                }`}
              >
                {result.valid && result.status !== 'VOID' ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-6 h-6 text-red-600 shrink-0" />
                )}
                <div>
                  <h2 className={`text-sm font-bold ${result.status === 'VOID' ? 'text-red-900' : 'text-[#0F2942]'}`}>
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
                  </p>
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
                <div className="mx-6 mt-5 rounded-sm border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-800 space-y-1">
                  <div className="font-semibold text-[#0F2942]">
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
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {STATUS_LABELS[result.status] ?? result.status}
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
                <div className="sm:col-span-2 pt-3 border-t border-slate-100">
                  <dt className="text-xs text-slate-500">{t('ver.sha256')}</dt>
                  <dd className="font-mono text-xs text-slate-700 break-all mt-1" dir="ltr">
                    {result.contentHash}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{t('ver.printedCopies')}</dt>
                  <dd className="font-mono tabular-nums text-slate-900 mt-0.5">{result.printCount}</dd>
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
                  <h2 className="text-sm font-bold text-[#0F2942]">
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
                  <dd className="font-mono font-bold text-[#0F2942] mt-0.5" dir="ltr">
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
              <h2 className="text-sm font-bold text-[#0F2942]">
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
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 h-11 rounded-md bg-[#0F2942] text-xs sm:text-sm font-semibold text-white hover:bg-[#173A5C] disabled:opacity-50 cursor-pointer"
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
                  <h2 className={`text-sm font-bold ${pkiResult.valid ? 'text-[#0F2942]' : 'text-red-900'}`}>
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
                  <div className={`font-mono font-bold mt-0.5 ${pkiResult.signatureValid ? 'text-[#0D8A72]' : 'text-red-700'}`}>
                    {pkiResult.signatureValid ? t('ver.validWord') : t('ver.failedWord')}
                  </div>
                </div>
                <div className="bg-white p-3">
                  <div className="text-xs uppercase text-slate-500">{t('ver.pageContent')}</div>
                  <div className={`font-mono font-bold mt-0.5 ${pkiResult.contentIntegrityValid ? 'text-[#0D8A72]' : 'text-red-700'}`}>
                    {pkiResult.contentIntegrityValid ? t('ver.intactWord') : t('ver.tamperedWord')}
                  </div>
                </div>
                <div className="bg-white p-3">
                  <div className="text-xs uppercase text-slate-500">{t('ver.caTrust')}</div>
                  <div className={`font-mono font-bold mt-0.5 ${pkiResult.trustedByHospitalCa ? 'text-[#0D8A72]' : 'text-red-700'}`}>
                    {pkiResult.trustedByHospitalCa ? t('ver.trustedWord') : t('ver.untrustedWord')}
                  </div>
                </div>
                <div className="bg-white p-3">
                  <div className="text-xs uppercase text-slate-500">{t('ver.certDates')}</div>
                  <div className={`font-mono font-bold mt-0.5 ${pkiResult.certificateValid ? 'text-[#0D8A72]' : 'text-red-700'}`}>
                    {pkiResult.certificateValid ? t('ver.activeWord') : t('ver.expiredWord')}
                  </div>
                </div>
              </div>

              {pkiResult.details && (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 p-6 text-xs">
                  <div>
                    <dt className="text-slate-500">{t('ver.registryRef')}</dt>
                    <dd className="font-mono font-semibold text-[#0F2942] mt-0.5" dir="ltr">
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

