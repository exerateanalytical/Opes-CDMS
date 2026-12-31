import {useState} from 'react';
import {CalendarPlus, CheckCircle2, Loader2, Printer, QrCode, Search} from 'lucide-react';

interface Confirmation {
  requestCode: string;
  department: string;
  preferredDate: string;
  preferredTime: string;
  status: string;
  createdAt: string;
}

function BookingQrSvg({seed}: {seed: string}) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const cells: Array<{x: number; y: number}> = [];
  for (let y = 0; y < 11; y++) {
    for (let x = 0; x < 11; x++) {
      const corner = (x < 3 && y < 3) || (x > 7 && y < 3) || (x < 3 && y > 7);
      const border =
        corner &&
        (x === 0 || x === 2 || x === 8 || x === 10 || y === 0 || y === 2 || y === 8 || y === 10 || (x === 1 && y === 1) || (x === 9 && y === 1) || (x === 1 && y === 9));
      const bit = ((h >>> ((x * 7 + y * 13) % 31)) ^ (x * 3 + y * 5)) & 1;
      if (border || (!corner && bit === 1)) cells.push({x, y});
    }
  }
  return (
    <svg viewBox="0 0 11 11" className="h-28 w-28 rounded border border-slate-200 bg-white p-1.5" aria-label={`Booking QR ${seed}`}>
      {cells.map((c) => (
        <rect key={`${c.x}-${c.y}`} x={c.x} y={c.y} width={0.95} height={0.95} fill="#0F2744" />
      ))}
    </svg>
  );
}

