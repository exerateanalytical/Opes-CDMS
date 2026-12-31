import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BedDouble,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Eye,
  FileArchive,
  FilePenLine,
  FilePlus2,
  FlaskConical,
  FolderKanban,
  GitBranch,
  Laptop,
  Lightbulb,
  Loader2,
  Lock,
  MessageSquare,
  Pill,
  Printer,
  Receipt,
  RefreshCw,
  Rocket,
  Scale,
  ScanLine,
  ScanText,
  Search,
  Share2,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import {resolveRoleWorkspaceProfile, type RoleWorkspaceAction} from '../shared/role-workspaces.ts';
import {authFetch} from '../lib/firebase.ts';
import {
  AjaxSearchCache,
  HighlightText,
  clearRecentSearches,
  pushRecentSearch,
  readRecentSearches,
} from '../lib/search-utils.tsx';
import {
  translateDepartmentName,
  translateFormTitle,
} from '../shared/form-languages.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import type {Department, DocumentInstance, DocumentTemplate, HospitalBranding} from '../shared/types.ts';
import {DOCUMENT_TYPE_LABELS} from '../shared/types.ts';
import {DepartmentIcon} from './DepartmentIcon.tsx';
import {DocumentStatusBadge} from './DocumentStatusBadge.tsx';
import {DocumentTypeIcon, getDocumentTypeIconColor} from './DocumentTypeIcon.tsx';
import {getDepartmentIconColor} from '../shared/department-icons.ts';
import type {EnterpriseDmsTab} from './EnterpriseDmsView.tsx';

interface DmsGovernanceSummary {
  openDeficiencies: number;
  overdueDeficiencies: number;
  pendingCaptureItems: number;
  pendingDispositions: number;
  openRoutingTasks: number;
  escalatedTasks: number;
  activeLegalHolds: number;
}

type SearchScope = 'ALL' | 'TEMPLATES' | 'PATIENTS' | 'RECORDS' | 'VAULT' | 'ADMIN' | 'DEPARTMENTS';

interface SearchPatientHit {
  id: number;
  mrn: string;
  fullName: string;
  dateOfBirth: string;
  sex: string;
  phone: string;
  bloodGroup: string;
  allergies: string;
  wardUnit: string;
  bedLabel: string;
}

interface SearchVaultHit {
  id: number;
  uid: string;
  title: string;
  fileName: string;
  category: string;
  departmentCode: string;
  patientMrn: string;
  patientName: string;
  vendorName: string;
  ocrSummary: string;
  ocrStatus: string;
}

