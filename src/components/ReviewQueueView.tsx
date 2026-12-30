import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckSquare,
  ClipboardPlus,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FilePlus2,
  Loader2,
  Lock,
  PenLine,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {downloadRequisitionPacketPdf} from '../lib/requisition-packet-pdf.ts';
import {
  canCosignDocument,
  canFinalizeDocument,
  canIssueAddendum,
  canVoidDocument,
  getRoleLabel,
  isReadOnlyInspectorRole,
} from '../shared/permissions.ts';
import type {DocumentInstance, HospitalBranding, UserProfile} from '../shared/types.ts';
import {BatchRequisitionModal, type BatchRequisitionResult} from './BatchRequisitionModal.tsx';
import {BulkCosignModal, type BulkCosignBatchResult} from './BulkCosignModal.tsx';
import {DocumentStatusBadge} from './DocumentStatusBadge.tsx';
import {DocumentTypeIcon} from './DocumentTypeIcon.tsx';

interface ReviewQueueResponse {
  counts: {
    pending: number;
    inReview: number;
    awaitingCosign: number;
    addendums: number;
    voided: number;
  };
  documents: DocumentInstance[];
}

interface ReviewQueueViewProps {
  currentUser: UserProfile | null;
  branding?: HospitalBranding;
  refreshTick: number;
  onOpenDocument: (docId: number) => void;
  onFinalize: (doc: DocumentInstance) => Promise<void>;
  onCosign: (doc: DocumentInstance) => Promise<void>;
  onRequestAddendum: (doc: DocumentInstance) => void;
  onRequestVoid: (doc: DocumentInstance) => void;
}

type QueueTab = 'pending' | 'in_review' | 'cosign' | 'addendums' | 'voided';
type SlaBucket = 'all' | 'overdue' | 'due_soon' | 'fresh';

const SLA_DUE_SOON_HOURS = 4;
const SLA_OVERDUE_HOURS = 24;

function getDocAgeHours(doc: DocumentInstance): number {
  const raw = doc.updatedAt || doc.createdAt;
  const ts = raw ? new Date(raw).getTime() : NaN;
  if (!Number.isFinite(ts)) return 0;
  return Math.max(0, (Date.now() - ts) / 3_600_000);
}

function getSlaBucket(hours: number): Exclude<SlaBucket, 'all'> {
  if (hours >= SLA_OVERDUE_HOURS) return 'overdue';
  if (hours >= SLA_DUE_SOON_HOURS) return 'due_soon';
  return 'fresh';
}

function formatAgeLabel(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 48) return `${Math.floor(hours)}h`;
  const days = Math.floor(hours / 24);
  const remHours = Math.floor(hours % 24);
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

function humanizeFieldKey(key: string): string {
  return key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

function formatPreviewValue(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('data:image/')) return 'Signed (captured image)';
    return trimmed.length > 260 ? `${trimmed.slice(0, 260)}…` : trimmed;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return null;
    if (val.every((item) => typeof item === 'string' || typeof item === 'number')) {
      return val.join(', ');
    }
    return `${val.length} structured row${val.length === 1 ? '' : 's'}`;
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>).filter(
      ([, v]) => v !== null && v !== undefined && v !== '',
    );
    if (entries.length === 0) return null;
    return entries
      .slice(0, 4)
      .map(([k, v]) => `${humanizeFieldKey(k)}: ${typeof v === 'object' ? '…' : String(v)}`)
      .join(' · ');
  }
  return String(val);
}

