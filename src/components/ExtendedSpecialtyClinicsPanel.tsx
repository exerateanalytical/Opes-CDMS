import {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  Download,
  Droplets,
  Eye,
  Loader2,
  Printer,
  RefreshCw,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {exportRowsToCsv} from '../lib/csv-export.ts';
import type {PatientRecord} from '../shared/types.ts';

type ExtendedClinicTab = 'ophthalmology' | 'dialysis' | 'oncology';

interface OphthoRow {
  id: number;
  patientName: string;
  vaRight: string;
  vaLeft: string;
  iopRightMmhg: number;
  iopLeftMmhg: number;
  refractionOd: string;
  refractionOs: string;
  slitLampFindings: string;
  diagnosis: string;
  plan: string;
}

interface DialysisRow {
  id: number;
  patientName: string;
  sessionNumber: number;
  vascularAccess: string;
  preWeightKg: string;
  postWeightKg: string;
  targetUfMl: number;
  achievedUfMl: number;
  durationMin: number;
  preBp: string;
  postBp: string;
  complications: string;
  status: string;
}

interface ChemoRow {
  id: number;
  patientName: string;
  diagnosis: string;
  regimenName: string;
  cycleNumber: number;
  totalCycles: number;
  plannedDate: string;
  bsaM2: string;
  preMedsChecked: boolean;
  consentVerified: boolean;
  labsVerified: boolean;
  infusionStatus: string;
}

interface ExtendedSpecialtyClinicsPanelProps {
  patients: PatientRecord[];
  onToast: (msg: string) => void;
}

export function ExtendedSpecialtyClinicsPanel({patients, onToast}: ExtendedSpecialtyClinicsPanelProps) {
  const [subTab, setSubTab] = useState<ExtendedClinicTab>('oncology');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [exams, setExams] = useState<OphthoRow[]>([]);
  const [runs, setRuns] = useState<DialysisRow[]>([]);
  const [cycles, setCycles] = useState<ChemoRow[]>([]);

  const [eyeForm, setEyeForm] = useState({
    patientName: '',
    vaRight: '6/6',
    vaLeft: '6/6',
    iopRightMmhg: '14',
    iopLeftMmhg: '14',
    refractionOd: '',
    refractionOs: '',
    diagnosis: '',
    plan: '',
  });

  const [hdForm, setHdForm] = useState({
    patientName: '',
    sessionNumber: '1',
    vascularAccess: 'AV_FISTULA',
    preWeightKg: '70.0',
    postWeightKg: '',
    targetUfMl: '2000',
    achievedUfMl: '0',
    preBp: '140/85',
    postBp: '',
  });

  const [oncoForm, setOncoForm] = useState({
    patientName: '',
    diagnosis: '',
    regimenName: '',
    cycleNumber: '1',
    totalCycles: '6',
    plannedDate: new Date().toISOString().slice(0, 10),
    bsaM2: '1.75',
    preMedsChecked: false,
    consentVerified: false,
    labsVerified: false,
  });

  const loadData = useCallback(
    async (target: ExtendedClinicTab) => {
      setLoading(true);
      try {
        if (target === 'ophthalmology') {
          const r = await authFetch('/api/v1/clinics/ophthalmology');
          if (r.ok) setExams(((await r.json()) as {exams: OphthoRow[]}).exams ?? []);
        } else if (target === 'dialysis') {
          const r = await authFetch('/api/v1/clinics/dialysis');
          if (r.ok) setRuns(((await r.json()) as {runs: DialysisRow[]}).runs ?? []);
        } else {
          const r = await authFetch('/api/v1/clinics/oncology');
          if (r.ok) setCycles(((await r.json()) as {cycles: ChemoRow[]}).cycles ?? []);
        }
      } catch {
        onToast('Unable to load specialty clinic data.');
      } finally {
        setLoading(false);
      }
    },
    [onToast],
  );

  useEffect(() => {
    void loadData(subTab);
  }, [subTab, loadData]);

  function handleExportCsv() {
    if (subTab === 'ophthalmology') {
      exportRowsToCsv(
        'ophthalmology-exams',
        ['Patient', 'VA OD', 'VA OS', 'IOP OD', 'IOP OS', 'Refraction OD', 'Refraction OS', 'Diagnosis', 'Plan'],
        exams.map((e) => [e.patientName, e.vaRight, e.vaLeft, e.iopRightMmhg, e.iopLeftMmhg, e.refractionOd, e.refractionOs, e.diagnosis, e.plan]),
      );
    } else if (subTab === 'dialysis') {
      exportRowsToCsv(
        'hemodialysis-runs',
        ['Patient', 'Session', 'Access', 'Pre Wt kg', 'Post Wt kg', 'Target UF mL', 'Achieved UF mL', 'Pre BP', 'Post BP', 'Status'],
        runs.map((r) => [r.patientName, r.sessionNumber, r.vascularAccess, r.preWeightKg, r.postWeightKg, r.targetUfMl, r.achievedUfMl, r.preBp, r.postBp, r.status]),
      );
    } else {
      exportRowsToCsv(
        'oncology-chemo-cycles',
        ['Patient', 'Diagnosis', 'Regimen', 'Cycle', 'Total Cycles', 'Planned Date', 'BSA m2', 'Pre-Meds', 'Consent', 'Labs', 'Status'],
        cycles.map((c) => [c.patientName, c.diagnosis, c.regimenName, c.cycleNumber, c.totalCycles, c.plannedDate, c.bsaM2, c.preMedsChecked ? 'YES' : 'NO', c.consentVerified ? 'YES' : 'NO', c.labsVerified ? 'YES' : 'NO', c.infusionStatus]),
      );
    }
    onToast(`Exported ${subTab} CSV.`);
  }

  const tabs: Array<{id: ExtendedClinicTab; label: string; icon: typeof Eye}> = [
    {id: 'oncology', label: 'Oncology Chemo Cycles', icon: Activity},
    {id: 'ophthalmology', label: 'Ophthalmology Eye Sheet', icon: Eye},
    {id: 'dialysis', label: 'Hemodialysis Runs', icon: Droplets},
  ];

  return (
    <div className="space-y-4">
      <datalist id="v180-patients-c">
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
                  subTab === t.id ? 'border-navy bg-navy text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5 print:hidden">
          <button type="button" onClick={handleExportCsv} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer">
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
          <button type="button" onClick={() => void loadData(subTab)} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </button>
        </div>
      </div>

      {/* 1. ONCOLOGY CHEMOTHERAPY */}
      {subTab === 'oncology' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!oncoForm.patientName.trim() || !oncoForm.regimenName.trim()) return;
              setSaving(true);
              try {
                const r = await authFetch('/api/v1/clinics/oncology', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({
                    ...oncoForm,
                    cycleNumber: Number(oncoForm.cycleNumber) || 1,
                    totalCycles: Number(oncoForm.totalCycles) || 6,
                  }),
                });
                if (r.ok) {
                  onToast('Oncology chemo cycle scheduled.');
                  setOncoForm((f) => ({...f, patientName: '', diagnosis: '', regimenName: ''}));
                  await loadData('oncology');
                }
              } finally {
                setSaving(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <input type="text" required list="v180-patients-c" placeholder="Patient Name *" value={oncoForm.patientName} onChange={(e) => setOncoForm({...oncoForm, patientName: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <input type="text" placeholder="Diagnosis" value={oncoForm.diagnosis} onChange={(e) => setOncoForm({...oncoForm, diagnosis: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <input type="text" required placeholder="Regimen (e.g. FOLFOX, AC) *" value={oncoForm.regimenName} onChange={(e) => setOncoForm({...oncoForm, regimenName: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <div className="flex gap-1.5">
              <input type="number" min="1" title="Cycle #" value={oncoForm.cycleNumber} onChange={(e) => setOncoForm({...oncoForm, cycleNumber: e.target.value})} className="w-1/2 rounded-md border border-slate-300 px-2 py-1.5 font-mono" />
              <input type="number" min="1" title="Total Cycles" value={oncoForm.totalCycles} onChange={(e) => setOncoForm({...oncoForm, totalCycles: e.target.value})} className="w-1/2 rounded-md border border-slate-300 px-2 py-1.5 font-mono" />
            </div>
            <input type="date" required value={oncoForm.plannedDate} onChange={(e) => setOncoForm({...oncoForm, plannedDate: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <input type="text" placeholder="BSA m²" value={oncoForm.bsaM2} onChange={(e) => setOncoForm({...oncoForm, bsaM2: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700"><input type="checkbox" checked={oncoForm.preMedsChecked} onChange={(e) => setOncoForm({...oncoForm, preMedsChecked: e.target.checked})} />Pre-Meds Checked</label>
            <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700"><input type="checkbox" checked={oncoForm.consentVerified} onChange={(e) => setOncoForm({...oncoForm, consentVerified: e.target.checked})} />Consent Verified</label>
            <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700"><input type="checkbox" checked={oncoForm.labsVerified} onChange={(e) => setOncoForm({...oncoForm, labsVerified: e.target.checked})} />CBC/Labs Cleared</label>
            <button type="submit" disabled={saving} className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover sm:col-span-3 cursor-pointer">
              Save Chemotherapy Cycle
            </button>
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Patient / Diagnosis</th>
                  <th className="py-2.5 px-3">Regimen &amp; Cycle</th>
                  <th className="py-2.5 px-3">3-Gate Safety Check</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {cycles.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-slate-500">No chemotherapy cycles scheduled.</td></tr>
                ) : cycles.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-navy">{c.patientName}</div>
                      <div className="text-[11px] text-slate-500">{c.diagnosis || '—'} · BSA {c.bsaM2} m²</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{c.regimenName}</div>
                      <div className="font-mono text-[11px] text-slate-500">Cycle {c.cycleNumber}/{c.totalCycles} · {c.plannedDate}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      <span className={c.preMedsChecked ? 'text-emerald-700 font-bold' : 'text-amber-700'}>PM</span>{' · '}
                      <span className={c.consentVerified ? 'text-emerald-700 font-bold' : 'text-amber-700'}>CN</span>{' · '}
                      <span className={c.labsVerified ? 'text-emerald-700 font-bold' : 'text-amber-700'}>LB</span>
                    </td>
                    <td className={`py-2.5 px-3 font-mono font-bold ${c.infusionStatus === 'COMPLETED' ? 'text-emerald-700' : c.infusionStatus === 'CLEARED' ? 'text-navy' : 'text-amber-700'}`}>{c.infusionStatus}</td>
                    <td className="py-2.5 px-4 text-right print:hidden whitespace-nowrap">
                      {c.infusionStatus !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await authFetch(`/api/v1/clinics/oncology/${c.id}`, {
                              method: 'PATCH',
                              headers: {'Content-Type': 'application/json'},
                              body: JSON.stringify(
                                c.infusionStatus === 'PLANNED'
                                  ? {preMedsChecked: true, consentVerified: true, labsVerified: true, infusionStatus: 'CLEARED'}
                                  : {infusionStatus: 'COMPLETED'},
                              ),
                            });
                            if (r.ok) await loadData('oncology');
                          }}
                          className="rounded bg-navy px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-navy-hover cursor-pointer"
                        >
                          {c.infusionStatus === 'PLANNED' ? 'Verify 3 Gates & Clear' : 'Mark Infused'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. OPHTHALMOLOGY */}
      {subTab === 'ophthalmology' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!eyeForm.patientName.trim()) return;
              setSaving(true);
              try {
                const r = await authFetch('/api/v1/clinics/ophthalmology', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({
                    ...eyeForm,
                    iopRightMmhg: Number(eyeForm.iopRightMmhg) || 14,
                    iopLeftMmhg: Number(eyeForm.iopLeftMmhg) || 14,
                  }),
                });
                if (r.ok) {
                  onToast('Ophthalmology eye exam recorded.');
                  setEyeForm((f) => ({...f, patientName: '', diagnosis: '', plan: '', refractionOd: '', refractionOs: ''}));
                  await loadData('ophthalmology');
                }
              } finally {
                setSaving(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <input type="text" required list="v180-patients-c" placeholder="Patient Name *" value={eyeForm.patientName} onChange={(e) => setEyeForm({...eyeForm, patientName: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <input type="text" placeholder="VA OD (e.g. 6/9)" value={eyeForm.vaRight} onChange={(e) => setEyeForm({...eyeForm, vaRight: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <input type="text" placeholder="VA OS (e.g. 6/6)" value={eyeForm.vaLeft} onChange={(e) => setEyeForm({...eyeForm, vaLeft: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <input type="number" placeholder="IOP OD mmHg" value={eyeForm.iopRightMmhg} onChange={(e) => setEyeForm({...eyeForm, iopRightMmhg: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <input type="number" placeholder="IOP OS mmHg" value={eyeForm.iopLeftMmhg} onChange={(e) => setEyeForm({...eyeForm, iopLeftMmhg: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <button type="submit" disabled={saving} className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover cursor-pointer">Save Eye Exam</button>
            <input type="text" placeholder="Refraction OD" value={eyeForm.refractionOd} onChange={(e) => setEyeForm({...eyeForm, refractionOd: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <input type="text" placeholder="Refraction OS" value={eyeForm.refractionOs} onChange={(e) => setEyeForm({...eyeForm, refractionOs: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <input type="text" placeholder="Diagnosis" value={eyeForm.diagnosis} onChange={(e) => setEyeForm({...eyeForm, diagnosis: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 sm:col-span-2" />
            <input type="text" placeholder="Plan / Rx drops" value={eyeForm.plan} onChange={(e) => setEyeForm({...eyeForm, plan: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 sm:col-span-2" />
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Patient</th>
                  <th className="py-2.5 px-3">Visual Acuity (OD / OS)</th>
                  <th className="py-2.5 px-3">IOP mmHg (OD / OS)</th>
                  <th className="py-2.5 px-3">Refraction</th>
                  <th className="py-2.5 px-4">Diagnosis &amp; Plan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {exams.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-slate-500">No ophthalmology exams recorded yet.</td></tr>
                ) : exams.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 px-4 font-semibold text-navy">{e.patientName}</td>
                    <td className="py-2.5 px-3 font-mono">{e.vaRight} / {e.vaLeft}</td>
                    <td className={`py-2.5 px-3 font-mono font-bold ${e.iopRightMmhg > 21 || e.iopLeftMmhg > 21 ? 'text-red-700' : 'text-emerald-700'}`}>{e.iopRightMmhg} / {e.iopLeftMmhg}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">{e.refractionOd || '—'} · {e.refractionOs || '—'}</td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{e.diagnosis || '—'}</div>
                      {e.plan && <div className="text-[11px] text-slate-500">{e.plan}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. HEMODIALYSIS RUNS */}
      {subTab === 'dialysis' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!hdForm.patientName.trim()) return;
              setSaving(true);
              try {
                const r = await authFetch('/api/v1/clinics/dialysis', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({
                    ...hdForm,
                    sessionNumber: Number(hdForm.sessionNumber) || 1,
                    targetUfMl: Number(hdForm.targetUfMl) || 2000,
                    achievedUfMl: Number(hdForm.achievedUfMl) || 0,
                  }),
                });
                if (r.ok) {
                  onToast('Hemodialysis run logged.');
                  setHdForm((f) => ({...f, patientName: '', postWeightKg: '', postBp: ''}));
                  await loadData('dialysis');
                }
              } finally {
                setSaving(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <input type="text" required list="v180-patients-c" placeholder="Patient Name *" value={hdForm.patientName} onChange={(e) => setHdForm({...hdForm, patientName: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <select value={hdForm.vascularAccess} onChange={(e) => setHdForm({...hdForm, vascularAccess: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">
              <option value="AV_FISTULA">AV_FISTULA</option>
              <option value="AV_GRAFT">AV_GRAFT</option>
              <option value="CATHETER">CATHETER</option>
            </select>
            <input type="text" required placeholder="Pre Weight (kg)" value={hdForm.preWeightKg} onChange={(e) => setHdForm({...hdForm, preWeightKg: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <input type="text" placeholder="Post Weight (kg)" value={hdForm.postWeightKg} onChange={(e) => setHdForm({...hdForm, postWeightKg: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <input type="number" placeholder="Target UF (mL)" value={hdForm.targetUfMl} onChange={(e) => setHdForm({...hdForm, targetUfMl: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <button type="submit" disabled={saving} className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover cursor-pointer">Log Dialysis Run</button>
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Patient / Access</th>
                  <th className="py-2.5 px-3">Weight (Pre → Post)</th>
                  <th className="py-2.5 px-3">UF Target / Achieved</th>
                  <th className="py-2.5 px-3">BP (Pre / Post)</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {runs.length === 0 ? (
                  <tr><td colSpan={6} className="py-8 text-center text-slate-500">No hemodialysis runs recorded yet.</td></tr>
                ) : runs.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-navy">{r.patientName}</div>
                      <div className="font-mono text-[11px] text-slate-500">#{r.sessionNumber} · {r.vascularAccess}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono">{r.preWeightKg} → {r.postWeightKg || '—'} kg</td>
                    <td className="py-2.5 px-3 font-mono">{r.targetUfMl} / {r.achievedUfMl} mL</td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{r.preBp || '—'} / {r.postBp || '—'}</td>
                    <td className={`py-2.5 px-3 font-mono font-bold ${r.status === 'COMPLETED' ? 'text-emerald-700' : 'text-amber-700'}`}>{r.status}</td>
                    <td className="py-2.5 px-4 text-right print:hidden">
                      {r.status !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await authFetch(`/api/v1/clinics/dialysis/${r.id}`, {
                              method: 'PATCH',
                              headers: {'Content-Type': 'application/json'},
                              body: JSON.stringify({status: 'COMPLETED', achievedUfMl: r.targetUfMl}),
                            });
                            if (res.ok) await loadData('dialysis');
                          }}
                          className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Complete Run
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