interface SearchResponse {
  query: string;
  scope: string;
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

interface NavigableHit {
  key: string;
  onSelect: () => void;
}

interface DashboardViewProps {
  userName: string;
  hospitalName: string;
  departments: Department[];
  templates: DocumentTemplate[];
  totalTemplates: number;
  notesCount: number;
  documents: DocumentInstance[];
  onOpenTemplates: (deptCode?: string, initialQuery?: string) => void;
  onOpenNotes: () => void;
  onOpenBranding: () => void;
  onOpenRecords: (status?: string, initialQuery?: string) => void;
  onOpenVerify: () => void;
  onOpenTemplateEditor: (tpl: DocumentTemplate, mode: 'fill' | 'blank') => void;
  onPreviewTemplate: (tpl: DocumentTemplate) => void;
  onOpenDocumentEditor: (docId: number) => void;
  onPreviewDocument?: (docId: number) => void;
  onShareDocument?: (doc: DocumentInstance) => void;
  onShareTemplate?: (tpl: DocumentTemplate) => void;
  onOpenPatient?: (mrn: string) => void;
  onOpenPatientLauncher?: () => void;
  onOpenVault?: () => void;
  onOpenEnterpriseDms?: (tab: EnterpriseDmsTab) => void;
  onOpenResearchSuite?: (tab: 'overview' | 'edc' | 'queries' | 'etmf' | 'gaps' | 'forms') => void;
  onOpenQueue?: () => void;
  queuePendingCount?: number;
  onDownloadTemplatePdf?: (tpl: DocumentTemplate) => void;
  onDownloadRecordPdf?: (doc: DocumentInstance) => void;
  onOpenFormSuggestions?: () => void;
  onOpenOcrScanner?: () => void;
  onOpenWardOps?: () => void;
  onOpenPharmacy?: () => void;
  onOpenLabLis?: () => void;
  onOpenSchedule?: () => void;
  onOpenMessaging?: () => void;
  onOpenPilotSetup?: () => void;
  onOpenRcmBilling?: (tab?: 'invoices' | 'claims' | 'shifts') => void;
  onOpenDesktopFleet?: () => void;
  onOpenTemplateType?: (docType: string) => void;
  userRole?: string;
  branding?: HospitalBranding;
  language?: 'en' | 'fr';
}

const ADMIN_DEPT_CODES = new Set(['ADMIN', 'HR', 'INV', 'FIN', 'FAC', 'IT']);
const RESEARCH_DEPT_CODES = new Set(['EDC', 'ETMF']);

const QUICK_SEARCHES = [
  'SOAP Note',
  'Informed Consent',
  'Leave Request',
  'Stock Requisition',
  'Purchase Order',
  'Work Order',
  'EHR Access',
  'Discharge Summary',
];

const SCOPE_TAB_KEYS: Array<{id: SearchScope; key: 'dash.scopeAll' | 'dash.scopeTemplates' | 'dash.scopePatients' | 'dash.scopeRecords' | 'dash.scopeVault' | 'dash.scopeAdmin' | 'dash.scopeDepartments'}> = [
  {id: 'ALL', key: 'dash.scopeAll'},
  {id: 'TEMPLATES', key: 'dash.scopeTemplates'},
  {id: 'PATIENTS', key: 'dash.scopePatients'},
  {id: 'RECORDS', key: 'dash.scopeRecords'},
  {id: 'VAULT', key: 'dash.scopeVault'},
  {id: 'ADMIN', key: 'dash.scopeAdmin'},
  {id: 'DEPARTMENTS', key: 'dash.scopeDepartments'},
];

const dashboardSearchCache = new AjaxSearchCache<SearchResponse>(48, 30_000);

export function DashboardView({
  userName,
  hospitalName,
  departments,
  templates,
  totalTemplates,
  notesCount,
  documents,
  onOpenTemplates,
  onOpenNotes,
  onOpenBranding,
  onOpenRecords,
  onOpenVerify,
  onOpenTemplateEditor,
  onPreviewTemplate,
  onOpenDocumentEditor,
  onPreviewDocument,
  onShareDocument,
  onShareTemplate,
  onOpenPatient,
  onOpenPatientLauncher,
  onOpenVault,
  onOpenEnterpriseDms,
  onOpenResearchSuite,
  onOpenQueue,
  queuePendingCount,
  onDownloadTemplatePdf,
  onDownloadRecordPdf,
  onOpenFormSuggestions,
  onOpenOcrScanner,
  onOpenWardOps,
  onOpenPharmacy,
  onOpenLabLis,
  onOpenSchedule,
  onOpenMessaging,
  onOpenPilotSetup,
  onOpenRcmBilling,
  onOpenDesktopFleet,
  onOpenTemplateType,
  userRole,
  branding: _branding,
  language: _language,
}: DashboardViewProps) {
  const {t, primaryLang: lang, dir} = useLanguage();
  void _branding;
  void _language;
  const roleProfile = useMemo(() => resolveRoleWorkspaceProfile(userRole), [userRole]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<SearchScope>('ALL');
  const [searchResults, setSearchResults] = useState<SearchResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [resultsOpen, setResultsOpen] = useState(false);
  const [activeHitIndex, setActiveHitIndex] = useState(-1);
  const [retryTick, setRetryTick] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readRecentSearches());
  const [govSummary, setGovSummary] = useState<DmsGovernanceSummary | null>(null);
  const [deptTab, setDeptTab] = useState<'clinical' | 'admin' | 'research'>('clinical');
  const [showAllDepts, setShowAllDepts] = useState(false);

  // Categorized Template Explorer triggered when clicking the Master Templates KPI card
  const [templateExplorerOpen, setTemplateExplorerOpen] = useState(false);
  const [explorerGroupBy, setExplorerGroupBy] = useState<'category' | 'department' | 'type'>('category');
  const [selectedCategoryKey, setSelectedCategoryKey] = useState<string | null>(null);
  const [categoryTemplates, setCategoryTemplates] = useState<DocumentTemplate[]>([]);
  const [loadingCategoryTemplates, setLoadingCategoryTemplates] = useState(false);

  const groupedTemplateCategories = useMemo(() => {
    if (explorerGroupBy === 'department') {
      return departments
        .map((d) => ({
          key: d.code,
          label: translateDepartmentName(d.name, lang),
          sub: d.code,
          count:
            typeof d.templateCount === 'number'
              ? d.templateCount
              : templates.filter((tpl) => tpl.departmentCode === d.code).length,
        }))
        .sort((a, b) => b.count - a.count);
    }
    if (explorerGroupBy === 'type') {
      const counts = new Map<string, number>();
      for (const tpl of templates) {
        counts.set(tpl.documentType, (counts.get(tpl.documentType) || 0) + 1);
      }
      return Object.entries(DOCUMENT_TYPE_LABELS)
        .map(([code, label]) => ({
          key: code,
          label,
          sub: code,
          count: counts.get(code) || 0,
        }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    }
    // Group by clinical category
    const catMap = new Map<string, {count: number; depts: Set<string>}>();
    for (const tpl of templates) {
      const cat = (tpl.category || 'General Clinical').trim();
      const entry = catMap.get(cat) || {count: 0, depts: new Set<string>()};
      entry.count += 1;
      entry.depts.add(tpl.departmentCode);
      catMap.set(cat, entry);
    }
    return Array.from(catMap.entries())
      .map(([cat, meta]) => ({
        key: cat,
        label: cat,
        sub: `${meta.depts.size} dept${meta.depts.size === 1 ? '' : 's'}`,
        count: meta.count,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [explorerGroupBy, departments, templates, lang]);

  const loadExplorerCategoryTemplates = useCallback(
    async (groupBy: 'category' | 'department' | 'type', key: string) => {
      setSelectedCategoryKey(key);
      setLoadingCategoryTemplates(true);
      try {
        let url = '';
        if (groupBy === 'department') {
          url = `/api/v1/templates?department=${encodeURIComponent(key)}&limit=18`;
        } else if (groupBy === 'type') {
          url = `/api/v1/templates?type=${encodeURIComponent(key)}&limit=18`;
        } else {
          url = `/api/v1/search?scope=TEMPLATES&q=${encodeURIComponent(key)}&limit=18`;
        }
        const res = await authFetch(url);
        if (res.ok) {
          const data = (await res.json()) as {
            templates?: DocumentTemplate[];
            items?: DocumentTemplate[];
          };
          const list = Array.isArray(data.templates)
            ? data.templates
            : Array.isArray(data.items)
              ? data.items
              : [];
          setCategoryTemplates(list);
        } else {
          setCategoryTemplates(
            templates.filter((tpl) =>
              groupBy === 'department'
                ? tpl.departmentCode === key
                : groupBy === 'type'
                  ? tpl.documentType === key
                  : (tpl.category || 'General Clinical').trim() === key,
            ),
          );
        }
      } catch {
        setCategoryTemplates(
          templates.filter((tpl) =>
            groupBy === 'department'
              ? tpl.departmentCode === key
              : groupBy === 'type'
                ? tpl.documentType === key
                : (tpl.category || 'General Clinical').trim() === key,
          ),
        );
      } finally {
        setLoadingCategoryTemplates(false);
      }
    },
    [templates],
  );

  const runRoleQuickAction = (action: RoleWorkspaceAction) => {
    switch (action.key) {
      case 'cashier-shift':
        if (onOpenRcmBilling) onOpenRcmBilling('shifts');
        else onOpenTemplates('FIN');
        return;
      case 'rcm-billing':
        if (onOpenRcmBilling) onOpenRcmBilling('invoices');
        else onOpenTemplates('FIN');
        return;
      case 'pharmacy':
        if (onOpenPharmacy) onOpenPharmacy();
        else onOpenTemplates('PHARM');
        return;
      case 'lab-lis':
        if (onOpenLabLis) onOpenLabLis();
        else onOpenTemplates('LAB');
        return;
      case 'ward-ops':
        if (onOpenWardOps) onOpenWardOps();
        else onOpenTemplates('NURS');
        return;
      case 'patients':
        if (onOpenPatientLauncher) onOpenPatientLauncher();
        else onOpenRecords('ALL');
        return;
      case 'queue':
        if (onOpenQueue) onOpenQueue();
        else onOpenRecords('IN_REVIEW');
        return;
      case 'records':
        onOpenRecords('ALL');
        return;
      case 'branding':
        onOpenBranding();
        return;
      case 'desktop-app':
        if (onOpenDesktopFleet) onOpenDesktopFleet();
        else onOpenTemplates('ALL');
        return;
      case 'schedule':
        if (onOpenSchedule) onOpenSchedule();
        else onOpenTemplates('OPD');
        return;
      case 'messaging':
        if (onOpenMessaging) onOpenMessaging();
        else onOpenRecords('ALL');
        return;
      case 'admin-panel':
        if (onOpenPilotSetup) onOpenPilotSetup();
        else onOpenBranding();
        return;
      case 'templates':
      default:
        onOpenTemplates('ALL');
    }
  };

  const renderQuickActionIcon = (actionKey: RoleWorkspaceAction['key']) => {
    if (actionKey === 'cashier-shift') return <Banknote className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />;
    if (actionKey === 'rcm-billing') return <Receipt className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />;
    if (actionKey === 'pharmacy') return <Pill className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />;
    if (actionKey === 'lab-lis') return <FlaskConical className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />;
    if (actionKey === 'ward-ops') return <BedDouble className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />;
    if (actionKey === 'patients') return <Users className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />;
    if (actionKey === 'queue') return <CheckCircle2 className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />;
    if (actionKey === 'desktop-app') return <Laptop className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />;
    if (actionKey === 'branding') return <Building2 className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />;
    if (actionKey === 'schedule') return <CalendarDays className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />;
    if (actionKey === 'messaging') return <MessageSquare className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />;
    return <FilePlus2 className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />;
  };

  useEffect(() => {
    let cancelled = false;
    void authFetch('/api/v1/dms/governance/summary')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {summary?: DmsGovernanceSummary} | null) => {
        if (!cancelled && data?.summary) setGovSummary(data.summary);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, [documents.length]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const dropdownListRef = useRef<HTMLDivElement | null>(null);

  const commitRecentSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentSearches(pushRecentSearch(clean));
  }, []);

  // Keyboard shortcut: "/" focuses the main search bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === '/' && !inEditable) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && resultsOpen) {
        setResultsOpen(false);
        setActiveHitIndex(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resultsOpen]);

  // Close dropdown on outside click
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setResultsOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  // Live debounced AJAX search with TTL cache & AbortController cancellation
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q && searchScope === 'ALL') {
      setSearchResults(null);
      setSearchError(null);
      setSearching(false);
      setActiveHitIndex(-1);
      return;
    }

    const cacheKey = `${searchScope}::${q.toLowerCase()}`;
    const cached = retryTick === 0 ? dashboardSearchCache.get(cacheKey) : null;
    if (cached) {
      setSearchResults(cached);
      setSearchError(null);
      setSearching(false);
      setActiveHitIndex(-1);
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    setSearchError(null);

    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q,
          scope: searchScope,
          limit: '10',
        });
        const res = await authFetch(`/api/v1/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`Search failed (${res.status})`);
        }
        const data = (await res.json()) as SearchResponse;
        dashboardSearchCache.set(cacheKey, data);
        setSearchResults(data);
        setActiveHitIndex(-1);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchError(err instanceof Error ? err.message : 'Unable to complete search.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 85);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, searchScope, retryTick]);

  // Flatten hits for deterministic ArrowUp / ArrowDown / Enter navigation
  const navigableHits = useMemo<NavigableHit[]>(() => {
    if (!searchResults) return [];
    const list: NavigableHit[] = [];
    for (const dept of searchResults.departments ?? []) {
      list.push({
        key: `dept:${dept.code}`,
        onSelect: () => {
          if (searchQuery.trim()) commitRecentSearch(searchQuery);
          setResultsOpen(false);
          onOpenTemplates(dept.code);
        },
      });
    }
    for (const pat of searchResults.patients ?? []) {
      list.push({
        key: `pat:${pat.id}`,
        onSelect: () => {
          if (searchQuery.trim()) commitRecentSearch(searchQuery);
          setResultsOpen(false);
          if (onOpenPatient) {
            onOpenPatient(pat.mrn);
          } else {
            onOpenRecords('ALL', pat.mrn);
          }
        },
      });
    }
    for (const doc of searchResults.records ?? []) {
      list.push({
        key: `doc:${doc.id}`,
        onSelect: () => {
          if (searchQuery.trim()) commitRecentSearch(searchQuery);
          setResultsOpen(false);
          onOpenDocumentEditor(doc.id);
        },
      });
    }
    for (const vf of searchResults.vaultFiles ?? []) {
      list.push({
        key: `vault:${vf.id}`,
        onSelect: () => {
          if (searchQuery.trim()) commitRecentSearch(searchQuery);
          setResultsOpen(false);
          onOpenVault?.();
        },
      });
    }
    for (const tpl of searchResults.templates ?? []) {
      list.push({
        key: `tpl:${tpl.code}`,
        onSelect: () => {
          if (searchQuery.trim()) commitRecentSearch(searchQuery);
          setResultsOpen(false);
          onOpenTemplateEditor(tpl, 'fill');
        },
      });
    }
    return list;
  }, [
    commitRecentSearch,
    onOpenDocumentEditor,
    onOpenPatient,
    onOpenRecords,
    onOpenTemplateEditor,
    onOpenTemplates,
    onOpenVault,
    searchQuery,
    searchResults,
  ]);

  const hitIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    navigableHits.forEach((hit, idx) => map.set(hit.key, idx));
    return map;
  }, [navigableHits]);

  // Keep highlighted row scrolled into view
  useEffect(() => {
    if (activeHitIndex < 0 || !dropdownListRef.current) return;
    const el = dropdownListRef.current.querySelector<HTMLElement>(
      `[data-hit-index="${activeHitIndex}"]`,
    );
    el?.scrollIntoView({block: 'nearest'});
  }, [activeHitIndex]);

  const draftCount = documents.filter((d) => d.status === 'DRAFT').length;
  const reviewCount = documents.filter((d) => d.status === 'IN_REVIEW').length;
  const finalizedCount = documents.filter((d) => d.status === 'FINALIZED').length;

  const clinicalDepts = departments.filter(
    (d) => !ADMIN_DEPT_CODES.has(d.code) && !RESEARCH_DEPT_CODES.has(d.code),
  );
  const adminDepts = departments.filter((d) => ADMIN_DEPT_CODES.has(d.code));
  const researchDepts = departments.filter((d) => RESEARCH_DEPT_CODES.has(d.code));
  const clinicalTemplatesCount = clinicalDepts.reduce((acc, d) => acc + (d.templateCount ?? 0), 0);
  const adminTemplatesCount = adminDepts.reduce((acc, d) => acc + (d.templateCount ?? 0), 0);
  const researchTemplatesCount = researchDepts.reduce((acc, d) => acc + (d.templateCount ?? 0), 0);

  const quickTemplates = templates.slice(0, 6);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setResultsOpen(true);
      if (navigableHits.length > 0) {
        setActiveHitIndex((prev) => (prev + 1) % navigableHits.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (navigableHits.length > 0) {
        setActiveHitIndex((prev) => (prev <= 0 ? navigableHits.length - 1 : prev - 1));
      }
    } else if (e.key === 'Escape') {
      setResultsOpen(false);
      setActiveHitIndex(-1);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (resultsOpen && activeHitIndex >= 0 && navigableHits[activeHitIndex]) {
      navigableHits[activeHitIndex].onSelect();
      return;
    }
    if (resultsOpen && navigableHits.length > 0) {
      setActiveHitIndex(0);
      return;
    }
    const q = searchQuery.trim();
    if (q) {
      commitRecentSearch(q);
      setResultsOpen(true);
    }
  };

  return (
    <div dir={dir} className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6 space-y-5 sm:space-y-6">
      {/* Greeting & Focused Shift Controls (Setup/Governance actions belong in sidebar, not shift header) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-navy tracking-tight">
            {t('dash.welcomeBack', {name: userName.split(' ')[0] || t('ws.clinician')})}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            {t('dash.repoSummary', {
              hospital: hospitalName,
              count: totalTemplates.toLocaleString(),
              depts: departments.length,
            })}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onOpenOcrScanner && (
            <button
              type="button"
              onClick={onOpenOcrScanner}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanText className="w-3.5 h-3.5 text-slate-700" />
              <span>Scan Results → Ward</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenTemplates('ALL')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-white" />
            <span>{t('dash.browseLibrary')}</span>
          </button>
        </div>
      </div>

      {/* Role-Focused Daily Desk (tailored to active staff role, clean flat Inter cards) */}
      <section className="space-y-2.5" aria-label={roleProfile.deskTitle}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-navy">{roleProfile.deskTitle}</h2>
            <p className="text-xs text-slate-500">{roleProfile.deskSubtitle}</p>
          </div>
          {onOpenRcmBilling && (
            <button
              type="button"
              onClick={() => onOpenRcmBilling('shifts')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-navy bg-white border border-slate-200 rounded-md hover:border-navy cursor-pointer"
            >
              <Banknote className="w-3.5 h-3.5 text-slate-600" />
              <span>Shift Closeout &amp; MoMo</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {roleProfile.quickActions.map((action) => (
            <button
              key={action.key}
              type="button"
              onClick={() => runRoleQuickAction(action)}
              className="min-w-0 bg-white border border-slate-200 rounded-md p-3.5 text-start hover:border-navy transition-colors cursor-pointer flex items-start gap-2.5"
            >
              {renderQuickActionIcon(action.key)}
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-semibold text-navy truncate">{action.label}</div>
                <div className="text-xs text-slate-500 mt-0.5 truncate">{action.description}</div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Full workspace dashboard sections (available on mobile, tablet & desktop) */}
      <div className="space-y-5 sm:space-y-6">
      {/* CALM ARCHITECTURAL CLINICAL SEARCH WORKBENCH */}
      <section
        ref={searchContainerRef}
        className="relative bg-slate-50 border border-slate-200 rounded-md px-4 sm:px-6 py-4 sm:py-5 text-slate-900"
        aria-label={t('dash.quickSearchTitle')}
      >
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-navy">
                {t('dash.quickSearchTitle')}
              </h2>
              <p className="text-xs text-slate-500">
                {t('dash.quickSearchSub', {count: totalTemplates.toLocaleString()})}
              </p>
            </div>
            {/* Scope Tabs — clean segmented controls */}
            <div className="tab-strip flex items-center gap-1 overflow-x-auto pb-0.5">
              {SCOPE_TAB_KEYS.map((tab) => {
                const active = searchScope === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSearchScope(tab.id);
                      if (searchQuery.trim() || tab.id !== 'ALL') {
                        setResultsOpen(true);
                      }
                      searchInputRef.current?.focus();
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-navy text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:border-navy hover:text-navy'
                    }`}
                  >
                    {t(tab.key)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Large AJAX Search Input */}
          <form onSubmit={handleSearchSubmit} className="relative" role="search">
            <Search
              className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onFocus={() => setResultsOpen(true)}
              onKeyDown={handleSearchKeyDown}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setRetryTick(0);
                setResultsOpen(true);
              }}
              placeholder={t('dash.searchPlaceholder')}
              aria-label={t('dash.quickSearchTitle')}
              aria-autocomplete="list"
              aria-expanded={resultsOpen}
              autoComplete="off"
              spellCheck={false}
              className="w-full h-11 sm:h-12 ps-10 pe-12 sm:pe-28 rounded-md bg-white text-slate-900 placeholder:text-slate-400 text-sm font-medium border border-slate-300 focus:outline-none focus:border-navy"
            />
            <div className="absolute end-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
              {searching ? (
                <Loader2
                  className="w-4 h-4 text-navy animate-spin"
                  aria-label={t('dash.searchingRepo')}
                />
              ) : searchResults && (searchQuery.trim() || searchScope !== 'ALL') ? (
                <span className="hidden sm:inline-block font-mono text-xs font-semibold text-slate-500 tabular-nums">
                  {t('pal.matches', {count: searchResults.counts.total.toLocaleString()})}
                </span>
              ) : !searchQuery ? (
                <kbd dir="ltr" className="hidden sm:inline-flex items-center justify-center h-6 min-w-6 px-1.5 rounded border border-slate-200 bg-slate-50 font-mono text-xs font-semibold text-slate-500">
                  /
                </kbd>
              ) : null}
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults(null);
                    setSearchError(null);
                    setActiveHitIndex(-1);
                    setResultsOpen(true);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="p-2 sm:p-1.5 rounded-sm text-navy hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4 text-navy" />
                </button>
              )}
            </div>

