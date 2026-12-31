import {useEffect, useRef, useState, type ReactNode} from 'react';
import {
  BookOpen,
  Building2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Compass,
  CreditCard,
  FileText,
  FlaskConical,
  HelpCircle,
  Home,
  Info,
  Mail,
  Menu,
  Newspaper,
  Palette,
  QrCode,
  Rocket,
  ScanLine,
  ShieldCheck,
  UserCircle,
  X,
} from 'lucide-react';
import {DEFAULT_BRANDING, type HospitalBranding} from '../shared/types.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {HeaderLanguageButton} from './HeaderLanguageButton.tsx';
import {HospitalSeal} from './HospitalSeal.tsx';
import {OpesBrandLockup} from './OpesBrandMark.tsx';

export type PublicShellActiveKey =
  | 'home'
  | 'directory'
  | 'departments'
  | 'categories'
  | 'docs'
  | 'how-to'
  | 'blog'
  | 'about'
  | 'faq'
  | 'contact'
  | 'security'
  | 'privacy'
  | 'terms'
  | 'verify'
  | 'hospital-book'
  | 'roi-portal'
  | 'pricing'
  | 'color-coding'
  | 'lab-ranges'
  | 'patient-portal'
  | 'developers'
  | 'what-is-opes-cdms'
  | 'research-suite'
  | 'mobile-design'
  | 'downloads'
  | 'get-started';

interface PublicChromeProps {
  active: PublicShellActiveKey;
  branding?: HospitalBranding;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenQrScanner?: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
  children: ReactNode;
  hideFooter?: boolean;
  hideFooterOnMobile?: boolean;
}

type PublicDrawerGroupKey = 'explore' | 'services' | 'guides' | 'company';

interface PublicMenuItem {
  key: PublicShellActiveKey;
  label: string;
  path?: string;
  action?: () => void;
  icon: typeof Home;
}

