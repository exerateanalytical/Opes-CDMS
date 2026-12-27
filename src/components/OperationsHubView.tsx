import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileSignature,
  Loader2,
  Package,
  Pill,
  Receipt,
  Settings2,
  ShieldCheck,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {ContractRecord, DocumentTemplate, OpsApprovalConfig} from '../shared/types.ts';
import {WORKFLOW_STAGE_LABELS, type WorkflowStage} from '../shared/types.ts';
import {canConfigureOpsRules} from '../shared/permissions.ts';

interface OpsSummaryResponse {
  settings?: OpsApprovalConfig;
  kpis: {
    adminTemplatesTotal: number;
    activeVendors: number;
    activeContracts: number;
    expiringContracts: number;
    pendingApprovals: number;
    executedDocs: number;
  };
  expiringContracts: ContractRecord[];
  pendingApprovals: Array<{
    id: number;
    uid: string;
    title: string;
    departmentCode: string;
    documentType: string;
    workflowStage: WorkflowStage;
    authorName: string;
    updatedAt: string;
  }>;
  templateCountsByDept: Record<string, number>;
}

interface OperationsHubViewProps {
  currentUserRole?: string;
  onOpenTemplateByCode: (code: string, prefillData?: Record<string, unknown>) => void;
  onOpenDocument: (docId: number) => void;
  onOpenAdminDept: (deptCode: string) => void;
  onOpenVendors: () => void;
  onOpenQueue?: () => void;
  onOpenRecords?: (status?: string) => void;
  onToast: (msg: string) => void;
}

const FLAGSHIP_ACTIONS: Array<{
  code: string;
  label: string;
  subtitle: string;
  tag: string;
  icon: typeof Package;
}> = [
  {code: 'PRO-PO-101', label: 'Supplier Purchase Order', subtitle: 'Auto-totals, tax, payment & delivery terms', tag: 'PO', icon: Package},
  {code: 'PHARM-ORD-101', label: 'Bulk Drug Order', subtitle: 'Formulary qty, cold-chain & license check', tag: 'RX', icon: Pill},
  {code: 'FIN-INV-101', label: 'Supplier Invoice Match', subtitle: 'PO + GRN + Invoice 3-way match', tag: 'AP', icon: Receipt},
  {code: 'ADM-CON-101', label: 'Master Vendor Contract', subtitle: 'Term, SLA, renewal notice & signatures', tag: 'CON', icon: FileSignature},
  {code: 'ADM-NDA-101', label: 'Mutual NDA', subtitle: 'Confidentiality & health-data protection', tag: 'NDA', icon: ShieldCheck},
  {code: 'ADM-SLA-101', label: 'Vendor SLA Schedule', subtitle: 'Uptime targets & credit penalty matrix', tag: 'SLA', icon: ClipboardCheck},
  {code: 'HR-OFF-101', label: 'HR Offer & Contract', subtitle: 'Compensation table & license tracking', tag: 'HR', icon: UserPlus},
  {code: 'HR-CON-102', label: 'Locum / Consultant Agreement', subtitle: 'Session rates & indemnity verification', tag: 'LOC', icon: FilePlus2},
  {code: 'FIN-CAP-101', label: 'CapEx & Tender Request', subtitle: '3-bid comparison & ROI justification', tag: 'CAP', icon: Building2},
  {code: 'INV-REQ-101', label: 'Department Stock Requisition', subtitle: 'Internal ward-to-stores supply request', tag: 'REQ', icon: Wrench},
];

