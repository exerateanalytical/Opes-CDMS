import {useEffect, useState} from 'react';
import {ArrowRight, Building2, CheckCircle2, Lock, ShieldCheck, UserPlus} from 'lucide-react';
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
  {code: 'ER', label: 'Emergency & Triage'},
  {code: 'IM', label: 'Internal Medicine'},
  {code: 'OB', label: 'Maternity & OB/GYN'},
  {code: 'PED', label: 'Pediatrics'},
  {code: 'SURG', label: 'General Surgery'},
  {code: 'ICU', label: 'Intensive Care (ICU)'},
  {code: 'LAB', label: 'Clinical Laboratory'},
  {code: 'RAD', label: 'Radiology & Imaging'},
  {code: 'PHARM', label: 'Hospital Pharmacy'},
  {code: 'ADMIN', label: 'Administration & HR'},
];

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
  const [selectedDepts, setSelectedDepts] = useState<string[]>(['ER', 'IM', 'OB', 'LAB', 'PHARM']);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<{
    mode: 'INSTANT' | 'APPROVAL_REQUIRED';
    requestCode: string;
    hospitalName: string;
    staffId?: string;
    tenantId?: number;
    token?: string;
    profile?: UserProfile;
  } | null>(null);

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

  const toggleDept = (code: string) => {
    setSelectedDepts((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/public/onboarding', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          hospitalName,
          hospitalCode,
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
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0F2942] [text-wrap:balance]">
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
            <div className="flex items-center gap-2 text-base font-bold text-[#0F2942]">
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
                className="min-h-[44px] px-4 py-2 rounded-md bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#163a5f] cursor-pointer"
              >
                {t('nav.signIn')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="min-h-[44px] px-4 py-2 rounded-md border border-slate-300 bg-white text-[#0F2942] text-sm font-semibold hover:bg-slate-50 cursor-pointer"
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
                <h2 className="text-xl font-bold text-[#0F2942]">
                  {submittedRequest.mode === 'INSTANT'
                    ? t('onb.liveTitle', {name: submittedRequest.hospitalName})
                    : t('onb.submittedTitle')}
                </h2>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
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
                      className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#163a5f] cursor-pointer"
                    >
                      <span>{t('onb.enterWorkspace')}</span>
                      <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenLogin}
                      className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#163a5f] cursor-pointer"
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
                  className="min-h-[44px] px-4 py-2 rounded-md border border-slate-300 bg-white text-sm font-semibold text-[#0F2942] hover:bg-slate-50 cursor-pointer"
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
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F2942]">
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
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('onb.facilityType')}</span>
                  <select
                    value={facilityType}
                    onChange={(e) => setFacilityType(e.target.value)}
                    className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  >
                    <option value="General Hospital">{t('onb.facGeneral')}</option>
                    <option value="District / Regional Hospital">{t('onb.facDistrict')}</option>
                    <option value="Outpatient Clinic">{t('onb.facClinic')}</option>
                    <option value="Maternity & Pediatric Center">{t('onb.facMaternity')}</option>
                    <option value="Diagnostic & Laboratory Center">{t('onb.facLab')}</option>
                    <option value="Teaching Hospital Network">{t('onb.facTeaching')}</option>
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
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900"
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
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900"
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
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm font-mono text-slate-900"
                  />
                </label>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-3">
              <div className="text-sm font-bold text-[#0F2942]">{t('onb.step2')}</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                {STARTER_DEPARTMENTS.map((d) => {
                  const active = selectedDepts.includes(d.code);
                  return (
                    <button
                      key={d.code}
                      type="button"
                      onClick={() => toggleDept(d.code)}
                      className={`min-h-[42px] px-2.5 py-2 rounded-md border text-start text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[#0F2942] bg-[#0F2942] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div dir="ltr" className="font-mono text-xs opacity-80">{d.code}</div>
                      <div className="truncate">{translateDepartmentName(d.label, primaryLang)}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F2942]">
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
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900"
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
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('onb.phoneOptional')}</span>
                  <input
                    type="tel"
                    dir="ltr"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="+237 6XX XXX XXX"
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('onb.passwordLabel')} *</span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 rounded-md border border-slate-300 px-3 text-sm text-slate-900"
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
                className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-md bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#163a5f] disabled:opacity-60 cursor-pointer whitespace-nowrap"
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
