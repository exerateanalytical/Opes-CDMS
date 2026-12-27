import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useEffect, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ClipboardCheck,
  Code2,
  Database,
  Eye,
  FlaskConical,
  HeartPulse,
  KeyRound,
  Lock,
  ServerCog,
  ShieldCheck,
  Stethoscope,
  UserCog,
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
  {role: 'ADMIN', label: 'Hospital Admin', sub: 'STF-101 · Full CDMS', category: 'HOSPITAL_CDMS', icon: ShieldCheck, color: 'text-indigo-600'},
  {role: 'PHYSICIAN', label: 'Doctor', sub: 'STF-104 · Clinical', category: 'HOSPITAL_CDMS', icon: Stethoscope, color: 'text-blue-600'},
  {role: 'NURSE', label: 'Ward Nurse', sub: 'STF-208 · Bedside', category: 'HOSPITAL_CDMS', icon: HeartPulse, color: 'text-rose-600'},
  {role: 'EXECUTIVE', label: 'Medical Director', sub: 'STF-102 · HIM Lead', category: 'HOSPITAL_CDMS', icon: UserCog, color: 'text-teal-600'},
  {role: 'PRINCIPAL_INVESTIGATOR', label: 'Principal Investigator', sub: 'RES-301 · EDC & Sign-Off', category: 'RESEARCH_AND_API', icon: FlaskConical, color: 'text-teal-700'},
  {role: 'CRA_MONITOR', label: 'CRA / eTMF QA Monitor', sub: 'RES-302 · Gap Audit', category: 'RESEARCH_AND_API', icon: ClipboardCheck, color: 'text-emerald-700'},
  {role: 'DATA_MANAGER', label: 'Clinical Data Manager', sub: 'RES-303 · EDC & CDISC', category: 'RESEARCH_AND_API', icon: Database, color: 'text-blue-700'},
  {role: 'REGULATORY_INSPECTOR', label: 'Regulatory Inspector', sub: 'INS-401 · Read-Only Audit', category: 'RESEARCH_AND_API', icon: Eye, color: 'text-amber-700'},
  {role: 'API_DEVELOPER', label: 'EMR / IHIS API Dev', sub: 'DEV-501 · Forms API', category: 'RESEARCH_AND_API', icon: Code2, color: 'text-navy'},
];

