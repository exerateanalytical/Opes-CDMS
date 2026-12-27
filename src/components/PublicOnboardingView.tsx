import {useEffect, useMemo, useState} from 'react';
import {ArrowRight, Building2, CheckCircle2, Eye, EyeOff, Lock, ShieldCheck, UserPlus} from 'lucide-react';
import type {HospitalBranding, UserProfile} from '../shared/types.ts';
import {translateDepartmentName} from '../shared/form-languages.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {PublicChrome} from './PublicChrome.tsx';

interface PublicOnboardingViewProps {
  branding?: HospitalBranding;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
  onProvisionedSession?: (token: string, profile: UserProfile, tenantId: number) => void;
}

const STARTER_DEPARTMENTS = [
  {code: 'ER', label: 'Emergency Medicine'},
  {code: 'IM', label: 'Internal Medicine'},
  {code: 'OBGYN', label: 'Obstetrics & Gynecology'},
  {code: 'PEDS', label: 'Pediatrics & Neonatology'},
  {code: 'SURG', label: 'Surgery & Perioperative'},
  {code: 'ICU', label: 'Intensive Care Unit'},
  {code: 'NURS', label: 'Nursing & Inpatient Care'},
  {code: 'LAB', label: 'Laboratory & Pathology'},
  {code: 'RAD', label: 'Radiology & Imaging'},
  {code: 'PHARM', label: 'Pharmacy & Therapeutics'},
  {code: 'CARD', label: 'Cardiology & Vascular'},
  {code: 'ENT', label: 'ENT, Dental & Ophthalmology'},
  {code: 'ORTHO', label: 'Orthopedics & Rehab'},
  {code: 'NEPH', label: 'Nephrology & Dialysis'},
  {code: 'PSYCH', label: 'Psychiatry & Behavioral Health'},
  {code: 'ID', label: 'Infectious Disease & IPC'},
  {code: 'ADMIN', label: 'Health Info, Quality & Legal'},
  {code: 'FIN', label: 'Finance, Accounts & Procurement'},
  {code: 'HR', label: 'Human Resources & Staffing'},
  {code: 'FAC', label: 'Facilities, Maintenance & Biomed'},
];

