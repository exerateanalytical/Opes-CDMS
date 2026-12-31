import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  CheckSquare,
  ClipboardList,
  Code2,
  FileArchive,
  FileStack,
  FileText,
  FlaskConical,
  FolderOpen,
  History,
  Laptop,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Loader2,
  Scale,
  ScanText,
  Search,
  ShieldCheck,
  Sparkles,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {authFetch} from '../lib/firebase.ts';
import {AjaxSearchCache, HighlightText} from '../lib/search-utils.tsx';
import {translateFormTitle} from '../shared/form-languages.ts';
import type {DocumentInstance, DocumentTemplate, PatientRecord} from '../shared/types.ts';
import type {CareModuleFlagKey} from '../shared/care-modules.ts';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  patients: PatientRecord[];
  documents: DocumentInstance[];
  totalTemplates?: number;
  careFlags?: Partial<Record<CareModuleFlagKey, boolean>>;
  onNavigate: (route: string) => void;
  onOpenTemplate: (template: DocumentTemplate) => void;
  onOpenDocument: (docId: number) => void;
  onSelectPatient: (patient: PatientRecord) => void;
  onOpenVault?: () => void;
  onOpenOcrScanner?: () => void;
}

interface RemoteSearchResponse {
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
  templates: DocumentTemplate[];
  records: DocumentInstance[];
  patients: Array<{
    id: number;
    mrn: string;
    fullName: string;
    allergies: string;
    wardUnit: string;
    bedLabel: string;
  }>;
  vaultFiles: Array<{
    id: number;
    uid: string;
    title: string;
    departmentCode: string;
    patientMrn: string;
    ocrStatus: string;
  }>;
}

interface PaletteItem {
  id: string;
  group: 'Navigation' | 'Patients' | 'Records' | 'Vault Files' | 'Templates';
  title: string;
  subtitle: string;
  icon: React.ComponentType<{className?: string}>;
  action: () => void;
}

const paletteCache = new AjaxSearchCache<RemoteSearchResponse>(40, 25_000);

const NAV_COMMANDS = [
  {id: 'ocr-scan', label: 'Scan Results → Ward (OCR)', sub: 'Camera or PDF OCR scan, clinician review, save to ward & Word', icon: ScanText},
  {id: 'ward-ops', label: 'Inpatient Care Hub (Beds, SBAR, eMAR, Triage, CPOE)', sub: 'Live bed transfers, shift handovers, pharmacy eMAR, ED triage & lab tracking', icon: Building2},
  {id: 'dashboard', label: 'Overview Dashboard', sub: 'Search, KPIs, and clinical records overview', icon: LayoutDashboard},
  {id: 'ops-hub', label: 'Operations Hub', sub: 'Hospital administration, HR, finance, IT, and facilities', icon: Briefcase},
  {id: 'rcm-billing', label: 'Billing & Insurance Claims (RCM)', sub: 'Invoices, insurance claims, receipts & payment balances', icon: Briefcase},
  {id: 'hospital-book', label: 'Hospital Book Designer', sub: 'Bilingual A5 & 2×A5 printable patient booklets', icon: BookOpen},
  {id: 'templates', label: 'Templates Catalog', sub: 'Browse clinical and administrative templates', icon: ClipboardList},
  {id: 'intake-queue', label: 'Patient QR Intake Queue', sub: 'Generate waiting-room QR posters & convert submissions', icon: CheckSquare},
  {id: 'studio', label: 'Template Studio', sub: 'Create, clone, edit, and publish custom templates', icon: LayoutTemplate},
  {id: 'packets', label: 'Visit Packets Builder', sub: 'Bundle multiple forms into one combined PDF', icon: FileStack},
  {id: 'records', label: 'Clinical Records', sub: 'Active drafts, finalized charts, and bulk ZIP export', icon: FolderOpen},
  {id: 'dms-vault', label: 'DMS File Vault & OCR', sub: 'Uploaded PDFs, scanned consents, policies, and ROI', icon: FileArchive},
  {id: 'enterprise-dms', label: 'HIM Governance & Scan Queue', sub: 'Chart deficiencies, legal holds, retention, and indexing', icon: Scale},
  {id: 'compliance-hub', label: 'Compliance & Portability Hub', sub: 'Audit binders, ROI redaction, referral exchange, SLA routing, EMR bridge & packs', icon: ShieldCheck},
  {id: 'ai-studio', label: 'AI Studio (Document Governance)', sub: 'PII redaction scan, pre-sign coach, plain language, referrals, form builder & policy Q&A', icon: Sparkles},
  {id: 'desktop-app', label: 'Desktop App & 1-Year Licenses', sub: 'Download offline Electron + SQLite installer kit & manage .opeslic keys', icon: Laptop},
  {id: 'enterprise-suite', label: 'Enterprise Suite', sub: 'MFA security, workflows, physical archive, EMPI, and portals', icon: Layers},
  {id: 'research-suite', label: 'Research & Trials (EDC / eTMF)', sub: 'Clinical trials, eCRFs, DIA Zones 01–11 eTMF, SDV & CDISC exports', icon: FlaskConical},
  {id: 'vendors', label: 'Vendors & Contracts', sub: 'Suppliers, maintenance SLAs, and renewal tracking', icon: Building2},
  {id: 'queue', label: 'Review & Co-Sign Queue', sub: 'Pending approvals and attending co-signatures', icon: CheckSquare},
  {id: 'patients', label: 'Patient Profiles', sub: 'Demographics, allergies, and linked chart drawers', icon: Users},
  {id: 'analytics', label: 'Clinical Analytics', sub: 'Department volume and sign-off turnaround charts', icon: BarChart3},
  {id: 'admin-panel', label: 'Admin Control Panel', sub: 'Manage forms, users, demo logins, campuses, blog & billing', icon: ShieldCheck},
  {id: 'branding', label: 'Letterhead & Brand', sub: 'Hospital logo, watermark, seal, and user roles', icon: Building2},
  {id: 'account', label: 'My Account', sub: 'Profile credentials, signature pad, and history', icon: UserCircle},
  {id: 'verify', label: 'QR Verification', sub: 'Verify SHA-256 integrity of issued documents', icon: ShieldCheck},
  {id: 'api', label: 'API Specification', sub: 'OpenAPI 3.1 endpoints and integration guide', icon: Code2},
  {id: 'audit', label: 'Compliance Audit Log', sub: 'Search, filter, and export system events', icon: History},
];

