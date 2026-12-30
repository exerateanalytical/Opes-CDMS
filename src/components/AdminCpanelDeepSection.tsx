import {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  Database,
  Download,
  Flag,
  KeyRound,
  RefreshCw,
  Search,
  Send,
  ServerCrash,
  ShieldAlert,
  Trash2,
  UserX,
  Webhook,
} from 'lucide-react';
import {apiFetch} from '../lib/api.ts';
import {authFetch} from '../lib/firebase.ts';

interface AdminCpanelDeepSectionProps {
  onNotice: (tone: 'ok' | 'err', text: string) => void;
}

type DeepTab = 'sessions' | 'failed' | 'maintenance' | 'backups' | 'webhooks';

interface SessionRow {
  id: number;
  jtiPreview: string;
  userEmail: string;
  userName: string;
  userRole: string;
  authType: string;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  revokedByEmail: string;
  isActive: boolean;
}

interface FailedLoginRow {
  id: number;
  identifier: string;
  ipAddress: string;
  userAgent: string;
  authChannel: string;
  reason: string;
  createdAt: string;
}

interface OpsSettingsState {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  featureFlags: Record<string, boolean>;
  backupScheduleEnabled: boolean;
  backupScheduleIntervalHours: number;
  backupRetentionCount: number;
}

interface FlagMeta {
  key: string;
  label: string;
  description: string;
}

interface BackupRow {
  id: number;
  backupCode: string;
  triggerType: string;
  status: string;
  sizeBytes: number;
  recordCountsJson: Record<string, number>;
  createdByEmail: string;
  errorMessage?: string;
  createdAt: string;
}

interface ErrorLogRow {
  id: number;
  level: string;
  requestId: string;
  method: string;
  route: string;
  statusCode: number;
  message: string;
  detailsJson: Record<string, unknown>;
  createdAt: string;
}

interface WebhookRow {
  id: number;
  deliveryCode: string;
  eventType: string;
  targetUrl: string;
  status: string;
  httpStatus: number | null;
  attemptCount: number;
  lastError: string;
  responsePreview: string;
  deliveredAt: string | null;
  createdAt: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminCpanelDeepSection({onNotice}: AdminCpanelDeepSectionProps) {
  const [tab, setTab] = useState<DeepTab>('sessions');
  const [loading, setLoading] = useState(false);

  // Sessions & Failed logins
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [includeRevoked, setIncludeRevoked] = useState(false);
  const [failedLogins, setFailedLogins] = useState<FailedLoginRow[]>([]);
  const [failedSearch, setFailedSearch] = useState('');

  // Maintenance & Feature flags
  const [opsSettings, setOpsSettings] = useState<OpsSettingsState>({
    maintenanceMode: false,
    maintenanceMessage: 'Scheduled platform maintenance is in progress. Please check back shortly.',
    featureFlags: {},
    backupScheduleEnabled: false,
    backupScheduleIntervalHours: 24,
    backupRetentionCount: 10,
  });
  const [flagMeta, setFlagMeta] = useState<FlagMeta[]>([]);
  const [savingOps, setSavingOps] = useState(false);

  // Backups & Error logs
  const [backups, setBackups] = useState<BackupRow[]>([]);
  const [runningBackup, setRunningBackup] = useState(false);
  const [errorLogs, setErrorLogs] = useState<ErrorLogRow[]>([]);
  const [errorLevelFilter, setErrorLevelFilter] = useState('');
  const [errorSearch, setErrorSearch] = useState('');

  // Webhooks
  const [deliveries, setDeliveries] = useState<WebhookRow[]>([]);
  const [whStatusFilter, setWhStatusFilter] = useState('');
  const [whTestUrl, setWhTestUrl] = useState('');
  const [whTestEvent, setWhTestEvent] = useState('system.ping');
  const [sendingWh, setSendingWh] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);

