import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BedDouble,
  Building2,
  Clock,
  CreditCard,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileWarning,
  Loader2,
  PackageX,
  Printer,
  RefreshCw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {AnalyticsSummary} from '../shared/types.ts';

interface AnalyticsViewProps {
  onToast: (message: string) => void;
}

interface ExecutiveSuiteReport {
  generatedAt: string;
  windowDays: number;
  currency: string;
  dailyDigest: {
    dateIso: string;
    cashToday: number;
    mtnMomoToday: number;
    orangeMoneyToday: number;
    cardBankToday: number;
    insuranceToday: number;
    refundsToday: number;
    netRevenueToday: number;
    openShifts: number;
    closedShiftsToday: number;
    totalBeds: number;
    occupiedBeds: number;
    bedOccupancyPct: number;
    stockoutCount: number;
    lowStockCount: number;
    stockoutItems: Array<{sku: string; name: string; stockQty: number}>;
    lowStockItems: Array<{sku: string; name: string; stockQty: number; reorderLevel: number}>;
    unacknowledgedCriticalLabs: number;
    openCriticalAlerts: number;
    labCriticalAckRatePct: number;
  };
  mohSummary: {
    periodYm: string;
    indicators: Array<{code: string; indicator: string; department: string; value: number}>;
    dhis2Payload: {
      dataSet: string;
      period: string;
      completeDate: string;
      dataValues: Array<{dataElement: string; value: string}>;
    };
  };
  departmentTurnaround: Array<{
    department: string;
    volume: number;
    completionRatePct: number;
    avgMinutes: number | null;
    targetMinutes: number;
    pendingCount: number;
  }>;
  insuranceAging: {
    totalReceivables: number;
    totalOpenItems: number;
    buckets: {
      current0to30: {count: number; amount: number};
      days31to60: {count: number; amount: number};
      days61to90: {count: number; amount: number};
      over90: {count: number; amount: number};
    };
    byPayer: Array<{
      payerName: string;
      openClaims: number;
      totalOutstanding: number;
      over60Amount: number;
      currency: string;
    }>;
    items: Array<{
      refNumber: string;
      source: 'CLAIM' | 'INVOICE';
      patientName: string;
      patientMrn: string;
      payerName: string;
      status: string;
      outstandingAmount: number;
      currency: string;
      ageDays: number;
      bucket: '0-30d' | '31-60d' | '61-90d' | '90+d';
    }>;
  };
}

type ReportTab = 'digest' | 'moh' | 'tat' | 'aging' | 'documents';

const WINDOWS = [
  {days: 7, label: '7 Days'},
  {days: 30, label: '30 Days'},
  {days: 90, label: '90 Days'},
  {days: 365, label: '1 Year'},
];

const REPORT_TABS: Array<{id: ReportTab; label: string}> = [
  {id: 'digest', label: 'Daily Executive Digest'},
  {id: 'moh', label: 'MOH / DHIS2 Monthly'},
  {id: 'tat', label: 'Department Turnaround'},
  {id: 'aging', label: 'Insurance Aging & Claims'},
  {id: 'documents', label: 'Document Analytics'},
];

const STATUS_COLORS: Record<string, string> = {
  DRAFT: '#64748B',
  IN_REVIEW: '#D97706',
  FINALIZED: '#0F2942',
  PRINTED: '#0D8A72',
  VOID: '#BE123C',
};

function formatHours(hrs: number | null): string {
  if (hrs === null) return '—';
  if (hrs < 1) return `${Math.max(1, Math.round(hrs * 60))}m`;
  if (hrs >= 48) return `${(hrs / 24).toFixed(1)}d`;
  return `${hrs.toFixed(1)}h`;
}

function formatMoney(amount: number, currency: string): string {
  return `${Number(amount || 0).toLocaleString()} ${currency}`;
}

