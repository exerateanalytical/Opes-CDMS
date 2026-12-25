import {useEffect, useRef, useState} from 'react';
import {CheckCircle2, FileSignature, Loader2, ShieldCheck, Search} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext.tsx';

interface PublicEnvelopeInfo {
  envelopeCode: string;
  title: string;
  targetUid: string;
  message: string;
  status: string;
  requireOtp: boolean;
  signerName: string;
  signerRole: string;
  signerStatus: string;
  signedAt: string | null;
}

export function PublicSignEnvelopeView({token}: {token: string}) {
  const {t, dir} = useLanguage();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [envelope, setEnvelope] = useState<PublicEnvelopeInfo | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [typedName, setTypedName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    setLoading(true);
    void fetch(`/api/v1/public/sign/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {envelope?: PublicEnvelopeInfo; error?: string};
        if (!res.ok || !data.envelope) {
          setError(data.error || t('ver.notFound'));
          return;
        }
        setEnvelope(data.envelope);
        setTypedName(data.envelope.signerName);
        if (data.envelope.signerStatus === 'SIGNED') setDone(true);
      })
      .catch(() => setError(t('ver.offline')))
      .finally(() => setLoading(false));
  }, [token, t]);

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.strokeStyle = '#0F2942';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    drawingRef.current = true;
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleSubmit = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pixels = ctx?.getImageData(0, 0, canvas.width, canvas.height).data;
    const hasInk = pixels ? pixels.some((v, idx) => idx % 4 === 3 && v > 0) : false;
    if (!hasInk && typedName.trim() && ctx) {
      ctx.font = 'italic 30px Georgia, serif';
      ctx.fillStyle = '#0F2942';
      ctx.fillText(typedName.trim(), 24, 72);
    }
    const signatureDataUrl = canvas.toDataURL('image/png');
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/public/sign/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({signatureDataUrl, otpCode: otpCode.trim() || undefined}),
      });
      const data = (await res.json().catch(() => ({}))) as {error?: string};
      if (!res.ok) {
        setError(data.error || t('copy.sendError'));
        return;
      }
      setDone(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div dir={dir} className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-md p-6 space-y-5">
        <div className="flex items-center gap-3 border-b border-slate-200 pb-4">
          <FileSignature className="w-7 h-7 text-indigo-600 shrink-0" />
          <div>
            <h1 className="text-base font-bold text-[#0F2942]">{t('sig.envTitle')}</h1>
            <p className="text-xs text-slate-500">{t('sig.envSub')}</p>
          </div>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#0F2942]" />
            {t('sig.envLoading')}
          </div>
        ) : error && !envelope ? (
          <div className="rounded-md bg-red-50 border border-red-200 p-4 text-xs text-red-700">{error}</div>
        ) : done ? (
          <div className="py-8 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-[#0D8A72] mx-auto" />
            <h2 className="text-base font-bold text-[#0F2942]">{t('sig.envDone')}</h2>
            <p className="text-xs text-slate-600">
              {t('sig.envDoneBody', {
                name: envelope?.signerName ?? '',
                code: envelope?.envelopeCode ?? '',
              })}
            </p>
          </div>
        ) : (
          envelope && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 text-xs space-y-1">
                <div className="font-mono text-xs font-bold text-[#0F2942]" dir="ltr">
                  {envelope.envelopeCode} · {envelope.targetUid}
                </div>
                <div className="text-sm font-bold text-slate-900">{envelope.title}</div>
                {envelope.message && <p className="text-slate-600">{envelope.message}</p>}
                <div className="text-xs text-slate-500 pt-1">
                  {t('sig.envSigner')} <strong>{envelope.signerName}</strong> ({envelope.signerRole})
                </div>
              </div>

              {envelope.requireOtp && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#0F2942]">{t('sig.envOtp')}</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder={t('sig.envOtpPh')}
                    className="w-full text-xs border border-slate-300 rounded-sm px-3 py-2 font-mono focus:border-[#0F2942] focus:outline-none text-start"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#0F2942]">{t('sig.envFullName')}</label>
                <input
                  type="text"
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-sm px-3 py-2 focus:border-[#0F2942] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#0F2942]">{t('sig.envDrawLabel')}</label>
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="text-xs font-semibold text-slate-500 hover:text-[#0F2942] cursor-pointer"
                  >
                    {t('sig.envClear')}
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={520}
                  height={120}
                  onPointerDown={startDraw}
                  onPointerMove={moveDraw}
                  onPointerUp={endDraw}
                  onPointerLeave={endDraw}
                  className="w-full border border-slate-300 rounded-sm bg-white touch-none cursor-crosshair"
                />
              </div>

              {error && (
                <div className="rounded-sm bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{error}</div>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-sm bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {t('sig.envApply')}
              </button>
            </div>
          )
        )}
      </div>
    </div>
  );
}

export function PublicRoiPortalView({
  embedded = false,
  onBackHome,
}: {
  embedded?: boolean;
  onBackHome?: () => void;
} = {}) {
  const {t, dir} = useLanguage();
  const [mode, setMode] = useState<'SUBMIT' | 'TRACK'>('SUBMIT');
  const [requesterName, setRequesterName] = useState('');
  const [requesterEmail, setRequesterEmail] = useState('');
  const [requesterPhone, setRequesterPhone] = useState('');
  const [relationship, setRelationship] = useState('SELF');
  const [patientMrn, setPatientMrn] = useState('');
  const [patientName, setPatientName] = useState('');
  const [patientDob, setPatientDob] = useState('');
  const [purpose, setPurpose] = useState('PERSONAL_COPY');
  const [dateRange, setDateRange] = useState('');
  const [deliveryFormat, setDeliveryFormat] = useState('ENCRYPTED_PDF');
  const [submitting, setSubmitting] = useState(false);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [trackCode, setTrackCode] = useState('');
  const [trackEmail, setTrackEmail] = useState('');
  const [trackResult, setTrackResult] = useState<{
    requestCode: string;
    status: string;
    patientMrn: string;
    deliveryFormat: string;
    reviewerNotes: string;
    fulfilledReleaseCode: string;
    updatedAt: string;
  } | null>(null);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/public/roi-requests', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          requesterName,
          requesterEmail,
          requesterPhone,
          relationship,
          patientMrn,
          patientName,
          patientDob,
          purpose,
          dateRange,
          deliveryFormat,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {request?: {requestCode: string}; error?: string};
      if (!res.ok || !data.request) {
        setError(data.error || t('copy.sendError'));
        return;
      }
      setSubmittedCode(data.request.requestCode);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setTrackResult(null);
    try {
      const res = await fetch(
        `/api/v1/public/roi-requests/status?code=${encodeURIComponent(trackCode)}&email=${encodeURIComponent(trackEmail)}`,
      );
      const data = (await res.json().catch(() => ({}))) as {request?: typeof trackResult; error?: string};
      if (!res.ok || !data.request) {
        setError(data.error || t('ver.notFound'));
        return;
      }
      setTrackResult(data.request);
    } finally {
      setSubmitting(false);
    }
  };

  const card = (
    <div dir={dir} className="w-full max-w-xl mx-auto bg-white border border-slate-200 rounded-md p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
        <div>
          <h1 className="font-display text-lg font-bold text-[#0F2942]">{t('roi.title')}</h1>
          <p className="text-xs text-slate-500">{t('roi.sub')}</p>
        </div>
        {!embedded && (
          onBackHome ? (
            <button
              type="button"
              onClick={onBackHome}
              className="text-xs font-semibold text-[#0F2942] underline underline-offset-2 hover:text-[#0F6B66] cursor-pointer"
            >
              {t('roi.backHome')}
            </button>
          ) : (
            <a
              href="/"
              className="text-xs font-semibold text-[#0F2942] underline underline-offset-2 hover:text-[#0F6B66]"
            >
              {t('roi.backHome')}
            </a>
          )
        )}
      </div>

      <div className="flex gap-1 bg-slate-100 p-1 rounded-sm">
        {(['SUBMIT', 'TRACK'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={`flex-1 min-h-[38px] text-xs font-semibold rounded-sm cursor-pointer ${
              mode === m ? 'bg-[#0F2942] text-white' : 'text-slate-600 hover:text-[#0F2942]'
            }`}
          >
            {m === 'SUBMIT' ? t('roi.tabSubmit') : t('roi.tabTrack')}
          </button>
        ))}
      </div>

      {mode === 'SUBMIT' ? (
        submittedCode ? (
          <div className="py-6 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-[#0D8A72] mx-auto" />
            <h2 className="text-base font-bold text-[#0F2942]">{t('roi.submitted')}</h2>
            <p className="text-xs text-slate-600">{t('roi.saveCode')}</p>
            <div dir="ltr" className="font-mono text-lg font-bold text-[#0F2942] bg-slate-50 border border-slate-200 rounded-md py-2">
              {submittedCode}
            </div>
            <button
              type="button"
              onClick={() => {
                setTrackCode(submittedCode);
                setTrackEmail(requesterEmail);
                setSubmittedCode(null);
                setMode('TRACK');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#0F2942] text-xs font-semibold text-white cursor-pointer"
            >
              {t('roi.trackThis')}
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmitRequest(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <input required value={requesterName} onChange={(e) => setRequesterName(e.target.value)} placeholder={t('roi.yourName')} className="border border-slate-300 rounded-sm px-3 py-2" />
            <input required type="email" dir="ltr" value={requesterEmail} onChange={(e) => setRequesterEmail(e.target.value)} placeholder={t('roi.yourEmail')} className="border border-slate-300 rounded-sm px-3 py-2 text-start" />
            <input dir="ltr" value={requesterPhone} onChange={(e) => setRequesterPhone(e.target.value)} placeholder={t('roi.phone')} className="border border-slate-300 rounded-sm px-3 py-2 text-start" />
            <select value={relationship} onChange={(e) => setRelationship(e.target.value)} className="border border-slate-300 rounded-sm px-3 py-2 bg-white">
              <option value="SELF">{t('roi.relSelf')}</option>
              <option value="LEGAL_GUARDIAN">{t('roi.relGuardian')}</option>
              <option value="ATTORNEY">{t('roi.relAttorney')}</option>
              <option value="INSURER">{t('roi.relInsurer')}</option>
              <option value="REFERRING_PROVIDER">{t('roi.relProvider')}</option>
            </select>
            <input required dir="ltr" value={patientMrn} onChange={(e) => setPatientMrn(e.target.value)} placeholder={t('roi.patientMrn')} className="border border-slate-300 rounded-sm px-3 py-2 font-mono text-start" />
            <input required value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder={t('roi.patientName')} className="border border-slate-300 rounded-sm px-3 py-2" />
            <input dir="ltr" value={patientDob} onChange={(e) => setPatientDob(e.target.value)} placeholder={t('roi.patientDob')} className="border border-slate-300 rounded-sm px-3 py-2 text-start" />
            <input dir="ltr" value={dateRange} onChange={(e) => setDateRange(e.target.value)} placeholder={t('roi.dateRange')} className="border border-slate-300 rounded-sm px-3 py-2 text-start" />
            <select value={purpose} onChange={(e) => setPurpose(e.target.value)} className="border border-slate-300 rounded-sm px-3 py-2 bg-white">
              <option value="PERSONAL_COPY">{t('roi.purpPersonal')}</option>
              <option value="CONTINUITY_OF_CARE">{t('roi.purpContinuity')}</option>
              <option value="LEGAL_REVIEW">{t('roi.purpLegal')}</option>
              <option value="INSURANCE_CLAIM">{t('roi.purpInsurance')}</option>
            </select>
            <select value={deliveryFormat} onChange={(e) => setDeliveryFormat(e.target.value)} className="border border-slate-300 rounded-sm px-3 py-2 bg-white">
              <option value="ENCRYPTED_PDF">{t('roi.fmtPdf')}</option>
              <option value="SECURE_LINK">{t('roi.fmtLink')}</option>
              <option value="PAPER_PICKUP">{t('roi.fmtPaper')}</option>
            </select>
            {error && <div className="sm:col-span-2 text-red-700 bg-red-50 border border-red-200 rounded-sm p-2">{error}</div>}
            <button
              type="submit"
              disabled={submitting}
              className="sm:col-span-2 min-h-[44px] bg-[#0F2942] text-white font-semibold rounded-sm hover:bg-[#173A5C] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? t('roi.submitting') : t('roi.submitBtn')}
            </button>
          </form>
        )
      ) : (
        <form onSubmit={(e) => void handleTrack(e)} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required dir="ltr" value={trackCode} onChange={(e) => setTrackCode(e.target.value)} placeholder={t('roi.trackCodePh')} className="border border-slate-300 rounded-sm px-3 py-2 font-mono text-start" />
            <input required type="email" dir="ltr" value={trackEmail} onChange={(e) => setTrackEmail(e.target.value)} placeholder={t('roi.trackEmailPh')} className="border border-slate-300 rounded-sm px-3 py-2 text-start" />
          </div>
          <button type="submit" disabled={submitting} className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-[#0F2942] text-white font-semibold rounded-sm cursor-pointer">
            <Search className="w-4 h-4" />
            {submitting ? t('roi.checking') : t('roi.checkStatus')}
          </button>
          {error && <div className="text-red-700 bg-red-50 border border-red-200 rounded-sm p-2">{error}</div>}
          {trackResult && (
            <div className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-1.5">
              <div className="flex justify-between font-mono font-bold text-[#0F2942]" dir="ltr">
                <span>{trackResult.requestCode}</span>
                <span>{trackResult.status.replace(/_/g, ' ')}</span>
              </div>
              <div className="text-slate-600">
                MRN: <span dir="ltr" className="font-mono">{trackResult.patientMrn}</span> · {trackResult.deliveryFormat}
              </div>
              {trackResult.fulfilledReleaseCode && (
                <div className="font-mono text-[#0D8A72] font-semibold">
                  {t('roi.releaseCode')} <span dir="ltr">{trackResult.fulfilledReleaseCode}</span>
                </div>
              )}
              {trackResult.reviewerNotes && <div className="text-slate-700">{trackResult.reviewerNotes}</div>}
            </div>
          )}
        </form>
      )}
    </div>
  );

  if (embedded) {
    return <div className="px-4 sm:px-6 py-8 sm:py-12">{card}</div>;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      {card}
    </div>
  );
}
