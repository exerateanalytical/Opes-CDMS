import {useCallback, useEffect, useState} from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Database,
  KeyRound,
  RefreshCw,
  ServerCrash,
  Webhook,
} from 'lucide-react';
import {apiFetch} from '../lib/api.ts';
import {ROLE_LABELS} from '../shared/permissions.ts';

export interface AdminChartsData {
  generatedAt: string;
  windowDays: number;
  documentsTrend: Array<{
    date: string;
    label: string;
    created: number;
    finalized: number;
  }>;
  securityTrend: Array<{
    date: string;
    label: string;
    failedLogins: number;
    serverErrors: number;
  }>;
  formsByDepartment: Array<{
    departmentCode: string;
    departmentName: string;
    count: number;
  }>;
  usersByRole: Array<{
    role: string;
    active: number;
    inactive: number;
    total: number;
  }>;
  blogByStatus: Array<{status: string; count: number}>;
  suggestionsByStatus: Array<{status: string; count: number}>;
  paymentsByStatus: Array<{status: string; count: number; totalCents: number; currency: string}>;
  paymentsByProvider: Array<{provider: string; count: number}>;
  webhooksByStatus: Array<{status: string; count: number}>;
  pulse: {
    activeSessions: number;
    failedLogins7d: number;
    serverErrors7d: number;
    backupsCount: number;
    totalDocuments: number;
    totalTemplates: number;
    queuedInquiries: number;
    webhooksTotal: number;
    webhooksFailed: number;
  };
}

interface AdminOverviewChartsProps {
  refreshSignal?: number;
  onNavigate?: (section: 'forms' | 'users' | 'blog' | 'suggestions' | 'billing' | 'cpanel-deep') => void;
}

const WINDOW_OPTIONS = [7, 14, 30, 90] as const;

const STATUS_COLOR_MAP: Record<string, string> = {
  PUBLISHED: '#0D8A72',
  DRAFT: '#64748B',
  ARCHIVED: '#94A3B8',
  PENDING: '#D97706',
  UNDER_REVIEW: '#0284C7',
  APPROVED: '#0D8A72',
  IMPLEMENTED: '#0F2942',
  DECLINED: '#BE123C',
  COMPLETED: '#16A34A',
  DELIVERED: '#16A34A',
  SENT: '#16A34A',
  FAILED: '#DC2626',
  CANCELLED: '#94A3B8',
  REFUNDED: '#7C3AED',
  RETRYING: '#D97706',
};

const FALLBACK_PALETTE = ['#0F2942', '#0D8A72', '#0284C7', '#D97706', '#64748B', '#BE123C'];

