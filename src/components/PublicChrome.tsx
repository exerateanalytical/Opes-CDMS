import {useState, type ReactNode} from 'react';
import {
  BookOpen,
  Building2,
  ClipboardCheck,
  Compass,
  CreditCard,
  FileText,
  HelpCircle,
  Home,
  Info,
  Mail,
  Menu,
  Newspaper,
  QrCode,
  Rocket,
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
  | 'get-started';

interface PublicChromeProps {
  active: PublicShellActiveKey;
  branding?: HospitalBranding;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
  children: ReactNode;
  hideFooter?: boolean;
  hideFooterOnMobile?: boolean;
}

export function PublicChrome({
  active,
  branding = DEFAULT_BRANDING,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
  children,
  hideFooter = false,
  hideFooterOnMobile = false,
}: PublicChromeProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const {t, dir} = useLanguage();

  const go = (path: string) => {
    setMenuOpen(false);
    onNavigate(path);
    window.scrollTo({top: 0, behavior: 'auto'});
  };

  const navItems: Array<{
    key: PublicShellActiveKey;
    label: string;
    path: string;
    icon: typeof Home;
    iconColor: string;
    desktopHideTablet?: boolean;
  }> = [
    {key: 'home', label: t('nav.home'), path: '/', icon: Home, iconColor: 'text-blue-600'},
    {key: 'directory', label: t('nav.forms'), path: '/directory', icon: FileText, iconColor: 'text-indigo-600'},
    {key: 'departments', label: t('nav.departments'), path: '/departments', icon: Building2, iconColor: 'text-teal-600'},
    {key: 'docs', label: 'Docs', path: '/docs', icon: BookOpen, iconColor: 'text-teal-700'},
    {key: 'how-to', label: 'How-To', path: '/how-to', icon: Compass, iconColor: 'text-sky-700'},
    {key: 'blog', label: t('nav.blog'), path: '/blog', icon: Newspaper, iconColor: 'text-amber-600'},
    {key: 'pricing', label: t('nav.pricing'), path: '/pricing', icon: CreditCard, iconColor: 'text-violet-600'},
    {key: 'verify', label: t('nav.verify'), path: '/verify', icon: QrCode, iconColor: 'text-emerald-600'},
    {key: 'about', label: t('nav.about'), path: '/about', icon: Info, iconColor: 'text-sky-600', desktopHideTablet: true},
    {key: 'faq', label: t('nav.faq'), path: '/faq', icon: HelpCircle, iconColor: 'text-amber-600', desktopHideTablet: true},
    {key: 'contact', label: t('nav.contact'), path: '/contact', icon: Mail, iconColor: 'text-emerald-600', desktopHideTablet: true},
  ];

  return (
    <div dir={dir} className="min-h-screen flex flex-col bg-canvas text-slate-900 overflow-x-hidden">
      {/* Top App Bar: Mobile = [Menu] [Logo] ... [Account] | Desktop = [Logo] [Links] [Sign In] */}
      <header className="no-print sticky top-0 z-40 h-14 md:h-16 bg-white border-b border-slate-200 px-3 sm:px-6 lg:px-10 flex items-center justify-between gap-3">
        {/* Left group: hamburger (mobile) behind logo */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 -ms-1 rounded-md text-navy hover:bg-slate-100 shrink-0 cursor-pointer"
            aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => go('/')}
            className="inline-flex items-center gap-2 min-w-0 shrink-0 cursor-pointer"
          >
            {branding.hospitalName === 'OPES CDMS' && !branding.logoDataUrl ? (
              <OpesBrandLockup markSize={28} />
            ) : (
              <>
                <HospitalSeal size={28} src={branding.logoDataUrl} alt={branding.hospitalName} />
                <span className="font-display text-[15px] sm:text-base font-bold tracking-tight text-navy-hover whitespace-nowrap truncate max-w-[195px] sm:max-w-none">
                  {branding.hospitalName}
                </span>
              </>
            )}
          </button>
        </div>

        {/* Center Desktop Nav */}
        <nav className="hidden md:flex items-center gap-4 xl:gap-6 text-sm font-medium text-slate-600" aria-label={t('nav.primaryAria')}>
          {navItems.map((item) => {
            const isActive = active === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => (item.key === 'verify' ? onOpenVerify() : go(item.path))}
                className={`${item.desktopHideTablet ? 'hidden xl:inline-block ' : ''}whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'border-navy text-navy font-semibold'
                    : 'border-transparent hover:border-slate-300 hover:text-navy'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Language Icon/Initials + Account Icon (mobile) | Sign In Button (desktop) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <HeaderLanguageButton />
          <button
            type="button"
            onClick={onOpenLogin}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 -me-1 rounded-md text-navy hover:bg-slate-100 cursor-pointer"
            aria-label={t('nav.accountSignInAria')}
          >
            <UserCircle className="w-6 h-6 text-navy" />
          </button>
          <button
            type="button"
            onClick={() => go('/get-started')}
            className="hidden lg:inline-flex items-center justify-center gap-1.5 rounded-md border border-navy bg-white px-3.5 py-2 text-xs font-semibold text-navy hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Rocket className="w-3.5 h-3.5 text-teal-600" />
            <span>{t('nav.launchHospital')}</span>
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
      </header>

      {/* Mobile Fixed Drawer Menu with Backdrop */}
      {menuOpen && (
        <>
          <div
            className="no-print md:hidden fixed inset-0 top-14 z-40 bg-slate-900/25"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <nav
            aria-label={t('nav.mobileMenuAria')}
            className="no-print md:hidden fixed top-14 inset-x-0 z-50 bg-white border-b border-slate-200 max-h-[calc(100dvh-3.5rem)] overflow-y-auto px-4 py-4 space-y-4"
          >
            <div className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => go(item.path)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-start text-sm transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-slate-50 text-navy font-semibold'
                        : 'text-slate-700 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${item.iconColor}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-1">
              <div className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
                {t('nav.publicServices')}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenVerify();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-start text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <QrCode className="w-4 h-4 shrink-0 text-teal-600" />
                <span>{t('nav.verifyPrintedDoc')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenRoiPortal();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-start text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{t('nav.patientRecordsRoi')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenHospitalBook();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-start text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FileText className="w-4 h-4 shrink-0 text-violet-600" />
                <span>{t('nav.hospitalBookA5')}</span>
              </button>
              <button
                type="button"
                onClick={() => go('/security')}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-start text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 shrink-0 text-indigo-600" />
                <span>{t('nav.securityCompliance')}</span>
              </button>
            </div>

            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={() => go('/get-started')}
                className="w-full h-11 rounded-md border border-navy bg-white text-sm font-semibold text-navy hover:bg-slate-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Rocket className="w-4 h-4 text-teal-600" />
                <span>{t('nav.launchHospitalFree')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenLogin();
                }}
                className="w-full h-11 rounded-md bg-navy text-sm font-semibold text-white hover:bg-navy-hover inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserCircle className="w-4 h-4 text-white" />
                <span>{t('nav.staffSignInLong')}</span>
              </button>
            </div>
          </nav>
        </>
      )}

      {/* Main Content */}
      <main className="flex-1 pb-16 md:pb-0">{children}</main>

      {/* Quiet Institutional Footer */}
      {!hideFooter && (
        <footer className={`no-print bg-white border-t border-slate-200 pb-16 md:pb-0 ${hideFooterOnMobile ? 'hidden md:block' : ''}`}>
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-10 grid grid-cols-2 md:grid-cols-4 gap-8 text-sm">
            <div className="col-span-2 md:col-span-1 space-y-2.5">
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
              <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
                {t('footer.tagline')}
              </p>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-navy">{t('footer.directory')}</div>
              <ul className="space-y-1.5 text-xs text-slate-600">
                <li><button type="button" onClick={() => go('/')} className="hover:text-navy cursor-pointer">{t('nav.home')}</button></li>
                <li><button type="button" onClick={() => go('/directory')} className="hover:text-navy cursor-pointer">{t('footer.clinicalForms')}</button></li>
                <li><button type="button" onClick={() => go('/certificates')} className="hover:text-navy font-medium text-teal-800 cursor-pointer">Certificates</button></li>
                <li><button type="button" onClick={() => go('/departments')} className="hover:text-navy cursor-pointer">{t('nav.departments')}</button></li>
                <li><button type="button" onClick={() => go('/docs')} className="hover:text-navy cursor-pointer">Documentation (12 Chapters)</button></li>
                <li><button type="button" onClick={() => go('/how-to')} className="hover:text-navy cursor-pointer">How-To Playbooks (16 SOPs)</button></li>
                <li><button type="button" onClick={() => go('/blog')} className="hover:text-navy cursor-pointer">{t('footer.blogGuides')}</button></li>
                <li><button type="button" onClick={() => go('/about')} className="hover:text-navy cursor-pointer">{t('footer.aboutUs')}</button></li>
                <li><button type="button" onClick={() => go('/faq')} className="hover:text-navy cursor-pointer">{t('nav.faq')}</button></li>
              </ul>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-navy">{t('nav.publicServices')}</div>
              <ul className="space-y-1.5 text-xs text-slate-600">
                <li><button type="button" onClick={() => go('/get-started')} className="hover:text-navy font-medium cursor-pointer">{t('footer.launchWorkspace')}</button></li>
                <li><button type="button" onClick={() => go('/pricing')} className="hover:text-navy cursor-pointer">{t('footer.plansPricing')}</button></li>
                <li><button type="button" onClick={onOpenVerify} className="hover:text-navy cursor-pointer">{t('nav.verifyPrintedDoc')}</button></li>
                <li><button type="button" onClick={onOpenRoiPortal} className="hover:text-navy cursor-pointer">{t('nav.patientRecordsRequest')}</button></li>
                <li><button type="button" onClick={onOpenHospitalBook} className="hover:text-navy cursor-pointer">{t('nav.hospitalBookA5')}</button></li>
                <li><button type="button" onClick={() => go('/contact')} className="hover:text-navy cursor-pointer">{t('footer.contactTeam')}</button></li>
                <li><button type="button" onClick={onOpenLogin} className="hover:text-navy cursor-pointer">{t('nav.signIn')}</button></li>
              </ul>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-navy">{t('footer.governance')}</div>
              <ul className="space-y-1.5 text-xs text-slate-600">
                <li><button type="button" onClick={() => go('/security')} className="hover:text-navy cursor-pointer">{t('nav.securityCompliance')}</button></li>
                <li><button type="button" onClick={() => go('/privacy')} className="hover:text-navy cursor-pointer">{t('footer.privacyPolicy')}</button></li>
                <li><button type="button" onClick={() => go('/terms')} className="hover:text-navy cursor-pointer">{t('footer.termsOfService')}</button></li>
                <li><a href="/sitemap.xml" className="hover:text-navy">{t('footer.xmlSitemap')}</a></li>
                <li><a href="/llms.txt" className="hover:text-navy">{t('footer.llmIndex')}</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-slate-100 py-4 px-4 sm:px-6 lg:px-10 text-xs text-slate-500 max-w-[1240px] mx-auto flex flex-col sm:flex-row justify-between gap-2">
            <span>© {new Date().getFullYear()} {branding.hospitalName}</span>
            <span>{t('footer.poweredBy')}</span>
          </div>
        </footer>
      )}

      {/* Native Mobile Bottom Tab Bar — EXACTLY 4 buttons */}
      <nav
        aria-label={t('nav.mobileQuickAria')}
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-4 pb-[env(safe-area-inset-bottom)]"
      >
        {[
          {key: 'home' as const, label: t('nav.home'), icon: Home, activeColor: 'text-blue-600', onClick: () => go('/')},
          {key: 'directory' as const, label: t('nav.forms'), icon: FileText, activeColor: 'text-indigo-600', onClick: () => go('/directory')},
          {key: 'departments' as const, label: t('nav.deptsShort'), icon: Building2, activeColor: 'text-teal-600', onClick: () => go('/departments')},
          {key: 'verify' as const, label: t('nav.verify'), icon: QrCode, activeColor: 'text-emerald-600', onClick: onOpenVerify},
        ].map((tab) => {
          const isActive = active === tab.key;
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={tab.onClick}
              className={`relative h-14 flex flex-col items-center justify-center gap-1 text-xs transition-colors cursor-pointer ${
                isActive ? 'text-navy font-semibold' : 'text-slate-500 font-medium'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 inset-x-4 h-0.5 bg-navy" aria-hidden="true" />
              )}
              <Icon className={`w-5 h-5 shrink-0 ${isActive ? tab.activeColor : 'text-slate-500'}`} />
              <span className="leading-none">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
