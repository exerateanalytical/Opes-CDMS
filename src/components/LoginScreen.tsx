import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useEffect, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ClipboardCheck,
  Code2,
  Database,
  Eye,
  EyeOff,
  FlaskConical,
  HeartPulse,
  KeyRound,
  Laptop,
  Lock,
  Play,
  ServerCog,
  ShieldCheck,
  Stethoscope,
  UserCog,
  Wifi,
  WifiOff,
} from 'lucide-react';
import clinicalBackdropUrl from '../assets/images/opes_login_clinical_backdrop_1798534073293.jpg';
import {DEFAULT_BRANDING, type HospitalBranding} from '../shared/types.ts';
import {HospitalSeal} from './HospitalSeal.tsx';
import {OpesBrandLockup, OpesOfficialSeal} from './OpesBrandMark.tsx';

export type DemoRoleKey =
  | 'ADMIN'
  | 'PHYSICIAN'
  | 'NURSE'
  | 'EXECUTIVE'
  | 'PRINCIPAL_INVESTIGATOR'
  | 'CRA_MONITOR'
  | 'DATA_MANAGER'
  | 'REGULATORY_INSPECTOR'
  | 'API_DEVELOPER';

export interface MfaChallengeState {
  challengeToken: string;
  profilePreview: {displayName: string; email: string; staffId: string; role: string};
}

interface LoginScreenProps {
  onStaffSignIn?: (identifier: string, password: string) => Promise<MfaChallengeState | void>;
  onStaffMfaVerify?: (challengeToken: string, code: string) => Promise<void>;
  onStaffPinSignIn?: (identifier: string, pin: string) => Promise<void>;
  onDemoSignIn?: (role: DemoRoleKey, targetRoute?: 'admin-panel') => Promise<void>;
  onOpenVerify: () => void;
  onOpenHospitalBook?: () => void;
  onBackHome?: () => void;
  onOpenRoiPortal?: () => void;
  onOpenPatientPortal?: () => void;
  onOpenDesktopApp?: () => void;
  onReplaySplash?: () => void;
  authError?: string | null;
  branding?: HospitalBranding;
  totalTemplates?: number;
  totalDepartments?: number;
}

const DEMO_CARDS: Array<{
  role: DemoRoleKey;
  label: string;
  sub: string;
  category: 'HOSPITAL_CDMS' | 'RESEARCH_AND_API';
  icon: typeof ShieldCheck;
  color: string;
}> = [
  {role: 'ADMIN', label: 'Hospital Admin', sub: 'STF-101 · Full CDMS', category: 'HOSPITAL_CDMS', icon: ShieldCheck, color: 'text-navy'},
  {role: 'PHYSICIAN', label: 'Doctor', sub: 'STF-104 · Clinical', category: 'HOSPITAL_CDMS', icon: Stethoscope, color: 'text-navy'},
  {role: 'NURSE', label: 'Ward Nurse', sub: 'STF-208 · Bedside', category: 'HOSPITAL_CDMS', icon: HeartPulse, color: 'text-teal-clinical'},
  {role: 'EXECUTIVE', label: 'Medical Director', sub: 'STF-102 · HIM Lead', category: 'HOSPITAL_CDMS', icon: UserCog, color: 'text-navy'},
  {role: 'PRINCIPAL_INVESTIGATOR', label: 'Principal Investigator', sub: 'RES-301 · EDC & Sign-Off', category: 'RESEARCH_AND_API', icon: FlaskConical, color: 'text-teal-clinical'},
  {role: 'CRA_MONITOR', label: 'CRA / eTMF QA Monitor', sub: 'RES-302 · Gap Audit', category: 'RESEARCH_AND_API', icon: ClipboardCheck, color: 'text-teal-clinical'},
  {role: 'DATA_MANAGER', label: 'Clinical Data Manager', sub: 'RES-303 · EDC & CDISC', category: 'RESEARCH_AND_API', icon: Database, color: 'text-navy'},
  {role: 'REGULATORY_INSPECTOR', label: 'Regulatory Inspector', sub: 'INS-401 · Read-Only Audit', category: 'RESEARCH_AND_API', icon: Eye, color: 'text-navy'},
  {role: 'API_DEVELOPER', label: 'EMR / IHIS API Dev', sub: 'DEV-501 · Forms API', category: 'RESEARCH_AND_API', icon: Code2, color: 'text-navy'},
];

