import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  BarChart3,
  BedDouble,
  BookOpen,
  Briefcase,
  Building2,
  CheckSquare,
  ClipboardList,
  Code2,
  CornerDownLeft,
  FileArchive,
  FileStack,
  FileText,
  FlaskConical,
  FolderOpen,
  History,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Loader2,
  Scale,
  Search,
  ShieldCheck,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {authFetch} from '../lib/firebase.ts';
import {AjaxSearchCache, HighlightText, pushRecentSearch} from '../lib/search-utils.tsx';
import {
  translateDepartmentName,
  translateFormTitle,
} from '../shared/form-languages.ts';
import type {Department, DocumentInstance, DocumentTemplate} from '../shared/types.ts';
import {STATUS_LABELS} from '../shared/types.ts';
import {DepartmentIcon} from './DepartmentIcon.tsx';
import {DocumentTypeIcon} from './DocumentTypeIcon.tsx';

interface SearchPatientHit {
  id: number;
  mrn: string;
  fullName: string;
  allergies: string;
  wardUnit: string;
  bedLabel: string;
  bloodGroup: string;
}

interface SearchVaultHit {
  id: number;
  uid: string;
  title: string;
  departmentCode: string;
  patientMrn: string;
  vendorName: string;
  ocrStatus: string;
}

interface GlobalSearchResponse {
  query: string;
  tookMs?: number;
  counts: {
    templates: number;
    records: number;
    patients: number;
    vault: number;
    departments: number;
    total: number;
  };
  departments: Department[];
  templates: DocumentTemplate[];
  patients: SearchPatientHit[];
  records: DocumentInstance[];
  vaultFiles: SearchVaultHit[];
}

interface HitAction {
  key: string;
  run: () => void;
}

interface GlobalAjaxSearchProps {
  onNavigate: (route: string) => void;
  onOpenTemplates: (deptCode: string, initialQuery?: string) => void;
  onOpenTemplate: (tpl: DocumentTemplate) => void;
  onOpenDocument: (docId: number) => void;
  onOpenPatient: (mrn: string) => void;
  onOpenVault: () => void;
  onOpenPalette: () => void;
}

const globalHeaderCache = new AjaxSearchCache<GlobalSearchResponse>(48, 30_000);

const QUICK_ROUTES = [
  {id: 'dashboard', label: 'Overview Dashboard', sub: 'Search, KPIs & charts', icon: LayoutDashboard},
  {id: 'ward-census', label: 'Ward Bed Census & SBAR', sub: 'Live beds, admissions & shift handoffs', icon: BedDouble},
  {id: 'clinical-orders', label: 'Lab & Pharmacy Orders', sub: 'Order-to-result tracking & allergy checks', icon: FlaskConical},
  {id: 'ops-hub', label: 'Operations Hub', sub: 'Admin, HR, Finance, IT & Facilities', icon: Briefcase},
  {id: 'hospital-book', label: 'Hospital Book Designer', sub: 'A5 & 2×A5 booklet', icon: BookOpen},
  {id: 'templates', label: 'Templates Catalog', sub: 'All clinical & admin forms', icon: ClipboardList},
  {id: 'intake-queue', label: 'Patient QR Intake Queue', sub: 'Waiting-room QR links & triage check-ins', icon: CheckSquare},
  {id: 'studio', label: 'Template Studio', sub: 'Create & edit templates', icon: LayoutTemplate},
  {id: 'packets', label: 'Visit Packets', sub: 'Bundled PDFs', icon: FileStack},
  {id: 'records', label: 'Clinical Records', sub: 'Drafts & finalized charts', icon: FolderOpen},
  {id: 'dms-vault', label: 'DMS File Vault', sub: 'Scans, OCR & policies', icon: FileArchive},
  {id: 'enterprise-dms', label: 'HIM Governance & Scan Queue', sub: 'Deficiencies, legal holds & indexing', icon: Scale},
  {id: 'enterprise-suite', label: 'Enterprise Suite', sub: 'MFA, workflows, EMPI & portals', icon: Layers},
  {id: 'vendors', label: 'Vendors & Contracts', sub: 'Suppliers, SLAs & renewals', icon: Building2},
  {id: 'queue', label: 'Review & Co-Sign Queue', sub: 'Pending approvals', icon: CheckSquare},
  {id: 'patients', label: 'Patient Profiles', sub: 'Demographics & charts', icon: Users},
  {id: 'analytics', label: 'Clinical Analytics', sub: 'Volume & turnaround', icon: BarChart3},
  {id: 'admin-panel', label: 'Admin Control Panel', sub: 'Forms, staff, campuses, blog & billing', icon: ShieldCheck},
  {id: 'branding', label: 'Letterhead & Brand', sub: 'Logo, seal & roles', icon: Building2},
  {id: 'account', label: 'My Account', sub: 'Profile & signature', icon: UserCircle},
  {id: 'verify', label: 'QR Verification', sub: 'Document integrity', icon: ShieldCheck},
  {id: 'api', label: 'API Specification', sub: 'OpenAPI 3.1', icon: Code2},
  {id: 'audit', label: 'Audit Trail', sub: 'System events', icon: History},
];

