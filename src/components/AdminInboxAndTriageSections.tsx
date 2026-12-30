import {useCallback, useEffect, useState} from 'react';
import {
  Archive,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  Layers,
  Lightbulb,
  Mail,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import {apiFetch} from '../lib/api.ts';

type NoticeFn = (tone: 'ok' | 'err', text: string) => void;

// ─── 1. Contact Form Inbox & Outbound Dispatch Log ──────────────────────────

interface AdminMessageRow {
  id: number;
  messageCode: string;
  channel: string;
  recipient: string;
  subject: string;
  bodyPreview: string;
  status: string;
  provider: string;
  createdAt: string;
}

export function AdminInboxSection({onNotice}: {onNotice: NoticeFn}) {
  const [messages, setMessages] = useState<AdminMessageRow[]>([]);
  const [summary, setSummary] = useState({total: 0, contactQueued: 0, totalContact: 0});
  const [channel, setChannel] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<AdminMessageRow | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (channel !== 'ALL') params.set('channel', channel);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (q.trim()) params.set('q', q.trim());
      const res = await apiFetch<{
        messages: AdminMessageRow[];
        summary: {total: number; contactQueued: number; totalContact: number};
      }>(`/api/v1/admin/messages?${params.toString()}`);
      setMessages(res.messages ?? []);
      setSummary(res.summary ?? {total: 0, contactQueued: 0, totalContact: 0});
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to load inbox & outbound messages.');
    } finally {
      setLoading(false);
    }
  }, [channel, statusFilter, q, onNotice]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMessages();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadMessages]);

  const handleStatus = async (id: number, status: 'QUEUED' | 'SENT' | 'RESOLVED' | 'ARCHIVED') => {
    try {
      await apiFetch(`/api/v1/admin/messages/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({status}),
      });
      onNotice('ok', `Message marked as ${status}.`);
      setSelected((prev) => (prev && prev.id === id ? {...prev, status} : prev));
      void loadMessages();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Failed to update message status.');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/v1/admin/messages/${id}`, {method: 'DELETE'});
      setConfirmDeleteId(null);
      if (selected?.id === id) setSelected(null);
      onNotice('ok', 'Message deleted.');
      void loadMessages();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Failed to delete message.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-navy tracking-tight">
            Contact Inbox &amp; Outbound Dispatch Log
          </h2>
          <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
            {summary.contactQueued} unread contact inquiry(ies) · {summary.totalContact} total contact messages · {summary.total} shown.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadMessages()}
          className="inline-flex items-center gap-1.5 h-10 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-navy cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search reference code, sender, subject, or message..."
            className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 text-xs text-slate-900 focus:border-navy focus:outline-none"
          />
        </div>
        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800"
        >
          <option value="ALL">All Channels</option>
          <option value="CONTACT_FORM">Contact Form Inbox</option>
          <option value="EMAIL">Outbound Email</option>
          <option value="WHATSAPP">WhatsApp</option>
          <option value="SMS">SMS</option>
          <option value="WEBHOOK">Webhook</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800"
        >
          <option value="ALL">All Statuses</option>
          <option value="QUEUED">Queued / Unread</option>
          <option value="RESOLVED">Resolved</option>
          <option value="SENT">Sent</option>
          <option value="FAILED">Failed</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <tr>
              <th className="py-2.5 px-3">Ref / Channel</th>
              <th className="py-2.5 px-3">Subject &amp; Preview</th>
              <th className="py-2.5 px-3">Recipient</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && messages.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-500">Loading inbox…</td>
              </tr>
            ) : messages.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-500">
                  No messages match the current filter.
                </td>
              </tr>
            ) : (
              messages.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="font-mono font-semibold text-navy">{m.messageCode}</div>
                    <div className="text-[11px] text-slate-500">{m.channel} · {new Date(m.createdAt).toLocaleDateString()}</div>
                  </td>
                  <td className="py-2.5 px-3 max-w-[380px]">
                    <div className="font-semibold text-slate-900 truncate">{m.subject || '(No subject)'}</div>
                    <div className="text-slate-600 truncate mt-0.5">{m.bodyPreview}</div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{m.recipient}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`font-semibold ${
                        m.status === 'RESOLVED' || m.status === 'SENT'
                          ? 'text-emerald-700'
                          : m.status === 'FAILED'
                            ? 'text-red-700'
                            : m.status === 'ARCHIVED'
                              ? 'text-slate-500'
                              : 'text-amber-700'
                      }`}
                    >
                      {m.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelected(m)}
                        className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:border-navy cursor-pointer"
                      >
                        Read
                      </button>
                      {m.status !== 'RESOLVED' && (
                        <button
                          type="button"
                          onClick={() => void handleStatus(m.id, 'RESOLVED')}
                          className="px-2 py-1 rounded border border-emerald-200 text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                        >
                          Resolve
                        </button>
                      )}
                      {m.status !== 'ARCHIVED' && (
                        <button
                          type="button"
                          onClick={() => void handleStatus(m.id, 'ARCHIVED')}
                          className="px-2 py-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          Archive
                        </button>
                      )}
                      {confirmDeleteId === m.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleDelete(m.id)}
                            className="px-2 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                          >
                            No
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(m.id)}
                          className="px-2 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-md w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <Mail className="w-3.5 h-3.5 text-navy" />
                  <span className="font-mono font-semibold text-navy">{selected.messageCode}</span>
                  <span>·</span>
                  <span>{selected.channel}</span>
                  <span>·</span>
                  <span>{selected.provider}</span>
                </div>
                <h3 className="text-sm font-bold text-navy mt-1">{selected.subject}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
                aria-label="Close message"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="text-slate-500">
                To: <span className="text-slate-800 font-medium">{selected.recipient}</span> ·{' '}
                {new Date(selected.createdAt).toLocaleString()}
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-slate-800 whitespace-pre-wrap leading-relaxed">
                {selected.bodyPreview}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleStatus(selected.id, 'RESOLVED')}
                className="h-9 px-3 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mark Resolved
              </button>
              <button
                type="button"
                onClick={() => void handleStatus(selected.id, 'ARCHIVED')}
                className="h-9 px-3 rounded-md border border-slate-300 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                Archive
              </button>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-600 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 2. Clinician Form Suggestions Triage Queue ─────────────────────────────