const DEFAULT_SYNC_ENDPOINT = 'https://opescdms.com';

export function LoginScreen({
  onStaffSignIn,
  onStaffMfaVerify,
  onStaffPinSignIn,
  onDemoSignIn,
  onOpenVerify,
  onBackHome,
  onOpenRoiPortal,
  onOpenPatientPortal,
  onOpenDesktopApp,
  onReplaySplash,
  authError,
  branding = DEFAULT_BRANDING,
  totalTemplates = 1446,
  totalDepartments = 31,
}: LoginScreenProps) {
  const {t} = useLanguage();
  const [signingIn, setSigningIn] = useState(false);
  const [demoBusyRole, setDemoBusyRole] = useState<DemoRoleKey | null>(null);
  const [showAllDemos, setShowAllDemos] = useState(false);
  const [loginMode, setLoginMode] = useState<'password' | 'pin'>('password');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pin, setPin] = useState('');
  const [mfaChallenge, setMfaChallenge] = useState<MfaChallengeState | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [enabledDemoRoles, setEnabledDemoRoles] = useState<DemoRoleKey[]>([
    'ADMIN',
    'PHYSICIAN',
    'NURSE',
    'EXECUTIVE',
    'PRINCIPAL_INVESTIGATOR',
    'CRA_MONITOR',
    'DATA_MANAGER',
    'REGULATORY_INSPECTOR',
    'API_DEVELOPER',
  ]);
  const [ssoProviders, setSsoProviders] = useState<Array<{code: string; name: string; protocol: string}>>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/auth/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {demoLoginAllowed?: boolean; enabledDemoAccounts?: Array<{role: DemoRoleKey}>} | null) => {
        if (!active || !data) return;
        if (data.demoLoginAllowed === false) {
          setEnabledDemoRoles([]);
        } else if (Array.isArray(data.enabledDemoAccounts)) {
          setEnabledDemoRoles(data.enabledDemoAccounts.map((a) => a.role));
        }
      })
      .catch(() => {});
    fetch('/api/v1/auth/sso/providers/public')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {providers?: Array<{code: string; name: string; protocol: string}>} | null) => {
        if (active && Array.isArray(data?.providers)) {
          setSsoProviders(data.providers);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleDemoClick = async (role: DemoRoleKey, targetRoute?: 'admin-panel') => {
    if (!onDemoSignIn || signingIn || demoBusyRole) return;
    setDemoBusyRole(role);
    setLocalError(null);
    try {
      await onDemoSignIn(role, targetRoute);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to start demo session.');
    } finally {
      setDemoBusyRole(null);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onStaffSignIn) return;
    if (!identifier.trim() || !password) {
      setLocalError('Enter your username, Staff ID, or email and password.');
      return;
    }
    setSigningIn(true);
    setLocalError(null);
    try {
      const challenge = await onStaffSignIn(identifier.trim(), password);
      if (challenge && challenge.challengeToken) {
        setMfaChallenge(challenge);
        setMfaCode('');
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onStaffMfaVerify || !mfaChallenge) return;
    if (mfaCode.trim().length < 6) {
      setLocalError('Enter your 6-digit authenticator code or recovery code.');
      return;
    }
    setSigningIn(true);
    setLocalError(null);
    try {
      await onStaffMfaVerify(mfaChallenge.challengeToken, mfaCode.trim());
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Invalid authenticator code.');
    } finally {
      setSigningIn(false);
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onStaffPinSignIn) return;
    const cleanPin = pin.trim();
    if (!identifier.trim()) {
      setLocalError('Enter your username, Staff ID, or email.');
      return;
    }
    if (!/^\d{4,6}$/.test(cleanPin)) {
      setLocalError('Enter a valid 4 to 6 digit PIN.');
      return;
    }
    setSigningIn(true);
    setLocalError(null);
    try {
      await onStaffPinSignIn(identifier.trim(), cleanPin);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Invalid Staff ID or PIN.');
    } finally {
      setSigningIn(false);
    }
  };

  const visibleDemoCards = DEMO_CARDS.filter((d) => enabledDemoRoles.includes(d.role));
  const isDefaultBrand = branding.hospitalName === 'OPES CDMS' && !branding.logoDataUrl;

  return (
    <div className="public-glass-shell min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Institutional Brand & Architecture Panel */}
      <aside className="relative hidden lg:flex lg:col-span-5 xl:col-span-6 flex-col justify-between bg-[#0B2239] text-white overflow-hidden">
        {!backdropFailed && (
          <img
            src={clinicalBackdropUrl}
            alt="Modern clinical documentation workspace"
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
        )}
        {/* Measured scrim ensuring high WCAG AA+ contrast for editorial copy */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#0B2239]/85 via-[#0B2239]/75 to-[#0B2239]/95"
        />

        {/* Top Lockup */}
        <div className="relative z-10 flex items-center justify-between gap-6 px-10 xl:px-14 pt-9">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline"
          >
            {isDefaultBrand ? (
              <OpesBrandLockup markSize={34} inverted />
            ) : (
              <>
                <HospitalSeal size={34} src={branding.logoDataUrl} alt={branding.hospitalName} />
                <span className="font-display text-lg font-bold tracking-tight text-white">
                  {branding.hospitalName}
                </span>
              </>
            )}
          </button>
          {onReplaySplash && (
            <button
              type="button"
              onClick={onReplaySplash}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Preview splash</span>
            </button>
          )}
        </div>

        {/* Center Editorial Value Statement */}
        <div className="relative z-10 px-10 xl:px-14 my-auto py-12 max-w-xl">
          <h2 className="font-display text-3xl xl:text-4xl font-bold tracking-tight text-white leading-[1.15]">
            Clinical documentation, ready online and off the grid.
          </h2>
          <p className="mt-4 text-sm xl:text-base text-slate-200/90 leading-relaxed max-w-md">
            Structured hospital forms, cryptographic e-signatures, QR verification, and
            tamper-evident audit history built for continuous bedside care.
          </p>

          {/* Clean unboxed metrics line (zero pills) */}
          <dl className="mt-10 grid grid-cols-3 gap-6 border-t border-white/15 pt-7">
            <div>
              <dt className="text-xs text-slate-300">Clinical forms</dt>
              <dd className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                {totalTemplates.toLocaleString()}+
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-300">Departments</dt>
              <dd className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                {totalDepartments}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-300">Languages</dt>
              <dd className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                20
              </dd>
            </div>
          </dl>
        </div>

        {/* Quiet Sync Endpoint & Network Footer */}
        <div className="relative z-10 px-10 xl:px-14 pb-9 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
          <div className="min-w-0">
            <span className="text-slate-300">Powered by <strong className="font-semibold text-white">OPES Health Systems</strong></span>
            <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
            <span className="font-mono text-slate-200">{DEFAULT_SYNC_ENDPOINT}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-slate-200">
            {isOnline ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-[#5FD1C4]" aria-hidden="true" />
                <span>Online</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
                <span>Offline</span>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* Right Sign-In Column */}
      <div className="lg:col-span-7 xl:col-span-6 flex flex-col min-h-screen bg-white">
        {/* Compact Top Bar */}
        <header className="h-16 px-6 sm:px-10 flex items-center justify-between gap-6 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex items-center gap-2 min-w-0 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isDefaultBrand ? (
                  <OpesBrandLockup markSize={28} />
                ) : (
                  <>
                    <HospitalSeal size={28} src={branding.logoDataUrl} alt={branding.hospitalName} />
                    <span className="font-display text-base font-bold tracking-tight text-navy truncate">
                      {branding.hospitalName}
                    </span>
                  </>
                )}
              </button>
            </div>
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="hidden lg:inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to home</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-5 shrink-0">
            {onOpenDesktopApp && (
              <button
                type="button"
                onClick={onOpenDesktopApp}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy hover:text-teal-clinical transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Laptop className="w-3.5 h-3.5" />
                <span>Desktop App</span>
              </button>
            )}
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="lg:hidden inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-navy whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Home</span>
              </button>
            )}
          </div>
        </header>

        {/* Centered Auth Form Container */}
        <main className="flex-1 flex items-center justify-center px-6 sm:px-10 py-8 sm:py-12">
          <div className="w-full max-w-[440px] space-y-6">
            {/* Seal + Heading */}
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                {isDefaultBrand ? (
                  <OpesOfficialSeal size={52} />
                ) : (
                  <HospitalSeal size={48} src={branding.logoDataUrl} alt={`${branding.hospitalName} seal`} />
                )}
                <div className="text-xs text-slate-500">
                  <div className="font-semibold text-navy">{branding.hospitalName}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                    opescdms.com
                  </div>
                </div>
              </div>

              <div>
                <h1 className="font-display text-2xl sm:text-[28px] font-bold text-navy tracking-tight leading-tight">
                  {mfaChallenge ? 'Verify your identity' : t('wsx.loginTitle')}
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  {mfaChallenge
                    ? `Enter the 6-digit authenticator code for ${mfaChallenge.profilePreview.displayName}.`
                    : t('wsx.loginSubtitle')}
                </p>
              </div>
            </div>

            {!isOnline && (
              <div className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-slate-700" />
                <span>
                  Offline mode detected. Local forms remain accessible on OPES Desktop and will sync to opescdms.com once reconnected.
                </span>
              </div>
            )}

            {(authError || localError) && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-slate-700" />
                <span>{localError || authError}</span>
              </div>
            )}

            {mfaChallenge ? (
              <form onSubmit={(e) => void handleMfaSubmit(e)} className="space-y-4">
                <div>
                  <label htmlFor="login-mfa-code" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Authenticator or recovery code
                  </label>
                  <input
                    id="login-mfa-code"
                    type="text"
                    autoComplete="one-time-code"
                    autoFocus
                    required
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="123456"
                    className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-center font-mono text-lg tracking-[0.25em] text-slate-900 tabular-nums focus:border-navy focus:ring-2 focus:ring-navy/15 focus:outline-none transition"
                  />
                </div>
                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-md bg-navy px-4 text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{signingIn ? 'Verifying…' : 'Verify and sign in'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMfaChallenge(null);
                    setMfaCode('');
                    setLocalError(null);
                  }}
                  className="w-full py-1 text-xs font-medium text-slate-500 hover:text-navy transition-colors cursor-pointer"
                >
                  Use a different account
                </button>
              </form>
            ) : (
              <>
                {/* Segmented Password / Ward PIN switcher */}
                <div
                  role="tablist"
                  aria-label="Sign-in method"
                  className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={loginMode === 'password'}
                    onClick={() => {
                      setLoginMode('password');
                      setLocalError(null);
                    }}
                    className={`h-9 rounded-md inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      loginMode === 'password'
                        ? 'bg-white text-navy shadow-sm'
                        : 'text-slate-600 hover:text-navy'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Password</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={loginMode === 'pin'}
                    onClick={() => {
                      setLoginMode('pin');
                      setLocalError(null);
                    }}
                    className={`h-9 rounded-md inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      loginMode === 'pin'
                        ? 'bg-white text-navy shadow-sm'
                        : 'text-slate-600 hover:text-navy'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Ward PIN</span>
                  </button>
                </div>

                {loginMode === 'password' ? (
                  <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-4">
                    <div>
                      <label htmlFor="login-identifier" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Username, Staff ID, or email
                      </label>
                      <input
                        id="login-identifier"
                        type="text"
                        autoComplete="username"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="dr.mensah or STF-104"
                        className="w-full h-11 rounded-md border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:ring-2 focus:ring-navy/15 focus:outline-none transition"
                      />
                    </div>
                    <div>
                      <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full h-11 rounded-md border border-slate-300 bg-white pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:ring-2 focus:ring-navy/15 focus:outline-none transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-0 top-0 h-11 w-11 inline-flex items-center justify-center text-slate-400 hover:text-navy transition-colors cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={signingIn}
                      className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-md bg-navy px-4 text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>{signingIn ? 'Signing in…' : t('wsx.loginSignIn')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                ) : (
                  <form onSubmit={(e) => void handlePinSubmit(e)} className="space-y-4">
                    <div>
                      <label htmlFor="login-pin-identifier" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Username, Staff ID, or email
                      </label>
                      <input
                        id="login-pin-identifier"
                        type="text"
                        autoComplete="username"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="nurse.ada or STF-208"
                        className="w-full h-11 rounded-md border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:ring-2 focus:ring-navy/15 focus:outline-none transition"
                      />
                    </div>
                    <div>
                      <label htmlFor="login-pin" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Ward PIN (4–6 digits)
                      </label>
                      <input
                        id="login-pin"
                        type="password"
                        inputMode="numeric"
                        pattern="\d{4,6}"
                        maxLength={6}
                        autoComplete="one-time-code"
                        required
                        value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="••••"
                        className="w-full h-11 rounded-md border border-slate-300 bg-white px-3.5 text-center font-mono text-lg tracking-[0.35em] text-slate-900 placeholder:text-slate-400 tabular-nums focus:border-navy focus:ring-2 focus:ring-navy/15 focus:outline-none transition"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={signingIn}
                      className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-md bg-navy px-4 text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>{signingIn ? 'Verifying PIN…' : 'Sign in with PIN'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                )}

                {ssoProviders.length > 0 && (
                  <div className="pt-5 border-t border-slate-100 space-y-2.5">
                    <div className="text-xs font-semibold text-slate-600">
                      Single Sign-On
                    </div>
                    <div className="space-y-2">
                      {ssoProviders.map((idp) => (
                        <button
                          key={idp.code}
                          type="button"
                          onClick={async () => {
                            setLocalError(null);
                            try {
                              const res = await fetch(`/api/v1/auth/sso/${encodeURIComponent(idp.code)}/start`);
                              const data = (await res.json()) as {authorizationUrl?: string; error?: string};
                              if (!res.ok || !data.authorizationUrl) {
                                setLocalError(data.error || 'Unable to launch SSO sign-in.');
                                return;
                              }
                              window.location.assign(data.authorizationUrl);
                            } catch {
                              setLocalError('Failed to contact hospital SSO provider.');
                            }
                          }}
                          className="w-full h-10 rounded-md border border-slate-300 bg-white hover:border-navy px-3.5 flex items-center justify-between text-xs font-semibold text-navy transition-colors cursor-pointer"
                        >
                          <span className="truncate">Continue with {idp.name}</span>
                          <span className="font-mono text-[11px] text-slate-500 shrink-0 ml-2">
                            {idp.protocol}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {onDemoSignIn && visibleDemoCards.length > 0 && (
                  <div className="pt-5 border-t border-slate-100 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-600">
                        Quick demo access
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAllDemos((v) => !v)}
                        aria-expanded={showAllDemos}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-clinical hover:text-navy transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>{showAllDemos ? 'Hide roles' : `All ${visibleDemoCards.length} roles`}</span>
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${showAllDemos ? 'rotate-180' : ''}`} />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {(['PHYSICIAN', 'NURSE', 'ADMIN'] as DemoRoleKey[])
                        .filter((role) => visibleDemoCards.some((d) => d.role === role))
                        .map((role) => {
                          const demo = visibleDemoCards.find((d) => d.role === role)!;
                          const Icon = demo.icon;
                          const busy = demoBusyRole === demo.role;
                          return (
                            <button
                              key={demo.role}
                              type="button"
                              disabled={signingIn || demoBusyRole !== null}
                              onClick={() => void handleDemoClick(demo.role)}
                              className="h-10 bg-slate-50 border border-slate-200 hover:border-navy hover:bg-white rounded-md px-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-navy transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                            >
                              <Icon className={`w-3.5 h-3.5 shrink-0 ${demo.color}`} />
                              <span className="truncate">
                                {busy ? 'Opening…' : demo.role === 'ADMIN' ? 'Admin' : demo.label}
                              </span>
                            </button>
                          );
                        })}
                    </div>

                    {showAllDemos && (
                      <div className="pt-3 space-y-3 border-t border-slate-100">
                        {enabledDemoRoles.includes('ADMIN') && (
                          <button
                            type="button"
                            disabled={signingIn || demoBusyRole !== null}
                            onClick={() => void handleDemoClick('ADMIN', 'admin-panel')}
                            className="w-full bg-slate-50 border border-slate-200 hover:border-navy rounded-md px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <ServerCog className="w-4 h-4 shrink-0 text-navy" />
                              <span className="min-w-0">
                                <span className="block text-xs font-semibold text-navy truncate">
                                  {demoBusyRole === 'ADMIN' ? 'Opening Admin Panel…' : 'Platform Admin Console'}
                                </span>
                                <span className="block text-[11px] font-mono text-slate-500 truncate">
                                  STF-101 · Users, Flags, Licenses &amp; CMS
                                </span>
                              </span>
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0 text-navy" />
                          </button>
                        )}

                        {visibleDemoCards.some((d) => d.category === 'HOSPITAL_CDMS') && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-semibold text-slate-500">
                              Clinical roles
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {visibleDemoCards
                                .filter((d) => d.category === 'HOSPITAL_CDMS')
                                .map((demo) => {
                                  const Icon = demo.icon;
                                  const busy = demoBusyRole === demo.role;
                                  return (
                                    <button
                                      key={demo.role}
                                      type="button"
                                      disabled={signingIn || demoBusyRole !== null}
                                      onClick={() => void handleDemoClick(demo.role)}
                                      className="bg-white border border-slate-200 hover:border-navy rounded-md px-2.5 py-2 flex items-center gap-2 text-left transition-colors disabled:opacity-50 cursor-pointer"
                                    >
                                      <Icon className={`w-3.5 h-3.5 shrink-0 ${demo.color}`} />
                                      <span className="min-w-0">
                                        <span className="block text-xs font-semibold text-navy truncate">
                                          {busy ? 'Signing in…' : demo.label}
                                        </span>
                                        <span className="block text-[11px] font-mono text-slate-500 truncate">
                                          {demo.sub}
                                        </span>
                                      </span>
                                    </button>
                                  );
                                })}
                            </div>
                          </div>
                        )}

                        {visibleDemoCards.some((d) => d.category === 'RESEARCH_AND_API') && (
                          <div className="space-y-1.5 pt-2 border-t border-slate-100">
                            <div className="text-[11px] font-semibold text-slate-500">
                              Research EDC, eTMF &amp; API
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {visibleDemoCards
                                .filter((d) => d.category === 'RESEARCH_AND_API')
                                .map((demo) => {
                                  const Icon = demo.icon;
                                  const busy = demoBusyRole === demo.role;
                                  return (
                                    <button
                                      key={demo.role}
                                      type="button"
                                      disabled={signingIn || demoBusyRole !== null}
                                      onClick={() => void handleDemoClick(demo.role)}
                                      className="bg-white border border-slate-200 hover:border-navy rounded-md px-2.5 py-2 flex items-center gap-2 text-left transition-colors disabled:opacity-50 cursor-pointer"
                                    >
                                      <Icon className={`w-3.5 h-3.5 shrink-0 ${demo.color}`} />
                                      <span className="min-w-0">
                                        <span className="block text-xs font-semibold text-navy truncate">
                                          {busy ? 'Signing in…' : demo.label}
                                        </span>
                                        <span className="block text-[11px] font-mono text-slate-500 truncate">
                                          {demo.sub}
                                        </span>
                                      </span>
                                    </button>
                                  );
                                })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Utility Footer Links */}
            <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
              <button
                type="button"
                onClick={onOpenVerify}
                className="hover:text-navy hover:underline transition-colors cursor-pointer whitespace-nowrap"
              >
                Verify document
              </button>
              {onOpenPatientPortal && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={onOpenPatientPortal}
                    className="hover:text-navy hover:underline transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Patient portal
                  </button>
                </>
              )}
              {onOpenRoiPortal && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={onOpenRoiPortal}
                    className="hover:text-navy hover:underline transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Records request
                  </button>
                </>
              )}
              {onOpenDesktopApp && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={onOpenDesktopApp}
                    className="hover:text-navy hover:underline transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Download desktop app
                  </button>
                </>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
