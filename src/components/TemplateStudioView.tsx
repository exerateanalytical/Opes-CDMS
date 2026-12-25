import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Eye,
  FilePlus2,
  LayoutTemplate,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {
  canEditTemplate,
  canPublishTemplate,
  canRetireTemplate,
} from '../shared/permissions.ts';
import type {
  Department,
  DocumentTemplate,
  DocumentTypeCode,
  FieldType,
  HospitalBranding,
  TemplateField,
  TemplateSchema,
  TemplateSection,
  UserProfile,
} from '../shared/types.ts';
import {DOCUMENT_TYPE_LABELS, normalizePaperSize} from '../shared/types.ts';
import {ClinicalFormRenderer} from './ClinicalFormRenderer.tsx';

interface TemplateStudioViewProps {
  departments: Department[];
  branding: HospitalBranding;
  currentUser: UserProfile | null;
  initialCloneCode?: string | null;
  onClearInitialClone?: () => void;
  onToast: (message: string) => void;
  onTemplatesChanged?: () => void;
}

const FIELD_TYPE_OPTIONS: Array<{value: FieldType; label: string}> = [
  {value: 'text', label: 'Single-Line Text'},
  {value: 'textarea', label: 'Multi-Line Text'},
  {value: 'number', label: 'Number'},
  {value: 'date', label: 'Date'},
  {value: 'time', label: 'Time'},
  {value: 'select', label: 'Dropdown Select'},
  {value: 'radio', label: 'Radio Group'},
  {value: 'checkbox', label: 'Checkbox'},
  {value: 'checklist_row', label: 'Checklist Row (Yes/No/NA)'},
  {value: 'vitals_grid', label: 'Vital Signs Grid'},
  {value: 'medication_table', label: 'Medication Table'},
  {value: 'lab_grid', label: 'Lab Results Grid'},
  {value: 'items_table', label: 'General Items Table'},
  {value: 'admission_register_table', label: 'MINSANTE 24-Col Admission Register'},
  {value: 'consultation_register_table', label: "Doctor's Consultation Notes Book (18-Col)"},
  {value: 'signature', label: 'Signature Pad'},
];

const DOC_TYPES = Object.keys(DOCUMENT_TYPE_LABELS) as DocumentTypeCode[];

function slugKey(label: string, fallback: string): string {
  const clean = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);
  return clean || fallback;
}

function makeBlankSchema(): TemplateSchema {
  return {
    sections: [
      {
        id: 'sec_1',
        title: 'General Details',
        description: '',
        columns: 2,
        fields: [
          {key: 'assessment_date', label: 'Date', type: 'date', span: 1, required: true},
          {key: 'assessment_time', label: 'Time', type: 'time', span: 1},
          {
            key: 'clinical_summary',
            label: 'Clinical Summary / Notes',
            type: 'textarea',
            span: 2,
            rows: 4,
            placeholder: 'Enter relevant findings or instructions...',
          },
          {key: 'clinician_signature', label: 'Clinician Signature', type: 'signature', span: 2},
        ],
      },
    ],
    footerNote: 'Official OPES CDMS custom template.',
  };
}

interface EditorDraft {
  id: number | null;
  code: string;
  isCustom: boolean;
  clonedFromCode: string | null;
  createdByEmail: string;
  status: 'DRAFT' | 'ACTIVE' | 'RETIRED';
  title: string;
  departmentCode: string;
  documentType: DocumentTypeCode;
  category: string;
  pageSize: 'A4' | 'A5' | 'Letter' | 'LONG_3X' | 'LONG_4X';
  orientation: 'PORTRAIT' | 'LANDSCAPE';
  description: string;
  retentionYears: number;
  requiresCosign: boolean;
  schemaJson: TemplateSchema;
}