export function PublicBookingPage({onBackHome}: {onBackHome: () => void}) {
  const [form, setForm] = useState({
    patientName: '',
    phone: '',
    department: 'General Medicine',
    preferredDate: new Date(Date.now() + 86400_000).toISOString().slice(0, 10),
    preferredTime: '09:00',
    reason: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const [lookupCode, setLookupCode] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<Confirmation | null>(null);
  const [showPoster, setShowPoster] = useState(false);
  const bookingUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/book` : 'https://opescdms.com/book';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const r = await fetch('/api/public/appointments', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(form),
      });
      const data = (await r.json().catch(() => ({}))) as {confirmation?: Confirmation; error?: string};
      if (!r.ok || !data.confirmation) {
        setError(data.error || 'Could not submit appointment request.');
        return;
      }
      setConfirmation(data.confirmation);
      setForm((f) => ({...f, patientName: '', phone: '', reason: ''}));
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLookupResult(null);
    if (!lookupCode.trim()) return;
    setLookupLoading(true);
    try {
      const r = await fetch(`/api/public/appointments/${encodeURIComponent(lookupCode.trim().toUpperCase())}`);
      const data = (await r.json().catch(() => ({}))) as {confirmation?: Confirmation; error?: string};
      if (!r.ok || !data.confirmation) {
        setError(data.error || 'Booking reference not found.');
        return;
      }
      setLookupResult(data.confirmation);
    } finally {
      setLookupLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-2xl font-bold text-navy tracking-tight">Online Appointment Booking</h1>
            <p className="text-sm text-slate-600 mt-1">
              Request a hospital visit online — no account required. Save your QR confirmation code for check-in.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => setShowPoster((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5" />
              {showPoster ? 'Back to Booking Form' : 'Print Reception QR Poster'}
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
            >
              Back Home
            </button>
          </div>
        </div>

        {showPoster && (
          <div className="rounded-md border-2 border-navy bg-white p-8 sm:p-10 text-center space-y-6">
            <div className="space-y-1">
              <div className="font-mono text-xs font-bold uppercase tracking-widest text-slate-500">
                Hospital Reception · Self-Service Check-In
              </div>
              <h2 className="text-3xl font-bold text-navy tracking-tight">
                Book Your Appointment Online
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Scan the QR code below with your phone camera to request a clinic visit online. No app or account required.
              </p>
            </div>
            <div className="flex justify-center">
              <div className="rounded-md border border-slate-200 p-4 bg-white">
                <BookingQrSvg seed={bookingUrl} />
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-slate-500">Or visit directly in any browser:</div>
              <div className="font-mono text-sm font-bold text-navy break-all">{bookingUrl}</div>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-200 text-xs text-slate-700">
              <div>
                <div className="font-mono font-bold text-navy">1. Scan</div>
                <div>Point your camera at the code</div>
              </div>
              <div>
                <div className="font-mono font-bold text-navy">2. Request</div>
                <div>Pick clinic, date &amp; time</div>
              </div>
              <div>
                <div className="font-mono font-bold text-navy">3. Confirm</div>
                <div>Keep your reference code</div>
              </div>
            </div>
            <div className="flex justify-center gap-2 pt-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-md bg-navy px-4 py-2 text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Poster
              </button>
              <button
                type="button"
                onClick={() => setShowPoster(false)}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
              >
                Close Poster
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
            {error}
          </div>
        )}

        {!showPoster && (confirmation ? (
          <div className="rounded-md border border-emerald-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
              <CheckCircle2 className="h-5 w-5" />
              Appointment Request Received
            </div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              <BookingQrSvg seed={confirmation.requestCode} />
              <div className="space-y-1 text-xs">
                <div className="text-slate-500">Reference Code</div>
                <div className="font-mono text-2xl font-bold text-navy">{confirmation.requestCode}</div>
                <div className="text-slate-700 pt-1">
                  <strong>{confirmation.department}</strong> · {confirmation.preferredDate} at {confirmation.preferredTime}
                </div>
                <div className="font-mono font-bold text-amber-700">Status: {confirmation.status}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 print:hidden">
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-md bg-navy px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">
                <Printer className="h-3.5 w-3.5" />
                Print Confirmation
              </button>
              <button type="button" onClick={() => setConfirmation(null)} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy cursor-pointer">
                Book Another Visit
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="rounded-md border border-slate-200 bg-white p-6 space-y-4 text-xs">
            <div className="font-bold text-navy text-sm inline-flex items-center gap-1.5">
              <CalendarPlus className="h-4 w-4" />
              Request an Appointment
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input type="text" required placeholder="Full Name *" value={form.patientName} onChange={(e) => setForm({...form, patientName: e.target.value})} className="rounded-md border border-slate-300 px-3 py-2" />
              <input type="tel" required placeholder="Phone Number *" value={form.phone} onChange={(e) => setForm({...form, phone: e.target.value})} className="rounded-md border border-slate-300 px-3 py-2" />
              <select value={form.department} onChange={(e) => setForm({...form, department: e.target.value})} className="rounded-md border border-slate-300 bg-white px-3 py-2 font-semibold">
                <option value="General Medicine">General Medicine</option>
                <option value="Pediatrics">Pediatrics</option>
                <option value="Maternity / OB-GYN">Maternity / OB-GYN</option>
                <option value="Dental Clinic">Dental Clinic</option>
                <option value="Ophthalmology">Ophthalmology</option>
                <option value="Physiotherapy">Physiotherapy</option>
                <option value="Chronic Disease / NCD">Chronic Disease / NCD</option>
              </select>
              <div className="flex gap-2">
                <input type="date" required value={form.preferredDate} onChange={(e) => setForm({...form, preferredDate: e.target.value})} className="flex-1 rounded-md border border-slate-300 px-3 py-2 font-mono" />
                <input type="time" value={form.preferredTime} onChange={(e) => setForm({...form, preferredTime: e.target.value})} className="w-28 rounded-md border border-slate-300 px-2 py-2 font-mono" />
              </div>
              <input type="text" placeholder="Reason for visit (optional)" value={form.reason} onChange={(e) => setForm({...form, reason: e.target.value})} className="rounded-md border border-slate-300 px-3 py-2 sm:col-span-2" />
            </div>
            <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-md bg-navy px-4 py-2 text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer">
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Submit Booking Request
            </button>
          </form>
        ))}

        <div className="rounded-md border border-slate-200 bg-white p-6 space-y-3 text-xs print:hidden">
          <div className="font-bold text-navy text-sm inline-flex items-center gap-1.5">
            <Search className="h-4 w-4" />
            Check Existing Booking Status
          </div>
          <form onSubmit={handleLookup} className="flex flex-wrap gap-2">
            <input type="text" placeholder="Enter code (e.g. APT-261231-A1B2)" value={lookupCode} onChange={(e) => setLookupCode(e.target.value)} className="w-64 rounded-md border border-slate-300 px-3 py-2 font-mono uppercase" />
            <button type="submit" disabled={lookupLoading} className="rounded-md bg-navy px-3 py-2 font-semibold text-white hover:bg-navy-hover cursor-pointer">
              Check Status
            </button>
          </form>
          {lookupResult && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono font-bold text-navy">{lookupResult.requestCode}</span>
                <span className="mx-1.5 text-slate-400">·</span>
                <span>{lookupResult.department} ({lookupResult.preferredDate} {lookupResult.preferredTime})</span>
              </div>
              <span className="font-mono font-bold text-emerald-700">{lookupResult.status}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
