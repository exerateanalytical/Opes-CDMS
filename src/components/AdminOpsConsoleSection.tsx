import {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  Bell,
  Building2,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  HardDrive,
  Mail,
  Palette,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {apiFetch} from '../lib/api.ts';
import {authFetch} from '../lib/firebase.ts';
import type {Department} from '../shared/types.ts';
import {HealthNetworkAdminSection} from './HealthNetworkAdminSection.tsx';

interface AdminOpsConsoleSectionProps {
  departments: Department[];
  currentUserEmail: string;
  onNotice: (tone: 'ok' | 'err', text: string) => void;
  onInstitutionsChanged?: () => void;
  onDepartmentOverridesChanged?: () => void;
}

interface OpsSettings {
  campusIsolationMode: 'STRICT_CAMPUS' | 'SHARED_PATIENTS' | 'INTAKE_ONLY';
  onboardingMode: 'INSTANT' | 'APPROVAL_REQUIRED' | 'ADMIN_ONLY';
  alertRecipientEmail: string;
}

interface OnboardingRequestRow {
  id: number;
  requestCode: string;
  hospitalName: string;
  hospitalCode: string;
  city: string;
  country: string;
  facilityType: string;
  adminName: string;
  adminEmail: string;
  adminPhone: string;
  modeUsed: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  provisionedTenantId: number | null;
  provisionedStaffId: string;
  reviewerEmail: string;
  reviewerNotes: string;
  createdAt: string;
}

interface MonitoringMetrics {
  readiness: {
    status: string;
    database: string;
    tablesPresent: number;
    templatesSeeded: number;
    storage: string;
    smtpConfigured: boolean;
  };
  smtp: {configured: boolean; host: string | null; port: number; from: string | null; hasAuth: boolean};
  database: {
    sizeBytes: number;
    sizePretty: string;
    topTables: Array<{tableName: string; rowEstimate: number}>;
  };
  runtime: {
    nodeVersion: string;
    uptimeSeconds: number;
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
    cpuCount: number;
    platform: string;
  };
  queues: {
    pendingReviews: number;
    openDeficiencies: number;
    pendingOnboarding: number;
  };
}

interface DepartmentOverrideRow {
  id: number;
  departmentCode: string;
  customHeaderTitle: string;
  customSubtitle: string;
  accentHex: string;
  slaHours: number;
  escalationEmail: string;
  updatedByEmail: string;
  updatedAt: string;
}

interface BackgroundJobRow {
  id: number;
  jobUid: string;
  jobType: 'WATCHED_FOLDER_INGEST' | 'SLA_ESCALATION_SWEEP' | 'SCHEDULED_BACKUP' | 'DHIS2_SYNC';
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  attempts: number;
  maxAttempts: number;
  lastError: string;
  runAt: string;
  completedAt: string | null;
}

function formatUptime(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function AdminOpsConsoleSection({
  departments,
  currentUserEmail,
  onNotice,
  onInstitutionsChanged,
  onDepartmentOverridesChanged,
}: AdminOpsConsoleSectionProps) {
  const {t, dir} = useLanguage();
  const [loading, setLoading] = useState(true);
  const [savingGovernance, setSavingGovernance] = useState(false);
  const [opsSettings, setOpsSettings] = useState<OpsSettings>({
    campusIsolationMode: 'STRICT_CAMPUS',
    onboardingMode: 'INSTANT',
    alertRecipientEmail: currentUserEmail || '',
  });
  const [requests, setRequests] = useState<OnboardingRequestRow[]>([]);
  const [metrics, setMetrics] = useState<MonitoringMetrics | null>(null);
  const [overrides, setOverrides] = useState<DepartmentOverrideRow[]>([]);
  const [bgJobs, setBgJobs] = useState<BackgroundJobRow[]>([]);
  const [jobBusy, setJobBusy] = useState(false);

  // Action busy states
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);
  const [approvedCreds, setApprovedCreds] = useState<{
    hospitalName: string;
    adminEmail: string;
    staffId: string;
    temporaryPassword: string;
  } | null>(null);
  const [backupBusy, setBackupBusy] = useState<'json' | 'sql' | 'restore' | null>(null);
  const [restoreCandidate, setRestoreCandidate] = useState<{
    fileName: string;
    payload: Record<string, unknown>;
    summary: {departments: number; tenants: number; overrides: number; blogPosts: number; hasSettings: boolean};
  } | null>(null);
  const [alertBusy, setAlertBusy] = useState(false);
  const [slaBusy, setSlaBusy] = useState(false);

  // Department override form
  const [deptCode, setDeptCode] = useState(departments[0]?.code || 'ER');
  const [customHeaderTitle, setCustomHeaderTitle] = useState('');
  const [customSubtitle, setCustomSubtitle] = useState('');
  const [accentHex, setAccentHex] = useState('#0F2942');
  const [slaHours, setSlaHours] = useState(24);
  const [escalationEmail, setEscalationEmail] = useState('');
  const [savingOverride, setSavingOverride] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [overviewRes, reqRes, monRes, ovRes, jobsRes] = await Promise.all([
        apiFetch<{settings: Partial<OpsSettings>}>('/api/v1/admin/overview'),
        apiFetch<{requests: OnboardingRequestRow[]}>('/api/v1/admin/onboarding-requests'),
        apiFetch<MonitoringMetrics>('/api/v1/admin/monitoring'),
        apiFetch<{overrides: DepartmentOverrideRow[]}>('/api/v1/department-overrides'),
        apiFetch<{jobs: BackgroundJobRow[]}>('/api/v1/admin/jobs').catch(() => ({jobs: []})),
      ]);
      setOpsSettings({
        campusIsolationMode:
          (overviewRes.settings.campusIsolationMode as OpsSettings['campusIsolationMode']) || 'STRICT_CAMPUS',
        onboardingMode: (overviewRes.settings.onboardingMode as OpsSettings['onboardingMode']) || 'INSTANT',
        alertRecipientEmail: overviewRes.settings.alertRecipientEmail || currentUserEmail || '',
      });
      setRequests(reqRes.requests ?? []);
      setMetrics(monRes);
      setOverrides(ovRes.overrides ?? []);
      setBgJobs(jobsRes.jobs ?? []);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to load operations console.');
    } finally {
      setLoading(false);
    }
  }, [currentUserEmail, onNotice]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveGovernance = async () => {
    setSavingGovernance(true);
    try {
      await apiFetch('/api/v1/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(opsSettings),
      });
      onNotice('ok', 'Multi-campus isolation, onboarding mode, and alert email saved.');
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to save governance settings.');
    } finally {
      setSavingGovernance(false);
    }
  };

  const handleApproveRequest = async (row: OnboardingRequestRow) => {
    setActionBusyId(row.id);
    try {
      const res = await apiFetch<{
        request: OnboardingRequestRow;
        staffId?: string;
        temporaryPassword?: string;
        alreadyApproved?: boolean;
      }>(`/api/v1/admin/onboarding-requests/${row.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({notes: 'Approved via Admin Control Panel'}),
      });
      if (res.temporaryPassword && res.staffId) {
        setApprovedCreds({
          hospitalName: row.hospitalName,
          adminEmail: row.adminEmail,
          staffId: res.staffId,
          temporaryPassword: res.temporaryPassword,
        });
      }
      onNotice('ok', `Approved and provisioned isolated workspace for ${row.hospitalName}.`);
      onInstitutionsChanged?.();
      await loadAll();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to approve request.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectRequest = async (row: OnboardingRequestRow) => {
    setActionBusyId(row.id);
    try {
      await apiFetch(`/api/v1/admin/onboarding-requests/${row.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({notes: 'Declined by system administrator'}),
      });
      onNotice('ok', `Declined onboarding request ${row.requestCode}.`);
      await loadAll();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to reject request.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDownloadBackup = async (format: 'json' | 'sql') => {
    setBackupBusy(format);
    try {
      const res = await authFetch(`/api/v1/admin/backup/${format}`);
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || `Backup download failed (${res.status})`);
      }
      const blob = await res.blob();
      const stamp = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `opes-cdms-backup-${stamp}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotice('ok', `Downloaded sanitized ${format.toUpperCase()} backup (password hashes & MFA secrets excluded).`);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Backup download failed.');
    } finally {
      setBackupBusy(null);
    }
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const data = (parsed['data'] && typeof parsed['data'] === 'object'
        ? (parsed['data'] as Record<string, unknown>)
        : parsed) as Record<string, unknown>;
      setRestoreCandidate({
        fileName: file.name,
        payload: parsed,
        summary: {
          departments: Array.isArray(data['departments']) ? data['departments'].length : 0,
          tenants: Array.isArray(data['tenants']) ? data['tenants'].length : 0,
          overrides: Array.isArray(data['departmentOverrides']) ? data['departmentOverrides'].length : 0,
          blogPosts: Array.isArray(data['blogPosts']) ? data['blogPosts'].length : 0,
          hasSettings: Array.isArray(data['platformSettings']) && data['platformSettings'].length > 0,
        },
      });
    } catch {
      onNotice('err', 'Invalid JSON backup file. Choose a snapshot exported from OPES CDMS.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreCandidate) return;
    setBackupBusy('restore');
    try {
      const res = await apiFetch<{
        restored: {
          departmentsRestored: number;
          institutionsRestored: number;
          overridesRestored: number;
          blogPostsRestored: number;
          settingsRestored: boolean;
        };
      }>('/api/v1/admin/backup/restore', {
        method: 'POST',
        body: JSON.stringify(restoreCandidate.payload),
      });
      const r = res.restored;
      setRestoreCandidate(null);
      onNotice(
        'ok',
        `Safe snapshot import finished: ${r.departmentsRestored} dept(s), ${r.institutionsRestored} campus(es), ${r.overridesRestored} override(s), ${r.blogPostsRestored} article(s)${r.settingsRestored ? ', settings' : ''} processed.`,
      );
      onInstitutionsChanged?.();
      onDepartmentOverridesChanged?.();
      await loadAll();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Backup restore failed.');
    } finally {
      setBackupBusy(null);
    }
  };

  const handleSendHealthAlert = async () => {
    setAlertBusy(true);
    try {
      const res = await apiFetch<{sentTo: string; status: string; provider: string}>(
        '/api/v1/admin/monitoring/alert-test',
        {
          method: 'POST',
          body: JSON.stringify({to: opsSettings.alertRecipientEmail.trim()}),
        },
      );
      onNotice('ok', `Health alert dispatched to ${res.sentTo} (${res.status} via ${res.provider}).`);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Health alert test failed.');
    } finally {
      setAlertBusy(false);
    }
  };

  const handleSaveOverride = async () => {
    if (!customHeaderTitle.trim()) {
      onNotice('err', 'Enter a custom department letterhead title.');
      return;
    }
    setSavingOverride(true);
    try {
      await apiFetch('/api/v1/admin/department-overrides', {
        method: 'POST',
        body: JSON.stringify({
          departmentCode: deptCode,
          customHeaderTitle: customHeaderTitle.trim(),
          customSubtitle: customSubtitle.trim(),
          accentHex,
          slaHours: Number(slaHours) || 24,
          escalationEmail: escalationEmail.trim(),
        }),
      });
      onNotice('ok', `Saved custom branding & ${slaHours}h SLA rule for ${deptCode}.`);
      setCustomHeaderTitle('');
      setCustomSubtitle('');
      setEscalationEmail('');
      onDepartmentOverridesChanged?.();
      await loadAll();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to save department override.');
    } finally {
      setSavingOverride(false);
    }
  };

  const handleDeleteOverride = async (code: string) => {
    try {
      await apiFetch(`/api/v1/admin/department-overrides/${encodeURIComponent(code)}`, {method: 'DELETE'});
      onNotice('ok', `Removed custom branding override for ${code}.`);
      onDepartmentOverridesChanged?.();
      await loadAll();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to remove override.');
    }
  };

  const handleRunSlaReminders = async () => {
    setSlaBusy(true);
    try {
      const res = await apiFetch<{evaluatedDrafts: number; alertsSent: number}>('/api/v1/admin/sla/send-reminders', {
        method: 'POST',
      });
      onNotice(
        'ok',
        `SLA check finished: evaluated ${res.evaluatedDrafts} overdue draft(s), dispatched ${res.alertsSent} reminder email(s).`,
      );
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'SLA reminder check failed.');
    } finally {
      setSlaBusy(false);
    }
  };

  const pendingRequests = requests.filter((r) => r.status === 'PENDING');

  return (
    <div dir={dir} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-navy tracking-tight">
            {t('adm.opsTitle')}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {t('adm.opsSub')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 h-10 px-3 rounded-md border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:border-navy cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('adm.refresh')}
        </button>
      </div>

      {/* ── Live Infrastructure Metrics Strip ──────────────────────────────── */}
      {metrics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          {[
            {
              label: t('adm.dbSize'),
              value: metrics.database.sizePretty,
              sub: `${metrics.readiness.tablesPresent} · ${metrics.readiness.templatesSeeded}`,
              icon: Database,
              color: 'text-indigo-600',
            },
            {
              label: t('adm.memory'),
              value: `${metrics.runtime.rssMb} MB`,
              sub: `${metrics.runtime.heapUsedMb}/${metrics.runtime.heapTotalMb} MB · ${metrics.runtime.nodeVersion}`,
              icon: Server,
              color: 'text-teal-600',
            },
            {
              label: t('adm.uptime'),
              value: formatUptime(metrics.runtime.uptimeSeconds),
              sub: `${metrics.runtime.cpuCount} vCPU · ${metrics.runtime.platform}`,
              icon: Activity,
              color: 'text-emerald-600',
            },
            {
              label: t('adm.activeQueues'),
              value: `${metrics.queues.pendingReviews + metrics.queues.openDeficiencies}`,
              sub: `${metrics.queues.pendingReviews} reviews · ${metrics.queues.openDeficiencies} deficiencies · ${metrics.queues.pendingOnboarding} onboarding`,
              icon: Bell,
              color: 'text-amber-600',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="bg-white border border-slate-200 rounded-md p-4 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 truncate">{card.label}</span>
                  <Icon className={`w-4 h-4 shrink-0 ${card.color}`} />
                </div>
                <div className="mt-2 font-display text-xl font-bold text-navy tabular-nums" dir="ltr">{card.value}</div>
                <div className="mt-1 text-xs text-slate-500 truncate" dir="ltr">{card.sub}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── 1. Multi-Campus Isolation & Public Onboarding Controls ─────────── */}
      <section className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
          <h3 className="text-base font-bold text-navy">{t('adm.govTitle')}</h3>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Multi-Campus Data Behavior</span>
            <select
              value={opsSettings.campusIsolationMode}
              onChange={(e) =>
                setOpsSettings((prev) => ({
                  ...prev,
                  campusIsolationMode: e.target.value as OpsSettings['campusIsolationMode'],
                }))
              }
              className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-navy focus:outline-none"
            >
              <option value="STRICT_CAMPUS">Strict Campus Isolation (All records scoped)</option>
              <option value="SHARED_PATIENTS">Shared Patients, Scoped Charts &amp; Vault</option>
              <option value="INTAKE_ONLY">Intake Queue Only (Shared clinical DB)</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Public /get-started Onboarding Mode</span>
            <select
              value={opsSettings.onboardingMode}
              onChange={(e) =>
                setOpsSettings((prev) => ({
                  ...prev,
                  onboardingMode: e.target.value as OpsSettings['onboardingMode'],
                }))
              }
              className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-navy focus:outline-none"
            >
              <option value="INSTANT">Instant 60-Second Self-Provisioning</option>
              <option value="APPROVAL_REQUIRED">Request Access (Admin Approval Queue)</option>
              <option value="ADMIN_ONLY">Closed (Admin Creates Hospitals Only)</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">System Health &amp; SLA Alert Email</span>
            <input
              type="email"
              value={opsSettings.alertRecipientEmail}
              onChange={(e) => setOpsSettings((prev) => ({...prev, alertRecipientEmail: e.target.value}))}
              placeholder="ops-alerts@hospital.org"
              className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-navy focus:outline-none"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            Switching campuses in the workspace header immediately enforces the selected isolation rule across Patients, Records, and Vault.
          </p>
          <button
            type="button"
            disabled={savingGovernance}
            onClick={() => void handleSaveGovernance()}
            className="h-10 px-4 rounded-md bg-navy text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
          >
            {savingGovernance ? t('price.processing') : t('adm.saveGov')}
          </button>
        </div>
      </section>

      {/* ── 2. One-Click Backups & Health Alerts ───────────────────────────── */}
      <section className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-indigo-600 shrink-0" />
            <div>
              <h3 className="text-base font-bold text-navy">{t('adm.backupTitle')}</h3>
              <p className="text-xs text-slate-500">
                Export clean, restore-ready snapshots anytime. Password hashes and MFA secrets are automatically scrubbed.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={() => void handleDownloadBackup('json')}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md border border-slate-300 bg-white text-sm font-semibold text-navy hover:border-navy disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              {backupBusy === 'json' ? t('price.processing') : t('adm.dlJson')}
            </button>
            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={() => void handleDownloadBackup('sql')}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md bg-navy text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-white" />
              {backupBusy === 'sql' ? t('price.processing') : t('adm.dlSql')}
            </button>
            <label className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md border border-slate-300 bg-white text-sm font-semibold text-navy hover:border-navy cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-emerald-700" />
              Restore JSON
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleSelectRestoreFile(e)}
                className="hidden"
              />
            </label>
            <button
              type="button"
              disabled={alertBusy}
              onClick={() => void handleSendHealthAlert()}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:border-navy disabled:opacity-50 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5 text-teal-600" />
              {alertBusy ? t('deliv.sending') : t('adm.sendTestAlert')}
            </button>
          </div>
        </div>

        {restoreCandidate && (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
            <div className="space-y-0.5">
              <div className="font-bold">Ready to restore safe configuration from {restoreCandidate.fileName}</div>
              <div>
                Non-destructive upsert: {restoreCandidate.summary.departments} department(s),{' '}
                {restoreCandidate.summary.tenants} campus(es), {restoreCandidate.summary.overrides} override(s),{' '}
                {restoreCandidate.summary.blogPosts} article(s)
                {restoreCandidate.summary.hasSettings ? ', platform settings' : ''}. Existing records and credentials are preserved.
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={backupBusy === 'restore'}
                onClick={() => void handleConfirmRestore()}
                className="h-9 px-3 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
              >
                {backupBusy === 'restore' ? 'Restoring…' : 'Confirm Import'}
              </button>
              <button
                type="button"
                onClick={() => setRestoreCandidate(null)}
                className="h-9 px-3 rounded-md border border-amber-300 bg-white text-xs text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {metrics && metrics.database.topTables.length > 0 && (
          <div className="border-t border-slate-100 pt-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Largest PostgreSQL Tables (Live Row Estimates)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 text-xs">
              {metrics.database.topTables.slice(0, 8).map((tbl) => (
                <div
                  key={tbl.tableName}
                  className="flex items-center justify-between gap-2 border border-slate-200 rounded px-2.5 py-1.5 min-w-0"
                >
                  <span className="font-mono text-xs text-slate-700 truncate">{tbl.tableName}</span>
                  <span className="font-mono text-xs font-semibold text-navy tabular-nums shrink-0">
                    {tbl.rowEstimate.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ── 3. Hospital Onboarding Approval Queue ──────────────────────────── */}
      <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <div>
              <h3 className="text-base font-bold text-navy">
                {t('adm.onbTitle', {count: requests.length})}
              </h3>
              <p className="text-xs text-slate-500">
                {pendingRequests.length > 0
                  ? `${pendingRequests.length} clinic(s) awaiting administrator approval.`
                  : 'All hospital self-onboarding requests and instant provisions are logged here.'}
              </p>
            </div>
          </div>
        </div>

        {approvedCreds && (
          <div className="mx-5 mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-4 flex items-start justify-between gap-3 text-xs text-emerald-950">
            <div className="space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Workspace Provisioned for {approvedCreds.hospitalName}
              </div>
              <div>
                Share these one-time credentials with <strong>{approvedCreds.adminEmail}</strong>:
              </div>
              <div className="font-mono text-xs pt-0.5">
                Staff ID: <strong>{approvedCreds.staffId}</strong> · Temporary Password:{' '}
                <strong>{approvedCreds.temporaryPassword}</strong>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setApprovedCreds(null)}
              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
              aria-label="Dismiss credentials"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-4">Hospital / Facility</th>
                <th className="py-2.5 px-4">Location</th>
                <th className="py-2.5 px-4">Administrator</th>
                <th className="py-2.5 px-4">Mode / Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No public hospital onboarding requests yet. Clinics can register at <span className="font-mono">/get-started</span>.
                  </td>
                </tr>
              ) : (
                requests.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-navy">{r.hospitalName}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {r.requestCode} · {r.facilityType}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {r.city}, {r.country}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{r.adminName}</div>
                      <div className="text-xs text-slate-500">{r.adminEmail}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div
                        className={`font-semibold ${
                          r.status === 'APPROVED'
                            ? 'text-emerald-700'
                            : r.status === 'REJECTED'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {r.status}
                      </div>
                      <div className="text-xs text-slate-500">
                        {r.modeUsed}
                        {r.provisionedStaffId ? ` · ${r.provisionedStaffId}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {r.status === 'PENDING' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={actionBusyId === r.id}
                            onClick={() => void handleApproveRequest(r)}
                            className="h-9 px-3 rounded-md bg-navy text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                          >
                            {actionBusyId === r.id ? t('price.processing') : t('adm.approveProvision')}
                          </button>
                          <button
                            type="button"
                            disabled={actionBusyId === r.id}
                            onClick={() => void handleRejectRequest(r)}
                            className="h-9 px-3 rounded-md border border-slate-300 bg-white text-sm font-medium text-red-700 hover:border-red-300 disabled:opacity-50 cursor-pointer"
                          >
                            {t('adm.decline')}
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {r.reviewerEmail ? `Reviewed by ${r.reviewerEmail}` : 'Completed'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── 4. Per-Department Custom Branding & Automated SLA Reminders ─────── */}
      <section className="bg-white border border-slate-200 rounded-md p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-violet-600 shrink-0" />
            <div>
              <h3 className="text-base font-bold text-navy">
                {t('adm.deptBrandTitle')}
              </h3>
              <p className="text-xs text-slate-500">
                Assign department-specific document headers, accent colors, and overdue draft sign-off SLA limits.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={slaBusy}
            onClick={() => void handleRunSlaReminders()}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md border border-slate-300 bg-white text-sm font-semibold text-navy hover:border-navy disabled:opacity-50 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 text-amber-600" />
            {slaBusy ? t('price.processing') : t('adm.runSla')}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end border-t border-slate-100 pt-4">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600">Department</span>
            <select
              value={deptCode}
              onChange={(e) => setDeptCode(e.target.value)}
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-800 focus:border-navy focus:outline-none"
            >
              {departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 sm:col-span-1 lg:col-span-2">
            <span className="text-xs font-semibold text-slate-600">Custom Header Title</span>
            <input
              type="text"
              value={customHeaderTitle}
              onChange={(e) => setCustomHeaderTitle(e.target.value)}
              placeholder="e.g. Maternal & Neonatal Care Unit"
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-800 focus:border-navy focus:outline-none"
            />
          </label>
          <label className="block space-y-1 sm:col-span-1">
            <span className="text-xs font-semibold text-slate-600">SLA Limit (hrs)</span>
            <input
              type="number"
              min={1}
              max={720}
              value={slaHours}
              onChange={(e) => setSlaHours(Number(e.target.value) || 24)}
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-800 tabular-nums focus:border-navy focus:outline-none"
            />
          </label>
          <label className="block space-y-1 sm:col-span-1">
            <span className="text-xs font-semibold text-slate-600">Escalation Email</span>
            <input
              type="email"
              value={escalationEmail}
              onChange={(e) => setEscalationEmail(e.target.value)}
              placeholder="head@hospital.org"
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-800 focus:border-navy focus:outline-none"
            />
          </label>
          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-1">
            <input
              type="color"
              value={accentHex}
              onChange={(e) => setAccentHex(e.target.value)}
              aria-label="Department accent color"
              className="w-10 h-10 rounded border border-slate-300 cursor-pointer bg-white p-0.5 shrink-0"
            />
            <button
              type="button"
              disabled={savingOverride}
              onClick={() => void handleSaveOverride()}
              className="flex-1 h-10 px-3 rounded-md bg-navy text-sm font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
            >
              {savingOverride ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-600">Optional Print Subtitle / Ward Tagline</span>
          <input
            type="text"
            value={customSubtitle}
            onChange={(e) => setCustomSubtitle(e.target.value)}
            placeholder="e.g. 24/7 Level-1 Trauma & Resuscitation Protocol · Accredited Unit"
            className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-navy focus:outline-none"
          />
        </label>

        {overrides.length > 0 ? (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
            {overrides.map((ov) => (
              <div
                key={ov.departmentCode}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded-sm mt-0.5 shrink-0 border border-slate-200"
                    style={{backgroundColor: ov.accentHex}}
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-navy">
                      <span className="font-mono text-slate-500 mr-1.5">{ov.departmentCode}</span>
                      {ov.customHeaderTitle}
                    </div>
                    <div className="text-xs text-slate-500">
                      {ov.customSubtitle ? `${ov.customSubtitle} · ` : ''}
                      SLA: <strong className="tabular-nums">{ov.slaHours}h</strong>
                      {ov.escalationEmail ? ` · Escalates to ${ov.escalationEmail}` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteOverride(ov.departmentCode)}
                  className="inline-flex items-center gap-1 h-9 px-2.5 rounded-md border border-slate-200 text-sm text-red-700 hover:border-red-300 cursor-pointer shrink-0 self-start sm:self-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0" />
            <span>No department overrides configured yet. All departments currently use the primary hospital letterhead and default 24h SLA.</span>
          </div>
        )}
      </section>

      <HealthNetworkAdminSection />

      {/* ── 4.5 Durable PostgreSQL Job Queue (FOR UPDATE SKIP LOCKED) ────────── */}
      <section className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-navy">Durable Background Job Queue (PostgreSQL Worker)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Crash-safe background tasks processed with transactional <span className="font-mono">FOR UPDATE SKIP LOCKED</span> worker locking and exponential backoff.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {id: 'WATCHED_FOLDER_INGEST', label: 'Scan Folder Ingest'},
                {id: 'SLA_ESCALATION_SWEEP', label: 'SLA Escalation'},
                {id: 'SCHEDULED_BACKUP', label: 'Snapshot Backup'},
                {id: 'DHIS2_SYNC', label: 'DHIS2 IDSR Sync'},
              ] as const
            ).map((jt) => (
              <button
                key={jt.id}
                type="button"
                disabled={jobBusy}
                onClick={async () => {
                  setJobBusy(true);
                  try {
                    const res = await apiFetch<{enqueued: boolean; job?: BackgroundJobRow}>('/api/v1/admin/jobs/trigger', {
                      method: 'POST',
                      body: JSON.stringify({jobType: jt.id, runImmediately: true}),
                    });
                    onNotice('ok', `Executed ${jt.label}${res.job ? ` (${res.job.jobUid})` : ''}.`);
                    await loadAll();
                  } catch (err) {
                    onNotice('err', err instanceof Error ? err.message : 'Job trigger failed.');
                  } finally {
                    setJobBusy(false);
                  }
                }}
                className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy disabled:opacity-50 cursor-pointer"
              >
                Run {jt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-md text-xs">
          {bgJobs.length === 0 ? (
            <div className="p-4 text-center text-slate-500">No background worker runs recorded yet. Trigger a worker job above to execute immediately.</div>
          ) : (
            bgJobs.slice(0, 12).map((job) => (
              <div key={job.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-navy">{job.jobUid}</span>
                    <span className="font-semibold text-slate-800">{job.jobType}</span>
                    <span
                      className={`font-mono font-bold ${
                        job.status === 'COMPLETED'
                          ? 'text-teal-clinical'
                          : job.status === 'FAILED'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {job.status}
                    </span>
                  </div>
                  <div className="text-slate-500 tabular-nums mt-0.5">
                    Attempts: {job.attempts}/{job.maxAttempts} · Scheduled: {new Date(job.runAt).toLocaleString()}
                    {job.lastError ? ` · Error: ${job.lastError}` : ''}
                  </div>
                </div>
                {job.status === 'FAILED' && (
                  <button
                    type="button"
                    disabled={jobBusy}
                    onClick={async () => {
                      setJobBusy(true);
                      try {
                        await apiFetch(`/api/v1/admin/jobs/${job.id}/retry`, {method: 'POST'});
                        onNotice('ok', `Re-queued job ${job.jobUid}.`);
                        await loadAll();
                      } catch (err) {
                        onNotice('err', err instanceof Error ? err.message : 'Unable to retry job.');
                      } finally {
                        setJobBusy(false);
                      }
                    }}
                    className="px-2.5 py-1 rounded border border-red-300 text-red-700 font-semibold cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* ── 5. SEO, Discovery & Health Endpoints Directory ──────────────────── */}
      <section className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
        <div>
          <h3 className="text-base font-bold text-navy">SEO, Indexing &amp; System Endpoints</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Quickly inspect live XML/HTML sitemaps, crawler instructions, readiness probe, and public catalog feeds.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {[
            {label: 'Styled Sitemap (XML / HTML)', path: '/sitemap.xml'},
            {label: 'Forms Sitemap', path: '/sitemap-forms.xml'},
            {label: 'Crawler Policy (robots.txt)', path: '/robots.txt'},
            {label: 'AI Discovery (llms.txt)', path: '/llms.txt'},
            {label: 'Readiness Probe (/readyz)', path: '/readyz'},
            {label: 'Public Forms API Feed', path: '/api/v1/public/forms?pageSize=20'},
          ].map((ep) => (
            <a
              key={ep.path}
              href={ep.path}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-2 rounded-md border border-slate-200 px-3 py-2.5 hover:border-navy text-slate-800 transition-colors"
            >
              <div className="min-w-0">
                <div className="font-semibold text-navy truncate">{ep.label}</div>
                <div className="font-mono text-[11px] text-slate-500 truncate">{ep.path}</div>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
