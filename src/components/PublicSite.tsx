import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Compass,
  Download,
  Eye,
  FilePenLine,
  FileText,
  Loader2,
  Lock,
  Mail,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import heroDoctorsImg from '../assets/images/hero_black_doctors_1798106117355.jpg';
import aboutDoctorsTeamImg from '../assets/images/about_black_doctors_team_1798106117922.jpg';
import doctorFormsDeskImg from '../assets/images/doctor_forms_desk_clean_1798106137370.jpg';
import {getDepartmentIcon, getDepartmentIconColor} from '../shared/department-icons.ts';
import {getLocalizedFaqs} from '../shared/i18n/index.ts';
import {FAQ_CATEGORY_META, PUBLIC_FAQS, type PublicFaqItem} from '../shared/public-seo-data.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import type {DocumentTemplate, HospitalBranding, TemplateSchema} from '../shared/types.ts';
import {
  DEFAULT_BRANDING,
  DOCUMENT_TYPE_LABELS,
  normalizePaperSize,
  type DocumentTypeCode,
} from '../shared/types.ts';
import {
  isRtlLanguage,
  translateCategory,
  translateClinicalText,
  translateDepartmentName,
  translateDocType,
  translateFormTitle,
  translateUiText,
  type FormLanguageCode,
} from '../shared/form-languages.ts';
import {ClinicalFormRenderer} from './ClinicalFormRenderer.tsx';
import {AllTypesIcon, DocumentTypeIcon, getDocumentTypeIconColor} from './DocumentTypeIcon.tsx';
import {LanguagePairPicker} from './LanguagePairPicker.tsx';
import {PublicChrome, type PublicShellActiveKey} from './PublicChrome.tsx';

export type PublicPageId =
  | 'home'
  | 'directory'
  | 'form-detail'
  | 'departments'
  | 'about'
  | 'faq'
  | 'contact'
  | 'security'
  | 'privacy'
  | 'terms';

interface PublicFormSummary {
  code: string;
  title: string;
  departmentCode: string;
  departmentName: string;
  documentType: string;
  category: string;
  pageSize: string;
  orientation: string;
  description: string;
  retentionYears: number;
  requiresCosign: boolean;
  currentVersion: string;
  downloadCount?: number;
}

interface PublicFormDetail extends PublicFormSummary {
  updatedAt: string;
  hospitalBanner: string;
  schemaJson?: TemplateSchema;
  sections: Array<{
    id: string;
    title: string;
    description: string;
    fields: Array<{label: string; type: string; required: boolean}>;
  }>;
}

interface PublicDepartment {
  code: string;
  name: string;
  description?: string;
}

const DOC_TYPE_ORDER: DocumentTypeCode[] = [
  'FORM',
  'CONSENT',
  'NOTE',
  'REPORT',
  'ORDER',
  'CHECKLIST',
  'ASSESSMENT',
  'CERTIFICATE',
  'PRESCRIPTION',
  'DISCHARGE',
  'CHART',
];

const JUDE_PORTRAIT_URL = '/assets/aistudio/Jude_Nshome_8ca35a4f.jpg';
const FIELD_TEAM_PHOTO_URL = '/assets/aistudio/IMG_3149_9ff69d49.JPG';

interface PublicSiteProps {
  page: PublicPageId;
  formCode?: string | null;
  initialType?: DocumentTypeCode | 'ALL';
  branding?: HospitalBranding;
  totalTemplates?: number;
  totalDepartments?: number;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
}

function setHeadMeta(opts: {
  title: string;
  description: string;
  canonicalPath: string;
  jsonLd?: Record<string, unknown> | null;
}) {
  document.title = opts.title;
  const setMeta = (selector: string, attr: string, val: string) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute(attr, val);
  };
  setMeta('meta[name="description"]', 'content', opts.description);
  setMeta('meta[property="og:title"]', 'content', opts.title);
  setMeta('meta[property="og:description"]', 'content', opts.description);
  setMeta('meta[name="twitter:title"]', 'content', opts.title);
  setMeta('meta[name="twitter:description"]', 'content', opts.description);
  const canonicalUrl = `${window.location.origin}${opts.canonicalPath}`;
  let canonicalEl = document.querySelector('link[rel="canonical"]');
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', canonicalUrl);

  const scriptId = 'opes-route-jsonld';
  const existing = document.getElementById(scriptId);
  if (existing) existing.remove();
  if (opts.jsonLd) {
    const script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(opts.jsonLd);
    document.head.appendChild(script);
  }
}

function docTypeLabel(code: string): string {
  return DOCUMENT_TYPE_LABELS[code as DocumentTypeCode] ?? code;
}

function shellKeyForPage(page: PublicPageId): PublicShellActiveKey {
  if (page === 'form-detail') return 'directory';
  return page;
}

