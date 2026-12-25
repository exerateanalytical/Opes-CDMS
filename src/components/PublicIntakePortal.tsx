import {useEffect, useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, Eraser, Globe, ShieldCheck} from 'lucide-react';
import {
  FORM_LANGUAGES,
  isRtlLanguage,
  translateClinicalText,
  type FormLanguageCode,
} from '../shared/form-languages.ts';
import type {TemplateSchema} from '../shared/types.ts';
import {OpesBrandLockup} from './OpesBrandMark.tsx';

interface PublicIntakeData {
  session: {
    id: number;
    token: string;
    title: string;
    templateCode: string;
    departmentCode: string;
    campusName: string;
  };
  template: {
    code: string;
    title: string;
    departmentCode: string;
    description: string;
    schemaJson: TemplateSchema;
  };
}

interface PublicIntakePortalProps {
  token: string;
  onBackHome: () => void;
}

export function PublicIntakePortal({token, onBackHome}: PublicIntakePortalProps) {
  const [data, setData] = useState<PublicIntakeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<FormLanguageCode>('en');
  const [patientName, setPatientName] = useState('');
  const [patientDob, setPatientDob] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [formData, setFormData] = useState<Record<string, unknown>>({});
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{confirmationCode: string; patientName: string; createdAt: string} | null>(
    null,
  );

  // Touch/mouse signature canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasSigned, setHasSigned] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/v1/public/intake/${encodeURIComponent(token)}`)
      .then(async (r) => {
        if (!r.ok) {
          const j = (await r.json().catch(() => ({}))) as {error?: string};
          throw new Error(j.error || 'This pre-check-in link is inactive or expired.');
        }
        return (await r.json()) as PublicIntakeData;
      })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load intake form.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return {x: 0, y: 0};
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = '#0F2942';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    setHasSigned(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSigned(false);
  };

  const t = (text: string) => translateClinicalText(text, lang);
  const rtl = isRtlLanguage(lang);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim()) {
      setError('Please enter your full name before submitting.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const signatureDataUrl = hasSigned && canvasRef.current ? canvasRef.current.toDataURL('image/png') : '';
      const res = await fetch(`/api/v1/public/intake/${encodeURIComponent(token)}/submit`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          language: lang,
          patientName: patientName.trim(),
          patientPhone: patientPhone.trim(),
          patientDob: patientDob.trim(),
          formData,
          signatureDataUrl,
        }),
      });
      const json = (await res.json()) as {
        receipt?: {confirmationCode: string; patientName: string; createdAt: string};
        error?: string;
      };
      if (!res.ok || !json.receipt) {
        throw new Error(json.error || 'Unable to submit pre-check-in form.');
      }
      setReceipt(json.receipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  // Extract clean patient-fillable scalar fields from template schema (limit complex clinical tables)
  const fillableSections =
    data?.template.schemaJson.sections
      ?.map((sec) => ({
        ...sec,
        fields: sec.fields.filter(
          (f) =>
            ['text', 'textarea', 'date', 'time', 'number', 'select', 'radio', 'checkbox'].includes(f.type) &&
            !['patient_name', 'patient_mrn', 'patient_dob', 'encounter_no'].includes(f.key),
        ),
      }))
      .filter((sec) => sec.fields.length > 0)
      .slice(0, 4) ?? [];

  return (
    <div dir={rtl ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-2">
        <button type="button" onClick={onBackHome} className="cursor-pointer">
          <OpesBrandLockup markSize={26} />
        </button>
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
          <Globe className="w-4 h-4 text-blue-600 shrink-0" />
          <select
            aria-label="Choose language"
            value={lang}
            onChange={(e) => setLang(e.target.value as FormLanguageCode)}
            className="h-9 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-[#0F2942]"
          >
            {FORM_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} ({l.code.toUpperCase()})
              </option>
            ))}
          </select>
        </label>
      </header>

      <main className="flex-1 max-w-[680px] w-full mx-auto px-4 py-6 sm:py-8">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-sm text-slate-500">
            Loading patient pre-check-in form…
          </div>
        ) : receipt ? (
          <div className="bg-white border border-emerald-200 rounded-md p-6 sm:p-8 text-center space-y-4">
            <div className="flex justify-center">
              <CheckCircle2 className="w-12 h-12 text-emerald-600" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#0F2942]">
              {t('Pre-Check-In Submitted')}
            </h1>
            <p className="text-sm text-slate-600">
              Thank you, <strong className="text-[#0F2942]">{receipt.patientName}</strong>. Please show this confirmation code at the reception desk or triage nurse station.
            </p>
            <div className="inline-block border border-slate-200 bg-slate-50 rounded-md px-6 py-3 font-mono text-2xl font-bold tracking-widest text-[#0F2942]">
              {receipt.confirmationCode}
            </div>
            <div className="text-xs text-slate-500">
              Sent securely to {data?.session.campusName || 'Hospital Intake Desk'}
            </div>
          </div>
        ) : !data ? (
          <div className="bg-white border border-red-200 rounded-md p-6 space-y-2 text-sm text-red-800">
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="w-5 h-5 text-red-600" />
              <span>Intake Link Unavailable</span>
            </div>
            <p className="text-xs text-slate-600">{error || 'Ask reception for an active waiting-room QR code.'}</p>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-md p-5 space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                {data.session.campusName} · {t('Patient Pre-Check-In')}
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2942]">
                {t(data.template.title)}
              </h1>
              <p className="text-xs text-slate-600">
                No account or sign-in required. Your responses go directly to the clinical intake desk.
              </p>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {/* Core Patient Identity */}
            <section className="bg-white border border-slate-200 rounded-md p-5 space-y-3.5">
              <h2 className="text-sm font-bold text-[#0F2942]">{t('Patient Identification')}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('Full Name')} *
                  </label>
                  <input
                    required
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="First and last name"
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('Date of Birth')}
                  </label>
                  <input
                    type="date"
                    value={patientDob}
                    onChange={(e) => setPatientDob(e.target.value)}
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('Phone Number')}
                  </label>
                  <input
                    type="tel"
                    value={patientPhone}
                    onChange={(e) => setPatientPhone(e.target.value)}
                    placeholder="+1 555 0100"
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Translated Form Sections */}
            {fillableSections.map((sec) => (
              <section key={sec.id} className="bg-white border border-slate-200 rounded-md p-5 space-y-3.5">
                <h2 className="text-sm font-bold text-[#0F2942]">{t(sec.title)}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {sec.fields.map((field) => {
                    const val = formData[field.key];
                    const fullSpan = field.type === 'textarea' || field.span === 2 || field.span === 3 || field.span === 4;
                    return (
                      <div key={field.key} className={fullSpan ? 'sm:col-span-2' : ''}>
                        {field.type === 'checkbox' ? (
                          <label className="flex items-start gap-2.5 min-h-[44px] py-2 cursor-pointer text-xs text-slate-800">
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) => setFormData((p) => ({...p, [field.key]: e.target.checked}))}
                              className="mt-0.5 w-4 h-4"
                            />
                            <span>{t(field.label)}</span>
                          </label>
                        ) : (
                          <>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              {t(field.label)}
                            </label>
                            {field.type === 'textarea' ? (
                              <textarea
                                rows={3}
                                value={String(val ?? '')}
                                onChange={(e) => setFormData((p) => ({...p, [field.key]: e.target.value}))}
                                className="w-full rounded-md border border-slate-300 p-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                              />
                            ) : field.type === 'select' || field.type === 'radio' ? (
                              <select
                                value={String(val ?? '')}
                                onChange={(e) => setFormData((p) => ({...p, [field.key]: e.target.value}))}
                                className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
                              >
                                <option value="">— Select —</option>
                                {(field.options ?? []).map((opt) => (
                                  <option key={opt} value={opt}>
                                    {t(opt)}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : field.type === 'time' ? 'time' : 'text'}
                                value={String(val ?? '')}
                                onChange={(e) => setFormData((p) => ({...p, [field.key]: e.target.value}))}
                                className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                              />
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}

            {/* Finger / Touch Signature Pad */}
            <section className="bg-white border border-slate-200 rounded-md p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#0F2942]">{t('Patient Signature')}</h2>
                <button
                  type="button"
                  onClick={clearSignature}
                  className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#0F2942] cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Clear
                </button>
              </div>
              <canvas
                ref={canvasRef}
                width={560}
                height={150}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                className="w-full h-36 rounded-md border border-dashed border-slate-300 bg-slate-50 touch-none cursor-crosshair"
              />
              <p className="text-xs text-slate-500">
                Sign above with your finger or stylus to confirm your information.
              </p>
            </section>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-md bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#173A5C] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{submitting ? 'Submitting…' : t('Submit Pre-Check-In')}</span>
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
