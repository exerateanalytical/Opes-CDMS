import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  CheckSquare,
  FilePlus2,
  Lock,
  PenLine,
  RefreshCw,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {
  canCosignDocument,
  canFinalizeDocument,
  canIssueAddendum,
  canVoidDocument,
  getRoleLabel,
} from '../shared/permissions.ts';
import type {DocumentInstance, UserProfile} from '../shared/types.ts';
import {STATUS_LABELS} from '../shared/types.ts';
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
  refreshTick: number;
  onOpenDocument: (docId: number) => void;
  onFinalize: (doc: DocumentInstance) => Promise<void>;
  onCosign: (doc: DocumentInstance) => Promise<void>;
  onRequestAddendum: (doc: DocumentInstance) => void;
  onRequestVoid: (doc: DocumentInstance) => void;
}

type QueueTab = 'pending' | 'in_review' | 'cosign' | 'addendums' | 'voided';

export function ReviewQueueView({
  currentUser,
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
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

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

  const filtered = data.documents.filter((doc) => {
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

  const tabs: Array<{id: QueueTab; label: string; count: number}> = [
    {id: 'pending', label: 'All Pending', count: data.counts.pending},
    {id: 'in_review', label: 'In Review', count: data.counts.inReview},
    {id: 'cosign', label: 'Awaiting Co-Sign', count: data.counts.awaitingCosign},
    {id: 'addendums', label: 'Addendums', count: data.counts.addendums},
    {id: 'voided', label: 'Voided', count: data.counts.voided},
  ];

  return (
    <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-navy tracking-tight">
            {t('wsx.reviewTitle')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Review submitted records, apply attending co-signatures, track linked addendums, and audit voided documents. Signed in as{' '}
            <strong className="text-navy">{getRoleLabel(role)}</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadQueue()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-navy" />
          Refresh Queue
        </button>
      </div>

      {/* Filter Tabs */}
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

      {/* Mobile Auto-Fit Card List */}
      <div className="md:hidden border border-slate-200 bg-white rounded-lg overflow-hidden divide-y divide-slate-200">
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500">Loading review queue…</div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No documents currently in this queue view.
          </div>
        ) : (
          filtered.map((doc) => {
            const isAuthor = Boolean(userEmail && doc.authorEmail.toLowerCase() === userEmail);
            const allowFinalize = canFinalizeDocument(role) && doc.status !== 'FINALIZED' && doc.status !== 'VOID' && !doc.lockedAt;
            const allowCosign = canCosignDocument(role, isAuthor) && doc.status !== 'VOID' && !doc.cosignedAt;
            return (
              <div key={doc.id} className="p-3.5 space-y-2.5 bg-white">
                <button
                  type="button"
                  onClick={() => onOpenDocument(doc.id)}
                  className="w-full text-start flex items-start gap-2.5 cursor-pointer"
                >
                  <DocumentTypeIcon type={doc.documentType} className="w-4 h-4 text-navy shrink-0 mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-900 leading-snug break-words">{doc.title}</div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      {doc.patientName || 'Institutional Record'} · {doc.authorName || '—'}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs font-mono text-slate-500 tabular-nums">
                      <span>{doc.uid}</span>
                      <span>·</span>
                      <span className="font-sans font-medium text-navy">{STATUS_LABELS[doc.status] ?? doc.status}</span>
                    </div>
                  </div>
                </button>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc.id)}
                    className="px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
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
              <th className="py-3 px-4">Document &amp; Context</th>
              <th className="py-3 px-3">Patient / Author</th>
              <th className="py-3 px-3 whitespace-nowrap">Status</th>
              <th className="hidden xl:table-cell py-3 px-3 whitespace-nowrap">Sign-Off</th>
              <th className="py-3 px-4 text-right whitespace-nowrap">Workflow Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-slate-500">
                  Loading review queue…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-slate-500">
                  No documents currently in this queue view.
                </td>
              </tr>
            ) : (
              filtered.map((doc) => {
                const isAuthor = Boolean(userEmail && doc.authorEmail.toLowerCase() === userEmail);
                const allowFinalize = canFinalizeDocument(role) && doc.status !== 'FINALIZED' && doc.status !== 'VOID' && !doc.lockedAt;
                const allowCosign = canCosignDocument(role, isAuthor) && doc.status !== 'VOID' && !doc.cosignedAt;
                const allowAddendum = canIssueAddendum(role) && doc.status === 'FINALIZED';
                const allowVoid = canVoidDocument(role) && doc.status !== 'VOID';
                return (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenDocument(doc.id)}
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
                    <td className="py-3.5 px-3 font-medium text-slate-700 whitespace-nowrap">
                      {STATUS_LABELS[doc.status] ?? doc.status}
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
                            <AlertTriangle className="w-3 h-3 text-red-700" />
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
          Strict role-based access control is enforced server-side: authors cannot self co-sign, only Attending Physicians, Surgeons, Pharmacists, or Administrators can finalize, and only Attending Physicians/Surgeons or Administrators can void records.
        </p>
      </div>
    </div>
  );
}
