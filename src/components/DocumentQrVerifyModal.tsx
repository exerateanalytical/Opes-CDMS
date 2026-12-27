import {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Link2,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {DocumentInstance, DocumentTemplate, HospitalBranding, VerificationResult} from '../shared/types.ts';
import {buildVerifyUrl} from '../shared/verification.ts';
import {ClinicalQrCode, generateQrDataUrl, generateQrSvgString} from './ClinicalQrCode.tsx';
import {DocumentStatusBadge} from './DocumentStatusBadge.tsx';

interface DocumentQrVerifyModalProps {
  template: DocumentTemplate;
  document?: DocumentInstance | null;
  branding: HospitalBranding;
  isDirty?: boolean;
  onSaveAndMintQr?: () => Promise<DocumentInstance | null>;
  onOpenFullVerifier?: (code: string) => void;
  onClose: () => void;
}

export function DocumentQrVerifyModal({
  template,
  document: doc,
  branding,
  isDirty = false,
  onSaveAndMintQr,
  onOpenFullVerifier,
  onClose,
}: DocumentQrVerifyModalProps) {
  const [liveDoc, setLiveDoc] = useState<DocumentInstance | null>(doc ?? null);
  const [verifying, setVerifying] = useState(false);
  const [minting, setMinting] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'url' | 'hash' | null>(null);
  const [downloading, setDownloading] = useState<'png' | 'svg' | null>(null);

  useEffect(() => {
    setLiveDoc(doc ?? null);
  }, [doc]);

  const activeCode = liveDoc?.verificationCode?.trim() || `TPL-${template.code}-V${template.currentVersion}`;
  const isRegistered = Boolean(liveDoc?.verificationCode);
  const verifyUrl = isRegistered
    ? buildVerifyUrl(activeCode)
    : `${window.location.origin}/forms/${encodeURIComponent(template.code)}`;

  const runLiveVerification = useCallback(async (codeToCheck: string) => {
    if (!codeToCheck || codeToCheck.startsWith('TPL-')) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await fetch(`/api/v1/verify/${encodeURIComponent(codeToCheck)}`, {
        cache: 'no-store',
      });
      const body = (await res.json().catch(() => ({}))) as {
        verification?: VerificationResult;
        error?: string;
      };
      if (!res.ok || !body.verification) {
        setVerifyError(body.error || 'Could not confirm this record in the live clinical registry.');
        setVerification(null);
        return;
      }
      setVerification(body.verification);
    } catch {
      setVerifyError('Unable to reach the verification registry right now.');
    } finally {
      setVerifying(false);
    }
  }, []);

  useEffect(() => {
    if (liveDoc?.verificationCode) {
      void runLiveVerification(liveDoc.verificationCode);
    } else {
      setVerification(null);
      setVerifyError(null);
    }
  }, [liveDoc?.verificationCode, liveDoc?.contentHash, runLiveVerification]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSaveOrSync = async () => {
    if (!onSaveAndMintQr) return;
    setMinting(true);
    setVerifyError(null);
    try {
      const saved = await onSaveAndMintQr();
      if (saved) {
        setLiveDoc(saved);
        if (saved.verificationCode) {
          await runLiveVerification(saved.verificationCode);
        }
      }
    } finally {
      setMinting(false);
    }
  };

  const handleCopy = async (text: string, which: 'code' | 'url' | 'hash') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(which);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadPng = async () => {
    setDownloading('png');
    try {
      const qrDataUrl = await generateQrDataUrl(verifyUrl, 640);
      const canvas = window.document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 860;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 4;
      ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

      ctx.fillStyle = '#0B2545';
      ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(branding.hospitalName || 'OPES CDMS', canvas.width / 2, 74);

      ctx.fillStyle = '#475569';
      ctx.font = '18px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        (liveDoc?.title || template.title).slice(0, 52),
        canvas.width / 2,
        106,
      );

      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('QR image draw failed'));
        img.src = qrDataUrl;
      });
      ctx.drawImage(img, 100, 140, 520, 520);

      ctx.fillStyle = '#0B2545';
      ctx.font = 'bold 28px monospace';
      ctx.fillText(activeCode, canvas.width / 2, 712);

      ctx.fillStyle = '#0D7A6E';
      ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        isRegistered
          ? 'SCAN TO VERIFY CLINICAL DOCUMENT AUTHENTICITY'
          : 'SCAN TO OPEN OFFICIAL CLINICAL FORM TEMPLATE',
        canvas.width / 2,
        752,
      );

      if (liveDoc?.contentHash) {
        ctx.fillStyle = '#64748B';
        ctx.font = '14px monospace';
        ctx.fillText(`SHA-256: ${liveDoc.contentHash.slice(0, 36)}…`, canvas.width / 2, 790);
      }

      const link = window.document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `${activeCode}-qr-verify.png`;
      link.click();
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadSvg = async () => {
    setDownloading('svg');
    try {
      const svgText = await generateQrSvgString(verifyUrl);
      const blob = new Blob([svgText], {type: 'image/svg+xml;charset=utf-8'});
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = `${activeCode}-qr.svg`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setDownloading(null);
    }
  };

  const isHashSynced = Boolean(verification?.computedHashMatch) && !isDirty;
  const isVoided = (verification?.status ?? liveDoc?.status) === 'VOID';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Instant QR Code and Live Document Authenticity"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-modal-surface w-full max-w-4xl bg-white border border-slate-200 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header Bar */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode className="w-5 h-5 text-teal-clinical shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-navy truncate">
                Instant QR Code &amp; Live Authenticity Verification
              </h2>
              <p className="text-xs font-mono text-slate-500 tabular-nums truncate" dir="ltr">
                {liveDoc?.uid ?? template.code} · {liveDoc?.title ?? template.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR & authenticity dialog"
            className="w-9 h-9 rounded-md border border-slate-200 bg-white inline-flex items-center justify-center text-slate-600 hover:text-navy hover:border-navy cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Left Column: Instant QR Code & Downloads */}
          <div className="md:col-span-5 flex flex-col items-center text-center md:border-e md:border-slate-200 md:pe-6">
            <div className="p-3 bg-white border border-slate-200 rounded-md">
              <ClinicalQrCode value={verifyUrl} size={188} />
            </div>

            <div className="mt-3 w-full space-y-2">
              <div className="text-xs font-medium text-slate-500">
                {isRegistered ? 'Registered Verification Code' : 'Template Reference Code'}
              </div>
              <div className="flex items-center justify-center gap-2">
                <span className="font-mono text-sm font-bold text-navy tabular-nums" dir="ltr">
                  {activeCode}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy(activeCode, 'code')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  aria-label="Copy verification code"
                >
                  {copiedField === 'code' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-600" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={downloading !== null}
                  onClick={() => void handleDownloadPng()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {downloading === 'png' ? 'Exporting PNG…' : 'Download QR Badge (PNG)'}
                </button>
                <button
                  type="button"
                  disabled={downloading !== null}
                  onClick={() => void handleDownloadSvg()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  {downloading === 'svg' ? 'Saving SVG…' : 'Vector SVG'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleCopy(verifyUrl, 'url')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 bg-slate-50 text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
              >
                {copiedField === 'url' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Verification URL Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-teal-clinical" />
                    <span>Copy Verification Permalink</span>
                  </>
                )}
              </button>

              <p className="text-[11px] font-mono text-slate-500 break-all pt-1" dir="ltr">
                {verifyUrl}
              </p>
            </div>
          </div>

          {/* Right Column: Live Authenticity Verification */}
          <div className="md:col-span-7 space-y-4">
            {!isRegistered ? (
              <div className="space-y-4">
                <div className="border border-amber-200 bg-amber-50/70 rounded-md p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900">
                      Preview QR Only — Record Not Saved to Registry Yet
                    </h3>
                    <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                      This clinical document has not been saved to the hospital database yet, so scanning this preview QR links to the blank form template ({template.code}).
                      {onSaveAndMintQr
                        ? ' Click below to register this clinical document now and mint its unique MCV verification QR code and SHA-256 integrity fingerprint.'
                        : ' Open this form in the clinical workspace to save a patient record and generate a live cryptographic MCV verification code.'}
                    </p>
                  </div>
                </div>

                {onSaveAndMintQr && (
                  <button
                    type="button"
                    disabled={minting}
                    onClick={() => void handleSaveOrSync()}
                    className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 rounded-md bg-teal-clinical text-sm font-semibold text-white hover:bg-[#0A705C] disabled:opacity-60 cursor-pointer"
                  >
                    {minting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    {minting ? 'Registering Document & Generating QR…' : 'Save & Generate Live Official QR Code'}
                  </button>
                )}

                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 pt-2 border-t border-slate-200 text-xs">
                  <div>
                    <dt className="text-slate-500">Issuing Facility</dt>
                    <dd className="font-semibold text-slate-900 mt-0.5">{branding.hospitalName}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Template Code &amp; Version</dt>
                    <dd className="font-mono text-slate-900 tabular-nums mt-0.5" dir="ltr">
                      {template.code} · v{template.currentVersion}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Live Verification Status Header */}
                <div
                  className={`border rounded-md p-4 flex items-start justify-between gap-3 ${
                    isVoided
                      ? 'border-red-200 bg-red-50/70'
                      : verifyError
                        ? 'border-red-200 bg-red-50/60'
                        : isDirty
                          ? 'border-amber-300 bg-amber-50/70'
                          : verification?.valid && verification?.computedHashMatch
                            ? 'border-emerald-200 bg-emerald-50/60'
                            : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {verifying ? (
                      <Loader2 className="w-5 h-5 text-navy animate-spin shrink-0 mt-0.5" />
                    ) : isVoided || verifyError ? (
                      <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                    ) : isDirty ? (
                      <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    ) : verification?.valid && verification?.computedHashMatch ? (
                      <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                    )}

                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900">
                        {verifying
                          ? 'Checking Live Registry & SHA-256 Digest…'
                          : isVoided
                            ? 'VOIDED — Record Invalidated'
                            : verifyError
                              ? 'Live Verification Failed'
                              : isDirty
                                ? 'Unsaved Local Edits — Registry Hash Out of Sync'
                                : isHashSynced
                                  ? 'Authentic Clinical Document — Live SHA-256 Match'
                                  : 'Integrity Warning — Hash Mismatch'}
                      </h3>
                      <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                        {verifying
                          ? 'Recomputing SHA-256 digest directly against the immutable clinical ledger.'
                          : isVoided
                            ? `Officially voided${verification?.voidReason ? `: ${verification.voidReason}` : '.'}`
                            : verifyError
                              ? verifyError
                              : isDirty
                                ? 'You have edited fields on screen since the last save. Save to recompute the SHA-256 hash so printed QR scans match current entries.'
                                : `Live check confirmed at ${verification?.verifiedAt ? new Date(verification.verifiedAt).toLocaleTimeString() : 'just now'}. Every clinical field matches the stored SHA-256 seal.`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => void runLiveVerification(activeCode)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 shrink-0 cursor-pointer"
                    title="Run a fresh live verification check against the registry"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
                    Re-verify
                  </button>
                </div>

                {isDirty && onSaveAndMintQr && (
                  <button
                    type="button"
                    disabled={minting}
                    onClick={() => void handleSaveOrSync()}
                    className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-60 cursor-pointer"
                  >
                    {minting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    {minting ? 'Saving & Updating SHA-256 Hash…' : 'Save Changes & Sync QR Hash Live'}
                  </button>
                )}

                {/* Live Cryptographic & Audit Metadata Grid */}
                {verification && (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 pt-2 border-t border-slate-200 text-xs">
                    <div>
                      <dt className="text-slate-500">Registry Reference</dt>
                      <dd className="font-mono font-semibold text-navy tabular-nums mt-0.5" dir="ltr">
                        {verification.documentUid} · Rev v{verification.versionNumber}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Lifecycle Status</dt>
                      <dd className="font-semibold text-slate-900 mt-1 flex flex-wrap items-center gap-2">
                        <DocumentStatusBadge
                          recordKey={verification.documentUid}
                          status={verification.status}
                          size="md"
                        />
                        {verification.hasPkiSeal && (
                          <span className="text-xs font-medium text-slate-600">X.509 PKI Sealed</span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Issuing Facility</dt>
                      <dd className="font-medium text-slate-900 mt-0.5">
                        {verification.hospitalName || branding.hospitalName}
                        {verification.hospitalLicense ? ` (${verification.hospitalLicense})` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Author &amp; Co-Signer</dt>
                      <dd className="text-slate-900 mt-0.5">
                        {verification.authorName || 'Authorized Clinician'}
                        {verification.cosignedByName ? ` · Co-signed by ${verification.cosignedByName}` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Patient (Privacy Masked)</dt>
                      <dd className="text-slate-900 mt-0.5">
                        {verification.patientMasked}{' '}
                        <span className="text-slate-400">·</span>{' '}
                        <span className="font-mono tabular-nums" dir="ltr">
                          {verification.patientMrnMasked}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Audit Trail Verification Count</dt>
                      <dd className="font-mono tabular-nums text-slate-900 mt-0.5">
                        {verification.verificationCount ?? 1} check(s) · {verification.printCount} print(s)
                      </dd>
                    </div>
                    <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-slate-500">SHA-256 Content Digest</dt>
                        <button
                          type="button"
                          onClick={() => void handleCopy(verification.contentHash, 'hash')}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-clinical hover:underline cursor-pointer"
                        >
                          {copiedField === 'hash' ? (
                            <>
                              <Check className="w-3 h-3" /> Copied SHA-256
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> Copy Digest
                            </>
                          )}
                        </button>
                      </div>
                      <dd className="font-mono text-[11px] text-slate-700 break-all mt-1" dir="ltr">
                        {verification.contentHash}
                      </dd>
                    </div>
                  </dl>
                )}

                {onOpenFullVerifier && (
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFullVerifier(activeCode);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Public Verification Portal
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