function draftFromTemplate(tpl: DocumentTemplate, asClone = false): EditorDraft {
  const clonedSchema = JSON.parse(JSON.stringify(tpl.schemaJson ?? makeBlankSchema())) as TemplateSchema;
  return {
    id: asClone ? null : tpl.id,
    code: asClone ? '' : tpl.code,
    isCustom: asClone ? true : Boolean(tpl.isCustom),
    clonedFromCode: asClone ? tpl.code : tpl.clonedFromCode ?? null,
    createdByEmail: asClone ? '' : tpl.createdByEmail ?? '',
    status: asClone ? 'DRAFT' : ((tpl.status?.toUpperCase() as EditorDraft['status']) || 'ACTIVE'),
    title: asClone ? `${tpl.title} (Custom Copy)` : tpl.title,
    departmentCode: tpl.departmentCode,
    documentType: tpl.documentType,
    category: tpl.category || 'Custom',
    pageSize: tpl.pageSize || 'A4',
    orientation: tpl.orientation || 'PORTRAIT',
    description: tpl.description || '',
    retentionYears: tpl.retentionYears || 7,
    requiresCosign: Boolean(tpl.requiresCosign),
    schemaJson: clonedSchema.sections?.length ? clonedSchema : makeBlankSchema(),
  };
}

