import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useState} from 'react';
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
} from 'lucide-react';
import {apiFetch} from '../lib/api.ts';

interface IntakeSessionRow {
  id: number;
  token: string;
  title: string;
  templateCode: string;
  departmentCode: string;
  tenantId: number | null;
  isActive: boolean;
  submissionCount: number;
  createdByName: string;
  createdAt: string;
}

interface IntakeSubmissionRow {
  id: number;
  confirmationCode: string;
  sessionId: number;
  templateCode: string;
  departmentCode: string;
  language: string;
  patientName: string;
  patientPhone: string;
  patientDob: string;
  status: string;
  convertedDocumentId: number | null;
  createdAt: string;
}

interface IntakeQueueViewProps {
  activeTenantId?: number | null;
  onOpenDocument?: (docId: number) => void;
  onOpenPublicIntake?: (token: string) => void;
}

export function IntakeQueueView({
  activeTenantId,
  onOpenDocument,
  onOpenPublicIntake,
}: IntakeQueueViewProps) {
  const {t} = useLanguage();
  const [sessions, setSessions] = useState<IntakeSessionRow[]>([]);
  const [submissions, setSubmissions] = useState<IntakeSubmissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // New QR Session creation state
  const [templateSearch, setTemplateSearch] = useState('');
  const [templateOptions, setTemplateOptions] = useState<Array<{code: string; title: string; departmentCode: string}>>([]);
  const [selectedCode, setSelectedCode] = useState('ER-TRI-001');
  const [sessionTitle, setSessionTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [convertingId, setConvertingId] = useState<number | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tenantQs = activeTenantId ? `&tenantId=${activeTenantId}` : '';
      const [sessRes, subRes] = await Promise.all([
        apiFetch<{sessions: IntakeSessionRow[]}>(
          `/api/v1/intake/sessions${activeTenantId ? `?tenantId=${activeTenantId}` : ''}`,
        ),
        apiFetch<{submissions: IntakeSubmissionRow[]}>(
          `/api/v1/intake/submissions?status=${encodeURIComponent(statusFilter)}${tenantQs}`,
        ),
      ]);
      setSessions(sessRes.sessions);
      setSubmissions(subRes.submissions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load patient intake queue.');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, statusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const t = setTimeout(() => {
      const q = templateSearch.trim();
      apiFetch<{templates: Array<{code: string; title: string; departmentCode: string}>}>(
        `/api/v1/templates?limit=20${q ? `&q=${encodeURIComponent(q)}` : ''}`,
      )
        .then((res) => setTemplateOptions(res.templates ?? []))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(t);
  }, [templateSearch]);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCode) return;
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{session: IntakeSessionRow}>('/api/v1/intake/sessions', {
        method: 'POST',
        body: JSON.stringify({
          templateCode: selectedCode,
          title: sessionTitle.trim(),
          tenantId: activeTenantId ?? null,
        }),
      });
      setSessionTitle('');
      setNotice(`Waiting-room QR generated for ${res.session.templateCode}. Patients can scan immediately.`);
      void loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create QR intake link.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleSession = async (s: IntakeSessionRow) => {
    try {
      await apiFetch(`/api/v1/intake/sessions/${s.id}`, {
        method: 'PATCH',
        body: JSON.stringify({isActive: !s.isActive}),
      });
      void loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update QR session.');
    }
  };

  const handleConvert = async (sub: IntakeSubmissionRow) => {
    setConvertingId(sub.id);
    setError(null);
    try {
      const res = await apiFetch<{documentId: number; documentUid?: string; patientMrn?: string}>(
        `/api/v1/intake/submissions/${sub.id}/convert`,
        {method: 'POST'},
      );
      setNotice(`Converted ${sub.patientName}'s check-in into Patient ${res.patientMrn || ''} & Draft Chart.`);
      void loadAll();
      if (res.documentId && onOpenDocument) {
        onOpenDocument(res.documentId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
      setConvertingId(null);
    }
  };

  const handleArchive = async (id: number) => {
    try {
      await apiFetch(`/api/v1/intake/submissions/${id}/archive`, {method: 'PATCH'});
      void loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to archive submission.');
    }
  };

  const buildIntakeUrl = (token: string) => `${window.location.origin}/intake/${token}`;

  const copyLink = async (token: string) => {
    try {
      await navigator.clipboard.writeText(buildIntakeUrl(token));
      setNotice('Patient QR intake link copied to clipboard.');
    } catch {
      setNotice(`Share this link: ${buildIntakeUrl(token)}`);
    }
  };

  return (
    <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy">
            {t('wsx.intakeTitle')}
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Generate zero-login waiting-room QR codes in 20 languages and convert completed mobile submissions into linked patient charts in 1 click.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="h-10 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-navy inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Queue
        </button>
      </div>

      {notice && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
          {error}
        </div>
      )}

      {/* Generator Card */}
      <form
        onSubmit={(e) => void handleCreateSession(e)}
        className="bg-white border border-slate-200 rounded-md p-5 space-y-3"
      >
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm font-bold text-navy">{t('wsx.intakeCreateQr')}</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={templateSearch}
              onChange={(e) => setTemplateSearch(e.target.value)}
              placeholder="Filter 1,446 clinical & research forms..."
              className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 text-xs"
            />
          </div>
          <select
            value={selectedCode}
            onChange={(e) => setSelectedCode(e.target.value)}
            className="h-10 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 text-xs"
          >
            {templateOptions.length === 0 ? (
              <option value="ER-TRI-001">ER-TRI-001 · Emergency Triage Intake</option>
            ) : (
              templateOptions.map((tpl) => (
                <option key={tpl.code} value={tpl.code}>
                  {tpl.code} — {tpl.title}
                </option>
              ))
            )}
          </select>
          <div className="flex flex-wrap sm:flex-nowrap gap-2 min-w-0">
            <input
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              placeholder="Waiting room label (optional)"
              className="flex-1 min-w-0 h-10 rounded-md border border-slate-300 px-3 text-xs"
            />
            <button
              type="submit"
              disabled={creating}
              className="h-10 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover inline-flex items-center justify-center gap-1.5 w-full sm:w-auto shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {creating ? 'Creating…' : 'Generate QR'}
            </button>
          </div>
        </div>
      </form>

      {/* Active Waiting-Room QR Codes */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-navy">
          Waiting-Room QR Posters ({sessions.length})
        </h2>
        {sessions.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-md p-6 text-xs text-slate-500">
            No QR intake codes generated yet. Pick a clinical form above to print a waiting-room QR poster.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sessions.map((s) => {
              const intakeUrl = buildIntakeUrl(s.token);
              return (
                <div key={s.id} className="bg-white border border-slate-200 rounded-md p-4 flex gap-3.5">
                  <img
                    src={`/api/v1/qr?data=${encodeURIComponent(intakeUrl)}`}
                    alt={`QR code for ${s.title}`}
                    className="w-24 h-24 border border-slate-200 rounded p-1 shrink-0 bg-white"
                  />
                  <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-blue-700">{s.templateCode}</span>
                        <span className={`font-semibold ${s.isActive ? 'text-emerald-700' : 'text-slate-400'}`}>
                          {s.isActive ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <h3 className="text-xs font-bold text-navy line-clamp-2 mt-0.5">{s.title}</h3>
                      <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {s.submissionCount} patient submission{s.submissionCount === 1 ? '' : 's'}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void copyLink(s.token)}
                        className="h-7 px-2 rounded border border-slate-200 text-xs text-slate-700 hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                      {onOpenPublicIntake && (
                        <button
                          type="button"
                          onClick={() => onOpenPublicIntake(s.token)}
                          className="h-7 px-2 rounded border border-slate-200 text-xs text-slate-700 hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" /> Open
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="h-7 px-2 rounded border border-slate-200 text-xs text-slate-700 hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3 h-3" /> Print
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleSession(s)}
                        className="h-7 px-2 rounded border border-slate-200 text-xs text-slate-700 hover:border-navy cursor-pointer"
                      >
                        {s.isActive ? 'Pause' : 'Resume'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Incoming Patient Submissions Queue */}
      <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-navy">
            Incoming Patient Pre-Check-Ins ({submissions.length})
          </h2>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="PENDING">Pending Review</option>
            <option value="CONVERTED">Converted to Chart</option>
            <option value="ARCHIVED">Archived</option>
            <option value="ALL">All Submissions</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
              <tr>
                <th className="py-2.5 px-3 hidden sm:table-cell">Code</th>
                <th className="py-2.5 px-3">Patient</th>
                <th className="py-2.5 px-3 hidden md:table-cell">Form</th>
                <th className="py-2.5 px-3 hidden lg:table-cell">Lang</th>
                <th className="py-2.5 px-3 hidden md:table-cell">Status</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {submissions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No {statusFilter.toLowerCase()} patient pre-check-in submissions yet.
                  </td>
                </tr>
              ) : (
                submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono font-semibold text-navy whitespace-nowrap hidden sm:table-cell">
                      {sub.confirmationCode}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-navy">{sub.patientName}</div>
                      <div className="text-xs text-slate-500">
                        <span className="sm:hidden font-mono font-semibold text-navy mr-1.5">{sub.confirmationCode} ·</span>
                        {sub.patientDob ? `DOB ${sub.patientDob}` : 'DOB —'}
                        {sub.patientPhone ? ` · ${sub.patientPhone}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 hidden md:table-cell">{sub.templateCode}</td>
                    <td className="py-2.5 px-3 uppercase font-mono text-slate-600 hidden lg:table-cell">{sub.language}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-700 hidden md:table-cell">{sub.status}</td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {sub.status === 'PENDING' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={convertingId === sub.id}
                            onClick={() => void handleConvert(sub)}
                            className="h-8 px-3 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>{convertingId === sub.id ? 'Converting…' : 'Convert to Chart'}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleArchive(sub.id)}
                            className="h-8 px-2 rounded-md border border-slate-200 text-slate-600 hover:border-slate-400 cursor-pointer"
                            title="Archive submission"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : sub.convertedDocumentId && onOpenDocument ? (
                        <button
                          type="button"
                          onClick={() => onOpenDocument(sub.convertedDocumentId!)}
                          className="h-8 px-3 rounded-md border border-navy text-navy text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                        >
                          Open Chart
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