function formatLabel(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function getRoleLabel(role: string): string {
  const known = (ROLE_LABELS as Record<string, string>)[role];
  if (known) return known.length > 18 ? known.slice(0, 16) + '…' : known;
  return formatLabel(role);
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{name?: string; value?: number; color?: string; payload?: Record<string, unknown>}>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  const fullTitle =
    typeof row?.departmentName === 'string'
      ? `${String(row.departmentName)} (${String(row.departmentCode ?? label ?? '')})`
      : typeof row?.fullRoleLabel === 'string'
        ? String(row.fullRoleLabel)
        : label;
  return (
    <div className="max-w-[240px] rounded-md border border-slate-200 bg-white px-3 py-2 shadow-sm text-xs break-words">
      {fullTitle && <div className="font-semibold text-navy mb-1 leading-snug">{fullTitle}</div>}
      <div className="space-y-0.5">
        {payload.map((entry, idx) => (
          <div key={`${entry.name ?? idx}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600 min-w-0">
              <span
                className="inline-block w-2 h-2 rounded-xs shrink-0"
                style={{backgroundColor: entry.color || '#0F2942'}}
              />
              <span className="truncate">{entry.name}</span>
            </span>
            <span className="font-mono font-semibold text-navy tabular-nums shrink-0">
              {Number(entry.value ?? 0).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function DonutBreakdownCard({
  title,
  subtitle,
  items,
  emptyText,
  actionLabel,
  onAction,
  layout = 'stacked',
}: {
  title: string;
  subtitle: string;
  items: Array<{name: string; rawKey: string; value: number; color: string}>;
  emptyText: string;
  actionLabel?: string;
  onAction?: () => void;
  layout?: 'stacked' | 'horizontal';
}) {
  const total = items.reduce((sum, i) => sum + i.value, 0);
  return (
    <section className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 flex flex-col min-w-0">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-navy leading-snug">{title}</h4>
          <p className="text-xs text-slate-500 mt-0.5 leading-snug">{subtitle}</p>
        </div>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="text-xs font-medium text-navy hover:underline shrink-0 whitespace-nowrap cursor-pointer pt-0.5"
          >
            {actionLabel}
          </button>
        )}
      </div>

      {total === 0 ? (
        <div className="flex-1 min-h-[184px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-md px-4 py-6">
          <p className="text-xs text-slate-500">{emptyText}</p>
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="mt-2.5 text-xs font-semibold text-navy hover:underline cursor-pointer"
            >
              {actionLabel}
            </button>
          )}
        </div>
      ) : (
        <div
          className={`flex items-center gap-5 flex-1 ${
            layout === 'horizontal' ? 'flex-col sm:flex-row' : 'flex-col justify-between'
          }`}
        >
          <div className="relative w-[136px] h-[136px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={items}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={44}
                  outerRadius={62}
                  paddingAngle={items.length > 1 ? 2 : 0}
                  strokeWidth={0}
                >
                  {items.map((item) => (
                    <Cell key={item.rawKey} fill={item.color} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
              <span className="font-display text-lg font-bold text-navy tabular-nums leading-none">
                {total.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-500 mt-1">Total</span>
            </div>
          </div>

          <ul className="w-full min-w-0 space-y-2 text-xs flex-1 border-t border-slate-100 pt-3 sm:pt-3.5">
            {items.map((item) => {
              const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
              return (
                <li key={item.rawKey} className="flex items-center justify-between gap-3 min-w-0">
                  <span className="flex items-center gap-2 min-w-0 text-slate-700">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{backgroundColor: item.color}}
                    />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums shrink-0 whitespace-nowrap">
                    {item.value.toLocaleString()} ({pct}%)
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

export function AdminOverviewCharts({refreshSignal = 0, onNavigate}: AdminOverviewChartsProps) {
  const [windowDays, setWindowDays] = useState<number>(14);
  const [data, setData] = useState<AdminChartsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCharts = useCallback(async (days: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminChartsData>(`/api/v1/admin/cpanel/charts?days=${days}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCharts(windowDays);
  }, [loadCharts, windowDays, refreshSignal]);

  const docsTotalInWindow =
    data?.documentsTrend.reduce((sum, d) => sum + d.created, 0) ?? 0;
  const finalizedInWindow =
    data?.documentsTrend.reduce((sum, d) => sum + d.finalized, 0) ?? 0;
  const securityEventsInWindow =
    data?.securityTrend.reduce((sum, d) => sum + d.failedLogins + d.serverErrors, 0) ?? 0;

  const blogItems = (data?.blogByStatus ?? [])
    .filter((b) => b.count > 0)
    .map((b, i) => ({
      rawKey: b.status,
      name: formatLabel(b.status),
      value: b.count,
      color: STATUS_COLOR_MAP[b.status] || FALLBACK_PALETTE[i % FALLBACK_PALETTE.length],
    }));

  const suggestionItems = (data?.suggestionsByStatus ?? [])
    .filter((s) => s.count > 0)
    .map((s, i) => ({
      rawKey: s.status,
      name: formatLabel(s.status),
      value: s.count,
      color: STATUS_COLOR_MAP[s.status] || FALLBACK_PALETTE[i % FALLBACK_PALETTE.length],
    }));

  const webhookItems = (data?.webhooksByStatus ?? [])
    .filter((w) => w.count > 0)
    .map((w, i) => ({
      rawKey: w.status,
      name: formatLabel(w.status),
      value: w.count,
      color: STATUS_COLOR_MAP[w.status] || FALLBACK_PALETTE[i % FALLBACK_PALETTE.length],
    }));

  const roleChartData = (data?.usersByRole ?? []).slice(0, 8).map((r) => ({
    ...r,
    roleLabel: getRoleLabel(r.role),
    fullRoleLabel: (ROLE_LABELS as Record<string, string>)[r.role] || formatLabel(r.role),
  }));

  return (
    <div className="space-y-4">
      {/* Analytics Header + Window Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-navy">Platform Analytics &amp; Operational Telemetry</h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Live PostgreSQL aggregates across clinical records, staff roles, security logs, and delivery queues
            {data?.generatedAt
              ? ` · Updated ${new Date(data.generatedAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}`
              : ''}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Analytics time range"
            className="inline-flex items-center gap-1 p-1 rounded-md bg-slate-100 border border-slate-200"
          >
            {WINDOW_OPTIONS.map((days) => {
              const active = windowDays === days;
              return (
                <button
                  key={days}
                  type="button"
                  onClick={() => setWindowDays(days)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    active ? 'bg-white text-navy font-semibold shadow-xs' : 'text-slate-600 hover:text-navy'
                  }`}
                >
                  {days}d
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => void loadCharts(windowDays)}
            aria-label="Refresh analytics charts"
            className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 hover:border-navy hover:text-navy cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-slate-700 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => void loadCharts(windowDays)}
            className="px-3 py-1.5 rounded-md border border-red-300 bg-white text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {Array.from({length: 4}).map((_, i) => (
              <div key={i} className="h-[92px] rounded-md border border-slate-200 bg-white animate-pulse" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {Array.from({length: 4}).map((_, i) => (
              <div key={i} className="h-[312px] rounded-md border border-slate-200 bg-white animate-pulse" />
            ))}
          </div>
        </div>
      ) : data ? (
        <>
          {/* Security & Operations Pulse Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {[
              {
                label: 'Active Staff Sessions',
                value: data.pulse.activeSessions,
                sub: 'Live non-revoked tokens',
                icon: KeyRound,
                tone: 'text-teal-700',
              },
              {
                label: 'Failed Logins · 7d',
                value: data.pulse.failedLogins7d,
                sub: 'Staff, PIN & demo auth',
                icon: AlertTriangle,
                tone: data.pulse.failedLogins7d > 0 ? 'text-amber-700' : 'text-slate-600',
              },
              {
                label: 'Server Errors · 7d',
                value: data.pulse.serverErrors7d,
                sub: 'Persisted runtime exceptions',
                icon: ServerCrash,
                tone: data.pulse.serverErrors7d > 0 ? 'text-red-700' : 'text-slate-600',
              },
              {
                label: 'Backups & Webhooks',
                value: `${data.pulse.backupsCount} / ${data.pulse.webhooksTotal}`,
                sub: data.pulse.webhooksFailed > 0
                  ? `${data.pulse.webhooksFailed} failed delivery`
                  : 'Scheduled snapshots & hooks',
                icon: data.pulse.webhooksFailed > 0 ? Webhook : Database,
                tone: data.pulse.webhooksFailed > 0 ? 'text-amber-700' : 'text-navy',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigate?.('cpanel-deep')}
                  className="text-left bg-white border border-slate-200 hover:border-navy rounded-md p-3.5 transition-colors cursor-pointer min-w-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500 truncate">{item.label}</span>
                    <Icon className={`w-4 h-4 shrink-0 ${item.tone}`} />
                  </div>
                  <div className="mt-1.5 font-display text-xl font-bold text-navy tabular-nums">
                    {item.value}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate">{item.sub}</div>
                </button>
              );
            })}
          </div>

          {/* Main 2x2 Chart Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 1. Clinical Document Activity Trend */}
            <section className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-navy">Clinical Document Activity</h4>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {docsTotalInWindow.toLocaleString()} created · {finalizedInWindow.toLocaleString()} finalized in last {data.windowDays} days
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-600 shrink-0">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#0F2942]" />
                    Created
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#0D8A72]" />
                    Finalized
                  </span>
                </div>
              </div>
              <div className="h-[236px] sm:h-[248px] w-full relative">
                {docsTotalInWindow === 0 && (
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-10 flex justify-center px-4">
                    <span className="rounded-md border border-slate-200 bg-white/95 px-3 py-1.5 text-xs text-slate-500">
                      No clinical documents created in the last {data.windowDays} days
                    </span>
                  </div>
                )}
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.documentsTrend} margin={{top: 8, right: 12, left: 0, bottom: 4}}>
                    <defs>
                      <linearGradient id="adminDocCreatedFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0F2942" stopOpacity={0.18} />
                        <stop offset="95%" stopColor="#0F2942" stopOpacity={0.01} />
                      </linearGradient>
                      <linearGradient id="adminDocFinalizedFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0D8A72" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#0D8A72" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{fontSize: 11, fill: '#64748B'}}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={18}
                    />
                    <YAxis
                      width={38}
                      allowDecimals={false}
                      tick={{fontSize: 11, fill: '#64748B'}}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="created"
                      name="Created"
                      stroke="#0F2942"
                      strokeWidth={2}
                      fill="url(#adminDocCreatedFill)"
                      activeDot={{r: 4}}
                    />
                    <Area
                      type="monotone"
                      dataKey="finalized"
                      name="Finalized / Printed"
                      stroke="#0D8A72"
                      strokeWidth={2}
                      fill="url(#adminDocFinalizedFill)"
                      activeDot={{r: 4}}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* 2. Security & Error Trend */}
            <section className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-navy">Security &amp; Runtime Events</h4>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {securityEventsInWindow.toLocaleString()} recorded alerts in last {data.windowDays} days
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-600 shrink-0">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#D97706]" />
                    Failed Logins
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#DC2626]" />
                    Server Errors
                  </span>
                </div>
              </div>
              <div className="h-[236px] sm:h-[248px] w-full relative">
                {securityEventsInWindow === 0 && (
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-10 flex justify-center px-4">
                    <span className="rounded-md border border-emerald-200 bg-emerald-50/95 px-3 py-1.5 text-xs font-medium text-emerald-800">
                      Zero failed logins or server errors in the last {data.windowDays} days
                    </span>
                  </div>
                )}
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.securityTrend} margin={{top: 8, right: 12, left: 0, bottom: 4}}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{fontSize: 11, fill: '#64748B'}}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={22}
                    />
                    <YAxis
                      width={38}
                      allowDecimals={false}
                      tick={{fontSize: 11, fill: '#64748B'}}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar
                      dataKey="failedLogins"
                      name="Failed Logins"
                      fill="#D97706"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={22}
                    />
                    <Bar
                      dataKey="serverErrors"
                      name="Server Errors"
                      fill="#DC2626"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={22}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* 3. Active Forms by Top Departments */}
            <section className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 min-w-0">
              <div className="flex items-start justify-between gap-2 mb-4">
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-navy">Active Forms by Department</h4>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Top {data.formsByDepartment.length} departments out of {data.pulse.totalTemplates.toLocaleString()} active templates
                  </p>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('forms')}
                    className="text-xs font-medium text-navy hover:underline shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    Manage Forms
                  </button>
                )}
              </div>
              {data.formsByDepartment.length === 0 ? (
                <div className="h-[248px] flex items-center justify-center border border-dashed border-slate-200 rounded-md text-xs text-slate-500">
                  No active form templates found.
                </div>
              ) : (
                <div className="h-[248px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.formsByDepartment}
                      layout="vertical"
                      margin={{top: 4, right: 16, left: 0, bottom: 4}}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{fontSize: 11, fill: '#64748B'}}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="departmentCode"
                        width={54}
                        tick={{fontSize: 11, fill: '#0F2942', fontWeight: 600}}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar
                        dataKey="count"
                        name="Active Forms"
                        fill="#0F2942"
                        radius={[0, 3, 3, 0]}
                        barSize={15}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* 4. Staff Accounts by Role */}
            <section className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-navy">Staff Accounts by Role</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Active vs inactive accounts across provisioned roles
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 text-[11px] text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#0D8A72]" />
                      Active
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#CBD5E1]" />
                      Inactive
                    </span>
                  </div>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('users')}
                      className="text-xs font-medium text-navy hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Manage Staff
                    </button>
                  )}
                </div>
              </div>
              {roleChartData.length === 0 ? (
                <div className="h-[248px] flex items-center justify-center border border-dashed border-slate-200 rounded-md text-xs text-slate-500">
                  No staff accounts provisioned yet.
                </div>
              ) : (
                <div className="h-[248px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={roleChartData}
                      layout="vertical"
                      margin={{top: 4, right: 16, left: 0, bottom: 4}}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{fontSize: 11, fill: '#64748B'}}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="roleLabel"
                        width={112}
                        tick={{fontSize: 11, fill: '#334155'}}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar
                        dataKey="active"
                        name="Active"
                        stackId="staff"
                        fill="#0D8A72"
                        radius={[0, 0, 0, 0]}
                        barSize={16}
                      />
                      <Bar
                        dataKey="inactive"
                        name="Inactive"
                        stackId="staff"
                        fill="#CBD5E1"
                        radius={[0, 3, 3, 0]}
                        barSize={16}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          {/* Lower Operational Distribution Row (avoids 3-col squeeze below 2xl) */}
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
            <DonutBreakdownCard
              title="Knowledge Hub Articles"
              subtitle="Publication status breakdown"
              items={blogItems}
              emptyText="No blog articles stored yet."
              actionLabel="Open Blog CMS"
              onAction={onNavigate ? () => onNavigate('blog') : undefined}
            />
            <DonutBreakdownCard
              title="Suggestions Queue"
              subtitle="Clinician form & improvement requests"
              items={suggestionItems}
              emptyText="No form suggestions submitted yet."
              actionLabel="Open Queue"
              onAction={onNavigate ? () => onNavigate('suggestions') : undefined}
            />
            <DonutBreakdownCard
              title="Webhook Deliveries"
              subtitle="Outbound event dispatch status"
              items={webhookItems}
              emptyText="No outbound webhook deliveries logged yet."
              actionLabel="Open Logs"
              onAction={onNavigate ? () => onNavigate('cpanel-deep') : undefined}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}

