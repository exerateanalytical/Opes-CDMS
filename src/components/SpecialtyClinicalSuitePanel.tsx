import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  Baby,
  CheckCircle2,
  Download,
  Droplets,
  Loader2,
  Plus,
  RefreshCw,
  Scissors,
  Syringe,
  Wrench,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {exportRowsToCsv} from '../lib/csv-export.ts';
import type {PatientRecord} from '../shared/types.ts';

type SpecialtySubTab = 'or' | 'blood' | 'maternity' | 'pediatrics' | 'biomed';

interface SurgicalCaseRow {
  id: number;
  caseNumber: string;
  patientMrn: string;
  patientName: string;
  procedureName: string;
  theatreRoom: string;
  surgeonName: string;
  anesthetistName: string;
  scheduledAt: string;
  estimatedMinutes: number;
  status: 'SCHEDULED' | 'PRE_OP' | 'IN_THEATRE' | 'RECOVERY' | 'COMPLETED' | 'CANCELLED';
  whoSignInDone: boolean;
  whoTimeOutDone: boolean;
  whoSignOutDone: boolean;
  checklistNotes: string;
}

interface BloodUnitRow {
  id: number;
  unitCode: string;
  bloodGroup: string;
  component: string;
  volumeMl: number;
  donorRef: string;
  collectionDate: string;
  expiryDate: string;
  status: 'AVAILABLE' | 'RESERVED' | 'TRANSFUSED' | 'QUARANTINED' | 'EXPIRED';
  reservedForMrn: string;
  reservedForName: string;
  crossmatchResult: string;
  transfusionNotes: string;
  reactionFlag: boolean;
  daysToExpiry?: number | null;
  expiringSoon?: boolean;
  isExpired?: boolean;
}

interface MaternityLogRow {
  id: number;
  patientMrn: string;
  patientName: string;
  deliveryRef: string;
  gravidaPara: string;
  hoursInLabor: number;
  cervicalDilationCm: number;
  fetalHeartRateBpm: number;
  contractionsPer10m: number;
  membraneStatus: 'INTACT' | 'CLEAR' | 'MECONIUM';
  apgar1: number | null;
  apgar5: number | null;
  apgar10: number | null;
  birthWeightGrams: number | null;
  deliveryMode: string;
  notes: string;
  recordedBy: string;
  recordedAt: string;
}

interface PediatricLogRow {
  id: number;
  patientMrn: string;
  patientName: string;
  ageMonths: number;
  weightKg: string;
  heightCm: string;
  muacCm: string;
  nutritionalStatus: 'NORMAL' | 'MODERATE' | 'SEVERE';
  vaccineCode: string;
  vaccineDose: string;
  status: 'GIVEN' | 'DUE' | 'OVERDUE';
  notes: string;
  recordedBy: string;
  createdAt: string;
}

interface BiomedAssetRow {
  id: number;
  assetTag: string;
  equipmentName: string;
  department: string;
  serialNumber: string;
  manufacturer: string;
  status: 'OPERATIONAL' | 'MAINTENANCE_DUE' | 'DOWNTIME' | 'RETIRED';
  lastPmDate: string;
  nextPmDate: string;
  downtimeIssue: string;
  daysToPm?: number | null;
  pmOverdue?: boolean;
  pmDueSoon?: boolean;
}

interface SpecialtyClinicalSuitePanelProps {
  patients: PatientRecord[];
  onToast: (message: string) => void;
}

const EPI_VACCINES = ['BCG', 'OPV', 'PENTA', 'PCV', 'ROTA', 'MR', 'YF'] as const;
const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] as const;

