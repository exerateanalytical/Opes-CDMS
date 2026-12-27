import {useLanguage} from '../contexts/LanguageContext.tsx';
import {Fragment, useCallback, useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {AuditChainVerification, AuditEvent} from '../shared/types.ts';

const AUDIT_ACTION_OPTIONS = [
  'ALL',
  'CREATED',
  'VERSION_SAVED',
  'SUBMITTED_FOR_REVIEW',
  'FINALIZED',
  'COSIGNED',
  'ADDENDUM_ISSUED',
  'ADDENDUM_CREATED',
  'VOIDED',
  'PRINTED',
  'DOWNLOADED',
  'EXPORTED',
  'IMPORTED',
  'VERIFIED',
  'COMMENT_ADDED',
  'DRAFT_DELETED',
  'ROLE_UPDATED',
] as const;

function csvCell(value: unknown): string {
  let str = String(value ?? '');
  // Guard against spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function downloadAuditCsv(events: AuditEvent[]) {
  const headers = ['ID', 'Timestamp', 'Action', 'Form Code', 'Actor Name', 'Actor Email', 'Document ID', 'Details'];
  const lines = [headers.map(csvCell).join(',')];
  for (const ev of events) {
    lines.push(
      [
        ev.id,
        new Date(ev.createdAt).toISOString(),
        ev.action,
        ev.templateCode ?? '',
        ev.actorName,
        ev.actorEmail,
        ev.documentId ?? '',
        JSON.stringify(ev.details ?? {}),
      ]
        .map(csvCell)
        .join(','),
    );
  }
  const blob = new Blob([lines.join('\r\n')], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `opes-audit-trail-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AuditView({embedded = false}: {embedded?: boolean} = {}) {
  const {t} = useLanguage();
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [limit, setLimit] = useState(100);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [chainReport, setChainReport] = useState<AuditChainVerification | null>(null);
  const [verifyingChain, setVerifyingChain] = useState(false);
  const [sealingChain, setSealingChain] = useState(false);

  const auditAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQ(searchQuery.trim()), 120);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  const load = useCallback(async () => {
    auditAbortRef.current?.abort();
    const controller = new AbortController();
    auditAbortRef.current = controller;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('limit', String(limit));
      if (actionFilter !== 'ALL') params.set('action', actionFilter);
      if (debouncedQ) params.set('q', debouncedQ);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const res = await authFetch(`/api/v1/audit?${params.toString()}`, {
        signal: controller.signal,
      });
      if (res.ok && !controller.signal.aborted) {
        const data = (await res.json()) as {events: AuditEvent[]};
        setEvents(data.events);
      }
    } catch {
      // ignore abort
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [actionFilter, debouncedQ, fromDate, toDate, limit]);

  useEffect(() => {
    void load();
    return () => auditAbortRef.current?.abort();
  }, [load]);

  const hasFilters = Boolean(searchQuery.trim() || actionFilter !== 'ALL' || fromDate || toDate);

  const resetFilters = () => {
    setSearchQuery('');
    setDebouncedQ('');
    setActionFilter('ALL');
    setFromDate('');
    setToDate('');
  };

  const handleVerifyChain = async () => {
    setVerifyingChain(true);
    try {
      const res = await authFetch('/api/v1/audit/verify-chain');
      if (res.ok) {
        const data = (await res.json()) as {verification: AuditChainVerification};
        setChainReport(data.verification);
      }
    } finally {
      setVerifyingChain(false);
    }
  };

  const handleSealChain = async () => {
    setSealingChain(true);
    try {
      const res = await authFetch('/api/v1/audit/seal-chain', {method: 'POST'});
      if (res.ok) {
        await Promise.all([load(), handleVerifyChain()]);
      }
    } finally {
      setSealingChain(false);
    }
  };

  return (
    <div className={embedded ? 'w-full space-y-5' : 'w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6 space-y-5'}>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-navy tracking-tight">
            {t('wsx.auditTitle')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            SHA-256 hash-chained immutable journal of creations, revisions, reviews, co-signatures, dispositions, PKI seals, and verification scans.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={verifyingChain}
            onClick={() => void handleVerifyChain()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-teal-clinical rounded-md text-white hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {verifyingChain ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 text-white" />}
            Verify Hash Chain
          </button>
          <button
            type="button"
            disabled={sealingChain}
            onClick={() => void handleSealChain()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-navy bg-white rounded-md text-navy hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {sealingChain ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5 text-navy" />}
            Seal Legacy Rows
          </button>
          <button
            type="button"
            disabled={events.length === 0}
            onClick={() => downloadAuditCsv(events)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-navy rounded-md text-white hover:bg-navy-hover disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-white" />
            Export CSV ({events.length})
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-navy rounded-md text-white hover:bg-navy-hover cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 text-white" />
            Refresh
          </button>
        </div>
      </div>

      {chainReport && (
        <div
          className={`border rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
            chainReport.valid
              ? 'border-emerald-300 bg-emerald-50/60 text-emerald-950'
              : 'border-red-300 bg-red-50/70 text-red-950'
          }`}
        >
          <div className="flex items-start gap-2">
            {chainReport.valid ? (
              <CheckCircle2 className="w-4 h-4 text-teal-clinical mt-0.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" />
            )}
            <div>
              <div className="font-bold">
                {chainReport.valid
                  ? 'Cryptographic Audit Chain Verified — Zero Tampering Detected'
                  : `Hash Chain Break Detected at Event #${chainReport.brokenAtEventId ?? '?'}`}
              </div>
              <div className="text-xs font-mono tabular-nums mt-0.5">
                Checked: {chainReport.totalChecked} · Chained: {chainReport.chainedCount} · Legacy Unchained: {chainReport.unchainedLegacyCount}
                {chainReport.brokenReason ? ` · Reason: ${chainReport.brokenReason}` : ''}
              </div>
            </div>
          </div>
          {chainReport.headHash && (
            <div className="font-mono text-xs text-slate-700">
              Head SHA-256: <span className="font-semibold">{chainReport.headHash.slice(0, 24)}…</span>
            </div>
          )}
        </div>
      )}

      {/* Search & Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-wrap items-end gap-3">
        <div className="w-full sm:flex-1 sm:min-w-[210px]">
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Search Events
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-navy absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearchQuery('');
                  setDebouncedQ('');
                }
              }}
              placeholder="Live search actor, email, form code, UID, reason…"
              autoComplete="off"
              className="w-full rounded-sm border border-slate-300 bg-white pl-9 pr-14 py-2 text-xs text-slate-900 focus:border-navy focus:outline-none"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {loading && <Loader2 className="w-3.5 h-3.5 text-navy animate-spin" />}
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setDebouncedQ('');
                  }}
                  aria-label="Clear audit search"
                  className="p-0.5 rounded-sm text-slate-500 hover:bg-slate-100 hover:text-navy cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="w-full sm:w-48">
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Action Type
          </label>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="w-full rounded-sm border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-navy focus:outline-none"
          >
            {AUDIT_ACTION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'ALL' ? 'All Actions' : opt.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </div>

        <div className="w-full sm:w-auto">
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            From Date
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full sm:w-auto rounded-sm border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono text-slate-800 focus:border-navy focus:outline-none"
          />
        </div>

        <div className="w-full sm:w-auto">
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            To Date
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full sm:w-auto rounded-sm border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono text-slate-800 focus:border-navy focus:outline-none"
          />
        </div>

        <div className="w-full sm:w-28">
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Max Rows
          </label>
          <select
            value={String(limit)}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="w-full rounded-sm border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono text-slate-800 focus:border-navy focus:outline-none"
          >
            {[50, 100, 250, 500].map((n) => (
              <option key={n} value={String(n)}>
                {n}
              </option>
            ))}
          </select>
        </div>

        {hasFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
          >
            <X className="w-3.5 h-3.5 text-white" />
            Clear
          </button>
        )}
      </div>

      <div className="text-xs text-slate-600 flex items-center justify-between">
        <span>
          Showing <span className="font-mono font-semibold text-navy">{events.length}</span> matching event{events.length === 1 ? '' : 's'}
          {hasFilters ? ' (filtered)' : ''}
        </span>
        <span className="text-xs text-slate-500">Click any row to inspect full details</span>
      </div>

      <div className="border border-slate-200 bg-white rounded-lg overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 pl-4 pr-2 w-8" />
              <th className="py-3 px-3 whitespace-nowrap">Timestamp</th>
              <th className="py-3 px-3 whitespace-nowrap">Action</th>
              <th className="hidden sm:table-cell py-3 px-3 whitespace-nowrap">Form Code</th>
              <th className="hidden md:table-cell py-3 px-3">Actor</th>
              <th className="hidden lg:table-cell py-3 px-4">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  Loading audit journal…
                </td>
              </tr>
            ) : events.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-500">
                  No audit events match your current filters.
                </td>
              </tr>
            ) : (
              events.map((ev) => {
                const isExpanded = expandedId === ev.id;
                return (
                  <Fragment key={ev.id}>
                    <tr
                      onClick={() => setExpandedId(isExpanded ? null : ev.id)}
                      className="hover:bg-slate-50/80 cursor-pointer"
                    >
                      <td className="py-2.5 pl-4 pr-2 text-navy">
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-navy" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-navy" />
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {new Date(ev.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-navy whitespace-nowrap">
                        {ev.action.replaceAll('_', ' ')}
                      </td>
                      <td className="hidden sm:table-cell py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                        {ev.templateCode ?? '—'}
                      </td>
                      <td className="hidden md:table-cell py-2.5 px-3 text-slate-800">
                        <div className="truncate max-w-[200px] font-medium">{ev.actorName}</div>
                        {ev.actorEmail && (
                          <div className="truncate max-w-[200px] font-mono text-xs text-slate-400">
                            {ev.actorEmail}
                          </div>
                        )}
                      </td>
                      <td className="hidden lg:table-cell py-2.5 px-4 font-mono text-xs text-slate-500 truncate max-w-[280px]">
                        <div>{JSON.stringify(ev.details)}</div>
                        {ev.entryHash && (
                          <div className="text-xs text-teal-clinical truncate">
                            SHA-256: {ev.entryHash.slice(0, 16)}…
                          </div>
                        )}
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50/90">
                        <td colSpan={6} className="px-6 py-3 space-y-2">
                          <div className="text-xs font-semibold text-navy">
                            Audit Event #{ev.id}
                            {ev.documentId ? ` · Document ID: ${ev.documentId}` : ''}
                          </div>
                          {ev.entryHash && (
                            <div className="text-xs font-mono text-slate-600 bg-white border border-slate-200 rounded-sm px-2.5 py-1.5 space-y-0.5 break-all">
                              <div>Prev Hash: {ev.prevHash || 'GENESIS'}</div>
                              <div className="text-teal-clinical">Entry Hash: {ev.entryHash}</div>
                            </div>
                          )}
                          <pre className="text-xs font-mono text-slate-700 bg-white border border-slate-200 rounded-sm p-3 overflow-x-auto whitespace-pre-wrap break-all">
                            {JSON.stringify(ev.details ?? {}, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
