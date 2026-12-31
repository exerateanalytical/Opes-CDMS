import {useEffect, useState} from 'react';
import {CheckCircle2, CreditCard, FileSpreadsheet, Plus, Receipt, ShieldCheck} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';

interface RcmInvoiceRow {
  id: number;
  invoiceNumber: string;
  patientMrn: string;
  patientName: string;
  encounterNumber: string;
  departmentCode: string;
  payerType: string;
  payerName: string;
  currency: string;
  subtotalAmount: number;
  insuranceCoveredAmount: number;
  patientDueAmount: number;
  paidAmount: number;
  status: string;
  createdAt: string;
}

interface RcmClaimRow {
  id: number;
  claimNumber: string;
  invoiceId: number;
  invoiceNumber: string;
  patientMrn: string;
  patientName: string;
  payerName: string;
  memberNumber: string;
  claimedAmount: number;
  approvedAmount: number;
  currency: string;
  status: string;
  createdAt: string;
}

interface RcmSummaryData {
  invoiceCount: number;
  claimCount: number;
  totalBilled: number;
  totalCollected: number;
  totalInsuranceClaimed: number;
  totalInsuranceApproved: number;
  collectionRatePct: number;
}

interface RcmBillingViewProps {
  onToast: (msg: string) => void;
}