export function CommandPalette({
  open,
  onClose,
  patients,
  documents,
  totalTemplates = 1560,
  careFlags,
  onNavigate,
  onOpenTemplate,
  onOpenDocument,
  onSelectPatient,
  onOpenVault,
  onOpenOcrScanner,
}: CommandPaletteProps) {
  const {t, primaryLang: lang, dir} = useLanguage();
  const [query, setQuery] = useState('');
  const [remote, setRemote] = useState<RemoteSearchResponse | null>(null);
  const [opsResults, setOpsResults] = useState<Array<{kind: string; id: string; title: string; subtitle: string; route: string}>>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const navLabel = (id: string, fallback: string) => {
    const map: Record<string, Parameters<typeof t>[0]> = {
      dashboard: 'ws.navDashboard',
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

  const groupLabel = (g: PaletteItem['group']) => {
    if (g === 'Navigation') return t('pal.grpNav');
    if (g === 'Patients') return t('pal.grpPatients');
    if (g === 'Records') return t('pal.grpRecords');
    if (g === 'Vault Files') return t('pal.grpVault');
    return t('pal.grpTemplates');
  };

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    setRemote(null);
    setLoadingRemote(false);
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  // Unified live AJAX search with TTL cache and AbortController cancellation
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 1) {
      setRemote(null);
      setLoadingRemote(false);
      return;
    }
    const cacheKey = trimmed.toLowerCase();
    const cached = paletteCache.get(cacheKey);
    if (cached) {
      setRemote(cached);
      setLoadingRemote(false);
      return;
    }

    const controller = new AbortController();
    setLoadingRemote(true);
    const timer = window.setTimeout(async () => {
      try {
        const [res, opsRes] = await Promise.all([
          authFetch(`/api/v1/search?q=${encodeURIComponent(trimmed)}&scope=ALL&limit=8`, {signal: controller.signal}),
          authFetch(`/api/v1/search/ops?q=${encodeURIComponent(trimmed)}`, {signal: controller.signal}).catch(() => null),
        ]);
        if (res.ok) {
          const data = (await res.json()) as RemoteSearchResponse;
          paletteCache.set(cacheKey, data);
          setRemote(data);
        }
        if (opsRes && opsRes.ok) {
          const opsData = (await opsRes.json()) as {results?: typeof opsResults};
          setOpsResults(Array.isArray(opsData.results) ? opsData.results : []);
        }
      } catch {
        // ignore abort
      } finally {
        if (!controller.signal.aborted) setLoadingRemote(false);
      }
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [];

    const isNavAllowed = (id: string) => {
      if (id === 'ward-ops') return careFlags?.careWardOpsEnabled === true;
      if (id === 'pharmacy') return careFlags?.carePharmacyEnabled === true;
      if (id === 'lab-lis') return careFlags?.careLabLisEnabled === true;
      if (id === 'schedule') return careFlags?.careScheduleEnabled === true;
      if (id === 'messaging') return careFlags?.careMessagingEnabled === true;
      if (id === 'rcm-billing') return careFlags?.careRcmBillingEnabled === true;
      return true;
    };

    const navMatches = NAV_COMMANDS.filter(
      (n) =>
        isNavAllowed(n.id) &&
        (n.id !== 'ocr-scan' || Boolean(onOpenOcrScanner)) &&
        (!q ||
          n.label.toLowerCase().includes(q) ||
          navLabel(n.id, n.label).toLowerCase().includes(q) ||
          n.sub.toLowerCase().includes(q)),
    ).slice(0, q ? 5 : 8);

    for (const n of navMatches) {
      list.push({
        id: `nav:${n.id}`,
        group: 'Navigation',
        title: navLabel(n.id, n.label),
        subtitle:
          n.id === 'templates'
            ? `${totalTemplates.toLocaleString()}`
            : n.id === 'ocr-scan'
              ? n.sub
              : '',
        icon: n.icon,
        action: () => {
          if (n.id === 'ocr-scan' && onOpenOcrScanner) {
            onOpenOcrScanner();
          } else {
            onNavigate(n.id);
          }
          onClose();
        },
      });
    }

    // Prefer live server results when a query is entered; fall back to local arrays when empty or pending
    const useRemotePatients = Boolean(q && remote);
    const patSource = useRemotePatients ? remote!.patients : patients.filter(
      (p) =>
        !q ||
        p.fullName.toLowerCase().includes(q) ||
        p.mrn.toLowerCase().includes(q) ||
        p.allergies.toLowerCase().includes(q),
    ).slice(0, q ? 5 : 4);

    for (const p of patSource) {
      const fullPatient = patients.find((x) => x.mrn === p.mrn) ?? ({
        id: p.id,
        mrn: p.mrn,
        fullName: p.fullName,
        allergies: p.allergies,
        wardUnit: p.wardUnit,
        bedLabel: p.bedLabel,
      } as PatientRecord);
      list.push({
        id: `pat:${p.id}`,
        group: 'Patients',
        title: p.fullName,
        subtitle: `${p.mrn}${p.wardUnit ? ` · ${p.wardUnit}` : ''}${p.allergies ? ` · ${p.allergies}` : ''}`,
        icon: Users,
        action: () => {
          onSelectPatient(fullPatient);
          onClose();
        },
      });
    }

    const useRemoteDocs = Boolean(q && remote);
    const recSource = useRemoteDocs ? remote!.records : documents.filter(
      (d) =>
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.uid.toLowerCase().includes(q) ||
        d.patientName.toLowerCase().includes(q) ||
        d.patientMrn.toLowerCase().includes(q),
    ).slice(0, q ? 5 : 4);

    for (const d of recSource) {
      list.push({
        id: `doc:${d.id}`,
        group: 'Records',
        title: translateFormTitle(d.title, lang),
        subtitle: `${d.uid} · ${d.patientName || t('dash.operational')} · ${d.status}`,
        icon: FileText,
        action: () => {
          onOpenDocument(d.id);
          onClose();
        },
      });
    }

    if (remote?.vaultFiles?.length) {
      for (const vf of remote.vaultFiles.slice(0, 5)) {
        list.push({
          id: `vault:${vf.id}`,
          group: 'Vault Files',
          title: vf.title,
          subtitle: `${vf.uid} · ${vf.departmentCode}${vf.patientMrn ? ` · ${vf.patientMrn}` : ''} · OCR ${vf.ocrStatus}`,
          icon: FileArchive,
          action: () => {
            if (onOpenVault) onOpenVault();
            else onNavigate('dms-vault');
            onClose();
          },
        });
      }
    }

    if (remote?.templates?.length) {
      for (const tpl of remote.templates) {
        list.push({
          id: `tpl:${tpl.code}`,
          group: 'Templates',
          title: translateFormTitle(tpl.title, lang),
          subtitle: `${tpl.code} · ${tpl.departmentCode} · ${tpl.documentType}`,
          icon: ClipboardList,
          action: () => {
            onOpenTemplate(tpl);
            onClose();
          },
        });
      }
    }

    if (q && opsResults.length > 0) {
      for (const op of opsResults.slice(0, 6)) {
        list.push({
          id: `ops:${op.id}`,
          group: 'Records',
          title: op.title,
          subtitle: `${op.kind} · ${op.subtitle}`,
          icon: FileText,
          action: () => {
            onNavigate(op.route);
            onClose();
          },
        });
      }
    }

    return list;
  }, [
    documents,
    lang,
    onClose,
    onNavigate,
    onOpenDocument,
    onOpenOcrScanner,
    onOpenTemplate,
    onOpenVault,
    opsResults,
    onSelectPatient,
    patients,
    query,
    remote,
    totalTemplates,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-cp-index="${activeIndex}"]`);
    el?.scrollIntoView({block: 'nearest'});
  }, [activeIndex, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(Math.max(items.length - 1, 0), i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].action();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, items, onClose, open]);

  if (!open) return null;

  const groups: PaletteItem['group'][] = [
    'Navigation',
    'Patients',
    'Records',
    'Vault Files',
    'Templates',
  ];

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[70] flex items-end sm:items-start justify-center bg-slate-900/35 px-0 sm:px-4 pt-0 sm:pt-[12vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mobile-sheet-enter w-full sm:max-w-xl max-h-[88dvh] sm:max-h-none flex flex-col overflow-hidden rounded-t-3xl sm:rounded-lg border-t sm:border border-slate-300 bg-white">
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-slate-300" />
        </div>
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-2.5 sm:py-3 shrink-0">
          <Search className="h-5 w-5 sm:h-4 sm:w-4 text-navy shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('pal.placeholder')}
            autoComplete="off"
            spellCheck={false}
            className="flex-1 min-h-[40px] sm:min-h-0 bg-transparent text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none"
          />
          {loadingRemote && <Loader2 className="h-4 w-4 animate-spin text-navy shrink-0" />}
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setRemote(null);
                inputRef.current?.focus();
              }}
              aria-label={t('sig.clear')}
              className="inline-flex items-center justify-center w-10 h-10 sm:w-auto sm:h-auto rounded-xl sm:rounded p-1 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-slate-500" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t('nav.closeMenu')}
            className="inline-flex items-center justify-center w-10 h-10 sm:w-auto sm:h-auto rounded-xl sm:rounded p-1 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4 text-navy" />
          </button>
        </div>

        {/* Progress line during active AJAX request */}
        <div className="h-0.5 w-full bg-slate-100 overflow-hidden shrink-0">
          {loadingRemote && <div className="h-full w-full bg-navy/35 transition-opacity" />}
        </div>

        <div ref={listRef} className="flex-1 max-h-[64dvh] sm:max-h-[58vh] overflow-y-auto overscroll-contain p-2">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              {loadingRemote ? t('dash.searchingRepo') : t('pal.empty')}
            </div>
          ) : (
            groups.map((groupName) => {
              const groupItems = items.filter((item) => item.group === groupName);
              if (groupItems.length === 0) return null;
              return (
                <div key={groupName} className="mb-2 last:mb-0">
                  <div className="px-3 sm:px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold text-slate-400">
                    {groupLabel(groupName)}
                  </div>
                  {groupItems.map((item) => {
                    const globalIdx = items.indexOf(item);
                    const active = globalIdx === activeIndex;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        data-cp-index={globalIdx}
                        type="button"
                        onMouseEnter={() => setActiveIndex(globalIdx)}
                        onClick={item.action}
                        className={`flex w-full min-h-[48px] sm:min-h-0 items-center justify-between gap-3 rounded-xl sm:rounded-md px-3 py-2.5 sm:py-2 text-start transition-colors active:scale-[0.99] cursor-pointer ${
                          active ? 'bg-navy text-white' : 'text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 sm:gap-2.5 min-w-0">
                          <Icon
                            className={`h-[18px] w-[18px] sm:h-4 sm:w-4 shrink-0 ${active ? 'text-white' : 'text-navy'}`}
                          />
                          <div className="min-w-0">
                            <div className={`truncate text-sm sm:text-xs font-semibold ${active ? 'text-white' : 'text-navy'}`}>
                              <HighlightText text={item.title} query={query} inverted={active} />
                            </div>
                            {item.subtitle && (
                              <div className={`truncate text-xs ${active ? 'text-slate-200' : 'text-slate-500'}`} dir="ltr">
                                <HighlightText text={item.subtitle} query={query} inverted={active} />
                              </div>
                            )}
                          </div>
                        </div>
                        <ArrowRight className={`h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0 rtl:rotate-180 ${active ? 'text-white' : 'text-slate-300'}`} />
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:pb-2 text-xs font-mono text-slate-500 shrink-0">
          <span className="hidden sm:inline">{t('pal.footer')}</span>
          <span className="sm:hidden font-sans text-slate-500">{t('search.quickJump')}</span>
          <span className="tabular-nums">
            {query.trim() && remote
              ? t('pal.matches', {count: remote.counts.total.toLocaleString()})
              : t('search.quickJump')}
          </span>
        </div>
      </div>
    </div>
  );
}