export function TemplateStudioView({
  departments,
  branding,
  currentUser,
  initialCloneCode,
  onClearInitialClone,
  onToast,
  onTemplatesChanged,
}: TemplateStudioViewProps) {
  const role = currentUser?.role ?? 'CLINICIAN';
  const email = (currentUser?.email ?? '').toLowerCase();
  const isAdmin = canPublishTemplate(role);

  const [listTab, setListTab] = useState<'custom' | 'master'>('custom');
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const [draft, setDraft] = useState<EditorDraft | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const listAbortRef = useRef<AbortController | null>(null);

  const loadList = useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    setLoadingList(true);
    try {
      const params = new URLSearchParams({limit: '60'});
      if (deptFilter !== 'ALL') params.set('department', deptFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (listTab === 'custom') {
        params.set('onlyCustom', 'true');
        params.set('status', 'ALL');
      } else {
        params.set('status', 'ACTIVE');
      }
      const res = await authFetch(`/api/v1/templates?${params.toString()}`, {
        signal: controller.signal,
      });
      if (res.ok && !controller.signal.aborted) {
        const data = (await res.json()) as {templates: DocumentTemplate[]};
        setTemplates(data.templates ?? []);
      }
    } catch {
      // ignore abort
    } finally {
      if (!controller.signal.aborted) setLoadingList(false);
    }
  }, [deptFilter, listTab, searchQuery]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadList();
    }, 130);
    return () => {
      window.clearTimeout(t);
      listAbortRef.current?.abort();
    };
  }, [loadList]);

  useEffect(() => {
    if (!initialCloneCode) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch(`/api/v1/templates/${encodeURIComponent(initialCloneCode)}`);
        if (!res.ok) return;
        const data = (await res.json()) as {template: DocumentTemplate};
        if (!cancelled && data.template) {
          setDraft(draftFromTemplate(data.template, true));
          setShowPreview(false);
          onToast(`Cloned ${data.template.code} into a new draft.`);
        }
      } finally {
        onClearInitialClone?.();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialCloneCode, onClearInitialClone, onToast]);

  const canEditCurrent = draft
    ? draft.id === null
      ? true
      : canEditTemplate(role, {
          isCustom: draft.isCustom,
          status: draft.status,
          isAuthor: draft.createdByEmail.toLowerCase() === email,
        })
    : false;

  const startBlank = () => {
    setError(null);
    setShowPreview(false);
    setDraft({
      id: null,
      code: '',
      isCustom: true,
      clonedFromCode: null,
      createdByEmail: email,
      status: 'DRAFT',
      title: 'New Custom Clinical Form',
      departmentCode: departments[0]?.code ?? 'IM',
      documentType: 'FORM',
      category: 'Custom',
      pageSize: branding.defaultPaperSize ?? 'A4',
      orientation: 'PORTRAIT',
      description: 'Hospital-defined custom template.',
      retentionYears: 7,
      requiresCosign: false,
      schemaJson: makeBlankSchema(),
    });
  };

  const openTemplate = (tpl: DocumentTemplate, asClone: boolean) => {
    setError(null);
    setShowPreview(false);
    setDraft(draftFromTemplate(tpl, asClone));
  };

  const updateSection = (secIdx: number, updater: (sec: TemplateSection) => TemplateSection) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const sections = prev.schemaJson.sections.map((s, i) => (i === secIdx ? updater(s) : s));
      return {...prev, schemaJson: {...prev.schemaJson, sections}};
    });
  };

  const addSection = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextNum = prev.schemaJson.sections.length + 1;
      return {
        ...prev,
        schemaJson: {
          ...prev.schemaJson,
          sections: [
            ...prev.schemaJson.sections,
            {
              id: `sec_${Date.now().toString(36)}`,
              title: `Section ${nextNum}`,
              description: '',
              columns: 2,
              fields: [
                {
                  key: `field_${nextNum}_1`,
                  label: 'New Field',
                  type: 'text',
                  span: 1,
                },
              ],
            },
          ],
        },
      };
    });
  };

  const removeSection = (secIdx: number) => {
    setDraft((prev) => {
      if (!prev || prev.schemaJson.sections.length <= 1) return prev;
      return {
        ...prev,
        schemaJson: {
          ...prev.schemaJson,
          sections: prev.schemaJson.sections.filter((_, i) => i !== secIdx),
        },
      };
    });
  };

  const moveSection = (secIdx: number, delta: -1 | 1) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const target = secIdx + delta;
      if (target < 0 || target >= prev.schemaJson.sections.length) return prev;
      const copy = [...prev.schemaJson.sections];
      const [item] = copy.splice(secIdx, 1);
      copy.splice(target, 0, item);
      return {...prev, schemaJson: {...prev.schemaJson, sections: copy}};
    });
  };

  const addField = (secIdx: number) => {
    updateSection(secIdx, (sec) => ({
      ...sec,
      fields: [
        ...sec.fields,
        {
          key: `field_${Date.now().toString(36)}`,
          label: 'New Field',
          type: 'text',
          span: 1,
        },
      ],
    }));
  };

  const updateField = (
    secIdx: number,
    fieldIdx: number,
    patch: Partial<TemplateField>,
  ) => {
    updateSection(secIdx, (sec) => ({
      ...sec,
      fields: sec.fields.map((f, i) => (i === fieldIdx ? {...f, ...patch} : f)),
    }));
  };

  const removeField = (secIdx: number, fieldIdx: number) => {
    updateSection(secIdx, (sec) => ({
      ...sec,
      fields: sec.fields.filter((_, i) => i !== fieldIdx),
    }));
  };

  const moveField = (secIdx: number, fieldIdx: number, delta: -1 | 1) => {
    updateSection(secIdx, (sec) => {
      const target = fieldIdx + delta;
      if (target < 0 || target >= sec.fields.length) return sec;
      const copy = [...sec.fields];
      const [item] = copy.splice(fieldIdx, 1);
      copy.splice(target, 0, item);
      return {...sec, fields: copy};
    });
  };

  const handleSave = async (nextStatus?: 'DRAFT' | 'ACTIVE' | 'RETIRED') => {
    if (!draft) return;
    if (!draft.title.trim()) {
      setError('Template title is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const normalizedSections = draft.schemaJson.sections.map((sec, sIdx) => ({
        ...sec,
        id: sec.id || `sec_${sIdx + 1}`,
        title: sec.title.trim() || `Section ${sIdx + 1}`,
        fields: sec.fields.map((f, fIdx) => ({
          ...f,
          key: f.key.trim() || slugKey(f.label, `field_${sIdx + 1}_${fIdx + 1}`),
          label: f.label.trim() || `Field ${fIdx + 1}`,
        })),
      }));
      const schemaJson: TemplateSchema = {
        ...draft.schemaJson,
        sections: normalizedSections,
      };

      if (draft.id === null) {
        const res = await authFetch('/api/v1/templates', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            title: draft.title.trim(),
            departmentCode: draft.departmentCode,
            documentType: draft.documentType,
            category: draft.category.trim() || 'Custom',
            pageSize: draft.pageSize,
            orientation: draft.orientation,
            description: draft.description.trim() || 'Custom hospital template.',
            retentionYears: draft.retentionYears,
            requiresCosign: draft.requiresCosign,
            publishNow: nextStatus === 'ACTIVE' && isAdmin,
            clonedFromCode: draft.clonedFromCode,
            schemaJson,
          }),
        });
        const data = (await res.json()) as {template?: DocumentTemplate; error?: string};
        if (!res.ok || !data.template) {
          throw new Error(data.error || 'Failed to save custom template.');
        }
        setDraft(draftFromTemplate(data.template, false));
        setListTab('custom');
        onToast(
          data.template.status === 'ACTIVE'
            ? `Published ${data.template.code} to the live catalog.`
            : `Saved draft ${data.template.code}.`,
        );
      } else {
        const res = await authFetch(`/api/v1/templates/${draft.id}`, {
          method: 'PUT',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            title: draft.title.trim(),
            departmentCode: draft.departmentCode,
            documentType: draft.documentType,
            category: draft.category.trim() || 'Custom',
            pageSize: draft.pageSize,
            orientation: draft.orientation,
            description: draft.description.trim(),
            retentionYears: draft.retentionYears,
            requiresCosign: draft.requiresCosign,
            status: nextStatus ?? draft.status,
            schemaJson,
          }),
        });
        const data = (await res.json()) as {template?: DocumentTemplate; error?: string};
        if (!res.ok || !data.template) {
          throw new Error(data.error || 'Failed to update template.');
        }
        setDraft(draftFromTemplate(data.template, false));
        onToast(
          nextStatus === 'ACTIVE'
            ? `Published ${data.template.code}.`
            : nextStatus === 'RETIRED'
              ? `Retired ${data.template.code} from catalog.`
              : `Updated ${data.template.code}.`,
        );
      }
      await loadList();
      onTemplatesChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const previewTemplate: DocumentTemplate | null = draft
    ? {
        id: draft.id ?? 0,
        code: draft.code || 'DRAFT-PREVIEW',
        title: draft.title || 'Untitled Template',
        departmentCode: draft.departmentCode,
        documentType: draft.documentType,
        category: draft.category,
        currentVersion: '1.0',
        status: draft.status,
        pageSize: draft.pageSize,
        orientation: draft.orientation,
        description: draft.description,
        retentionYears: draft.retentionYears,
        requiresCosign: draft.requiresCosign,
        isCustom: draft.isCustom,
        schemaJson: draft.schemaJson,
      }
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-[#0F2942]">
            <LayoutTemplate className="h-6 w-6 text-[#0F2942]" />
            Template Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isAdmin
              ? 'Create, clone, customize, publish, and retire OPES CDMS templates.'
              : 'Clone any hospital template into a custom draft. Administrators review and publish drafts.'}
          </p>
        </div>
        <button
          type="button"
          onClick={startBlank}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17395A]"
        >
          <FilePlus2 className="h-4 w-4 text-white" />
          New Blank Template
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left pane: library */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setListTab('custom')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                listTab === 'custom' ? 'bg-[#0F2942] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Custom & Drafts
            </button>
            <button
              type="button"
              onClick={() => setListTab('master')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                listTab === 'master' ? 'bg-[#0F2942] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Master Catalog
            </button>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#0F2942]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && searchQuery) {
                    setSearchQuery('');
                  }
                }}
                placeholder="Search title, code, or language…"
                autoComplete="off"
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-12 text-xs text-slate-900 outline-none focus:border-[#0F2942]"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {loadingList && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F2942]" />}
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear template studio search"
                    className="p-0.5 rounded-sm text-slate-400 hover:bg-slate-100 hover:text-[#0F2942] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 outline-none focus:border-[#0F2942]"
            >
              <option value="ALL">All</option>
              {departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code}
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-[600px] space-y-2 overflow-y-auto pr-1">
            {loadingList ? (
              <div className="flex items-center justify-center py-10 text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#0F2942]" />
                Loading templates...
              </div>
            ) : templates.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                {listTab === 'custom'
                  ? 'No custom templates yet. Clone one from Master Catalog or create a blank form.'
                  : 'No templates match your search.'}
              </div>
            ) : (
              templates.map((tpl) => {
                const statusColor =
                  tpl.status === 'ACTIVE'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : tpl.status === 'DRAFT'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200';
                const editableDirectly = canEditTemplate(role, {
                  isCustom: tpl.isCustom,
                  status: tpl.status,
                  isAuthor: (tpl.createdByEmail || '').toLowerCase() === email,
                });
                return (
                  <div
                    key={tpl.code}
                    className={`rounded-lg border p-3 transition ${
                      draft?.id === tpl.id
                        ? 'border-[#0F2942] bg-slate-50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[#0F2942]">
                            {tpl.code}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-xs font-semibold uppercase ${statusColor}`}
                          >
                            {tpl.status}
                          </span>
                          {tpl.isCustom && (
                            <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs font-semibold text-[#0F2942]">
                              CUSTOM
                            </span>
                          )}
                        </div>
                        <div className="mt-1 truncate text-xs font-semibold text-slate-900">
                          {tpl.title}
                        </div>
                        <div className="text-xs text-slate-500">
                          {tpl.departmentCode} · {DOCUMENT_TYPE_LABELS[tpl.documentType] ?? tpl.documentType}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openTemplate(tpl, !editableDirectly)}
                        className="inline-flex items-center gap-1 rounded bg-[#0F2942] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#17395A]"
                      >
                        {editableDirectly ? (
                          <>
                            <LayoutTemplate className="h-3 w-3 text-white" />
                            Edit
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3 text-white" />
                            Clone Draft
                          </>
                        )}
                      </button>
                      {editableDirectly && (
                        <button
                          type="button"
                          onClick={() => openTemplate(tpl, true)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-[#0F2942] hover:bg-slate-50"
                        >
                          <Copy className="h-3 w-3 text-[#0F2942]" />
                          Clone
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right pane: builder */}
        <div className="lg:col-span-8">
          {!draft ? (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <LayoutTemplate className="h-10 w-10 text-[#0F2942]" />
              <h2 className="mt-3 text-base font-bold text-[#0F2942]">
                Select a template to customize
              </h2>
              <p className="mt-1 max-w-md text-xs text-slate-600">
                Clone any hospital template from the catalog to tailor sections, fields, and
                signatures—or start from a blank form.
              </p>
              <button
                type="button"
                onClick={startBlank}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17395A]"
              >
                <Plus className="h-4 w-4 text-white" />
                Start Blank Template
              </button>
            </div>
          ) : (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
              {/* Top Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#0F2942]">
                      {draft.code || 'NEW CUSTOM TEMPLATE'}
                    </span>
                    <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-xs font-bold uppercase text-[#0F2942]">
                      {draft.status}
                    </span>
                    {draft.clonedFromCode && (
                      <span className="text-xs text-slate-500">
                        Cloned from {draft.clonedFromCode}
                      </span>
                    )}
                  </div>
                  {!canEditCurrent && (
                    <div className="mt-1 inline-flex items-center gap-1 text-xs text-amber-700">
                      <Lock className="h-3 w-3 text-[#0F2942]" />
                      Read-only. Clone this template to edit a draft copy.
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPreview((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2942] hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#0F2942]" />
                    {showPreview ? 'Back to Builder' : 'Live Preview'}
                  </button>
                  {canEditCurrent && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave('DRAFT')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#17395A] disabled:opacity-60"
                    >
                      {saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                      ) : (
                        <Save className="h-3.5 w-3.5 text-white" />
                      )}
                      {draft.id === null ? 'Save Draft' : 'Save Changes'}
                    </button>
                  )}
                  {isAdmin && canEditCurrent && draft.status !== 'ACTIVE' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave('ACTIVE')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D8A72] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A705C] disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                      Publish
                    </button>
                  )}
                  {canRetireTemplate(role) && draft.id !== null && draft.status === 'ACTIVE' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave('RETIRED')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Archive className="h-3.5 w-3.5 text-[#0F2942]" />
                      Retire
                    </button>
                  )}
                  {canRetireTemplate(role) && draft.id !== null && draft.status === 'RETIRED' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave('ACTIVE')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#17395A]"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-white" />
                      Restore
                    </button>
                  )}
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {error}
                </div>
              )}

              {showPreview && previewTemplate ? (
                <div className="overflow-auto rounded-lg border border-slate-200 bg-slate-100 p-4">
                  <ClinicalFormRenderer
                    template={previewTemplate}
                    branding={branding}
                    mode="blank"
                    paperSize={normalizePaperSize(draft.pageSize)}
                    formData={{}}
                    onFieldChange={() => {}}
                    readOnly
                  />
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Metadata Grid */}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <label className="block sm:col-span-2">
                      <span className="text-xs font-semibold text-slate-700">
                        Template Title
                      </span>
                      <input
                        type="text"
                        disabled={!canEditCurrent}
                        value={draft.title}
                        onChange={(e) => setDraft({...draft, title: e.target.value})}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-[#0F2942] disabled:bg-slate-50"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700">Department</span>
                      <select
                        disabled={!canEditCurrent}
                        value={draft.departmentCode}
                        onChange={(e) => setDraft({...draft, departmentCode: e.target.value})}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#0F2942] disabled:bg-slate-50"
                      >
                        {departments.map((d) => (
                          <option key={d.code} value={d.code}>
                            {d.code} — {d.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700">
                        Document Type
                      </span>
                      <select
                        disabled={!canEditCurrent}
                        value={draft.documentType}
                        onChange={(e) =>
                          setDraft({...draft, documentType: e.target.value as DocumentTypeCode})
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#0F2942] disabled:bg-slate-50"
                      >
                        {DOC_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {DOCUMENT_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700">Paper Size</span>
                      <select
                        disabled={!canEditCurrent}
                        value={draft.pageSize}
                        onChange={(e) =>
                          setDraft({...draft, pageSize: e.target.value as EditorDraft['pageSize']})
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#0F2942] disabled:bg-slate-50"
                      >
                        <option value="A4">A4 Standard (210 × 297 mm)</option>
                        <option value="A5">A5 Compact (148 × 210 mm)</option>
                        <option value="Letter">Letter</option>
                        <option value="LONG_3X">3×A4 Long Book Landscape (891 × 210 mm)</option>
                        <option value="LONG_4X">4×A4 Extra-Long Book Landscape (1188 × 210 mm)</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700">
                        Retention (Years)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        disabled={!canEditCurrent}
                        value={draft.retentionYears}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            retentionYears: Math.max(1, Math.min(50, Number(e.target.value) || 7)),
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#0F2942] disabled:bg-slate-50"
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="text-xs font-semibold text-slate-700">Description</span>
                      <input
                        type="text"
                        disabled={!canEditCurrent}
                        value={draft.description}
                        onChange={(e) => setDraft({...draft, description: e.target.value})}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-[#0F2942] disabled:bg-slate-50"
                      />
                    </label>
                    <label className="flex items-center gap-2 self-end pb-1.5 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        disabled={!canEditCurrent}
                        checked={draft.requiresCosign}
                        onChange={(e) => setDraft({...draft, requiresCosign: e.target.checked})}
                        className="h-4 w-4 accent-[#0F2942]"
                      />
                      Requires attending co-sign
                    </label>
                  </div>

                  {/* Sections Builder */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#0F2942]">
                        Sections & Custom Fields ({draft.schemaJson.sections.length})
                      </h3>
                      {canEditCurrent && (
                        <button
                          type="button"
                          onClick={addSection}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#17395A]"
                        >
                          <Plus className="h-3.5 w-3.5 text-white" />
                          Add Section
                        </button>
                      )}
                    </div>

                    {draft.schemaJson.sections.map((section, secIdx) => (
                      <div
                        key={section.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                      >
                        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2.5">
                          <input
                            type="text"
                            disabled={!canEditCurrent}
                            value={section.title}
                            onChange={(e) =>
                              updateSection(secIdx, (s) => ({...s, title: e.target.value}))
                            }
                            placeholder="Section title"
                            className="min-w-[180px] flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-[#0F2942] outline-none focus:border-[#0F2942] disabled:bg-slate-100"
                          />
                          <select
                            disabled={!canEditCurrent}
                            value={section.columns}
                            onChange={(e) =>
                              updateSection(secIdx, (s) => ({
                                ...s,
                                columns: Number(e.target.value) as 1 | 2 | 3 | 4,
                              }))
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 outline-none"
                          >
                            <option value={1}>1 col</option>
                            <option value={2}>2 cols</option>
                            <option value={3}>3 cols</option>
                            <option value={4}>4 cols</option>
                          </select>
                          {canEditCurrent && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => moveSection(secIdx, -1)}
                                disabled={secIdx === 0}
                                className="rounded border border-slate-300 bg-white p-1 disabled:opacity-40"
                                title="Move section up"
                              >
                                <ArrowUp className="h-3.5 w-3.5 text-[#0F2942]" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveSection(secIdx, 1)}
                                disabled={secIdx === draft.schemaJson.sections.length - 1}
                                className="rounded border border-slate-300 bg-white p-1 disabled:opacity-40"
                                title="Move section down"
                              >
                                <ArrowDown className="h-3.5 w-3.5 text-[#0F2942]" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeSection(secIdx)}
                                disabled={draft.schemaJson.sections.length <= 1}
                                className="rounded border border-slate-300 bg-white p-1 disabled:opacity-40"
                                title="Delete section"
                              >
                                <Trash2 className="h-3.5 w-3.5 text-[#0F2942]" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="mt-2.5 space-y-2">
                          {section.fields.map((field, fIdx) => (
                            <div
                              key={`${section.id}-${fIdx}`}
                              className="grid gap-2 rounded-md border border-slate-200 bg-white p-2.5 sm:grid-cols-12"
                            >
                              <input
                                type="text"
                                disabled={!canEditCurrent}
                                value={field.label}
                                onChange={(e) => {
                                  const nextLabel = e.target.value;
                                  updateField(secIdx, fIdx, {
                                    label: nextLabel,
                                  });
                                }}
                                placeholder="Field label"
                                className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-900 outline-none focus:border-[#0F2942] sm:col-span-4"
                              />
                              <select
                                disabled={!canEditCurrent}
                                value={field.type}
                                onChange={(e) =>
                                  updateField(secIdx, fIdx, {type: e.target.value as FieldType})
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 outline-none sm:col-span-3"
                              >
                                {FIELD_TYPE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <select
                                disabled={!canEditCurrent}
                                value={field.span ?? 1}
                                onChange={(e) =>
                                  updateField(secIdx, fIdx, {
                                    span: Number(e.target.value) as 1 | 2 | 3 | 4,
                                  })
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 outline-none sm:col-span-2"
                              >
                                <option value={1}>Span 1</option>
                                <option value={2}>Span 2</option>
                                <option value={3}>Span 3</option>
                                <option value={4}>Span 4</option>
                              </select>
                              <div className="flex items-center justify-end gap-1 sm:col-span-3">
                                <label className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                                  <input
                                    type="checkbox"
                                    disabled={!canEditCurrent}
                                    checked={Boolean(field.required)}
                                    onChange={(e) =>
                                      updateField(secIdx, fIdx, {required: e.target.checked})
                                    }
                                    className="accent-[#0F2942]"
                                  />
                                  Req
                                </label>
                                {canEditCurrent && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => moveField(secIdx, fIdx, -1)}
                                      disabled={fIdx === 0}
                                      className="rounded border border-slate-200 p-1 disabled:opacity-40"
                                    >
                                      <ArrowUp className="h-3 w-3 text-[#0F2942]" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => moveField(secIdx, fIdx, 1)}
                                      disabled={fIdx === section.fields.length - 1}
                                      className="rounded border border-slate-200 p-1 disabled:opacity-40"
                                    >
                                      <ArrowDown className="h-3 w-3 text-[#0F2942]" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => removeField(secIdx, fIdx)}
                                      className="rounded border border-slate-200 p-1"
                                    >
                                      <Trash2 className="h-3 w-3 text-[#0F2942]" />
                                    </button>
                                  </>
                                )}
                              </div>
                              {(field.type === 'select' || field.type === 'radio') && (
                                <input
                                  type="text"
                                  disabled={!canEditCurrent}
                                  value={(field.options ?? []).join(', ')}
                                  onChange={(e) =>
                                    updateField(secIdx, fIdx, {
                                      options: e.target.value
                                        .split(',')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    })
                                  }
                                  placeholder="Comma-separated options (e.g. Mild, Moderate, Severe)"
                                  className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800 outline-none sm:col-span-12"
                                />
                              )}
                            </div>
                          ))}
                          {canEditCurrent && (
                            <button
                              type="button"
                              onClick={() => addField(secIdx)}
                              className="inline-flex items-center gap-1 rounded border border-dashed border-[#0F2942]/40 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F2942] hover:bg-slate-50"
                            >
                              <Plus className="h-3 w-3 text-[#0F2942]" />
                              Add Field
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
