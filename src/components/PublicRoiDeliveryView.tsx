import React, {useCallback, useEffect, useState} from 'react';
import {CheckCircle2, FileText, Lock, ShieldCheck, AlertTriangle} from 'lucide-react';

interface PublicRoiBundle {
  requestCode: string;
  patientName: string;
  patientMrn: string;
  requesterName: string;
  purpose: string;
  feeStatus: string;
  feeAmountCents: number;
  feeCurrency: string;
  deliveryExpiresAt: string | null;
  receiptConfirmedAt: string | null;
  receiptConfirmedBy: string;
  documents: Array<{id: number; uid: string; title: string; templateCode: string; status: string; contentHash: string}>;
}

export function PublicRoiDeliveryView({token}: {token: string}) {
  const [bundle, setBundle] = useState<PublicRoiBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsPasscode, setNeedsPasscode] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [activePasscode, setActivePasscode] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [confirming, setConfirming] = useState(false);

  const loadBundle = useCallback(
    async (codeOverride?: string) => {
      setLoading(true);
      setError(null);
      try {
        const headers: Record<string, string> = {};
        const code = (codeOverride ?? activePasscode).trim();
        if (code) headers['X-Roi-Passcode'] = code;
        const res = await fetch(`/api/v1/public/roi/${encodeURIComponent(token)}`, {headers});
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 && data.error === 'PASSCODE_REQUIRED') {
          setNeedsPasscode(true);
          setBundle(null);
          return;
        }
        if (res.status === 403 && data.error === 'INVALID_PASSCODE') {
          setNeedsPasscode(true);
          setError('Incorrect delivery passcode.');
          return;
        }
        if (!res.ok) {
          setError(data.message || data.error || 'ROI delivery bundle unavailable.');
          setBundle(null);
          return;
        }
        setNeedsPasscode(false);
        setBundle(data as PublicRoiBundle);
        setRecipientName((prev) => prev || data.requesterName || '');
      } catch {
        setError('Network error while loading release bundle.');
      } finally {
        setLoading(false);
      }
    },
    [activePasscode, token],
  );

  useEffect(() => {
    void loadBundle('');
  }, [loadBundle]);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientName.trim()) return;
    setConfirming(true);
    try {
      const headers: Record<string, string> = {'Content-Type': 'application/json'};
      if (activePasscode) headers['X-Roi-Passcode'] = activePasscode;
      const res = await fetch(`/api/v1/public/roi/${encodeURIComponent(token)}/confirm`, {
        method: 'POST',
        headers,
        body: JSON.stringify({confirmedBy: recipientName.trim()}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setBundle((prev) =>
          prev ? {...prev, receiptConfirmedAt: data.receiptConfirmedAt, receiptConfirmedBy: recipientName.trim()} : prev,
        );
      } else {
        setError(data.error || 'Could not confirm receipt.');
      }
    } finally {
      setConfirming(false);
    }
  };

  if (loading && !bundle && !needsPasscode) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">Loading release bundle…</div>;
  }

  if (needsPasscode) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-700 flex items-center justify-center"><Lock className="w-5 h-5" /></div>
            <div>
              <h1 className="text-base font-semibold text-slate-900">Protected ROI Release</h1>
              <p className="text-xs text-slate-500">Enter the passcode sent by Health Information Management.</p>
            </div>
          </div>
          {error && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">{error}</div>}
          <form onSubmit={(e) => { e.preventDefault(); setActivePasscode(passcodeInput.trim()); void loadBundle(passcodeInput.trim()); }} className="space-y-3">
            <input type="password" value={passcodeInput} onChange={(e) => setPasscodeInput(e.target.value)} placeholder="Delivery passcode" className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300" autoFocus />
            <button type="submit" className="w-full py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium">Unlock Release Bundle</button>
          </form>
        </div>
      </div>
    );
  }

  if (error && !bundle) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2">
          <AlertTriangle className="w-8 h-8 text-slate-700 mx-auto" />
          <h1 className="text-base font-semibold text-slate-900">Release Unavailable</h1>
          <p className="text-sm text-slate-600">{error}</p>
        </div>
      </div>
    );
  }

  if (!bundle) return null;

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded px-2.5 py-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Authorized ROI Release · {bundle.requestCode}
          </div>
          <h1 className="text-xl font-bold text-slate-900">{bundle.patientName} ({bundle.patientMrn})</h1>
          <p className="text-xs text-slate-600">Prepared for {bundle.requesterName} · Purpose: {bundle.purpose} · Fee Status: {bundle.feeStatus}</p>
          {bundle.deliveryExpiresAt && (
            <p className="text-[11px] text-slate-500">Access expires {new Date(bundle.deliveryExpiresAt).toLocaleString()}</p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Released Records ({bundle.documents.length})</h2>
          {bundle.documents.length === 0 ? (
            <p className="text-xs text-slate-500">No individual record attachments linked yet; contact HIM for supplemental copies.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {bundle.documents.map((d) => (
                <div key={d.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-slate-700 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{d.title}</div>
                      <div className="text-[11px] font-mono text-slate-500">{d.uid} · {d.contentHash.slice(0, 16)}…</div>
                    </div>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">{d.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          {bundle.receiptConfirmedAt ? (
            <div className="flex items-center gap-2.5 text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              Receipt confirmed by <strong>{bundle.receiptConfirmedBy}</strong> on {new Date(bundle.receiptConfirmedAt).toLocaleString()}.
            </div>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Confirm Delivery Receipt</h2>
              <input type="text" required value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="Your full name / organization" className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300" />
              <button type="submit" disabled={confirming} className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium">
                {confirming ? 'Saving…' : 'Confirm Receipt'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
