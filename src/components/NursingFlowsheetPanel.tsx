import {useCallback, useEffect, useState} from 'react';
import {CheckCircle2, Droplets, Plus, Trash2} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {PatientRecord} from '../shared/types.ts';

interface FlowsheetEntry {
  id: number;
  patientMrn: string;
  patientName: string;
  wardUnit: string;
  bedLabel: string;
  entryType: 'FLUID_IN' | 'FLUID_OUT' | 'CARE_PLAN';
  category: string;
  label: string;
  amountMl: number;
  shiftLabel: string;
  completed: boolean;
  notes: string;
  recordedBy: string;
  recordedAt: string;
}

interface FlowsheetSummary {
  totalInMl: number;
  totalOutMl: number;
  netBalanceMl: number;
  carePlanDone: number;
  carePlanTotal: number;
}

interface NursingFlowsheetPanelProps {
  patients: PatientRecord[];
  onToast: (msg: string) => void;
}

const INTAKE_CATEGORIES = ['ORAL', 'IV_FLUID', 'BLOOD_PRODUCT', 'NG_TUBE', 'MEDICATION_DILUENT'];
const OUTPUT_CATEGORIES = ['URINE', 'DRAIN', 'EMESIS', 'STOOL', 'BLOOD_LOSS'];
const CARE_CATEGORIES = ['ASSESSMENT', 'MOBILITY', 'WOUND_CARE', 'FALL_SAFETY', 'HYGIENE', 'EDUCATION'];

