import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {apiFetch} from '../lib/api.ts';

type AuditDomainId =
  | 'forms_fields'
  | 'apis_security'
  | 'content_seo'
  | 'research_workflows'
  | 'pages_navigation'
  | 'ui_mobile';

type AuditStatus = 'PASS' | 'WARN' | 'FAIL';

interface AuditCheck {
  id: string;
  domain: AuditDomainId;
  title: string;
  target: string;
  status: AuditStatus;
  metric: string;
  summary: string;
  details: string[];
  remediation?: string;
}

interface AuditDomainSummary {
  id: AuditDomainId;
  label: string;
  description: string;
  totalChecks: number;
  passed: number;
  warnings: number;
  failed: number;
  score: number;
  status: AuditStatus;
}

interface PlatformAuditReport {
  generatedAt: string;
  durationMs: number;
  overallScore: number;
  overallStatus: AuditStatus;
  summary: {
    totalChecks: number;
    passed: number;
    warnings: number;
    failed: number;
  };
  metrics: {
    templates: number;
    hospitalTemplates: number;
    researchTemplates: number;
    departments?: number;
    sections: number;
    fields: number;
    fieldWidgetTypes: number;
    blogPosts: number;
    faqEntries: number;
    demoRoles: number;
    languages: number;
    apiRoutes: number;
    mutatingRoutes: number;
    studies: number;
  };
  domains: AuditDomainSummary[];
  checks: AuditCheck[];
}

interface AdminPlatformAuditSectionProps {
  onToast?: (msg: string) => void;
}

function statusChipClasses(status: AuditStatus): string {
  if (status === 'PASS') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (status === 'WARN') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-red-50 text-red-800 border-red-200';
}

function statusLabel(status: AuditStatus): string {
  if (status === 'PASS') return 'Pass';
  if (status === 'WARN') return 'Warning';
  return 'Fail';
}

