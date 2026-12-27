import {Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BookText,
  Briefcase,
  Building2,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Code2,
  Copy,
  Database,
  Download,
  Eye,
  FilePlus2,
  FileSignature,
  FileStack,
  FileText,
  FolderArchive,
  FolderOpen,
  History,
  KeyRound,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Lightbulb,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  QrCode,
  RefreshCw,
  Save,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  UserCheck,
  UserCircle,
  Users,
  Wand2,
  WifiOff,
  X,
} from 'lucide-react';
const AccountView = lazy(() => import('./components/AccountView.tsx').then((m) => ({default: m.AccountView})));
const AdminPanelView = lazy(() => import('./components/AdminPanelView.tsx').then((m) => ({default: m.AdminPanelView})));
const AnalyticsView = lazy(() => import('./components/AnalyticsView.tsx').then((m) => ({default: m.AnalyticsView})));
const ApiSpecView = lazy(() => import('./components/ApiSpecView.tsx').then((m) => ({default: m.ApiSpecView})));
const AuditView = lazy(() => import('./components/AuditView.tsx').then((m) => ({default: m.AuditView})));
const BrandingView = lazy(() => import('./components/BrandingView.tsx').then((m) => ({default: m.BrandingView})));
import {BedsideVoiceBar} from './components/BedsideVoiceBar.tsx';
import {ClinicalFormRenderer} from './components/ClinicalFormRenderer.tsx';
import {ClinicalSafetyHud} from './components/ClinicalSafetyHud.tsx';
import {DocumentDeliveryModal} from './components/DocumentDeliveryModal.tsx';
import {HeaderLanguageButton} from './components/HeaderLanguageButton.tsx';
import {LanguagePairPicker} from './components/LanguagePairPicker.tsx';
import {CollabDrawer} from './components/CollabDrawer.tsx';
import {CommandPalette} from './components/CommandPalette.tsx';
const DashboardView = lazy(() => import('./components/DashboardView.tsx').then((m) => ({default: m.DashboardView})));
const DmsVaultView = lazy(() => import('./components/DmsVaultView.tsx').then((m) => ({default: m.DmsVaultView})));
import type {DmsTabId} from './components/DmsVaultView.tsx';
const EnterpriseDmsView = lazy(() => import('./components/EnterpriseDmsView.tsx').then((m) => ({default: m.EnterpriseDmsView})));
import type {EnterpriseDmsTab} from './components/EnterpriseDmsView.tsx';
const EnterpriseSuiteView = lazy(() => import('./components/EnterpriseSuiteView.tsx').then((m) => ({default: m.EnterpriseSuiteView})));
const IntakeQueueView = lazy(() => import('./components/IntakeQueueView.tsx').then((m) => ({default: m.IntakeQueueView})));
const PublicBlogView = lazy(() => import('./components/PublicBlogView.tsx').then((m) => ({default: m.PublicBlogView})));
const PublicDocsView = lazy(() => import('./components/PublicDocsView.tsx').then((m) => ({default: m.PublicDocsView})));
const PublicHowToView = lazy(() => import('./components/PublicHowToView.tsx').then((m) => ({default: m.PublicHowToView})));
const PublicIntakePortal = lazy(() => import('./components/PublicIntakePortal.tsx').then((m) => ({default: m.PublicIntakePortal})));
const PublicOnboardingView = lazy(() => import('./components/PublicOnboardingView.tsx').then((m) => ({default: m.PublicOnboardingView})));
const PublicPricingView = lazy(() => import('./components/PublicPricingView.tsx').then((m) => ({default: m.PublicPricingView})));
const PublicRoiPortalView = lazy(() => import('./components/PublicPortals.tsx').then((m) => ({default: m.PublicRoiPortalView})));
const PublicSignEnvelopeView = lazy(() => import('./components/PublicPortals.tsx').then((m) => ({default: m.PublicSignEnvelopeView})));
import {AllTypesIcon, DocumentTypeIcon, getDocumentTypeIconColor} from './components/DocumentTypeIcon.tsx';
import {FieldSuggestModal} from './components/FieldSuggestModal.tsx';
const FormPreviewModal = lazy(() => import('./components/FormPreviewModal.tsx').then((m) => ({default: m.FormPreviewModal})));
const FormSuggestionModal = lazy(() => import('./components/FormSuggestionModal.tsx').then((m) => ({default: m.FormSuggestionModal})));
const HospitalBookDesignerView = lazy(() => import('./components/HospitalBookDesignerView.tsx').then((m) => ({default: m.HospitalBookDesignerView})));
import {ResumeDraftsStrip} from './components/workspace/ResumeDraftsStrip.tsx';
import {GlobalAjaxSearch} from './components/GlobalAjaxSearch.tsx';
import {HospitalSeal} from './components/HospitalSeal.tsx';
import {OpesBrandLockup} from './components/OpesBrandMark.tsx';
import {ImportDocumentModal} from './components/ImportDocumentModal.tsx';
import {LifecycleActionModal} from './components/LifecycleActionModal.tsx';
import {LoginScreen, type DemoRoleKey, type MfaChallengeState} from './components/LoginScreen.tsx';
import {MacroPickerModal} from './components/MacroPickerModal.tsx';
import {NotificationBell} from './components/NotificationBell.tsx';
import {OfflineSyncModal} from './components/OfflineSyncModal.tsx';
const OperationsHubView = lazy(() => import('./components/OperationsHubView.tsx').then((m) => ({default: m.OperationsHubView})));
const PatientsView = lazy(() => import('./components/PatientsView.tsx').then((m) => ({default: m.PatientsView})));
import {PWAInstallButton} from './components/PWAInstallButton.tsx';
import {PublicChrome} from './components/PublicChrome.tsx';
import {PublicSite, type PublicPageId} from './components/PublicSite.tsx';
const ReviewQueueView = lazy(() => import('./components/ReviewQueueView.tsx').then((m) => ({default: m.ReviewQueueView})));
const SharedDocView = lazy(() => import('./components/SharedDocView.tsx').then((m) => ({default: m.SharedDocView})));
import {StaffPinSwitcherModal} from './components/StaffPinSwitcherModal.tsx';
const TemplateStudioView = lazy(() => import('./components/TemplateStudioView.tsx').then((m) => ({default: m.TemplateStudioView})));
const VendorsContractsView = lazy(() => import('./components/VendorsContractsView.tsx').then((m) => ({default: m.VendorsContractsView})));
const VerifyView = lazy(() => import('./components/VerifyView.tsx').then((m) => ({default: m.VerifyView})));
import {VersionDiffModal} from './components/VersionDiffModal.tsx';
const VisitPacketsView = lazy(() => import('./components/VisitPacketsView.tsx').then((m) => ({default: m.VisitPacketsView})));
import {useCollabSocket} from './hooks/useCollabSocket.ts';
import {useOnlineStatus} from './hooks/useOnlineStatus.ts';
import {
  auth,
  authFetch,
  getStaffSessionProfile,
  logOut,
  setStaffSession,
  signInWithGoogle,
  subscribeStaffSession,
} from './lib/firebase.ts';
import {
  buildDocumentPath,
  buildDocumentUrl,
  buildFormPath,
  buildFormUrl,
  copyTextToClipboard,
  parseDeepLinkLocation,
  syncBrowserUrl,
  type DeepLinkTarget,
} from './lib/form-urls.ts';
import {HighlightText} from './lib/search-utils.tsx';
import {
  cacheBranding,
  cacheCatalogSummary,
  cacheDepartments,
  cacheDocuments,
  cachePatients,
  cacheTemplates,
  clearOfflineDraft,
  enqueueOfflineAction,
  flushOfflineQueue,
  getOfflinePendingSummary,
  hydrateOfflineWorkspaceFromIndexedDb,
  readCachedBranding,
  readCachedCatalogSummary,
  readCachedDepartments,
  readCachedDocuments,
  readCachedPatients,
  readCachedTemplates,
  readOfflineDraft,
  saveOfflineDraft,
  type CatalogSummaryCache,
} from './lib/offline-store.ts';
import {downloadClinicalHtmlSnapshot} from './lib/clinical-html.ts';
import {applyPrintPageSize} from './lib/print-utils.ts';
import type {
  ClinicalMacro,
  Department,
  DocumentComment,
  DocumentInstance,
  DocumentTemplate,
  DocumentTypeCode,
  DocumentVersion,
  HospitalBranding,
  PaperSize,
  PatientRecord,
  UserProfile,
  VendorRecord,
} from './shared/types.ts';
import {
  ADMIN_OPS_DEPARTMENTS,
  COPY_LABEL_OPTIONS,
  DEFAULT_BRANDING,
  DOCUMENT_TYPE_LABELS,
  NON_PATIENT_DEPARTMENTS,
  PAPER_SIZE_LIST,
  PAPER_SIZE_SPECS,
  STATUS_LABELS,
  isLongBookPaper,
  isNonPatientDepartment,
  normalizePaperSize,
} from './shared/types.ts';
import {getDepartmentIcon, getDepartmentIconColor} from './shared/department-icons.ts';
import {
  getSavedFormLanguagePrefs,
  isRtlLanguage,
  isValidFormLanguage,
  saveFormLanguagePrefs,
  translateCategory,
  translateClinicalText,
  translateDepartmentName,
  translateDocType,
  translateFormTitle,
  translateUiText,
  type FormLanguageCode,
} from './shared/form-languages.ts';
import {LANG_CHANGE_EVENT, emitLanguageChange} from './shared/seo-i18n.ts';
import {useLanguage} from './contexts/LanguageContext.tsx';
import {
  canCosignDocument,
  canEditBranding,
  canFinalizeDocument,
  canIssueAddendum,
  canVoidDocument,
  getDefaultRouteForRole,
} from './shared/permissions.ts';
import {
  ADMISSION_REGISTER_COLUMNS,
  buildAdmissionRowFromPatient,
  computeNextMonthlyOrderNumber,
  createEmptyAdmissionRow,
  isAdmissionRowEmpty,
  type AdmissionRegisterRow,
} from './shared/admission-register.ts';
import {
  CONSULTATION_REGISTER_COLUMNS,
  buildConsultationRowFromPatient,
  computeNextConsultationOrderNumber,
  createEmptyConsultationRow,
  isConsultationRowEmpty,
  type ConsultationRegisterRow,
} from './shared/consultation-register.ts';

import {
  ALL_DOC_TYPES,
  PAGE_SIZE,
  getInitials,
  isFinalizedPatientClinicalRecord,
  type AppRoute,
  type LifecycleNavGroup,
  type LifecycleNavItem,
} from './lib/workspace-helpers.ts';
import {WorkspaceSidebar} from './components/workspace/WorkspaceSidebar.tsx';
import {
  SidebarCatalogDrillPanel,
  SidebarCatalogTriggers,
  type CatalogFilterProps,
  type SidebarFilterPanel,
} from './components/workspace/SidebarCatalogFilters.tsx';
import {MobileBottomNav} from './components/workspace/MobileBottomNav.tsx';

/**
 * Root OPES CDMS application shell coordinating authentication, public portals,
 * 20-language localization, offline sync, and authenticated clinical DMS workflows.
 */