export function GlobalAjaxSearch({
  onNavigate,
  onOpenTemplates,
  onOpenTemplate,
  onOpenDocument,
  onOpenPatient,
  onOpenVault,
  onOpenPalette,
}: GlobalAjaxSearchProps) {
  const {t, primaryLang: lang, dir} = useLanguage();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<GlobalSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Outside click closes popover
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Debounced live abortable AJAX search
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults(null);
      setError(null);
      setLoading(false);
      setActiveIndex(-1);
      return;
    }

    const cacheKey = q.toLowerCase();
    const cached = globalHeaderCache.get(cacheKey);
    if (cached) {
      setResults(cached);
      setError(null);
      setLoading(false);
      setActiveIndex(0);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const timer = window.setTimeout(async () => {
      try {
        const res = await authFetch(
          `/api/v1/search?q=${encodeURIComponent(q)}&scope=ALL&limit=6`,
          {signal: controller.signal},
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as GlobalSearchResponse;
        globalHeaderCache.set(cacheKey, data);
        setResults(data);
        setActiveIndex(0);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError('Search unavailable');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 90);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const routeLabel = (id: string, fallback: string) => {
    const map: Record<string, Parameters<typeof t>[0]> = {
      dashboard: 'ws.navDashboard',
      'ward-census': 'ws.navWardCensus',
      'clinical-orders': 'ws.navClinicalOrders',
      'ops-hub': 'ws.navOpsHub',
      'hospital-book': 'ws.navHospitalBook',
      templates: 'ws.navTemplates',
      'intake-queue': 'ws.navIntakeQueue',
      studio: 'ws.navStudio',
      packets: 'ws.navPackets',
      records: 'ws.navRecords',
      'dms-vault': 'ws.navDmsVault',
      'enterprise-dms': 'ws.navHimGovernance',
      'enterprise-suite': 'ws.navEnterpriseSuite',
      vendors: 'ws.navVendors',
      queue: 'ws.navQueue',
      patients: 'ws.navPatients',
      analytics: 'ws.navAnalytics',
      'admin-panel': 'ws.navAdminPanel',
      branding: 'ws.navBranding',
      account: 'ws.navAccount',
      verify: 'ws.navVerify',
      api: 'ws.navApi',
      audit: 'ws.navAudit',
    };
    return map[id] ? t(map[id]) : fallback;
  };

  const navHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return QUICK_ROUTES.slice(0, 6);
    return QUICK_ROUTES.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        routeLabel(r.id, r.label).toLowerCase().includes(q) ||
        r.sub.toLowerCase().includes(q),
    ).slice(0, 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, lang]);

  const actions = useMemo<HitAction[]>(() => {
    const list: HitAction[] = [];
    for (const nav of navHits) {
      list.push({
        key: `nav:${nav.id}`,
        run: () => {
          setOpen(false);
          setQuery('');
          onNavigate(nav.id);
        },
      });
    }
    if (!results) return list;
    for (const pat of results.patients ?? []) {
      list.push({
        key: `pat:${pat.id}`,
        run: () => {
          pushRecentSearch(query);
          setOpen(false);
          onOpenPatient(pat.mrn);
        },
      });
    }
    for (const doc of results.records ?? []) {
      list.push({
        key: `doc:${doc.id}`,
        run: () => {
          pushRecentSearch(query);
          setOpen(false);
          onOpenDocument(doc.id);
        },
      });
    }
    for (const tpl of results.templates ?? []) {
      list.push({
        key: `tpl:${tpl.code}`,
        run: () => {
          pushRecentSearch(query);
          setOpen(false);
          onOpenTemplate(tpl);
        },
      });
    }
    for (const vf of results.vaultFiles ?? []) {
      list.push({
        key: `vault:${vf.id}`,
        run: () => {
          pushRecentSearch(query);
          setOpen(false);
          onOpenVault();
        },
      });
    }
    for (const dept of (results.departments ?? []).slice(0, 4)) {
      list.push({
        key: `dept:${dept.code}`,
        run: () => {
          pushRecentSearch(query);
          setOpen(false);
          onOpenTemplates(dept.code);
        },
      });
    }
    return list;
  }, [navHits, onNavigate, onOpenDocument, onOpenPatient, onOpenTemplate, onOpenTemplates, onOpenVault, query, results]);

  const idxMap = useMemo(() => {
    const map = new Map<string, number>();
    actions.forEach((a, i) => map.set(a.key, i));
    return map;
  }, [actions]);

  useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    listRef.current
      .querySelector<HTMLElement>(`[data-gs-idx="${activeIndex}"]`)
      ?.scrollIntoView({block: 'nearest'});
  }, [activeIndex]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      if (actions.length > 0) setActiveIndex((prev) => (prev + 1) % actions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (actions.length > 0) setActiveIndex((prev) => (prev <= 0 ? actions.length - 1 : prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && actions[activeIndex]) {
        actions[activeIndex].run();
      } else if (query.trim()) {
        pushRecentSearch(query);
        setOpen(false);
        onOpenTemplates('ALL', query.trim());
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  return (
    <div ref={containerRef} className="relative">
      {/* Compact mobile trigger */}
      <button
        type="button"
        onClick={onOpenPalette}
        className="md:hidden p-1.5 rounded-md border border-slate-200 bg-slate-50 text-[#0F2942] hover:bg-slate-100 cursor-pointer"
        aria-label="Open live search"
      >
        <Search className="w-4 h-4 text-[#0F2942]" />
      </button>

      {/* Live Inline AJAX Search Bar (Desktop) */}
      <div className="hidden md:block relative w-64 lg:w-80">
        <Search className="w-3.5 h-3.5 text-[#0F2942] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={t('search.placeholder')}
          aria-label={t('search.placeholder')}
          aria-autocomplete="list"
          aria-expanded={open}
          autoComplete="off"
          spellCheck={false}
          className="w-full h-8 ps-8 pe-16 rounded-md border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:outline-none transition-colors"
        />
        <div className="absolute end-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 text-[#0F2942] animate-spin" />
          ) : query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults(null);
                inputRef.current?.focus();
              }}
              aria-label={t('sig.clear')}
              className="p-0.5 rounded-sm text-slate-500 hover:bg-slate-200/70 hover:text-[#0F2942] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenPalette}
              title={t('search.quickJump')}
              dir="ltr"
              className="rounded border border-slate-300 bg-white px-1 py-0.5 font-mono text-xs text-slate-500 hover:border-[#0F2942] hover:text-[#0F2942] cursor-pointer"
            >
              Ctrl+K
            </button>
          )}
        </div>
      </div>

      {/* Instant Floating AJAX Results Popover */}
      {open && (
        <div
          ref={listRef}
          dir={dir}
          role="listbox"
          className="hidden md:flex flex-col absolute end-0 top-full mt-1.5 w-[28rem] max-h-[70vh] rounded-md border border-slate-300 bg-white overflow-hidden z-50"
        >
          <div className="h-0.5 w-full bg-slate-100 overflow-hidden shrink-0">
            {loading && <div className="h-full w-full bg-[#0F2942]/35" />}
          </div>

          <div className="overflow-y-auto flex-1">
            {error ? (
              <div className="px-4 py-3 text-xs text-red-700 bg-red-50">{error}</div>
            ) : query.trim() && loading && !results ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#0F2942]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {t('dash.searchingRepo')}
              </div>
            ) : query.trim() && results && results.counts.total === 0 && navHits.length === 0 ? (
              <div className="py-6 px-4 text-center text-xs text-slate-500">
                {t('search.noResults')}
              </div>
            ) : (
              <div className={loading ? 'opacity-70 transition-opacity' : ''}>
                {query.trim() && results && (
                  <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-mono tabular-nums text-slate-500">
                    <span>
                      {t('pal.matches', {count: results.counts.total.toLocaleString()})}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        pushRecentSearch(query);
                        setOpen(false);
                        onOpenTemplates('ALL', query.trim());
                      }}
                      className="inline-flex items-center gap-1 font-sans font-semibold text-[#0F2942] hover:underline cursor-pointer"
                    >
                      {t('dash.viewAll')}
                      <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                    </button>
                  </div>
                )}

                {navHits.length > 0 && (
                  <div className="border-b border-slate-100">
                    <div className="px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-400">
                      {query.trim() ? t('pal.pages') : t('pal.jumpTo')}
                    </div>
                    {navHits.map((nav) => {
                      const idx = idxMap.get(`nav:${nav.id}`) ?? -1;
                      const active = idx === activeIndex;
                      const Icon = nav.icon;
                      return (
                        <button
                          key={nav.id}
                          data-gs-idx={idx}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => actions[idx]?.run()}
                          className={`w-full px-3 py-2 flex items-center gap-2.5 text-start cursor-pointer ${
                            active ? 'bg-[#0F2942] text-white' : 'hover:bg-slate-50'
                          }`}
                        >
                          <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[#0F2942]'}`} />
                          <div className="min-w-0 flex-1">
                            <div className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-[#0F2942]'}`}>
                              <HighlightText text={routeLabel(nav.id, nav.label)} query={query} inverted={active} />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {(results?.patients?.length ?? 0) > 0 && (
                  <div className="border-b border-slate-100">
                    <div className="px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-400">
                      {t('dash.scopePatients')}
                    </div>
                    {results!.patients.map((pat) => {
                      const idx = idxMap.get(`pat:${pat.id}`) ?? -1;
                      const active = idx === activeIndex;
                      return (
                        <button
                          key={pat.id}
                          data-gs-idx={idx}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => actions[idx]?.run()}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-start cursor-pointer ${
                            active ? 'bg-[#0F2942] text-white' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Users className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[#0F2942]'}`} />
                            <div className="min-w-0">
                              <div className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-[#0F2942]'}`}>
                                <HighlightText text={pat.fullName} query={query} inverted={active} />
                              </div>
                              <div className={`text-xs font-mono truncate ${active ? 'text-slate-200' : 'text-slate-500'}`} dir="ltr">
                                <HighlightText text={pat.mrn} query={query} inverted={active} />
                                {pat.wardUnit ? ` · ${pat.wardUnit}` : ''}
                              </div>
                            </div>
                          </div>
                          <span className={`text-xs font-mono shrink-0 ${active ? 'text-slate-100' : 'text-slate-500'}`} dir="ltr">
                            {pat.bloodGroup || ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {(results?.records?.length ?? 0) > 0 && (
                  <div className="border-b border-slate-100">
                    <div className="px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-400">
                      {t('dash.scopeRecords')}
                    </div>
                    {results!.records.map((doc) => {
                      const idx = idxMap.get(`doc:${doc.id}`) ?? -1;
                      const active = idx === activeIndex;
                      return (
                        <button
                          key={doc.id}
                          data-gs-idx={idx}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => actions[idx]?.run()}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-start cursor-pointer ${
                            active ? 'bg-[#0F2942] text-white' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[#0F2942]'}`} />
                            <div className="min-w-0">
                              <div className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-[#0F2942]'}`}>
                                <HighlightText text={translateFormTitle(doc.title, lang)} query={query} inverted={active} />
                              </div>
                              <div className={`text-xs truncate ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                                <HighlightText text={doc.patientName || t('dash.operational')} query={query} inverted={active} /> · <span dir="ltr">{doc.uid}</span>
                              </div>
                            </div>
                          </div>
                          <span className={`text-xs shrink-0 ${active ? 'text-slate-100' : 'text-slate-500'}`}>
                            {STATUS_LABELS[doc.status] ?? doc.status}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {(results?.templates?.length ?? 0) > 0 && (
                  <div className="border-b border-slate-100">
                    <div className="px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-400">
                      {t('dash.scopeTemplates')}
                    </div>
                    {results!.templates.map((tpl) => {
                      const idx = idxMap.get(`tpl:${tpl.code}`) ?? -1;
                      const active = idx === activeIndex;
                      return (
                        <button
                          key={tpl.code}
                          data-gs-idx={idx}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => actions[idx]?.run()}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-start cursor-pointer ${
                            active ? 'bg-[#0F2942] text-white' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <DocumentTypeIcon
                              type={tpl.documentType}
                              className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[#0F2942]'}`}
                            />
                            <div className="min-w-0">
                              <div className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-[#0F2942]'}`}>
                                <HighlightText text={translateFormTitle(tpl.title, lang)} query={query} inverted={active} />
                              </div>
                              <div className={`text-xs font-mono truncate ${active ? 'text-slate-200' : 'text-slate-500'}`} dir="ltr">
                                <HighlightText text={tpl.code} query={query} inverted={active} /> · {tpl.departmentCode}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {(results?.vaultFiles?.length ?? 0) > 0 && (
                  <div className="border-b border-slate-100">
                    <div className="px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-400">
                      {t('dash.scopeVault')}
                    </div>
                    {results!.vaultFiles.map((vf) => {
                      const idx = idxMap.get(`vault:${vf.id}`) ?? -1;
                      const active = idx === activeIndex;
                      return (
                        <button
                          key={vf.id}
                          data-gs-idx={idx}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => actions[idx]?.run()}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-start cursor-pointer ${
                            active ? 'bg-[#0F2942] text-white' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileArchive className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[#0F2942]'}`} />
                            <div className="min-w-0">
                              <div className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-[#0F2942]'}`}>
                                <HighlightText text={vf.title} query={query} inverted={active} />
                              </div>
                              <div className={`text-xs font-mono truncate ${active ? 'text-slate-200' : 'text-slate-500'}`} dir="ltr">
                                {vf.uid} · OCR {vf.ocrStatus}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {(results?.departments?.length ?? 0) > 0 && (
                  <div>
                    <div className="px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-400">
                      {t('dash.scopeDepartments')}
                    </div>
                    {results!.departments.slice(0, 4).map((dept) => {
                      const idx = idxMap.get(`dept:${dept.code}`) ?? -1;
                      const active = idx === activeIndex;
                      return (
                        <button
                          key={dept.code}
                          data-gs-idx={idx}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => actions[idx]?.run()}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-start cursor-pointer ${
                            active ? 'bg-[#0F2942] text-white' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <DepartmentIcon
                              code={dept.code}
                              className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[#0F2942]'}`}
                            />
                            <span className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-[#0F2942]'}`}>
                              <HighlightText text={translateDepartmentName(dept.name, lang)} query={query} inverted={active} />
                            </span>
                          </div>
                          <span className={`text-xs font-mono tabular-nums shrink-0 ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                            {dept.templateCount ?? 0}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs font-mono text-slate-500 shrink-0">
            <span className="inline-flex items-center gap-1" dir="ltr">
              <span>↑↓</span>
              <CornerDownLeft className="w-2.5 h-2.5" />
              <span>Esc</span>
            </span>
            <span>{t('pal.languages20')}</span>
          </div>
        </div>
      )}
    </div>
  );
}
