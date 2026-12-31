import {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  BarChart3,
  Download,
  Gauge,
  Loader2,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {exportRowsToCsv} from '../lib/csv-export.ts';
import {trV190, type V190Lang} from '../shared/i18n-v190.ts';
import {STANDARD_HOSPITAL_WARDS} from '../shared/ocr-ward-types.ts';
import type {PatientRecord} from '../shared/types.ts';

type ExecTab = 'board' | 'oxygen' | 'fleet' | 'ams' | 'cardio_derm';

interface BoardPack {
  period: string;
  generatedAt: string;
  branches: {count: number; names: string[]};
  clinical: {
    totalBeds: number;
    occupiedBeds: number;
    occupancyPct: number;
    orCases: number;
    whoCompliancePct: number;
    bloodAvailable: number;
    radOrders: number;
    icuLogs: number;
    referrals: number;
  };
  qualityAndSafety: {
    openIncidents: number;
    sentinelIncidents: number;
    openMmActions: number;
    pendingAmsReviews: number;
    cssdQuarantined: number;
    dietaryNpoHolds: number;
    housekeepingPending: number;
  };
  logistics: {
    oxygenUnits: number;
    oxygenLowOrEmpty: number;
    fleetTotal: number;
    fleetReady: number;
  };
  specialtyClinicVolumes: Record<string, number>;
  finance: {
    revenueXaf: number;
    expenseXaf: number;
    netSurplusXaf: number;
    payrollTotalXaf: number;
  };
}

interface OxygenRow {
  id: number;
  unitCode: string;
  location: string;
  gasType: string;
  sizeLiters: number;
  pressureBar: number;
  fillPct: number;
  status: string;
  notes: string;
  checkedBy: string;
}

interface FleetRow {
  id: number;
  vehicleCode: string;
  plateNumber: string;
  odometerKm: number;
  fuelLevelPct: number;
  oxygenReady: boolean;
  defibrillatorReady: boolean;
  medsKitReady: boolean;
  nextServiceDate: string;
  issuesNotes: string;
  status: string;
  readiness?: {ready: boolean; alerts: string[]};
}

interface AmsRow {
  id: number;
  patientName: string;
  wardUnit: string;
  antibioticName: string;
  indication: string;
  cultureResult: string;
  approvalStatus: string;
  requestedBy: string;
  reviewedBy: string;
}

interface CardioRow {
  id: number;
  patientName: string;
  testType: string;
  heartRateBpm: number;
  rhythm: string;
  qtcMs: number;
  stChanges: string;
  interpretation: string;
  criticalFlag: boolean;
}

interface DermRow {
  id: number;
  patientName: string;
  bodySite: string;
  lesionType: string;
  sizeMm: string;
  abcdeFlag: boolean;
  biopsyStatus: string;
  plan: string;
}

export function ExecutiveLogisticsPanel({
  patients,
  onToast,
}: {
  patients: PatientRecord[];
  onToast: (msg: string) => void;
}) {
  const [lang, setLang] = useState<V190Lang>('en');
  const [subTab, setSubTab] = useState<ExecTab>('board');
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [pack, setPack] = useState<BoardPack | null>(null);
  const [oxygen, setOxygen] = useState<OxygenRow[]>([]);
  const [fleet, setFleet] = useState<FleetRow[]>([]);
  const [ams, setAms] = useState<AmsRow[]>([]);
  const [cardio, setCardio] = useState<CardioRow[]>([]);
  const [derm, setDerm] = useState<DermRow[]>([]);

  const [o2Form, setO2Form] = useState({unitCode: 'O2-CYL-', location: 'Medical Ward', gasType: 'OXYGEN_CYLINDER', sizeLiters: '40', fillPct: '100', notes: ''});
  const [fleetForm, setFleetForm] = useState({vehicleCode: 'AMB-03', plateNumber: '', odometerKm: '50000', fuelLevelPct: '85', oxygenReady: true, defibrillatorReady: true, medsKitReady: true, issuesNotes: ''});
  const [amsForm, setAmsForm] = useState({patientName: '', wardUnit: STANDARD_HOSPITAL_WARDS[0] as string, antibioticName: '', indication: '', cultureResult: 'Pending'});
  const [cardioForm, setCardioForm] = useState({patientName: '', testType: 'ECG_12LEAD', heartRateBpm: '78', rhythm: 'Normal Sinus', qtcMs: '410', interpretation: '', criticalFlag: false});
  const [dermForm, setDermForm] = useState({patientName: '', bodySite: '', lesionType: 'NEVUS', sizeMm: '', abcdeFlag: false, biopsyStatus: 'NONE', plan: ''});

  const loadData = useCallback(
    async (target: ExecTab) => {
      setLoading(true);
      try {
        if (target === 'board') {
          const r = await authFetch(`/api/v1/executive/board-pack?period=${encodeURIComponent(period)}`);
          if (r.ok) setPack((await r.json()) as BoardPack);
        } else if (target === 'oxygen') {
          const r = await authFetch('/api/v1/logistics/oxygen');
          if (r.ok) setOxygen(((await r.json()) as {units: OxygenRow[]}).units ?? []);
        } else if (target === 'fleet') {
          const r = await authFetch('/api/v1/logistics/fleet');
          if (r.ok) setFleet(((await r.json()) as {vehicles: FleetRow[]}).vehicles ?? []);
        } else if (target === 'ams') {
          const r = await authFetch('/api/v1/quality/antimicrobial');
          if (r.ok) setAms(((await r.json()) as {reviews: AmsRow[]}).reviews ?? []);
        } else {
          const [cRes, dRes] = await Promise.all([
            authFetch('/api/v1/clinics/cardiology'),
            authFetch('/api/v1/clinics/dermatology'),
          ]);
          if (cRes.ok) setCardio(((await cRes.json()) as {logs: CardioRow[]}).logs ?? []);
          if (dRes.ok) setDerm(((await dRes.json()) as {lesions: DermRow[]}).lesions ?? []);
        }
      } finally {
        setLoading(false);
      }
    },
    [period],
  );

  useEffect(() => {
    void loadData(subTab);
  }, [subTab, loadData]);

  function handleExportCsv() {
    if (subTab === 'board' && pack) {
      exportRowsToCsv(`board-pack-${period}`, ['Section', 'Metric', 'Value'], [
        ['Branches', 'Active Campuses', pack.branches.count],
        ['Clinical', 'Bed Occupancy %', pack.clinical.occupancyPct],
        ['Clinical', 'OR Cases', pack.clinical.orCases],
        ['Clinical', 'WHO Compliance %', pack.clinical.whoCompliancePct],
        ['Quality', 'Open Incidents', pack.qualityAndSafety.openIncidents],
        ['Quality', 'Pending AMS Reviews', pack.qualityAndSafety.pendingAmsReviews],
        ['Logistics', 'Oxygen Low/Empty', pack.logistics.oxygenLowOrEmpty],
        ['Logistics', 'Fleet Ready', `${pack.logistics.fleetReady}/${pack.logistics.fleetTotal}`],
        ['Finance', 'Net Surplus XAF', pack.finance.netSurplusXaf],
      ]);
    } else if (subTab === 'oxygen') {
      exportRowsToCsv('oxygen-supply', ['Unit', 'Location', 'Type', 'Size L', 'Pressure Bar', 'Fill %', 'Status'], oxygen.map((o) => [o.unitCode, o.location, o.gasType, o.sizeLiters, o.pressureBar, o.fillPct, o.status]));
    } else if (subTab === 'fleet') {
      exportRowsToCsv('ambulance-fleet', ['Vehicle', 'Plate', 'Odometer km', 'Fuel %', 'O2 Ready', 'Defib Ready', 'Meds Ready', 'Status'], fleet.map((f) => [f.vehicleCode, f.plateNumber, f.odometerKm, f.fuelLevelPct, f.oxygenReady ? 'YES' : 'NO', f.defibrillatorReady ? 'YES' : 'NO', f.medsKitReady ? 'YES' : 'NO', f.status]));
    } else if (subTab === 'ams') {
      exportRowsToCsv('antimicrobial-stewardship', ['Patient', 'Ward', 'Antibiotic', 'Indication', 'Culture', 'Status', 'Reviewer'], ams.map((a) => [a.patientName, a.wardUnit, a.antibioticName, a.indication, a.cultureResult, a.approvalStatus, a.reviewedBy]));
    } else {
      exportRowsToCsv('cardiology-ecg', ['Patient', 'Test', 'HR bpm', 'Rhythm', 'QTc ms', 'Critical', 'Interpretation'], cardio.map((c) => [c.patientName, c.testType, c.heartRateBpm, c.rhythm, c.qtcMs, c.criticalFlag ? 'YES' : 'NO', c.interpretation]));
    }
    onToast(`Exported ${subTab} CSV.`);
  }

  async function handleSeedV190() {
    setSeeding(true);
    try {
      const r = await authFetch('/api/v1/seed/v190-demo', {method: 'POST'});
      if (r.ok) {
        const d = (await r.json()) as {inserted: Record<string, number>};
        const n = Object.keys(d.inserted || {}).length;
        onToast(n > 0 ? `Seeded ${n} v1.9.0 modules.` : 'v1.9.0 modules already populated.');
        await loadData(subTab);
      }
    } finally {
      setSeeding(false);
    }
  }

  const tabs: Array<{id: ExecTab; label: string; icon: typeof BarChart3}> = [
    {id: 'board', label: trV190('boardPackTab', lang), icon: BarChart3},
    {id: 'oxygen', label: trV190('oxygenTab', lang), icon: Gauge},
    {id: 'fleet', label: trV190('fleetTab', lang), icon: Truck},
    {id: 'ams', label: trV190('amsTab', lang), icon: ShieldCheck},
    {id: 'cardio_derm', label: trV190('cardioDermTab', lang), icon: Activity},
  ];

  return (
    <div className="space-y-4">
      <datalist id="v190-patients">
        {patients.slice(0, 120).map((p) => (
          <option key={p.id} value={p.fullName}>{p.mrn}</option>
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
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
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
          <button type="button" onClick={() => setLang((l) => (l === 'en' ? 'fr' : 'en'))} className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-navy hover:bg-slate-50 cursor-pointer">
            {trV190('langToggle', lang)}
          </button>
          <button type="button" disabled={seeding} onClick={() => void handleSeedV190()} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer">
            {seeding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {trV190('seedV190', lang)}
          </button>
          <button type="button" onClick={handleExportCsv} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer">
            <Download className="h-3.5 w-3.5" />
            {trV190('exportCsv', lang)}
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
            <Printer className="h-3.5 w-3.5" />
            {trV190('printPdf', lang)}
          </button>
          <button type="button" onClick={() => void loadData(subTab)} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {trV190('refresh', lang)}
          </button>
        </div>
      </div>

      {/* 1. EXECUTIVE MULTI-BRANCH BOARD PACK */}
      {subTab === 'board' && pack && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white p-4">
            <div>
              <div className="text-sm font-bold text-navy">Executive Multi-Branch Monthly Board Pack ({pack.period})</div>
              <div className="text-xs text-slate-500">
                {pack.branches.count} campus(es): {pack.branches.names.join(' · ')}
              </div>
            </div>
            <input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono print:hidden" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 rounded-md bg-white divide-x divide-y divide-slate-200">
            {[
              {l: 'Bed Occupancy', v: `${pack.clinical.occupancyPct}%`, s: `${pack.clinical.occupiedBeds}/${pack.clinical.totalBeds} beds`},
              {l: 'WHO Checklist %', v: `${pack.clinical.whoCompliancePct}%`, s: `${pack.clinical.orCases} OR cases`},
              {l: 'Open Incidents', v: String(pack.qualityAndSafety.openIncidents), s: `${pack.qualityAndSafety.sentinelIncidents} sentinel`},
              {l: 'Pending AMS Rx', v: String(pack.qualityAndSafety.pendingAmsReviews), s: 'Restricted antibiotics'},
              {l: 'O2 Low / Empty', v: String(pack.logistics.oxygenLowOrEmpty), s: `of ${pack.logistics.oxygenUnits} units`},
              {l: 'Ambulances Ready', v: `${pack.logistics.fleetReady}/${pack.logistics.fleetTotal}`, s: 'Pre-trip checked'},
              {l: 'Net Surplus (XAF)', v: pack.finance.netSurplusXaf.toLocaleString(), s: `Rev ${pack.finance.revenueXaf.toLocaleString()}`},
              {l: 'Payroll Total (XAF)', v: pack.finance.payrollTotalXaf.toLocaleString(), s: 'Monthly runs'},
            ].map((k) => (
              <div key={k.l} className="p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{k.l}</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-navy">{k.v}</div>
                <div className="text-[11px] text-slate-500">{k.s}</div>
              </div>
            ))}
          </div>

          <div className="rounded-md border border-slate-200 bg-white p-4">
            <div className="text-xs font-bold text-navy mb-2">Outpatient Specialty Clinic Volumes</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-xs">
              {Object.entries(pack.specialtyClinicVolumes).map(([k, v]) => (
                <div key={k} className="rounded border border-slate-200 p-2">
                  <div className="capitalize text-[10px] text-slate-500">{k}</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-navy">{v}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. OXYGEN & MANIFOLD */}
      {subTab === 'oxygen' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                const r = await authFetch('/api/v1/logistics/oxygen', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({...o2Form, sizeLiters: Number(o2Form.sizeLiters) || 40, fillPct: Number(o2Form.fillPct) || 0}),
                });
                if (r.ok) { onToast('Oxygen unit logged.'); await loadData('oxygen'); }
              } finally { setSaving(false); }
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <input type="text" required placeholder="Unit Code *" value={o2Form.unitCode} onChange={(e) => setO2Form({...o2Form, unitCode: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono uppercase" />
            <input type="text" required placeholder="Location *" value={o2Form.location} onChange={(e) => setO2Form({...o2Form, location: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <select value={o2Form.gasType} onChange={(e) => setO2Form({...o2Form, gasType: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">
              <option value="OXYGEN_CYLINDER">OXYGEN_CYLINDER</option>
              <option value="MANIFOLD">MANIFOLD</option>
              <option value="CONCENTRATOR">CONCENTRATOR</option>
              <option value="NITROUS_OXIDE">NITROUS_OXIDE</option>
            </select>
            <input type="number" min="0" max="100" placeholder="Fill %" value={o2Form.fillPct} onChange={(e) => setO2Form({...o2Form, fillPct: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <input type="text" placeholder="Notes" value={o2Form.notes} onChange={(e) => setO2Form({...o2Form, notes: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <button type="submit" disabled={saving} className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white cursor-pointer">Save Unit</button>
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead><tr className="border-b border-slate-200 text-slate-600 font-semibold"><th className="py-2.5 px-4">Unit / Location</th><th className="py-2.5 px-3">Type</th><th className="py-2.5 px-3">Fill / Pressure</th><th className="py-2.5 px-3">Status</th><th className="py-2.5 px-4 text-right print:hidden">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-200">
                {oxygen.map((o) => (
                  <tr key={o.id} className={o.status === 'LOW' || o.status === 'EMPTY' ? 'bg-red-50/40' : ''}>
                    <td className="py-2.5 px-4"><div className="font-mono font-bold text-navy">{o.unitCode}</div><div className="text-[11px] text-slate-500">{o.location}</div></td>
                    <td className="py-2.5 px-3 font-mono">{o.gasType}</td>
                    <td className="py-2.5 px-3 font-mono font-bold">{o.fillPct}% · {o.pressureBar} bar</td>
                    <td className={`py-2.5 px-3 font-mono font-bold ${o.status === 'LOW' || o.status === 'EMPTY' ? 'text-red-700' : 'text-emerald-700'}`}>{o.status}</td>
                    <td className="py-2.5 px-4 text-right print:hidden">
                      <button type="button" onClick={async () => { const r = await authFetch(`/api/v1/logistics/oxygen/${o.id}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({fillPct: 100})}); if (r.ok) await loadData('oxygen'); }} className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer">Mark Refilled (100%)</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. AMBULANCE FLEET */}
      {subTab === 'fleet' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                const r = await authFetch('/api/v1/logistics/fleet', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({...fleetForm, odometerKm: Number(fleetForm.odometerKm) || 0, fuelLevelPct: Number(fleetForm.fuelLevelPct) || 0}),
                });
                if (r.ok) { onToast('Fleet inspection saved.'); await loadData('fleet'); }
              } finally { setSaving(false); }
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <input type="text" required placeholder="Vehicle Code *" value={fleetForm.vehicleCode} onChange={(e) => setFleetForm({...fleetForm, vehicleCode: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono uppercase" />
            <input type="text" placeholder="Plate #" value={fleetForm.plateNumber} onChange={(e) => setFleetForm({...fleetForm, plateNumber: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <input type="number" placeholder="Odometer km" value={fleetForm.odometerKm} onChange={(e) => setFleetForm({...fleetForm, odometerKm: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <input type="number" min="0" max="100" placeholder="Fuel %" value={fleetForm.fuelLevelPct} onChange={(e) => setFleetForm({...fleetForm, fuelLevelPct: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono" />
            <label className="inline-flex items-center gap-1.5 font-semibold"><input type="checkbox" checked={fleetForm.defibrillatorReady} onChange={(e) => setFleetForm({...fleetForm, defibrillatorReady: e.target.checked})} />Defib Ready</label>
            <button type="submit" disabled={saving} className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white cursor-pointer">Save Check</button>
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead><tr className="border-b border-slate-200 text-slate-600 font-semibold"><th className="py-2.5 px-4">Vehicle / Plate</th><th className="py-2.5 px-3">Odo / Fuel</th><th className="py-2.5 px-3">Readiness</th><th className="py-2.5 px-3">Status</th><th className="py-2.5 px-4 text-right print:hidden">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-200">
                {fleet.map((v) => (
                  <tr key={v.id}>
                    <td className="py-2.5 px-4"><div className="font-mono font-bold text-navy">{v.vehicleCode}</div><div className="text-[11px] text-slate-500">{v.plateNumber || '—'}</div></td>
                    <td className="py-2.5 px-3 font-mono">{v.odometerKm.toLocaleString()} km · {v.fuelLevelPct}%</td>
                    <td className="py-2.5 px-3 text-[11px]">{v.readiness?.ready ? <span className="text-emerald-700 font-bold">ALL SYSTEMS READY</span> : <span className="text-red-700 font-semibold">{v.readiness?.alerts.join(', ')}</span>}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-navy">{v.status}</td>
                    <td className="py-2.5 px-4 text-right print:hidden">
                      <button type="button" onClick={async () => { const next = v.status === 'MAINTENANCE' ? 'READY' : 'MAINTENANCE'; const r = await authFetch(`/api/v1/logistics/fleet/${v.id}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({status: next})}); if (r.ok) await loadData('fleet'); }} className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy cursor-pointer">{v.status === 'MAINTENANCE' ? 'Mark Ready' : 'Maintenance'}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. ANTIMICROBIAL STEWARDSHIP */}
      {subTab === 'ams' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!amsForm.patientName.trim() || !amsForm.antibioticName.trim()) return;
              setSaving(true);
              try {
                const r = await authFetch('/api/v1/quality/antimicrobial', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify(amsForm),
                });
                if (r.ok) { onToast('AMS approval request logged.'); setAmsForm((f) => ({...f, patientName: '', antibioticName: '', indication: ''})); await loadData('ams'); }
              } finally { setSaving(false); }
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 rounded-md border border-slate-200 bg-white p-4 text-xs print:hidden"
          >
            <input type="text" required list="v190-patients" placeholder="Patient Name *" value={amsForm.patientName} onChange={(e) => setAmsForm({...amsForm, patientName: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <select value={amsForm.wardUnit} onChange={(e) => setAmsForm({...amsForm, wardUnit: e.target.value})} className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5">{STANDARD_HOSPITAL_WARDS.map((w) => <option key={w} value={w}>{w}</option>)}</select>
            <input type="text" required placeholder="Restricted Antibiotic *" value={amsForm.antibioticName} onChange={(e) => setAmsForm({...amsForm, antibioticName: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5" />
            <input type="text" required placeholder="Indication *" value={amsForm.indication} onChange={(e) => setAmsForm({...amsForm, indication: e.target.value})} className="rounded-md border border-slate-300 px-2.5 py-1.5 sm:col-span-2" />
            <button type="submit" disabled={saving} className="rounded-md bg-navy px-3 py-1.5 font-semibold text-white cursor-pointer">Request Approval</button>
          </form>

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead><tr className="border-b border-slate-200 text-slate-600 font-semibold"><th className="py-2.5 px-4">Patient / Ward</th><th className="py-2.5 px-3">Antibiotic &amp; Indication</th><th className="py-2.5 px-3">Culture</th><th className="py-2.5 px-3">Status</th><th className="py-2.5 px-4 text-right print:hidden">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-200">
                {ams.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 px-4"><div className="font-semibold text-navy">{a.patientName}</div><div className="text-[11px] text-slate-500">{a.wardUnit}</div></td>
                    <td className="py-2.5 px-3"><div className="font-semibold">{a.antibioticName}</div><div className="text-[11px] text-slate-500">{a.indication}</div></td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">{a.cultureResult}</td>
                    <td className={`py-2.5 px-3 font-mono font-bold ${a.approvalStatus === 'APPROVED' ? 'text-emerald-700' : a.approvalStatus === 'PENDING' ? 'text-amber-700' : 'text-red-700'}`}>{a.approvalStatus}</td>
                    <td className="py-2.5 px-4 text-right print:hidden whitespace-nowrap">
                      {a.approvalStatus === 'PENDING' && (
                        <div className="inline-flex gap-1.5">
                          <button type="button" onClick={async () => { const r = await authFetch(`/api/v1/quality/antimicrobial/${a.id}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({approvalStatus: 'APPROVED'})}); if (r.ok) await loadData('ams'); }} className="rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer">Approve</button>
                          <button type="button" onClick={async () => { const r = await authFetch(`/api/v1/quality/antimicrobial/${a.id}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({approvalStatus: 'DE_ESCALATE'})}); if (r.ok) await loadData('ams'); }} className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-amber-800 cursor-pointer">De-escalate</button>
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

      {/* 5. CARDIOLOGY ECG & DERMATOLOGY */}
      {subTab === 'cardio_derm' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-3 rounded-md border border-slate-200 bg-white p-4">
            <div className="text-xs font-bold text-navy">Cardiology ECG &amp; Stress-Test Log</div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!cardioForm.patientName.trim() || !cardioForm.interpretation.trim()) return;
                const r = await authFetch('/api/v1/clinics/cardiology', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({...cardioForm, heartRateBpm: Number(cardioForm.heartRateBpm) || 75, qtcMs: Number(cardioForm.qtcMs) || 410}),
                });
                if (r.ok) { onToast('Cardiology ECG logged.'); setCardioForm((f) => ({...f, patientName: '', interpretation: ''})); await loadData('cardio_derm'); }
              }}
              className="grid grid-cols-2 gap-2 text-xs print:hidden"
            >
              <input type="text" required list="v190-patients" placeholder="Patient *" value={cardioForm.patientName} onChange={(e) => setCardioForm({...cardioForm, patientName: e.target.value})} className="rounded border border-slate-300 px-2 py-1.5" />
              <select value={cardioForm.testType} onChange={(e) => setCardioForm({...cardioForm, testType: e.target.value})} className="rounded border border-slate-300 bg-white px-2 py-1.5"><option value="ECG_12LEAD">ECG 12-Lead</option><option value="TREADMILL_STRESS">Stress Test</option><option value="HOLTER">Holter</option><option value="ECHO">Echo</option></select>
              <input type="text" required placeholder="Interpretation *" value={cardioForm.interpretation} onChange={(e) => setCardioForm({...cardioForm, interpretation: e.target.value})} className="rounded border border-slate-300 px-2 py-1.5 col-span-2" />
              <label className="inline-flex items-center gap-1.5 font-semibold text-red-700"><input type="checkbox" checked={cardioForm.criticalFlag} onChange={(e) => setCardioForm({...cardioForm, criticalFlag: e.target.checked})} />Critical ECG</label>
              <button type="submit" className="rounded bg-navy px-3 py-1.5 font-semibold text-white cursor-pointer">Save ECG</button>
            </form>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded text-xs">
              {cardio.map((c) => (
                <div key={c.id} className="p-2.5 flex justify-between gap-2">
                  <div>
                    <div className="font-semibold text-navy">{c.patientName} · <span className="font-mono text-[11px]">{c.testType}</span></div>
                    <div className="text-slate-600">{c.interpretation}</div>
                  </div>
                  <span className={`font-mono font-bold shrink-0 ${c.criticalFlag ? 'text-red-700' : 'text-slate-600'}`}>{c.heartRateBpm} bpm</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-md border border-slate-200 bg-white p-4">
            <div className="text-xs font-bold text-navy">Dermatology Lesion Registry</div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!dermForm.patientName.trim() || !dermForm.bodySite.trim()) return;
                const r = await authFetch('/api/v1/clinics/dermatology', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify(dermForm),
                });
                if (r.ok) { onToast('Lesion entry saved.'); setDermForm((f) => ({...f, patientName: '', bodySite: '', sizeMm: '', plan: ''})); await loadData('cardio_derm'); }
              }}
              className="grid grid-cols-2 gap-2 text-xs print:hidden"
            >
              <input type="text" required list="v190-patients" placeholder="Patient *" value={dermForm.patientName} onChange={(e) => setDermForm({...dermForm, patientName: e.target.value})} className="rounded border border-slate-300 px-2 py-1.5" />
              <input type="text" required placeholder="Body Site *" value={dermForm.bodySite} onChange={(e) => setDermForm({...dermForm, bodySite: e.target.value})} className="rounded border border-slate-300 px-2 py-1.5" />
              <select value={dermForm.lesionType} onChange={(e) => setDermForm({...dermForm, lesionType: e.target.value})} className="rounded border border-slate-300 bg-white px-2 py-1.5"><option value="NEVUS">NEVUS</option><option value="PLAQUE">PLAQUE</option><option value="NODULE">NODULE</option><option value="ULCER">ULCER</option><option value="RASH">RASH</option></select>
              <input type="text" placeholder="Size mm (e.g. 9x7)" value={dermForm.sizeMm} onChange={(e) => setDermForm({...dermForm, sizeMm: e.target.value})} className="rounded border border-slate-300 px-2 py-1.5 font-mono" />
              <label className="inline-flex items-center gap-1.5 font-semibold text-amber-700"><input type="checkbox" checked={dermForm.abcdeFlag} onChange={(e) => setDermForm({...dermForm, abcdeFlag: e.target.checked})} />ABCDE Risk</label>
              <button type="submit" className="rounded bg-navy px-3 py-1.5 font-semibold text-white cursor-pointer">Save Lesion</button>
            </form>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded text-xs">
              {derm.map((d) => (
                <div key={d.id} className="p-2.5 flex justify-between gap-2">
                  <div>
                    <div className="font-semibold text-navy">{d.patientName} · {d.bodySite}</div>
                    <div className="text-slate-600">{d.lesionType} {d.sizeMm ? `(${d.sizeMm})` : ''} {d.abcdeFlag ? '· ABCDE ALERT' : ''}</div>
                  </div>
                  <span className={`font-mono font-bold shrink-0 ${d.abcdeFlag ? 'text-red-700' : 'text-slate-600'}`}>{d.biopsyStatus}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
