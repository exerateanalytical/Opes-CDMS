import {useCallback, useEffect, useState} from 'react';
import {AlertTriangle, CheckCircle2, Plus, ShieldAlert, XCircle} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';

interface ApprovalRequest {
  id: number;
  requestCode: string;
  requestType: 'DISCOUNT' | 'WAIVER' | 'VOID';
  invoiceNumber: string;
  patientMrn: string;
  patientName: string;
  originalAmount: number;
  requestedAmount: number;
  currency: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedBy: string;
  reviewedBy: string;
  reviewNote: string;
  createdAt: string;
}

interface MismatchRow {
  source: 'PHARMACY_EMAR' | 'LAB_CPOE';
  patientMrn: string;
  patientName: string;
  itemLabel: string;
  status: string;
  severity: 'HIGH' | 'MEDIUM';
}

interface MomoIssueRow {
  shiftCode: string;
  channel: string;
  amount: number;
  reference: string;
  issue: 'MISSING_REFERENCE' | 'DUPLICATE_REFERENCE';
  patientName: string;
}

interface ShiftAnomalyRow {
  shiftId: number;
  shiftCode: string;
  cashierName: string;
  registerName: string;
  flags: string[];
  severity: 'CRITICAL' | 'WARNING';
  refundRatioPct: number;
  variance: number;
}

interface IntegrityOverview {
  approvals: ApprovalRequest[];
  pendingApprovalCount: number;
  mismatches: MismatchRow[];
  momoTotals: {
    cash: number;
    mtnMomo: number;
    orangeMoney: number;
    cardBank: number;
    insurance: number;
    refunds: number;
    missingRefCount: number;
    duplicateRefCount: number;
  };
  momoIssues: MomoIssueRow[];
  shiftAnomalies: ShiftAnomalyRow[];
}

interface RevenueIntegrityPanelProps {
  invoices: Array<{id: number; invoiceNumber: string; patientName: string; patientDueAmount: number; currency: string; status: string}>;
  onChanged?: () => void;
  onToast: (msg: string) => void;
}