interface BillingTxSummaryItem {
  provider: string;
  status: string;
  amountCents: number;
  currency: string;
}

export function AdminBillingCharts({transactions}: {transactions: BillingTxSummaryItem[]}) {
  if (transactions.length === 0) return null;

  const statusMap = new Map<string, number>();
  const providerMap = new Map<string, number>();
  for (const tx of transactions) {
    statusMap.set(tx.status, (statusMap.get(tx.status) || 0) + 1);
    providerMap.set(tx.provider, (providerMap.get(tx.provider) || 0) + 1);
  }

  const statusItems = Array.from(statusMap.entries()).map(([status, count], i) => ({
    rawKey: status,
    name: formatLabel(status),
    value: count,
    color: STATUS_COLOR_MAP[status] || FALLBACK_PALETTE[i % FALLBACK_PALETTE.length],
  }));

  const providerData = Array.from(providerMap.entries()).map(([provider, count]) => ({
    provider: provider === 'MTN_MOMO' ? 'MTN MoMo' : formatLabel(provider),
    count,
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <DonutBreakdownCard
        title="Transactions by Status"
        subtitle="Across all currencies and providers"
        items={statusItems}
        emptyText="No payment transactions yet."
        layout="horizontal"
      />
      <section className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 min-w-0">
        <div className="mb-3">
          <h4 className="text-sm font-bold text-navy">Transactions by Gateway</h4>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {transactions.length.toLocaleString()} total ledger entries
          </p>
        </div>
        <div className="h-[168px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={providerData} margin={{top: 8, right: 12, left: 0, bottom: 4}}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="provider"
                tick={{fontSize: 11, fill: '#334155', fontWeight: 600}}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                width={38}
                allowDecimals={false}
                tick={{fontSize: 11, fill: '#64748B'}}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="count" name="Transactions" fill="#0F2942" radius={[3, 3, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
