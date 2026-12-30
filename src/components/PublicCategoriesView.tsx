import {useEffect, useMemo, useState} from 'react';
import {
  ArrowRight,
  Building2,
  FlaskConical,
  FolderKanban,
  Loader2,
  Search,
  Stethoscope,
  X,
} from 'lucide-react';
import {getDepartmentIcon, getDepartmentIconColor} from '../shared/department-icons.ts';
import {DOCUMENT_TYPE_LABELS, type DocumentTypeCode} from '../shared/types.ts';
import {
  isRtlLanguage,
  translateCategory,
  translateDepartmentName,
  translateDocType,
  translateUiText,
} from '../shared/form-languages.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {DocumentTypeIcon, getDocumentTypeIconColor} from './DocumentTypeIcon.tsx';

type CategoryGroup = 'ALL' | 'CLINICAL' | 'ADMIN_OPS' | 'RESEARCH';

interface PublicCategoryItem {
  category: string;
  group: 'CLINICAL' | 'ADMIN_OPS' | 'RESEARCH';
  templateCount: number;
  departments: string[];
  documentTypes: string[];
  sampleCode: string;
}

interface DocTypeCount {
  documentType: string;
  count: number;
}

interface DeptSummary {
  code: string;
  name: string;
}

interface PublicCategoriesResponse {
  categories: PublicCategoryItem[];
  byDocType: DocTypeCount[];
  departments: DeptSummary[];
  totalTemplates: number;
  totalCategories: number;
  totalDepartments: number;
}

interface PublicCategoriesViewProps {
  totalTemplates: number;
  totalDepartments: number;
  onOpenDirectory: (opts: {q?: string; dept?: string; type?: string; category?: string}) => void;
  onOpenDepartments: () => void;
}

function docTypeLabel(code: string): string {
  return DOCUMENT_TYPE_LABELS[code as DocumentTypeCode] ?? code;
}