export function NursingFlowsheetPanel({patients, onToast}: NursingFlowsheetPanelProps) {
  const [selectedMrn, setSelectedMrn] = useState<string>('');
  const [entries, setEntries] = useState<FlowsheetEntry[]>([]);
  const [summary, setSummary] = useState<FlowsheetSummary>({
    totalInMl: 0,
    totalOutMl: 0,
    netBalanceMl: 0,
    carePlanDone: 0,
    carePlanTotal: 0,
  });
  const [loading, setLoading] = useState(false);

  const [entryType, setEntryType] = useState<'FLUID_IN' | 'FLUID_OUT' | 'CARE_PLAN'>('FLUID_IN');
  const [category, setCategory] = useState('IV_FLUID');
  const [label, setLabel] = useState('');
  const [amountMl, setAmountMl] = useState(500);
  const [shiftLabel, setShiftLabel] = useState('Day Shift');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedPatient = patients.find((p) => p.mrn.toUpperCase() === selectedMrn.toUpperCase()) || null;

  const loadFlowsheet = useCallback(async () => {
    setLoading(true);
    try {
      const qs = selectedMrn ? `?patientMrn=${encodeURIComponent(selectedMrn)}` : '';
      const res = await authFetch(`/api/v1/ward-ops/flowsheet${qs}`);
      if (!res.ok) return;
      const data = (await res.json()) as {entries: FlowsheetEntry[]; summary: FlowsheetSummary};
      setEntries(data.entries || []);
      if (data.summary) setSummary(data.summary);
    } finally {
      setLoading(false);
    }
  }, [selectedMrn]);

  useEffect(() => {
    void loadFlowsheet();
  }, [loadFlowsheet]);

  useEffect(() => {
    if (entryType === 'FLUID_IN') setCategory('IV_FLUID');
    else if (entryType === 'FLUID_OUT') setCategory('URINE');
    else setCategory('ASSESSMENT');
  }, [entryType]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) {
      onToast('Select an admitted patient before recording flowsheet entries.');
      return;
    }
    if (!label.trim()) {
      onToast('Enter a description for this fluid or care plan item.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/ward-ops/flowsheet', {
        method: 'POST',
        body: JSON.stringify({
          patientMrn: selectedPatient.mrn,
          patientName: selectedPatient.fullName,
          wardUnit: selectedPatient.wardUnit || 'General Medical Ward',
          bedLabel: selectedPatient.bedLabel || '',
          entryType,
          category,
          label: label.trim(),
          amountMl: entryType === 'CARE_PLAN' ? 0 : Math.max(0, Math.round(amountMl)),
          shiftLabel,
          notes: notes.trim(),
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(err.error || 'Unable to save entry.');
        return;
      }
      setLabel('');
      setNotes('');
      onToast(
        entryType === 'CARE_PLAN'
          ? 'Care plan task added to bedside checklist.'
          : 'Fluid balance entry recorded.',
      );
      await loadFlowsheet();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCarePlan = async (item: FlowsheetEntry) => {
    const res = await authFetch(`/api/v1/ward-ops/flowsheet/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({completed: !item.completed}),
    });
    if (res.ok) {
      await loadFlowsheet();
    }
  };

  const handleDelete = async (id: number) => {
    const res = await authFetch(`/api/v1/ward-ops/flowsheet/${id}`, {method: 'DELETE'});
    if (res.ok) {
      onToast('Entry removed.');
      await loadFlowsheet();
    }
  };

  const fluidEntries = entries.filter((e) => e.entryType !== 'CARE_PLAN');
  const carePlanEntries = entries.filter((e) => e.entryType === 'CARE_PLAN');
  const categoryOptions =
    entryType === 'FLUID_IN'
      ? INTAKE_CATEGORIES
      : entryType === 'FLUID_OUT'
        ? OUTPUT_CATEGORIES
        : CARE_CATEGORIES;

  return (
    <div className="space-y-4">
      {/* KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 rounded-md bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total Fluid In</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-navy">
            {summary.totalInMl.toLocaleString()} mL
          </div>
          <div className="text-[11px] text-slate-500">IV, oral, NG &amp; blood</div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total Fluid Out</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700">
            {summary.totalOutMl.toLocaleString()} mL
          </div>
          <div className="text-[11px] text-slate-500">Urine, drains &amp; losses</div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Net Balance</div>
          <div
            className={`mt-1 text-xl font-bold font-mono tabular-nums ${
              Math.abs(summary.netBalanceMl) >= 1500 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {summary.netBalanceMl >= 0 ? '+' : ''}
            {summary.netBalanceMl.toLocaleString()} mL
          </div>
          <div className="text-[11px] text-slate-500">
            {Math.abs(summary.netBalanceMl) >= 1500 ? 'Flag: review fluid balance' : 'Within normal shift range'}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Care Plan Checklist</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-navy">
            {summary.carePlanDone} / {summary.carePlanTotal}
          </div>
          <div className="text-[11px] text-slate-500">Bedside tasks completed</div>
        </div>
      </div>

      {/* Filter & entry composer */}
      <form
        onSubmit={handleAdd}
        className="bg-white border border-slate-200 rounded-md p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-navy">
            <Droplets className="w-4 h-4" />
            <span>Record Fluid I/O or Nursing Care Plan Task</span>
          </div>
          <select
            value={selectedMrn}
            onChange={(e) => setSelectedMrn(e.target.value)}
            className="h-9 rounded-md border border-slate-300 px-2.5 text-xs bg-white min-w-[220px]"
          >
            <option value="">All Admitted Patients (select to add)</option>
            {patients.map((p) => (
              <option key={p.mrn} value={p.mrn}>
                {p.fullName} ({p.mrn}){p.bedLabel ? ` · ${p.bedLabel}` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs">
          <select
            value={entryType}
            onChange={(e) => setEntryType(e.target.value as 'FLUID_IN' | 'FLUID_OUT' | 'CARE_PLAN')}
            className="h-9 rounded-md border border-slate-300 px-2.5 bg-white"
          >
            <option value="FLUID_IN">Fluid Intake (+mL)</option>
            <option value="FLUID_OUT">Fluid Output (-mL)</option>
            <option value="CARE_PLAN">Care Plan Task</option>
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-9 rounded-md border border-slate-300 px-2.5 bg-white"
          >
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={
              entryType === 'CARE_PLAN'
                ? 'e.g. Reposition patient q2h, check skin'
                : entryType === 'FLUID_IN'
                  ? 'e.g. 0.9% Normal Saline bolus'
                  : 'e.g. Foley catheter output'
            }
            className="h-9 rounded-md border border-slate-300 px-2.5 sm:col-span-2"
          />
          {entryType !== 'CARE_PLAN' ? (
            <input
              type="number"
              min={0}
              max={20000}
              value={amountMl}
              onChange={(e) => setAmountMl(Number(e.target.value))}
              placeholder="mL"
              className="h-9 rounded-md border border-slate-300 px-2.5 font-mono"
            />
          ) : (
            <select
              value={shiftLabel}
              onChange={(e) => setShiftLabel(e.target.value)}
              className="h-9 rounded-md border border-slate-300 px-2.5 bg-white"
            >
              <option value="Day Shift">Day Shift</option>
              <option value="Afternoon Shift">Afternoon Shift</option>
              <option value="Night Shift">Night Shift</option>
            </select>
          )}
          <button
            type="submit"
            disabled={saving || !selectedPatient}
            className="h-9 rounded-md bg-navy text-white font-semibold px-3 inline-flex items-center justify-center gap-1.5 hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Entry
          </button>
        </div>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional bedside observation note (color, clarity, pain score, tolerance)..."
          className="h-8 w-full rounded-md border border-slate-200 px-2.5 text-xs bg-slate-50"
        />
      </form>

      {/* Split tables: Fluid Balance Ledger + Nursing Care Plan Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-navy">
              Fluid Intake / Output Chart ({fluidEntries.length})
            </span>
            {loading && <span className="text-[11px] text-slate-500">Refreshing...</span>}
          </div>
          {fluidEntries.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No fluid intake/output entries recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Patient</th>
                    <th className="text-left px-3 py-2 font-semibold">Type</th>
                    <th className="text-left px-3 py-2 font-semibold">Detail</th>
                    <th className="text-right px-3 py-2 font-semibold">Volume</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fluidEntries.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <div className="font-semibold text-navy">{row.patientName}</div>
                        <div className="text-[10px] font-mono text-slate-500">{row.patientMrn}</div>
                      </td>
                      <td className="px-3 py-2 font-semibold whitespace-nowrap">
                        <span className={row.entryType === 'FLUID_IN' ? 'text-navy' : 'text-amber-700'}>
                          {row.entryType === 'FLUID_IN' ? 'IN' : 'OUT'} · {row.category}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="text-slate-800">{row.label}</div>
                        {row.notes && <div className="text-[10px] text-slate-500">{row.notes}</div>}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                        <span className={row.entryType === 'FLUID_IN' ? 'text-emerald-700' : 'text-red-700'}>
                          {row.entryType === 'FLUID_IN' ? '+' : '-'}
                          {row.amountMl} mL
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDelete(row.id)}
                          className="text-slate-400 hover:text-red-700 cursor-pointer"
                          title="Delete entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200">
            <span className="text-xs font-semibold uppercase tracking-wide text-navy">
              Nursing Care Plan Checklist ({carePlanEntries.length})
            </span>
          </div>
          {carePlanEntries.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No bedside care plan tasks assigned yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {carePlanEntries.map((item) => (
                <div key={item.id} className="px-4 py-2.5 flex items-start justify-between gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleToggleCarePlan(item)}
                    className="flex items-start gap-2.5 text-left cursor-pointer flex-1 min-w-0"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        item.completed ? 'text-emerald-700' : 'text-slate-300'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className={`font-semibold ${item.completed ? 'line-through text-slate-400' : 'text-navy'}`}>
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.patientName} ({item.patientMrn}) · {item.category.replace(/_/g, ' ')} · {item.shiftLabel}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    className="text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
                    title="Delete task"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