export function SpecialtyClinicalSuitePanel({patients, onToast}: SpecialtyClinicalSuitePanelProps) {
  const [subTab, setSubTab] = useState<SpecialtySubTab>('or');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [orCases, setOrCases] = useState<SurgicalCaseRow[]>([]);
  const [bloodUnits, setBloodUnits] = useState<BloodUnitRow[]>([]);
  const [maternityLogs, setMaternityLogs] = useState<MaternityLogRow[]>([]);
  const [pediatricLogs, setPediatricLogs] = useState<PediatricLogRow[]>([]);
  const [biomedAssets, setBiomedAssets] = useState<BiomedAssetRow[]>([]);

  // Inline reserve / crossmatch drafts for blood units
  const [reserveDraft, setReserveDraft] = useState<
    Record<number, {mrn: string; name: string; crossmatch: 'COMPATIBLE' | 'INCOMPATIBLE' | 'PENDING'}>
  >({});

  // Forms
  const [orForm, setOrForm] = useState({
    patientMrn: '',
    patientName: '',
    procedureName: '',
    theatreRoom: 'OR-1',
    surgeonName: '',
    anesthetistName: '',
    scheduledAt: new Date().toISOString().slice(0, 16),
    estimatedMinutes: '60',
  });

  const [bloodForm, setBloodForm] = useState({
    bloodGroup: 'O+' as (typeof BLOOD_GROUPS)[number],
    component: 'WHOLE_BLOOD' as 'WHOLE_BLOOD' | 'PRBC' | 'FFP' | 'PLATELETS',
    volumeMl: '450',
    donorRef: '',
    collectionDate: new Date().toISOString().slice(0, 10),
    expiryDate: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
  });

  const [matForm, setMatForm] = useState({
    patientMrn: '',
    patientName: '',
    gravidaPara: 'G2P1',
    hoursInLabor: '4',
    cervicalDilationCm: '5',
    fetalHeartRateBpm: '140',
    contractionsPer10m: '3',
    membraneStatus: 'INTACT' as 'INTACT' | 'CLEAR' | 'MECONIUM',
    apgar1: '',
    apgar5: '',
    apgar10: '',
    birthWeightGrams: '',
    deliveryMode: '' as '' | 'SVD' | 'C_SECTION' | 'ASSISTED',
    notes: '',
  });

  const [pedForm, setPedForm] = useState({
    patientMrn: '',
    patientName: '',
    ageMonths: '6',
    weightKg: '',
    heightCm: '',
    muacCm: '',
    vaccineCode: 'PENTA',
    vaccineDose: 'Dose 3',
    status: 'GIVEN' as 'GIVEN' | 'DUE' | 'OVERDUE',
    notes: '',
  });

  const [bioForm, setBioForm] = useState({
    equipmentName: '',
    department: 'Operating Theatre',
    serialNumber: '',
    manufacturer: '',
    lastPmDate: new Date().toISOString().slice(0, 10),
    nextPmDate: new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10),
    downtimeIssue: '',
  });

  const loadData = useCallback(
    async (target: SpecialtySubTab) => {
      setLoading(true);
      try {
        if (target === 'or') {
          const res = await authFetch('/api/v1/specialty/or-cases');
          if (res.ok) {
            const d = (await res.json()) as {cases: SurgicalCaseRow[]};
            setOrCases(d.cases ?? []);
          }
        } else if (target === 'blood') {
          const res = await authFetch('/api/v1/specialty/blood-bank');
          if (res.ok) {
            const d = (await res.json()) as {units: BloodUnitRow[]};
            setBloodUnits(d.units ?? []);
          }
        } else if (target === 'maternity') {
          const res = await authFetch('/api/v1/specialty/maternity');
          if (res.ok) {
            const d = (await res.json()) as {logs: MaternityLogRow[]};
            setMaternityLogs(d.logs ?? []);
          }
        } else if (target === 'pediatrics') {
          const res = await authFetch('/api/v1/specialty/pediatrics');
          if (res.ok) {
            const d = (await res.json()) as {logs: PediatricLogRow[]};
            setPediatricLogs(d.logs ?? []);
          }
        } else if (target === 'biomed') {
          const res = await authFetch('/api/v1/specialty/biomed');
          if (res.ok) {
            const d = (await res.json()) as {assets: BiomedAssetRow[]};
            setBiomedAssets(d.assets ?? []);
          }
        }
      } catch {
        onToast('Unable to load specialty unit records.');
      } finally {
        setLoading(false);
      }
    },
    [onToast],
  );

  useEffect(() => {
    void loadData(subTab);
  }, [subTab, loadData]);

  // Computed metrics
  const whoCompliancePct = useMemo(() => {
    if (orCases.length === 0) return 100;
    const full = orCases.filter((c) => c.whoSignInDone && c.whoTimeOutDone && c.whoSignOutDone).length;
    return Math.round((full / orCases.length) * 100);
  }, [orCases]);

  const partographPoints = useMemo(() => {
    const sorted = [...maternityLogs].sort((a, b) => a.hoursInLabor - b.hoursInLabor).slice(0, 12);
    return sorted;
  }, [maternityLogs]);

  // Handlers
  async function handleCreateOrCase(e: React.FormEvent) {
    e.preventDefault();
    if (!orForm.patientName.trim() || !orForm.procedureName.trim()) {
      onToast('Patient name and procedure are required.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/specialty/or-cases', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          ...orForm,
          estimatedMinutes: Number(orForm.estimatedMinutes) || 60,
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Could not schedule surgical case.');
        return;
      }
      onToast('OR case scheduled with WHO checklist initialized.');
      setOrForm((p) => ({...p, patientMrn: '', patientName: '', procedureName: ''}));
      await loadData('or');
    } finally {
      setSaving(false);
    }
  }

  async function handlePatchOrCase(
    id: number,
    patch: Partial<Pick<SurgicalCaseRow, 'status' | 'whoSignInDone' | 'whoTimeOutDone' | 'whoSignOutDone'>>,
  ) {
    const res = await authFetch(`/api/v1/specialty/or-cases/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await loadData('or');
    } else {
      onToast('Failed to update OR case.');
    }
  }

  async function handleAddBloodUnit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/specialty/blood-bank', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          ...bloodForm,
          volumeMl: Number(bloodForm.volumeMl) || 450,
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Unable to register blood unit.');
        return;
      }
      onToast('Blood unit registered into Blood Bank inventory.');
      setBloodForm((p) => ({...p, donorRef: ''}));
      await loadData('blood');
    } finally {
      setSaving(false);
    }
  }

  async function handlePatchBloodUnit(id: number, payload: Record<string, unknown>, message: string) {
    const res = await authFetch(`/api/v1/specialty/blood-bank/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      onToast(message);
      await loadData('blood');
    } else {
      onToast('Could not update blood unit.');
    }
  }

  async function handleAddMaternityLog(e: React.FormEvent) {
    e.preventDefault();
    if (!matForm.patientName.trim()) {
      onToast('Patient name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/specialty/maternity', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          patientMrn: matForm.patientMrn,
          patientName: matForm.patientName,
          gravidaPara: matForm.gravidaPara,
          hoursInLabor: Number(matForm.hoursInLabor) || 0,
          cervicalDilationCm: Number(matForm.cervicalDilationCm) || 0,
          fetalHeartRateBpm: Number(matForm.fetalHeartRateBpm) || 140,
          contractionsPer10m: Number(matForm.contractionsPer10m) || 3,
          membraneStatus: matForm.membraneStatus,
          apgar1: matForm.apgar1 !== '' ? Number(matForm.apgar1) : null,
          apgar5: matForm.apgar5 !== '' ? Number(matForm.apgar5) : null,
          apgar10: matForm.apgar10 !== '' ? Number(matForm.apgar10) : null,
          birthWeightGrams: matForm.birthWeightGrams !== '' ? Number(matForm.birthWeightGrams) : null,
          deliveryMode: matForm.deliveryMode,
          notes: matForm.notes,
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Could not save partograph observation.');
        return;
      }
      onToast('Partograph / delivery observation recorded.');
      setMatForm((p) => ({...p, apgar1: '', apgar5: '', apgar10: '', birthWeightGrams: '', notes: ''}));
      await loadData('maternity');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddPediatricLog(e: React.FormEvent) {
    e.preventDefault();
    if (!pedForm.patientName.trim()) {
      onToast('Child name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/specialty/pediatrics', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          ...pedForm,
          ageMonths: Number(pedForm.ageMonths) || 0,
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Could not save pediatric growth/EPI record.');
        return;
      }
      onToast('Pediatric growth & EPI vaccine entry saved.');
      setPedForm((p) => ({...p, weightKg: '', heightCm: '', muacCm: '', notes: ''}));
      await loadData('pediatrics');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddBiomedAsset(e: React.FormEvent) {
    e.preventDefault();
    if (!bioForm.equipmentName.trim()) {
      onToast('Equipment name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/specialty/biomed', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(bioForm),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Could not register biomedical asset.');
        return;
      }
      onToast('Biomedical asset registered for PM tracking.');
      setBioForm((p) => ({...p, equipmentName: '', serialNumber: '', downtimeIssue: ''}));
      await loadData('biomed');
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateBiomedStatus(id: number, status: BiomedAssetRow['status']) {
    const res = await authFetch(`/api/v1/specialty/biomed/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({status}),
    });
    if (res.ok) {
      onToast(`Asset status updated to ${status.replace('_', ' ')}.`);
      await loadData('biomed');
    } else {
      onToast('Could not update asset status.');
    }
  }

  const tabs: Array<{id: SpecialtySubTab; label: string; icon: typeof Scissors}> = [
    {id: 'or', label: 'OR & WHO Checklist', icon: Scissors},
    {id: 'blood', label: 'Blood Bank', icon: Droplets},
    {id: 'maternity', label: 'Partograph & APGAR', icon: Baby},
    {id: 'pediatrics', label: 'Pediatrics & EPI', icon: Syringe},
    {id: 'biomed', label: 'Biomed Assets', icon: Wrench},
  ];

  return (
    <div className="space-y-4">
      <datalist id="specialty-patient-list">
        {patients.slice(0, 120).map((p) => (
          <option key={p.id} value={p.fullName}>
            {p.mrn}
          </option>
        ))}
      </datalist>

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-navy bg-navy text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}>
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
              if (subTab === 'or') {
                exportRowsToCsv('or-cases', ['Case #', 'MRN', 'Patient', 'Procedure', 'Room', 'Surgeon', 'Scheduled', 'Status', 'Sign In', 'Time Out', 'Sign Out'], orCases.map((c) => [c.caseNumber, c.patientMrn, c.patientName, c.procedureName, c.theatreRoom, c.surgeonName, c.scheduledAt, c.status, c.whoSignInDone ? 'YES' : 'NO', c.whoTimeOutDone ? 'YES' : 'NO', c.whoSignOutDone ? 'YES' : 'NO']));
              } else if (subTab === 'blood') {
                exportRowsToCsv('blood-bank-units', ['Unit Code', 'Group', 'Component', 'Volume mL', 'Collection', 'Expiry', 'Status', 'Reserved For', 'Reaction'], bloodUnits.map((u) => [u.unitCode, u.bloodGroup, u.component, u.volumeMl, u.collectionDate, u.expiryDate, u.status, u.reservedForName, u.reactionFlag ? 'YES' : 'NO']));
              } else if (subTab === 'maternity') {
                exportRowsToCsv('maternity-partograph', ['Delivery Ref', 'MRN', 'Patient', 'Gravida/Para', 'Hours', 'Dilation cm', 'FHR', 'APGAR 1/5/10', 'Weight g', 'Mode'], maternityLogs.map((m) => [m.deliveryRef, m.patientMrn, m.patientName, m.gravidaPara, m.hoursInLabor, m.cervicalDilationCm, m.fetalHeartRateBpm, `${m.apgar1 ?? '-'}/${m.apgar5 ?? '-'}/${m.apgar10 ?? '-'}`, m.birthWeightGrams ?? '', m.deliveryMode]));
              } else if (subTab === 'pediatrics') {
                exportRowsToCsv('pediatric-growth-epi', ['MRN', 'Child', 'Age Months', 'Weight kg', 'Height cm', 'MUAC cm', 'Nutrition', 'Vaccine', 'Dose', 'Status'], pediatricLogs.map((p) => [p.patientMrn, p.patientName, p.ageMonths, p.weightKg, p.heightCm, p.muacCm, p.nutritionalStatus, p.vaccineCode, p.vaccineDose, p.status]));
              } else {
                exportRowsToCsv('biomedical-assets', ['Tag', 'Equipment', 'Department', 'Serial', 'Manufacturer', 'Status', 'Last PM', 'Next PM'], biomedAssets.map((a) => [a.assetTag, a.equipmentName, a.department, a.serialNumber, a.manufacturer, a.status, a.lastPmDate, a.nextPmDate]));
              }
              onToast(`Exported ${subTab} CSV.`);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer">
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void loadData(subTab)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </button>
        </div>
      </div>

      {/* 1. OR & WHO SURGICAL SAFETY CHECKLIST */}
      {subTab === 'or' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Scheduled Cases</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-navy">{orCases.length}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Active In Theatre</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-700">
                {orCases.filter((c) => c.status === 'IN_THEATRE').length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">WHO 3-Gate Compliance</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700">{whoCompliancePct}%</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Completed</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-800">
                {orCases.filter((c) => c.status === 'COMPLETED').length}
              </div>
            </div>
          </div>

          <form
            onSubmit={handleCreateOrCase}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
            <div className="sm:col-span-4 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-navy">Schedule Surgical Case</h3>
              <span className="text-[11px] text-slate-500">Initializes WHO Sign In / Time Out / Sign Out gates</span>
            </div>
            <input
              type="text"
              placeholder="Patient MRN (optional)"
              value={orForm.patientMrn}
              onChange={(e) => setOrForm((p) => ({...p, patientMrn: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              required
              list="specialty-patient-list"
              placeholder="Patient Full Name *"
              value={orForm.patientName}
              onChange={(e) => {
                const match = patients.find((pt) => pt.fullName === e.target.value);
                setOrForm((p) => ({...p, patientName: e.target.value, patientMrn: match ? match.mrn : p.patientMrn}));
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Procedure Name *"
              value={orForm.procedureName}
              onChange={(e) => setOrForm((p) => ({...p, procedureName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <select
              value={orForm.theatreRoom}
              onChange={(e) => setOrForm((p) => ({...p, theatreRoom: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
              <option value="OR-1">OR-1 (Main)</option>
              <option value="OR-2">OR-2 (OB/C-Section)</option>
              <option value="OR-3">OR-3 (Minor/Ortho)</option>
            </select>
            <input
              type="text"
              placeholder="Lead Surgeon"
              value={orForm.surgeonName}
              onChange={(e) => setOrForm((p) => ({...p, surgeonName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Anesthetist"
              value={orForm.anesthetistName}
              onChange={(e) => setOrForm((p) => ({...p, anesthetistName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="datetime-local"
              value={orForm.scheduledAt}
              onChange={(e) => setOrForm((p) => ({...p, scheduledAt: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              Schedule Case
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Case / Room</th>
                  <th className="px-3 py-2.5">Patient / Procedure</th>
                  <th className="px-3 py-2.5">Team</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">WHO Sign In</th>
                  <th className="px-3 py-2.5">WHO Time Out</th>
                  <th className="px-3 py-2.5">WHO Sign Out</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orCases.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No surgical cases scheduled yet.
                    </td>
                  </tr>
                ) : (
                  orCases.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        <div className="font-semibold text-navy">{c.caseNumber}</div>
                        <div className="text-slate-500">{c.theatreRoom}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{c.patientName}</div>
                        <div className="text-slate-600">{c.procedureName}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-600">
                        <div>Surg: {c.surgeonName || 'TBD'}</div>
                        <div>Anes: {c.anesthetistName || 'TBD'}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={c.status}
                          onChange={(e) =>
                            void handlePatchOrCase(c.id, {status: e.target.value as SurgicalCaseRow['status']})
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium">
                          {['SCHEDULED', 'PRE_OP', 'IN_THEATRE', 'RECOVERY', 'COMPLETED', 'CANCELLED'].map((st) => (
                            <option key={st} value={st}>
                              {st.replace('_', ' ')}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium">
                          <input
                            type="checkbox"
                            checked={c.whoSignInDone}
                            onChange={(e) => void handlePatchOrCase(c.id, {whoSignInDone: e.target.checked})}
                            className="h-3.5 w-3.5 accent-emerald-700"
                          />
                          <span className={c.whoSignInDone ? 'text-emerald-700' : 'text-slate-500'}>Sign In</span>
                        </label>
                      </td>
                      <td className="px-3 py-2.5">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium">
                          <input
                            type="checkbox"
                            checked={c.whoTimeOutDone}
                            onChange={(e) => void handlePatchOrCase(c.id, {whoTimeOutDone: e.target.checked})}
                            className="h-3.5 w-3.5 accent-emerald-700"
                          />
                          <span className={c.whoTimeOutDone ? 'text-emerald-700' : 'text-slate-500'}>Time Out</span>
                        </label>
                      </td>
                      <td className="px-3 py-2.5">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium">
                          <input
                            type="checkbox"
                            checked={c.whoSignOutDone}
                            onChange={(e) => void handlePatchOrCase(c.id, {whoSignOutDone: e.target.checked})}
                            className="h-3.5 w-3.5 accent-emerald-700"
                          />
                          <span className={c.whoSignOutDone ? 'text-emerald-700' : 'text-slate-500'}>Sign Out</span>
                        </label>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. BLOOD BANK INVENTORY, CROSSMATCH & REACTION LOG */}
      {subTab === 'blood' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Available Units</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700">
                {bloodUnits.filter((u) => u.status === 'AVAILABLE').length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Reserved / Crossmatched</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-navy">
                {bloodUnits.filter((u) => u.status === 'RESERVED').length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Expiring ≤ 7d</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-700">
                {bloodUnits.filter((u) => u.expiringSoon && u.status === 'AVAILABLE').length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Reaction Flags</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-red-700">
                {bloodUnits.filter((u) => u.reactionFlag).length}
              </div>
            </div>
          </div>

          <form
            onSubmit={handleAddBloodUnit}
            className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <h3 className="col-span-2 text-xs font-bold uppercase tracking-wide text-navy sm:col-span-6">
              Register Blood Bank Unit
            </h3>
            <select
              value={bloodForm.bloodGroup}
              onChange={(e) => setBloodForm((p) => ({...p, bloodGroup: e.target.value as (typeof BLOOD_GROUPS)[number]}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-red-800">
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <select
              value={bloodForm.component}
              onChange={(e) =>
                setBloodForm((p) => ({...p, component: e.target.value as typeof bloodForm.component}))
              }
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
              <option value="WHOLE_BLOOD">Whole Blood</option>
              <option value="PRBC">PRBC</option>
              <option value="FFP">FFP</option>
              <option value="PLATELETS">Platelets</option>
            </select>
            <input
              type="text"
              placeholder="Donor Ref"
              value={bloodForm.donorRef}
              onChange={(e) => setBloodForm((p) => ({...p, donorRef: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="date"
              title="Collection Date"
              value={bloodForm.collectionDate}
              onChange={(e) => setBloodForm((p) => ({...p, collectionDate: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="date"
              title="Expiry Date"
              value={bloodForm.expiryDate}
              onChange={(e) => setBloodForm((p) => ({...p, expiryDate: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              Add Unit
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Unit / Group</th>
                  <th className="px-3 py-2.5">Component & Expiry</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Crossmatch / Recipient</th>
                  <th className="px-3 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bloodUnits.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No blood units registered in inventory.
                    </td>
                  </tr>
                ) : (
                  bloodUnits.map((u) => {
                    const draft = reserveDraft[u.id] || {
                      mrn: u.reservedForMrn || '',
                      name: u.reservedForName || '',
                      crossmatch: (u.crossmatchResult as 'COMPATIBLE' | 'INCOMPATIBLE' | 'PENDING') || 'COMPATIBLE',
                    };
                    return (
                      <tr key={u.id} className={u.reactionFlag ? 'bg-red-50/60' : 'hover:bg-slate-50/70'}>
                        <td className="px-3 py-2.5">
                          <div className="font-mono text-[11px] font-bold text-navy">{u.unitCode}</div>
                          <div className="text-xs font-bold text-red-700">
                            {u.bloodGroup} · {u.volumeMl} mL
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[11px]">
                          <div className="font-medium text-slate-800">{u.component.replace('_', ' ')}</div>
                          <div
                            className={`font-mono ${
                              u.isExpired ? 'font-bold text-red-700' : u.expiringSoon ? 'font-semibold text-amber-700' : 'text-slate-500'
                            }`}>
                            Exp {u.expiryDate}
                            {u.isExpired ? ' (EXPIRED)' : u.expiringSoon ? ` (${u.daysToExpiry}d)` : ''}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="text-[11px] font-bold text-slate-800">{u.status}</div>
                          {u.reactionFlag && (
                            <div className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700">
                              <AlertTriangle className="h-3 w-3" /> REACTION FLAGGED
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {u.status === 'AVAILABLE' ? (
                            <div className="flex flex-wrap items-center gap-1">
                              <input
                                type="text"
                                placeholder="Patient Name"
                                value={draft.name}
                                onChange={(e) =>
                                  setReserveDraft((p) => ({...p, [u.id]: {...draft, name: e.target.value}}))
                                }
                                className="w-28 rounded border border-slate-200 px-1.5 py-1 text-[11px]"
                              />
                              <select
                                value={draft.crossmatch}
                                onChange={(e) =>
                                  setReserveDraft((p) => ({
                                    ...p,
                                    [u.id]: {
                                      ...draft,
                                      crossmatch: e.target.value as 'COMPATIBLE' | 'INCOMPATIBLE' | 'PENDING',
                                    },
                                  }))
                                }
                                className="rounded border border-slate-200 px-1.5 py-1 text-[11px]">
                                <option value="COMPATIBLE">Compatible</option>
                                <option value="INCOMPATIBLE">Incompatible</option>
                                <option value="PENDING">Pending</option>
                              </select>
                            </div>
                          ) : (
                            <div className="text-[11px]">
                              <div className="font-medium text-slate-800">{u.reservedForName || '—'}</div>
                              <div className="font-mono text-slate-500">{u.crossmatchResult || 'Unverified'}</div>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {u.status === 'AVAILABLE' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handlePatchBloodUnit(
                                    u.id,
                                    {
                                      status: draft.crossmatch === 'INCOMPATIBLE' ? 'QUARANTINED' : 'RESERVED',
                                      reservedForName: draft.name,
                                      reservedForMrn: draft.mrn,
                                      crossmatchResult: draft.crossmatch,
                                    },
                                    draft.crossmatch === 'INCOMPATIBLE'
                                      ? `Unit ${u.unitCode} quarantined (incompatible crossmatch).`
                                      : `Unit ${u.unitCode} reserved for ${draft.name || 'patient'}.`,
                                  )
                                }
                                className="rounded border border-navy px-2 py-1 text-[11px] font-semibold text-navy hover:bg-navy/5">
                                Reserve
                              </button>
                            )}
                            {u.status === 'RESERVED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handlePatchBloodUnit(
                                    u.id,
                                    {status: 'TRANSFUSED'},
                                    `Unit ${u.unitCode} marked TRANSFUSED.`,
                                  )
                                }
                                className="rounded border border-emerald-700 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50">
                                Transfuse
                              </button>
                            )}
                            {!u.reactionFlag && u.status === 'TRANSFUSED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handlePatchBloodUnit(
                                    u.id,
                                    {reactionFlag: true, transfusionNotes: 'Transfusion reaction flagged from unit log.'},
                                    `STAT alert broadcast for transfusion reaction on ${u.unitCode}.`,
                                  )
                                }
                                className="rounded border border-red-600 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50">
                                Flag Reaction
                              </button>
                            )}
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

      {/* 3. INTERACTIVE LABOR PARTOGRAPH & NEWBORN APGAR */}
      {subTab === 'maternity' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-navy">
                Cervical Dilation Partograph (WHO Alert & Action Lines)
              </h3>
              <span className="text-[11px] text-slate-500">0–12 hrs active phase · FHR target 110–160 bpm</span>
            </div>
            <svg viewBox="0 0 600 180" className="h-44 w-full rounded border border-slate-100 bg-slate-50/50">
              {/* Grid lines */}
              {[0, 2, 4, 6, 8, 10].map((cm) => {
                const y = 160 - cm * 14;
                return (
                  <g key={cm}>
                    <line x1={40} y1={y} x2={580} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
                    <text x={14} y={y + 4} fontSize={10} fill="#64748B">
                      {cm}cm
                    </text>
                  </g>
                );
              })}
              {/* Alert line: 4cm at 0h to 10cm at 6h */}
              <line x1={40} y1={160 - 4 * 14} x2={40 + 6 * 45} y2={160 - 10 * 14} stroke="#D97706" strokeWidth={1.5} strokeDasharray="5 3" />
              {/* Action line: 4 hours right of Alert line */}
              <line
                x1={40 + 4 * 45}
                y1={160 - 4 * 14}
                x2={40 + 10 * 45}
                y2={160 - 10 * 14}
                stroke="#DC2626"
                strokeWidth={1.5}
                strokeDasharray="5 3"
              />
              {/* Plotted labor points */}
              {partographPoints.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#0F2744"
                  strokeWidth={2}
                  points={partographPoints
                    .map((pt) => `${Math.min(575, 40 + pt.hoursInLabor * 45)},${160 - pt.cervicalDilationCm * 14}`)
                    .join(' ')}
                />
              )}
              {partographPoints.map((pt) => {
                const cx = Math.min(575, 40 + pt.hoursInLabor * 45);
                const cy = 160 - pt.cervicalDilationCm * 14;
                return (
                  <g key={pt.id}>
                    <circle cx={cx} cy={cy} r={4} fill="#0F2744" />
                    <text x={cx + 6} y={cy - 4} fontSize={9} fill="#334155">
                      {pt.cervicalDilationCm}cm/{pt.fetalHeartRateBpm}
                    </text>
                  </g>
                );
              })}
              {[0, 2, 4, 6, 8, 10, 12].map((hr) => (
                <text key={hr} x={36 + hr * 45} y={175} fontSize={9} fill="#64748B">
                  {hr}h
                </text>
              ))}
            </svg>
          </div>

          <form
            onSubmit={handleAddMaternityLog}
            className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <h3 className="col-span-2 text-xs font-bold uppercase tracking-wide text-navy sm:col-span-6">
              Record Partograph / Newborn APGAR Entry
            </h3>
            <input
              type="text"
              required
              list="specialty-patient-list"
              placeholder="Mother Name *"
              value={matForm.patientName}
              onChange={(e) => {
                const match = patients.find((pt) => pt.fullName === e.target.value);
                setMatForm((p) => ({...p, patientName: e.target.value, patientMrn: match ? match.mrn : p.patientMrn}));
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-2"
            />
            <input
              type="text"
              placeholder="Gravida/Para (e.g. G2P1)"
              value={matForm.gravidaPara}
              onChange={(e) => setMatForm((p) => ({...p, gravidaPara: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              min={0}
              max={48}
              placeholder="Hours in labor"
              value={matForm.hoursInLabor}
              onChange={(e) => setMatForm((p) => ({...p, hoursInLabor: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              min={0}
              max={10}
              placeholder="Dilation (cm)"
              value={matForm.cervicalDilationCm}
              onChange={(e) => setMatForm((p) => ({...p, cervicalDilationCm: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              min={50}
              max={240}
              placeholder="FHR (bpm)"
              value={matForm.fetalHeartRateBpm}
              onChange={(e) => setMatForm((p) => ({...p, fetalHeartRateBpm: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <select
              value={matForm.membraneStatus}
              onChange={(e) =>
                setMatForm((p) => ({...p, membraneStatus: e.target.value as 'INTACT' | 'CLEAR' | 'MECONIUM'}))
              }
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
              <option value="INTACT">Membranes: Intact</option>
              <option value="CLEAR">Membranes: Clear</option>
              <option value="MECONIUM">Membranes: Meconium</option>
            </select>
            <input
              type="number"
              min={0}
              max={10}
              placeholder="APGAR 1m"
              value={matForm.apgar1}
              onChange={(e) => setMatForm((p) => ({...p, apgar1: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              min={0}
              max={10}
              placeholder="APGAR 5m"
              value={matForm.apgar5}
              onChange={(e) => setMatForm((p) => ({...p, apgar5: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              min={300}
              max={7000}
              placeholder="Birth Wt (g)"
              value={matForm.birthWeightGrams}
              onChange={(e) => setMatForm((p) => ({...p, birthWeightGrams: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <select
              value={matForm.deliveryMode}
              onChange={(e) =>
                setMatForm((p) => ({...p, deliveryMode: e.target.value as typeof matForm.deliveryMode}))
              }
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
              <option value="">In Labor (Not delivered)</option>
              <option value="SVD">SVD</option>
              <option value="C_SECTION">C-Section</option>
              <option value="ASSISTED">Assisted</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              Save Entry
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Mother / Ref</th>
                  <th className="px-3 py-2.5">Labor Hr / Dilation</th>
                  <th className="px-3 py-2.5">FHR / Membranes</th>
                  <th className="px-3 py-2.5">APGAR (1/5/10)</th>
                  <th className="px-3 py-2.5">Delivery / Weight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {maternityLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No partograph or delivery records logged yet.
                    </td>
                  </tr>
                ) : (
                  maternityLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{l.patientName}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {l.deliveryRef} {l.gravidaPara ? `· ${l.gravidaPara}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {l.hoursInLabor}h · <span className="font-bold text-navy">{l.cervicalDilationCm} cm</span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`font-mono font-semibold ${
                            l.fetalHeartRateBpm < 110 || l.fetalHeartRateBpm > 160 ? 'text-red-700' : 'text-emerald-700'
                          }`}>
                          {l.fetalHeartRateBpm} bpm
                        </span>{' '}
                        <span className="text-[11px] text-slate-500">· {l.membraneStatus}</span>
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {l.apgar1 ?? '—'} / {l.apgar5 ?? '—'} / {l.apgar10 ?? '—'}
                      </td>
                      <td className="px-3 py-2.5 text-[11px]">
                        {l.deliveryMode || 'Active Labor'}
                        {l.birthWeightGrams ? ` · ${l.birthWeightGrams} g` : ''}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. PEDIATRIC GROWTH & EPI VACCINATION MATRIX */}
      {subTab === 'pediatrics' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddPediatricLog}
            className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <h3 className="col-span-2 text-xs font-bold uppercase tracking-wide text-navy sm:col-span-6">
              Record Pediatric Growth & WHO/EPI Vaccination
            </h3>
            <input
              type="text"
              required
              list="specialty-patient-list"
              placeholder="Child Full Name *"
              value={pedForm.patientName}
              onChange={(e) => {
                const match = patients.find((pt) => pt.fullName === e.target.value);
                setPedForm((p) => ({...p, patientName: e.target.value, patientMrn: match ? match.mrn : p.patientMrn}));
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-2"
            />
            <input
              type="number"
              min={0}
              max={216}
              placeholder="Age (months)"
              value={pedForm.ageMonths}
              onChange={(e) => setPedForm((p) => ({...p, ageMonths: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Weight (kg)"
              value={pedForm.weightKg}
              onChange={(e) => setPedForm((p) => ({...p, weightKg: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Height (cm)"
              value={pedForm.heightCm}
              onChange={(e) => setPedForm((p) => ({...p, heightCm: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              placeholder="MUAC (cm)"
              value={pedForm.muacCm}
              onChange={(e) => setPedForm((p) => ({...p, muacCm: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <select
              value={pedForm.vaccineCode}
              onChange={(e) => setPedForm((p) => ({...p, vaccineCode: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold">
              {EPI_VACCINES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Dose (e.g. Dose 1)"
              value={pedForm.vaccineDose}
              onChange={(e) => setPedForm((p) => ({...p, vaccineDose: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <select
              value={pedForm.status}
              onChange={(e) => setPedForm((p) => ({...p, status: e.target.value as 'GIVEN' | 'DUE' | 'OVERDUE'}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
              <option value="GIVEN">GIVEN</option>
              <option value="DUE">DUE</option>
              <option value="OVERDUE">OVERDUE</option>
            </select>
            <input
              type="text"
              placeholder="Notes"
              value={pedForm.notes}
              onChange={(e) => setPedForm((p) => ({...p, notes: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-2"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              Save Visit
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Child / Age</th>
                  <th className="px-3 py-2.5">Anthropometry</th>
                  <th className="px-3 py-2.5">Nutrition Status</th>
                  <th className="px-3 py-2.5">EPI Vaccine</th>
                  <th className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pediatricLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No pediatric growth or EPI immunization logs recorded.
                    </td>
                  </tr>
                ) : (
                  pediatricLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{l.patientName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{l.ageMonths} mo</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        Wt: {l.weightKg || '—'} kg · Ht: {l.heightCm || '—'} cm · MUAC: {l.muacCm || '—'} cm
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`text-[11px] font-bold ${
                            l.nutritionalStatus === 'SEVERE'
                              ? 'text-red-700'
                              : l.nutritionalStatus === 'MODERATE'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}>
                          {l.nutritionalStatus}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        {l.vaccineCode || '—'} {l.vaccineDose}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`text-[11px] font-semibold ${
                            l.status === 'OVERDUE' ? 'text-red-700' : l.status === 'DUE' ? 'text-amber-700' : 'text-emerald-700'
                          }`}>
                          {l.status}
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

      {/* 5. BIOMEDICAL ASSET REGISTER & PM ALERTS */}
      {subTab === 'biomed' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Tracked Assets</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-navy">{biomedAssets.length}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Operational</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700">
                {biomedAssets.filter((a) => a.status === 'OPERATIONAL').length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">PM Overdue</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-red-700">
                {biomedAssets.filter((a) => a.pmOverdue).length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Downtime</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-700">
                {biomedAssets.filter((a) => a.status === 'DOWNTIME').length}
              </div>
            </div>
          </div>

          <form
            onSubmit={handleAddBiomedAsset}
            className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <h3 className="col-span-2 text-xs font-bold uppercase tracking-wide text-navy sm:col-span-6">
              Register Biomedical Equipment
            </h3>
            <input
              type="text"
              required
              placeholder="Equipment Name *"
              value={bioForm.equipmentName}
              onChange={(e) => setBioForm((p) => ({...p, equipmentName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-2"
            />
            <input
              type="text"
              placeholder="Department"
              value={bioForm.department}
              onChange={(e) => setBioForm((p) => ({...p, department: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Serial Number"
              value={bioForm.serialNumber}
              onChange={(e) => setBioForm((p) => ({...p, serialNumber: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="date"
              title="Next PM Date"
              value={bioForm.nextPmDate}
              onChange={(e) => setBioForm((p) => ({...p, nextPmDate: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              Add Asset
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Asset Tag / Name</th>
                  <th className="px-3 py-2.5">Department / Serial</th>
                  <th className="px-3 py-2.5">Next PM Date</th>
                  <th className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {biomedAssets.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      No biomedical assets registered yet.
                    </td>
                  </tr>
                ) : (
                  biomedAssets.map((a) => (
                    <tr key={a.id} className={a.pmOverdue ? 'bg-red-50/40' : 'hover:bg-slate-50/70'}>
                      <td className="px-3 py-2.5">
                        <div className="font-mono text-[11px] font-bold text-navy">{a.assetTag}</div>
                        <div className="font-medium text-slate-900">{a.equipmentName}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-600">
                        <div>{a.department}</div>
                        <div className="font-mono text-slate-400">{a.serialNumber || '—'}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        <span
                          className={
                            a.pmOverdue
                              ? 'font-bold text-red-700'
                              : a.pmDueSoon
                                ? 'font-semibold text-amber-700'
                                : 'text-slate-700'
                          }>
                          {a.nextPmDate || 'Not set'}
                        </span>
                        {a.pmOverdue && (
                          <div className="inline-flex items-center gap-1 pl-1.5 font-sans text-[10px] font-bold text-red-700">
                            <Activity className="h-3 w-3" /> OVERDUE
                          </div>
                        )}
                        {a.pmDueSoon && !a.pmOverdue && (
                          <div className="inline-flex items-center gap-1 pl-1.5 font-sans text-[10px] font-semibold text-amber-700">
                            <CheckCircle2 className="h-3 w-3" /> DUE SOON
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={a.status}
                          onChange={(e) =>
                            void handleUpdateBiomedStatus(a.id, e.target.value as BiomedAssetRow['status'])
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium">
                          <option value="OPERATIONAL">OPERATIONAL</option>
                          <option value="MAINTENANCE_DUE">MAINTENANCE DUE</option>
                          <option value="DOWNTIME">DOWNTIME</option>
                          <option value="RETIRED">RETIRED</option>
                        </select>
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
