import {useCallback, useEffect, useState} from 'react';
import {
  ArrowRight,
  BedDouble,
  Building2,
  CalendarDays,
  CheckCircle2,
  Circle,
  Database,
  FlaskConical,
  KeyRound,
  MessageSquare,
  Pill,
  RefreshCw,
  Rocket,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {AppRoute} from '../lib/workspace-helpers.ts';
import {
  CARE_MODULE_DEFINITIONS,
  DEFAULT_CARE_MODULE_FLAGS,
  type CareModuleFlagKey,
} from '../shared/care-modules.ts';

interface PilotStats {
  patientsCount: number;
  bedsCount: number;
  occupiedBedsCount: number;
  pharmacySkusCount: number;
  lowStockCount: number;
  expiringSoonCount: number;
  labOrdersCount: number;
  criticalLabsCount: number;
  appointmentsCount: number;
  messageLogsCount: number;
  emarOrdersCount: number;
}

interface PilotSetupWizardViewProps {
  onNavigate: (route: AppRoute) => void;
  onRefreshBranding?: () => void;
  careFlags?: Record<CareModuleFlagKey, boolean>;
  isAdmin?: boolean;
  onCareFlagsChanged?: (next: Record<CareModuleFlagKey, boolean>) => void;
  onToast: (msg: string) => void;
}

export function PilotSetupWizardView({
  onNavigate,
  onRefreshBranding,
  careFlags = DEFAULT_CARE_MODULE_FLAGS,
  isAdmin = false,
  onCareFlagsChanged,
  onToast,
}: PilotSetupWizardViewProps) {
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [stats, setStats] = useState<PilotStats | null>(null);
  const [smsLive, setSmsLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [seedSummary, setSeedSummary] = useState<string | null>(null);

  // Branding quick editor
  const [hospitalName, setHospitalName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [savingBrand, setSavingBrand] = useState(false);
  const [brandSaved, setBrandSaved] = useState(false);

  // Personal Bedside Shift PIN setter
  const [pinValue, setPinValue] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [pinDone, setPinDone] = useState(false);

  const loadReadiness = useCallback(async () => {
    setLoading(true);
    try {
      const [readyRes, brandRes] = await Promise.all([
        authFetch('/api/v1/ops/pilot-readiness'),
        authFetch('/api/v1/branding'),
      ]);
      if (readyRes.ok) {
        const d = (await readyRes.json()) as {
          stats?: PilotStats;
          messaging?: {smsConfigured?: boolean; whatsappConfigured?: boolean};
        };
        setStats(d.stats ?? null);
        setSmsLive(Boolean(d.messaging?.smsConfigured || d.messaging?.whatsappConfigured));
      }
      if (brandRes.ok) {
        const b = (await brandRes.json()) as {
          branding?: {hospitalName?: string; clinicName?: string; branchCode?: string};
        };
        const name = b.branding?.hospitalName || b.branding?.clinicName || '';
        setHospitalName(name);
        setBranchCode(b.branding?.branchCode || '');
        if (name.trim().length >= 3) setBrandSaved(true);
      }
    } catch {
      onToast('Unable to load pilot readiness metrics.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadReadiness();
  }, [loadReadiness]);

  const handleSeedDemoPack = async () => {
    setSeeding(true);
    setSeedSummary(null);
    try {
      const res = await authFetch('/api/v1/ops/seed-pilot-pack', {method: 'POST'});
      const d = (await res.json().catch(() => ({}))) as {
        error?: string;
        seeded?: {
          patientsSeeded: number;
          emarSeeded: number;
          labsSeeded: number;
          appointmentsSeeded: number;
          pharmacySeeded: number;
          messagesSeeded: number;
        };
      };
      if (!res.ok) {
        onToast(d.error || 'Could not seed pilot demo pack.');
        return;
      }
      const s = d.seeded;
      const msg = s
        ? `Ready: ${s.patientsSeeded} pilot patients, ${s.pharmacySeeded} SKUs, ${s.emarSeeded} eMAR orders, ${s.labsSeeded} labs, ${s.appointmentsSeeded} visits.`
        : 'Hospital pilot demo pack loaded.';
      setSeedSummary(msg);
      onToast(msg);
      await loadReadiness();
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hospitalName.trim()) return;
    setSavingBrand(true);
    try {
      const res = await authFetch('/api/v1/branding', {
        method: 'PUT',
        body: JSON.stringify({
          hospitalName: hospitalName.trim(),
          branchCode: branchCode.trim(),
        }),
      });
      if (res.ok) {
        setBrandSaved(true);
        onRefreshBranding?.();
        onToast('Hospital identity saved.');
      } else {
        onToast('Unable to update hospital branding (admin permission may be required).');
      }
    } finally {
      setSavingBrand(false);
    }
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(pinValue.trim())) {
      onToast('PIN must be 4 to 6 digits.');
      return;
    }
    setSavingPin(true);
    try {
      const res = await authFetch('/api/v1/auth/pin', {
        method: 'POST',
        body: JSON.stringify({pin: pinValue.trim()}),
      });
      if (res.ok) {
        setPinDone(true);
        setPinValue('');
        onToast('Bedside shift PIN saved for quick mobile/desktop unlock.');
      } else {
        onToast('Unable to save shift PIN.');
      }
    } finally {
      setSavingPin(false);
    }
  };

  const handleToggleModule = async (flagKey: CareModuleFlagKey, enabled: boolean) => {
    setTogglingKey(flagKey);
    try {
      const res = await authFetch('/api/v1/admin/cpanel/ops-settings', {
        method: 'PUT',
        body: JSON.stringify({
          featureFlags: {[flagKey]: enabled},
        }),
      });
      if (!res.ok) {
        onToast('Administrator access required to change optional modules.');
        return;
      }
      const next = {...careFlags, [flagKey]: enabled};
      onCareFlagsChanged?.(next);
      onToast(`${enabled ? 'Enabled' : 'Turned off'} optional module.`);
    } finally {
      setTogglingKey(null);
    }
  };

  const checks = [
    {id: 'brand', label: 'Hospital Identity & Letterhead', done: brandSaved},
    {id: 'beds', label: 'Ward Beds Initialized', done: (stats?.bedsCount ?? 0) > 0},
    {id: 'pharmacy', label: 'Pharmacy Formulary Stock', done: (stats?.pharmacySkusCount ?? 0) > 0},
    {id: 'pin', label: 'Personal Bedside Shift PIN', done: pinDone},
    {id: 'messaging', label: 'Patient SMS / WhatsApp Channel', done: smsLive || (stats?.messageLogsCount ?? 0) > 0},
    {id: 'clinical', label: 'Lab/LIS & Outpatient Schedule', done: (stats?.labOrdersCount ?? 0) > 0 && (stats?.appointmentsCount ?? 0) > 0},
  ];
  const completedCount = checks.filter((c) => c.done).length;
  const readinessPct = Math.round((completedCount / checks.length) * 100);

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy flex items-center gap-2">
            <Rocket className="w-5 h-5 text-teal-clinical" />
            Hospital Pilot Setup Wizard
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Prepare wards, formulary, bedside PINs, messaging, and realistic pilot data before go-live.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadReadiness()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-navy bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedDemoPack()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer disabled:opacity-50"
          >
            <Database className="w-3.5 h-3.5" />
            {seeding ? 'Loading Pilot Pack...' : 'Load Pilot Demo Pack'}
          </button>
        </div>
      </div>

      {/* Readiness Progress Card */}
      <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pilot Go-Live Readiness</div>
            <div className="text-sm font-bold text-navy mt-0.5">
              {completedCount} of {checks.length} operational checks complete
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-navy tabular-nums">{readinessPct}%</div>
        </div>
        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-teal-clinical transition-all duration-300"
            style={{width: `${readinessPct}%`}}
          />
        </div>
        {seedSummary && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
            {seedSummary}
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="bg-slate-50 border border-slate-200/80 rounded-md p-2.5">
            <div className="text-[11px] text-slate-500">Patients / Beds</div>
            <div className="text-sm font-bold text-navy font-mono tabular-nums">
              {stats?.patientsCount ?? 0} / {stats?.bedsCount ?? 0}
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-md p-2.5">
            <div className="text-[11px] text-slate-500">Pharmacy SKUs / eMAR</div>
            <div className="text-sm font-bold text-navy font-mono tabular-nums">
              {stats?.pharmacySkusCount ?? 0} / {stats?.emarOrdersCount ?? 0}
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-md p-2.5">
            <div className="text-[11px] text-slate-500">Labs / Critical</div>
            <div className="text-sm font-bold text-navy font-mono tabular-nums">
              {stats?.labOrdersCount ?? 0} /{' '}
              <span className={stats?.criticalLabsCount ? 'text-red-700' : ''}>
                {stats?.criticalLabsCount ?? 0}
              </span>
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-md p-2.5">
            <div className="text-[11px] text-slate-500">Visits / Messages</div>
            <div className="text-sm font-bold text-navy font-mono tabular-nums">
              {stats?.appointmentsCount ?? 0} / {stats?.messageLogsCount ?? 0}
            </div>
          </div>
        </div>
      </div>

      {/* Optional EMR-Style Care Modules Toggle Card */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-navy">Optional Care Modules</h2>
            <p className="text-xs text-slate-500">
              Keep these OFF for CDMS-only hospitals (forms, OCR, signing &amp; governance). Turn ON individually for clinics without an EMR.
            </p>
          </div>
          <span className="text-[11px] font-mono font-semibold text-slate-600 whitespace-nowrap">
            {Object.values(careFlags).filter(Boolean).length} / {CARE_MODULE_DEFINITIONS.length} active
          </span>
        </div>
        <div className="divide-y divide-slate-100">
          {CARE_MODULE_DEFINITIONS.map((mod) => {
            const enabled = Boolean(careFlags[mod.flagKey]);
            const busy = togglingKey === mod.flagKey;
            return (
              <div key={mod.flagKey} className="px-4 py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-navy">{mod.label}</div>
                  <div className="text-[11px] text-slate-500">{mod.description}</div>
                </div>
                {isAdmin ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleModule(mod.flagKey, !enabled)}
                    className={`px-3 py-1.5 text-[11px] font-bold rounded-md border cursor-pointer shrink-0 transition-colors disabled:opacity-50 ${
                      enabled
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    {busy ? 'Saving...' : enabled ? 'ON' : 'OFF'}
                  </button>
                ) : (
                  <span
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md border shrink-0 ${
                      enabled
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {enabled ? 'ON' : 'OFF'}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Checklist Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. Hospital Identity */}
        <form onSubmit={(e) => void handleSaveBranding(e)} className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              {brandSaved ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Circle className="w-4 h-4 text-slate-300 shrink-0" />
              )}
              <Building2 className="w-4 h-4 text-navy" />
              <h2 className="text-sm font-bold text-navy">1. Hospital Identity</h2>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              required
              placeholder="Hospital name"
              value={hospitalName}
              onChange={(e) => setHospitalName(e.target.value)}
              className="sm:col-span-2 px-3 py-1.5 text-xs border border-slate-200 rounded-md"
            />
            <input
              placeholder="Branch code"
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
            />
          </div>
          <button
            type="submit"
            disabled={savingBrand}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer disabled:opacity-50"
          >
            {savingBrand ? 'Saving...' : 'Save Hospital Name'}
          </button>
        </form>

        {/* 2. Personal Shift PIN */}
        <form onSubmit={(e) => void handleSetPin(e)} className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
          <div className="flex items-center gap-2">
            {pinDone ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <Circle className="w-4 h-4 text-slate-300 shrink-0" />
            )}
            <KeyRound className="w-4 h-4 text-navy" />
            <h2 className="text-sm font-bold text-navy">2. Personal Bedside Shift PIN</h2>
          </div>
          <p className="text-xs text-slate-500">
            Used by doctors and nurses for fast screen unlock during rounds without re-typing passwords.
          </p>
          <div className="flex items-center gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="4–6 digit PIN"
              value={pinValue}
              onChange={(e) => setPinValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-md font-mono w-36"
            />
            <button
              type="submit"
              disabled={savingPin || pinValue.length < 4}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer disabled:opacity-50"
            >
              Save PIN
            </button>
          </div>
        </form>

        {/* 3. Ward Beds */}
        <LinkCheckCard
          done={(stats?.bedsCount ?? 0) > 0}
          icon={<BedDouble className="w-4 h-4 text-navy" />}
          title="3. Ward Beds & Occupancy"
          detail={`${stats?.bedsCount ?? 0} beds tracked · ${stats?.occupiedBedsCount ?? 0} currently occupied`}
          actionLabel="Open Ward Board"
          onClick={() => onNavigate('ward-ops')}
        />

        {/* 4. Pharmacy */}
        <LinkCheckCard
          done={(stats?.pharmacySkusCount ?? 0) > 0}
          icon={<Pill className="w-4 h-4 text-navy" />}
          title="4. Pharmacy & Dispensing"
          detail={`${stats?.pharmacySkusCount ?? 0} SKUs · ${stats?.lowStockCount ?? 0} low stock · ${stats?.expiringSoonCount ?? 0} expiring ≤90d`}
          actionLabel="Open Pharmacy"
          onClick={() => onNavigate('pharmacy')}
        />

        {/* 5. Messaging */}
        <LinkCheckCard
          done={smsLive || (stats?.messageLogsCount ?? 0) > 0}
          icon={<MessageSquare className="w-4 h-4 text-navy" />}
          title="5. SMS & WhatsApp Hub"
          detail={
            smsLive
              ? 'Live carrier gateway connected.'
              : `${stats?.messageLogsCount ?? 0} logged messages (configure carrier keys for live send).`
          }
          actionLabel="Open Messaging Hub"
          onClick={() => onNavigate('messaging')}
        />

        {/* 6. Lab & Schedule */}
        <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {(stats?.labOrdersCount ?? 0) > 0 && (stats?.appointmentsCount ?? 0) > 0 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Circle className="w-4 h-4 text-slate-300 shrink-0" />
              )}
              <FlaskConical className="w-4 h-4 text-navy" />
              <h2 className="text-sm font-bold text-navy">6. Lab/LIS &amp; Doctor Schedule</h2>
            </div>
            <p className="text-xs text-slate-500">
              {stats?.labOrdersCount ?? 0} diagnostic orders · {stats?.appointmentsCount ?? 0} clinic appointments booked.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('lab-lis')}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-navy bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Lab / LIS
            </button>
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-navy bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Schedule
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function LinkCheckCard({
  done,
  icon,
  title,
  detail,
  actionLabel,
  onClick,
}: {
  done: boolean;
  icon: React.ReactNode;
  title: string;
  detail: string;
  actionLabel: string;
  onClick: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-col justify-between gap-3">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          {done ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <Circle className="w-4 h-4 text-slate-300 shrink-0" />
          )}
          {icon}
          <h2 className="text-sm font-bold text-navy">{title}</h2>
        </div>
        <p className="text-xs text-slate-500">{detail}</p>
      </div>
      <div>
        <button
          type="button"
          onClick={onClick}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-navy bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
        >
          {actionLabel}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
