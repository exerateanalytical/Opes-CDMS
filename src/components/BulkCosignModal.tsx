import {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eraser,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  PenLine,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {getRoleLabel} from '../shared/permissions.ts';
import type {DocumentInstance, UserProfile} from '../shared/types.ts';
import {DocumentStatusBadge} from './DocumentStatusBadge.tsx';

export interface BulkCosignBatchResult {
  batchId: string;
  method: 'PIN' | 'ESIGNATURE' | 'SAVED_ESIGNATURE';
  signatureSha256: string;
  summary: {
    requested: number;
    signedAndLocked: number;
    signedOnly: number;
    skipped: number;
    failed: number;
  };
  results: Array<{
    id: number;
    uid?: string;
    title?: string;
    status: 'signed_and_locked' | 'signed_only' | 'skipped' | 'failed';
    reason?: string;
  }>;
}

interface BulkCosignModalProps {
  documents: DocumentInstance[];
  currentUser: UserProfile | null;
  onClose: () => void;
  onCompleted: (result: BulkCosignBatchResult) => void;
}

interface StrokePoint {
  x: number;
  y: number;
}

interface Stroke {
  color: string;
  width: number;
  points: StrokePoint[];
}

const SAFE_SAVED_SIG_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

function trimCanvasToPng(source: HTMLCanvasElement): string {
  const ctx = source.getContext('2d');
  if (!ctx) return source.toDataURL('image/png');
  const {width, height} = source;
  const data = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        found = true;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!found) return '';

  const pad = 12;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(width - sx, maxX - minX + pad * 2);
  const sh = Math.min(height - sy, maxY - minY + pad * 2);

  const out = document.createElement('canvas');
  out.width = Math.max(1, sw);
  out.height = Math.max(1, sh);
  const outCtx = out.getContext('2d');
  if (!outCtx) return source.toDataURL('image/png');
  outCtx.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
  return out.toDataURL('image/png');
}

