import {useEffect, useState} from 'react';
import {
  Banknote,
  BookText,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Lock,
  Plus,
  Printer,
  Receipt,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {RevenueIntegrityPanel} from './RevenueIntegrityPanel.tsx';
import {FinanceErpPanel} from './FinanceErpPanel.tsx';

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

interface ShiftTxRow {
  id: string;
  channel: 'CASH' | 'MTN_MOMO' | 'ORANGE_MONEY' | 'CARD_BANK' | 'INSURANCE' | 'REFUND';
  amount: number;
  reference: string;
  patientName?: string;
  patientMrn?: string;
  receiptNumber?: string;
  note?: string;
  recordedBy: string;
  recordedAt: string;
}

interface CashierShiftRow {
  id: number;
  shiftCode: string;
  shiftPeriod: string;
  registerName: string;
  cashierName: string;
  cashierEmail: string;
  currency: string;
  openingFloat: number;
  cashTotal: number;
  mtnMomoTotal: number;
  mtnMomoCount: number;
  orangeMoneyTotal: number;
  orangeMoneyCount: number;
  cardBankTotal: number;
  insuranceTotal: number;
  refundsTotal: number;
  expectedCash: number;
  countedCash: number | null;
  variance: number;
  transactionsJson: ShiftTxRow[];
  notes: string;
  status: 'OPEN' | 'CLOSED';
  openedAt: string;
  closedAt: string | null;
  closedBy: string;
}

interface DailyShiftSummary {
  dateIso: string;
  currency: string;
  totalCash: number;
  totalMtnMomo: number;
  mtnMomoCount: number;
  totalOrangeMoney: number;
  orangeMoneyCount: number;
  totalCardBank: number;
  totalInsurance: number;
  totalRefunds: number;
  netCollected: number;
  totalVariance: number;
  openShiftsCount: number;
  closedShiftsCount: number;
}

interface RcmBillingViewProps {
  onToast: (msg: string) => void;
  initialTab?: 'invoices' | 'claims' | 'shifts' | 'integrity' | 'erp';
}

const CHANNEL_LABEL: Record<ShiftTxRow['channel'], string> = {
  CASH: 'Cash',
  MTN_MOMO: 'MTN MoMo',
  ORANGE_MONEY: 'Orange Money',
  CARD_BANK: 'Card / Bank',
  INSURANCE: 'Insurance Co-Pay',
  REFUND: 'Cash Refund',
};

export function RcmBillingView({onToast, initialTab = 'invoices'}: RcmBillingViewProps) {
  const [tab, setTab] = useState<'invoices' | 'claims' | 'shifts' | 'integrity' | 'erp'>(initialTab);
  const [summary, setSummary] = useState<RcmSummaryData | null>(null);
  const [invoices, setInvoices] = useState<RcmInvoiceRow[]>([]);
  const [claims, setClaims] = useState<RcmClaimRow[]>([]);
  const [shifts, setShifts] = useState<CashierShiftRow[]>([]);
  const [dailySummary, setDailySummary] = useState<DailyShiftSummary | null>(null);
  const [selectedZReport, setSelectedZReport] = useState<CashierShiftRow | null>(null);
  const [loading, setLoading] = useState(true);

  // Invoice form
  const [mrn, setMrn] = useState('');
  const [patientName, setPatientName] = useState('');
  const [payerType, setPayerType] = useState<
    'CASH' | 'CNPS' | 'NHIS' | 'MUTUELLE' | 'PRIVATE_INSURANCE' | 'MTN_MOMO' | 'ORANGE_MONEY'
  >('CASH');
  const [payerName, setPayerName] = useState('Self-Pay');
  const [serviceDesc, setServiceDesc] = useState('Outpatient Consultation & Laboratory Panel');
  const [unitPrice, setUnitPrice] = useState(15000);
  const [coveragePct, setCoveragePct] = useState(0);
  const [creating, setCreating] = useState(false);

  // Shift open form
  const [shiftPeriod, setShiftPeriod] = useState<'MORNING' | 'AFTERNOON' | 'NIGHT' | 'FULL_DAY'>('MORNING');
  const [registerName, setRegisterName] = useState('Main Cashier Desk 1');
  const [openingFloat, setOpeningFloat] = useState(25000);
  const [openingShift, setOpeningShift] = useState(false);

  // Shift transaction form
  const [txChannel, setTxChannel] = useState<ShiftTxRow['channel']>('CASH');
  const [txAmount, setTxAmount] = useState(5000);
  const [txReference, setTxReference] = useState('');
  const [txPatientName, setTxPatientName] = useState('');
  const [txPatientMrn, setTxPatientMrn] = useState('');
  const [txReceiptNumber, setTxReceiptNumber] = useState('');
  const [recordingTx, setRecordingTx] = useState(false);

  // Shift closeout form
  const [countedCashInput, setCountedCashInput] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [closingShift, setClosingShift] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sRes, iRes, cRes, shRes] = await Promise.all([
        authFetch('/api/v1/rcm/summary'),
        authFetch('/api/v1/rcm/invoices'),
        authFetch('/api/v1/rcm/claims'),
        authFetch('/api/v1/rcm/shifts'),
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
      if (shRes.ok) {
        const sh = (await shRes.json()) as {shifts: CashierShiftRow[]; dailySummary: DailyShiftSummary};
        setShifts(sh.shifts || []);
        setDailySummary(sh.dailySummary || null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const activeOpenShift = shifts.find((s) => s.status === 'OPEN') || null;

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

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setOpeningShift(true);
    try {
      const res = await authFetch('/api/v1/rcm/shifts/open', {
        method: 'POST',
        body: JSON.stringify({
          shiftPeriod,
          registerName: registerName.trim() || 'Main Cashier Desk',
          currency: 'XAF',
          openingFloat: Math.max(0, Number(openingFloat) || 0),
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Unable to open cashier shift.');
        return;
      }
      onToast('Cashier shift opened.');
      await loadAll();
    } finally {
      setOpeningShift(false);
    }
  };

  const handleRecordShiftTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOpenShift) return;
    if ((txChannel === 'MTN_MOMO' || txChannel === 'ORANGE_MONEY') && !txReference.trim()) {
      onToast('Enter the Mobile Money transaction reference ID.');
      return;
    }
    setRecordingTx(true);
    try {
      const res = await authFetch(`/api/v1/rcm/shifts/${activeOpenShift.id}/transaction`, {
        method: 'POST',
        body: JSON.stringify({
          channel: txChannel,
          amount: Math.max(1, Number(txAmount) || 0),
          reference: txReference.trim(),
          patientName: txPatientName.trim(),
          patientMrn: txPatientMrn.trim(),
          receiptNumber: txReceiptNumber.trim(),
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Unable to record payment transaction.');
        return;
      }
      setTxReference('');
      setTxPatientName('');
      setTxPatientMrn('');
      setTxReceiptNumber('');
      onToast(`${CHANNEL_LABEL[txChannel]} entry recorded to shift ${activeOpenShift.shiftCode}.`);
      await loadAll();
    } finally {
      setRecordingTx(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOpenShift) return;
    const counted = countedCashInput.trim() === '' ? activeOpenShift.expectedCash : Number(countedCashInput);
    if (!Number.isFinite(counted) || counted < 0) {
      onToast('Enter a valid counted cash figure.');
      return;
    }
    setClosingShift(true);
    try {
      const res = await authFetch(`/api/v1/rcm/shifts/${activeOpenShift.id}/close`, {
        method: 'POST',
        body: JSON.stringify({countedCash: counted, notes: closeNotes.trim()}),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Unable to close cashier shift.');
        return;
      }
      const data = (await res.json()) as {shift: CashierShiftRow};
      setSelectedZReport(data.shift);
      setCountedCashInput('');
      setCloseNotes('');
      onToast(`Shift ${data.shift.shiftCode} closed and Z-Report finalized.`);
      await loadAll();
    } finally {
      setClosingShift(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy">
            Revenue Cycle, Cashier &amp; Daily Shift Closeout
          </h1>
          <p className="text-sm text-slate-600">
            Encounter billing, CNPS / NHIS / Mutuelle claims, automated Z-Reports, and MTN MoMo / Orange Money reconciliation
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('shifts')}
            className={`h-9 px-3.5 rounded-md border text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'shifts' ? 'bg-navy text-white border-navy' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            <Banknote className="w-3.5 h-3.5" />
            <span>Shift Closeout &amp; MoMo ({shifts.length})</span>
          </button>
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
          <button
            type="button"
            onClick={() => setTab('integrity')}
            className={`h-9 px-3.5 rounded-md border text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'integrity' ? 'bg-navy text-white border-navy' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Integrity &amp; Approvals</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('erp')}
            className={`h-9 px-3.5 rounded-md border text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'erp' ? 'bg-navy text-white border-navy' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            <BookText className="w-3.5 h-3.5" />
            <span>Ledger, Payroll &amp; Claims</span>
          </button>
        </div>
      </div>

      {/* Automated Daily Financial Summary Strip */}
      {tab === 'shifts' && dailySummary ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-xs font-semibold text-slate-500">Today Cash Collected</div>
            <div className="mt-1 font-display text-lg font-bold text-navy tabular-nums">
              {dailySummary.totalCash.toLocaleString()} {dailySummary.currency}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {dailySummary.openShiftsCount} open · {dailySummary.closedShiftsCount} closed
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1">
              <Smartphone className="w-3.5 h-3.5 text-slate-600" />
              <span>MTN MoMo Today</span>
            </div>
            <div className="mt-1 font-display text-lg font-bold text-navy tabular-nums">
              {dailySummary.totalMtnMomo.toLocaleString()} {dailySummary.currency}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{dailySummary.mtnMomoCount} verified tx</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1">
              <Smartphone className="w-3.5 h-3.5 text-slate-600" />
              <span>Orange Money Today</span>
            </div>
            <div className="mt-1 font-display text-lg font-bold text-navy tabular-nums">
              {dailySummary.totalOrangeMoney.toLocaleString()} {dailySummary.currency}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{dailySummary.orangeMoneyCount} verified tx</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-xs font-semibold text-slate-500">Net Daily Total</div>
            <div className="mt-1 font-display text-lg font-bold text-navy tabular-nums">
              {dailySummary.netCollected.toLocaleString()} {dailySummary.currency}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Refunds: {dailySummary.totalRefunds.toLocaleString()}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-xs font-semibold text-slate-500">Cash Variance Today</div>
            <div
              className={`mt-1 font-display text-lg font-bold tabular-nums ${
                dailySummary.totalVariance === 0
                  ? 'text-emerald-700'
                  : dailySummary.totalVariance < 0
                    ? 'text-rose-700'
                    : 'text-amber-700'
              }`}
            >
              {dailySummary.totalVariance >= 0 ? '+' : ''}
              {dailySummary.totalVariance.toLocaleString()} {dailySummary.currency}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Expected vs counted drawer</div>
          </div>
        </div>
      ) : (
        summary && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white border border-slate-200 rounded-md p-4">
              <div className="text-xs font-semibold text-slate-500">Total Billed</div>
              <div className="mt-1 font-display text-xl font-bold text-navy tabular-nums">
                {summary.totalBilled.toLocaleString()} XAF
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-md p-4">
              <div className="text-xs font-semibold text-slate-500">Cash / MoMo Collected</div>
              <div className="mt-1 font-display text-xl font-bold text-navy tabular-nums">
                {summary.totalCollected.toLocaleString()} XAF
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-md p-4">
              <div className="text-xs font-semibold text-slate-500">Insurance Claimed</div>
              <div className="mt-1 font-display text-xl font-bold text-navy tabular-nums">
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
        )
      )}

      {tab === 'shifts' ? (
        <div className="space-y-5">
          {!activeOpenShift ? (
            <form
              onSubmit={(e) => void handleOpenShift(e)}
              className="bg-white border border-slate-200 rounded-md p-4 space-y-3"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-navy">
                Open Cashier Shift &amp; Register Float
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <select
                  value={shiftPeriod}
                  onChange={(e) => setShiftPeriod(e.target.value as typeof shiftPeriod)}
                  className="h-9 rounded-md border border-slate-300 px-2.5 text-xs font-semibold bg-white"
                >
                  <option value="MORNING">Morning Shift (07:00–14:00)</option>
                  <option value="AFTERNOON">Afternoon Shift (14:00–21:00)</option>
                  <option value="NIGHT">Night Shift (21:00–07:00)</option>
                  <option value="FULL_DAY">Full Day Register</option>
                </select>
                <input
                  type="text"
                  value={registerName}
                  onChange={(e) => setRegisterName(e.target.value)}
                  placeholder="Register / Desk Name"
                  className="h-9 rounded-md border border-slate-300 px-3 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={openingFloat}
                  onChange={(e) => setOpeningFloat(Number(e.target.value) || 0)}
                  placeholder="Opening Float (XAF)"
                  className="h-9 rounded-md border border-slate-300 px-3 text-xs tabular-nums"
                />
                <button
                  type="submit"
                  disabled={openingShift}
                  className="h-9 px-3 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer"
                >
                  {openingShift ? 'Opening…' : 'Open Shift'}
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Record Payment into Active Shift */}
              <form
                onSubmit={(e) => void handleRecordShiftTx(e)}
                className="lg:col-span-2 bg-white border border-slate-200 rounded-md p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-navy">
                      Active Shift · {activeOpenShift.shiftCode} ({activeOpenShift.shiftPeriod})
                    </div>
                    <div className="text-xs text-slate-600">
                      {activeOpenShift.registerName} · Cashier: {activeOpenShift.cashierName} · Opening float:{' '}
                      <span className="font-mono font-semibold">
                        {activeOpenShift.openingFloat.toLocaleString()} {activeOpenShift.currency}
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-semibold">
                    OPEN REGISTER
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={txChannel}
                    onChange={(e) => setTxChannel(e.target.value as ShiftTxRow['channel'])}
                    className="h-9 rounded-md border border-slate-300 px-2.5 text-xs font-semibold bg-white"
                  >
                    <option value="CASH">Cash Payment</option>
                    <option value="MTN_MOMO">MTN Mobile Money (MoMo)</option>
                    <option value="ORANGE_MONEY">Orange Money (OM)</option>
                    <option value="CARD_BANK">Card / Bank Transfer</option>
                    <option value="INSURANCE">Insurance Co-Pay</option>
                    <option value="REFUND">Cash Refund (-)</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(Number(e.target.value) || 0)}
                    placeholder="Amount (XAF)"
                    className="h-9 rounded-md border border-slate-300 px-3 text-xs tabular-nums"
                  />
                  <input
                    type="text"
                    value={txReference}
                    onChange={(e) => setTxReference(e.target.value)}
                    placeholder={
                      txChannel === 'MTN_MOMO' || txChannel === 'ORANGE_MONEY'
                        ? 'MoMo / OM Tx Reference ID (Required)'
                        : 'Reference / Slip #'
                    }
                    className="h-9 rounded-md border border-slate-300 px-3 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={txPatientName}
                    onChange={(e) => setTxPatientName(e.target.value)}
                    placeholder="Patient Full Name"
                    className="h-9 rounded-md border border-slate-300 px-3 text-xs"
                  />
                  <input
                    type="text"
                    value={txReceiptNumber}
                    onChange={(e) => setTxReceiptNumber(e.target.value)}
                    placeholder="Receipt # (e.g. RCP-2026-041)"
                    className="h-9 rounded-md border border-slate-300 px-3 text-xs font-mono"
                  />
                  <button
                    type="submit"
                    disabled={recordingTx}
                    className="h-9 px-3 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{recordingTx ? 'Recording…' : 'Record to Shift'}</span>
                  </button>
                </div>

                {/* Live Shift Breakdown Table */}
                <div className="border-t border-slate-200 pt-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Shift Ledger ({activeOpenShift.transactionsJson?.length || 0} entries)
                  </div>
                  <div className="max-h-52 overflow-y-auto border border-slate-200 rounded">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Channel</th>
                          <th className="px-3 py-2 font-semibold">Patient / Receipt</th>
                          <th className="px-3 py-2 font-semibold">Reference</th>
                          <th className="px-3 py-2 font-semibold text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(activeOpenShift.transactionsJson || []).length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                              No transactions recorded yet in this shift.
                            </td>
                          </tr>
                        ) : (
                          [...(activeOpenShift.transactionsJson || [])].reverse().map((tx) => (
                            <tr key={tx.id}>
                              <td className="px-3 py-2 font-semibold text-navy">{CHANNEL_LABEL[tx.channel]}</td>
                              <td className="px-3 py-2 text-slate-700">
                                {tx.patientName || 'Walk-in'} {tx.receiptNumber ? `· ${tx.receiptNumber}` : ''}
                              </td>
                              <td className="px-3 py-2 font-mono text-slate-500">{tx.reference || '—'}</td>
                              <td
                                className={`px-3 py-2 text-right font-mono font-semibold ${
                                  tx.channel === 'REFUND' ? 'text-rose-700' : 'text-slate-900'
                                }`}
                              >
                                {tx.channel === 'REFUND' ? '-' : ''}
                                {tx.amount.toLocaleString()} {activeOpenShift.currency}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </form>

              {/* Close Shift & Generate Z-Report */}
              <form
                onSubmit={(e) => void handleCloseShift(e)}
                className="bg-white border border-slate-200 rounded-md p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-navy inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-700" />
                    <span>Close Shift &amp; Generate Z-Report</span>
                  </div>
                  <dl className="space-y-1.5 text-xs border-y border-slate-200 py-2.5">
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Opening Float</dt>
                      <dd className="font-mono font-semibold">{activeOpenShift.openingFloat.toLocaleString()}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Cash Collected</dt>
                      <dd className="font-mono font-semibold">{activeOpenShift.cashTotal.toLocaleString()}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-600">MTN MoMo ({activeOpenShift.mtnMomoCount})</dt>
                      <dd className="font-mono font-semibold">{activeOpenShift.mtnMomoTotal.toLocaleString()}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Orange Money ({activeOpenShift.orangeMoneyCount})</dt>
                      <dd className="font-mono font-semibold">{activeOpenShift.orangeMoneyTotal.toLocaleString()}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Card / Insurance</dt>
                      <dd className="font-mono font-semibold">
                        {(activeOpenShift.cardBankTotal + activeOpenShift.insuranceTotal).toLocaleString()}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Refunds</dt>
                      <dd className="font-mono font-semibold text-rose-700">
                        -{activeOpenShift.refundsTotal.toLocaleString()}
                      </dd>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-navy">
                      <dt>Expected Cash in Drawer</dt>
                      <dd className="font-mono">
                        {activeOpenShift.expectedCash.toLocaleString()} {activeOpenShift.currency}
                      </dd>
                    </div>
                  </dl>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Physical Counted Cash ({activeOpenShift.currency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={countedCashInput}
                      onChange={(e) => setCountedCashInput(e.target.value)}
                      placeholder={String(activeOpenShift.expectedCash)}
                      className="w-full h-9 rounded-md border border-slate-300 px-3 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Reconciliation / Handover Notes
                    </label>
                    <input
                      type="text"
                      value={closeNotes}
                      onChange={(e) => setCloseNotes(e.target.value)}
                      placeholder="Optional discrepancy or handover note"
                      className="w-full h-9 rounded-md border border-slate-300 px-3 text-xs"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={closingShift}
                  className="w-full h-9 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer"
                >
                  {closingShift ? 'Finalizing Z-Report…' : 'Close Shift & Finalize Z-Report'}
                </button>
              </form>
            </div>
          )}

          {/* Printable Z-Report Preview */}
          {selectedZReport && (
            <div className="bg-white border border-slate-300 rounded-md p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-navy">
                    Official Daily Shift Z-Report · {selectedZReport.shiftCode}
                  </div>
                  <div className="text-xs text-slate-600">
                    {selectedZReport.registerName} · {selectedZReport.shiftPeriod} · Cashier:{' '}
                    {selectedZReport.cashierName}
                  </div>
                </div>
                <div className="flex items-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="h-8 px-3 rounded border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Z-Report</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedZReport(null)}
                    className="h-8 px-2.5 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="border border-slate-200 rounded p-2.5">
                  <div className="text-slate-500">Cash Collected</div>
                  <div className="font-mono font-bold text-navy mt-0.5">
                    {selectedZReport.cashTotal.toLocaleString()} {selectedZReport.currency}
                  </div>
                </div>
                <div className="border border-slate-200 rounded p-2.5">
                  <div className="text-slate-500">MTN MoMo ({selectedZReport.mtnMomoCount})</div>
                  <div className="font-mono font-bold text-navy mt-0.5">
                    {selectedZReport.mtnMomoTotal.toLocaleString()} {selectedZReport.currency}
                  </div>
                </div>
                <div className="border border-slate-200 rounded p-2.5">
                  <div className="text-slate-500">Orange Money ({selectedZReport.orangeMoneyCount})</div>
                  <div className="font-mono font-bold text-navy mt-0.5">
                    {selectedZReport.orangeMoneyTotal.toLocaleString()} {selectedZReport.currency}
                  </div>
                </div>
                <div className="border border-slate-200 rounded p-2.5">
                  <div className="text-slate-500">Drawer Variance</div>
                  <div className="font-mono font-bold text-navy mt-0.5">
                    {selectedZReport.variance >= 0 ? '+' : ''}
                    {selectedZReport.variance.toLocaleString()} {selectedZReport.currency}
                  </div>
                </div>
              </div>
              <div className="text-xs text-slate-600 flex flex-wrap justify-between gap-2 pt-2 border-t border-slate-200">
                <span>
                  Expected Cash: <strong>{selectedZReport.expectedCash.toLocaleString()}</strong> · Counted Cash:{' '}
                  <strong>{(selectedZReport.countedCash ?? 0).toLocaleString()}</strong> {selectedZReport.currency}
                </span>
                <span>
                  Closed by: <strong>{selectedZReport.closedBy || selectedZReport.cashierName}</strong>
                </span>
              </div>
            </div>
          )}

          {/* Shift Z-Report History Table */}
          <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Z-Report #</th>
                  <th className="px-4 py-2.5 font-semibold">Register &amp; Cashier</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Cash</th>
                  <th className="px-4 py-2.5 font-semibold text-right">MTN MoMo</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Orange Money</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Variance</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Z-Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-slate-500">
                      Loading shifts…
                    </td>
                  </tr>
                ) : shifts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-slate-500">
                      No cashier shifts recorded yet. Open a shift above to start daily reconciliation.
                    </td>
                  </tr>
                ) : (
                  shifts.map((sh) => (
                    <tr key={sh.id}>
                      <td className="px-4 py-3 font-mono font-bold text-navy whitespace-nowrap">{sh.shiftCode}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {sh.registerName} · {sh.shiftPeriod}
                        </div>
                        <div className="text-slate-500">{sh.cashierName}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {sh.cashTotal.toLocaleString()} {sh.currency}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {sh.mtnMomoTotal.toLocaleString()} ({sh.mtnMomoCount})
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {sh.orangeMoneyTotal.toLocaleString()} ({sh.orangeMoneyCount})
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {sh.status === 'CLOSED'
                          ? `${sh.variance >= 0 ? '+' : ''}${sh.variance.toLocaleString()}`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 font-semibold text-navy">{sh.status}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedZReport(sh)}
                          className="h-7 px-2.5 rounded border border-slate-300 text-navy font-semibold hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* Quick Issue Invoice Card */}
          <form
            onSubmit={(e) => void handleCreateInvoice(e)}
            className="bg-white border border-slate-200 rounded-md p-4 space-y-3"
          >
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
                  setCoveragePct(v === 'CASH' || v === 'MTN_MOMO' || v === 'ORANGE_MONEY' ? 0 : 75);
                }}
                className="h-9 rounded-md border border-slate-300 px-2.5 text-xs font-semibold bg-white"
              >
                <option value="CASH">Cash Cashier</option>
                <option value="MTN_MOMO">MTN MoMo</option>
                <option value="ORANGE_MONEY">Orange Money</option>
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
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-slate-500">
                        Loading invoices…
                      </td>
                    </tr>
                  ) : invoices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-slate-500">
                        No invoices issued yet.
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="px-4 py-3 font-mono font-bold text-navy whitespace-nowrap">
                          {inv.invoiceNumber}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{inv.patientName}</div>
                          <div className="font-mono text-slate-500">{inv.patientMrn}</div>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">{inv.payerName}</td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {inv.subtotalAmount.toLocaleString()} {inv.currency}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {inv.insuranceCoveredAmount.toLocaleString()} {inv.currency}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span className="font-semibold text-slate-900">
                            {inv.patientDueAmount.toLocaleString()}
                          </span>{' '}
                          / {inv.paidAmount.toLocaleString()} {inv.currency}
                        </td>
                        <td className="px-4 py-3 font-semibold text-navy">{inv.status}</td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          {inv.paidAmount < inv.patientDueAmount && (
                            <button
                              type="button"
                              onClick={() => void handleRecordPayment(inv)}
                              className="h-7 px-2.5 rounded border border-slate-300 text-navy font-semibold hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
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
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-slate-500">
                        No insurance claims submitted yet.
                      </td>
                    </tr>
                  ) : (
                    claims.map((cl) => (
                      <tr key={cl.id}>
                        <td className="px-4 py-3 font-mono font-bold text-navy">{cl.claimNumber}</td>
                        <td className="px-4 py-3 font-mono text-slate-600">{cl.invoiceNumber}</td>
                        <td className="px-4 py-3">
                          {cl.patientName} ({cl.patientMrn})
                        </td>
                        <td className="px-4 py-3 font-medium">{cl.payerName}</td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {cl.claimedAmount.toLocaleString()} {cl.currency}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-navy">
                          {cl.approvedAmount.toLocaleString()} {cl.currency}
                        </td>
                        <td className="px-4 py-3 font-semibold text-navy">{cl.status}</td>
                        <td className="px-4 py-3 text-right">
                          {cl.status !== 'SETTLED' && (
                            <button
                              type="button"
                              onClick={() => void handleApproveClaim(cl)}
                              className="h-7 px-2.5 rounded border border-slate-300 text-navy font-semibold hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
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
        </>
      )}

      {tab === 'integrity' && (
        <RevenueIntegrityPanel
          invoices={invoices}
          onChanged={() => void loadAll()}
          onToast={onToast}
        />
      )}

      {tab === 'erp' && <FinanceErpPanel onToast={onToast} />}
    </div>
  );
}