export function RevenueIntegrityPanel({invoices, onChanged, onToast}: RevenueIntegrityPanelProps) {
  const [data, setData] = useState<IntegrityOverview | null>(null);
  const [loading, setLoading] = useState(true);

  // Request form
  const [requestType, setRequestType] = useState<'DISCOUNT' | 'WAIVER' | 'VOID'>('DISCOUNT');
  const [invoiceId, setInvoiceId] = useState<string>('');
  const [requestedAmount, setRequestedAmount] = useState(5000);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/v1/rcm/integrity/overview');
      if (!res.ok) return;
      const json = (await res.json()) as IntegrityOverview;
      setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 4) {
      onToast('Provide a clear audit justification (min 4 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const selInv = invoices.find((i) => String(i.id) === invoiceId);
      const res = await authFetch('/api/v1/rcm/approvals', {
        method: 'POST',
        body: JSON.stringify({
          requestType,
          invoiceId: selInv?.id,
          invoiceNumber: selInv?.invoiceNumber,
          patientName: selInv?.patientName,
          originalAmount: selInv?.patientDueAmount,
          requestedAmount: requestType === 'VOID' ? selInv?.patientDueAmount || requestedAmount : requestedAmount,
          currency: selInv?.currency || 'XAF',
          reason: reason.trim(),
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Unable to submit approval request.');
        return;
      }
      setReason('');
      setInvoiceId('');
      onToast('Request submitted to manager approval queue.');
      await load();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (reqRow: ApprovalRequest, decision: 'APPROVED' | 'REJECTED') => {
    const res = await authFetch(`/api/v1/rcm/approvals/${reqRow.id}/review`, {
      method: 'POST',
      body: JSON.stringify({
        decision,
        reviewNote: `${decision} from Revenue Integrity Console`,
      }),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Manager role required to authorize this request.');
      return;
    }
    onToast(`${reqRow.requestCode} ${decision.toLowerCase()}. Invoice updated if applicable.`);
    await load();
    if (onChanged) onChanged();
  };

  if (loading && !data) {
    return <div className="p-6 text-xs text-slate-500">Scanning revenue controls &amp; shift anomalies...</div>;
  }

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 rounded-md bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-3.5">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Pending Approvals</div>
          <div className="mt-1 text-xl font-bold font-mono text-navy">{data?.pendingApprovalCount || 0}</div>
          <div className="text-[11px] text-slate-500">Discounts, waivers &amp; voids</div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Unbilled Clinical Items</div>
          <div className="mt-1 text-xl font-bold font-mono text-red-700">{data?.mismatches.length || 0}</div>
          <div className="text-[11px] text-slate-500">Dispensed vs billed alerts</div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] font-semibold uppercase text-slate-500">MoMo Reference Flags</div>
          <div className="mt-1 text-xl font-bold font-mono text-amber-700">
            {(data?.momoTotals.missingRefCount || 0) + (data?.momoTotals.duplicateRefCount || 0)}
          </div>
          <div className="text-[11px] text-slate-500">Missing or duplicate TX IDs</div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Shift Anomalies</div>
          <div className="mt-1 text-xl font-bold font-mono text-red-700">{data?.shiftAnomalies.length || 0}</div>
          <div className="text-[11px] text-slate-500">High voids, variance, off-hours</div>
        </div>
      </div>

      {/* Discount / Waiver / Void Approval Request Composer */}
      <form onSubmit={handleSubmitRequest} className="bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs">
        <div className="flex items-center gap-2 text-sm font-bold text-navy">
          <ShieldAlert className="w-4 h-4" />
          <span>Request Discount, Waiver, or Invoice Void (Manager Approval Required)</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          <select
            value={requestType}
            onChange={(e) => setRequestType(e.target.value as 'DISCOUNT' | 'WAIVER' | 'VOID')}
            className="h-9 rounded-md border border-slate-300 px-2.5 bg-white"
          >
            <option value="DISCOUNT">Discount</option>
            <option value="WAIVER">Indigent Waiver</option>
            <option value="VOID">Invoice Void</option>
          </select>
          <select
            value={invoiceId}
            onChange={(e) => setInvoiceId(e.target.value)}
            className="h-9 rounded-md border border-slate-300 px-2.5 bg-white sm:col-span-2"
          >
            <option value="">Link invoice (optional or select)...</option>
            {invoices
              .filter((i) => i.status !== 'VOID')
              .map((inv) => (
                <option key={inv.id} value={String(inv.id)}>
                  {inv.invoiceNumber} — {inv.patientName} ({inv.patientDueAmount.toLocaleString()} {inv.currency})
                </option>
              ))}
          </select>
          <input
            type="number"
            min={0}
            value={requestedAmount}
            disabled={requestType === 'VOID'}
            onChange={(e) => setRequestedAmount(Number(e.target.value))}
            placeholder="Amount"
            className="h-9 rounded-md border border-slate-300 px-2.5 font-mono disabled:bg-slate-100"
          />
          <button
            type="submit"
            disabled={submitting}
            className="h-9 rounded-md bg-navy text-white font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-navy-hover cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Submit Request
          </button>
        </div>
        <input
          type="text"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Mandatory reason / justification (logged to tamper-evident audit chain)..."
          className="h-8 w-full rounded-md border border-slate-200 px-2.5 bg-slate-50"
        />
      </form>

      {/* Approval Queue Table */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 text-xs font-bold uppercase tracking-wide text-navy">
          Discount, Waiver &amp; Void Approval Queue ({data?.approvals.length || 0})
        </div>
        {!data || data.approvals.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">No approval requests submitted yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Ref</th>
                  <th className="text-left px-3 py-2 font-semibold">Type / Invoice</th>
                  <th className="text-left px-3 py-2 font-semibold">Reason</th>
                  <th className="text-right px-3 py-2 font-semibold">Amount</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                  <th className="text-right px-3 py-2 font-semibold">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.approvals.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2 font-mono font-semibold text-navy">{a.requestCode}</td>
                    <td className="px-3 py-2">
                      <div className="font-semibold">{a.requestType}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {a.invoiceNumber || 'General'} · {a.patientName || '—'}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-slate-700 max-w-xs">{a.reason}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold">
                      {a.requestedAmount.toLocaleString()} {a.currency}
                    </td>
                    <td className="px-3 py-2 font-semibold">
                      <span
                        className={
                          a.status === 'APPROVED'
                            ? 'text-emerald-700'
                            : a.status === 'REJECTED'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }
                      >
                        {a.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {a.status === 'PENDING' ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDecision(a, 'APPROVED')}
                            className="h-7 px-2 rounded-md bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDecision(a, 'REJECTED')}
                            className="h-7 px-2 rounded-md border border-red-300 text-red-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-500">by {a.reviewedBy || 'Manager'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bottom grid: Dispensed-vs-Billed + MoMo Reference Issues + Shift Anomalies */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-200 text-xs font-bold text-navy flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-red-700" />
            Dispensed vs Billed Alerts ({data?.mismatches.length || 0})
          </div>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto text-xs">
            {!data || data.mismatches.length === 0 ? (
              <div className="p-4 text-slate-500">No unbilled Pharmacy/Lab orders detected.</div>
            ) : (
              data.mismatches.map((m, idx) => (
                <div key={idx} className="px-3.5 py-2.5">
                  <div className="font-semibold text-navy">{m.patientName} ({m.patientMrn})</div>
                  <div className="text-slate-700">{m.itemLabel}</div>
                  <div className="text-[10px] text-red-700 font-semibold">{m.source} · No active invoice found</div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-200 text-xs font-bold text-navy">
            Split-Payment &amp; MoMo Reference Audit
          </div>
          <div className="p-3 border-b border-slate-100 grid grid-cols-2 gap-1.5 text-[11px] font-mono">
            <div>Cash: {(data?.momoTotals.cash || 0).toLocaleString()}</div>
            <div>MTN: {(data?.momoTotals.mtnMomo || 0).toLocaleString()}</div>
            <div>Orange: {(data?.momoTotals.orangeMoney || 0).toLocaleString()}</div>
            <div>Card: {(data?.momoTotals.cardBank || 0).toLocaleString()}</div>
          </div>
          <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto text-xs">
            {!data || data.momoIssues.length === 0 ? (
              <div className="p-4 text-emerald-700">All Mobile Money references verified unique.</div>
            ) : (
              data.momoIssues.map((iss, idx) => (
                <div key={idx} className="px-3.5 py-2">
                  <div className="font-mono font-semibold text-amber-700">
                    {iss.shiftCode} · {iss.channel} ({iss.amount.toLocaleString()})
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {iss.issue === 'DUPLICATE_REFERENCE' ? `Duplicate TX: ${iss.reference}` : 'Missing TX reference'}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-200 text-xs font-bold text-navy">
            Cashier Shift Anomaly Flags ({data?.shiftAnomalies.length || 0})
          </div>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto text-xs">
            {!data || data.shiftAnomalies.length === 0 ? (
              <div className="p-4 text-emerald-700">No anomalous shifts detected.</div>
            ) : (
              data.shiftAnomalies.map((an) => (
                <div key={an.shiftId} className="px-3.5 py-2.5">
                  <div className="font-semibold text-navy flex justify-between">
                    <span className="font-mono">{an.shiftCode}</span>
                    <span className={an.severity === 'CRITICAL' ? 'text-red-700' : 'text-amber-700'}>
                      {an.severity}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">{an.cashierName} · {an.registerName}</div>
                  <div className="text-[11px] text-red-700 mt-0.5">{an.flags.join(' · ')}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