export function BulkCosignModal({
  documents,
  currentUser,
  onClose,
  onCompleted,
}: BulkCosignModalProps) {
  const hasPin = Boolean(currentUser?.hasPin);
  const hasSavedSig = Boolean(
    currentUser?.signatureDataUrl && SAFE_SAVED_SIG_RE.test(currentUser.signatureDataUrl.trim()),
  );

  const [authMethod, setAuthMethod] = useState<'PIN' | 'ESIGNATURE'>(hasPin ? 'PIN' : 'ESIGNATURE');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [useSavedSig, setUseSavedSig] = useState<boolean>(hasSavedSig);
  const [lockDocuments, setLockDocuments] = useState(true);
  const [note, setNote] = useState('');
  const [attestationAccepted, setAttestationAccepted] = useState(false);
  const [showDocList, setShowDocList] = useState(documents.length <= 5);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<BulkCosignBatchResult | null>(null);

  // Canvas signature pad state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [inkColor, setInkColor] = useState('#0F2942');

  const unlockableCount = useMemo(
    () => documents.filter((d) => d.status !== 'FINALIZED' && !d.lockedAt).length,
    [documents],
  );
  const alreadyFinalizedCount = documents.length - unlockableCount;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const redrawCanvas = (allStrokes: Stroke[], currentStroke?: Stroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const list = currentStroke ? [...allStrokes, currentStroke] : allStrokes;
    for (const stroke of list) {
      if (stroke.points.length === 0) continue;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (stroke.points.length === 1) {
        const pt = stroke.points[0];
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, stroke.width / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length - 1; i += 1) {
          const midX = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
          const midY = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
          ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, midX, midY);
        }
        const last = stroke.points[stroke.points.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  useEffect(() => {
    if (authMethod === 'ESIGNATURE' && !useSavedSig) {
      redrawCanvas(strokes);
    }
  }, [authMethod, useSavedSig, strokes]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const stroke: Stroke = {color: inkColor, width: 2.5, points: [pt]};
    activeStrokeRef.current = stroke;
    redrawCanvas(strokes, stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    const pt = getCanvasPoint(e);
    if (!pt) return;
    activeStrokeRef.current.points.push(pt);
    redrawCanvas(strokes, activeStrokeRef.current);
  };

  const finishPointerStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished && finished.points.length > 0) {
      setStrokes((prev) => [...prev, finished]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || documents.length === 0) return;
    setError('');

    if (!attestationAccepted) {
      setError('Confirm the legal attestation statement before signing.');
      return;
    }

    const payload: Record<string, unknown> = {
      documentIds: documents.map((d) => d.id),
      authMethod,
      lockDocuments,
      attestationAccepted: true,
      ...(note.trim() ? {note: note.trim()} : {}),
    };

    if (authMethod === 'PIN') {
      const cleanPin = pin.trim();
      if (!/^\d{4,6}$/.test(cleanPin)) {
        setError('Enter your 4–6 digit numeric signing PIN.');
        return;
      }
      payload['pin'] = cleanPin;
    } else if (useSavedSig && hasSavedSig) {
      payload['useSavedSignature'] = true;
    } else {
      const canvas = canvasRef.current;
      const dataUrl = canvas ? trimCanvasToPng(canvas) : '';
      if (!dataUrl || strokes.length === 0) {
        setError('Draw your electronic signature on the pad before submitting.');
        return;
      }
      payload['signatureDataUrl'] = dataUrl;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/v1/documents/bulk-cosign', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as Partial<BulkCosignBatchResult> & {
        error?: string;
      };
      // Always clear raw PIN from memory immediately after submitting
      setPin('');
      if (!res.ok) {
        setError(json.error || `Bulk co-signature failed (HTTP ${res.status}).`);
        return;
      }
      const batchResult = json as BulkCosignBatchResult;
      setReceipt(batchResult);
      onCompleted(batchResult);
    } catch (err) {
      setPin('');
      setError(err instanceof Error ? err.message : 'Network error while signing documents.');
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit =
    attestationAccepted &&
    !submitting &&
    (authMethod === 'PIN'
      ? /^\d{4,6}$/.test(pin.trim())
      : (useSavedSig && hasSavedSig) || strokes.length > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-label="Bulk co-signature and lock authentication"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="mobile-sheet-enter w-full max-w-2xl max-h-[92dvh] sm:max-h-[92vh] bg-white rounded-t-3xl sm:rounded-lg border-t sm:border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-slate-50/80 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-slate-300" />
        </div>
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl sm:rounded-md bg-navy flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-navy leading-tight">
                {receipt
                  ? 'Bulk Co-Signature Receipt'
                  : `Authenticate, Co-Sign${lockDocuments ? ' & Lock' : ''} (${documents.length})`}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 truncate">
                {currentUser?.displayName || 'Attending Clinician'} ·{' '}
                {getRoleLabel(currentUser?.role)}
                {currentUser?.licenseNumber ? ` · Lic. ${currentUser.licenseNumber}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close bulk co-signature dialog"
            className="inline-flex items-center justify-center w-11 h-11 sm:w-auto sm:h-auto -me-2 -mt-1 sm:m-0 sm:p-1.5 rounded-xl sm:rounded-md text-slate-500 hover:text-navy hover:bg-slate-200/70 disabled:opacity-40 active:scale-[0.94] transition-transform cursor-pointer shrink-0"
          >
            <X className="w-5 h-5 sm:w-4 sm:h-4" />
          </button>
        </div>

        {/* Completed Batch Receipt View */}
        {receipt ? (
          <>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              <div
                className={`p-3.5 rounded-md border flex items-start gap-2.5 ${
                  receipt.summary.failed === 0
                    ? 'border-teal-200 bg-teal-50 text-teal-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {receipt.summary.failed === 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                )}
                <div className="text-xs space-y-1 min-w-0">
                  <div className="font-bold">
                    Batch {receipt.batchId} recorded in SHA-256 audit ledger
                  </div>
                  <div className="font-mono text-[11px] opacity-80 break-all">
                    Method:{' '}
                    {receipt.method === 'PIN'
                      ? 'Authenticated Signing PIN'
                      : receipt.method === 'SAVED_ESIGNATURE'
                        ? 'Saved Profile E-Signature'
                        : 'Live Drawn E-Signature'}{' '}
                    · Digest: {receipt.signatureSha256.slice(0, 20)}…
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="border border-teal-200 bg-teal-50/50 rounded-md p-3">
                  <div className="text-[11px] font-semibold text-teal-800">Signed &amp; Locked</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-teal-900 mt-0.5">
                    {receipt.summary.signedAndLocked}
                  </div>
                </div>
                <div className="border border-slate-200 bg-slate-50/70 rounded-md p-3">
                  <div className="text-[11px] font-semibold text-slate-600">Co-Signed Only</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-navy mt-0.5">
                    {receipt.summary.signedOnly}
                  </div>
                </div>
                <div className="border border-slate-200 bg-white rounded-md p-3">
                  <div className="text-[11px] font-semibold text-slate-500">Skipped</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-slate-700 mt-0.5">
                    {receipt.summary.skipped}
                  </div>
                </div>
                <div className="border border-red-200 bg-red-50/40 rounded-md p-3">
                  <div className="text-[11px] font-semibold text-red-700">Failed</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-red-800 mt-0.5">
                    {receipt.summary.failed}
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {receipt.results.map((item) => (
                  <div
                    key={item.id}
                    className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {item.title || `Document #${item.id}`}
                      </div>
                      {item.uid && (
                        <div className="text-[11px] font-mono text-slate-500">{item.uid}</div>
                      )}
                      {item.reason && (
                        <div className="text-[11px] text-slate-600 mt-0.5">{item.reason}</div>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-sm text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        item.status === 'signed_and_locked'
                          ? 'bg-teal-100 text-teal-900'
                          : item.status === 'signed_only'
                            ? 'bg-slate-200 text-navy'
                            : item.status === 'skipped'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {item.status === 'signed_and_locked'
                        ? 'Signed & Locked'
                        : item.status === 'signed_only'
                          ? 'Co-Signed'
                          : item.status === 'skipped'
                            ? 'Skipped'
                            : 'Failed'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-4 sm:px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl sm:rounded-md bg-navy text-sm sm:text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                Done
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Collapsible Batch Summary */}
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowDocList((v) => !v)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 flex items-center justify-between gap-2 text-left text-xs font-semibold text-navy cursor-pointer hover:bg-slate-100/80"
                >
                  <span>
                    Selected Documents ({documents.length}):{' '}
                    <span className="font-normal text-slate-600">
                      {lockDocuments
                        ? `${unlockableCount} will finalize & lock${
                            alreadyFinalizedCount > 0 ? `, ${alreadyFinalizedCount} co-sign only` : ''
                          }`
                        : `${documents.length} will receive co-signature only`}
                    </span>
                  </span>
                  {showDocList ? (
                    <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                </button>
                {showDocList && (
                  <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto bg-white">
                    {documents.map((doc) => {
                      const willLock =
                        lockDocuments && doc.status !== 'FINALIZED' && !doc.lockedAt;
                      return (
                        <div
                          key={doc.id}
                          className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{doc.title}</div>
                            <div className="text-[11px] font-mono text-slate-500 truncate">
                              {doc.uid} · {doc.patientName || 'Institutional Record'} ·{' '}
                              {doc.departmentCode}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <DocumentStatusBadge recordKey={doc.id} status={doc.status} />
                            <span
                              className={`text-[11px] font-semibold whitespace-nowrap ${
                                willLock ? 'text-teal-700' : 'text-navy'
                              }`}
                            >
                              {willLock ? 'Sign + Lock' : 'Co-Sign'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Lock Toggle */}
              <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lockDocuments}
                  onChange={(e) => setLockDocuments(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-teal-clinical cursor-pointer shrink-0"
                />
                <div className="text-xs">
                  <div className="font-semibold text-navy flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-700" />
                    Sign &amp; cryptographically lock pending records (Finalize)
                  </div>
                  <p className="text-slate-500 mt-0.5">
                    Advances unlocked charts to <strong>FINALIZED</strong>, computes a SHA-256
                    content seal, and records a locked version snapshot. Further changes require an
                    amendment addendum.
                  </p>
                </div>
              </label>

              {/* Auth Method Tabs */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Authentication method">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMethod === 'PIN'}
                    onClick={() => {
                      setAuthMethod('PIN');
                      setError('');
                    }}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                      authMethod === 'PIN'
                        ? 'bg-navy border-navy text-white'
                        : 'bg-white border-slate-200 text-navy hover:bg-slate-50'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Authenticated PIN
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMethod === 'ESIGNATURE'}
                    onClick={() => {
                      setAuthMethod('ESIGNATURE');
                      setError('');
                    }}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                      authMethod === 'ESIGNATURE'
                        ? 'bg-navy border-navy text-white'
                        : 'bg-white border-slate-200 text-navy hover:bg-slate-50'
                    }`}
                  >
                    <PenLine className="w-3.5 h-3.5" />
                    E-Signature
                  </button>
                </div>

                {authMethod === 'PIN' ? (
                  <div className="p-3.5 rounded-md border border-slate-200 bg-slate-50/50 space-y-2.5">
                    {!hasPin && (
                      <div className="p-2.5 rounded-sm border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-center justify-between gap-2">
                        <span>
                          No signing PIN is configured on your account yet. Set one in Account
                          Settings or sign with an E-Signature.
                        </span>
                        <button
                          type="button"
                          onClick={() => setAuthMethod('ESIGNATURE')}
                          className="font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Use E-Signature
                        </button>
                      </div>
                    )}
                    <label htmlFor="bulk-cosign-pin" className="block text-xs font-semibold text-navy">
                      Enter your 4–6 digit Ward / Signing PIN
                    </label>
                    <div className="relative max-w-xs">
                      <input
                        id="bulk-cosign-pin"
                        type={showPin ? 'text' : 'password'}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={6}
                        value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="••••"
                        className="w-full h-10 pl-3 pr-9 rounded-md border border-slate-300 bg-white font-mono text-base tracking-[0.35em] text-navy placeholder:text-slate-300 focus:border-navy focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPin((v) => !v)}
                        aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy cursor-pointer"
                      >
                        {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Verified server-side with salted scrypt hash. Never stored or logged.
                    </p>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-md border border-slate-200 bg-slate-50/50 space-y-3">
                    {hasSavedSig && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => setUseSavedSig(true)}
                          className={`px-2.5 py-1.5 rounded-sm border font-semibold cursor-pointer ${
                            useSavedSig
                              ? 'bg-navy border-navy text-white'
                              : 'bg-white border-slate-300 text-navy hover:bg-slate-100'
                          }`}
                        >
                          Use Saved Signature
                        </button>
                        <button
                          type="button"
                          onClick={() => setUseSavedSig(false)}
                          className={`px-2.5 py-1.5 rounded-sm border font-semibold cursor-pointer ${
                            !useSavedSig
                              ? 'bg-navy border-navy text-white'
                              : 'bg-white border-slate-300 text-navy hover:bg-slate-100'
                          }`}
                        >
                          Draw New Signature
                        </button>
                      </div>
                    )}

                    {useSavedSig && hasSavedSig ? (
                      <div className="border border-slate-200 rounded-md bg-white p-4 flex flex-col items-center justify-center gap-2">
                        <img
                          src={currentUser!.signatureDataUrl}
                          alt="Saved clinician e-signature"
                          className="max-h-24 max-w-full object-contain"
                        />
                        <span className="text-[11px] text-slate-500">
                          Applying saved profile signature for {currentUser?.displayName}
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-navy">Draw signature below</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setInkColor('#0F2942')}
                              aria-label="Navy ink"
                              className={`w-4 h-4 rounded-full bg-[#0F2942] border-2 cursor-pointer ${
                                inkColor === '#0F2942' ? 'border-teal-600 scale-110' : 'border-white'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => setInkColor('#111827')}
                              aria-label="Black ink"
                              className={`w-4 h-4 rounded-full bg-[#111827] border-2 cursor-pointer ${
                                inkColor === '#111827' ? 'border-teal-600 scale-110' : 'border-white'
                              }`}
                            />
                            <button
                              type="button"
                              disabled={strokes.length === 0}
                              onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-slate-300 bg-white text-[11px] font-semibold text-navy hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Undo
                            </button>
                            <button
                              type="button"
                              disabled={strokes.length === 0}
                              onClick={() => setStrokes([])}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-slate-300 bg-white text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                            >
                              <Eraser className="w-3 h-3" />
                              Clear
                            </button>
                          </div>
                        </div>
                        <div className="relative rounded-md border border-slate-300 bg-white overflow-hidden">
                          <canvas
                            ref={canvasRef}
                            width={560}
                            height={150}
                            onPointerDown={handlePointerDown}
                            onPointerMove={handlePointerMove}
                            onPointerUp={finishPointerStroke}
                            onPointerCancel={finishPointerStroke}
                            onPointerLeave={finishPointerStroke}
                            className="w-full h-[140px] touch-none cursor-crosshair block"
                          />
                          {strokes.length === 0 && (
                            <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                              Sign here with mouse, trackpad, stylus, or finger
                            </div>
                          )}
                          <div className="pointer-events-none absolute left-6 right-6 bottom-5 border-b border-dashed border-slate-300" />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Optional Attestation Note */}
              <div className="space-y-1">
                <label htmlFor="bulk-cosign-note" className="block text-xs font-semibold text-navy">
                  Optional Attestation Note
                </label>
                <input
                  id="bulk-cosign-note"
                  type="text"
                  maxLength={400}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g., Reviewed findings & orders with resident team on ward rounds"
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                />
              </div>

              {/* Mandatory Legal Attestation */}
              <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-300 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={attestationAccepted}
                  onChange={(e) => setAttestationAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-navy cursor-pointer shrink-0"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  I confirm that I have reviewed all <strong>{documents.length}</strong> selected
                  clinical document{documents.length === 1 ? '' : 's'} and intend my{' '}
                  <strong>{authMethod === 'PIN' ? 'authenticated PIN' : 'electronic signature'}</strong>{' '}
                  to constitute a legally binding attending co-signature
                  {lockDocuments ? ' and cryptographic record lock' : ''}.
                </span>
              </label>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-3 rounded-md border border-red-200 bg-red-50 text-xs text-red-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl sm:rounded-md border border-slate-300 bg-white text-sm sm:text-xs font-semibold text-navy hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl sm:rounded-md bg-teal-clinical text-sm sm:text-xs font-semibold text-white hover:bg-[#0A705C] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                )}
                {submitting
                  ? 'Signing & Locking…'
                  : lockDocuments
                    ? `Co-Sign & Lock (${documents.length})`
                    : `Co-Sign Batch (${documents.length})`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