export function PublicChrome({
  active,
  branding = DEFAULT_BRANDING,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenQrScanner,
  onOpenHospitalBook,
  onOpenRoiPortal,
  children,
  hideFooter = false,
  hideFooterOnMobile = false,
}: PublicChromeProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [openDrawerGroups, setOpenDrawerGroups] = useState<Record<PublicDrawerGroupKey, boolean>>({
    explore: true,
    services: true,
    guides: false,
    company: false,
  });
  const resourcesRef = useRef<HTMLDivElement | null>(null);
  const {t, dir} = useLanguage();

  useEffect(() => {
    if (!resourcesOpen) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (resourcesRef.current && !resourcesRef.current.contains(e.target as Node)) {
        setResourcesOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setResourcesOpen(false);
    };
    document.addEventListener('mousedown', onOutsideClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [resourcesOpen]);

  const go = (path: string) => {
    setMenuOpen(false);
    setResourcesOpen(false);
    onNavigate(path);
    window.scrollTo({top: 0, behavior: 'auto'});
  };

  const toggleDrawerGroup = (groupKey: PublicDrawerGroupKey) => {
    setOpenDrawerGroups((prev) => ({...prev, [groupKey]: !prev[groupKey]}));
  };

  // Clean 5-link primary desktop navigation (single-line, high signal)
  const primaryDesktopNav: Array<{
    key: PublicShellActiveKey;
    label: string;
    path: string;
  }> = [
    {key: 'directory', label: t('nav.forms'), path: '/directory'},
    {key: 'departments', label: t('nav.departments'), path: '/departments'},
    {key: 'how-to', label: 'Playbooks', path: '/how-to'},
    {key: 'pricing', label: t('nav.pricing'), path: '/pricing'},
    {key: 'verify', label: t('nav.verify'), path: '/verify'},
  ];

  // Grouped desktop Resources dropdown + deduplicated mobile hamburger accordions
  const drawerGroups: Array<{
    key: PublicDrawerGroupKey;
    title: string;
    items: PublicMenuItem[];
  }> = [
    {
      key: 'explore',
      title: 'Explore Platform',
      items: [
        {key: 'home', label: t('nav.home'), path: '/', icon: Home},
        {key: 'directory', label: t('nav.forms'), path: '/directory', icon: FileText},
        {key: 'departments', label: t('nav.departments'), path: '/departments', icon: Building2},
        {key: 'categories', label: 'Form Categories (75)', path: '/categories', icon: FileText},
        {key: 'research-suite', label: 'Research Suite (EDC & eTMF)', path: '/research-suite', icon: FlaskConical},
        {key: 'pricing', label: t('nav.pricing'), path: '/pricing', icon: CreditCard},
      ],
    },
    {
      key: 'services',
      title: t('nav.publicServices'),
      items: [
        {key: 'verify', label: t('nav.verifyPrintedDoc'), action: onOpenVerify, icon: QrCode},
        {key: 'patient-portal', label: 'Patient Health Portal', path: '/patient-portal', icon: UserCircle},
        {key: 'roi-portal', label: t('nav.patientRecordsRoi'), action: onOpenRoiPortal, icon: ClipboardCheck},
        {key: 'hospital-book', label: t('nav.hospitalBookA5'), action: onOpenHospitalBook, icon: FileText},
      ],
    },
    {
      key: 'guides',
      title: 'Guides & Developers',
      items: [
        {key: 'how-to', label: 'How-To Playbooks', path: '/how-to', icon: Compass},
        {key: 'docs', label: 'Documentation (13 Chapters)', path: '/docs', icon: BookOpen},
        {key: 'developers', label: 'EMR / IHIS Forms API', path: '/developers', icon: Code2},
        {key: 'color-coding', label: 'Clinical Color Coding', path: '/color-coding', icon: Palette},
        {key: 'lab-ranges', label: 'Proposed Lab Ranges', path: '/lab-ranges', icon: FlaskConical},
        {key: 'blog', label: t('footer.blogGuides'), path: '/blog', icon: Newspaper},
      ],
    },
    {
      key: 'company',
      title: 'Company & Trust',
      items: [
        {key: 'what-is-opes-cdms', label: 'What Is OPES CDMS?', path: '/what-is-opes-cdms', icon: Info},
        {key: 'about', label: t('nav.about'), path: '/about', icon: Info},
        {key: 'security', label: t('nav.securityCompliance'), path: '/security', icon: ShieldCheck},
        {key: 'faq', label: t('nav.faq'), path: '/faq', icon: HelpCircle},
        {key: 'contact', label: t('nav.contact'), path: '/contact', icon: Mail},
      ],
    },
  ];

  const isResourceRouteActive = [
    'docs',
    'developers',
    'research-suite',
    'blog',
    'faq',
    'about',
    'contact',
    'security',
    'what-is-opes-cdms',
    'color-coding',
    'lab-ranges',
    'patient-portal',
  ].includes(active);

  return (
    <div dir={dir} className="public-glass-shell min-h-screen flex flex-col bg-canvas text-slate-900 overflow-x-hidden">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="no-print sticky top-0 z-40 glass-chrome border-b safe-pt">
        <div className="h-[52px] md:h-16 px-2.5 sm:px-6 lg:px-10 flex items-center justify-between gap-2 sm:gap-6 lg:gap-8">
          {/* Zone 1: Hamburger (mobile) + Single-line Brand */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-md text-navy hover:bg-slate-100 active:scale-[0.95] transition-transform shrink-0 cursor-pointer"
              aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="w-[21px] h-[21px]" /> : <Menu className="w-[21px] h-[21px]" />}
            </button>

            <button
              type="button"
              onClick={() => go('/')}
              className="inline-flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0 min-h-[40px] cursor-pointer"
            >
              {branding.hospitalName === 'OPES CDMS' && !branding.logoDataUrl ? (
                <OpesBrandLockup markSize={24} />
              ) : (
                <>
                  <HospitalSeal size={26} src={branding.logoDataUrl} alt={branding.hospitalName} />
                  <span className="font-display text-[14px] sm:text-base font-bold tracking-tight text-navy whitespace-nowrap truncate max-w-[140px] sm:max-w-none">
                    {branding.hospitalName}
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Zone 2: 5 Concise Links + Grouped Resources Dropdown */}
          <nav className="hidden md:flex items-center gap-5 xl:gap-7 text-sm font-medium text-slate-600" aria-label={t('nav.primaryAria')}>
            {primaryDesktopNav.map((item) => {
              const isActive = active === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => (item.key === 'verify' ? onOpenVerify() : go(item.path))}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-navy text-navy font-semibold'
                      : 'border-transparent hover:border-slate-300 hover:text-navy'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            {/* Grouped Resources Popover */}
            <div ref={resourcesRef} className="relative">
              <button
                type="button"
                onClick={() => setResourcesOpen((v) => !v)}
                aria-expanded={resourcesOpen}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  isResourceRouteActive || resourcesOpen
                    ? 'border-navy text-navy font-semibold'
                    : 'border-transparent hover:border-slate-300 hover:text-navy'
                }`}
              >
                <span>Resources</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${resourcesOpen ? 'rotate-180' : ''}`} />
              </button>

              {resourcesOpen && (
                <div className="absolute end-0 top-full mt-2.5 w-[440px] rounded-md border border-slate-200 bg-white p-4 grid grid-cols-2 gap-4 z-50">
                  <div className="space-y-1.5">
                    <div className="px-2 text-xs font-semibold text-slate-500">Guides &amp; API</div>
                    {drawerGroups[2].items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => (item.action ? (setResourcesOpen(false), item.action()) : item.path && go(item.path))}
                          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-start transition-colors cursor-pointer ${
                            active === item.key
                              ? 'bg-slate-100 text-navy font-semibold'
                              : 'text-slate-700 hover:bg-slate-50 hover:text-navy'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 text-navy shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-3 border-s border-slate-100 ps-4">
                    <div className="space-y-1.5">
                      <div className="px-2 text-xs font-semibold text-slate-500">Portals &amp; Suite</div>
                      {[
                        {key: 'research-suite' as const, label: 'Research Suite (EDC/eTMF)', path: '/research-suite', icon: FlaskConical},
                        {key: 'patient-portal' as const, label: 'Patient Health Portal', path: '/patient-portal', icon: UserCircle},
                        {key: 'roi-portal' as const, label: t('nav.patientRecordsRoi'), action: onOpenRoiPortal, icon: ClipboardCheck},
                      ].map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => ('action' in item && item.action ? (setResourcesOpen(false), item.action()) : go(item.path!))}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-start text-slate-700 hover:bg-slate-50 hover:text-navy transition-colors cursor-pointer"
                          >
                            <Icon className="w-3.5 h-3.5 text-navy shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      <div className="px-2 text-xs font-semibold text-slate-500">Company</div>
                      {drawerGroups[3].items.slice(0, 4).map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => item.path && go(item.path)}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-start text-slate-700 hover:bg-slate-50 hover:text-navy transition-colors cursor-pointer"
                          >
                            <Icon className="w-3.5 h-3.5 text-navy shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Zone 3: Language + Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (onOpenQrScanner) {
                  onOpenQrScanner();
                  return;
                }
                try {
                  window.sessionStorage.setItem('opes.autoStartQrScan', '1');
                } catch {
                  // ignore storage errors
                }
                onOpenVerify();
              }}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-md border border-slate-200 bg-white text-navy hover:bg-slate-50 active:scale-[0.95] transition-transform cursor-pointer shrink-0"
              aria-label="Scan QR code with camera"
              title="Scan QR code with camera"
            >
              <ScanLine className="w-[17px] h-[17px] text-navy" />
            </button>
            <HeaderLanguageButton />
            <button
              type="button"
              onClick={onOpenLogin}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-md text-navy hover:bg-slate-100 active:scale-[0.95] transition-transform cursor-pointer"
              aria-label={t('nav.accountSignInAria')}
            >
              <UserCircle className="w-[20px] h-[20px] text-navy" />
            </button>
            <button
              type="button"
              onClick={onOpenLogin}
              className="hidden md:inline-flex items-center justify-center gap-2 rounded-md bg-navy px-4 py-2 text-xs font-semibold text-white hover:bg-navy-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserCircle className="w-4 h-4 text-white" />
              <span>{t('nav.signIn')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Grouped Collapsible Mobile Hamburger Drawer (zero duplicates) */}
      {menuOpen && (
        <div className="no-print md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <nav
            aria-label={t('nav.mobileMenuAria')}
            className="mobile-drawer-enter relative z-10 w-[min(88vw,344px)] h-full bg-white border-e border-slate-200 flex flex-col"
          >
            <div className="safe-pt border-b border-slate-200 shrink-0">
              <div className="h-[54px] px-4 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => go('/')}
                  className="inline-flex items-center gap-2 min-w-0 cursor-pointer"
                >
                  {branding.hospitalName === 'OPES CDMS' && !branding.logoDataUrl ? (
                    <OpesBrandLockup markSize={24} />
                  ) : (
                    <>
                      <HospitalSeal size={26} src={branding.logoDataUrl} alt={branding.hospitalName} />
                      <span className="font-display text-sm font-bold text-navy truncate">
                        {branding.hospitalName}
                      </span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label={t('nav.closeMenu')}
                  className="inline-flex items-center justify-center w-10 h-10 -me-1.5 rounded-md text-slate-600 hover:bg-slate-100 active:scale-[0.95] transition-transform cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 space-y-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              {drawerGroups.map((group) => {
                const isOpen = openDrawerGroups[group.key];
                const hasActive = group.items.some((item) => item.key === active);
                return (
                  <div
                    key={group.key}
                    className="rounded-md border border-slate-200/80 bg-white overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleDrawerGroup(group.key)}
                      aria-expanded={isOpen}
                      className={`w-full min-h-[42px] flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        hasActive
                          ? 'bg-slate-50 text-navy'
                          : 'bg-slate-50/70 text-slate-600 hover:text-navy'
                      }`}
                    >
                      <span className="truncate">{group.title}</span>
                      <span className="inline-flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[11px] tabular-nums text-slate-400">
                          {group.items.length}
                        </span>
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180" />
                        )}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="p-1.5 space-y-0.5">
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const isActive = active === item.key;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => {
                                if (item.action) {
                                  setMenuOpen(false);
                                  item.action();
                                } else if (item.path) {
                                  go(item.path);
                                }
                              }}
                              className={`w-full min-h-[42px] flex items-center gap-2.5 px-2.5 py-2 rounded-md text-start text-sm transition-colors cursor-pointer ${
                                isActive
                                  ? 'bg-navy text-white font-semibold'
                                  : 'text-slate-700 hover:bg-slate-50 font-medium'
                              }`}
                            >
                              <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-white' : 'text-navy'}`} />
                              <span className="truncate">{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={() => go('/get-started')}
                  className="w-full h-11 rounded-md border border-navy bg-white text-sm font-semibold text-navy hover:bg-slate-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Rocket className="w-4 h-4 text-navy" />
                  <span>{t('nav.launchHospitalFree')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenLogin();
                  }}
                  className="w-full min-h-[44px] rounded-md bg-navy text-sm font-semibold text-white hover:bg-navy-hover active:scale-[0.98] transition-transform inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserCircle className="w-4 h-4 text-white" />
                  <span>{t('nav.staffSignInLong')}</span>
                </button>
              </div>
            </div>
          </nav>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">{children}</main>

      {/* Quiet Institutional White-Glass Footer */}
      {!hideFooter && (
        <footer className={`no-print glass-chrome border-t ${hideFooterOnMobile ? 'hidden md:block' : ''}`}>
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-11 grid grid-cols-2 md:grid-cols-5 gap-8 text-sm">
            <div className="col-span-2 md:col-span-1 space-y-3">
              <div className="inline-flex items-center gap-2">
                {branding.hospitalName === 'OPES CDMS' && !branding.logoDataUrl ? (
                  <OpesBrandLockup markSize={26} />
                ) : (
                  <>
                    <HospitalSeal size={26} src={branding.logoDataUrl} alt={branding.hospitalName} />
                    <span className="font-display text-sm font-bold text-navy-hover">{branding.hospitalName}</span>
                  </>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed max-w-xs">
                {t('footer.tagline')}
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-navy">{t('footer.directory')}</div>
              <ul className="space-y-1.5 text-xs text-slate-600">
                <li><button type="button" onClick={() => go('/')} className="hover:text-navy cursor-pointer text-start">{t('nav.home')}</button></li>
                <li><button type="button" onClick={() => go('/directory')} className="hover:text-navy cursor-pointer text-start">{t('footer.clinicalForms')}</button></li>
                <li><button type="button" onClick={() => go('/certificates')} className="hover:text-navy font-medium text-navy cursor-pointer text-start">Certificates</button></li>
                <li><button type="button" onClick={() => go('/departments')} className="hover:text-navy cursor-pointer text-start">{t('nav.departments')}</button></li>
                <li><button type="button" onClick={() => go('/categories')} className={`hover:text-navy cursor-pointer text-start ${active === 'categories' ? 'font-bold underline text-navy' : ''}`}>Form Categories (75)</button></li>
                <li><button type="button" onClick={() => go('/get-started')} className="hover:text-navy font-medium text-navy cursor-pointer text-start">{t('footer.launchWorkspace')}</button></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-navy">Resources &amp; Guides</div>
              <ul className="space-y-1.5 text-xs text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => go('/what-is-opes-cdms')}
                    className={`hover:text-navy font-medium text-navy cursor-pointer text-start ${active === 'what-is-opes-cdms' ? 'font-bold underline' : ''}`}
                  >
                    What Is OPES CDMS?
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/blog')}
                    className={`hover:text-navy cursor-pointer text-start ${active === 'blog' ? 'font-semibold text-navy' : ''}`}
                  >
                    {t('footer.blogGuides')}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/how-to')}
                    className={`hover:text-navy cursor-pointer text-start ${active === 'how-to' ? 'font-semibold text-navy' : ''}`}
                  >
                    How-To Playbooks (16 SOPs)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/faq')}
                    className={`hover:text-navy cursor-pointer text-start ${active === 'faq' ? 'font-semibold text-navy' : ''}`}
                  >
                    {t('nav.faq')}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/docs')}
                    className={`hover:text-navy cursor-pointer text-start ${active === 'docs' ? 'font-semibold text-navy' : ''}`}
                  >
                    Documentation (13 Chapters)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/color-coding')}
                    className={`hover:text-navy cursor-pointer text-start ${active === 'color-coding' ? 'font-semibold text-navy' : ''}`}
                  >
                    Clinical Color Coding
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/lab-ranges')}
                    className={`hover:text-navy cursor-pointer text-start ${active === 'lab-ranges' ? 'font-semibold text-navy' : ''}`}
                  >
                    Proposed Lab Ranges
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => go('/developers')}
                    className={`hover:text-navy font-medium text-navy cursor-pointer text-start ${active === 'developers' ? 'font-semibold text-navy' : ''}`}
                  >
                    EMR / IHIS Forms API
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-navy">{t('nav.publicServices')}</div>
              <ul className="space-y-1.5 text-xs text-slate-600">
                <li><button type="button" onClick={() => go('/pricing')} className="hover:text-navy cursor-pointer text-start">{t('footer.plansPricing')}</button></li>
                <li><button type="button" onClick={() => go('/downloads')} className={`hover:text-navy cursor-pointer text-start ${active === 'downloads' ? 'font-semibold text-navy' : 'font-medium text-navy'}`}>Desktop &amp; Mobile Apps</button></li>
                <li><button type="button" onClick={() => go('/desktop')} className="hover:text-navy cursor-pointer text-start">Desktop App (v1.1.0)</button></li>
                <li><button type="button" onClick={() => go('/mobile')} className={`hover:text-navy cursor-pointer text-start ${active === 'mobile-design' ? 'font-semibold text-navy' : ''}`}>Mobile App Preview</button></li>
                <li><button type="button" onClick={() => go('/patient-portal')} className="hover:text-navy font-medium text-navy cursor-pointer text-start">Patient Health Portal</button></li>
                <li><button type="button" onClick={onOpenVerify} className="hover:text-navy cursor-pointer text-start">{t('nav.verifyPrintedDoc')}</button></li>
                <li><button type="button" onClick={onOpenRoiPortal} className="hover:text-navy cursor-pointer text-start">{t('nav.patientRecordsRequest')}</button></li>
                <li><button type="button" onClick={onOpenHospitalBook} className="hover:text-navy cursor-pointer text-start">{t('nav.hospitalBookA5')}</button></li>
                <li><button type="button" onClick={onOpenLogin} className="hover:text-navy cursor-pointer text-start">{t('nav.signIn')}</button></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-navy">{t('footer.governance')}</div>
              <ul className="space-y-1.5 text-xs text-slate-600">
                <li><button type="button" onClick={() => go('/about')} className="hover:text-navy cursor-pointer text-start">{t('footer.aboutUs')}</button></li>
                <li><button type="button" onClick={() => go('/contact')} className="hover:text-navy cursor-pointer text-start">{t('footer.contactTeam')}</button></li>
                <li><button type="button" onClick={() => go('/security')} className="hover:text-navy cursor-pointer text-start">{t('nav.securityCompliance')}</button></li>
                <li><button type="button" onClick={() => go('/privacy')} className="hover:text-navy cursor-pointer text-start">{t('footer.privacyPolicy')}</button></li>
                <li><button type="button" onClick={() => go('/terms')} className="hover:text-navy cursor-pointer text-start">{t('footer.termsOfService')}</button></li>
                <li><a href="/sitemap.xml" className="hover:text-navy">{t('footer.xmlSitemap')}</a></li>
                <li><a href="/llms.txt" className="hover:text-navy">{t('footer.llmIndex')}</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-slate-200/70 py-4 px-4 sm:px-6 lg:px-10 text-xs text-slate-500 max-w-[1240px] mx-auto flex flex-col sm:flex-row justify-between gap-2">
            <span>© {new Date().getFullYear()} {branding.hospitalName}</span>
            <span>{t('footer.poweredBy')}</span>
          </div>
        </footer>
      )}

      {/* Native Mobile Bottom Tab Bar — 4 clean flat monochrome destinations */}
      <nav
        aria-label={t('nav.mobileQuickAria')}
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 safe-pb"
      >
        <div className="grid grid-cols-4 h-[58px] px-1">
          {[
            {key: 'home' as const, label: t('nav.home'), icon: Home, onClick: () => go('/')},
            {key: 'directory' as const, label: t('nav.forms'), icon: FileText, onClick: () => go('/directory')},
            {key: 'departments' as const, label: t('nav.deptsShort'), icon: Building2, onClick: () => go('/departments')},
            {key: 'verify' as const, label: t('nav.verify'), icon: QrCode, onClick: onOpenVerify},
          ].map((tab) => {
            const isActive =
              tab.key === 'directory'
                ? active === 'directory' ||
                  active === 'categories' ||
                  active === 'docs' ||
                  active === 'blog' ||
                  active === 'how-to'
                : active === tab.key;
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={tab.onClick}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 px-1 transition-transform duration-150 active:scale-[0.95] cursor-pointer ${
                  isActive ? 'text-navy font-semibold' : 'text-slate-500 font-medium'
                }`}
              >
                <span
                  className={`inline-flex items-center justify-center w-12 h-7 rounded-lg transition-colors duration-150 ${
                    isActive ? 'bg-slate-100' : 'bg-transparent'
                  }`}
                >
                  <Icon
                    className={`w-[20px] h-[20px] shrink-0 ${isActive ? 'text-navy' : 'text-slate-500'}`}
                    strokeWidth={isActive ? 2.2 : 1.75}
                  />
                </span>
                <span className="mobile-tab-caption whitespace-nowrap truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