export function RcmBillingView({onToast}: RcmBillingViewProps) {
  const [tab, setTab] = useState<'invoices' | 'claims'>('invoices');
  const [summary, setSummary] = useState<RcmSummaryData | null>(null);
  const [invoices, setInvoices] = useState<RcmInvoiceRow[]>([]);
  const [claims, setClaims] = useState<RcmClaimRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [mrn, setMrn] = useState('');
  const [patientName, setPatientName] = useState('');
  const [payerType, setPayerType] = useState<'CASH' | 'CNPS' | 'NHIS' | 'MUTUELLE' | 'PRIVATE_INSURANCE' | 'MTN_MOMO'>('CASH');
  const [payerName, setPayerName] = useState('Self-Pay');
  const [serviceDesc, setServiceDesc] = useState('Outpatient Consultation & Laboratory Panel');
  const [unitPrice, setUnitPrice] = useState(15000);
  const [coveragePct, setCoveragePct] = useState(0);
  const [creating, setCreating] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sRes, iRes, cRes] = await Promise.all([
        authFetch('/api/v1/rcm/summary'),
        authFetch('/api/v1/rcm/invoices'),
        authFetch('/api/v1/rcm/claims'),
      ]);
      if (sRes.ok) {
        const s = (await sRes.json()) as {summary: RcmSummaryData};
        setSummary(s.summary);
      }
      if (iRes.ok) {
        const i = (await iRes.json()) as {invoices: RcmInvoiceRow[]};
        setInvoices(i.invoices);
      }
      if (cRes.ok) {
        const c = (await cRes.json()) as {claims: RcmClaimRow[]};
        setClaims(c.claims);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mrn.trim() || !patientName.trim()) {
      onToast('Patient MRN and name are required.');
      return;
    }
    setCreating(true);
    try {
      const res = await authFetch('/api/v1/rcm/invoices', {
        method: 'POST',
        body: JSON.stringify({
          patientMrn: mrn.trim(),
          patientName: patientName.trim(),
          payerType,
          payerName: payerName.trim() || payerType,
          currency: 'XAF',
          insuranceCoverageRatio: Math.min(1, Math.max(0, coveragePct / 100)),
          lineItems: [{code: 'CONS-01', description: serviceDesc.trim() || 'Clinical Encounter', qty: 1, unitPrice}],
        }),
      });
      if (!res.ok) {
        onToast('Unable to issue encounter invoice.');
        return;
      }
      setMrn('');
      setPatientName('');
      onToast('Encounter invoice issued.');
      await loadAll();
    } finally {
      setCreating(false);
    }
  };

  const handleRecordPayment = async (inv: RcmInvoiceRow) => {
    const due = Math.max(0, inv.patientDueAmount - inv.paidAmount);
    if (due <= 0) return;
    const res = await authFetch(`/api/v1/rcm/invoices/${inv.id}/record-payment`, {
      method: 'POST',
      body: JSON.stringify({amount: due}),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || `Unable to settle payment for ${inv.invoiceNumber}.`);
      return;
    }
    onToast(`Payment settled for ${inv.invoiceNumber}.`);
    await loadAll();
  };

  const handleSubmitClaim = async (inv: RcmInvoiceRow) => {
    const res = await authFetch('/api/v1/rcm/claims', {
      method: 'POST',
      body: JSON.stringify({invoiceId: inv.id, icd10Codes: ['B50.9']}),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || `Unable to submit claim for ${inv.invoiceNumber}.`);
      return;
    }
    onToast(`Insurance claim submitted for ${inv.invoiceNumber}.`);
    await loadAll();
  };

  const handleApproveClaim = async (claim: RcmClaimRow) => {
    const res = await authFetch(`/api/v1/rcm/claims/${claim.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({status: 'SETTLED', approvedAmount: claim.claimedAmount}),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || `Unable to settle claim ${claim.claimNumber}.`);
      return;
    }
    onToast(`Claim ${claim.claimNumber} marked SETTLED.`);
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy">
            Revenue Cycle, Cashier &amp; Insurance Claims (RCM)
          </h1>
          <p className="text-sm text-slate-600">
            Encounter billing, CNPS / NHIS / Mutuelle claims adjudication, and MTN MoMo / Cash settlement
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('invoices')}
            className={`h-9 px-3.5 rounded-md border text-xs font-semibold cursor-pointer ${
              tab === 'invoices' ? 'bg-navy text-white border-navy' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            Invoices ({invoices.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('claims')}
            className={`h-9 px-3.5 rounded-md border text-xs font-semibold cursor-pointer ${
              tab === 'claims' ? 'bg-navy text-white border-navy' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            Insurance Claims ({claims.length})
          </button>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-xs font-semibold text-slate-500">Total Billed</div>
            <div className="mt-1 font-display text-xl font-bold text-navy tabular-nums">
              {summary.totalBilled.toLocaleString()} XAF
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-xs font-semibold text-slate-500">Cash / MoMo Collected</div>
            <div className="mt-1 font-display text-xl font-bold text-emerald-700 tabular-nums">
              {summary.totalCollected.toLocaleString()} XAF
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-xs font-semibold text-slate-500">Insurance Claimed</div>
            <div className="mt-1 font-display text-xl font-bold text-indigo-700 tabular-nums">
              {summary.totalInsuranceClaimed.toLocaleString()} XAF
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-xs font-semibold text-slate-500">Collection Rate</div>
            <div className="mt-1 font-display text-xl font-bold text-navy tabular-nums">
              {summary.collectionRatePct}%
            </div>
          </div>
        </div>
      )}

      {/* Quick Issue Invoice Card */}
      <form onSubmit={(e) => void handleCreateInvoice(e)} className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-navy">
          <Receipt className="w-4 h-4 text-slate-700" />
          <span>Issue Encounter Invoice</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <input
            type="text"
            required
            value={mrn}
            onChange={(e) => setMrn(e.target.value)}
            placeholder="MRN (e.g. MRN-847291)"
            className="h-9 rounded-md border border-slate-300 px-3 text-xs font-mono"
          />
          <input
            type="text"
            required
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            placeholder="Patient Full Name"
            className="h-9 rounded-md border border-slate-300 px-3 text-xs"
          />
          <select
            value={payerType}
            onChange={(e) => {
              const v = e.target.value as typeof payerType;
              setPayerType(v);
              setPayerName(v === 'CASH' ? 'Self-Pay' : v);
              setCoveragePct(v === 'CASH' || v === 'MTN_MOMO' ? 0 : 75);
            }}
            className="h-9 rounded-md border border-slate-300 px-2.5 text-xs font-semibold"
          >
            <option value="CASH">Cash Cashier</option>
            <option value="MTN_MOMO">MTN MoMo</option>
            <option value="CNPS">CNPS Coverage</option>
            <option value="NHIS">NHIS Scheme</option>
            <option value="MUTUELLE">Mutuelle de Santé</option>
            <option value="PRIVATE_INSURANCE">Private Insurance</option>
          </select>
          <input
            type="text"
            value={serviceDesc}
            onChange={(e) => setServiceDesc(e.target.value)}
            placeholder="Encounter Service"
            className="h-9 rounded-md border border-slate-300 px-3 text-xs"
          />
          <input
            type="number"
            min={0}
            value={unitPrice}
            onChange={(e) => setUnitPrice(Number(e.target.value) || 0)}
            placeholder="Amount (XAF)"
            className="h-9 rounded-md border border-slate-300 px-3 text-xs tabular-nums"
          />
          <button
            type="submit"
            disabled={creating}
            className="h-9 px-3 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{creating ? 'Issuing…' : 'Issue Invoice'}</span>
          </button>
        </div>
      </form>

      {tab === 'invoices' ? (
        <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Invoice #</th>
                <th className="px-4 py-2.5 font-semibold">Patient</th>
                <th className="px-4 py-2.5 font-semibold">Payer</th>
                <th className="px-4 py-2.5 font-semibold text-right">Subtotal</th>
                <th className="px-4 py-2.5 font-semibold text-right">Insurer Share</th>
                <th className="px-4 py-2.5 font-semibold text-right">Patient Due / Paid</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={8} className="p-6 text-center text-slate-500">Loading invoices…</td></tr>
              ) : invoices.length === 0 ? (
                <tr><td colSpan={8} className="p-6 text-center text-slate-500">No invoices issued yet.</td></tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3 font-mono font-bold text-navy whitespace-nowrap">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{inv.patientName}</div>
                      <div className="font-mono text-slate-500">{inv.patientMrn}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">{inv.payerName}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{inv.subtotalAmount.toLocaleString()} {inv.currency}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-indigo-700">{inv.insuranceCoveredAmount.toLocaleString()} {inv.currency}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className="font-semibold text-slate-900">{inv.patientDueAmount.toLocaleString()}</span> / {inv.paidAmount.toLocaleString()} {inv.currency}
                    </td>
                    <td className="px-4 py-3 font-semibold text-navy">{inv.status}</td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {inv.paidAmount < inv.patientDueAmount && (
                        <button
                          type="button"
                          onClick={() => void handleRecordPayment(inv)}
                          className="h-7 px-2.5 rounded border border-emerald-600 text-emerald-700 font-semibold hover:bg-emerald-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CreditCard className="w-3 h-3" />
                          Collect
                        </button>
                      )}
                      {inv.insuranceCoveredAmount > 0 && inv.status !== 'CLAIMED' && (
                        <button
                          type="button"
                          onClick={() => void handleSubmitClaim(inv)}
                          className="h-7 px-2.5 rounded border border-navy text-navy font-semibold hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3 h-3" />
                          Submit Claim
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Claim #</th>
                <th className="px-4 py-2.5 font-semibold">Invoice</th>
                <th className="px-4 py-2.5 font-semibold">Patient</th>
                <th className="px-4 py-2.5 font-semibold">Payer</th>
                <th className="px-4 py-2.5 font-semibold text-right">Claimed</th>
                <th className="px-4 py-2.5 font-semibold text-right">Approved</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {claims.length === 0 ? (
                <tr><td colSpan={8} className="p-6 text-center text-slate-500">No insurance claims submitted yet.</td></tr>
              ) : (
                claims.map((cl) => (
                  <tr key={cl.id}>
                    <td className="px-4 py-3 font-mono font-bold text-navy">{cl.claimNumber}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{cl.invoiceNumber}</td>
                    <td className="px-4 py-3">{cl.patientName} ({cl.patientMrn})</td>
                    <td className="px-4 py-3 font-medium">{cl.payerName}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{cl.claimedAmount.toLocaleString()} {cl.currency}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-emerald-700">{cl.approvedAmount.toLocaleString()} {cl.currency}</td>
                    <td className="px-4 py-3 font-semibold text-navy">{cl.status}</td>
                    <td className="px-4 py-3 text-right">
                      {cl.status !== 'SETTLED' && (
                        <button
                          type="button"
                          onClick={() => void handleApproveClaim(cl)}
                          className="h-7 px-2.5 rounded border border-teal-600 text-teal-700 font-semibold hover:bg-teal-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Settle
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