  // SMS & WhatsApp Clinical Messaging Gateway
  const [smsStatus, setSmsStatus] = useState<{
    smsProvider: string;
    smsConfigured: boolean;
    whatsappConfigured: boolean;
    expoPushEnabled: boolean;
    fromIdentifier: string;
  } | null>(null);
  const [smsTo, setSmsTo] = useState('');
  const [smsChannel, setSmsChannel] = useState<'SMS' | 'WHATSAPP'>('SMS');
  const [smsBody, setSmsBody] = useState('OPES CDMS test clinical alert: SMS gateway verified.');
  const [sendingSms, setSendingSms] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{sessions: SessionRow[]}>(
        `/api/v1/admin/cpanel/sessions?includeRevoked=${includeRevoked ? 'true' : 'false'}`,
      );
      setSessions(res.sessions || []);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to load active sessions.');
    } finally {
      setLoading(false);
    }
  }, [includeRevoked, onNotice]);

  useEffect(() => {
    if (tab !== 'webhooks') return;
    void apiFetch<{
      messaging?: {
        smsProvider: string;
        smsConfigured: boolean;
        whatsappConfigured: boolean;
        expoPushEnabled: boolean;
        fromIdentifier: string;
      };
    }>('/api/v1/ops/messaging-status')
      .then((res) => setSmsStatus(res.messaging ?? null))
      .catch(() => setSmsStatus(null));
  }, [tab]);

  const handleSendTestSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsTo.trim() || !smsBody.trim()) return;
    setSendingSms(true);
    try {
      const res = await authFetch('/api/v1/ops/send-sms', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({to: smsTo.trim(), body: smsBody.trim(), channel: smsChannel}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        delivered?: boolean;
        provider?: string;
        error?: string;
      };
      if (res.ok && data.delivered) {
        onNotice('ok', `Test ${smsChannel} dispatched via ${data.provider || 'gateway'}.`);
      } else {
        onNotice('err', data.error || 'SMS gateway not configured — add Twilio or Africa’s Talking env vars.');
      }
    } finally {
      setSendingSms(false);
    }
  };

  const loadFailedLogins = useCallback(async () => {
    setLoading(true);
    try {
      const q = failedSearch.trim() ? `?q=${encodeURIComponent(failedSearch.trim())}` : '';
      const res = await apiFetch<{attempts: FailedLoginRow[]}>(`/api/v1/admin/cpanel/failed-logins${q}`);
      setFailedLogins(res.attempts || []);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to load failed login attempts.');
    } finally {
      setLoading(false);
    }
  }, [failedSearch, onNotice]);

  const loadOpsSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{settings: OpsSettingsState; featureFlagMetadata: FlagMeta[]}>(
        '/api/v1/admin/cpanel/ops-settings',
      );
      if (res.settings) setOpsSettings(res.settings);
      setFlagMeta(res.featureFlagMetadata || []);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to load ops settings.');
    } finally {
      setLoading(false);
    }
  }, [onNotice]);

  const loadBackupsAndLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (errorLevelFilter) params.set('level', errorLevelFilter);
      if (errorSearch.trim()) params.set('q', errorSearch.trim());
      const [bRes, lRes, sRes] = await Promise.all([
        apiFetch<{backups: BackupRow[]}>('/api/v1/admin/cpanel/backups'),
        apiFetch<{logs: ErrorLogRow[]}>(`/api/v1/admin/cpanel/error-logs?${params.toString()}`),
        apiFetch<{settings: OpsSettingsState}>('/api/v1/admin/cpanel/ops-settings'),
      ]);
      setBackups(bRes.backups || []);
      setErrorLogs(lRes.logs || []);
      if (sRes.settings) setOpsSettings(sRes.settings);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to load backups and server logs.');
    } finally {
      setLoading(false);
    }
  }, [errorLevelFilter, errorSearch, onNotice]);

  const loadWebhooks = useCallback(async () => {
    setLoading(true);
    try {
      const q = whStatusFilter ? `?status=${encodeURIComponent(whStatusFilter)}` : '';
      const res = await apiFetch<{deliveries: WebhookRow[]}>(`/api/v1/admin/cpanel/webhooks${q}`);
      setDeliveries(res.deliveries || []);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to load webhook deliveries.');
    } finally {
      setLoading(false);
    }
  }, [whStatusFilter, onNotice]);

  useEffect(() => {
    if (tab === 'sessions') void loadSessions();
    if (tab === 'failed') void loadFailedLogins();
    if (tab === 'maintenance') void loadOpsSettings();
    if (tab === 'backups') void loadBackupsAndLogs();
    if (tab === 'webhooks') void loadWebhooks();
  }, [tab, loadSessions, loadFailedLogins, loadOpsSettings, loadBackupsAndLogs, loadWebhooks]);

  const handleRevokeSession = async (id: number) => {
    try {
      await apiFetch(`/api/v1/admin/cpanel/sessions/${id}/revoke`, {method: 'POST'});
      onNotice('ok', 'Session revoked immediately.');
      void loadSessions();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to revoke session.');
    }
  };

  const handleRevokeAllUser = async (email: string) => {
    try {
      const res = await apiFetch<{revokedCount: number}>('/api/v1/admin/cpanel/sessions/revoke-user', {
        method: 'POST',
        body: JSON.stringify({email}),
      });
      onNotice('ok', `Revoked ${res.revokedCount} active session(s) for ${email}.`);
      void loadSessions();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to revoke user sessions.');
    }
  };

  const handleSaveOps = async (patch: Partial<OpsSettingsState>) => {
    setSavingOps(true);
    try {
      const res = await apiFetch<{settings: OpsSettingsState}>('/api/v1/admin/cpanel/ops-settings', {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      if (res.settings) setOpsSettings(res.settings);
      onNotice('ok', 'Platform settings updated.');
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to update platform settings.');
    } finally {
      setSavingOps(false);
    }
  };

  const handleRunBackup = async () => {
    setRunningBackup(true);
    try {
      const res = await apiFetch<{backup: BackupRow}>('/api/v1/admin/cpanel/backups/run', {method: 'POST'});
      onNotice('ok', `Backup ${res.backup.backupCode} created (${formatBytes(res.backup.sizeBytes)}).`);
      void loadBackupsAndLogs();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Backup snapshot failed.');
    } finally {
      setRunningBackup(false);
    }
  };

  const handleDownloadBackup = async (row: BackupRow) => {
    try {
      const resp = await authFetch(`/api/v1/admin/cpanel/backups/${row.id}/download`);
      if (!resp.ok) throw new Error('Download failed.');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${row.backupCode}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to download backup.');
    }
  };

  const handleDeleteBackup = async (id: number) => {
    try {
      await apiFetch(`/api/v1/admin/cpanel/backups/${id}`, {method: 'DELETE'});
      onNotice('ok', 'Backup snapshot deleted.');
      void loadBackupsAndLogs();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Unable to delete backup.');
    }
  };

  const handleSendTestWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whTestUrl.trim()) return;
    setSendingWh(true);
    try {
      const res = await apiFetch<{delivery: WebhookRow}>('/api/v1/admin/cpanel/webhooks/test', {
        method: 'POST',
        body: JSON.stringify({targetUrl: whTestUrl.trim(), eventType: whTestEvent.trim() || 'system.ping'}),
      });
      onNotice(
        res.delivery.status === 'DELIVERED' ? 'ok' : 'err',
        `Webhook ${res.delivery.deliveryCode}: ${res.delivery.status}${res.delivery.httpStatus ? ` (HTTP ${res.delivery.httpStatus})` : ''}`,
      );
      void loadWebhooks();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Webhook dispatch failed.');
    } finally {
      setSendingWh(false);
    }
  };

  const handleRetryWebhook = async (id: number) => {
    setRetryingId(id);
    try {
      const res = await apiFetch<{delivery: WebhookRow}>(`/api/v1/admin/cpanel/webhooks/${id}/retry`, {
        method: 'POST',
      });
      onNotice(
        res.delivery.status === 'DELIVERED' ? 'ok' : 'err',
        `Retry #${res.delivery.attemptCount}: ${res.delivery.status}${res.delivery.httpStatus ? ` (HTTP ${res.delivery.httpStatus})` : ''}`,
      );
      void loadWebhooks();
    } catch (err) {
      onNotice('err', err instanceof Error ? err.message : 'Retry failed.');
    } finally {
      setRetryingId(null);
    }
  };

  const tabs: Array<{id: DeepTab; label: string; icon: React.ComponentType<{className?: string}>}> = [
    {id: 'sessions', label: 'Active Sessions', icon: KeyRound},
    {id: 'failed', label: 'Failed Logins', icon: ShieldAlert},
    {id: 'maintenance', label: 'Maintenance & Flags', icon: Flag},
    {id: 'backups', label: 'Backups & Error Log', icon: Database},
    {id: 'webhooks', label: 'Webhook Retries', icon: Webhook},
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-navy tracking-tight">
            Security, Maintenance, Backups &amp; Webhooks
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Force sign-out active staff sessions, inspect failed sign-ins, toggle maintenance mode &amp; feature flags, manage scheduled backups, view server errors, and retry webhooks.
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2.5">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                active
                  ? 'border-navy bg-navy text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-navy'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ── Active Sessions Tab ───────────────────────────────────────────── */}
      {tab === 'sessions' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeRevoked}
                onChange={(e) => setIncludeRevoked(e.target.checked)}
                className="rounded border-slate-300"
              />
              Show revoked &amp; expired sessions
            </label>
            <button
              type="button"
              onClick={() => void loadSessions()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:border-navy cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Role / Auth</th>
                  <th className="py-2.5 px-3">IP / Browser</th>
                  <th className="py-2.5 px-3">Issued</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No tracked sessions found. New sign-ins appear here immediately.
                    </td>
                  </tr>
                ) : (
                  sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{s.userName || s.userEmail}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{s.userEmail} · #{s.jtiPreview}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        <div className="font-bold text-navy">{s.userRole}</div>
                        <div className="text-slate-500">{s.authType}</div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[220px]">
                        <div className="font-mono text-[11px] text-slate-700">{s.ipAddress || '—'}</div>
                        <div className="text-[11px] text-slate-400 truncate" title={s.userAgent}>
                          {s.userAgent || 'Unknown client'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        <div>{new Date(s.createdAt).toLocaleString()}</div>
                        <div className="text-slate-400">Exp: {new Date(s.expiresAt).toLocaleTimeString()}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {s.revokedAt ? (
                          <span className="font-mono text-[11px] font-bold text-red-700">REVOKED</span>
                        ) : s.isActive ? (
                          <span className="font-mono text-[11px] font-bold text-emerald-700">ACTIVE</span>
                        ) : (
                          <span className="font-mono text-[11px] text-slate-400">EXPIRED</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {s.isActive && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleRevokeSession(s.id)}
                              className="px-2 py-1 rounded-md border border-red-200 text-red-700 hover:bg-red-50 font-semibold cursor-pointer"
                            >
                              Revoke
                            </button>
                            <button
                              type="button"
                              title="Revoke all sessions for this user"
                              onClick={() => void handleRevokeAllUser(s.userEmail)}
                              className="p-1 rounded-md border border-slate-200 text-slate-600 hover:border-red-300 hover:text-red-700 cursor-pointer"
                            >
                              <UserX className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Failed Logins Tab ─────────────────────────────────────────────── */}
      {tab === 'failed' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={failedSearch}
                onChange={(e) => setFailedSearch(e.target.value)}
                placeholder="Filter by email, staff ID, IP, or reason..."
                className="w-full h-9 pl-8 pr-3 rounded-md border border-slate-300 text-xs focus:border-navy focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadFailedLogins()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:border-navy cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await apiFetch('/api/v1/admin/cpanel/failed-logins', {method: 'DELETE'});
                    onNotice('ok', 'Failed login log cleared.');
                    void loadFailedLogins();
                  } catch (err) {
                    onNotice('err', err instanceof Error ? err.message : 'Unable to clear log.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Log
              </button>
            </div>
          </div>
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Identifier</th>
                  <th className="py-2.5 px-3">Channel</th>
                  <th className="py-2.5 px-3">Reason</th>
                  <th className="py-2.5 px-3">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {failedLogins.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No failed login attempts recorded.
                    </td>
                  </tr>
                ) : (
                  failedLogins.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {new Date(row.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{row.identifier || '—'}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{row.authChannel}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] font-semibold text-red-700">{row.reason}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{row.ipAddress || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Maintenance Mode & Feature Flags Tab ──────────────────────────── */}
      {tab === 'maintenance' && (
        <div className="space-y-5">
          <div className={`rounded-md border p-5 space-y-4 ${opsSettings.maintenanceMode ? 'border-amber-300 bg-amber-50/60' : 'border-slate-200 bg-white'}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-navy flex items-center gap-2">
                  <AlertTriangle className={`w-4 h-4 ${opsSettings.maintenanceMode ? 'text-amber-600' : 'text-slate-400'}`} />
                  Platform Maintenance Mode
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  When enabled, non-admin API requests return HTTP 503 with the banner message below. Admins and sign-in endpoints stay accessible.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={opsSettings.maintenanceMode}
                  onChange={(e) => setOpsSettings((prev) => ({...prev, maintenanceMode: e.target.checked}))}
                  className="w-4 h-4 rounded border-slate-300"
                />
                {opsSettings.maintenanceMode ? 'ENABLED' : 'OFF'}
              </label>
            </div>
            <input
              type="text"
              value={opsSettings.maintenanceMessage}
              onChange={(e) => setOpsSettings((prev) => ({...prev, maintenanceMessage: e.target.value}))}
              placeholder="Maintenance banner message..."
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900 focus:border-navy focus:outline-none"
            />
          </div>

          <div className="rounded-md border border-slate-200 bg-white divide-y divide-slate-100">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200">
              <h3 className="text-sm font-bold text-navy">Feature Flags</h3>
            </div>
            {flagMeta.map((flag) => {
              const enabled = Boolean(opsSettings.featureFlags[flag.key]);
              return (
                <div key={flag.key} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">{flag.label}</div>
                    <div className="text-[11px] text-slate-500 leading-snug">{flag.description}</div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-mono font-semibold cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) =>
                        setOpsSettings((prev) => ({
                          ...prev,
                          featureFlags: {...prev.featureFlags, [flag.key]: e.target.checked},
                        }))
                      }
                      className="w-4 h-4 rounded border-slate-300"
                    />
                    <span className={enabled ? 'text-emerald-700' : 'text-slate-400'}>
                      {enabled ? 'ON' : 'OFF'}
                    </span>
                  </label>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={savingOps}
              onClick={() =>
                void handleSaveOps({
                  maintenanceMode: opsSettings.maintenanceMode,
                  maintenanceMessage: opsSettings.maintenanceMessage,
                  featureFlags: opsSettings.featureFlags,
                })
              }
              className="px-5 py-2.5 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer disabled:opacity-50"
            >
              {savingOps ? 'Saving...' : 'Save Maintenance & Feature Flags'}
            </button>
          </div>
        </div>
      )}

      {/* ── Scheduled Backups & Server Error Log Tab ──────────────────────── */}
      {tab === 'backups' && (
        <div className="space-y-6">
          {/* Backup Schedule Card */}
          <div className="rounded-md border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-navy">Scheduled Platform Backups</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Automatically snapshot tenants, departments, brandings, settings, blog posts, users (no credentials), and payments.
                </p>
              </div>
              <button
                type="button"
                disabled={runningBackup}
                onClick={() => void handleRunBackup()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                {runningBackup ? 'Creating...' : 'Run Backup Now'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 h-9 cursor-pointer">
                <input
                  type="checkbox"
                  checked={opsSettings.backupScheduleEnabled}
                  onChange={(e) => setOpsSettings((prev) => ({...prev, backupScheduleEnabled: e.target.checked}))}
                  className="w-4 h-4 rounded border-slate-300"
                />
                Enable automatic schedule
              </label>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Interval (hours)</label>
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={opsSettings.backupScheduleIntervalHours}
                  onChange={(e) =>
                    setOpsSettings((prev) => ({...prev, backupScheduleIntervalHours: Number(e.target.value) || 24}))
                  }
                  className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Retain newest snapshots</label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={opsSettings.backupRetentionCount}
                    onChange={(e) =>
                      setOpsSettings((prev) => ({...prev, backupRetentionCount: Number(e.target.value) || 10}))
                    }
                    className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    disabled={savingOps}
                    onClick={() =>
                      void handleSaveOps({
                        backupScheduleEnabled: opsSettings.backupScheduleEnabled,
                        backupScheduleIntervalHours: opsSettings.backupScheduleIntervalHours,
                        backupRetentionCount: opsSettings.backupRetentionCount,
                      })
                    }
                    className="px-3 h-9 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-2 px-3">Snapshot</th>
                    <th className="py-2 px-3">Trigger</th>
                    <th className="py-2 px-3">Size</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {backups.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No backup snapshots yet. Click Run Backup Now to capture your first snapshot.
                      </td>
                    </tr>
                  ) : (
                    backups.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2 px-3">
                          <div className="font-mono font-bold text-slate-900">{b.backupCode}</div>
                          <div className="text-[11px] text-slate-500">{new Date(b.createdAt).toLocaleString()}</div>
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px]">{b.triggerType}</td>
                        <td className="py-2 px-3 font-mono text-[11px]">{formatBytes(b.sizeBytes)}</td>
                        <td className="py-2 px-3 font-mono text-[11px] font-bold">
                          <span className={b.status === 'COMPLETED' ? 'text-emerald-700' : 'text-red-700'}>
                            {b.status}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap space-x-1.5">
                          {b.status === 'COMPLETED' && (
                            <button
                              type="button"
                              onClick={() => void handleDownloadBackup(b)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-700 hover:border-navy cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              JSON
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteBackup(b.id)}
                            className="p-1 rounded-md border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Server Error Log Viewer */}
          <div className="rounded-md border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-navy flex items-center gap-2">
                <ServerCrash className="w-4 h-4 text-slate-700" />
                Server Error Log Viewer
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={errorLevelFilter}
                  onChange={(e) => setErrorLevelFilter(e.target.value)}
                  className="h-8 px-2 rounded-md border border-slate-300 bg-white text-xs"
                >
                  <option value="">All Levels</option>
                  <option value="error">Error</option>
                  <option value="warn">Warn</option>
                </select>
                <input
                  type="text"
                  value={errorSearch}
                  onChange={(e) => setErrorSearch(e.target.value)}
                  placeholder="Search route or message..."
                  className="h-8 px-2.5 rounded-md border border-slate-300 text-xs w-48"
                />
                <button
                  type="button"
                  onClick={() => void loadBackupsAndLogs()}
                  className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
                >
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiFetch('/api/v1/admin/cpanel/error-logs', {method: 'DELETE'});
                      onNotice('ok', 'Server error logs cleared.');
                      void loadBackupsAndLogs();
                    } catch (err) {
                      onNotice('err', err instanceof Error ? err.message : 'Unable to clear logs.');
                    }
                  }}
                  className="h-8 px-2.5 rounded-md border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-2 px-3">Time</th>
                    <th className="py-2 px-3">Level</th>
                    <th className="py-2 px-3">Route</th>
                    <th className="py-2 px-3">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {errorLogs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-500">
                        Zero server errors recorded.
                      </td>
                    </tr>
                  ) : (
                    errorLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(l.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] font-bold">
                          <span className={l.level === 'error' ? 'text-red-700' : 'text-amber-700'}>
                            {l.level.toUpperCase()} {l.statusCode}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-700">
                          {l.method} {l.route}
                        </td>
                        <td className="py-2 px-3 text-slate-800 max-w-md truncate" title={l.message}>
                          {l.message}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── Webhook Delivery & Retry Log Tab ──────────────────────────────── */}
      {tab === 'webhooks' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleSendTestWebhook(e)} className="rounded-md border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_190px_auto] gap-3 items-end">
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Test Webhook Target URL (HTTPS/HTTP public host only — private/loopback IPs blocked)
              </label>
              <input
                type="url"
                required
                value={whTestUrl}
                onChange={(e) => setWhTestUrl(e.target.value)}
                placeholder="https://example.com/webhooks/opes"
                className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs focus:border-navy focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Event Type</label>
              <input
                type="text"
                value={whTestEvent}
                onChange={(e) => setWhTestEvent(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={sendingWh}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingWh ? 'Sending...' : 'Send Test'}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={whStatusFilter}
              onChange={(e) => setWhStatusFilter(e.target.value)}
              className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs"
            >
              <option value="">All Statuses</option>
              <option value="DELIVERED">Delivered</option>
              <option value="FAILED">Failed</option>
              <option value="PENDING">Pending</option>
            </select>
            <button
              type="button"
              onClick={() => void loadWebhooks()}
              className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
            >
              Refresh
            </button>
          </div>

          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">Delivery</th>
                  <th className="py-2.5 px-3">Target URL</th>
                  <th className="py-2.5 px-3">Attempts</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Error / HTTP</th>
                  <th className="py-2.5 px-3 text-right">Retry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deliveries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No outbound webhook deliveries logged yet.
                    </td>
                  </tr>
                ) : (
                  deliveries.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-slate-900">{d.deliveryCode}</div>
                        <div className="text-[11px] text-teal-800 font-mono">{d.eventType}</div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[260px] truncate font-mono text-[11px] text-slate-700" title={d.targetUrl}>
                        {d.targetUrl}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">{d.attemptCount}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] font-bold">
                        <span className={d.status === 'DELIVERED' ? 'text-emerald-700' : d.status === 'FAILED' ? 'text-red-700' : 'text-amber-700'}>
                          {d.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 max-w-[200px] truncate" title={d.lastError || d.responsePreview}>
                        {d.httpStatus ? `HTTP ${d.httpStatus}` : ''} {d.lastError || ''}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          disabled={retryingId === d.id}
                          onClick={() => void handleRetryWebhook(d.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${retryingId === d.id ? 'animate-spin' : ''}`} />
                          Retry
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* SMS & WhatsApp Clinical Messaging Gateway */}
          <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-navy">
                  SMS &amp; WhatsApp Clinical Messaging Gateway
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Patient reminders, critical lab escalation SMS, and WhatsApp alerts via Twilio or Africa&apos;s Talking.
                </p>
              </div>
              {smsStatus && (
                <div className="font-mono text-[11px] text-slate-600">
                  Provider: <strong className="text-navy uppercase">{smsStatus.smsProvider}</strong> · SMS:{' '}
                  <strong>{smsStatus.smsConfigured ? 'Ready' : 'Env Required'}</strong> · WhatsApp:{' '}
                  <strong>{smsStatus.whatsappConfigured ? 'Ready' : 'Env Required'}</strong> · Expo Push:{' '}
                  <strong>{smsStatus.expoPushEnabled ? 'Active' : 'Off'}</strong>
                </div>
              )}
            </div>
            <form onSubmit={(e) => void handleSendTestSms(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
              <input
                type="text"
                required
                value={smsTo}
                onChange={(e) => setSmsTo(e.target.value)}
                placeholder="Recipient E.164 (+2376... / +1...)"
                className="h-9 px-3 rounded-md border border-slate-300 font-mono"
              />
              <select
                value={smsChannel}
                onChange={(e) => setSmsChannel(e.target.value as 'SMS' | 'WHATSAPP')}
                className="h-9 px-2.5 rounded-md border border-slate-300 bg-white font-semibold"
              >
                <option value="SMS">SMS Channel</option>
                <option value="WHATSAPP">WhatsApp (Twilio)</option>
              </select>
              <input
                type="text"
                required
                value={smsBody}
                onChange={(e) => setSmsBody(e.target.value)}
                placeholder="Test message text"
                className="h-9 px-3 rounded-md border border-slate-300"
              />
              <button
                type="submit"
                disabled={sendingSms}
                className="h-9 px-4 rounded-md bg-navy text-white font-semibold hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
              >
                {sendingSms ? 'Sending…' : `Send Test ${smsChannel}`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
