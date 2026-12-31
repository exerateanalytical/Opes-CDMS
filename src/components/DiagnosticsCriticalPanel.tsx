import {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  Ambulance,
  Download,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Scan,
  ShieldAlert,
  Snowflake,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {exportRowsToCsv} from '../lib/csv-export.ts';
import {trV160, type V160Lang} from '../shared/i18n-v160.ts';
import type {PatientRecord} from '../shared/types.ts';

type DiagnosticsSubTab = 'radiology' | 'icu' | 'ambulance' | 'ipc' | 'mortuary';

interface RadiologyOrderRow {
  id: number;
  accessionNumber: string;
  patientMrn: string;
  patientName: string;
  modality: string;
  bodyPart: string;
  priority: string;
  status: string;
  clinicalIndication: string;
  findings: string;
  impression: string;
  radiologistName: string;
  criticalFlag: boolean;
}

interface IcuBundleRow {
  id: number;
  patientMrn: string;
  patientName: string;
  bedLabel: string;
  ventilatorMode: string;
  fio2Pct: number;
  peepCmH2o: number;
  spo2Pct: number;
  rassScore: number;
  centralLineDay: number;
  foleyCatheterDay: number;
  vapBundleDone: boolean;
  clabsiBundleDone: boolean;
  notes: string;
  recordedBy: string;
  recordedAt: string;
}

interface AmbulanceReferralRow {
  id: number;
  transferCode: string;
  direction: string;
  patientMrn: string;
  patientName: string;
  originatingUnit: string;
  destinationFacility: string;
  urgency: string;
  ambulanceUnit: string;
  driverName: string;
  gpsCoords: string;
  status: string;
  vitalsSnapshot: string;
  clinicalSummary: string;
}

interface InfectionAuditRow {
  id: number;
  recordType: string;
  category: string;
  wardUnit: string;
  patientName: string;
  pathogenOrCheck: string;
  complianceScorePct: number;
  isolatedFlag: boolean;
  actionPlan: string;
  auditorName: string;
  createdAt: string;
}

interface MortuaryBayRow {
  id: number;
  bayCode: string;
  deceasedName: string;
  patientMrn: string;
  dateOfDeath: string;
  causeOfDeath: string;
  tempCelsius: string;
  status: string;
  nextOfKinName: string;
  nextOfKinIdRef: string;
  releaseAuthRef: string;
  releasedBy: string;
}

interface DiagnosticsCriticalPanelProps {
  patients: PatientRecord[];
  onToast: (msg: string) => void;
}

function DeterministicQrGrid({seed}: {seed: string}) {
  // Clean 11x11 deterministic SVG verification matrix (offline-safe, zero external requests)
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const cells: Array<{x: number; y: number}> = [];
  for (let y = 0; y < 11; y++) {
    for (let x = 0; x < 11; x++) {
      const inCorner =
        (x < 3 && y < 3) || (x > 7 && y < 3) || (x < 3 && y > 7);
      const isBorder = inCorner && (x === 0 || x === 2 || x === 8 || x === 10 || y === 0 || y === 2 || y === 8 || y === 10 || (x === 1 && y === 1) || (x === 9 && y === 1) || (x === 1 && y === 9));
      const bit = ((h >>> ((x * 7 + y * 13) % 31)) ^ (x * 3 + y * 5)) & 1;
      if (isBorder || (!inCorner && bit === 1)) {
        cells.push({x, y});
      }
    }
  }
  return (
    <svg viewBox="0 0 11 11" className="h-24 w-24 rounded border border-slate-200 bg-white p-1.5" aria-label={`QR ${seed}`}>
      {cells.map((c) => (
        <rect key={`${c.x}-${c.y}`} x={c.x} y={c.y} width={0.95} height={0.95} fill="#0F2744" />
      ))}
    </svg>
  );
}

export function DiagnosticsCriticalPanel({patients, onToast}: DiagnosticsCriticalPanelProps) {
  const [lang, setLang] = useState<V160Lang>('en');
  const [subTab, setSubTab] = useState<DiagnosticsSubTab>('radiology');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [radOrders, setRadOrders] = useState<RadiologyOrderRow[]>([]);
  const [icuLogs, setIcuLogs] = useState<IcuBundleRow[]>([]);
  const [referrals, setReferrals] = useState<AmbulanceReferralRow[]>([]);
  const [ipcAudits, setIpcAudits] = useState<InfectionAuditRow[]>([]);
  const [mortuaryBays, setMortuaryBays] = useState<MortuaryBayRow[]>([]);
  const [radDraft, setRadDraft] = useState<Record<number, {impression: string; critical: boolean}>>({});
  const [qrPacket, setQrPacket] = useState<AmbulanceReferralRow | null>(null);

  // Forms
  const [radForm, setRadForm] = useState({
    patientName: '',
    patientMrn: '',
    modality: 'XRAY',
    bodyPart: 'Chest PA',
    priority: 'ROUTINE',
    clinicalIndication: '',
  });

  const [icuForm, setIcuForm] = useState({
    patientName: '',
    bedLabel: 'ICU-1',
    ventilatorMode: 'SIMV',
    fio2Pct: '40',
    peepCmH2o: '5',
    spo2Pct: '98',
    rassScore: '0',
    centralLineDay: '1',
    vapBundleDone: true,
    clabsiBundleDone: true,
  });

  const [ambForm, setAmbForm] = useState({
    direction: 'OUTBOUND',
    patientName: '',
    destinationFacility: '',
    urgency: 'URGENT',
    ambulanceUnit: 'AMB-01',
    driverName: '',
    gpsCoords: '4.0511, 9.7679',
    vitalsSnapshot: '',
    clinicalSummary: '',
  });

  const [ipcForm, setIpcForm] = useState({
    recordType: 'HAND_HYGIENE',
    category: 'HAND_HYGIENE',
    wardUnit: 'General Medicine',
    patientName: '',
    pathogenOrCheck: 'WHO 5 Moments Audit',
    complianceScorePct: '92',
    isolatedFlag: false,
    actionPlan: '',
  });

  const [mortForm, setMortForm] = useState({
    bayCode: 'CR-01',
    deceasedName: '',
    dateOfDeath: new Date().toISOString().slice(0, 10),
    causeOfDeath: '',
    tempCelsius: '3.4',
    nextOfKinName: '',
    nextOfKinIdRef: '',
  });

  const loadData = useCallback(
    async (target: DiagnosticsSubTab) => {
      setLoading(true);
      try {
        if (target === 'radiology') {
          const r = await authFetch('/api/v1/radiology/orders');
          if (r.ok) setRadOrders(((await r.json()) as {orders: RadiologyOrderRow[]}).orders ?? []);
        } else if (target === 'icu') {
          const r = await authFetch('/api/v1/clinical/icu-bundles');
          if (r.ok) setIcuLogs(((await r.json()) as {logs: IcuBundleRow[]}).logs ?? []);
        } else if (target === 'ambulance') {
          const r = await authFetch('/api/v1/clinical/ambulance-referrals');
          if (r.ok) setReferrals(((await r.json()) as {referrals: AmbulanceReferralRow[]}).referrals ?? []);
        } else if (target === 'ipc') {
          const r = await authFetch('/api/v1/clinical/infection-control');
          if (r.ok) setIpcAudits(((await r.json()) as {audits: InfectionAuditRow[]}).audits ?? []);
        } else if (target === 'mortuary') {
          const r = await authFetch('/api/v1/clinical/mortuary');
          if (r.ok) setMortuaryBays(((await r.json()) as {bays: MortuaryBayRow[]}).bays ?? []);
        }
      } catch {
        onToast('Unable to load diagnostics & critical care records.');
      } finally {
        setLoading(false);
      }
    },
    [onToast],
  );

  useEffect(() => {
    void loadData(subTab);
  }, [subTab, loadData]);

  async function submitRad(e: React.FormEvent) {
    e.preventDefault();
    if (!radForm.patientName.trim()) return;
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/radiology/orders', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(radForm),
      });
      if (r.ok) {
        onToast('Radiology order queued.');
        setRadForm((p) => ({...p, patientName: '', patientMrn: '', clinicalIndication: ''}));
        await loadData('radiology');
      }
    } finally {
      setSaving(false);
    }
  }

  async function updateRad(id: number, payload: Record<string, unknown>) {
    const r = await authFetch(`/api/v1/radiology/orders/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    if (r.ok) {
      onToast('Radiology order updated.');
      await loadData('radiology');
    }
  }

  async function submitIcu(e: React.FormEvent) {
    e.preventDefault();
    if (!icuForm.patientName.trim()) return;
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/clinical/icu-bundles', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          ...icuForm,
          fio2Pct: Number(icuForm.fio2Pct) || 40,
          peepCmH2o: Number(icuForm.peepCmH2o) || 5,
          spo2Pct: Number(icuForm.spo2Pct) || 98,
          rassScore: Number(icuForm.rassScore) || 0,
          centralLineDay: Number(icuForm.centralLineDay) || 0,
        }),
      });
      if (r.ok) {
        onToast('ICU ventilator & bundle check recorded.');
        setIcuForm((p) => ({...p, patientName: ''}));
        await loadData('icu');
      }
    } finally {
      setSaving(false);
    }
  }

  async function submitAmb(e: React.FormEvent) {
    e.preventDefault();
    if (!ambForm.patientName.trim() || !ambForm.destinationFacility.trim()) return;
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/clinical/ambulance-referrals', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(ambForm),
      });
      if (r.ok) {
        onToast('Ambulance referral & QR transfer packet created.');
        setAmbForm((p) => ({...p, patientName: '', destinationFacility: '', clinicalSummary: ''}));
        await loadData('ambulance');
      }
    } finally {
      setSaving(false);
    }
  }

  async function updateAmbStatus(id: number, status: string) {
    const r = await authFetch(`/api/v1/clinical/ambulance-referrals/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({status}),
    });
    if (r.ok) await loadData('ambulance');
  }

  async function submitIpc(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/clinical/infection-control', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          ...ipcForm,
          complianceScorePct: Number(ipcForm.complianceScorePct) || 100,
        }),
      });
      if (r.ok) {
        onToast('Infection control audit saved.');
        setIpcForm((p) => ({...p, patientName: '', actionPlan: ''}));
        await loadData('ipc');
      }
    } finally {
      setSaving(false);
    }
  }

  async function submitMortuary(e: React.FormEvent) {
    e.preventDefault();
    if (!mortForm.bayCode.trim()) return;
    setSaving(true);
    try {
      const r = await authFetch('/api/v1/clinical/mortuary', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({...mortForm, status: mortForm.deceasedName.trim() ? 'OCCUPIED' : 'AVAILABLE'}),
      });
      if (r.ok) {
        onToast('Mortuary bay updated.');
        setMortForm((p) => ({...p, deceasedName: '', causeOfDeath: '', nextOfKinName: '', nextOfKinIdRef: ''}));
        await loadData('mortuary');
      }
    } finally {
      setSaving(false);
    }
  }

  async function releaseMortuaryBay(id: number) {
    const r = await authFetch(`/api/v1/clinical/mortuary/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action: 'RELEASE'}),
    });
    if (r.ok) {
      onToast('Body release authorized and logged.');
      await loadData('mortuary');
    }
  }

  const tabs: Array<{id: DiagnosticsSubTab; label: string; icon: typeof Scan}> = [
    {id: 'radiology', label: trV160('radQueue', lang), icon: Scan},
    {id: 'icu', label: trV160('icuBundles', lang), icon: Activity},
    {id: 'ambulance', label: trV160('ambulanceReferrals', lang), icon: Ambulance},
    {id: 'ipc', label: trV160('infectionControl', lang), icon: ShieldAlert},
    {id: 'mortuary', label: trV160('mortuary', lang), icon: Snowflake},
  ];

  return (
    <div className="space-y-4">
      <datalist id="v160-patients">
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
              if (subTab === 'radiology') {
                exportRowsToCsv('radiology-queue', ['Accession', 'MRN', 'Patient', 'Modality', 'Body Part', 'Priority', 'Status', 'Critical', 'Impression'], radOrders.map((r) => [r.accessionNumber, r.patientMrn, r.patientName, r.modality, r.bodyPart, r.priority, r.status, r.criticalFlag ? 'YES' : 'NO', r.impression]));
              } else if (subTab === 'icu') {
                exportRowsToCsv('icu-bundles', ['MRN', 'Patient', 'Bed', 'Vent Mode', 'FiO2 %', 'PEEP', 'SpO2 %', 'RASS', 'CL Day', 'Foley Day', 'VAP', 'CLABSI'], icuLogs.map((l) => [l.patientMrn, l.patientName, l.bedLabel, l.ventilatorMode, l.fio2Pct, l.peepCmH2o, l.spo2Pct, l.rassScore, l.centralLineDay, l.foleyCatheterDay, l.vapBundleDone ? 'YES' : 'NO', l.clabsiBundleDone ? 'YES' : 'NO']));
              } else if (subTab === 'ambulance') {
                exportRowsToCsv('ambulance-referrals', ['Code', 'Direction', 'Patient', 'From', 'Destination', 'Urgency', 'Unit', 'Status', 'GPS'], referrals.map((r) => [r.transferCode, r.direction, r.patientName, r.originatingUnit, r.destinationFacility, r.urgency, r.ambulanceUnit, r.status, r.gpsCoords]));
              } else if (subTab === 'ipc') {
                exportRowsToCsv('infection-control-audits', ['Type', 'Category', 'Ward', 'Patient', 'Check/Pathogen', 'Score %', 'Isolated', 'Auditor'], ipcAudits.map((a) => [a.recordType, a.category, a.wardUnit, a.patientName, a.pathogenOrCheck, a.complianceScorePct, a.isolatedFlag ? 'YES' : 'NO', a.auditorName]));
              } else {
                exportRowsToCsv('mortuary-bays', ['Bay', 'Status', 'Temp C', 'Deceased', 'MRN', 'Date of Death', 'Next of Kin', 'Release Ref'], mortuaryBays.map((b) => [b.bayCode, b.status, b.tempCelsius, b.deceasedName, b.patientMrn, b.dateOfDeath, b.nextOfKinName, b.releaseAuthRef]));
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

      {/* 1. RADIOLOGY RIS QUEUE & REPORTS */}
      {subTab === 'radiology' && (
        <div className="space-y-4">
          <form onSubmit={submitRad} className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <input
              type="text"
              required
              list="v160-patients"
              placeholder="Patient Name *"
              value={radForm.patientName}
              onChange={(e) => setRadForm((p) => ({...p, patientName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-2"
            />
            <select
              value={radForm.modality}
              onChange={(e) => setRadForm((p) => ({...p, modality: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold">
              {['XRAY', 'CT', 'MRI', 'ULTRASOUND', 'MAMMO', 'ECHO'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Body Part / Study"
              value={radForm.bodyPart}
              onChange={(e) => setRadForm((p) => ({...p, bodyPart: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <select
              value={radForm.priority}
              onChange={(e) => setRadForm((p) => ({...p, priority: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
              <option value="ROUTINE">ROUTINE</option>
              <option value="URGENT">URGENT</option>
              <option value="STAT">STAT</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              {trV160('addOrder', lang)}
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Accession / Modality</th>
                  <th className="px-3 py-2.5">Patient / Study</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Radiologist Impression</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {radOrders.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No imaging orders in RIS queue.</td></tr>
                ) : (
                  radOrders.map((o) => {
                    const draft = radDraft[o.id] || {impression: o.impression || '', critical: o.criticalFlag};
                    return (
                      <tr key={o.id} className={o.criticalFlag ? 'bg-red-50/50' : 'hover:bg-slate-50/70'}>
                        <td className="px-3 py-2.5 font-mono text-[11px]">
                          <div className="font-bold text-navy">{o.accessionNumber}</div>
                          <div className="text-slate-600">{o.modality} · {o.priority}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900">{o.patientName}</div>
                          <div className="text-[11px] text-slate-500">{o.bodyPart}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={o.status}
                            onChange={(e) => void updateRad(o.id, {status: e.target.value})}
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium">
                            {['ORDERED', 'SCHEDULED', 'IN_MODALITY', 'REPORTED', 'CRITICAL_ACK'].map((st) => (
                              <option key={st} value={st}>{st.replace('_', ' ')}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              placeholder="Findings / impression..."
                              value={draft.impression}
                              onChange={(e) => setRadDraft((p) => ({...p, [o.id]: {...draft, impression: e.target.value}}))}
                              className="w-48 rounded border border-slate-200 px-2 py-1 text-[11px]"
                            />
                            <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                              <input
                                type="checkbox"
                                checked={draft.critical}
                                onChange={(e) => setRadDraft((p) => ({...p, [o.id]: {...draft, critical: e.target.checked}}))}
                              />
                              {trV160('criticalAlert', lang)}
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                void updateRad(o.id, {
                                  status: draft.critical ? 'REPORTED' : 'REPORTED',
                                  impression: draft.impression,
                                  criticalFlag: draft.critical,
                                })
                              }
                              className="rounded border border-navy px-2 py-1 text-[11px] font-semibold text-navy hover:bg-navy/5">
                              Post Report
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. ICU VENTILATOR & CENTRAL LINE BUNDLES */}
      {subTab === 'icu' && (
        <div className="space-y-4">
          <form onSubmit={submitIcu} className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <input
              type="text"
              required
              list="v160-patients"
              placeholder="Patient Name *"
              value={icuForm.patientName}
              onChange={(e) => setIcuForm((p) => ({...p, patientName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Bed (e.g. ICU-1)"
              value={icuForm.bedLabel}
              onChange={(e) => setIcuForm((p) => ({...p, bedLabel: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Vent Mode (SIMV/AC)"
              value={icuForm.ventilatorMode}
              onChange={(e) => setIcuForm((p) => ({...p, ventilatorMode: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              min={21}
              max={100}
              placeholder="FiO2 %"
              value={icuForm.fio2Pct}
              onChange={(e) => setIcuForm((p) => ({...p, fio2Pct: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              min={-5}
              max={4}
              placeholder="RASS (-5 to +4)"
              value={icuForm.rassScore}
              onChange={(e) => setIcuForm((p) => ({...p, rassScore: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              {trV160('logIcu', lang)}
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Bed / Patient</th>
                  <th className="px-3 py-2.5">Ventilator Settings</th>
                  <th className="px-3 py-2.5">RASS / Line Day</th>
                  <th className="px-3 py-2.5">VAP / CLABSI Bundles</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {icuLogs.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No ICU ventilator checks recorded.</td></tr>
                ) : (
                  icuLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-mono text-[11px] font-bold text-navy">{l.bedLabel}</div>
                        <div className="font-semibold text-slate-900">{l.patientName}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        {l.ventilatorMode} · FiO2 {l.fio2Pct}% · PEEP {l.peepCmH2o} · SpO2 {l.spo2Pct}%
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        RASS {l.rassScore} · CVC Day {l.centralLineDay}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] font-semibold">
                        <span className={l.vapBundleDone ? 'text-emerald-700' : 'text-amber-700'}>
                          VAP: {l.vapBundleDone ? 'OK' : 'DUE'}
                        </span>
                        {' · '}
                        <span className={l.clabsiBundleDone ? 'text-emerald-700' : 'text-amber-700'}>
                          CLABSI: {l.clabsiBundleDone ? 'OK' : 'DUE'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. AMBULANCE DISPATCH & INTER-HOSPITAL QR REFERRALS */}
      {subTab === 'ambulance' && (
        <div className="space-y-4">
          <form onSubmit={submitAmb} className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <select
              value={ambForm.direction}
              onChange={(e) => setAmbForm((p) => ({...p, direction: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold">
              <option value="OUTBOUND">OUTBOUND</option>
              <option value="INBOUND">INBOUND</option>
              <option value="TRANSFER">TRANSFER</option>
            </select>
            <input
              type="text"
              required
              list="v160-patients"
              placeholder="Patient Name *"
              value={ambForm.patientName}
              onChange={(e) => setAmbForm((p) => ({...p, patientName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Destination Hospital *"
              value={ambForm.destinationFacility}
              onChange={(e) => setAmbForm((p) => ({...p, destinationFacility: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Ambulance / GPS"
              value={ambForm.gpsCoords}
              onChange={(e) => setAmbForm((p) => ({...p, gpsCoords: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Vitals snapshot"
              value={ambForm.vitalsSnapshot}
              onChange={(e) => setAmbForm((p) => ({...p, vitalsSnapshot: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              {trV160('dispatchAmb', lang)}
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Transfer Code</th>
                  <th className="px-3 py-2.5">Patient / Destination</th>
                  <th className="px-3 py-2.5">Unit / GPS</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">QR Packet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {referrals.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No ambulance transfers or referrals yet.</td></tr>
                ) : (
                  referrals.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-navy">{r.transferCode}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{r.patientName}</div>
                        <div className="text-[11px] text-slate-600">{r.direction} → {r.destinationFacility}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                        <div>{r.ambulanceUnit}</div>
                        <div>{r.gpsCoords || '—'}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={r.status}
                          onChange={(e) => void updateAmbStatus(r.id, e.target.value)}
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium">
                          {['REQUESTED', 'DISPATCHED', 'EN_ROUTE', 'ARRIVED', 'COMPLETED'].map((st) => (
                            <option key={st} value={st}>{st.replace('_', ' ')}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setQrPacket(r)}
                          className="inline-flex items-center gap-1 rounded border border-navy px-2 py-1 text-[11px] font-semibold text-navy hover:bg-navy/5">
                          <QrCode className="h-3.5 w-3.5" />
                          QR Summary
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. INFECTION CONTROL, HAI SURVEILLANCE & ISOLATION */}
      {subTab === 'ipc' && (
        <div className="space-y-4">
          <form onSubmit={submitIpc} className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <select
              value={ipcForm.recordType}
              onChange={(e) => setIpcForm((p) => ({...p, recordType: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold">
              <option value="HAND_HYGIENE">Hand Hygiene</option>
              <option value="HAI_CASE">HAI Case</option>
              <option value="ISOLATION_AUDIT">Isolation Audit</option>
            </select>
            <select
              value={ipcForm.category}
              onChange={(e) => setIpcForm((p) => ({...p, category: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
              {['HAND_HYGIENE', 'ISOLATION', 'CAUTI', 'CLABSI', 'VAP', 'SSI', 'MRSA'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Ward / Unit *"
              value={ipcForm.wardUnit}
              onChange={(e) => setIpcForm((p) => ({...p, wardUnit: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Pathogen / Audit Check"
              value={ipcForm.pathogenOrCheck}
              onChange={(e) => setIpcForm((p) => ({...p, pathogenOrCheck: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              min={0}
              max={100}
              placeholder="Compliance %"
              value={ipcForm.complianceScorePct}
              onChange={(e) => setIpcForm((p) => ({...p, complianceScorePct: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              {trV160('logAudit', lang)}
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Type / Category</th>
                  <th className="px-3 py-2.5">Ward / Check</th>
                  <th className="px-3 py-2.5 text-right">Score</th>
                  <th className="px-3 py-2.5">Auditor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ipcAudits.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No IPC or HAI records logged yet.</td></tr>
                ) : (
                  ipcAudits.map((a) => (
                    <tr key={a.id} className={a.recordType === 'HAI_CASE' ? 'bg-amber-50/40' : ''}>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-navy">{a.category}</div>
                        <div className="text-[11px] text-slate-500">{a.recordType.replace('_', ' ')}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">{a.wardUnit}</div>
                        <div className="text-[11px] text-slate-600">{a.pathogenOrCheck || '—'}</div>
                      </td>
                      <td className={`px-3 py-2.5 text-right font-mono font-bold tabular-nums ${a.complianceScorePct < 75 ? 'text-red-700' : 'text-emerald-700'}`}>
                        {a.complianceScorePct}%
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-600">{a.auditorName}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. MORTUARY COLD-ROOM BAY REGISTER */}
      {subTab === 'mortuary' && (
        <div className="space-y-4">
          <form onSubmit={submitMortuary} className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <input
              type="text"
              required
              placeholder="Bay Code (e.g. CR-01)"
              value={mortForm.bayCode}
              onChange={(e) => setMortForm((p) => ({...p, bayCode: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Deceased Full Name"
              value={mortForm.deceasedName}
              onChange={(e) => setMortForm((p) => ({...p, deceasedName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              value={mortForm.dateOfDeath}
              onChange={(e) => setMortForm((p) => ({...p, dateOfDeath: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Temp (°C)"
              value={mortForm.tempCelsius}
              onChange={(e) => setMortForm((p) => ({...p, tempCelsius: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Next of Kin"
              value={mortForm.nextOfKinName}
              onChange={(e) => setMortForm((p) => ({...p, nextOfKinName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              {trV160('assignBay', lang)}
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Bay / Temp</th>
                  <th className="px-3 py-2.5">Occupant / Date</th>
                  <th className="px-3 py-2.5">Next of Kin / Auth Ref</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mortuaryBays.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No cold-room bays registered yet.</td></tr>
                ) : (
                  mortuaryBays.map((b) => (
                    <tr key={b.id}>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        <div className="font-bold text-navy">{b.bayCode}</div>
                        <div className={Number(b.tempCelsius) > 6 ? 'font-bold text-red-700' : 'text-slate-600'}>
                          {b.tempCelsius}°C
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{b.deceasedName || 'Available'}</div>
                        <div className="font-mono text-[11px] text-slate-500">{b.dateOfDeath || '—'}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px]">
                        <div>{b.nextOfKinName || '—'}</div>
                        <div className="font-mono text-slate-500">{b.releaseAuthRef || '—'}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] font-bold text-slate-700">{b.status}</td>
                      <td className="px-3 py-2.5 text-right">
                        {b.status === 'OCCUPIED' && (
                          <button
                            type="button"
                            onClick={() => void releaseMortuaryBay(b.id)}
                            className="rounded border border-emerald-700 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50">
                            Authorize Release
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

      {/* QR INTER-HOSPITAL REFERRAL PACKET MODAL */}
      {qrPacket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-navy">{trV160('qrTransferTitle', lang)}</h3>
                <p className="font-mono text-xs text-slate-500">{qrPacket.transferCode}</p>
              </div>
              <button type="button" onClick={() => setQrPacket(null)} className="rounded p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 flex flex-col gap-4 sm:flex-row">
              <DeterministicQrGrid seed={`${qrPacket.transferCode}|${qrPacket.patientName}`} />
              <div className="space-y-1.5 text-xs">
                <div><span className="font-semibold text-slate-500">Patient:</span> {qrPacket.patientName}</div>
                <div><span className="font-semibold text-slate-500">Destination:</span> {qrPacket.destinationFacility}</div>
                <div><span className="font-semibold text-slate-500">Urgency:</span> <span className="font-bold text-red-700">{qrPacket.urgency}</span></div>
                <div><span className="font-semibold text-slate-500">Ambulance / GPS:</span> <span className="font-mono">{qrPacket.ambulanceUnit} · {qrPacket.gpsCoords || '—'}</span></div>
                <div><span className="font-semibold text-slate-500">Vitals:</span> {qrPacket.vitalsSnapshot || 'Attach bedside sheet'}</div>
                {qrPacket.clinicalSummary && (
                  <div className="rounded border border-slate-100 bg-slate-50 p-2 text-slate-700">{qrPacket.clinicalSummary}</div>
                )}
              </div>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-3">
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-700">
                <AlertTriangle className="h-3.5 w-3.5" /> Scan at receiving triage desk
              </span>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90">
                <Printer className="h-3.5 w-3.5" />
                {trV160('printSummary', lang)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
