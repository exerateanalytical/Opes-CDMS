/**
 * @module components/DesktopFleetControlPanel
 *
 * Web Fleet Command Center for installed OPES CDMS Desktop workstations.
 * Allows hospital administrators to inspect every installed machine, require
 * approval for new installs, lock/suspend/revoke access, configure department
 * and print/export policies, force sign-out or remote-wipe offline data, push
 * hospital branding fleet-wide, and configure Windows SmartScreen signing.
 */
import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Laptop,
  Lock,
  LogOut,
  Palette,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import {apiFetch} from '../lib/api.ts';

export interface DesktopWorkstationPolicy {
  allowedDepartments: string[];
  canPrint: boolean;
  canExportPdf: boolean;
  canUseStudio: boolean;
  canUseLan: boolean;
  canSignUpStaff: boolean;
  offlineMaxDays: number;
}

export interface DesktopWorkstationRecord {
  id: number;
  workstationId: string;
  hostname: string;
  osPlatform: string;
  osRelease: string;
  appVersion: string;
  lastUserEmail: string;
  lastUserName: string;
  lastUserRole: string;
  lastIp: string;
  lanHubActive: boolean;
  connectedPeersCount: number;
  approvalStatus: 'PENDING_APPROVAL' | 'APPROVED' | 'SUSPENDED' | 'LOCKED' | 'REVOKED' | string;
  statusReason: string;
  policy: DesktopWorkstationPolicy;
  pendingCommand: string;
  brandingVersionApplied: string;
  isOnline: boolean;
  lastHeartbeatAt: string;
  approvedBy: string;
  approvedAt: string | null;
  createdAt: string;
}

interface FleetSummary {
  total: number;
  online: number;
  approved: number;
  pendingApproval: number;
  restricted: number;
}

interface DesktopFleetControlPanelProps {
  isAdmin: boolean;
  isAuthenticated: boolean;
  onSignIn?: () => void;
}

type StatusFilter = 'ALL' | 'ONLINE' | 'PENDING' | 'APPROVED' | 'RESTRICTED';

function formatRelativeTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ms).toLocaleDateString();
}

function statusMeta(status: string): {label: string; toneClass: string} {
  switch (status) {
    case 'APPROVED':
      return {label: 'Approved', toneClass: 'text-emerald-700'};
    case 'PENDING_APPROVAL':
      return {label: 'Pending Approval', toneClass: 'text-amber-700'};
    case 'LOCKED':
      return {label: 'Locked', toneClass: 'text-red-700'};
    case 'SUSPENDED':
      return {label: 'Suspended', toneClass: 'text-amber-800'};
    case 'REVOKED':
      return {label: 'Revoked', toneClass: 'text-red-800'};
    default:
      return {label: status || 'Unknown', toneClass: 'text-slate-600'};
  }
}