export function ReviewQueueView({
  currentUser,
  branding,
  refreshTick,
  onOpenDocument,
  onFinalize,
  onCosign,
  onRequestAddendum,
  onRequestVoid,
}: ReviewQueueViewProps) {
  const {t} = useLanguage();
  const [data, setData] = useState<ReviewQueueResponse>({
    counts: {pending: 0, inReview: 0, awaitingCosign: 0, addendums: 0, voided: 0},
    documents: [],
  });
  const [tab, setTab] = useState<QueueTab>('pending');
  const [slaFilter, setSlaFilter] = useState<SlaBucket>('all');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [pdfBusyPacketId, setPdfBusyPacketId] = useState<string | null>(null);

  // Bulk co-sign state
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [bulkModalDocs, setBulkModalDocs] = useState<DocumentInstance[] | null>(null);
  const [requisitionModalOpen, setRequisitionModalOpen] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<{
    succeeded: number;
    failed: number;
    message: string;
  } | null>(null);

  // Quick preview drawer state
  const [previewDoc, setPreviewDoc] = useState<DocumentInstance | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/v1/queue');
      if (res.ok) {
        const json = (await res.json()) as ReviewQueueResponse;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue, refreshTick]);

  const role = currentUser?.role ?? 'CLINICIAN';
  const userEmail = (currentUser?.email ?? '').toLowerCase();

  const tabDocuments = useMemo(() => {
    return data.documents.filter((doc) => {
      if (tab === 'in_review') return doc.status === 'IN_REVIEW';
      if (tab === 'cosign') {
        return doc.status !== 'VOID' && !doc.cosignedAt && (doc.requiresCosign || doc.status === 'IN_REVIEW');
      }
      if (tab === 'addendums') return Boolean(doc.parentDocumentId);
      if (tab === 'voided') return doc.status === 'VOID';
      return (
        doc.status === 'IN_REVIEW' ||
        (doc.status !== 'VOID' && !doc.cosignedAt && Boolean(doc.requiresCosign))
      );
    });
  }, [data.documents, tab]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of tabDocuments) {
      if (d.departmentCode) set.add(d.departmentCode);
    }
    return Array.from(set).sort();
  }, [tabDocuments]);

  const slaCounts = useMemo(() => {
    const counts = {all: tabDocuments.length, overdue: 0, due_soon: 0, fresh: 0};
    for (const d of tabDocuments) {
      const bucket = getSlaBucket(getDocAgeHours(d));
      counts[bucket] += 1;
    }
    return counts;
  }, [tabDocuments]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tabDocuments
      .filter((doc) => {
        if (deptFilter !== 'ALL' && doc.departmentCode !== deptFilter) return false;
        if (slaFilter !== 'all' && getSlaBucket(getDocAgeHours(doc)) !== slaFilter) return false;
        if (!q) return true;
        return (
          doc.title.toLowerCase().includes(q) ||
          doc.uid.toLowerCase().includes(q) ||
          (doc.patientName ?? '').toLowerCase().includes(q) ||
          (doc.patientMrn ?? '').toLowerCase().includes(q) ||
          (doc.authorName ?? '').toLowerCase().includes(q) ||
          (doc.templateCode ?? '').toLowerCase().includes(q) ||
          (doc.departmentCode ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => getDocAgeHours(b) - getDocAgeHours(a));
  }, [tabDocuments, deptFilter, slaFilter, searchQuery]);

  const eligibleCosignIds = useMemo(() => {
    return filtered
      .filter((doc) => {
        const isAuthor = Boolean(userEmail && doc.authorEmail.toLowerCase() === userEmail);
        return canCosignDocument(role, isAuthor) && doc.status !== 'VOID' && !doc.cosignedAt;
      })
      .map((d) => d.id);
  }, [filtered, role, userEmail]);

  const selectedEligibleDocs = useMemo(() => {
    return filtered.filter((d) => selectedIds.has(d.id) && eligibleCosignIds.includes(d.id));
  }, [filtered, selectedIds, eligibleCosignIds]);

  const allEligibleSelected =
    eligibleCosignIds.length > 0 && eligibleCosignIds.every((id) => selectedIds.has(id));

  // Drop stale selections whenever tab/filters reload
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const allowed = new Set(eligibleCosignIds);
      const next = new Set<number>();
      prev.forEach((id) => {
        if (allowed.has(id)) next.add(id);
      });
      return next.size === prev.size ? prev : next;
    });
  }, [eligibleCosignIds]);

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllEligible = () => {
    if (allEligibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(eligibleCosignIds));
    }
  };

  const openQuickPreview = useCallback(async (doc: DocumentInstance) => {
    setPreviewDoc(doc);
    setPreviewLoading(true);
    try {
      const res = await authFetch(`/api/v1/documents/${doc.id}`);
      if (res.ok) {
        const json = (await res.json()) as {document?: DocumentInstance};
        if (json.document) {
          setPreviewDoc(json.document);
        }
      }
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  const openBulkCosignModal = () => {
    if (selectedEligibleDocs.length === 0) return;
    setBulkSummary(null);
    setBulkModalDocs([...selectedEligibleDocs]);
  };

  const handleBulkCosignCompleted = (result: BulkCosignBatchResult) => {
    const signedTotal = result.summary.signedAndLocked + result.summary.signedOnly;
    setSelectedIds(new Set());
    void loadQueue();
    const parts: string[] = [];
    if (result.summary.signedAndLocked > 0) {
      parts.push(`${result.summary.signedAndLocked} signed & locked`);
    }
    if (result.summary.signedOnly > 0) {
      parts.push(`${result.summary.signedOnly} co-signed`);
    }
    if (result.summary.skipped > 0) {
      parts.push(`${result.summary.skipped} skipped`);
    }
    if (result.summary.failed > 0) {
      parts.push(`${result.summary.failed} failed`);
    }
    const methodLabel =
      result.method === 'PIN'
        ? 'PIN'
        : result.method === 'SAVED_ESIGNATURE'
          ? 'saved e-signature'
          : 'e-signature';
    setBulkSummary({
      succeeded: signedTotal,
      failed: result.summary.failed,
      message: `Batch ${result.batchId} (${methodLabel}): ${parts.join(', ') || 'No changes applied'}.`,
    });
  };

  const handleRequisitionPacketCreated = (result: BatchRequisitionResult) => {
    void loadQueue();
    setBulkSummary({
      succeeded: result.createdCount,
      failed: result.failedCount,
      message: `Requisition packet ${result.packetId} (${result.priority}): ${result.createdCount} document${result.createdCount === 1 ? '' : 's'} ${result.submittedToQueue ? 'submitted to Review Queue' : 'saved as draft'}.`,
    });
  };

  const handleDownloadPacketPdf = async (packetId: string) => {
    if (pdfBusyPacketId) return;
    setPdfBusyPacketId(packetId);
    try {
      const out = await downloadRequisitionPacketPdf({packetId, branding});
      setBulkSummary({
        succeeded: out.docCount,
        failed: 0,
        message: `Downloaded combined PDF packet ${out.fileName} (${out.pageCount} pages, QR cover sheet included).`,
      });
    } catch (err) {
      setBulkSummary({
        succeeded: 0,
        failed: 1,
        message: err instanceof Error ? err.message : 'Unable to generate PDF packet.',
      });
    } finally {
      setPdfBusyPacketId(null);
    }
  };

  const previewIndex = previewDoc ? filtered.findIndex((d) => d.id === previewDoc.id) : -1;
  const nextPreviewDoc =
    previewIndex >= 0 && previewIndex + 1 < filtered.length ? filtered[previewIndex + 1] : null;

  const tabs: Array<{id: QueueTab; label: string; count: number}> = [
    {id: 'pending', label: 'All Pending', count: data.counts.pending},
    {id: 'in_review', label: 'In Review', count: data.counts.inReview},
    {id: 'cosign', label: 'Awaiting Co-Sign', count: data.counts.awaitingCosign},
    {id: 'addendums', label: 'Addendums', count: data.counts.addendums},
    {id: 'voided', label: 'Voided', count: data.counts.voided},
  ];

  const slaButtons: Array<{id: SlaBucket; label: string; count: number; tone: string}> = [
    {id: 'all', label: 'All SLA', count: slaCounts.all, tone: 'text-navy'},
    {id: 'overdue', label: 'Overdue > 24h', count: slaCounts.overdue, tone: 'text-red-700'},
    {id: 'due_soon', label: 'Due 4–24h', count: slaCounts.due_soon, tone: 'text-amber-700'},
    {id: 'fresh', label: 'Fresh < 4h', count: slaCounts.fresh, tone: 'text-teal-700'},
  ];

  const previewEntries = useMemo(() => {
    if (!previewDoc?.formData) return [];
    const out: Array<{key: string; label: string; value: string}> = [];
    for (const [key, raw] of Object.entries(previewDoc.formData)) {
      const formatted = formatPreviewValue(raw);
      if (!formatted) continue;
      out.push({key, label: humanizeFieldKey(key), value: formatted});
      if (out.length >= 28) break;
    }
    return out;
  }, [previewDoc]);

  return (
    <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-navy tracking-tight">
            {t('wsx.reviewTitle')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Preview records in place, filter by SLA age, bulk co-sign eligible charts, and audit voided documents. Signed in as{' '}
            <strong className="text-navy">{getRoleLabel(role)}</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isReadOnlyInspectorRole(role) && (
            <button
              type="button"
              onClick={() => setRequisitionModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-teal-clinical text-xs font-semibold text-white hover:bg-[#0A705C] whitespace-nowrap cursor-pointer"
            >
              <ClipboardPlus className="w-3.5 h-3.5" />
              New Requisition Packet
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadQueue()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-navy" />
            Refresh Queue
          </button>
        </div>
      </div>

      {/* Primary Queue Tabs */}
      <div className="tab-strip flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id
                ? 'bg-navy text-white'
                : 'bg-white border border-slate-200 text-navy hover:bg-slate-100'
            }`}
          >
            {item.label}
            <span className="font-mono tabular-nums text-xs opacity-80">{item.count}</span>
          </button>
        ))}
      </div>

      {/* SLA Filter, Department & Search Controls */}
      <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="SLA age filter">
          <Clock className="w-3.5 h-3.5 text-slate-400 mr-0.5 shrink-0" />
          {slaButtons.map((btn) => {
            const active = slaFilter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setSlaFilter(btn.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-navy border-navy text-white'
                    : `bg-white border-slate-200 hover:border-navy ${btn.tone}`
                }`}
              >
                <span>{btn.label}</span>
                <span className="font-mono tabular-nums opacity-80">{btn.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patient, UID, author…"
              className="w-full h-8 pl-8 pr-7 rounded-sm border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {departmentOptions.length > 0 && (
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              aria-label="Filter by department"
              className="h-8 px-2.5 rounded-sm border border-slate-300 bg-white text-xs font-medium text-navy focus:border-navy focus:outline-none"
            >
              <option value="ALL">All Departments ({departmentOptions.length})</option>
              {departmentOptions.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Bulk Co-Sign Feedback Banner */}
      {bulkSummary && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-md border text-xs font-medium ${
            bulkSummary.failed === 0
              ? 'border-teal-200 bg-teal-50 text-teal-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <span>{bulkSummary.message}</span>
          <button
            type="button"
            onClick={() => setBulkSummary(null)}
            aria-label="Dismiss bulk co-sign summary"
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Bulk Co-Sign Selection Action Bar */}
      {selectedEligibleDocs.length > 0 && (
        <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-md border border-navy bg-navy text-white shadow-sm">
          <div className="text-xs font-semibold tabular-nums">
            {selectedEligibleDocs.length} eligible document
            {selectedEligibleDocs.length === 1 ? '' : 's'} selected for authenticated sign &amp; lock
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-2.5 py-1.5 rounded-sm border border-white/25 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={openBulkCosignModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-teal-clinical text-xs font-semibold text-white hover:bg-[#0A705C] cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Co-Sign &amp; Lock ({selectedEligibleDocs.length})
            </button>
          </div>
        </div>
      )}

      {/* Mobile Auto-Fit Card List */}
      <div className="md:hidden border border-slate-200 bg-white rounded-lg overflow-hidden divide-y divide-slate-200">
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500">Loading review queue…</div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No documents match this queue view and SLA filter.
          </div>
        ) : (
          filtered.map((doc) => {
            const isAuthor = Boolean(userEmail && doc.authorEmail.toLowerCase() === userEmail);
            const allowFinalize =
              canFinalizeDocument(role) && doc.status !== 'FINALIZED' && doc.status !== 'VOID' && !doc.lockedAt;
            const allowCosign =
              canCosignDocument(role, isAuthor) && doc.status !== 'VOID' && !doc.cosignedAt;
            const ageHours = getDocAgeHours(doc);
            const slaBucket = getSlaBucket(ageHours);
            const slaClass =
              slaBucket === 'overdue'
                ? 'text-red-700 font-semibold'
                : slaBucket === 'due_soon'
                  ? 'text-amber-700 font-semibold'
                  : 'text-slate-500';
            return (
              <div key={doc.id} className="p-3.5 space-y-2.5 bg-white">
                <div className="flex items-start gap-2.5">
                  {allowCosign && (
                    <input
                      type="checkbox"
                      checked={selectedIds.has(doc.id)}
                      onChange={() => toggleSelect(doc.id)}
                      aria-label={`Select ${doc.title} for bulk co-sign`}
                      className="mt-1 w-4 h-4 accent-navy shrink-0 cursor-pointer"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => void openQuickPreview(doc)}
                    className="min-w-0 flex-1 text-start flex items-start gap-2 cursor-pointer"
                  >
                    <DocumentTypeIcon type={doc.documentType} className="w-4 h-4 text-navy shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 leading-snug break-words">{doc.title}</div>
                      <div className="mt-0.5 text-xs text-slate-600">
                        {doc.patientName || 'Institutional Record'} · {doc.authorName || '—'}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono text-slate-500 tabular-nums">
                        <span>{doc.uid}</span>
                        <span>·</span>
                        <span className={slaClass}>{formatAgeLabel(ageHours)}</span>
                        <span>·</span>
                        <DocumentStatusBadge recordKey={doc.id} status={doc.status} />
                      </div>
                    </div>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void openQuickPreview(doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                  >
                    <Eye className="w-3 h-3 text-navy" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc.id)}
                    className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                  >
                    Open
                  </button>
                  {allowFinalize && (
                    <button
                      type="button"
                      disabled={busyId === doc.id}
                      onClick={async () => {
                        setBusyId(doc.id);
                        try {
                          await onFinalize(doc);
                          await loadQueue();
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-teal-clinical text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                    >
                      <Lock className="w-3 h-3 text-white" />
                      Finalize
                    </button>
                  )}
                  {allowCosign && (
                    <button
                      type="button"
                      disabled={busyId === doc.id}
                      onClick={async () => {
                        setBusyId(doc.id);
                        try {
                          await onCosign(doc);
                          await loadQueue();
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                    >
                      Co-Sign
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop / Tablet Auto-Fitting Fluid Table */}
      <div className="hidden md:block border border-slate-200 bg-white rounded-lg overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 pl-4 pr-2 w-9">
                <input
                  type="checkbox"
                  checked={allEligibleSelected}
                  disabled={eligibleCosignIds.length === 0}
                  onChange={toggleSelectAllEligible}
                  title={
                    eligibleCosignIds.length === 0
                      ? 'No eligible documents to co-sign in this view'
                      : 'Select all eligible documents for bulk co-sign'
                  }
                  aria-label="Select all eligible documents for bulk co-sign"
                  className="w-4 h-4 accent-navy cursor-pointer disabled:opacity-35"
                />
              </th>
              <th className="py-3 px-3">Document &amp; Context</th>
              <th className="py-3 px-3">Patient / Author</th>
              <th className="py-3 px-3 whitespace-nowrap">SLA Age</th>
              <th className="py-3 px-3 whitespace-nowrap">Status</th>
              <th className="hidden xl:table-cell py-3 px-3 whitespace-nowrap">Sign-Off</th>
              <th className="py-3 px-4 text-right whitespace-nowrap">Workflow Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-500">
                  Loading review queue…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-500">
                  No documents match this queue view and SLA filter.
                </td>
              </tr>
            ) : (
              filtered.map((doc) => {
                const isAuthor = Boolean(userEmail && doc.authorEmail.toLowerCase() === userEmail);
                const allowFinalize =
                  canFinalizeDocument(role) && doc.status !== 'FINALIZED' && doc.status !== 'VOID' && !doc.lockedAt;
                const allowCosign =
                  canCosignDocument(role, isAuthor) && doc.status !== 'VOID' && !doc.cosignedAt;
                const allowAddendum = canIssueAddendum(role) && doc.status === 'FINALIZED';
                const allowVoid = canVoidDocument(role) && doc.status !== 'VOID';
                const ageHours = getDocAgeHours(doc);
                const slaBucket = getSlaBucket(ageHours);
                const slaTextClass =
                  slaBucket === 'overdue'
                    ? 'text-red-700 font-semibold'
                    : slaBucket === 'due_soon'
                      ? 'text-amber-700 font-semibold'
                      : 'text-slate-600';
                const isSelected = selectedIds.has(doc.id);
                return (
                  <tr
                    key={doc.id}
                    className={isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/70'}
                  >
                    <td className="py-3.5 pl-4 pr-2 align-top">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={!allowCosign}
                        onChange={() => toggleSelect(doc.id)}
                        title={
                          allowCosign
                            ? 'Select for bulk co-sign'
                            : isAuthor
                              ? 'Authors cannot self co-sign'
                              : 'Not eligible for co-sign'
                        }
                        aria-label={`Select ${doc.title} for bulk co-sign`}
                        className="mt-1 w-4 h-4 accent-navy cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed"
                      />
                    </td>
                    <td className="py-3.5 px-3">
                      <button
                        type="button"
                        onClick={() => void openQuickPreview(doc)}
                        className="text-left group cursor-pointer flex items-start gap-2.5"
                      >
                        <DocumentTypeIcon
                          type={doc.documentType}
                          className="w-4 h-4 text-navy shrink-0 mt-0.5"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 group-hover:text-navy group-hover:underline">
                            {doc.title}
                          </div>
                          <div className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                            {doc.uid} · {doc.templateCode} · {doc.departmentCode}
                          </div>
                          {(() => {
                            const pkt = (
                              doc.approvalMeta as
                                | {
                                    requisitionPacket?: {
                                      packetId?: string;
                                      priority?: string;
                                      itemIndex?: number;
                                      itemCount?: number;
                                    };
                                  }
                                | undefined
                            )?.requisitionPacket;
                            if (!pkt?.packetId) return null;
                            return (
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-teal-800">
                                <span
                                  className={
                                    pkt.priority === 'STAT'
                                      ? 'font-bold text-red-700'
                                      : pkt.priority === 'URGENT'
                                        ? 'font-bold text-amber-700'
                                        : 'font-semibold text-teal-800'
                                  }
                                >
                                  {pkt.priority}
                                </span>
                                <span>
                                  · Packet {pkt.packetId} ({pkt.itemIndex}/{pkt.itemCount})
                                </span>
                                <span
                                  role="button"
                                  tabIndex={0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleDownloadPacketPdf(pkt.packetId!);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      void handleDownloadPacketPdf(pkt.packetId!);
                                    }
                                  }}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm border border-teal-300 bg-teal-50 text-[10px] font-sans font-semibold text-teal-900 hover:bg-teal-100 cursor-pointer"
                                >
                                  {pdfBusyPacketId === pkt.packetId ? (
                                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                  ) : (
                                    <Download className="w-2.5 h-2.5" />
                                  )}
                                  PDF Packet
                                </span>
                              </div>
                            );
                          })()}
                          {doc.parentUid && (
                            <div className="text-xs text-navy mt-1 font-medium">
                              Addendum to {doc.parentUid}: {doc.amendmentReason}
                            </div>
                          )}
                          {doc.status === 'VOID' && doc.voidReason && (
                            <div className="text-xs text-red-800 mt-1">
                              Voided by {doc.voidedByName}: {doc.voidReason}
                            </div>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-slate-900">
                        {doc.patientName || 'Institutional Record'}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Author: {doc.authorName || '—'}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span className={`font-mono tabular-nums text-xs ${slaTextClass}`}>
                        {formatAgeLabel(ageHours)}
                      </span>
                      <div className="text-[11px] text-slate-400">
                        {slaBucket === 'overdue' ? 'Overdue' : slaBucket === 'due_soon' ? 'Due soon' : 'On track'}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <DocumentStatusBadge recordKey={doc.id} status={doc.status} size="md" />
                    </td>
                    <td className="hidden xl:table-cell py-3.5 px-3 text-xs text-slate-600">
                      {doc.cosignedByName ? (
                        <span className="font-medium text-navy">
                          Co-signed by {doc.cosignedByName}
                        </span>
                      ) : doc.requiresCosign ? (
                        <span>Co-sign required</span>
                      ) : (
                        <span className="text-slate-400">Optional</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openQuickPreview(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                        >
                          <Eye className="w-3 h-3 text-navy" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDocument(doc.id)}
                          className="px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                        >
                          Open
                        </button>
                        {allowFinalize && (
                          <button
                            type="button"
                            disabled={busyId === doc.id}
                            onClick={async () => {
                              setBusyId(doc.id);
                              try {
                                await onFinalize(doc);
                                await loadQueue();
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-teal-clinical text-xs font-semibold text-white hover:bg-[#0A705C] disabled:opacity-50 cursor-pointer"
                          >
                            <Lock className="w-3 h-3 text-white" />
                            Finalize
                          </button>
                        )}
                        {allowCosign && (
                          <button
                            type="button"
                            disabled={busyId === doc.id}
                            onClick={async () => {
                              setBusyId(doc.id);
                              try {
                                await onCosign(doc);
                                await loadQueue();
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                          >
                            <PenLine className="w-3 h-3 text-white" />
                            Co-Sign
                          </button>
                        )}
                        {!allowCosign && doc.status !== 'VOID' && !doc.cosignedAt && isAuthor && (
                          <span
                            className="text-xs text-slate-400 px-1"
                            title="Authors cannot self co-sign their own record"
                          >
                            2nd reviewer req.
                          </span>
                        )}
                        {allowAddendum && (
                          <button
                            type="button"
                            onClick={() => onRequestAddendum(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                          >
                            <FilePlus2 className="w-3 h-3 text-navy" />
                            Addendum
                          </button>
                        )}
                        {allowVoid && (
                          <button
                            type="button"
                            onClick={() => onRequestVoid(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <AlertTriangle className="w-3 h-3 text-slate-700" />
                            Void
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-start gap-2 text-xs text-slate-500">
        <CheckSquare className="w-4 h-4 text-navy shrink-0 mt-0.5" />
        <p>
          Strict role-based access control is enforced server-side: authors cannot self co-sign, bulk co-signature authenticates your signing PIN or e-signature once before signing and locking each eligible record atomically in the SHA-256 audit ledger, only Attending Physicians, Surgeons, Principal Investigators, Pharmacists, or Administrators can finalize, and only Attending Physicians/Surgeons or Administrators can void records.
        </p>
      </div>

      {/* Quick Preview Slide-Over Drawer */}
      {previewDoc && (() => {
        const isAuthor = Boolean(userEmail && previewDoc.authorEmail.toLowerCase() === userEmail);
        const allowFinalize =
          canFinalizeDocument(role) &&
          previewDoc.status !== 'FINALIZED' &&
          previewDoc.status !== 'VOID' &&
          !previewDoc.lockedAt;
        const allowCosign =
          canCosignDocument(role, isAuthor) && previewDoc.status !== 'VOID' && !previewDoc.cosignedAt;
        const ageHours = getDocAgeHours(previewDoc);
        const slaBucket = getSlaBucket(ageHours);
        return (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-slate-900/40"
            role="dialog"
            aria-modal="true"
            aria-label={`Quick preview for ${previewDoc.title}`}
            onClick={() => setPreviewDoc(null)}
          >
            <div
              className="w-full max-w-xl bg-white h-full shadow-xl border-l border-slate-200 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
                    <span>{previewDoc.uid}</span>
                    <span>·</span>
                    <span>{previewDoc.departmentCode}</span>
                    <span>·</span>
                    <span
                      className={
                        slaBucket === 'overdue'
                          ? 'text-red-700 font-semibold'
                          : slaBucket === 'due_soon'
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-600'
                      }
                    >
                      {formatAgeLabel(ageHours)} in queue
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-navy leading-snug break-words">
                    {previewDoc.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <DocumentStatusBadge recordKey={previewDoc.id} status={previewDoc.status} size="md" />
                    <span className="text-xs text-slate-600">
                      {previewDoc.patientName || 'Institutional Record'}
                      {previewDoc.patientMrn ? ` (${previewDoc.patientMrn})` : ''}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  aria-label="Close quick preview"
                  className="p-1.5 rounded-md text-slate-400 hover:text-navy hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                <div className="grid grid-cols-2 gap-3 text-xs border border-slate-200 rounded-md p-3 bg-slate-50/60">
                  <div>
                    <div className="text-slate-400">Author</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{previewDoc.authorName || '—'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Template Code</div>
                    <div className="font-mono font-semibold text-navy mt-0.5">{previewDoc.templateCode}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Co-Signature</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {previewDoc.cosignedByName
                        ? `Signed by ${previewDoc.cosignedByName}`
                        : previewDoc.requiresCosign
                          ? 'Required'
                          : 'Optional'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Encounter</div>
                    <div className="font-mono text-slate-900 mt-0.5">{previewDoc.encounterNumber || '—'}</div>
                  </div>
                </div>

                {(() => {
                  const meta = previewDoc.approvalMeta as
                    | {
                        requisitionPacket?: {
                          packetId?: string;
                          priority?: string;
                          clinicalIndication?: string;
                          itemIndex?: number;
                          itemCount?: number;
                          itemNote?: string;
                        };
                        cosignAttestation?: {
                          batchId?: string;
                          method?: string;
                          signedByName?: string;
                          signedByLicense?: string;
                          signedAt?: string;
                          locked?: boolean;
                          note?: string;
                        };
                      }
                    | undefined;
                  const pkt = meta?.requisitionPacket;
                  const att = meta?.cosignAttestation;
                  if (!pkt && !att) return null;
                  return (
                    <div className="space-y-2">
                      {pkt?.packetId && (
                        <div className="p-3 rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-800 space-y-1">
                          <div className="flex items-center gap-1.5 font-semibold text-navy">
                            <ClipboardPlus className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                            <span>
                              Requisition Packet {pkt.packetId} ({pkt.itemIndex}/{pkt.itemCount})
                            </span>
                            {pkt.priority && (
                              <span
                                className={`ml-auto font-mono text-[11px] font-bold ${
                                  pkt.priority === 'STAT'
                                    ? 'text-red-700'
                                    : pkt.priority === 'URGENT'
                                      ? 'text-amber-700'
                                      : 'text-teal-700'
                                }`}
                              >
                                {pkt.priority}
                              </span>
                            )}
                          </div>
                          {pkt.clinicalIndication && (
                            <div className="text-[11px] text-slate-600">
                              Indication: {pkt.clinicalIndication}
                            </div>
                          )}
                          {pkt.itemNote && (
                            <div className="text-[11px] text-slate-600">Note: {pkt.itemNote}</div>
                          )}
                          <div className="pt-1">
                            <button
                              type="button"
                              disabled={pdfBusyPacketId === pkt.packetId}
                              onClick={() => void handleDownloadPacketPdf(pkt.packetId!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-teal-clinical text-[11px] font-semibold text-white hover:bg-[#0A705C] disabled:opacity-50 cursor-pointer"
                            >
                              {pdfBusyPacketId === pkt.packetId ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              Download Combined PDF Packet
                            </button>
                          </div>
                        </div>
                      )}
                      {att && (
                        <div className="p-3 rounded-md border border-teal-200 bg-teal-50/70 text-xs text-teal-950 space-y-1">
                          <div className="flex items-center gap-1.5 font-semibold">
                            <ShieldCheck className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                            <span>
                              Attested {att.locked ? 'Co-Signature & Lock' : 'Co-Signature'} (
                              {att.method === 'PIN'
                                ? 'Authenticated PIN'
                                : att.method === 'SAVED_ESIGNATURE'
                                  ? 'Saved E-Signature'
                                  : 'E-Signature'}
                              )
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-teal-900/80">
                            {att.batchId} · {att.signedByName}
                            {att.signedByLicense ? ` (Lic. ${att.signedByLicense})` : ''}
                            {att.signedAt ? ` · ${new Date(att.signedAt).toLocaleString()}` : ''}
                          </div>
                          {att.note && <div className="text-[11px] text-teal-900/90">“{att.note}”</div>}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Captured Clinical Values
                    </h3>
                    {previewLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-navy" />}
                  </div>
                  {previewEntries.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-md">
                      {previewLoading
                        ? 'Loading latest document fields…'
                        : 'No structured field values captured yet. Open the full editor to inspect.'}
                    </div>
                  ) : (
                    <dl className="divide-y divide-slate-100 border border-slate-200 rounded-md bg-white">
                      {previewEntries.map((item) => (
                        <div key={item.key} className="px-3.5 py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-3 text-xs">
                          <dt className="text-slate-500 font-medium break-words">{item.label}</dt>
                          <dd className="sm:col-span-2 text-slate-900 break-words">{item.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              </div>

              {/* Action Footer */}
              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  {allowCosign && (
                    <button
                      type="button"
                      disabled={busyId === previewDoc.id}
                      onClick={async () => {
                        setBusyId(previewDoc.id);
                        try {
                          await onCosign(previewDoc);
                          await loadQueue();
                          if (nextPreviewDoc) void openQuickPreview(nextPreviewDoc);
                          else setPreviewDoc(null);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                    >
                      <PenLine className="w-3.5 h-3.5" />
                      Co-Sign{nextPreviewDoc ? ' & Next' : ''}
                    </button>
                  )}
                  {allowFinalize && (
                    <button
                      type="button"
                      disabled={busyId === previewDoc.id}
                      onClick={async () => {
                        setBusyId(previewDoc.id);
                        try {
                          await onFinalize(previewDoc);
                          await loadQueue();
                          if (nextPreviewDoc) void openQuickPreview(nextPreviewDoc);
                          else setPreviewDoc(null);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-teal-clinical text-xs font-semibold text-white hover:bg-[#0A705C] disabled:opacity-50 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Finalize
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const id = previewDoc.id;
                      setPreviewDoc(null);
                      onOpenDocument(id);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Full Editor
                  </button>
                </div>

                {nextPreviewDoc && (
                  <button
                    type="button"
                    onClick={() => void openQuickPreview(nextPreviewDoc)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-navy hover:underline cursor-pointer"
                  >
                    Next pending
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Bulk Co-Signature & Lock Authentication Modal */}
      {bulkModalDocs && (
        <BulkCosignModal
          documents={bulkModalDocs}
          currentUser={currentUser}
          onClose={() => setBulkModalDocs(null)}
          onCompleted={handleBulkCosignCompleted}
        />
      )}

      {/* Batch Diagnostic Requisition Packet Composer */}
      {requisitionModalOpen && (
        <BatchRequisitionModal
          currentUser={currentUser}
          branding={branding}
          onClose={() => setRequisitionModalOpen(false)}
          onCreated={handleRequisitionPacketCreated}
          onOpenDocument={onOpenDocument}
        />
      )}
    </div>
  );
}
