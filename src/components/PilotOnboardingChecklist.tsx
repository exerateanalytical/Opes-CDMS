import {useEffect, useState} from 'react';
import {CheckCircle2, Circle, Printer, RotateCcw} from 'lucide-react';

type PilotRole = 'ADMIN' | 'DOCTOR' | 'NURSE' | 'PHARMACIST' | 'CASHIER';

const ROLE_CHECKLISTS: Record<PilotRole, {label: string; items: Array<{id: string; text: string}>}> = {
  ADMIN: {
    label: 'Admin / Director',
    items: [
      {id: 'adm-1', text: 'Configure hospital branding, health district, and letterhead logo'},
      {id: 'adm-2', text: 'Create staff accounts, assign roles, and verify license expiry dates'},
      {id: 'adm-3', text: 'Run first encrypted SHA-256 backup snapshot and verify checksum'},
      {id: 'adm-4', text: 'Review live Command Wallboard KPIs and DHIS2 monthly export'},
      {id: 'adm-5', text: 'Share the public QR appointment booking link (/book) at reception'},
      {id: 'adm-6', text: 'Confirm incident reporting & M&M governance committee schedule'},
    ],
  },
  DOCTOR: {
    label: 'Doctor / Clinician',
    items: [
      {id: 'doc-1', text: 'Review ED triage board (Alt+2) and call waiting patients into consult'},
      {id: 'doc-2', text: 'Document structured SBAR handovers and sign off outgoing shifts'},
      {id: 'doc-3', text: 'Place CPOE lab/imaging orders and acknowledge critical callbacks'},
      {id: 'doc-4', text: 'Complete WHO Surgical Safety Checklist phases for active OR cases'},
      {id: 'doc-5', text: 'Review Dental/Ophthalmology/Oncology/Dialysis clinic sheets as needed'},
    ],
  },
  NURSE: {
    label: 'Ward Nurse',
    items: [
      {id: 'nur-1', text: 'Update live bed board acuity levels, O2 support, and fall-risk flags (Alt+1)'},
      {id: 'nur-2', text: 'Verify eMAR doses and resolve overdue medication escalation alerts'},
      {id: 'nur-3', text: 'Log fluid I/O balances, vitals, and partograph/APGAR observations'},
      {id: 'nur-4', text: 'Confirm NPO dietary holds before scheduled procedures'},
      {id: 'nur-5', text: 'Queue discharged beds for terminal cleaning in Housekeeping'},
    ],
  },
  PHARMACIST: {
    label: 'Pharmacist / Stores',
    items: [
      {id: 'phr-1', text: 'Verify FEFO batch expiry alerts and quarantine expired SKUs'},
      {id: 'phr-2', text: 'Process ward stock requisitions and dispense pending eMAR orders'},
      {id: 'phr-3', text: 'Receive supplier purchase orders (GRN) and verify lot numbers'},
      {id: 'phr-4', text: 'Reconcile supplier invoices against received GRN quantities'},
    ],
  },
  CASHIER: {
    label: 'Cashier / RCM',
    items: [
      {id: 'csh-1', text: 'Issue patient invoices and reconcile cash / Mobile Money references'},
      {id: 'csh-2', text: 'Check dispensed-vs-billed mismatch alerts before closing shifts'},
      {id: 'csh-3', text: 'Batch CNPS/insurance e-claims and track denial appeal outcomes'},
      {id: 'csh-4', text: 'Post daily revenue/expense vouchers in the General Ledger ERP tab'},
    ],
  },
};

const STORAGE_KEY = 'opes_cdms_pilot_checklist_v1';

export function PilotOnboardingChecklist() {
  const [role, setRole] = useState<PilotRole>('ADMIN');
  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(checked));
    } catch {
      // ignore storage errors
    }
  }, [checked]);

  const current = ROLE_CHECKLISTS[role];
  const doneCount = current.items.filter((i) => checked[i.id]).length;
  const pct = Math.round((doneCount / current.items.length) * 100);

  return (
    <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-navy">Pilot Hospital Role-Based Quick-Start Checklist</div>
          <div className="text-[11px] text-slate-500">
            Track go-live readiness per hospital role ({doneCount} / {current.items.length} completed — <span className="font-mono font-bold text-navy">{pct}%</span>)
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 print:hidden">
          <button
            type="button"
            onClick={() => {
              const next = {...checked};
              for (const item of current.items) delete next[item.id];
              setChecked(next);
            }}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Role
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="h-3 w-3" />
            Print Guide
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(ROLE_CHECKLISTS) as PilotRole[]).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRole(r)}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
              role === r ? 'border-navy bg-navy text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {ROLE_CHECKLISTS[r].label}
          </button>
        ))}
      </div>

      <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
        {current.items.map((item) => {
          const isDone = Boolean(checked[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setChecked((prev) => ({...prev, [item.id]: !prev[item.id]}))}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs hover:bg-slate-50 cursor-pointer"
            >
              {isDone ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
              ) : (
                <Circle className="h-4 w-4 text-slate-400 shrink-0" />
              )}
              <span className={isDone ? 'text-slate-500 line-through' : 'text-slate-800'}>{item.text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