export function PublicSite({
  page,
  formCode,
  initialType,
  branding = DEFAULT_BRANDING,
  totalTemplates = 1323,
  totalDepartments = 29,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
}: PublicSiteProps) {
  // Forms Directory state
  const [dirQuery, setDirQuery] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('q') ?? '';
    } catch {
      return '';
    }
  });
  const [dirDept, setDirDept] = useState(() => {
    try {
      return (new URLSearchParams(window.location.search).get('dept') ?? 'ALL').toUpperCase();
    } catch {
      return 'ALL';
    }
  });
  const [dirType, setDirType] = useState(() => {
    if (initialType) return initialType;
    try {
      return (new URLSearchParams(window.location.search).get('type') ?? 'ALL').toUpperCase();
    } catch {
      return 'ALL';
    }
  });
  const [dirPage, setDirPage] = useState(1);
  const [dirLoading, setDirLoading] = useState(false);
  const [dirError, setDirError] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [deptQuery, setDeptQuery] = useState('');
  const [forms, setForms] = useState<PublicFormSummary[]>([]);
  const [departments, setDepartments] = useState<PublicDepartment[]>([]);
  const [dirTotal, setDirTotal] = useState(0);
  const [dirTotalPages, setDirTotalPages] = useState(1);

  // Featured forms preview on Home
  const [featuredForms, setFeaturedForms] = useState<PublicFormSummary[]>([]);

  // Single Form Detail state
  const [detail, setDetail] = useState<PublicFormDetail | null>(null);
  const [related, setRelated] = useState<Array<{code: string; title: string; documentType: string; downloadCount?: number}>>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailModalMode, setDetailModalMode] = useState<'blank' | 'fill' | null>(null);
  const [publicFormData, setPublicFormData] = useState<Record<string, unknown>>({});
  const publicSheetRef = useRef<HTMLDivElement | null>(null);
  const {
    primaryLang,
    secondaryLang,
    isRtl,
    dir,
    t,
    setLanguagePair: setGlobalLanguages,
  } = useLanguage();
  const langPrefs = {primaryLang, secondaryLang};
  const [liveFaqBase, setLiveFaqBase] = useState<PublicFaqItem[]>(() => [...PUBLIC_FAQS]);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/public/content/faq')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: {items?: PublicFaqItem[]} | null) => {
        if (!cancelled && data && Array.isArray(data.items) && data.items.length > 0) {
          setLiveFaqBase(data.items);
        }
      })
      .catch(() => {
        // Fallback silently to built-in FAQ array
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const localizedFaqs = useMemo(() => getLocalizedFaqs(primaryLang), [primaryLang]);
  const allFaqs = useMemo<PublicFaqItem[]>(() => {
    const localizedMap = new Map<string, (typeof localizedFaqs)[number]>(
      localizedFaqs.map((item) => [item.id, item]),
    );
    return liveFaqBase.map((base) => {
      const loc = localizedMap.get(base.id);
      return loc && primaryLang !== 'en'
        ? {...base, question: loc.question, answer: loc.answer}
        : base;
    });
  }, [liveFaqBase, localizedFaqs, primaryLang]);
  const [publicAutoSaveStatus, setPublicAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [publicAutoSaveTime, setPublicAutoSaveTime] = useState<string | null>(null);
  const [detailDownloading, setDetailDownloading] = useState(false);
  const [detailNotice, setDetailNotice] = useState<string | null>(null);

  // FAQ state
  const [faqCategory, setFaqCategory] = useState<string>('ALL');
  const [faqSearch, setFaqSearch] = useState('');
  const [faqExpandAll, setFaqExpandAll] = useState(false);
  const [openFaqIds, setOpenFaqIds] = useState<Record<string, boolean>>({
    f1: true,
    f2: true,
    f3: true,
    f9: true,
    f13: true,
    f4: true,
  });

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactOrg, setContactOrg] = useState('');
  const [contactTopic, setContactTopic] = useState<
    'GENERAL' | 'DEMO' | 'FORMS_CATALOG' | 'SECURITY_COMPLIANCE' | 'SUPPORT'
  >('GENERAL');
  const [contactMessage, setContactMessage] = useState('');
  const [contactWebsite, setContactWebsite] = useState('');
  const [contactBusy, setContactBusy] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactRef, setContactRef] = useState<string | null>(null);

  // Hero search (with live AJAX autocomplete popover) & animated 4-slide carousel state
  const [heroSearch, setHeroSearch] = useState('');
  const [heroResults, setHeroResults] = useState<PublicFormSummary[]>([]);
  const [heroTotal, setHeroTotal] = useState(0);
  const [heroSearching, setHeroSearching] = useState(false);
  const [heroDropdownOpen, setHeroDropdownOpen] = useState(false);
  const [heroActiveIdx, setHeroActiveIdx] = useState(-1);
  const heroSearchContainerRef = useRef<HTMLDivElement | null>(null);
  const [heroSlide, setHeroSlide] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [heroTouchStartX, setHeroTouchStartX] = useState<number | null>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (heroSearchContainerRef.current && !heroSearchContainerRef.current.contains(e.target as Node)) {
        setHeroDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    if (page !== 'home') return;
    const q = heroSearch.trim();
    if (!q) {
      setHeroResults([]);
      setHeroTotal(0);
      setHeroSearching(false);
      setHeroActiveIdx(-1);
      return;
    }
    const controller = new AbortController();
    setHeroSearching(true);
    const timer = window.setTimeout(() => {
      void fetch(`/api/v1/public/forms?page=1&pageSize=6&q=${encodeURIComponent(q)}`, {
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: {forms?: PublicFormSummary[]; total?: number} | null) => {
          if (controller.signal.aborted) return;
          setHeroResults(data?.forms ?? []);
          setHeroTotal(data?.total ?? 0);
          setHeroActiveIdx(-1);
        })
        .catch(() => {
          // ignore abort / transient error
        })
        .finally(() => {
          if (!controller.signal.aborted) setHeroSearching(false);
        });
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [page, heroSearch]);

  const heroSlides = useMemo(
    () => [
      {
        eyebrow: t('copy.s1Eyebrow', {n: totalTemplates.toLocaleString()}),
        title: t('copy.s1Title'),
        subtitle: t('copy.s1Sub', {d: totalDepartments}),
        features: [t('copy.s1F1'), t('copy.s1F2', {d: totalDepartments}), t('copy.s1F3')],
        ctaLabel: t('copy.s1Cta'),
        ctaAction: () => onNavigate('/directory'),
        image: heroDoctorsImg,
        imageAlt: t('copy.s1Title'),
        accent: 'text-blue-600',
      },
      {
        eyebrow: t('copy.s2Eyebrow'),
        title: t('copy.s2Title'),
        subtitle: t('copy.s2Sub'),
        features: [t('copy.s2F1'), t('copy.s2F2'), t('copy.s2F3')],
        ctaLabel: t('copy.s2Cta'),
        ctaAction: () => onNavigate('/departments'),
        image: doctorFormsDeskImg,
        imageAlt: t('copy.s2Title'),
        accent: 'text-teal-600',
      },
      {
        eyebrow: t('copy.s3Eyebrow'),
        title: t('copy.s3Title'),
        subtitle: t('copy.s3Sub'),
        features: [t('copy.s3F1'), t('copy.s3F2'), t('copy.s3F3')],
        ctaLabel: t('copy.s3Cta'),
        ctaAction: () => onNavigate('/security'),
        image: aboutDoctorsTeamImg,
        imageAlt: t('copy.s3Title'),
        accent: 'text-indigo-600',
      },
      {
        eyebrow: t('copy.s4Eyebrow'),
        title: t('copy.s4Title'),
        subtitle: t('copy.s4Sub'),
        features: [t('copy.s4F1'), t('copy.s4F2'), t('copy.s4F3')],
        ctaLabel: t('copy.s4Cta'),
        ctaAction: onOpenVerify,
        image: FIELD_TEAM_PHOTO_URL,
        imageAlt: t('copy.s4Title'),
        accent: 'text-emerald-600',
      },
    ],
    [totalTemplates, totalDepartments, onNavigate, onOpenVerify, t],
  );

  useEffect(() => {
    if (page !== 'home' || heroPaused) return;
    const id = window.setInterval(() => {
      setHeroSlide((prev) => (prev + 1) % heroSlides.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [page, heroPaused, heroSlides.length]);

  const activeHero = heroSlides[heroSlide % heroSlides.length] ?? heroSlides[0]!;

  // Sync directory filters when URL query or initialType route changes (e.g. clicking Certificates footer link)
  useEffect(() => {
    if (page !== 'directory') return;
    if (initialType) {
      setDirType(initialType);
      setDirPage(1);
      return;
    }
    try {
      const sp = new URLSearchParams(window.location.search);
      const qParam = sp.get('q');
      const dParam = sp.get('dept');
      const tParam = sp.get('type');
      if (qParam !== null) setDirQuery(qParam);
      if (dParam !== null) setDirDept(dParam.toUpperCase() || 'ALL');
      if (tParam !== null) {
        setDirType(tParam.toUpperCase() || 'ALL');
      } else {
        setDirType('ALL');
      }
      setDirPage(1);
    } catch {
      // ignore
    }
  }, [page, initialType]);

  // Load Directory whenever active (debounced + abortable AJAX)
  useEffect(() => {
    if (page !== 'directory') return;
    const controller = new AbortController();
    setDirLoading(true);
    setDirError(null);
    const timer = window.setTimeout(() => {
      const qs = new URLSearchParams({
        page: String(dirPage),
        pageSize: '24',
        ...(dirQuery.trim() ? {q: dirQuery.trim()} : {}),
        ...(dirDept !== 'ALL' ? {dept: dirDept} : {}),
        ...(dirType !== 'ALL' ? {type: dirType} : {}),
      });
      void fetch(`/api/v1/public/forms?${qs.toString()}`, {signal: controller.signal})
        .then(async (res) => {
          const data = (await res.json()) as {
            forms?: PublicFormSummary[];
            departments?: PublicDepartment[];
            total?: number;
            totalPages?: number;
            error?: string;
          };
          if (controller.signal.aborted) return;
          if (!res.ok) {
            setDirError(data.error || 'Unable to load clinical forms.');
            return;
          }
          setForms(data.forms ?? []);
          if (data.departments?.length) setDepartments(data.departments);
          setDirTotal(data.total ?? 0);
          setDirTotalPages(data.totalPages ?? 1);
        })
        .catch(() => {
          if (!controller.signal.aborted) setDirError('Unable to reach the forms directory right now.');
        })
        .finally(() => {
          if (!controller.signal.aborted) setDirLoading(false);
        });
    }, dirQuery.trim() ? 150 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [page, dirQuery, dirDept, dirType, dirPage]);

  // Load departments on Home and Departments pages
  useEffect(() => {
    if ((page !== 'home' && page !== 'departments') || departments.length > 0) return;
    void fetch('/api/v1/departments')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {departments?: PublicDepartment[]} | null) => {
        if (data?.departments) setDepartments(data.departments);
      })
      .catch(() => {
        // non-fatal
      });
  }, [page, departments.length]);

  // Load 6 featured clinical forms on Home
  useEffect(() => {
    if (page !== 'home' || featuredForms.length > 0) return;
    void fetch('/api/v1/public/forms?page=1&pageSize=6')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {forms?: PublicFormSummary[]; departments?: PublicDepartment[]} | null) => {
        if (data?.forms) setFeaturedForms(data.forms);
        if (data?.departments && departments.length === 0) setDepartments(data.departments);
      })
      .catch(() => {
        // non-fatal
      });
  }, [page, featuredForms.length, departments.length]);

  // Load single Form Detail
  useEffect(() => {
    if (page !== 'form-detail' || !formCode) return;
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    setDetail(null);
    void fetch(`/api/v1/public/forms/${encodeURIComponent(formCode)}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          form?: PublicFormDetail;
          related?: Array<{code: string; title: string; documentType: string}>;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.form) {
          setDetailError(data.error || 'Clinical form not found.');
          return;
        }
        setDetail(data.form);
        setRelated(data.related ?? []);
        setDetailModalMode(null);
        setDetailNotice(null);
        try {
          const savedRaw = localStorage.getItem(`opes_public_draft_${data.form.code.toUpperCase()}`);
          if (savedRaw) {
            const parsed = JSON.parse(savedRaw) as {formData?: Record<string, unknown>; savedAt?: string};
            if (parsed && parsed.formData && typeof parsed.formData === 'object') {
              setPublicFormData(parsed.formData);
              setPublicAutoSaveStatus('saved');
              setPublicAutoSaveTime(
                parsed.savedAt
                  ? new Date(parsed.savedAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})
                  : null,
              );
            } else {
              setPublicFormData({});
              setPublicAutoSaveStatus('idle');
              setPublicAutoSaveTime(null);
            }
          } else {
            setPublicFormData({});
            setPublicAutoSaveStatus('idle');
            setPublicAutoSaveTime(null);
          }
        } catch {
          setPublicFormData({});
          setPublicAutoSaveStatus('idle');
          setPublicAutoSaveTime(null);
        }
      })
      .catch(() => {
        if (!cancelled) setDetailError('Unable to load this form right now.');
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, formCode]);

  // Debounced auto-save for public form fill drafts
  useEffect(() => {
    if (!detail || detailModalMode !== 'fill') return;
    if (Object.keys(publicFormData).length === 0) return;
    setPublicAutoSaveStatus('saving');
    const timer = window.setTimeout(() => {
      const savedAt = new Date().toISOString();
      try {
        localStorage.setItem(
          `opes_public_draft_${detail.code.toUpperCase()}`,
          JSON.stringify({formData: publicFormData, savedAt}),
        );
        setPublicAutoSaveStatus('saved');
        setPublicAutoSaveTime(
          new Date(savedAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}),
        );
      } catch {
        setPublicAutoSaveStatus('idle');
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [detail, detailModalMode, publicFormData]);

  const buildPublicTemplate = (f: PublicFormDetail): DocumentTemplate => ({
    id: 0,
    code: f.code,
    title: f.title,
    departmentCode: f.departmentCode,
    documentType: (f.documentType || 'FORM') as DocumentTypeCode,
    category: f.category,
    currentVersion: f.currentVersion || '1.0',
    status: 'ACTIVE',
    pageSize: (['A4', 'A5', 'Letter', 'LONG_3X', 'LONG_4X'].includes(f.pageSize) ? f.pageSize : 'A4') as DocumentTemplate['pageSize'],
    orientation: f.orientation === 'LANDSCAPE' ? 'LANDSCAPE' : 'PORTRAIT',
    description: f.description,
    retentionYears: f.retentionYears,
    requiresCosign: f.requiresCosign,
    downloadCount: f.downloadCount ?? 0,
    schemaJson: f.schemaJson ?? {sections: []},
  });

  const handlePublicDownloadPdf = async (mode: 'blank' | 'fill' = 'blank') => {
    if (!detail || detailDownloading) return;
    setDetailDownloading(true);
    setDetailNotice(null);
    try {
      const tpl = buildPublicTemplate(detail);
      const paper = normalizePaperSize(detail.pageSize);
      const sheetEl = publicSheetRef.current?.querySelector('.print-sheet') as HTMLElement | null;
      const {downloadClinicalPdf} = await import('../lib/clinical-pdf.ts');
      const fileName = await downloadClinicalPdf({
        template: tpl,
        formData: mode === 'fill' ? publicFormData : {},
        mode,
        branding,
        paperSize: paper,
        primaryLang: langPrefs.primaryLang,
        secondaryLang: langPrefs.secondaryLang,
        sheetElement: sheetEl,
      });
      // Atomically increment download count in PostgreSQL
      const countRes = await fetch(`/api/v1/public/forms/${encodeURIComponent(detail.code)}/download`, {
        method: 'POST',
      });
      if (countRes.ok) {
        const countData = (await countRes.json()) as {downloadCount?: number};
        if (typeof countData.downloadCount === 'number') {
          const nextCount = countData.downloadCount;
          setDetail((prev) => (prev ? {...prev, downloadCount: nextCount} : prev));
          setForms((prev) => prev.map((item) => (item.code === detail.code ? {...item, downloadCount: nextCount} : item)));
          setFeaturedForms((prev) => prev.map((item) => (item.code === detail.code ? {...item, downloadCount: nextCount} : item)));
        }
      }
      setDetailNotice(`Downloaded ${fileName}`);
    } catch (err) {
      setDetailNotice(err instanceof Error ? err.message : 'Unable to download form right now.');
    } finally {
      setDetailDownloading(false);
    }
  };

  const handleClearPublicDraft = () => {
    if (!detail) return;
    try {
      localStorage.removeItem(`opes_public_draft_${detail.code.toUpperCase()}`);
    } catch {
      // ignore storage errors
    }
    setPublicFormData({});
    setPublicAutoSaveStatus('idle');
    setPublicAutoSaveTime(null);
  };

  // Route-specific SEO / GEO / AEO metadata updates
  useEffect(() => {
    if (page === 'home') {
      setHeadMeta({
        title: `${branding.hospitalName} — Clinical Forms & Hospital Document System`,
        description: `Access ${totalTemplates.toLocaleString()}+ structured, print-ready clinical and hospital administrative forms across ${totalDepartments}+ departments with QR verification and completed-record views.`,
        canonicalPath: '/',
      });
    } else if (page === 'directory') {
      if (dirType === 'CERTIFICATE') {
        setHeadMeta({
          title: `Certificate Templates — Engraved Medical & Hospital Certificates | ${branding.hospitalName}`,
          description: `Browse, preview, fill, and download official medical fitness, birth, death, immunization, sick leave, and institutional certificate templates with banknote intaglio engraved borders and QR verification.`,
          canonicalPath: '/certificates',
        });
      } else {
        setHeadMeta({
          title: `Clinical Forms Directory — ${totalTemplates.toLocaleString()}+ Templates | ${branding.hospitalName}`,
          description: `Search and browse ${totalTemplates.toLocaleString()}+ structured clinical forms, informed consents, nursing notes, lab orders, prescriptions, and SOP templates by icon type or department.`,
          canonicalPath: '/directory',
        });
      }
    } else if (page === 'departments') {
      setHeadMeta({
        title: `Hospital Departments Directory (${totalDepartments}) | ${branding.hospitalName}`,
        description: `Explore clinical forms, consents, and documentation standards across all ${totalDepartments} hospital departments.`,
        canonicalPath: '/departments',
      });
    } else if (page === 'form-detail' && detail) {
      setHeadMeta({
        title: `${detail.title} (${detail.code}) — Printable Clinical Form`,
        description: `${detail.description} Print-ready ${detail.pageSize} ${docTypeLabel(detail.documentType)} template (${detail.code}) with QR verification.`.slice(0, 160),
        canonicalPath: `/directory/${encodeURIComponent(detail.code)}`,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'MedicalWebPage',
          name: `${detail.title} (${detail.code})`,
          description: detail.description,
          specialty: detail.departmentName,
          url: `${window.location.origin}/directory/${encodeURIComponent(detail.code)}`,
          dateModified: detail.updatedAt,
          breadcrumb: {
            '@type': 'BreadcrumbList',
            itemListElement: [
              {'@type': 'ListItem', position: 1, name: 'Home', item: `${window.location.origin}/`},
              {'@type': 'ListItem', position: 2, name: 'Clinical Forms', item: `${window.location.origin}/directory`},
              {'@type': 'ListItem', position: 3, name: detail.title, item: `${window.location.origin}/directory/${encodeURIComponent(detail.code)}`},
            ],
          },
        },
      });
    } else if (page === 'about') {
      setHeadMeta({
        title: `About — ${branding.hospitalName}`,
        description: 'Meet the clinicians and healthcare systems team helping hospitals standardize clinical forms, records integrity, and printable documentation.',
        canonicalPath: '/about',
      });
    } else if (page === 'faq') {
      setHeadMeta({
        title: `${t('site.faqTitle')} (${allFaqs.length} Q&As) | ${branding.hospitalName}`,
        description: t('site.faqSubtitle'),
        canonicalPath: '/faq',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: allFaqs.map((f) => ({
            '@type': 'Question',
            name: f.question,
            acceptedAnswer: {'@type': 'Answer', text: f.answer},
          })),
        },
      });
    } else if (page === 'contact') {
      setHeadMeta({
        title: `${t('copy.contactHeading')} — ${branding.hospitalName}`,
        description: t('copy.contactLead'),
        canonicalPath: '/contact',
      });
    } else if (page === 'security') {
      setHeadMeta({
        title: `${t('site.securityTitle')} — ${branding.hospitalName}`,
        description: t('copy.secLead'),
        canonicalPath: '/security',
      });
    } else if (page === 'privacy') {
      setHeadMeta({
        title: `${t('site.privacyTitle')} — ${branding.hospitalName}`,
        description: t('copy.priv1B'),
        canonicalPath: '/privacy',
      });
    } else if (page === 'terms') {
      setHeadMeta({
        title: `${t('site.termsTitle')} — ${branding.hospitalName}`,
        description: t('copy.term1B'),
        canonicalPath: '/terms',
      });
    }
  }, [page, dirType, detail, branding.hospitalName, totalTemplates, totalDepartments, allFaqs, t]);

  const faqCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = {ALL: allFaqs.length};
    for (const item of allFaqs) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [allFaqs]);

  const filteredFaqs = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    return allFaqs.filter((f) => {
      if (faqCategory !== 'ALL' && f.category !== faqCategory) return false;
      if (!q) return true;
      return (
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      );
    });
  }, [faqCategory, faqSearch, allFaqs]);

  const activeFilterCount = (dirDept !== 'ALL' ? 1 : 0) + (dirType !== 'ALL' ? 1 : 0);

  const filteredDepartments = useMemo(() => {
    const q = deptQuery.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter((d) => {
      const translatedName = translateDepartmentName(d.name, langPrefs.primaryLang).toLowerCase();
      return (
        d.name.toLowerCase().includes(q) ||
        translatedName.includes(q) ||
        d.code.toLowerCase().includes(q) ||
        (d.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [departments, deptQuery, langPrefs.primaryLang]);

  const openDirectoryWith = (opts: {q?: string; dept?: string; type?: string}) => {
    const q = opts.q ?? '';
    const dept = opts.dept ?? 'ALL';
    const type = opts.type ?? 'ALL';
    setDirQuery(q);
    setDirDept(dept);
    setDirType(type);
    setDirPage(1);
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (dept !== 'ALL') params.set('dept', dept);
    if (type !== 'ALL') params.set('type', type);
    const qs = params.toString();
    onNavigate(qs ? `/directory?${qs}` : '/directory');
  };

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    openDirectoryWith({q: heroSearch.trim(), dept: 'ALL', type: 'ALL'});
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactBusy(true);
    setContactError(null);
    setContactRef(null);
    try {
      const res = await fetch('/api/v1/public/contact', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          organization: contactOrg,
          topic: contactTopic,
          message: contactMessage,
          website: contactWebsite,
        }),
      });
      const data = (await res.json()) as {reference?: string; error?: string};
      if (!res.ok) {
        setContactError(data.error || t('copy.sendError'));
        return;
      }
      setContactRef(data.reference || 'RECEIVED');
      setContactName('');
      setContactEmail('');
      setContactOrg('');
      setContactMessage('');
    } catch {
      setContactError(t('copy.networkError'));
    } finally {
      setContactBusy(false);
    }
  };

  return (
    <PublicChrome
      active={shellKeyForPage(page)}
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      {/* ═══════════════ HOME / LANDING PAGE ═══════════════ */}
      {page === 'home' && (
        <div className="space-y-6 sm:space-y-10 pb-10">
          {/* Animated 4-Slide Mobile-App Hero Carousel */}
          <section
            className="bg-white border-b border-slate-200 overflow-x-clip"
            onMouseEnter={() => setHeroPaused(true)}
            onMouseLeave={() => setHeroPaused(false)}
            onTouchStart={(e) => {
              setHeroPaused(true);
              setHeroTouchStartX(e.touches[0]?.clientX ?? null);
            }}
            onTouchEnd={(e) => {
              const endX = e.changedTouches[0]?.clientX ?? null;
              if (heroTouchStartX !== null && endX !== null) {
                const delta = endX - heroTouchStartX;
                if (delta < -42) {
                  setHeroSlide((prev) => (prev + 1) % heroSlides.length);
                } else if (delta > 42) {
                  setHeroSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
                }
              }
              setHeroTouchStartX(null);
              setHeroPaused(false);
            }}
            aria-roledescription="carousel"
            aria-label={t('copy.heroAria')}
            dir={dir}
          >
            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-4 sm:py-6">
              {/* Slide Body */}
              <div className="space-y-3 sm:space-y-0">
                <div className="grid grid-cols-12 gap-3 sm:gap-5 md:gap-8 items-center min-h-[146px] sm:min-h-[205px] md:min-h-[224px]">
                  <div key={`text-${heroSlide}`} className="col-span-7 space-y-1.5 sm:space-y-2.5 hero-slide-enter min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-xs sm:text-xs font-semibold uppercase tracking-wider truncate ${activeHero.accent}`}>
                        {activeHero.eyebrow}
                      </p>
                      <span className="hidden sm:inline font-mono text-xs text-slate-400 tabular-nums shrink-0 md:hidden" dir="ltr">
                        0{heroSlide + 1} / 0{heroSlides.length}
                      </span>
                    </div>
                    <h1 className="font-display text-[1.12rem] sm:text-[1.85rem] lg:text-[2.15rem] font-bold tracking-tight leading-[1.14] text-navy">
                      {activeHero.title}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-600 leading-snug sm:leading-relaxed max-w-xl line-clamp-2 sm:line-clamp-none">
                      {activeHero.subtitle}
                    </p>

                    <div className="hidden sm:flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs font-medium text-slate-700">
                      {activeHero.features.map((feat) => (
                        <span key={feat} className="inline-flex items-center gap-1 whitespace-nowrap">
                          <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${activeHero.accent}`} />
                          {feat}
                        </span>
                      ))}
                    </div>

                    <div className="hidden sm:flex pt-1.5 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={activeHero.ctaAction}
                        className="h-9 px-3.5 rounded-md border border-navy bg-white text-xs font-semibold text-navy hover:bg-navy hover:text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <span>{activeHero.ctaLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                      </button>
                      <button
                        type="button"
                        onClick={onOpenLogin}
                        className="h-9 px-3.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {t('copy.tryDemo')}
                      </button>
                    </div>
                  </div>

                  <div className="col-span-5">
                    <div
                      key={`img-${heroSlide}`}
                      className="h-[130px] sm:h-[192px] md:h-[212px] rounded-md overflow-hidden border border-slate-200 bg-slate-100 hero-image-enter"
                    >
                      <img
                        src={activeHero.image}
                        alt={activeHero.imageAlt}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                  </div>
                </div>

                {/* Mobile Feature Highlights + CTAs */}
                <div className="sm:hidden space-y-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-700">
                    {activeHero.features.map((feat) => (
                      <span key={feat} className="inline-flex items-center gap-1 whitespace-nowrap">
                        <CheckCircle2 className={`w-3 h-3 shrink-0 ${activeHero.accent}`} />
                        {feat}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={activeHero.ctaAction}
                      className="h-9 px-3.5 rounded-md border border-navy bg-white text-xs font-semibold text-navy inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <span>{activeHero.ctaLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                    </button>
                    <button
                      type="button"
                      onClick={onOpenLogin}
                      className="h-9 px-3.5 rounded-md bg-navy text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                    >
                      {t('copy.tryDemo')}
                    </button>
                  </div>
                </div>
              </div>

              {/* Slide Progress Dots & Controls */}
              <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2" role="tablist" aria-label={t('copy.chooseSlide')}>
                  {heroSlides.map((s, idx) => {
                    const isCurrent = idx === heroSlide;
                    return (
                      <button
                        key={s.eyebrow}
                        type="button"
                        role="tab"
                        aria-selected={isCurrent}
                        aria-label={`${idx + 1}: ${s.eyebrow}`}
                        onClick={() => setHeroSlide(idx)}
                        className={`relative h-1.5 rounded-full overflow-hidden transition-all cursor-pointer ${
                          isCurrent ? 'w-10 sm:w-12 bg-slate-200' : 'w-3 bg-slate-300 hover:bg-slate-400'
                        }`}
                      >
                        {isCurrent && (
                          <span
                            key={`prog-${heroSlide}-${heroPaused ? 'p' : 'r'}`}
                            className={`absolute inset-0 bg-navy ${heroPaused ? '' : 'hero-progress-bar'}`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="hidden sm:inline font-mono text-xs text-slate-400 tabular-nums me-1" dir="ltr">
                    0{heroSlide + 1} / 0{heroSlides.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setHeroSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)}
                    aria-label={t('copy.prevSlide')}
                    className="w-8 h-8 rounded-md border border-slate-200 bg-white inline-flex items-center justify-center text-navy hover:border-navy cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroSlide((prev) => (prev + 1) % heroSlides.length)}
                    aria-label={t('copy.nextSlide')}
                    className="w-8 h-8 rounded-md border border-slate-200 bg-white inline-flex items-center justify-center text-navy hover:border-navy cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                  </button>
                </div>
              </div>

              {/* Live AJAX Search Bar */}
              <div ref={heroSearchContainerRef} className="relative mt-3 max-w-xl">
                <form onSubmit={handleHeroSearchSubmit} className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-blue-600 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={heroSearch}
                      onFocus={() => setHeroDropdownOpen(true)}
                      onChange={(e) => {
                        setHeroSearch(e.target.value);
                        setHeroDropdownOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          if (heroDropdownOpen) {
                            setHeroDropdownOpen(false);
                          } else if (heroSearch) {
                            setHeroSearch('');
                          }
                        } else if (e.key === 'ArrowDown' && heroResults.length > 0) {
                          e.preventDefault();
                          setHeroDropdownOpen(true);
                          setHeroActiveIdx((i) => Math.min(heroResults.length - 1, i + 1));
                        } else if (e.key === 'ArrowUp' && heroResults.length > 0) {
                          e.preventDefault();
                          setHeroActiveIdx((i) => Math.max(-1, i - 1));
                        } else if (e.key === 'Enter' && heroActiveIdx >= 0 && heroResults[heroActiveIdx]) {
                          e.preventDefault();
                          const chosen = heroResults[heroActiveIdx]!;
                          setHeroDropdownOpen(false);
                          onNavigate(`/directory/${encodeURIComponent(chosen.code)}`);
                        }
                      }}
                      placeholder={t('site.dirSearchPlaceholder')}
                      autoComplete="off"
                      aria-autocomplete="list"
                      aria-expanded={heroDropdownOpen && Boolean(heroSearch.trim())}
                      className="w-full h-10 ps-9 pe-14 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                    />
                    <div className="absolute end-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      {heroSearching && <Loader2 className="w-3.5 h-3.5 text-navy animate-spin" />}
                      {heroSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setHeroSearch('');
                            setHeroResults([]);
                            setHeroDropdownOpen(false);
                          }}
                          aria-label={t('copy.clearSearch')}
                          className="p-0.5 rounded-sm text-slate-400 hover:bg-slate-100 hover:text-navy cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-md bg-navy text-xs sm:text-sm font-semibold text-white hover:bg-navy-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t('site.browseForms')}
                  </button>
                </form>

                {heroDropdownOpen && heroSearch.trim() && (
                  <div
                    role="listbox"
                    className="absolute inset-x-0 top-full mt-1.5 z-40 rounded-md border border-slate-300 bg-white overflow-hidden"
                  >
                    {heroSearching && heroResults.length === 0 ? (
                      <div className="px-4 py-4 flex items-center justify-center gap-2 text-xs text-slate-500">
                        <Loader2 className="w-3.5 h-3.5 text-navy animate-spin" />
                        <span>{t('copy.searchingForms')}</span>
                      </div>
                    ) : heroResults.length === 0 ? (
                      <div className="px-4 py-4 text-center text-xs text-slate-500">
                        {t('copy.noFormsMatch', {q: heroSearch.trim()})}
                      </div>
                    ) : (
                      <>
                        <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
                          <span className="font-mono tabular-nums">
                            {t('copy.matchesCount', {n: heroTotal.toLocaleString()})}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setHeroDropdownOpen(false);
                              openDirectoryWith({q: heroSearch.trim(), dept: 'ALL', type: 'ALL'});
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-navy hover:underline cursor-pointer"
                          >
                            {t('copy.viewAllInDir')}
                            <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                          </button>
                        </div>
                        <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                          {heroResults.map((item, idx) => {
                            const active = idx === heroActiveIdx;
                            return (
                              <button
                                key={item.code}
                                type="button"
                                onMouseEnter={() => setHeroActiveIdx(idx)}
                                onClick={() => {
                                  setHeroDropdownOpen(false);
                                  onNavigate(`/directory/${encodeURIComponent(item.code)}`);
                                }}
                                className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-start cursor-pointer transition-colors ${
                                  active ? 'bg-navy text-white' : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <DocumentTypeIcon
                                    type={item.documentType}
                                    className={`w-4 h-4 shrink-0 ${active ? 'text-white' : getDocumentTypeIconColor(item.documentType)}`}
                                  />
                                  <div className="min-w-0">
                                    <div className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-navy'}`}>
                                      {translateFormTitle(item.title, langPrefs.primaryLang)}
                                    </div>
                                    <div className={`text-xs truncate ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                                      <span className="font-mono" dir="ltr">{item.code}</span> · {translateDepartmentName(item.departmentName, langPrefs.primaryLang)}
                                    </div>
                                  </div>
                                </div>
                                <ArrowRight className={`w-3.5 h-3.5 shrink-0 rtl:rotate-180 ${active ? 'text-white' : 'text-slate-400'}`} />
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Quick Action Tiles */}
          <section dir={dir} className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              {[
                {
                  key: 'forms',
                  label: t('copy.tileForms'),
                  sub: t('copy.tileFormsSub', {n: totalTemplates.toLocaleString()}),
                  icon: FileText,
                  iconColor: 'text-blue-600',
                  onClick: () => openDirectoryWith({}),
                },
                {
                  key: 'depts',
                  label: t('copy.tileDepts'),
                  sub: t('copy.tileDeptsSub', {d: totalDepartments}),
                  icon: Building2,
                  iconColor: 'text-teal-600',
                  onClick: () => onNavigate('/departments'),
                },
                {
                  key: 'verify',
                  label: t('copy.tileVerify'),
                  sub: t('copy.tileVerifySub'),
                  icon: QrCode,
                  iconColor: 'text-emerald-600',
                  onClick: onOpenVerify,
                },
                {
                  key: 'roi',
                  label: t('copy.tileRoi'),
                  sub: t('copy.tileRoiSub'),
                  icon: ClipboardCheck,
                  iconColor: 'text-indigo-600',
                  onClick: onOpenRoiPortal,
                },
              ].map((tile) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.key}
                    type="button"
                    onClick={tile.onClick}
                    className="bg-white border border-slate-200 rounded-md p-3.5 sm:p-4 flex items-center gap-3 text-start hover:border-navy transition-colors cursor-pointer"
                  >
                    <Icon className={`w-6 h-6 shrink-0 ${tile.iconColor}`} />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-navy truncate">
                        {tile.label}
                      </span>
                      <span className="block text-xs text-slate-500 truncate">
                        {tile.sub}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Browse by Document Type Icon Rail */}
          <section dir={dir} className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-base sm:text-lg font-bold text-navy">
                {t('copy.browseByType')}
              </h2>
              <button
                type="button"
                onClick={() => openDirectoryWith({})}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-clinical hover:underline whitespace-nowrap cursor-pointer"
              >
                {t('copy.seeAll')}
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-11 gap-2.5">
              {DOC_TYPE_ORDER.map((typeCode) => (
                <button
                  key={typeCode}
                  type="button"
                  onClick={() => openDirectoryWith({type: typeCode})}
                  className="bg-white border border-slate-200 rounded-md px-3 py-3 flex sm:flex-col items-center justify-start sm:justify-center gap-2.5 sm:gap-1.5 hover:border-navy transition-colors cursor-pointer"
                >
                  <DocumentTypeIcon
                    type={typeCode}
                    className={`w-5 h-5 shrink-0 ${getDocumentTypeIconColor(typeCode)}`}
                  />
                  <span className="text-xs font-medium text-slate-700 leading-tight text-start sm:text-center truncate max-w-full">
                    {translateDocType(typeCode, primaryLang, docTypeLabel(typeCode))}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Live Featured Forms */}
          {featuredForms.length > 0 && (
            <section dir={dir} className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-base sm:text-lg font-bold text-navy">
                  {t('copy.popularForms')}
                </h2>
                <button
                  type="button"
                  onClick={() => openDirectoryWith({})}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-navy hover:underline whitespace-nowrap cursor-pointer"
                >
                  {t('copy.fullDirectory')}
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {featuredForms.map((f) => (
                  <button
                    key={f.code}
                    type="button"
                    onClick={() => onNavigate(`/directory/${encodeURIComponent(f.code)}`)}
                    className="bg-white border border-slate-200 rounded-md p-4 flex items-start gap-3 text-start hover:border-navy transition-colors cursor-pointer group"
                  >
                    <DocumentTypeIcon
                      type={f.documentType}
                      className={`w-6 h-6 shrink-0 mt-0.5 ${getDocumentTypeIconColor(f.documentType)}`}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-teal-clinical truncate" dir="ltr">{f.code}</span>
                        <span className="shrink-0" dir="ltr">{f.pageSize}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-navy group-hover:underline line-clamp-1">
                        {translateFormTitle(f.title, langPrefs.primaryLang)}
                      </h3>
                      <p className="text-xs text-slate-500 flex items-center justify-between gap-2">
                        <span className="truncate">
                          {translateDepartmentName(f.departmentName, langPrefs.primaryLang)} · {translateDocType(f.documentType, primaryLang, docTypeLabel(f.documentType))}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-xs text-slate-500 shrink-0">
                          <Download className="w-3 h-3 text-teal-600" />
                          {(f.downloadCount ?? 0).toLocaleString()}
                        </span>
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Built for Doctors & Hospital Records Teams */}
          <section dir={dir} className="bg-white border-y border-slate-200">
            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-5">
                <div className="rounded-md overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]">
                  <img
                    src={doctorFormsDeskImg}
                    alt={t('copy.builtTitle')}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              </div>
              <div className="lg:col-span-7 space-y-5">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-navy">
                    {t('copy.builtTitle')}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-600">
                    {t('copy.builtSub')}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    {title: t('copy.b1Title'), body: t('copy.b1Body')},
                    {title: t('copy.b2Title'), body: t('copy.b2Body')},
                    {title: t('copy.b3Title'), body: t('copy.b3Body')},
                    {title: t('copy.b4Title'), body: t('copy.b4Body')},
                  ].map((item) => (
                    <div key={item.title} className="border-t border-slate-200 pt-3 space-y-1">
                      <h3 className="text-sm font-semibold text-navy">{item.title}</h3>
                      <p className="text-xs leading-relaxed text-slate-600">{item.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Departments Grid */}
          {departments.length > 0 && (
            <section dir={dir} className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-base sm:text-lg font-bold text-navy">
                  {t('copy.hospitalDepts')}
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('/departments')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-navy hover:underline whitespace-nowrap cursor-pointer"
                >
                  {t('copy.allDeptsCount', {d: departments.length})}
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {departments.slice(0, 9).map((dept) => {
                  const Icon = getDepartmentIcon(dept.code);
                  return (
                    <button
                      key={dept.code}
                      type="button"
                      onClick={() => openDirectoryWith({dept: dept.code})}
                      className="bg-white border border-slate-200 rounded-md px-3.5 py-3 flex items-center gap-3 text-start hover:border-navy transition-colors cursor-pointer"
                    >
                      <Icon className={`w-5 h-5 shrink-0 ${getDepartmentIconColor(dept.code)}`} />
                      <span className="min-w-0 flex-1 text-sm font-medium text-slate-800 truncate">
                        {translateDepartmentName(dept.name, langPrefs.primaryLang)}
                      </span>
                      <span className="font-mono text-xs text-slate-400 shrink-0" dir="ltr">
                        {dept.code}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Leadership Spotlight */}
          <section dir={dir} className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10">
            <div className="bg-white border border-slate-200 rounded-md p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                <img
                  src={JUDE_PORTRAIT_URL}
                  alt="Jude Nshome"
                  className="w-16 h-16 rounded-md object-cover object-top border border-slate-200 shrink-0"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-teal-clinical">
                    {t('copy.leadershipLabel')}
                  </div>
                  <h2 className="text-base font-bold text-navy">{t('copy.leadershipTitle')}</h2>
                  <p className="text-xs text-slate-600">
                    {t('copy.leadershipBody')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/about')}
                className="px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('copy.meetTeam')}
              </button>
            </div>
          </section>

          <section dir={dir} className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10">
            <div className="bg-navy text-white rounded-md p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="space-y-1 max-w-xl">
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                  {t('copy.ctaTitle')}
                </h2>
                <p className="text-sm text-slate-200">
                  {t('copy.ctaBody')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="px-4 py-2.5 rounded-md bg-white text-sm font-semibold text-navy hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                >
                  {t('copy.signIn')}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/contact')}
                  className="px-4 py-2.5 rounded-md border border-white/30 text-sm font-semibold text-white hover:bg-white/10 whitespace-nowrap cursor-pointer"
                >
                  {t('copy.contactUs')}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ═══════════════ CLINICAL FORMS DIRECTORY (WITH LEFT SIDEBAR & ICONS) ═══════════════ */}
      {page === 'directory' && (() => {
        const lang = langPrefs.primaryLang;
        const rtl = isRtlLanguage(lang);
        const ui = (s: string) => translateUiText(s, lang);
        const hasActiveFilter = Boolean(dirQuery || dirDept !== 'ALL' || dirType !== 'ALL');
        return (
          <section
            dir={rtl ? 'rtl' : 'ltr'}
            className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8"
          >
            <div className="flex flex-col lg:flex-row gap-6 items-start">
              {/* Desktop Left Sidebar */}
              <aside
                aria-label={ui('Filters')}
                className="hidden lg:block w-64 shrink-0 lg:sticky lg:top-20 bg-white border border-slate-200 rounded-md p-4 space-y-5"
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <span className="text-xs font-bold uppercase tracking-wider text-navy">
                    {ui('Filters')}
                  </span>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={() => openDirectoryWith({})}
                      className="text-xs font-semibold text-teal-clinical hover:underline whitespace-nowrap cursor-pointer"
                    >
                      {ui('Reset filters')}
                    </button>
                  )}
                </div>

                {/* Document Type Vertical List */}
                <div className="space-y-1">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-2 pb-1">
                    {ui('Document Type')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setDirType('ALL');
                      setDirPage(1);
                    }}
                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-sm text-xs font-medium text-start transition-colors cursor-pointer ${
                      dirType === 'ALL'
                        ? 'bg-navy text-white'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <AllTypesIcon
                      className={`w-3.5 h-3.5 shrink-0 ${dirType === 'ALL' ? 'text-white' : 'text-indigo-600'}`}
                    />
                    <span className="truncate">{ui('All Types')}</span>
                  </button>
                  {DOC_TYPE_ORDER.map((t) => {
                    const active = dirType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setDirType(t);
                          setDirPage(1);
                        }}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-sm text-xs font-medium text-start transition-colors cursor-pointer ${
                          active
                            ? 'bg-navy text-white'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <DocumentTypeIcon
                          type={t}
                          className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : getDocumentTypeIconColor(t)}`}
                        />
                        <span className="truncate">{translateDocType(t, lang, docTypeLabel(t))}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Department Vertical List */}
                <div className="space-y-1 pt-3 border-t border-slate-100">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-2 pb-1">
                    {ui('Department')}
                  </h2>
                  <div className="max-h-[420px] overflow-y-auto space-y-0.5 pe-1">
                    <button
                      type="button"
                      onClick={() => {
                        setDirDept('ALL');
                        setDirPage(1);
                      }}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-sm text-xs font-medium text-start transition-colors cursor-pointer ${
                        dirDept === 'ALL'
                          ? 'bg-navy text-white'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Building2
                        className={`w-3.5 h-3.5 shrink-0 ${dirDept === 'ALL' ? 'text-white' : 'text-slate-500'}`}
                      />
                      <span className="truncate">{ui('All Departments')}</span>
                    </button>
                    {departments.map((d) => {
                      const DeptIcon = getDepartmentIcon(d.code);
                      const active = dirDept === d.code;
                      return (
                        <button
                          key={d.code}
                          type="button"
                          onClick={() => {
                            setDirDept(d.code);
                            setDirPage(1);
                          }}
                          className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-sm text-xs font-medium text-start transition-colors cursor-pointer ${
                            active
                              ? 'bg-navy text-white'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <DeptIcon
                            className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : getDepartmentIconColor(d.code)}`}
                          />
                          <span className="truncate flex-1">{translateDepartmentName(d.name, lang)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </aside>

              {/* Main Content Column */}
              <div className="flex-1 min-w-0 w-full space-y-5">
                <div className="bg-white border border-slate-200 rounded-md p-4 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                    <div>
                      <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                        {dirDept !== 'ALL'
                          ? translateDepartmentName(
                              departments.find((d) => d.code === dirDept)?.name ?? dirDept,
                              lang,
                            )
                          : dirType === 'CERTIFICATE'
                            ? ui('Certificate Templates')
                            : ui('Clinical Forms Directory')}
                      </h1>
                      <p className="mt-1 text-sm text-slate-600">
                        {(dirTotal > 0 ? dirTotal : totalTemplates).toLocaleString()} {ui('templates')} · {totalDepartments} {ui('departments')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      {hasActiveFilter && (
                        <button
                          type="button"
                          onClick={() => openDirectoryWith({})}
                          className="text-xs font-semibold text-teal-clinical hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {ui('Reset filters')}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-4 h-4 text-blue-600 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={dirQuery}
                        onChange={(e) => {
                          setDirQuery(e.target.value);
                          setDirPage(1);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape' && dirQuery) {
                            setDirQuery('');
                            setDirPage(1);
                          }
                        }}
                        placeholder={ui('Search title, code, or keyword…')}
                        autoComplete="off"
                        className="w-full h-10 ps-9 pe-14 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                      />
                      <div className="absolute end-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        {dirLoading && <Loader2 className="w-4 h-4 text-navy animate-spin" />}
                        {dirQuery && (
                          <button
                            type="button"
                            onClick={() => {
                              setDirQuery('');
                              setDirPage(1);
                            }}
                            aria-label="Clear directory search"
                            className="p-0.5 rounded-sm text-slate-400 hover:bg-slate-100 hover:text-navy cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Mobile / Tablet Filters Toggle Button */}
                    <button
                      type="button"
                      onClick={() => setMobileFiltersOpen((v) => !v)}
                      aria-expanded={mobileFiltersOpen}
                      className={`lg:hidden h-10 px-3 rounded-md border inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        mobileFiltersOpen || activeFilterCount > 0
                          ? 'bg-navy border-navy text-white'
                          : 'bg-white border-slate-300 text-navy'
                      }`}
                    >
                      <SlidersHorizontal
                        className={`w-4 h-4 ${
                          mobileFiltersOpen || activeFilterCount > 0 ? 'text-white' : 'text-teal-600'
                        }`}
                      />
                      <span>{ui('Filters')}{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
                    </button>
                  </div>

                  {/* Mobile / Tablet Collapsible Filter Panel */}
                  {mobileFiltersOpen && (
                    <div className="lg:hidden pt-3 border-t border-slate-200 space-y-3">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                          {ui('Department')}
                        </label>
                        <select
                          value={dirDept}
                          onChange={(e) => {
                            setDirDept(e.target.value);
                            setDirPage(1);
                          }}
                          className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-800 focus:border-navy focus:outline-none"
                        >
                          <option value="ALL">{ui('All Departments')}</option>
                          {departments.map((d) => (
                            <option key={d.code} value={d.code}>
                              {translateDepartmentName(d.name, lang)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                          {ui('Document Type')}
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDirType('ALL');
                              setDirPage(1);
                            }}
                            className={`inline-flex items-center gap-2 px-2.5 h-9 rounded-md border text-xs font-medium text-start cursor-pointer ${
                              dirType === 'ALL'
                                ? 'bg-navy border-navy text-white'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            <AllTypesIcon
                              className={`w-3.5 h-3.5 shrink-0 ${dirType === 'ALL' ? 'text-white' : 'text-indigo-600'}`}
                            />
                            <span className="truncate">{ui('All Types')}</span>
                          </button>
                          {DOC_TYPE_ORDER.map((t) => {
                            const active = dirType === t;
                            return (
                              <button
                                key={t}
                                type="button"
                                onClick={() => {
                                  setDirType(t);
                                  setDirPage(1);
                                }}
                                className={`inline-flex items-center gap-2 px-2.5 h-9 rounded-md border text-xs font-medium text-start cursor-pointer ${
                                  active
                                    ? 'bg-navy border-navy text-white'
                                    : 'bg-white border-slate-200 text-slate-700'
                                }`}
                              >
                                <DocumentTypeIcon
                                  type={t}
                                  className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : getDocumentTypeIconColor(t)}`}
                                />
                                <span className="truncate">{translateDocType(t, lang, docTypeLabel(t))}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            openDirectoryWith({});
                            setMobileFiltersOpen(false);
                          }}
                          className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          {ui('Clear All')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobileFiltersOpen(false)}
                          className="h-9 px-4 rounded-md bg-navy text-xs font-semibold text-white cursor-pointer"
                        >
                          {ui('Done')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {dirError && (
                  <div className="p-4 rounded-md border border-red-200 bg-red-50 text-sm text-red-800">
                    {dirError}
                  </div>
                )}

                {dirLoading ? (
                  <div className="py-16 text-center text-sm text-slate-500">{ui('Loading clinical forms…')}</div>
                ) : forms.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-md py-14 px-6 text-center space-y-2">
                    <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-base font-semibold text-navy">{ui('No forms match your filters.')}</p>
                    <p className="text-sm text-slate-500">{ui('Try a broader search term or switch document type.')}</p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                      {forms.map((f) => {
                        const DeptIcon = getDepartmentIcon(f.departmentCode);
                        return (
                          <button
                            key={f.code}
                            type="button"
                            onClick={() => onNavigate(`/directory/${encodeURIComponent(f.code)}`)}
                            className="bg-white border border-slate-200 rounded-md p-4 flex flex-col justify-between gap-3 text-start hover:border-navy transition-colors cursor-pointer group"
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-start gap-3">
                                <DocumentTypeIcon
                                  type={f.documentType}
                                  className={`w-6 h-6 shrink-0 mt-0.5 ${getDocumentTypeIconColor(f.documentType)}`}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span dir="ltr" className="font-mono text-xs font-semibold text-teal-clinical truncate">
                                      {f.code}
                                    </span>
                                    <span className="text-xs font-medium text-slate-500 shrink-0">
                                      {translateDocType(f.documentType, lang, docTypeLabel(f.documentType))}
                                    </span>
                                  </div>
                                  <h2 className="mt-0.5 text-sm font-semibold text-navy leading-snug group-hover:underline line-clamp-2">
                                    {translateFormTitle(f.title, lang)}
                                  </h2>
                                </div>
                              </div>
                              <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                                {translateClinicalText(f.description, lang)}
                              </p>
                            </div>
                            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                <DeptIcon className={`w-3.5 h-3.5 shrink-0 ${getDepartmentIconColor(f.departmentCode)}`} />
                                <span className="truncate">{translateDepartmentName(f.departmentName, lang)}</span>
                              </span>
                              <span className="inline-flex items-center gap-2 shrink-0">
                                <span
                                  className="inline-flex items-center gap-1 font-mono tabular-nums text-xs text-slate-500"
                                  title={ui('Downloads')}
                                >
                                  <Download className="w-3 h-3 text-teal-600" />
                                  {(f.downloadCount ?? 0).toLocaleString()}
                                </span>
                                <span className="inline-flex items-center gap-1 font-semibold text-navy">
                                  {f.pageSize}
                                  <ArrowRight className={`w-3 h-3 ${rtl ? 'rotate-180' : ''}`} />
                                </span>
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {dirTotalPages > 1 && (
                      <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-slate-600">
                        <span className="tabular-nums">
                          {ui('Page')} {dirPage} / {dirTotalPages} · {dirTotal.toLocaleString()} {ui('forms')}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={dirPage <= 1}
                            onClick={() => setDirPage((p) => Math.max(1, p - 1))}
                            className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy disabled:opacity-40 cursor-pointer"
                          >
                            {ui('Previous')}
                          </button>
                          <button
                            type="button"
                            disabled={dirPage >= dirTotalPages}
                            onClick={() => setDirPage((p) => Math.min(dirTotalPages, p + 1))}
                            className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy disabled:opacity-40 cursor-pointer"
                          >
                            {ui('Next')}
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </section>
        );
      })()}

      {/* ═══════════════ SINGLE FORM SEO LANDING PAGE ═══════════════ */}
      {page === 'form-detail' && (() => {
        const lang = langPrefs.primaryLang;
        const rtl = isRtlLanguage(lang);
        const ui = (s: string) => translateUiText(s, lang);
        const translatedTitle = detail ? translateFormTitle(detail.title, lang) : '';
        const translatedDept = detail ? translateDepartmentName(detail.departmentName, lang) : '';
        const translatedDocType = detail ? translateDocType(detail.documentType, lang, docTypeLabel(detail.documentType)) : '';
        return (
          <section dir={rtl ? 'rtl' : 'ltr'} className="max-w-[1040px] mx-auto px-4 sm:px-6 py-6 sm:py-10">
            <button
              type="button"
              onClick={() => onNavigate('/directory')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy mb-5 cursor-pointer"
            >
              <ArrowLeft className={`w-4 h-4 ${rtl ? 'rotate-180' : ''}`} />
              {ui('Back to Clinical Forms Directory')}
            </button>

            {detailLoading && (
              <div className="py-16 text-center text-sm text-slate-500">{ui('Loading form specification…')}</div>
            )}
            {detailError && (
              <div className="p-5 rounded-md border border-red-200 bg-red-50 text-sm text-red-800">
                {detailError}
              </div>
            )}

            {detail && (
              <article className="space-y-6">
                <header className="bg-white border border-slate-200 rounded-md p-5 sm:p-7 space-y-4">
                  <div className="flex items-start gap-4">
                    <DocumentTypeIcon
                      type={detail.documentType}
                      className={`w-8 h-8 shrink-0 mt-1 ${getDocumentTypeIconColor(detail.documentType)}`}
                    />
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span dir="ltr" className="font-mono font-semibold text-teal-clinical">{detail.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{translatedDept}</span>
                        <span aria-hidden="true">·</span>
                        <span>{translatedDocType}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {detail.pageSize} {ui(detail.orientation === 'LANDSCAPE' ? 'Landscape' : 'Portrait')}
                        </span>
                      </div>
                      <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                        {translatedTitle}
                      </h1>
                      {lang !== 'en' && translatedTitle !== detail.title && (
                        <p dir="ltr" className="text-xs text-slate-400 font-medium">{detail.title}</p>
                      )}
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl">
                        {translateClinicalText(detail.description, lang)}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDetailModalMode('blank')}
                      className="px-4 py-2.5 rounded-md border border-navy bg-white text-xs sm:text-sm font-semibold text-navy hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-blue-600" />
                      {ui('Preview Form')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailModalMode('fill')}
                      className="px-4 py-2.5 rounded-md bg-navy text-xs sm:text-sm font-semibold text-white hover:bg-navy-hover inline-flex items-center gap-2 cursor-pointer"
                    >
                      <FilePenLine className="w-4 h-4" />
                      {ui('Fill Form')}{Object.keys(publicFormData).length > 0 ? ` (${ui('Draft')})` : ''}
                    </button>
                    <button
                      type="button"
                      disabled={detailDownloading}
                      onClick={() => void handlePublicDownloadPdf('blank')}
                      className="px-4 py-2.5 rounded-md border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                    >
                      {detailDownloading ? (
                        <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                      ) : (
                        <Download className="w-4 h-4 text-teal-600" />
                      )}
                      {detailDownloading ? ui('Preparing PDF…') : ui('Download PDF')}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenVerify}
                      className="px-4 py-2.5 rounded-md border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-navy hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <QrCode className="w-4 h-4 text-emerald-600" />
                      {ui('Verify Copy')}
                    </button>
                  </div>

                  {detailNotice && (
                    <p className="text-xs font-medium text-teal-clinical">{detailNotice}</p>
                  )}

                  {publicAutoSaveStatus === 'saved' && publicAutoSaveTime && detailModalMode !== 'fill' && (
                    <p className="text-xs text-slate-600 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>{ui('Auto-saved')} ({publicAutoSaveTime}).</span>
                      <button
                        type="button"
                        onClick={() => setDetailModalMode('fill')}
                        className="font-semibold text-navy hover:underline cursor-pointer"
                      >
                        {ui('Resume filling')}
                      </button>
                    </p>
                  )}

                  <dl className="pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-5 gap-4 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">{ui('Template Code')}</dt>
                      <dd dir="ltr" className="mt-0.5 font-mono font-semibold text-navy">{detail.code}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">{ui('Downloads')}</dt>
                      <dd className="mt-0.5 font-mono font-semibold tabular-nums text-teal-clinical inline-flex items-center gap-1.5">
                        <Download className="w-3.5 h-3.5 text-teal-600" />
                        {(detail.downloadCount ?? 0).toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">{ui('Paper Format')}</dt>
                      <dd className="mt-0.5 font-medium text-slate-900">{detail.pageSize}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">{ui('Retention Period')}</dt>
                      <dd className="mt-0.5 font-medium tabular-nums text-slate-900">{detail.retentionYears} {ui('years')}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">{ui('Co-Signature')}</dt>
                      <dd className="mt-0.5 font-medium text-slate-900">{ui(detail.requiresCosign ? 'Required' : 'Optional')}</dd>
                    </div>
                  </dl>
                </header>

                <div className="space-y-3">
                  <h2 className="font-display text-lg font-bold text-navy">
                    {ui('Sections and fields included in this template')}
                  </h2>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white">
                    {detail.sections.map((sec, idx) => (
                      <section key={sec.id || idx} className="p-4 sm:p-5">
                        <h3 className="text-sm sm:text-base font-semibold text-navy">
                          {idx + 1}. {translateClinicalText(sec.title, lang)}
                        </h3>
                        {sec.description && (
                          <p className="mt-1 text-xs sm:text-sm text-slate-600">
                            {translateClinicalText(sec.description, lang)}
                          </p>
                        )}
                        {sec.fields.length > 0 && (
                          <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm text-slate-700">
                            {sec.fields.map((field, fIdx) => (
                              <li
                                key={`${field.label}-${fIdx}`}
                                className="flex items-baseline justify-between gap-2 py-1 border-b border-slate-100"
                              >
                                <span className="text-xs sm:text-sm">{translateClinicalText(field.label, lang)}</span>
                                <span className="font-mono text-xs text-slate-400 shrink-0">
                                  {field.required ? ui('Required') : translateCategory(field.type, lang)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    ))}
                  </div>
                </div>

                {related.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="font-display text-lg font-bold text-navy">
                      {ui('More forms in')} {translatedDept}
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {related.map((r) => (
                        <button
                          key={r.code}
                          type="button"
                          onClick={() => onNavigate(`/directory/${encodeURIComponent(r.code)}`)}
                          className="bg-white border border-slate-200 rounded-md p-3.5 flex items-center gap-3 text-start hover:border-navy transition-colors cursor-pointer"
                        >
                          <DocumentTypeIcon
                            type={r.documentType}
                            className={`w-5 h-5 shrink-0 ${getDocumentTypeIconColor(r.documentType)}`}
                          />
                          <span className="min-w-0 flex-1 text-sm font-medium text-slate-800 truncate">
                            {translateFormTitle(r.title, lang)}
                          </span>
                          <span className="font-mono text-xs text-slate-400 shrink-0 inline-flex items-center gap-1.5">
                            <Download className="w-3 h-3 text-teal-600" />
                            <span className="tabular-nums">{(r.downloadCount ?? 0).toLocaleString()}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            )}

            {/* Public Form Preview & Auto-Save Fill Modal */}
            {detail && detailModalMode && (
              <div
                className="fixed inset-0 z-50 bg-slate-900/50 flex flex-col p-2 sm:p-5 overflow-y-auto"
                role="dialog"
                aria-modal="true"
                aria-label={detailModalMode === 'blank' ? `${ui('Preview Form')} ${translatedTitle}` : `${ui('Fill Form')} ${translatedTitle}`}
              >
                <div className="bg-white border border-slate-200 rounded-md w-full max-w-[1040px] mx-auto my-auto flex flex-col overflow-hidden max-h-[92vh]">
                  <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <DocumentTypeIcon
                        type={detail.documentType}
                        className={`w-5 h-5 shrink-0 ${getDocumentTypeIconColor(detail.documentType)}`}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-navy truncate">{translatedTitle}</p>
                        <p className="text-xs text-slate-500 flex items-center gap-2">
                          <span dir="ltr" className="font-mono">{detail.code}</span>
                          <span>·</span>
                          <span className="tabular-nums">{(detail.downloadCount ?? 0).toLocaleString()} {ui('Downloads').toLowerCase()}</span>
                          {detailModalMode === 'fill' && publicAutoSaveStatus === 'saving' && (
                            <>
                              <span>·</span>
                              <span className="text-slate-600">{ui('Auto-saving…')}</span>
                            </>
                          )}
                          {detailModalMode === 'fill' && publicAutoSaveStatus === 'saved' && publicAutoSaveTime && (
                            <>
                              <span>·</span>
                              <span className="text-emerald-700 font-medium">{ui('Auto-saved')} {publicAutoSaveTime}</span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="flex items-center border border-slate-200 rounded-md p-0.5 bg-white">
                        <button
                          type="button"
                          onClick={() => setDetailModalMode('blank')}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-sm cursor-pointer ${
                            detailModalMode === 'blank' ? 'bg-navy text-white' : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {ui('Preview')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailModalMode('fill')}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-sm cursor-pointer ${
                            detailModalMode === 'fill' ? 'bg-navy text-white' : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {ui('Fill Form')}
                        </button>
                      </div>
                      <LanguagePairPicker
                        compact
                        primaryLang={langPrefs.primaryLang}
                        secondaryLang={langPrefs.secondaryLang}
                        onChange={(primary: FormLanguageCode, secondary: FormLanguageCode | null) => {
                          setGlobalLanguages(primary, secondary);
                          setPublicFormData((prev) => ({
                            ...prev,
                            __lang: {primary, secondary},
                          }));
                        }}
                      />
                      {detailModalMode === 'fill' && Object.keys(publicFormData).length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearPublicDraft}
                          className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                          title={ui('Clear All')}
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                          <span className="hidden sm:inline">{ui('Clear All')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={detailDownloading}
                        onClick={() => void handlePublicDownloadPdf(detailModalMode)}
                        className="h-8 px-3 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {detailDownloading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{detailDownloading ? ui('Preparing PDF…') : ui('Download PDF')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailModalMode(null)}
                        aria-label={t('copy.closePreview')}
                        className="w-8 h-8 rounded-md border border-slate-200 bg-white inline-flex items-center justify-center text-slate-600 hover:text-navy hover:border-navy cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                </div>
                <div className="p-3 sm:p-6 overflow-y-auto bg-slate-50 flex-1">
                  <div ref={publicSheetRef} className="max-w-[820px] mx-auto bg-white border border-slate-200">
                    <ClinicalFormRenderer
                      template={buildPublicTemplate(detail)}
                      formData={detailModalMode === 'fill' ? publicFormData : {}}
                      mode={detailModalMode}
                      branding={branding}
                      paperSize={normalizePaperSize(detail.pageSize)}
                      primaryLang={langPrefs.primaryLang}
                      secondaryLang={langPrefs.secondaryLang}
                      onFieldChange={(key, value) => {
                        setPublicFormData((prev) => ({...prev, [key]: value}));
                      }}
                    />
                  </div>
                  <div className="max-w-[820px] mx-auto mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <span>
                      {detailModalMode === 'fill'
                        ? t('copy.draftLocalNote')
                        : t('copy.blankPreviewNote')}
                    </span>
                    <button
                      type="button"
                      onClick={onOpenLogin}
                      className="font-semibold text-navy hover:underline cursor-pointer"
                    >
                      {t('copy.signInRegistry')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
          </section>
        );
      })()}

      {/* ═══════════════ DEPARTMENTS DIRECTORY ═══════════════ */}
      {page === 'departments' && (
        <section dir={dir} className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-10 space-y-5">
          <div className="bg-white border border-slate-200 rounded-md p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  {t('site.deptTitle')}
                </h1>
                <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                  {t('copy.deptsPageSub')}
                </p>
              </div>
              {deptQuery && (
                <button
                  type="button"
                  onClick={() => setDeptQuery('')}
                  className="text-xs font-semibold text-teal-clinical hover:underline whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
                >
                  {t('copy.clearFilter')}
                </button>
              )}
            </div>

            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-teal-600 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={deptQuery}
                onChange={(e) => setDeptQuery(e.target.value)}
                placeholder={t('site.deptSearchPlaceholder')}
                className="w-full h-10 ps-9 pe-9 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
              />
              {deptQuery && (
                <button
                  type="button"
                  onClick={() => setDeptQuery('')}
                  aria-label={t('copy.clearFilter')}
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {filteredDepartments.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-md py-12 px-6 text-center space-y-2">
              <Building2 className="w-8 h-8 text-teal-600 mx-auto" />
              <p className="text-sm font-semibold text-navy">{t('copy.noDeptsMatch', {q: deptQuery})}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredDepartments.map((dept) => {
                const Icon = getDepartmentIcon(dept.code);
                return (
                  <button
                    key={dept.code}
                    type="button"
                    onClick={() => openDirectoryWith({dept: dept.code})}
                    className="bg-white border border-slate-200 rounded-md p-4 flex items-start gap-3 text-start hover:border-navy transition-colors cursor-pointer group"
                  >
                    <Icon className={`w-6 h-6 shrink-0 mt-0.5 ${getDepartmentIconColor(dept.code)}`} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-teal-clinical" dir="ltr">{dept.code}</span>
                        <ArrowRight className={`w-3.5 h-3.5 text-slate-400 group-hover:text-navy ${isRtl ? 'rotate-180' : ''}`} />
                      </div>
                      <h2 className="text-sm font-semibold text-navy group-hover:underline">
                        {translateDepartmentName(dept.name, langPrefs.primaryLang)}
                      </h2>
                      {dept.description && (
                        <p className="text-xs text-slate-500 line-clamp-2">
                          {translateClinicalText(dept.description, primaryLang)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ═══════════════ ABOUT PAGE ═══════════════ */}
      {page === 'about' && (
        <section dir={dir} className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 space-y-10">
          <div className="bg-white border border-slate-200 rounded-md p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-clinical">{t('copy.aboutEyebrow')}</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                {t('copy.aboutHeroTitle')}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {t('copy.aboutP1', {hospital: branding.hospitalName})}
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t('copy.aboutP2', {n: totalTemplates.toLocaleString(), d: totalDepartments})}
              </p>
            </div>
            <div className="lg:col-span-6">
              <div className="rounded-md overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]">
                <img
                  src={aboutDoctorsTeamImg}
                  alt={t('copy.aboutHeroTitle')}
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {icon: FileText, iconColor: 'text-blue-600', title: t('copy.ab1Title'), text: t('copy.ab1Body')},
              {icon: ShieldCheck, iconColor: 'text-emerald-600', title: t('copy.ab2Title'), text: t('copy.ab2Body')},
              {icon: Users, iconColor: 'text-indigo-600', title: t('copy.ab3Title'), text: t('copy.ab3Body')},
            ].map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div key={pillar.title} className="bg-white border border-slate-200 rounded-md p-5 space-y-2.5">
                  <Icon className={`w-6 h-6 ${pillar.iconColor}`} />
                  <h2 className="text-sm font-semibold text-navy">{pillar.title}</h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{pillar.text}</p>
                </div>
              );
            })}
          </div>

          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-navy">{t('copy.leadSectionTitle')}</h2>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-5 bg-white border border-slate-200 rounded-md overflow-hidden flex flex-col">
                <div className="aspect-[4/4] max-h-[340px] bg-slate-100 overflow-hidden">
                  <img
                    src={JUDE_PORTRAIT_URL}
                    alt="Jude Nshome"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="p-5 space-y-1">
                  <h3 className="text-base font-bold text-navy">Jude Nshome</h3>
                  <p className="text-xs font-semibold text-teal-clinical">{t('copy.founderRole')}</p>
                  <p className="pt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {t('copy.founderBio')}
                  </p>
                </div>
              </div>

              <div className="md:col-span-7 bg-white border border-slate-200 rounded-md overflow-hidden flex flex-col">
                <div className="aspect-[16/10] max-h-[340px] bg-slate-100 overflow-hidden">
                  <img
                    src={FIELD_TEAM_PHOTO_URL}
                    alt={t('copy.deployTitle')}
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <div className="p-5 space-y-1">
                  <h3 className="text-base font-bold text-navy">{t('copy.deployTitle')}</h3>
                  <p className="text-xs font-semibold text-teal-clinical">{t('copy.deployRole')}</p>
                  <p className="pt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {t('copy.deployBio')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ═══════════════ FAQ / AEO ANSWER HUB (48 Q&As) ═══════════════ */}
      {page === 'faq' && (
        <section dir={dir} className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6">
          <div className="bg-white border border-slate-200 rounded-md p-5 sm:p-8 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="text-xs font-mono uppercase tracking-wider font-semibold text-teal-800">
                  Clinical &amp; Technical Answer Hub · {allFaqs.length} Verified Q&amp;As across {FAQ_CATEGORY_META.length} Domains
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  {t('site.faqTitle')}
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  {t('site.faqSubtitle')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('/how-to')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  How-To Playbooks
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/docs')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy hover:text-navy whitespace-nowrap cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                  Documentation
                </button>
              </div>
            </div>

            {/* Search + Expand Controls */}
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={faqSearch}
                  onChange={(e) => setFaqSearch(e.target.value)}
                  placeholder="Search questions (e.g., QR code, hospital seals, offline, HL7, FHIR, clone, legal hold)..."
                  className="w-full pl-10 pr-9 py-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                />
                {faqSearch && (
                  <button
                    type="button"
                    onClick={() => setFaqSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !faqExpandAll;
                  setFaqExpandAll(next);
                  if (!next) {
                    setOpenFaqIds({f1: true, f2: true});
                  }
                }}
                className="px-4 py-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy hover:text-navy whitespace-nowrap cursor-pointer"
              >
                {faqExpandAll ? 'Collapse All Answers' : 'Expand All Answers'}
              </button>
            </div>

            {/* 8-Domain Category Tabs */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setFaqCategory('ALL')}
                className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                  faqCategory === 'ALL'
                    ? 'bg-navy border-navy text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-navy'
                }`}
              >
                {t('copy.faqAllTopics')} ({faqCategoryCounts.ALL ?? 0})
              </button>
              {FAQ_CATEGORY_META.map((cat) => {
                const active = faqCategory === cat.id;
                const count = faqCategoryCounts[cat.id] ?? 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFaqCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                      active
                        ? 'bg-navy border-navy text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-navy'
                    }`}
                  >
                    {cat.label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Results Summary Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
            <span className="tabular-nums font-medium">
              Showing <strong className="text-slate-900">{filteredFaqs.length}</strong> of {allFaqs.length} questions
              {faqSearch.trim() ? ` matching “${faqSearch.trim()}”` : ''}
            </span>
            {(faqCategory !== 'ALL' || faqSearch.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setFaqCategory('ALL');
                  setFaqSearch('');
                }}
                className="text-teal-800 font-semibold hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>

          {/* Interactive Q&A Accordion List */}
          {filteredFaqs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-md p-8 text-center space-y-3">
              <p className="text-base font-semibold text-navy">No FAQ entries matched “{faqSearch}”.</p>
              <p className="text-sm text-slate-600">
                Try a broader keyword or browse our 16 step-by-step How-To playbooks and 12-chapter Documentation portal.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFaqCategory('ALL');
                    setFaqSearch('');
                  }}
                  className="px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  Show All {allFaqs.length} Q&amp;As
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/how-to')}
                  className="px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy cursor-pointer"
                >
                  Open How-To Playbooks
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-200">
              {filteredFaqs.map((item, idx) => {
                const catMeta = FAQ_CATEGORY_META.find((c) => c.id === item.category);
                const isOpen =
                  faqExpandAll ||
                  Boolean(faqSearch.trim()) ||
                  faqCategory !== 'ALL' ||
                  Boolean(openFaqIds[item.id]);
                return (
                  <article key={item.id} className="transition-colors">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenFaqIds((prev) => ({
                          ...prev,
                          [item.id]: !isOpen,
                        }))
                      }
                      aria-expanded={isOpen}
                      className="w-full text-left p-5 sm:p-6 flex items-start justify-between gap-4 hover:bg-slate-50/70 cursor-pointer"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider text-teal-800 font-semibold">
                          <span className="tabular-nums text-slate-400">Q{String(idx + 1).padStart(2, '0')}</span>
                          <span>·</span>
                          <span>{catMeta?.label ?? item.category}</span>
                        </div>
                        <h2 className="text-base sm:text-lg font-semibold text-navy leading-snug">
                          {item.question}
                        </h2>
                      </div>
                      <ChevronDown
                        className={`w-5 h-5 text-slate-400 shrink-0 mt-1 transition-transform ${
                          isOpen ? 'rotate-180 text-navy' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 sm:px-6 pb-6 pt-0 space-y-3">
                        <p className="text-sm sm:text-base leading-relaxed text-slate-700 max-w-4xl">
                          {item.answer}
                        </p>
                        {item.relatedPath && item.relatedLabel && (
                          <div>
                            <button
                              type="button"
                              onClick={() => onNavigate(item.relatedPath!)}
                              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-teal-800 hover:text-navy hover:underline cursor-pointer"
                            >
                              <span>{item.relatedLabel}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* Cross-Links Footer Card */}
          <div className="bg-white border border-slate-200 rounded-md p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-base font-semibold text-navy">{t('copy.faqHelpLine')}</div>
              <p className="text-sm text-slate-600">
                Explore step-by-step SOP tutorials, deep technical specs, or speak with our hospital implementation engineers.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('/how-to')}
                className="px-4 py-2 rounded-md border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
              >
                How-To Guides (16)
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/blog')}
                className="px-4 py-2 rounded-md border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 hover:border-navy whitespace-nowrap cursor-pointer"
              >
                100+ Clinical Articles
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="px-4 py-2 rounded-md bg-navy text-xs sm:text-sm font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
              >
                {t('copy.contactTeam')}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ═══════════════ CONTACT PAGE ═══════════════ */}
      {page === 'contact' && (
        <section dir={dir} className="max-w-[1040px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white border border-slate-200 rounded-md p-5 sm:p-6 space-y-4">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                  {t('copy.contactHeading')}
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t('copy.contactLead')}
                </p>
                <div className="pt-3 border-t border-slate-100 space-y-3.5 text-sm">
                  <div className="flex items-start gap-3">
                    <Mail className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold text-navy">{t('copy.generalInquiries')}</div>
                      <div className="text-xs text-slate-600" dir="ltr">{branding.email || 'info@opescdms.org'}</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <QrCode className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold text-navy">{t('copy.verifyPrintedDoc')}</div>
                      <button
                        type="button"
                        onClick={onOpenVerify}
                        className="text-xs text-teal-clinical font-semibold hover:underline cursor-pointer"
                      >
                        {t('copy.openQrVerify')}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <ClipboardCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold text-navy">{t('copy.patientRecords')}</div>
                      <button
                        type="button"
                        onClick={onOpenRoiPortal}
                        className="text-xs text-teal-clinical font-semibold hover:underline cursor-pointer"
                      >
                        {t('copy.openRoiPortal')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-md overflow-hidden border border-slate-200 bg-white">
                <img
                  src={FIELD_TEAM_PHOTO_URL}
                  alt={t('copy.deployTitle')}
                  className="w-full h-44 object-cover object-center"
                />
              </div>
            </div>

            <div className="lg:col-span-7">
              {contactRef ? (
                <div className="bg-white border border-slate-200 rounded-md p-8 space-y-3">
                  <CheckCircle2 className="w-7 h-7 text-teal-clinical" />
                  <h2 className="font-display text-xl font-bold text-navy">{t('copy.msgReceived')}</h2>
                  <p className="text-sm text-slate-600">
                    {t('copy.msgReceivedBody', {hospital: branding.hospitalName})}{' '}
                    <span className="font-mono font-semibold text-navy" dir="ltr">{contactRef}</span>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setContactRef(null)}
                    className="mt-2 px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy cursor-pointer"
                  >
                    {t('copy.sendAnother')}
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleContactSubmit(e)}
                  className="bg-white border border-slate-200 rounded-md p-5 sm:p-7 space-y-4"
                >
                  {contactError && (
                    <div className="p-3 rounded-md border border-red-200 bg-red-50 text-xs text-red-800">
                      {contactError}
                    </div>
                  )}
                  <input
                    type="text"
                    name="website"
                    value={contactWebsite}
                    onChange={(e) => setContactWebsite(e.target.value)}
                    className="hidden"
                    tabIndex={-1}
                    autoComplete="off"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">{t('copy.fullName')}</label>
                      <input
                        type="text"
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        className="w-full h-10 px-3 rounded-md border border-slate-300 text-sm focus:border-navy focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">{t('copy.workEmail')}</label>
                      <input
                        type="email"
                        dir="ltr"
                        required
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        className="w-full h-10 px-3 rounded-md border border-slate-300 text-sm focus:border-navy focus:outline-none text-start"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">{t('copy.orgLabel')}</label>
                      <input
                        type="text"
                        value={contactOrg}
                        onChange={(e) => setContactOrg(e.target.value)}
                        className="w-full h-10 px-3 rounded-md border border-slate-300 text-sm focus:border-navy focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">{t('copy.topicLabel')}</label>
                      <select
                        value={contactTopic}
                        onChange={(e) => setContactTopic(e.target.value as typeof contactTopic)}
                        className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm focus:border-navy focus:outline-none"
                      >
                        <option value="GENERAL">{t('copy.topicGeneral')}</option>
                        <option value="DEMO">{t('copy.topicDemo')}</option>
                        <option value="FORMS_CATALOG">{t('copy.topicCatalog')}</option>
                        <option value="SECURITY_COMPLIANCE">{t('copy.topicSecurity')}</option>
                        <option value="SUPPORT">{t('copy.topicSupport')}</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">{t('copy.messageLabel')}</label>
                    <textarea
                      required
                      minLength={10}
                      rows={5}
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-md border border-slate-300 text-sm focus:border-navy focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={contactBusy}
                    className="px-5 py-2.5 rounded-md bg-navy text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-60 cursor-pointer"
                  >
                    {contactBusy ? t('copy.sending') : t('copy.sendMessage')}
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ═══════════════ SECURITY & COMPLIANCE ═══════════════ */}
      {page === 'security' && (
        <section dir={dir} className="max-w-[960px] mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
          <div className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-3">
            <ShieldCheck className="w-8 h-8 text-emerald-600" />
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
              {t('site.securityTitle')}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              {t('copy.secLead')}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {icon: Lock, iconColor: 'text-indigo-600', title: t('copy.sec1Title'), text: t('copy.sec1Body')},
              {icon: ShieldCheck, iconColor: 'text-emerald-600', title: t('copy.sec2Title'), text: t('copy.sec2Body')},
              {icon: QrCode, iconColor: 'text-teal-600', title: t('copy.sec3Title'), text: t('copy.sec3Body')},
              {icon: FileText, iconColor: 'text-blue-600', title: t('copy.sec4Title'), text: t('copy.sec4Body')},
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="bg-white border border-slate-200 rounded-md p-5 space-y-2">
                  <Icon className={`w-6 h-6 ${item.iconColor}`} />
                  <h2 className="text-sm font-semibold text-navy">{item.title}</h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.text}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ═══════════════ PRIVACY POLICY ═══════════════ */}
      {page === 'privacy' && (
        <section dir={dir} className="max-w-[860px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <article className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-6">
            <header className="pb-4 border-b border-slate-200 space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-navy">{t('site.privacyTitle')}</h1>
              <p className="text-xs text-slate-500">{t('copy.effectiveDate', {year: new Date().getFullYear(), hospital: branding.hospitalName})}</p>
            </header>
            <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
              <section className="space-y-1.5">
                <h2 className="text-base font-semibold text-navy">{t('copy.priv1T')}</h2>
                <p>{t('copy.priv1B')}</p>
              </section>
              <section className="space-y-1.5">
                <h2 className="text-base font-semibold text-navy">{t('copy.priv2T')}</h2>
                <p>{t('copy.priv2B')}</p>
              </section>
              <section className="space-y-1.5">
                <h2 className="text-base font-semibold text-navy">{t('copy.priv3T')}</h2>
                <p>{t('copy.priv3B')}</p>
              </section>
              <section className="space-y-1.5">
                <h2 className="text-base font-semibold text-navy">{t('copy.priv4T')}</h2>
                <p>{t('copy.priv4B')}</p>
              </section>
              <section className="space-y-1.5">
                <h2 className="text-base font-semibold text-navy">{t('copy.priv5T')}</h2>
                <p>{t('copy.priv5B', {email: branding.email || 'info@opescdms.org'})}</p>
              </section>
            </div>
          </article>
        </section>
      )}

      {/* ═══════════════ TERMS OF SERVICE ═══════════════ */}
      {page === 'terms' && (
        <section dir={dir} className="max-w-[860px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <article className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-6">
            <header className="pb-4 border-b border-slate-200 space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-navy">{t('site.termsTitle')}</h1>
              <p className="text-xs text-slate-500">{t('copy.effectiveDate', {year: new Date().getFullYear(), hospital: branding.hospitalName})}</p>
            </header>
            <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
              <section className="space-y-1.5">
                <h2 className="text-base font-semibold text-navy">{t('copy.term1T')}</h2>
                <p>{t('copy.term1B')}</p>
              </section>
              <section className="space-y-1.5">
                <h2 className="text-base font-semibold text-navy">{t('copy.term2T')}</h2>
                <p>{t('copy.term2B')}</p>
              </section>
              <section className="space-y-1.5">
                <h2 className="text-base font-semibold text-navy">{t('copy.term3T')}</h2>
                <p>{t('copy.term3B')}</p>
              </section>
              <section className="space-y-1.5">
                <h2 className="text-base font-semibold text-navy">{t('copy.term4T')}</h2>
                <p>{t('copy.term4B')}</p>
              </section>
            </div>
          </article>
        </section>
      )}
    </PublicChrome>
  );
}
