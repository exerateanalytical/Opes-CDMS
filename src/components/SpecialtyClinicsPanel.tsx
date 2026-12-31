import {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  HeartPulse,
  Loader2,
  Printer,
  RefreshCw,
  SmilePlus,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {exportRowsToCsv} from '../lib/csv-export.ts';
import type {PatientRecord} from '../shared/types.ts';

type ClinicSubTab = 'dental' | 'physio' | 'cohorts';

type DentalCondition =
  | 'HEALTHY'
  | 'CARIES'
  | 'FILLED'
  | 'CROWN'
  | 'MISSING'
  | 'ROOT_CANAL'
  | 'EXTRACTION_NEEDED';

interface DentalRow {
  id: number;
  patientMrn: string;
  patientName: string;
  toothNumber: string;
  condition: DentalCondition;
  procedurePlan: string;
  estimatedCostXaf: number;
  status: string;
  dentistName: string;
}

interface PhysioRow {
  id: number;
  patientMrn: string;
  patientName: string;
  diagnosis: string;
  rehabGoal: string;
  sessionNumber: number;
  painScoreBefore: number;
  painScoreAfter: number;
  exercisesDone: string;
  status: string;
  therapistName: string;
}

interface CohortRow {
  id: number;
  patientMrn: string;
  patientName: string;
  program: 'HIV' | 'TB' | 'DIABETES' | 'HYPERTENSION' | 'NUTRITION';
  regNumber: string;
  regimenOrPlan: string;
  enrollmentDate: string;
  nextVisitDate: string;
  keyMetricLabel: string;
  keyMetricValue: string;
  adherenceStatus: 'GOOD' | 'AT_RISK' | 'LTFU';
  clinicianName: string;
}

const FDI_UPPER_RIGHT = ['18', '17', '16', '15', '14', '13', '12', '11'];
const FDI_UPPER_LEFT = ['21', '22', '23', '24', '25', '26', '27', '28'];
const FDI_LOWER_RIGHT = ['48', '47', '46', '45', '44', '43', '42', '41'];
const FDI_LOWER_LEFT = ['31', '32', '33', '34', '35', '36', '37', '38'];

const TOOTH_CONDITION_CLASS: Record<DentalCondition, string> = {
  HEALTHY: 'border-slate-300 bg-white text-slate-800',
  CARIES: 'border-red-500 bg-red-50 text-red-800 font-bold',
  FILLED: 'border-sky-500 bg-sky-50 text-sky-800 font-bold',
  CROWN: 'border-amber-500 bg-amber-50 text-amber-800 font-bold',
  MISSING: 'border-slate-300 bg-slate-200 text-slate-500 line-through',
  ROOT_CANAL: 'border-purple-500 bg-purple-50 text-purple-800 font-bold',
  EXTRACTION_NEEDED: 'border-orange-600 bg-orange-50 text-orange-800 font-bold',
};

interface SpecialtyClinicsPanelProps {
  patients: PatientRecord[];
  onToast: (msg: string) => void;
}

export function SpecialtyClinicsPanel({patients, onToast}: SpecialtyClinicsPanelProps) {
  const [subTab, setSubTab] = useState<ClinicSubTab>('dental');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [dental, setDental] = useState<DentalRow[]>([]);
  const [physio, setPhysio] = useState<PhysioRow[]>([]);
  const [cohorts, setCohorts] = useState<CohortRow[]>([]);

  const [dentalForm, setDentalForm] = useState({
    patientMrn: '',
    patientName: '',
    toothNumber: '16',
    condition: 'CARIES' as DentalCondition,
    procedurePlan: '',
    estimatedCostXaf: '25000',
  });

  const [physioForm, setPhysioForm] = useState({
    patientMrn: '',
    patientName: '',
    diagnosis: '',
    rehabGoal: '',
    sessionNumber: '1',
    painScoreBefore: '6',
    painScoreAfter: '3',
    exercisesDone: '',
  });

  const [cohortForm, setCohortForm] = useState({
    patientMrn: '',
    patientName: '',
    program: 'DIABETES' as CohortRow['program'],
    regimenOrPlan: '',
    enrollmentDate: new Date().toISOString().slice(0, 10),
    nextVisitDate: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
    keyMetricLabel: 'HbA1c',
    keyMetricValue: '',
    adherenceStatus: 'GOOD' as CohortRow['adherenceStatus'],
  });

  const loadData = useCallback(
    async (target: ClinicSubTab) => {
      setLoading(true);
      try {
        if (target === 'dental') {
          const r = await authFetch('/api/v1/clinics/dental');
          if (r.ok) setDental(((await r.json()) as {records: DentalRow[]}).records ?? []);
        } else if (target === 'physio') {
          const r = await authFetch('/api/v1/clinics/physio');
          if (r.ok) setPhysio(((await r.json()) as {sessions: PhysioRow[]}).sessions ?? []);
        } else {
          const r = await authFetch('/api/v1/clinics/chronic-cohort');
          if (r.ok) setCohorts(((await r.json()) as {enrollments: CohortRow[]}).enrollments ?? []);
        }
      } catch {
        onToast('Unable to load specialty clinic records.');
      } finally {
        setLoading(false);
      }
    },
    [onToast],
  );

  useEffect(() => {
    void loadData(subTab);
  }, [subTab, loadData]);

  // Latest condition per tooth number for the FDI chart display
  const latestToothMap = dental.reduce<Record<string, DentalCondition>>((acc, row) => {
    if (!acc[row.toothNumber]) acc[row.toothNumber] = row.condition;
    return acc;
  }, {});

  async function submitDental(e: React.FormEvent) {
    e.preventDefault();
    if (!dentalForm.patientName.trim()) return;
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/clinics/dental', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          patientMrn: dentalForm.patientMrn,
          patientName: dentalForm.patientName,
          toothNumber: dentalForm.toothNumber,
          condition: dentalForm.condition,
          procedurePlan: dentalForm.procedurePlan,
          estimatedCostXaf: Number(dentalForm.estimatedCostXaf) || 0,
        }),
      });
      if (r.ok) {
        onToast(`Saved tooth ${dentalForm.toothNumber} (${dentalForm.condition}).`);
        setDentalForm((f) => ({...f, procedurePlan: ''}));
        await loadData('dental');
      }
    } finally {
      setSaving(false);
    }
  }

  async function completeDental(id: number) {
    const r = await authFetch(`/api/v1/clinics/dental/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({status: 'COMPLETED'}),
    });
    if (r.ok) {
      onToast('Dental treatment marked completed.');
      await loadData('dental');
    }
  }

  async function submitPhysio(e: React.FormEvent) {
    e.preventDefault();
    if (!physioForm.patientName.trim() || !physioForm.rehabGoal.trim()) return;
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/clinics/physio', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          patientMrn: physioForm.patientMrn,
          patientName: physioForm.patientName,
          diagnosis: physioForm.diagnosis,
          rehabGoal: physioForm.rehabGoal,
          sessionNumber: Number(physioForm.sessionNumber) || 1,
          painScoreBefore: Number(physioForm.painScoreBefore) || 0,
          painScoreAfter: Number(physioForm.painScoreAfter) || 0,
          exercisesDone: physioForm.exercisesDone,
          status: 'COMPLETED',
        }),
      });
      if (r.ok) {
        onToast(`Physiotherapy session logged for ${physioForm.patientName}.`);
        setPhysioForm((f) => ({...f, exercisesDone: '', rehabGoal: ''}));
        await loadData('physio');
      }
    } finally {
      setSaving(false);
    }
  }

  async function submitCohort(e: React.FormEvent) {
    e.preventDefault();
    if (!cohortForm.patientName.trim()) return;
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/clinics/chronic-cohort', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(cohortForm),
      });
      if (r.ok) {
        onToast(`Enrolled ${cohortForm.patientName} into ${cohortForm.program} cohort.`);
        setCohortForm((f) => ({...f, patientName: '', regimenOrPlan: '', keyMetricValue: ''}));
        await loadData('cohorts');
      }
    } finally {
      setSaving(false);
    }
  }

  const tabs: Array<{id: ClinicSubTab; label: string; icon: typeof SmilePlus}> = [
    {id: 'dental', label: 'Dental Tooth Chart (FDI)', icon: SmilePlus},
    {id: 'physio', label: 'Physiotherapy Rehab', icon: Activity},
    {id: 'cohorts', label: 'Chronic & Nutrition Cohorts', icon: HeartPulse},
  ];

  const renderToothRow = (teeth: string[]) => (
    <div className="flex items-center gap-1">
      {teeth.map((t) => {
        const cond = latestToothMap[t] || 'HEALTHY';
        const selected = dentalForm.toothNumber === t;
        return (
          <button
            key={t}
            type="button"
            title={`Tooth ${t} — ${cond}`}
            onClick={() => setDentalForm((f) => ({...f, toothNumber: t}))}
            className={`h-10 w-8 sm:w-9 rounded border text-[11px] font-mono transition-all cursor-pointer ${
              TOOTH_CONDITION_CLASS[cond]
            } ${selected ? 'ring-2 ring-navy ring-offset-1' : ''}`}
          >
            {t}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4">
      <datalist id="v170-patients">
        {patients.slice(0, 120).map((p) => (
          <option key={p.id} value={p.fullName}>
            {p.mrn}
          </option>
        ))}
      </datalist>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  subTab === t.id
                    ? 'border-navy bg-navy text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5 print:hidden">
          <button
            type="button"
            onClick={() => {
              if (subTab === 'dental') {
                exportRowsToCsv('dental-charts', ['MRN', 'Patient', 'Tooth', 'Condition', 'Plan', 'Cost XAF', 'Status'], dental.map((d) => [d.patientMrn, d.patientName, d.toothNumber, d.condition, d.procedurePlan, d.estimatedCostXaf, d.status]));
              } else if (subTab === 'physio') {
                exportRowsToCsv('physio-rehab-sessions', ['MRN', 'Patient', 'Diagnosis', 'Goal', 'Session', 'Pain Before', 'Pain After', 'Exercises', 'Status'], physio.map((s) => [s.patientMrn, s.patientName, s.diagnosis, s.rehabGoal, s.sessionNumber, s.painScoreBefore, s.painScoreAfter, s.exercisesDone, s.status]));
              } else {
                exportRowsToCsv('chronic-cohorts', ['MRN', 'Patient', 'Program', 'Reg #', 'Regimen', 'Metric', 'Value', 'Next Visit', 'Adherence'], cohorts.map((c) => [c.patientMrn, c.patientName, c.program, c.regNumber, c.regimenOrPlan, c.keyMetricLabel, c.keyMetricValue, c.nextVisitDate, c.adherenceStatus]));
              }
              onToast(`Exported ${subTab} CSV.`);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
          <button
            type="button"
            onClick={() => void loadData(subTab)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </button>
        </div>
      </div>

      {/* 1. DENTAL TOOTH CHART (FDI 11-48) */}
      {subTab === 'dental' && (
        <div className="space-y-4">
          <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-navy">Interactive Adult FDI Tooth Chart (click any tooth to select)</span>
              <span className="font-mono text-[11px] text-slate-500">
                Selected tooth: <strong className="text-navy">#{dentalForm.toothNumber}</strong>
              </span>
            </div>
            <div className="space-y-2 min-w-max">
              <div className="flex items-center gap-3">
                {renderToothRow(FDI_UPPER_RIGHT)}
                <div className="w-px h-8 bg-slate-300" />
                {renderToothRow(FDI_UPPER_LEFT)}
              </div>
              <div className="border-t border-slate-200" />
              <div className="flex items-center gap-3">
                {renderToothRow(FDI_LOWER_RIGHT)}
                <div className="w-px h-8 bg-slate-300" />
                {renderToothRow(FDI_LOWER_LEFT)}
              </div>
            </div>
          </div>

          <form
            onSubmit={submitDental}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <input
              type="text"
              required
              list="v170-patients"
              placeholder="Patient Name *"
              value={dentalForm.patientName}
              onChange={(e) => setDentalForm({...dentalForm, patientName: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="text"
              placeholder="Tooth # (FDI)"
              value={dentalForm.toothNumber}
              onChange={(e) => setDentalForm({...dentalForm, toothNumber: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono"
            />
            <select
              value={dentalForm.condition}
              onChange={(e) => setDentalForm({...dentalForm, condition: e.target.value as DentalCondition})}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
            >
              <option value="HEALTHY">HEALTHY</option>
              <option value="CARIES">CARIES</option>
              <option value="FILLED">FILLED</option>
              <option value="CROWN">CROWN</option>
              <option value="MISSING">MISSING</option>
              <option value="ROOT_CANAL">ROOT_CANAL</option>
              <option value="EXTRACTION_NEEDED">EXTRACTION_NEEDED</option>
            </select>
            <input
              type="text"
              placeholder="Treatment Plan"
              value={dentalForm.procedurePlan}
              onChange={(e) => setDentalForm({...dentalForm, procedurePlan: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="number"
              min="0"
              placeholder="Est. Cost (XAF)"
              value={dentalForm.estimatedCostXaf}
              onChange={(e) => setDentalForm({...dentalForm, estimatedCostXaf: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover cursor-pointer"
            >
              Save Tooth Record
            </button>
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Patient</th>
                  <th className="py-2.5 px-3">Tooth</th>
                  <th className="py-2.5 px-3">Condition</th>
                  <th className="py-2.5 px-3">Treatment Plan</th>
                  <th className="py-2.5 px-3">Est. Cost</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dental.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      No dental chart entries yet. Select a tooth above to add a treatment plan.
                    </td>
                  </tr>
                ) : (
                  dental.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-4 font-semibold text-navy">{d.patientName}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">#{d.toothNumber}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">{d.condition}</td>
                      <td className="py-2.5 px-3 text-slate-700">{d.procedurePlan || '—'}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                        {d.estimatedCostXaf.toLocaleString()} XAF
                      </td>
                      <td
                        className={`py-2.5 px-3 font-mono font-bold ${
                          d.status === 'COMPLETED' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {d.status}
                      </td>
                      <td className="py-2.5 px-4 text-right print:hidden">
                        {d.status === 'COMPLETED' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Done
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void completeDental(d.id)}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                          >
                            Mark Completed
                          </button>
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

      {/* 2. PHYSIOTHERAPY REHAB */}
      {subTab === 'physio' && (
        <div className="space-y-4">
          <form
            onSubmit={submitPhysio}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <input
              type="text"
              required
              list="v170-patients"
              placeholder="Patient Name *"
              value={physioForm.patientName}
              onChange={(e) => setPhysioForm({...physioForm, patientName: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="text"
              placeholder="Diagnosis"
              value={physioForm.diagnosis}
              onChange={(e) => setPhysioForm({...physioForm, diagnosis: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="text"
              required
              placeholder="Rehab Goal *"
              value={physioForm.rehabGoal}
              onChange={(e) => setPhysioForm({...physioForm, rehabGoal: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5 sm:col-span-2"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                min="0"
                max="10"
                title="Pain Before (0-10)"
                placeholder="Pain In"
                value={physioForm.painScoreBefore}
                onChange={(e) => setPhysioForm({...physioForm, painScoreBefore: e.target.value})}
                className="w-1/2 rounded-md border border-slate-300 px-2 py-1.5 font-mono"
              />
              <input
                type="number"
                min="0"
                max="10"
                title="Pain After (0-10)"
                placeholder="Pain Out"
                value={physioForm.painScoreAfter}
                onChange={(e) => setPhysioForm({...physioForm, painScoreAfter: e.target.value})}
                className="w-1/2 rounded-md border border-slate-300 px-2 py-1.5 font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover cursor-pointer"
            >
              Log Session
            </button>
            <input
              type="text"
              placeholder="Exercises performed (e.g. heel slides, quad sets, gait training)"
              value={physioForm.exercisesDone}
              onChange={(e) => setPhysioForm({...physioForm, exercisesDone: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5 sm:col-span-5"
            />
            <input
              type="number"
              min="1"
              placeholder="Session #"
              value={physioForm.sessionNumber}
              onChange={(e) => setPhysioForm({...physioForm, sessionNumber: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono"
            />
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Patient / Diagnosis</th>
                  <th className="py-2.5 px-3">Session</th>
                  <th className="py-2.5 px-3">Rehab Goal &amp; Exercises</th>
                  <th className="py-2.5 px-3">Pain Delta</th>
                  <th className="py-2.5 px-4">Therapist</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {physio.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No physiotherapy sessions recorded yet.
                    </td>
                  </tr>
                ) : (
                  physio.map((s) => {
                    const delta = s.painScoreAfter - s.painScoreBefore;
                    return (
                      <tr key={s.id}>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-navy">{s.patientName}</div>
                          <div className="text-[11px] text-slate-500">{s.diagnosis || '—'}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-700">#{s.sessionNumber}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-900">{s.rehabGoal}</div>
                          {s.exercisesDone && <div className="text-[11px] text-slate-500">{s.exercisesDone}</div>}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-mono font-bold tabular-nums ${
                            delta < 0 ? 'text-emerald-700' : delta > 0 ? 'text-red-700' : 'text-slate-600'
                          }`}
                        >
                          {s.painScoreBefore} → {s.painScoreAfter} ({delta > 0 ? `+${delta}` : delta})
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{s.therapistName || '—'}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. CHRONIC & NUTRITION COHORTS */}
      {subTab === 'cohorts' && (
        <div className="space-y-4">
          <form
            onSubmit={submitCohort}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <input
              type="text"
              required
              list="v170-patients"
              placeholder="Patient Name *"
              value={cohortForm.patientName}
              onChange={(e) => setCohortForm({...cohortForm, patientName: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5"
            />
            <select
              value={cohortForm.program}
              onChange={(e) =>
                setCohortForm({...cohortForm, program: e.target.value as CohortRow['program']})
              }
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
            >
              <option value="HIV">HIV</option>
              <option value="TB">TB</option>
              <option value="DIABETES">DIABETES</option>
              <option value="HYPERTENSION">HYPERTENSION</option>
              <option value="NUTRITION">NUTRITION</option>
            </select>
            <input
              type="text"
              placeholder="Regimen / Plan"
              value={cohortForm.regimenOrPlan}
              onChange={(e) => setCohortForm({...cohortForm, regimenOrPlan: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="text"
              placeholder="Key Metric (e.g. Viral Load)"
              value={cohortForm.keyMetricLabel}
              onChange={(e) => setCohortForm({...cohortForm, keyMetricLabel: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="text"
              placeholder="Value (e.g. 7.1%)"
              value={cohortForm.keyMetricValue}
              onChange={(e) => setCohortForm({...cohortForm, keyMetricValue: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono"
            />
            <select
              value={cohortForm.adherenceStatus}
              onChange={(e) =>
                setCohortForm({
                  ...cohortForm,
                  adherenceStatus: e.target.value as CohortRow['adherenceStatus'],
                })
              }
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
            >
              <option value="GOOD">GOOD</option>
              <option value="AT_RISK">AT_RISK</option>
              <option value="LTFU">LTFU</option>
            </select>
            <input
              type="date"
              required
              title="Enrollment Date"
              value={cohortForm.enrollmentDate}
              onChange={(e) => setCohortForm({...cohortForm, enrollmentDate: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono sm:col-span-2"
            />
            <input
              type="date"
              title="Next Visit Date"
              value={cohortForm.nextVisitDate}
              onChange={(e) => setCohortForm({...cohortForm, nextVisitDate: e.target.value})}
              className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono sm:col-span-2"
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover sm:col-span-2 cursor-pointer"
            >
              Enroll Patient in Cohort
            </button>
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Patient / Reg #</th>
                  <th className="py-2.5 px-3">Program</th>
                  <th className="py-2.5 px-3">Regimen / Plan</th>
                  <th className="py-2.5 px-3">Key Metric</th>
                  <th className="py-2.5 px-3">Next Visit</th>
                  <th className="py-2.5 px-4">Adherence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {cohorts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No chronic disease or nutrition cohort enrollments yet.
                    </td>
                  </tr>
                ) : (
                  cohorts.map((c) => (
                    <tr
                      key={c.id}
                      className={
                        c.adherenceStatus === 'AT_RISK' || c.adherenceStatus === 'LTFU'
                          ? 'bg-amber-50/50'
                          : ''
                      }
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-navy">{c.patientName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{c.regNumber}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{c.program}</td>
                      <td className="py-2.5 px-3 text-slate-700">{c.regimenOrPlan || '—'}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-800">
                        {c.keyMetricLabel ? `${c.keyMetricLabel}: ${c.keyMetricValue || '—'}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">{c.nextVisitDate || '—'}</td>
                      <td
                        className={`py-2.5 px-4 font-mono font-bold ${
                          c.adherenceStatus === 'GOOD'
                            ? 'text-emerald-700'
                            : c.adherenceStatus === 'LTFU'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {c.adherenceStatus}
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
