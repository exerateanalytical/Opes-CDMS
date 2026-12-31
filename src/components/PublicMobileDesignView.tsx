import {useState} from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  BookOpen,
  BookText,
  Briefcase,
  Building2,
  Check,
  CheckSquare,
  ChevronRight,
  ClipboardList,
  Code2,
  Compass,
  CreditCard,
  Download,
  FileArchive,
  FileSignature,
  FileStack,
  FileText,
  FlaskConical,
  FolderOpen,
  Globe,
  History,
  Home,
  KeyRound,
  Languages,
  Layers,
  LayoutTemplate,
  Lock,
  LogOut,
  Menu,
  Newspaper,
  Printer,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  ShieldCheck,
  Smartphone,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import type {HospitalBranding} from '../shared/types.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {PublicChrome} from './PublicChrome.tsx';
import {AppSplashScreen} from './AppSplashScreen.tsx';
import {MobileDesignLanguageSheet} from './mobile-design/MobileDesignLanguageSheet.tsx';
import {
  MobileDesignExtraSheet,
  renderExtraScreenBody,
} from './mobile-design/MobileDesignExtraScreens.tsx';
import {
  ALL_SCREENS,
  CAMPUS_OPTIONS,
  DEVICES,
  DRAWER_GROUPS,
  GROUP_META,
  ROLE_TABS,
  TOUCH_SPECS,
  TYPE_SPECS,
  type DeviceKey,
  type MobileRoleMode,
  type PageGroupKey,
  type ScreenKey,
} from './mobile-design/mobile-design-types.ts';

interface PublicMobileDesignViewProps {
  branding?: HospitalBranding;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
}

function FlatListRow({
  title,
  meta,
  right,
  onClick,
  icon: Icon,
}: {
  title: string;
  meta?: string;
  right?: string;
  onClick?: () => void;
  icon?: typeof FileText;
}) {
  const inner = (
    <div className="flex items-center justify-between gap-3 w-full min-w-0">
      <div className="flex items-center gap-3 min-w-0">
        {Icon && <Icon className="w-[18px] h-[18px] text-navy shrink-0" />}
        <div className="min-w-0 text-start">
          <div className="text-[14px] font-semibold text-navy truncate">{title}</div>
          {meta && <div className="text-[12px] text-slate-500 truncate">{meta}</div>}
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {right && (
          <span className="text-[11px] font-mono text-slate-600 border border-slate-200 bg-slate-50 px-1.5 py-0.5 rounded">
            {right}
          </span>
        )}
        {onClick && <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180" />}
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full min-h-[52px] px-3 py-2.5 bg-white border border-slate-200 rounded-lg flex items-center hover:bg-slate-50 cursor-pointer"
      >
        {inner}
      </button>
    );
  }
  return (
    <div className="w-full min-h-[52px] px-3 py-2.5 bg-white border border-slate-200 rounded-lg flex items-center">
      {inner}
    </div>
  );
}

/**
 * Interactive Mobile App Design Showcase & Live Phone Preview (/mobile-design).
 * Pure flat clinical monochrome layout: zero color fields, zero glowing effects.
 * Includes every OPES CDMS page reachable via the hamburger drawer (Home & How-To pinned at top).
 */