export default function App() {
  const {t: tUi, dir} = useLanguage();
  const isOnline = useOnlineStatus();
  const [shareToken] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('share');
    } catch {
      return null;
    }
  });
  const [publicSignToken] = useState<string | null>(() => {
    try {
      const m = window.location.pathname.match(/^\/sign\/([^/?#]+)/);
      return m ? decodeURIComponent(m[1]) : null;
    } catch {
      return null;
    }
  });
  const [publicPath, setPublicPath] = useState<string>(() => {
    try {
      return window.location.pathname || '/';
    } catch {
      return '/';
    }
  });
  const navigatePublic = useCallback((nextPath: string) => {
    const clean = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
    try {
      if (window.location.pathname + window.location.search !== clean) {
        window.history.pushState({}, '', clean);
      }
    } catch {
      // ignore history errors in restricted iframes
    }
    const targetBase = clean.split('?')[0] || '/';
    setPublicPath(targetBase);
    if (targetBase !== '/verify' && targetBase !== '/verify/') setPublicVerifyMode(false);
    if (targetBase !== '/hospital-book' && targetBase !== '/hospital-book/') setPublicHospitalBookMode(false);
    window.scrollTo({top: 0, behavior: 'auto'});
  }, []);
  const publicRoiPortal = publicPath === '/roi-portal' || publicPath === '/roi-portal/';
  const publicIntakeToken = useMemo(() => {
    const m = publicPath.match(/^\/intake\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  }, [publicPath]);
  const publicBlogState = useMemo(() => {
    const clean = publicPath.replace(/\/+$/, '') || '/';
    if (clean === '/blog') return {active: true, slug: null as string | null};
    const m = clean.match(/^\/blog\/([^/?#]+)$/);
    if (m) return {active: true, slug: decodeURIComponent(m[1])};
    return {active: false, slug: null as string | null};
  }, [publicPath]);
  const publicDocsState = useMemo(() => {
    const clean = publicPath.replace(/\/+$/, '') || '/';
    if (clean === '/docs') return {active: true, section: null as string | null};
    const m = clean.match(/^\/docs\/([^/?#]+)$/);
    if (m) return {active: true, section: decodeURIComponent(m[1])};
    return {active: false, section: null as string | null};
  }, [publicPath]);
  const publicHowToState = useMemo(() => {
    const clean = publicPath.replace(/\/+$/, '') || '/';
    if (clean === '/how-to') return {active: true, slug: null as string | null};
    const m = clean.match(/^\/how-to\/([^/?#]+)$/);
    if (m) return {active: true, slug: decodeURIComponent(m[1])};
    return {active: false, slug: null as string | null};
  }, [publicPath]);
  const [institutions, setInstitutions] = useState<
    Array<{id: number; code: string; name: string; city: string; country: string; isActive: boolean}>
  >([]);
  const [activeTenantId, setActiveTenantId] = useState<number | null>(() => {
    try {
      const raw = window.localStorage.getItem('opes.activeTenantId.v1');
      return raw ? Number(raw) || null : null;
    } catch {
      return null;
    }
  });
  const [bedsideMode, setBedsideMode] = useState(false);
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);
  const [departmentOverrides, setDepartmentOverrides] = useState<
    Record<string, {customHeaderTitle: string; customSubtitle: string; accentHex: string; slaHours: number}>
  >({});
  useEffect(() => {
    const onPublicPop = () => {
      try {
        const next = window.location.pathname || '/';
        setPublicPath(next);
        setPublicVerifyMode(next === '/verify' || next === '/verify/');
        setPublicHospitalBookMode(next === '/hospital-book' || next === '/hospital-book/');
      } catch {
        // ignore
      }
    };
    window.addEventListener('popstate', onPublicPop);
    return () => window.removeEventListener('popstate', onPublicPop);
  }, []);
  const [workspaceMode, setWorkspaceMode] = useState<'clinical' | 'admin'>(() => {
    try {
      return window.localStorage.getItem('opes.workspaceMode.v1') === 'admin' ? 'admin' : 'clinical';
    } catch {
      return 'clinical';
    }
  });
  const [route, setRoute] = useState<AppRoute>(() => {
    try {
      return window.localStorage.getItem('opes.workspaceMode.v1') === 'admin' ? 'ops-hub' : 'dashboard';
    } catch {
      return 'dashboard';
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dmsInitialTab, setDmsInitialTab] = useState<DmsTabId>('vault');
  const [enterpriseDmsInitialTab, setEnterpriseDmsInitialTab] = useState<EnterpriseDmsTab>('deficiencies');

  const switchWorkspaceMode = (nextMode: 'clinical' | 'admin') => {
    setWorkspaceMode(nextMode);
    try {
      window.localStorage.setItem('opes.workspaceMode.v1', nextMode);
    } catch {
      // ignore
    }
    setSelectedDept('ALL');
    setSelectedType('ALL');
    setTemplatePage(1);
    setRoute(nextMode === 'admin' ? 'ops-hub' : 'dashboard');
    setMobileMenuOpen(false);
  };

  // Auth State
  const [user, setUser] = useState<User | null>(null);
  const [staffProfile, setStaffProfile] = useState<UserProfile | null>(() => getStaffSessionProfile());
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [publicVerifyMode, setPublicVerifyMode] = useState(false);
  const [language, setLanguage] = useState<'en' | 'fr'>(() => {
    try {
      if (getSavedFormLanguagePrefs().primaryLang === 'fr') return 'fr';
      return window.localStorage.getItem('opes.uiLanguage.v1') === 'fr' ? 'fr' : 'en';
    } catch {
      return 'en';
    }
  });
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [offlineSyncModalOpen, setOfflineSyncModalOpen] = useState(false);

  useEffect(() => {
    const syncLang = (ev: Event) => {
      const detail = (ev as CustomEvent<{primaryLang?: string}>).detail;
      const next: 'en' | 'fr' = detail?.primaryLang === 'fr' ? 'fr' : 'en';
      setLanguage(next);
      try {
        window.localStorage.setItem('opes.uiLanguage.v1', next);
      } catch {
        // ignore
      }
    };
    window.addEventListener(LANG_CHANGE_EVENT, syncLang);
    return () => window.removeEventListener(LANG_CHANGE_EVENT, syncLang);
  }, []);

  const activeSession = useMemo(() => {
    if (staffProfile) {
      return {
        uid: `staff:${staffProfile.id}`,
        email: staffProfile.email,
        displayName: staffProfile.displayName,
      };
    }
    if (user) {
      return {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
      };
    }
    return null;
  }, [staffProfile, user]);

  // Hospital Branding & Catalog Summary
  const [branding, setBranding] = useState<HospitalBranding>(() => readCachedBranding() ?? DEFAULT_BRANDING);
  const [catalogSummary, setCatalogSummary] = useState<CatalogSummaryCache>(
    () => readCachedCatalogSummary() ?? {totalTemplates: 1299, byType: []},
  );

  // Catalog & Records
  const [departments, setDepartments] = useState<Department[]>([]);
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [templateTotal, setTemplateTotal] = useState(0);
  const [templatePage, setTemplatePage] = useState(1);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [documents, setDocuments] = useState<DocumentInstance[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Filters
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [recordStatusFilter, setRecordStatusFilter] = useState<string>('ALL');

  // Preview Modal
  const [previewTemplate, setPreviewTemplate] = useState<DocumentTemplate | null>(null);
  const [previewMode, setPreviewMode] = useState<'fill' | 'blank'>('blank');

  // Editor State
  const [activeTemplate, setActiveTemplate] = useState<DocumentTemplate | null>(null);
  const [activeDocument, setActiveDocument] = useState<DocumentInstance | null>(null);
  const [editorMode, setEditorMode] = useState<'fill' | 'blank'>('fill');
  const [editorPresentation, setEditorPresentation] = useState<'edit' | 'document'>('edit');
  const [editorPaperSize, setEditorPaperSize] = useState<PaperSize>(
    () => readCachedBranding()?.defaultPaperSize ?? 'A4',
  );
  const [editorLangPrefs, setEditorLangPrefs] = useState(() => getSavedFormLanguagePrefs());
  useEffect(() => {
    const onLangEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        primaryLang: FormLanguageCode;
        secondaryLang: FormLanguageCode | null;
      }>).detail;
      if (detail?.primaryLang) {
        setEditorLangPrefs({primaryLang: detail.primaryLang, secondaryLang: detail.secondaryLang ?? null});
      }
    };
    window.addEventListener(LANG_CHANGE_EVENT, onLangEvent);
    return () => window.removeEventListener(LANG_CHANGE_EVENT, onLangEvent);
  }, []);
  const [formData, setFormData] = useState<Record<string, unknown>>({});
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [comments, setComments] = useState<DocumentComment[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [autoSaveTime, setAutoSaveTime] = useState<string | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [versionSummary, setVersionSummary] = useState('');
  const [verifyInitialCode, setVerifyInitialCode] = useState('');
  const [showCollabMobile, setShowCollabMobile] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [suggestModalOpen, setSuggestModalOpen] = useState(false);
  const [macroModalOpen, setMacroModalOpen] = useState(false);
  const [resumedDraftBanner, setResumedDraftBanner] = useState<{
    kind: 'local-template' | 'local-document' | 'cloned';
    savedAt?: string;
    sourceUid?: string;
    serverFormData?: Record<string, unknown>;
  } | null>(null);
  const [finalizeConfirmState, setFinalizeConfirmState] = useState<{
    missingRequired: string[];
    unsignedSignatures: string[];
  } | null>(null);
  const [formSuggestionModal, setFormSuggestionModal] = useState<{
    open: boolean;
    mode: 'NEW_FORM' | 'IMPROVE_EXISTING';
    template: DocumentTemplate | null;
  }>({open: false, mode: 'NEW_FORM', template: null});
  const [draftsStripTick, setDraftsStripTick] = useState(0);
  const [lastFocusedFieldKey, setLastFocusedFieldKey] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('opes.sidebarCollapsed.v1') === '1';
    } catch {
      return false;
    }
  });
  const [navToolsOpen, setNavToolsOpen] = useState<boolean>(false);
  const [navAdminOpen, setNavAdminOpen] = useState<boolean>(false);
  const [sidebarFilterPanel, setSidebarFilterPanel] = useState<SidebarFilterPanel>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [selectedRecordIds, setSelectedRecordIds] = useState<Set<number>>(() => new Set());
  const [bulkZipProgress, setBulkZipProgress] = useState<{current: number; total: number} | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingDraftId, setDeletingDraftId] = useState<number | null>(null);
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile | null>(null);
  const [patientsList, setPatientsList] = useState<PatientRecord[]>([]);
  const [vendorsList, setVendorsList] = useState<VendorRecord[]>([]);
  const [pendingPatientAutofill, setPendingPatientAutofill] = useState<PatientRecord | null>(null);
  const [queuePendingCount, setQueuePendingCount] = useState(0);
  const [queueRefreshTick, setQueueRefreshTick] = useState(0);
  const [lifecycleModal, setLifecycleModal] = useState<{
    mode: 'addendum' | 'void';
    doc: DocumentInstance;
  } | null>(null);
  const [lifecycleSubmitting, setLifecycleSubmitting] = useState(false);
  const [diffModalOpen, setDiffModalOpen] = useState(false);
  const [favoriteCodes, setFavoriteCodes] = useState<string[]>([]);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [studioCloneCode, setStudioCloneCode] = useState<string | null>(null);
  const [packetInitialPatientId, setPacketInitialPatientId] = useState<string>('');
  const [editorCopyLabel, setEditorCopyLabel] = useState<string>('');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [focusPatientMrn, setFocusPatientMrn] = useState<string | null>(null);
  const [macrosList, setMacrosList] = useState<ClinicalMacro[]>([]);
  const [pendingSync, setPendingSync] = useState<{
    queueCount: number;
    draftCount: number;
    conflictCount: number;
    total: number;
  }>(() => getOfflinePendingSummary());
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [copiedLinkKey, setCopiedLinkKey] = useState<string | null>(null);
  const [deepLinkResolved, setDeepLinkResolved] = useState<boolean>(
    () => parseDeepLinkLocation(window.location) === null,
  );
  const [publicHospitalBookMode, setPublicHospitalBookMode] = useState<boolean>(
    () => parseDeepLinkLocation(window.location)?.kind === 'hospital-book',
  );

  const editorSheetRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const syncInFlightRef = useRef(false);
  const isPopstateRef = useRef(false);
  const initialDeepLinkHandledRef = useRef(false);
  const roleLandingKeyRef = useRef<string | null>(null);

  const applyRoleLandingRoute = useCallback(
    (role: string | null | undefined, sessionKey: string, force = false) => {
      if (parseDeepLinkLocation(window.location)) return;
      if (!force && roleLandingKeyRef.current === sessionKey) return;
      roleLandingKeyRef.current = sessionKey;
      const target = getDefaultRouteForRole(role);
      const nextMode = target === 'ops-hub' ? 'admin' : 'clinical';
      setWorkspaceMode(nextMode);
      try {
        window.localStorage.setItem('opes.workspaceMode.v1', nextMode);
      } catch {
        // ignore
      }
      setRoute(target);
    },
    [],
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshPatientsAndQueue = useCallback(async () => {
    try {
      const [patRes, queueRes, macroRes, vendorRes] = await Promise.all([
        authFetch('/api/v1/patients'),
        authFetch('/api/v1/queue'),
        authFetch('/api/v1/macros'),
        authFetch('/api/v1/vendors'),
      ]);
      if (patRes.ok) {
        const pd = (await patRes.json()) as {patients: PatientRecord[]};
        setPatientsList(pd.patients);
        cachePatients(pd.patients);
      }
      if (queueRes.ok) {
        const qd = (await queueRes.json()) as {counts?: {pending?: number}};
        setQueuePendingCount(qd.counts?.pending ?? 0);
      }
      if (macroRes.ok) {
        const md = (await macroRes.json()) as {macros: ClinicalMacro[]};
        setMacrosList(md.macros ?? []);
      }
      if (vendorRes.ok) {
        const vd = (await vendorRes.json()) as {vendors: VendorRecord[]};
        setVendorsList(vd.vendors ?? []);
      }
    } catch {
      const cachedPat = readCachedPatients();
      if (cachedPat.length > 0) setPatientsList(cachedPat);
    }
  }, []);

  const refreshInstitutions = useCallback(async () => {
    try {
      const res = await authFetch('/api/v1/institutions');
      if (res.ok) {
        const data = (await res.json()) as {
          institutions?: Array<{
            id: number;
            code: string;
            name: string;
            city: string;
            country: string;
            isActive: boolean;
          }>;
        };
        setInstitutions(data.institutions ?? []);
      }
    } catch {
      // ignore offline
    }
  }, []);

  const refreshDepartmentOverrides = useCallback(async () => {
    try {
      const res = await authFetch('/api/v1/department-overrides');
      if (res.ok) {
        const data = (await res.json()) as {
          overrides?: Array<{
            departmentCode: string;
            customHeaderTitle: string;
            customSubtitle: string;
            accentHex: string;
            slaHours: number;
          }>;
        };
        const map: Record<
          string,
          {customHeaderTitle: string; customSubtitle: string; accentHex: string; slaHours: number}
        > = {};
        for (const o of data.overrides ?? []) {
          map[o.departmentCode.toUpperCase()] = {
            customHeaderTitle: o.customHeaderTitle,
            customSubtitle: o.customSubtitle,
            accentHex: o.accentHex,
            slaHours: o.slaHours,
          };
        }
        setDepartmentOverrides(map);
      }
    } catch {
      // ignore offline
    }
  }, []);

  // Hydrate full offline workspace cache from IndexedDB on boot
  useEffect(() => {
    void hydrateOfflineWorkspaceFromIndexedDb().then(() => {
      setPendingSync(getOfflinePendingSummary());
      const cachedPat = readCachedPatients();
      if (cachedPat.length > 0) {
        setPatientsList((prev) => (prev.length > 0 ? prev : cachedPat));
      }
    });
  }, []);

  // Staff ID / Ward PIN memory session listener
  useEffect(() => {
    return subscribeStaffSession((profile) => {
      setStaffProfile(profile);
      if (profile) {
        setCurrentUserProfile(profile);
        setPublicVerifyMode(false);
        applyRoleLandingRoute(profile.role, `staff:${profile.id}:${profile.role}`);
        void refreshPatientsAndQueue();
        void refreshInstitutions();
        void refreshDepartmentOverrides();
        void authFetch('/api/v1/favorites')
          .then((r) => (r.ok ? r.json() : null))
          .then((data: {codes?: string[]} | null) => {
            if (Array.isArray(data?.codes)) setFavoriteCodes(data.codes);
          })
          .catch(() => {});
      }
    });
  }, [refreshPatientsAndQueue, refreshInstitutions, refreshDepartmentOverrides, applyRoleLandingRoute]);

  // Firebase Google Auth listener
  useEffect(() => {
    return onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (getStaffSessionProfile()) return;
      if (currentUser) {
        setPublicVerifyMode(false);
        void authFetch('/api/v1/me')
          .then((r) => (r.ok ? r.json() : null))
          .then((data: {user?: UserProfile} | null) => {
            if (data?.user) {
              setCurrentUserProfile(data.user);
              applyRoleLandingRoute(data.user.role, `fb:${currentUser.uid}:${data.user.role}`);
            }
          })
          .catch(() => {});
        void refreshPatientsAndQueue();
        void refreshInstitutions();
        void refreshDepartmentOverrides();
        void authFetch('/api/v1/favorites')
          .then((r) => (r.ok ? r.json() : null))
          .then((data: {codes?: string[]} | null) => {
            if (Array.isArray(data?.codes)) setFavoriteCodes(data.codes);
          })
          .catch(() => {});
      } else {
        setCurrentUserProfile(null);
        setFavoriteCodes([]);
        roleLandingKeyRef.current = null;
      }
    });
  }, [refreshPatientsAndQueue, refreshInstitutions, refreshDepartmentOverrides, applyRoleLandingRoute]);

  const handleToggleFavorite = useCallback(
    async (templateCode: string) => {
      if (!activeSession) {
        showToast('Sign in to pin favorite templates.');
        return;
      }
      try {
        const res = await authFetch('/api/v1/favorites/toggle', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({templateCode}),
        });
        if (!res.ok) throw new Error('Failed to update favorite');
        const data = (await res.json()) as {favorited: boolean; codes: string[]};
        setFavoriteCodes(data.codes ?? []);
        showToast(
          data.favorited
            ? `Pinned ${templateCode} to your favorites.`
            : `Removed ${templateCode} from favorites.`,
        );
      } catch {
        showToast('Could not update favorite template.');
      }
    },
    [showToast, activeSession],
  );

  // Deep link QR verification (?verify=MCV-...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifyParam = params.get('verify');
    if (verifyParam) {
      setVerifyInitialCode(verifyParam);
      setPublicVerifyMode(true);
      setRoute('verify');
    }
  }, []);

  // Global Ctrl+K / Cmd+K quick-jump launcher
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load public branding & catalog summary on boot (including LoginScreen)
  useEffect(() => {
    void fetch('/api/v1/branding')
      .then((r) => (r.ok ? (r.json() as Promise<{branding: HospitalBranding}>) : null))
      .then((data) => {
        if (data?.branding) {
          setBranding(data.branding);
          setEditorPaperSize(data.branding.defaultPaperSize);
          cacheBranding(data.branding);
        }
      })
      .catch(() => {});

    void fetch('/api/v1/catalog/summary')
      .then((r) => (r.ok ? (r.json() as Promise<CatalogSummaryCache>) : null))
      .then((data) => {
        if (data && typeof data.totalTemplates === 'number') {
          setCatalogSummary(data);
          cacheCatalogSummary(data);
        }
      })
      .catch(() => {});
  }, []);

  // Debounce search query for instant server-side AJAX pagination
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 110);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setTemplatePage(1);
  }, [selectedDept, selectedType, debouncedQuery]);

  // Sync dynamic @page print CSS rule whenever paper size or template orientation changes
  useEffect(() => {
    applyPrintPageSize(editorPaperSize, activeTemplate?.orientation ?? 'PORTRAIT');
  }, [editorPaperSize, activeTemplate?.orientation]);

  // Load departments, summary, and documents with offline cache fallback
  const refreshCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setErrorBanner(null);
    try {
      const [deptRes, docRes, summaryRes, brandRes] = await Promise.all([
        fetch('/api/v1/departments'),
        authFetch('/api/v1/documents'),
        fetch('/api/v1/catalog/summary'),
        fetch('/api/v1/branding'),
      ]);
      if (!deptRes.ok || !docRes.ok) {
        throw new Error('Server returned an error while loading the clinical registry.');
      }
      const [deptData, docData] = await Promise.all([
        deptRes.json() as Promise<{departments: Department[]}>,
        docRes.json() as Promise<{documents: DocumentInstance[]}>,
      ]);
      setDepartments(deptData.departments);
      setDocuments(docData.documents);
      cacheDepartments(deptData.departments);
      cacheDocuments(docData.documents);
      if (summaryRes.ok) {
        const sData = (await summaryRes.json()) as CatalogSummaryCache;
        setCatalogSummary(sData);
        cacheCatalogSummary(sData);
      }
      if (brandRes.ok) {
        const bData = (await brandRes.json()) as {branding: HospitalBranding};
        setBranding(bData.branding);
        cacheBranding(bData.branding);
      }
    } catch {
      const cachedDepts = readCachedDepartments();
      const cachedDocs = readCachedDocuments();
      if (cachedDepts.length > 0) {
        setDepartments(cachedDepts);
        setDocuments(cachedDocs);
        setErrorBanner('Working offline using cached hospital registry.');
      } else {
        setErrorBanner('Unable to load the clinical document registry. Please refresh to retry.');
      }
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const templateAbortRef = useRef<AbortController | null>(null);
  const recordsAbortRef = useRef<AbortController | null>(null);
  const [searchedDocuments, setSearchedDocuments] = useState<DocumentInstance[] | null>(null);
  const [searchingRecords, setSearchingRecords] = useState(false);

  // Load paginated templates from PostgreSQL whenever filters or page change (abortable AJAX)
  const fetchTemplatePage = useCallback(async () => {
    templateAbortRef.current?.abort();
    const controller = new AbortController();
    templateAbortRef.current = controller;
    setLoadingTemplates(true);
    try {
      if (favoritesOnly && favoriteCodes.length === 0) {
        setTemplates([]);
        setTemplateTotal(0);
        setLoadingTemplates(false);
        return;
      }
      const params = new URLSearchParams();
      if (selectedDept !== 'ALL') {
        params.set('department', selectedDept);
      } else if (workspaceMode === 'admin') {
        params.set('departments', ADMIN_OPS_DEPARTMENTS.join(','));
      } else if (departments.length > 0) {
        const nonPat = new Set<string>(NON_PATIENT_DEPARTMENTS);
        const clinicalCodes = departments.map((d) => d.code).filter((c) => !nonPat.has(c));
        if (clinicalCodes.length > 0) params.set('departments', clinicalCodes.join(','));
      }
      if (selectedType !== 'ALL') params.set('type', selectedType);
      if (favoritesOnly && favoriteCodes.length > 0) {
        params.set('codes', favoriteCodes.join(','));
      }
      if (debouncedQuery) params.set('q', debouncedQuery);
      params.set('page', String(templatePage));
      params.set('limit', String(PAGE_SIZE));

      const res = await authFetch(`/api/v1/templates?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('Failed to load templates.');
      const data = (await res.json()) as {
        templates: DocumentTemplate[];
        total: number;
        page: number;
        limit: number;
      };
      if (controller.signal.aborted) return;
      setTemplates(data.templates);
      setTemplateTotal(data.total);
      if (
        selectedDept === 'ALL' &&
        selectedType === 'ALL' &&
        !favoritesOnly &&
        !debouncedQuery &&
        templatePage === 1 &&
        workspaceMode === 'clinical'
      ) {
        cacheTemplates(data.templates);
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      const cachedTpls = readCachedTemplates();
      if (cachedTpls.length > 0) {
        setTemplates(cachedTpls);
        setTemplateTotal(cachedTpls.length);
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoadingTemplates(false);
      }
    }
  }, [selectedDept, selectedType, favoritesOnly, favoriteCodes, debouncedQuery, templatePage, workspaceMode, departments]);

  // Live abortable server-side AJAX search for Records view
  useEffect(() => {
    if (!activeSession || route !== 'records' || !debouncedQuery) {
      recordsAbortRef.current?.abort();
      setSearchedDocuments(null);
      setSearchingRecords(false);
      return;
    }
    recordsAbortRef.current?.abort();
    const controller = new AbortController();
    recordsAbortRef.current = controller;
    setSearchingRecords(true);
    const params = new URLSearchParams({q: debouncedQuery});
    if (selectedDept !== 'ALL') params.set('department', selectedDept);
    if (recordStatusFilter !== 'ALL') params.set('status', recordStatusFilter);
    void authFetch(`/api/v1/documents?${params.toString()}`, {signal: controller.signal})
      .then((res) => (res.ok ? (res.json() as Promise<{documents: DocumentInstance[]}>) : null))
      .then((data) => {
        if (!controller.signal.aborted && data?.documents) {
          setSearchedDocuments(data.documents);
        }
      })
      .catch(() => {
        // ignore abort or offline fallback
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSearchingRecords(false);
        }
      });
    return () => controller.abort();
  }, [activeSession, route, debouncedQuery, selectedDept, recordStatusFilter]);

  useEffect(() => {
    if (activeSession) {
      void refreshCatalog();
    }
  }, [activeSession, refreshCatalog]);

  useEffect(() => {
    if (activeSession) {
      void fetchTemplatePage();
    }
  }, [activeSession, fetchTemplatePage]);

  useEffect(() => {
    const updateSummary = () => setPendingSync(getOfflinePendingSummary());
    updateSummary();
    window.addEventListener('opes-offline-queue-changed', updateSummary);
    window.addEventListener('storage', updateSummary);
    return () => {
      window.removeEventListener('opes-offline-queue-changed', updateSummary);
      window.removeEventListener('storage', updateSummary);
    };
  }, []);

  const handleFlushOfflineQueue = useCallback(async () => {
    if (!activeSession || !isOnline || syncInFlightRef.current) return;
    const current = getOfflinePendingSummary();
    if (current.queueCount === 0) {
      setPendingSync(current);
      return;
    }
    syncInFlightRef.current = true;
    setSyncingQueue(true);
    try {
      const result = await flushOfflineQueue(authFetch);
      setPendingSync(getOfflinePendingSummary());
      if (result.conflicts > 0) {
        setOfflineSyncModalOpen(true);
        showToast(
          `${result.conflicts} offline edit conflict(s) detected (server updated). Review in Offline Sync Center.`,
        );
      } else if (result.synced > 0) {
        void refreshPatientsAndQueue();
        void refreshCatalog();
        setQueueRefreshTick((t) => t + 1);
        showToast(
          result.failed > 0
            ? `Synced ${result.synced} change(s); ${result.failed} still pending.`
            : `Synced ${result.synced} queued change(s) to server.`,
        );
      } else if (result.failed > 0) {
        showToast(`${result.failed} offline change(s) could not sync yet. Will retry when ready.`);
      }
    } finally {
      syncInFlightRef.current = false;
      setSyncingQueue(false);
    }
  }, [activeSession, isOnline, refreshPatientsAndQueue, refreshCatalog, showToast]);

  useEffect(() => {
    if (isOnline && activeSession && pendingSync.queueCount > 0 && !syncInFlightRef.current) {
      void handleFlushOfflineQueue();
    }
  }, [isOnline, activeSession, pendingSync.queueCount, handleFlushOfflineQueue]);

  // Real-time WebSocket collaboration when editing a persisted document
  const collab = useCollabSocket({
    documentId: activeDocument?.id ?? null,
    userName: activeSession?.displayName || activeSession?.email?.split('@')[0] || 'Clinician',
    userRole: currentUserProfile?.role ?? 'CLINICIAN',
    enabled: Boolean(activeSession) && route === 'editor' && Boolean(activeDocument?.id) && isOnline,
    onFieldDelta: (fieldKey, value) => {
      setFormData((prev) => ({...prev, [fieldKey]: value}));
    },
    onSavedEvent: (payload) => {
      setActiveDocument((prev) =>
        prev
          ? {
              ...prev,
              versionNumber: payload.versionNumber,
              contentHash: payload.contentHash,
              status: payload.status as DocumentInstance['status'],
            }
          : prev,
      );
      showToast(`${payload.authorName} saved version ${payload.versionNumber}`);
      if (activeDocument?.id) {
        void authFetch(`/api/v1/documents/${activeDocument.id}/versions`)
          .then((r) => r.json())
          .then((d: {versions?: DocumentVersion[]}) => {
            if (d.versions) setVersions(d.versions);
          })
          .catch(() => {});
      }
    },
    onCommentCreated: (comment) => {
      setComments((prev) => (prev.some((c) => c.id === comment.id) ? prev : [comment, ...prev]));
    },
    onCommentUpdated: (comment) => {
      setComments((prev) => prev.map((c) => (c.id === comment.id ? comment : c)));
    },
    onRestored: (payload) => {
      setFormData(payload.formData);
      setActiveDocument((prev) =>
        prev
          ? {...prev, versionNumber: payload.versionNumber, contentHash: payload.contentHash}
          : prev,
      );
      showToast(`${payload.authorName} restored revision v${payload.versionNumber}`);
    },
    onFinalized: (payload) => {
      setActiveDocument((prev) =>
        prev
          ? {
              ...prev,
              status: 'FINALIZED',
              versionNumber: payload.versionNumber,
              contentHash: payload.contentHash,
              lockedAt: new Date().toISOString(),
            }
          : prev,
      );
      showToast(`${payload.authorName} finalized and locked this document.`);
    },
  });

  // Filtered Records (uses live server-side AJAX results when searching, with local fallback)
  const filteredDocuments = useMemo(() => {
    if (route === 'records' && debouncedQuery && searchedDocuments !== null) {
      return searchedDocuments;
    }
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (selectedDept !== 'ALL' && doc.departmentCode !== selectedDept) return false;
      if (recordStatusFilter !== 'ALL' && doc.status !== recordStatusFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.uid.toLowerCase().includes(q) ||
        doc.templateCode.toLowerCase().includes(q) ||
        doc.patientName.toLowerCase().includes(q) ||
        doc.patientMrn.toLowerCase().includes(q)
      );
    });
  }, [documents, searchedDocuments, route, debouncedQuery, selectedDept, recordStatusFilter, searchQuery]);

  const finalizedVisibleRecords = useMemo(
    () => filteredDocuments.filter(isFinalizedPatientClinicalRecord),
    [filteredDocuments],
  );

  const selectedFinalizedRecords = useMemo(
    () => documents.filter((d) => selectedRecordIds.has(d.id) && isFinalizedPatientClinicalRecord(d)),
    [documents, selectedRecordIds],
  );

  const allFinalizedVisibleSelected =
    finalizedVisibleRecords.length > 0 &&
    finalizedVisibleRecords.every((doc) => selectedRecordIds.has(doc.id));

  const toggleSelectRecord = (docId: number) => {
    setSelectedRecordIds((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) {
        next.delete(docId);
      } else {
        next.add(docId);
      }
      return next;
    });
  };

  const toggleSelectAllVisibleFinalized = () => {
    setSelectedRecordIds((prev) => {
      const next = new Set(prev);
      if (allFinalizedVisibleSelected) {
        for (const doc of finalizedVisibleRecords) {
          next.delete(doc.id);
        }
      } else {
        for (const doc of finalizedVisibleRecords) {
          next.add(doc.id);
        }
      }
      return next;
    });
  };

  const notesCount = useMemo(() => {
    const noteEntry = catalogSummary.byType.find((b) => b.documentType === 'NOTE');
    return noteEntry?.count ?? 0;
  }, [catalogSummary]);

  const openTemplate = (
    tpl: DocumentTemplate,
    mode: 'fill' | 'blank' = 'fill',
    paperOverride?: PaperSize,
    prefillData?: Record<string, unknown>,
  ) => {
    const offlineKey = `tpl:${tpl.code}`;
    const draft = mode === 'fill' && !prefillData ? readOfflineDraft(offlineKey) : null;
    setPreviewTemplate(null);
    setActiveTemplate(tpl);
    setActiveDocument(null);
    setEditorMode(mode);
    setEditorPresentation('edit');
    setEditorPaperSize(
      paperOverride ??
        (isLongBookPaper(tpl.pageSize)
          ? normalizePaperSize(tpl.pageSize)
          : branding.defaultPaperSize ?? 'A4'),
    );
    const baseData: Record<string, unknown> = {
      ...(draft?.formData ? {...draft.formData} : {}),
      ...(prefillData && mode === 'fill' ? {...prefillData} : {}),
    };
    if (mode === 'fill' && (tpl.code === 'NURS-REG-HOSP-01' || tpl.code === 'NOTES-REG-CONS-01')) {
      if (!baseData['regional_delegation'] && branding.regionalDelegation) {
        baseData['regional_delegation'] = branding.regionalDelegation;
      }
      if (!baseData['health_district'] && branding.healthDistrict) {
        baseData['health_district'] = branding.healthDistrict;
      }
      if (!baseData['health_area'] && branding.healthArea) {
        baseData['health_area'] = branding.healthArea;
      }
      if (!baseData['health_unit_name'] && branding.hospitalName) {
        baseData['health_unit_name'] = branding.hospitalName;
      }
      if (tpl.code === 'NURS-REG-HOSP-01') {
        if (!baseData['facility_category'] && branding.facilityCategory) {
          baseData['facility_category'] = branding.facilityCategory;
        }
        if (!baseData['facility_status'] && branding.facilityStatus) {
          baseData['facility_status'] = branding.facilityStatus;
        }
        if (!baseData['opening_date']) {
          baseData['opening_date'] = new Date().toISOString().slice(0, 10);
        }
        if (!baseData['register_volume']) {
          const now = new Date();
          baseData['register_volume'] = `Vol. ${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        }
      }
    }
    if (pendingPatientAutofill && mode === 'fill') {
      baseData['patient_name'] = pendingPatientAutofill.fullName;
      baseData['patient_mrn'] = pendingPatientAutofill.mrn;
      if (pendingPatientAutofill.dateOfBirth) baseData['patient_dob'] = pendingPatientAutofill.dateOfBirth;
      if (pendingPatientAutofill.sex) {
        baseData['patient_sex'] = pendingPatientAutofill.sex;
        baseData['sex'] = pendingPatientAutofill.sex;
      }
      if (pendingPatientAutofill.phone) {
        baseData['patient_phone'] = pendingPatientAutofill.phone;
        baseData['phone'] = pendingPatientAutofill.phone;
      }
      if (pendingPatientAutofill.address) baseData['patient_address'] = pendingPatientAutofill.address;
      if (pendingPatientAutofill.bloodGroup) baseData['blood_group'] = pendingPatientAutofill.bloodGroup;
      if (pendingPatientAutofill.allergies) baseData['allergies'] = pendingPatientAutofill.allergies;

      // Also pre-populate Row 1 if opening an Admission Register or Consultation Notes Book template
      const allTplFields = tpl.schemaJson.sections.flatMap((s) => s.fields);
      const regField = allTplFields.find((f) => f.type === 'admission_register_table');
      if (regField) {
        const nextOrder = computeNextMonthlyOrderNumber(documents);
        const {row} = buildAdmissionRowFromPatient(pendingPatientAutofill, {
          orderNumber: nextOrder,
          existingDocuments: documents,
        });
        baseData[regField.key] = [row, createEmptyAdmissionRow(nextOrder + 1)];
      }
      const consField = allTplFields.find((f) => f.type === 'consultation_register_table');
      if (consField) {
        const nextOrder = computeNextConsultationOrderNumber(documents);
        const {row} = buildConsultationRowFromPatient(pendingPatientAutofill, {
          orderNumber: nextOrder,
          existingDocuments: documents,
        });
        baseData[consField.key] = [row, createEmptyConsultationRow(nextOrder + 1)];
      }
      setPendingPatientAutofill(null);
    }
    setFormData(baseData);
    setVersions([]);
    setComments([]);
    setResumedDraftBanner(
      draft
        ? {kind: 'local-template', savedAt: draft.savedAt}
        : null,
    );
    setIsDirty(Boolean(draft) || Boolean(prefillData && mode === 'fill') || Boolean(pendingPatientAutofill && mode === 'fill'));
    setRoute('editor');
    setMobileMenuOpen(false);
    if (pendingPatientAutofill && mode === 'fill') {
      showToast(`Pre-filled demographics for ${pendingPatientAutofill.fullName}.`);
    } else if (draft) {
      showToast('Resumed your half-finished draft for this form.');
    }
  };

  const handleSaveBranding = async (next: HospitalBranding) => {
    const res = await authFetch('/api/v1/branding', {
      method: 'PUT',
      body: JSON.stringify(next),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as {error?: string};
      throw new Error(errBody.error ?? 'Failed to save hospital branding.');
    }
    const data = (await res.json()) as {branding: HospitalBranding};
    setBranding(data.branding);
    setEditorPaperSize(data.branding.defaultPaperSize);
    cacheBranding(data.branding);
    showToast('Hospital letterhead, logo, and watermark updated.');
  };

  const openDocument = async (docId: number, mode: 'fill' | 'blank' = 'fill') => {
    setErrorBanner(null);
    try {
      const res = await authFetch(`/api/v1/documents/${docId}`);
      if (!res.ok) throw new Error('Unable to open clinical record.');
      const data = (await res.json()) as {
        document: DocumentInstance;
        template: DocumentTemplate;
        versions: DocumentVersion[];
        comments: DocumentComment[];
      };
      setActiveDocument(data.document);
      setActiveTemplate(data.template);
      setVersions(data.versions);
      setComments(data.comments);
      setEditorMode(mode);
      setEditorPresentation(data.document.status === 'DRAFT' ? 'edit' : 'document');
      const loadedData = (data.document.formData as Record<string, unknown>) ?? {};
      const docLocked =
        data.document.status === 'FINALIZED' ||
        data.document.status === 'VOID' ||
        Boolean(data.document.lockedAt);
      const localDraft = !docLocked && mode === 'fill' ? readOfflineDraft(`doc:${docId}`) : null;
      const hasNewerLocalDraft =
        Boolean(localDraft?.formData) &&
        Date.parse(localDraft!.savedAt) > Date.parse(data.document.updatedAt) + 1500;

      const effectiveData = hasNewerLocalDraft
        ? {...loadedData, ...(localDraft!.formData ?? {})}
        : loadedData;
      setFormData(effectiveData);
      const savedLang = effectiveData['__lang'] as {primary?: unknown; secondary?: unknown} | undefined;
      if (savedLang && isValidFormLanguage(savedLang.primary)) {
        const primary = savedLang.primary;
        const secondary =
          isValidFormLanguage(savedLang.secondary) && savedLang.secondary !== primary
            ? savedLang.secondary
            : null;
        setEditorLangPrefs({primaryLang: primary, secondaryLang: secondary});
      }
      setResumedDraftBanner(
        hasNewerLocalDraft
          ? {
              kind: 'local-document',
              savedAt: localDraft!.savedAt,
              serverFormData: loadedData,
            }
          : null,
      );
      setIsDirty(hasNewerLocalDraft);
      setRoute('editor');
      setMobileMenuOpen(false);
      if (hasNewerLocalDraft) {
        showToast('Restored unsaved local edits made after last save.');
      }
    } catch {
      const cachedDoc = documents.find((d) => d.id === docId);
      const cachedTpl = cachedDoc ? templates.find((t) => t.code === cachedDoc.templateCode) : null;
      if (cachedDoc && cachedTpl) {
        const localDraft = readOfflineDraft(`doc:${docId}`);
        setActiveDocument(cachedDoc);
        setActiveTemplate(cachedTpl);
        setFormData(
          localDraft?.formData
            ? {...((cachedDoc.formData as Record<string, unknown>) ?? {}), ...localDraft.formData}
            : ((cachedDoc.formData as Record<string, unknown>) ?? {}),
        );
        setEditorMode(mode);
        setVersions([]);
        setComments([]);
        setResumedDraftBanner(
          localDraft ? {kind: 'local-document', savedAt: localDraft.savedAt} : null,
        );
        setRoute('editor');
        showToast('Opened cached document (offline sync mode).');
      } else {
        setErrorBanner('Could not open document. Please check your connection.');
      }
    }
  };

  const handleCopyFormLink = useCallback(
    async (code: string, opts?: {preview?: boolean; mode?: 'fill' | 'blank'}) => {
      const url = buildFormUrl(code, opts);
      const path = buildFormPath(code, opts);
      const ok = await copyTextToClipboard(url);
      if (ok) {
        const key = `form:${code.toUpperCase()}`;
        setCopiedLinkKey(key);
        window.setTimeout(() => setCopiedLinkKey((prev) => (prev === key ? null : prev)), 2000);
        showToast(`Copied form link: ${path}`);
      } else {
        showToast(`Form link: ${url}`);
      }
    },
    [showToast],
  );

  const handleCopyDocumentLink = useCallback(
    async (uid: string) => {
      const url = buildDocumentUrl(uid);
      const path = buildDocumentPath(uid);
      const ok = await copyTextToClipboard(url);
      if (ok) {
        const key = `doc:${uid.toUpperCase()}`;
        setCopiedLinkKey(key);
        window.setTimeout(() => setCopiedLinkKey((prev) => (prev === key ? null : prev)), 2000);
        showToast(`Copied document link: ${path}`);
      } else {
        showToast(`Document link: ${url}`);
      }
    },
    [showToast],
  );

  const openDocumentByUid = useCallback(
    async (uid: string, mode: 'fill' | 'blank' = 'fill') => {
      setErrorBanner(null);
      try {
        const res = await authFetch(`/api/v1/documents/by-uid/${encodeURIComponent(uid.trim().toUpperCase())}`);
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {error?: string};
          throw new Error(errBody.error ?? `Document "${uid}" was not found.`);
        }
        const data = (await res.json()) as {
          document: DocumentInstance;
          template: DocumentTemplate;
          versions: DocumentVersion[];
          comments: DocumentComment[];
        };
        setPreviewTemplate(null);
        setActiveDocument(data.document);
        setActiveTemplate(data.template);
        setVersions(data.versions);
        setComments(data.comments);
        setEditorMode(mode);
        setFormData((data.document.formData as Record<string, unknown>) ?? {});
        setIsDirty(false);
        setRoute('editor');
        setMobileMenuOpen(false);
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : `Could not open document ${uid}.`);
      }
    },
    [],
  );

  const openDeepLinkTarget = useCallback(
    async (target: DeepLinkTarget) => {
      if (target.kind === 'hospital-book') {
        setPreviewTemplate(null);
        setRoute('hospital-book');
        setMobileMenuOpen(false);
        return;
      }
      if (target.kind === 'doc') {
        await openDocumentByUid(target.uid, target.mode);
        return;
      }
      setErrorBanner(null);
      try {
        const res = await authFetch(`/api/v1/templates/${encodeURIComponent(target.code)}`);
        if (!res.ok) {
          setErrorBanner(`Form code "${target.code}" was not found in the catalog.`);
          setRoute('templates');
          setSearchQuery(target.code);
          return;
        }
        const data = (await res.json()) as {template?: DocumentTemplate};
        if (!data.template) {
          setErrorBanner(`Form code "${target.code}" was not found in the catalog.`);
          return;
        }
        if (target.preview) {
          setPreviewMode(target.mode);
          setPreviewTemplate(data.template);
        } else {
          openTemplate(data.template, target.mode);
        }
      } catch {
        setErrorBanner(`Could not load form "${target.code}". Please check your connection.`);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [openDocumentByUid],
  );

  // Resolve initial friendly URL (/forms/:code or /docs/:uid) as soon as the user is authenticated
  useEffect(() => {
    if (!activeSession || initialDeepLinkHandledRef.current) return;
    initialDeepLinkHandledRef.current = true;
    const target = parseDeepLinkLocation(window.location);
    if (!target) {
      setDeepLinkResolved(true);
      return;
    }
    void openDeepLinkTarget(target).finally(() => {
      setDeepLinkResolved(true);
    });
  }, [activeSession, openDeepLinkTarget]);

  // Keep the browser address bar synchronized with friendly form-code / document-UID URLs
  useEffect(() => {
    if (!activeSession || !deepLinkResolved) return;
    if (publicSignToken || publicRoiPortal || shareToken) return;
    if (isPopstateRef.current) {
      isPopstateRef.current = false;
      return;
    }
    if (previewTemplate) {
      syncBrowserUrl(
        buildFormPath(previewTemplate.code, {
          preview: true,
          mode: previewMode === 'blank' ? 'blank' : 'fill',
        }),
      );
      return;
    }
    if (route === 'editor' && activeDocument) {
      syncBrowserUrl(buildDocumentPath(activeDocument.uid, {mode: editorMode}));
      return;
    }
    if (route === 'editor' && activeTemplate) {
      syncBrowserUrl(buildFormPath(activeTemplate.code, {mode: editorMode}));
      return;
    }
    if (route === 'hospital-book') {
      syncBrowserUrl('/hospital-book');
      return;
    }
    if (route === 'verify') {
      const verifyCode = verifyInitialCode.trim();
      syncBrowserUrl(verifyCode ? `/?verify=${encodeURIComponent(verifyCode)}` : '/');
      return;
    }
    syncBrowserUrl('/');
  }, [activeSession, deepLinkResolved, previewTemplate, previewMode, route, activeDocument, activeTemplate, editorMode, verifyInitialCode]);

  // Support browser Back / Forward across friendly /forms/:code and /docs/:uid URLs
  useEffect(() => {
    if (!activeSession) return;
    const handlePopState = () => {
      const target = parseDeepLinkLocation(window.location);
      isPopstateRef.current = true;
      if (target) {
        void openDeepLinkTarget(target);
      } else {
        setPreviewTemplate(null);
        setRoute((prev) => (prev === 'editor' ? (activeDocument ? 'records' : 'templates') : prev));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeSession, openDeepLinkTarget, activeDocument]);

  const handleFieldChange = (key: string, value: unknown) => {
    let resolvedValue: unknown = value;
    if (typeof value === 'string' && macrosList.length > 0 && value.includes('.')) {
      const match = value.match(/(\.[a-z0-9_]+)(\s)$/i);
      if (match) {
        const shortcutToken = match[1].toLowerCase();
        const macro = macrosList.find((m) => m.shortcut.toLowerCase() === shortcutToken);
        if (macro) {
          resolvedValue = value.slice(0, value.length - match[0].length) + macro.content + match[2];
          showToast(`Expanded smart phrase ${macro.shortcut}`);
        }
      }
    }
    setFormData((prev) => {
      const next = {...prev, [key]: resolvedValue};
      if (activeTemplate) {
        const draftKey = activeDocument ? `doc:${activeDocument.id}` : `tpl:${activeTemplate.code}`;
        saveOfflineDraft({
          key: draftKey,
          templateCode: activeTemplate.code,
          documentId: activeDocument?.id ?? null,
          formData: next,
          savedAt: new Date().toISOString(),
        });
      }
      return next;
    });
    setIsDirty(true);
    setAutoSaveStatus('saving');
    setAutoSaveTime(null);
    if (activeDocument && isOnline) {
      collab.sendFieldDelta(key, resolvedValue);
    }
  };

  // Debounced auto-save: local offline snapshot + silent server draft update for unlocked DRAFT documents
  useEffect(() => {
    if (route !== 'editor' || !activeTemplate || !isDirty || saving) return;
    if (activeDocument && activeDocument.status !== 'DRAFT') return;
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      const savedAt = new Date();
      const timeLabel = savedAt.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
      if (activeDocument && isOnline && activeSession) {
        void authFetch(`/api/v1/documents/${activeDocument.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            formData,
            createVersionSnapshot: false,
          }),
        })
          .then(async (res) => {
            if (!res.ok) return;
            const data = (await res.json()) as {document?: DocumentInstance};
            if (data.document) {
              clearOfflineDraft(`doc:${activeDocument.id}`);
              setActiveDocument((prev) =>
                prev && prev.id === data.document!.id ? {...prev, ...data.document!} : prev,
              );
              setIsDirty(false);
              setAutoSaveStatus('saved');
              setAutoSaveTime(timeLabel);
            }
          })
          .catch(() => {
            setAutoSaveStatus('saved');
            setAutoSaveTime(timeLabel);
          });
      } else {
        setAutoSaveStatus('saved');
        setAutoSaveTime(timeLabel);
      }
    }, 1100);
    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [route, activeTemplate, activeDocument, formData, isDirty, saving, isOnline, activeSession]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
      showToast(language === 'fr' ? 'Connecté à OPES CDMS.' : 'Signed in to OPES CDMS.');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Sign-in was cancelled.');
    }
  };

  const handleStaffSignIn = async (
    identifier: string,
    password: string,
  ): Promise<MfaChallengeState | void> => {
    setAuthError(null);
    const res = await fetch('/api/v1/auth/staff-login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({identifier, password}),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {error?: string};
      const message = body.error ?? 'Invalid Staff ID / Email or password.';
      setAuthError(message);
      throw new Error(message);
    }
    const data = (await res.json()) as {
      token?: string;
      profile?: UserProfile;
      mfaRequired?: boolean;
      challengeToken?: string;
      profilePreview?: {displayName: string; email: string; staffId: string; role: string};
    };
    if (data.mfaRequired && data.challengeToken && data.profilePreview) {
      return {
        challengeToken: data.challengeToken,
        profilePreview: data.profilePreview,
      };
    }
    if (!data.token || !data.profile) {
      throw new Error('Unexpected authentication response.');
    }
    setStaffSession(data.token, data.profile);
    applyRoleLandingRoute(data.profile.role, `staff:${data.profile.id}:${data.profile.role}`, true);
    showToast(
      language === 'fr'
        ? `Connecté : ${data.profile.displayName} (${data.profile.role}).`
        : `Signed in as ${data.profile.displayName} (${data.profile.role}).`,
    );
  };

  const handleStaffMfaVerify = async (challengeToken: string, code: string) => {
    setAuthError(null);
    const res = await fetch('/api/v1/auth/staff-mfa-verify', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({challengeToken, code}),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {error?: string};
      const message = body.error ?? 'Invalid authenticator or recovery code.';
      setAuthError(message);
      throw new Error(message);
    }
    const data = (await res.json()) as {token: string; profile: UserProfile};
    setStaffSession(data.token, data.profile);
    applyRoleLandingRoute(data.profile.role, `staff:${data.profile.id}:${data.profile.role}`, true);
    showToast(
      language === 'fr'
        ? `Authentification MFA validée : ${data.profile.displayName}.`
        : `MFA verified: ${data.profile.displayName} (${data.profile.role}).`,
    );
  };

  const handleStaffPinSignIn = async (identifier: string, pin: string) => {
    setAuthError(null);
    const res = await fetch('/api/v1/auth/staff-pin-login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({identifier, pin}),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {error?: string};
      const message = body.error ?? 'Invalid Username / Staff ID or PIN.';
      setAuthError(message);
      throw new Error(message);
    }
    const data = (await res.json()) as {token: string; profile: UserProfile};
    setStaffSession(data.token, data.profile);
    applyRoleLandingRoute(data.profile.role, `staff:${data.profile.id}:${data.profile.role}`, true);
    showToast(
      language === 'fr'
        ? `Connecté par code PIN : ${data.profile.displayName} (${data.profile.role}).`
        : `Signed in with PIN as ${data.profile.displayName} (${data.profile.role}).`,
    );
  };

  const handleDemoSignIn = async (role: DemoRoleKey, targetRoute?: 'admin-panel') => {
    setAuthError(null);
    const res = await fetch('/api/v1/auth/demo-login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({role}),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {error?: string};
      const message = body.error ?? 'Demo sign-in is currently unavailable.';
      setAuthError(message);
      throw new Error(message);
    }
    const data = (await res.json()) as {token: string; profile: UserProfile};
    setStaffSession(data.token, data.profile);
    if (targetRoute === 'admin-panel') {
      roleLandingKeyRef.current = `staff:${data.profile.id}:${data.profile.role}`;
      setRoute('admin-panel');
      showToast(`Platform Admin session: ${data.profile.displayName}.`);
      return;
    }
    applyRoleLandingRoute(data.profile.role, `staff:${data.profile.id}:${data.profile.role}`, true);
    showToast(
      language === 'fr'
        ? `Démo : ${data.profile.displayName} (${data.profile.role}).`
        : `Demo session: ${data.profile.displayName} (${data.profile.role}).`,
    );
  };

  const handleSignOut = async () => {
    roleLandingKeyRef.current = null;
    await logOut();
    setRoute('dashboard');
    setActiveDocument(null);
    setActiveTemplate(null);
    setPublicVerifyMode(false);
  };

  const handleSave = async (
    createVersionSnapshot: boolean,
    summaryText?: string,
  ): Promise<DocumentInstance | null> => {
    if (!activeTemplate || !activeSession) return null;
    if (!isOnline) {
      if (activeDocument) {
        enqueueOfflineAction({
          kind: 'DOCUMENT_SAVE',
          label: `${activeDocument.uid} · ${activeTemplate.title}`,
          url: `/api/v1/documents/${activeDocument.id}`,
          method: 'PUT',
          body: {formData, createVersionSnapshot, summary: summaryText},
          expectedUpdatedAt: activeDocument.updatedAt,
        });
        clearOfflineDraft(`doc:${activeDocument.id}`);
      } else {
        enqueueOfflineAction({
          kind: 'DOCUMENT_SAVE',
          label: `New ${activeTemplate.code} · ${String(formData['patient_name'] ?? 'Clinical Draft')}`,
          url: '/api/v1/documents',
          method: 'POST',
          body: {
            templateCode: activeTemplate.code,
            patientName: String(formData['patient_name'] ?? ''),
            patientMrn: String(formData['patient_mrn'] ?? ''),
            patientDob: String(formData['patient_dob'] ?? ''),
            encounterNumber: String(formData['encounter_no'] ?? ''),
            formData,
          },
        });
        clearOfflineDraft(`tpl:${activeTemplate.code}`);
      }
      setIsDirty(false);
      setResumedDraftBanner(null);
      setDraftsStripTick((t) => t + 1);
      setVersionModalOpen(false);
      setVersionSummary('');
      showToast('Queued offline in IndexedDB. Will auto-sync when reconnected.');
      return activeDocument;
    }

    setSaving(true);
    setErrorBanner(null);
    try {
      if (!activeDocument) {
        const res = await authFetch('/api/v1/documents', {
          method: 'POST',
          body: JSON.stringify({
            templateCode: activeTemplate.code,
            patientName: String(formData['patient_name'] ?? ''),
            patientMrn: String(formData['patient_mrn'] ?? ''),
            patientDob: String(formData['patient_dob'] ?? ''),
            encounterNumber: String(formData['encounter_no'] ?? ''),
            formData,
          }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as {error?: string};
          throw new Error(body.error ?? 'Failed to save new clinical record.');
        }
        const data = (await res.json()) as {
          document: DocumentInstance;
          registerSync?: {syncedCount: number; createdCount: number; updatedCount: number};
        };
        clearOfflineDraft(`tpl:${activeTemplate.code}`);
        setActiveDocument(data.document);
        setIsDirty(false);
        setResumedDraftBanner(null);
        setDraftsStripTick((t) => t + 1);
        const verRes = await authFetch(`/api/v1/documents/${data.document.id}/versions`);
        if (verRes.ok) {
          const verData = (await verRes.json()) as {versions: DocumentVersion[]};
          setVersions(verData.versions);
        }
        void refreshCatalog();
        const syncMsg =
          data.registerSync && data.registerSync.syncedCount > 0
            ? ` Synced ${data.registerSync.syncedCount} patient record(s).`
            : '';
        showToast(`Created ${data.document.uid} with live QR code (${data.document.verificationCode}).${syncMsg}`);
        return data.document;
      } else {
        const res = await authFetch(`/api/v1/documents/${activeDocument.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            formData,
            createVersionSnapshot,
            summary: summaryText,
          }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as {error?: string};
          throw new Error(body.error ?? 'Failed to update clinical record.');
        }
        const data = (await res.json()) as {
          document: DocumentInstance;
          registerSync?: {syncedCount: number; createdCount: number; updatedCount: number};
        };
        clearOfflineDraft(`doc:${activeDocument.id}`);
        setActiveDocument(data.document);
        setIsDirty(false);
        setResumedDraftBanner(null);
        setDraftsStripTick((t) => t + 1);
        const syncMsg =
          data.registerSync && data.registerSync.syncedCount > 0
            ? ` Synced ${data.registerSync.syncedCount} patient record(s).`
            : '';
        if (createVersionSnapshot) {
          const verRes = await authFetch(`/api/v1/documents/${data.document.id}/versions`);
          if (verRes.ok) {
            const verData = (await verRes.json()) as {versions: DocumentVersion[]};
            setVersions(verData.versions);
          }
          showToast(`Saved version v${data.document.versionNumber}.${syncMsg}`);
        } else {
          showToast(`Changes saved to registry.${syncMsg}`);
        }
        void refreshCatalog();
        return data.document;
      }
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Save failed.');
      return null;
    } finally {
      setSaving(false);
      setVersionModalOpen(false);
      setVersionSummary('');
    }
  };

  const handleCloneDocument = async (
    sourceDoc: DocumentInstance,
    tplOverride?: DocumentTemplate | null,
  ) => {
    setErrorBanner(null);
    let tpl =
      tplOverride ??
      (activeTemplate?.code === sourceDoc.templateCode ? activeTemplate : null) ??
      templates.find((t) => t.code === sourceDoc.templateCode) ??
      null;

    let rawFormData: Record<string, unknown> =
      sourceDoc.formData && typeof sourceDoc.formData === 'object'
        ? {...(sourceDoc.formData as Record<string, unknown>)}
        : {};

    if (!tpl || Object.keys(rawFormData).length === 0) {
      try {
        const res = await authFetch(`/api/v1/documents/${sourceDoc.id}`);
        if (res.ok) {
          const data = (await res.json()) as {
            document: DocumentInstance;
            template: DocumentTemplate;
          };
          if (!tpl) tpl = data.template;
          if (data.document?.formData && typeof data.document.formData === 'object') {
            rawFormData = {...(data.document.formData as Record<string, unknown>)};
          }
        }
      } catch {
        // fallback below
      }
    }

    if (!tpl) {
      try {
        const res = await authFetch(`/api/v1/templates/${encodeURIComponent(sourceDoc.templateCode)}`);
        if (res.ok) {
          const data = (await res.json()) as {template?: DocumentTemplate};
          tpl = data.template ?? null;
        }
      } catch {
        // ignore
      }
    }

    if (!tpl) {
      showToast('Could not load form template to clone this record.');
      return;
    }

    // Deep-clone form data and strip all previous clinician signatures so the new copy must be signed fresh
    const clonedData: Record<string, unknown> = JSON.parse(JSON.stringify(rawFormData));
    const sigKeys = new Set(
      tpl.schemaJson.sections
        .flatMap((s) => s.fields)
        .filter((f) => f.type === 'signature')
        .map((f) => f.key),
    );
    for (const [k, v] of Object.entries(clonedData)) {
      if (
        sigKeys.has(k) ||
        /signature|signed_by|cosign/i.test(k) ||
        (typeof v === 'string' && v.startsWith('data:image/'))
      ) {
        delete clonedData[k];
      }
    }
    if (sourceDoc.patientName && !clonedData['patient_name']) {
      clonedData['patient_name'] = sourceDoc.patientName;
    }
    if (sourceDoc.patientMrn && !clonedData['patient_mrn']) {
      clonedData['patient_mrn'] = sourceDoc.patientMrn;
    }
    if (sourceDoc.patientDob && !clonedData['patient_dob']) {
      clonedData['patient_dob'] = sourceDoc.patientDob;
    }

    setPreviewTemplate(null);
    setActiveTemplate(tpl);
    setActiveDocument(null);
    setEditorMode('fill');
    setEditorPresentation('edit');
    setEditorPaperSize(
      isLongBookPaper(tpl.pageSize)
        ? normalizePaperSize(tpl.pageSize)
        : branding.defaultPaperSize ?? 'A4',
    );
    setFormData(clonedData);
    setVersions([]);
    setComments([]);
    setResumedDraftBanner({kind: 'cloned', sourceUid: sourceDoc.uid});
    setIsDirty(true);
    setRoute('editor');
    setMobileMenuOpen(false);
    showToast(`Cloned ${sourceDoc.uid} as a new draft. Signatures cleared for fresh signing.`);
  };

  const handleFinalizeDoc = async (targetDoc: DocumentInstance) => {
    if (!activeSession) return;
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/documents/${targetDoc.id}/finalize`, {
        method: 'POST',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Unable to finalize document.');
      }
      const data = (await res.json()) as {document: DocumentInstance};
      if (!activeDocument || activeDocument.id === targetDoc.id) {
        setActiveDocument(data.document);
        setEditorPresentation('document');
        setResumedDraftBanner(null);
        const verRes = await authFetch(`/api/v1/documents/${data.document.id}/versions`);
        if (verRes.ok) {
          const verData = (await verRes.json()) as {versions: DocumentVersion[]};
          setVersions(verData.versions);
        }
      }
      setDraftsStripTick((t) => t + 1);
      void refreshCatalog();
      void refreshPatientsAndQueue();
      setQueueRefreshTick((t) => t + 1);
      showToast(`${data.document.uid} finalized, locked, hashed & QR-verified.`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Finalization failed.';
      setErrorBanner(msg);
      showToast(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleFinalize = async (bypassValidation = false) => {
    if (!activeTemplate || !activeSession) return;

    if (!bypassValidation) {
      const allFields = activeTemplate.schemaJson.sections.flatMap((s) => s.fields);
      const missingRequired: string[] = [];
      const unsignedSignatures: string[] = [];
      for (const f of allFields) {
        const val = formData[f.key];
        const isEmpty =
          val === undefined ||
          val === null ||
          (typeof val === 'string' && val.trim() === '') ||
          (Array.isArray(val) && val.length === 0) ||
          val === false;
        if (f.type === 'signature' && isEmpty) {
          unsignedSignatures.push(f.label);
        } else if (f.required && isEmpty) {
          missingRequired.push(f.label);
        }
      }
      if (missingRequired.length > 0 || unsignedSignatures.length > 0) {
        setFinalizeConfirmState({missingRequired, unsignedSignatures});
        return;
      }
    }

    setFinalizeConfirmState(null);
    let docToFinalize = activeDocument;
    if (!docToFinalize || isDirty) {
      docToFinalize = await handleSave(false);
      if (!docToFinalize) return;
    }
    await handleFinalizeDoc(docToFinalize);
  };

  const handleSubmitForReview = async (targetDoc: DocumentInstance) => {
    if (!activeSession) return;
    let docToSubmit = targetDoc;
    if (activeDocument?.id === targetDoc.id && isDirty) {
      const saved = await handleSave(false);
      if (!saved) return;
      docToSubmit = saved;
    }
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/documents/${docToSubmit.id}/submit-review`, {
        method: 'POST',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Unable to submit for review.');
      }
      const data = (await res.json()) as {document: DocumentInstance};
      if (activeDocument?.id === docToSubmit.id) setActiveDocument(data.document);
      void refreshCatalog();
      void refreshPatientsAndQueue();
      setQueueRefreshTick((t) => t + 1);
      showToast(`${data.document.uid} submitted to Co-Sign & Review Queue.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Submit for review failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleIssueAddendum = async (parentDoc: DocumentInstance, reason: string) => {
    setLifecycleSubmitting(true);
    try {
      const res = await authFetch(`/api/v1/documents/${parentDoc.id}/addendum`, {
        method: 'POST',
        body: JSON.stringify({reason}),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Unable to issue addendum.');
      }
      const data = (await res.json()) as {document: DocumentInstance};
      setLifecycleModal(null);
      void refreshCatalog();
      void refreshPatientsAndQueue();
      setQueueRefreshTick((t) => t + 1);
      showToast(`Created linked addendum ${data.document.uid}.`);
      await openDocument(data.document.id, 'fill');
    } finally {
      setLifecycleSubmitting(false);
    }
  };

  const handleVoidDocument = async (targetDoc: DocumentInstance, reason: string) => {
    setLifecycleSubmitting(true);
    try {
      const res = await authFetch(`/api/v1/documents/${targetDoc.id}/void`, {
        method: 'POST',
        body: JSON.stringify({reason}),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Unable to void record.');
      }
      const data = (await res.json()) as {document: DocumentInstance};
      if (activeDocument?.id === targetDoc.id) setActiveDocument(data.document);
      setLifecycleModal(null);
      void refreshCatalog();
      void refreshPatientsAndQueue();
      setQueueRefreshTick((t) => t + 1);
      showToast(`Voided record ${data.document.uid}. QR scanner will show VOID warning.`);
    } finally {
      setLifecycleSubmitting(false);
    }
  };

  const handleApplyPatientAutofill = (patient: PatientRecord) => {
    const regField = activeTemplate?.schemaJson.sections
      .flatMap((s) => s.fields)
      .find((f) => f.type === 'admission_register_table');

    setFormData((prev) => {
      const next: Record<string, unknown> = {
        ...prev,
        patient_name: patient.fullName,
        patient_mrn: patient.mrn,
        patient_dob: patient.dateOfBirth || prev['patient_dob'] || '',
        ...(patient.sex ? {patient_sex: patient.sex, sex: patient.sex} : {}),
        ...(patient.phone ? {patient_phone: patient.phone, phone: patient.phone} : {}),
        ...(patient.address ? {patient_address: patient.address} : {}),
        ...(patient.bloodGroup ? {blood_group: patient.bloodGroup} : {}),
        ...(patient.allergies ? {allergies: patient.allergies} : {}),
      };

      if (regField) {
        const rawList = Array.isArray(prev[regField.key])
          ? (prev[regField.key] as Array<Record<string, unknown>>)
          : [];
        const normalizedRows: AdmissionRegisterRow[] = rawList.map((item) => {
          const base = createEmptyAdmissionRow();
          if (item && typeof item === 'object') {
            for (const col of ADMISSION_REGISTER_COLUMNS) {
              const v = item[col.key];
              if (v !== undefined && v !== null) base[col.key] = String(v);
            }
          }
          return base;
        });

        const normMrn = patient.mrn.trim().toLowerCase();
        const normName = patient.fullName.trim().toLowerCase();
        const existingIdx = normalizedRows.findIndex(
          (r) =>
            (normMrn && r.col9PatientCode.trim().toLowerCase() === normMrn) ||
            (normName && r.col4Name.trim().toLowerCase() === normName),
        );
        const emptyIdx = normalizedRows.findIndex((r) => isAdmissionRowEmpty(r));
        const destIdx = existingIdx >= 0 ? existingIdx : emptyIdx >= 0 ? emptyIdx : normalizedRows.length;
        const orderNumber =
          destIdx < normalizedRows.length
            ? parseInt(normalizedRows[destIdx].col2OrderMonth || '', 10) || destIdx + 1
            : normalizedRows.length + 1;

        const {row: filledRow} = buildAdmissionRowFromPatient(patient, {
          orderNumber,
          existingDocuments: documents,
          existingRow: destIdx < normalizedRows.length ? normalizedRows[destIdx] : undefined,
        });

        next[regField.key] =
          destIdx < normalizedRows.length
            ? normalizedRows.map((r, i) => (i === destIdx ? filledRow : r))
            : [...normalizedRows, filledRow];
      }

      const consultField = activeTemplate?.schemaJson.sections
        .flatMap((s) => s.fields)
        .find((f) => f.type === 'consultation_register_table');
      if (consultField) {
        const rawList = Array.isArray(prev[consultField.key])
          ? (prev[consultField.key] as Array<Record<string, unknown>>)
          : [];
        const normalizedRows: ConsultationRegisterRow[] = rawList.map((item) => {
          const base = createEmptyConsultationRow();
          if (item && typeof item === 'object') {
            for (const col of CONSULTATION_REGISTER_COLUMNS) {
              const v = item[col.key];
              if (v !== undefined && v !== null) base[col.key] = String(v);
            }
          }
          return base;
        });
        const emptyIdx = normalizedRows.findIndex((r) => isConsultationRowEmpty(r));
        const destIdx = emptyIdx >= 0 ? emptyIdx : normalizedRows.length;
        const orderNumber =
          destIdx < normalizedRows.length
            ? parseInt(normalizedRows[destIdx].col2Order || '', 10) || destIdx + 1
            : normalizedRows.length + 1;
        const {row: filledRow} = buildConsultationRowFromPatient(patient, {
          orderNumber,
          existingDocuments: documents,
          existingRow: destIdx < normalizedRows.length ? normalizedRows[destIdx] : undefined,
        });
        next[consultField.key] =
          destIdx < normalizedRows.length
            ? normalizedRows.map((r, i) => (i === destIdx ? filledRow : r))
            : [...normalizedRows, filledRow];
      }

      return next;
    });
    setIsDirty(true);
    showToast(`Auto-filled patient profile: ${patient.fullName} (${patient.mrn}).`);
  };

  const handleApplyStaffAutofill = () => {
    const p = currentUserProfile;
    const name = p?.displayName || activeSession?.displayName || '';
    setFormData((prev) => ({
      ...prev,
      ...(name ? {clinician_name: name, provider_name: name, author_name: name, signed_by: name, physician_name: name} : {}),
      ...(p?.licenseNumber ? {license_number: p.licenseNumber, clinician_license: p.licenseNumber, reg_number: p.licenseNumber} : {}),
      ...(p?.jobTitle ? {clinician_title: p.jobTitle, title_role: p.jobTitle} : {}),
      ...(p?.departmentCode ? {department: p.departmentCode} : {}),
      ...(p?.phone ? {clinician_phone: p.phone} : {}),
      ...(p?.facility ? {facility: p.facility} : {}),
      ...(p?.signatureDataUrl ? {clinician_signature: p.signatureDataUrl, signature: p.signatureDataUrl, provider_signature: p.signatureDataUrl} : {}),
    }));
    setIsDirty(true);
    showToast(`Auto-filled staff credentials for ${name || 'your account'}.`);
  };

  const handlePrint = async (modeOverride?: 'fill' | 'blank') => {
    const targetMode = modeOverride ?? editorMode;
    if (modeOverride && modeOverride !== editorMode) {
      setEditorMode(modeOverride);
    }
    if (activeDocument && isOnline) {
      void authFetch(`/api/v1/documents/${activeDocument.id}/print-log`, {
        method: 'POST',
        body: JSON.stringify({mode: targetMode === 'blank' ? 'BLANK' : 'FILLED'}),
      })
        .then((r) => r.json())
        .then((d: {document?: DocumentInstance}) => {
          if (d.document) setActiveDocument(d.document);
        })
        .catch(() => {});
    }
    applyPrintPageSize(editorPaperSize, activeTemplate?.orientation ?? 'PORTRAIT');
    window.setTimeout(() => window.print(), 80);
  };

  const openTemplateByCode = async (code: string, prefillData?: Record<string, unknown>) => {
    try {
      const res = await authFetch(`/api/v1/templates/${encodeURIComponent(code)}`);
      if (!res.ok) {
        showToast(`Template ${code} not available.`);
        return;
      }
      const data = (await res.json()) as {template?: DocumentTemplate};
      if (data.template) {
        openTemplate(data.template, 'fill', undefined, prefillData);
        if (prefillData && Object.keys(prefillData).length > 0) {
          showToast(`Auto-filled ${data.template.title} from directory.`);
        }
      }
    } catch {
      showToast('Could not open template while offline.');
    }
  };

  const handleApplyVendorAutofill = (vendor: VendorRecord) => {
    const contactLine = [vendor.contactName, vendor.contactPhone, vendor.contactEmail]
      .filter(Boolean)
      .join(' · ');
    const updates: Record<string, unknown> = {
      vendor_name: vendor.name,
      supplier_name: vendor.name,
      vendor_code: vendor.taxId ? `${vendor.code} / ${vendor.taxId}` : vendor.code,
      vendor_reg: vendor.taxId || vendor.code,
      vendor_contact: contactLine,
      payment_terms: vendor.paymentTerms || 'Net 30',
    };
    setFormData((prev) => ({...prev, ...updates}));
    setIsDirty(true);
    for (const [k, v] of Object.entries(updates)) {
      collab.sendFieldDelta(k, v);
    }
    showToast(`Auto-filled vendor details for ${vendor.name}.`);
  };

  const handleAddComment = async (payload: {body: string; sectionTitle?: string; mentionedEmails?: string[]}) => {
    if (!activeDocument || !activeSession) return;
    const res = await authFetch(`/api/v1/documents/${activeDocument.id}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as {comment: DocumentComment};
      setComments((prev) => (prev.some((c) => c.id === data.comment.id) ? prev : [data.comment, ...prev]));
      if (payload.mentionedEmails?.length) {
        showToast(`Notified ${payload.mentionedEmails.length} teammate(s) via @mention.`);
      }
    }
  };

  const handleToggleResolve = async (commentId: number, resolved: boolean) => {
    const res = await authFetch(`/api/v1/comments/${commentId}`, {
      method: 'PATCH',
      body: JSON.stringify({resolved}),
    });
    if (res.ok) {
      const data = (await res.json()) as {comment: DocumentComment};
      setComments((prev) => prev.map((c) => (c.id === commentId ? data.comment : c)));
    }
  };

  const handleRestoreVersion = async (versionNumber: number) => {
    if (!activeDocument || !activeSession) return;
    const res = await authFetch(
      `/api/v1/documents/${activeDocument.id}/versions/${versionNumber}/restore`,
      {method: 'POST'},
    );
    if (res.ok) {
      const data = (await res.json()) as {document: DocumentInstance};
      setActiveDocument(data.document);
      setFormData((data.document.formData as Record<string, unknown>) ?? {});
      setIsDirty(false);
      const verRes = await authFetch(`/api/v1/documents/${activeDocument.id}/versions`);
      if (verRes.ok) {
        const verData = (await verRes.json()) as {versions: DocumentVersion[]};
        setVersions(verData.versions);
      }
      showToast(`Restored revision v${versionNumber} as v${data.document.versionNumber}.`);
    }
  };

  const handleCosignDoc = async (targetDoc: DocumentInstance) => {
    if (!activeSession) return;
    try {
      const res = await authFetch(`/api/v1/documents/${targetDoc.id}/cosign`, {
        method: 'POST',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(body.error ?? 'Unable to apply co-signature.');
      }
      const data = (await res.json()) as {document: DocumentInstance};
      if (activeDocument?.id === targetDoc.id) setActiveDocument(data.document);
      void refreshCatalog();
      void refreshPatientsAndQueue();
      setQueueRefreshTick((t) => t + 1);
      showToast(`Attending co-signature applied to ${data.document.uid}.`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Co-signature failed.';
      setErrorBanner(msg);
      showToast(msg);
    }
  };

  const handleCosign = async () => {
    if (!activeDocument) return;
    await handleCosignDoc(activeDocument);
  };

  const handleDeleteDraft = async (doc: DocumentInstance) => {
    if (!isOnline) {
      showToast('Connect to the internet to delete a saved draft.');
      return;
    }
    setDeletingDraftId(doc.id);
    try {
      const res = await authFetch(`/api/v1/documents/${doc.id}`, {method: 'DELETE'});
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(errBody.error ?? `Failed to delete draft (${res.status})`);
      }
      setDocuments((prev) => prev.filter((item) => item.id !== doc.id));
      setSelectedRecordIds((prev) => {
        if (!prev.has(doc.id)) return prev;
        const next = new Set(prev);
        next.delete(doc.id);
        return next;
      });
      if (activeDocument?.id === doc.id) {
        setActiveDocument(null);
      }
      setConfirmDeleteId(null);
      showToast(`Deleted draft ${doc.uid}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete draft.');
    } finally {
      setDeletingDraftId(null);
    }
  };

  const handleExportDocument = async (
    docId: number,
    uid: string,
    format: 'json' | 'fhir' | 'hl7' | 'csv' | 'erp_csv',
  ) => {
    setExportMenuOpen(false);
    try {
      const res = await authFetch(`/api/v1/documents/${docId}/export?format=${format}`);
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(errBody.error ?? `Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const ext =
        format === 'fhir'
          ? 'fhir.json'
          : format === 'hl7'
            ? 'hl7'
            : format === 'erp_csv'
              ? 'erp.csv'
              : format;
      const a = document.createElement('a');
      a.href = url;
      a.download = `${uid}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(
        format === 'fhir'
          ? `Exported ${uid} as HL7 FHIR R4 Bundle.`
          : format === 'hl7'
            ? `Exported ${uid} as HL7 v2.5.1 (.hl7).`
            : format === 'erp_csv'
              ? `Exported ${uid} as ERP Accounting CSV.`
              : `Exported ${uid} as ${format.toUpperCase()}.`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const applyTemplateDownloadCount = (code: string, nextCount: number) => {
    const upper = code.toUpperCase();
    setTemplates((prev) =>
      prev.map((t) => (t.code.toUpperCase() === upper ? {...t, downloadCount: nextCount} : t)),
    );
    setActiveTemplate((prev) =>
      prev && prev.code.toUpperCase() === upper ? {...prev, downloadCount: nextCount} : prev,
    );
    setPreviewTemplate((prev) =>
      prev && prev.code.toUpperCase() === upper ? {...prev, downloadCount: nextCount} : prev,
    );
  };

  const recordTemplateDownload = (code: string) => {
    if (!isOnline) return;
    void authFetch(`/api/v1/templates/${encodeURIComponent(code)}/download`, {
      method: 'POST',
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {downloadCount?: number};
        if (typeof data.downloadCount === 'number') {
          applyTemplateDownloadCount(code, data.downloadCount);
        }
      })
      .catch(() => {});
  };

  const logDocumentDownload = (docId: number, format: 'PDF' | 'HTML', mode: 'fill' | 'blank', paperSize: PaperSize, templateCode?: string) => {
    if (!isOnline) return;
    void authFetch(`/api/v1/documents/${docId}/download-log`, {
      method: 'POST',
      body: JSON.stringify({
        format,
        mode: mode === 'blank' ? 'BLANK' : 'FILLED',
        paperSize,
      }),
    })
      .then(async (res) => {
        if (!res.ok || !templateCode) return;
        const data = (await res.json()) as {downloadCount?: number | null};
        if (typeof data.downloadCount === 'number') {
          applyTemplateDownloadCount(templateCode, data.downloadCount);
        }
      })
      .catch(() => {});
  };

  const handleDownloadEditorPdf = async (modeOverride?: 'fill' | 'blank') => {
    if (!activeTemplate) return;
    const targetMode = modeOverride ?? editorMode;
    setExportMenuOpen(false);
    setDownloadingKey('editor-pdf');
    try {
      // Guarantee every filled PDF downloaded while signed in & online is persisted
      // with a genuine, live-verifiable registry UID, SHA-256 hash, and QR code.
      let docForPdf = activeDocument;
      const hasAnyFilledData = Object.entries(formData).some(
        ([k, v]) =>
          !k.startsWith('__') &&
          v !== null &&
          v !== undefined &&
          !(typeof v === 'string' && v.trim() === '') &&
          !(Array.isArray(v) && v.length === 0) &&
          v !== false,
      );
      if (
        targetMode === 'fill' &&
        isOnline &&
        activeSession &&
        !isLocked &&
        ((!docForPdf && hasAnyFilledData) || (docForPdf && isDirty))
      ) {
        const persisted = await handleSave(false);
        if (persisted) docForPdf = persisted;
      }

      const sheetEl = editorSheetRef.current?.querySelector('.print-sheet') as HTMLElement | null;
      const {downloadClinicalPdf} = await import('./lib/clinical-pdf.ts');
      const fileName = await downloadClinicalPdf({
        template: activeTemplate,
        document: docForPdf,
        formData,
        mode: targetMode,
        branding,
        paperSize: editorPaperSize,
        copyLabel: editorCopyLabel || undefined,
        primaryLang: editorLangPrefs.primaryLang,
        secondaryLang: editorLangPrefs.secondaryLang,
        sheetElement: sheetEl,
      });
      if (docForPdf) {
        logDocumentDownload(docForPdf.id, 'PDF', targetMode, editorPaperSize, activeTemplate.code);
      } else {
        recordTemplateDownload(activeTemplate.code);
      }
      showToast(
        docForPdf?.verificationCode
          ? `Downloaded QR-verified PDF (${docForPdf.verificationCode}): ${fileName}`
          : `Downloaded formatted PDF: ${fileName}`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadEditorHtml = async () => {
    if (!activeTemplate) return;
    setExportMenuOpen(false);
    setDownloadingKey('editor-html');
    try {
      const sheetEl = editorSheetRef.current?.querySelector('.print-sheet') as HTMLElement | null;
      const baseName = activeDocument?.uid
        ? `${activeDocument.uid}-${activeTemplate.code}`
        : `${activeTemplate.code}-${editorMode}-${editorPaperSize}`;
      const fileName = await downloadClinicalHtmlSnapshot(sheetEl, {
        fileNameBase: baseName,
        title: `${activeTemplate.title} (${activeDocument?.uid ?? activeTemplate.code})`,
        paperSize: editorPaperSize,
        orientation: activeTemplate.orientation,
      });
      if (activeDocument) {
        logDocumentDownload(activeDocument.id, 'HTML', editorMode, editorPaperSize, activeTemplate.code);
      } else {
        recordTemplateDownload(activeTemplate.code);
      }
      showToast(`Downloaded formatted HTML: ${fileName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'HTML download failed.');
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadTemplatePdf = async (tpl: DocumentTemplate) => {
    setDownloadingKey(`tpl-${tpl.code}`);
    try {
      const targetPaper = branding.defaultPaperSize ?? 'A4';
      const {downloadClinicalPdf} = await import('./lib/clinical-pdf.ts');
      const fileName = await downloadClinicalPdf({
        template: tpl,
        formData: {},
        mode: 'blank',
        branding,
        paperSize: targetPaper,
      });
      recordTemplateDownload(tpl.code);
      showToast(`Downloaded ${fileName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadRecordPdf = async (doc: DocumentInstance) => {
    setDownloadingKey(`doc-${doc.id}`);
    try {
      let tpl = templates.find((t) => t.code === doc.templateCode) ?? null;
      if (!tpl) {
        const res = await authFetch(`/api/v1/templates/${encodeURIComponent(doc.templateCode)}`);
        if (!res.ok) throw new Error('Unable to load template for PDF export.');
        const data = (await res.json()) as {template: DocumentTemplate};
        tpl = data.template;
      }
      const targetPaper = branding.defaultPaperSize ?? 'A4';
      const {downloadClinicalPdf} = await import('./lib/clinical-pdf.ts');
      const fileName = await downloadClinicalPdf({
        template: tpl,
        document: doc,
        formData: (doc.formData as Record<string, unknown>) ?? {},
        mode: 'fill',
        branding,
        paperSize: targetPaper,
      });
      logDocumentDownload(doc.id, 'PDF', 'fill', targetPaper, doc.templateCode);
      showToast(`Downloaded ${fileName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleBulkExportFinalizedZip = async () => {
    const targets =
      selectedFinalizedRecords.length > 0 ? selectedFinalizedRecords : finalizedVisibleRecords;
    if (targets.length === 0) {
      showToast('No finalized patient clinical records available for bulk ZIP export.');
      return;
    }

    const targetPaper = branding.defaultPaperSize ?? 'A4';
    setDownloadingKey('bulk-zip');
    setBulkZipProgress({current: 0, total: targets.length});

    try {
      const {exportFinalizedRecordsZip} = await import('./lib/clinical-bulk-zip.ts');
      const result = await exportFinalizedRecordsZip({
        documents: targets,
        branding,
        paperSize: targetPaper,
        resolveTemplate: async (templateCode) => {
          const cached = templates.find((t) => t.code === templateCode);
          if (cached) return cached;
          const res = await authFetch(`/api/v1/templates/${encodeURIComponent(templateCode)}`);
          if (!res.ok) {
            throw new Error(`Unable to load template ${templateCode} for PDF export.`);
          }
          const data = (await res.json()) as {template: DocumentTemplate};
          return data.template;
        },
        onProgress: ({current, total}) => {
          setBulkZipProgress({current, total});
        },
      });

      for (const docId of result.exportedIds) {
        logDocumentDownload(docId, 'PDF', 'fill', targetPaper);
      }
      setSelectedRecordIds(new Set());

      if (result.failed.length > 0) {
        showToast(
          `Downloaded ${result.exportedIds.length} finalized PDF(s) (${result.failed.length} skipped).`,
        );
      } else {
        showToast(
          `Downloaded ZIP bundle with ${result.exportedIds.length} finalized clinical PDF${result.exportedIds.length === 1 ? '' : 's'}.`,
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk ZIP export failed.');
    } finally {
      setBulkZipProgress(null);
      setDownloadingKey(null);
    }
  };

  const deptByCode = useMemo(
    () => new Map(departments.map((d) => [d.code, d])),
    [departments],
  );

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('opes.sidebarCollapsed.v1', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const roleUpper = (currentUserProfile?.role ?? '').toUpperCase();
    const isOps =
      roleUpper === 'EXECUTIVE' ||
      roleUpper === 'FINANCE_OFFICER' ||
      roleUpper === 'HR_MANAGER' ||
      roleUpper === 'PROCUREMENT_MANAGER' ||
      roleUpper === 'CASHIER';
    const isAdmin = roleUpper === 'ADMIN';

    const primaryIds = new Set<string>(
      isOps
        ? ['ops-hub', 'dashboard', 'queue', 'templates', 'records', 'vendors', 'analytics']
        : isAdmin
          ? ['dashboard', 'patients', 'templates', 'records', 'queue', 'admin-panel']
          : ['dashboard', 'patients', 'templates', 'records', 'queue'],
    );
    const activeKey =
      route === 'enterprise-dms' && enterpriseDmsInitialTab === 'capture'
        ? 'capture-queue'
        : route;

    if (primaryIds.has(activeKey)) return;
    if (
      [
        'intake-queue',
        'capture-queue',
        'packets',
        'studio',
        'hospital-book',
        'dms-vault',
      ].includes(activeKey)
    ) {
      setNavToolsOpen(true);
    } else if (
      [
        'queue',
        'ops-hub',
        'vendors',
        'enterprise-dms',
        'enterprise-suite',
        'audit',
        'verify',
        'analytics',
        'admin-panel',
        'branding',
        'api',
      ].includes(activeKey)
    ) {
      setNavAdminOpen(true);
    }
  }, [route, enterpriseDmsInitialTab, currentUserProfile?.role]);

  // Loading state while checking auth session
  if (!authReady) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <HospitalSeal size={36} src={branding.logoDataUrl} alt={branding.hospitalName} />
          <span>Loading {branding.hospitalName}…</span>
        </div>
      </div>
    );
  }

  const viewFallback = (
    <div className="flex items-center justify-center py-16 text-xs text-slate-500 gap-2">
      <Loader2 className="w-4 h-4 text-teal-clinical animate-spin" />
      <span>Loading view…</span>
    </div>
  );

  // Public external e-signature envelope link (/sign/:token)
  if (publicSignToken) {
    return (
      <Suspense fallback={viewFallback}>
        <PublicSignEnvelopeView token={publicSignToken} />
      </Suspense>
    );
  }

  // Public patient Release of Information (ROI) self-service portal (/roi-portal)
  if (publicRoiPortal) {
    return (
      <PublicChrome
        active="roi-portal"
        branding={branding}
        onNavigate={navigatePublic}
        onOpenLogin={() => navigatePublic('/login')}
        onOpenVerify={() => navigatePublic('/verify')}
        onOpenHospitalBook={() => navigatePublic('/hospital-book')}
        onOpenRoiPortal={() => navigatePublic('/roi-portal')}
      >
        <Suspense fallback={viewFallback}>
          <PublicRoiPortalView embedded onBackHome={() => navigatePublic('/')} />
        </Suspense>
      </PublicChrome>
    );
  }

  // Zero-login Patient QR Pre-Check-In Portal (works for patients & staff previewing a QR link)
  if (publicIntakeToken) {
    return (
      <Suspense fallback={viewFallback}>
        <PublicIntakePortal token={publicIntakeToken} onBackHome={() => navigatePublic('/')} />
      </Suspense>
    );
  }

  // Public Blog directory & articles (accessible both publicly and when previewed from Admin Panel)
  if (publicBlogState.active) {
    return (
      <Suspense fallback={viewFallback}>
        <PublicBlogView
          slug={publicBlogState.slug}
          branding={branding}
          onNavigate={navigatePublic}
          onOpenLogin={() => navigatePublic(activeSession ? '/' : '/login')}
          onOpenVerify={() => {
            setPublicVerifyMode(true);
            navigatePublic('/verify');
          }}
          onOpenHospitalBook={() => {
            setPublicHospitalBookMode(true);
            navigatePublic('/hospital-book');
          }}
          onOpenRoiPortal={() => navigatePublic('/roi-portal')}
        />
      </Suspense>
    );
  }

  // Public & In-Workspace Documentation Portal (/docs & /docs/:section)
  if (publicDocsState.active) {
    return (
      <Suspense fallback={viewFallback}>
        <PublicDocsView
          section={publicDocsState.section}
          branding={branding}
          isSignedIn={Boolean(activeSession)}
          onNavigate={navigatePublic}
          onOpenLogin={() => navigatePublic(activeSession ? '/' : '/login')}
          onOpenVerify={() => {
            setPublicVerifyMode(true);
            navigatePublic('/verify');
          }}
          onOpenHospitalBook={() => {
            setPublicHospitalBookMode(true);
            navigatePublic('/hospital-book');
          }}
          onOpenRoiPortal={() => navigatePublic('/roi-portal')}
          onReturnToWorkspace={() => navigatePublic('/')}
        />
      </Suspense>
    );
  }

  // Public & In-Workspace How-To Playbooks Hub (/how-to & /how-to/:slug)
  if (publicHowToState.active) {
    return (
      <Suspense fallback={viewFallback}>
        <PublicHowToView
          slug={publicHowToState.slug}
          branding={branding}
          isSignedIn={Boolean(activeSession)}
          onNavigate={navigatePublic}
          onOpenLogin={() => navigatePublic(activeSession ? '/' : '/login')}
          onOpenVerify={() => {
            setPublicVerifyMode(true);
            navigatePublic('/verify');
          }}
          onOpenHospitalBook={() => {
            setPublicHospitalBookMode(true);
            navigatePublic('/hospital-book');
          }}
          onOpenRoiPortal={() => navigatePublic('/roi-portal')}
          onReturnToWorkspace={() => navigatePublic('/')}
        />
      </Suspense>
    );
  }

  // Public Hospital Self-Onboarding (/get-started)
  if (publicPath === '/get-started' || publicPath === '/get-started/') {
    return (
      <Suspense fallback={viewFallback}>
        <PublicOnboardingView
          branding={branding}
          onNavigate={navigatePublic}
          onOpenLogin={() => navigatePublic(activeSession ? '/' : '/login')}
          onOpenVerify={() => {
            setPublicVerifyMode(true);
            navigatePublic('/verify');
          }}
          onOpenHospitalBook={() => {
            setPublicHospitalBookMode(true);
            navigatePublic('/hospital-book');
          }}
          onOpenRoiPortal={() => navigatePublic('/roi-portal')}
          onProvisionedSession={(token, profile, tenantId) => {
            setStaffSession(token, profile);
            setActiveTenantId(tenantId);
            try {
              window.localStorage.setItem('opes.activeTenantId.v1', String(tenantId));
            } catch {
              // ignore
            }
            navigatePublic('/');
            setRoute('dashboard');
            void refreshInstitutions();
            void refreshPatientsAndQueue();
            void refreshCatalog();
            void refreshDepartmentOverrides();
          }}
        />
      </Suspense>
    );
  }

  // Public Plans & Future Checkout (/pricing)
  if (publicPath === '/pricing' || publicPath === '/pricing/') {
    return (
      <Suspense fallback={viewFallback}>
        <PublicPricingView
          branding={branding}
          onNavigate={navigatePublic}
          onOpenLogin={() => navigatePublic(activeSession ? '/' : '/login')}
          onOpenVerify={() => {
            setPublicVerifyMode(true);
            navigatePublic('/verify');
          }}
          onOpenHospitalBook={() => {
            setPublicHospitalBookMode(true);
            navigatePublic('/hospital-book');
          }}
          onOpenRoiPortal={() => navigatePublic('/roi-portal')}
        />
      </Suspense>
    );
  }

  // Public read-only shared document link (for external vendors/signees)
  if (shareToken) {
    return (
      <Suspense fallback={viewFallback}>
        <SharedDocView token={shareToken} />
      </Suspense>
    );
  }

  // Public QR verification view for signed-out users scanning printed documents
  if (!activeSession && (publicVerifyMode || publicPath === '/verify' || publicPath === '/verify/')) {
    return (
      <PublicChrome
        active="verify"
        hideFooterOnMobile
        branding={branding}
        onNavigate={navigatePublic}
        onOpenLogin={() => navigatePublic('/login')}
        onOpenVerify={() => navigatePublic('/verify')}
        onOpenHospitalBook={() => navigatePublic('/hospital-book')}
        onOpenRoiPortal={() => navigatePublic('/roi-portal')}
      >
        <Suspense fallback={viewFallback}>
          <VerifyView initialCode={verifyInitialCode} />
        </Suspense>
      </PublicChrome>
    );
  }

  // Public Hospital Book Designer view (blank booklets only; no patient data exposed)
  if (!activeSession && (publicHospitalBookMode || publicPath === '/hospital-book' || publicPath === '/hospital-book/')) {
    return (
      <PublicChrome
        active="hospital-book"
        branding={branding}
        onNavigate={navigatePublic}
        onOpenLogin={() => navigatePublic('/login')}
        onOpenVerify={() => navigatePublic('/verify')}
        onOpenHospitalBook={() => navigatePublic('/hospital-book')}
        onOpenRoiPortal={() => navigatePublic('/roi-portal')}
      >
        <Suspense fallback={viewFallback}>
          <HospitalBookDesignerView branding={branding} patients={[]} onToast={showToast} />
        </Suspense>
        {toast && (
          <div className="no-print fixed bottom-20 md:bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-md bg-navy px-4 py-2.5 text-xs font-medium text-white">
            <Check className="w-3.5 h-3.5 text-white shrink-0" />
            <span>{toast}</span>
          </div>
        )}
      </PublicChrome>
    );
  }

  // Signed-out public site & simplified login route
  if (!activeSession) {
    const cleanPath = publicPath.replace(/\/+$/, '') || '/';
    if (cleanPath === '/login' || cleanPath === '/signin') {
      return (
        <LoginScreen
          onStaffSignIn={handleStaffSignIn}
          onStaffMfaVerify={handleStaffMfaVerify}
          onStaffPinSignIn={handleStaffPinSignIn}
          onDemoSignIn={handleDemoSignIn}
          onBackHome={() => navigatePublic('/')}
          onOpenRoiPortal={() => navigatePublic('/roi-portal')}
          onOpenVerify={() => {
            setPublicVerifyMode(true);
            navigatePublic('/verify');
          }}
          onOpenHospitalBook={() => {
            setPublicHospitalBookMode(true);
            navigatePublic('/hospital-book');
          }}
          authError={authError}
          branding={branding}
          totalTemplates={catalogSummary.totalTemplates || 1299}
          totalDepartments={departments.length || 29}
        />
      );
    }

    const formDetailMatch = cleanPath.match(/^\/directory\/([^/?#]+)$/);
    let publicPage: PublicPageId = 'home';
    let publicFormCode: string | null = null;
    let publicInitialType: 'CERTIFICATE' | undefined;
    if (formDetailMatch) {
      publicPage = 'form-detail';
      publicFormCode = decodeURIComponent(formDetailMatch[1]);
    } else if (cleanPath === '/certificates') {
      publicPage = 'directory';
      publicInitialType = 'CERTIFICATE';
    } else if (cleanPath === '/directory' || cleanPath === '/forms-directory') {
      publicPage = 'directory';
    } else if (cleanPath === '/departments') {
      publicPage = 'departments';
    } else if (cleanPath === '/about') {
      publicPage = 'about';
    } else if (cleanPath === '/faq') {
      publicPage = 'faq';
    } else if (cleanPath === '/contact') {
      publicPage = 'contact';
    } else if (cleanPath === '/security') {
      publicPage = 'security';
    } else if (cleanPath === '/privacy') {
      publicPage = 'privacy';
    } else if (cleanPath === '/terms') {
      publicPage = 'terms';
    }

    return (
      <PublicSite
        page={publicPage}
        formCode={publicFormCode}
        initialType={publicInitialType}
        branding={branding}
        totalTemplates={catalogSummary.totalTemplates || 1299}
        totalDepartments={departments.length || 29}
        onNavigate={navigatePublic}
        onOpenLogin={() => navigatePublic('/login')}
        onOpenVerify={() => {
          setPublicVerifyMode(true);
          navigatePublic('/verify');
        }}
        onOpenHospitalBook={() => {
          setPublicHospitalBookMode(true);
          navigatePublic('/hospital-book');
        }}
        onOpenRoiPortal={() => navigatePublic('/roi-portal')}
      />
    );
  }

  void language;

  const navRoleUpper = (currentUserProfile?.role ?? '').toUpperCase();
  const isOpsRole =
    navRoleUpper === 'EXECUTIVE' ||
    navRoleUpper === 'FINANCE_OFFICER' ||
    navRoleUpper === 'HR_MANAGER' ||
    navRoleUpper === 'PROCUREMENT_MANAGER' ||
    navRoleUpper === 'CASHIER';
  const isAdminRole = navRoleUpper === 'ADMIN';

  const navCatalogByKey: Record<string, LifecycleNavItem> = {
    dashboard: {key: 'dashboard', id: 'dashboard', label: tUi('ws.navDashboard'), icon: LayoutDashboard, iconColor: 'text-blue-600', modeHint: 'clinical'},
    queue: {
      key: 'queue',
      id: 'queue',
      label: tUi('ws.navQueue'),
      icon: CheckSquare,
      iconColor: 'text-emerald-600',
      badgeCount: queuePendingCount > 0 ? queuePendingCount : undefined,
    },
    'ops-hub': {key: 'ops-hub', id: 'ops-hub', label: tUi('ws.navOpsHub'), icon: Briefcase, iconColor: 'text-amber-600', modeHint: 'admin'},
    templates: {
      key: 'templates',
      id: 'templates',
      label: tUi('ws.navTemplates'),
      icon: ClipboardList,
      iconColor: 'text-indigo-600',
      badgeCount: catalogSummary.totalTemplates > 0 ? catalogSummary.totalTemplates : undefined,
    },
    patients: {key: 'patients', id: 'patients', label: tUi('ws.navPatients'), icon: Users, iconColor: 'text-teal-600'},
    records: {key: 'records', id: 'records', label: tUi('ws.navRecords'), icon: FolderOpen, iconColor: 'text-emerald-600'},
    'intake-queue': {key: 'intake-queue', id: 'intake-queue', label: tUi('ws.navIntakeQueue'), icon: QrCode, iconColor: 'text-teal-600'},
    'capture-queue': {
      key: 'capture-queue',
      id: 'enterprise-dms',
      label: tUi('dash.himStep1'),
      icon: ScanLine,
      iconColor: 'text-cyan-600',
      enterpriseTab: 'capture',
    },
    packets: {key: 'packets', id: 'packets', label: tUi('ws.navPackets'), icon: FileStack, iconColor: 'text-sky-600'},
    studio: {key: 'studio', id: 'studio', label: tUi('ws.navStudio'), icon: LayoutTemplate, iconColor: 'text-violet-600'},
    'hospital-book': {key: 'hospital-book', id: 'hospital-book', label: tUi('ws.navHospitalBook'), icon: BookText, iconColor: 'text-teal-600'},
    'dms-vault': {key: 'dms-vault', id: 'dms-vault', label: tUi('ws.navDmsVault'), icon: FolderArchive, iconColor: 'text-blue-600', dmsTab: 'vault'},
    vendors: {key: 'vendors', id: 'vendors', label: tUi('ws.navVendors'), icon: FileSignature, iconColor: 'text-orange-600', modeHint: 'admin'},
    'enterprise-dms': {
      key: 'enterprise-dms',
      id: 'enterprise-dms',
      label: tUi('ws.navHimGovernance'),
      icon: Layers,
      iconColor: 'text-indigo-600',
      enterpriseTab: 'deficiencies',
    },
    'enterprise-suite': {key: 'enterprise-suite', id: 'enterprise-suite', label: tUi('ws.navEnterpriseSuite'), icon: KeyRound, iconColor: 'text-amber-600'},
    audit: {key: 'audit', id: 'audit', label: tUi('ws.navAudit'), icon: History, iconColor: 'text-sky-600'},
    verify: {key: 'verify', id: 'verify', label: tUi('ws.navVerify'), icon: ShieldCheck, iconColor: 'text-emerald-600'},
    analytics: {key: 'analytics', id: 'analytics', label: tUi('ws.navAnalytics'), icon: BarChart3, iconColor: 'text-rose-600'},
    'admin-panel': {key: 'admin-panel', id: 'admin-panel', label: tUi('ws.navAdminPanel'), icon: ShieldCheck, iconColor: 'text-rose-600'},
    branding: {key: 'branding', id: 'branding', label: tUi('ws.navBranding'), icon: Building2, iconColor: 'text-teal-600'},
    api: {key: 'api', id: 'api', label: tUi('ws.navApi'), icon: Code2, iconColor: 'text-blue-600'},
  };

  const primaryKeys: string[] = isOpsRole
    ? ['ops-hub', 'dashboard', 'queue', 'templates', 'records', 'vendors', 'analytics']
    : isAdminRole
      ? ['dashboard', 'patients', 'templates', 'records', 'queue', 'admin-panel']
      : ['dashboard', 'patients', 'templates', 'records', 'queue'];

  const primaryKeySet = new Set(primaryKeys);
  const toolsKeys = [
    'intake-queue',
    'capture-queue',
    'packets',
    'studio',
    'hospital-book',
    'dms-vault',
  ].filter((k) => !primaryKeySet.has(k));

  const adminKeys = [
    'ops-hub',
    'vendors',
    'enterprise-dms',
    'enterprise-suite',
    'audit',
    'verify',
    'analytics',
    ...(isAdminRole ? ['admin-panel'] : []),
    'branding',
    'api',
  ].filter((k) => !primaryKeySet.has(k));

  const lifecycleNavGroups: LifecycleNavGroup[] = [
    {
      key: 'primary',
      stage: tUi('ws.stageDaily'),
      collapsible: false,
      items: primaryKeys.map((k) => navCatalogByKey[k]).filter(Boolean),
    },
    {
      key: 'tools',
      stage: tUi('ws.stageCapture'),
      collapsible: true,
      items: toolsKeys.map((k) => navCatalogByKey[k]).filter(Boolean),
    },
    {
      key: 'admin',
      stage: tUi('ws.stageGovernance'),
      collapsible: true,
      items: adminKeys.map((k) => navCatalogByKey[k]).filter(Boolean),
    },
  ];

  const isNavItemActive = (item: LifecycleNavItem): boolean => {
    if (item.key === 'capture-queue') {
      return route === 'enterprise-dms' && enterpriseDmsInitialTab === 'capture';
    }
    if (item.key === 'enterprise-dms') {
      return route === 'enterprise-dms' && enterpriseDmsInitialTab !== 'capture';
    }
    if (item.id === 'templates') {
      return route === 'templates' || (route === 'editor' && !activeDocument);
    }
    if (item.id === 'records') {
      return route === 'records' || (route === 'editor' && Boolean(activeDocument));
    }
    return route === item.id;
  };

  const handleLifecycleNavClick = (item: LifecycleNavItem, closeMobile = false) => {
    if (item.modeHint) {
      setWorkspaceMode(item.modeHint);
      try {
        window.localStorage.setItem('opes.workspaceMode.v1', item.modeHint);
      } catch {
        // ignore
      }
    }
    if (item.id === 'templates') {
      setSelectedDept('ALL');
      setSelectedType('ALL');
    }
    if (item.enterpriseTab) {
      setEnterpriseDmsInitialTab(item.enterpriseTab);
    }
    if (item.dmsTab) {
      setDmsInitialTab(item.dmsTab);
    }
    setSidebarFilterPanel(null);
    setRoute(item.id);
    if (closeMobile) setMobileMenuOpen(false);
  };

  const visibleCatalogDepts = departments.filter((dept) => {
    if (workspaceMode === 'admin') {
      return (ADMIN_OPS_DEPARTMENTS as readonly string[]).includes(dept.code);
    }
    return !(NON_PATIENT_DEPARTMENTS as readonly string[]).includes(dept.code);
  });

  const expandDesktopSidebar = () => {
    setSidebarCollapsed(false);
    try {
      window.localStorage.setItem('opes.sidebarCollapsed.v1', '0');
    } catch {
      // ignore storage quota errors
    }
  };

  const openSidebarCatalogPicker = (panel: 'types' | 'departments') => {
    setSidebarFilterPanel(panel);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileMenuOpen(true);
    } else if (sidebarCollapsed) {
      expandDesktopSidebar();
    }
  };

  const catalogFilterProps: CatalogFilterProps = {
    panel: sidebarFilterPanel,
    onChangePanel: setSidebarFilterPanel,
    departments: visibleCatalogDepts,
    allDocTypes: ALL_DOC_TYPES,
    selectedDept,
    selectedType,
    favoritesOnly,
    favoriteCount: favoriteCodes.length,
    lang: editorLangPrefs.primaryLang,
    onSelectDept: (deptCode) => {
      setSelectedDept(deptCode);
      setTemplatePage(1);
      setRoute('templates');
    },
    onSelectType: (docType) => {
      setSelectedType(docType);
      setFavoritesOnly(false);
      setTemplatePage(1);
      setRoute('templates');
    },
    onToggleFavorites: () => {
      setFavoritesOnly((v) => !v);
      setTemplatePage(1);
      setRoute('templates');
    },
    onResetFilters: () => {
      setSelectedDept('ALL');
      setSelectedType('ALL');
      setFavoritesOnly(false);
      setSearchQuery('');
      setDebouncedQuery('');
      setTemplatePage(1);
    },
  };

  const routeStageLabel: Record<AppRoute, string> = {
    dashboard: tUi('ws.stageDaily'),
    queue: tUi('ws.stageDaily'),
    'ops-hub': tUi('ws.stageDaily'),
    templates: tUi('ws.stageCapture'),
    packets: tUi('ws.stageCapture'),
    studio: tUi('ws.stageCapture'),
    'hospital-book': tUi('ws.stageCapture'),
    patients: tUi('ws.stageArchive'),
    records: tUi('ws.stageArchive'),
    'dms-vault': tUi('ws.stageArchive'),
    vendors: tUi('ws.stageArchive'),
    editor: tUi('ws.stageArchive'),
    'enterprise-dms':
      enterpriseDmsInitialTab === 'capture' ? tUi('ws.stageCapture') : tUi('ws.stageGovernance'),
    'enterprise-suite': tUi('ws.stageGovernance'),
    audit: tUi('ws.stageGovernance'),
    verify: tUi('ws.stageGovernance'),
    analytics: tUi('ws.stageGovernance'),
    branding: tUi('ws.stageSetup'),
    api: tUi('ws.stageSetup'),
    account: tUi('ws.stageSetup'),
    'admin-panel': tUi('ws.stageSetup'),
    'intake-queue': tUi('ws.stageCapture'),
  };

  const routeTitle: Record<AppRoute, string> = {
    dashboard: tUi('ws.navDashboard'),
    'ops-hub': tUi('ws.navOpsHub'),
    vendors: tUi('ws.navVendors'),
    'dms-vault': tUi('ws.navDmsVault'),
    'enterprise-dms':
      enterpriseDmsInitialTab === 'capture' ? tUi('dash.himStep1') : tUi('ws.navHimGovernance'),
    'enterprise-suite': tUi('ws.navEnterpriseSuite'),
    templates: (() => {
      const parts = [tUi('ws.navTemplates')];
      if (selectedDept !== 'ALL') {
        parts.push(deptByCode.get(selectedDept)?.name ?? selectedDept);
      }
      if (selectedType !== 'ALL') {
        parts.push(DOCUMENT_TYPE_LABELS[selectedType as DocumentTypeCode] ?? selectedType);
      }
      return parts.join(' / ');
    })(),
    studio: tUi('ws.navStudio'),
    packets: tUi('ws.navPackets'),
    records: tUi('ws.navRecords'),
    queue: tUi('ws.navQueue'),
    patients: tUi('ws.navPatients'),
    analytics: tUi('ws.navAnalytics'),
    editor: activeDocument
      ? `${tUi('ws.tabRecords')} / ${activeDocument.uid}`
      : `${tUi('ws.navTemplates')} / ${activeTemplate?.code ?? ''}`,
    branding: tUi('ws.navBranding'),
    'hospital-book': tUi('ws.navHospitalBook'),
    account: tUi('ws.navAccount'),
    verify: tUi('ws.navVerify'),
    api: tUi('ws.navApi'),
    audit: tUi('ws.navAudit'),
    'admin-panel': tUi('ws.navAdminPanel'),
    'intake-queue': tUi('ws.navIntakeQueue'),
  };

  const displayName = activeSession.displayName || activeSession.email?.split('@')[0] || tUi('ws.clinician');
  const isLocked = Boolean(activeDocument?.lockedAt);
  const totalPages = Math.max(1, Math.ceil(templateTotal / PAGE_SIZE));
  const rangeStart = templateTotal === 0 ? 0 : (templatePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(templatePage * PAGE_SIZE, templateTotal);

  return (
    <div dir={dir} className="workspace-glass-shell min-h-screen w-full max-w-full overflow-x-clip flex bg-white text-slate-900">
      {/* Desktop Simplified Role-Aware Sidebar (hidden on Admin cPanel so only one sidebar renders) */}
      {route !== 'admin-panel' && (
        <WorkspaceSidebar
          branding={branding}
          sidebarCollapsed={sidebarCollapsed}
          lifecycleNavGroups={lifecycleNavGroups}
          navToolsOpen={navToolsOpen}
          navAdminOpen={navAdminOpen}
          onToggleTools={() => setNavToolsOpen((v) => !v)}
          onToggleAdmin={() => setNavAdminOpen((v) => !v)}
          isNavItemActive={isNavItemActive}
          onNavItemClick={handleLifecycleNavClick}
          queuePendingCount={queuePendingCount}
          route={route}
          onOpenAccount={() => setRoute('account')}
          displayName={displayName}
          userEmail={activeSession.email ?? ''}
          onOpenPinSwitch={() => setPinModalOpen(true)}
          onSignOut={() => void handleSignOut()}
          catalogFilter={catalogFilterProps}
          onExpandSidebar={expandDesktopSidebar}
          onOpenDocs={() => navigatePublic('/docs')}
          onOpenHowTo={() => navigatePublic('/how-to')}
        />
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Calm Contextual Breadcrumb Top Bar */}
        <header className="no-print sticky top-0 z-30 h-14 glass-chrome border-b border-slate-200 px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 -ms-1 text-navy hover:bg-slate-100 rounded-md cursor-pointer shrink-0"
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            {route === 'admin-panel' ? (
              <button
                type="button"
                onClick={() => setRoute('dashboard')}
                className="hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 -ms-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:border-navy hover:bg-slate-50 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                Back to Workspace
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                className="hidden lg:inline-flex items-center justify-center w-8 h-8 -ms-1.5 text-slate-500 hover:text-navy hover:bg-slate-100 rounded-md cursor-pointer shrink-0"
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4 rtl:rotate-180" />
                ) : (
                  <PanelLeftClose className="w-4 h-4 rtl:rotate-180" />
                )}
              </button>
            )}
            <div className="flex items-center gap-1.5 min-w-0 text-sm">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap shrink-0">
                {routeStageLabel[route]}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
              <span className="font-semibold text-navy truncate">
                {routeTitle[route]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {institutions.length >= 2 && (
              <label className="hidden lg:inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 max-w-[140px] xl:max-w-[190px]">
                <Building2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span className="sr-only">Active Campus</span>
                <select
                  value={activeTenantId ?? ''}
                  onChange={(e) => {
                    const nextId = e.target.value ? Number(e.target.value) : null;
                    setActiveTenantId(nextId);
                    try {
                      if (nextId) window.localStorage.setItem('opes.activeTenantId.v1', String(nextId));
                      else window.localStorage.removeItem('opes.activeTenantId.v1');
                    } catch {
                      // ignore
                    }
                    const chosen = institutions.find((i) => i.id === nextId);
                    void refreshPatientsAndQueue();
                    void refreshCatalog();
                    setQueueRefreshTick((t) => t + 1);
                    showToast(
                      chosen ? `Switched active campus to ${chosen.name}.` : 'Showing all hospital campuses.',
                    );
                  }}
                  className="bg-transparent text-xs font-medium text-navy focus:outline-none max-w-[110px] xl:max-w-[155px] truncate cursor-pointer"
                >
                  <option value="">{tUi('ws.campusAll')} ({institutions.length})</option>
                  {institutions.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(!isOnline || pendingSync.total > 0 || syncingQueue) && (
              <button
                type="button"
                onClick={() => setOfflineSyncModalOpen(true)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                  pendingSync.conflictCount > 0
                    ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                    : !isOnline
                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-navy'
                }`}
                title="Open Offline IndexedDB Workspace & Conflict Sync Center"
              >
                {!isOnline ? (
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                ) : syncingQueue ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Database className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden xl:inline">
                  {pendingSync.conflictCount > 0
                    ? `${pendingSync.conflictCount} ${pendingSync.conflictCount === 1 ? tUi('ws.conflict') : tUi('ws.conflicts')}`
                    : pendingSync.queueCount > 0
                      ? `${tUi('ws.sync')} (${pendingSync.queueCount})`
                      : !isOnline
                        ? tUi('ws.offline')
                        : tUi('ws.sync')}
                </span>
                {pendingSync.total > 0 && (
                  <span className="font-mono text-xs font-bold tabular-nums">({pendingSync.total})</span>
                )}
              </button>
            )}

            <GlobalAjaxSearch
              onNavigate={(targetRoute) => {
                setRoute(targetRoute as AppRoute);
                setMobileMenuOpen(false);
              }}
              onOpenTemplates={(deptCode, initialQuery = '') => {
                setSelectedDept(deptCode);
                setSelectedType('ALL');
                setSearchQuery(initialQuery);
                setDebouncedQuery(initialQuery);
                setRoute('templates');
              }}
              onOpenTemplate={(tpl) => openTemplate(tpl, 'fill')}
              onOpenDocument={(docId) => void openDocument(docId, 'fill')}
              onOpenPatient={(mrn) => {
                if (mrn) setFocusPatientMrn(mrn);
                setRoute('patients');
              }}
              onOpenVault={() => {
                setDmsInitialTab('vault');
                setRoute('dms-vault');
              }}
              onOpenPalette={() => setCommandPaletteOpen(true)}
            />
            <HeaderLanguageButton />
            <NotificationBell
              userKey={activeSession.uid}
              refreshTick={queueRefreshTick}
              onOpenDocument={(docId) => void openDocument(docId, 'fill')}
              onOpenQueue={() => setRoute('queue')}
              onOpenVendors={() => setRoute('vendors')}
              onOpenDmsPolicies={() => {
                setDmsInitialTab('policies');
                setRoute('dms-vault');
              }}
            />
            <button
              type="button"
              onClick={() => {
                setSelectedDept('ALL');
                setSelectedType('ALL');
                setRoute('templates');
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-white" />
              {tUi('ws.newForm')}
            </button>
          </div>
        </header>

        {/* Responsive Mobile Slide-Over Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="no-print lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-[85vw] max-w-xs glass-chrome h-full flex flex-col border-e border-slate-200">
              <div className="h-14 px-4 flex items-center justify-between gap-2 border-b border-slate-200 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  {branding.hospitalName === 'OPES CDMS' && !branding.logoDataUrl ? (
                    <OpesBrandLockup markSize={26} />
                  ) : (
                    <>
                      <HospitalSeal size={28} src={branding.logoDataUrl} alt={branding.hospitalName} />
                      <span className="font-display text-sm font-bold text-navy-hover truncate">
                        {branding.hospitalName}
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {sidebarFilterPanel !== null ? (
                <SidebarCatalogDrillPanel
                  catalog={catalogFilterProps}
                  onAfterSelect={() => setMobileMenuOpen(false)}
                />
              ) : (
                <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
                  {institutions.length >= 2 && (
                    <label className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700">
                      <Building2 className="w-4 h-4 text-teal-600 shrink-0" />
                      <select
                        value={activeTenantId ?? ''}
                        onChange={(e) => {
                          const nextId = e.target.value ? Number(e.target.value) : null;
                          setActiveTenantId(nextId);
                          try {
                            if (nextId) window.localStorage.setItem('opes.activeTenantId.v1', String(nextId));
                            else window.localStorage.removeItem('opes.activeTenantId.v1');
                          } catch {
                            // ignore
                          }
                          const chosen = institutions.find((i) => i.id === nextId);
                          void refreshPatientsAndQueue();
                          void refreshCatalog();
                          setQueueRefreshTick((t) => t + 1);
                          showToast(
                            chosen ? `Switched active campus to ${chosen.name}.` : 'Showing all hospital campuses.',
                          );
                        }}
                        className="flex-1 bg-transparent text-xs font-semibold text-navy focus:outline-none"
                      >
                        <option value="">{tUi('ws.campusAll')} ({institutions.length})</option>
                        {institutions.map((inst) => (
                          <option key={inst.id} value={inst.id}>
                            {inst.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {lifecycleNavGroups.map((group) => {
                    const isOpen =
                      !group.collapsible || (group.key === 'tools' ? navToolsOpen : navAdminOpen);
                    const toggleGroup = () => {
                      if (group.key === 'tools') setNavToolsOpen((v) => !v);
                      else if (group.key === 'admin') setNavAdminOpen((v) => !v);
                    };
                    return (
                      <div key={group.key}>
                        <div
                          className={`space-y-0.5 ${group.key !== 'primary' ? 'pt-3 border-t border-slate-100' : ''}`}
                        >
                          {group.collapsible ? (
                            <button
                              type="button"
                              onClick={toggleGroup}
                              aria-expanded={isOpen}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-navy rounded-md cursor-pointer"
                            >
                              <span className="truncate">{group.stage}</span>
                              {isOpen ? (
                                <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
                              ) : (
                                <ChevronRight className="w-4 h-4 shrink-0 text-slate-400 rtl:rotate-180" />
                              )}
                            </button>
                          ) : (
                            <div className="px-2.5 pb-1 text-xs font-semibold text-slate-500">
                              {group.stage}
                            </div>
                          )}
                          {isOpen &&
                            group.items.map((item) => {
                              const Icon = item.icon;
                              const active = isNavItemActive(item);
                              return (
                                <button
                                  key={item.key}
                                  type="button"
                                  onClick={() => handleLifecycleNavClick(item, true)}
                                  className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-navy text-white'
                                      : 'text-slate-700 hover:bg-slate-100'
                                  }`}
                                >
                                  <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-white' : item.iconColor || 'text-blue-600'}`} />
                                  <span className="flex-1 text-start truncate">{item.label}</span>
                                  {typeof item.badgeCount === 'number' && (
                                    <span
                                      className={`text-xs font-mono tabular-nums ${
                                        active ? 'text-slate-200' : 'text-slate-400'
                                      }`}
                                    >
                                      {item.badgeCount.toLocaleString()}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                        </div>
                        {group.key === 'primary' && (
                          <div className="mt-3">
                            <SidebarCatalogTriggers
                              catalog={catalogFilterProps}
                              onExpandAndOpen={(panel) => setSidebarFilterPanel(panel)}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </nav>
              )}

              <div className="p-3 border-t border-slate-200 space-y-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setRoute('account');
                  }}
                  className="w-full flex items-center gap-2.5 p-1.5 rounded-md text-start hover:bg-slate-50 cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full bg-navy text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {getInitials(displayName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-900 truncate">{displayName}</div>
                    <div className="text-xs text-slate-500 truncate">{activeSession.email}</div>
                  </div>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setPinModalOpen(true);
                    }}
                    className="flex-1 px-2.5 py-2 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    {tUi('ws.wardPin')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="flex-1 px-3 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
                  >
                    {tUi('ws.signOutShort')}
                  </button>
                </div>
                <PWAInstallButton />
              </div>
            </div>
          </div>
        )}

        {/* Error / Info Banner */}
        {errorBanner && (
          <div className="no-print bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 text-xs text-amber-900 flex items-center justify-between gap-4">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-navy hover:opacity-80 cursor-pointer"
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5 text-navy" />
            </button>
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 min-w-0 pb-16 lg:pb-0">
          <Suspense fallback={viewFallback}>
          {route === 'dashboard' && (
            <div className="space-y-4">
              <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 pt-4 empty:hidden">
                <ResumeDraftsStrip
                  key={`dash-drafts-${draftsStripTick}`}
                  documents={documents}
                  templates={templates}
                  onResumeTemplateCode={(code) => void openTemplateByCode(code)}
                  onResumeDocumentId={(id) => void openDocument(id, 'fill')}
                  onDraftDiscarded={() => setDraftsStripTick((t) => t + 1)}
                />
              </div>
              <DashboardView
                userName={displayName}
                hospitalName={branding.hospitalName}
                departments={departments}
                templates={templates}
                totalTemplates={catalogSummary.totalTemplates || templateTotal}
                notesCount={notesCount}
                documents={documents}
                onOpenTemplates={(deptCode = 'ALL', initialQuery = '') => {
                  setSelectedDept(deptCode);
                  setSelectedType('ALL');
                  setSearchQuery(initialQuery);
                  setDebouncedQuery(initialQuery);
                  setRoute('templates');
                }}
                onOpenNotes={() => {
                  setSelectedDept('ALL');
                  setSelectedType('NOTE');
                  setRoute('templates');
                }}
                onOpenBranding={() => setRoute('branding')}
                onOpenRecords={(status = 'ALL', initialQuery = '') => {
                  setRecordStatusFilter(status);
                  if (initialQuery) {
                    setSearchQuery(initialQuery);
                    setDebouncedQuery(initialQuery);
                  }
                  setRoute('records');
                }}
                onOpenVerify={() => setRoute('verify')}
                onOpenTemplateEditor={(tpl, mode) => openTemplate(tpl, mode)}
                onPreviewTemplate={(tpl) => {
                  setPreviewMode('blank');
                  setPreviewTemplate(tpl);
                }}
                onOpenDocumentEditor={(docId) => void openDocument(docId, 'fill')}
                onOpenPatient={(mrn) => {
                  if (mrn) setFocusPatientMrn(mrn);
                  setRoute('patients');
                }}
                onOpenVault={() => {
                  setDmsInitialTab('vault');
                  setRoute('dms-vault');
                }}
                onOpenEnterpriseDms={(tab) => {
                  setEnterpriseDmsInitialTab(tab);
                  setRoute('enterprise-dms');
                }}
                onOpenQueue={() => setRoute('queue')}
                queuePendingCount={queuePendingCount}
                onDownloadTemplatePdf={(tpl) => void handleDownloadTemplatePdf(tpl)}
                onOpenFormSuggestions={() =>
                  setFormSuggestionModal({open: true, mode: 'NEW_FORM', template: null})
                }
                branding={branding}
                language={language}
              />
            </div>
          )}

          {route === 'dms-vault' && (
            <DmsVaultView
              initialTab={dmsInitialTab}
              departments={departments}
              documents={documents}
              branding={branding}
              userEmail={activeSession.email ?? ''}
              userName={displayName}
              userRole={currentUserProfile?.role ?? 'CLINICIAN'}
              onOpenDocument={(docId) => void openDocument(docId, 'fill')}
              onToast={showToast}
              onNotificationsChanged={() => setQueueRefreshTick((t) => t + 1)}
            />
          )}

          {route === 'enterprise-dms' && (
            <EnterpriseDmsView
              initialTab={enterpriseDmsInitialTab}
              departments={departments}
              documents={documents}
              branding={branding}
              userEmail={activeSession.email ?? ''}
              userName={displayName}
              userRole={currentUserProfile?.role ?? 'CLINICIAN'}
              onOpenDocument={(docId) => void openDocument(docId, 'fill')}
              onToast={showToast}
            />
          )}

          {route === 'enterprise-suite' && (
            <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6">
              <EnterpriseSuiteView
                currentUser={currentUserProfile}
                onToast={showToast}
                onOpenVault={() => {
                  setDmsInitialTab('vault');
                  setRoute('dms-vault');
                }}
              />
            </div>
          )}

          {route === 'templates' && (() => {
            const lang = editorLangPrefs.primaryLang;
            const rtl = isRtlLanguage(lang);
            const ui = (s: string) => translateUiText(s, lang);
            const hasActiveFilter = Boolean(
              selectedDept !== 'ALL' || selectedType !== 'ALL' || favoritesOnly || searchQuery,
            );
            const activeDeptObj = selectedDept !== 'ALL' ? deptByCode.get(selectedDept) : undefined;
            const ActiveDeptIcon = selectedDept !== 'ALL' ? getDepartmentIcon(selectedDept) : Building2;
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
                          : translateDepartmentName(activeDeptObj?.name ?? selectedDept, lang)}
                      </h1>
                      <p className="text-sm text-slate-600 mt-1">
                        {selectedDept === 'ALL'
                          ? `${templateTotal.toLocaleString()} ${ui('templates')}`
                          : `${translateClinicalText(activeDeptObj?.description ?? '', lang)}${activeDeptObj?.floorWing ? ` · ${activeDeptObj.floorWing}` : ''}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {/* Click-to-open Sidebar Picker Triggers */}
                      <button
                        type="button"
                        onClick={() => openSidebarCatalogPicker('types')}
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
                              sidebarFilterPanel === 'types' ? 'text-white' : 'text-indigo-600'
                            }`}
                          />
                        )}
                        <span className="max-w-[160px] truncate">
                          {selectedType === 'ALL'
                            ? ui('Document Type')
                            : translateDocType(selectedType, lang, DOCUMENT_TYPE_LABELS[selectedType as DocumentTypeCode] ?? selectedType)}
                        </span>
                        <ChevronRight className={`w-3.5 h-3.5 shrink-0 rtl:rotate-180 ${selectedType !== 'ALL' || sidebarFilterPanel === 'types' ? 'text-white/80' : 'text-slate-400'}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => openSidebarCatalogPicker('departments')}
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
                              : selectedDept !== 'ALL'
                                ? getDepartmentIconColor(selectedDept)
                                : 'text-teal-600'
                          }`}
                        />
                        <span className="max-w-[170px] truncate">
                          {selectedDept === 'ALL'
                            ? `${ui('Department')} (${visibleCatalogDepts.length})`
                            : translateDepartmentName(activeDeptObj?.name ?? selectedDept, lang)}
                        </span>
                        <ChevronRight className={`w-3.5 h-3.5 shrink-0 rtl:rotate-180 ${selectedDept !== 'ALL' || sidebarFilterPanel === 'departments' ? 'text-white/80' : 'text-slate-400'}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setFavoritesOnly((v) => !v);
                          setTemplatePage(1);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          favoritesOnly
                            ? 'border-navy bg-navy text-white'
                            : 'border-slate-300 bg-white text-navy hover:border-navy'
                        }`}
                      >
                        <Star
                          className={`w-3.5 h-3.5 shrink-0 ${
                            favoritesOnly ? 'text-white fill-white' : 'text-amber-500'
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
                        onClick={() =>
                          setFormSuggestionModal({
                            open: true,
                            mode: 'NEW_FORM',
                            template: null,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-teal-600/40 bg-white text-xs font-semibold text-navy hover:border-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        title="Suggest a missing hospital form or new fields for an existing form"
                      >
                        <Lightbulb className="w-3.5 h-3.5 text-teal-clinical shrink-0" />
                        <span>Suggest Form / Field</span>
                      </button>

                      <div className="relative w-full sm:w-64 xl:w-72">
                        <Search className="w-4 h-4 text-navy absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setSearchQuery('');
                              setDebouncedQuery('');
                            }
                          }}
                          placeholder={ui('Live search forms or codes…')}
                          autoComplete="off"
                          className="w-full rounded-md border border-slate-300 bg-white ps-9 pe-14 py-2 text-xs text-slate-900 focus:border-navy focus:outline-none"
                        />
                        <div className="absolute end-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                          {loadingTemplates && (
                            <Loader2 className="w-3.5 h-3.5 text-navy animate-spin" />
                          )}
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                setDebouncedQuery('');
                              }}
                              aria-label="Clear template search"
                              className="p-0.5 rounded-sm text-slate-500 hover:bg-slate-100 hover:text-navy cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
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
                          onClick={() => {
                            setFavoritesOnly(false);
                            setTemplatePage(1);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-navy/20 bg-white text-navy font-semibold hover:border-navy cursor-pointer"
                        >
                          <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                          <span>{ui('Pinned')}</span>
                          <X className="w-3 h-3 text-slate-400" />
                        </button>
                      )}
                      {selectedType !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedType('ALL');
                            setTemplatePage(1);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-navy/20 bg-white text-navy font-semibold hover:border-navy cursor-pointer"
                        >
                          <DocumentTypeIcon
                            type={selectedType}
                            className={`w-3 h-3 ${getDocumentTypeIconColor(selectedType)}`}
                          />
                          <span>{translateDocType(selectedType, lang, DOCUMENT_TYPE_LABELS[selectedType as DocumentTypeCode] ?? selectedType)}</span>
                          <X className="w-3 h-3 text-slate-400" />
                        </button>
                      )}
                      {selectedDept !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDept('ALL');
                            setTemplatePage(1);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-navy/20 bg-white text-navy font-semibold hover:border-navy cursor-pointer"
                        >
                          <ActiveDeptIcon className={`w-3 h-3 ${getDepartmentIconColor(selectedDept)}`} />
                          <span>{translateDepartmentName(activeDeptObj?.name ?? selectedDept, lang)}</span>
                          <X className="w-3 h-3 text-slate-400" />
                        </button>
                      )}
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setDebouncedQuery('');
                            setTemplatePage(1);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-navy/20 bg-white text-navy font-semibold hover:border-navy cursor-pointer"
                        >
                          <Search className="w-3 h-3 text-slate-500" />
                          <span>“{searchQuery}”</span>
                          <X className="w-3 h-3 text-slate-400" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={catalogFilterProps.onResetFilters}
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
                      onResumeTemplateCode={(code) => void openTemplateByCode(code)}
                      onResumeDocumentId={(id) => void openDocument(id, 'fill')}
                      onDraftDiscarded={() => setDraftsStripTick((t) => t + 1)}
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
                            onClick={() => {
                              setSelectedDept('ALL');
                              setSelectedType('ALL');
                              setFavoritesOnly(false);
                              setSearchQuery('');
                              setDebouncedQuery('');
                            }}
                            className="mt-3 px-3.5 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                          >
                            {ui('Reset filters')}
                          </button>
                        </div>
                      ) : (
                        <>
                          {/* Mobile & Tablet Auto-Fit Card List (zero horizontal scroll) */}
                          <div className="lg:hidden divide-y divide-slate-200">
                            {templates.map((tpl) => {
                              const deptName = deptByCode.get(tpl.departmentCode)?.name ?? tpl.departmentCode;
                              const translatedTitle = translateFormTitle(tpl.title, lang);
                              const fieldCount = tpl.schemaJson.sections.reduce(
                                (acc, s) => acc + s.fields.length,
                                0,
                              );
                              return (
                                <div key={tpl.code} className="p-3.5 sm:p-4 space-y-2.5 bg-white">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPreviewMode('blank');
                                      setPreviewTemplate(tpl);
                                    }}
                                    className="w-full text-start flex items-start gap-2.5 cursor-pointer"
                                  >
                                    <DocumentTypeIcon
                                      type={tpl.documentType}
                                      className={`w-4 h-4 shrink-0 mt-1 ${getDocumentTypeIconColor(tpl.documentType)}`}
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
                                        <span>{translateDepartmentName(deptName, lang)}</span>
                                        <span aria-hidden="true">·</span>
                                        <span>{translateDocType(tpl.documentType, lang, DOCUMENT_TYPE_LABELS[tpl.documentType])}</span>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums">{fieldCount} {ui('Fields').toLowerCase()}</span>
                                      </div>
                                    </div>
                                  </button>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openTemplate(tpl, 'fill')}
                                      className="px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                                    >
                                      {ui('Fill Form')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPreviewMode('blank');
                                        setPreviewTemplate(tpl);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-navy" />
                                      {ui('Preview')}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={downloadingKey === `tpl-${tpl.code}`}
                                      onClick={() => void handleDownloadTemplatePdf(tpl)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                                    >
                                      <Download className="w-3.5 h-3.5 text-navy" />
                                      {downloadingKey === `tpl-${tpl.code}` ? 'PDF…' : 'PDF'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openTemplate(tpl, 'blank')}
                                      className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                                    >
                                      {ui('Blank')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleFavorite(tpl.code)}
                                      className="inline-flex items-center justify-center p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer"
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
                                      onClick={() => void handleCopyFormLink(tpl.code)}
                                      className="inline-flex items-center justify-center p-1.5 rounded-md border border-slate-200 bg-white text-navy hover:bg-slate-100 cursor-pointer"
                                      title={`Copy direct URL (${buildFormPath(tpl.code)})`}
                                      aria-label={ui('Link')}
                                    >
                                      {copiedLinkKey === `form:${tpl.code.toUpperCase()}` ? (
                                        <Check className="w-3.5 h-3.5 text-teal-clinical" />
                                      ) : (
                                        <Link2 className="w-3.5 h-3.5 text-navy" />
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Desktop Auto-Fitting Fluid Table */}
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
                                  const translatedTitle = translateFormTitle(tpl.title, lang);
                                  const fieldCount = tpl.schemaJson.sections.reduce(
                                    (acc, s) => acc + s.fields.length,
                                    0,
                                  );
                                  return (
                                    <tr key={tpl.code} className="hover:bg-slate-100/70 transition-colors">
                                      <td className="py-3 px-4 max-w-[340px]">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setPreviewMode('blank');
                                            setPreviewTemplate(tpl);
                                          }}
                                          className="text-start group cursor-pointer flex items-start gap-2.5 w-full"
                                          title={ui('Preview Form')}
                                        >
                                          <DocumentTypeIcon
                                            type={tpl.documentType}
                                            className={`w-4 h-4 shrink-0 mt-0.5 ${getDocumentTypeIconColor(tpl.documentType)}`}
                                          />
                                          <div className="min-w-0">
                                            <div className="text-sm font-semibold text-slate-900 group-hover:text-navy group-hover:underline leading-snug">
                                              <HighlightText text={translatedTitle} query={debouncedQuery} />
                                            </div>
                                            <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                                              {translateCategory(tpl.category, lang)} · A4 / A5 {ui(tpl.orientation === 'LANDSCAPE' ? 'Landscape' : 'Portrait')}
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
                                        {translateDepartmentName(deptName, lang)}
                                      </td>
                                      <td className="hidden xl:table-cell py-3 px-3 text-xs text-navy font-medium whitespace-nowrap">
                                        <span className="inline-flex items-center gap-1.5">
                                          <DocumentTypeIcon type={tpl.documentType} className={`w-3.5 h-3.5 shrink-0 ${getDocumentTypeIconColor(tpl.documentType)}`} />
                                          {translateDocType(tpl.documentType, lang, DOCUMENT_TYPE_LABELS[tpl.documentType])}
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
                                            onClick={() => void handleToggleFavorite(tpl.code)}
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
                                            onClick={() => void handleCopyFormLink(tpl.code)}
                                            className="inline-flex items-center justify-center p-1.5 rounded-md border border-slate-200 bg-white text-navy hover:bg-slate-100 cursor-pointer"
                                            title={`Copy direct URL (${buildFormPath(tpl.code)})`}
                                            aria-label={ui('Link')}
                                          >
                                            {copiedLinkKey === `form:${tpl.code.toUpperCase()}` ? (
                                              <Check className="w-3.5 h-3.5 text-teal-clinical" />
                                            ) : (
                                              <Link2 className="w-3.5 h-3.5 text-navy" />
                                            )}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setStudioCloneCode(tpl.code);
                                              setRoute('studio');
                                            }}
                                            className="inline-flex items-center justify-center p-1.5 rounded-md border border-slate-200 bg-white text-navy hover:bg-slate-100 cursor-pointer"
                                            title="Clone and customize in Template Studio"
                                            aria-label={ui('Clone')}
                                          >
                                            <Copy className="w-3.5 h-3.5 text-navy" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setPreviewMode('blank');
                                              setPreviewTemplate(tpl);
                                            }}
                                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                                            title={ui('Preview')}
                                          >
                                            <Eye className="w-3.5 h-3.5 text-navy" />
                                            <span className="hidden 2xl:inline">{ui('Preview')}</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => openTemplate(tpl, 'fill')}
                                            className="px-2.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                                          >
                                            {ui('Fill Form')}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={downloadingKey === `tpl-${tpl.code}`}
                                            onClick={() => void handleDownloadTemplatePdf(tpl)}
                                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                                            title={`Download ${translatedTitle} as formatted PDF`}
                                          >
                                            <Download className="w-3.5 h-3.5 text-navy" />
                                            {downloadingKey === `tpl-${tpl.code}` ? '…' : 'PDF'}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => openTemplate(tpl, 'blank')}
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
                                onClick={() => setTemplatePage((p) => Math.max(1, p - 1))}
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
                                onClick={() => setTemplatePage((p) => Math.min(totalPages, p + 1))}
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
          })()}

          {route === 'records' && (
            <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
                <div>
                  <h1 className="text-2xl font-bold text-navy tracking-tight">
                    Active Clinical Records
                  </h1>
                  <p className="text-sm text-slate-600 mt-1">
                    Collaborate in real time, review immutable revision snapshots, co-sign, or print verified copies.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-navy absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setSearchQuery('');
                          setDebouncedQuery('');
                        }
                      }}
                      placeholder="Patient, MRN, or doc ref…"
                      autoComplete="off"
                      className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-14 py-2 text-xs text-slate-900 focus:border-navy focus:outline-none"
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      {searchingRecords && (
                        <Loader2 className="w-3.5 h-3.5 text-navy animate-spin" />
                      )}
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setDebouncedQuery('');
                          }}
                          aria-label="Clear records search"
                          className="p-0.5 rounded-sm text-slate-500 hover:bg-slate-100 hover:text-navy cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={
                      downloadingKey !== null ||
                      (selectedFinalizedRecords.length === 0 && finalizedVisibleRecords.length === 0)
                    }
                    onClick={() => void handleBulkExportFinalizedZip()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                    title="Download finalized patient clinical records as PDFs inside a single ZIP bundle"
                  >
                    {downloadingKey === 'bulk-zip' ? (
                      <Loader2 className="w-3.5 h-3.5 text-navy animate-spin" />
                    ) : (
                      <FolderArchive className="w-3.5 h-3.5 text-teal-600" />
                    )}
                    {downloadingKey === 'bulk-zip' && bulkZipProgress
                      ? `Bundling ${bulkZipProgress.current}/${bulkZipProgress.total}…`
                      : selectedFinalizedRecords.length > 0
                        ? `Export Selected ZIP (${selectedFinalizedRecords.length})`
                        : `Export Finalized ZIP${finalizedVisibleRecords.length > 0 ? ` (${finalizedVisibleRecords.length})` : ''}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-indigo-600" />
                    Import JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoute('templates')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5 text-white" />
                    New Document
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pb-1">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {(['ALL', 'DRAFT', 'IN_REVIEW', 'FINALIZED', 'VOID'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setRecordStatusFilter(status)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                        recordStatusFilter === status
                          ? 'bg-navy text-white'
                          : 'bg-white border border-navy/30 text-navy hover:bg-navy/5'
                      }`}
                    >
                      {status === 'ALL' ? 'All Statuses' : STATUS_LABELS[status]}
                    </button>
                  ))}
                </div>
                {selectedFinalizedRecords.length > 0 && (
                  <div className="flex items-center gap-2 text-xs text-navy">
                    <span className="font-medium tabular-nums">
                      {selectedFinalizedRecords.length} finalized patient record
                      {selectedFinalizedRecords.length === 1 ? '' : 's'} selected
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedRecordIds(new Set())}
                      className="px-2.5 py-1 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-4 empty:hidden">
                <ResumeDraftsStrip
                  key={`rec-drafts-${draftsStripTick}`}
                  documents={documents}
                  templates={templates}
                  onResumeTemplateCode={(code) => void openTemplateByCode(code)}
                  onResumeDocumentId={(id) => void openDocument(id, 'fill')}
                  onDraftDiscarded={() => setDraftsStripTick((t) => t + 1)}
                  maxItems={3}
                />
              </div>

              {/* Mobile Auto-Fit Card List */}
              <div className="md:hidden mt-4 border border-slate-200 bg-white rounded-lg overflow-hidden divide-y divide-slate-200">
                {filteredDocuments.length === 0 ? (
                  <div className="py-10 px-4 text-center text-xs text-slate-500">
                    No clinical records match this filter.
                  </div>
                ) : (
                  filteredDocuments.map((doc) => {
                    const exportEligible = isFinalizedPatientClinicalRecord(doc);
                    const isSelected = selectedRecordIds.has(doc.id);
                    return (
                      <div key={doc.id} className={`p-3.5 space-y-2.5 ${isSelected ? 'bg-slate-100/60' : 'bg-white'}`}>
                        <div className="flex items-start gap-2.5">
                          {exportEligible && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectRecord(doc.id)}
                              aria-label={`Select ${doc.uid} for bulk PDF export`}
                              className="mt-1 w-4 h-4 accent-navy cursor-pointer shrink-0"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => void openDocument(doc.id, 'fill')}
                            className="flex-1 min-w-0 text-start cursor-pointer"
                          >
                            <div className="text-sm font-semibold text-slate-900 leading-snug break-words">
                              {doc.title}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-600">
                              {doc.patientName || 'Unassigned'}{doc.patientMrn ? ` · ${doc.patientMrn}` : ''}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono text-slate-500 tabular-nums">
                              <span>{doc.uid}</span>
                              <span>·</span>
                              <span className="font-sans font-medium text-navy">{STATUS_LABELS[doc.status] ?? doc.status}</span>
                              <span>·</span>
                              <span>v{doc.versionNumber}</span>
                              <span>·</span>
                              <span className="text-navy font-semibold">{doc.verificationCode}</span>
                            </div>
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openDocument(doc.id, 'fill')}
                            className="px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCloneDocument(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                            title={`Clone ${doc.uid} into a fresh editable draft`}
                          >
                            <Copy className="w-3.5 h-3.5 text-navy" />
                            Clone
                          </button>
                          <button
                            type="button"
                            disabled={downloadingKey === `doc-${doc.id}`}
                            onClick={() => void handleDownloadRecordPdf(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-navy" />
                            {downloadingKey === `doc-${doc.id}` ? 'Saving…' : 'PDF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyDocumentLink(doc.uid)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                          >
                            {copiedLinkKey === `doc:${doc.uid.toUpperCase()}` ? (
                              <Check className="w-3.5 h-3.5 text-teal-clinical" />
                            ) : (
                              <Link2 className="w-3.5 h-3.5 text-navy" />
                            )}
                            {copiedLinkKey === `doc:${doc.uid.toUpperCase()}` ? 'Copied' : 'Link'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop / Tablet Auto-Fitting Fluid Table */}
              <div className="hidden md:block mt-4 border border-slate-200 bg-white rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 pl-4 pr-2 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={allFinalizedVisibleSelected}
                          disabled={finalizedVisibleRecords.length === 0}
                          onChange={toggleSelectAllVisibleFinalized}
                          aria-label="Select all finalized patient clinical records"
                          title="Select all finalized patient clinical records for ZIP export"
                          className="w-3.5 h-3.5 accent-navy cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                        />
                      </th>
                      <th className="py-3 px-3">Document &amp; Reference</th>
                      <th className="py-3 px-3">Patient / MRN</th>
                      <th className="py-3 px-3 whitespace-nowrap">Status</th>
                      <th className="hidden xl:table-cell py-3 px-3 text-right whitespace-nowrap">Rev</th>
                      <th className="hidden xl:table-cell py-3 px-3 whitespace-nowrap">Verification Code</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredDocuments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500">
                          No clinical records match this filter.
                        </td>
                      </tr>
                    ) : (
                      filteredDocuments.map((doc) => {
                        const exportEligible = isFinalizedPatientClinicalRecord(doc);
                        const isSelected = selectedRecordIds.has(doc.id);
                        return (
                        <tr
                          key={doc.id}
                          className={`hover:bg-slate-50/70 ${isSelected ? 'bg-slate-50' : ''}`}
                        >
                          <td className="py-3.5 pl-4 pr-2 text-center align-middle">
                            {exportEligible ? (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectRecord(doc.id)}
                                aria-label={`Select ${doc.uid} for bulk PDF export`}
                                className="w-3.5 h-3.5 accent-navy cursor-pointer"
                              />
                            ) : (
                              <span
                                className="text-xs text-slate-300 select-none"
                                title="Only finalized patient clinical records can be included in bulk ZIP export"
                              >
                                —
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            <button
                              type="button"
                              onClick={() => void openDocument(doc.id, 'fill')}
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
                                <div className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                                  {doc.uid} · {doc.templateCode} · {doc.departmentCode}
                                </div>
                              </div>
                            </button>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="font-medium text-slate-900">
                              {doc.patientName || 'Unassigned'}
                            </div>
                            <div className="text-xs font-mono text-slate-500 tabular-nums">
                              {doc.patientMrn || '—'}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 font-medium text-slate-700 whitespace-nowrap">
                            {STATUS_LABELS[doc.status] ?? doc.status}
                          </td>
                          <td className="hidden xl:table-cell py-3.5 px-3 font-mono tabular-nums text-right text-slate-600">
                            v{doc.versionNumber}
                          </td>
                          <td className="hidden xl:table-cell py-3.5 px-3 font-mono text-xs font-semibold text-navy tabular-nums whitespace-nowrap">
                            {doc.verificationCode}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {confirmDeleteId === doc.id ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={deletingDraftId === doc.id}
                                    onClick={() => void handleDeleteDraft(doc)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-red-700 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50 cursor-pointer"
                                  >
                                    {deletingDraftId === doc.id ? 'Deleting…' : 'Confirm Delete'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deletingDraftId === doc.id}
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyDocumentLink(doc.uid)}
                                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                                    title={`Copy direct link (${buildDocumentPath(doc.uid)})`}
                                  >
                                    {copiedLinkKey === `doc:${doc.uid.toUpperCase()}` ? (
                                      <Check className="w-3 h-3 text-navy" />
                                    ) : (
                                      <Link2 className="w-3 h-3 text-navy" />
                                    )}
                                    {copiedLinkKey === `doc:${doc.uid.toUpperCase()}` ? 'Copied' : 'Link'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleCloneDocument(doc)}
                                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                                    title={`Clone ${doc.uid} into a new editable draft (clears old signatures)`}
                                  >
                                    <Copy className="w-3 h-3 text-navy" />
                                    Clone
                                  </button>
                                  <button
                                    type="button"
                                    disabled={downloadingKey === `doc-${doc.id}`}
                                    onClick={() => void handleDownloadRecordPdf(doc)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                                    title={`Download ${doc.uid} as formatted PDF`}
                                  >
                                    <Download className="w-3.5 h-3.5 text-navy" />
                                    {downloadingKey === `doc-${doc.id}` ? 'Saving…' : 'PDF'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void openDocument(doc.id, 'fill')}
                                    className="px-2.5 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                                  >
                                    Open
                                  </button>
                                  {doc.status === 'FINALIZED' && canIssueAddendum(currentUserProfile?.role) && (
                                    <button
                                      type="button"
                                      onClick={() => setLifecycleModal({mode: 'addendum', doc})}
                                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                                      title="Issue linked addendum copy"
                                    >
                                      <FilePlus2 className="w-3 h-3 text-navy" />
                                      Addendum
                                    </button>
                                  )}
                                  {doc.status !== 'VOID' && canVoidDocument(currentUserProfile?.role) && (
                                    <button
                                      type="button"
                                      onClick={() => setLifecycleModal({mode: 'void', doc})}
                                      className="inline-flex items-center justify-center p-1.5 rounded-sm border border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 cursor-pointer"
                                      aria-label={`Void ${doc.uid}`}
                                      title={`Void ${doc.uid}`}
                                    >
                                      <AlertTriangle className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {doc.status !== 'FINALIZED' && doc.status !== 'VOID' && !doc.lockedAt && (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(doc.id)}
                                      className="inline-flex items-center justify-center p-1.5 rounded-sm border border-slate-200 bg-white text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                                      aria-label={`Delete draft ${doc.uid}`}
                                      title={`Delete draft ${doc.uid}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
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
            </div>
          )}

          {route === 'queue' && (
            <ReviewQueueView
              currentUser={currentUserProfile}
              refreshTick={queueRefreshTick}
              onOpenDocument={(docId) => void openDocument(docId, 'fill')}
              onFinalize={handleFinalizeDoc}
              onCosign={handleCosignDoc}
              onRequestAddendum={(doc) => setLifecycleModal({mode: 'addendum', doc})}
              onRequestVoid={(doc) => setLifecycleModal({mode: 'void', doc})}
            />
          )}

          {route === 'studio' && (
            <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6">
              <TemplateStudioView
                departments={departments}
                branding={branding}
                currentUser={currentUserProfile}
                initialCloneCode={studioCloneCode}
                onClearInitialClone={() => setStudioCloneCode(null)}
                onToast={showToast}
                onTemplatesChanged={() => void fetchTemplatePage()}
              />
            </div>
          )}

          {route === 'ops-hub' && (
            <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6">
              <OperationsHubView
                currentUserRole={currentUserProfile?.role}
                onOpenTemplateByCode={(code, prefill) => void openTemplateByCode(code, prefill)}
                onOpenDocument={(docId) => void openDocument(docId, 'fill')}
                onOpenAdminDept={(deptCode) => {
                  setSelectedDept(deptCode);
                  setSelectedType('ALL');
                  setTemplatePage(1);
                  setRoute('templates');
                }}
                onOpenVendors={() => setRoute('vendors')}
                onOpenQueue={() => setRoute('queue')}
                onOpenRecords={(status) => {
                  if (status) setRecordStatusFilter(status);
                  setRoute('records');
                }}
                onToast={showToast}
              />
            </div>
          )}

          {route === 'vendors' && (
            <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6">
              <VendorsContractsView
                onOpenTemplateByCode={(code, prefill) => void openTemplateByCode(code, prefill)}
                onToast={showToast}
              />
            </div>
          )}

          {route === 'analytics' && (
            <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6">
              <AnalyticsView onToast={showToast} />
            </div>
          )}

          {route === 'packets' && (
            <VisitPacketsView
              departments={departments}
              patients={patientsList}
              branding={branding}
              currentUser={currentUserProfile}
              initialPatientId={packetInitialPatientId}
              onToast={showToast}
            />
          )}

          {route === 'patients' && (
            <PatientsView
              currentUser={currentUserProfile}
              documents={documents}
              branding={branding}
              initialSelectedMrn={focusPatientMrn}
              onClearInitialSelectedMrn={() => setFocusPatientMrn(null)}
              onStartFormForPatient={(patient) => {
                setPendingPatientAutofill(patient);
                setRoute('templates');
                showToast(`Select a template to start a form for ${patient.fullName}.`);
              }}
              onFilterRecordsByMrn={(mrn) => {
                setSearchQuery(mrn);
                setRecordStatusFilter('ALL');
                setRoute('records');
              }}
              onOpenDocument={(docId) => void openDocument(docId, 'fill')}
              onOpenVault={() => {
                setDmsInitialTab('vault');
                setRoute('dms-vault');
              }}
              onOpenCaptureQueue={() => {
                setEnterpriseDmsInitialTab('capture');
                setRoute('enterprise-dms');
              }}
              onBuildPacketForPatient={(patient) => {
                setPacketInitialPatientId(String(patient.id));
                setRoute('packets');
                showToast(`Selected ${patient.fullName} for Visit Packet builder.`);
              }}
              onToast={showToast}
              language={language}
            />
          )}

          {route === 'editor' && activeTemplate && (
            <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-5">
              {/* Workspace Action Toolbar */}
              <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2.5 bg-white border border-slate-200 rounded-lg px-3.5 sm:px-4 py-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setRoute(activeDocument ? 'records' : 'templates')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-navy" />
                    Back
                  </button>
                  <span className="h-4 w-px bg-slate-200" aria-hidden="true" />
                  <div className="text-xs font-semibold text-slate-900 truncate max-w-[280px] sm:max-w-[420px]">
                    {activeDocument?.uid ? `${activeDocument.uid} · ` : ''}{activeTemplate.code}
                    {isLocked
                      ? ' · Finalized'
                      : autoSaveStatus === 'saving'
                        ? ' · Auto-saving…'
                        : autoSaveStatus === 'saved' && autoSaveTime
                          ? ` · Saved ${autoSaveTime}`
                          : isDirty
                            ? ' · Unsaved changes'
                            : ''}
                    {typeof activeTemplate.downloadCount === 'number' && (
                      <span className="ml-2 font-mono font-normal text-slate-500 tabular-nums">
                        · {activeTemplate.downloadCount.toLocaleString()} DL
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      activeDocument
                        ? void handleCopyDocumentLink(activeDocument.uid)
                        : void handleCopyFormLink(activeTemplate.code, {mode: editorMode})
                    }
                    className="hidden md:inline-flex items-center gap-1.5 px-2 py-1 rounded-sm border border-slate-300 bg-slate-50 text-xs font-mono text-navy hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                    title="Copy direct shareable URL"
                  >
                    {copiedLinkKey ===
                    (activeDocument
                      ? `doc:${activeDocument.uid.toUpperCase()}`
                      : `form:${activeTemplate.code.toUpperCase()}`) ? (
                      <Check className="w-3 h-3 text-navy" />
                    ) : (
                      <Link2 className="w-3 h-3 text-navy" />
                    )}
                    <span>
                      {activeDocument
                        ? buildDocumentPath(activeDocument.uid)
                        : buildFormPath(activeTemplate.code)}
                    </span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeDocument && collab.members.length > 0 && (
                    <div
                      className="hidden sm:inline-flex items-center gap-1.5 pr-2 mr-1 border-r border-slate-200 text-xs text-navy"
                      title={collab.members.map((m) => m.name).join(', ')}
                    >
                      <Users className="w-3.5 h-3.5 text-navy" />
                      <span className="font-mono tabular-nums">{collab.members.length}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setEditorMode('fill');
                        setEditorPresentation('edit');
                      }}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                        editorMode === 'fill' && editorPresentation === 'edit'
                          ? 'bg-navy text-white'
                          : 'text-navy hover:bg-slate-200/70'
                      }`}
                    >
                      Digital Fill
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditorMode('fill');
                        setEditorPresentation((p) => (p === 'document' ? 'edit' : 'document'));
                      }}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap inline-flex items-center gap-1 cursor-pointer ${
                        editorMode === 'fill' && editorPresentation === 'document'
                          ? 'bg-navy text-white'
                          : 'text-navy hover:bg-slate-200/70'
                      }`}
                      title="Preview your live filled document, signatures, seal, and QR code"
                    >
                      <Eye className={`w-3.5 h-3.5 ${editorMode === 'fill' && editorPresentation === 'document' ? 'text-white' : 'text-blue-600'}`} />
                      Live Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode('blank')}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                        editorMode === 'blank' ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
                      }`}
                    >
                      Blank Print
                    </button>
                  </div>

                  <LanguagePairPicker
                    compact
                    primaryLang={editorLangPrefs.primaryLang}
                    secondaryLang={editorLangPrefs.secondaryLang}
                    onChange={(primary: FormLanguageCode, secondary: FormLanguageCode | null) => {
                      setEditorLangPrefs({primaryLang: primary, secondaryLang: secondary});
                      saveFormLanguagePrefs(primary, secondary);
                      emitLanguageChange(primary, secondary);
                      if (!isLocked) {
                        handleFieldChange('__lang', {primary, secondary});
                      }
                    }}
                  />

                  {/* Paper Size Switcher (A4 / A5 / 3×A4 Long / 4×A4 Long) */}
                  <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-sm">
                    {PAPER_SIZE_LIST.map((size) => (
                      <button
                        key={size}
                        type="button"
                        title={PAPER_SIZE_SPECS[size].label}
                        onClick={() => setEditorPaperSize(size)}
                        className={`px-2 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                          editorPaperSize === size
                            ? 'bg-navy text-white'
                            : 'text-navy hover:bg-slate-200/70'
                        }`}
                      >
                        {PAPER_SIZE_SPECS[size].shortLabel}
                      </button>
                    ))}
                  </div>

                  {/* Printable Copy Label Selector */}
                  <select
                    value={editorCopyLabel}
                    onChange={(e) => setEditorCopyLabel(e.target.value)}
                    aria-label="Printable copy label"
                    className="rounded-sm border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-navy focus:border-navy focus:outline-none cursor-pointer"
                  >
                    {COPY_LABEL_OPTIONS.map((opt) => (
                      <option key={opt.value || 'none'} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {!isLocked && editorMode === 'fill' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setSuggestModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        <Wand2 className="w-3.5 h-3.5 text-navy" />
                        Suggest Fields
                      </button>
                      <button
                        type="button"
                        onClick={() => setMacroModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        <BookText className="w-3.5 h-3.5 text-navy" />
                        Smart Phrases
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSave(!activeDocument)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5 text-white" />
                        {activeDocument ? 'Save' : 'Save to Registry'}
                      </button>
                      {activeDocument && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setVersionModalOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-navy" />
                          Save Version
                        </button>
                      )}
                    </>
                  )}

                  {activeDocument && !isLocked && activeDocument.status === 'DRAFT' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSubmitForReview(activeDocument)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5 text-navy" />
                      Submit Review
                    </button>
                  )}

                  {!isLocked && editorMode === 'fill' && canFinalizeDocument(currentUserProfile?.role) && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleFinalize(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-teal-clinical text-xs font-semibold text-white hover:bg-[#0A705C] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5 text-white" />
                      Sign &amp; Finalize
                    </button>
                  )}

                  {activeDocument && (
                    <button
                      type="button"
                      onClick={() => void handleCloneDocument(activeDocument, activeTemplate)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      title="Clone this filled record into a fresh draft (signatures cleared)"
                    >
                      <Copy className="w-3.5 h-3.5 text-navy" />
                      Clone
                    </button>
                  )}

                  {activeDocument?.verificationCode && (
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyInitialCode(activeDocument.verificationCode);
                        setRoute('verify');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-teal-600/40 bg-white text-xs font-semibold text-teal-800 hover:bg-teal-50 whitespace-nowrap cursor-pointer"
                      title={`Verify QR code ${activeDocument.verificationCode} in live registry`}
                    >
                      <QrCode className="w-3.5 h-3.5 text-teal-clinical" />
                      Verify QR
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setFormSuggestionModal({
                        open: true,
                        mode: 'IMPROVE_EXISTING',
                        template: activeTemplate,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    title="Suggest a new clinical field or improvement for this existing form"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-teal-clinical" />
                    Suggest Field
                  </button>

                  {activeDocument && activeDocument.status === 'FINALIZED' && canIssueAddendum(currentUserProfile?.role) && (
                    <button
                      type="button"
                      onClick={() => setLifecycleModal({mode: 'addendum', doc: activeDocument})}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <FilePlus2 className="w-3.5 h-3.5 text-navy" />
                      Addendum
                    </button>
                  )}

                  {activeDocument && activeDocument.status !== 'VOID' && canVoidDocument(currentUserProfile?.role) && (
                    <button
                      type="button"
                      onClick={() => setLifecycleModal({mode: 'void', doc: activeDocument})}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-red-700" />
                      Void
                    </button>
                  )}

                  {activeDocument && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setExportMenuOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-navy" />
                        Export
                      </button>
                      {exportMenuOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-20"
                            onClick={() => setExportMenuOpen(false)}
                          />
                          <div className="absolute right-0 mt-1.5 z-30 w-60 rounded-md border border-slate-200 bg-white py-1">
                            <button
                              type="button"
                              onClick={() => void handleDownloadEditorPdf()}
                              className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                            >
                              <div className="font-semibold text-navy">Formatted PDF (.pdf)</div>
                              <div className="text-xs text-slate-500">Preserves {editorPaperSize} layout, QR &amp; seal</div>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownloadEditorHtml()}
                              className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer border-b border-slate-100"
                            >
                              <div className="font-semibold text-navy">Standalone HTML (.html)</div>
                              <div className="text-xs text-slate-500">Exact offline web snapshot</div>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleExportDocument(activeDocument.id, activeDocument.uid, 'json')
                              }
                              className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                            >
                              <div className="font-semibold text-navy">Canonical JSON (.json)</div>
                              <div className="text-xs text-slate-500">opes.clinical.document/v1</div>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleExportDocument(activeDocument.id, activeDocument.uid, 'fhir')
                              }
                              className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                            >
                              <div className="font-semibold text-navy">HL7 FHIR R4 Bundle</div>
                              <div className="text-xs text-slate-500">Standard EMR ingestion (.fhir.json)</div>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleExportDocument(activeDocument.id, activeDocument.uid, 'hl7')
                              }
                              className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                            >
                              <div className="font-semibold text-navy">HL7 v2.5.1 Message (.hl7)</div>
                              <div className="text-xs text-slate-500">ADT / ORU pipe-delimited feed</div>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleExportDocument(activeDocument.id, activeDocument.uid, 'erp_csv')
                              }
                              className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                            >
                              <div className="font-semibold text-navy">ERP Accounting CSV (.erp.csv)</div>
                              <div className="text-xs text-slate-500">PO &amp; Invoice lines, tax &amp; totals</div>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleExportDocument(activeDocument.id, activeDocument.uid, 'csv')
                              }
                              className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                            >
                              <div className="font-semibold text-navy">CSV Spreadsheet (.csv)</div>
                              <div className="text-xs text-slate-500">Flat key/value table</div>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={downloadingKey === 'editor-pdf'}
                    onClick={() => void handleDownloadEditorPdf()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-white" />
                    {downloadingKey === 'editor-pdf'
                      ? 'Saving PDF…'
                      : `Download ${editorMode === 'blank' ? 'Blank ' : ''}${PAPER_SIZE_SPECS[editorPaperSize].shortLabel} PDF`}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handlePrint()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-white" />
                    {editorMode === 'blank'
                      ? `Print Blank ${PAPER_SIZE_SPECS[editorPaperSize].shortLabel}`
                      : `Print ${PAPER_SIZE_SPECS[editorPaperSize].shortLabel}`}
                  </button>

                  {activeDocument && (
                    <button
                      type="button"
                      onClick={() => setDeliveryModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-teal-600 bg-white text-xs font-semibold text-teal-800 hover:bg-teal-50 whitespace-nowrap cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5 text-teal-600" />
                      Deliver / Share
                    </button>
                  )}

                  {activeDocument && (
                    <button
                      type="button"
                      onClick={() => setShowCollabMobile((v) => !v)}
                      className="xl:hidden px-2.5 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                    >
                      {showCollabMobile ? 'Hide Panel' : 'History & Notes'}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col xl:flex-row gap-5 xl:gap-6 items-start">
                <div ref={editorSheetRef} className="flex-1 w-full min-w-0 space-y-3">
                  {activeDocument?.legalHold && (
                    <div className="no-print rounded-md border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
                      <strong>LEGAL HOLD ACTIVE:</strong> {activeDocument.legalHoldReason || 'Litigation / compliance preservation'}{' '}
                      {activeDocument.legalHoldByName ? `(${activeDocument.legalHoldByName})` : ''} — deletion and archival are blocked.
                    </div>
                  )}

                  {activeDocument?.checkedOutByEmail && (
                    <div className="no-print rounded-md border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-950">
                      <strong>FORMALLY CHECKED OUT:</strong> Held by{' '}
                      <strong>{activeDocument.checkedOutByName || activeDocument.checkedOutByEmail}</strong>
                      {activeDocument.checkedOutNote ? ` — ${activeDocument.checkedOutNote}` : ''}.
                    </div>
                  )}

                  {activeDocument?.status === 'VOID' && (
                    <div className="no-print rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
                      <strong>VOID — Record Invalidated:</strong> {activeDocument.voidReason || 'Invalidated'}{' '}
                      <span className="font-mono text-xs text-red-800">
                        (Voided by {activeDocument.voidedByName || 'Authorized Clinician'}
                        {activeDocument.voidedAt ? ` · ${new Date(activeDocument.voidedAt).toLocaleString()}` : ''})
                      </span>
                    </div>
                  )}

                  {resumedDraftBanner && (
                    <div className="no-print rounded-md border border-teal-200 bg-teal-50/70 px-4 py-2.5 text-xs text-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        {resumedDraftBanner.kind === 'cloned' ? (
                          <>
                            <strong className="text-navy">Cloned from {resumedDraftBanner.sourceUid}:</strong>{' '}
                            Previous signatures were cleared for safety. Review details, sign fresh, and save or download to generate a brand-new UID &amp; QR verification code.
                          </>
                        ) : resumedDraftBanner.kind === 'local-document' ? (
                          <>
                            <strong className="text-navy">Resumed Unsaved Local Edits</strong>
                            {resumedDraftBanner.savedAt
                              ? ` from ${new Date(resumedDraftBanner.savedAt).toLocaleString()}`
                              : ''}{' '}
                            — click Save to sync to the clinical registry.
                          </>
                        ) : (
                          <>
                            <strong className="text-navy">Resumed Half-Finished Draft</strong>
                            {resumedDraftBanner.savedAt
                              ? ` saved locally on ${new Date(resumedDraftBanner.savedAt).toLocaleString()}`
                              : ''}{' '}
                            — pick up right where you left off.
                          </>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {resumedDraftBanner.kind === 'cloned' && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormData((prev) => {
                                const next = {...prev};
                                for (const key of [
                                  'patient_name',
                                  'patient_mrn',
                                  'patient_dob',
                                  'patient_sex',
                                  'sex',
                                  'patient_phone',
                                  'phone',
                                  'patient_address',
                                  'encounter_no',
                                ]) {
                                  delete next[key];
                                }
                                return next;
                              });
                              showToast('Cleared patient fields — clinical content kept.');
                            }}
                            className="px-2.5 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                          >
                            Clear Patient Details
                          </button>
                        )}
                        {resumedDraftBanner.kind === 'local-template' && (
                          <button
                            type="button"
                            onClick={() => {
                              clearOfflineDraft(`tpl:${activeTemplate.code}`);
                              setFormData({});
                              setIsDirty(false);
                              setResumedDraftBanner(null);
                              setDraftsStripTick((t) => t + 1);
                              showToast('Discarded local draft — started blank form.');
                            }}
                            className="px-2.5 py-1 rounded-sm border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            Discard &amp; Start Blank
                          </button>
                        )}
                        {resumedDraftBanner.kind === 'local-document' &&
                          resumedDraftBanner.serverFormData &&
                          activeDocument && (
                            <button
                              type="button"
                              onClick={() => {
                                clearOfflineDraft(`doc:${activeDocument.id}`);
                                setFormData(resumedDraftBanner.serverFormData ?? {});
                                setIsDirty(false);
                                setResumedDraftBanner(null);
                                setDraftsStripTick((t) => t + 1);
                                showToast('Reverted to last saved registry version.');
                              }}
                              className="px-2.5 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                            >
                              Revert to Saved
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => setResumedDraftBanner(null)}
                          aria-label="Dismiss draft banner"
                          className="p-1 rounded text-slate-500 hover:text-navy cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {activeDocument?.parentUid && (
                    <div className="no-print rounded-md border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-navy">Linked Addendum</span> to{' '}
                        <span className="font-mono font-semibold text-navy">{activeDocument.parentUid}</span>
                        {activeDocument.amendmentReason ? ` — ${activeDocument.amendmentReason}` : ''}
                      </div>
                      {activeDocument.parentDocumentId && (
                        <button
                          type="button"
                          onClick={() => void openDocument(activeDocument.parentDocumentId!, 'fill')}
                          className="px-2.5 py-1 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                        >
                          View Original
                        </button>
                      )}
                    </div>
                  )}

                  {!isLocked && editorMode === 'fill' && (
                    <div className="no-print flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-md px-3.5 py-2 text-xs">
                      <span className="font-semibold text-navy mr-1">Auto-Fill:</span>
                      {((NON_PATIENT_DEPARTMENTS as readonly string[]).includes(activeTemplate.departmentCode) ||
                        activeTemplate.departmentCode === 'PHARM') && (
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            const found = vendorsList.find((v) => String(v.id) === e.target.value);
                            if (found) handleApplyVendorAutofill(found);
                            e.target.value = '';
                          }}
                          className="rounded-sm border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-navy focus:outline-none max-w-[240px]"
                        >
                          <option value="">Choose approved vendor…</option>
                          {vendorsList.map((v) => (
                            <option key={v.id} value={String(v.id)}>
                              {v.name} ({v.code})
                            </option>
                          ))}
                        </select>
                      )}
                      {!(NON_PATIENT_DEPARTMENTS as readonly string[]).includes(activeTemplate.departmentCode) && (
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            const found = patientsList.find((p) => String(p.id) === e.target.value);
                            if (found) handleApplyPatientAutofill(found);
                            e.target.value = '';
                          }}
                          className="rounded-sm border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-navy focus:outline-none max-w-[240px]"
                        >
                          <option value="">Choose saved patient…</option>
                          {patientsList.map((p) => (
                            <option key={p.id} value={String(p.id)}>
                              {p.fullName} ({p.mrn})
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={handleApplyStaffAutofill}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                      >
                        <UserCheck className="w-3 h-3 text-white" />
                        Fill My Credentials
                      </button>

                      <div className="ml-auto inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-sm">
                        <button
                          type="button"
                          onClick={() => setEditorPresentation('edit')}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                            editorPresentation === 'edit'
                              ? 'bg-navy text-white'
                              : 'text-navy hover:bg-slate-200/70'
                          }`}
                        >
                          Edit Fields
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditorPresentation('document')}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                            editorPresentation === 'document'
                              ? 'bg-navy text-white'
                              : 'text-navy hover:bg-slate-200/70'
                          }`}
                        >
                          Completed Preview
                        </button>
                      </div>
                    </div>
                  )}

                  {editorMode === 'fill' && !isLocked && (
                    <>
                      <BedsideVoiceBar
                        primaryLang={editorLangPrefs.primaryLang}
                        bedsideMode={bedsideMode}
                        onToggleBedsideMode={() => setBedsideMode((v) => !v)}
                        onTranscriptCommit={(spoken) => {
                          const allFields = activeTemplate.schemaJson.sections.flatMap((s) => s.fields);
                          const targetField =
                            (lastFocusedFieldKey && allFields.some((f) => f.key === lastFocusedFieldKey)
                              ? lastFocusedFieldKey
                              : allFields.find(
                                  (f) =>
                                    /note|summary|assessment|impression|comment|triage|plan|history|chief/i.test(f.key) ||
                                    f.type === 'textarea',
                                )?.key) ?? null;
                          if (!targetField) {
                            showToast('Click any text field first, then dictate.');
                            return;
                          }
                          const currentVal = String(formData[targetField] ?? '').trim();
                          handleFieldChange(targetField, currentVal ? `${currentVal} ${spoken}` : spoken);
                        }}
                      />
                      <ClinicalSafetyHud
                        formData={formData}
                        linkedPatientAllergies={
                          patientsList.find((p) => p.mrn === activeDocument?.patientMrn)?.allergies ?? ''
                        }
                        onInsertSummary={(summaryText) => {
                          const allFields = activeTemplate.schemaJson.sections.flatMap((s) => s.fields);
                          const targetField =
                            (lastFocusedFieldKey && allFields.some((f) => f.key === lastFocusedFieldKey)
                              ? lastFocusedFieldKey
                              : allFields.find(
                                  (f) =>
                                    /note|summary|assessment|impression|comment|triage|plan/i.test(f.key) ||
                                    f.type === 'textarea',
                                )?.key) ?? null;
                          if (!targetField) {
                            showToast('Clinical summary copied—select a notes field to insert.');
                            return;
                          }
                          const currentVal = String(formData[targetField] ?? '').trim();
                          handleFieldChange(targetField, currentVal ? `${currentVal}\n${summaryText}` : summaryText);
                          showToast('Inserted live clinical safety summary into chart.');
                        }}
                      />
                    </>
                  )}

                  <div className={bedsideMode ? 'text-[15px] [&_input]:min-h-[46px] [&_select]:min-h-[46px] [&_textarea]:min-h-[110px]' : ''}>
                  <ClinicalFormRenderer
                    template={activeTemplate}
                    document={activeDocument}
                    formData={formData}
                    mode={editorMode}
                    presentation={editorPresentation}
                    branding={(() => {
                      const ov = departmentOverrides[(activeTemplate.departmentCode || '').toUpperCase()];
                      if (!ov) return branding;
                      return {
                        ...branding,
                        hospitalName: ov.customHeaderTitle || branding.hospitalName,
                        tagline: ov.customSubtitle || branding.tagline,
                        accentColor: ov.accentHex || branding.accentColor,
                      };
                    })()}
                    paperSize={editorPaperSize}
                    primaryLang={editorLangPrefs.primaryLang}
                    secondaryLang={editorLangPrefs.secondaryLang}
                    readOnly={isLocked}
                    collaborators={collab.members}
                    localClientId={collab.clientId}
                    onFieldChange={handleFieldChange}
                    onFieldFocus={(key) => {
                      if (key) setLastFocusedFieldKey(key);
                      collab.sendFieldFocus(key);
                    }}
                    profileSignatureUrl={currentUserProfile?.signatureDataUrl}
                    copyLabel={editorCopyLabel}
                    patients={patientsList}
                    documents={documents}
                  />
                  </div>
                </div>

                {activeDocument && (
                  <div className={`${showCollabMobile ? 'block' : 'hidden'} xl:block w-full xl:w-auto`}>
                    <CollabDrawer
                      document={activeDocument}
                      template={activeTemplate}
                      versions={versions}
                      comments={comments}
                      isSignedIn={Boolean(activeSession)}
                      currentUserRole={currentUserProfile?.role}
                      currentUserEmail={activeSession?.email ?? undefined}
                      onAddComment={handleAddComment}
                      onToggleResolve={handleToggleResolve}
                      onRestoreVersion={handleRestoreVersion}
                      onCosign={handleCosign}
                      onCompareVersions={() => setDiffModalOpen(true)}
                      onDocumentMetaChanged={() => {
                        if (activeDocument) void openDocument(activeDocument.id, editorMode);
                        void refreshCatalog();
                      }}
                      onOpenDocument={(docId) => void openDocument(docId, 'fill')}
                      onWorkflowChanged={(nextStage) => {
                        setActiveDocument((prev) => (prev ? {...prev, workflowStage: nextStage} : prev));
                        setQueueRefreshTick((t) => t + 1);
                        void refreshCatalog();
                      }}
                      onConvertedDocument={(newDocId, label) => {
                        showToast(`Created linked ${label} from ${activeDocument.uid}.`);
                        void refreshCatalog();
                        void openDocument(newDocId, 'fill');
                      }}
                      onExportFormat={(format) => {
                        void handleExportDocument(activeDocument.id, activeDocument.uid, format);
                      }}
                      canCosign={canCosignDocument(
                        currentUserProfile?.role,
                        Boolean(
                          activeSession?.email &&
                            activeDocument.authorEmail.toLowerCase() === activeSession.email.toLowerCase(),
                        ),
                      )}
                      cosignDisabledReason={
                        activeSession?.email &&
                        activeDocument.authorEmail.toLowerCase() === activeSession.email.toLowerCase()
                          ? 'Authors cannot self co-sign. Ask a second attending clinician to co-sign.'
                          : 'Only Attending Physicians, Surgeons, or Administrators can co-sign.'
                      }
                      onOpenVerify={(code) => {
                        setVerifyInitialCode(code);
                        setRoute('verify');
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {route === 'branding' && (
            <BrandingView
              branding={branding}
              onSave={handleSaveBranding}
              canEdit={canEditBranding(currentUserProfile?.role)}
            />
          )}
          {route === 'hospital-book' && (
            <HospitalBookDesignerView
              branding={branding}
              patients={patientsList}
              onToast={showToast}
            />
          )}
          {route === 'account' && (
            <AccountView
              departments={departments}
              onOpenDocument={(docId) => void openDocument(docId, 'fill')}
              onProfileSaved={(profile) => {
                setCurrentUserProfile(profile);
                showToast('Account profile updated.');
              }}
            />
          )}
          {route === 'verify' && <VerifyView initialCode={verifyInitialCode} />}
          {route === 'api' && <ApiSpecView />}
          {route === 'audit' && <AuditView />}
          {route === 'admin-panel' && (
            <AdminPanelView
              departments={departments}
              currentUserEmail={activeSession.email ?? ''}
              currentUser={currentUserProfile}
              branding={branding}
              onSaveBranding={handleSaveBranding}
              onToast={showToast}
              onBackToWorkspace={() => setRoute('dashboard')}
              onOpenTemplatePreview={(code) => {
                void authFetch(`/api/v1/templates/${encodeURIComponent(code)}`)
                  .then((r) => (r.ok ? r.json() : null))
                  .then((d: {template?: DocumentTemplate} | null) => {
                    if (d?.template) {
                      setPreviewMode('blank');
                      setPreviewTemplate(d.template);
                    }
                  })
                  .catch(() => {});
              }}
              onOpenTemplateBuilder={(code) => {
                setStudioCloneCode(code);
                setRoute('studio');
              }}
              onOpenPublicBlog={(slug) => navigatePublic(slug ? `/blog/${slug}` : '/blog')}
              onInstitutionsChanged={() => void refreshInstitutions()}
              onDepartmentsChanged={() => {
                void fetch('/api/v1/departments')
                  .then((r) => (r.ok ? r.json() : null))
                  .then((d: {departments?: Department[]} | null) => {
                    if (d?.departments) {
                      setDepartments(d.departments);
                      cacheDepartments(d.departments);
                    }
                  })
                  .catch(() => {});
              }}
              onDepartmentOverridesChanged={() => void refreshDepartmentOverrides()}
            />
          )}
          {route === 'intake-queue' && (
            <IntakeQueueView
              activeTenantId={activeTenantId}
              onOpenDocument={(docId) => void openDocument(docId, 'fill')}
              onOpenPublicIntake={(token) => navigatePublic(`/intake/${token}`)}
            />
          )}
          </Suspense>
        </main>

        {/* Native Mobile Authenticated Bottom Tab Bar — Role-Aware, EXACTLY 4 tabs */}
        <MobileBottomNav
          role={currentUserProfile?.role ?? ''}
          route={route}
          hasActiveDocument={Boolean(activeDocument)}
          onSelectRoute={setRoute}
          onOpenTemplates={() => {
            setSelectedDept('ALL');
            setRoute('templates');
          }}
        />
      </div>

      {/* Form Preview Modal */}
      {previewTemplate && (
        <Suspense fallback={null}>
        <FormPreviewModal
          key={previewTemplate.code}
          template={previewTemplate}
          branding={branding}
          initialMode={previewMode}
          initialPaperSize={
            isLongBookPaper(previewTemplate.pageSize)
              ? normalizePaperSize(previewTemplate.pageSize)
              : previewTemplate.orientation === 'LANDSCAPE'
                ? 'A4'
                : branding.defaultPaperSize
          }
          patients={patientsList}
          documents={documents}
          onClose={() => setPreviewTemplate(null)}
          onOpenInEditor={(tpl, mode, size, prefill) => openTemplate(tpl, mode, size, prefill)}
          onSwitchFormCode={(code) => {
            void authFetch(`/api/v1/templates/${encodeURIComponent(code)}`)
              .then((res) => (res.ok ? (res.json() as Promise<{template?: DocumentTemplate}>) : null))
              .then((data) => {
                if (data?.template) {
                  setPreviewMode('fill');
                  setPreviewTemplate(data.template);
                }
              })
              .catch(() => {});
          }}
          onDownloaded={(msg) => showToast(msg)}
          onDownloadRecorded={(code) => recordTemplateDownload(code)}
        />
        </Suspense>
      )}

      {/* External JSON Import Modal */}
      {importModalOpen && (
        <ImportDocumentModal
          onClose={() => setImportModalOpen(false)}
          onImported={(doc) => {
            setImportModalOpen(false);
            void refreshCatalog();
            showToast(`Imported ${doc.uid} into clinical registry.`);
            void openDocument(doc.id, 'fill');
          }}
        />
      )}

      {/* Lifecycle Action Modal (Addendum / Void) */}
      {lifecycleModal && (
        <LifecycleActionModal
          mode={lifecycleModal.mode}
          document={lifecycleModal.doc}
          submitting={lifecycleSubmitting}
          onClose={() => setLifecycleModal(null)}
          onSubmit={async (reason) => {
            if (lifecycleModal.mode === 'addendum') {
              await handleIssueAddendum(lifecycleModal.doc, reason);
            } else {
              await handleVoidDocument(lifecycleModal.doc, reason);
            }
          }}
        />
      )}

      {/* Side-by-Side Version Diff Modal */}
      {diffModalOpen && activeDocument && activeTemplate && (
        <VersionDiffModal
          documentUid={activeDocument.uid}
          template={activeTemplate}
          versions={versions}
          onClose={() => setDiffModalOpen(false)}
        />
      )}

      {/* AI Form Field Suggestion Modal */}
      {suggestModalOpen && activeTemplate && (
        <FieldSuggestModal
          template={activeTemplate}
          formData={formData}
          onApplyField={handleFieldChange}
          onClose={() => setSuggestModalOpen(false)}
        />
      )}

      {/* Reusable Clinician Macros & Smart Phrases Modal */}
      {activeTemplate && (
        <MacroPickerModal
          open={macroModalOpen}
          targetFieldLabel={(() => {
            const allFields = activeTemplate.schemaJson.sections.flatMap((s) => s.fields);
            const focused = lastFocusedFieldKey
              ? allFields.find((f) => f.key === lastFocusedFieldKey)
              : null;
            const fallback = allFields.find((f) => f.type === 'textarea') ?? null;
            return focused?.label ?? fallback?.label ?? null;
          })()}
          onClose={() => setMacroModalOpen(false)}
          onInsert={(macro) => {
            const allFields = activeTemplate.schemaJson.sections.flatMap((s) => s.fields);
            const target =
              (lastFocusedFieldKey && allFields.find((f) => f.key === lastFocusedFieldKey)) ||
              allFields.find((f) => f.type === 'textarea') ||
              allFields.find((f) => f.type === 'text');
            if (!target) {
              void navigator.clipboard?.writeText(macro.content);
              showToast(`Copied ${macro.shortcut} to clipboard.`);
              return;
            }
            const existing = String(formData[target.key] ?? '').trim();
            const nextVal = existing ? `${existing}\n\n${macro.content}` : macro.content;
            handleFieldChange(target.key, nextVal);
            setMacroModalOpen(false);
            showToast(`Inserted ${macro.shortcut} into "${target.label}".`);
          }}
          onToast={showToast}
        />
      )}

      {/* Version Snapshot Modal */}
      {versionModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-md p-6">
            <h2 className="text-base font-bold text-navy">Save Immutable Version Snapshot</h2>
            <p className="text-xs text-slate-600 mt-1">
              Creates a permanent revision entry with a fresh SHA-256 checksum so clinicians can compare or restore it later.
            </p>
            <input
              type="text"
              value={versionSummary}
              onChange={(e) => setVersionSummary(e.target.value)}
              placeholder="Summary of clinical updates"
              className="mt-4 w-full rounded-sm border border-slate-300 bg-white px-3 py-2 text-sm focus:border-navy focus:outline-none"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVersionModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-navy border border-slate-300 bg-white rounded-sm hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(true, versionSummary)}
                className="px-4 py-2 text-xs font-semibold text-white bg-navy rounded-sm hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving…' : 'Create Version'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Ctrl+K Command Palette */}
      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        patients={patientsList}
        documents={documents}
        totalTemplates={catalogSummary.totalTemplates || 1299}
        onNavigate={(targetRoute) => {
          setRoute(targetRoute as AppRoute);
          setMobileMenuOpen(false);
        }}
        onOpenTemplate={(tpl) => openTemplate(tpl, 'fill')}
        onOpenDocument={(docId) => void openDocument(docId, 'fill')}
        onSelectPatient={(patient) => {
          setFocusPatientMrn(patient.mrn);
          setRoute('patients');
        }}
        onOpenVault={() => {
          setDmsInitialTab('vault');
          setRoute('dms-vault');
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-md bg-navy px-4 py-2.5 text-xs font-medium text-white border border-navy">
          <Check className="w-3.5 h-3.5 text-white shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Fast Ward Shift & PIN Switcher Modal */}
      {pinModalOpen && (
        <StaffPinSwitcherModal
          currentUser={currentUserProfile}
          language={language}
          onClose={() => setPinModalOpen(false)}
          onSwitched={(profile) => {
            setCurrentUserProfile(profile);
            applyRoleLandingRoute(profile.role, `staff:${profile.id}:${profile.role}`, true);
            setQueueRefreshTick((t) => t + 1);
            void refreshCatalog();
            void refreshPatientsAndQueue();
          }}
          onToast={showToast}
        />
      )}

      {/* Offline IndexedDB Workspace & Conflict Sync Center */}
      {offlineSyncModalOpen && (
        <OfflineSyncModal
          language={language}
          isOnline={isOnline}
          onClose={() => setOfflineSyncModalOpen(false)}
          onSyncCompleted={() => {
            setPendingSync(getOfflinePendingSummary());
            void refreshCatalog();
            void refreshPatientsAndQueue();
            setQueueRefreshTick((t) => t + 1);
          }}
        />
      )}

      {/* 1-Click Signed Clinical Summary Delivery Modal (SMTP Email + WhatsApp) */}
      {deliveryModalOpen && activeDocument && (
        <DocumentDeliveryModal
          documentId={activeDocument.id}
          documentUid={activeDocument.uid}
          documentTitle={activeDocument.title}
          verificationCode={activeDocument.verificationCode || activeDocument.uid}
          defaultPatientName={activeDocument.patientName || ''}
          defaultPhone={patientsList.find((p) => p.mrn && p.mrn === activeDocument.patientMrn)?.phone || ''}
          onClose={() => setDeliveryModalOpen(false)}
        />
      )}

      {/* Pre-Finalization Required Field & Signature Check Modal */}
      {finalizeConfirmState && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-semibold text-navy">
                  Review Before Finalizing &amp; Locking Record
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Finalizing permanently locks this clinical record, seals its SHA-256 fingerprint, and activates QR verification.
                </p>
              </div>
            </div>

            {finalizeConfirmState.unsignedSignatures.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                <div className="font-semibold mb-1">
                  Unsigned Signature Field(s) ({finalizeConfirmState.unsignedSignatures.length}):
                </div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {finalizeConfirmState.unsignedSignatures.slice(0, 6).map((label) => (
                    <li key={label}>{label}</li>
                  ))}
                </ul>
              </div>
            )}

            {finalizeConfirmState.missingRequired.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
                <div className="font-semibold mb-1">
                  Empty Required Field(s) ({finalizeConfirmState.missingRequired.length}):
                </div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {finalizeConfirmState.missingRequired.slice(0, 8).map((label) => (
                    <li key={label}>{label}</li>
                  ))}
                  {finalizeConfirmState.missingRequired.length > 8 && (
                    <li>+{finalizeConfirmState.missingRequired.length - 8} more…</li>
                  )}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setFinalizeConfirmState(null);
                  setEditorPresentation('edit');
                }}
                className="px-4 py-2 rounded-lg bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                Go Back &amp; Complete
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinalize(true)}
                className="px-4 py-2 rounded-lg border border-teal-600 bg-white text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Finalizing…' : 'Finalize & Lock Anyway'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Doctor & Staff Form / Field Suggestion Modal (Duplicate-Protected) */}
      {formSuggestionModal.open && (
        <Suspense fallback={null}>
          <FormSuggestionModal
            departments={departments}
            initialMode={formSuggestionModal.mode}
            initialTemplate={formSuggestionModal.template}
            currentUserEmail={activeSession.email ?? ''}
            onClose={() =>
              setFormSuggestionModal((prev) => ({...prev, open: false}))
            }
            onOpenExistingTemplate={(code) => void openTemplateByCode(code)}
            onOpenInStudio={(code) => {
              setStudioCloneCode(code);
              setRoute('studio');
            }}
            onToast={showToast}
          />
        </Suspense>
      )}

      {/* Offline Banner */}
      {!isOnline && (
        <div className="no-print fixed bottom-5 left-5 z-50 inline-flex items-center gap-2 rounded-md bg-navy px-3.5 py-2 text-xs font-medium text-white border border-navy">
          <WifiOff className="w-3.5 h-3.5 text-white shrink-0" />
          <span>
            Offline Mode
            {pendingSync.queueCount > 0 ? ` — ${pendingSync.queueCount} action(s) queued` : ''}
            {pendingSync.draftCount > 0 ? ` · ${pendingSync.draftCount} draft(s) saved locally` : ''}
            {pendingSync.conflictCount > 0 ? ` · ${pendingSync.conflictCount} conflict(s)` : ''}
            {pendingSync.total === 0 ? ' — Drafts & changes queue locally until reconnected.' : ' — Auto-syncs on reconnect.'}
          </span>
        </div>
      )}
    </div>
  );
}
