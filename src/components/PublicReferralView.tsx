import React, {useCallback, useEffect, useState} from 'react';
import {CheckCircle2, FileText, Lock, ShieldCheck, AlertTriangle, Building2, Clock, Send} from 'lucide-react';
import {ClinicalQrCode} from './ClinicalQrCode.tsx';

interface PublicReferralPacket {
  packetCode: string;
  fromFacilityName: string;
  fromDepartmentCode: string;
  toFacilityName: string;
  toClinicianName: string;
  patientName: string;
  patientMrn: string;
  urgency: string;
  clinicalSummary: string;
  documents: Array<{id: number; uid: string; title: string; templateCode: string; status: string; contentHash: string}>;
  sealHash: string;
  status: string;
  viewCount: number;
  expiresAt: string;
  acknowledgedAt: string | null;
  acknowledgedByName: string;
  acknowledgedFacility: string;
  createdAt: string;
  createdByName: string;
}

export function PublicReferralView({token}: {token: string}) {
  const [packet, setPacket] = useState<PublicReferralPacket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsPasscode, setNeedsPasscode] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [activePasscode, setActivePasscode] = useState('');
  const [metaHint, setMetaHint] = useState<{packetCode?: string; fromFacilityName?: string}>({});

  const [ackName, setAckName] = useState('');
  const [ackEmail, setAckEmail] = useState('');
  const [ackFacility, setAckFacility] = useState('');
  const [ackNote, setAckNote] = useState('');
  const [ackSubmitting, setAckSubmitting] = useState(false);
  const [ackMessage, setAckMessage] = useState<string | null>(null);

  const loadPacket = useCallback(
    async (codeOverride?: string) => {
      setLoading(true);
      setError(null);
      try {
        const headers: Record<string, string> = {};
        const code = (codeOverride ?? activePasscode).trim();
        if (code) headers['X-Referral-Passcode'] = code;

        const res = await fetch(`/api/v1/public/referrals/${encodeURIComponent(token)}`, {headers});
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 && data.error === 'PASSCODE_REQUIRED') {
          setNeedsPasscode(true);
          setMetaHint({packetCode: data.packetCode, fromFacilityName: data.fromFacilityName});
          setPacket(null);
          return;
        }
        if (res.status === 403 && data.error === 'INVALID_PASSCODE') {
          setNeedsPasscode(true);
          setError('Incorrect passcode. Please try again.');
          return;
        }
        if (!res.ok) {
          setError(data.message || data.error || 'This referral link is unavailable.');
          setPacket(null);
          return;
        }
        setNeedsPasscode(false);
        setPacket(data as PublicReferralPacket);
        setAckFacility((prev) => prev || data.toFacilityName || '');
      } catch {
        setError('Network error while verifying this referral packet.');
      } finally {
        setLoading(false);
      }
    },
    [activePasscode, token],
  );

  useEffect(() => {
    void loadPacket('');
  }, [loadPacket]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = passcodeInput.trim();
    if (!cleaned) return;
    setActivePasscode(cleaned);
    void loadPacket(cleaned);
  };

  const handleAcknowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ackName.trim() || !ackFacility.trim()) return;
    setAckSubmitting(true);
    setAckMessage(null);
    setError(null);
    try {
      const headers: Record<string, string> = {'Content-Type': 'application/json'};
      if (activePasscode) headers['X-Referral-Passcode'] = activePasscode;
      const res = await fetch(`/api/v1/public/referrals/${encodeURIComponent(token)}/acknowledge`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          clinicianName: ackName.trim(),
          clinicianEmail: ackEmail.trim(),
          facilityName: ackFacility.trim(),
          note: ackNote.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not record receipt acknowledgement.');
        return;
      }
      setAckMessage('Receipt confirmed. The sending hospital has been notified.');
      setPacket((prev) =>
        prev
          ? {
              ...prev,
              status: 'ACKNOWLEDGED',
              acknowledgedAt: data.acknowledgedAt || new Date().toISOString(),
              acknowledgedByName: ackName.trim(),
              acknowledgedFacility: ackFacility.trim(),
            }
          : prev,
      );
    } catch {
      setError('Network error sending acknowledgement.');
    } finally {
      setAckSubmitting(false);
    }
  };

  if (loading && !packet && !needsPasscode) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">Verifying sealed referral packet…</div>
      </div>
    );
  }

  if (needsPasscode) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-700 flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-900">Protected Referral Packet</h1>
              <p className="text-xs text-slate-500">
                {metaHint.fromFacilityName || 'Sending Hospital'} · {metaHint.packetCode || 'Verified Transfer'}
              </p>
            </div>
          </div>
          {error && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">{error}</div>
          )}
          <form onSubmit={handleUnlock} className="space-y-3">
            <label className="block text-xs font-medium text-slate-700">Enter Referral Passcode</label>
            <input
              type="password"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="Passcode provided by referring clinician"
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
              autoFocus
            />
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors"
            >
              Unlock Verified Packet
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (error && !packet) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-slate-700 mx-auto" />
          <h1 className="text-base font-semibold text-slate-900">Referral Unavailable</h1>
          <p className="text-sm text-slate-600">{error}</p>
        </div>
      </div>
    );
  }

  if (!packet) return null;

  const verifyUrl = typeof window !== 'undefined' ? window.location.href : '';

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="space-y-3 flex-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-md px-2.5 py-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Verified Referral Packet · {packet.packetCode}
            </div>
            <h1 className="text-2xl font-bold text-slate-900">{packet.patientName}</h1>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                From: <strong className="text-slate-800">{packet.fromFacilityName}</strong> ({packet.fromDepartmentCode})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-slate-400" />
                To: <strong className="text-slate-800">{packet.toFacilityName}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Urgency: <strong className={packet.urgency === 'STAT' ? 'text-rose-700' : 'text-slate-800'}>{packet.urgency}</strong>
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 break-all bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              SHA-256 Seal: {packet.sealHash}
            </div>
          </div>
          <div className="shrink-0 flex flex-col items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <ClinicalQrCode value={verifyUrl || packet.sealHash} size={96} />
            <span className="text-[10px] font-medium text-slate-500">Scan to verify authenticity</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Clinical Referral Summary</h2>
          <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{packet.clinicalSummary}</p>
          {packet.patientMrn && (
            <div className="text-xs text-slate-500">Source MRN: <span className="font-mono text-slate-700">{packet.patientMrn}</span></div>
          )}
        </div>

        {packet.documents.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Attached Sealed Documents ({packet.documents.length})</h2>
            <div className="divide-y divide-slate-100">
              {packet.documents.map((doc) => (
                <div key={doc.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-4 h-4 text-slate-700 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{doc.title}</div>
                      <div className="text-[11px] font-mono text-slate-500 truncate">
                        {doc.uid} · {doc.templateCode} · {doc.contentHash.slice(0, 16)}…
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                    {doc.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          {packet.status === 'ACKNOWLEDGED' ? (
            <div className="flex items-start gap-3 text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="text-sm">
                <div className="font-semibold">Referral Receipt Acknowledged</div>
                <div className="text-xs text-emerald-700 mt-0.5">
                  Confirmed by {packet.acknowledgedByName || 'Receiving Clinic'} ({packet.acknowledgedFacility})
                  {packet.acknowledgedAt ? ` on ${new Date(packet.acknowledgedAt).toLocaleString()}` : ''}.
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAcknowledge} className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Acknowledge Receipt (No OPES Account Required)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Confirm receipt so the referring hospital logs chain-of-custody completion.
                </p>
              </div>
              {error && (
                <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">{error}</div>
              )}
              {ackMessage && (
                <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">{ackMessage}</div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={ackName}
                  onChange={(e) => setAckName(e.target.value)}
                  placeholder="Receiving clinician / officer name"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <input
                  type="text"
                  required
                  value={ackFacility}
                  onChange={(e) => setAckFacility(e.target.value)}
                  placeholder="Receiving hospital / clinic name"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <input
                  type="email"
                  value={ackEmail}
                  onChange={(e) => setAckEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <input
                  type="text"
                  value={ackNote}
                  onChange={(e) => setAckNote(e.target.value)}
                  placeholder="Intake note or referral ID (optional)"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <button
                type="submit"
                disabled={ackSubmitting}
                className="px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-medium transition-colors"
              >
                {ackSubmitting ? 'Recording Confirmation…' : 'Confirm Receipt & Log Custody'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
