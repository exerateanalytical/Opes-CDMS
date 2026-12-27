import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useState} from 'react';
import {
  BarChart3,
  Clock,
  Download,
  FileCheck2,
  FileWarning,
  Loader2,
  Printer,
  RefreshCw,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {AnalyticsSummary} from '../shared/types.ts';

interface AnalyticsViewProps {
  onToast: (message: string) => void;
}

const WINDOWS = [
  {days: 7, label: '7 Days'},
  {days: 30, label: '30 Days'},
  {days: 90, label: '90 Days'},
  {days: 365, label: '1 Year'},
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

function csvCell(value: unknown): string {
  const s = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function AnalyticsView({onToast}: AnalyticsViewProps) {
  const {t} = useLanguage();
  const [windowDays, setWindowDays] = useState(30);
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTrendDate, setSelectedTrendDate] = useState<string | null>(null);

  const loadAnalytics = useCallback(async (days: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/v1/analytics?days=${days}`);
      if (!res.ok) throw new Error('Failed to load analytics');
      const json = (await res.json()) as AnalyticsSummary;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics(windowDays);
  }, [loadAnalytics, windowDays]);

  const exportCsv = () => {
    if (!data) return;
    const rows: string[] = [];
    rows.push(['Department Code', 'Department Name', 'Total', 'Finalized/Printed', 'In Review', 'Draft', 'Voided', 'Avg Sign-Off Hours'].map(csvCell).join(','));
    for (const d of data.byDepartment) {
      rows.push(
        [
          d.departmentCode,
          d.departmentName,
          d.total,
          d.finalized,
          d.inReview,
          d.draft,
          d.voided,
          d.avgFinalizeHours ?? '',
        ]
          .map(csvCell)
          .join(','),
      );
    }
    const blob = new Blob([rows.join('\n')], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `opes-analytics-${data.windowDays}d-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast('Exported analytics CSV report.');
  };

  const trendMax = Math.max(
    1,
    ...(data?.dailyTrend.flatMap((d) => [d.created, d.finalized]) ?? [1]),
  );
  const deptMax = Math.max(1, ...(data?.byDepartment.map((d) => d.total) ?? [1]));
  const typeMax = Math.max(1, ...(data?.byDocumentType.map((t) => t.count) ?? [1]));
  const statusTotal = Math.max(
    1,
    data?.byStatus.reduce((acc, s) => acc + s.count, 0) ?? 0,
  );

  // Donut arcs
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-navy">
            <BarChart3 className="h-6 w-6 text-navy" />
            Clinical Analytics & Turnaround
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Department volume, sign-off and co-sign turnaround speed, void rates, and template usage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            {WINDOWS.map((w) => (
              <button
                key={w.days}
                type="button"
                onClick={() => setWindowDays(w.days)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  windowDays === w.days
                    ? 'bg-navy text-white'
                    : 'text-slate-600 hover:text-slate-900'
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
            disabled={!data}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5 text-white" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 print:hidden"
          >
            <Printer className="h-3.5 w-3.5 text-navy" />
            Print
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-navy" />
          Calculating metrics...
        </div>
      ) : error || !data ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
          {error || 'No analytics data available.'}
        </div>
      ) : (
        <>
          {/* KPI strip */}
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
                  {selectedTrendDate && (() => {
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
                  {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                    const y = 160 - t * 130;
                    return (
                      <g key={t}>
                        <line x1="36" x2="628" y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                        <text x="28" y={y + 3} fontSize="9" fill="#64748B" textAnchor="end">
                          {Math.round(t * trendMax)}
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
                          <text
                            x={baseX + barW}
                            y="176"
                            fontSize="8.5"
                            fill="#64748B"
                            textAnchor="middle"
                          >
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
                  <p className="py-6 text-center text-xs text-slate-500">
                    No records created during this window.
                  </p>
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
                            <strong className="text-navy">{d.total}</strong> · avg{' '}
                            {formatHours(d.avgFinalizeHours)}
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
                  <p className="py-6 text-center text-xs text-slate-500">
                    No document types recorded in this window.
                  </p>
                ) : (
                  data.byDocumentType.map((t) => (
                    <div key={t.documentType} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 min-w-0 truncate">{t.label}</span>
                        <span className="font-bold text-navy shrink-0 tabular-nums">{t.count}</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-teal-clinical"
                          style={{width: `${(t.count / typeMax) * 100}%`}}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
