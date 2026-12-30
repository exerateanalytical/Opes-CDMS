import {useCallback, useEffect, useState} from 'react';
import {
  CheckCircle2,
  Download,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  XCircle,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {MessagingPrefillPayload} from './PharmacyView.tsx';

interface MessagingGatewaySummary {
  smsProvider: string;
  smsConfigured: boolean;
  whatsappConfigured: boolean;
  expoPushEnabled: boolean;
  fromIdentifier: string;
}

interface MessageLogRow {
  id: number;
  recipientPhone: string;
  patientName: string;
  patientMrn: string;
  channel: 'SMS' | 'WHATSAPP';
  templateKind: string;
  messageBody: string;
  provider: string;
  status: 'DELIVERED' | 'FAILED' | 'NOT_CONFIGURED';
  errorMessage: string;
  sentBy: string;
  createdAt: string;
}

interface PatientLookupRow {
  mrn: string;
  fullName: string;
  phone?: string;
}

const TEMPLATES: Array<{id: string; label: string; body: (name: string) => string}> = [
  {
    id: 'APPOINTMENT_REMINDER',
    label: 'Appointment Reminder',
    body: (n) =>
      `Hello ${n || 'Patient'}, this is a reminder for your upcoming clinic appointment. Please arrive 15 minutes early.`,
  },
  {
    id: 'LAB_RESULT_READY',
    label: 'Lab Result Ready',
    body: (n) =>
      `Hello ${n || 'Patient'}, your laboratory results are ready. Please visit or contact the clinic to review them with your doctor.`,
  },
  {
    id: 'PHARMACY_PICKUP',
    label: 'Medication Pickup',
    body: (n) =>
      `Hello ${n || 'Patient'}, your prescribed medication is ready for pickup at the Hospital Pharmacy.`,
  },
  {
    id: 'DISCHARGE_FOLLOW_UP',
    label: 'Discharge Follow-Up',
    body: (n) =>
      `Hello ${n || 'Patient'}, checking in after your hospital discharge. Reply or call the clinic immediately if symptoms worsen.`,
  },
  {
    id: 'BILLING_RECEIPT',
    label: 'Billing Receipt',
    body: (n) =>
      `Hello ${n || 'Patient'}, thank you for your visit. Your hospital billing statement and receipt are ready at the cashier desk.`,
  },
];

interface MessagingHubViewProps {
  prefill?: MessagingPrefillPayload | null;
  onClearPrefill?: () => void;
  onToast: (msg: string) => void;
}

export function MessagingHubView({prefill, onClearPrefill, onToast}: MessagingHubViewProps) {
  const [gateway, setGateway] = useState<MessagingGatewaySummary | null>(null);
  const [logs, setLogs] = useState<MessageLogRow[]>([]);
  const [deliveredCount, setDeliveredCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // Composer state
  const [channel, setChannel] = useState<'SMS' | 'WHATSAPP'>('SMS');
  const [toPhone, setToPhone] = useState('');
  const [patientName, setPatientName] = useState('');
  const [patientMrn, setPatientMrn] = useState('');
  const [templateKind, setTemplateKind] = useState('CUSTOM');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [dispatchNotice, setDispatchNotice] = useState<{ok: boolean; text: string} | null>(null);

  // Patient quick search
  const [patientSearch, setPatientSearch] = useState('');
  const [patientMatches, setPatientMatches] = useState<PatientLookupRow[]>([]);

  // Log filters
  const [logQuery, setLogQuery] = useState('');
  const [logChannel, setLogChannel] = useState<'ALL' | 'SMS' | 'WHATSAPP'>('ALL');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (logQuery.trim()) qs.set('q', logQuery.trim());
      if (logChannel !== 'ALL') qs.set('channel', logChannel);
      const [gwRes, logRes] = await Promise.all([
        authFetch('/api/v1/ops/messaging-status'),
        authFetch(`/api/v1/ops/messages?${qs.toString()}`),
      ]);
      if (gwRes.ok) {
        const g = (await gwRes.json()) as {messaging?: MessagingGatewaySummary};
        setGateway(g.messaging ?? null);
      }
      if (logRes.ok) {
        const l = (await logRes.json()) as {
          messages?: MessageLogRow[];
          deliveredCount?: number;
          failedCount?: number;
          totalCount?: number;
        };
        setLogs(Array.isArray(l.messages) ? l.messages : []);
        setDeliveredCount(Number(l.deliveredCount || 0));
        setFailedCount(Number(l.failedCount || 0));
        setTotalCount(Number(l.totalCount || 0));
      }
    } catch {
      onToast('Unable to load messaging hub.');
    } finally {
      setLoading(false);
    }
  }, [logQuery, logChannel, onToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Apply prefill passed from Pharmacy, Lab/LIS, or Doctor Schedule
  useEffect(() => {
    if (!prefill) return;
    if (prefill.patientName) setPatientName(prefill.patientName);
    if (prefill.patientMrn) setPatientMrn(prefill.patientMrn);
    if (prefill.phone) setToPhone(prefill.phone);
    if (prefill.presetMessage) setBody(prefill.presetMessage);
    if (prefill.templateKind) setTemplateKind(prefill.templateKind);

    // If MRN was supplied without phone, look up patient phone automatically
    if (!prefill.phone && prefill.patientMrn) {
      void (async () => {
        const res = await authFetch(`/api/v1/patients?q=${encodeURIComponent(prefill.patientMrn!)}`);
        if (res.ok) {
          const d = (await res.json()) as {patients?: PatientLookupRow[]};
          const found = d.patients?.find(
            (p) => p.mrn.toUpperCase() === prefill.patientMrn!.toUpperCase(),
          );
          if (found?.phone) setToPhone(found.phone);
        }
      })();
    }
    onClearPrefill?.();
  }, [prefill, onClearPrefill]);

  // Search patients for 1-click recipient pick
  useEffect(() => {
    const q = patientSearch.trim();
    if (q.length < 2) {
      setPatientMatches([]);
      return;
    }
    const timer = setTimeout(() => {
      void (async () => {
        const res = await authFetch(`/api/v1/patients?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const d = (await res.json()) as {patients?: PatientLookupRow[]};
          setPatientMatches(Array.isArray(d.patients) ? d.patients.slice(0, 5) : []);
        }
      })();
    }, 220);
    return () => clearTimeout(timer);
  }, [patientSearch]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toPhone.trim() || !body.trim()) return;
    setSending(true);
    setDispatchNotice(null);
    try {
      const res = await authFetch('/api/v1/ops/send-sms', {
        method: 'POST',
        body: JSON.stringify({
          to: toPhone.trim(),
          body: body.trim(),
          channel,
          patientName: patientName.trim() || undefined,
          patientMrn: patientMrn.trim() || undefined,
          templateKind,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        delivered?: boolean;
        provider?: string;
        error?: string;
      };
      if (res.ok && data.delivered) {
        setDispatchNotice({ok: true, text: `Delivered via ${data.provider || channel} and logged.`});
        onToast(`${channel} message delivered.`);
        setBody('');
      } else {
        setDispatchNotice({
          ok: false,
          text:
            data.error ||
            'Recorded in delivery log. Configure Twilio or Africa’s Talking environment variables for live carrier dispatch.',
        });
        onToast('Logged dispatch attempt.');
      }
      await loadAll();
    } finally {
      setSending(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Timestamp', 'Patient', 'MRN', 'Phone', 'Channel', 'Template', 'Status', 'Sender', 'Message'];
    const rows = logs.map((r) => [
      new Date(r.createdAt).toISOString(),
      r.patientName,
      r.patientMrn,
      r.recipientPhone,
      r.channel,
      r.templateKind,
      r.status,
      r.sentBy,
      r.messageBody.replace(/\r?\n/g, ' '),
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `opes-messaging-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Exported delivery log CSV.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-teal-clinical" />
            Patient SMS &amp; WhatsApp Hub
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Send appointment reminders, lab result alerts, and pharmacy pickup notices with a persisted delivery log.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={logs.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-navy bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-navy bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Gateway & KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-md p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total Logged</div>
          <div className="mt-1 text-2xl font-bold text-navy font-mono tabular-nums">{totalCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-md p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Delivered</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 font-mono tabular-nums">{deliveredCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-md p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-red-700">Failed</div>
          <div className="mt-1 text-2xl font-bold text-red-700 font-mono tabular-nums">{failedCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-md p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
            <Smartphone className="w-3.5 h-3.5" />
            Gateway Mode
          </div>
          <div className="mt-1.5 text-xs font-semibold text-navy">
            {gateway?.smsConfigured || gateway?.whatsappConfigured ? (
              <span className="text-emerald-700">
                Live ({gateway.smsProvider || 'twilio'})
              </span>
            ) : (
              <span className="text-amber-700">Log-only until carrier keys set</span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Composer */}
        <form
          onSubmit={(e) => void handleSend(e)}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy">Compose Patient Message</h2>
            <div className="inline-flex bg-slate-100 p-0.5 rounded-md">
              {(['SMS', 'WHATSAPP'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChannel(c)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                    channel === c ? 'bg-white text-navy shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {c === 'SMS' ? 'SMS' : 'WhatsApp'}
                </button>
              ))}
            </div>
          </div>

          {/* Patient Quick Lookup */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              value={patientSearch}
              onChange={(e) => setPatientSearch(e.target.value)}
              placeholder="Lookup patient by name or MRN to auto-fill phone..."
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            {patientMatches.length > 0 && (
              <div className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-md divide-y divide-slate-100">
                {patientMatches.map((p) => (
                  <button
                    key={p.mrn}
                    type="button"
                    onClick={() => {
                      setPatientName(p.fullName);
                      setPatientMrn(p.mrn);
                      setToPhone(p.phone || '');
                      setPatientSearch('');
                      setPatientMatches([]);
                    }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                  >
                    <span className="font-semibold text-navy">
                      {p.fullName} <span className="font-mono text-slate-400">({p.mrn})</span>
                    </span>
                    <span className="font-mono text-slate-500">{p.phone || 'No phone'}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              placeholder="Patient name"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <input
              placeholder="MRN (optional)"
              value={patientMrn}
              onChange={(e) => setPatientMrn(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
            />
          </div>

          <input
            required
            placeholder="Phone with country code (e.g. +237677100101) *"
            value={toPhone}
            onChange={(e) => setToPhone(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
          />

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Quick Templates</div>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setTemplateKind(tpl.id);
                    setBody(tpl.body(patientName));
                  }}
                  className={`px-2 py-1 text-[11px] font-semibold rounded border cursor-pointer ${
                    templateKind === tpl.id
                      ? 'bg-navy text-white border-navy'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <textarea
              required
              rows={4}
              maxLength={640}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write patient message..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md resize-y focus:outline-none focus:ring-1 focus:ring-navy"
            />
            <div className="text-[11px] text-slate-400 text-right font-mono">{body.length}/640</div>
          </div>

          {dispatchNotice && (
            <div
              className={`rounded-md p-2.5 text-xs flex items-start gap-2 border ${
                dispatchNotice.ok
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              {dispatchNotice.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{dispatchNotice.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={sending || !toPhone.trim() || !body.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {sending ? 'Dispatching...' : `Send via ${channel === 'SMS' ? 'SMS' : 'WhatsApp'}`}
          </button>
        </form>

        {/* Persisted Delivery Log */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <h2 className="text-sm font-bold text-navy">Persisted Delivery Log</h2>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={logQuery}
                  onChange={(e) => setLogQuery(e.target.value)}
                  placeholder="Filter phone, MRN, text..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md w-48"
                />
              </div>
              <select
                value={logChannel}
                onChange={(e) => setLogChannel(e.target.value as 'ALL' | 'SMS' | 'WHATSAPP')}
                className="px-2 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="ALL">All</option>
                <option value="SMS">SMS</option>
                <option value="WHATSAPP">WhatsApp</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2 px-3">Recipient</th>
                  <th className="py-2 px-3">Channel &amp; Status</th>
                  <th className="py-2 px-3">Message</th>
                  <th className="py-2 px-3">Sent By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">
                      No messages logged yet.
                    </td>
                  </tr>
                )}
                {logs.map((row) => (
                  <tr key={row.id} className="align-top">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-semibold text-navy">{row.patientName || 'Patient'}</div>
                      <div className="text-[11px] font-mono text-slate-500">{row.recipientPhone}</div>
                      {row.patientMrn && <div className="text-[10px] font-mono text-slate-400">{row.patientMrn}</div>}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex flex-col gap-1 items-start">
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-navy">
                          {row.channel}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                            row.status === 'DELIVERED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : row.status === 'FAILED'
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {row.status.replace('_', ' ')}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 max-w-xs">
                      <p className="text-slate-700 line-clamp-2">{row.messageBody}</p>
                      {row.errorMessage && (
                        <p className="text-[10px] text-amber-700 mt-0.5 line-clamp-1">{row.errorMessage}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-500">
                      <div className="text-slate-700">{row.sentBy || 'Staff'}</div>
                      <div className="text-[10px] font-mono">
                        {new Date(row.createdAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
