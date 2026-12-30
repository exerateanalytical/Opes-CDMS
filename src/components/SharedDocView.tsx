import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useState} from 'react';
import {CheckCircle2, Clock, FileCheck2, KeyRound, Lock, PenTool, Printer, ShieldCheck} from 'lucide-react';
import {ClinicalFormRenderer} from './ClinicalFormRenderer.tsx';
import {SignaturePadModal} from './SignaturePadModal.tsx';
import type {ApprovalStep, DocumentTemplate, HospitalBranding, PaperSize} from '../shared/types.ts';
import {WORKFLOW_STAGE_LABELS, normalizePaperSize, type WorkflowStage} from '../shared/types.ts';

interface SharedPayload {
  document: {
    uid: string;
    title: string;
    departmentCode: string;
    documentType: string;
    status: string;
    workflowStage: WorkflowStage;
    versionNumber: number;
    contentHash: string;
    verificationCode: string;
    formData: Record<string, unknown>;
    authorName: string;
    updatedAt: string;
  };
  template: {
    code: string;
    title: string;
    documentType: DocumentTemplate['documentType'];
    schemaJson: DocumentTemplate['schemaJson'];
    pageSize: PaperSize | 'Letter';
    orientation: 'PORTRAIT' | 'LANDSCAPE';
  } | null;
  branding: HospitalBranding;
  approvals: ApprovalStep[];
  shareMeta: {
    recipientLabel: string;
    recipientEmail?: string;
    allowSign?: boolean;
    allowDownload?: boolean;
    hasPasscode?: boolean;
    maxViews?: number | null;
    signedAt?: string | null;
    signerName?: string;
    signerTitle?: string;
    signerEmail?: string;
    signatureDataUrl?: string;
    signatureHash?: string;
    signerNote?: string;
    expiresAt: string;
    viewCount: number;
  };
}

