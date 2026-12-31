/**
 * @module components/FormSuggestionModal
 *
 * Doctor & clinical staff modal for:
 * 1. Suggesting a NEW clinical form — strictly protected by real-time + server-side
 *    catalog duplicate detection so existing forms cannot be re-suggested as new.
 * 2. Suggesting IMPROVEMENTS / NEW FIELDS to an existing form template.
 * 3. Viewing, upvoting, and (for admins/clinical leads) reviewing suggestions.
 */
import {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  Lightbulb,
  Loader2,
  Plus,
  Search,
  ThumbsUp,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {Department, DocumentTemplate, DocumentTypeCode} from '../shared/types.ts';
import {DOCUMENT_TYPE_LABELS} from '../shared/types.ts';

interface SuggestedFieldDraft {
  label: string;
  fieldType: 'text' | 'textarea' | 'number' | 'date' | 'time' | 'select' | 'checkbox' | 'radio' | 'signature';
  section: string;
  required: boolean;
  notes: string;
}

interface DuplicateMatchTemplate {
  code: string;
  title: string;
  departmentCode: string;
  documentType: string;
  category: string;
  similarity: number;
  exact: boolean;
  reason: string;
}

interface DuplicateCheckResponse {
  exists: boolean;
  reason: string;
  exactMatch: DuplicateMatchTemplate | null;
  similarTemplates: DuplicateMatchTemplate[];
  similarSuggestions: Array<{
    id: number;
    suggestionUid: string;
    proposedTitle: string;
    departmentCode: string;
    status: string;
    upvotes: number;
    similarity: number;
  }>;
}

interface FormSuggestionRecord {
  id: number;
  suggestionUid: string;
  suggestionType: 'NEW_FORM' | 'IMPROVE_EXISTING';
  targetTemplateCode: string;
  targetTemplateTitle: string;
  proposedTitle: string;
  departmentCode: string;
  documentType: string;
  suggestedFieldsJson: SuggestedFieldDraft[];
  rationale: string;
  status: 'PENDING' | 'UNDER_REVIEW' | 'APPROVED' | 'IMPLEMENTED' | 'DECLINED';
  reviewNote: string;
  reviewedByName: string;
  submittedByEmail: string;
  submittedByName: string;
  submittedByRole: string;
  upvotes: number;
  upvotedByJson: string[];
  createdAt: string;
}

interface FormSuggestionModalProps {
  departments: Department[];
  initialMode?: 'NEW_FORM' | 'IMPROVE_EXISTING';
  initialTemplate?: DocumentTemplate | null;
  currentUserEmail?: string;
  onClose: () => void;
  onOpenExistingTemplate: (code: string) => void;
  onOpenInStudio?: (code: string) => void;
  onToast: (message: string) => void;
}

const FIELD_TYPES: Array<{value: SuggestedFieldDraft['fieldType']; label: string}> = [
  {value: 'text', label: 'Short Text'},
  {value: 'textarea', label: 'Multiline Clinical Notes'},
  {value: 'number', label: 'Numeric / Measurement'},
  {value: 'date', label: 'Date'},
  {value: 'time', label: 'Time'},
  {value: 'select', label: 'Dropdown Options'},
  {value: 'checkbox', label: 'Checkbox'},
  {value: 'radio', label: 'Single Choice'},
  {value: 'signature', label: 'Signature Field'},
];

const STATUS_STYLES: Record<string, string> = {
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  UNDER_REVIEW: 'bg-blue-50 text-blue-800 border-blue-200',
  APPROVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  IMPLEMENTED: 'bg-teal-50 text-teal-800 border-teal-200',
  DECLINED: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function FormSuggestionModal({
  departments,
  initialMode = 'NEW_FORM',
  initialTemplate = null,
  currentUserEmail = '',
  onClose,
  onOpenExistingTemplate,
  onOpenInStudio,
  onToast,
}: FormSuggestionModalProps) {
  const [activeTab, setActiveTab] = useState<'submit' | 'requests'>('submit');
  const [mode, setMode] = useState<'NEW_FORM' | 'IMPROVE_EXISTING'>(
    initialTemplate ? 'IMPROVE_EXISTING' : initialMode,
  );

  // New Form state
  const [proposedTitle, setProposedTitle] = useState('');
  const [departmentCode, setDepartmentCode] = useState(
    initialTemplate?.departmentCode || departments[0]?.code || 'GEN',
  );
  const [documentType, setDocumentType] = useState<string>(
    initialTemplate?.documentType || 'FORM',
  );

  // Improve Existing Form state
  const [targetCode, setTargetCode] = useState(initialTemplate?.code || '');
  const [targetTitle, setTargetTitle] = useState(initialTemplate?.title || '');
  const [templateSearch, setTemplateSearch] = useState('');
  const [templateHits, setTemplateHits] = useState<
    Array<{code: string; title: string; departmentCode: string; documentType: string}>
  >([]);
  const [searchingTemplates, setSearchingTemplates] = useState(false);

  // Shared fields & rationale
  const [rationale, setRationale] = useState('');
  const [suggestedFields, setSuggestedFields] = useState<SuggestedFieldDraft[]>([
    {label: '', fieldType: 'text', section: 'Clinical Assessment', required: false, notes: ''},
  ]);

  // Duplicate detection state
  const [checkingDup, setCheckingDup] = useState(false);
  const [dupResult, setDupResult] = useState<DuplicateCheckResponse | null>(null);

  // Submit state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Requests queue state
  const [suggestions, setSuggestions] = useState<FormSuggestionRecord[]>([]);
  const [canReview, setCanReview] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [listFilter, setListFilter] = useState<'ALL' | 'NEW_FORM' | 'IMPROVE_EXISTING' | 'MINE'>('ALL');
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});

  // Debounced duplicate check whenever typing proposed title in NEW_FORM mode
  useEffect(() => {
    if (mode !== 'NEW_FORM') {
      setDupResult(null);
      return;
    }
    const clean = proposedTitle.trim();
    if (clean.length < 3) {
      setDupResult(null);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setCheckingDup(true);
      try {
        const params = new URLSearchParams({title: clean, departmentCode});
        const res = await authFetch(`/api/v1/form-suggestions/check-duplicate?${params.toString()}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as DuplicateCheckResponse;
          setDupResult(data);
        }
      } catch {
        // ignore abort
      } finally {
        setCheckingDup(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [mode, proposedTitle, departmentCode]);

  // Search existing templates when picking a form to improve
  useEffect(() => {
    if (mode !== 'IMPROVE_EXISTING' || templateSearch.trim().length < 2) {
      setTemplateHits([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingTemplates(true);
      try {
        const params = new URLSearchParams({q: templateSearch.trim(), limit: '8', page: '1'});
        const res = await authFetch(`/api/v1/templates?${params.toString()}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as {
            templates?: Array<{code: string; title: string; departmentCode: string; documentType: string}>;
          };
          setTemplateHits(data.templates ?? []);
        }
      } catch {
        // ignore abort
      } finally {
        setSearchingTemplates(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [mode, templateSearch]);

  const loadSuggestions = useCallback(async () => {
    setLoadingList(true);
    try {
      const params = new URLSearchParams();
      if (listFilter === 'NEW_FORM' || listFilter === 'IMPROVE_EXISTING') {
        params.set('type', listFilter);
      } else if (listFilter === 'MINE') {
        params.set('mine', 'true');
      }
      const res = await authFetch(`/api/v1/form-suggestions?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {
          suggestions?: FormSuggestionRecord[];
          canReview?: boolean;
        };
        setSuggestions(data.suggestions ?? []);
        setCanReview(Boolean(data.canReview));
      }
    } catch {
      // ignore
    } finally {
      setLoadingList(false);
    }
  }, [listFilter]);

  useEffect(() => {
    if (activeTab === 'requests') {
      void loadSuggestions();
    }
  }, [activeTab, loadSuggestions]);

  const switchToImproveTemplate = (tpl: {code: string; title: string; departmentCode?: string; documentType?: string}) => {
    setMode('IMPROVE_EXISTING');
    setTargetCode(tpl.code);
    setTargetTitle(tpl.title);
    if (tpl.departmentCode) setDepartmentCode(tpl.departmentCode);
    if (tpl.documentType) setDocumentType(tpl.documentType);
    setTemplateSearch('');
    setTemplateHits([]);
    setSubmitError(null);
  };

  const addFieldRow = () => {
    setSuggestedFields((prev) => [
      ...prev,
      {label: '', fieldType: 'text', section: 'Clinical Assessment', required: false, notes: ''},
    ]);
  };

  const updateFieldRow = (idx: number, patch: Partial<SuggestedFieldDraft>) => {
    setSuggestedFields((prev) => prev.map((row, i) => (i === idx ? {...row, ...patch} : row)));
  };

  const removeFieldRow = (idx: number) => {
    setSuggestedFields((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (mode === 'NEW_FORM' && dupResult?.exists) {
      setSubmitError(
        dupResult.reason ||
          'This form already exists in the catalog. Please improve the existing form instead.',
      );
      return;
    }
    if (mode === 'NEW_FORM' && proposedTitle.trim().length < 4) {
      setSubmitError('Please enter a proposed form title (at least 4 characters).');
      return;
    }
    if (mode === 'IMPROVE_EXISTING' && !targetCode) {
      setSubmitError('Please select an existing form template to improve.');
      return;
    }
    if (rationale.trim().length < 6) {
      setSubmitError('Please explain the clinical reason or workflow need (at least 6 characters).');
      return;
    }

    const cleanFields = suggestedFields
      .filter((f) => f.label.trim().length >= 2)
      .map((f) => ({
        ...f,
        label: f.label.trim(),
        section: f.section.trim() || 'General',
        notes: f.notes.trim(),
      }));

    if (mode === 'IMPROVE_EXISTING' && cleanFields.length === 0 && rationale.trim().length < 15) {
      setSubmitError('Please add at least one proposed field or provide detailed improvement notes.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/v1/form-suggestions', {
        method: 'POST',
        body: JSON.stringify({
          suggestionType: mode,
          targetTemplateCode: mode === 'IMPROVE_EXISTING' ? targetCode : '',
          proposedTitle: mode === 'NEW_FORM' ? proposedTitle.trim() : `Improve: ${targetTitle || targetCode}`,
          departmentCode,
          documentType,
          suggestedFields: cleanFields,
          rationale: rationale.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        exactMatch?: DuplicateMatchTemplate | null;
        similarTemplates?: DuplicateMatchTemplate[];
        similarSuggestions?: DuplicateCheckResponse['similarSuggestions'];
        suggestion?: FormSuggestionRecord;
      };
      if (!res.ok) {
        if (res.status === 409 && data.code === 'FORM_ALREADY_EXISTS') {
          setDupResult({
            exists: true,
            reason: data.error || 'A matching form already exists in the catalog.',
            exactMatch: data.exactMatch ?? null,
            similarTemplates: data.similarTemplates ?? [],
            similarSuggestions: data.similarSuggestions ?? [],
          });
        }
        setSubmitError(data.error || 'Unable to submit suggestion.');
        return;
      }

      onToast(
        mode === 'NEW_FORM'
          ? `Submitted new form proposal (${data.suggestion?.suggestionUid ?? 'saved'}).`
          : `Submitted field improvement for ${targetCode}.`,
      );
      setProposedTitle('');
      setRationale('');
      setSuggestedFields([
        {label: '', fieldType: 'text', section: 'Clinical Assessment', required: false, notes: ''},
      ]);
      setDupResult(null);
      setActiveTab('requests');
      void loadSuggestions();
    } catch {
      setSubmitError('Network error while submitting suggestion.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpvote = async (id: number) => {
    try {
      const res = await authFetch(`/api/v1/form-suggestions/${id}/upvote`, {method: 'POST'});
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Unable to upvote suggestion.');
        return;
      }
      const data = (await res.json()) as {suggestion?: FormSuggestionRecord};
      if (data.suggestion) {
        setSuggestions((prev) =>
          prev.map((item) => (item.id === id ? data.suggestion! : item)),
        );
      }
    } catch {
      onToast('Network error while recording upvote.');
    }
  };

  const handleReviewStatus = async (
    id: number,
    status: FormSuggestionRecord['status'],
  ) => {
    setReviewingId(id);
    try {
      const res = await authFetch(`/api/v1/form-suggestions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          reviewNote: reviewNotes[id] ?? '',
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Unable to update suggestion status.');
        return;
      }
      const data = (await res.json()) as {suggestion?: FormSuggestionRecord};
      if (data.suggestion) {
        setSuggestions((prev) =>
          prev.map((item) => (item.id === id ? data.suggestion! : item)),
        );
        onToast(`Updated request status to ${status.replace('_', ' ')}.`);
      }
    } catch {
      onToast('Network error while updating suggestion status.');
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-3xl max-h-[92vh] rounded-xl border border-slate-200 bg-white/98 shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-navy text-white flex items-center justify-center shrink-0">
              <Lightbulb className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-navy truncate">
                Suggest Clinical Form or Field Improvement
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Existing forms are duplicate-checked automatically — propose new fields on existing forms anytime.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close form suggestion modal"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-navy cursor-pointer shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Top Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 bg-white flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('submit')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'submit'
                ? 'border-navy text-navy'
                : 'border-transparent text-slate-500 hover:text-navy'
            }`}
          >
            New Proposal
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'requests'
                ? 'border-navy text-navy'
                : 'border-transparent text-slate-500 hover:text-navy'
            }`}
          >
            Requests &amp; Review Queue
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-white">
          {activeTab === 'submit' ? (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
              {/* Mode Switcher */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMode('NEW_FORM');
                    setSubmitError(null);
                  }}
                  className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                    mode === 'NEW_FORM'
                      ? 'border-navy bg-navy/5 ring-1 ring-navy/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-navy">
                    <FilePlus2 className="w-4 h-4 text-navy" />
                    Suggest New Form
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Propose a missing hospital template. Blocked if the form already exists in the catalog.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('IMPROVE_EXISTING');
                    setSubmitError(null);
                  }}
                  className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                    mode === 'IMPROVE_EXISTING'
                      ? 'border-navy bg-navy/5 ring-1 ring-navy/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-navy">
                    <Wrench className="w-4 h-4 text-slate-700" />
                    Improve Existing Form / Add Fields
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Request new clinical fields, sections, or updates to any existing hospital template.
                  </p>
                </button>
              </div>

              {mode === 'NEW_FORM' ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Proposed Form Title *
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={proposedTitle}
                        onChange={(e) => setProposedTitle(e.target.value)}
                        placeholder="e.g., Pediatric Sepsis Escalation Checklist"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy focus:outline-none"
                      />
                      {checkingDup && (
                        <Loader2 className="w-4 h-4 text-navy animate-spin absolute right-3 top-3" />
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Department
                      </label>
                      <select
                        value={departmentCode}
                        onChange={(e) => setDepartmentCode(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy focus:outline-none"
                      >
                        {departments.map((d) => (
                          <option key={d.code} value={d.code}>
                            {d.name} ({d.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Document Type
                      </label>
                      <select
                        value={documentType}
                        onChange={(e) => setDocumentType(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy focus:outline-none"
                      >
                        {(Object.keys(DOCUMENT_TYPE_LABELS) as DocumentTypeCode[]).map((dt) => (
                          <option key={dt} value={dt}>
                            {DOCUMENT_TYPE_LABELS[dt]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Live Duplicate Detection Banner */}
                  {dupResult && proposedTitle.trim().length >= 3 && (
                    dupResult.exists ? (
                      <div className="rounded-lg border border-red-200 bg-red-50/90 p-4 space-y-3">
                        <div className="flex items-start gap-2.5">
                          <AlertTriangle className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-red-900">
                              Duplicate Form Blocked — This Form Already Exists
                            </div>
                            <p className="mt-0.5 text-xs text-red-800">{dupResult.reason}</p>
                          </div>
                        </div>

                        {dupResult.similarTemplates.length > 0 && (
                          <div className="space-y-2">
                            {dupResult.similarTemplates.slice(0, 4).map((match) => (
                              <div
                                key={match.code}
                                className="rounded-md border border-red-200 bg-white p-3 flex flex-wrap items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900">
                                    {match.title}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-500">
                                    {match.code} · {match.departmentCode} · {match.similarity}% match
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onOpenExistingTemplate(match.code);
                                      onClose();
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    Open Form
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => switchToImproveTemplate(match)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                                  >
                                    <Wrench className="w-3.5 h-3.5" />
                                    Improve This Form Instead
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                          <CheckCircle2 className="w-4 h-4 text-slate-700 shrink-0" />
                          No duplicate found in catalog — eligible as a new form proposal.
                        </div>
                        {dupResult.similarTemplates.length > 0 && (
                          <div className="pt-1 border-t border-emerald-200/70">
                            <div className="text-[11px] font-semibold text-slate-600 mb-1.5">
                              Related existing forms (you can also improve one of these instead):
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {dupResult.similarTemplates.slice(0, 3).map((match) => (
                                <button
                                  key={match.code}
                                  type="button"
                                  onClick={() => switchToImproveTemplate(match)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs text-navy hover:border-navy cursor-pointer"
                                >
                                  <span>{match.title}</span>
                                  <span className="font-mono text-[10px] text-slate-500">({match.code})</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    Existing Form Template to Improve *
                  </label>
                  {targetCode ? (
                    <div className="rounded-lg border border-navy/25 bg-navy/5 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-navy">{targetTitle || targetCode}</div>
                        <div className="text-xs font-mono text-slate-600">
                          {targetCode} · {departmentCode}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTargetCode('');
                          setTargetTitle('');
                        }}
                        className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                      >
                        Change Form
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                        <input
                          type="text"
                          value={templateSearch}
                          onChange={(e) => setTemplateSearch(e.target.value)}
                          placeholder="Search existing form by title or code (e.g., SOAP, Consent, Discharge)…"
                          className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:border-navy focus:outline-none"
                        />
                        {searchingTemplates && (
                          <Loader2 className="w-4 h-4 text-navy animate-spin absolute right-3 top-3" />
                        )}
                      </div>
                      {templateHits.length > 0 && (
                        <div className="rounded-lg border border-slate-200 divide-y divide-slate-100 max-h-52 overflow-y-auto bg-white">
                          {templateHits.map((tpl) => (
                            <button
                              key={tpl.code}
                              type="button"
                              onClick={() => switchToImproveTemplate(tpl)}
                              className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 truncate">
                                  {tpl.title}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {tpl.code} · {tpl.departmentCode}
                                </div>
                              </div>
                              <span className="text-xs font-semibold text-navy shrink-0">Select</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Proposed Fields Builder */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700">
                    {mode === 'NEW_FORM'
                      ? 'Suggested Key Fields (Optional)'
                      : 'New Fields or Field Improvements to Add'}
                  </label>
                  <button
                    type="button"
                    onClick={addFieldRow}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Field
                  </button>
                </div>

                <div className="space-y-2">
                  {suggestedFields.map((field, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) => updateFieldRow(idx, {label: e.target.value})}
                        placeholder="Field label (e.g., Lactate Level mmol/L)"
                        className="sm:col-span-5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-navy focus:outline-none"
                      />
                      <select
                        value={field.fieldType}
                        onChange={(e) =>
                          updateFieldRow(idx, {
                            fieldType: e.target.value as SuggestedFieldDraft['fieldType'],
                          })
                        }
                        className="sm:col-span-3 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-navy focus:outline-none"
                      >
                        {FIELD_TYPES.map((ft) => (
                          <option key={ft.value} value={ft.value}>
                            {ft.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={field.section}
                        onChange={(e) => updateFieldRow(idx, {section: e.target.value})}
                        placeholder="Section"
                        className="sm:col-span-2 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-navy focus:outline-none"
                      />
                      <div className="sm:col-span-2 flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={field.required}
                            onChange={(e) => updateFieldRow(idx, {required: e.target.checked})}
                            className="accent-navy"
                          />
                          Req
                        </label>
                        {suggestedFields.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeFieldRow(idx)}
                            aria-label="Remove suggested field"
                            className="p-1 rounded text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Clinical Rationale */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Clinical Rationale &amp; Usage Notes *
                </label>
                <textarea
                  rows={3}
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                  placeholder={
                    mode === 'NEW_FORM'
                      ? 'Explain which clinical workflow requires this new form and what regulatory/care gap it solves…'
                      : 'Explain why these fields or layout updates are needed on this existing form…'
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy focus:outline-none"
                />
              </div>

              {submitError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                  {submitError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || checkingDup || (mode === 'NEW_FORM' && Boolean(dupResult?.exists))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-45 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {mode === 'NEW_FORM'
                    ? 'Submit New Form Proposal'
                    : 'Submit Form Improvement'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    {id: 'ALL', label: 'All Requests'},
                    {id: 'IMPROVE_EXISTING', label: 'Field Improvements'},
                    {id: 'NEW_FORM', label: 'New Forms'},
                    {id: 'MINE', label: 'My Submissions'},
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setListFilter(f.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      listFilter === f.id
                        ? 'bg-navy text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {loadingList ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-navy" />
                  Loading suggestions…
                </div>
              ) : suggestions.length === 0 ? (
                <div className="py-12 text-center rounded-lg border border-slate-200 bg-slate-50/40">
                  <p className="text-sm font-medium text-slate-700">No form or field suggestions yet.</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('submit')}
                    className="mt-3 px-3.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                  >
                    Submit First Proposal
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {suggestions.map((sug) => {
                    const upvoted =
                      Boolean(currentUserEmail) &&
                      Array.isArray(sug.upvotedByJson) &&
                      sug.upvotedByJson.includes(currentUserEmail.toLowerCase());
                    return (
                      <div
                        key={sug.id}
                        className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="font-mono font-semibold text-navy">
                                {sug.suggestionUid}
                              </span>
                              <span className="font-semibold text-slate-600">
                                {sug.suggestionType === 'NEW_FORM'
                                  ? 'New Form Proposal'
                                  : `Improve ${sug.targetTemplateCode}`}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                  STATUS_STYLES[sug.status] ?? STATUS_STYLES['PENDING']
                                }`}
                              >
                                {sug.status.replace('_', ' ')}
                              </span>
                            </div>
                            <h3 className="mt-1 text-sm font-semibold text-slate-900">
                              {sug.proposedTitle}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-600">{sug.rationale}</p>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleUpvote(sug.id)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-semibold cursor-pointer shrink-0 ${
                              upvoted
                                ? 'border-navy bg-navy text-white'
                                : 'border-slate-200 bg-white text-navy hover:bg-slate-50'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>{sug.upvotes}</span>
                          </button>
                        </div>

                        {Array.isArray(sug.suggestedFieldsJson) && sug.suggestedFieldsJson.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {sug.suggestedFieldsJson.map((f, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[11px] text-slate-700"
                              >
                                <span className="font-semibold">{f.label}</span>
                                <span className="text-slate-500">({f.fieldType})</span>
                                {f.required && <span className="text-red-600 font-bold">*</span>}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                          <span>
                            Proposed by <strong className="text-slate-700">{sug.submittedByName}</strong> ·{' '}
                            {sug.departmentCode} · {new Date(sug.createdAt).toLocaleDateString()}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            {sug.targetTemplateCode && (
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenExistingTemplate(sug.targetTemplateCode);
                                  onClose();
                                }}
                                className="text-xs font-semibold text-navy hover:underline cursor-pointer"
                              >
                                Open Form
                              </button>
                            )}
                            {onOpenInStudio && sug.targetTemplateCode && (
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenInStudio(sug.targetTemplateCode);
                                  onClose();
                                }}
                                className="text-xs font-semibold text-teal-clinical hover:underline cursor-pointer"
                              >
                                Edit in Studio
                              </button>
                            )}
                          </div>
                        </div>

                        {sug.reviewNote && (
                          <div className="rounded-md bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700">
                            <span className="font-semibold text-navy">Review Note:</span> {sug.reviewNote}
                            {sug.reviewedByName ? ` — ${sug.reviewedByName}` : ''}
                          </div>
                        )}

                        {canReview && (
                          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={reviewNotes[sug.id] ?? sug.reviewNote ?? ''}
                              onChange={(e) =>
                                setReviewNotes((prev) => ({...prev, [sug.id]: e.target.value}))
                              }
                              placeholder="Optional clinical review note…"
                              className="flex-1 min-w-[180px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-navy focus:outline-none"
                            />
                            <select
                              value={sug.status}
                              disabled={reviewingId === sug.id}
                              onChange={(e) =>
                                void handleReviewStatus(
                                  sug.id,
                                  e.target.value as FormSuggestionRecord['status'],
                                )
                              }
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-navy focus:border-navy focus:outline-none cursor-pointer"
                            >
                              <option value="PENDING">Pending</option>
                              <option value="UNDER_REVIEW">Under Review</option>
                              <option value="APPROVED">Approved</option>
                              <option value="IMPLEMENTED">Implemented</option>
                              <option value="DECLINED">Declined</option>
                            </select>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
