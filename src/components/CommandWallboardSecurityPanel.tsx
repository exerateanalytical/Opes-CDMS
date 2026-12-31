import {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  CalendarPlus,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FileJson,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {trV190, type V190Lang} from '../shared/i18n-v190.ts';
import {PilotOnboardingChecklist} from './PilotOnboardingChecklist.tsx';

type SuiteSubTab = 'wallboard' | 'security' | 'dhis2';

interface WallboardSummary {
  generatedAt: string;
  orActive: number;
  orTotal: number;
  whoCompliancePct: number;
  bloodAvailable: number;
  bloodReactions: number;
  radPending: number;
  radCritical: number;
  icuTracked: number;
  ambulancesEnRoute: number;
  referralsTotal: number;
  ipcCompliancePct: number;
  haiActiveCases: number;
  mortuaryOccupied: number;
  mortuaryTotal: number;
  biomedOverduePm: number;
  expiredLicenses: number;
  expiredPharmacySkus: number;
  netSurplusXaf: number;
  chronicAtRisk: number;
  pendingBookings: number;
  backupsCount: number;
  lastBackupAt: string | null;
  auditEventsCount: number;
}

interface SecurityCheck {
  id: string;
  label: string;
  status: string;
  detail: string;
}

interface BackupSnapshot {
  id: number;
  snapshotCode: string;
  scope: string;
  checksumSha256: string;
  recordCount: number;
  encryptedFlag: boolean;
  status: string;
  retentionDays: number;
  createdBy: string;
  verifiedAt: string | null;
  createdAt: string;
}

interface BookingRequest {
  id: number;
  requestCode: string;
  patientName: string;
  phone: string;
  department: string;
  preferredDate: string;
  preferredTime: string;
  reason: string;
  status: string;
  assignedClinician: string;
}

interface PortalLookupResult {
  code: string;
  type: string;
  study: string;
  status: string;
  summary: string;
  updatedAt: string;
}

interface CommandWallboardSecurityPanelProps {
  onToast: (msg: string) => void;
}

export function CommandWallboardSecurityPanel({onToast}: CommandWallboardSecurityPanelProps) {
  const [subTab, setSubTab] = useState<SuiteSubTab>('wallboard');
  const [lang, setLang] = useState<V190Lang>('en');
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [saving, setSaving] = useState(false);

  const [summary, setSummary] = useState<WallboardSummary | null>(null);
  const [complianceScore, setComplianceScore] = useState(100);
  const [checks, setChecks] = useState<SecurityCheck[]>([]);
  const [backups, setBackups] = useState<BackupSnapshot[]>([]);
  const [backupScope, setBackupScope] = useState<'FULL_SCHEMA' | 'CLINICAL_OPS' | 'AUDIT_CHAIN'>('FULL_SCHEMA');

  const [dhisPeriod, setDhisPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [dhisPreview, setDhisPreview] = useState<Array<{dataElement: string; name: string; value: number}>>([]);
  const [bookings, setBookings] = useState<BookingRequest[]>([]);
  const [bookingForm, setBookingForm] = useState({
    patientName: '',
    phone: '',
    department: 'General Medicine',
    preferredDate: new Date(Date.now() + 86400_000).toISOString().slice(0, 10),
    preferredTime: '09:00',
    reason: '',
  });

  const [lookupMrn, setLookupMrn] = useState('');
  const [lookupResults, setLookupResults] = useState<PortalLookupResult[] | null>(null);

  const loadData = useCallback(
    async (target: SuiteSubTab) => {
      setLoading(true);
      try {
        if (target === 'wallboard') {
          const r = await authFetch('/api/v1/wallboard/summary');
          if (r.ok) {
            setSummary((await r.json()) as WallboardSummary);
          }
        } else if (target === 'security') {
          const r = await authFetch('/api/v1/security/compliance-status');
          if (r.ok) {
            const d = (await r.json()) as {
              complianceScorePct: number;
              checks: SecurityCheck[];
              backups: BackupSnapshot[];
            };
            setComplianceScore(d.complianceScorePct ?? 0);
            setChecks(d.checks ?? []);
            setBackups(d.backups ?? []);
          }
        } else if (target === 'dhis2') {
          const [bRes, dRes] = await Promise.all([
            authFetch('/api/v1/portal/appointments'),
            authFetch(`/api/v1/reports/dhis2-monthly?period=${encodeURIComponent(dhisPeriod)}&format=json`),
          ]);
          if (bRes.ok) {
            setBookings(((await bRes.json()) as {requests: BookingRequest[]}).requests ?? []);
          }
          if (dRes.ok) {
            const d = (await dRes.json()) as {
              dataValues: Array<{dataElement: string; name: string; value: number}>;
            };
            setDhisPreview(d.dataValues ?? []);
          }
        }
      } catch {
        onToast('Unable to sync command suite data.');
      } finally {
        setLoading(false);
      }
    },
    [dhisPeriod, onToast],
  );

  useEffect(() => {
    void loadData(subTab);
  }, [subTab, loadData]);

  // Auto-refresh wallboard every 30s
  useEffect(() => {
    if (subTab !== 'wallboard') return;
    const timer = window.setInterval(() => {
      void loadData('wallboard');
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [subTab, loadData]);

  async function handleSeedDemo() {
    setSeeding(true);
    try {
      const r = await authFetch('/api/v1/seed/v15-v17-demo', {method: 'POST'});
      if (r.ok) {
        const d = (await r.json()) as {inserted: Record<string, number>};
        const modules = Object.keys(d.inserted || {}).length;
        onToast(
          modules > 0
            ? `Seeded realistic hospital sample data across ${modules} empty modules.`
            : 'All hospital modules already contain records.',
        );
        await loadData(subTab);
      } else {
        onToast('Unable to seed sample data.');
      }
    } finally {
      setSeeding(false);
    }
  }

  async function handleRunBackup() {
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/security/backups/run', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({scope: backupScope}),
      });
      if (r.ok) {
        const d = (await r.json()) as {snapshot: BackupSnapshot};
        onToast(`Created encrypted snapshot ${d.snapshot.snapshotCode}.`);
        await loadData('security');
      } else {
        onToast('Backup snapshot failed.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleVerifyBackup(id: number) {
    const r = await authFetch(`/api/v1/security/backups/${id}/verify`, {method: 'POST'});
    if (r.ok) {
      onToast('Snapshot SHA-256 checksum verified.');
      await loadData('security');
    }
  }

  async function handleExportDhis2(format: 'json' | 'csv') {
    const r = await authFetch(
      `/api/v1/reports/dhis2-monthly?period=${encodeURIComponent(dhisPeriod)}&format=${format}`,
    );
    if (!r.ok) {
      onToast('Unable to export DHIS2 indicators.');
      return;
    }
    const text = await r.text();
    const blob = new Blob([text], {type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dhis2-${dhisPeriod}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast(`Downloaded DHIS2 ${format.toUpperCase()} for ${dhisPeriod}.`);
  }

  async function handleCreateBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!bookingForm.patientName.trim()) return;
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/portal/appointments', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(bookingForm),
      });
      if (r.ok) {
        onToast('Self-service appointment request queued.');
        setBookingForm((f) => ({...f, patientName: '', phone: '', reason: ''}));
        await loadData('dhis2');
      } else {
        onToast('Unable to submit booking request.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateBookingStatus(id: number, status: 'CONFIRMED' | 'CANCELLED') {
    const r = await authFetch(`/api/v1/portal/appointments/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({status}),
    });
    if (r.ok) {
      onToast(`Appointment request marked ${status}.`);
      await loadData('dhis2');
    }
  }

  async function handleLookupResults(e: React.FormEvent) {
    e.preventDefault();
    if (!lookupMrn.trim()) return;
    const r = await authFetch(`/api/v1/portal/results-lookup?mrn=${encodeURIComponent(lookupMrn.trim())}`);
    if (r.ok) {
      const d = (await r.json()) as {results: PortalLookupResult[]};
      setLookupResults(d.results ?? []);
    } else {
      onToast('Unable to lookup results.');
    }
  }

  const tabs: Array<{id: SuiteSubTab; label: string; icon: typeof Activity}> = [
    {id: 'wallboard', label: trV190('wallboardTab', lang), icon: Activity},
    {id: 'security', label: trV190('securityTab', lang), icon: ShieldCheck},
    {id: 'dhis2', label: trV190('dhis2Tab', lang), icon: FileJson},
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  subTab === t.id
                    ? 'border-navy bg-navy text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 print:hidden">
          <button
            type="button"
            onClick={() => setLang((l) => (l === 'en' ? 'fr' : 'en'))}
            className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-navy hover:bg-slate-50 cursor-pointer"
          >
            {trV190('langToggle', lang)}
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedDemo()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            {seeding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {trV190('seedDemo', lang)}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            {trV190('printPdf', lang)}
          </button>
          <button
            type="button"
            onClick={() => void loadData(subTab)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {trV190('refresh', lang)}
          </button>
        </div>
      </div>

      {/* 1. LIVE COMMAND WALLBOARD */}
      {subTab === 'wallboard' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Real-time operational wallboard aggregating surgical, diagnostic, supply, finance, and safety metrics (auto-refreshes every 30s).</span>
            {summary && (
              <span className="font-mono tabular-nums">
                Updated {new Date(summary.generatedAt).toLocaleTimeString()}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 border border-slate-200 rounded-md bg-white divide-x divide-y divide-slate-200">
            {[
              {
                label: 'OR Active / Total',
                value: summary ? `${summary.orActive} / ${summary.orTotal}` : '—',
                sub: summary ? `WHO checklist: ${summary.whoCompliancePct}%` : '',
                tone: 'text-navy',
              },
              {
                label: 'Blood Bank Available',
                value: summary ? String(summary.bloodAvailable) : '—',
                sub: summary ? `${summary.bloodReactions} reaction flag(s)` : '',
                tone: summary && summary.bloodReactions > 0 ? 'text-red-700' : 'text-emerald-700',
              },
              {
                label: 'Radiology Pending',
                value: summary ? String(summary.radPending) : '—',
                sub: summary ? `${summary.radCritical} critical finding(s)` : '',
                tone: summary && summary.radCritical > 0 ? 'text-red-700' : 'text-navy',
              },
              {
                label: 'ICU Bundles Tracked',
                value: summary ? String(summary.icuTracked) : '—',
                sub: 'Ventilator & CLABSI logs',
                tone: 'text-navy',
              },
              {
                label: 'Ambulances En-Route',
                value: summary ? String(summary.ambulancesEnRoute) : '—',
                sub: summary ? `${summary.referralsTotal} total referrals` : '',
                tone: summary && summary.ambulancesEnRoute > 0 ? 'text-amber-700' : 'text-navy',
              },
              {
                label: 'IPC Hand Hygiene',
                value: summary ? `${summary.ipcCompliancePct}%` : '—',
                sub: summary ? `${summary.haiActiveCases} active HAI case(s)` : '',
                tone: summary && summary.ipcCompliancePct < 80 ? 'text-amber-700' : 'text-emerald-700',
              },
              {
                label: 'Mortuary Occupancy',
                value: summary ? `${summary.mortuaryOccupied} / ${summary.mortuaryTotal}` : '—',
                sub: 'Cold-room bay register',
                tone: 'text-navy',
              },
              {
                label: 'Biomed Overdue PM',
                value: summary ? String(summary.biomedOverduePm) : '—',
                sub: 'Maintenance alerts',
                tone: summary && summary.biomedOverduePm > 0 ? 'text-red-700' : 'text-emerald-700',
              },
              {
                label: 'Expired Staff Licenses',
                value: summary ? String(summary.expiredLicenses) : '—',
                sub: 'Credential compliance',
                tone: summary && summary.expiredLicenses > 0 ? 'text-red-700' : 'text-emerald-700',
              },
              {
                label: 'Expired Pharmacy SKUs',
                value: summary ? String(summary.expiredPharmacySkus) : '—',
                sub: 'FEFO batch monitoring',
                tone: summary && summary.expiredPharmacySkus > 0 ? 'text-red-700' : 'text-emerald-700',
              },
              {
                label: 'Ledger Net Surplus',
                value: summary ? `${summary.netSurplusXaf.toLocaleString()} XAF` : '—',
                sub: 'Posted revenue minus expenses',
                tone: summary && summary.netSurplusXaf < 0 ? 'text-red-700' : 'text-emerald-700',
              },
              {
                label: 'Chronic At-Risk',
                value: summary ? String(summary.chronicAtRisk) : '—',
                sub: 'HIV / TB / NCD adherence',
                tone: summary && summary.chronicAtRisk > 0 ? 'text-amber-700' : 'text-navy',
              },
              {
                label: 'Pending Bookings',
                value: summary ? String(summary.pendingBookings) : '—',
                sub: 'Self-service queue',
                tone: summary && summary.pendingBookings > 0 ? 'text-amber-700' : 'text-navy',
              },
              {
                label: 'Encrypted Backups',
                value: summary ? String(summary.backupsCount) : '—',
                sub: summary?.lastBackupAt
                  ? `Last: ${new Date(summary.lastBackupAt).toLocaleDateString()}`
                  : 'Run snapshot in Security tab',
                tone: 'text-navy',
              },
              {
                label: 'Audit Chain Events',
                value: summary ? String(summary.auditEventsCount) : '—',
                sub: 'SHA-256 tamper-evident log',
                tone: 'text-navy',
              },
            ].map((card) => (
              <div key={card.label} className="p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{card.label}</div>
                <div className={`mt-1 font-mono text-2xl font-bold tabular-nums ${card.tone}`}>{card.value}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">{card.sub}</div>
              </div>
            ))}
          </div>

          <PilotOnboardingChecklist />
        </div>
      )}

      {/* 2. SECURITY & AUTOMATED BACKUPS */}
      {subTab === 'security' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-md border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Compliance Score
              </div>
              <div
                className={`mt-1 font-mono text-3xl font-bold tabular-nums ${
                  complianceScore >= 80 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {complianceScore}%
              </div>
              <div className="mt-1 text-xs text-slate-500">RBAC, SHA-256 audit chain, Zod validation &amp; backups</div>
            </div>

            <div className="md:col-span-2 rounded-md border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-navy inline-flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5" />
                  Create Encrypted SHA-256 Backup Snapshot
                </div>
                <p className="text-[11px] text-slate-500">
                  Captures a cryptographic manifest across core clinical, registry, finance, and chained audit records.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={backupScope}
                  onChange={(e) => setBackupScope(e.target.value as typeof backupScope)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy"
                >
                  <option value="FULL_SCHEMA">FULL_SCHEMA</option>
                  <option value="CLINICAL_OPS">CLINICAL_OPS</option>
                  <option value="AUDIT_CHAIN">AUDIT_CHAIN</option>
                </select>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleRunBackup()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Run Snapshot
                </button>
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Control</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {checks.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 font-semibold text-navy">{c.label}</td>
                    <td
                      className={`py-2.5 px-3 font-mono font-bold ${
                        c.status === 'PASS' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {c.status}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{c.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <div className="border-b border-slate-200 px-4 py-2.5 text-xs font-bold text-navy">
              Backup Snapshot History ({backups.length})
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Snapshot Code</th>
                  <th className="py-2.5 px-3">Scope</th>
                  <th className="py-2.5 px-3">SHA-256 Digest</th>
                  <th className="py-2.5 px-3">Rows</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {backups.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No backup snapshots recorded yet. Run your first SHA-256 snapshot above.
                    </td>
                  </tr>
                ) : (
                  backups.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 px-4 font-mono font-semibold text-navy">{b.snapshotCode}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">{b.scope}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                        {b.checksumSha256.slice(0, 20)}…
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">{b.recordCount}</td>
                      <td
                        className={`py-2.5 px-3 font-mono font-bold ${
                          b.status === 'VERIFIED' ? 'text-emerald-700' : 'text-navy'
                        }`}
                      >
                        {b.status}
                      </td>
                      <td className="py-2.5 px-4 text-right print:hidden">
                        {b.status === 'VERIFIED' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verified
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleVerifyBackup(b.id)}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                          >
                            Verify Checksum
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. DHIS2 EXPORT, SELF-SERVICE BOOKINGS & MRN RESULTS LOOKUP */}
      {subTab === 'dhis2' && (
        <div className="space-y-4">
          <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-navy">DHIS2 Monthly HMIS Indicator Export</div>
                <div className="text-[11px] text-slate-500">
                  Live counts across births, deaths, OR, radiology, ICU, blood bank, EPI, HAI, referrals, chronic cohorts, dental &amp; physio.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <input
                  type="month"
                  value={dhisPeriod}
                  onChange={(e) => setDhisPeriod(e.target.value)}
                  className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => void handleExportDhis2('json')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportDhis2('csv')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 border border-slate-200 rounded-md divide-x divide-y divide-slate-200 text-xs">
              {dhisPreview.map((d) => (
                <div key={d.dataElement} className="p-2.5">
                  <div className="text-[10px] text-slate-500 truncate">{d.name}</div>
                  <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-navy">{d.value}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Self-service Appointment Booking Queue */}
          <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-navy inline-flex items-center gap-1.5">
                <CalendarPlus className="h-3.5 w-3.5" />
                Patient Self-Service Appointment Queue
              </div>
              <a
                href="/book"
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-navy hover:bg-slate-100 print:hidden"
              >
                <ExternalLink className="h-3 w-3" />
                Open Public Booking Page (/book)
              </a>
            </div>
            <form onSubmit={handleCreateBooking} className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs print:hidden">
              <input
                type="text"
                required
                placeholder="Patient Name *"
                value={bookingForm.patientName}
                onChange={(e) => setBookingForm({...bookingForm, patientName: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-1.5"
              />
              <input
                type="text"
                placeholder="Phone"
                value={bookingForm.phone}
                onChange={(e) => setBookingForm({...bookingForm, phone: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-1.5"
              />
              <input
                type="text"
                required
                placeholder="Department"
                value={bookingForm.department}
                onChange={(e) => setBookingForm({...bookingForm, department: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-1.5"
              />
              <input
                type="date"
                required
                value={bookingForm.preferredDate}
                onChange={(e) => setBookingForm({...bookingForm, preferredDate: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono"
              />
              <input
                type="text"
                placeholder="Reason for visit"
                value={bookingForm.reason}
                onChange={(e) => setBookingForm({...bookingForm, reason: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-1.5"
              />
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                Queue Request
              </button>
            </form>

            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2 px-3">Code</th>
                    <th className="py-2 px-3">Patient / Phone</th>
                    <th className="py-2 px-3">Department</th>
                    <th className="py-2 px-3">Preferred Slot</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right print:hidden">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {bookings.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        No booking requests in queue.
                      </td>
                    </tr>
                  ) : (
                    bookings.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2 px-3 font-mono font-semibold text-navy">{b.requestCode}</td>
                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-900">{b.patientName}</div>
                          <div className="text-[11px] text-slate-500">{b.phone || '—'}</div>
                        </td>
                        <td className="py-2 px-3 text-slate-700">{b.department}</td>
                        <td className="py-2 px-3 font-mono text-slate-700">
                          {b.preferredDate} {b.preferredTime}
                        </td>
                        <td
                          className={`py-2 px-3 font-mono font-bold ${
                            b.status === 'CONFIRMED'
                              ? 'text-emerald-700'
                              : b.status === 'CANCELLED'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {b.status}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap print:hidden">
                          {b.status === 'PENDING' && (
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleUpdateBookingStatus(b.id, 'CONFIRMED')}
                                className="rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleUpdateBookingStatus(b.id, 'CANCELLED')}
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Patient MRN Results Lookup */}
          <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
            <div className="text-xs font-bold text-navy inline-flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5" />
              Safe Radiology Results Lookup by MRN
            </div>
            <form onSubmit={handleLookupResults} className="flex flex-wrap gap-2 text-xs print:hidden">
              <input
                type="text"
                placeholder="Enter Patient MRN (e.g. MRN-1002)"
                value={lookupMrn}
                onChange={(e) => setLookupMrn(e.target.value)}
                className="w-64 rounded-md border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
              />
              <button
                type="submit"
                className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                Lookup Results
              </button>
            </form>
            {lookupResults !== null && (
              <div className="border border-slate-200 rounded-md divide-y divide-slate-200 text-xs">
                {lookupResults.length === 0 ? (
                  <div className="p-4 text-slate-500">No imaging results found for that MRN.</div>
                ) : (
                  lookupResults.map((res) => (
                    <div key={res.code} className="p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-navy">{res.code}</span>
                        <span className="mx-1.5 text-slate-400">·</span>
                        <span className="font-semibold text-slate-800">{res.type} — {res.study}</span>
                        <div className="text-slate-600 mt-0.5">{res.summary}</div>
                      </div>
                      <span className="font-mono font-bold text-navy">{res.status}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