export function PublicMobileDesignView({
  branding,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
}: PublicMobileDesignViewProps) {
  const {primaryLang, secondaryLang, setLanguagePair, t, tClinical, dir} = useLanguage();
  const [deviceKey, setDeviceKey] = useState<DeviceKey>('standard');
  const [roleMode, setRoleMode] = useState<MobileRoleMode>('clinician');
  const [activeCampus, setActiveCampus] = useState<string>('main');
  const [activeGroup, setActiveGroup] = useState<PageGroupKey>('workspace');
  const [screen, setScreen] = useState<ScreenKey>('home');
  const [history, setHistory] = useState<ScreenKey[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [langSheetOpen, setLangSheetOpen] = useState(false);
  const [searchSheetOpen, setSearchSheetOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifSheetOpen, setNotifSheetOpen] = useState(false);
  const [qrSheetOpen, setQrSheetOpen] = useState(false);
  const [queueFilter, setQueueFilter] = useState<'all' | 'overdue' | 'stat'>('all');
  const [selectedQueueIds, setSelectedQueueIds] = useState<number[]>([1, 2]);
  const [reqPriority, setReqPriority] = useState<'ROUTINE' | 'URGENT' | 'STAT'>('URGENT');
  const [reqCodes, setReqCodes] = useState<string[]>(['LAB-CBC', 'LAB-CMP', 'RAD-CXR']);
  const [cosignMethod, setCosignMethod] = useState<'PIN' | 'ESIG'>('PIN');
  const [cosignAttested, setCosignAttested] = useState(true);
  const [replaySplash, setReplaySplash] = useState(false);
  const [textScale, setTextScale] = useState<'16px' | '19px' | '20px'>('16px');
  const [showRulers, setShowRulers] = useState(false);
  const [formNote, setFormNote] = useState('Follow-up assessment completed. Vitals within baseline.');

  const device = DEVICES.find((d) => d.key === deviceKey) ?? DEVICES[1];
  const currentMeta = ALL_SCREENS.find((s) => s.key === screen) ?? ALL_SCREENS[0];
  const stickyBudgetPct = ((52 + 58) / device.height) * 100;
  const showBack = screen !== 'home' && screen !== 'public' && !currentMeta.isSheet;
  const isPublicMode = roleMode === 'public' || Boolean(currentMeta.isPublic);

  const switchScreen = (next: ScreenKey) => {
    const meta = ALL_SCREENS.find((s) => s.key === next);
    if (meta) {
      setActiveGroup(meta.group);
      if (meta.isPublic) setRoleMode('public');
      else if (roleMode === 'public') setRoleMode('clinician');
    }
    if (next !== screen) {
      if (next === 'home' || next === 'public') {
        setHistory([]);
      } else {
        setHistory((prev) => [...prev.slice(-10), screen]);
      }
    }
    setScreen(next);
    setDrawerOpen(false);
    setLangSheetOpen(false);
    setSearchSheetOpen(false);
    setNotifSheetOpen(false);
    setQrSheetOpen(false);
  };

  const goBack = () => {
    const prev = history[history.length - 1];
    if (prev) {
      setHistory((h) => h.slice(0, -1));
      const meta = ALL_SCREENS.find((s) => s.key === prev);
      if (meta) setActiveGroup(meta.group);
      setScreen(prev);
    } else {
      switchScreen(isPublicMode ? 'public' : 'home');
    }
  };

  const toggleQueueId = (id: number) => {
    setSelectedQueueIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleReqCode = (code: string) => {
    setReqCodes((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code],
    );
  };

  const queueItems = [
    {id: 1, title: 'Chest Pain Discharge Summary', patient: 'Sara Al-Mansoor', mrn: 'MRN-00482', status: 'OVERDUE', tag: 'overdue'},
    {id: 2, title: 'CBC + Troponin Requisition', patient: 'Omar Haddad', mrn: 'MRN-00914', status: 'STAT', tag: 'stat'},
    {id: 3, title: 'Surgical Consent — Lap Chole', patient: 'Lina Darwish', mrn: 'MRN-01022', status: 'PENDING', tag: 'all'},
    {id: 4, title: 'Pediatric Fever Triage Note', patient: 'Yusuf Kareem', mrn: 'MRN-01105', status: 'PENDING', tag: 'all'},
  ].filter((item) => queueFilter === 'all' || item.tag === queueFilter);

  const drawerGroups = DRAWER_GROUPS;

  const isBottomActive = (key: 'home' | 'forms' | 'patients' | 'records') => {
    if (key === 'home') return screen === 'home' || screen === 'public';
    if (key === 'forms') return screen === 'forms' || screen === 'editor';
    if (key === 'patients') return screen === 'patients' || screen === 'launcher';
    return screen === 'records' || screen === 'dms-vault' || screen === 'packets';
  };

  const renderScreenBody = () => {
    switch (screen) {
      case 'home':
        // Strict 4-button mobile Home
        return (
          <div className="flex flex-col justify-center min-h-full px-4 py-6">
            <div className="grid grid-cols-2 gap-3">
              {[
                {label: 'Forms', sub: 'Catalog & start', icon: ClipboardList, target: 'forms' as ScreenKey},
                {label: 'Patients', sub: 'Directory & chart', icon: Users, target: 'patients' as ScreenKey},
                {label: 'Queue', sub: '4 pending', icon: CheckSquare, target: 'queue' as ScreenKey},
                {label: 'Records', sub: 'Signed & drafts', icon: FolderOpen, target: 'records' as ScreenKey},
              ].map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => switchScreen(btn.target)}
                    className="min-h-[112px] p-4 rounded-xl bg-white border border-slate-200 flex flex-col items-start justify-between text-start hover:border-navy hover:bg-slate-50 cursor-pointer"
                  >
                    <Icon className="w-5 h-5 text-navy" />
                    <div>
                      <div className="text-[16px] font-semibold text-navy leading-tight">{btn.label}</div>
                      <div className="text-[12px] text-slate-500 mt-0.5">{btn.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );

      case 'how-to':
        return (
          <div className="p-4 space-y-2.5">
            <div className="pb-1">
              <h2 className="text-[18px] font-bold text-navy">How-To Playbooks</h2>
              <p className="text-[13px] text-slate-500">Step-by-step clinical and print workflows</p>
            </div>
            {[
              {title: 'Start a form from a patient chart', meta: '3 steps · Clinician', target: 'launcher' as ScreenKey},
              {title: 'Bulk co-sign & lock review queue', meta: '4 steps · Attending', target: 'cosign' as ScreenKey},
              {title: 'Print batch lab requisition packet', meta: '3 steps · QR cover sheet', target: 'requisition' as ScreenKey},
              {title: 'Verify a signed document by QR', meta: '2 steps · Public & Staff', target: 'verify' as ScreenKey},
              {title: 'Archive scanned intake PDFs', meta: '4 steps · HIM Records', target: 'intake-queue' as ScreenKey},
            ].map((item) => (
              <FlatListRow
                key={item.title}
                title={item.title}
                meta={item.meta}
                icon={Compass}
                onClick={() => switchScreen(item.target)}
              />
            ))}
          </div>
        );

      case 'forms':
        return (
          <div className="p-4 space-y-3">
            <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 h-11 bg-white">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-[14px] text-slate-400">Search clinical templates…</span>
            </div>
            <div className="space-y-2">
              {[
                {title: 'Admission History & Physical', meta: 'Internal Medicine · v4.2', right: 'A4'},
                {title: 'Surgical Informed Consent', meta: 'General Surgery · v3.8', right: 'A4'},
                {title: 'Diagnostic Lab Requisition', meta: 'Laboratory · v2.5', right: 'A5'},
                {title: 'Emergency Triage Note', meta: 'Emergency Dept · v5.1', right: 'A4'},
                {title: 'Discharge Summary Sheet', meta: 'All Wards · v4.0', right: 'A4'},
              ].map((t) => (
                <FlatListRow
                  key={t.title}
                  title={t.title}
                  meta={t.meta}
                  right={t.right}
                  icon={FileText}
                  onClick={() => switchScreen('editor')}
                />
              ))}
            </div>
          </div>
        );

      case 'editor':
        return (
          <div className="p-4 space-y-3">
            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-navy truncate">Sara Al-Mansoor</div>
                <div className="text-[12px] font-mono text-slate-500">MRN-00482 · Ward 4B</div>
              </div>
              <span className="text-[11px] font-semibold text-slate-700 border border-slate-300 bg-white px-2 py-0.5 rounded">
                DRAFT
              </span>
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-slate-700">Clinical Summary</label>
              <textarea
                value={formNote}
                onChange={(e) => setFormNote(e.target.value)}
                rows={5}
                className="w-full rounded-lg border border-slate-200 p-3 text-[16px] text-slate-900 bg-white focus:border-navy focus:outline-none"
              />
            </div>
            <div className="tab-strip flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {([
                ['voice-dictation', 'Voice'],
                ['safety-hud', 'Safety'],
                ['terminology', 'ICD/LOINC'],
                ['macros', 'Macros'],
                ['bilingual-pair', 'Bilingual'],
                ['signature-pad', 'Signature'],
                ['collab-drawer', 'Comments'],
                ['thermal-label', 'ZPL Label'],
                ['dicom-study', 'DICOM'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => switchScreen(key)}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-[12px] font-medium text-navy hover:border-navy whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => switchScreen('cosign')}
                className="h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer"
              >
                Sign &amp; Lock
              </button>
              <button
                type="button"
                onClick={() => switchScreen('requisition')}
                className="h-11 rounded-lg border border-slate-300 bg-white text-navy text-[14px] font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                Print Packet
              </button>
            </div>
          </div>
        );

      case 'patients':
        return (
          <div className="p-4 space-y-3">
            <button
              type="button"
              onClick={() => switchScreen('launcher')}
              className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer"
            >
              Open Patient-to-Chart Launcher
            </button>
            <div className="space-y-2">
              {[
                {title: 'Sara Al-Mansoor', meta: 'MRN-00482 · F · 42y · Cardiology'},
                {title: 'Omar Haddad', meta: 'MRN-00914 · M · 61y · Emergency'},
                {title: 'Lina Darwish', meta: 'MRN-01022 · F · 34y · Surgery'},
                {title: 'Yusuf Kareem', meta: 'MRN-01105 · M · 7y · Pediatrics'},
              ].map((p) => (
                <FlatListRow
                  key={p.meta}
                  title={p.title}
                  meta={p.meta}
                  icon={Users}
                  onClick={() => switchScreen('launcher')}
                />
              ))}
            </div>
          </div>
        );

      case 'queue':
        return (
          <div className="p-4 space-y-3">
            <div className="flex items-center gap-1.5">
              {(['all', 'overdue', 'stat'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setQueueFilter(f)}
                  className={`h-9 px-3 rounded-lg text-[12px] font-semibold border cursor-pointer capitalize ${
                    queueFilter === f
                      ? 'bg-navy text-white border-navy'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              {queueItems.map((item) => {
                const checked = selectedQueueIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleQueueId(item.id)}
                    className={`w-full p-3 rounded-lg border text-start flex items-start gap-3 cursor-pointer ${
                      checked ? 'border-navy bg-slate-50' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                        checked ? 'bg-navy border-navy text-white' : 'border-slate-300 bg-white'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-semibold text-navy truncate">{item.title}</span>
                        <span className="text-[11px] font-mono border border-slate-300 px-1.5 py-0.5 rounded text-slate-700 shrink-0">
                          {item.status}
                        </span>
                      </div>
                      <div className="text-[12px] text-slate-500 mt-0.5">
                        {item.patient} · {item.mrn}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => switchScreen('cosign')}
                className="h-11 rounded-lg bg-navy text-white text-[13px] font-semibold cursor-pointer"
              >
                Bulk Co-Sign ({selectedQueueIds.length})
              </button>
              <button
                type="button"
                onClick={() => switchScreen('requisition')}
                className="h-11 rounded-lg border border-slate-300 bg-white text-navy text-[13px] font-semibold cursor-pointer"
              >
                Batch Req Packet
              </button>
            </div>
          </div>
        );

      case 'records':
        return (
          <div className="p-4 space-y-2.5">
            {[
              {title: 'Discharge Summary · #DS-4491', meta: 'Sara Al-Mansoor · Today 09:12', right: 'FINAL'},
              {title: 'Lab Requisition Packet · #REQ-118', meta: 'Omar Haddad · Today 08:40', right: 'PRINTED'},
              {title: 'Surgical Consent · #SC-8820', meta: 'Lina Darwish · Yesterday', right: 'IN REVIEW'},
              {title: 'Pediatric Note · #PN-2319', meta: 'Yusuf Kareem · Yesterday', right: 'DRAFT'},
            ].map((r) => (
              <FlatListRow
                key={r.title}
                title={r.title}
                meta={r.meta}
                right={r.right}
                icon={FolderOpen}
                onClick={() => switchScreen('editor')}
              />
            ))}
          </div>
        );

      case 'dms-vault':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Cardiology Echo PDF" meta="2.4 MB · Verified SHA-256" right="PDF" icon={FileArchive} />
            <FlatListRow title="Signed Consent Scan" meta="840 KB · Linked MRN-01022" right="PDF" icon={FileArchive} />
            <FlatListRow title="External Referral Packet" meta="1.9 MB · Intake Vault" right="PDF" icon={FileArchive} />
          </div>
        );

      case 'intake-queue':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="QR-99214 · Outpt Intake" meta="Scanned 12m ago · Waiting match" right="NEW" icon={QrCode} />
            <FlatListRow title="QR-99210 · Consent Form" meta="Scanned 28m ago · OCR ready" right="OCR" icon={QrCode} />
            <FlatListRow title="QR-99198 · Lab Slip" meta="Matched MRN-00914" right="INDEXED" icon={QrCode} />
          </div>
        );

      case 'packets':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Admission Packet (6 forms)" meta="Cover QR + consent + H&P + orders" icon={FileStack} onClick={() => switchScreen('requisition')} />
            <FlatListRow title="Diagnostic Req Packet (3)" meta="CBC, CMP, Chest X-Ray" icon={FileStack} onClick={() => switchScreen('requisition')} />
            <FlatListRow title="Discharge Packet (4 forms)" meta="Summary, Rx, follow-up, sick note" icon={FileStack} />
          </div>
        );

      case 'studio':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Admission H&P Builder" meta="18 sections · A4 Portrait" right="v4.2" icon={LayoutTemplate} />
            <FlatListRow title="Custom Consent Template" meta="6 signature blocks" right="DRAFT" icon={LayoutTemplate} />
            <FlatListRow title="Lab Order Grid" meta="LOINC mapped checkboxes" right="v2.5" icon={LayoutTemplate} />
          </div>
        );

      case 'hospital-book':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Clinical Forms Directory" meta="Printable master catalog" icon={BookText} />
            <FlatListRow title="Department Print Specs" meta="A4 / A5 margins & seals" icon={BookText} />
            <FlatListRow title="Escalation & Sign-Off Rules" meta="Co-signature SLA policy" icon={BookText} />
          </div>
        );

      case 'ops-hub':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Billing & Claims (RCM)" meta="Pre-bill packet checks" icon={CreditCard} onClick={() => switchScreen('rcm-billing')} />
            <FlatListRow title="Vendor Contracts" meta="14 active hospital vendors" icon={FileSignature} onClick={() => switchScreen('vendors')} />
            <FlatListRow title="HIM Governance" meta="Deficiency tracking & capture" icon={Layers} onClick={() => switchScreen('enterprise-dms')} />
            <FlatListRow title="Clinical Analytics" meta="Turnaround & lock rates" icon={BarChart3} onClick={() => switchScreen('analytics')} />
          </div>
        );

      case 'rcm-billing':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Ready for Submission" meta="18 complete signed packets" right="18" icon={CreditCard} />
            <FlatListRow title="Missing Co-Signature" meta="4 claims held pending lock" right="4" icon={CreditCard} />
            <FlatListRow title="Exported Batch #2026-12" meta="Verified archive sealed" right="SENT" icon={CreditCard} />
          </div>
        );

      case 'vendors':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Apex Imaging Systems" meta="Renewal in 45 days" right="ACTIVE" icon={FileSignature} />
            <FlatListRow title="Central Lab Reagents Ltd" meta="Signed master agreement" right="ACTIVE" icon={FileSignature} />
          </div>
        );

      case 'enterprise-dms':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Capture Queue" meta="7 paper forms awaiting OCR" right="7" icon={ScanLine} />
            <FlatListRow title="Chart Deficiencies" meta="3 missing attending signatures" right="3" icon={Layers} />
            <FlatListRow title="Retention Policies" meta="10-year clinical archive rules" right="OK" icon={ShieldCheck} />
          </div>
        );

      case 'enterprise-suite':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="SAML / OIDC Single Sign-On" meta="Directory sync enabled" right="ON" icon={KeyRound} />
            <FlatListRow title="Multi-Campus Scoping" meta="3 active hospital campuses" right="3" icon={Building2} />
            <FlatListRow title="API Keys & Webhooks" meta="Scoped read/write tokens" icon={Code2} onClick={() => switchScreen('api')} />
          </div>
        );

      case 'research-suite':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Cardio Trial · EDC Cases" meta="42 enrolled subjects" right="OPEN" icon={FlaskConical} />
            <FlatListRow title="eTMF Regulatory Binder" meta="Zone 1–11 indexed docs" right="READY" icon={FolderOpen} />
            <FlatListRow title="CRA Monitor Queries" meta="2 open clarifications" right="2" icon={CheckSquare} />
          </div>
        );

      case 'analytics':
        return (
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {k: 'Signed Today', v: '128'},
                {k: 'Median Sign Time', v: '14m'},
                {k: 'Queue Backlog', v: '4'},
                {k: 'QR Verified', v: '99.4%'},
              ].map((m) => (
                <div key={m.k} className="p-3 rounded-lg border border-slate-200 bg-white">
                  <div className="text-[11px] text-slate-500">{m.k}</div>
                  <div className="text-[20px] font-bold font-mono text-navy mt-1 tabular-nums">{m.v}</div>
                </div>
              ))}
            </div>
            <FlatListRow title="Export Weekly Summary PDF" meta="Department throughput breakdown" icon={Download} />
          </div>
        );

      case 'audit':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="BULK_COSIGN · 2 docs" meta="Dr. Nadia · 09:38 · SHA-256" right="OK" icon={History} />
            <FlatListRow title="REQ_PACKET_PDF · #118" meta="Dr. Nadia · 09:14 · QR sealed" right="OK" icon={History} />
            <FlatListRow title="RECORD_LOCKED · #DS-4491" meta="Dr. Tariq · 08:52 · Verified" right="OK" icon={History} />
          </div>
        );

      case 'verify':
        return (
          <div className="p-4 space-y-3">
            <div className="border border-slate-200 rounded-xl p-5 bg-slate-50 flex flex-col items-center text-center gap-2">
              <QrCode className="w-12 h-12 text-navy" />
              <div className="text-[15px] font-semibold text-navy">Verify Document Seal</div>
              <p className="text-[12px] text-slate-500">Enter a document UID or scan the cover QR code.</p>
            </div>
            <input
              type="text"
              readOnly
              value="OPES-2026-REQ-00118"
              className="w-full h-11 px-3 rounded-lg border border-slate-200 text-[16px] font-mono text-navy bg-white"
            />
            <button
              type="button"
              onClick={() => switchScreen('qr-verify-modal')}
              className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer"
            >
              Verify Authenticity
            </button>
          </div>
        );

      case 'branding':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Hospital Name" meta={branding?.hospitalName || 'OPES CDMS'} icon={Building2} />
            <FlatListRow title="Official Letterhead Seal" meta="High-contrast monochrome SVG" icon={ShieldCheck} />
            <FlatListRow title="Footer Legal Disclaimer" meta="Shown on A4/A5 printouts" icon={FileText} />
          </div>
        );

      case 'account':
        return (
          <div className="p-4 space-y-3">
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-[15px] font-semibold text-navy">Dr. Nadia Khoury</div>
              <div className="text-[12px] text-slate-500">Attending Physician · Internal Medicine</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 bg-white space-y-2">
              <div className="text-[12px] font-semibold text-slate-700">Reading Size</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['16px', '19px', '20px'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setTextScale(sz)}
                    className={`h-9 rounded-md border text-[12px] font-semibold cursor-pointer ${
                      textScale === sz ? 'bg-navy text-white border-navy' : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
            <FlatListRow title="Co-Sign PIN & E-Signature" meta="Configured · Last rotated 18d ago" icon={Lock} onClick={() => switchScreen('signature-pad')} />
            <FlatListRow title="Ward PIN Switch" meta="Fast bedside handoff between clinicians" icon={KeyRound} onClick={() => switchScreen('pin-switch')} />
            <FlatListRow title="Language & Bilingual Pair" meta={`${primaryLang.toUpperCase()}${secondaryLang ? ` + ${secondaryLang.toUpperCase()}` : ''} · 20 languages`} icon={Languages} onClick={() => setLangSheetOpen(true)} />
            <FlatListRow title="Offline Sync & Conflicts" meta="2 local drafts ready to sync" icon={RefreshCw} onClick={() => switchScreen('offline-sync')} />
            <FlatListRow title="Install App (PWA)" meta="Add to home screen for bedside use" icon={Smartphone} onClick={() => switchScreen('pwa-install')} />
            <button
              type="button"
              onClick={() => switchScreen('login')}
              className="w-full h-11 rounded-lg border border-slate-300 bg-white text-navy text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        );

      case 'admin-panel':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Users & Clinical Roles" meta="48 active clinicians & staff" right="48" icon={Users} />
            <FlatListRow title="Campus Configuration" meta="Manage departments & printers" right="3" icon={Building2} />
            <FlatListRow title="Security & Session Policy" meta="PIN lock & idle timeout" right="STRICT" icon={ShieldCheck} />
          </div>
        );

      case 'public':
        // Strict 4-button Public Mobile Home
        return (
          <div className="flex flex-col justify-center min-h-full px-4 py-6 space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-[22px] font-bold text-navy leading-tight">
                {branding?.hospitalName || 'OPES CDMS'}
              </h2>
              <p className="text-[14px] text-slate-600">
                Clinical forms, printable packets, and QR document verification.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                {label: 'How-To', sub: 'Playbooks', icon: Compass, target: 'how-to' as ScreenKey},
                {label: 'Forms', sub: 'Directory', icon: FileText, target: 'departments' as ScreenKey},
                {label: 'Verify QR', sub: 'Check seal', icon: QrCode, target: 'verify' as ScreenKey},
                {label: 'Sign In', sub: 'Staff access', icon: UserCircle, target: 'home' as ScreenKey},
              ].map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => switchScreen(btn.target)}
                    className="min-h-[108px] p-4 rounded-xl bg-white border border-slate-200 flex flex-col items-start justify-between text-start hover:border-navy hover:bg-slate-50 cursor-pointer"
                  >
                    <Icon className="w-5 h-5 text-navy" />
                    <div>
                      <div className="text-[15px] font-semibold text-navy">{btn.label}</div>
                      <div className="text-[12px] text-slate-500">{btn.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );

      case 'departments':
        return (
          <div className="p-4 space-y-2.5">
            {['Emergency Medicine', 'Internal Medicine', 'General Surgery', 'Cardiology', 'Pediatrics', 'Obstetrics & Gyn'].map((d) => (
              <FlatListRow key={d} title={d} meta="Standardized A4/A5 clinical templates" icon={Building2} onClick={() => switchScreen('forms')} />
            ))}
          </div>
        );

      case 'categories':
        return (
          <div className="p-4 space-y-2.5">
            {['Admission & Triage', 'Informed Consents', 'Lab & Imaging Requisitions', 'Operative Notes', 'Discharge Summaries'].map((c) => (
              <FlatListRow key={c} title={c} meta="Browse master form group" icon={Layers} onClick={() => switchScreen('forms')} />
            ))}
          </div>
        );

      case 'docs':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Ch. 1 · Architecture Overview" meta="Pure CDMS workflow model" icon={BookOpen} />
            <FlatListRow title="Ch. 4 · Bulk Co-Signature" meta="Attending PIN & lock sealing" icon={BookOpen} />
            <FlatListRow title="Ch. 7 · Batch Requisition PDFs" meta="QR cover sheets & routing" icon={BookOpen} />
            <FlatListRow title="Ch. 12 · Verification API" meta="SHA-256 public verification" icon={BookOpen} />
          </div>
        );

      case 'pricing':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Clinic" meta="Single facility · core forms" right="TIER 1" icon={CreditCard} />
            <FlatListRow title="Hospital" meta="Multi-department · packets & queue" right="TIER 2" icon={CreditCard} />
            <FlatListRow title="Enterprise" meta="Multi-campus · SSO & API" right="CUSTOM" icon={CreditCard} />
          </div>
        );

      case 'blog':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Cutting co-sign backlog safely" meta="Workflow Guide · 4 min read" icon={Newspaper} />
            <FlatListRow title="QR cover sheets for lab handoffs" meta="Print Operations · 3 min read" icon={Newspaper} />
            <FlatListRow title="CDMS vs. EMR scope boundaries" meta="Clinical Governance · 5 min read" icon={Newspaper} />
          </div>
        );

      case 'api':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="GET /api/templates" meta="Catalog & schema lookup" right="REST" icon={Code2} />
            <FlatListRow title="POST /api/documents" meta="Create draft from EMR" right="REST" icon={Code2} />
            <FlatListRow title="GET /api/verify/:uid" meta="Public QR authenticity check" right="JSON" icon={Code2} />
          </div>
        );

      case 'patient-portal':
        return (
          <div className="p-4 space-y-2.5">
            <FlatListRow title="Released Visit Summaries" meta="Signed & QR-verified PDFs" icon={FileText} />
            <FlatListRow title="Lab Requisition Slips" meta="Show barcode at collection desk" icon={QrCode} />
            <FlatListRow title="Signed Consent Copies" meta="Download personal archive" icon={Download} />
          </div>
        );

      case 'launcher':
      case 'requisition':
      case 'cosign':
      case 'pin-switch':
      case 'command-palette':
      case 'voice-dictation':
      case 'safety-hud':
      case 'terminology':
      case 'macros':
      case 'bilingual-pair':
      case 'signature-pad':
      case 'pdf-studio':
      case 'form-preview':
      case 'qr-verify-modal':
      case 'version-diff':
      case 'collab-drawer':
      case 'delivery':
      case 'lifecycle-action':
      case 'suggestions':
      case 'import-doc':
      case 'csv-import':
      case 'thermal-label':
      case 'dicom-study':
      case 'pwa-install':
        // Underlying home screen behind the slide-up sheet
        return (
          <div className="flex flex-col justify-center min-h-full px-4 py-6 opacity-40">
            <div className="grid grid-cols-2 gap-3">
              {[t('ws.tabForms'), t('ws.tabPatients'), t('ws.tabQueue'), t('ws.tabRecords')].map((label) => (
                <div
                  key={label}
                  className="min-h-[112px] p-4 rounded-xl bg-white border border-slate-200 flex items-end"
                >
                  <span className="text-[16px] font-semibold text-navy">{label}</span>
                </div>
              ))}
            </div>
          </div>
        );

      default:
        return renderExtraScreenBody({
          screen,
          switchScreen,
          t,
          tClinical,
          primaryLang,
          secondaryLang,
          setLanguagePair,
        });
    }
  };

  return (
    <PublicChrome
      active="mobile-design"
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-10 space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="space-y-1.5 max-w-2xl">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
              Back to home
            </button>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-navy">
              Mobile App Design — All Native Pages
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Flat monochrome layout with zero color fields and zero glow effects. Home shows only 4
              buttons, How-To sits at the top of the hamburger menu, and every OPES CDMS page is
              interactive inside the phone frame.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200">
              {DEVICES.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setDeviceKey(d.key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    deviceKey === d.key
                      ? 'bg-white text-navy border border-slate-200'
                      : 'text-slate-600 hover:text-navy border border-transparent'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setLangSheetOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-navy hover:border-navy whitespace-nowrap cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-navy" />
              <span>
                {primaryLang.toUpperCase()}
                {secondaryLang ? `+${secondaryLang.toUpperCase()}` : ''}
                {dir === 'rtl' ? ' · RTL' : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowRulers((v) => !v)}
              className={`px-3 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                showRulers
                  ? 'border-navy bg-navy text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-navy'
              }`}
            >
              {showRulers ? 'Hide Measurements' : 'Show Measurements'}
            </button>
          </div>
        </div>

        {/* Role Bottom-Bar Switcher (Clinician / Admin / Operations / Public) */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Bottom Bar Role:</span>
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200">
            {ROLE_TABS.map((rt) => (
              <button
                key={rt.key}
                type="button"
                onClick={() => {
                  setRoleMode(rt.key);
                  if (rt.key === 'public') switchScreen('public');
                  else if (rt.key === 'admin') switchScreen('admin-panel');
                  else if (rt.key === 'ops') switchScreen('ops-hub');
                  else switchScreen('home');
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  roleMode === rt.key
                    ? 'bg-white text-navy border border-slate-200'
                    : 'text-slate-600 hover:text-navy border border-transparent'
                }`}
              >
                {rt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Group tabs + Page pills covering ALL pages */}
        <div className="space-y-2.5">
          <div className="tab-strip flex items-center gap-1.5 overflow-x-auto pb-1">
            {GROUP_META.map((g) => {
              const count = ALL_SCREENS.filter((s) => s.group === g.key).length;
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => {
                    setActiveGroup(g.key);
                    const first = ALL_SCREENS.find((s) => s.group === g.key);
                    if (first) switchScreen(first.key);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap border cursor-pointer ${
                    activeGroup === g.key
                      ? 'border-navy bg-navy text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-navy'
                  }`}
                >
                  {g.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="tab-strip flex items-center gap-1.5 overflow-x-auto pb-1">
            {ALL_SCREENS.filter((s) => s.group === activeGroup).map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => switchScreen(s.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 border cursor-pointer ${
                  screen === s.key
                    ? 'border-navy bg-slate-100 text-navy font-semibold'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-navy hover:text-navy'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Main Split: Interactive Phone Frame + Specs */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
          {/* Interactive Phone Frame */}
          <div className="xl:col-span-6 flex flex-col items-center">
            <div className="mb-3 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
              <Smartphone className="w-3.5 h-3.5 text-navy" />
              <span>{device.width} × {device.height} px</span>
              <span aria-hidden="true">·</span>
              <span>{device.note}</span>
              <span aria-hidden="true">·</span>
              <span>Chrome: 110px ({stickyBudgetPct.toFixed(1)}%)</span>
            </div>

            <div className="relative w-full overflow-x-auto py-2">
              <div
                className="relative mx-auto rounded-[42px] bg-slate-900 p-2.5 border border-slate-800 shrink-0 transition-[width] duration-200"
                style={{width: device.width + 20}}
              >
                <div
                  dir={dir}
                  className="relative rounded-[32px] bg-white overflow-hidden flex flex-col"
                  style={{width: device.width, height: Math.min(device.height, 740)}}
                >
                  {/* Simulated Status Bar */}
                  <div className="h-9 px-6 pt-1 bg-white flex items-center justify-between text-[11px] font-semibold text-slate-900 shrink-0 relative z-20">
                    <span className="tabular-nums">9:41</span>
                    <span className="w-24 h-5 rounded-full bg-slate-950" aria-hidden="true" />
                    <span className="font-mono text-[10px] text-slate-700">5G · 98%</span>
                  </div>

                  {/* App Top Bar (52px flat) */}
                  <div className="relative h-[52px] px-1.5 bg-white border-b border-slate-200 flex items-center justify-between gap-1 shrink-0 z-20">
                    {showRulers && (
                      <span className="pointer-events-none absolute -bottom-px end-2 translate-y-full text-[9px] font-mono bg-navy text-white px-1.5 py-0.5 rounded-b z-30">
                        52px header
                      </span>
                    )}
                    <div className="flex items-center gap-0.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => (showBack ? goBack() : setDrawerOpen(true))}
                        aria-label={showBack ? 'Go back' : 'Open navigation menu'}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-navy hover:bg-slate-100 shrink-0 cursor-pointer"
                      >
                        {showBack ? <ArrowLeft className="w-[19px] h-[19px] rtl:rotate-180" /> : <Menu className="w-[20px] h-[20px]" />}
                      </button>
                      <span className="text-[15px] font-semibold text-navy truncate">
                        {currentMeta.headerTitle}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setQrSheetOpen(true);
                          setSearchSheetOpen(false);
                          setLangSheetOpen(false);
                          setNotifSheetOpen(false);
                        }}
                        aria-label="Scan QR code with camera"
                        className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-navy hover:bg-slate-50 cursor-pointer"
                      >
                        <ScanLine className="w-[16px] h-[16px]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchSheetOpen(true);
                          setLangSheetOpen(false);
                          setNotifSheetOpen(false);
                          setQrSheetOpen(false);
                        }}
                        aria-label="Quick search"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-navy hover:bg-slate-100 cursor-pointer"
                      >
                        <Search className="w-[16px] h-[16px]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLangSheetOpen(true);
                          setSearchSheetOpen(false);
                          setNotifSheetOpen(false);
                          setQrSheetOpen(false);
                        }}
                        aria-label="Language and text size"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-navy hover:bg-slate-100 cursor-pointer"
                      >
                        <Globe className="w-[16px] h-[16px]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifSheetOpen(true);
                          setSearchSheetOpen(false);
                          setLangSheetOpen(false);
                          setQrSheetOpen(false);
                        }}
                        aria-label="Notifications"
                        className="relative w-8 h-8 rounded-lg flex items-center justify-center text-navy hover:bg-slate-100 cursor-pointer"
                      >
                        <Bell className="w-[16px] h-[16px]" />
                        <span className="absolute top-1.5 end-1.5 w-1.5 h-1.5 rounded-full bg-navy" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => switchScreen('account')}
                        aria-label="Profile and account"
                        className={`w-8 h-8 rounded-lg flex items-center justify-center text-navy cursor-pointer ${
                          screen === 'account' ? 'bg-slate-100 border border-slate-200' : 'hover:bg-slate-100'
                        }`}
                      >
                        <UserCircle className="w-[18px] h-[18px]" />
                      </button>
                    </div>
                  </div>

                  {/* Scrollable Screen Body */}
                  <div className="flex-1 overflow-y-auto overscroll-contain bg-white relative">
                    {renderScreenBody()}
                  </div>

                  {/* Bottom 4-Tab Bar (58px flat monochrome) */}
                  <nav
                    aria-label="Mobile bottom navigation"
                    className="relative h-[58px] bg-white border-t border-slate-200 grid grid-cols-4 shrink-0 z-20"
                  >
                    {showRulers && (
                      <span className="pointer-events-none absolute -top-px end-2 -translate-y-full text-[9px] font-mono bg-navy text-white px-1.5 py-0.5 rounded-t z-30">
                        58px tab bar
                      </span>
                    )}
                    {(isPublicMode
                      ? [
                          {key: 'public' as const, label: t('nav.home'), icon: Home, target: 'public' as ScreenKey, active: screen === 'public'},
                          {key: 'forms' as const, label: t('nav.forms'), icon: FileText, target: 'directory' as ScreenKey, active: screen === 'directory' || screen === 'form-detail' || screen === 'categories' || screen === 'certificates' || screen === 'docs' || screen === 'blog' || screen === 'how-to'},
                          {key: 'depts' as const, label: t('nav.deptsShort'), icon: Building2, target: 'departments' as ScreenKey, active: screen === 'departments'},
                          {key: 'verify' as const, label: t('nav.verify'), icon: QrCode, target: 'verify' as ScreenKey, active: screen === 'verify' || screen === 'verify-pki'},
                        ]
                      : roleMode === 'admin'
                        ? [
                            {key: 'admin' as const, label: t('ws.tabAdmin'), icon: ShieldCheck, target: 'admin-panel' as ScreenKey, active: screen.startsWith('admin-')},
                            {key: 'home' as const, label: t('ws.tabHome'), icon: Home, target: 'home' as ScreenKey, active: isBottomActive('home')},
                            {key: 'forms' as const, label: t('ws.tabForms'), icon: ClipboardList, target: 'forms' as ScreenKey, active: isBottomActive('forms')},
                            {key: 'records' as const, label: t('ws.tabRecords'), icon: FolderOpen, target: 'records' as ScreenKey, active: isBottomActive('records')},
                          ]
                        : roleMode === 'ops'
                          ? [
                              {key: 'ops' as const, label: t('ws.tabOps'), icon: Briefcase, target: 'ops-hub' as ScreenKey, active: screen === 'ops-hub' || screen === 'rcm-billing' || screen === 'vendors'},
                              {key: 'queue' as const, label: t('ws.tabQueue'), icon: CheckSquare, target: 'queue' as ScreenKey, active: screen === 'queue' || screen === 'cosign' || screen === 'requisition'},
                              {key: 'forms' as const, label: t('ws.tabForms'), icon: ClipboardList, target: 'forms' as ScreenKey, active: isBottomActive('forms')},
                              {key: 'records' as const, label: t('ws.tabRecords'), icon: FolderOpen, target: 'records' as ScreenKey, active: isBottomActive('records')},
                            ]
                          : [
                              {key: 'home' as const, label: t('ws.tabHome'), icon: Home, target: 'home' as ScreenKey, active: isBottomActive('home')},
                              {key: 'forms' as const, label: t('ws.tabForms'), icon: ClipboardList, target: 'forms' as ScreenKey, active: isBottomActive('forms')},
                              {key: 'patients' as const, label: t('ws.tabPatients'), icon: Users, target: 'patients' as ScreenKey, active: isBottomActive('patients')},
                              {key: 'records' as const, label: t('ws.tabRecords'), icon: FolderOpen, target: 'records' as ScreenKey, active: isBottomActive('records')},
                            ]
                    ).map((tab) => {
                      const Icon = tab.icon;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => switchScreen(tab.target)}
                          className="flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                        >
                          <span
                            className={`w-12 h-7 rounded-md flex items-center justify-center ${
                              tab.active ? 'bg-slate-100 text-navy' : 'text-slate-500'
                            }`}
                          >
                            <Icon className="w-[18px] h-[18px]" strokeWidth={tab.active ? 2.2 : 1.8} />
                          </span>
                          <span
                            className={`mobile-tab-caption ${
                              tab.active ? 'font-semibold text-navy' : 'font-medium text-slate-500'
                            }`}
                          >
                            {tab.label}
                          </span>
                        </button>
                      );
                    })}
                  </nav>

                  {/* Simulated Home Indicator */}
                  <div className="h-5 bg-white flex items-center justify-center shrink-0">
                    <span className="w-28 h-1 rounded-full bg-slate-900" aria-hidden="true" />
                  </div>

                  {/* Flat Hamburger Navigation Drawer (Home & How-To pinned right at top!) */}
                  {drawerOpen && (
                    <div className="absolute inset-0 z-40 flex">
                      <button
                        type="button"
                        aria-label="Close navigation menu"
                        className="absolute inset-0 bg-slate-900/35 cursor-pointer"
                        onClick={() => setDrawerOpen(false)}
                      />
                      <div className="relative z-10 w-[82%] max-w-[300px] h-full bg-white border-e border-slate-200 flex flex-col">
                        <div className="h-[52px] px-4 border-b border-slate-200 flex items-center justify-between shrink-0">
                          <span className="text-[15px] font-bold text-navy truncate">
                            {branding?.hospitalName || 'OPES CDMS'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setDrawerOpen(false)}
                            aria-label="Close menu"
                            className="w-10 h-10 -me-2 rounded-lg flex items-center justify-center text-navy hover:bg-slate-100 cursor-pointer"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                        <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-4">
                          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700">
                            <Building2 className="w-4 h-4 text-navy shrink-0" />
                            <select
                              value={activeCampus}
                              onChange={(e) => setActiveCampus(e.target.value)}
                              aria-label="Active campus"
                              className="flex-1 bg-transparent text-[12px] font-semibold text-navy focus:outline-none min-w-0"
                            >
                              {CAMPUS_OPTIONS.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} ({c.city})
                                </option>
                              ))}
                            </select>
                          </label>
                          {drawerGroups.map((grp) => (
                            <div key={grp.label} className="space-y-0.5">
                              <div className="px-2.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                {grp.label}
                              </div>
                              {grp.keys.map((k) => {
                                const meta = ALL_SCREENS.find((s) => s.key === k);
                                if (!meta) return null;
                                const Icon = meta.icon;
                                const active = screen === meta.key;
                                return (
                                  <button
                                    key={meta.key}
                                    type="button"
                                    onClick={() => switchScreen(meta.key)}
                                    className={`w-full min-h-[44px] px-2.5 rounded-lg flex items-center gap-2.5 text-start cursor-pointer ${
                                      active
                                        ? 'bg-slate-100 text-navy font-semibold'
                                        : 'text-slate-700 hover:bg-slate-50 font-medium'
                                    }`}
                                  >
                                    <Icon className="w-4 h-4 text-navy shrink-0" />
                                    <span className="text-[13px] truncate">{meta.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Live 20-Language, Bilingual Pair & Reading Size Sheet */}
                  {langSheetOpen && (
                    <MobileDesignLanguageSheet
                      textScale={textScale}
                      onChangeTextScale={setTextScale}
                      onClose={() => setLangSheetOpen(false)}
                    />
                  )}

                  {/* Flat Slide-Up Sheet: Quick Search */}
                  {searchSheetOpen && (
                    <div className="absolute inset-0 z-40 flex flex-col justify-end">
                      <button
                        type="button"
                        aria-label="Close search sheet"
                        className="absolute inset-0 bg-slate-900/35 cursor-pointer"
                        onClick={() => setSearchSheetOpen(false)}
                      />
                      <div className="relative z-10 max-h-[82%] bg-white border-t border-slate-200 rounded-t-2xl p-4 space-y-3 overflow-y-auto">
                        <div className="flex justify-center" aria-hidden="true">
                          <span className="w-10 h-1 rounded-full bg-slate-300" />
                        </div>
                        <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 h-11 bg-white">
                          <Search className="w-4 h-4 text-navy shrink-0" />
                          <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search forms, patients, pages…"
                            className="flex-1 text-[16px] text-slate-900 bg-transparent focus:outline-none min-w-0"
                          />
                          <button
                            type="button"
                            onClick={() => setSearchSheetOpen(false)}
                            aria-label="Close search"
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {ALL_SCREENS.filter((s) =>
                            !searchQuery.trim()
                              ? ['home', 'how-to', 'forms', 'patients', 'queue', 'records'].includes(s.key)
                              : s.label.toLowerCase().includes(searchQuery.trim().toLowerCase()),
                          )
                            .slice(0, 8)
                            .map((s) => (
                              <FlatListRow
                                key={s.key}
                                title={s.label}
                                meta={s.group === 'public' ? 'Public Portal' : s.group === 'ops' ? 'Operations' : 'Workspace'}
                                icon={s.icon}
                                onClick={() => switchScreen(s.key)}
                              />
                            ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Flat Slide-Up Sheet: Notifications */}
                  {notifSheetOpen && (
                    <div className="absolute inset-0 z-40 flex flex-col justify-end">
                      <button
                        type="button"
                        aria-label="Close notifications sheet"
                        className="absolute inset-0 bg-slate-900/35 cursor-pointer"
                        onClick={() => setNotifSheetOpen(false)}
                      />
                      <div className="relative z-10 max-h-[82%] bg-white border-t border-slate-200 rounded-t-2xl p-4 space-y-3 overflow-y-auto">
                        <div className="flex justify-center" aria-hidden="true">
                          <span className="w-10 h-1 rounded-full bg-slate-300" />
                        </div>
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-[16px] font-semibold text-navy">Notifications</div>
                            <div className="text-[12px] text-slate-500">2 unread · Co-sign &amp; requisitions</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setNotifSheetOpen(false)}
                            aria-label="Close notifications"
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="space-y-2">
                          <FlatListRow title="Chest Pain Discharge Summary" meta="Overdue co-signature · MRN-00482" right="NOW" icon={CheckSquare} onClick={() => switchScreen('queue')} />
                          <FlatListRow title="CBC + Troponin Requisition" meta="STAT packet ready to print" right="12m" icon={ScanLine} onClick={() => switchScreen('requisition')} />
                          <FlatListRow title="Surgical Consent Locked" meta="SHA-256 seal verified" right="1h" icon={ShieldCheck} onClick={() => switchScreen('records')} />
                        </div>
                        <button
                          type="button"
                          onClick={() => switchScreen('queue')}
                          className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer"
                        >
                          Open Review Queue
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Flat Slide-Up Sheet: Live QR Camera Scanner */}
                  {qrSheetOpen && (
                    <div className="absolute inset-0 z-40 flex flex-col justify-end">
                      <button
                        type="button"
                        aria-label="Close QR scanner"
                        className="absolute inset-0 bg-slate-900/35 cursor-pointer"
                        onClick={() => setQrSheetOpen(false)}
                      />
                      <div className="relative z-10 bg-white border-t border-slate-200 rounded-t-2xl p-4 space-y-3">
                        <div className="flex justify-center" aria-hidden="true">
                          <span className="w-10 h-1 rounded-full bg-slate-300" />
                        </div>
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-[16px] font-semibold text-navy">Live QR Camera Scanner</div>
                            <div className="text-[12px] text-slate-500">Point rear camera at printed document QR</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setQrSheetOpen(false)}
                            aria-label="Close scanner"
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="aspect-square max-h-56 w-full rounded-xl bg-slate-950 border border-slate-300 flex items-center justify-center relative overflow-hidden">
                          <div className="w-40 h-40 border-2 border-white/90 rounded-lg flex items-center justify-center">
                            <QrCode className="w-10 h-10 text-white/50" />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => switchScreen('verify')}
                          className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer"
                        >
                          Enter Code Manually
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Flat Slide-Up Sheet: Patient-to-Chart Launcher */}
                  {screen === 'launcher' && (
                    <div className="absolute inset-0 z-30 flex flex-col justify-end">
                      <button
                        type="button"
                        aria-label="Close launcher"
                        className="absolute inset-0 bg-slate-900/35 cursor-pointer"
                        onClick={() => switchScreen('patients')}
                      />
                      <div className="relative z-10 max-h-[82%] bg-white border-t border-slate-200 rounded-t-2xl p-4 space-y-3 overflow-y-auto">
                        <div className="flex justify-center" aria-hidden="true">
                          <span className="w-10 h-1 rounded-full bg-slate-300" />
                        </div>
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-[17px] font-semibold text-navy">Patient-to-Chart</div>
                            <div className="text-[12px] text-slate-500">Sara Al-Mansoor · MRN-00482</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => switchScreen('patients')}
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="space-y-2">
                          <FlatListRow title="Admission H&P" meta="Recent template" icon={FileText} onClick={() => switchScreen('editor')} />
                          <FlatListRow title="Lab Requisition Packet" meta="Batch QR cover sheet" icon={ScanLine} onClick={() => switchScreen('requisition')} />
                          <FlatListRow title="Discharge Summary" meta="Draft from yesterday" icon={FolderOpen} onClick={() => switchScreen('editor')} />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Flat Slide-Up Sheet: Batch Requisition Packet */}
                  {screen === 'requisition' && (
                    <div className="absolute inset-0 z-30 flex flex-col justify-end">
                      <button
                        type="button"
                        aria-label="Close requisition sheet"
                        className="absolute inset-0 bg-slate-900/35 cursor-pointer"
                        onClick={() => switchScreen('queue')}
                      />
                      <div className="relative z-10 max-h-[85%] bg-white border-t border-slate-200 rounded-t-2xl p-4 space-y-3 overflow-y-auto">
                        <div className="flex justify-center" aria-hidden="true">
                          <span className="w-10 h-1 rounded-full bg-slate-300" />
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="text-[17px] font-semibold text-navy">Batch Requisition Packet</div>
                          <button
                            type="button"
                            onClick={() => switchScreen('queue')}
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['ROUTINE', 'URGENT', 'STAT'] as const).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setReqPriority(p)}
                              className={`h-9 rounded-md border text-[12px] font-semibold cursor-pointer ${
                                reqPriority === p ? 'bg-navy text-white border-navy' : 'bg-white text-slate-700 border-slate-200'
                              }`}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                        <div className="space-y-1.5">
                          {[
                            {code: 'LAB-CBC', label: 'Complete Blood Count'},
                            {code: 'LAB-CMP', label: 'Comprehensive Metabolic Panel'},
                            {code: 'RAD-CXR', label: 'Chest X-Ray (PA & Lateral)'},
                            {code: 'LAB-TROP', label: 'High-Sensitivity Troponin'},
                          ].map((t) => {
                            const selected = reqCodes.includes(t.code);
                            return (
                              <button
                                key={t.code}
                                type="button"
                                onClick={() => toggleReqCode(t.code)}
                                className={`w-full min-h-[46px] px-3 rounded-lg border flex items-center justify-between cursor-pointer ${
                                  selected ? 'border-navy bg-slate-50' : 'border-slate-200 bg-white'
                                }`}
                              >
                                <span className="text-[13px] font-medium text-navy">{t.label}</span>
                                <span className="text-[11px] font-mono text-slate-600">{t.code}</span>
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => switchScreen('records')}
                          className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer"
                        >
                          Generate Combined PDF ({reqCodes.length})
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Flat Slide-Up Sheet: Bulk Co-Sign & Lock */}
                  {screen === 'cosign' && (
                    <div className="absolute inset-0 z-30 flex flex-col justify-end">
                      <button
                        type="button"
                        aria-label="Close co-sign sheet"
                        className="absolute inset-0 bg-slate-900/35 cursor-pointer"
                        onClick={() => switchScreen('queue')}
                      />
                      <div className="relative z-10 max-h-[84%] bg-white border-t border-slate-200 rounded-t-2xl p-4 space-y-3 overflow-y-auto">
                        <div className="flex justify-center" aria-hidden="true">
                          <span className="w-10 h-1 rounded-full bg-slate-300" />
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="text-[17px] font-semibold text-navy">
                            Bulk Co-Sign ({selectedQueueIds.length})
                          </div>
                          <button
                            type="button"
                            onClick={() => switchScreen('queue')}
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(['PIN', 'ESIG'] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setCosignMethod(m)}
                              className={`h-10 rounded-lg border text-[13px] font-semibold cursor-pointer ${
                                cosignMethod === m ? 'bg-navy text-white border-navy' : 'bg-white text-slate-700 border-slate-200'
                              }`}
                            >
                              {m === 'PIN' ? 'Clinical PIN' : 'E-Signature'}
                            </button>
                          ))}
                        </div>
                        <input
                          type="password"
                          readOnly
                          value={cosignMethod === 'PIN' ? '123456' : 'DR.NADIA'}
                          className="w-full h-11 px-3 rounded-lg border border-slate-200 text-[16px] font-mono bg-white text-navy"
                        />
                        <button
                          type="button"
                          onClick={() => setCosignAttested((v) => !v)}
                          className="w-full flex items-center gap-2.5 text-start cursor-pointer"
                        >
                          <span
                            className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                              cosignAttested ? 'bg-navy border-navy text-white' : 'border-slate-300 bg-white'
                            }`}
                          >
                            {cosignAttested && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <span className="text-[12px] text-slate-600">
                            I attest these records are reviewed and ready to lock.
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => switchScreen('records')}
                          className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer"
                        >
                          Sign &amp; Lock {selectedQueueIds.length} Documents
                        </button>
                      </div>
                    </div>
                  )}

                  {/* All Additional Clinical Editor & Modal Sheets */}
                  <MobileDesignExtraSheet
                    screen={screen}
                    switchScreen={switchScreen}
                    primaryLang={primaryLang}
                    secondaryLang={secondaryLang}
                    setLanguagePair={setLanguagePair}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Flat Measured Design Specification */}
          <div className="xl:col-span-6 space-y-5">
            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-navy">All Native Screens Included</h2>
                <span className="text-xs font-mono text-slate-600">{ALL_SCREENS.length} screens</span>
              </div>
              <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {GROUP_META.map((g) => (
                  <div key={g.key} className="p-3 rounded-lg border border-slate-200 bg-white">
                    <div className="text-xs text-slate-500">{g.label}</div>
                    <div className="text-lg font-bold font-mono text-navy tabular-nums mt-0.5">
                      {ALL_SCREENS.filter((s) => s.group === g.key).length}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
                <h2 className="text-sm font-semibold text-navy">Mobile Typography Scale</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 px-4 font-semibold text-start">Token</th>
                      <th className="py-2 px-3 font-semibold text-start">Size</th>
                      <th className="py-2 px-3 font-semibold text-start">Line</th>
                      <th className="py-2 px-4 font-semibold text-start">Usage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {TYPE_SPECS.map((row) => (
                      <tr key={row.token}>
                        <td className="py-2 px-4 font-medium text-navy">{row.token}</td>
                        <td className="py-2 px-3 font-mono text-slate-700">{row.size}</td>
                        <td className="py-2 px-3 font-mono text-slate-600">{row.line}</td>
                        <td className="py-2 px-4 text-slate-600">{row.usage}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
                <h2 className="text-sm font-semibold text-navy">Touch Target Standards</h2>
              </div>
              <div className="divide-y divide-slate-100">
                {TOUCH_SPECS.map((item) => (
                  <div key={item.control} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-navy">{item.control}</div>
                      <div className="text-slate-500">{item.detail}</div>
                    </div>
                    <span className="font-mono font-semibold text-navy shrink-0 border border-slate-200 bg-slate-50 px-2 py-1 rounded">
                      {item.size}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Expo Native App, Responsive App Icon, Splash Screen & OTA Auto-Updates */}
            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-navy">Expo App · opescdms.com &amp; OTA Auto-Updates</h2>
                  <p className="text-[11px] text-slate-500">
                    Standalone Expo SDK 52 project in <span className="font-mono">/expo-app</span> with <span className="font-mono">expo-updates</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplaySplash(true)}
                  className="min-h-[34px] px-2.5 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-navy hover:border-navy cursor-pointer shrink-0"
                >
                  Replay Splash
                </button>
              </div>
              <div className="p-4 space-y-4">
                {/* Responsive App Icon & Splash Preview */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex flex-col items-center text-center gap-2">
                    <img
                      src="/mobile-assets/opes-app-icon.jpg"
                      alt="iOS Squircle App Icon"
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-[18px] border border-slate-200 object-cover"
                    />
                    <div className="text-[11px] font-semibold text-navy">iOS Squircle</div>
                    <div className="text-[10px] font-mono text-slate-500">1024×1024</div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex flex-col items-center text-center gap-2">
                    <img
                      src="/mobile-assets/opes-app-icon.jpg"
                      alt="Android Adaptive Circle Icon"
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-full border border-slate-200 object-cover"
                    />
                    <div className="text-[11px] font-semibold text-navy">Android Adaptive</div>
                    <div className="text-[10px] font-mono text-slate-500">Safe-zone mask</div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex flex-col items-center text-center gap-2">
                    <img
                      src="/mobile-assets/opes-splash.jpg"
                      alt="Launch Splash Screen"
                      referrerPolicy="no-referrer"
                      className="w-11 h-16 rounded-md border border-slate-200 object-cover bg-white"
                    />
                    <div className="text-[11px] font-semibold text-navy">Splash Screen</div>
                    <div className="text-[10px] font-mono text-slate-500">expo-splash</div>
                  </div>
                </div>

                {/* Production Config Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-lg border border-slate-200 bg-white">
                    <div className="text-[10px] font-mono uppercase text-slate-500">Production API Host</div>
                    <div className="font-mono font-bold text-navy mt-0.5">https://opescdms.com</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">OCR Scan-to-Ward, Forms, QR Verify</div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-white">
                    <div className="text-[10px] font-mono uppercase text-slate-500">OTA Update Channel</div>
                    <div className="font-mono font-bold text-navy mt-0.5">ON_LOAD + Foreground Auto</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">EAS Update · appVersion policy</div>
                  </div>
                </div>

                {/* Exact EAS Build & OTA Commands */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700 space-y-1 overflow-x-auto">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-sans font-semibold mb-1">
                    Build &amp; Push Over-the-Air Updates
                  </div>
                  <div>cd expo-app &amp;&amp; npm install</div>
                  <div>npx eas build --platform all --profile production</div>
                  <div>npx eas update --branch production --message &quot;Clinical OTA release&quot;</div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
      {replaySplash && (
        <AppSplashScreen
          forceVisible
          onComplete={() => setReplaySplash(false)}
          subtitle="opescdms.com · Mobile & Expo Preview"
        />
      )}
    </PublicChrome>
  );
}
