/**
 * @module components/workspace/CatalogDirectoryPanel
 *
 * Multilingual Hospital Clinical Forms & Document Library catalog panel.
 * Renders department/type filters, pinned favorites, Suggest Form CTA,
 * live AJAX search, ResumeDraftsStrip, responsive cards, desktop table, and pagination.
 */
import {useEffect, useRef, useState} from 'react';
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FilePenLine,
  Lightbulb,
  Link2,
  Loader2,
  Printer,
  Search,
  Share2,
  Star,
  X,
} from 'lucide-react';
import {authFetch} from '../../lib/firebase.ts';
import {buildFormPath} from '../../lib/form-urls.ts';
import {HighlightText} from '../../lib/search-utils.tsx';
import {getDepartmentIcon} from '../../shared/department-icons.ts';
import {
  isRtlLanguage,
  translateCategory,
  translateClinicalText,
  translateDepartmentName,
  translateDocType,
  translateFormTitle,
  translateUiText,
  type FormLanguageCode,
} from '../../shared/form-languages.ts';
import {
  DOCUMENT_TYPE_LABELS,
  type Department,
  type DocumentInstance,
  type DocumentTemplate,
  type DocumentTypeCode,
} from '../../shared/types.ts';
import {AllTypesIcon, DocumentTypeIcon} from '../DocumentTypeIcon.tsx';
import {ResumeDraftsStrip} from './ResumeDraftsStrip.tsx';
import type {SidebarFilterPanel} from './SidebarCatalogFilters.tsx';

export interface CatalogDirectoryPanelProps {
  primaryLang: FormLanguageCode;
  selectedDept: string;
  selectedType: string;
  favoritesOnly: boolean;
  favoriteCodes: string[];
  searchQuery: string;
  debouncedQuery: string;
  sidebarFilterPanel: SidebarFilterPanel;
  visibleCatalogDeptsCount: number;
  deptByCode: Map<string, Department>;
  templates: DocumentTemplate[];
  documents: DocumentInstance[];
  templateTotal: number;
  templatePage: number;
  totalPages: number;
  rangeStart: number;
  rangeEnd: number;
  loadingCatalog: boolean;
  loadingTemplates: boolean;
  downloadingKey: string | null;
  copiedLinkKey: string | null;
  draftsStripTick: number;
  onBumpDraftsStripTick: () => void;
  onOpenSidebarCatalogPicker: (panel: 'types' | 'departments') => void;
  onToggleFavoritesOnly: () => void;
  onClearDept: () => void;
  onClearType: () => void;
  onClearFavorites: () => void;
  onSearchChange: (q: string) => void;
  onClearSearch: () => void;
  onResetFilters: () => void;
  onOpenSuggestNewForm: () => void;
  onOpenTemplate: (tpl: DocumentTemplate, mode: 'fill' | 'blank') => void;
  onOpenTemplateByCode: (code: string) => void;
  onOpenDocument: (docId: number) => void;
  onPreviewTemplate: (tpl: DocumentTemplate) => void;
  onDownloadTemplatePdf: (tpl: DocumentTemplate) => void;
  onToggleFavorite: (code: string) => void;
  onCopyFormLink: (code: string) => void;
  onCloneToStudio: (code: string) => void;
  onPageChange: (nextPage: number) => void;
}