export function LoginScreen({
  onStaffSignIn,
  onStaffMfaVerify,
  onStaffPinSignIn,
  onDemoSignIn,
  onOpenVerify,
  onBackHome,
  onOpenRoiPortal,
  onOpenPatientPortal,
  authError,
  branding = DEFAULT_BRANDING,
}: LoginScreenProps) {
  const {t} = useLanguage();
  const [signingIn, setSigningIn] = useState(false);
  const [demoBusyRole, setDemoBusyRole] = useState<DemoRoleKey | null>(null);
  const [loginMode, setLoginMode] = useState<'password' | 'pin'>('password');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [mfaChallenge, setMfaChallenge] = useState<MfaChallengeState | null>(null);
  const [mfaCode, setMfaCode] = useState('');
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

  return (
    <div className="public-glass-shell min-h-screen bg-canvas flex flex-col">
      {/* Minimal Single-Row Header */}
      <header className="h-14 md:h-16 px-4 sm:px-8 flex items-center justify-between border-b glass-chrome">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2.5 min-w-0 cursor-pointer"
        >
          {branding.hospitalName === 'OPES CDMS' && !branding.logoDataUrl ? (
            <OpesBrandLockup markSize={28} />
          ) : (
            <>
              <HospitalSeal size={28} src={branding.logoDataUrl} alt={branding.hospitalName} />
              <span className="font-display text-base font-bold tracking-tight text-navy-hover whitespace-nowrap truncate">
                {branding.hospitalName}
              </span>
            </>
          )}
        </button>
        {onBackHome && (
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-hover whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Home</span>
          </button>
        )}
      </header>

      {/* Calm, Simple Centered Staff Sign-In Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-[500px] bg-white border border-slate-200 rounded-md p-5 sm:p-8 space-y-5 sm:space-y-6">
          <div className="text-center space-y-2.5">
            <div className="flex justify-center">
              {branding.hospitalName === 'OPES CDMS' && !branding.logoDataUrl ? (
                <OpesOfficialSeal size={76} />
              ) : (
                <HospitalSeal size={64} src={branding.logoDataUrl} alt={`${branding.hospitalName} seal`} />
              )}
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-navy tracking-tight">
                {mfaChallenge ? 'Authenticator verification' : t('wsx.loginTitle')}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {mfaChallenge
                  ? `Enter the 6-digit code for ${mfaChallenge.profilePreview.displayName}.`
                  : t('wsx.loginSubtitle')}
              </p>
            </div>
          </div>

          {(authError || localError) && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{localError || authError}</span>
            </div>
          )}

          {mfaChallenge ? (
            <form onSubmit={(e) => void handleMfaSubmit(e)} className="space-y-4">
              <div>
                <label htmlFor="login-mfa-code" className="block text-xs font-semibold text-slate-700 mb-1">
                  6-Digit TOTP Code or Recovery Code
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
                  className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-center font-mono text-lg tracking-[0.25em] text-slate-900 focus:border-navy focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={signingIn}
                className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-md bg-navy px-4 text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-60 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{signingIn ? 'Verifying…' : 'Verify & Sign In'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMfaChallenge(null);
                  setMfaCode('');
                  setLocalError(null);
                }}
                className="w-full text-xs text-slate-500 hover:text-navy cursor-pointer"
              >
                Use a different account
              </button>
            </form>
          ) : (
            <>
              {/* Password vs PIN Tabs */}
              <div className="grid grid-cols-2 border border-slate-200 bg-white rounded-md overflow-hidden text-xs font-medium">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('password');
                    setLocalError(null);
                  }}
                  className={`py-2.5 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    loginMode === 'password'
                      ? 'bg-navy text-white font-semibold'
                      : 'bg-white text-slate-700 hover:text-navy'
                  }`}
                >
                  <Lock className={`w-3.5 h-3.5 ${loginMode === 'password' ? 'text-white' : 'text-blue-600'}`} />
                  Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('pin');
                    setLocalError(null);
                  }}
                  className={`py-2.5 border-l border-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    loginMode === 'pin'
                      ? 'bg-navy text-white font-semibold'
                      : 'bg-white text-slate-700 hover:text-navy'
                  }`}
                >
                  <KeyRound className={`w-3.5 h-3.5 ${loginMode === 'pin' ? 'text-white' : 'text-teal-600'}`} />
                  PIN
                </button>
              </div>

              {loginMode === 'password' ? (
                <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-4">
                  <div>
                    <label htmlFor="login-identifier" className="block text-xs font-semibold text-slate-700 mb-1">
                      Username, Staff ID, or Email
                    </label>
                    <input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="e.g. dr.mensah or STF-104"
                      className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1">
                      Password
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={signingIn}
                    className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-md bg-navy px-4 text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <span>{signingIn ? 'Signing in…' : t('wsx.loginSignIn')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handlePinSubmit(e)} className="space-y-4">
                  <div>
                    <label htmlFor="login-pin-identifier" className="block text-xs font-semibold text-slate-700 mb-1">
                      Username, Staff ID, or Email
                    </label>
                    <input
                      id="login-pin-identifier"
                      type="text"
                      autoComplete="username"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="e.g. nurse.ada or STF-208"
                      className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-pin" className="block text-xs font-semibold text-slate-700 mb-1">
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
                      className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-center font-mono text-lg tracking-[0.35em] text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={signingIn}
                    className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-md bg-navy px-4 text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <span>{signingIn ? 'Verifying PIN…' : 'Sign in with PIN'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {ssoProviders.length > 0 && (
                <div className="pt-4 border-t border-slate-100 space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Enterprise SSO (OIDC / SAML 2.0)
                  </div>
                  <div className="space-y-1.5">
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
                        className="w-full h-10 rounded-md border border-slate-300 bg-white hover:border-navy px-3 flex items-center justify-between text-xs font-semibold text-navy cursor-pointer"
                      >
                        <span>Continue with {idp.name}</span>
                        <span className="font-mono text-[11px] text-slate-500">{idp.protocol}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {onDemoSignIn && visibleDemoCards.length > 0 && (
                <div className="pt-4 border-t border-slate-100 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Quick Demo Login ({visibleDemoCards.length} Dashboards)
                    </span>
                    <span className="text-xs text-slate-400">One tap</span>
                  </div>
                  {enabledDemoRoles.includes('ADMIN') && (
                    <button
                      type="button"
                      disabled={signingIn || demoBusyRole !== null}
                      onClick={() => void handleDemoClick('ADMIN', 'admin-panel')}
                      className="w-full bg-slate-50 border border-navy/25 hover:border-navy hover:bg-slate-100/80 rounded-md px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <ServerCog className="w-4 h-4 shrink-0 text-navy" />
                        <span className="min-w-0">
                          <span className="block text-xs font-bold text-navy truncate">
                            {demoBusyRole === 'ADMIN' ? 'Opening Platform Admin…' : 'Platform Admin'}
                          </span>
                          <span className="block text-xs font-mono text-slate-600 truncate">
                            STF-101 · cPanel, Users, Flags &amp; CMS
                          </span>
                        </span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 text-navy" />
                    </button>
                  )}

                  {visibleDemoCards.some((d) => d.category === 'HOSPITAL_CDMS') && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Hospital CDMS Dashboards
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                                className="bg-white border border-slate-200 hover:border-navy rounded-md px-3 py-2.5 flex items-center gap-2.5 text-left transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                <Icon className={`w-4 h-4 shrink-0 ${demo.color}`} />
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
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-800">
                        Research EDC, eTMF &amp; EMR API Dashboards
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                                className="bg-white border border-slate-200 hover:border-teal-700 rounded-md px-3 py-2.5 flex items-center gap-2.5 text-left transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                <Icon className={`w-4 h-4 shrink-0 ${demo.color}`} />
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
            </>
          )}

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
            <button
              type="button"
              onClick={onOpenVerify}
              className="hover:text-navy hover:underline cursor-pointer"
            >
              Verify printed document
            </button>
            {onOpenPatientPortal && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={onOpenPatientPortal}
                  className="hover:text-navy hover:underline cursor-pointer"
                >
                  Patient Health Portal
                </button>
              </>
            )}
            {onOpenRoiPortal && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={onOpenRoiPortal}
                  className="hover:text-navy hover:underline cursor-pointer"
                >
                  Patient records request
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
