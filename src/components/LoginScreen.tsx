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
}> = [
  {role: 'ADMIN', label: 'Hospital Admin', sub: 'STF-101 · Full CDMS', category: 'HOSPITAL_CDMS', icon: ShieldCheck},
  {role: 'PHYSICIAN', label: 'Doctor', sub: 'STF-104 · Clinical', category: 'HOSPITAL_CDMS', icon: Stethoscope},
  {role: 'NURSE', label: 'Ward Nurse', sub: 'STF-208 · Bedside', category: 'HOSPITAL_CDMS', icon: HeartPulse},
  {role: 'EXECUTIVE', label: 'Medical Director', sub: 'STF-102 · HIM Lead', category: 'HOSPITAL_CDMS', icon: UserCog},
  {role: 'PRINCIPAL_INVESTIGATOR', label: 'Principal Investigator', sub: 'RES-301 · EDC & Sign-Off', category: 'RESEARCH_AND_API', icon: FlaskConical},
  {role: 'CRA_MONITOR', label: 'CRA / eTMF QA Monitor', sub: 'RES-302 · Gap Audit', category: 'RESEARCH_AND_API', icon: ClipboardCheck},
  {role: 'DATA_MANAGER', label: 'Clinical Data Manager', sub: 'RES-303 · EDC & CDISC', category: 'RESEARCH_AND_API', icon: Database},
  {role: 'REGULATORY_INSPECTOR', label: 'Regulatory Inspector', sub: 'INS-401 · Read-Only Audit', category: 'RESEARCH_AND_API', icon: Eye},
  {role: 'API_DEVELOPER', label: 'EMR / IHIS API Dev', sub: 'DEV-501 · Forms API', category: 'RESEARCH_AND_API', icon: Code2},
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
  totalTemplates = 1560,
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
    <div className="public-glass-shell font-sans min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white text-[#172B4D]">
      {/* Left Institutional Brand Panel — flat solid navy, zero glow, animating ECG pulse line */}
      <aside className="relative hidden lg:flex lg:col-span-5 xl:col-span-6 flex-col justify-between bg-[#073656] text-white border-r border-white/15 overflow-hidden">
        {/* Top Lockup */}
        <div className="flex items-center justify-between gap-6 px-10 xl:px-14 pt-8 pb-5 border-b border-white/15">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {isDefaultBrand ? (
              <OpesBrandLockup markSize={34} inverted />
            ) : (
              <>
                <HospitalSeal size={34} src={branding.logoDataUrl} alt={branding.hospitalName} />
                <span className="font-sans text-[18px] font-bold tracking-tight text-white">
                  {branding.hospitalName}
                </span>
              </>
            )}
          </button>
          {onReplaySplash && (
            <button
              type="button"
              onClick={onReplaySplash}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#C3D2E0] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 stroke-[1.75]" fill="none" />
              <span>Preview splash</span>
            </button>
          )}
        </div>

        {/* Center Editorial Value Statement + Animating ECG Pulse Line */}
        <div className="px-10 xl:px-14 my-auto py-12 max-w-xl w-full">
          <h2 className="font-sans text-[32px] xl:text-[38px] font-extrabold tracking-[-0.02em] text-white leading-[1.12]">
            Clinical documentation, ready online and off the grid.
          </h2>
          <p className="mt-4 text-[16px] xl:text-[18px] text-[#C3D2E0] leading-[1.55] max-w-lg">
            Structured hospital forms, cryptographic e-signatures, QR verification, and
            tamper-evident audit history built for continuous bedside care.
          </p>

          {/* Animating horizontal ECG pulse line (zero glow, flat crisp stroke) */}
          <div className="mt-9 mb-7 w-full h-12 flex items-center" aria-hidden="true">
            <svg
              viewBox="0 0 640 48"
              width="640"
              height="48"
              fill="none"
              className="w-full h-12 block overflow-visible"
            >
              <path
                d="M0 26 H178 L190 19 L200 26 H228 L237 35 L250 5 L263 43 L274 26 H308 L322 18 L336 26 H640"
                stroke="rgba(255, 255, 255, 0.24)"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              <path
                className="ecg-pulse-runner"
                d="M0 26 H178 L190 19 L200 26 H228 L237 35 L250 5 L263 43 L274 26 H308 L322 18 L336 26 H640"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          </div>

          {/* Clean unboxed metrics line (zero pills) */}
          <dl className="grid grid-cols-3 gap-6">
            <div>
              <dt className="text-[13px] text-[#C3D2E0]">Clinical forms</dt>
              <dd className="mt-1 font-sans text-[28px] font-bold text-white tabular-nums leading-tight">
                {totalTemplates.toLocaleString()}+
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-[#C3D2E0]">Departments</dt>
              <dd className="mt-1 font-sans text-[28px] font-bold text-white tabular-nums leading-tight">
                {totalDepartments}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-[#C3D2E0]">Languages</dt>
              <dd className="mt-1 font-sans text-[28px] font-bold text-white tabular-nums leading-tight">
                20
              </dd>
            </div>
          </dl>
        </div>

        {/* Quiet Sync Endpoint & Network Footer */}
        <div className="px-10 xl:px-14 pb-8 pt-5 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#C3D2E0]">
          <div className="min-w-0">
            <span>
              Powered by <strong className="font-semibold text-white">OPES Health Systems</strong>
            </span>
            <span aria-hidden="true" className="mx-2 text-white/35">·</span>
            <span className="font-mono text-white/90">{DEFAULT_SYNC_ENDPOINT}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-white/90">
            {isOnline ? (
              <>
                <Wifi className="w-4 h-4 stroke-[1.75] text-white/85" fill="none" aria-hidden="true" />
                <span>Online</span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 stroke-[1.75] text-white/70" fill="none" aria-hidden="true" />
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
                className="hidden lg:inline-flex items-center gap-1.5 text-[14px] font-medium text-[#526174] hover:text-[#073656] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 stroke-[1.75]" fill="none" />
                <span>Back to home</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-5 shrink-0">
            {onOpenDesktopApp && (
              <button
                type="button"
                onClick={onOpenDesktopApp}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#073656] hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Laptop className="w-4 h-4 stroke-[1.75] text-[#526174]" fill="none" />
                <span>Desktop App</span>
              </button>
            )}
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="lg:hidden inline-flex items-center gap-1.5 text-[13px] font-medium text-[#526174] hover:text-[#073656] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 stroke-[1.75]" fill="none" />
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
                <div className="text-[13px] text-[#526174]">
                  <div className="font-semibold text-[#073656]">{branding.hospitalName}</div>
                  <div className="mt-0.5 font-mono text-[12px] text-[#526174]">
                    opescdms.com
                  </div>
                </div>
              </div>

              <div>
                <h1 className="font-sans text-[28px] font-bold text-[#073656] tracking-[-0.015em] leading-[1.2]">
                  {mfaChallenge ? 'Verify your identity' : t('wsx.loginTitle')}
                </h1>
                <p className="mt-1.5 text-[14px] text-[#526174] leading-[1.5]">
                  {mfaChallenge
                    ? `Enter the 6-digit authenticator code for ${mfaChallenge.profilePreview.displayName}.`
                    : t('wsx.loginSubtitle')}
                </p>
              </div>
            </div>

            {!isOnline && (
              <div className="flex items-start gap-2.5 rounded-md border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-[13px] text-[#172B4D]">
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5 stroke-[1.75] text-[#526174]" fill="none" />
                <span>
                  Offline mode detected. Local forms remain accessible on OPES Desktop and will sync to opescdms.com once reconnected.
                </span>
              </div>
            )}

            {(authError || localError) && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-md border border-red-300 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-900"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 stroke-[1.75] text-red-800" fill="none" />
                <span>{localError || authError}</span>
              </div>
            )}

            {mfaChallenge ? (
              <form onSubmit={(e) => void handleMfaSubmit(e)} className="space-y-4">
                <div>
                  <label htmlFor="login-mfa-code" className="block text-[13px] font-semibold text-[#172B4D] mb-1.5">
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
                    className="w-full h-12 rounded-md border border-slate-300 bg-white px-3.5 text-center font-mono text-[18px] tracking-[0.25em] text-[#172B4D] tabular-nums focus:border-[#073656] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1664d4]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-md bg-[#073656] px-4 text-[15px] font-semibold text-white hover:bg-[#0B3F63] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4 stroke-[1.75]" fill="none" />
                  <span>{signingIn ? 'Verifying…' : 'Verify and sign in'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMfaChallenge(null);
                    setMfaCode('');
                    setLocalError(null);
                  }}
                  className="w-full py-1 text-[13px] font-medium text-[#526174] hover:text-[#073656] transition-colors cursor-pointer"
                >
                  Use a different account
                </button>
              </form>
            ) : (
              <>
                {/* Segmented Password / Ward PIN switcher — crisp flat hairline, zero glow/shadow */}
                <div
                  role="tablist"
                  aria-label="Sign-in method"
                  className="grid grid-cols-2 gap-1 p-1 bg-[#F3F5F7] border border-[#D9E0E7] rounded-md"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={loginMode === 'password'}
                    onClick={() => {
                      setLoginMode('password');
                      setLocalError(null);
                    }}
                    className={`h-9 rounded-[5px] inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      loginMode === 'password'
                        ? 'bg-white text-[#073656] border border-[#D9E0E7]'
                        : 'text-[#526174] hover:text-[#073656] border border-transparent'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5 stroke-[1.75]" fill="none" />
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
                    className={`h-9 rounded-[5px] inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      loginMode === 'pin'
                        ? 'bg-white text-[#073656] border border-[#D9E0E7]'
                        : 'text-[#526174] hover:text-[#073656] border border-transparent'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5 stroke-[1.75]" fill="none" />
                    <span>Ward PIN</span>
                  </button>
                </div>

                {loginMode === 'password' ? (
                  <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-4">
                    <div>
                      <label htmlFor="login-identifier" className="block text-[13px] font-semibold text-[#172B4D] mb-1.5">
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
                        className="w-full h-12 rounded-md border border-[#C2CCD6] bg-white px-3.5 text-[16px] text-[#172B4D] placeholder:text-[#7A8798] focus:border-[#073656] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1664d4]"
                      />
                    </div>
                    <div>
                      <label htmlFor="login-password" className="block text-[13px] font-semibold text-[#172B4D] mb-1.5">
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
                          className="w-full h-12 rounded-md border border-[#C2CCD6] bg-white pl-3.5 pr-11 text-[16px] text-[#172B4D] placeholder:text-[#7A8798] focus:border-[#073656] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1664d4]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-0 top-0 h-12 w-11 inline-flex items-center justify-center text-[#526174] hover:text-[#073656] transition-colors cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4 stroke-[1.75]" fill="none" />
                          ) : (
                            <Eye className="w-4 h-4 stroke-[1.75]" fill="none" />
                          )}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={signingIn}
                      className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-md bg-[#073656] px-4 text-[15px] font-semibold text-white hover:bg-[#0B3F63] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>{signingIn ? 'Signing in…' : t('wsx.loginSignIn')}</span>
                      <ArrowRight className="w-4 h-4 stroke-[1.75]" fill="none" />
                    </button>
                  </form>
                ) : (
                  <form onSubmit={(e) => void handlePinSubmit(e)} className="space-y-4">
                    <div>
                      <label htmlFor="login-pin-identifier" className="block text-[13px] font-semibold text-[#172B4D] mb-1.5">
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
                        className="w-full h-12 rounded-md border border-[#C2CCD6] bg-white px-3.5 text-[16px] text-[#172B4D] placeholder:text-[#7A8798] focus:border-[#073656] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1664d4]"
                      />
                    </div>
                    <div>
                      <label htmlFor="login-pin" className="block text-[13px] font-semibold text-[#172B4D] mb-1.5">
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
                        className="w-full h-12 rounded-md border border-[#C2CCD6] bg-white px-3.5 text-center font-mono text-[18px] tracking-[0.35em] text-[#172B4D] placeholder:text-[#7A8798] tabular-nums focus:border-[#073656] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1664d4]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={signingIn}
                      className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-md bg-[#073656] px-4 text-[15px] font-semibold text-white hover:bg-[#0B3F63] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>{signingIn ? 'Verifying PIN…' : 'Sign in with PIN'}</span>
                      <ArrowRight className="w-4 h-4 stroke-[1.75]" fill="none" />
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
                      <span className="text-[13px] font-semibold text-[#526174]">
                        Quick demo access
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAllDemos((v) => !v)}
                        aria-expanded={showAllDemos}
                        className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#073656] hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>{showAllDemos ? 'Hide roles' : `All ${visibleDemoCards.length} roles`}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 stroke-[1.75] transition-transform duration-150 ${showAllDemos ? 'rotate-180' : ''}`}
                          fill="none"
                        />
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
                              className="h-10 bg-white border border-[#D9E0E7] hover:border-[#073656] rounded-md px-2.5 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#073656] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0 stroke-[1.75] text-[#526174]" fill="none" />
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
                            className="w-full bg-white border border-[#D9E0E7] hover:border-[#073656] rounded-md px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <ServerCog className="w-4 h-4 shrink-0 stroke-[1.75] text-[#526174]" fill="none" />
                              <span className="min-w-0">
                                <span className="block text-[13px] font-semibold text-[#073656] truncate">
                                  {demoBusyRole === 'ADMIN' ? 'Opening Admin Panel…' : 'Platform Admin Console'}
                                </span>
                                <span className="block text-[12px] font-mono text-[#526174] truncate">
                                  STF-101 · Users, Flags, Licenses &amp; CMS
                                </span>
                              </span>
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0 stroke-[1.75] text-[#526174]" fill="none" />
                          </button>
                        )}

                        {visibleDemoCards.some((d) => d.category === 'HOSPITAL_CDMS') && (
                          <div className="space-y-1.5">
                            <div className="text-[12px] font-semibold text-[#526174]">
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
                                      className="bg-white border border-[#D9E0E7] hover:border-[#073656] rounded-md px-2.5 py-2 flex items-center gap-2 text-left transition-colors disabled:opacity-50 cursor-pointer"
                                    >
                                      <Icon className="w-3.5 h-3.5 shrink-0 stroke-[1.75] text-[#526174]" fill="none" />
                                      <span className="min-w-0">
                                        <span className="block text-[13px] font-semibold text-[#073656] truncate">
                                          {busy ? 'Signing in…' : demo.label}
                                        </span>
                                        <span className="block text-[12px] font-mono text-[#526174] truncate">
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
                            <div className="text-[12px] font-semibold text-[#526174]">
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
                                      className="bg-white border border-[#D9E0E7] hover:border-[#073656] rounded-md px-2.5 py-2 flex items-center gap-2 text-left transition-colors disabled:opacity-50 cursor-pointer"
                                    >
                                      <Icon className="w-3.5 h-3.5 shrink-0 stroke-[1.75] text-[#526174]" fill="none" />
                                      <span className="min-w-0">
                                        <span className="block text-[13px] font-semibold text-[#073656] truncate">
                                          {busy ? 'Signing in…' : demo.label}
                                        </span>
                                        <span className="block text-[12px] font-mono text-[#526174] truncate">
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