            {/* Floating Instant AJAX Search Results Popover (zero layout shift) */}
            {resultsOpen && (
              <div
                ref={dropdownListRef}
                role="listbox"
                className="absolute start-0 end-0 top-full mt-2 bg-white text-slate-900 border border-slate-300 rounded-md overflow-hidden text-start max-h-[65vh] flex flex-col z-40"
              >
                {/* Thin top progress indicator during active AJAX fetch */}
                <div className="h-0.5 w-full bg-slate-100 overflow-hidden shrink-0">
                  {searching && (
                    <div className="h-full w-full bg-navy/35" />
                  )}
                </div>

                <div className="overflow-y-auto flex-1">
                  {!searchQuery.trim() && searchScope === 'ALL' ? (
                    <div className="p-4 space-y-4">
                      {recentSearches.length > 0 && (
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {t('dash.recentSearches')}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                clearRecentSearches();
                                setRecentSearches([]);
                              }}
                              className="text-xs font-medium text-slate-500 hover:text-navy cursor-pointer"
                            >
                              {t('sig.clear')}
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {recentSearches.map((term) => (
                              <button
                                key={term}
                                type="button"
                                onClick={() => {
                                  setSearchQuery(term);
                                  setResultsOpen(true);
                                  searchInputRef.current?.focus();
                                }}
                                className="px-2.5 py-1 rounded-sm border border-slate-200 bg-slate-50 text-xs text-navy hover:border-navy hover:bg-white cursor-pointer"
                              >
                                {term}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                          {t('dash.trySearching')}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {QUICK_SEARCHES.map((term) => (
                            <button
                              key={term}
                              type="button"
                              onClick={() => {
                                setSearchScope('ALL');
                                setSearchQuery(term);
                                setResultsOpen(true);
                                searchInputRef.current?.focus();
                              }}
                              className="px-2.5 py-2 rounded-sm border border-slate-200 text-start text-xs font-medium text-slate-700 hover:border-navy hover:text-navy hover:bg-slate-50 cursor-pointer truncate"
                            >
                              {term}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : searchError ? (
                    <div className="p-5 flex items-center justify-between gap-3 bg-red-50 text-red-800 text-xs">
                      <span>{searchError}</span>
                      <button
                        type="button"
                        onClick={() => setRetryTick((tick) => tick + 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-white border border-red-200 font-semibold text-red-800 hover:bg-red-100 cursor-pointer shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                        {t('adm.refresh')}
                      </button>
                    </div>
                  ) : searching && !searchResults ? (
                    <div className="p-6 flex items-center justify-center gap-2 text-xs text-navy">
                      <Loader2 className="w-4 h-4 text-navy animate-spin" />
                      {t('dash.searchingRepo')}
                    </div>
                  ) : searchResults && searchResults.counts.total === 0 ? (
                    <div className="p-8 text-center space-y-1.5">
                      <div className="text-sm font-semibold text-navy">
                        {t('dash.noMatchesFor', {q: searchResults.query})}
                      </div>
                      <p className="text-xs text-slate-500">
                        {t('dash.noMatchesHint')}
                      </p>
                    </div>
                  ) : searchResults ? (
                    <div className={searching ? 'opacity-70 transition-opacity' : ''}>
                      {/* Summary Header */}
                      <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums">
                          <span className="font-semibold text-navy">
                            {t('dash.resultsCount', {count: searchResults.counts.total.toLocaleString()})}
                          </span>
                          {searchResults.counts.patients > 0 && (
                            <span>· {searchResults.counts.patients} {t('dash.scopePatients')}</span>
                          )}
                          {searchResults.counts.templates > 0 && (
                            <span>· {searchResults.counts.templates.toLocaleString()} {t('dash.scopeTemplates')}</span>
                          )}
                          {searchResults.counts.records > 0 && (
                            <span>· {searchResults.counts.records} {t('dash.scopeRecords')}</span>
                          )}
                          {searchResults.counts.vault > 0 && (
                            <span>· {searchResults.counts.vault} {t('dash.scopeVault')}</span>
                          )}
                          {searchResults.counts.departments > 0 && (
                            <span>· {searchResults.counts.departments} {t('dash.scopeDepartments')}</span>
                          )}
                        </div>
                        {searchQuery.trim() && (
                          <button
                            type="button"
                            onClick={() => {
                              commitRecentSearch(searchQuery);
                              setResultsOpen(false);
                              onOpenTemplates('ALL', searchQuery.trim());
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-clinical hover:text-navy hover:underline cursor-pointer"
                          >
                            {t('dash.allInLibrary')}
                            <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                          </button>
                        )}
                      </div>

                      {/* Matched Departments */}
                      {searchResults.departments.length > 0 && (
                        <div className="border-b border-slate-200">
                          <div className="px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 bg-slate-50/70">
                            {t('dash.scopeDepartments')}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:gap-px bg-slate-100">
                            {searchResults.departments.map((dept) => {
                              const idx = hitIndexMap.get(`dept:${dept.code}`) ?? -1;
                              const active = idx === activeHitIndex;
                              return (
                                <button
                                  key={dept.code}
                                  data-hit-index={idx}
                                  type="button"
                                  onMouseEnter={() => setActiveHitIndex(idx)}
                                  onClick={() => {
                                    if (searchQuery.trim()) commitRecentSearch(searchQuery);
                                    setResultsOpen(false);
                                    onOpenTemplates(dept.code);
                                  }}
                                  className={`px-4 py-2.5 flex items-center gap-2.5 text-left cursor-pointer ${
                                    active ? 'bg-navy text-white' : 'bg-white hover:bg-slate-50'
                                  }`}
                                >
                                  <DepartmentIcon
                                    code={dept.code}
                                    className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-navy'}`}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-navy'}`}>
                                      <HighlightText text={translateDepartmentName(dept.name, lang)} query={searchQuery} inverted={active} />
                                    </div>
                                    <div className={`text-xs truncate ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                                      <HighlightText text={dept.code} query={searchQuery} inverted={active} /> · {dept.floorWing}
                                    </div>
                                  </div>
                                  <span className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${active ? 'text-white' : 'text-navy'}`}>
                                    {dept.templateCount ?? 0}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Matched Patients */}
                      {(searchResults.patients?.length ?? 0) > 0 && (
                        <div className="border-b border-slate-200">
                          <div className="px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 bg-slate-50/70">
                            {t('dash.scopePatients')}
                          </div>
                          <div className="divide-y divide-slate-100">
                            {searchResults.patients.map((pat) => {
                              const idx = hitIndexMap.get(`pat:${pat.id}`) ?? -1;
                              const active = idx === activeHitIndex;
                              return (
                                <button
                                  key={pat.id}
                                  data-hit-index={idx}
                                  type="button"
                                  onMouseEnter={() => setActiveHitIndex(idx)}
                                  onClick={() => {
                                    if (searchQuery.trim()) commitRecentSearch(searchQuery);
                                    setResultsOpen(false);
                                    if (onOpenPatient) {
                                      onOpenPatient(pat.mrn);
                                    } else {
                                      onOpenRecords('ALL', pat.mrn);
                                    }
                                  }}
                                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer ${
                                    active ? 'bg-navy text-white' : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <Users className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-navy'}`} />
                                    <div className="min-w-0">
                                      <div className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-navy'}`}>
                                        <HighlightText text={pat.fullName} query={searchQuery} inverted={active} />
                                      </div>
                                      <div className={`text-xs truncate ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                                        <span className="font-mono">
                                          <HighlightText text={pat.mrn} query={searchQuery} inverted={active} />
                                        </span>
                                        {pat.wardUnit ? ` · ${pat.wardUnit}` : ''}
                                        {pat.bedLabel ? ` / ${pat.bedLabel}` : ''}
                                        {pat.allergies ? ` · Allergies: ${pat.allergies}` : ''}
                                      </div>
                                    </div>
                                  </div>
                                  <span className={`text-xs font-mono font-semibold whitespace-nowrap shrink-0 ${active ? 'text-slate-100' : 'text-slate-600'}`}>
                                    {pat.bloodGroup || pat.sex || 'Patient'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Matched Saved Records */}
                      {searchResults.records.length > 0 && (
                        <div className="border-b border-slate-200">
                          <div className="px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 bg-slate-50/70">
                            {t('dash.scopeRecords')}
                          </div>
                          <div className="divide-y divide-slate-100">
                            {searchResults.records.map((doc) => {
                              const idx = hitIndexMap.get(`doc:${doc.id}`) ?? -1;
                              const active = idx === activeHitIndex;
                              return (
                                <button
                                  key={doc.id}
                                  data-hit-index={idx}
                                  type="button"
                                  onMouseEnter={() => setActiveHitIndex(idx)}
                                  onClick={() => {
                                    if (searchQuery.trim()) commitRecentSearch(searchQuery);
                                    setResultsOpen(false);
                                    onOpenDocumentEditor(doc.id);
                                  }}
                                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer ${
                                    active ? 'bg-navy text-white' : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <DocumentTypeIcon
                                      type={doc.documentType}
                                      className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-navy'}`}
                                    />
                                    <div className="min-w-0">
                                      <div className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-navy'}`}>
                                        <HighlightText text={translateFormTitle(doc.title, lang)} query={searchQuery} inverted={active} />
                                      </div>
                                      <div className={`text-xs truncate ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                                        <HighlightText text={doc.patientName || 'Operational'} query={searchQuery} inverted={active} /> ·{' '}
                                        <span className="font-mono">
                                          <HighlightText text={doc.uid} query={searchQuery} inverted={active} />
                                        </span>{' '}
                                        · <span className="font-mono">{doc.verificationCode}</span>
                                      </div>
                                    </div>
                                  </div>
                                  <DocumentStatusBadge recordKey={doc.id} status={doc.status} inverted={active} className="shrink-0" />
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Matched Vault Files */}
                      {(searchResults.vaultFiles?.length ?? 0) > 0 && (
                        <div className="border-b border-slate-200">
                          <div className="px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 bg-slate-50/70">
                            {t('dash.scopeVault')}
                          </div>
                          <div className="divide-y divide-slate-100">
                            {searchResults.vaultFiles.map((vf) => {
                              const idx = hitIndexMap.get(`vault:${vf.id}`) ?? -1;
                              const active = idx === activeHitIndex;
                              return (
                                <button
                                  key={vf.id}
                                  data-hit-index={idx}
                                  type="button"
                                  onMouseEnter={() => setActiveHitIndex(idx)}
                                  onClick={() => {
                                    if (searchQuery.trim()) commitRecentSearch(searchQuery);
                                    setResultsOpen(false);
                                    onOpenVault?.();
                                  }}
                                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer ${
                                    active ? 'bg-navy text-white' : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <FileArchive className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-navy'}`} />
                                    <div className="min-w-0">
                                      <div className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-navy'}`}>
                                        <HighlightText text={vf.title} query={searchQuery} inverted={active} />
                                      </div>
                                      <div className={`text-xs truncate ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                                        <span className="font-mono">{vf.uid}</span> · {vf.departmentCode}
                                        {vf.patientMrn ? ` · MRN ${vf.patientMrn}` : vf.vendorName ? ` · ${vf.vendorName}` : ''}
                                      </div>
                                    </div>
                                  </div>
                                  <span className={`text-xs font-mono font-semibold whitespace-nowrap shrink-0 ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                                    OCR: {vf.ocrStatus}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Matched Templates */}
                      {searchResults.templates.length > 0 && (
                        <div>
                          <div className="px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 bg-slate-50/70">
                            {t('dash.scopeTemplates')}
                          </div>
                          <div className="divide-y divide-slate-100">
                            {searchResults.templates.map((tpl) => {
                              const idx = hitIndexMap.get(`tpl:${tpl.code}`) ?? -1;
                              const active = idx === activeHitIndex;
                              const fieldCount = tpl.schemaJson.sections.reduce(
                                (acc, s) => acc + s.fields.length,
                                0,
                              );
                              return (
                                <div
                                  key={tpl.code}
                                  data-hit-index={idx}
                                  onMouseEnter={() => setActiveHitIndex(idx)}
                                  className={`px-4 py-2.5 flex items-center justify-between gap-3 ${
                                    active ? 'bg-navy text-white' : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (searchQuery.trim()) commitRecentSearch(searchQuery);
                                      setResultsOpen(false);
                                      onOpenTemplateEditor(tpl, 'fill');
                                    }}
                                    className="flex items-start gap-2.5 min-w-0 flex-1 text-start cursor-pointer"
                                  >
                                    <DocumentTypeIcon
                                      type={tpl.documentType}
                                      className={`w-4 h-4 shrink-0 mt-0.5 ${active ? 'text-white' : 'text-navy'}`}
                                    />
                                    <div className="min-w-0">
                                      <div className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-navy'}`}>
                                        <HighlightText text={translateFormTitle(tpl.title, lang)} query={searchQuery} inverted={active} />
                                      </div>
                                      <div className={`text-xs truncate tabular-nums ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                                        <span className="font-mono">
                                          <HighlightText text={tpl.code} query={searchQuery} inverted={active} />
                                        </span>{' '}
                                        · {tpl.departmentCode} · {translateFormTitle(DOCUMENT_TYPE_LABELS[tpl.documentType], lang)} · {t('dash.fieldsCount', {count: fieldCount})}
                                      </div>
                                    </div>
                                  </button>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (searchQuery.trim()) commitRecentSearch(searchQuery);
                                        setResultsOpen(false);
                                        onPreviewTemplate(tpl);
                                      }}
                                      title="Preview form"
                                      aria-label={`Preview ${tpl.title}`}
                                      className={`min-w-[36px] min-h-[36px] sm:min-w-[30px] sm:min-h-[30px] inline-flex items-center justify-center p-2 sm:p-1.5 rounded-sm cursor-pointer transition-colors ${
                                        active
                                          ? 'bg-white/15 text-white hover:bg-white/25'
                                          : 'border border-slate-200 bg-white text-slate-700 hover:border-navy hover:bg-slate-50'
                                      }`}
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                    {onDownloadTemplatePdf && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (searchQuery.trim()) commitRecentSearch(searchQuery);
                                          setResultsOpen(false);
                                          onDownloadTemplatePdf(tpl);
                                        }}
                                        title="Download blank PDF"
                                        aria-label={`Download PDF ${tpl.title}`}
                                        className={`min-w-[36px] min-h-[36px] sm:min-w-[30px] sm:min-h-[30px] inline-flex items-center justify-center p-2 sm:p-1.5 rounded-sm cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-white/15 text-white hover:bg-white/25'
                                            : 'border border-slate-200 bg-white text-slate-700 hover:border-navy hover:bg-slate-50'
                                        }`}
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (searchQuery.trim()) commitRecentSearch(searchQuery);
                                        setResultsOpen(false);
                                        onOpenTemplateEditor(tpl, 'blank');
                                      }}
                                      title="Open blank print sheet"
                                      aria-label={`Blank print ${tpl.title}`}
                                      className={`min-w-[36px] min-h-[36px] sm:min-w-[30px] sm:min-h-[30px] inline-flex items-center justify-center p-2 sm:p-1.5 rounded-sm cursor-pointer transition-colors ${
                                        active
                                          ? 'bg-white/15 text-white hover:bg-white/25'
                                          : 'border border-slate-200 bg-white text-slate-700 hover:border-navy hover:bg-slate-50'
                                      }`}
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>

                {/* Keyboard hint footer */}
                <div className="px-4 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs font-mono text-slate-500 shrink-0">
                  <span className="inline-flex items-center gap-1.5">
                    <span>{t('pal.footer')}</span>
                  </span>
                  <span>{t('dash.searchHint')}</span>
                </div>
              </div>
            )}
          </form>

          {/* Popular Quick Queries */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="font-medium text-slate-600">{t('dash.quickSearchLabel')}</span>
            {QUICK_SEARCHES.slice(0, 6).map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setSearchScope('ALL');
                  setSearchQuery(term);
                  setResultsOpen(true);
                  searchInputRef.current?.focus();
                }}
                className="text-navy hover:underline cursor-pointer"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Metrics Strip (2 cols on mobile, 4 on desktop — flat monochrome) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => setTemplateExplorerOpen((open) => !open)}
          aria-expanded={templateExplorerOpen}
          className={`min-w-0 w-full bg-white border rounded-md p-3.5 sm:p-5 text-start transition-colors cursor-pointer ${
            templateExplorerOpen ? 'border-navy ring-1 ring-navy/20' : 'border-slate-200 hover:border-navy'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <FilePlus2 className="w-3.5 h-3.5 text-navy shrink-0" />
              <span className="truncate">{t('dash.masterTemplates')}</span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${
                templateExplorerOpen ? 'rotate-180 text-navy' : ''
              }`}
            />
          </div>
          <div dir="ltr" className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-navy">
            {totalTemplates.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums truncate">
            {templateExplorerOpen ? 'Showing categories below' : `Click to categorize · ${departments.length} depts`}
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenNotes}
          className="min-w-0 w-full bg-white border border-slate-200 rounded-md p-3.5 sm:p-5 text-start hover:border-navy transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Stethoscope className="w-3.5 h-3.5 text-navy shrink-0" />
            <span className="truncate">{t('dash.doctorsNotes')}</span>
          </div>
          <div dir="ltr" className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-navy">
            {notesCount.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 truncate">{t('dash.notesSub')}</div>
        </button>

        <button
          type="button"
          onClick={() => onOpenTemplates('HR')}
          className="min-w-0 w-full bg-white border border-slate-200 rounded-md p-3.5 sm:p-5 text-start hover:border-navy transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Building2 className="w-3.5 h-3.5 text-navy shrink-0" />
            <span className="truncate">{t('dash.adminHr')}</span>
          </div>
          <div dir="ltr" className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-navy">
            {adminTemplatesCount.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 truncate">
            {t('dash.opsDepts', {count: adminDepts.length})}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenRecords('FINALIZED')}
          className="min-w-0 w-full bg-white border border-slate-200 rounded-md p-3.5 sm:p-5 text-start hover:border-navy transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-navy shrink-0" />
            <span className="truncate">{t('dash.finalized')}</span>
          </div>
          <div dir="ltr" className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-navy">
            {finalizedCount}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 truncate">
            {t('dash.activeCount', {count: draftCount + reviewCount})}
          </div>
        </button>
      </div>

      {/* Inline Categorized Template Explorer (opens when clicking Master Templates) */}
      {templateExplorerOpen && (
        <section
          aria-label="Categorized Template Explorer"
          className="bg-white border border-slate-300 rounded-md p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-navy shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-navy">Categorized Template Explorer</h3>
                <p className="text-xs text-slate-500">
                  Browse all {totalTemplates.toLocaleString()} forms grouped by clinical category, department, or document type
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {id: 'category', label: 'Clinical Categories'},
                  {id: 'department', label: 'By Department'},
                  {id: 'type', label: 'By Document Type'},
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    setExplorerGroupBy(mode.id);
                    setSelectedCategoryKey(null);
                    setCategoryTemplates([]);
                  }}
                  className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                    explorerGroupBy === mode.id
                      ? 'bg-navy text-white border-navy'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-navy'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onOpenTemplates('ALL')}
                className="px-3 py-1.5 rounded-md border border-slate-300 bg-slate-50 text-xs font-semibold text-navy hover:border-navy cursor-pointer"
              >
                Open Full Library →
              </button>
              <button
                type="button"
                onClick={() => setTemplateExplorerOpen(false)}
                aria-label="Close categorized templates"
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-navy cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Category Cards Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
            {groupedTemplateCategories.slice(0, 20).map((group) => {
              const active = selectedCategoryKey === group.key;
              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => void loadExplorerCategoryTemplates(explorerGroupBy, group.key)}
                  className={`p-3 rounded-md border text-start transition-colors cursor-pointer ${
                    active
                      ? 'bg-navy text-white border-navy'
                      : 'bg-slate-50/60 text-slate-800 border-slate-200 hover:border-navy hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{group.label}</span>
                    <span
                      className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                        active ? 'text-white/90' : 'text-navy'
                      }`}
                    >
                      {group.count}
                    </span>
                  </div>
                  <div className={`text-[11px] mt-0.5 truncate ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                    {group.sub}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Category Live Forms Drawer */}
          {selectedCategoryKey && (
            <div className="border-t border-slate-200 pt-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-navy">
                  Templates in “{selectedCategoryKey}”
                  {!loadingCategoryTemplates && (
                    <span className="ms-2 font-mono font-normal text-slate-500">
                      ({categoryTemplates.length} loaded)
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (explorerGroupBy === 'department') {
                      onOpenTemplates(selectedCategoryKey);
                    } else if (explorerGroupBy === 'type' && onOpenTemplateType) {
                      onOpenTemplateType(selectedCategoryKey);
                    } else {
                      onOpenTemplates('ALL', selectedCategoryKey);
                    }
                  }}
                  className="text-xs font-semibold text-navy hover:underline cursor-pointer"
                >
                  Open this category in Forms Library →
                </button>
              </div>
              {loadingCategoryTemplates ? (
                <div className="py-5 text-center text-xs text-slate-500 inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-navy" />
                  <span>Loading forms in {selectedCategoryKey}…</span>
                </div>
              ) : categoryTemplates.length === 0 ? (
                <div className="py-4 text-xs text-slate-500">No forms matched this category.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                  {categoryTemplates.map((tpl) => (
                    <div
                      key={tpl.code}
                      className="border border-slate-200 rounded-md p-2.5 bg-white flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-navy truncate">
                          {translateFormTitle(tpl.title, lang)}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          {tpl.code} · {tpl.departmentCode} · {tpl.pageSize}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenTemplateEditor(tpl, 'fill')}
                          className="h-7 px-2 rounded bg-navy text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Fill
                        </button>
                        <button
                          type="button"
                          onClick={() => onPreviewTemplate(tpl)}
                          title="Preview"
                          className="h-7 w-7 rounded border border-slate-200 text-slate-700 hover:border-navy inline-flex items-center justify-center cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTemplateEditor(tpl, 'blank')}
                          title="Blank print"
                          className="h-7 w-7 rounded border border-slate-200 text-slate-700 hover:border-navy inline-flex items-center justify-center cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* HIM Officer Daily Workflow Checklist */}
      {govSummary && onOpenEnterpriseDms && (() => {
        const pendingReview = typeof queuePendingCount === 'number' ? queuePendingCount : reviewCount;
        const govActionCount = govSummary.pendingDispositions + govSummary.openRoutingTasks;
        const checklistItems = [
          {
            step: '01',
            title: t('dash.himStep1'),
            detail: `${govSummary.pendingCaptureItems}`,
            count: govSummary.pendingCaptureItems,
            overdue: 0,
            cta: t('dash.viewAll'),
            onAction: () => onOpenEnterpriseDms('capture'),
          },
          {
            step: '02',
            title: t('dash.himStep2'),
            detail: `${govSummary.openDeficiencies}${govSummary.overdueDeficiencies > 0 ? ` · ${govSummary.overdueDeficiencies}` : ''}`,
            count: govSummary.openDeficiencies,
            overdue: govSummary.overdueDeficiencies,
            cta: t('dash.viewAll'),
            onAction: () => onOpenEnterpriseDms('deficiencies'),
          },
          {
            step: '03',
            title: t('dash.himStep3'),
            detail: `${pendingReview}`,
            count: pendingReview,
            overdue: 0,
            cta: t('ws.navQueue'),
            onAction: () => (onOpenQueue ? onOpenQueue() : onOpenRecords('IN_REVIEW')),
          },
          {
            step: '04',
            title: t('dash.himStep4'),
            detail: `${govSummary.pendingDispositions} · ${govSummary.openRoutingTasks} · ${govSummary.activeLegalHolds}`,
            count: govActionCount,
            overdue: govSummary.escalatedTasks,
            cta: t('ws.navHimGovernance'),
            onAction: () =>
              onOpenEnterpriseDms(govSummary.openRoutingTasks > 0 ? 'routing' : 'disposition'),
          },
        ];
        const completedSteps = checklistItems.filter((c) => c.count === 0).length;

        return (
          <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-navy">
                  {t('dash.himChecklist')}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {t('dash.queuesClear', {done: completedSteps, total: checklistItems.length})}
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onOpenVault?.()}
                  className="font-medium text-slate-600 hover:text-navy hover:underline whitespace-nowrap cursor-pointer"
                >
                  {t('dash.scopeVault')}
                </button>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onOpenEnterpriseDms('deficiencies')}
                  className="font-semibold text-navy hover:underline whitespace-nowrap cursor-pointer"
                >
                  {t('ws.navHimGovernance')}
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-200">
              {checklistItems.map((item) => {
                const isClear = item.count === 0;
                return (
                  <div
                    key={item.step}
                    className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {isClear ? (
                        <CheckCircle2 className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                      ) : (
                        <span className="font-mono text-xs font-semibold text-navy mt-0.5 w-5 shrink-0 tabular-nums">
                          {item.step}.
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-semibold text-slate-900">
                            {item.title}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span
                            className={`text-xs font-mono font-semibold tabular-nums ${
                              item.overdue > 0
                                ? 'text-red-700'
                                : isClear
                                  ? 'text-teal-clinical'
                                  : 'text-navy'
                            }`}
                          >
                            {isClear ? '0' : `${item.count}`}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{item.detail}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={item.onAction}
                      className={`self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isClear
                          ? 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-navy'
                          : 'bg-navy text-white hover:bg-navy-hover'
                      }`}
                    >
                      {item.cta}
                      <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}

      {/* Two-Column Operational Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Clinical Records */}
        <section className="min-w-0 lg:col-span-7 bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy">{t('dash.recentRecords')}</h2>
            <button
              type="button"
              onClick={() => onOpenRecords('ALL')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-clinical hover:text-navy hover:underline cursor-pointer"
            >
              {t('dash.viewAll')}
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {documents.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                {t('dash.noRecords')}
              </div>
            ) : (
              documents.slice(0, 6).map((doc) => (
                <div
                  key={doc.id}
                  className="px-4 sm:px-5 py-3 space-y-2 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenDocumentEditor(doc.id)}
                      className="flex items-start gap-2.5 min-w-0 flex-1 text-start cursor-pointer"
                    >
                      <DocumentTypeIcon type={doc.documentType} className="w-4 h-4 shrink-0 mt-0.5 text-navy" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {translateFormTitle(doc.title, lang)}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 truncate">
                          {doc.patientName || t('dash.operational')} ·{' '}
                          <span dir="ltr" className="font-mono tabular-nums">{doc.patientMrn || doc.uid}</span> ·{' '}
                          {doc.departmentCode}
                        </div>
                      </div>
                    </button>
                    <div className="text-end shrink-0">
                      <DocumentStatusBadge recordKey={doc.id} status={doc.status} />
                      <div className="text-xs font-mono tabular-nums text-slate-400">
                        v{doc.versionNumber}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 ps-6">
                    <button
                      type="button"
                      onClick={() => (onPreviewDocument ? onPreviewDocument(doc.id) : onOpenDocumentEditor(doc.id))}
                      className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-slate-200 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-navy" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDocumentEditor(doc.id)}
                      className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                    >
                      <FilePenLine className="w-3.5 h-3.5 text-white" />
                      {doc.status === 'FINALIZED' || doc.status === 'VOID' ? 'Open' : 'Edit'}
                    </button>
                    {onDownloadRecordPdf && (
                      <button
                        type="button"
                        onClick={() => onDownloadRecordPdf(doc)}
                        className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-slate-200 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-navy" />
                        PDF
                      </button>
                    )}
                    {onShareDocument && (
                      <button
                        type="button"
                        onClick={() => onShareDocument(doc)}
                        className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-slate-200 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5 text-navy" />
                        Share
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Frequently Used Templates */}
        <section className="min-w-0 lg:col-span-5 bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy">{t('dash.quickStartForms')}</h2>
            <button
              type="button"
              onClick={() => onOpenTemplates('ALL')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-navy hover:underline cursor-pointer"
            >
              {t('dash.browseAll')}
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {quickTemplates.map((tpl) => {
              const count = tpl.schemaJson.sections.reduce((acc, s) => acc + s.fields.length, 0);
              return (
                <div
                  key={tpl.code}
                  className="px-4 sm:px-5 py-3 space-y-2 hover:bg-slate-50/70"
                >
                  <button
                    type="button"
                    onClick={() => onOpenTemplateEditor(tpl, 'fill')}
                    className="w-full text-start min-w-0 cursor-pointer group flex items-start gap-2.5"
                  >
                    <DocumentTypeIcon type={tpl.documentType} className="w-4 h-4 shrink-0 mt-0.5 text-navy" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-900 truncate group-hover:text-navy group-hover:underline">
                        {translateFormTitle(tpl.title, lang)}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 tabular-nums truncate">
                        <span dir="ltr" className="font-mono">{tpl.code}</span> · {translateFormTitle(DOCUMENT_TYPE_LABELS[tpl.documentType], lang)} · {t('dash.fieldsCount', {count})}
                      </div>
                    </div>
                  </button>
                  <div className="flex flex-wrap items-center gap-1.5 ps-6">
                    <button
                      type="button"
                      onClick={() => onPreviewTemplate(tpl)}
                      title="Preview form"
                      className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 bg-white text-xs font-semibold text-navy hover:border-navy rounded-sm cursor-pointer"
                      aria-label={`Preview ${tpl.title}`}
                    >
                      <Eye className="w-3.5 h-3.5 text-navy" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenTemplateEditor(tpl, 'fill')}
                      className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 bg-navy text-xs font-semibold text-white hover:bg-navy-hover rounded-sm cursor-pointer"
                    >
                      <FilePenLine className="w-3.5 h-3.5 text-white" />
                      Fill
                    </button>
                    {onDownloadTemplatePdf && (
                      <button
                        type="button"
                        onClick={() => onDownloadTemplatePdf(tpl)}
                        title="Save PDF"
                        className="min-h-[32px] inline-flex items-center gap-1 px-2 py-1 border border-slate-200 bg-white text-xs font-semibold text-navy hover:border-navy rounded-sm cursor-pointer"
                        aria-label={`Download PDF ${tpl.title}`}
                      >
                        <Download className="w-3.5 h-3.5 text-navy" />
                        PDF
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenTemplateEditor(tpl, 'blank')}
                      title="Print Blank Copy"
                      className="min-h-[32px] inline-flex items-center justify-center p-1.5 border border-slate-200 bg-white text-navy hover:border-navy rounded-sm cursor-pointer"
                      aria-label={`Print blank ${tpl.title}`}
                    >
                      <Printer className="w-3.5 h-3.5 text-navy" />
                    </button>
                    {onShareTemplate && (
                      <button
                        type="button"
                        onClick={() => onShareTemplate(tpl)}
                        title="Share form link"
                        className="min-h-[32px] inline-flex items-center justify-center p-1.5 border border-slate-200 bg-white text-navy hover:border-navy rounded-sm cursor-pointer"
                        aria-label={`Share ${tpl.title}`}
                      >
                        <Share2 className="w-3.5 h-3.5 text-navy" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Compact Tabbed Department Explorer (replaces 31-card wall) */}
      <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-navy me-2">Browse by Department</h2>
            <div className="inline-flex items-center gap-1 p-0.5 rounded-md border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => {
                  setDeptTab('clinical');
                  setShowAllDepts(false);
                }}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  deptTab === 'clinical' ? 'bg-navy text-white' : 'text-slate-600 hover:text-navy'
                }`}
              >
                Clinical ({clinicalDepts.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeptTab('admin');
                  setShowAllDepts(false);
                }}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  deptTab === 'admin' ? 'bg-navy text-white' : 'text-slate-600 hover:text-navy'
                }`}
              >
                Operations ({adminDepts.length})
              </button>
              {researchDepts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDeptTab('research');
                    setShowAllDepts(false);
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    deptTab === 'research' ? 'bg-navy text-white' : 'text-slate-600 hover:text-navy'
                  }`}
                >
                  Research ({researchDepts.length})
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            {deptTab === 'research' && onOpenResearchSuite && (
              <button
                type="button"
                onClick={() => onOpenResearchSuite('overview')}
                className="font-semibold text-navy hover:underline cursor-pointer"
              >
                Open EDC / eTMF Suite →
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenTemplates('ALL')}
              className="font-semibold text-teal-clinical hover:text-navy hover:underline cursor-pointer"
            >
              {t('dash.browseAll')}
            </button>
          </div>
        </div>

        {(() => {
          const activeList =
            deptTab === 'admin'
              ? adminDepts
              : deptTab === 'research'
                ? researchDepts
                : clinicalDepts;
          const visibleList = showAllDepts ? activeList : activeList.slice(0, 6);
          const hiddenCount = Math.max(0, activeList.length - visibleList.length);

          return (
            <div className="p-4 sm:p-5 space-y-3">
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                {visibleList.map((dept) => (
                  <button
                    key={dept.code}
                    type="button"
                    onClick={() => onOpenTemplates(dept.code)}
                    className="min-w-0 w-full group bg-white border border-slate-200 rounded-md p-3 sm:p-3.5 text-start hover:border-navy transition-colors cursor-pointer flex items-start gap-2.5"
                  >
                    <DepartmentIcon
                      code={dept.code}
                      className={`w-5 h-5 shrink-0 mt-0.5 ${getDepartmentIconColor(dept.code)}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-1.5">
                        <span className="text-xs sm:text-sm font-semibold text-navy leading-snug line-clamp-1">
                          {translateDepartmentName(dept.name, lang)}
                        </span>
                        <span dir="ltr" className="text-xs font-mono tabular-nums text-teal-clinical font-semibold shrink-0">
                          {dept.templateCount ?? 0}
                        </span>
                      </div>
                      <div dir="ltr" className="text-xs font-mono text-slate-400 mt-0.5 truncate">
                        {dept.code} · {dept.floorWing}
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div>
                  {hiddenCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setShowAllDepts(true)}
                      className="font-semibold text-navy hover:underline cursor-pointer"
                    >
                      Show all {activeList.length} departments (+{hiddenCount} more)
                    </button>
                  ) : activeList.length > 6 ? (
                    <button
                      type="button"
                      onClick={() => setShowAllDepts(false)}
                      className="font-semibold text-slate-600 hover:text-navy hover:underline cursor-pointer"
                    >
                      Show fewer
                    </button>
                  ) : (
                    <span className="tabular-nums">
                      {activeList.length} {t('dash.scopeDepartments')} · {totalTemplates.toLocaleString()} forms
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {onOpenFormSuggestions && (
                    <button
                      type="button"
                      onClick={onOpenFormSuggestions}
                      className="inline-flex items-center gap-1 hover:text-navy cursor-pointer"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>Suggest Form / Field</span>
                    </button>
                  )}
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={onOpenVerify}
                    className="hover:text-navy cursor-pointer"
                  >
                    {t('dash.verifyQr')}
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={onOpenBranding}
                    className="hover:text-navy cursor-pointer"
                  >
                    {t('dash.letterheadSeal')}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </section>
      </div>
    </div>
  );
}