export function SharedDocView({token}: {token: string}) {
  const {t} = useLanguage();
  const [data, setData] = useState<SharedPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [passcodeRequired, setPasscodeRequired] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [activePasscode, setActivePasscode] = useState('');
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [passcodeMeta, setPasscodeMeta] = useState<{recipientLabel?: string; expiresAt?: string} | null>(null);

  const [signerName, setSignerName] = useState('');
  const [signerTitle, setSignerTitle] = useState('');
  const [signerEmail, setSignerEmail] = useState('');
  const [signerNote, setSignerNote] = useState('');
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [padOpen, setPadOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);

  const loadShare = useCallback(async (passcodeOverride?: string) => {
    setLoading(true);
    setPasscodeError(null);
    const codeToUse = passcodeOverride ?? activePasscode;
    try {
      const headers: Record<string, string> = {};
      if (codeToUse) {
        headers['X-Share-Passcode'] = codeToUse;
      }
      const res = await fetch(`/api/v1/shared/${encodeURIComponent(token)}`, {headers});
      if (res.status === 401) {
        const body = (await res.json().catch(() => ({}))) as {
          code?: string;
          error?: string;
          recipientLabel?: string;
          expiresAt?: string;
        };
        if (body.code === 'PASSCODE_REQUIRED' || body.code === 'INVALID_PASSCODE') {
          setPasscodeRequired(true);
          setPasscodeMeta({recipientLabel: body.recipientLabel, expiresAt: body.expiresAt});
          if (body.code === 'INVALID_PASSCODE') {
            setPasscodeError(body.error ?? 'Incorrect passcode. Please try again.');
          }
          setError(null);
          return;
        }
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Unable to open shared document.');
      }
      const payload = (await res.json()) as SharedPayload;
      setPasscodeRequired(false);
      if (codeToUse) setActivePasscode(codeToUse);
      setData(payload);
      setSignerName((prev) => prev || payload.shareMeta.recipientLabel || '');
      setSignerEmail((prev) => prev || payload.shareMeta.recipientEmail || '');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid share link.');
    } finally {
      setLoading(false);
    }
  }, [token, activePasscode]);

  useEffect(() => {
    void loadShare('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleUnlockPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcodeInput.trim()) return;
    await loadShare(passcodeInput.trim());
  };

  const handleSubmitSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignError(null);
    if (!signerName.trim() || signerName.trim().length < 2) {
      setSignError('Enter your full legal name before submitting.');
      return;
    }
    if (!signatureDataUrl) {
      setSignError('Draw your signature using the signature pad first.');
      return;
    }
    if (!agreed) {
      setSignError('Confirm that you intend to apply a binding electronic signature.');
      return;
    }
    setSubmitting(true);
    try {
      const headers: Record<string, string> = {'Content-Type': 'application/json'};
      if (activePasscode) {
        headers['X-Share-Passcode'] = activePasscode;
      }
      const res = await fetch(`/api/v1/shared/${encodeURIComponent(token)}/sign`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          signerName: signerName.trim(),
          signerTitle: signerTitle.trim(),
          signerEmail: signerEmail.trim(),
          signatureDataUrl,
          signerNote: signerNote.trim(),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Unable to submit e-signature.');
      }
      await loadShare(activePasscode);
    } catch (err) {
      setSignError(err instanceof Error ? err.message : 'E-signature submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="workspace-glass-shell min-h-screen bg-white flex items-center justify-center p-6 text-sm text-slate-600">
        Loading verified shared document…
      </div>
    );
  }

  if (passcodeRequired) {
    return (
      <div className="workspace-glass-shell min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <form
          onSubmit={handleUnlockPasscode}
          className="max-w-md w-full rounded-md border border-slate-200 bg-white p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-md bg-navy/10 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5 text-navy" />
            </div>
            <div>
              <h1 className="text-base font-bold text-navy">Passcode Required</h1>
              <p className="text-xs text-slate-500">
                {passcodeMeta?.recipientLabel
                  ? `Shared with ${passcodeMeta.recipientLabel}`
                  : 'Protected clinical document link'}
                {passcodeMeta?.expiresAt
                  ? ` · Expires ${new Date(passcodeMeta.expiresAt).toLocaleDateString()}`
                  : ''}
              </p>
            </div>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Enter access passcode</span>
            <input
              type="password"
              required
              autoFocus
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="Provided separately by sender"
              className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm focus:border-navy focus:outline-none"
            />
          </label>
          {passcodeError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {passcodeError}
            </div>
          )}
          <button
            type="submit"
            disabled={!passcodeInput.trim()}
            className="w-full h-10 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
          >
            Unlock Shared Document
          </button>
        </form>
      </div>
    );
  }

  if (error || !data || !data.template) {
    return (
      <div className="workspace-glass-shell min-h-screen bg-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-md border border-slate-200 bg-white p-6 text-center space-y-3">
          <Lock className="w-6 h-6 text-navy mx-auto" />
          <h1 className="text-base font-bold text-navy">{t('wsx.sharedUnavailable')}</h1>
          <p className="text-xs text-slate-600">{error ?? 'This shared document could not be loaded.'}</p>
        </div>
      </div>
    );
  }

  const fakeTemplate: DocumentTemplate = {
    id: 0,
    code: data.template.code,
    title: data.template.title,
    departmentCode: data.document.departmentCode,
    documentType: data.template.documentType,
    category: 'Shared Copy',
    currentVersion: String(data.document.versionNumber),
    status: 'ACTIVE',
    requiresCosign: false,
    pageSize: data.template.pageSize,
    orientation: data.template.orientation,
    description: '',
    retentionYears: 10,
    schemaJson: data.template.schemaJson,
  };

  const canSignNow = Boolean(data.shareMeta.allowSign && !data.shareMeta.signedAt);
  const canDownload = data.shareMeta.allowDownload !== false;
  const isSigned = Boolean(data.shareMeta.signedAt);

  return (
    <div className="workspace-glass-shell min-h-screen bg-white">
      <header className="no-print glass-chrome sticky top-0 z-20 border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck className="w-5 h-5 text-teal-clinical shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-navy truncate">
              {isSigned
                ? `Counterparty E-Signed · ${data.document.uid}`
                : canSignNow
                  ? `Action Required: E-Signature Request · ${data.document.uid}`
                  : `Read-Only Shared Copy · ${data.document.uid}`}
            </div>
            <div className="text-xs text-slate-500 truncate">
              Shared with {data.shareMeta.recipientLabel} · Expires {new Date(data.shareMeta.expiresAt).toLocaleDateString()}
              {typeof data.shareMeta.maxViews === 'number' && data.shareMeta.maxViews > 0
                ? ` · View ${data.shareMeta.viewCount}/${data.shareMeta.maxViews}`
                : ''}
            </div>
          </div>
        </div>
        {canDownload ? (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer shrink-0"
          >
            <Printer className="w-3.5 h-3.5 text-white" />
            Print / Save PDF
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 shrink-0">
            <Lock className="w-3 h-3" />
            View Only
          </span>
        )}
      </header>

      <main className="max-w-5xl mx-auto p-4 sm:p-6 space-y-4">
        {data.approvals.length > 0 && (
          <div className="no-print rounded-md border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-navy">Internal Approval Status</span>
              <span className="text-xs font-semibold text-navy">
                {WORKFLOW_STAGE_LABELS[data.document.workflowStage] ?? data.document.workflowStage}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {data.approvals.map((step) => (
                <div key={step.id} className="rounded-sm border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-navy">{step.roleLabel}</span>
                    {step.status === 'APPROVED' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-clinical" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {step.status === 'PENDING' ? 'Pending review' : `${step.status} · ${step.approverName}`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Verified E-Signature Receipt */}
        {isSigned && (
          <section className="rounded-md border border-teal-clinical/40 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-teal-clinical" />
                <div>
                  <h2 className="text-sm font-bold text-navy">{t('wsx.sharedSigVerified')}</h2>
                  <p className="text-xs text-slate-500">
                    Recorded and cryptographically sealed into OPES CDMS audit ledger
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-semibold text-teal-clinical">
                Signed {new Date(data.shareMeta.signedAt!).toLocaleString()}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center text-xs">
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Signatory</div>
                <div className="font-semibold text-navy mt-0.5">{data.shareMeta.signerName}</div>
                {data.shareMeta.signerTitle && <div className="text-slate-600">{data.shareMeta.signerTitle}</div>}
                {data.shareMeta.signerEmail && <div className="text-slate-500">{data.shareMeta.signerEmail}</div>}
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Signature Verification Hash</div>
                <div className="font-mono text-xs text-slate-700 break-all mt-0.5">
                  {data.shareMeta.signatureHash}
                </div>
                {data.shareMeta.signerNote && (
                  <p className="text-xs text-slate-600 italic mt-1">&ldquo;{data.shareMeta.signerNote}&rdquo;</p>
                )}
              </div>
              <div className="flex justify-start sm:justify-end">
                {data.shareMeta.signatureDataUrl && (
                  <div className="rounded-sm border border-slate-200 bg-slate-50 px-3 py-2">
                    <img
                      src={data.shareMeta.signatureDataUrl}
                      alt={`Signature of ${data.shareMeta.signerName}`}
                      className="max-h-14 object-contain"
                    />
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Counterparty E-Signature Capture Form */}
        {canSignNow && (
          <form onSubmit={handleSubmitSignature} className="no-print rounded-md border border-navy bg-white p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <PenTool className="w-5 h-5 text-navy" />
                <div>
                  <h2 className="text-sm font-bold text-navy">{t('wsx.sharedSigTitle')}</h2>
                  <p className="text-xs text-slate-600">
                    Review the document below, draw your signature, and submit to execute your acceptance directly with OPES CDMS.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Full Legal Name *</span>
                <input
                  required
                  type="text"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  placeholder="e.g. Claire Bennett"
                  className="w-full rounded-sm border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Title / Position</span>
                <input
                  type="text"
                  value={signerTitle}
                  onChange={(e) => setSignerTitle(e.target.value)}
                  placeholder="e.g. Commercial Director / Candidate"
                  className="w-full rounded-sm border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Email Address</span>
                <input
                  type="email"
                  value={signerEmail}
                  onChange={(e) => setSignerEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full rounded-sm border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
                />
              </label>
              <label className="sm:col-span-3 space-y-1">
                <span className="font-semibold text-slate-700">Acceptance Remarks / Reference (optional)</span>
                <input
                  type="text"
                  value={signerNote}
                  onChange={(e) => setSignerNote(e.target.value)}
                  placeholder="e.g. Confirmed delivery window and pricing schedule"
                  className="w-full rounded-sm border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-sm border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-3">
                {signatureDataUrl ? (
                  <div className="rounded-sm border border-slate-300 bg-white px-3 py-1.5">
                    <img src={signatureDataUrl} alt="Drawn signature preview" className="max-h-12 object-contain" />
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">No signature drawn yet.</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPadOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer shrink-0"
              >
                <PenTool className="w-3.5 h-3.5 text-white" />
                {signatureDataUrl ? 'Redraw Signature' : 'Draw Signature'}
              </button>
            </div>

            <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I confirm that I have reviewed <strong>{data.document.title} ({data.document.uid})</strong> and intend for my drawn signature above to serve as a legally binding electronic signature.
              </span>
            </label>

            {signError && (
              <div className="rounded-sm border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {signError}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || !signatureDataUrl || !agreed || !signerName.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
              >
                <FileCheck2 className="w-4 h-4 text-white" />
                {submitting ? 'Sealing E-Signature…' : 'Submit Binding E-Signature'}
              </button>
            </div>
          </form>
        )}

        <ClinicalFormRenderer
          template={fakeTemplate}
          branding={data.branding}
          document={{
            id: 0,
            uid: data.document.uid,
            templateId: 0,
            templateCode: data.template.code,
            templateVersion: String(data.document.versionNumber),
            title: data.document.title,
            departmentCode: data.document.departmentCode,
            documentType: data.template.documentType,
            patientName: '',
            patientMrn: '',
            patientDob: '',
            encounterNumber: '',
            status: data.document.status as 'DRAFT' | 'IN_REVIEW' | 'FINALIZED' | 'PRINTED' | 'VOID',
            workflowStage: data.document.workflowStage,
            versionNumber: data.document.versionNumber,
            formData: data.document.formData,
            verificationCode: data.document.verificationCode,
            contentHash: data.document.contentHash,
            authorName: data.document.authorName,
            authorEmail: '',
            printCount: 0,
            createdAt: data.document.updatedAt,
            updatedAt: data.document.updatedAt,
          }}
          formData={data.document.formData}
          mode="fill"
          paperSize={normalizePaperSize(data.template.pageSize)}
          readOnly
          onFieldChange={() => {}}
        />

        <footer className="text-center text-xs text-slate-500 py-2 font-mono">
          SHA-256: {data.document.contentHash} · Powered by OPES CDMS
        </footer>
      </main>

      {padOpen && (
        <SignaturePadModal
          title="Counterparty Electronic Signature"
          subtitle="Draw your signature using your mouse, trackpad, finger, or stylus."
          onSave={(url) => {
            setSignatureDataUrl(url);
            setPadOpen(false);
          }}
          onClose={() => setPadOpen(false)}
        />
      )}
    </div>
  );
}