export function PublicCategoriesView({
  totalTemplates,
  totalDepartments,
  onOpenDirectory,
  onOpenDepartments,
}: PublicCategoriesViewProps) {
  const {primaryLang} = useLanguage();
  const rtl = isRtlLanguage(primaryLang);
  const ui = (s: string) => translateUiText(s, primaryLang);

  const [data, setData] = useState<PublicCategoriesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<CategoryGroup>('ALL');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void fetch('/api/v1/public/categories', {signal: controller.signal})
      .then(async (res) => {
        const json = (await res.json()) as PublicCategoriesResponse & {error?: string};
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setError(json.error || 'Unable to load form categories.');
          return;
        }
        setData(json);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError('Unable to reach the form categories directory right now.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const deptNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of data?.departments ?? []) {
      map.set(d.code, translateDepartmentName(d.name, primaryLang));
    }
    return map;
  }, [data?.departments, primaryLang]);

  const categories = data?.categories ?? [];
  const byDocType = data?.byDocType ?? [];

  const groupCounts = useMemo(() => {
    let clinical = 0;
    let adminOps = 0;
    let research = 0;
    let clinicalTpl = 0;
    let adminTpl = 0;
    let researchTpl = 0;
    for (const c of categories) {
      if (c.group === 'CLINICAL') {
        clinical += 1;
        clinicalTpl += c.templateCount;
      } else if (c.group === 'ADMIN_OPS') {
        adminOps += 1;
        adminTpl += c.templateCount;
      } else {
        research += 1;
        researchTpl += c.templateCount;
      }
    }
    return {clinical, adminOps, research, clinicalTpl, adminTpl, researchTpl};
  }, [categories]);

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories.filter((c) => {
      if (activeGroup !== 'ALL' && c.group !== activeGroup) return false;
      if (!q) return true;
      const localized = translateCategory(c.category, primaryLang).toLowerCase();
      if (c.category.toLowerCase().includes(q) || localized.includes(q)) return true;
      if (c.departments.some((d) => d.toLowerCase().includes(q) || (deptNameMap.get(d) ?? '').toLowerCase().includes(q))) {
        return true;
      }
      if (c.documentTypes.some((t) => t.toLowerCase().includes(q) || docTypeLabel(t).toLowerCase().includes(q))) {
        return true;
      }
      return false;
    });
  }, [categories, activeGroup, query, primaryLang, deptNameMap]);

  const sections = useMemo(() => {
    const clinical = filteredCategories.filter((c) => c.group === 'CLINICAL');
    const adminOps = filteredCategories.filter((c) => c.group === 'ADMIN_OPS');
    const research = filteredCategories.filter((c) => c.group === 'RESEARCH');
    return [
      {
        key: 'CLINICAL' as const,
        title: 'Hospital Clinical Categories',
        subtitle: 'Inpatient, outpatient, perioperative, diagnostic, maternal, emergency, and nursing documentation.',
        icon: Stethoscope,
        iconColor: 'text-teal-700',
        items: clinical,
        totalTemplates: clinical.reduce((s, i) => s + i.templateCount, 0),
      },
      {
        key: 'ADMIN_OPS' as const,
        title: 'Administration & Operations Categories',
        subtitle: 'HR & staffing, inventory & stocks, finance & procurement, facilities & biomed, and IT governance.',
        icon: Building2,
        iconColor: 'text-amber-700',
        items: adminOps,
        totalTemplates: adminOps.reduce((s, i) => s + i.templateCount, 0),
      },
      {
        key: 'RESEARCH' as const,
        title: 'Clinical Research & Trials (EDC & DIA eTMF)',
        subtitle: 'Electronic data capture (eCRF) forms plus all 11 DIA Trial Master File Reference Model zones (01–11).',
        icon: FlaskConical,
        iconColor: 'text-indigo-700',
        items: research,
        totalTemplates: research.reduce((s, i) => s + i.templateCount, 0),
      },
    ].filter((sec) => sec.items.length > 0);
  }, [filteredCategories]);

  const liveTemplates = data?.totalTemplates ?? totalTemplates;
  const liveCategories = data?.totalCategories ?? categories.length;
  const liveDepts = data?.totalDepartments ?? totalDepartments;

  return (
    <section
      dir={rtl ? 'rtl' : 'ltr'}
      className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-10 space-y-6"
    >
      {/* Header & Search */}
      <div className="bg-white border border-slate-200 rounded-md p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
              {ui('Form Categories Directory')}
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              Browse every active template category across hospital clinical wards, administrative operations, Clinical Trial EDC (eCRFs), and all 11 DIA eTMF Reference Model zones.
            </p>
            <p className="mt-2 text-xs font-mono text-slate-500 tabular-nums">
              {liveTemplates.toLocaleString()} {ui('templates')} · {liveCategories || 75} categories · {byDocType.length || 11} types · {liveDepts} {ui('departments')}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenDepartments}
              className="text-xs font-semibold text-navy hover:underline inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <span>Browse {liveDepts} departments</span>
              <ArrowRight className={`w-3.5 h-3.5 ${rtl ? 'rotate-180' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => onOpenDirectory({})}
              className="h-9 px-3.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
            >
              All forms
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-700 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search category, department code, or DIA zone…"
              className="w-full h-10 ps-9 pe-9 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Category groups">
            {(
              [
                {id: 'ALL' as const, label: `All (${categories.length})`},
                {id: 'CLINICAL' as const, label: `Clinical (${groupCounts.clinical})`},
                {id: 'ADMIN_OPS' as const, label: `Admin & Ops (${groupCounts.adminOps})`},
                {id: 'RESEARCH' as const, label: `Research & eTMF (${groupCounts.research})`},
              ]
            ).map((tab) => {
              const active = activeGroup === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveGroup(tab.id)}
                  className={`h-8 px-3 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-navy border-navy text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-navy hover:text-navy'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Document Types Quick Browse */}
      {byDocType.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold text-navy">Browse by Document Type ({byDocType.length})</h2>
            <button
              type="button"
              onClick={() => onOpenDirectory({})}
              className="text-xs font-semibold text-teal-clinical hover:underline cursor-pointer"
            >
              View full catalog
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {byDocType.map((item) => (
              <button
                key={item.documentType}
                type="button"
                onClick={() => onOpenDirectory({type: item.documentType})}
                className="bg-white border border-slate-200 rounded-md px-3 py-2.5 flex items-center justify-between gap-2 text-start hover:border-navy transition-colors cursor-pointer group"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <DocumentTypeIcon
                    type={item.documentType}
                    className={`w-4 h-4 shrink-0 ${getDocumentTypeIconColor(item.documentType)}`}
                  />
                  <span className="text-xs font-semibold text-navy truncate group-hover:underline">
                    {translateDocType(item.documentType, primaryLang, docTypeLabel(item.documentType))}
                  </span>
                </span>
                <span dir="ltr" className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {error && (
        <div className="p-4 rounded-md border border-red-200 bg-red-50 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-md py-16 text-center text-sm text-slate-500 inline-flex w-full items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-navy" />
          <span>Loading live form categories…</span>
        </div>
      ) : sections.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-md py-12 px-6 text-center space-y-2">
          <FolderKanban className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-navy">No categories match "{query}"</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveGroup('ALL');
            }}
            className="text-xs font-semibold text-teal-clinical hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {sections.map((section) => {
            const SectionIcon = section.icon;
            return (
              <section key={section.key} className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 border-b border-slate-200 pb-2">
                  <div className="flex items-start gap-2">
                    <SectionIcon className={`w-4 h-4 shrink-0 mt-0.5 ${section.iconColor}`} />
                    <div>
                      <h2 className="text-base font-bold text-navy">{section.title}</h2>
                      <p className="text-xs text-slate-500">{section.subtitle}</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                    {section.items.length} categories · {section.totalTemplates.toLocaleString()} templates
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {section.items.map((cat) => {
                    const primaryDept = cat.departments[0] ?? '';
                    const DeptIcon = getDepartmentIcon(primaryDept);
                    const localizedCat = translateCategory(cat.category, primaryLang);
                    const isResearch = cat.group === 'RESEARCH';
                    return (
                      <button
                        key={cat.category}
                        type="button"
                        onClick={() => onOpenDirectory({category: cat.category})}
                        className="bg-white border border-slate-200 rounded-md p-4 text-start hover:border-navy transition-colors cursor-pointer group flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className="inline-flex items-start gap-2 min-w-0">
                              <DeptIcon
                                className={`w-4 h-4 shrink-0 mt-0.5 ${getDepartmentIconColor(primaryDept)}`}
                              />
                              <span className="text-sm font-semibold text-navy group-hover:underline leading-snug">
                                {localizedCat}
                              </span>
                            </span>
                            <span
                              dir="ltr"
                              className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                                isResearch ? 'text-indigo-700' : 'text-teal-clinical'
                              }`}
                            >
                              {cat.templateCount}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-slate-500">
                            <span>{cat.departments.slice(0, 4).join(', ')}{cat.departments.length > 4 ? ` +${cat.departments.length - 4}` : ''}</span>
                            <span className="text-slate-300">·</span>
                            <span className="truncate">{cat.sampleCode}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
                          <span className="truncate">
                            {cat.documentTypes.slice(0, 3).map((dt) => docTypeLabel(dt)).join(', ')}
                            {cat.documentTypes.length > 3 ? ` +${cat.documentTypes.length - 3}` : ''}
                          </span>
                          <ArrowRight className={`w-3.5 h-3.5 shrink-0 text-slate-400 group-hover:text-navy ${rtl ? 'rotate-180' : ''}`} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
