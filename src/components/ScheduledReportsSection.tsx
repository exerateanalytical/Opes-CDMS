import {useCallback, useEffect, useState} from 'react';
import {CalendarClock, Loader2, Mail, Plus, RefreshCw, Send} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';

interface ScheduledReportRow {
  id: number;
  reportType: string;
  recipientEmail: string;
  cadence: string;
  format: string;
  active: boolean;
  lastSentAt: string | null;
}

interface ScheduledReportsSectionProps {
  onToast: (msg: string) => void;
}

export function ScheduledReportsSection({onToast}: ScheduledReportsSectionProps) {
  const [configs, setConfigs] = useState<ScheduledReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    reportType: 'DAILY_EXECUTIVE',
    recipientEmail: '',
    cadence: 'DAILY',
    format: 'PDF_PRINT',
  });

  const loadConfigs = useCallback(async () => {
    setLoading(true);
    try {
      const r = await authFetch('/api/v1/governance/scheduled-reports');
      if (r.ok) {
        setConfigs(((await r.json()) as {configs: ScheduledReportRow[]}).configs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfigs();
  }, [loadConfigs]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!form.recipientEmail.trim()) return;
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/governance/scheduled-reports', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(form),
      });
      if (r.ok) {
        onToast('Automated report schedule added.');
        setForm((p) => ({...p, recipientEmail: ''}));
        await loadConfigs();
      } else {
        onToast('Please enter a valid recipient email.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSendNow(id: number) {
    const r = await authFetch(`/api/v1/governance/scheduled-reports/${id}/send-now`, {method: 'POST'});
    if (r.ok) {
      onToast('Report snapshot dispatched and logged to audit chain.');
      await loadConfigs();
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleAdd} className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-5">
        <div className="col-span-2 flex items-center justify-between sm:col-span-5">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-navy">
            <CalendarClock className="h-3.5 w-3.5" />
            Automated Leadership Report Schedules
          </h3>
          <button
            type="button"
            onClick={() => void loadConfigs()}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-navy">
            {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            Refresh
          </button>
        </div>
        <select
          value={form.reportType}
          onChange={(e) => setForm((p) => ({...p, reportType: e.target.value}))}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold">
          <option value="DAILY_EXECUTIVE">Daily Executive Digest</option>
          <option value="WEEKLY_QUALITY">Weekly Quality &amp; Safety</option>
          <option value="MONTHLY_DHIS2">Monthly DHIS2 / MoH</option>
          <option value="FINANCE_PL">Finance P&amp;L Summary</option>
        </select>
        <input
          type="email"
          required
          placeholder="director@hospital.org"
          value={form.recipientEmail}
          onChange={(e) => setForm((p) => ({...p, recipientEmail: e.target.value}))}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
        />
        <select
          value={form.cadence}
          onChange={(e) => setForm((p) => ({...p, cadence: e.target.value}))}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
          <option value="DAILY">DAILY</option>
          <option value="WEEKLY">WEEKLY</option>
          <option value="MONTHLY">MONTHLY</option>
        </select>
        <select
          value={form.format}
          onChange={(e) => setForm((p) => ({...p, format: e.target.value}))}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
          <option value="PDF_PRINT">PDF Snapshot</option>
          <option value="CSV">CSV</option>
          <option value="JSON">JSON</option>
        </select>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
          <Plus className="h-3.5 w-3.5" />
          Schedule
        </button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Report</th>
              <th className="px-3 py-2.5">Recipient</th>
              <th className="px-3 py-2.5">Cadence / Format</th>
              <th className="px-3 py-2.5">Last Dispatched</th>
              <th className="px-3 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {configs.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No automated report schedules configured yet.</td></tr>
            ) : (
              configs.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2.5 font-semibold text-navy">{c.reportType.replace(/_/g, ' ')}</td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700">
                    <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3 text-slate-400" />{c.recipientEmail}</span>
                  </td>
                  <td className="px-3 py-2.5 text-[11px]">{c.cadence} · {c.format.replace('_', ' ')}</td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">
                    {c.lastSentAt ? new Date(c.lastSentAt).toLocaleString() : 'Never'}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => void handleSendNow(c.id)}
                      className="inline-flex items-center gap-1 rounded border border-navy px-2 py-1 text-[11px] font-semibold text-navy hover:bg-navy/5">
                      <Send className="h-3 w-3" />
                      Send Now
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