export function AdminPlatformAuditSection({onToast}: AdminPlatformAuditSectionProps) {
  const [report, setReport] = useState<PlatformAuditReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDomain, setSelectedDomain] = useState<'ALL' | AuditDomainId>('ALL');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | AuditStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const loadAudit = useCallback(async (recordRun = false) => {
    if (recordRun) setRunning(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<PlatformAuditReport>(
        recordRun ? '/api/v1/admin/platform-audit/run' : '/api/v1/admin/platform-audit',
        recordRun ? {method: 'POST'} : undefined,
      );
      setReport(data);
      if (recordRun) {
        onToast?.(
          `Full platform audit completed: ${data.overallScore}% (${data.summary.passed}/${data.summary.totalChecks} checks passed).`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute live platform audit.');
    } finally {
      setLoading(false);
      setRunning(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadAudit(false);
  }, [loadAudit]);

  const filteredChecks = useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.checks.filter((check) => {
      if (selectedDomain !== 'ALL' && check.domain !== selectedDomain) return false;
      if (severityFilter !== 'ALL' && check.status !== severityFilter) return false;
      if (!q) return true;
      return (
        check.id.toLowerCase().includes(q) ||
        check.title.toLowerCase().includes(q) ||
        check.target.toLowerCase().includes(q) ||
        check.summary.toLowerCase().includes(q) ||
        check.details.some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [report, selectedDomain, severityFilter, searchQuery]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({...prev, [id]: !prev[id]}));
  };

  const handleExportJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `opes-platform-audit-${report.generatedAt.slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast?.('Exported full Platform Audit report as JSON.');
  };

  const handleExportCsv = () => {
    if (!report) return;
    const escapeCell = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    const header = ['Check ID', 'Domain', 'Title', 'Target', 'Status', 'Metric', 'Summary'].join(',');
    const rows = report.checks.map((c) =>
      [c.id, c.domain, c.title, c.target, c.status, c.metric, c.summary].map(escapeCell).join(','),
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `opes-platform-audit-${report.generatedAt.slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast?.('Exported Platform Audit checklist as CSV.');
  };

  return (
    <div className="space-y-5">
      {/* Top Diagnostic Header Strip */}
      <section className="rounded-md border border-slate-200 bg-white p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-slate-700 shrink-0" />
              <h2 className="font-display text-xl font-bold text-slate-900 tracking-tight">
                Live Platform Audit &amp; Integrity Console
              </h2>
            </div>
            <p className="text-xs text-slate-600 max-w-2xl">
              {report
                ? `Live verification across ${report.metrics.demoRoles} demo roles, ${report.metrics.templates.toLocaleString()} templates (${report.metrics.departments ?? 31} departments), ${report.metrics.fields.toLocaleString()} fields, ${report.metrics.apiRoutes} API routes (${report.metrics.mutatingRoutes} mutating), ${report.metrics.blogPosts} blog posts, ${report.metrics.faqEntries} FAQs, pricing, mobile layouts, and global security controls.`
                : 'Real-time verification across all pages, demo roles, clinical & research forms, API routes, blog posts, FAQ, pricing, mobile layouts, and global security controls.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAudit(true)}
              disabled={running || loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
              {running ? 'Running Full Audit…' : 'Run Live Audit'}
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              disabled={!report}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!report}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Overall Score & Scale Telemetry */}
        {report && (
          <div className="mt-5 pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Health Score</div>
              <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-emerald-700">
                {report.overallScore}%
              </div>
              <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                {report.summary.passed}/{report.summary.totalChecks} passed
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Templates</div>
              <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {report.metrics.templates.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                {report.metrics.hospitalTemplates.toLocaleString()} + {report.metrics.researchTemplates}
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Form Fields</div>
              <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {report.metrics.fields.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                {report.metrics.sections.toLocaleString()} sections
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">API Routes</div>
              <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {report.metrics.apiRoutes}
              </div>
              <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                {report.metrics.mutatingRoutes} guarded writes
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Demo Roles</div>
              <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {report.metrics.demoRoles}
              </div>
              <div className="text-[10px] text-slate-500">4 CDMS + 5 Trials/API</div>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Blog Articles</div>
              <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {report.metrics.blogPosts}
              </div>
              <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                {report.metrics.faqEntries} FAQ answers
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Languages</div>
              <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {report.metrics.languages}
              </div>
              <div className="text-[10px] text-slate-500">{report.metrics.fieldWidgetTypes} field widgets</div>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Last Scan</div>
              <div className="mt-0.5 text-sm font-bold font-mono tabular-nums text-slate-900">
                {report.durationMs} ms
              </div>
              <div className="text-[10px] text-slate-500 font-mono tabular-nums truncate">
                {new Date(report.generatedAt).toLocaleTimeString()}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Error State */}
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 flex items-center justify-between gap-3">
          <div className="text-xs font-medium text-red-800">{error}</div>
          <button
            type="button"
            onClick={() => void loadAudit(false)}
            className="px-3 py-1.5 rounded-md border border-red-300 bg-white text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer shrink-0"
          >
            Retry Audit
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !report ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {Array.from({length: 6}).map((_, idx) => (
            <div key={idx} className="h-28 rounded-md border border-slate-200 bg-white p-4 space-y-2.5 animate-pulse">
              <div className="h-3.5 w-36 rounded bg-slate-200" />
              <div className="h-6 w-20 rounded bg-slate-200" />
              <div className="h-2.5 w-full rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : report ? (
        <>
          {/* 6-Card Domain Scoreboard */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {report.domains.map((dom) => {
              const active = selectedDomain === dom.id;
              return (
                <button
                  key={dom.id}
                  type="button"
                  onClick={() => setSelectedDomain(active ? 'ALL' : dom.id)}
                  className={`text-left rounded-md border p-4 transition-colors cursor-pointer bg-white ${
                    active ? 'border-teal-700 ring-1 ring-teal-700/20' : 'border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900">{dom.label}</div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold font-mono tabular-nums ${statusChipClasses(dom.status)}`}
                    >
                      {dom.score}%
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{dom.description}</p>
                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600">
                    <span>
                      {dom.passed}/{dom.totalChecks} passed
                    </span>
                    <span>
                      {dom.warnings} warn · {dom.failed} fail
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Filter Bar + Drill-Down Findings Table */}
          <section className="rounded-md border border-slate-200 bg-white overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Domain Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
                <button
                  type="button"
                  onClick={() => setSelectedDomain('ALL')}
                  className={`px-2.5 py-1.5 rounded text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    selectedDomain === 'ALL'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  All Checks ({report.checks.length})
                </button>
                {report.domains.map((dom) => (
                  <button
                    key={dom.id}
                    type="button"
                    onClick={() => setSelectedDomain(dom.id)}
                    className={`px-2.5 py-1.5 rounded text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      selectedDomain === dom.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {dom.label}
                  </button>
                ))}
              </div>

              {/* Search & Severity Filters */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter checks or metrics…"
                    className="h-8 pl-8 pr-3 w-48 rounded-md border border-slate-300 bg-white text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
                  {(['ALL', 'PASS', 'WARN', 'FAIL'] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeverityFilter(sev)}
                      className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        severityFilter === sev
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {sev === 'ALL' ? 'All' : statusLabel(sev)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="py-2.5 px-4 w-24">Check</th>
                    <th className="py-2.5 px-4">Audit Control &amp; Target</th>
                    <th className="py-2.5 px-4 w-48">Measured Metric</th>
                    <th className="py-2.5 px-4 w-28">Status</th>
                    <th className="py-2.5 px-4 w-24 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredChecks.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 px-4 text-center text-slate-500">
                        No audit checks match your current domain or severity filter.
                      </td>
                    </tr>
                  ) : (
                    filteredChecks.map((check) => {
                      const isExpanded = Boolean(expandedIds[check.id]);
                      return (
                        <tr key={check.id} className="align-top hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono font-semibold text-slate-700 whitespace-nowrap">
                            {check.id}
                          </td>
                          <td className="py-3 px-4 space-y-1">
                            <div className="font-semibold text-slate-900">{check.title}</div>
                            <div className="text-[11px] font-mono text-slate-500">{check.target}</div>
                            <p className="text-slate-600 leading-relaxed">{check.summary}</p>
                            {isExpanded && (
                              <div className="mt-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 space-y-1">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                                  Verification Evidence
                                </div>
                                <ul className="space-y-1 text-[11px] text-slate-700">
                                  {check.details.map((line, i) => (
                                    <li key={i} className="font-mono">
                                      • {line}
                                    </li>
                                  ))}
                                </ul>
                                {check.remediation && (
                                  <div className="pt-1.5 text-[11px] font-medium text-amber-800">
                                    Recommended action: {check.remediation}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-800 whitespace-nowrap">
                            {check.metric}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${statusChipClasses(check.status)}`}
                            >
                              {check.status === 'PASS' ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : check.status === 'WARN' ? (
                                <AlertTriangle className="w-3 h-3" />
                              ) : (
                                <XCircle className="w-3 h-3" />
                              )}
                              {statusLabel(check.status)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleExpand(check.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 hover:text-teal-950 cursor-pointer"
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronDown className="w-3.5 h-3.5" /> Hide
                                </>
                              ) : (
                                <>
                                  <ChevronRight className="w-3.5 h-3.5" /> Inspect
                                </>
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
