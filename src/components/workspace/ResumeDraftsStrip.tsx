/**
 * @module components/workspace/ResumeDraftsStrip
 *
 * Compact, responsive "Continue Where You Left Off" strip that surfaces both:
 * 1. Unsaved local drafts stored in IndexedDB/localStorage (`tpl:*` and `doc:*`)
 * 2. Active server-side `DRAFT` clinical records awaiting completion
 *
 * Allows clinicians to resume half-finished forms in 1 click or safely discard
 * stale local drafts without losing their place.
 */
import {useMemo, useState} from 'react';
import {ArrowRight, Clock, FileEdit, Trash2} from 'lucide-react';
import {clearOfflineDraft, readAllOfflineDrafts, type OfflineDraft} from '../../lib/offline-store.ts';
import type {DocumentInstance, DocumentTemplate} from '../../shared/types.ts';

interface ResumeDraftsStripProps {
  documents: DocumentInstance[];
  templates: DocumentTemplate[];
  onResumeTemplateCode: (templateCode: string) => void;
  onResumeDocumentId: (docId: number) => void;
  onDraftDiscarded?: () => void;
  maxItems?: number;
  title?: string;
}

interface ResumeEntry {
  id: string;
  kind: 'local-template' | 'local-document' | 'server-draft';
  offlineKey?: string;
  templateCode: string;
  documentId?: number;
  title: string;
  subtitle: string;
  filledFieldCount: number;
  updatedAt: string;
}