function csvCell(value: unknown): string {
  const s = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], {type: mimeType});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function AnalyticsView({onToast}: AnalyticsViewProps) {
  const {t} = useLanguage();
  const [activeTab, setActiveTab] = useState<ReportTab>('digest');
  const [windowDays, setWindowDays] = useState(30);
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [suite, setSuite] = useState<ExecutiveSuiteReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTrendDate, setSelectedTrendDate] = useState<string | null>(null);

  const loadAnalytics = useCallback(async (days: number) => {
    setLoading(true);
    setError(null);
    try {
      const [docRes, execRes] = await Promise.all([
        authFetch(`/api/v1/analytics?days=${days}`),
        authFetch(`/api/v1/reports/executive-suite?days=${days}`),
      ]);
      if (!docRes.ok) throw new Error('Failed to load document analytics');
      const docJson = (await docRes.json()) as AnalyticsSummary;
      setData(docJson);
      if (execRes.ok) {
        const execJson = (await execRes.json()) as ExecutiveSuiteReport;
        setSuite(execJson);
      } else {
        setSuite(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics(windowDays);
  }, [loadAnalytics, windowDays]);

  const exportDocumentCsv = () => {
    if (!data) return;
    const rows: string[] = [];
    rows.push(
      ['Department Code', 'Department Name', 'Total', 'Finalized/Printed', 'In Review', 'Draft', 'Voided', 'Avg Sign-Off Hours']
        .map(csvCell)
        .join(','),
    );
    for (const d of data.byDepartment) {
      rows.push(
        [d.departmentCode, d.departmentName, d.total, d.finalized, d.inReview, d.draft, d.voided, d.avgFinalizeHours ?? '']
          .map(csvCell)
          .join(','),
      );
    }
    downloadBlob(rows.join('\n'), `opes-analytics-${data.windowDays}d-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
    onToast('Exported document analytics CSV.');
  };

  const exportDhis2Json = () => {
    if (!suite) return;
    downloadBlob(
      JSON.stringify(suite.mohSummary.dhis2Payload, null, 2),
      `opes-dhis2-moh-${suite.mohSummary.periodYm}.json`,
      'application/json;charset=utf-8;',
    );
    onToast('Exported DHIS2 JSON dataset payload.');
  };

  const exportMohCsv = () => {
    if (!suite) return;
    const rows: string[] = [];
    rows.push(['Period', 'DHIS2 Data Element', 'MOH Indicator', 'Department', 'Count'].map(csvCell).join(','));
    for (const ind of suite.mohSummary.indicators) {
      rows.push([suite.mohSummary.periodYm, ind.code, ind.indicator, ind.department, ind.value].map(csvCell).join(','));
    }
    downloadBlob(rows.join('\n'), `opes-moh-summary-${suite.mohSummary.periodYm}.csv`, 'text/csv;charset=utf-8;');
    onToast('Exported Ministry of Health CSV report.');
  };

  const exportAgingCsv = () => {
    if (!suite) return;
    const rows: string[] = [];
    rows.push(['Reference #', 'Type', 'Patient Name', 'MRN', 'Payer', 'Status', 'Outstanding', 'Currency', 'Age (Days)', 'Bucket'].map(csvCell).join(','));
    for (const item of suite.insuranceAging.items) {
      rows.push(
        [
          item.refNumber,
          item.source,
          item.patientName,
          item.patientMrn,
          item.payerName,
          item.status,
          item.outstandingAmount,
          item.currency,
          item.ageDays,
          item.bucket,
        ]
          .map(csvCell)
          .join(','),
      );
    }
    downloadBlob(rows.join('\n'), `opes-insurance-aging-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
    onToast('Exported insurance aging receivables CSV.');
  };

  const trendMax = Math.max(1, ...(data?.dailyTrend.flatMap((d) => [d.created, d.finalized]) ?? [1]));
  const deptMax = Math.max(1, ...(data?.byDepartment.map((d) => d.total) ?? [1]));
  const typeMax = Math.max(1, ...(data?.byDocumentType.map((item) => item.count) ?? [1]));
  const statusTotal = Math.max(1, data?.byStatus.reduce((acc, s) => acc + s.count, 0) ?? 0);

  const donutSegments = (() => {
    if (!data) return [];
    const r = 42;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    return data.byStatus
      .filter((s) => s.count > 0)
      .map((s) => {
        const len = (s.count / statusTotal) * circ;
        const seg = {
          ...s,
          dasharray: `${len} ${circ - len}`,
          dashoffset: -offset,
          color: STATUS_COLORS[s.status] ?? '#0F2942',
        };
        offset += len;
        return seg;
      });
  })();

  const currency = suite?.currency || 'XAF';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-navy">
            <BarChart3 className="h-6 w-6 text-navy" />
            Executive Intelligence, MOH / DHIS2 &amp; Clinical Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Daily revenue &amp; Mobile Money digest, Ministry of Health / DHIS2 reporting, department TAT, and insurance aging receivables.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            {WINDOWS.map((w) => (
              <button
                key={w.days}
                type="button"
                onClick={() => setWindowDays(w.days)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  windowDays === w.days ? 'bg-navy text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics(windowDays)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5 text-navy" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5 text-navy" />
            Print
          </button>
        </div>
      </div>

      {/* Report Suite Tab Switcher */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2 print:hidden">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === tab.id
                ? 'bg-navy text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-navy" />
          Compiling live hospital executive metrics...
        </div>
      ) : error || !data ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
          {error || 'No analytics data available.'}
        </div>
      ) : (
        <>
          {/* TAB 1: DAILY EXECUTIVE DIGEST */}
          {activeTab === 'digest' && suite && (
            <div className="space-y-5">
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                    <span className="truncate">Net Revenue Today ({suite.dailyDigest.dateIso})</span>
                    <CreditCard className="h-4 w-4 text-navy shrink-0" />
                  </div>
                  <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-navy">
                    {formatMoney(suite.dailyDigest.netRevenueToday, currency)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">
                    Cash: {formatMoney(suite.dailyDigest.cashToday, currency)} · {suite.dailyDigest.openShifts} open / {suite.dailyDigest.closedShiftsToday} closed shifts
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                    <span className="truncate">Mobile Money Collected Today</span>
                    <Smartphone className="h-4 w-4 text-navy shrink-0" />
                  </div>
                  <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-navy">
                    {formatMoney(suite.dailyDigest.mtnMomoToday + suite.dailyDigest.orangeMoneyToday, currency)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">
                    MTN MoMo: {suite.dailyDigest.mtnMomoToday.toLocaleString()} · Orange: {suite.dailyDigest.orangeMoneyToday.toLocaleString()}
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                    <span className="truncate">Inpatient Bed Occupancy</span>
                    <BedDouble className="h-4 w-4 text-navy shrink-0" />
                  </div>
                  <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-navy">
                    {suite.dailyDigest.bedOccupancyPct}%
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">
                    {suite.dailyDigest.occupiedBeds} occupied of {suite.dailyDigest.totalBeds} total ward beds
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                    <span className="truncate">Safety &amp; Stockout Watch</span>
                    <ShieldAlert className="h-4 w-4 text-navy shrink-0" />
                  </div>
                  <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-navy">
                    {suite.dailyDigest.stockoutCount} out / {suite.dailyDigest.unacknowledgedCriticalLabs} crit
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">
                    {suite.dailyDigest.lowStockCount} low-stock drugs · Critical Lab Ack {suite.dailyDigest.labCriticalAckRatePct}%
                  </div>
                </div>
              </div>

              {/* Channel Breakdown + Stockout / Low-Stock Watchlist */}
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
                  <h2 className="text-sm font-bold text-navy">Daily Revenue Channel Breakdown</h2>
                  <p className="text-xs text-slate-500">Live aggregation across open and closed cashier shifts</p>
                  <div className="mt-4 divide-y divide-slate-100 text-sm">
                    {[
                      {label: 'Cash Desk Collections', amount: suite.dailyDigest.cashToday},
                      {label: 'MTN Mobile Money (MoMo)', amount: suite.dailyDigest.mtnMomoToday},
                      {label: 'Orange Money', amount: suite.dailyDigest.orangeMoneyToday},
                      {label: 'Card & Bank Transfers', amount: suite.dailyDigest.cardBankToday},
                      {label: 'Insurance Co-Pays', amount: suite.dailyDigest.insuranceToday},
                      {label: 'Cash Refunds (-)', amount: -suite.dailyDigest.refundsToday},
                    ].map((row) => (
                      <div key={row.label} className="flex items-center justify-between py-2.5">
                        <span className="text-slate-700">{row.label}</span>
                        <span className="font-mono font-semibold tabular-nums text-navy">
                          {formatMoney(row.amount, currency)}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between pt-3 font-bold">
                      <span className="text-navy">Net Collected Today</span>
                      <span className="font-mono tabular-nums text-navy">
                        {formatMoney(suite.dailyDigest.netRevenueToday, currency)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-2 text-sm font-bold text-navy">
                        <PackageX className="h-4 w-4 text-navy" />
                        Pharmacy Stockouts &amp; Low-Stock Reorder Watch
                      </h2>
                      <p className="text-xs text-slate-500">
                        {suite.dailyDigest.stockoutCount} zero-stock items · {suite.dailyDigest.lowStockCount} below reorder threshold
                      </p>
                    </div>
                    {suite.dailyDigest.unacknowledgedCriticalLabs > 0 && (
                      <span className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {suite.dailyDigest.unacknowledgedCriticalLabs} Critical Lab Pending Read-Back
                      </span>
                    )}
                  </div>

                  {suite.dailyDigest.stockoutItems.length === 0 && suite.dailyDigest.lowStockItems.length === 0 ? (
                    <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
                      All formulary medications are currently above reorder levels.
                    </div>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 uppercase">
                            <th className="py-2 pr-3">SKU</th>
                            <th className="py-2 pr-3">Medication</th>
                            <th className="py-2 pr-3 text-right">On Hand</th>
                            <th className="py-2 pr-3 text-right">Reorder</th>
                            <th className="py-2 text-right">Alert</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {suite.dailyDigest.stockoutItems.map((it) => (
                            <tr key={`out-${it.sku}`}>
                              <td className="py-2 pr-3 font-mono text-slate-600">{it.sku}</td>
                              <td className="py-2 pr-3 font-medium text-navy">{it.name}</td>
                              <td className="py-2 pr-3 text-right font-mono font-bold text-rose-700">{it.stockQty}</td>
                              <td className="py-2 pr-3 text-right font-mono text-slate-500">—</td>
                              <td className="py-2 text-right">
                                <span className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-800">
                                  STOCKOUT
                                </span>
                              </td>
                            </tr>
                          ))}
                          {suite.dailyDigest.lowStockItems.map((it) => (
                            <tr key={`low-${it.sku}`}>
                              <td className="py-2 pr-3 font-mono text-slate-600">{it.sku}</td>
                              <td className="py-2 pr-3 font-medium text-navy">{it.name}</td>
                              <td className="py-2 pr-3 text-right font-mono font-semibold text-amber-800">{it.stockQty}</td>
                              <td className="py-2 pr-3 text-right font-mono text-slate-500">{it.reorderLevel}</td>
                              <td className="py-2 text-right">
                                <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800">
                                  LOW STOCK
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MONTHLY MOH & DHIS2 SUMMARY */}
          {activeTab === 'moh' && suite && (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-bold text-navy">
                      <Building2 className="h-4 w-4 text-navy" />
                      Ministry of Health (MOH) &amp; DHIS2 Monthly Service Summary
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Reporting Period <span className="font-mono font-semibold text-navy">{suite.mohSummary.periodYm}</span> · Dataset{' '}
                      <span className="font-mono">{suite.mohSummary.dhis2Payload.dataSet}</span> ({windowDays}-day window)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 print:hidden">
                    <button
                      type="button"
                      onClick={exportDhis2Json}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-hover"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export DHIS2 JSON
                    </button>
                    <button
                      type="button"
                      onClick={exportMohCsv}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-navy" />
                      Export MOH CSV
                    </button>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                        <th className="px-3 py-2.5">DHIS2 Element Code</th>
                        <th className="px-3 py-2.5">Clinical Indicator</th>
                        <th className="px-3 py-2.5">Department</th>
                        <th className="px-3 py-2.5 text-right">Reported Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {suite.mohSummary.indicators.map((ind) => (
                        <tr key={ind.code}>
                          <td className="px-3 py-2.5 font-mono text-xs font-semibold text-slate-600">{ind.code}</td>
                          <td className="px-3 py-2.5 font-medium text-navy">{ind.indicator}</td>
                          <td className="px-3 py-2.5 text-xs text-slate-600">{ind.department}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-base font-bold tabular-nums text-navy">
                            {ind.value.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: DEPARTMENT TURNAROUND METRICS */}
          {activeTab === 'tat' && suite && (
            <div className="space-y-5">
              <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
                {suite.departmentTurnaround.map((dept) => {
                  const withinSla = dept.avgMinutes === null || dept.avgMinutes <= dept.targetMinutes;
                  return (
                    <div key={dept.department} className="rounded-xl border border-slate-200 bg-white p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="flex items-center gap-2 text-sm font-bold text-navy">
                            <Activity className="h-4 w-4 text-navy" />
                            {dept.department}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Target SLA: ≤ {dept.targetMinutes} min · {dept.pendingCount} pending in queue
                          </p>
                        </div>
                        <span
                          className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold ${
                            withinSla
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {withinSla ? 'ON SLA' : 'ABOVE TARGET'}
                        </span>
                      </div>
                      <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-3">
                        <div>
                          <div className="text-[11px] uppercase text-slate-500">Volume</div>
                          <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-navy">
                            {dept.volume.toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] uppercase text-slate-500">Completion</div>
                          <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-navy">
                            {dept.completionRatePct}%
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] uppercase text-slate-500">Avg TAT</div>
                          <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-navy">
                            {dept.avgMinutes !== null ? `${dept.avgMinutes}m` : '—'}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: INSURANCE AGING RECEIVABLES & UNPAID CLAIMS */}
          {activeTab === 'aging' && suite && (
            <div className="space-y-5">
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  {label: '0–30 Days (Current)', b: suite.insuranceAging.buckets.current0to30, tone: 'text-navy'},
                  {label: '31–60 Days Past Due', b: suite.insuranceAging.buckets.days31to60, tone: 'text-amber-800'},
                  {label: '61–90 Days Overdue', b: suite.insuranceAging.buckets.days61to90, tone: 'text-rose-700'},
                  {label: '90+ Days Delinquent', b: suite.insuranceAging.buckets.over90, tone: 'text-rose-900'},
                ].map((card) => (
                  <div key={card.label} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
                    <div className="text-xs font-semibold text-slate-500">{card.label}</div>
                    <div className={`mt-2 text-2xl font-bold font-mono tabular-nums ${card.tone}`}>
                      {formatMoney(card.b.amount, currency)}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 tabular-nums">{card.b.count} open claim(s) / invoice(s)</div>
                  </div>
                ))}
              </div>

              {/* Payer Summary Table */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-navy">Receivables by Insurance Payer / Corporate Account</h2>
                    <p className="text-xs text-slate-500">
                      Total Open Receivables: <span className="font-mono font-bold text-navy">{formatMoney(suite.insuranceAging.totalReceivables, currency)}</span> across {suite.insuranceAging.totalOpenItems} open items
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={exportAgingCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-hover print:hidden"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Aging CSV
                  </button>
                </div>

                {suite.insuranceAging.byPayer.length === 0 ? (
                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
                    No unpaid insurance claims or open receivables at this time.
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                          <th className="px-3 py-2">Payer / Insurer</th>
                          <th className="px-3 py-2 text-right">Open Items</th>
                          <th className="px-3 py-2 text-right">Total Outstanding</th>
                          <th className="px-3 py-2 text-right">Over 60 Days</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {suite.insuranceAging.byPayer.map((p) => (
                          <tr key={p.payerName}>
                            <td className="px-3 py-2.5 font-semibold text-navy">{p.payerName}</td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums">{p.openClaims}</td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-navy">
                              {formatMoney(p.totalOutstanding, p.currency)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-rose-700">
                              {formatMoney(p.over60Amount, p.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Open Unpaid Claims & Invoices Detail */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-sm font-bold text-navy">Unpaid Claims &amp; Open Invoices Aging Ledger</h2>
                <p className="text-xs text-slate-500">Sorted oldest first to prioritize insurer follow-up</p>
                {suite.insuranceAging.items.length === 0 ? (
                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
                    All claims and invoices are settled.
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                          <th className="px-3 py-2">Reference #</th>
                          <th className="px-3 py-2">Patient</th>
                          <th className="px-3 py-2">Payer</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2 text-right">Age</th>
                          <th className="px-3 py-2 text-right">Outstanding</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {suite.insuranceAging.items.map((item) => (
                          <tr key={`${item.source}-${item.refNumber}`}>
                            <td className="px-3 py-2 font-mono font-semibold text-navy">
                              {item.refNumber}{' '}
                              <span className="text-[10px] font-normal text-slate-500">({item.source})</span>
                            </td>
                            <td className="px-3 py-2 text-slate-700">
                              {item.patientName}{' '}
                              {item.patientMrn && <span className="font-mono text-slate-500">({item.patientMrn})</span>}
                            </td>
                            <td className="px-3 py-2 text-slate-700">{item.payerName}</td>
                            <td className="px-3 py-2 font-mono text-slate-600">{item.status}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                                  item.ageDays > 60
                                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                                    : item.ageDays > 30
                                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                                      : 'border-slate-200 bg-slate-50 text-slate-700'
                                }`}
                              >
                                {item.ageDays}d ({item.bucket})
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold tabular-nums text-navy">
                              {formatMoney(item.outstandingAmount, item.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: CLINICAL DOCUMENTS ANALYTICS (PRESERVED) */}
          {activeTab === 'documents' && (
            <div className="space-y-6">
              <div className="flex justify-end print:hidden">
                <button
                  type="button"
                  disabled={!data}
                  onClick={exportDocumentCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5 text-white" />
                  Export Document Analytics CSV
                </button>
              </div>

              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                    <span className="truncate">Records Created</span>
                    <FileCheck2 className="h-4 w-4 text-navy shrink-0" />
                  </div>
                  <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-navy">{data.totals.documents}</div>
                  <div className="mt-1 text-xs text-slate-500 truncate tabular-nums">
                    {data.totals.finalized + data.totals.printed} finalized · {data.totals.printTotal} prints
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                    <span className="truncate">Avg Sign-Off Turnaround</span>
                    <Clock className="h-4 w-4 text-navy shrink-0" />
                  </div>
                  <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-navy">
                    {formatHours(data.totals.avgFinalizeHours)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 truncate tabular-nums">
                    Avg co-sign: {formatHours(data.totals.avgCosignHours)} · {data.totals.awaitingCosign} waiting
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                    <span className="truncate">Void Rate &amp; Addendums</span>
                    <FileWarning className="h-4 w-4 text-navy shrink-0" />
                  </div>
                  <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-navy">
                    {data.totals.voidRatePercent}%
                  </div>
                  <div className="mt-1 text-xs text-slate-500 truncate tabular-nums">
                    {data.totals.voided} voided · {data.totals.addendums} addendums issued
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                    <span className="truncate">Template Library</span>
                    <BarChart3 className="h-4 w-4 text-navy shrink-0" />
                  </div>
                  <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-navy">
                    {data.totals.templatesTotal}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 truncate tabular-nums">
                    {data.totals.customTemplates} custom · {data.totals.draftTemplates} draft templates
                  </div>
                </div>
              </div>

              {/* Trend + Donut row */}
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-navy">{t('wsx.analyticsDaily')}</h2>
                      <p className="text-xs text-slate-500">
                        Records created vs finalized over the last {data.dailyTrend.length} days
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600">
                      {selectedTrendDate &&
                        (() => {
                          const pt = data.dailyTrend.find((d) => d.date === selectedTrendDate);
                          if (!pt) return null;
                          return (
                            <span className="font-mono tabular-nums text-navy bg-slate-100 px-2 py-0.5 rounded-sm">
                              {pt.date}: {pt.created} created · {pt.finalized} finalized
                            </span>
                          );
                        })()}
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-navy" /> Created
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-teal-clinical" /> Finalized
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 w-full">
                    <svg viewBox="0 0 640 190" className="w-full h-auto max-h-52 block" preserveAspectRatio="xMidYMid meet">
                      {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
                        const y = 160 - tick * 130;
                        return (
                          <g key={tick}>
                            <line x1="36" x2="628" y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                            <text x="28" y={y + 3} fontSize="9" fill="#64748B" textAnchor="end">
                              {Math.round(tick * trendMax)}
                            </text>
                          </g>
                        );
                      })}
                      {data.dailyTrend.map((pt, idx) => {
                        const step = 580 / Math.max(1, data.dailyTrend.length);
                        const baseX = 42 + idx * step;
                        const barW = Math.min(14, step * 0.34);
                        const cH = (pt.created / trendMax) * 130;
                        const fH = (pt.finalized / trendMax) * 130;
                        const isSelected = selectedTrendDate === pt.date;
                        return (
                          <g
                            key={pt.date}
                            className="cursor-pointer"
                            onMouseEnter={() => setSelectedTrendDate(pt.date)}
                            onClick={() => setSelectedTrendDate((cur) => (cur === pt.date ? null : pt.date))}
                          >
                            <rect
                              x={baseX - 2}
                              y={24}
                              width={Math.max(step - 2, barW * 2 + 6)}
                              height={140}
                              fill={isSelected ? 'rgba(15, 41, 66, 0.05)' : 'transparent'}
                            />
                            <rect
                              x={baseX}
                              y={160 - cH}
                              width={barW}
                              height={Math.max(cH, pt.created > 0 ? 3 : 0)}
                              rx="2"
                              fill="#0F2942"
                            >
                              <title>{`${pt.date}: ${pt.created} created`}</title>
                            </rect>
                            <rect
                              x={baseX + barW + 2}
                              y={160 - fH}
                              width={barW}
                              height={Math.max(fH, pt.finalized > 0 ? 3 : 0)}
                              rx="2"
                              fill="#0D8A72"
                            >
                              <title>{`${pt.date}: ${pt.finalized} finalized`}</title>
                            </rect>
                            {idx % Math.max(2, Math.ceil(data.dailyTrend.length / 8)) === 0 && (
                              <text x={baseX + barW} y="176" fontSize="8.5" fill="#64748B" textAnchor="middle">
                                {pt.date.slice(5)}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-4">
                  <h2 className="text-sm font-bold text-navy">{t('wsx.analyticsStatus')}</h2>
                  <p className="text-xs text-slate-500">Current distribution in selected window</p>
                  <div className="mt-4 flex flex-col items-center gap-4">
                    <svg viewBox="0 0 120 120" className="h-36 w-36">
                      <circle cx="60" cy="60" r="42" fill="none" stroke="#F1F5F9" strokeWidth="16" />
                      {donutSegments.map((seg) => (
                        <circle
                          key={seg.status}
                          cx="60"
                          cy="60"
                          r="42"
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="16"
                          strokeDasharray={seg.dasharray}
                          strokeDashoffset={seg.dashoffset}
                          transform="rotate(-90 60 60)"
                        >
                          <title>{`${seg.label}: ${seg.count}`}</title>
                        </circle>
                      ))}
                      <text x="60" y="57" textAnchor="middle" fontSize="18" fontWeight="700" fill="#0F2942">
                        {data.totals.documents}
                      </text>
                      <text x="60" y="71" textAnchor="middle" fontSize="9" fill="#64748B">
                        RECORDS
                      </text>
                    </svg>
                    <div className="grid w-full grid-cols-2 gap-2 text-xs">
                      {data.byStatus.map((s) => (
                        <div key={s.status} className="flex items-center justify-between rounded bg-slate-50 px-2 py-1">
                          <span className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{backgroundColor: STATUS_COLORS[s.status] ?? '#0F2942'}}
                            />
                            {s.label}
                          </span>
                          <span className="font-bold text-navy">{s.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Department volume + doc types */}
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-7">
                  <h2 className="text-sm font-bold text-navy">{t('wsx.analyticsDept')}</h2>
                  <p className="text-xs text-slate-500">
                    Stacked by record status with average time from creation to finalization
                  </p>
                  <div className="mt-4 space-y-3">
                    {data.byDepartment.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">No records created during this window.</p>
                    ) : (
                      data.byDepartment.slice(0, 12).map((d) => {
                        const widthPct = (d.total / deptMax) * 100;
                        const finW = (d.finalized / Math.max(1, d.total)) * widthPct;
                        const revW = (d.inReview / Math.max(1, d.total)) * widthPct;
                        const drfW = (d.draft / Math.max(1, d.total)) * widthPct;
                        const vdW = (d.voided / Math.max(1, d.total)) * widthPct;
                        return (
                          <div key={d.departmentCode} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-navy min-w-0 truncate">
                                {d.departmentCode}{' '}
                                <span className="font-normal text-slate-500">· {d.departmentName}</span>
                              </span>
                              <span className="text-xs text-slate-600 shrink-0 tabular-nums">
                                <strong className="text-navy">{d.total}</strong> · avg {formatHours(d.avgFinalizeHours)}
                              </span>
                            </div>
                            <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                              <div style={{width: `${finW}%`, backgroundColor: '#0F2942'}} title={`Finalized/Printed: ${d.finalized}`} />
                              <div style={{width: `${revW}%`, backgroundColor: '#D97706'}} title={`In Review: ${d.inReview}`} />
                              <div style={{width: `${drfW}%`, backgroundColor: '#64748B'}} title={`Draft: ${d.draft}`} />
                              <div style={{width: `${vdW}%`, backgroundColor: '#BE123C'}} title={`Voided: ${d.voided}`} />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-5">
                  <h2 className="text-sm font-bold text-navy">{t('wsx.analyticsTypes')}</h2>
                  <p className="text-xs text-slate-500">Most actively generated form classes</p>
                  <div className="mt-4 space-y-2.5">
                    {data.byDocumentType.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">No document types recorded in this window.</p>
                    ) : (
                      data.byDocumentType.map((item) => (
                        <div key={item.documentType} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-800 min-w-0 truncate">{item.label}</span>
                            <span className="font-bold text-navy shrink-0 tabular-nums">{item.count}</span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-teal-clinical"
                              style={{width: `${(item.count / typeMax) * 100}%`}}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