export function DesktopFleetControlPanel({
  isAdmin,
  isAuthenticated,
  onSignIn,
}: DesktopFleetControlPanelProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [workstations, setWorkstations] = useState<DesktopWorkstationRecord[]>([]);
  const [summary, setSummary] = useState<FleetSummary>({
    total: 0,
    online: 0,
    approved: 0,
    pendingApproval: 0,
    restricted: 0,
  });
  const [requireApproval, setRequireApproval] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [pushingAll, setPushingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  // Inline policy editor state
  const [editingPolicyWs, setEditingPolicyWs] = useState<DesktopWorkstationRecord | null>(null);
  const [policyDraft, setPolicyDraft] = useState<DesktopWorkstationPolicy>({
    allowedDepartments: [],
    canPrint: true,
    canExportPdf: true,
    canUseStudio: true,
    canUseLan: true,
    canSignUpStaff: true,
    offlineMaxDays: 7,
  });
  const [deptInput, setDeptInput] = useState('');

  // Inline destructive confirmation state (never uses window.confirm)
  const [confirmAction, setConfirmAction] = useState<{
    workstation: DesktopWorkstationRecord;
    action: 'LOCK' | 'SUSPEND' | 'REVOKE' | 'WIPE_LOCAL_DATA' | 'DELETE';
    reason: string;
  } | null>(null);

  const loadFleet = useCallback(async () => {
    if (!isAuthenticated || !isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{
        workstations?: DesktopWorkstationRecord[];
        summary?: FleetSummary;
        requireDesktopApproval?: boolean;
      }>('/api/v1/desktop/fleet/workstations');
      setWorkstations(Array.isArray(data?.workstations) ? data.workstations : []);
      if (data?.summary) setSummary(data.summary);
      setRequireApproval(Boolean(data?.requireDesktopApproval));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load desktop fleet.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, isAdmin]);

  useEffect(() => {
    void loadFleet();
  }, [loadFleet]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workstations.filter((w) => {
      if (statusFilter === 'ONLINE' && !w.isOnline) return false;
      if (statusFilter === 'PENDING' && w.approvalStatus !== 'PENDING_APPROVAL') return false;
      if (statusFilter === 'APPROVED' && w.approvalStatus !== 'APPROVED') return false;
      if (
        statusFilter === 'RESTRICTED' &&
        !['LOCKED', 'SUSPENDED', 'REVOKED'].includes(w.approvalStatus)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        w.hostname.toLowerCase().includes(q) ||
        w.workstationId.toLowerCase().includes(q) ||
        w.lastUserName.toLowerCase().includes(q) ||
        w.lastUserEmail.toLowerCase().includes(q) ||
        w.osPlatform.toLowerCase().includes(q)
      );
    });
  }, [workstations, search, statusFilter]);

  const toggleRequireApproval = async () => {
    setSavingSettings(true);
    setError(null);
    setNotice(null);
    try {
      const next = !requireApproval;
      const data = await apiFetch<{requireDesktopApproval?: boolean}>('/api/v1/desktop/fleet/settings', {
        method: 'PATCH',
        body: JSON.stringify({requireDesktopApproval: next}),
      });
      setRequireApproval(Boolean(data?.requireDesktopApproval));
      setNotice(
        data?.requireDesktopApproval
          ? 'New desktop installations now require Web administrator approval before unlocking.'
          : 'New desktop installations will auto-approve on first authenticated check-in.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update fleet settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handlePushBrandingAll = async () => {
    setPushingAll(true);
    setError(null);
    setNotice(null);
    try {
      const data = await apiFetch<{message?: string}>('/api/v1/desktop/fleet/push-branding-all', {
        method: 'POST',
      });
      setNotice(data?.message || 'Hospital branding and policies queued for all active workstations.');
      await loadFleet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to push branding.');
    } finally {
      setPushingAll(false);
    }
  };

  const runWorkstationAction = async (
    workstationId: string,
    action:
      | 'APPROVE'
      | 'LOCK'
      | 'SUSPEND'
      | 'REVOKE'
      | 'FORCE_LOGOUT'
      | 'WIPE_LOCAL_DATA'
      | 'PUSH_BRANDING'
      | 'DELETE',
    reason = '',
  ) => {
    setBusyId(workstationId);
    setError(null);
    setNotice(null);
    try {
      const data = await apiFetch<{message?: string}>(
        `/api/v1/desktop/fleet/workstations/${encodeURIComponent(workstationId)}/action`,
        {
          method: 'POST',
          body: JSON.stringify({action, reason}),
        },
      );
      setConfirmAction(null);
      setNotice(data?.message || `Command ${action} applied.`);
      await loadFleet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Workstation command failed.');
    } finally {
      setBusyId(null);
    }
  };

  const openPolicyEditor = (ws: DesktopWorkstationRecord) => {
    setEditingPolicyWs(ws);
    setPolicyDraft({
      allowedDepartments: Array.isArray(ws.policy?.allowedDepartments)
        ? ws.policy.allowedDepartments
        : [],
      canPrint: ws.policy?.canPrint ?? true,
      canExportPdf: ws.policy?.canExportPdf ?? true,
      canUseStudio: ws.policy?.canUseStudio ?? true,
      canUseLan: ws.policy?.canUseLan ?? true,
      canSignUpStaff: ws.policy?.canSignUpStaff ?? true,
      offlineMaxDays: ws.policy?.offlineMaxDays ?? 7,
    });
    setDeptInput((ws.policy?.allowedDepartments || []).join(', '));
  };

  const savePolicy = async () => {
    if (!editingPolicyWs) return;
    setBusyId(editingPolicyWs.workstationId);
    setError(null);
    setNotice(null);
    try {
      const allowedDepartments = deptInput
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      await apiFetch(
        `/api/v1/desktop/fleet/workstations/${encodeURIComponent(editingPolicyWs.workstationId)}/policy`,
        {
          method: 'PUT',
          body: JSON.stringify({...policyDraft, allowedDepartments}),
        },
      );
      setNotice(`Saved access policy for ${editingPolicyWs.hostname}.`);
      setEditingPolicyWs(null);
      await loadFleet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save workstation policy.');
    } finally {
      setBusyId(null);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="border border-slate-200 rounded-md bg-white p-6 space-y-3">
        <h2 className="text-base font-semibold text-navy">Desktop Fleet &amp; Remote Access Control</h2>
        <p className="text-sm text-slate-600">
          Sign in as a Hospital Administrator to view every installed Desktop workstation, approve new
          computers, lock or revoke access, configure department and print policies, or push hospital
          branding remotely.
        </p>
        {onSignIn && (
          <button
            type="button"
            onClick={onSignIn}
            className="px-4 py-2 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover transition-colors cursor-pointer"
          >
            Sign in as Administrator
          </button>
        )}
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="border border-slate-200 rounded-md bg-white p-6 space-y-2">
        <h2 className="text-base font-semibold text-navy">Administrator Access Required</h2>
        <p className="text-sm text-slate-600">
          Viewing and remotely controlling installed Desktop workstations requires Hospital Administrator
          privileges.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Fleet Summary Metrics */}
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {[
          {label: 'Installed Computers', value: summary.total, tone: 'text-navy'},
          {label: 'Online Now', value: summary.online, tone: 'text-emerald-700'},
          {label: 'Approved', value: summary.approved, tone: 'text-slate-900'},
          {label: 'Pending Approval', value: summary.pendingApproval, tone: 'text-amber-700'},
          {label: 'Locked / Revoked', value: summary.restricted, tone: 'text-red-700'},
        ].map((metric) => (
          <div key={metric.label} className="border border-slate-200 rounded-md bg-white px-4 py-3.5">
            <div className="text-xs text-slate-500">{metric.label}</div>
            <div className={`mt-1 text-2xl font-bold font-mono tabular-nums ${metric.tone}`}>
              {metric.value}
            </div>
          </div>
        ))}
      </section>

      {/* Global Governance Controls */}
      <section className="border border-slate-200 rounded-md bg-white p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-sm font-semibold text-navy">
            New Installation Approval Gate &amp; Branding Broadcast
          </div>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            Every OPES Desktop workstation checks in automatically on startup, every 5 minutes, and on
            sync. Enable the approval gate below to hold newly installed computers on a lock screen until
            you approve them here.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void toggleRequireApproval()}
            disabled={savingSettings}
            className={`px-3.5 py-2 rounded-md border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              requireApproval
                ? 'border-navy bg-navy text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:border-navy'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {requireApproval ? 'Approval Gate: Required' : 'Approval Gate: Auto-Approve'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void handlePushBrandingAll()}
            disabled={pushingAll}
            className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-navy text-xs font-semibold inline-flex items-center gap-2 hover:border-navy transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <Palette className="w-3.5 h-3.5" />
            <span>{pushingAll ? 'Pushing…' : 'Push Branding to All'}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadFleet()}
            disabled={loading}
            className="px-3 py-2 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-navy transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </section>

      {(notice || error) && (
        <div
          role={error ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-md border px-4 py-3 text-xs ${
            error
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {error ? (
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{error || notice}</span>
        </div>
      )}

      {/* Search & Status Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hostname, workstation ID, or active user…"
            className="w-full h-9 pl-9 pr-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-navy"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
          {(
            [
              {id: 'ALL', label: 'All'},
              {id: 'ONLINE', label: 'Online'},
              {id: 'PENDING', label: 'Pending'},
              {id: 'APPROVED', label: 'Approved'},
              {id: 'RESTRICTED', label: 'Locked / Revoked'},
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer transition-colors ${
                statusFilter === f.id
                  ? 'bg-white text-navy shadow-xs'
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Inline Destructive Confirmation Banner */}
      {confirmAction && (
        <div className="border border-red-300 rounded-md bg-red-50/70 p-4 space-y-3">
          <div className="flex items-start gap-2.5 text-red-900">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="font-semibold">
                Confirm {confirmAction.action.replace(/_/g, ' ')} on {confirmAction.workstation.hostname}
              </div>
              <p className="text-red-800">
                {confirmAction.action === 'WIPE_LOCAL_DATA'
                  ? 'This will revoke workstation access and permanently erase all cached local clinical documents, patients, and credentials on that computer on its next check-in.'
                  : confirmAction.action === 'DELETE'
                    ? 'Removes this workstation entry from your hospital inventory.'
                    : 'This immediately blocks clinical access on the workstation until you approve or unlock it.'}
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={confirmAction.reason}
              onChange={(e) => setConfirmAction({...confirmAction, reason: e.target.value})}
              placeholder="Optional audit reason (e.g. Lost laptop, shift decommission, policy audit)"
              className="flex-1 h-9 px-3 rounded-md border border-red-200 bg-white text-xs text-slate-900"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void runWorkstationAction(
                    confirmAction.workstation.workstationId,
                    confirmAction.action,
                    confirmAction.reason,
                  )
                }
                disabled={busyId === confirmAction.workstation.workstationId}
                className="h-9 px-4 rounded-md bg-red-700 text-white text-xs font-semibold hover:bg-red-800 cursor-pointer whitespace-nowrap"
              >
                Confirm {confirmAction.action.replace(/_/g, ' ')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="h-9 px-3 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Policy Editor */}
      {editingPolicyWs && (
        <div className="border border-slate-300 rounded-md bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-navy">
                Workstation Policy — {editingPolicyWs.hostname}
              </h3>
              <p className="text-xs text-slate-500 font-mono">{editingPolicyWs.workstationId}</p>
            </div>
            <button
              type="button"
              onClick={() => setEditingPolicyWs(null)}
              className="text-xs text-slate-500 hover:text-navy cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700 block">
                Allowed Department Codes (leave blank for all 31 departments)
              </label>
              <input
                type="text"
                value={deptInput}
                onChange={(e) => setDeptInput(e.target.value)}
                placeholder="e.g. FIN, OPD, LAB, PHM"
                className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-slate-700 block">
                Maximum Offline Days Before Re-Verification (1–365)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={policyDraft.offlineMaxDays}
                onChange={(e) =>
                  setPolicyDraft({
                    ...policyDraft,
                    offlineMaxDays: Math.min(365, Math.max(1, Number(e.target.value) || 7)),
                  })
                }
                className="w-32 h-9 px-3 rounded-md border border-slate-300 text-xs font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            {(
              [
                {key: 'canPrint', label: 'Allow Printing'},
                {key: 'canExportPdf', label: 'Allow PDF Export'},
                {key: 'canUseStudio', label: 'Allow Form Studio'},
                {key: 'canUseLan', label: 'Allow LAN Collab'},
                {key: 'canSignUpStaff', label: 'Allow Staff Sign-Up'},
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-center gap-2 border border-slate-200 rounded-md px-3 py-2 cursor-pointer hover:border-navy"
              >
                <input
                  type="checkbox"
                  checked={Boolean(policyDraft[item.key])}
                  onChange={(e) => setPolicyDraft({...policyDraft, [item.key]: e.target.checked})}
                />
                <span className="font-medium text-slate-700">{item.label}</span>
              </label>
            ))}
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEditingPolicyWs(null)}
              className="h-9 px-3.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void savePolicy()}
              disabled={busyId === editingPolicyWs.workstationId}
              className="h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer"
            >
              Save &amp; Push Policy
            </button>
          </div>
        </div>
      )}

      {/* Workstation Inventory Table */}
      <section className="border border-slate-200 rounded-md bg-white overflow-x-auto">
        {loading && workstations.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Loading installed hospital workstations…
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Laptop className="w-7 h-7 text-slate-400 mx-auto" />
            <div className="text-sm font-semibold text-navy">No desktop workstations registered yet</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              As soon as a staff member signs into OPES CDMS Desktop (v1.1.0+) and connects to your
              hospital portal, their computer will appear here with real-time access control and branding
              sync.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-3 font-semibold">Workstation</th>
                <th className="py-2.5 px-3 font-semibold">Active User</th>
                <th className="py-2.5 px-3 font-semibold">Presence &amp; LAN</th>
                <th className="py-2.5 px-3 font-semibold">Access Status</th>
                <th className="py-2.5 px-3 font-semibold">Policy Scope</th>
                <th className="py-2.5 px-3 font-semibold text-right">Remote Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((ws) => {
                const st = statusMeta(ws.approvalStatus);
                const isBusy = busyId === ws.workstationId;
                return (
                  <tr key={ws.workstationId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 align-top">
                      <div className="font-semibold text-navy">{ws.hostname}</div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {ws.osPlatform} · v{ws.appVersion} · {ws.workstationId.slice(0, 12)}
                      </div>
                    </td>
                    <td className="py-3 px-3 align-top">
                      <div className="font-medium text-slate-900">
                        {ws.lastUserName || ws.lastUserEmail || 'Unassigned'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {[ws.lastUserRole, ws.lastUserEmail].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-3 align-top">
                      <div
                        className={`font-semibold ${ws.isOnline ? 'text-emerald-700' : 'text-slate-500'}`}
                      >
                        {ws.isOnline ? 'Online' : 'Offline'} · {formatRelativeTime(ws.lastHeartbeatAt)}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {ws.lanHubActive ? `LAN Hub (${ws.connectedPeersCount} peers)` : `${ws.connectedPeersCount} LAN peers`}
                      </div>
                    </td>
                    <td className="py-3 px-3 align-top">
                      <div className={`font-semibold ${st.toneClass}`}>{st.label}</div>
                      {ws.pendingCommand && ws.pendingCommand !== 'NONE' && (
                        <div className="text-[11px] font-mono text-amber-700">
                          Queued: {ws.pendingCommand}
                        </div>
                      )}
                      {ws.statusReason && (
                        <div className="text-[11px] text-slate-500 max-w-[200px] truncate" title={ws.statusReason}>
                          {ws.statusReason}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 align-top text-[11px] text-slate-600">
                      <div>
                        {ws.policy?.allowedDepartments?.length
                          ? `Depts: ${ws.policy.allowedDepartments.join(', ')}`
                          : 'All 31 departments'}
                      </div>
                      <div className="text-slate-500">
                        {[
                          ws.policy?.canPrint === false ? 'No Print' : 'Print',
                          ws.policy?.canExportPdf === false ? 'No PDF' : 'PDF',
                          ws.policy?.canUseLan === false ? 'No LAN' : 'LAN',
                          `${ws.policy?.offlineMaxDays ?? 7}d offline`,
                        ].join(' · ')}
                      </div>
                    </td>
                    <td className="py-3 px-3 align-top text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {ws.approvalStatus !== 'APPROVED' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void runWorkstationAction(ws.workstationId, 'APPROVE')}
                            className="px-2.5 py-1 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold hover:bg-emerald-100 cursor-pointer inline-flex items-center gap-1"
                          >
                            <Unlock className="w-3 h-3" />
                            <span>Approve</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({workstation: ws, action: 'LOCK', reason: ''})
                            }
                            className="px-2.5 py-1 rounded border border-amber-300 bg-amber-50 text-amber-900 font-semibold hover:bg-amber-100 cursor-pointer inline-flex items-center gap-1"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Lock</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openPolicyEditor(ws)}
                          className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold hover:border-navy cursor-pointer inline-flex items-center gap-1"
                        >
                          <Settings2 className="w-3 h-3" />
                          <span>Policy</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void runWorkstationAction(ws.workstationId, 'FORCE_LOGOUT')}
                          className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:border-navy cursor-pointer"
                          title="Force sign-out active staff"
                        >
                          <LogOut className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setConfirmAction({workstation: ws, action: 'WIPE_LOCAL_DATA', reason: ''})
                          }
                          className="px-2.5 py-1 rounded border border-red-300 bg-red-50 text-red-800 font-semibold hover:bg-red-100 cursor-pointer"
                          title="Revoke access & wipe offline local data"
                        >
                          Wipe
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setConfirmAction({workstation: ws, action: 'DELETE', reason: ''})
                          }
                          className="px-2 py-1 rounded border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-300 cursor-pointer"
                          title="Remove from fleet list"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {/* Windows SmartScreen Code Signing Setup Checklist */}
      <section className="border border-slate-200 rounded-md bg-white p-5 space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-navy">
            Eliminating Microsoft Defender SmartScreen (&ldquo;Unknown publisher&rdquo;)
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            The GitHub release workflow is pre-wired for both <strong>Microsoft Azure Trusted Signing</strong>{' '}
            (recommended: $9.99/mo with instant SmartScreen reputation) and standard{' '}
            <strong>OV/EV Authenticode `.pfx` certificates</strong>. Add either set of repository secrets in{' '}
            <span className="font-mono text-slate-800">
              GitHub → Settings → Secrets and variables → Actions
            </span>{' '}
            and every future Windows `.exe` installer will be digitally signed automatically.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
          <div className="border border-slate-200 rounded-md p-4 space-y-2">
            <div className="font-semibold text-navy">
              Option A (Recommended): Microsoft Azure Trusted Signing
            </div>
            <p className="text-slate-600">
              Fastest path to zero SmartScreen warnings on Windows 10/11 with automatic certificate
              rotation.
            </p>
            <div className="font-mono text-[11px] bg-slate-50 border border-slate-200 rounded p-2.5 space-y-1 text-slate-800">
              <div>AZURE_TENANT_ID</div>
              <div>AZURE_CLIENT_ID</div>
              <div>AZURE_CLIENT_SECRET</div>
              <div>AZURE_TRUSTED_SIGNING_ENDPOINT</div>
              <div>AZURE_TRUSTED_SIGNING_ACCOUNT</div>
              <div>AZURE_TRUSTED_SIGNING_PROFILE</div>
            </div>
          </div>
          <div className="border border-slate-200 rounded-md p-4 space-y-2">
            <div className="font-semibold text-navy">
              Option B: Standard OV/EV Code Signing Certificate (.pfx)
            </div>
            <p className="text-slate-600">
              Use an existing DigiCert, Sectigo, or GlobalSign `.pfx` file base64-encoded into GitHub
              Secrets.
            </p>
            <div className="font-mono text-[11px] bg-slate-50 border border-slate-200 rounded p-2.5 space-y-1 text-slate-800">
              <div>WIN_CSC_LINK (base64-encoded .pfx file)</div>
              <div>WIN_CSC_KEY_PASSWORD (certificate password)</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