interface FormSuggestionRow {
  id: number;
  suggestionUid: string;
  suggestionType: string;
  targetTemplateCode: string;
  targetTemplateTitle: string;
  proposedTitle: string;
  departmentCode: string;
  documentType: string;
  suggestedFieldsJson: Array<{label: string; fieldType: string; section: string; required: boolean; notes: string}>;
  rationale: string;
  status: 'PENDING' | 'UNDER_REVIEW' | 'APPROVED' | 'IMPLEMENTED' | 'DECLINED';
  reviewNote: string;
  reviewedByName: string;
  submittedByName: string;
  submittedByEmail: string;
  submittedByRole: string;
  upvotes: number;
  createdAt: string;
}

export function AdminSuggestionsSection({onNotice}: {onNotice: NoticeFn}) {
  const [items, setItems] = useState<FormSuggestionRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadSuggestions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      const res = await apiFetch<{suggestions: FormSuggestionRow[]}>(
        `/api/v1/form-suggestions?${params.toString()}`,
      );
      setItems(res.suggestions ?? []);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to load form suggestions.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, onNotice]);

  useEffect(() => {
    void loadSuggestions();
  }, [loadSuggestions]);

  const handleUpdate = async (
    id: number,
    status: FormSuggestionRow['status'],
    note: string,
  ) => {
    setBusyId(id);
    try {
      await apiFetch(`/api/v1/form-suggestions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({status, reviewNote: note}),
      });
      onNotice('ok', `Suggestion updated to ${status.replace('_', ' ')}.`);
      setReviewingId(null);
      setReviewNote('');
      void loadSuggestions();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Failed to update suggestion.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-navy tracking-tight">
            Form &amp; Field Suggestions Triage
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Review clinician requests for new templates or improvements to existing forms across all departments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="APPROVED">Approved</option>
            <option value="IMPLEMENTED">Implemented</option>
            <option value="DECLINED">Declined</option>
          </select>
          <button
            type="button"
            onClick={() => void loadSuggestions()}
            className="inline-flex items-center gap-1.5 h-10 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-navy cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {loading && items.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-xs text-slate-500">
            Loading suggestions…
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-xs text-slate-500">
            <Lightbulb className="w-5 h-5 text-slate-300 mx-auto mb-2" />
            No form suggestions in this queue yet.
          </div>
        ) : (
          items.map((item) => {
            const isReviewing = reviewingId === item.id;
            return (
              <div key={item.id} className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-navy">{item.suggestionUid}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-slate-700">{item.departmentCode}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600">{item.suggestionType.replace('_', ' ')}</span>
                      <span className="text-slate-400">·</span>
                      <span
                        className={`font-semibold ${
                          item.status === 'IMPLEMENTED' || item.status === 'APPROVED'
                            ? 'text-emerald-700'
                            : item.status === 'DECLINED'
                              ? 'text-red-700'
                              : item.status === 'UNDER_REVIEW'
                                ? 'text-blue-700'
                                : 'text-amber-700'
                        }`}
                      >
                        {item.status.replace('_', ' ')}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-navy">
                      {item.proposedTitle || item.targetTemplateTitle || item.targetTemplateCode}
                    </h3>
                    {item.targetTemplateCode && (
                      <div className="text-xs text-slate-500 font-mono">
                        Target Form: {item.targetTemplateCode}
                      </div>
                    )}
                    <p className="text-xs text-slate-700 leading-relaxed">{item.rationale}</p>
                    <div className="text-[11px] text-slate-500">
                      Submitted by <strong>{item.submittedByName || item.submittedByEmail}</strong>
                      {item.submittedByRole ? ` (${item.submittedByRole})` : ''} ·{' '}
                      {new Date(item.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1 h-8 px-2.5 rounded border border-slate-200 text-xs font-semibold text-slate-700 tabular-nums">
                      <ThumbsUp className="w-3.5 h-3.5 text-slate-700" />
                      {item.upvotes}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewingId(isReviewing ? null : item.id);
                        setReviewNote(item.reviewNote || '');
                      }}
                      className="h-8 px-3 rounded border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
                    >
                      {isReviewing ? 'Cancel' : 'Review'}
                    </button>
                  </div>
                </div>

                {Array.isArray(item.suggestedFieldsJson) && item.suggestedFieldsJson.length > 0 && (
                  <div className="border-t border-slate-100 pt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {item.suggestedFieldsJson.map((f, idx) => (
                      <div key={`${item.id}-f-${idx}`} className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs">
                        <div className="font-semibold text-slate-800">
                          {f.label} {f.required ? <span className="text-red-600">*</span> : null}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {f.fieldType}{f.section ? ` · ${f.section}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {item.reviewNote && !isReviewing && (
                  <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <strong className="text-navy">Reviewer Note ({item.reviewedByName || 'Admin'}):</strong> {item.reviewNote}
                  </div>
                )}

                {isReviewing && (
                  <div className="border-t border-slate-200 pt-3 space-y-2.5">
                    <textarea
                      rows={2}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Add clinical governance decision note (visible to submitter)..."
                      className="w-full rounded-md border border-slate-300 p-2.5 text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          {status: 'UNDER_REVIEW', label: 'Under Review', cls: 'border-blue-300 text-blue-800 bg-blue-50'},
                          {status: 'APPROVED', label: 'Approve', cls: 'border-emerald-300 text-emerald-800 bg-emerald-50'},
                          {status: 'IMPLEMENTED', label: 'Mark Implemented', cls: 'bg-navy text-white border-navy'},
                          {status: 'DECLINED', label: 'Decline', cls: 'border-red-300 text-red-700 bg-red-50'},
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.status}
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleUpdate(item.id, opt.status, reviewNote)}
                          className={`h-9 px-3 rounded-md border text-xs font-semibold cursor-pointer disabled:opacity-50 ${opt.cls}`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// ─── 3. Departments Full CRUD Manager ───────────────────────────────────────

interface AdminDepartmentRow {
  id: number;
  code: string;
  name: string;
  description: string;
  floorWing: string;
  sortOrder: number;
  templateCount: number;
  staffCount: number;
}

export function AdminDepartmentsSection({
  onNotice,
  onDepartmentsChanged,
}: {
  onNotice: NoticeFn;
  onDepartmentsChanged?: () => void;
}) {
  const [rows, setRows] = useState<AdminDepartmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [newDept, setNewDept] = useState({code: '', name: '', description: '', floorWing: '', sortOrder: 30});
  const [editing, setEditing] = useState<AdminDepartmentRow | null>(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);

  const loadDepts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{departments: AdminDepartmentRow[]}>('/api/v1/admin/departments');
      setRows(res.departments ?? []);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to load departments.');
    } finally {
      setLoading(false);
    }
  }, [onNotice]);

  useEffect(() => {
    void loadDepts();
  }, [loadDepts]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/admin/departments', {
        method: 'POST',
        body: JSON.stringify(newDept),
      });
      setShowNew(false);
      setNewDept({code: '', name: '', description: '', floorWing: '', sortOrder: 30});
      onNotice('ok', 'Hospital department created.');
      onDepartmentsChanged?.();
      void loadDepts();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Failed to create department.');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await apiFetch(`/api/v1/admin/departments/${encodeURIComponent(editing.code)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editing.name,
          description: editing.description,
          floorWing: editing.floorWing,
          sortOrder: Number(editing.sortOrder) || 0,
        }),
      });
      setEditing(null);
      onNotice('ok', `Updated department ${editing.code}.`);
      onDepartmentsChanged?.();
      void loadDepts();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Failed to update department.');
    }
  };

  const handleDelete = async (code: string) => {
    try {
      await apiFetch(`/api/v1/admin/departments/${encodeURIComponent(code)}`, {method: 'DELETE'});
      setConfirmDeleteCode(null);
      onNotice('ok', `Department ${code} deleted.`);
      onDepartmentsChanged?.();
      void loadDepts();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Cannot delete department.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-navy tracking-tight">
            Departments Directory ({rows.length})
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Create, rename, reorder, or remove clinical departments. Custom letterheads &amp; SLAs live under Operations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNew((v) => !v)}
          className="h-10 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Department
        </button>
      </div>

      {showNew && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="bg-white border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <input
            required
            placeholder="Code (e.g. ONCO)"
            value={newDept.code}
            onChange={(e) => setNewDept({...newDept, code: e.target.value.toUpperCase()})}
            className="h-10 rounded-md border border-slate-300 px-3 text-xs font-mono"
          />
          <input
            required
            placeholder="Department Name"
            value={newDept.name}
            onChange={(e) => setNewDept({...newDept, name: e.target.value})}
            className="h-10 rounded-md border border-slate-300 px-3 text-xs sm:col-span-1 lg:col-span-2"
          />
          <input
            type="number"
            min={0}
            max={999}
            placeholder="Sort Order"
            value={newDept.sortOrder}
            onChange={(e) => setNewDept({...newDept, sortOrder: Number(e.target.value) || 0})}
            className="h-10 rounded-md border border-slate-300 px-3 text-xs tabular-nums"
          />
          <input
            placeholder="Floor / Wing"
            value={newDept.floorWing}
            onChange={(e) => setNewDept({...newDept, floorWing: e.target.value})}
            className="h-10 rounded-md border border-slate-300 px-3 text-xs"
          />
          <input
            required
            placeholder="Short description of clinical scope"
            value={newDept.description}
            onChange={(e) => setNewDept({...newDept, description: e.target.value})}
            className="h-10 rounded-md border border-slate-300 px-3 text-xs sm:col-span-1 lg:col-span-3"
          />
          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-end gap-2 pt-1">
            <button type="button" onClick={() => setShowNew(false)} className="h-10 px-3.5 rounded-md border border-slate-300 text-xs text-slate-600 cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="h-10 px-4 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer">
              Save Department
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <tr>
              <th className="py-2.5 px-3">Code</th>
              <th className="py-2.5 px-3">Department</th>
              <th className="py-2.5 px-3">Location</th>
              <th className="py-2.5 px-3 text-right">Forms</th>
              <th className="py-2.5 px-3 text-right">Staff</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">Loading departments…</td>
              </tr>
            ) : (
              rows.map((d) => (
                <tr key={d.code} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono font-semibold text-navy">{d.code}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900">{d.name}</div>
                    <div className="text-[11px] text-slate-500 max-w-[360px] truncate">{d.description}</div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{d.floorWing || '—'}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{d.templateCount}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{d.staffCount}</td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditing(d)}
                        className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> Edit
                      </button>
                      {confirmDeleteCode === d.code ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleDelete(d.code)}
                            className="px-2 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCode(null)}
                            className="px-2 py-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                          >
                            No
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={d.templateCount > 0}
                          title={d.templateCount > 0 ? 'Department has assigned form templates' : 'Delete department'}
                          onClick={() => setConfirmDeleteCode(d.code)}
                          className="px-2 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-35 cursor-pointer"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="bg-white border border-slate-200 rounded-md w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="text-sm font-bold text-navy flex items-center gap-2">
                <Layers className="w-4 h-4 text-navy" />
                Edit Department ({editing.code})
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Name</span>
              <input
                required
                value={editing.name}
                onChange={(e) => setEditing({...editing, name: e.target.value})}
                className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Description</span>
              <textarea
                required
                rows={3}
                value={editing.description}
                onChange={(e) => setEditing({...editing, description: e.target.value})}
                className="w-full rounded-md border border-slate-300 p-2.5 text-xs"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Floor / Wing</span>
                <input
                  value={editing.floorWing}
                  onChange={(e) => setEditing({...editing, floorWing: e.target.value})}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Sort Order</span>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={editing.sortOrder}
                  onChange={(e) => setEditing({...editing, sortOrder: Number(e.target.value) || 0})}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs tabular-nums"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ─── 4. Global Blog Comments Moderation Sub-Tab ─────────────────────────────

interface AdminBlogCommentRow {
  id: number;
  postId: number;
  postTitle: string;
  postSlug: string;
  authorName: string;
  authorRole: string;
  authorEmail: string;
  isVerifiedStaff: boolean;
  body: string;
  status: 'VISIBLE' | 'HIDDEN';
  moderatedBy: string;
  createdAt: string;
}

export function AdminBlogModerationSubtab({
  onNotice,
  onOpenPublicBlog,
}: {
  onNotice: NoticeFn;
  onOpenPublicBlog?: (slug?: string) => void;
}) {
  const [comments, setComments] = useState<AdminBlogCommentRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const loadComments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (q.trim()) params.set('q', q.trim());
      const res = await apiFetch<{comments: AdminBlogCommentRow[]}>(
        `/api/v1/admin/blog/comments?${params.toString()}`,
      );
      setComments(res.comments ?? []);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to load blog comments.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, q, onNotice]);

  useEffect(() => {
    const t = setTimeout(() => void loadComments(), 150);
    return () => clearTimeout(t);
  }, [loadComments]);

  const handleToggle = async (id: number, next: 'VISIBLE' | 'HIDDEN') => {
    try {
      await apiFetch(`/api/v1/admin/blog/comments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({status: next}),
      });
      onNotice('ok', `Comment set to ${next}.`);
      void loadComments();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Failed to moderate comment.');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/v1/admin/blog/comments/${id}`, {method: 'DELETE'});
      setConfirmDeleteId(null);
      onNotice('ok', 'Comment permanently deleted.');
      void loadComments();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Failed to delete comment.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search comment author, text, or article title..."
            className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs"
        >
          <option value="ALL">All Comments</option>
          <option value="VISIBLE">Visible</option>
          <option value="HIDDEN">Hidden</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-100">
        {loading && comments.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading reader comments…</div>
        ) : comments.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <MessageSquare className="w-5 h-5 text-slate-300 mx-auto mb-2" />
            No reader comments match this filter.
          </div>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-navy">{c.authorName}</span>
                  {c.isVerifiedStaff && <span className="text-emerald-700 font-semibold">Verified Staff</span>}
                  <span className="text-slate-400">·</span>
                  <span className={c.status === 'VISIBLE' ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                    {c.status}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500">{new Date(c.createdAt).toLocaleString()}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  On article:{' '}
                  {onOpenPublicBlog ? (
                    <button
                      type="button"
                      onClick={() => onOpenPublicBlog(c.postSlug)}
                      className="text-navy underline hover:text-navy-hover cursor-pointer"
                    >
                      {c.postTitle}
                    </button>
                  ) : (
                    <span>{c.postTitle}</span>
                  )}
                </div>
                <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">{c.body}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleToggle(c.id, c.status === 'VISIBLE' ? 'HIDDEN' : 'VISIBLE')}
                  className="h-8 px-2.5 rounded border border-slate-300 text-xs text-slate-700 hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                >
                  {c.status === 'VISIBLE' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {c.status === 'VISIBLE' ? 'Hide' : 'Show'}
                </button>
                {confirmDeleteId === c.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleDelete(c.id)}
                      className="h-8 px-2.5 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="h-8 px-2 rounded border border-slate-300 text-xs text-slate-600 cursor-pointer"
                    >
                      No
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(c.id)}
                    className="h-8 px-2.5 rounded border border-red-200 text-xs text-red-700 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ─── 5. Blog Revision History & Restore Modal ───────────────────────────────

interface BlogRevisionRow {
  id: number;
  versionNumber: number;
  title: string;
  summary: string;
  contentHash: string;
  changeSummary: string;
  editorName: string;
  createdAt: string;
}

export function AdminBlogRevisionsModal({
  postId,
  postTitle,
  onClose,
  onRestored,
  onNotice,
}: {
  postId: number;
  postTitle: string;
  onClose: () => void;
  onRestored: () => void;
  onNotice: NoticeFn;
}) {
  const [revisions, setRevisions] = useState<BlogRevisionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    void apiFetch<{revisions: BlogRevisionRow[]}>(`/api/v1/admin/blog/${postId}/revisions`)
      .then((res) => setRevisions(res.revisions ?? []))
      .catch((err) => onNotice('err', err instanceof Error ? err.message : 'Unable to load revision history.'))
      .finally(() => setLoading(false));
  }, [postId, onNotice]);

  const handleRestore = async (revId: number, versionNumber: number) => {
    setRestoringId(revId);
    try {
      await apiFetch(`/api/v1/admin/blog/${postId}/revisions/${revId}/restore`, {method: 'POST'});
      onNotice('ok', `Restored article "${postTitle}" from version v${versionNumber}.`);
      onRestored();
      onClose();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Failed to restore revision.');
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-md w-full max-w-2xl max-h-[85vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-navy flex items-center gap-2">
              <History className="w-4 h-4 text-slate-700" />
              Revision History
            </h3>
            <p className="text-xs text-slate-500 truncate mt-0.5">{postTitle}</p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-500 hover:text-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-auto divide-y divide-slate-100 flex-1">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading revisions…</div>
          ) : revisions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No revision snapshots recorded yet.</div>
          ) : (
            revisions.map((rev, idx) => (
              <div key={rev.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-navy">v{rev.versionNumber}</span>
                    {idx === 0 && <span className="text-emerald-700 font-semibold">Latest</span>}
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600">{rev.editorName}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500">{new Date(rev.createdAt).toLocaleString()}</span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900 truncate">{rev.title}</div>
                  <div className="text-[11px] text-slate-500">
                    {rev.changeSummary} · <span className="font-mono">SHA-256 {rev.contentHash.slice(0, 12)}</span>
                  </div>
                </div>
                {idx > 0 && (
                  <button
                    type="button"
                    disabled={restoringId === rev.id}
                    onClick={() => void handleRestore(rev.id, rev.versionNumber)}
                    className="h-8 px-3 rounded border border-navy text-xs font-semibold text-navy hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
