import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  BarChart3,
  BedDouble,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Droplets,
  FlaskConical,
  Loader2,
  LogOut,
  MonitorPlay,
  Moon,
  Pill,
  Plus,
  RefreshCw,
  Scan,
  ScanText,
  Scissors,
  ShieldCheck,
  SmilePlus,
  Sparkles,
  Stethoscope,
  Sun,
  Users,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {STANDARD_HOSPITAL_WARDS} from '../shared/ocr-ward-types.ts';
import {NursingFlowsheetPanel} from './NursingFlowsheetPanel.tsx';
import {OpdQueueDisplayModal} from './OpdQueueDisplayModal.tsx';
import {DischargeRecallHubPanel} from './DischargeRecallHubPanel.tsx';
import {SpecialtyClinicalSuitePanel} from './SpecialtyClinicalSuitePanel.tsx';
import {WorkforceGovernancePanel} from './WorkforceGovernancePanel.tsx';
import {DiagnosticsCriticalPanel} from './DiagnosticsCriticalPanel.tsx';
import {CommandWallboardSecurityPanel} from './CommandWallboardSecurityPanel.tsx';
import {SpecialtyClinicsPanel} from './SpecialtyClinicsPanel.tsx';
import {QualityFacilityPanel} from './QualityFacilityPanel.tsx';
import {ExtendedSpecialtyClinicsPanel} from './ExtendedSpecialtyClinicsPanel.tsx';
import {ExecutiveLogisticsPanel} from './ExecutiveLogisticsPanel.tsx';
import type {
  AppointmentTriageStatus,
  BedStatusCode,
  CpoeOrderRecord,
  CpoeOrderStatus,
  EmarMedicationOrder,
  EmarStatus,
  OutpatientTriageEntry,
  SbarAcuity,
  SbarHandoverRecord,
  WardBedRecord,
} from '../shared/clinical-ops-types.ts';
import type {PatientRecord} from '../shared/types.ts';

type CareHubTab =
  | 'beds'
  | 'sbar'
  | 'emar'
  | 'flowsheet'
  | 'triage'
  | 'cpoe'
  | 'continuity'
  | 'specialty'
  | 'diagnostics'
  | 'clinics'
  | 'ext_clinics'
  | 'quality'
  | 'wallboard'
  | 'executive'
  | 'workforce';

interface ClinicalWardOperationsViewProps {
  patients: PatientRecord[];
  onOpenPatientChart?: (mrn: string) => void;
  onOpenOcrScanner?: (patient?: PatientRecord) => void;
  onRefreshPatients?: () => void;
  onToast: (message: string) => void;
}

const BED_STATUS_STYLE: Record<BedStatusCode, string> = {
  AVAILABLE: 'text-emerald-700',
  OCCUPIED: 'text-navy',
  CLEANING: 'text-amber-700',
  ISOLATION: 'text-red-700',
  MAINTENANCE: 'text-slate-500',
};

const ACUITY_COLOR: Record<SbarAcuity, string> = {
  STABLE: 'text-emerald-700',
  WATCH: 'text-amber-700',
  UNSTABLE: 'text-orange-700',
  CRITICAL: 'text-red-700 font-bold',
};

const ESI_LABEL: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'ESI-1 Resuscitation',
  2: 'ESI-2 Emergent',
  3: 'ESI-3 Urgent',
  4: 'ESI-4 Less Urgent',
  5: 'ESI-5 Non-Urgent',
};

const ESI_COLOR: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'text-red-700 font-bold',
  2: 'text-orange-700 font-bold',
  3: 'text-amber-700 font-semibold',
  4: 'text-navy font-semibold',
  5: 'text-slate-600',
};

