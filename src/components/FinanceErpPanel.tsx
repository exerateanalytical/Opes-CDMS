import {useCallback, useEffect, useState} from 'react';
import {
  BookText,
  Download,
  FileCheck2,
  Loader2,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Users,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {exportRowsToCsv} from '../lib/csv-export.ts';
import {trV160, type V160Lang} from '../shared/i18n-v160.ts';

type ErpSubTab = 'ledger' | 'payroll' | 'batches' | 'supplier';

interface LedgerRow {
  id: number;
  voucherNo: string;
  entryType: string;
  category: string;
  department: string;
  description: string;
  amountXaf: number;
  paymentMethod: string;
  status: string;
  createdBy: string;
  createdAt: string;
}

interface PnlSummary {
  totalRevenueXaf: number;
  totalExpenseXaf: number;
  netAdjustments: number;
  netSurplusXaf: number;
}

interface PayrollRow {
  id: number;
  periodMonth: string;
  staffName: string;
  staffRole: string;
  department: string;
  baseSalaryXaf: number;
  shiftsWorked: number;
  overtimeMinutes: number;
  overtimePayXaf: number;
  deductionsXaf: number;
  netPayXaf: number;
  status: string;
}

interface ClaimBatchRow {
  id: number;
  batchNumber: string;
  insurerName: string;
  claimCount: number;
  totalClaimedXaf: number;
  approvedAmountXaf: number;
  deniedAmountXaf: number;
  status: string;
  denialReason: string;
  appealNotes: string;
}

interface SupplierInvoiceRow {
  id: number;
  invoiceNumber: string;
  poNumber: string;
  supplierName: string;
  sku: string;
  grnReceivedQty: number;
  billedQty: number;
  unitCost: number;
  totalAmountXaf: number;
  matchStatus: string;
  notes: string;
}

interface FinanceErpPanelProps {
  onToast: (msg: string) => void;
}

export function FinanceErpPanel({onToast}: FinanceErpPanelProps) {
  const [lang, setLang] = useState<V160Lang>('en');
  const [subTab, setSubTab] = useState<ErpSubTab>('ledger');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [pnl, setPnl] = useState<PnlSummary>({totalRevenueXaf: 0, totalExpenseXaf: 0, netAdjustments: 0, netSurplusXaf: 0});
  const [payroll, setPayroll] = useState<PayrollRow[]>([]);
  const [batches, setBatches] = useState<ClaimBatchRow[]>([]);
  const [supInvoices, setSupInvoices] = useState<SupplierInvoiceRow[]>([]);

  const [ledgerForm, setLedgerForm] = useState({
    entryType: 'EXPENSE',
    category: 'Medical Supplies',
    department: 'Pharmacy',
    description: '',
    amountXaf: '50000',
    paymentMethod: 'BANK',
  });

  const [payrollMonth, setPayrollMonth] = useState(new Date().toISOString().slice(0, 7));
  const [payrollForm, setPayrollForm] = useState({
    staffName: '',
    staffRole: 'NURSE',
    baseSalaryXaf: '280000',
    overtimeMinutes: '0',
    deductionsXaf: '12000',
  });

  const [batchForm, setBatchForm] = useState({
    insurerName: 'CNPS',
    claimCount: '12',
    totalClaimedXaf: '450000',
  });

  const [supForm, setSupForm] = useState({
    invoiceNumber: '',
    poNumber: '',
    supplierName: '',
    billedQty: '50',
    unitCost: '1500',
  });

  const loadData = useCallback(
    async (target: ErpSubTab) => {
      setLoading(true);
      try {
        if (target === 'ledger') {
          const r = await authFetch('/api/v1/finance/ledger');
          if (r.ok) {
            const d = (await r.json()) as {entries: LedgerRow[]; pnl: PnlSummary};
            setLedger(d.entries ?? []);
            if (d.pnl) setPnl(d.pnl);
          }
        } else if (target === 'payroll') {
          const r = await authFetch('/api/v1/finance/payroll');
          if (r.ok) setPayroll(((await r.json()) as {runs: PayrollRow[]}).runs ?? []);
        } else if (target === 'batches') {
          const r = await authFetch('/api/v1/finance/insurance-batches');
          if (r.ok) setBatches(((await r.json()) as {batches: ClaimBatchRow[]}).batches ?? []);
        } else if (target === 'supplier') {
          const r = await authFetch('/api/v1/finance/supplier-invoices');
          if (r.ok) setSupInvoices(((await r.json()) as {invoices: SupplierInvoiceRow[]}).invoices ?? []);
        }
      } catch {
        onToast('Unable to load financial ERP data.');
      } finally {
        setLoading(false);
      }
    },
    [onToast],
  );

  useEffect(() => {
    void loadData(subTab);
  }, [subTab, loadData]);

  async function postLedger(e: React.FormEvent) {
    e.preventDefault();
    if (!ledgerForm.description.trim()) return;
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/finance/ledger', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({...ledgerForm, amountXaf: Number(ledgerForm.amountXaf) || 0}),
      });
      if (r.ok) {
        onToast('Ledger voucher posted.');
        setLedgerForm((p) => ({...p, description: ''}));
        await loadData('ledger');
      }
    } finally {
      setSaving(false);
    }
  }

  async function generatePayroll() {
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/finance/payroll/generate-from-roster', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({periodMonth: payrollMonth}),
      });
      if (r.ok) {
        const d = (await r.json()) as {generatedCount: number};
        onToast(`Generated ${d.generatedCount} payroll rows from ${payrollMonth} roster shifts.`);
        await loadData('payroll');
      }
    } finally {
      setSaving(false);
    }
  }

  async function addManualPayroll(e: React.FormEvent) {
    e.preventDefault();
    if (!payrollForm.staffName.trim()) return;
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/finance/payroll', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          periodMonth: payrollMonth,
          staffName: payrollForm.staffName,
          staffRole: payrollForm.staffRole,
          baseSalaryXaf: Number(payrollForm.baseSalaryXaf) || 0,
          overtimeMinutes: Number(payrollForm.overtimeMinutes) || 0,
          deductionsXaf: Number(payrollForm.deductionsXaf) || 0,
        }),
      });
      if (r.ok) {
        onToast('Payroll entry created.');
        setPayrollForm((p) => ({...p, staffName: ''}));
        await loadData('payroll');
      }
    } finally {
      setSaving(false);
    }
  }

  async function approvePayroll(id: number, status: 'APPROVED' | 'PAID') {
    const r = await authFetch(`/api/v1/finance/payroll/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({status}),
    });
    if (r.ok) await loadData('payroll');
  }

  async function submitBatch(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/finance/insurance-batches', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          insurerName: batchForm.insurerName,
          claimCount: Number(batchForm.claimCount) || 1,
          totalClaimedXaf: Number(batchForm.totalClaimedXaf) || 0,
        }),
      });
      if (r.ok) {
        onToast('Insurance e-claim batch submitted.');
        await loadData('batches');
      }
    } finally {
      setSaving(false);
    }
  }

  async function updateBatch(id: number, payload: Record<string, unknown>) {
    const r = await authFetch(`/api/v1/finance/insurance-batches/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    if (r.ok) await loadData('batches');
  }

  async function submitSupplierInv(e: React.FormEvent) {
    e.preventDefault();
    if (!supForm.invoiceNumber.trim() || !supForm.poNumber.trim()) return;
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/finance/supplier-invoices', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          ...supForm,
          billedQty: Number(supForm.billedQty) || 0,
          unitCost: Number(supForm.unitCost) || 0,
        }),
      });
      if (r.ok) {
        const d = (await r.json()) as {invoice: SupplierInvoiceRow};
        onToast(`Invoice ${d.invoice.invoiceNumber} status: ${d.invoice.matchStatus}.`);
        setSupForm((p) => ({...p, invoiceNumber: '', poNumber: '', supplierName: ''}));
        await loadData('supplier');
      }
    } finally {
      setSaving(false);
    }
  }

  const tabs: Array<{id: ErpSubTab; label: string; icon: typeof BookText}> = [
    {id: 'ledger', label: trV160('generalLedger', lang), icon: BookText},
    {id: 'payroll', label: trV160('payroll', lang), icon: Users},
    {id: 'batches', label: trV160('claimBatches', lang), icon: FileCheck2},
    {id: 'supplier', label: trV160('supplierInvoices', lang), icon: Receipt},
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  subTab === t.id
                    ? 'border-navy bg-navy text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}>
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLang((l) => (l === 'en' ? 'fr' : 'en'))}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-navy hover:bg-slate-50">
            {trV160('langToggle', lang)}
          </button>
          <button
            type="button"
            onClick={() => {
              if (subTab === 'ledger') {
                exportRowsToCsv('finance-ledger', ['Voucher', 'Type', 'Category', 'Department', 'Description', 'Amount XAF', 'Method', 'Status'], ledger.map((l) => [l.voucherNo, l.entryType, l.category, l.department, l.description, l.amountXaf, l.paymentMethod, l.status]));
              } else if (subTab === 'payroll') {
                exportRowsToCsv('finance-payroll', ['Month', 'Staff', 'Role', 'Dept', 'Base XAF', 'OT XAF', 'Deductions XAF', 'Net Pay XAF', 'Status'], payroll.map((p) => [p.periodMonth, p.staffName, p.staffRole, p.department, p.baseSalaryXaf, p.overtimePayXaf, p.deductionsXaf, p.netPayXaf, p.status]));
              } else if (subTab === 'batches') {
                exportRowsToCsv('insurance-claim-batches', ['Batch', 'Insurer', 'Claims', 'Claimed XAF', 'Approved XAF', 'Denied XAF', 'Status'], batches.map((b) => [b.batchNumber, b.insurerName, b.claimCount, b.totalClaimedXaf, b.approvedAmountXaf, b.deniedAmountXaf, b.status]));
              } else {
                exportRowsToCsv('supplier-invoices', ['Invoice', 'PO', 'Supplier', 'SKU', 'GRN Qty', 'Billed Qty', 'Total XAF', 'Match Status'], supInvoices.map((s) => [s.invoiceNumber, s.poNumber, s.supplierName, s.sku, s.grnReceivedQty, s.billedQty, s.totalAmountXaf, s.matchStatus]));
              }
              onToast(`Exported ${subTab} CSV.`);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 print:hidden">
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 print:hidden">
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
          <button
            type="button"
            onClick={() => void loadData(subTab)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 print:hidden">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {trV160('refresh', lang)}
          </button>
        </div>
      </div>

      {/* 1. GENERAL LEDGER & P&L */}
      {subTab === 'ledger' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{trV160('totalRevenue', lang)}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700">
                {pnl.totalRevenueXaf.toLocaleString()} XAF
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{trV160('totalExpenses', lang)}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-red-700">
                {pnl.totalExpenseXaf.toLocaleString()} XAF
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{trV160('netSurplus', lang)}</div>
              <div className={`mt-1 font-mono text-2xl font-bold tabular-nums ${pnl.netSurplusXaf >= 0 ? 'text-navy' : 'text-red-700'}`}>
                {pnl.netSurplusXaf.toLocaleString()} XAF
              </div>
            </div>
          </div>

          <form onSubmit={postLedger} className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <select
              value={ledgerForm.entryType}
              onChange={(e) => setLedgerForm((p) => ({...p, entryType: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold">
              <option value="EXPENSE">EXPENSE</option>
              <option value="REVENUE">REVENUE</option>
              <option value="ADJUSTMENT">ADJUSTMENT</option>
            </select>
            <input
              type="text"
              placeholder="Category"
              value={ledgerForm.category}
              onChange={(e) => setLedgerForm((p) => ({...p, category: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Voucher description *"
              value={ledgerForm.description}
              onChange={(e) => setLedgerForm((p) => ({...p, description: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-2"
            />
            <input
              type="number"
              min={1}
              placeholder="Amount (XAF)"
              value={ledgerForm.amountXaf}
              onChange={(e) => setLedgerForm((p) => ({...p, amountXaf: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              {trV160('postVoucher', lang)}
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Voucher / Type</th>
                  <th className="px-3 py-2.5">Category / Description</th>
                  <th className="px-3 py-2.5 text-right">Amount (XAF)</th>
                  <th className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No ledger vouchers posted yet.</td></tr>
                ) : (
                  ledger.map((e) => (
                    <tr key={e.id}>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        <div className="font-bold text-navy">{e.voucherNo}</div>
                        <div className="text-slate-500">{e.entryType}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">{e.description}</div>
                        <div className="text-[11px] text-slate-500">{e.category} · {e.department}</div>
                      </td>
                      <td className={`px-3 py-2.5 text-right font-mono font-bold tabular-nums ${e.entryType === 'EXPENSE' ? 'text-red-700' : 'text-emerald-700'}`}>
                        {e.entryType === 'EXPENSE' ? '-' : '+'}{e.amountXaf.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] font-semibold text-slate-600">{e.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. PAYROLL & OVERTIME */}
      {subTab === 'payroll' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">Period:</label>
              <input
                type="month"
                value={payrollMonth}
                onChange={(e) => setPayrollMonth(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void generatePayroll()}
              className="rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              {trV160('generatePayroll', lang)}
            </button>
          </div>

          <form onSubmit={addManualPayroll} className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <input
              type="text"
              required
              placeholder="Staff Name *"
              value={payrollForm.staffName}
              onChange={(e) => setPayrollForm((p) => ({...p, staffName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-2"
            />
            <input
              type="number"
              placeholder="Base Salary (XAF)"
              value={payrollForm.baseSalaryXaf}
              onChange={(e) => setPayrollForm((p) => ({...p, baseSalaryXaf: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              placeholder="OT min"
              value={payrollForm.overtimeMinutes}
              onChange={(e) => setPayrollForm((p) => ({...p, overtimeMinutes: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              placeholder="Deductions"
              value={payrollForm.deductionsXaf}
              onChange={(e) => setPayrollForm((p) => ({...p, deductionsXaf: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-navy px-3 py-1.5 text-xs font-semibold text-navy hover:bg-navy/5">
              <Plus className="h-3.5 w-3.5" />
              Add Row
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Period / Staff</th>
                  <th className="px-3 py-2.5 text-right">Base + OT - Ded</th>
                  <th className="px-3 py-2.5 text-right">Net Pay (XAF)</th>
                  <th className="px-3 py-2.5">Status / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payroll.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No payroll runs generated yet.</td></tr>
                ) : (
                  payroll.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{p.staffName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{p.periodMonth} · {p.shiftsWorked} shifts · {p.overtimeMinutes}m OT</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-[11px] text-slate-600">
                        {p.baseSalaryXaf.toLocaleString()} + {p.overtimePayXaf.toLocaleString()} - {p.deductionsXaf.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-navy">
                        {p.netPayXaf.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-slate-700">{p.status}</span>
                          {p.status === 'DRAFT' && (
                            <button type="button" onClick={() => void approvePayroll(p.id, 'APPROVED')} className="rounded border border-navy px-2 py-0.5 text-[11px] font-semibold text-navy">Approve</button>
                          )}
                          {p.status === 'APPROVED' && (
                            <button type="button" onClick={() => void approvePayroll(p.id, 'PAID')} className="rounded border border-emerald-700 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Mark Paid</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. INSURANCE E-CLAIM BATCHES & APPEALS */}
      {subTab === 'batches' && (
        <div className="space-y-4">
          <form onSubmit={submitBatch} className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
            <input
              type="text"
              required
              placeholder="Insurer (CNPS / NHIS / Mutuelle)"
              value={batchForm.insurerName}
              onChange={(e) => setBatchForm((p) => ({...p, insurerName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              min={1}
              placeholder="Claim Count"
              value={batchForm.claimCount}
              onChange={(e) => setBatchForm((p) => ({...p, claimCount: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              min={1}
              placeholder="Total Claimed (XAF)"
              value={batchForm.totalClaimedXaf}
              onChange={(e) => setBatchForm((p) => ({...p, totalClaimedXaf: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              {trV160('submitBatch', lang)}
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Batch # / Insurer</th>
                  <th className="px-3 py-2.5 text-right">Claims / Claimed</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No insurance claim batches yet.</td></tr>
                ) : (
                  batches.map((b) => (
                    <tr key={b.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-mono text-[11px] font-bold text-navy">{b.batchNumber}</div>
                        <div className="text-[11px] text-slate-600">{b.insurerName}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {b.claimCount} · {b.totalClaimedXaf.toLocaleString()} XAF
                      </td>
                      <td className="px-3 py-2.5 text-[11px] font-bold text-slate-700">{b.status}</td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex gap-1.5">
                          {b.status !== 'PAID' && (
                            <button
                              type="button"
                              onClick={() => void updateBatch(b.id, {status: 'PAID', approvedAmountXaf: b.totalClaimedXaf})}
                              className="rounded border border-emerald-700 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                              Mark Paid
                            </button>
                          )}
                          {b.status !== 'APPEALED' && b.status !== 'PAID' && (
                            <button
                              type="button"
                              onClick={() => void updateBatch(b.id, {status: 'APPEALED', appealNotes: 'Appeal dossier submitted'})}
                              className="rounded border border-amber-600 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                              Appeal
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. SUPPLIER INVOICE 3-WAY MATCH */}
      {subTab === 'supplier' && (
        <div className="space-y-4">
          <form onSubmit={submitSupplierInv} className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <input
              type="text"
              required
              placeholder="Invoice # *"
              value={supForm.invoiceNumber}
              onChange={(e) => setSupForm((p) => ({...p, invoiceNumber: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              required
              placeholder="PO Number *"
              value={supForm.poNumber}
              onChange={(e) => setSupForm((p) => ({...p, poNumber: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              required
              placeholder="Supplier *"
              value={supForm.supplierName}
              onChange={(e) => setSupForm((p) => ({...p, supplierName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              min={1}
              placeholder="Billed Qty"
              value={supForm.billedQty}
              onChange={(e) => setSupForm((p) => ({...p, billedQty: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              min={0}
              placeholder="Unit Cost"
              value={supForm.unitCost}
              onChange={(e) => setSupForm((p) => ({...p, unitCost: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              {trV160('recordInvoice', lang)}
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Invoice / PO #</th>
                  <th className="px-3 py-2.5">Supplier</th>
                  <th className="px-3 py-2.5 text-right">GRN vs Billed Qty</th>
                  <th className="px-3 py-2.5 text-right">Total (XAF)</th>
                  <th className="px-3 py-2.5">3-Way Match</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {supInvoices.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No supplier invoices recorded yet.</td></tr>
                ) : (
                  supInvoices.map((inv) => (
                    <tr key={inv.id} className={inv.matchStatus !== 'MATCHED' ? 'bg-amber-50/40' : ''}>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        <div className="font-bold text-navy">{inv.invoiceNumber}</div>
                        <div className="text-slate-500">{inv.poNumber}</div>
                      </td>
                      <td className="px-3 py-2.5">{inv.supplierName}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{inv.grnReceivedQty} / {inv.billedQty}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums">{inv.totalAmountXaf.toLocaleString()}</td>
                      <td className={`px-3 py-2.5 text-[11px] font-bold ${inv.matchStatus === 'MATCHED' ? 'text-emerald-700' : 'text-red-700'}`}>
                        {inv.matchStatus.replace('_', ' ')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