const FACILITY_PRESETS: Array<{value: string; label: string; labelKey?: string; depts: string[]}> = [
  {value: 'General Hospital', label: 'General Hospital', labelKey: 'onb.facGeneral', depts: ['ER', 'IM', 'OBGYN', 'PEDS', 'SURG', 'ICU', 'NURS', 'LAB', 'RAD', 'PHARM', 'ID', 'ADMIN']},
  {value: 'District / Regional Hospital', label: 'District / Regional Hospital', labelKey: 'onb.facDistrict', depts: ['ER', 'IM', 'OBGYN', 'PEDS', 'SURG', 'NURS', 'LAB', 'RAD', 'PHARM', 'ID', 'ADMIN', 'FIN']},
  {value: 'Teaching Hospital Network', label: 'Teaching Hospital Network', labelKey: 'onb.facTeaching', depts: ['ER', 'IM', 'OBGYN', 'PEDS', 'SURG', 'ICU', 'NURS', 'LAB', 'RAD', 'PHARM', 'CARD', 'ORTHO', 'ID', 'ADMIN', 'HR', 'FAC']},
  {value: 'Health Center (CSI / CMA)', label: 'Health Center (CSI / CMA)', depts: ['ER', 'IM', 'OBGYN', 'PEDS', 'NURS', 'LAB', 'PHARM', 'ID', 'ADMIN']},
  {value: 'Outpatient Clinic', label: 'Outpatient Clinic', labelKey: 'onb.facClinic', depts: ['IM', 'PEDS', 'NURS', 'LAB', 'PHARM', 'ADMIN']},
  {value: 'Polyclinic', label: 'Polyclinic', depts: ['ER', 'IM', 'OBGYN', 'PEDS', 'CARD', 'ENT', 'LAB', 'RAD', 'PHARM', 'ADMIN']},
  {value: 'Maternity & Pediatric Center', label: 'Maternity & Pediatric Center', labelKey: 'onb.facMaternity', depts: ['OBGYN', 'PEDS', 'NURS', 'LAB', 'RAD', 'PHARM', 'ADMIN']},
  {value: 'Diagnostic & Laboratory Center', label: 'Diagnostic Center (Lab & Imaging)', labelKey: 'onb.facLab', depts: ['LAB', 'RAD', 'CARD', 'IM', 'ADMIN', 'FIN']},
  {value: 'Medical Laboratory / Pathology Center', label: 'Medical Laboratory / Pathology Center', depts: ['LAB', 'ID', 'ADMIN', 'FIN', 'FAC']},
  {value: 'Imaging & Radiology Center', label: 'Imaging & Radiology Center', depts: ['RAD', 'CARD', 'ADMIN', 'FIN', 'FAC']},
  {value: 'Pharmacy / Dispensary', label: 'Pharmacy / Dispensary', depts: ['PHARM', 'ADMIN', 'FIN']},
  {value: 'Dental Clinic', label: 'Dental Clinic', depts: ['ENT', 'RAD', 'PHARM', 'ADMIN']},
  {value: 'Eye / Ophthalmology Clinic', label: 'Eye / Ophthalmology Clinic', depts: ['ENT', 'SURG', 'PHARM', 'ADMIN']},
  {value: 'Dialysis / Renal Center', label: 'Dialysis / Renal Center', depts: ['NEPH', 'LAB', 'NURS', 'PHARM', 'FAC', 'ADMIN']},
  {value: 'Physiotherapy & Rehab Center', label: 'Physiotherapy & Rehab Center', depts: ['ORTHO', 'NURS', 'ADMIN']},
  {value: 'Mental Health Clinic', label: 'Mental Health & Psychiatry Clinic', depts: ['PSYCH', 'IM', 'PHARM', 'ADMIN']},
];

function previewSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function PublicOnboardingView({
  branding,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
  onProvisionedSession,
}: PublicOnboardingViewProps) {
  const {t, primaryLang} = useLanguage();
  const [mode, setMode] = useState<'INSTANT' | 'APPROVAL_REQUIRED' | 'ADMIN_ONLY'>('INSTANT');
  const [freeNotice, setFreeNotice] = useState<string | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);

  const [hospitalName, setHospitalName] = useState('');
  const [hospitalCode, setHospitalCode] = useState('');
  const [facilityType, setFacilityType] = useState('General Hospital');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedDepts, setSelectedDepts] = useState<string[]>([
    'ER', 'IM', 'OBGYN', 'PEDS', 'LAB', 'RAD', 'PHARM', 'ADMIN',
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<{
    mode: 'INSTANT' | 'APPROVAL_REQUIRED';
    requestCode: string;
    hospitalName: string;
    staffId?: string;
    initialPin?: string;
    tenantId?: number;
    token?: string;
    profile?: UserProfile;
  } | null>(null);

  const effectiveSlug = useMemo(
    () => previewSlug(hospitalCode || hospitalName),
    [hospitalCode, hospitalName],
  );

  useEffect(() => {
    fetch('/api/v1/public/onboarding/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.onboardingMode) setMode(data.onboardingMode);
        if (data?.freeTierNotice) setFreeNotice(data.freeTierNotice);
      })
      .catch(() => {})
      .finally(() => setLoadingConfig(false));
  }, []);

  const handleFacilityTypeChange = (nextType: string) => {
    setFacilityType(nextType);
    const preset = FACILITY_PRESETS.find((p) => p.value === nextType);
    if (preset) {
      setSelectedDepts(preset.depts);
    }
  };

  const toggleDept = (code: string) => {
    setSelectedDepts((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please confirm your administrator password.');
      return;
    }
    if (selectedDepts.length === 0) {
      setError('Please select at least one active department for your facility.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/public/onboarding', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          hospitalName,
          hospitalCode: effectiveSlug || undefined,
          facilityType,
          city,
          country,
          adminName,
          adminEmail,
          adminPhone,
          password,
          selectedDepartments: selectedDepts,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Unable to register hospital workspace.');
      }
      setSubmittedRequest({
        mode: body.mode,
        requestCode: body.request?.requestCode || '',
        hospitalName: body.request?.hospitalName || hospitalName,
        staffId: body.profile?.staffId || body.request?.provisionedStaffId,
        initialPin: body.initialPin,
        tenantId: body.tenant?.id,
        token: body.token,
        profile: body.profile,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register hospital workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicChrome
      active="get-started"
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        <div className="space-y-3">
          <div className="text-xs font-semibold text-blue-700">{t('onb.eyebrow')}</div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-navy [text-wrap:balance]">
            {t('onb.title')}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
            {freeNotice ?? t('price.freeNoticeDefault')} {t('onb.subtitle')}
          </p>
        </div>

        {loadingConfig ? (
          <div className="bg-white border border-slate-200 rounded-md p-8 text-sm text-slate-500">
            {t('onb.loading')}
          </div>
        ) : mode === 'ADMIN_ONLY' ? (
          <div className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2 text-base font-bold text-navy">
              <Lock className="w-5 h-5 text-amber-600 shrink-0" />
              <span>{t('onb.adminOnlyTitle')}</span>
            </div>
            <p className="text-sm text-slate-600">
              {t('onb.adminOnlyBody')}
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onOpenLogin}
                className="min-h-[44px] px-4 py-2 rounded-md bg-navy text-white text-sm font-semibold hover:bg-navy-hover cursor-pointer"
              >
                {t('nav.signIn')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="min-h-[44px] px-4 py-2 rounded-md border border-slate-300 bg-white text-navy text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {t('onb.contactTeam')}
              </button>
            </div>
          </div>
        ) : submittedRequest ? (
          <div className="bg-white border border-emerald-200 rounded-md p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
              <div>
                <h2 className="text-xl font-bold text-navy">
                  {submittedRequest.mode === 'INSTANT'
                    ? t('onb.liveTitle', {name: submittedRequest.hospitalName})
                    : t('onb.submittedTitle')}
                </h2>
                <p className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums">
                  {t('form.ref')}: <span dir="ltr">{submittedRequest.requestCode}</span>
                  {submittedRequest.staffId ? ` · ID: ${submittedRequest.staffId}` : ''}
                </p>
              </div>
            </div>

            {submittedRequest.mode === 'INSTANT' ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-700 leading-relaxed">
                  {t('onb.instantNote')} <strong dir="ltr" className="font-mono">{submittedRequest.staffId}</strong>
                </p>
                {submittedRequest.initialPin && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                    One-time quick-unlock PIN: <strong dir="ltr" className="font-mono tabular-nums text-sm ml-1">{submittedRequest.initialPin}</strong>. Change it anytime inside <strong>Account Settings</strong>.
                  </div>
                )}
                <div className="flex flex-wrap gap-3">
                  {submittedRequest.token && submittedRequest.profile && onProvisionedSession ? (
                    <button
                      type="button"
                      onClick={() =>
                        onProvisionedSession(
                          submittedRequest.token!,
                          submittedRequest.profile!,
                          submittedRequest.tenantId ?? 0,
                        )
                      }
                      className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-navy text-white text-sm font-semibold hover:bg-navy-hover cursor-pointer"
                    >
                      <span>{t('onb.enterWorkspace')}</span>
                      <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenLogin}
                      className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-navy text-white text-sm font-semibold hover:bg-navy-hover cursor-pointer"
                    >
                      <span>{t('onb.signInNow')}</span>
                      <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-slate-700 leading-relaxed">
                  {t('onb.approvalNote')} <strong dir="ltr">{adminEmail}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="min-h-[44px] px-4 py-2 rounded-md border border-slate-300 bg-white text-sm font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                >
                  {t('onb.returnHome')}
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-6">
            {error && (
              <div className="border border-red-200 bg-red-50 text-red-800 rounded-md px-4 py-3 text-sm">{error}</div>
            )}

            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-navy">
                <Building2 className="w-4 h-4 text-blue-600" />
                <span>{t('onb.step1')}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('onb.hospitalName')} *</span>
                  <input
                    type="text"
                    required
                    value={hospitalName}
                    onChange={(e) => setHospitalName(e.target.value)}
                    placeholder="St. Luke Regional Medical Center"
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-navy focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('onb.facilityType')}</span>
                  <select
                    value={facilityType}
                    onChange={(e) => handleFacilityTypeChange(e.target.value)}
                    className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-navy focus:outline-none"
                  >
                    {FACILITY_PRESETS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.labelKey ? t(opt.labelKey as 'onb.facGeneral') : opt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('onb.city')} *</span>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Douala, Lagos, Nairobi"
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-navy focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('onb.country')} *</span>
                  <input
                    type="text"
                    required
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="Cameroon, Nigeria, Kenya"
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-navy focus:outline-none"
                  />
                </label>
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-semibold text-slate-700">{t('onb.shortCode')}</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={hospitalCode}
                    onChange={(e) => setHospitalCode(e.target.value)}
                    placeholder="st-luke-douala"
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm font-mono text-slate-900 focus:border-navy focus:outline-none"
                  />
                  {effectiveSlug && (
                    <span className="block text-[11px] text-slate-500 font-mono">
                      Workspace slug: <strong className="text-navy">{effectiveSlug}</strong>
                    </span>
                  )}
                </label>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-navy">{t('onb.step2')}</div>
                <span className="text-xs text-slate-500 tabular-nums">
                  {selectedDepts.length} selected (auto-matched to {facilityType})
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                {STARTER_DEPARTMENTS.map((d) => {
                  const active = selectedDepts.includes(d.code);
                  return (
                    <button
                      key={d.code}
                      type="button"
                      onClick={() => toggleDept(d.code)}
                      className={`min-h-[44px] px-2.5 py-2 rounded-md border text-start text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-navy bg-navy text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div dir="ltr" className="font-mono text-[11px] opacity-80">{d.code}</div>
                      <div className="truncate">{translateDepartmentName(d.label, primaryLang)}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-navy">
                <UserPlus className="w-4 h-4 text-teal-600" />
                <span>{t('onb.step3')}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('onb.fullName')} *</span>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="Dr. Grace Nkosi"
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-navy focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('onb.workEmail')} *</span>
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="director@hospital.org"
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-navy focus:outline-none"
                  />
                </label>
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-semibold text-slate-700">{t('onb.phoneOptional')}</span>
                  <input
                    type="tel"
                    dir="ltr"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="+237 6XX XXX XXX"
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-navy focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('onb.passwordLabel')} *</span>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-11 rounded-md border border-slate-300 px-3 pr-10 text-sm text-slate-900 focus:border-navy focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-navy cursor-pointer p-1"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Confirm Password *</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full h-11 rounded-md border px-3 text-sm text-slate-900 focus:outline-none ${
                      confirmPassword && password !== confirmPassword
                        ? 'border-red-400 bg-red-50/40 focus:border-red-500'
                        : 'border-slate-300 focus:border-navy'
                    }`}
                  />
                </label>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {mode === 'INSTANT'
                    ? t('onb.instantNote')
                    : t('onb.approvalNote')}
                </span>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-md bg-navy text-white text-sm font-semibold hover:bg-navy-hover disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <span>
                  {submitting
                    ? t('onb.provisioning')
                    : mode === 'INSTANT'
                      ? t('onb.createBtn')
                      : t('onb.requestBtn')}
                </span>
                <ArrowRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            </div>
          </form>
        )}
      </div>
    </PublicChrome>
  );
}