export function ClinicalWardOperationsView({
  patients,
  onOpenPatientChart,
  onOpenOcrScanner,
  onRefreshPatients,
  onToast,
}: ClinicalWardOperationsViewProps) {
  const [tab, setTab] = useState<CareHubTab>('beds');
  const [wardFilter, setWardFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(false);
  const [nightShift, setNightShift] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('opes_cdms_night_shift_v1') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('opes_cdms_night_shift_v1', nightShift ? '1' : '0');
    } catch {
      // Ignore storage failures
    }
  }, [nightShift]);

  // Domain state
  const [beds, setBeds] = useState<WardBedRecord[]>([]);
  const [bedNursingMap, setBedNursingMap] = useState<
    Record<string, {assignedNurse: string; acuityLevel: SbarAcuity; fallRisk: boolean; oxygenSupport: string}>
  >({});
  const [editingBedNursing, setEditingBedNursing] = useState<{
    wardUnit: string;
    bedLabel: string;
    assignedNurse: string;
    acuityLevel: SbarAcuity;
    fallRisk: boolean;
    oxygenSupport: string;
  } | null>(null);
  const [handovers, setHandovers] = useState<SbarHandoverRecord[]>([]);
  const [emarOrders, setEmarOrders] = useState<EmarMedicationOrder[]>([]);
  const [emarEscalations, setEmarEscalations] = useState<
    Array<{
      id: number;
      patientMrn: string;
      patientName: string;
      wardUnit: string;
      bedLabel: string;
      medication: string;
      dose: string;
      scheduledTime: string;
      minutesOverdue: number;
      severity: 'CRITICAL' | 'OVERDUE' | 'UPCOMING';
      recommendedAction: string;
    }>
  >([]);
  const [triageEntries, setTriageEntries] = useState<OutpatientTriageEntry[]>([]);
  const [cpoeOrders, setCpoeOrders] = useState<CpoeOrderRecord[]>([]);
  const [queueDisplayOpen, setQueueDisplayOpen] = useState(false);

  // Bed transfer / add bed modals
  const [transferPatient, setTransferPatient] = useState<{
    mrn: string;
    name: string;
    currentWard: string;
    currentBed: string;
  } | null>(null);
  const [transferWard, setTransferWard] = useState<string>(STANDARD_HOSPITAL_WARDS[0]);
  const [transferBed, setTransferBed] = useState('');
  const [transferIsolation, setTransferIsolation] = useState('');
  const [newBedOpen, setNewBedOpen] = useState(false);
  const [newBedForm, setNewBedForm] = useState({
    wardUnit: STANDARD_HOSPITAL_WARDS[0] as string,
    bedLabel: '',
    status: 'AVAILABLE' as BedStatusCode,
    isolationType: '',
    notes: '',
  });

  // SBAR composer
  const [sbarOpen, setSbarOpen] = useState(false);
  const [sbarForm, setSbarForm] = useState({
    wardUnit: STANDARD_HOSPITAL_WARDS[0] as string,
    bedLabel: '',
    patientMrn: '',
    patientName: '',
    shiftLabel: 'Day → Night Shift',
    acuity: 'WATCH' as SbarAcuity,
    situation: '',
    background: '',
    assessment: '',
    recommendation: '',
  });

  // eMAR composer
  const [emarOpen, setEmarOpen] = useState(false);
  const [emarForm, setEmarForm] = useState({
    patientMrn: '',
    patientName: '',
    wardUnit: STANDARD_HOSPITAL_WARDS[0] as string,
    bedLabel: '',
    medication: '',
    dose: '',
    route: 'PO',
    frequency: 'q8h',
    scheduledTime: '08:00',
  });

  // Triage composer
  const [triageOpen, setTriageOpen] = useState(false);
  const [triageForm, setTriageForm] = useState({
    patientMrn: '',
    patientName: '',
    departmentCode: 'EMR',
    providerName: '',
    appointmentTime: new Date().toISOString().slice(0, 16),
    visitType: 'EMERGENCY_TRIAGE' as OutpatientTriageEntry['visitType'],
    esiLevel: 3 as 1 | 2 | 3 | 4 | 5,
    chiefComplaint: '',
    vitalsSummary: '',
    roomLabel: '',
  });

  // CPOE composer + result entry
  const [cpoeOpen, setCpoeOpen] = useState(false);
  const [cpoeForm, setCpoeForm] = useState({
    patientMrn: '',
    patientName: '',
    wardUnit: STANDARD_HOSPITAL_WARDS[0] as string,
    category: 'LAB' as CpoeOrderRecord['category'],
    testName: '',
    priority: 'ROUTINE' as CpoeOrderRecord['priority'],
  });
  const [resultDraftById, setResultDraftById] = useState<Record<number, {summary: string; critical: boolean}>>({});
  const [submitting, setSubmitting] = useState(false);

  const loadActiveTab = useCallback(async (targetTab: CareHubTab) => {
    setLoading(true);
    try {
      if (targetTab === 'beds') {
        const [res, nurseRes] = await Promise.all([
          authFetch('/api/v1/ward-ops/beds'),
          authFetch('/api/v1/ward-ops/bed-nursing'),
        ]);
        if (res.ok) {
          const data = (await res.json()) as {beds: WardBedRecord[]};
          setBeds(data.beds ?? []);
        }
        if (nurseRes.ok) {
          const nData = (await nurseRes.json()) as {
            assignments: Array<{
              wardUnit: string;
              bedLabel: string;
              assignedNurse: string;
              acuityLevel: SbarAcuity;
              fallRisk: boolean;
              oxygenSupport: string;
            }>;
          };
          const map: Record<string, {assignedNurse: string; acuityLevel: SbarAcuity; fallRisk: boolean; oxygenSupport: string}> = {};
          for (const a of nData.assignments || []) {
            map[`${a.wardUnit}::${a.bedLabel}`] = {
              assignedNurse: a.assignedNurse,
              acuityLevel: a.acuityLevel,
              fallRisk: a.fallRisk,
              oxygenSupport: a.oxygenSupport,
            };
          }
          setBedNursingMap(map);
        }
      } else if (targetTab === 'sbar') {
        const res = await authFetch('/api/v1/ward-ops/sbar');
        if (res.ok) {
          const data = (await res.json()) as {handovers: SbarHandoverRecord[]};
          setHandovers(data.handovers ?? []);
        }
      } else if (targetTab === 'emar') {
        const [res, escRes] = await Promise.all([
          authFetch('/api/v1/ward-ops/emar'),
          authFetch('/api/v1/ward-ops/emar/escalations'),
        ]);
        if (res.ok) {
          const data = (await res.json()) as {orders: EmarMedicationOrder[]};
          setEmarOrders(data.orders ?? []);
        }
        if (escRes.ok) {
          const eData = (await escRes.json()) as {escalations: typeof emarEscalations};
          setEmarEscalations(eData.escalations ?? []);
        }
      } else if (targetTab === 'triage') {
        const res = await authFetch('/api/v1/ward-ops/appointments');
        if (res.ok) {
          const data = (await res.json()) as {entries: OutpatientTriageEntry[]};
          setTriageEntries(data.entries ?? []);
        }
      } else if (targetTab === 'cpoe') {
        const res = await authFetch('/api/v1/ward-ops/orders');
        if (res.ok) {
          const data = (await res.json()) as {orders: CpoeOrderRecord[]};
          setCpoeOrders(data.orders ?? []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActiveTab(tab);
  }, [tab, loadActiveTab]);

  // Desk keyboard shortcuts (Alt+1..6) for rapid switching at busy nursing/front desks
  useEffect(() => {
    const shortcutMap: Record<string, CareHubTab> = {
      '1': 'beds',
      '2': 'triage',
      '3': 'specialty',
      '4': 'diagnostics',
      '5': 'clinics',
      '6': 'wallboard',
      '7': 'quality',
      '8': 'ext_clinics',
      '9': 'executive',
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (!ev.altKey || ev.ctrlKey || ev.metaKey) return;
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const nextTab = shortcutMap[ev.key];
      if (nextTab) {
        ev.preventDefault();
        setTab(nextTab);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // ── Bed Board derived stats ───────────────────────────────────────────────
  const wardNames = useMemo(() => {
    const names = new Set<string>(beds.map((b) => b.wardUnit));
    for (const p of patients) {
      if (p.wardUnit && p.wardUnit !== 'Discharged') names.add(p.wardUnit);
    }
    return Array.from(names);
  }, [beds, patients]);

  const filteredBeds = useMemo(
    () => (wardFilter === 'ALL' ? beds : beds.filter((b) => b.wardUnit === wardFilter)),
    [beds, wardFilter],
  );

  const bedStats = useMemo(() => {
    let available = 0;
    let occupied = 0;
    let cleaning = 0;
    let isolation = 0;
    for (const b of filteredBeds) {
      if (b.status === 'AVAILABLE') available += 1;
      else if (b.status === 'OCCUPIED') occupied += 1;
      else if (b.status === 'CLEANING') cleaning += 1;
      else if (b.status === 'ISOLATION') isolation += 1;
    }
    const total = filteredBeds.length;
    const occupancyPct = total > 0 ? Math.round(((occupied + isolation) / total) * 100) : 0;
    return {total, available, occupied, cleaning, isolation, occupancyPct};
  }, [filteredBeds]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const handleUpdateBedStatus = async (bed: WardBedRecord, status: BedStatusCode, isolationType?: string) => {
    const res = await authFetch('/api/v1/ward-ops/beds/status', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        wardUnit: bed.wardUnit,
        bedLabel: bed.bedLabel,
        status,
        isolationType: isolationType ?? bed.isolationType,
        notes: bed.notes,
      }),
    });
    if (res.ok) {
      onToast(`${bed.wardUnit} · ${bed.bedLabel} marked ${status}`);
      await loadActiveTab('beds');
    } else {
      onToast('Could not update bed status.');
    }
  };

  const handleAddBed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBedForm.bedLabel.trim()) return;
    setSubmitting(true);
    try {
      const res = await authFetch('/api/v1/ward-ops/beds/status', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(newBedForm),
      });
      if (res.ok) {
        onToast(`Added ${newBedForm.wardUnit} · ${newBedForm.bedLabel}`);
        setNewBedOpen(false);
        setNewBedForm({...newBedForm, bedLabel: '', notes: ''});
        await loadActiveTab('beds');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferPatient || !transferBed.trim()) return;
    setSubmitting(true);
    try {
      const res = await authFetch(`/api/v1/ward-ops/patients/${encodeURIComponent(transferPatient.mrn)}/transfer`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          targetWardUnit: transferWard,
          targetBedLabel: transferBed.trim(),
          isolationType: transferIsolation.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {error?: string};
      if (!res.ok) {
        onToast(data.error ?? 'Bed transfer failed.');
        return;
      }
      onToast(`Transferred ${transferPatient.name} → ${transferWard} ${transferBed.trim()}`);
      setTransferPatient(null);
      setTransferBed('');
      setTransferIsolation('');
      onRefreshPatients?.();
      await loadActiveTab('beds');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDischarge = async (mrn: string, name: string) => {
    const res = await authFetch(`/api/v1/ward-ops/patients/${encodeURIComponent(mrn)}/discharge`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({disposition: 'Home / Routine Discharge'}),
    });
    if (res.ok) {
      onToast(`Discharged ${name}. Vacated bed queued for housekeeping cleaning.`);
      onRefreshPatients?.();
      await loadActiveTab('beds');
    } else {
      onToast('Could not discharge patient.');
    }
  };

  const handleCreateSbar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sbarForm.patientName.trim() || !sbarForm.situation.trim()) return;
    setSubmitting(true);
    try {
      const res = await authFetch('/api/v1/ward-ops/sbar', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(sbarForm),
      });
      if (res.ok) {
        onToast(`Saved SBAR handover for ${sbarForm.patientName}.`);
        setSbarOpen(false);
        setSbarForm({...sbarForm, patientMrn: '', patientName: '', bedLabel: '', situation: '', background: '', assessment: '', recommendation: ''});
        await loadActiveTab('sbar');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcknowledgeSbar = async (id: number) => {
    const res = await authFetch(`/api/v1/ward-ops/sbar/${id}/acknowledge`, {method: 'POST'});
    if (res.ok) {
      onToast('SBAR shift handover acknowledged.');
      await loadActiveTab('sbar');
    }
  };

  const handleCreateEmar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emarForm.patientMrn.trim() || !emarForm.patientName.trim() || !emarForm.medication.trim()) return;
    setSubmitting(true);
    try {
      const res = await authFetch('/api/v1/ward-ops/emar', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(emarForm),
      });
      if (res.ok) {
        onToast(`Ordered ${emarForm.medication} for ${emarForm.patientName}.`);
        setEmarOpen(false);
        setEmarForm({...emarForm, medication: '', dose: ''});
        await loadActiveTab('emar');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmarAction = async (
    order: EmarMedicationOrder,
    payload: {status: EmarStatus; pharmacyStatus?: 'PENDING' | 'VERIFIED' | 'DISPENSED'; barcodeVerified?: boolean},
  ) => {
    const res = await authFetch(`/api/v1/ward-ops/emar/${order.id}/administer`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      onToast(`${order.medication} updated → ${payload.pharmacyStatus ?? payload.status}`);
      await loadActiveTab('emar');
    }
  };

  const handleCreateTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!triageForm.patientName.trim()) return;
    setSubmitting(true);
    try {
      const res = await authFetch('/api/v1/ward-ops/appointments', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({...triageForm, status: 'CHECKED_IN'}),
      });
      if (res.ok) {
        onToast(`Checked in ${triageForm.patientName} (${ESI_LABEL[triageForm.esiLevel]}).`);
        setTriageOpen(false);
        setTriageForm({...triageForm, patientMrn: '', patientName: '', chiefComplaint: '', vitalsSummary: '', roomLabel: ''});
        await loadActiveTab('triage');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateTriage = async (id: number, status: AppointmentTriageStatus, roomLabel?: string) => {
    const res = await authFetch(`/api/v1/ward-ops/appointments/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({status, ...(roomLabel !== undefined ? {roomLabel} : {})}),
    });
    if (res.ok) {
      await loadActiveTab('triage');
    }
  };

  const handleCreateCpoe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cpoeForm.patientMrn.trim() || !cpoeForm.patientName.trim() || !cpoeForm.testName.trim()) return;
    setSubmitting(true);
    try {
      const res = await authFetch('/api/v1/ward-ops/orders', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(cpoeForm),
      });
      if (res.ok) {
        onToast(`Placed ${cpoeForm.priority} ${cpoeForm.category} order: ${cpoeForm.testName}`);
        setCpoeOpen(false);
        setCpoeForm({...cpoeForm, testName: ''});
        await loadActiveTab('cpoe');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateCpoe = async (
    order: CpoeOrderRecord,
    patch: {status: CpoeOrderStatus; specimenId?: string; resultSummary?: string; isCritical?: boolean; criticalCallbackLog?: string},
  ) => {
    const res = await authFetch(`/api/v1/ward-ops/orders/${order.id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      onToast(`${order.orderNumber} → ${patch.status}`);
      await loadActiveTab('cpoe');
    }
  };

  const fillPatientInto = (
    mrn: string,
    setter: (p: PatientRecord) => void,
  ) => {
    const found = patients.find((p) => p.mrn.toUpperCase() === mrn.toUpperCase());
    if (found) setter(found);
  };

  return (
    <div
      className={`w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6 space-y-5 transition-[filter,background-color] duration-200 ${
        nightShift
          ? 'bg-slate-50 rounded-md [filter:invert(0.93)_hue-rotate(180deg)] print:bg-white print:[filter:none]'
          : ''
      }`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-navy tracking-tight">Inpatient Care Hub</h1>
          <p className="text-sm text-slate-600 mt-1">
            Live bed turnover, SBAR shift handovers, bedside eMAR &amp; pharmacy queue, ED triage, and CPOE order tracking.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => setNightShift((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {nightShift ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {nightShift ? 'Day Mode' : 'Night Shift'}
          </button>
          {onOpenOcrScanner && (
            <button
              type="button"
              onClick={() => onOpenOcrScanner(undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanText className="w-3.5 h-3.5" />
              Scan Results to Ward
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadActiveTab(tab)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Compact Quick-Action Desk Shortcut Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-navy">Quick Desk Keys:</span>
          {[
            ['Alt+1', 'Beds'],
            ['Alt+2', 'Triage'],
            ['Alt+3', 'OR/Blood'],
            ['Alt+4', 'RIS/ICU'],
            ['Alt+5', 'Clinics'],
            ['Alt+6', 'Wallboard'],
            ['Alt+7', 'Quality/CSSD'],
            ['Alt+8', 'Onco/Eye/HD'],
            ['Alt+9', 'Board/O2/AMS'],
          ].map(([key, label]) => (
            <span key={key} className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-navy">
                {key}
              </kbd>
              <span>{label}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Primary Workspace Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto print:hidden">
        {(
          [
            {id: 'beds', label: 'Live Bed Board', icon: BedDouble},
            {id: 'sbar', label: 'SBAR Handover', icon: ClipboardCheck},
            {id: 'emar', label: 'eMAR & Pharmacy', icon: Pill},
            {id: 'flowsheet', label: 'Fluid I/O & Care Plan', icon: Droplets},
            {id: 'triage', label: 'OPD Queue & ED Triage', icon: CalendarClock},
            {id: 'cpoe', label: 'CPOE Lab & Imaging', icon: FlaskConical},
            {id: 'continuity', label: 'Discharge & Recalls', icon: Users},
            {id: 'specialty', label: 'Specialty Units', icon: Scissors},
            {id: 'diagnostics', label: 'Diagnostics & Critical', icon: Scan},
            {id: 'clinics', label: 'Dental, Physio & Cohorts', icon: SmilePlus},
            {id: 'ext_clinics', label: 'Onco, Eye & Dialysis', icon: Stethoscope},
            {id: 'quality', label: 'Quality & Facility', icon: AlertTriangle},
            {id: 'wallboard', label: 'Wallboard & Security', icon: Activity},
            {id: 'executive', label: 'Board Pack & Logistics', icon: BarChart3},
            {id: 'workforce', label: 'Workforce & Registry', icon: ShieldCheck},
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-navy text-navy'
                  : 'border-transparent text-slate-600 hover:text-navy hover:border-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: LIVE BED BOARD ─────────────────────────────────────────── */}
      {tab === 'beds' && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 border border-slate-200 rounded-md bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Occupancy</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-navy">{bedStats.occupancyPct}%</div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">{bedStats.occupied + bedStats.isolation} / {bedStats.total} beds</div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Available</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">{bedStats.available}</div>
              <div className="text-[11px] text-slate-500">Ready for admission</div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Occupied</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-navy">{bedStats.occupied}</div>
              <div className="text-[11px] text-slate-500">Active inpatients</div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Cleaning</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700">{bedStats.cleaning}</div>
              <div className="text-[11px] text-slate-500">Housekeeping turnover</div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Isolation</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-red-700">{bedStats.isolation}</div>
              <div className="text-[11px] text-slate-500">Airborne / Contact</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setWardFilter('ALL')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  wardFilter === 'ALL' ? 'bg-navy text-white' : 'bg-white border border-slate-200 text-navy hover:bg-slate-50'
                }`}
              >
                All Wards ({beds.length})
              </button>
              {wardNames.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setWardFilter(w)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    wardFilter === w ? 'bg-navy text-white' : 'bg-white border border-slate-200 text-navy hover:bg-slate-50'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setNewBedOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Register Bed
            </button>
          </div>

          {newBedOpen && (
            <form onSubmit={handleAddBed} className="bg-white border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
              <select
                value={newBedForm.wardUnit}
                onChange={(e) => setNewBedForm({...newBedForm, wardUnit: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-2 bg-white"
              >
                {STANDARD_HOSPITAL_WARDS.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Bed label (e.g. Bed 5A)"
                value={newBedForm.bedLabel}
                onChange={(e) => setNewBedForm({...newBedForm, bedLabel: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-2"
              />
              <select
                value={newBedForm.status}
                onChange={(e) => setNewBedForm({...newBedForm, status: e.target.value as BedStatusCode})}
                className="rounded-md border border-slate-300 px-2.5 py-2 bg-white"
              >
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="CLEANING">CLEANING</option>
                <option value="ISOLATION">ISOLATION</option>
                <option value="MAINTENANCE">MAINTENANCE</option>
              </select>
              <input
                type="text"
                placeholder="Isolation / notes (optional)"
                value={newBedForm.isolationType}
                onChange={(e) => setNewBedForm({...newBedForm, isolationType: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-2"
              />
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-navy px-3 py-2 text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
              >
                Save Bed
              </button>
            </form>
          )}

          {transferPatient && (
            <form onSubmit={handleConfirmTransfer} className="bg-slate-50 border border-slate-300 rounded-md p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="font-bold text-navy">
                  Transfer {transferPatient.name} ({transferPatient.mrn}) · Currently {transferPatient.currentWard} {transferPatient.currentBed}
                </div>
                <button type="button" onClick={() => setTransferPatient(null)} className="text-slate-500 hover:text-navy cursor-pointer">
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <select
                  value={transferWard}
                  onChange={(e) => setTransferWard(e.target.value)}
                  className="rounded-md border border-slate-300 px-2.5 py-2 bg-white"
                >
                  {STANDARD_HOSPITAL_WARDS.map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Target Bed (e.g. Bed 2)"
                  value={transferBed}
                  onChange={(e) => setTransferBed(e.target.value)}
                  className="rounded-md border border-slate-300 px-2.5 py-2 bg-white"
                />
                <input
                  type="text"
                  placeholder="Isolation precaution (optional)"
                  value={transferIsolation}
                  onChange={(e) => setTransferIsolation(e.target.value)}
                  className="rounded-md border border-slate-300 px-2.5 py-2 bg-white"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-navy px-3 py-2 font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                >
                  Confirm Bed Transfer
                </button>
              </div>
            </form>
          )}

          {editingBedNursing && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await authFetch('/api/v1/ward-ops/bed-nursing', {
                  method: 'POST',
                  body: JSON.stringify(editingBedNursing),
                });
                if (res.ok) {
                  onToast(`Nurse assignment saved for ${editingBedNursing.bedLabel}.`);
                  setEditingBedNursing(null);
                  await loadActiveTab('beds');
                }
              }}
              className="bg-slate-50 border border-slate-300 rounded-md p-3.5 grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs"
            >
              <div className="sm:col-span-6 flex items-center justify-between">
                <strong className="text-navy">
                  Assign Nurse &amp; Acuity: {editingBedNursing.wardUnit} · {editingBedNursing.bedLabel}
                </strong>
                <button
                  type="button"
                  onClick={() => setEditingBedNursing(null)}
                  className="text-slate-500 hover:text-navy cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <input
                type="text"
                placeholder="Assigned Nurse (e.g. Nurse Clara)"
                value={editingBedNursing.assignedNurse}
                onChange={(e) => setEditingBedNursing({...editingBedNursing, assignedNurse: e.target.value})}
                className="h-8 rounded-md border border-slate-300 px-2.5 bg-white sm:col-span-2"
              />
              <select
                value={editingBedNursing.acuityLevel}
                onChange={(e) =>
                  setEditingBedNursing({...editingBedNursing, acuityLevel: e.target.value as SbarAcuity})
                }
                className="h-8 rounded-md border border-slate-300 px-2.5 bg-white"
              >
                <option value="STABLE">STABLE</option>
                <option value="WATCH">WATCH</option>
                <option value="UNSTABLE">UNSTABLE</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
              <input
                type="text"
                placeholder="O2 support (e.g. 2L NC)"
                value={editingBedNursing.oxygenSupport}
                onChange={(e) => setEditingBedNursing({...editingBedNursing, oxygenSupport: e.target.value})}
                className="h-8 rounded-md border border-slate-300 px-2.5 bg-white"
              />
              <label className="inline-flex items-center gap-1.5 text-slate-700 font-semibold">
                <input
                  type="checkbox"
                  checked={editingBedNursing.fallRisk}
                  onChange={(e) => setEditingBedNursing({...editingBedNursing, fallRisk: e.target.checked})}
                />
                Fall Risk
              </label>
              <button
                type="submit"
                className="h-8 rounded-md bg-navy text-white font-semibold hover:bg-navy-hover cursor-pointer"
              >
                Save Assignment
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredBeds.map((bed) => {
              const meta = bedNursingMap[`${bed.wardUnit}::${bed.bedLabel}`];
              return (
              <div key={`${bed.wardUnit}-${bed.bedLabel}`} className="bg-white border border-slate-200 rounded-md p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-navy">{bed.bedLabel}</span>
                    <span className={`font-mono text-[11px] font-bold ${BED_STATUS_STYLE[bed.status]}`}>
                      {bed.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {bed.wardUnit}
                    {bed.isolationType ? ` · ${bed.isolationType}` : ''}
                  </div>
                  {meta && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className={`font-mono font-bold ${ACUITY_COLOR[meta.acuityLevel]}`}>
                        {meta.acuityLevel}
                      </span>
                      {meta.assignedNurse && (
                        <span className="text-slate-600">· RN: {meta.assignedNurse}</span>
                      )}
                      {meta.fallRisk && <span className="text-amber-700 font-semibold">· Fall Risk</span>}
                      {meta.oxygenSupport && <span className="text-sky-700 font-semibold">· O2 {meta.oxygenSupport}</span>}
                    </div>
                  )}
                  {bed.patientMrn ? (
                    <div className="pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => onOpenPatientChart?.(bed.patientMrn)}
                        className="text-left text-sm font-semibold text-navy hover:underline cursor-pointer block truncate w-full"
                      >
                        {bed.patientName}
                      </button>
                      <div className="text-[11px] font-mono text-slate-500">{bed.patientMrn}</div>
                    </div>
                  ) : (
                    <div className="pt-1 border-t border-slate-100 text-xs text-slate-400">
                      {bed.status === 'CLEANING' ? 'Awaiting housekeeping sign-off' : 'No patient assigned'}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingBedNursing({
                        wardUnit: bed.wardUnit,
                        bedLabel: bed.bedLabel,
                        assignedNurse: meta?.assignedNurse || '',
                        acuityLevel: meta?.acuityLevel || 'STABLE',
                        fallRisk: meta?.fallRisk || false,
                        oxygenSupport: meta?.oxygenSupport || '',
                      })
                    }
                    className="px-2 py-1 rounded border border-slate-200 text-[10px] font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    Nurse / Acuity
                  </button>
                  {bed.patientMrn ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setTransferPatient({
                            mrn: bed.patientMrn,
                            name: bed.patientName,
                            currentWard: bed.wardUnit,
                            currentBed: bed.bedLabel,
                          });
                          setTransferWard(bed.wardUnit);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-[11px] font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3 h-3" />
                        Transfer
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDischarge(bed.patientMrn, bed.patientName)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <LogOut className="w-3 h-3" />
                        Discharge
                      </button>
                    </>
                  ) : bed.status === 'CLEANING' ? (
                    <button
                      type="button"
                      onClick={() => void handleUpdateBedStatus(bed, 'AVAILABLE', '')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold hover:bg-emerald-800 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      Mark Clean &amp; Ready
                    </button>
                  ) : (
                    <select
                      value={bed.status}
                      onChange={(e) => void handleUpdateBedStatus(bed, e.target.value as BedStatusCode)}
                      className="text-[11px] rounded border border-slate-300 px-2 py-1 bg-white text-navy font-semibold"
                    >
                      <option value="AVAILABLE">Available</option>
                      <option value="CLEANING">Needs Cleaning</option>
                      <option value="ISOLATION">Isolation Hold</option>
                      <option value="MAINTENANCE">Maintenance</option>
                    </select>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB 2: SBAR SHIFT HANDOVER ────────────────────────────────────── */}
      {tab === 'sbar' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-slate-600">
              Structured Situation · Background · Assessment · Recommendation shift sign-out log.
            </div>
            <button
              type="button"
              onClick={() => setSbarOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New SBAR Handover
            </button>
          </div>

          {sbarOpen && (
            <form onSubmit={handleCreateSbar} className="bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <select
                  value={sbarForm.patientMrn}
                  onChange={(e) => {
                    const mrn = e.target.value;
                    setSbarForm((f) => ({...f, patientMrn: mrn}));
                    fillPatientInto(mrn, (p) =>
                      setSbarForm((f) => ({
                        ...f,
                        patientMrn: p.mrn,
                        patientName: p.fullName,
                        wardUnit: p.wardUnit || f.wardUnit,
                        bedLabel: p.bedLabel || f.bedLabel,
                      })),
                    );
                  }}
                  className="rounded-md border border-slate-300 px-2.5 py-2 bg-white"
                >
                  <option value="">Select Patient (optional)…</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.mrn}>{p.fullName} ({p.mrn})</option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Patient Full Name *"
                  value={sbarForm.patientName}
                  onChange={(e) => setSbarForm({...sbarForm, patientName: e.target.value})}
                  className="rounded-md border border-slate-300 px-2.5 py-2"
                />
                <select
                  value={sbarForm.wardUnit}
                  onChange={(e) => setSbarForm({...sbarForm, wardUnit: e.target.value})}
                  className="rounded-md border border-slate-300 px-2.5 py-2 bg-white"
                >
                  {STANDARD_HOSPITAL_WARDS.map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
                <select
                  value={sbarForm.acuity}
                  onChange={(e) => setSbarForm({...sbarForm, acuity: e.target.value as SbarAcuity})}
                  className="rounded-md border border-slate-300 px-2.5 py-2 bg-white font-semibold"
                >
                  <option value="STABLE">Acuity: STABLE</option>
                  <option value="WATCH">Acuity: WATCH</option>
                  <option value="UNSTABLE">Acuity: UNSTABLE</option>
                  <option value="CRITICAL">Acuity: CRITICAL</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <textarea
                  rows={2}
                  required
                  placeholder="S — Situation (current condition, active concern) *"
                  value={sbarForm.situation}
                  onChange={(e) => setSbarForm({...sbarForm, situation: e.target.value})}
                  className="rounded-md border border-slate-300 p-2"
                />
                <textarea
                  rows={2}
                  placeholder="B — Background (diagnosis, key history, lines/meds)"
                  value={sbarForm.background}
                  onChange={(e) => setSbarForm({...sbarForm, background: e.target.value})}
                  className="rounded-md border border-slate-300 p-2"
                />
                <textarea
                  rows={2}
                  placeholder="A — Assessment (latest vitals, NEWS2, labs)"
                  value={sbarForm.assessment}
                  onChange={(e) => setSbarForm({...sbarForm, assessment: e.target.value})}
                  className="rounded-md border border-slate-300 p-2"
                />
                <textarea
                  rows={2}
                  placeholder="R — Recommendation (pending orders, escalation plan)"
                  value={sbarForm.recommendation}
                  onChange={(e) => setSbarForm({...sbarForm, recommendation: e.target.value})}
                  className="rounded-md border border-slate-300 p-2"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setSbarOpen(false)} className="px-3 py-1.5 rounded-md border border-slate-300 text-navy font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-md bg-navy text-white font-semibold hover:bg-navy-hover cursor-pointer">
                  Publish Shift Handover
                </button>
              </div>
            </form>
          )}

          <div className="border border-slate-200 rounded-md bg-white divide-y divide-slate-200">
            {handovers.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No SBAR shift handovers logged yet. Create one before shift change.
              </div>
            ) : (
              handovers.map((h) => (
                <div key={h.id} className="p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-navy">{h.patientName}</span>
                      {h.patientMrn && <span className="font-mono text-slate-500">{h.patientMrn}</span>}
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-700">{h.wardUnit}{h.bedLabel ? ` / ${h.bedLabel}` : ''}</span>
                      <span className="text-slate-400">·</span>
                      <span className={`font-mono ${ACUITY_COLOR[h.acuity]}`}>{h.acuity}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500">{h.shiftLabel}</span>
                    </div>
                    {h.acknowledgedBy ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Acknowledged by {h.acknowledgedBy}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleAcknowledgeSbar(h.id)}
                        className="px-3 py-1.5 rounded-md bg-navy text-white font-semibold hover:bg-navy-hover cursor-pointer"
                      >
                        Acknowledge Receipt
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                    <div><span className="font-bold text-navy">S: </span><span className="text-slate-700">{h.situation}</span></div>
                    <div><span className="font-bold text-navy">B: </span><span className="text-slate-700">{h.background || '—'}</span></div>
                    <div><span className="font-bold text-navy">A: </span><span className="text-slate-700">{h.assessment || '—'}</span></div>
                    <div><span className="font-bold text-navy">R: </span><span className="text-slate-700">{h.recommendation || '—'}</span></div>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    Outgoing: {h.outgoingClinician} · {new Date(h.createdAt).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ── TAB 3: eMAR & PHARMACY DISPENSING QUEUE ───────────────────────── */}
      {tab === 'emar' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-slate-600">
              Closed-loop medication administration: pharmacy verification, dispensing, and barcode-confirmed bedside administration.
            </div>
            <button
              type="button"
              onClick={() => setEmarOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Medication Order
            </button>
          </div>

          {emarEscalations.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-md p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 font-bold text-red-800">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Missed / Overdue eMAR Escalation Alerts ({emarEscalations.length})
                </span>
              </div>
              <div className="divide-y divide-red-100">
                {emarEscalations.slice(0, 5).map((esc) => (
                  <div key={esc.id} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong className="text-red-900">{esc.patientName}</strong> ({esc.bedLabel || esc.wardUnit}) &mdash;{' '}
                      {esc.medication} {esc.dose} · Due {esc.scheduledTime || 'TBD'}{' '}
                      <span className="font-mono font-semibold text-red-700">
                        [{esc.severity}
                        {esc.minutesOverdue > 0 ? ` +${esc.minutesOverdue}m` : ''}]
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await authFetch(`/api/v1/ward-ops/emar/${esc.id}/escalate`, {
                          method: 'POST',
                          body: JSON.stringify({note: esc.recommendedAction}),
                        });
                        if (res.ok) {
                          onToast(`Charge nurse alerted for ${esc.medication} (${esc.patientName}).`);
                          await loadActiveTab('emar');
                        }
                      }}
                      className="h-7 px-2.5 rounded-md bg-red-700 text-white text-[11px] font-semibold hover:bg-red-800 cursor-pointer"
                    >
                      Escalate Now
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {emarOpen && (
            <form onSubmit={handleCreateEmar} className="bg-white border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <select
                value={emarForm.patientMrn}
                onChange={(e) => {
                  const mrn = e.target.value;
                  setEmarForm((f) => ({...f, patientMrn: mrn}));
                  fillPatientInto(mrn, (p) =>
                    setEmarForm((f) => ({
                      ...f,
                      patientMrn: p.mrn,
                      patientName: p.fullName,
                      wardUnit: p.wardUnit || f.wardUnit,
                      bedLabel: p.bedLabel || f.bedLabel,
                    })),
                  );
                }}
                className="rounded-md border border-slate-300 px-2.5 py-2 bg-white"
              >
                <option value="">Select Patient…</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.mrn}>{p.fullName} ({p.mrn})</option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Medication Name *"
                value={emarForm.medication}
                onChange={(e) => setEmarForm({...emarForm, medication: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-2"
              />
              <input
                type="text"
                placeholder="Dose (e.g. 1g, 500mg)"
                value={emarForm.dose}
                onChange={(e) => setEmarForm({...emarForm, dose: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-2"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Route"
                  value={emarForm.route}
                  onChange={(e) => setEmarForm({...emarForm, route: e.target.value})}
                  className="w-20 rounded-md border border-slate-300 px-2 py-2"
                />
                <input
                  type="text"
                  placeholder="Freq"
                  value={emarForm.frequency}
                  onChange={(e) => setEmarForm({...emarForm, frequency: e.target.value})}
                  className="flex-1 rounded-md border border-slate-300 px-2 py-2"
                />
                <button type="submit" disabled={submitting} className="px-3 py-2 rounded-md bg-navy text-white font-semibold cursor-pointer">
                  Order
                </button>
              </div>
            </form>
          )}

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Patient / Ward</th>
                  <th className="py-3 px-3">Medication &amp; Dose</th>
                  <th className="py-3 px-3">Schedule</th>
                  <th className="py-3 px-3">Pharmacy</th>
                  <th className="py-3 px-3">eMAR Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {emarOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No active eMAR orders. Create one or sync prescriptions from an OCR scan.
                    </td>
                  </tr>
                ) : (
                  emarOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-navy">{o.patientName}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {o.patientMrn} · {o.wardUnit}{o.bedLabel ? ` / ${o.bedLabel}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{o.medication}</div>
                        <div className="text-slate-500">{o.dose || 'Standard'} · {o.route} · {o.frequency}</div>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-700">{o.scheduledTime}</td>
                      <td className="py-3 px-3 font-mono font-semibold text-navy">{o.pharmacyStatus}</td>
                      <td className="py-3 px-3">
                        <div className={`font-mono font-bold ${o.status === 'GIVEN' ? 'text-emerald-700' : o.status === 'HELD' || o.status === 'REFUSED' ? 'text-red-700' : 'text-amber-700'}`}>
                          {o.status}
                          {o.barcodeVerified ? ' · BCMA' : ''}
                        </div>
                        {o.administeredBy && (
                          <div className="text-[11px] text-slate-500">{o.administeredBy}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {o.pharmacyStatus !== 'DISPENSED' && (
                            <button
                              type="button"
                              onClick={() => void handleEmarAction(o, {status: 'DISPENSED', pharmacyStatus: 'DISPENSED'})}
                              className="px-2.5 py-1 rounded border border-slate-300 bg-white font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                            >
                              Dispense
                            </button>
                          )}
                          {o.status !== 'GIVEN' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleEmarAction(o, {status: 'GIVEN', pharmacyStatus: 'DISPENSED', barcodeVerified: true})}
                                className="px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800 cursor-pointer"
                              >
                                Give (BCMA)
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleEmarAction(o, {status: 'HELD'})}
                                className="px-2 py-1 rounded border border-slate-300 bg-white font-semibold text-amber-800 hover:bg-amber-50 cursor-pointer"
                              >
                                Hold
                              </button>
                            </>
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

      {/* ── TAB 4: OUTPATIENT SCHEDULING & ED TRIAGE BOARD ────────────────── */}
      {tab === 'triage' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-slate-600">
              Emergency Severity Index (ESI 1–5) live triage board &amp; outpatient clinic check-in queue.
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQueueDisplayOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MonitorPlay className="w-3.5 h-3.5" />
                Waiting Room Display
              </button>
              <button
                type="button"
                onClick={() => setTriageOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Check In / Triage Patient
              </button>
            </div>
          </div>

          {triageOpen && (
            <form onSubmit={handleCreateTriage} className="bg-white border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="Patient Full Name *"
                value={triageForm.patientName}
                onChange={(e) => setTriageForm({...triageForm, patientName: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-2"
              />
              <select
                value={triageForm.esiLevel}
                onChange={(e) => setTriageForm({...triageForm, esiLevel: Number(e.target.value) as 1 | 2 | 3 | 4 | 5})}
                className="rounded-md border border-slate-300 px-2.5 py-2 bg-white font-semibold"
              >
                <option value={1}>ESI-1 Resuscitation</option>
                <option value={2}>ESI-2 Emergent</option>
                <option value={3}>ESI-3 Urgent</option>
                <option value={4}>ESI-4 Less Urgent</option>
                <option value={5}>ESI-5 Non-Urgent</option>
              </select>
              <input
                type="text"
                placeholder="Chief Complaint"
                value={triageForm.chiefComplaint}
                onChange={(e) => setTriageForm({...triageForm, chiefComplaint: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-2"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Vitals (BP/HR/SpO2)"
                  value={triageForm.vitalsSummary}
                  onChange={(e) => setTriageForm({...triageForm, vitalsSummary: e.target.value})}
                  className="flex-1 rounded-md border border-slate-300 px-2.5 py-2"
                />
                <button type="submit" disabled={submitting} className="px-3 py-2 rounded-md bg-navy text-white font-semibold cursor-pointer">
                  Queue
                </button>
              </div>
            </form>
          )}

          <div className="border border-slate-200 rounded-md bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Acuity (ESI)</th>
                  <th className="py-3 px-3">Patient &amp; Complaint</th>
                  <th className="py-3 px-3">Vitals</th>
                  <th className="py-3 px-3">Status / Room</th>
                  <th className="py-3 px-4 text-right">Workflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {triageEntries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No patients currently in the ED Triage or Outpatient Queue.
                    </td>
                  </tr>
                ) : (
                  triageEntries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className={`font-mono ${ESI_COLOR[entry.esiLevel]}`}>{ESI_LABEL[entry.esiLevel]}</div>
                        <div className="text-[11px] text-slate-500">{entry.visitType.replace('_', ' ')}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-navy">{entry.patientName}</div>
                        <div className="text-slate-600">{entry.chiefComplaint || 'General visit'}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700">{entry.vitalsSummary || '—'}</td>
                      <td className="py-3 px-3">
                        <div className="font-mono font-semibold text-navy">{entry.status}</div>
                        {entry.roomLabel && <div className="text-[11px] text-slate-500">Room {entry.roomLabel}</div>}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {entry.status === 'CHECKED_IN' && (
                            <button
                              type="button"
                              onClick={() => void handleUpdateTriage(entry.id, 'TRIAGED')}
                              className="px-2.5 py-1 rounded border border-slate-300 bg-white font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                            >
                              Mark Triaged
                            </button>
                          )}
                          {(entry.status === 'CHECKED_IN' || entry.status === 'TRIAGED') && (
                            <button
                              type="button"
                              onClick={() => void handleUpdateTriage(entry.id, 'IN_CONSULT', entry.roomLabel || 'Exam 1')}
                              className="px-2.5 py-1 rounded bg-navy text-white font-semibold hover:bg-navy-hover cursor-pointer"
                            >
                              Call to Consult
                            </button>
                          )}
                          {entry.status === 'IN_CONSULT' && (
                            <button
                              type="button"
                              onClick={() => void handleUpdateTriage(entry.id, 'COMPLETED')}
                              className="px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800 cursor-pointer"
                            >
                              Complete Visit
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

      {/* ── TAB 5: CPOE LAB & IMAGING ORDERS ──────────────────────────────── */}
      {tab === 'cpoe' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-slate-600">
              End-to-end specimen &amp; diagnostic tracking from order placement to critical result callback acknowledgement.
            </div>
            <button
              type="button"
              onClick={() => setCpoeOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Place Diagnostic Order
            </button>
          </div>

          {cpoeOpen && (
            <form onSubmit={handleCreateCpoe} className="bg-white border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
              <select
                value={cpoeForm.patientMrn}
                onChange={(e) => {
                  const mrn = e.target.value;
                  setCpoeForm((f) => ({...f, patientMrn: mrn}));
                  fillPatientInto(mrn, (p) =>
                    setCpoeForm((f) => ({
                      ...f,
                      patientMrn: p.mrn,
                      patientName: p.fullName,
                      wardUnit: p.wardUnit || f.wardUnit,
                    })),
                  );
                }}
                className="rounded-md border border-slate-300 px-2.5 py-2 bg-white"
              >
                <option value="">Select Patient…</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.mrn}>{p.fullName} ({p.mrn})</option>
                ))}
              </select>
              <select
                value={cpoeForm.category}
                onChange={(e) => setCpoeForm({...cpoeForm, category: e.target.value as CpoeOrderRecord['category']})}
                className="rounded-md border border-slate-300 px-2.5 py-2 bg-white"
              >
                <option value="LAB">LAB</option>
                <option value="RADIOLOGY">RADIOLOGY</option>
                <option value="PATHOLOGY">PATHOLOGY</option>
                <option value="CARDIOLOGY">CARDIOLOGY</option>
              </select>
              <input
                type="text"
                required
                placeholder="Test / Study Name *"
                value={cpoeForm.testName}
                onChange={(e) => setCpoeForm({...cpoeForm, testName: e.target.value})}
                className="rounded-md border border-slate-300 px-2.5 py-2"
              />
              <select
                value={cpoeForm.priority}
                onChange={(e) => setCpoeForm({...cpoeForm, priority: e.target.value as CpoeOrderRecord['priority']})}
                className="rounded-md border border-slate-300 px-2.5 py-2 bg-white font-semibold"
              >
                <option value="ROUTINE">ROUTINE</option>
                <option value="URGENT">URGENT</option>
                <option value="STAT">STAT</option>
              </select>
              <button type="submit" disabled={submitting} className="px-3 py-2 rounded-md bg-navy text-white font-semibold cursor-pointer">
                Submit Order
              </button>
            </form>
          )}

          <div className="border border-slate-200 rounded-md bg-white divide-y divide-slate-200">
            {cpoeOrders.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No active diagnostic orders yet. Place a lab, imaging, or ECG order above.
              </div>
            ) : (
              cpoeOrders.map((ord) => {
                const draft = resultDraftById[ord.id] ?? {summary: ord.resultSummary, critical: ord.isCritical};
                return (
                  <div key={ord.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-navy">{ord.orderNumber}</span>
                        <span className="text-slate-400">·</span>
                        <span className={`font-mono font-bold ${ord.priority === 'STAT' ? 'text-red-700' : ord.priority === 'URGENT' ? 'text-amber-700' : 'text-slate-600'}`}>
                          {ord.priority}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-900">{ord.category}: {ord.testName}</span>
                        {ord.isCritical && (
                          <span className="inline-flex items-center gap-1 font-mono font-bold text-red-700">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            CRITICAL
                          </span>
                        )}
                      </div>
                      <div className="text-slate-600">
                        {ord.patientName} ({ord.patientMrn}) · {ord.wardUnit} · Status:{' '}
                        <span className="font-mono font-bold text-navy">{ord.status}</span>
                        {ord.specimenId ? ` · Specimen ${ord.specimenId}` : ''}
                      </div>
                      {ord.resultSummary && (
                        <div className="text-slate-800 font-medium">Result: {ord.resultSummary}</div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {ord.status === 'ORDERED' && (
                        <button
                          type="button"
                          onClick={() => void handleUpdateCpoe(ord, {status: 'COLLECTED', specimenId: `SP-${ord.id}-${Date.now().toString().slice(-4)}`})}
                          className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                        >
                          Collect Specimen
                        </button>
                      )}
                      {ord.status === 'COLLECTED' && (
                        <button
                          type="button"
                          onClick={() => void handleUpdateCpoe(ord, {status: 'IN_LAB'})}
                          className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                        >
                          Receive in Lab
                        </button>
                      )}
                      {(ord.status === 'IN_LAB' || ord.status === 'COLLECTED' || ord.status === 'ORDERED') && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="text"
                            placeholder="Result summary…"
                            value={draft.summary}
                            onChange={(e) =>
                              setResultDraftById((prev) => ({
                                ...prev,
                                [ord.id]: {...draft, summary: e.target.value},
                              }))
                            }
                            className="w-44 rounded border border-slate-300 px-2 py-1 text-xs"
                          />
                          <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draft.critical}
                              onChange={(e) =>
                                setResultDraftById((prev) => ({
                                  ...prev,
                                  [ord.id]: {...draft, critical: e.target.checked},
                                }))
                              }
                            />
                            Critical
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateCpoe(ord, {
                                status: 'RESULTED',
                                resultSummary: draft.summary || 'Result posted',
                                isCritical: draft.critical,
                              })
                            }
                            className="px-2.5 py-1.5 rounded bg-navy text-white font-semibold hover:bg-navy-hover cursor-pointer"
                          >
                            Post Result
                          </button>
                        </div>
                      )}
                      {ord.status === 'RESULTED' && ord.isCritical && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateCpoe(ord, {
                              status: 'CRITICAL_ACK',
                              criticalCallbackLog: `Read-back confirmed ${new Date().toLocaleTimeString()}`,
                            })
                          }
                          className="px-3 py-1.5 rounded bg-red-700 text-white font-semibold hover:bg-red-800 cursor-pointer"
                        >
                          Confirm Critical Read-Back
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {tab === 'flowsheet' && <NursingFlowsheetPanel patients={patients} onToast={onToast} />}

      {tab === 'continuity' && <DischargeRecallHubPanel patients={patients} onToast={onToast} />}

      {tab === 'specialty' && <SpecialtyClinicalSuitePanel patients={patients} onToast={onToast} />}

      {tab === 'diagnostics' && <DiagnosticsCriticalPanel patients={patients} onToast={onToast} />}

      {tab === 'clinics' && <SpecialtyClinicsPanel patients={patients} onToast={onToast} />}

      {tab === 'ext_clinics' && <ExtendedSpecialtyClinicsPanel patients={patients} onToast={onToast} />}

      {tab === 'quality' && <QualityFacilityPanel patients={patients} onToast={onToast} />}

      {tab === 'wallboard' && <CommandWallboardSecurityPanel onToast={onToast} />}

      {tab === 'executive' && <ExecutiveLogisticsPanel patients={patients} onToast={onToast} />}

      {tab === 'workforce' && <WorkforceGovernancePanel onToast={onToast} />}

      {queueDisplayOpen && (
        <OpdQueueDisplayModal
          entries={triageEntries}
          onClose={() => setQueueDisplayOpen(false)}
          onCallNext={(entry) => {
            void authFetch(`/api/v1/ward-ops/appointments/${entry.id}`, {
              method: 'PATCH',
              body: JSON.stringify({status: 'IN_CONSULT'}),
            }).then(() => loadActiveTab('triage'));
          }}
          onToast={onToast}
        />
      )}

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-navy" />
          Syncing live ward operations…
        </div>
      )}
    </div>
  );
}