function countFilledFields(formData: Record<string, unknown> | undefined): number {
  if (!formData || typeof formData !== 'object') return 0;
  let count = 0;
  for (const [k, v] of Object.entries(formData)) {
    if (k.startsWith('__')) continue;
    if (v === null || v === undefined) continue;
    if (typeof v === 'string' && v.trim() === '') continue;
    if (typeof v === 'boolean' && !v) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    count += 1;
  }
  return count;
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function ResumeDraftsStrip({
  documents,
  templates,
  onResumeTemplateCode,
  onResumeDocumentId,
  onDraftDiscarded,
  maxItems = 6,
  title = 'Continue Half-Left Work',
}: ResumeDraftsStripProps) {
  const [refreshTick, setRefreshTick] = useState(0);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const entries = useMemo<ResumeEntry[]>(() => {
    void refreshTick;
    const tplMap = new Map<string, DocumentTemplate>();
    for (const t of templates) tplMap.set(t.code.toUpperCase(), t);

    const docMap = new Map<number, DocumentInstance>();
    for (const d of documents) docMap.set(d.id, d);

    const localDrafts: OfflineDraft[] = Object.values(readAllOfflineDrafts());
    const result: ResumeEntry[] = [];
    const coveredDocIds = new Set<number>();

    for (const draft of localDrafts) {
      const filledCount = countFilledFields(draft.formData);
      if (filledCount === 0) continue;

      if (draft.key.startsWith('doc:') && draft.documentId) {
        const matchedDoc = docMap.get(draft.documentId);
        // Skip if document was finalized or voided
        if (matchedDoc && (matchedDoc.status === 'FINALIZED' || matchedDoc.status === 'VOID')) {
          continue;
        }
        coveredDocIds.add(draft.documentId);
        const patient =
          String(draft.formData['patient_name'] ?? matchedDoc?.patientName ?? '').trim();
        result.push({
          id: draft.key,
          kind: 'local-document',
          offlineKey: draft.key,
          templateCode: draft.templateCode,
          documentId: draft.documentId,
          title: matchedDoc?.title || tplMap.get(draft.templateCode.toUpperCase())?.title || draft.templateCode,
          subtitle: `${matchedDoc?.uid ?? draft.templateCode}${patient ? ` · ${patient}` : ''}`,
          filledFieldCount: filledCount,
          updatedAt: draft.savedAt,
        });
      } else if (draft.key.startsWith('tpl:')) {
        const tpl = tplMap.get(draft.templateCode.toUpperCase());
        const patient = String(draft.formData['patient_name'] ?? '').trim();
        result.push({
          id: draft.key,
          kind: 'local-template',
          offlineKey: draft.key,
          templateCode: draft.templateCode,
          title: tpl?.title || draft.templateCode,
          subtitle: `${draft.templateCode}${patient ? ` · ${patient}` : ' · Unsaved local draft'}`,
          filledFieldCount: filledCount,
          updatedAt: draft.savedAt,
        });
      }
    }

    for (const doc of documents) {
      if (doc.status !== 'DRAFT' || coveredDocIds.has(doc.id)) continue;
      const filledCount = countFilledFields(doc.formData as Record<string, unknown>);
      result.push({
        id: `srv:${doc.id}`,
        kind: 'server-draft',
        templateCode: doc.templateCode,
        documentId: doc.id,
        title: doc.title,
        subtitle: `${doc.uid}${doc.patientName ? ` · ${doc.patientName}` : ' · Unassigned patient'}`,
        filledFieldCount: filledCount,
        updatedAt: doc.updatedAt,
      });
    }

    result.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    return result.slice(0, maxItems);
  }, [documents, templates, maxItems, refreshTick]);

  if (entries.length === 0) return null;

  const visibleEntries = expanded ? entries : entries.slice(0, 3);

  const handleDiscard = (offlineKey: string) => {
    clearOfflineDraft(offlineKey);
    setConfirmKey(null);
    setRefreshTick((t) => t + 1);
    onDraftDiscarded?.();
  };

  return (
    <section className="rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-md p-4 sm:p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-navy/8 border border-navy/15 flex items-center justify-center shrink-0">
            <FileEdit className="w-4 h-4 text-navy" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-navy leading-tight">{title}</h2>
            <p className="text-xs text-slate-500">
              {entries.length} in-progress {entries.length === 1 ? 'form' : 'forms'} ready to resume right where you stopped
            </p>
          </div>
        </div>
        {entries.length > 3 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-semibold text-navy hover:underline cursor-pointer"
          >
            {expanded ? 'Show fewer' : `Show all ${entries.length}`}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {visibleEntries.map((entry) => {
          const isLocal = entry.kind !== 'server-draft';
          return (
            <div
              key={entry.id}
              className="rounded-lg border border-slate-200 bg-white p-3.5 flex flex-col justify-between gap-2.5 hover:border-navy/40 transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                  <span
                    className={`font-semibold ${
                      isLocal ? 'text-amber-700' : 'text-teal-clinical'
                    }`}
                  >
                    {entry.kind === 'local-template'
                      ? 'Unsaved Draft'
                      : entry.kind === 'local-document'
                        ? 'Unsaved Edits'
                        : 'Saved Draft'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500 font-mono tabular-nums shrink-0">
                    <Clock className="w-3 h-3" />
                    {formatRelativeTime(entry.updatedAt)}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900 leading-snug line-clamp-1">
                  {entry.title}
                </div>
                <div className="mt-0.5 text-xs text-slate-500 truncate">
                  {entry.subtitle}
                </div>
                <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                  {entry.filledFieldCount} {entry.filledFieldCount === 1 ? 'field' : 'fields'} completed
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    if (entry.documentId) {
                      onResumeDocumentId(entry.documentId);
                    } else {
                      onResumeTemplateCode(entry.templateCode);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  Continue
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                {entry.offlineKey && (
                  confirmKey === entry.offlineKey ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDiscard(entry.offlineKey!)}
                        className="px-2 py-1 rounded-md bg-red-600 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                      >
                        Discard
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmKey(null)}
                        className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        Keep
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmKey(entry.offlineKey!)}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-500 hover:text-red-700 hover:border-red-200 hover:bg-red-50 cursor-pointer"
                      title="Discard unsaved local draft"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