export function CatalogDirectoryPanel({
  primaryLang,
  selectedDept,
  selectedType,
  favoritesOnly,
  favoriteCodes,
  searchQuery,
  debouncedQuery,
  sidebarFilterPanel,
  visibleCatalogDeptsCount,
  deptByCode,
  templates,
  documents,
  templateTotal,
  templatePage,
  totalPages,
  rangeStart,
  rangeEnd,
  loadingCatalog,
  loadingTemplates,
  downloadingKey,
  copiedLinkKey,
  draftsStripTick,
  onBumpDraftsStripTick,
  onOpenSidebarCatalogPicker,
  onToggleFavoritesOnly,
  onClearDept,
  onClearType,
  onClearFavorites,
  onSearchChange,
  onClearSearch,
  onResetFilters,
  onOpenSuggestNewForm,
  onOpenTemplate,
  onOpenTemplateByCode,
  onOpenDocument,
  onPreviewTemplate,
  onDownloadTemplatePdf,
  onToggleFavorite,
  onCopyFormLink,
  onCloneToStudio,
  onPageChange,
}: CatalogDirectoryPanelProps) {
  const rtl = isRtlLanguage(primaryLang);
  const ui = (s: string) => translateUiText(s, primaryLang);
  const hasActiveFilter = Boolean(
    selectedDept !== 'ALL' || selectedType !== 'ALL' || favoritesOnly || searchQuery,
  );
  const activeDeptObj = selectedDept !== 'ALL' ? deptByCode.get(selectedDept) : undefined;
  const ActiveDeptIcon = selectedDept !== 'ALL' ? getDepartmentIcon(selectedDept) : Building2;

  // Live AJAX instant-results dropdown state for the Forms Library search bar
  const [ajaxHits, setAjaxHits] = useState<DocumentTemplate[]>([]);
  const [ajaxTotal, setAjaxTotal] = useState(0);
  const [ajaxLoading, setAjaxLoading] = useState(false);
  const [ajaxOpen, setAjaxOpen] = useState(false);
  const [ajaxActiveIdx, setAjaxActiveIdx] = useState(-1);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (ev: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(ev.target as Node)) {
        setAjaxOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 1) {
      setAjaxHits([]);
      setAjaxTotal(0);
      setAjaxLoading(false);
      setAjaxActiveIdx(-1);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setAjaxLoading(true);
      try {
        const params = new URLSearchParams({
          scope: 'TEMPLATES',
          q: trimmed,
          limit: '10',
        });
        if (selectedDept !== 'ALL') params.set('department', selectedDept);
        const res = await authFetch(`/api/v1/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          templates?: DocumentTemplate[];
          counts?: {templates?: number};
        };
        if (controller.signal.aborted) return;
        const list = Array.isArray(data.templates) ? data.templates : [];
        setAjaxHits(list);
        setAjaxTotal(data.counts?.templates ?? list.length);
        setAjaxActiveIdx(list.length > 0 ? 0 : -1);
      } catch (err) {
        if ((err as {name?: string})?.name !== 'AbortError') {
          setAjaxHits([]);
        }
      } finally {
        if (!controller.signal.aborted) setAjaxLoading(false);
      }
    }, 160);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, selectedDept]);

  return (
    <div
      dir={rtl ? 'rtl' : 'ltr'}
      className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6"
    >
      <div className="w-full min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-navy tracking-tight">
              {selectedDept === 'ALL'
                ? ui('Clinical Forms & Document Library')
                : translateDepartmentName(activeDeptObj?.name ?? selectedDept, primaryLang)}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {selectedDept === 'ALL'
                ? `${templateTotal.toLocaleString()} ${ui('templates')}`
                : `${translateClinicalText(activeDeptObj?.description ?? '', primaryLang)}${activeDeptObj?.floorWing ? ` · ${activeDeptObj.floorWing}` : ''}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenSidebarCatalogPicker('types')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                selectedType !== 'ALL' || sidebarFilterPanel === 'types'
                  ? 'border-navy bg-navy text-white'
                  : 'border-slate-300 bg-white text-navy hover:border-navy'
              }`}
            >
              {selectedType !== 'ALL' ? (
                <DocumentTypeIcon
                  type={selectedType}
                  className="w-3.5 h-3.5 shrink-0 text-white"
                />
              ) : (
                <AllTypesIcon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    sidebarFilterPanel === 'types' ? 'text-white' : 'text-slate-600'
                  }`}
                />
              )}
              <span className="max-w-[160px] truncate">
                {selectedType === 'ALL'
                  ? ui('Document Type')
                  : translateDocType(selectedType, primaryLang, DOCUMENT_TYPE_LABELS[selectedType as DocumentTypeCode] ?? selectedType)}
              </span>
              <ChevronRight className={`w-3.5 h-3.5 shrink-0 rtl:rotate-180 ${selectedType !== 'ALL' || sidebarFilterPanel === 'types' ? 'text-white/80' : 'text-slate-400'}`} />
            </button>

            <button
              type="button"
              onClick={() => onOpenSidebarCatalogPicker('departments')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                selectedDept !== 'ALL' || sidebarFilterPanel === 'departments'
                  ? 'border-navy bg-navy text-white'
                  : 'border-slate-300 bg-white text-navy hover:border-navy'
              }`}
            >
              <ActiveDeptIcon
                className={`w-3.5 h-3.5 shrink-0 ${
                  selectedDept !== 'ALL' || sidebarFilterPanel === 'departments'
                    ? 'text-white'
                    : 'text-slate-600'
                }`}
              />
              <span className="max-w-[170px] truncate">
                {selectedDept === 'ALL'
                  ? `${ui('Department')} (${visibleCatalogDeptsCount})`
                  : translateDepartmentName(activeDeptObj?.name ?? selectedDept, primaryLang)}
              </span>
              <ChevronRight className={`w-3.5 h-3.5 shrink-0 rtl:rotate-180 ${selectedDept !== 'ALL' || sidebarFilterPanel === 'departments' ? 'text-white/80' : 'text-slate-400'}`} />
            </button>

            <button
              type="button"
              onClick={onToggleFavoritesOnly}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                favoritesOnly
                  ? 'border-navy bg-navy text-white'
                  : 'border-slate-300 bg-white text-navy hover:border-navy'
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 shrink-0 ${
                  favoritesOnly ? 'text-white fill-white' : 'text-slate-600'
                }`}
              />
              <span>{ui('Pinned')}</span>
              {favoriteCodes.length > 0 && (
                <span className={`font-mono text-xs tabular-nums ${favoritesOnly ? 'text-white/80' : 'text-slate-500'}`}>
                  {favoriteCodes.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenSuggestNewForm}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              title="Suggest a missing hospital form or new fields for an existing form"
            >
              <Lightbulb className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <span>Suggest Form / Field</span>
            </button>

            <div ref={searchBoxRef} className="relative w-full sm:w-72 xl:w-80">
              <Search className="w-4 h-4 text-slate-500 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => {
                  if (searchQuery.trim()) setAjaxOpen(true);
                }}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  setAjaxOpen(Boolean(e.target.value.trim()));
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setAjaxOpen(false);
                    if (!ajaxOpen) onClearSearch();
                  } else if (e.key === 'ArrowDown' && ajaxHits.length > 0) {
                    e.preventDefault();
                    setAjaxOpen(true);
                    setAjaxActiveIdx((idx) => (idx + 1) % ajaxHits.length);
                  } else if (e.key === 'ArrowUp' && ajaxHits.length > 0) {
                    e.preventDefault();
                    setAjaxOpen(true);
                    setAjaxActiveIdx((idx) => (idx <= 0 ? ajaxHits.length - 1 : idx - 1));
                  } else if (e.key === 'Enter' && ajaxOpen && ajaxActiveIdx >= 0 && ajaxHits[ajaxActiveIdx]) {
                    e.preventDefault();
                    const picked = ajaxHits[ajaxActiveIdx];
                    setAjaxOpen(false);
                    onOpenTemplate(picked, 'fill');
                  }
                }}
                placeholder={ui('AJAX live search forms, codes, categories…')}
                aria-label="Live AJAX search clinical forms"
                aria-autocomplete="list"
                aria-expanded={ajaxOpen && Boolean(searchQuery.trim())}
                autoComplete="off"
                className="w-full rounded-md border border-slate-300 bg-white ps-9 pe-14 py-2 text-xs text-slate-900 focus:border-navy focus:outline-none"
              />
              <div className="absolute end-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {(loadingTemplates || ajaxLoading) && (
                  <Loader2 className="w-3.5 h-3.5 text-navy animate-spin" />
                )}
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setAjaxOpen(false);
                      onClearSearch();
                    }}
                    aria-label="Clear template search"
                    className="p-0.5 rounded-sm text-slate-500 hover:bg-slate-100 hover:text-navy cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Instant Live AJAX Search Results Dropdown */}
              {ajaxOpen && searchQuery.trim().length > 0 && (
                <div
                  role="listbox"
                  className="absolute end-0 top-full mt-1.5 z-40 w-full sm:w-[440px] max-w-[92vw] bg-white border border-slate-300 rounded-md overflow-hidden"
                >
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                    <span>
                      {ajaxLoading
                        ? 'Searching forms…'
                        : `${ajaxTotal.toLocaleString()} matching form${ajaxTotal === 1 ? '' : 's'}`}
                    </span>
                    <span className="font-mono text-slate-400">↑↓ Enter · Esc</span>
                  </div>
                  {ajaxHits.length === 0 && !ajaxLoading ? (
                    <div className="px-4 py-5 text-center text-xs text-slate-500">
                      No templates found for “{searchQuery}”.
                    </div>
                  ) : (
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {ajaxHits.map((hit, idx) => {
                        const deptName = deptByCode.get(hit.departmentCode)?.name ?? hit.departmentCode;
                        const active = idx === ajaxActiveIdx;
                        return (
                          <div
                            key={hit.code}
                            onMouseEnter={() => setAjaxActiveIdx(idx)}
                            className={`px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                              active ? 'bg-slate-100' : 'bg-white'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setAjaxOpen(false);
                                onOpenTemplate(hit, 'fill');
                              }}
                              className="min-w-0 flex-1 text-start cursor-pointer"
                            >
                              <div className="text-xs font-semibold text-navy truncate">
                                <HighlightText
                                  text={translateFormTitle(hit.title, primaryLang)}
                                  query={searchQuery}
                                />
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500">
                                <span className="font-mono font-semibold text-slate-700">
                                  <HighlightText text={hit.code} query={searchQuery} />
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{translateDepartmentName(deptName, primaryLang)}</span>
                                {hit.category && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="truncate">{translateCategory(hit.category, primaryLang)}</span>
                                  </>
                                )}
                              </div>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setAjaxOpen(false);
                                  onOpenTemplate(hit, 'fill');
                                }}
                                title="Fill form"
                                className="h-7 px-2 rounded border border-navy bg-navy text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <FilePenLine className="w-3 h-3" />
                                <span>Fill</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAjaxOpen(false);
                                  onPreviewTemplate(hit);
                                }}
                                title="Preview template"
                                className="h-7 w-7 rounded border border-slate-300 bg-white text-slate-700 hover:border-navy inline-flex items-center justify-center cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAjaxOpen(false);
                                  onOpenTemplate(hit, 'blank');
                                }}
                                title="Blank print"
                                className="h-7 w-7 rounded border border-slate-300 bg-white text-slate-700 hover:border-navy inline-flex items-center justify-center cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            </div>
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

        {/* Active 1-Click Filter Chips */}
        {hasActiveFilter && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">{ui('Active filters')}:</span>
            {favoritesOnly && (
              <button
                type="button"
                onClick={onClearFavorites}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-navy/20 bg-white text-navy font-semibold hover:border-navy cursor-pointer"
              >
                <Star className="w-3 h-3 text-slate-700" />
                <span>{ui('Pinned')}</span>
                <X className="w-3 h-3 text-slate-400" />
              </button>
            )}
            {selectedType !== 'ALL' && (
              <button
                type="button"
                onClick={onClearType}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-navy/20 bg-white text-navy font-semibold hover:border-navy cursor-pointer"
              >
                <DocumentTypeIcon
                  type={selectedType}
                  className="w-3 h-3 text-slate-600"
                />
                <span>{translateDocType(selectedType, primaryLang, DOCUMENT_TYPE_LABELS[selectedType as DocumentTypeCode] ?? selectedType)}</span>
                <X className="w-3 h-3 text-slate-400" />
              </button>
            )}
            {selectedDept !== 'ALL' && (
              <button
                type="button"
                onClick={onClearDept}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-navy/20 bg-white text-navy font-semibold hover:border-navy cursor-pointer"
              >
                <ActiveDeptIcon className="w-3 h-3 text-slate-600" />
                <span>{translateDepartmentName(activeDeptObj?.name ?? selectedDept, primaryLang)}</span>
                <X className="w-3 h-3 text-slate-400" />
              </button>
            )}
            {searchQuery && (
              <button
                type="button"
                onClick={onClearSearch}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-navy/20 bg-white text-navy font-semibold hover:border-navy cursor-pointer"
              >
                <Search className="w-3 h-3 text-slate-500" />
                <span>“{searchQuery}”</span>
                <X className="w-3 h-3 text-slate-400" />
              </button>
            )}
            <button
              type="button"
              onClick={onResetFilters}
              className="text-xs font-semibold text-teal-clinical hover:underline ms-1 cursor-pointer"
            >
              {ui('Reset filters')}
            </button>
          </div>
        )}

        <div className="mt-4 empty:hidden">
          <ResumeDraftsStrip
            key={`tpl-drafts-${draftsStripTick}`}
            documents={documents}
            templates={templates}
            onResumeTemplateCode={onOpenTemplateByCode}
            onResumeDocumentId={onOpenDocument}
            onDraftDiscarded={onBumpDraftsStripTick}
            maxItems={3}
          />
        </div>

        <div className="mt-4 border border-slate-200 bg-white rounded-md overflow-hidden">
          {loadingCatalog || loadingTemplates ? (
            <div className="divide-y divide-slate-100">
              {Array.from({length: 6}).map((_, i) => (
                <div key={i} className="h-16 px-5 flex items-center justify-between">
                  <div className="h-3.5 w-64 bg-slate-200/70 rounded" />
                  <div className="h-3 w-24 bg-slate-100 rounded" />
                </div>
              ))}
            </div>
          ) : templates.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm font-medium text-slate-700">
                {ui('No forms match your filters.')}
              </p>
              <button
                type="button"
                onClick={onResetFilters}
                className="mt-3 px-3.5 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                {ui('Reset filters')}
              </button>
            </div>
          ) : (
            <>
              {/* Mobile & Tablet Auto-Fit Card List */}
              <div className="lg:hidden divide-y divide-slate-200">
                {templates.map((tpl) => {
                  const deptName = deptByCode.get(tpl.departmentCode)?.name ?? tpl.departmentCode;
                  const translatedTitle = translateFormTitle(tpl.title, primaryLang);
                  const fieldCount = tpl.schemaJson.sections.reduce(
                    (acc, s) => acc + s.fields.length,
                    0,
                  );
                  return (
                    <div key={tpl.code} className="p-3.5 sm:p-4 space-y-2.5 bg-white">
                      <button
                        type="button"
                        onClick={() => onPreviewTemplate(tpl)}
                        className="w-full text-start flex items-start gap-2.5 cursor-pointer"
                      >
                        <DocumentTypeIcon
                          type={tpl.documentType}
                          className="w-4 h-4 shrink-0 mt-1 text-slate-600"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900 leading-snug break-words">
                            <HighlightText text={translatedTitle} query={debouncedQuery} />
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                            <span dir="ltr" className="font-mono font-semibold text-navy">
                              <HighlightText text={tpl.code} query={debouncedQuery} />
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{translateDepartmentName(deptName, primaryLang)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{translateDocType(tpl.documentType, primaryLang, DOCUMENT_TYPE_LABELS[tpl.documentType])}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{fieldCount} {ui('Fields').toLowerCase()}</span>
                          </div>
                        </div>
                      </button>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenTemplate(tpl, 'fill')}
                          className="min-h-[36px] px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                        >
                          {ui('Fill Form')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onPreviewTemplate(tpl)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-navy" />
                          {ui('Preview')}
                        </button>
                        <button
                          type="button"
                          disabled={downloadingKey === `tpl-${tpl.code}`}
                          onClick={() => onDownloadTemplatePdf(tpl)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-navy" />
                          {downloadingKey === `tpl-${tpl.code}` ? 'PDF…' : 'PDF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTemplate(tpl, 'blank')}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-navy" />
                          {ui('Print')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(tpl.code)}
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
                          aria-label={`Toggle favorite for ${translatedTitle}`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 text-navy ${
                              favoriteCodes.includes(tpl.code.toUpperCase()) ? 'fill-navy' : ''
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onCopyFormLink(tpl.code)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                          title={`Share direct URL (${buildFormPath(tpl.code)})`}
                          aria-label={ui('Share')}
                        >
                          {copiedLinkKey === `form:${tpl.code.toUpperCase()}` ? (
                            <Check className="w-3.5 h-3.5 text-navy" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5 text-navy" />
                          )}
                          <span>{copiedLinkKey === `form:${tpl.code.toUpperCase()}` ? ui('Copied') : ui('Share')}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-start border-collapse">
                  <thead>
                    <tr className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4 text-start">{ui('Document Title')}</th>
                      <th className="py-3 px-3 text-start whitespace-nowrap">{ui('Code')}</th>
                      <th className="py-3 px-3 text-start">{ui('Department')}</th>
                      <th className="hidden xl:table-cell py-3 px-3 text-start whitespace-nowrap">{ui('Type')}</th>
                      <th className="hidden 2xl:table-cell py-3 px-3 text-end whitespace-nowrap">{ui('Fields')}</th>
                      <th className="hidden 2xl:table-cell py-3 px-3 text-end whitespace-nowrap">DL</th>
                      <th className="py-3 px-4 text-end whitespace-nowrap">{ui('Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {templates.map((tpl) => {
                      const deptName = deptByCode.get(tpl.departmentCode)?.name ?? tpl.departmentCode;
                      const translatedTitle = translateFormTitle(tpl.title, primaryLang);
                      const fieldCount = tpl.schemaJson.sections.reduce(
                        (acc, s) => acc + s.fields.length,
                        0,
                      );
                      return (
                        <tr key={tpl.code} className="hover:bg-slate-100/70 transition-colors">
                          <td className="py-3 px-4 max-w-[340px]">
                            <button
                              type="button"
                              onClick={() => onPreviewTemplate(tpl)}
                              className="text-start group cursor-pointer flex items-start gap-2.5 w-full"
                              title={ui('Preview Form')}
                            >
                              <DocumentTypeIcon
                                type={tpl.documentType}
                                className="w-4 h-4 shrink-0 mt-0.5 text-slate-600"
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900 group-hover:text-navy group-hover:underline leading-snug">
                                  <HighlightText text={translatedTitle} query={debouncedQuery} />
                                </div>
                                <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                                  {translateCategory(tpl.category, primaryLang)} · A4 / A5 {ui(tpl.orientation === 'LANDSCAPE' ? 'Landscape' : 'Portrait')}
                                  {tpl.requiresCosign ? ` · ${ui('Co-Signature')}` : ''}
                                  <span className="2xl:hidden font-mono tabular-nums"> · {fieldCount}f · v{tpl.currentVersion}</span>
                                </div>
                              </div>
                            </button>
                          </td>
                          <td dir="ltr" className="py-3 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                            <HighlightText text={tpl.code} query={debouncedQuery} />
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600">
                            {translateDepartmentName(deptName, primaryLang)}
                          </td>
                          <td className="hidden xl:table-cell py-3 px-3 text-xs text-navy font-medium whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <DocumentTypeIcon type={tpl.documentType} className="w-3.5 h-3.5 shrink-0 text-slate-600" />
                              {translateDocType(tpl.documentType, primaryLang, DOCUMENT_TYPE_LABELS[tpl.documentType])}
                            </span>
                          </td>
                          <td className="hidden 2xl:table-cell py-3 px-3 text-xs font-mono tabular-nums text-slate-700 text-end whitespace-nowrap">
                            {fieldCount}
                          </td>
                          <td className="hidden 2xl:table-cell py-3 px-3 text-xs font-mono tabular-nums text-slate-600 text-end whitespace-nowrap">
                            {(tpl.downloadCount ?? 0).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-end whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => onToggleFavorite(tpl.code)}
                                className="inline-flex items-center justify-center p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
                                title={
                                  favoriteCodes.includes(tpl.code.toUpperCase())
                                    ? 'Remove from pinned favorites'
                                    : 'Pin template to favorites'
                                }
                                aria-label={`Toggle favorite for ${translatedTitle}`}
                              >
                                <Star
                                  className={`w-3.5 h-3.5 text-navy ${
                                    favoriteCodes.includes(tpl.code.toUpperCase())
                                      ? 'fill-navy'
                                      : ''
                                  }`}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => onCopyFormLink(tpl.code)}
                                className="inline-flex items-center justify-center p-1.5 rounded-md border border-slate-200 bg-white text-navy hover:bg-slate-100 cursor-pointer"
                                title={`Copy direct URL (${buildFormPath(tpl.code)})`}
                                aria-label={ui('Link')}
                              >
                                {copiedLinkKey === `form:${tpl.code.toUpperCase()}` ? (
                                  <Check className="w-3.5 h-3.5 text-slate-700" />
                                ) : (
                                  <Link2 className="w-3.5 h-3.5 text-navy" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => onCloneToStudio(tpl.code)}
                                className="inline-flex items-center justify-center p-1.5 rounded-md border border-slate-200 bg-white text-navy hover:bg-slate-100 cursor-pointer"
                                title="Clone and customize in Template Studio"
                                aria-label={ui('Clone')}
                              >
                                <Copy className="w-3.5 h-3.5 text-navy" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onPreviewTemplate(tpl)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                                title={ui('Preview')}
                              >
                                <Eye className="w-3.5 h-3.5 text-navy" />
                                <span className="hidden 2xl:inline">{ui('Preview')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenTemplate(tpl, 'fill')}
                                className="px-2.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                              >
                                {ui('Fill Form')}
                              </button>
                              <button
                                type="button"
                                disabled={downloadingKey === `tpl-${tpl.code}`}
                                onClick={() => onDownloadTemplatePdf(tpl)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                                title={`Download ${translatedTitle} as formatted PDF`}
                              >
                                <Download className="w-3.5 h-3.5 text-navy" />
                                {downloadingKey === `tpl-${tpl.code}` ? '…' : 'PDF'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenTemplate(tpl, 'blank')}
                                className="hidden xl:inline-flex px-2 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                              >
                                {ui('Blank')}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <span className="tabular-nums">
                  <span className="font-mono font-semibold text-slate-900">{rangeStart}</span>–
                  <span className="font-mono font-semibold text-slate-900">{rangeEnd}</span> /{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {templateTotal.toLocaleString()}
                  </span>{' '}
                  {ui('templates')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={templatePage <= 1}
                    onClick={() => onPageChange(Math.max(1, templatePage - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className={`w-3.5 h-3.5 text-white ${rtl ? 'rotate-180' : ''}`} />
                    {ui('Previous')}
                  </button>
                  <span className="font-mono tabular-nums px-1">
                    {templatePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={templatePage >= totalPages}
                    onClick={() => onPageChange(Math.min(totalPages, templatePage + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-40 cursor-pointer"
                  >
                    {ui('Next')}
                    <ChevronRight className={`w-3.5 h-3.5 text-white ${rtl ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
