import {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  ClipboardList,
  Download,
  Loader2,
  Printer,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  SprayCan,
  UtensilsCrossed,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {exportRowsToCsv} from '../lib/csv-export.ts';
import {trV190, type V190Lang} from '../shared/i18n-v190.ts';
import {STANDARD_HOSPITAL_WARDS} from '../shared/ocr-ward-types.ts';
import type {PatientRecord} from '../shared/types.ts';

type QualityTab = 'incidents' | 'mm' | 'cssd' | 'dietary' | 'housekeeping';

interface IncidentRow {
  id: number;
  incidentCode: string;
  category: string;
  severity: string;
  wardUnit: string;
  patientName: string;
  description: string;
  rootCause: string;
  correctiveAction: string;
  status: string;
  reportedBy: string;
}

interface MmReviewRow {
  id: number;
  caseRef: string;
  specialty: string;
  outcomeType: string;
  patientMrn: string;
  summary: string;
  systemFactors: string;
  actionItems: string;
  ownerName: string;
  reviewDate: string;
  status: string;
}

interface CssdRow {
  id: number;
  loadCode: string;
  trayCode: string;
  trayName: string;
  autoclaveUnit: string;
  tempCelsius: number;
  pressureBar: string;
  durationMin: number;
  chemicalIndicator: string;
  bioIndicator: string;
  expiryDate: string;
  status: string;
}

interface DietaryRow {
  id: number;
  patientName: string;
  wardUnit: string;
  bedLabel: string;
  dietType: string;
  mealSlot: string;
  allergies: string;
  specialInstructions: string;
  npoHoldFlag: boolean;
  status: string;
}

interface HousekeepingRow {
  id: number;
  wardUnit: string;
  bedLabel: string;
  taskType: string;
  checklistSummary: string;
  chlorinePpm: number;
  status: string;
  assignedTo: string;
  verifiedBy: string;
}

interface QualityFacilityPanelProps {
  patients: PatientRecord[];
  onToast: (msg: string) => void;
}

export function QualityFacilityPanel({patients, onToast}: QualityFacilityPanelProps) {
  const [subTab, setSubTab] = useState<QualityTab>('incidents');
  const [lang, setLang] = useState<V190Lang>('en');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [mmReviews, setMmReviews] = useState<MmReviewRow[]>([]);
  const [cssdLoads, setCssdLoads] = useState<CssdRow[]>([]);
  const [dietOrders, setDietOrders] = useState<DietaryRow[]>([]);
  const [hkTasks, setHkTasks] = useState<HousekeepingRow[]>([]);

  const [incForm, setIncForm] = useState({
    category: 'NEAR_MISS',
    severity: 'LOW',
    wardUnit: STANDARD_HOSPITAL_WARDS[0] as string,
    patientName: '',
    description: '',
    rootCause: '',
    correctiveAction: '',
  });

  const [mmForm, setMmForm] = useState({
    specialty: 'Internal Medicine',
    outcomeType: 'MORBIDITY',
    patientMrn: '',
    reviewDate: new Date().toISOString().slice(0, 10),
    summary: '',
    systemFactors: '',
    actionItems: '',
    ownerName: '',
  });

  const [cssdForm, setCssdForm] = useState({
    trayCode: 'OR-GEN-01',
    trayName: '',
    autoclaveUnit: 'AUTOCLAVE-1',
    tempCelsius: '134',
    pressureBar: '2.1',
    durationMin: '18',
    chemicalIndicator: 'PASS',
    bioIndicator: 'PENDING',
  });

  const [dietForm, setDietForm] = useState({
    patientName: '',
    wardUnit: STANDARD_HOSPITAL_WARDS[0] as string,
    bedLabel: '',
    dietType: 'REGULAR',
    mealSlot: 'LUNCH',
    allergies: '',
    specialInstructions: '',
  });

  const [hkForm, setHkForm] = useState({
    wardUnit: STANDARD_HOSPITAL_WARDS[0] as string,
    bedLabel: '',
    taskType: 'TERMINAL_CLEAN',
    chlorinePpm: '1000',
    assignedTo: '',
  });

  const loadData = useCallback(
    async (target: QualityTab) => {
      setLoading(true);
      try {
        if (target === 'incidents') {
          const r = await authFetch('/api/v1/quality/incidents');
          if (r.ok) setIncidents(((await r.json()) as {incidents: IncidentRow[]}).incidents ?? []);
        } else if (target === 'mm') {
          const r = await authFetch('/api/v1/quality/mm-reviews');
          if (r.ok) setMmReviews(((await r.json()) as {reviews: MmReviewRow[]}).reviews ?? []);
        } else if (target === 'cssd') {
          const r = await authFetch('/api/v1/facility/cssd-loads');
          if (r.ok) setCssdLoads(((await r.json()) as {loads: CssdRow[]}).loads ?? []);
        } else if (target === 'dietary') {
          const r = await authFetch('/api/v1/facility/dietary-orders');
          if (r.ok) setDietOrders(((await r.json()) as {orders: DietaryRow[]}).orders ?? []);
        } else {
          const r = await authFetch('/api/v1/facility/housekeeping');
          if (r.ok) setHkTasks(((await r.json()) as {tasks: HousekeepingRow[]}).tasks ?? []);
        }
      } catch {
        onToast('Unable to load quality/facility records.');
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
    if (subTab === 'incidents') {
      exportRowsToCsv(
        'safety-incidents',
        ['Code', 'Category', 'Severity', 'Ward', 'Patient', 'Description', 'Root Cause', 'Corrective Action', 'Status'],
        incidents.map((i) => [i.incidentCode, i.category, i.severity, i.wardUnit, i.patientName, i.description, i.rootCause, i.correctiveAction, i.status]),
      );
    } else if (subTab === 'mm') {
      exportRowsToCsv(
        'mm-reviews',
        ['Ref', 'Specialty', 'Outcome', 'Date', 'MRN', 'Summary', 'System Factors', 'Action Items', 'Owner', 'Status'],
        mmReviews.map((m) => [m.caseRef, m.specialty, m.outcomeType, m.reviewDate, m.patientMrn, m.summary, m.systemFactors, m.actionItems, m.ownerName, m.status]),
      );
    } else if (subTab === 'cssd') {
      exportRowsToCsv(
        'cssd-sterile-loads',
        ['Load', 'Tray Code', 'Tray Name', 'Autoclave', 'Temp C', 'Pressure Bar', 'Duration Min', 'Chemical', 'Bio', 'Expiry', 'Status'],
        cssdLoads.map((c) => [c.loadCode, c.trayCode, c.trayName, c.autoclaveUnit, c.tempCelsius, c.pressureBar, c.durationMin, c.chemicalIndicator, c.bioIndicator, c.expiryDate, c.status]),
      );
    } else if (subTab === 'dietary') {
      exportRowsToCsv(
        'dietary-orders',
        ['Patient', 'Ward', 'Bed', 'Diet', 'Meal', 'NPO Hold', 'Allergies', 'Instructions', 'Status'],
        dietOrders.map((d) => [d.patientName, d.wardUnit, d.bedLabel, d.dietType, d.mealSlot, d.npoHoldFlag ? 'YES' : 'NO', d.allergies, d.specialInstructions, d.status]),
      );
    } else {
      exportRowsToCsv(
        'housekeeping-tasks',
        ['Ward', 'Bed', 'Task Type', 'Chlorine PPM', 'Checklist', 'Assigned To', 'Verified By', 'Status'],
        hkTasks.map((t) => [t.wardUnit, t.bedLabel, t.taskType, t.chlorinePpm, t.checklistSummary, t.assignedTo, t.verifiedBy, t.status]),
      );
    }
    onToast(`Exported ${subTab} CSV.`);
  }

  async function handleSeedV180() {
    setSeeding(true);
    try {
      const r = await authFetch('/api/v1/seed/v180-demo', {method: 'POST'});
      if (r.ok) {
        const d = (await r.json()) as {inserted: Record<string, number>};
        const count = Object.keys(d.inserted || {}).length;
        onToast(count > 0 ? `Seeded sample data across ${count} v1.8.0 modules.` : 'All v1.8.0 modules already have data.');
        await loadData(subTab);
      }
    } finally {
      setSeeding(false);
    }
  }

  const tabs: Array<{id: QualityTab; label: string; icon: typeof AlertTriangle}> = [
    {id: 'incidents', label: trV190('incidentsTab', lang), icon: AlertTriangle},
    {id: 'mm', label: trV190('mmTab', lang), icon: ClipboardList},
    {id: 'cssd', label: trV190('cssdTab', lang), icon: ShieldAlert},
    {id: 'dietary', label: trV190('dietaryTab', lang), icon: UtensilsCrossed},
    {id: 'housekeeping', label: trV190('housekeepingTab', lang), icon: SprayCan},
  ];

  return (
    <div className="space-y-4">
      <datalist id="v180-patients-q">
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
        <div className="flex flex-wrap items-center gap-1.5 print:hidden">
          <button
            type="button"
            onClick={() => setLang((l) => (l === 'en' ? 'fr' : 'en'))}
            className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-navy hover:bg-slate-50 cursor-pointer"
          >
            {trV190('langToggle', lang)}
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedV180()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
          >
            {seeding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {trV190('seedV180', lang)}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            {trV190('exportCsv', lang)}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            {trV190('printPdf', lang)}
          </button>
          <button
            type="button"
            onClick={() => void loadData(subTab)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {trV190('refresh', lang)}
          </button>
        </div>
      </div>

      {/* 1. INCIDENTS & NEAR-MISS */}
      {subTab === 'incidents' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!incForm.description.trim()) return;
              setSaving(true);
              try {
                const r = await authFetch('/api/v1/quality/incidents', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify(incForm),
                });
                if (r.ok) {
                  onToast('Safety incident report logged & audit-chained.');
                  setIncForm((f) => ({...f, patientName: '', description: '', rootCause: '', correctiveAction: ''}));
                  await loadData('incidents');
                }
              } finally {
                setSaving(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <select value={incForm.category} onChange={(e) => setIncForm({...incForm, category: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">
              <option value="MEDICATION_ERROR">MEDICATION_ERROR</option>
              <option value="NEAR_MISS">NEAR_MISS</option>
              <option value="FALL">FALL</option>
              <option value="EQUIPMENT">EQUIPMENT</option>
              <option value="SURGICAL">SURGICAL</option>
              <option value="INFECTION">INFECTION</option>
              <option value="OTHER">OTHER</option>
            </select>
            <select value={incForm.severity} onChange={(e) => setIncForm({...incForm, severity: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">
              <option value="LOW">LOW</option>
              <option value="MODERATE">MODERATE</option>
              <option value="SEVERE">SEVERE</option>
              <option value="SENTINEL">SENTINEL</option>
            </select>
            <select value={incForm.wardUnit} onChange={(e) => setIncForm({...incForm, wardUnit: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5">
              {STANDARD_HOSPITAL_WARDS.map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
            <input type="text" list="v180-patients-q" placeholder="Patient (optional)" value={incForm.patientName} onChange={(e) => setIncForm({...incForm, patientName: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <input type="text" required placeholder="What happened? *" value={incForm.description} onChange={(e) => setIncForm({...incForm, description: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 sm:col-span-2" />
            <input type="text" placeholder="Root cause analysis" value={incForm.rootCause} onChange={(e) => setIncForm({...incForm, rootCause: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 sm:col-span-2" />
            <input type="text" placeholder="Corrective action / prevention" value={incForm.correctiveAction} onChange={(e) => setIncForm({...incForm, correctiveAction: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 sm:col-span-3" />
            <button type="submit" disabled={saving} className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover cursor-pointer">
              Report Incident
            </button>
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Code / Severity</th>
                  <th className="py-2.5 px-3">Category &amp; Ward</th>
                  <th className="py-2.5 px-3">Description &amp; CAPA</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {incidents.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-slate-500">No safety incidents logged.</td></tr>
                ) : incidents.map((i) => (
                  <tr key={i.id}>
                    <td className="py-2.5 px-4">
                      <div className="font-mono font-bold text-navy">{i.incidentCode}</div>
                      <div className={`font-mono text-[11px] font-bold ${i.severity === 'SENTINEL' || i.severity === 'SEVERE' ? 'text-red-700' : i.severity === 'MODERATE' ? 'text-amber-700' : 'text-slate-600'}`}>{i.severity}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{i.category}</div>
                      <div className="text-[11px] text-slate-500">{i.wardUnit}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-900">{i.description}</div>
                      {i.correctiveAction && <div className="text-[11px] text-emerald-700 mt-0.5">CAPA: {i.correctiveAction}</div>}
                    </td>
                    <td className={`py-2.5 px-3 font-mono font-bold ${i.status === 'CLOSED' ? 'text-emerald-700' : 'text-amber-700'}`}>{i.status}</td>
                    <td className="py-2.5 px-4 text-right print:hidden whitespace-nowrap">
                      {i.status !== 'CLOSED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const next = i.status === 'OPEN' ? 'INVESTIGATING' : 'CLOSED';
                            const r = await authFetch(`/api/v1/quality/incidents/${i.id}`, {
                              method: 'PATCH',
                              headers: {'Content-Type': 'application/json'},
                              body: JSON.stringify({status: next}),
                            });
                            if (r.ok) await loadData('incidents');
                          }}
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                        >
                          {i.status === 'OPEN' ? 'Start Review' : 'Close CAPA'}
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

      {/* 2. M&M REVIEWS */}
      {subTab === 'mm' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!mmForm.summary.trim()) return;
              setSaving(true);
              try {
                const r = await authFetch('/api/v1/quality/mm-reviews', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify(mmForm),
                });
                if (r.ok) {
                  onToast('M&M case review minutes recorded.');
                  setMmForm((f) => ({...f, patientMrn: '', summary: '', systemFactors: '', actionItems: '', ownerName: ''}));
                  await loadData('mm');
                }
              } finally {
                setSaving(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <input type="text" required placeholder="Specialty" value={mmForm.specialty} onChange={(e) => setMmForm({...mmForm, specialty: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <select value={mmForm.outcomeType} onChange={(e) => setMmForm({...mmForm, outcomeType: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">
              <option value="MORBIDITY">MORBIDITY</option>
              <option value="MORTALITY">MORTALITY</option>
              <option value="NEAR_MISS">NEAR_MISS</option>
            </select>
            <input type="date" required value={mmForm.reviewDate} onChange={(e) => setMmForm({...mmForm, reviewDate: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <input type="text" placeholder="MRN (optional)" value={mmForm.patientMrn} onChange={(e) => setMmForm({...mmForm, patientMrn: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono uppercase" />
            <input type="text" placeholder="Action Owner" value={mmForm.ownerName} onChange={(e) => setMmForm({...mmForm, ownerName: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 sm:col-span-2" />
            <input type="text" required placeholder="Case summary & learning points *" value={mmForm.summary} onChange={(e) => setMmForm({...mmForm, summary: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 sm:col-span-3" />
            <input type="text" placeholder="System factors" value={mmForm.systemFactors} onChange={(e) => setMmForm({...mmForm, systemFactors: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 sm:col-span-2" />
            <button type="submit" disabled={saving} className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover cursor-pointer">
              Save M&amp;M Minutes
            </button>
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Ref / Date</th>
                  <th className="py-2.5 px-3">Specialty / Type</th>
                  <th className="py-2.5 px-3">Summary &amp; Actions</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {mmReviews.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-slate-500">No M&amp;M reviews recorded yet.</td></tr>
                ) : mmReviews.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4 font-mono">
                      <div className="font-bold text-navy">{m.caseRef}</div>
                      <div className="text-[11px] text-slate-500">{m.reviewDate}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{m.specialty}</div>
                      <div className="font-mono text-[11px] text-slate-600">{m.outcomeType}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div>{m.summary}</div>
                      {m.actionItems && <div className="text-[11px] text-navy mt-0.5">Action ({m.ownerName || 'TBD'}): {m.actionItems}</div>}
                    </td>
                    <td className={`py-2.5 px-3 font-mono font-bold ${m.status === 'CLOSED' ? 'text-emerald-700' : 'text-amber-700'}`}>{m.status}</td>
                    <td className="py-2.5 px-4 text-right print:hidden">
                      {m.status !== 'CLOSED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await authFetch(`/api/v1/quality/mm-reviews/${m.id}`, {
                              method: 'PATCH',
                              headers: {'Content-Type': 'application/json'},
                              body: JSON.stringify({status: 'CLOSED'}),
                            });
                            if (r.ok) await loadData('mm');
                          }}
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                        >
                          Close Action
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

      {/* 3. CSSD STERILE TRAYS */}
      {subTab === 'cssd' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cssdForm.trayName.trim()) return;
              setSaving(true);
              try {
                const r = await authFetch('/api/v1/facility/cssd-loads', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({
                    ...cssdForm,
                    tempCelsius: Number(cssdForm.tempCelsius) || 134,
                    durationMin: Number(cssdForm.durationMin) || 18,
                  }),
                });
                if (r.ok) {
                  onToast('Autoclave load logged.');
                  setCssdForm((f) => ({...f, trayName: ''}));
                  await loadData('cssd');
                }
              } finally {
                setSaving(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <input type="text" required placeholder="Tray Code *" value={cssdForm.trayCode} onChange={(e) => setCssdForm({...cssdForm, trayCode: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono uppercase" />
            <input type="text" required placeholder="Instrument Tray Name *" value={cssdForm.trayName} onChange={(e) => setCssdForm({...cssdForm, trayName: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 sm:col-span-2" />
            <select value={cssdForm.autoclaveUnit} onChange={(e) => setCssdForm({...cssdForm, autoclaveUnit: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono">
              <option value="AUTOCLAVE-1">AUTOCLAVE-1</option>
              <option value="AUTOCLAVE-2">AUTOCLAVE-2</option>
              <option value="PLASMA-1">PLASMA-1</option>
            </select>
            <select value={cssdForm.bioIndicator} onChange={(e) => setCssdForm({...cssdForm, bioIndicator: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">
              <option value="PENDING">Bio: PENDING</option>
              <option value="PASS">Bio: PASS</option>
              <option value="FAIL">Bio: FAIL</option>
            </select>
            <button type="submit" disabled={saving} className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover cursor-pointer">
              Log Sterile Load
            </button>
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Load / Tray</th>
                  <th className="py-2.5 px-3">Cycle Params</th>
                  <th className="py-2.5 px-3">Indicators (Chem / Bio)</th>
                  <th className="py-2.5 px-3">Expiry</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {cssdLoads.length === 0 ? (
                  <tr><td colSpan={6} className="py-8 text-center text-slate-500">No CSSD autoclave loads logged.</td></tr>
                ) : cssdLoads.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4">
                      <div className="font-mono font-bold text-navy">{c.loadCode} · {c.trayCode}</div>
                      <div className="text-slate-700">{c.trayName}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{c.autoclaveUnit} · {c.tempCelsius}°C · {c.durationMin}m</td>
                    <td className="py-2.5 px-3 font-mono font-semibold">
                      <span className={c.chemicalIndicator === 'PASS' ? 'text-emerald-700' : 'text-red-700'}>{c.chemicalIndicator}</span>
                      {' / '}
                      <span className={c.bioIndicator === 'PASS' ? 'text-emerald-700' : c.bioIndicator === 'FAIL' ? 'text-red-700' : 'text-amber-700'}>{c.bioIndicator}</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{c.expiryDate}</td>
                    <td className={`py-2.5 px-3 font-mono font-bold ${c.status === 'RELEASED' ? 'text-emerald-700' : c.status === 'QUARANTINED' ? 'text-red-700' : 'text-amber-700'}`}>{c.status}</td>
                    <td className="py-2.5 px-4 text-right print:hidden whitespace-nowrap">
                      {c.bioIndicator === 'PENDING' && (
                        <div className="inline-flex gap-1.5">
                          <button type="button" onClick={async () => { const r = await authFetch(`/api/v1/facility/cssd-loads/${c.id}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({bioIndicator: 'PASS'})}); if (r.ok) await loadData('cssd'); }} className="rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer">Bio Pass</button>
                          <button type="button" onClick={async () => { const r = await authFetch(`/api/v1/facility/cssd-loads/${c.id}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({bioIndicator: 'FAIL'})}); if (r.ok) await loadData('cssd'); }} className="rounded bg-red-700 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer">Quarantine</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. DIETARY & NPO HOLD BOARD */}
      {subTab === 'dietary' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!dietForm.patientName.trim()) return;
              setSaving(true);
              try {
                const r = await authFetch('/api/v1/facility/dietary-orders', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify(dietForm),
                });
                if (r.ok) {
                  onToast(`Meal order saved (${dietForm.dietType}).`);
                  setDietForm((f) => ({...f, patientName: '', bedLabel: '', allergies: '', specialInstructions: ''}));
                  await loadData('dietary');
                }
              } finally {
                setSaving(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <input type="text" required list="v180-patients-q" placeholder="Patient Name *" value={dietForm.patientName} onChange={(e) => setDietForm({...dietForm, patientName: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <select value={dietForm.wardUnit} onChange={(e) => setDietForm({...dietForm, wardUnit: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5">
              {STANDARD_HOSPITAL_WARDS.map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
            <input type="text" placeholder="Bed" value={dietForm.bedLabel} onChange={(e) => setDietForm({...dietForm, bedLabel: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <select value={dietForm.dietType} onChange={(e) => setDietForm({...dietForm, dietType: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">
              <option value="REGULAR">REGULAR</option>
              <option value="DIABETIC">DIABETIC</option>
              <option value="LOW_SODIUM">LOW_SODIUM</option>
              <option value="RENAL">RENAL</option>
              <option value="SOFT">SOFT</option>
              <option value="LIQUID">LIQUID</option>
              <option value="NPO">NPO (FASTING HOLD)</option>
            </select>
            <input type="text" placeholder="Allergies" value={dietForm.allergies} onChange={(e) => setDietForm({...dietForm, allergies: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <button type="submit" disabled={saving} className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover cursor-pointer">
              Save Meal Order
            </button>
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Patient / Location</th>
                  <th className="py-2.5 px-3">Diet &amp; Meal</th>
                  <th className="py-2.5 px-3">Allergies / Notes</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dietOrders.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-slate-500">No inpatient meal orders logged.</td></tr>
                ) : dietOrders.map((d) => (
                  <tr key={d.id} className={d.npoHoldFlag ? 'bg-red-50/50' : ''}>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-navy">{d.patientName}</div>
                      <div className="text-[11px] text-slate-500">{d.wardUnit}{d.bedLabel ? ` · ${d.bedLabel}` : ''}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold">
                      <span className={d.npoHoldFlag ? 'text-red-700' : 'text-slate-900'}>{d.dietType}</span> · <span className="text-slate-600 font-normal">{d.mealSlot}</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {d.allergies && <span className="text-red-700 font-semibold">Allergy: {d.allergies}. </span>}
                      {d.specialInstructions || '—'}
                    </td>
                    <td className={`py-2.5 px-3 font-mono font-bold ${d.status === 'HELD' ? 'text-red-700' : d.status === 'DELIVERED' ? 'text-emerald-700' : 'text-amber-700'}`}>{d.status}</td>
                    <td className="py-2.5 px-4 text-right print:hidden whitespace-nowrap">
                      {d.status !== 'DELIVERED' && d.status !== 'HELD' && (
                        <button type="button" onClick={async () => { const r = await authFetch(`/api/v1/facility/dietary-orders/${d.id}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({status: 'DELIVERED'})}); if (r.ok) await loadData('dietary'); }} className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer">Delivered</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. HOUSEKEEPING & TERMINAL BED CLEANING */}
      {subTab === 'housekeeping' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!hkForm.bedLabel.trim()) return;
              setSaving(true);
              try {
                const r = await authFetch('/api/v1/facility/housekeeping', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({...hkForm, chlorinePpm: Number(hkForm.chlorinePpm) || 1000}),
                });
                if (r.ok) {
                  onToast('Housekeeping task queued.');
                  setHkForm((f) => ({...f, bedLabel: '', assignedTo: ''}));
                  await loadData('housekeeping');
                }
              } finally {
                setSaving(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <select value={hkForm.wardUnit} onChange={(e) => setHkForm({...hkForm, wardUnit: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5">
              {STANDARD_HOSPITAL_WARDS.map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
            <input type="text" required placeholder="Bed Label (e.g. Bed 4) *" value={hkForm.bedLabel} onChange={(e) => setHkForm({...hkForm, bedLabel: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <select value={hkForm.taskType} onChange={(e) => setHkForm({...hkForm, taskType: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">
              <option value="TERMINAL_CLEAN">TERMINAL_CLEAN</option>
              <option value="ISOLATION_DISINFECTION">ISOLATION_DISINFECTION</option>
              <option value="ROUTINE_CLEAN">ROUTINE_CLEAN</option>
              <option value="SPILL">SPILL</option>
            </select>
            <input type="number" min="0" placeholder="Chlorine PPM" value={hkForm.chlorinePpm} onChange={(e) => setHkForm({...hkForm, chlorinePpm: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <input type="text" placeholder="Assigned Team / Staff" value={hkForm.assignedTo} onChange={(e) => setHkForm({...hkForm, assignedTo: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <button type="submit" disabled={saving} className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy-hover cursor-pointer">
              Queue Clean
            </button>
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Ward / Bed</th>
                  <th className="py-2.5 px-3">Task &amp; Chlorine</th>
                  <th className="py-2.5 px-3">Checklist</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {hkTasks.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-slate-500">No housekeeping cleaning tasks queued.</td></tr>
                ) : hkTasks.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 px-4 font-semibold text-navy">{t.wardUnit} · {t.bedLabel}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{t.taskType} ({t.chlorinePpm} ppm)</td>
                    <td className="py-2.5 px-3 text-slate-600">{t.checklistSummary}</td>
                    <td className={`py-2.5 px-3 font-mono font-bold ${t.status === 'VERIFIED_CLEAN' ? 'text-emerald-700' : 'text-amber-700'}`}>{t.status}</td>
                    <td className="py-2.5 px-4 text-right print:hidden">
                      {t.status !== 'VERIFIED_CLEAN' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await authFetch(`/api/v1/facility/housekeeping/${t.id}`, {
                              method: 'PATCH',
                              headers: {'Content-Type': 'application/json'},
                              body: JSON.stringify({status: 'VERIFIED_CLEAN'}),
                            });
                            if (r.ok) {
                              onToast(`Verified clean: ${t.wardUnit} ${t.bedLabel} ready for admission.`);
                              await loadData('housekeeping');
                            }
                          }}
                          className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                        >
                          Verify Clean &amp; Free Bed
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
