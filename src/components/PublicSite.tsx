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
  Clock,
  Code2,
  Compass,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FilePenLine,
  FileText,
  FlaskConical,
  Globe,
  Info,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Network,
  Newspaper,
  Palette,
  Phone,
  Printer,
  QrCode,
  RotateCcw,
  Scale,
  Search,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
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
import {DocumentQrVerifyModal} from './DocumentQrVerifyModal.tsx';
import {AllTypesIcon, DocumentTypeIcon, getDocumentTypeIconColor} from './DocumentTypeIcon.tsx';
import {LanguagePairPicker} from './LanguagePairPicker.tsx';
import {PublicCategoriesView} from './PublicCategoriesView.tsx';
import {PublicChrome, type PublicShellActiveKey} from './PublicChrome.tsx';

export type PublicPageId =
  | 'home'
  | 'directory'
  | 'form-detail'
  | 'departments'
  | 'categories'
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
  floorWing?: string;
  templateCount?: number;
}

const ADMIN_DEPT_CODES = new Set(['ADMIN', 'HR', 'INV', 'FIN', 'FAC', 'IT']);
const RESEARCH_DEPT_CODES = new Set(['EDC', 'ETMF']);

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
  totalTemplates = 1560,
  totalDepartments = 31,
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
  const [dirCategory, setDirCategory] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('category') ?? 'ALL';
    } catch {
      return 'ALL';
    }
  });
  const [dirPage, setDirPage] = useState(1);
  const [dirLoading, setDirLoading] = useState(false);
  const [dirError, setDirError] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [deptQuery, setDeptQuery] = useState('');
  const [deptGroup, setDeptGroup] = useState<'ALL' | 'CLINICAL' | 'ADMIN_OPS' | 'RESEARCH'>('ALL');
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
  const [detailQrModalOpen, setDetailQrModalOpen] = useState(false);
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
  const [contactPhone, setContactPhone] = useState('');
  const [contactFacilityType, setContactFacilityType] = useState('General Hospital / Clinic');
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
        ...(dirCategory !== 'ALL' ? {category: dirCategory} : {}),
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
  }, [page, dirQuery, dirDept, dirType, dirCategory, dirPage]);

  // Load full department metadata (including templateCount & floorWing) on Home and Departments pages
  useEffect(() => {
    const hasRichDepts = departments.some((d) => typeof d.templateCount === 'number');
    if ((page !== 'home' && page !== 'departments') || hasRichDepts) return;
    void fetch('/api/v1/departments')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {departments?: PublicDepartment[]} | null) => {
        if (data?.departments) setDepartments(data.departments);
      })
      .catch(() => {
        // non-fatal
      });
  }, [page, departments]);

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
    pageSize: (['A4', 'A5', 'A6', 'Letter', 'THERMAL_80', 'THERMAL_58', 'LONG_3X', 'LONG_4X'].includes(f.pageSize) ? f.pageSize : 'A4') as DocumentTemplate['pageSize'],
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
        title: `Hospital & Research Departments Directory (${totalDepartments}) | ${branding.hospitalName}`,
        description: `Explore clinical forms, consents, operational SOPs, EDC eCRFs, and eTMF templates across all ${totalDepartments} hospital, administrative, and clinical research departments.`,
        canonicalPath: '/departments',
      });
    } else if (page === 'categories') {
      setHeadMeta({
        title: `Form Categories Directory (75 Categories & 11 Types) | ${branding.hospitalName}`,
        description: `Browse all 75 clinical, administrative, Clinical Trial EDC (eCRF), and DIA eTMF (Zones 01–11) form categories plus 11 document types across ${totalTemplates.toLocaleString()} active templates.`,
        canonicalPath: '/categories',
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

  const activeFilterCount =
    (dirDept !== 'ALL' ? 1 : 0) +
    (dirType !== 'ALL' ? 1 : 0) +
    (dirCategory !== 'ALL' ? 1 : 0);

  const deptGroupCounts = useMemo(() => {
    let clinical = 0;
    let adminOps = 0;
    let research = 0;
    for (const d of departments) {
      if (RESEARCH_DEPT_CODES.has(d.code)) research += 1;
      else if (ADMIN_DEPT_CODES.has(d.code)) adminOps += 1;
      else clinical += 1;
    }
    return {clinical, adminOps, research};
  }, [departments]);

  const filteredDepartments = useMemo(() => {
    const q = deptQuery.trim().toLowerCase();
    return departments.filter((d) => {
      if (deptGroup === 'RESEARCH' && !RESEARCH_DEPT_CODES.has(d.code)) return false;
      if (deptGroup === 'ADMIN_OPS' && !ADMIN_DEPT_CODES.has(d.code)) return false;
      if (deptGroup === 'CLINICAL' && (ADMIN_DEPT_CODES.has(d.code) || RESEARCH_DEPT_CODES.has(d.code))) {
        return false;
      }
      if (!q) return true;
      const translatedName = translateDepartmentName(d.name, langPrefs.primaryLang).toLowerCase();
      return (
        d.name.toLowerCase().includes(q) ||
        translatedName.includes(q) ||
        d.code.toLowerCase().includes(q) ||
        (d.description ?? '').toLowerCase().includes(q) ||
        (d.floorWing ?? '').toLowerCase().includes(q)
      );
    });
  }, [departments, deptQuery, deptGroup, langPrefs.primaryLang]);

  const openDirectoryWith = (opts: {q?: string; dept?: string; type?: string; category?: string}) => {
    const q = opts.q ?? '';
    const dept = opts.dept ?? 'ALL';
    const type = opts.type ?? 'ALL';
    const category = opts.category ?? 'ALL';
    setDirQuery(q);
    setDirDept(dept);
    setDirType(type);
    setDirCategory(category);
    setDirPage(1);
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (dept !== 'ALL') params.set('dept', dept);
    if (type !== 'ALL') params.set('type', type);
    if (category !== 'ALL') params.set('category', category);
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
    const metaLines: string[] = [];
    if (contactFacilityType.trim()) metaLines.push(`Facility Type: ${contactFacilityType.trim()}`);
    if (contactPhone.trim()) metaLines.push(`Phone/WhatsApp: ${contactPhone.trim()}`);
    const composedMessage = metaLines.length > 0
      ? `[${metaLines.join(' | ')}]\n${contactMessage.trim()}`
      : contactMessage.trim();
    try {
      const res = await fetch('/api/v1/public/contact', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          organization: contactOrg,
          topic: contactTopic,
          message: composedMessage.slice(0, 2000),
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
      setContactPhone('');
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
            className="glass-chrome border-b overflow-x-clip"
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
                        referrerPolicy="no-referrer"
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
                    <Search className="w-4 h-4 text-slate-700 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                          <Download className="w-3 h-3 text-slate-700" />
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
                    referrerPolicy="no-referrer"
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
                  referrerPolicy="no-referrer"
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
        const hasActiveFilter = Boolean(dirQuery || dirDept !== 'ALL' || dirType !== 'ALL' || dirCategory !== 'ALL');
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
                      <button
                        type="button"
                        onClick={() => onNavigate('/categories')}
                        className="text-xs font-semibold text-navy hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Browse all 75 categories
                      </button>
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
                  {dirCategory !== 'ALL' && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-500">Category:</span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-indigo-200 bg-indigo-50 text-indigo-900 font-semibold">
                        <span>{translateCategory(dirCategory, lang)}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setDirCategory('ALL');
                            setDirPage(1);
                          }}
                          aria-label="Clear category filter"
                          className="hover:text-indigo-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-4 h-4 text-slate-700 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                                  <Download className="w-3 h-3 text-slate-700" />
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
                      <Eye className="w-4 h-4 text-slate-700" />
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
                        <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
                      ) : (
                        <Download className="w-4 h-4 text-slate-700" />
                      )}
                      {detailDownloading ? ui('Preparing PDF…') : ui('Download PDF')}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenVerify}
                      className="px-4 py-2.5 rounded-md border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-navy hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <QrCode className="w-4 h-4 text-slate-700" />
                      {ui('Verify Copy')}
                    </button>
                  </div>

                  {detailNotice && (
                    <p className="text-xs font-medium text-teal-clinical">{detailNotice}</p>
                  )}

                  {publicAutoSaveStatus === 'saved' && publicAutoSaveTime && detailModalMode !== 'fill' && (
                    <p className="text-xs text-slate-600 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-slate-700 shrink-0" />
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
                        <Download className="w-3.5 h-3.5 text-slate-700" />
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
                            <Download className="w-3 h-3 text-slate-700" />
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
                        onClick={() => setDetailQrModalOpen(true)}
                        className="h-8 px-2.5 rounded-md border border-teal-600/40 bg-white text-xs font-semibold text-teal-800 hover:bg-teal-50 inline-flex items-center gap-1.5 cursor-pointer"
                        title="Generate instant QR badge & verification link"
                      >
                        <QrCode className="w-3.5 h-3.5 text-slate-700" />
                        <span>{ui('Instant QR')}</span>
                      </button>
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
                        onClick={() => {
                          setDetailQrModalOpen(false);
                          setDetailModalMode(null);
                        }}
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
                      onOpenQrModal={() => setDetailQrModalOpen(true)}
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

          {detail && detailQrModalOpen && (
            <DocumentQrVerifyModal
              template={buildPublicTemplate(detail)}
              document={null}
              branding={branding}
              onOpenFullVerifier={() => {
                setDetailQrModalOpen(false);
                setDetailModalMode(null);
                onOpenVerify();
              }}
              onClose={() => setDetailQrModalOpen(false)}
            />
          )}
          </section>
        );
      })()}

      {/* ═══════════════ FORM CATEGORIES DIRECTORY (ALL 75) ═══════════════ */}
      {page === 'categories' && (
        <PublicCategoriesView
          totalTemplates={totalTemplates}
          totalDepartments={totalDepartments}
          onOpenDirectory={openDirectoryWith}
          onOpenDepartments={() => onNavigate('/departments')}
        />
      )}

      {/* ═══════════════ DEPARTMENTS DIRECTORY ═══════════════ */}
      {page === 'departments' && (() => {
        const groupedSections = [
          {
            key: 'CLINICAL' as const,
            title: 'Hospital Clinical Departments',
            subtitle: 'Emergency, inpatient, surgical, maternal, pediatric, diagnostic, and specialty care wards.',
            icon: Stethoscope,
            iconColor: 'text-teal-700',
            items: filteredDepartments.filter(
              (d) => !ADMIN_DEPT_CODES.has(d.code) && !RESEARCH_DEPT_CODES.has(d.code),
            ),
          },
          {
            key: 'ADMIN_OPS' as const,
            title: 'Administration & Operations',
            subtitle: 'Executive governance, HR & staffing, inventory & stocks, finance, facilities & biomed, and IT.',
            icon: Building2,
            iconColor: 'text-amber-700',
            items: filteredDepartments.filter((d) => ADMIN_DEPT_CODES.has(d.code)),
          },
          {
            key: 'RESEARCH' as const,
            title: 'Clinical Research & Trials (EDC & eTMF)',
            subtitle: 'Electronic Data Capture (eCRF) casebooks and DIA Trial Master File Zones 01–11 templates.',
            icon: FlaskConical,
            iconColor: 'text-indigo-700',
            items: filteredDepartments.filter((d) => RESEARCH_DEPT_CODES.has(d.code)),
          },
        ].filter((sec) => sec.items.length > 0);

        return (
          <section dir={dir} className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-10 space-y-6">
            <div className="bg-white border border-slate-200 rounded-md p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
                    {t('site.deptTitle')}
                  </h1>
                  <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                    {t('copy.deptsPageSub')} Includes hospital clinical wards, administrative operations, and Clinical Research (EDC &amp; DIA eTMF).
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigate('/categories')}
                    className="text-xs font-semibold text-navy hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Browse 75 categories
                  </button>
                  {(deptQuery || deptGroup !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeptQuery('');
                        setDeptGroup('ALL');
                      }}
                      className="text-xs font-semibold text-teal-clinical hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {t('copy.clearFilter')}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-700 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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

                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Department groups">
                  {(
                    [
                      {id: 'ALL' as const, label: `All (${departments.length})`},
                      {id: 'CLINICAL' as const, label: `Clinical (${deptGroupCounts.clinical})`},
                      {id: 'ADMIN_OPS' as const, label: `Admin & Ops (${deptGroupCounts.adminOps})`},
                      {id: 'RESEARCH' as const, label: `Research & Trials (${deptGroupCounts.research})`},
                    ]
                  ).map((tab) => {
                    const active = deptGroup === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setDeptGroup(tab.id)}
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

            {filteredDepartments.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-md py-12 px-6 text-center space-y-2">
                <Building2 className="w-8 h-8 text-slate-700 mx-auto" />
                <p className="text-sm font-semibold text-navy">{t('copy.noDeptsMatch', {q: deptQuery})}</p>
              </div>
            ) : (
              <div className="space-y-8">
                {groupedSections.map((section) => {
                  const SectionIcon = section.icon;
                  const sectionTemplateTotal = section.items.reduce(
                    (sum, d) => sum + (d.templateCount ?? 0),
                    0,
                  );
                  return (
                    <div key={section.key} className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 border-b border-slate-200 pb-2">
                        <div className="flex items-start gap-2">
                          <SectionIcon className={`w-4 h-4 shrink-0 mt-0.5 ${section.iconColor}`} />
                          <div>
                            <h2 className="text-base font-bold text-navy">{section.title}</h2>
                            <p className="text-xs text-slate-500">{section.subtitle}</p>
                          </div>
                        </div>
                        <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                          {section.items.length} departments
                          {sectionTemplateTotal > 0 ? ` · ${sectionTemplateTotal.toLocaleString()} templates` : ''}
                        </span>
                      </div>

                      <div className={`grid grid-cols-1 ${section.key === 'RESEARCH' ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-3.5`}>
                        {section.items.map((dept) => {
                          const Icon = getDepartmentIcon(dept.code);
                          const isResearch = RESEARCH_DEPT_CODES.has(dept.code);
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
                                  <span
                                    className={`font-mono text-xs font-semibold ${isResearch ? 'text-indigo-700' : 'text-teal-clinical'}`}
                                    dir="ltr"
                                  >
                                    {dept.code}
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {typeof dept.templateCount === 'number' && (
                                      <span
                                        dir="ltr"
                                        className={`font-mono text-xs font-bold tabular-nums ${isResearch ? 'text-indigo-700' : 'text-teal-clinical'}`}
                                      >
                                        {dept.templateCount}
                                      </span>
                                    )}
                                    <ArrowRight className={`w-3.5 h-3.5 text-slate-400 group-hover:text-navy ${isRtl ? 'rotate-180' : ''}`} />
                                  </div>
                                </div>
                                <h3 className="text-sm font-semibold text-navy group-hover:underline">
                                  {translateDepartmentName(dept.name, langPrefs.primaryLang)}
                                </h3>
                                {dept.description && (
                                  <p className="text-xs text-slate-500 line-clamp-2">
                                    {translateClinicalText(dept.description, primaryLang)}
                                  </p>
                                )}
                                {dept.floorWing && (
                                  <div dir="ltr" className="text-xs font-mono text-slate-400 pt-1 truncate">
                                    {dept.floorWing}
                                  </div>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })()}

      {/* ═══════════════ ABOUT PAGE ═══════════════ */}
      {page === 'about' && (
        <section dir={dir} className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 space-y-10">
          {/* Hero Split Card */}
          <div className="bg-white border border-slate-200 rounded-md p-6 sm:p-9 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <p className="text-xs font-semibold text-teal-clinical">{t('copy.aboutEyebrow')}</p>
                <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-navy leading-tight">
                  {t('copy.aboutHeroTitle')}
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  {t('copy.aboutP1', {hospital: branding.hospitalName})}
                </p>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t('copy.aboutP2', {n: totalTemplates.toLocaleString(), d: totalDepartments})} Built for frontline physicians, ward nurses, laboratories, imaging centers, pharmacies, and health information officers—combining paper-grade print precision with cryptographic digital verification.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/get-started')}
                  className="px-4 py-2.5 rounded-md bg-navy text-xs sm:text-sm font-semibold text-white hover:bg-navy-hover inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <span>Launch Free Hospital Workspace</span>
                  <ArrowRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/directory')}
                  className="px-4 py-2.5 rounded-md border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-navy hover:border-navy whitespace-nowrap cursor-pointer"
                >
                  Browse {totalTemplates.toLocaleString()}+ Clinical Forms
                </button>
              </div>
            </div>
            <div className="lg:col-span-6">
              <div className="rounded-md overflow-hidden border border-slate-200 bg-slate-100 h-full min-h-[260px] lg:min-h-[340px]">
                <img
                  src={aboutDoctorsTeamImg}
                  alt={t('copy.aboutHeroTitle')}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>
          </div>

          {/* 4-Column Quantified Scale Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {value: `${totalTemplates.toLocaleString()}+`, label: 'Standardized Templates', detail: 'Pre-designed A4, A5, and Letter layouts'},
              {value: `${totalDepartments}`, label: 'Hospital Departments', detail: 'ER, ICU, OBGYN, Lab, Imaging, Pharmacy & Admin'},
              {value: '20', label: 'Clinical Languages', detail: 'Dual-language print & RTL clinical support'},
              {value: 'SHA-256', label: 'Cryptographic Custody', detail: 'Immutable hash-chained records & QR verify'},
            ].map((stat) => (
              <div key={stat.label} className="bg-white border border-slate-200 rounded-md p-5 space-y-1.5">
                <div className="font-display text-2xl sm:text-3xl font-bold text-navy tabular-nums">{stat.value}</div>
                <div className="text-sm font-semibold text-slate-900">{stat.label}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{stat.detail}</p>
              </div>
            ))}
          </div>

          {/* Architectural Pillars & OPES Health Network + Medicuria Synergy */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-navy">Architecture Built for Real Clinical Workflows</h2>
                <p className="text-sm text-slate-600 mt-1">
                  Zero manual template engineering—designed for standalone clinics, diagnostic laboratories, and multi-campus hospital networks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/docs')}
                className="text-xs font-semibold text-teal-clinical hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Read 13-Chapter Documentation</span>
                <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-md p-6 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <FileText className="w-6 h-6 text-slate-700" />
                  <span className="font-mono text-xs text-slate-500 tabular-nums">01</span>
                </div>
                <h3 className="text-base font-bold text-navy">{t('copy.ab1Title')}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t('copy.ab1Body')} Critical allergy warnings, abnormal laboratory alerts, drug interactions, and signed consent blocks carry semantic color-coded clinical highlights.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-md p-6 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Network className="w-6 h-6 text-slate-700" />
                  <span className="font-mono text-xs text-slate-500 tabular-nums">02</span>
                </div>
                <h3 className="text-base font-bold text-navy">OPES Health Network, EMR Forms API &amp; Medicuria Interoperability</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Member facilities connect natively into the <strong>OPES Health Network</strong> using HL7 FHIR R4 patient transfers, QR referral packets, and our embeddable Clinical Forms API for external EMR/IHIS teams. For full inpatient, laboratory, billing, and ward order management, deploy{' '}
                  <a href="https://medicuria.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-clinical hover:underline inline-flex items-center gap-0.5">
                    Medicuria EMR <ExternalLink className="w-3 h-3" />
                  </a>{' '}
                  (live sandbox at{' '}
                  <a href="https://demo.medicuria.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-navy hover:underline">
                    demo.medicuria.com
                  </a>
                  ).
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-md p-6 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <ShieldCheck className="w-6 h-6 text-slate-700" />
                  <span className="font-mono text-xs text-slate-500 tabular-nums">03</span>
                </div>
                <h3 className="text-base font-bold text-navy">{t('copy.ab2Title')}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t('copy.ab2Body')} Every finalized form, lab report, and medical certificate embeds a tamper-evident QR verification ledger compliant with ISO 15489, HIPAA, 21 CFR Part 11, and national health ministry audits.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-md p-6 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Globe className="w-6 h-6 text-slate-700" />
                  <span className="font-mono text-xs text-slate-500 tabular-nums">04</span>
                </div>
                <h3 className="text-base font-bold text-navy">{t('copy.ab3Title')}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t('copy.ab3Body')} Supporting hospitals across Africa (including Cameroon MINSANTE/DGS compliance packs and 54-country launch kits) and worldwide with offline-resilient draft saving and bilingual printing.
                </p>
              </div>
            </div>
          </div>

          {/* 3-Pillar Platform Ecosystem: Hospital CDMS + EMR Forms API + Optional Research & Trials Suite */}
          <div className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-teal-800">Unified Clinical Infrastructure</div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-navy">
                  One Platform Across Hospital Care, EMR Integration &amp; Clinical Trials
                </h2>
                <p className="text-sm text-slate-600 max-w-3xl">
                  Everyday clinics stay clean and simple on Hospital CDMS. Software teams embed our forms via API. Teaching hospitals, NGOs, and CROs activate the optional Research &amp; Trials Suite whenever they launch a study.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('/what-is-opes-cdms')}
                  className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy whitespace-nowrap cursor-pointer"
                >
                  What Is OPES CDMS?
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/research-suite')}
                  className="px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
                >
                  Explore Research Suite
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
              <div className="border border-slate-200 rounded-md p-5 space-y-2">
                <div className="font-mono text-xs font-semibold text-teal-800">PILLAR 01 · CORE DEFAULT</div>
                <h3 className="text-sm font-bold text-navy">Hospital CDMS</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  1,560 governed templates (1,472 Hospital CDMS + 88 Research EDC &amp; eTMF) across 31 departments, ISO A4/A5 printing, 10-preset Hospital Seal Studio, SHA-256 QR verification, clinical color coding, and proposed SI/Conventional lab panic ranges.
                </p>
              </div>
              <div className="border border-slate-200 rounded-md p-5 space-y-2">
                <div className="font-mono text-xs font-semibold text-teal-800">PILLAR 02 · SOFTWARE OEM</div>
                <h3 className="text-sm font-bold text-navy">EMR / IHIS Clinical Forms API</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Import styled Blueprint JSON, CSS stylesheets, JSON Schema 2020-12, HL7 FHIR R4 payloads, or our zero-dependency Embed SDK directly into any EMR, IHIS, or telehealth platform at 2× lower cost.
                </p>
              </div>
              <div className="border border-slate-200 rounded-md p-5 space-y-2">
                <div className="font-mono text-xs font-semibold text-teal-800">PILLAR 03 · OPTIONAL EXTENSION</div>
                <h3 className="text-sm font-bold text-navy">Research &amp; Trials Suite (EDC + eTMF + Gap Scanner)</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  88 pre-built EDC eCRFs &amp; DIA TMF v3.3.1 (Zones 01–11) templates, dedicated PI/CRA/DM/Inspector dashboards, MRN eSource pre-fill, 21 CFR Part 11 signatures, CDISC ODM/SDTM export, and a live Automated Gap Scanner detecting missing forms, documents, required fields, and expiring certificates.
                </p>
              </div>
            </div>
          </div>

          {/* 4-Step Hospital Lifecycle */}
          <div className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-navy">From Registration to Accredited Operations in Four Steps</h2>
              <p className="text-sm text-slate-600">Standard rollout sequence used by hospitals, clinics, laboratories, and imaging centers.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-2 border-t border-slate-100">
              {[
                {step: '01. Provision & Brand', desc: 'Create your tenant workspace, select your facility type, and apply hospital logo, ink seal, and A4/A5 paper profile.'},
                {step: '02. Assign Staff & PINs', desc: 'Configure least-privilege roles and 4-digit Ward PINs so clinicians switch shifts safely on shared terminals.'},
                {step: '03. Document & Co-Sign', desc: 'Complete color-coded forms, collect dual electronic signatures, print engraved certificates, or deliver digitally.'},
                {step: '04. Verify & Archive', desc: 'Allow employers, embassies, and insurers to verify documents via QR while locking records under retention & legal hold rules.'},
              ].map((item) => (
                <div key={item.step} className="space-y-1.5">
                  <h3 className="text-sm font-bold text-navy">{item.step}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Leadership & Field Deployment */}
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-navy">{t('copy.leadSectionTitle')}</h2>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
              <div className="md:col-span-5 bg-white border border-slate-200 rounded-md overflow-hidden flex flex-col">
                <div className="aspect-[4/3] max-h-[300px] bg-slate-100 overflow-hidden">
                  <img
                    src={JUDE_PORTRAIT_URL}
                    alt="Jude Nshome"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="p-6 space-y-2 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <h3 className="text-base font-bold text-navy">Jude Nshome</h3>
                    <p className="text-xs font-semibold text-teal-clinical">
                      Lead Developer &amp; Founder · Opes Health Systems
                    </p>
                    <p className="pt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t('copy.founderBio')}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
                    Focus: Clinical Standardization · Pan-African Digital Health · Forensic Record Integrity
                  </div>
                </div>
              </div>

              <div className="md:col-span-7 bg-white border border-slate-200 rounded-md overflow-hidden flex flex-col">
                <div className="aspect-[16/10] max-h-[300px] bg-slate-100 overflow-hidden">
                  <img
                    src={FIELD_TEAM_PHOTO_URL}
                    alt={t('copy.deployTitle')}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <div className="p-6 space-y-2 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <h3 className="text-base font-bold text-navy">{t('copy.deployTitle')}</h3>
                    <p className="text-xs font-semibold text-teal-clinical">{t('copy.deployRole')}</p>
                    <p className="pt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t('copy.deployBio')} Our regional implementation specialists assist medical directors, laboratory heads, and health information officers with custom Ministry of Health form mapping and Medicuria EMR bridging.
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">Coverage: Central, West, East, North &amp; Southern Africa + Global Telehealth</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/contact')}
                      className="font-semibold text-navy hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Schedule an Implementation Call</span>
                      <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Direct Contact — Opes Health Systems */}
          <div className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-teal-clinical">Opes Health Systems</div>
              <h2 className="font-display text-xl font-bold text-navy">Direct Contact &amp; Hospital Support</h2>
              <p className="text-sm text-slate-600 max-w-2xl">
                Connect directly with Opes Health Systems for hospital onboarding, offline Desktop Edition licensing,
                custom clinical form engineering, or technical assistance.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
              <a
                href="mailto:contact@opeshealthsystems.com"
                className="group border border-slate-200 rounded-md p-4 hover:border-navy transition-colors flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Email</span>
                  <Mail className="w-4 h-4 text-navy" />
                </div>
                <div className="font-mono text-sm font-semibold text-navy group-hover:underline break-all">
                  contact@opeshealthsystems.com
                </div>
                <span className="text-xs text-slate-500">Onboarding, licensing &amp; clinical inquiries</span>
              </a>

              <a
                href="https://www.opeshealthsystems.com"
                target="_blank"
                rel="noopener noreferrer"
                className="group border border-slate-200 rounded-md p-4 hover:border-navy transition-colors flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Website</span>
                  <Globe className="w-4 h-4 text-navy" />
                </div>
                <div className="font-mono text-sm font-semibold text-navy group-hover:underline inline-flex items-center gap-1">
                  <span>www.opeshealthsystems.com</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </div>
                <span className="text-xs text-slate-500">Official Opes Health Systems portal</span>
              </a>

              <a
                href="https://wa.me/237670416238"
                target="_blank"
                rel="noopener noreferrer"
                className="group border border-slate-200 rounded-md p-4 hover:border-navy transition-colors flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>WhatsApp</span>
                  <Phone className="w-4 h-4 text-slate-700" />
                </div>
                <div className="font-mono text-sm font-semibold text-navy group-hover:underline inline-flex items-center gap-1 tabular-nums">
                  <span>+237 670 41 62 38</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </div>
                <span className="text-xs text-slate-500">Direct WhatsApp support (+237670416238)</span>
              </a>
            </div>
          </div>

          {/* Institutional CTA Footer Band */}
          <div className="bg-slate-50 border border-slate-200 rounded-md p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <h2 className="font-display text-lg sm:text-xl font-bold text-navy">Ready to standardize clinical records across your facility?</h2>
              <p className="text-sm text-slate-600">
                Inspect our full security governance posture, browse 56 African country hospital launch guides, or contact our team directly.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('/security')}
                className="px-4 py-2.5 rounded-md border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-navy hover:border-navy whitespace-nowrap cursor-pointer"
              >
                Security &amp; Compliance
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="px-4 py-2.5 rounded-md bg-navy text-xs sm:text-sm font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
              >
                Contact Implementation Team
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ═══════════════ FAQ / AEO ANSWER HUB (48 Q&As WITH LEFT SIDEBAR) ═══════════════ */}
      {page === 'faq' && (
        <section dir={dir} className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10">
          <div className="grid grid-cols-1 lg:grid-cols-[276px_minmax(0,1fr)] gap-8 items-start">
            {/* Sticky Left Sidebar */}
            <aside className="no-print lg:sticky lg:top-20 space-y-5">
              <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
                <div className="text-xs font-semibold text-slate-500">
                  Search {allFaqs.length} Answers
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={faqSearch}
                    onChange={(e) => setFaqSearch(e.target.value)}
                    placeholder="QR code, API, offline, FHIR..."
                    className="w-full pl-9 pr-8 py-2 rounded-md border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                  />
                  {faqSearch && (
                    <button
                      type="button"
                      onClick={() => setFaqSearch('')}
                      aria-label="Clear FAQ search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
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
                  className="w-full px-3 py-2 rounded-md border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 hover:border-navy hover:text-navy cursor-pointer"
                >
                  {faqExpandAll ? 'Collapse All Answers' : 'Expand All Answers'}
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-500 px-1">
                  FAQ Domains
                </div>
                <nav aria-label="FAQ categories" className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setFaqCategory('ALL')}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-start text-xs transition-colors cursor-pointer ${
                      faqCategory === 'ALL'
                        ? 'bg-navy text-white font-semibold'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-navy font-medium'
                    }`}
                  >
                    <span className="truncate">{t('copy.faqAllTopics')}</span>
                    <span className={`font-mono tabular-nums text-[11px] ${faqCategory === 'ALL' ? 'text-teal-200' : 'text-slate-400'}`}>
                      {faqCategoryCounts.ALL ?? 0}
                    </span>
                  </button>
                  {FAQ_CATEGORY_META.map((cat) => {
                    const active = faqCategory === cat.id;
                    const count = faqCategoryCounts[cat.id] ?? 0;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setFaqCategory(cat.id)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-start text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-navy text-white font-semibold'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-navy font-medium'
                        }`}
                      >
                        <span className="truncate">{cat.label}</span>
                        <span className={`font-mono tabular-nums text-[11px] ${active ? 'text-teal-200' : 'text-slate-400'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div className="bg-white border border-slate-200 rounded-md p-4 space-y-2">
                <div className="text-xs font-semibold text-slate-500 px-1">
                  Related Guides &amp; Tools
                </div>
                <div className="space-y-1 text-xs">
                  {[
                    {label: 'What Is OPES CDMS?', path: '/what-is-opes-cdms', icon: Info, color: 'text-sky-700'},
                    {label: 'EMR / IHIS Forms API', path: '/developers', icon: Code2, color: 'text-cyan-700'},
                    {label: 'Clinical Color Coding', path: '/color-coding', icon: Palette, color: 'text-red-600'},
                    {label: 'Proposed Lab Ranges', path: '/lab-ranges', icon: FlaskConical, color: 'text-cyan-700'},
                    {label: 'Knowledge Library (Blog)', path: '/blog', icon: Newspaper, color: 'text-amber-600'},
                    {label: 'Documentation (12 Ch.)', path: '/docs', icon: BookOpen, color: 'text-teal-700'},
                  ].map((link) => {
                    const Icon = link.icon;
                    return (
                      <button
                        key={link.path}
                        type="button"
                        onClick={() => onNavigate(link.path)}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-start font-medium text-slate-700 hover:bg-slate-50 hover:text-navy cursor-pointer"
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${link.color}`} />
                        <span className="truncate">{link.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* Main FAQ Column */}
            <div className="min-w-0 space-y-6">
              <div className="bg-white border border-slate-200 rounded-md p-5 sm:p-8 space-y-4">
                <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
                  <div className="space-y-2 max-w-2xl">
                    <div className="text-xs font-mono tabular-nums font-semibold text-teal-800">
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
                      onClick={() => onNavigate('/what-is-opes-cdms')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                      What Is OPES CDMS?
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/docs')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-navy hover:text-navy whitespace-nowrap cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-slate-700" />
                      Documentation
                    </button>
                  </div>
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
                Try a broader keyword or browse our 16 step-by-step How-To playbooks and 13-chapter Documentation portal.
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
            </div>
          </div>
        </section>
      )}

      {/* ═══════════════ CONTACT PAGE ═══════════════ */}
      {page === 'contact' && (
        <section dir={dir} className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 space-y-7">
          {/* Header Banner */}
          <div className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold text-teal-clinical">Hospital Partnerships, Clinical Catalog &amp; Support</p>
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-navy">
                {t('copy.contactHeading')}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {t('copy.contactLead')} Never send identifiable patient health records through public web contact forms—use our encrypted Staff Workspace or the Patient Records ROI Portal instead.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3 shrink-0 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-3 flex items-center gap-3">
                <Clock className="w-4 h-4 text-slate-700 shrink-0" />
                <div>
                  <div className="font-semibold text-navy">Onboarding &amp; Demos</div>
                  <div className="text-slate-600 tabular-nums">Response within 24 business hours</div>
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-3 flex items-center gap-3">
                <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0" />
                <div>
                  <div className="font-semibold text-navy">Compliance &amp; Privacy</div>
                  <div className="text-slate-600">Dedicated DPO &amp; Audit Desk</div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Routing & Self-Service Column */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-white border border-slate-200 rounded-md p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-navy">Direct Routing Desks</h2>
                <div className="divide-y divide-slate-100 text-sm">
                  {[
                    {
                      icon: Mail,
                      iconColor: 'text-blue-600',
                      title: t('copy.generalInquiries'),
                      sub: branding.email || 'info@opescdms.org',
                      topic: 'GENERAL' as const,
                      actionLabel: 'Select General Desk',
                    },
                    {
                      icon: Building2,
                      iconColor: 'text-teal-600',
                      title: 'Hospital Launch & Medicuria EMR Demo',
                      sub: 'Campus rollouts, HL7 FHIR & OPES Health Network onboarding',
                      topic: 'DEMO' as const,
                      actionLabel: 'Request Demo',
                    },
                    {
                      icon: FileText,
                      iconColor: 'text-indigo-600',
                      title: 'Custom Clinical Forms & Language Packs',
                      sub: 'Ministry of Health templates, lab panels & 20-language mapping',
                      topic: 'FORMS_CATALOG' as const,
                      actionLabel: 'Request Forms',
                    },
                    {
                      icon: Lock,
                      iconColor: 'text-emerald-600',
                      title: 'Data Protection & Security Compliance',
                      sub: 'DPA, HIPAA/GDPR documentation & security questionnaires',
                      topic: 'SECURITY_COMPLIANCE' as const,
                      actionLabel: 'Contact DPO',
                    },
                  ].map((desk) => {
                    const Icon = desk.icon;
                    const selected = contactTopic === desk.topic;
                    return (
                      <div key={desk.title} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <Icon className={`w-4 h-4 mt-1 shrink-0 ${desk.iconColor}`} />
                          <div className="min-w-0">
                            <div className="font-semibold text-navy text-xs sm:text-sm">{desk.title}</div>
                            <div className="text-xs text-slate-600 break-words">{desk.sub}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setContactTopic(desk.topic);
                            setContactRef(null);
                          }}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer transition-colors ${
                            selected
                              ? 'bg-navy text-white'
                              : 'bg-slate-50 border border-slate-200 text-navy hover:border-navy'
                          }`}
                        >
                          {selected ? 'Active' : desk.actionLabel}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-md p-5 sm:p-6 space-y-3">
                <h2 className="font-display text-base font-bold text-navy">Instant Self-Service Portals</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 text-xs">
                  <button
                    type="button"
                    onClick={onOpenVerify}
                    className="w-full p-3 rounded-md border border-slate-200 bg-white flex items-center justify-between gap-3 text-start hover:border-navy cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <QrCode className="w-4 h-4 text-slate-700 shrink-0" />
                      <span className="font-semibold text-navy truncate">{t('copy.verifyPrintedDoc')}</span>
                    </span>
                    <ArrowRight className={`w-3.5 h-3.5 text-slate-400 shrink-0 ${isRtl ? 'rotate-180' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenRoiPortal}
                    className="w-full p-3 rounded-md border border-slate-200 bg-white flex items-center justify-between gap-3 text-start hover:border-navy cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <ClipboardCheck className="w-4 h-4 text-slate-700 shrink-0" />
                      <span className="font-semibold text-navy truncate">{t('copy.patientRecords')}</span>
                    </span>
                    <ArrowRight className={`w-3.5 h-3.5 text-slate-400 shrink-0 ${isRtl ? 'rotate-180' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/get-started')}
                    className="w-full p-3 rounded-md border border-slate-200 bg-white flex items-center justify-between gap-3 text-start hover:border-navy cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <MapPin className="w-4 h-4 text-slate-700 shrink-0" />
                      <span className="font-semibold text-navy truncate">Launch a New Hospital Workspace Free</span>
                    </span>
                    <ArrowRight className={`w-3.5 h-3.5 text-slate-400 shrink-0 ${isRtl ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </div>

              <div className="rounded-md overflow-hidden border border-slate-200 bg-white">
                <img
                  src={FIELD_TEAM_PHOTO_URL}
                  alt={t('copy.deployTitle')}
                  referrerPolicy="no-referrer"
                  className="w-full h-44 object-cover object-center"
                />
                <div className="p-4 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-navy">{t('copy.deployTitle')}</div>
                    <div className="text-slate-600">Pan-African &amp; Global Hospital Implementation</div>
                  </div>
                  <a
                    href="https://demo.medicuria.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-teal-clinical hover:underline whitespace-nowrap inline-flex items-center gap-1"
                  >
                    <span>Medicuria Demo</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>

            {/* Right Interactive Inquiry Form */}
            <div className="lg:col-span-7">
              {contactRef ? (
                <div className="bg-white border border-slate-200 rounded-md p-7 sm:p-10 space-y-4">
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-md bg-white border border-slate-300">
                    <CheckCircle2 className="w-6 h-6 text-slate-800" />
                  </div>
                  <h2 className="font-display text-2xl font-bold text-navy">{t('copy.msgReceived')}</h2>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    {t('copy.msgReceivedBody', {hospital: branding.hospitalName})}{' '}
                    Your tracking reference is{' '}
                    <span className="font-mono font-bold text-navy" dir="ltr">{contactRef}</span>.
                  </p>
                  <div className="bg-slate-50 border border-slate-200 rounded-md p-4 text-xs text-slate-600 space-y-1">
                    <div>
                      <strong className="text-navy">Routing Desk:</strong> {contactTopic.replace(/_/g, ' ')}
                    </div>
                    <div>
                      <strong className="text-navy">Target SLA:</strong> Within 24 business hours (urgent operational requests prioritized)
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setContactRef(null)}
                      className="px-4 py-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
                    >
                      {t('copy.sendAnother')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/faq')}
                      className="px-4 py-2.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                    >
                      Browse FAQ Hub
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleContactSubmit(e)}
                  className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-5"
                >
                  <div className="space-y-1 pb-3 border-b border-slate-100">
                    <h2 className="font-display text-lg sm:text-xl font-bold text-navy">Send an Institutional Inquiry</h2>
                    <p className="text-xs text-slate-600">Select an inquiry category and provide your facility details for direct routing.</p>
                  </div>

                  {contactError && (
                    <div className="p-3.5 rounded-md border border-red-200 bg-red-50 text-xs font-medium text-red-800">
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

                  {/* Interactive Topic Selector */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">{t('copy.topicLabel')}</label>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          {id: 'GENERAL', label: t('copy.topicGeneral')},
                          {id: 'DEMO', label: t('copy.topicDemo')},
                          {id: 'FORMS_CATALOG', label: t('copy.topicCatalog')},
                          {id: 'SECURITY_COMPLIANCE', label: t('copy.topicSecurity')},
                          {id: 'SUPPORT', label: t('copy.topicSupport')},
                        ] as const
                      ).map((opt) => {
                        const active = contactTopic === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setContactTopic(opt.id)}
                            className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              active
                                ? 'bg-navy border-navy text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-navy'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">{t('copy.fullName')} *</label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        placeholder="Dr. Aline Nguema"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        className="w-full h-10 px-3 rounded-md border border-slate-300 text-sm focus:border-navy focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">{t('copy.workEmail')} *</label>
                      <input
                        type="email"
                        dir="ltr"
                        required
                        placeholder="director@hospital.org"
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
                        placeholder="Hospital / Diagnostic Center / Ministry"
                        value={contactOrg}
                        onChange={(e) => setContactOrg(e.target.value)}
                        className="w-full h-10 px-3 rounded-md border border-slate-300 text-sm focus:border-navy focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Phone / WhatsApp (Optional)</label>
                      <div className="relative">
                        <Phone className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="tel"
                          dir="ltr"
                          placeholder="+237 6xx xxx xxx"
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          className="w-full h-10 ps-8 pe-3 rounded-md border border-slate-300 text-sm focus:border-navy focus:outline-none text-start"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Facility Profile</label>
                    <select
                      value={contactFacilityType}
                      onChange={(e) => setContactFacilityType(e.target.value)}
                      className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm focus:border-navy focus:outline-none"
                    >
                      <option value="General Hospital / Clinic">General Hospital / Teaching Hospital</option>
                      <option value="Outpatient Clinic / Health Center">Outpatient Clinic / Polyclinic / Health Center (CSI / CMA)</option>
                      <option value="Medical Laboratory / Pathology">Medical Laboratory / Pathology Center</option>
                      <option value="Imaging & Radiology Center">Imaging &amp; Radiology Center</option>
                      <option value="Diagnostic Center (Lab & Imaging)">Multi-Modality Diagnostic Center</option>
                      <option value="Pharmacy / Dispensary">Pharmacy / Cold-Chain Dispensary</option>
                      <option value="Ministry / Health Network">Ministry of Health / Multi-Site Network</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700">{t('copy.messageLabel')} *</label>
                      <span className="font-mono text-xs text-slate-400 tabular-nums">{contactMessage.length}/1900</span>
                    </div>
                    <textarea
                      required
                      minLength={10}
                      maxLength={1900}
                      rows={5}
                      placeholder="Describe your facility deployment, number of beds or departments, custom form requirements, or Medicuria EMR integration needs..."
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-md border border-slate-300 text-sm focus:border-navy focus:outline-none"
                    />
                  </div>

                  <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">
                      Protected under our{' '}
                      <button
                        type="button"
                        onClick={() => onNavigate('/privacy')}
                        className="font-semibold text-navy hover:underline cursor-pointer"
                      >
                        Privacy Policy
                      </button>
                      . Inquiries are never shared with third parties.
                    </p>
                    <button
                      type="submit"
                      disabled={contactBusy}
                      className="px-6 py-2.5 rounded-md bg-navy text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {contactBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{contactBusy ? t('copy.sending') : t('copy.sendMessage')}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ═══════════════ SECURITY & COMPLIANCE ═══════════════ */}
      {page === 'security' && (
        <section dir={dir} className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 space-y-6">
          <div className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
                <ShieldCheck className="w-4 h-4" />
                <span>Clinical Data Governance &amp; Cryptographic Custody</span>
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-navy">
                {t('site.securityTitle')}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {t('copy.secLead')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('/privacy')}
                className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/terms')}
                className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
              >
                Terms of Service
              </button>
              <button
                type="button"
                onClick={onOpenVerify}
                className="px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                Test QR Verification
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {icon: Lock, iconColor: 'text-indigo-600', title: t('copy.sec1Title'), text: t('copy.sec1Body')},
              {icon: ShieldCheck, iconColor: 'text-emerald-600', title: t('copy.sec2Title'), text: t('copy.sec2Body')},
              {icon: QrCode, iconColor: 'text-teal-600', title: t('copy.sec3Title'), text: t('copy.sec3Body')},
              {icon: FileText, iconColor: 'text-blue-600', title: t('copy.sec4Title'), text: t('copy.sec4Body')},
              {icon: Database, iconColor: 'text-sky-600', title: 'Strict Multi-Tenant Boundary', text: 'Every query is bound to the authenticated hospital tenant ID from the server session—preventing cross-facility record leakage.'},
              {icon: Server, iconColor: 'text-violet-600', title: 'Break-the-Glass Emergency Audit', text: 'Emergency cross-department overrides require documented clinical justification and trigger immediate compliance review entries.'},
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="bg-white border border-slate-200 rounded-md p-5 space-y-2">
                  <Icon className={`w-6 h-6 ${item.iconColor}`} />
                  <h2 className="text-sm font-bold text-navy">{item.title}</h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.text}</p>
                </div>
              );
            })}
          </div>

          <div className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-4">
            <h2 className="font-display text-lg sm:text-xl font-bold text-navy">Control Architecture &amp; Compliance Alignment</h2>
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-navy">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Control Domain</th>
                    <th className="py-2.5 px-4 font-semibold">Technical Implementation</th>
                    <th className="py-2.5 px-4 font-semibold">Regulatory Alignment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-600">
                  <tr>
                    <td className="py-3 px-4 font-semibold text-navy">Record Tamper-Evidence</td>
                    <td className="py-3 px-4">Sequential SHA-256 hash chaining, X.509 certificate verification, and immutable finalized snapshots</td>
                    <td className="py-3 px-4">ISO 15489, 21 CFR Part 11 patterns, eIDAS audit integrity</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-semibold text-navy">Authentication &amp; Access</td>
                    <td className="py-3 px-4">RBAC least privilege, 6-role separation, TOTP MFA, Ward PIN fast switching, auto-lock timers</td>
                    <td className="py-3 px-4">HIPAA §164.312(a)(1), GDPR Art. 32</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-semibold text-navy">Zero-PHI Public Endpoints</td>
                    <td className="py-3 px-4">Strict separation between public blank template directory and authenticated hospital tenant vaults</td>
                    <td className="py-3 px-4">Cameroon Law No. 2010/012, AU Malabo Convention</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-semibold text-navy">Governance &amp; Retention</td>
                    <td className="py-3 px-4">7–25+ year departmental schedules, legal-hold freeze locks, two-person dual-custody disposal approval</td>
                    <td className="py-3 px-4">MINSANTE, JCI, WHO Medical Record Guidelines</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ═══════════════ PRIVACY POLICY ═══════════════ */}
      {page === 'privacy' && (
        <section dir={dir} className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 space-y-6">
          {/* Header Banner */}
          <header className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-clinical">
                <Lock className="w-4 h-4" />
                <span>Institutional Data Protection &amp; Healthcare Privacy Notice</span>
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-navy">{t('site.privacyTitle')}</h1>
              <p className="text-xs sm:text-sm text-slate-500">
                {t('copy.effectiveDate', {year: new Date().getFullYear(), hospital: branding.hospitalName})} · Document Version 2.4
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-700" />
                <span>Print Notice</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/terms')}
                className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
              >
                Terms of Service
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                Contact DPO
              </button>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Sticky Left Table of Contents */}
            <aside className="lg:col-span-4 lg:sticky lg:top-20 bg-white border border-slate-200 rounded-md p-5 space-y-3 no-print">
              <div className="text-xs font-semibold text-navy">Policy Sections (10)</div>
              <nav aria-label="Privacy Policy Sections" className="space-y-1 text-xs">
                {[
                  {id: 'priv-1', label: `01. ${t('copy.priv1T').replace(/^\d+\.\s*/, '')}`},
                  {id: 'priv-2', label: `02. ${t('copy.priv2T').replace(/^\d+\.\s*/, '')} & Data Matrix`},
                  {id: 'priv-3', label: '03. Lawful Bases & Healthcare Compliance'},
                  {id: 'priv-4', label: `04. ${t('copy.priv3T').replace(/^\d+\.\s*/, '')} & Multi-Tenancy`},
                  {id: 'priv-5', label: '05. Zero-PHI QR Verification Architecture'},
                  {id: 'priv-6', label: '06. OPES Health Network & Medicuria Sync'},
                  {id: 'priv-7', label: `07. ${t('copy.priv4T').replace(/^\d+\.\s*/, '')} & Offline Drafts`},
                  {id: 'priv-8', label: '08. Archival Retention & Legal Holds'},
                  {id: 'priv-9', label: '09. Patient & Data Subject Rights (ROI)'},
                  {id: 'priv-10', label: `10. ${t('copy.priv5T').replace(/^\d+\.\s*/, '')} & Incident Notice`},
                ].map((s) => (
                  <a
                    key={s.id}
                    href={`#${s.id}`}
                    className="block px-2.5 py-1.5 rounded-md text-slate-600 hover:bg-slate-50 hover:text-navy transition-colors"
                  >
                    {s.label}
                  </a>
                ))}
              </nav>
            </aside>

            {/* Main Legal Prose */}
            <article className="lg:col-span-8 bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-7 text-sm text-slate-600 leading-relaxed">
              <section id="priv-1" className="space-y-2 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">01. Scope, Roles &amp; Public Catalog Separation</h2>
                <p>{t('copy.priv1B')}</p>
                <p>
                  For all authenticated hospital, clinic, laboratory, imaging center, and pharmacy workspaces, the deploying healthcare institution acts as the <strong>Data Controller</strong> (responsible for lawful patient consent, clinical appropriateness, and statutory retention), while {branding.hospitalName} acts strictly as the <strong>Data Processor / Custodian</strong> operating under documented institutional instructions.
                </p>
              </section>

              <section id="priv-2" className="space-y-3 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">02. Categories of Information We Process</h2>
                <p>{t('copy.priv2B')}</p>
                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-navy">
                      <tr>
                        <th className="py-2.5 px-3.5 font-semibold">Context</th>
                        <th className="py-2.5 px-3.5 font-semibold">Data Categories</th>
                        <th className="py-2.5 px-3.5 font-semibold">Purpose &amp; Boundary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="py-2.5 px-3.5 font-semibold text-navy">Public Catalog &amp; Docs</td>
                        <td className="py-2.5 px-3.5">Blank form definitions, search keywords, UI language preference</td>
                        <td className="py-2.5 px-3.5">Public education &amp; form discovery; zero PHI collected</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5 font-semibold text-navy">Contact &amp; Onboarding</td>
                        <td className="py-2.5 px-3.5">Name, work email, organization, facility profile, optional phone</td>
                        <td className="py-2.5 px-3.5">Hospital deployment support &amp; workspace provisioning</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5 font-semibold text-navy">Patient ROI Requests</td>
                        <td className="py-2.5 px-3.5">Requester identity, MRN, date range, delivery preference</td>
                        <td className="py-2.5 px-3.5">Verifying authority to release copies of medical records</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5 font-semibold text-navy">Hospital Staff Workspace</td>
                        <td className="py-2.5 px-3.5">Staff credentials, RBAC role, clinical encounters, MPI &amp; DMS files</td>
                        <td className="py-2.5 px-3.5">Strictly isolated per hospital tenant; encrypted &amp; audited</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section id="priv-3" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">03. Lawful Bases &amp; Healthcare Regulatory Alignment</h2>
                <p>
                  Processing of special-category health data inside authenticated clinical workspaces relies on statutory healthcare delivery obligations, vital patient interests, medical diagnosis/preventive care under professional secrecy, and explicit institutional Data Processing Agreements (DPAs). Our technical safeguards are engineered to align with HIPAA Privacy &amp; Security Rules, EU GDPR Articles 6 and 9, Cameroon Law No. 2010/012 on Cybersecurity and Electronic Data &amp; MINSANTE clinical record standards, and the African Union Convention on Cyber Security and Personal Data Protection (Malabo Convention).
                </p>
              </section>

              <section id="priv-4" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">04. Clinical Record Isolation &amp; Access Governance</h2>
                <p>{t('copy.priv3B')}</p>
                <p>
                  Every patient chart, laboratory order, diagnostic report, and DMS vault document is partitioned by the facility’s server-resolved tenant identifier. Role-Based Access Control (RBAC), optional TOTP Multi-Factor Authentication, short-lived ward PIN switches, and mandatory justification logging for Break-the-Glass emergency views ensure full attribution of every read, edit, print, and export event.
                </p>
              </section>

              <section id="priv-5" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">05. Cryptographic QR Verification &amp; Zero-PHI Disclosure</h2>
                <p>
                  Printed medical certificates, laboratory reports, and discharge documents carry a unique Verification Code and QR link pointing to <span dir="ltr" className="font-mono text-navy">/verify</span>. When an employer, insurer, embassy, or receiving clinic scans the code, the verifier displays only cryptographic status, issuance timestamp, issuing hospital seal metadata, and document integrity confirmation—never exposing clinical diagnoses, allergies, or sensitive history to unauthorized scanners.
                </p>
              </section>

              <section id="priv-6" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">06. OPES Health Network &amp; Medicuria EMR Interoperability</h2>
                <p>
                  When enabled by an authorized hospital administrator, standardized patient referral packets and HL7 FHIR R4 bundles may be exchanged across connected member facilities in the OPES Health Network or synchronized with enterprise EMR deployments such as <strong>Medicuria</strong> (<span dir="ltr" className="font-mono text-navy">medicuria.com</span>). All cross-facility transfers are logged with sender/recipient facility identifiers, clinician sign-off, and patient/legal authorization markers.
                </p>
              </section>

              <section id="priv-7" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">07. Cookies, Local Preferences &amp; Offline Draft Continuity</h2>
                <p>{t('copy.priv4B')}</p>
                <p>
                  We do not sell personal data or deploy third-party behavioral advertising trackers. Browser <span dir="ltr" className="font-mono text-xs">localStorage</span> and essential HTTP cookies are restricted to authenticated session security, your selected interface/print language pair, accessibility typography scale, and temporary encrypted/local form drafts so clinicians never lose work during power or network interruptions.
                </p>
              </section>

              <section id="priv-8" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">08. Retention Schedules, Archival Integrity &amp; Legal Holds</h2>
                <p>
                  Templates carry default retention baselines (7 to 25+ years depending on obstetrics, pediatric, surgical, or statutory certificate rules) configurable by each facility’s Health Information Management (HIM) lead. Finalized clinical records cannot be silently deleted: disposal requires expiration of retention windows, absence of active litigation/audit <strong>Legal Holds</strong>, and dual-custody sign-off recorded in the SHA-256 audit chain.
                </p>
              </section>

              <section id="priv-9" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">09. Patient &amp; Data Subject Rights</h2>
                <p>
                  Patients and authorized representatives may request copies of their records, corrections/clinical addenda, or disclosure histories through the hospital’s HIM office or the dedicated <button type="button" onClick={onOpenRoiPortal} className="font-semibold text-teal-clinical hover:underline cursor-pointer">Patient Records (ROI) Portal</button>. Corrections to finalized medical documents append a signed, timestamped clinical addendum so the original forensic history remains preserved.
                </p>
              </section>

              <section id="priv-10" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">10. Data Protection Officer &amp; Incident Notification</h2>
                <p>{t('copy.priv5B', {email: branding.email || 'info@opescdms.org'})}</p>
                <p>
                  In the event of a confirmed security incident affecting tenant records, {branding.hospitalName} notifies designated Hospital Administrators without undue delay along with scope findings, affected document identifiers, and remediation logs to support statutory regulatory reporting.
                </p>
              </section>
            </article>
          </div>
        </section>
      )}

      {/* ═══════════════ TERMS OF SERVICE ═══════════════ */}
      {page === 'terms' && (
        <section dir={dir} className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 space-y-6">
          {/* Header Banner */}
          <header className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-700">
                <Scale className="w-4 h-4" />
                <span>Institutional Platform Governance &amp; Clinical Service Terms</span>
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-navy">{t('site.termsTitle')}</h1>
              <p className="text-xs sm:text-sm text-slate-500">
                {t('copy.effectiveDate', {year: new Date().getFullYear(), hospital: branding.hospitalName})} · Governing Agreement Version 2.4
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-700" />
                <span>Print Terms</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/privacy')}
                className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/security')}
                className="px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                Security Posture
              </button>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Sticky Left Table of Contents */}
            <aside className="lg:col-span-4 lg:sticky lg:top-20 bg-white border border-slate-200 rounded-md p-5 space-y-3 no-print">
              <div className="text-xs font-semibold text-navy">Agreement Sections (10)</div>
              <nav aria-label="Terms of Service Sections" className="space-y-1 text-xs">
                {[
                  {id: 'term-1', label: '01. Acceptance & Facility Eligibility'},
                  {id: 'term-2', label: `02. ${t('copy.term1T').replace(/^\d+\.\s*/, '')}`},
                  {id: 'term-3', label: `03. ${t('copy.term3T').replace(/^\d+\.\s*/, '')} & Shared Terminals`},
                  {id: 'term-4', label: '04. Template Catalog & Institutional Branding'},
                  {id: 'term-5', label: `05. ${t('copy.term2T').replace(/^\d+\.\s*/, '')} Integrity`},
                  {id: 'term-6', label: '06. Acceptable Use & Prohibited Conduct'},
                  {id: 'term-7', label: '07. Data Ownership, Portability & Network Sync'},
                  {id: 'term-8', label: `08. ${t('copy.term4T').replace(/^\d+\.\s*/, '')} & Responsibility Matrix`},
                  {id: 'term-9', label: '09. Availability, Free Tier & Subscriptions'},
                  {id: 'term-10', label: '10. Liability, Indemnification & Amendments'},
                ].map((s) => (
                  <a
                    key={s.id}
                    href={`#${s.id}`}
                    className="block px-2.5 py-1.5 rounded-md text-slate-600 hover:bg-slate-50 hover:text-navy transition-colors"
                  >
                    {s.label}
                  </a>
                ))}
              </nav>
            </aside>

            {/* Main Terms Prose */}
            <article className="lg:col-span-8 bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-7 text-sm text-slate-600 leading-relaxed">
              <section id="term-1" className="space-y-2 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">01. Acceptance of Terms &amp; Institutional Authority</h2>
                <p>
                  By accessing the public directory, verification portal, or provisioning a hospital workspace on {branding.hospitalName}, you agree to be bound by these Terms of Service. If you onboard a clinic, hospital, diagnostic laboratory, imaging center, or pharmacy, you represent that you hold institutional authority to bind that organization and verify that the facility holds required operating licenses from its national health authority.
                </p>
              </section>

              <section id="term-2" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">02. Clinical Judgment &amp; Medical Responsibility</h2>
                <p>{t('copy.term1B')}</p>
                <p>
                  Color-coded safety alerts (such as vital-sign thresholds, allergy warnings, and critical lab field highlighting) and pre-built templates serve solely as clinical documentation aids and do not replace independent professional diagnosis, pharmacology verification, or bedside medical judgment by licensed practitioners.
                </p>
              </section>

              <section id="term-3" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">03. Staff Account Stewardship &amp; Shared Ward Terminals</h2>
                <p>{t('copy.term3B')}</p>
                <p>
                  Hospital Administrators are responsible for promptly revoking accounts when staff depart, enforcing least-privilege department scopes, rotating default Ward PINs immediately upon onboarding, and ensuring Break-the-Glass emergency overrides are periodically audited by the Health Information Management committee.
                </p>
              </section>

              <section id="term-4" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">04. Clinical Template Catalog &amp; Institutional Branding</h2>
                <p>
                  Blank templates in the public directory may be previewed, filled locally, and printed for clinical standardization and educational evaluation. Deploying facilities retain full ownership of their custom uploaded logos, engraved hospital seals, facility headers, and custom localized form variations authored within their tenant workspace.
                </p>
              </section>

              <section id="term-5" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">05. Public Verification Service Integrity</h2>
                <p>{t('copy.term2B')}</p>
                <p>
                  Forging verification codes, altering cryptographic QR payloads, replicating engraved intaglio security borders for unissued certificates, or conducting automated enumeration attacks against <span dir="ltr" className="font-mono text-navy">/verify</span> is strictly prohibited and may result in immediate workspace suspension and reporting to relevant regulatory authorities.
                </p>
              </section>

              <section id="term-6" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">06. Acceptable Use &amp; Platform Security</h2>
                <p>
                  Users must not attempt cross-tenant probing, inject malicious scripts, upload unpermitted malware to the DMS Vault, or submit real patient identifiers through public contact or unauthenticated feedback forms.
                </p>
              </section>

              <section id="term-7" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">07. Data Ownership, Portability &amp; Interoperability</h2>
                <p>
                  The healthcare facility retains 100% ownership of all Patient Master Index (MPI) records, completed clinical documents, signatures, and DMS attachments created inside its tenant. Authorized administrators may export structured JSON, HL7 FHIR R4 bundles, audit ledgers, and archival PDFs at any time for backup, regulatory inspection, or transfer across the OPES Health Network and connected Medicuria EMR systems.
                </p>
              </section>

              <section id="term-8" className="space-y-3 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">08. Institutional Governance &amp; Responsibility Matrix</h2>
                <p>{t('copy.term4B')}</p>
                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-navy">
                      <tr>
                        <th className="py-2.5 px-3.5 font-semibold">Operational Area</th>
                        <th className="py-2.5 px-3.5 font-semibold">OPES CDMS Responsibility</th>
                        <th className="py-2.5 px-3.5 font-semibold">Healthcare Facility Responsibility</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="py-2.5 px-3.5 font-semibold text-navy">Infrastructure &amp; Isolation</td>
                        <td className="py-2.5 px-3.5">Tenant scoping, TLS encryption, immutable SHA-256 logs</td>
                        <td className="py-2.5 px-3.5">Workstation security, staff offboarding, PIN hygiene</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5 font-semibold text-navy">Clinical Content</td>
                        <td className="py-2.5 px-3.5">Maintains {totalTemplates.toLocaleString()}+ baseline templates &amp; safety layout engine</td>
                        <td className="py-2.5 px-3.5">Approves forms for local medical protocol &amp; ministry rules</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3.5 font-semibold text-navy">Records &amp; Retention</td>
                        <td className="py-2.5 px-3.5">Enforces retention locks, legal holds, and dual disposal workflow</td>
                        <td className="py-2.5 px-3.5">Sets national retention years &amp; handles ROI authorizations</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section id="term-9" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">09. Service Availability, Free Facility Tier &amp; Enterprise Plans</h2>
                <p>
                  Public template browsing and core institutional onboarding workspaces remain accessible under our published Free Hospital Tier unless paid enterprise quotas, custom private deployments, or automated PayPal / MTN MoMo billing plans are activated in workspace settings. Planned maintenance windows are scheduled during low clinical volume hours where practicable.
                </p>
              </section>

              <section id="term-10" className="space-y-2 pt-4 border-t border-slate-100 scroll-mt-24">
                <h2 className="font-display text-lg font-bold text-navy">10. Limitation of Liability, Governing Governance &amp; Updates</h2>
                <p>
                  To the maximum extent permitted by applicable law, {branding.hospitalName} provides templates and software tooling on an “as-is” and “as-available” basis and shall not be liable for indirect clinical outcomes, unauthorized credential sharing, or failures resulting from unverified user edits. Material updates to these Terms will carry an updated effective year and revision number on this page. Questions regarding legal terms or Data Processing Agreements may be submitted via our <button type="button" onClick={() => onNavigate('/contact')} className="font-semibold text-teal-clinical hover:underline cursor-pointer">Contact Page</button>.
                </p>
              </section>
            </article>
          </div>
        </section>
      )}
    </PublicChrome>
  );
}