const DEPT_CARDS = [
  {code: 'HR', name: 'Human Resources & Staffing', desc: 'Contracts, offers, leave, rosters, appraisals & licenses'},
  {code: 'INV', name: 'Inventory & Supply Chain', desc: 'Purchase orders, GRNs, bin counts & vendor scorecards'},
  {code: 'FIN', name: 'Finance & Procurement', desc: 'Invoice match, budgets, petty cash, CapEx & tenders'},
  {code: 'PHARM', name: 'Pharmacy & Drug Orders', desc: 'Bulk drug procurement, controlled ledgers & prescriptions'},
  {code: 'FAC', name: 'Facilities & Biomed', desc: 'Work orders, PM calibration, oxygen logs & waste manifests'},
  {code: 'IT', name: 'IT, Contracts & Governance', desc: 'Master contracts, NDAs, SLAs, SOPs & access requests'},
  {code: 'ADMIN', name: 'Legal, Quality & HIM', desc: 'Release of info, directives, incident reports & compliance'},
];

export function OperationsHubView({
  currentUserRole,
  onOpenTemplateByCode,
  onOpenDocument,
  onOpenAdminDept,
  onOpenVendors,
  onOpenQueue,
  onOpenRecords,
  onToast,
}: OperationsHubViewProps) {
  const {t} = useLanguage();
  const [summary, setSummary] = useState<OpsSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [openingCode, setOpeningCode] = useState<string | null>(null);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [policySaving, setPolicySaving] = useState(false);
  const [policyForm, setPolicyForm] = useState<OpsApprovalConfig>({
    ceoThresholdAmount: 5000,
    financeThresholdAmount: 500,
    defaultCurrency: 'USD',
    restrictHrFinance: true,
  });

  const canEditPolicy = canConfigureOpsRules(currentUserRole);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/v1/ops/summary');
      if (res.ok) {
        const data = (await res.json()) as OpsSummaryResponse;
        setSummary(data);
        if (data.settings) setPolicyForm(data.settings);
      }
    } catch {
      onToast('Could not refresh operations summary.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setPolicySaving(true);
    try {
      const res = await authFetch('/api/v1/ops/settings', {
        method: 'PUT',
        body: JSON.stringify({
          ceoThresholdAmount: Number(policyForm.ceoThresholdAmount) || 0,
          financeThresholdAmount: Number(policyForm.financeThresholdAmount) || 0,
          defaultCurrency: policyForm.defaultCurrency || 'USD',
          restrictHrFinance: Boolean(policyForm.restrictHrFinance),
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(err.error ?? 'Failed to save policy.');
      }
      setPolicyModalOpen(false);
      await loadSummary();
      onToast('Approval spend thresholds & HR/Finance access policy saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setPolicySaving(false);
    }
  };

  const handleLaunch = async (code: string) => {
    setOpeningCode(code);
    try {
      const res = await authFetch(`/api/v1/templates/${encodeURIComponent(code)}`);
      if (!res.ok) {
        onOpenTemplateByCode(code);
        return;
      }
      const data = (await res.json()) as {template?: DocumentTemplate};
      if (data.template) {
        onOpenTemplateByCode(data.template.code);
      } else {
        onToast(`Template ${code} not found yet.`);
      }
    } catch {
      onToast(`Unable to open template ${code}. Check connection and try again.`);
    } finally {
      setOpeningCode(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-navy tracking-tight">
            {t('wsx.opsTitle')}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Standalone procurement, contracts, bulk drug orders, HR, finance, and multi-step approval workflows — running cleanly alongside any EMR.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenVendors}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
          >
            <Building2 className="w-3.5 h-3.5 text-navy" />
            Vendors &amp; Contracts
          </button>
          <button
            type="button"
            onClick={() => onOpenAdminDept('ALL')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
          >
            Browse All Admin Forms
            <ArrowRight className="w-3.5 h-3.5 text-white" />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          {label: 'Admin & Ops Forms', value: summary?.kpis.adminTemplatesTotal ?? '—', action: () => onOpenAdminDept('ALL')},
          {label: 'Active Vendors', value: summary?.kpis.activeVendors ?? '—', action: onOpenVendors},
          {label: 'Active Contracts', value: summary?.kpis.activeContracts ?? '—', action: onOpenVendors},
          {label: 'Expiring ≤60d', value: summary?.kpis.expiringContracts ?? '—', alert: (summary?.kpis.expiringContracts ?? 0) > 0, action: onOpenVendors},
          {
            label: 'Pending Approvals',
            value: summary?.kpis.pendingApprovals ?? '—',
            action: () => {
              if (onOpenQueue) onOpenQueue();
              else document.getElementById('ops-pending-approvals')?.scrollIntoView({behavior: 'smooth'});
            },
          },
          {
            label: 'Executed & Locked',
            value: summary?.kpis.executedDocs ?? '—',
            action: () => {
              if (onOpenRecords) onOpenRecords('FINALIZED');
              else onOpenAdminDept('ALL');
            },
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.action}
            className={`min-w-0 text-start rounded-md border p-3.5 bg-white transition-colors cursor-pointer ${
              kpi.alert ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200 hover:border-navy'
            }`}
          >
            <div className="text-xs font-medium text-slate-500 truncate">{kpi.label}</div>
            <div className={`mt-1 text-2xl font-bold font-mono tabular-nums ${kpi.alert ? 'text-amber-800' : 'text-navy'}`}>
              {kpi.value}
            </div>
          </button>
        ))}
      </div>

      {/* Approval Spend Limit & Access Governance Bar */}
      <div className="rounded-md border border-slate-200 bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-navy">
            <ShieldCheck className="w-4 h-4 text-teal-clinical" />
            Procurement &amp; Access Policy
          </div>
          <span className="text-slate-600">
            CEO auto-skip below{' '}
            <strong className="font-mono text-navy">
              {summary?.settings?.defaultCurrency ?? 'USD'}{' '}
              {(summary?.settings?.ceoThresholdAmount ?? 5000).toLocaleString()}
            </strong>
          </span>
          <span className="text-slate-600">
            HR &amp; Finance records:{' '}
            <strong className="text-navy">
              {summary?.settings?.restrictHrFinance !== false
                ? 'Restricted to Authorized Roles'
                : 'Visible to All Staff'}
            </strong>
          </span>
        </div>
        {canEditPolicy && (
          <button
            type="button"
            onClick={() => setPolicyModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-slate-50 text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <Settings2 className="w-3.5 h-3.5 text-navy" />
            Configure Policy
          </button>
        )}
      </div>

      {/* Quick Launch Flagship Admin Forms */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-navy">{t('wsx.opsStartDoc')}</h2>
          <span className="text-xs text-slate-500">Purpose-built with auto-totals &amp; approval routing</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {FLAGSHIP_ACTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => void handleLaunch(item.code)}
                disabled={openingCode === item.code}
                className="min-w-0 text-start rounded-md border border-slate-200 bg-white p-3.5 hover:border-navy hover:bg-slate-50/60 transition-colors flex flex-col gap-2 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  {openingCode === item.code ? (
                    <Loader2 className="w-4 h-4 text-navy animate-spin shrink-0" />
                  ) : (
                    <Icon className="w-4 h-4 text-navy shrink-0" />
                  )}
                  <span className="font-mono text-xs font-bold text-slate-500 truncate">{item.tag}</span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-navy leading-snug">{item.label}</div>
                  <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{item.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Pending Approvals + Expiring Contracts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section id="ops-pending-approvals" className="min-w-0 rounded-md border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h2 className="text-xs font-bold text-navy flex items-center gap-1.5">
              <ClipboardCheck className="w-4 h-4 text-navy" />
              Multi-Step Approvals In Flight
            </h2>
            <span className="font-mono text-xs text-slate-500">
              {summary?.pendingApprovals.length ?? 0} open
            </span>
          </div>
          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500">Loading approval routing…</div>
          ) : !summary || summary.pendingApprovals.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 space-y-1">
              <CheckCircle2 className="w-5 h-5 text-teal-clinical mx-auto" />
              <div>No pending Manager / Finance / CEO approvals.</div>
              <div className="text-xs text-slate-400">Open any saved form and click Start Approval Chain inside the Collaboration Drawer.</div>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {summary.pendingApprovals.map((doc) => (
                <li key={doc.id}>
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc.id)}
                    className="w-full px-4 py-3 text-left hover:bg-slate-50 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-navy truncate">{doc.title}</div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        {doc.uid} · {doc.departmentCode} · {doc.authorName || 'Staff'}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-sm bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-semibold text-amber-900">
                      {WORKFLOW_STAGE_LABELS[doc.workflowStage] ?? doc.workflowStage}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="min-w-0 rounded-md border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h2 className="text-xs font-bold text-navy flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              Contract Renewal Watchlist
            </h2>
            <button
              type="button"
              onClick={onOpenVendors}
              className="text-xs font-semibold text-navy hover:underline cursor-pointer"
            >
              Manage all
            </button>
          </div>
          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500">Checking renewal dates…</div>
          ) : !summary || summary.expiringContracts.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">All active contracts are current.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {summary.expiringContracts.map((c) => {
                const days = c.endDate
                  ? Math.ceil((new Date(`${c.endDate}T00:00:00`).getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000)
                  : null;
                return (
                  <li key={c.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-navy truncate">{c.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {c.vendorName} · {c.currency} {c.valueAmount || '—'} · Ends {c.endDate}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-sm px-2 py-0.5 text-xs font-mono font-bold ${
                        days !== null && days < 0
                          ? 'bg-red-50 border border-red-200 text-red-800'
                          : 'bg-amber-50 border border-amber-200 text-amber-900'
                      }`}
                    >
                      {days === null ? c.status : days < 0 ? `EXPIRED ${Math.abs(days)}d` : `${days}d left`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Department Directories */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-navy">{t('wsx.opsBrowseDepts')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {DEPT_CARDS.map((d) => (
            <button
              key={d.code}
              type="button"
              onClick={() => onOpenAdminDept(d.code)}
              className="min-w-0 text-start rounded-md border border-slate-200 bg-white p-4 hover:border-navy transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-navy">{d.code}</span>
                <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                  {summary?.templateCountsByDept[d.code] ?? '—'} forms
                </span>
              </div>
              <div className="text-sm font-semibold text-navy mt-1.5">{d.name}</div>
              <div className="text-xs text-slate-500 mt-1">{d.desc}</div>
            </button>
          ))}
        </div>
      </section>

      {policyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={handleSavePolicy} className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-md border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h2 className="text-sm font-bold text-navy">{t('wsx.opsSpend')}</h2>
              <button type="button" onClick={() => setPolicyModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Executive / CEO Approval Threshold</span>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={policyForm.ceoThresholdAmount}
                  onChange={(e) => setPolicyForm({...policyForm, ceoThresholdAmount: Number(e.target.value)})}
                  className="w-full rounded-sm border border-slate-300 px-2.5 py-1.5 font-mono"
                />
                <span className="text-xs text-slate-500">
                  Orders strictly below this total automatically skip the CEO step after Manager &amp; Finance sign-off.
                </span>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Default Policy Currency</span>
                <select
                  value={policyForm.defaultCurrency}
                  onChange={(e) => setPolicyForm({...policyForm, defaultCurrency: e.target.value})}
                  className="w-full rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                >
                  {['USD', 'EUR', 'GBP', 'KES', 'NGN', 'ZAR', 'CAD', 'AUD'].map((cur) => (
                    <option key={cur} value={cur}>{cur}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-start gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyForm.restrictHrFinance}
                  onChange={(e) => setPolicyForm({...policyForm, restrictHrFinance: e.target.checked})}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-navy block">Restrict HR &amp; Finance documents by role</strong>
                  <span className="text-xs text-slate-500">
                    Limits HR records to HR Managers/Executives/Admins and Finance vouchers to Finance/Procurement Managers/Executives/Admins (plus document authors).
                  </span>
                </span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                className="px-3 py-1.5 rounded-sm border border-slate-300 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={policySaving}
                className="px-4 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                {policySaving ? 'Saving…' : 'Save Policy'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
