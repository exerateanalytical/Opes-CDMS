import {useMemo, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Pill,
  Plus,
  Receipt,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {
  calculateNews2Score,
  computeAgeYears,
  evaluateDrugAllergySafety,
  evaluateDrugInteractions,
  evaluatePediatricDoseSafety,
} from '../shared/clinical-safety.ts';

export interface OrderBundlePatient {
  mrn: string;
  fullName: string;
  dateOfBirth?: string;
  allergies?: string;
  wardUnit?: string;
  bedLabel?: string;
}

interface LabItem {
  testName: string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT';
  category: 'LAB' | 'RADIOLOGY';
  price: number;
}

interface MedItem {
  medication: string;
  dose: string;
  route: string;
  frequency: string;
  qty: number;
  unitPrice: number;
}

interface ClosedLoopOrderBundleModalProps {
  patient: OrderBundlePatient;
  onClose: () => void;
  onCompleted?: (summary: {bundleCode: string; invoiceNumber: string; labCount: number; medCount: number}) => void;
  onToast: (message: string) => void;
}

const LAB_CATALOG_PRESETS: Array<{name: string; category: 'LAB' | 'RADIOLOGY'; price: number}> = [
  {name: 'Full Blood Count (CBC)', category: 'LAB', price: 6000},
  {name: 'Malaria RDT & Blood Smear', category: 'LAB', price: 3500},
  {name: 'Fasting Blood Glucose', category: 'LAB', price: 2500},
  {name: 'Serum Electrolytes & Creatinine', category: 'LAB', price: 9500},
  {name: 'Liver Function Panel (LFT)', category: 'LAB', price: 11000},
  {name: 'Urinalysis & Microscopy', category: 'LAB', price: 3000},
  {name: 'Chest X-Ray (PA View)', category: 'RADIOLOGY', price: 15000},
  {name: 'Abdominal Ultrasound', category: 'RADIOLOGY', price: 20000},
];

const MED_CATALOG_PRESETS: Array<{name: string; dose: string; route: string; freq: string; price: number}> = [
  {name: 'Amoxicillin 500mg Capsules', dose: '500 mg', route: 'PO', freq: 'TID × 7d', price: 150},
  {name: 'Artemether/Lumefantrine 80/480mg', dose: '1 tab', route: 'PO', freq: 'BID × 3d', price: 1800},
  {name: 'Paracetamol 500mg Tablets', dose: '500 mg', route: 'PO', freq: 'TID PRN', price: 50},
  {name: 'Ceftriaxone 1g IV/IM Vial', dose: '1000 mg', route: 'IV', freq: 'OD', price: 2500},
  {name: 'Ibuprofen 400mg Tablets', dose: '400 mg', route: 'PO', freq: 'TID', price: 75},
  {name: 'Omeprazole 20mg Capsules', dose: '20 mg', route: 'PO', freq: 'OD', price: 150},
  {name: 'Ciprofloxacin 500mg Tablets', dose: '500 mg', route: 'PO', freq: 'BID × 5d', price: 200},
];

export function ClosedLoopOrderBundleModal({
  patient,
  onClose,
  onCompleted,
  onToast,
}: ClosedLoopOrderBundleModalProps) {
  const [consultationFee, setConsultationFee] = useState(5000);
  const [weightKg, setWeightKg] = useState('');
  const [payerType, setPayerType] = useState<
    'CASH' | 'MTN_MOMO' | 'ORANGE_MONEY' | 'CNPS' | 'NHIS' | 'MUTUELLE' | 'PRIVATE_INSURANCE'
  >('CASH');
  const [payerName, setPayerName] = useState('Self-Pay');
  const [coveragePct, setCoveragePct] = useState(0);
  const [labTests, setLabTests] = useState<LabItem[]>([]);
  const [medications, setMedications] = useState<MedItem[]>([]);
  const [customLab, setCustomLab] = useState('');
  const [customMed, setCustomMed] = useState('');
  const [customDose, setCustomDose] = useState('');
  const [safetyOverrideReason, setSafetyOverrideReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultBundle, setResultBundle] = useState<{
    bundleCode: string;
    invoiceNumber: string;
    labCount: number;
    medCount: number;
    subtotal: number;
    patientDue: number;
  } | null>(null);

  // Integrated NEWS2 Vitals Strip
  const [showNews2, setShowNews2] = useState(false);
  const [rr, setRr] = useState('');
  const [spo2, setSpo2] = useState('');
  const [sbp, setSbp] = useState('');
  const [hr, setHr] = useState('');
  const [temp, setTemp] = useState('');
  const [acvpu, setAcvpu] = useState<'A' | 'C' | 'V' | 'P' | 'U'>('A');
  const [suppO2, setSuppO2] = useState(false);
  const [escalatingNews2, setEscalatingNews2] = useState(false);

  const ageYears = useMemo(() => computeAgeYears(patient.dateOfBirth), [patient.dateOfBirth]);
  const numericWeight = weightKg.trim() ? Number(weightKg) : null;

  const liveSafety = useMemo(() => {
    const allergyAlerts = medications
      .map((m) => ({
        medication: m.medication,
        ...evaluateDrugAllergySafety(m.medication, patient.allergies),
      }))
      .filter((a) => a.severity !== 'NONE');

    const interactionAlerts = evaluateDrugInteractions(medications.map((m) => m.medication));

    const pediatricAlerts = medications
      .map((m) =>
        evaluatePediatricDoseSafety({
          medication: m.medication,
          dose: m.dose,
          ageYears,
          weightKg: numericWeight && Number.isFinite(numericWeight) ? numericWeight : null,
        }),
      )
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const hasHigh =
      allergyAlerts.some((a) => a.severity === 'HIGH') ||
      interactionAlerts.some((i) => i.severity === 'HIGH') ||
      pediatricAlerts.some((p) => p.severity === 'HIGH');

    return {allergyAlerts, interactionAlerts, pediatricAlerts, hasHigh};
  }, [medications, patient.allergies, ageYears, numericWeight]);

  const news2 = useMemo(
    () =>
      calculateNews2Score({
        respiratoryRate: rr ? Number(rr) : null,
        spo2: spo2 ? Number(spo2) : null,
        supplementalO2: suppO2,
        systolicBp: sbp ? Number(sbp) : null,
        heartRate: hr ? Number(hr) : null,
        temperatureC: temp ? Number(temp) : null,
        consciousness: acvpu,
      }),
    [rr, spo2, suppO2, sbp, hr, temp, acvpu],
  );

  const subtotal = useMemo(() => {
    const labsSum = labTests.reduce((s, l) => s + Math.max(0, l.price), 0);
    const medsSum = medications.reduce((s, m) => s + Math.max(1, m.qty) * Math.max(0, m.unitPrice), 0);
    return Math.max(0, consultationFee) + labsSum + medsSum;
  }, [consultationFee, labTests, medications]);

  const insuranceCovered = Math.round((subtotal * Math.min(100, Math.max(0, coveragePct))) / 100);
  const patientDue = Math.max(0, subtotal - insuranceCovered);

  const addLabPreset = (preset: {name: string; category: 'LAB' | 'RADIOLOGY'; price: number}) => {
    if (labTests.some((l) => l.testName === preset.name)) return;
    setLabTests((prev) => [...prev, {testName: preset.name, priority: 'ROUTINE', category: preset.category, price: preset.price}]);
  };

  const addCustomLab = () => {
    const clean = customLab.trim();
    if (!clean) return;
    setLabTests((prev) => [...prev, {testName: clean, priority: 'ROUTINE', category: 'LAB', price: 5000}]);
    setCustomLab('');
  };

  const addMedPreset = (preset: {name: string; dose: string; route: string; freq: string; price: number}) => {
    setMedications((prev) => [
      ...prev,
      {medication: preset.name, dose: preset.dose, route: preset.route, frequency: preset.freq, qty: 10, unitPrice: preset.price},
    ]);
  };

  const addCustomMed = () => {
    const clean = customMed.trim();
    if (!clean) return;
    setMedications((prev) => [
      ...prev,
      {medication: clean, dose: customDose.trim() || '500 mg', route: 'PO', frequency: 'BID', qty: 10, unitPrice: 500},
    ]);
    setCustomMed('');
    setCustomDose('');
  };

  const handleEscalateNews2 = async () => {
    setEscalatingNews2(true);
    try {
      const res = await authFetch('/api/v1/clinical-safety/news2', {
        method: 'POST',
        body: JSON.stringify({
          patientMrn: patient.mrn,
          patientName: patient.fullName,
          wardUnit: patient.wardUnit || 'OPD Clinic',
          bedLabel: patient.bedLabel || '',
          respiratoryRate: rr ? Number(rr) : null,
          spo2: spo2 ? Number(spo2) : null,
          supplementalO2: suppO2,
          systolicBp: sbp ? Number(sbp) : null,
          heartRate: hr ? Number(hr) : null,
          temperatureC: temp ? Number(temp) : null,
          consciousness: acvpu,
          autoEscalate: true,
        }),
      });
      if (res.ok) {
        onToast(`NEWS2 score ${news2.totalScore} (${news2.riskLevel}) escalated to ward SBAR board.`);
      } else {
        onToast('Unable to log NEWS2 escalation.');
      }
    } finally {
      setEscalatingNews2(false);
    }
  };

  const handleDispatchBundle = async () => {
    setErrorMsg(null);
    if (liveSafety.hasHigh && !safetyOverrideReason.trim()) {
      setErrorMsg('Resolve high-severity clinical safety alert(s) or enter a documented clinician override reason.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch('/api/v1/clinical-orders/bundle', {
        method: 'POST',
        body: JSON.stringify({
          patientMrn: patient.mrn,
          patientName: patient.fullName,
          wardUnit: patient.wardUnit || 'OPD Clinic',
          dateOfBirth: patient.dateOfBirth || '',
          weightKg: numericWeight && Number.isFinite(numericWeight) ? numericWeight : null,
          allergies: patient.allergies || '',
          payerType,
          payerName: payerName.trim() || (payerType === 'CASH' ? 'Self-Pay' : payerType),
          insuranceCoveragePercent: coveragePct,
          currency: 'XAF',
          consultationFee,
          safetyOverrideReason: safetyOverrideReason.trim() || undefined,
          labTests,
          medications,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        bundleCode?: string;
        invoice?: {invoiceNumber: string; subtotalAmount: number; patientDueAmount: number};
        labs?: unknown[];
        medications?: unknown[];
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to dispatch order bundle.');
        return;
      }
      const summary = {
        bundleCode: data.bundleCode || 'BND',
        invoiceNumber: data.invoice?.invoiceNumber || '',
        labCount: data.labs?.length ?? labTests.length,
        medCount: data.medications?.length ?? medications.length,
      };
      setResultBundle({
        ...summary,
        subtotal: data.invoice?.subtotalAmount ?? subtotal,
        patientDue: data.invoice?.patientDueAmount ?? patientDue,
      });
      onToast(
        `Dispatched ${summary.bundleCode}: ${summary.labCount} Lab, ${summary.medCount} Rx & Invoice ${summary.invoiceNumber}.`,
      );
      onCompleted?.(summary);
    } catch {
      setErrorMsg('Network error dispatching closed-loop order bundle.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-md w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-navy">
              One-Click Closed-Loop Order Bundle · {patient.fullName}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              MRN <span className="font-mono font-semibold">{patient.mrn}</span>
              {ageYears !== null ? ` · Age ${ageYears}y${ageYears < 18 ? ' (Pediatric Guardrails Active)' : ''}` : ''}
              {patient.allergies ? ` · Allergies: ${patient.allergies}` : ' · Allergies: NKDA'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded border border-slate-200 text-slate-600 hover:border-navy inline-flex items-center justify-center cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {resultBundle ? (
            <div className="border border-slate-200 rounded-md p-5 bg-slate-50 space-y-3">
              <div className="flex items-center gap-2 text-navy font-bold text-base">
                <CheckCircle2 className="w-5 h-5 text-slate-700" />
                <span>Closed-Loop Handoff Completed ({resultBundle.bundleCode})</span>
              </div>
              <p className="text-sm text-slate-700">
                Dispatched simultaneously to Laboratory LIS, Pharmacy Dispensing Queue, and Cashier Billing:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-white border border-slate-200 rounded p-3">
                  <div className="text-slate-500 font-semibold">Laboratory / Imaging</div>
                  <div className="text-lg font-bold text-navy mt-1">{resultBundle.labCount} order(s) queued</div>
                </div>
                <div className="bg-white border border-slate-200 rounded p-3">
                  <div className="text-slate-500 font-semibold">Pharmacy eMAR Queue</div>
                  <div className="text-lg font-bold text-navy mt-1">{resultBundle.medCount} prescription(s) queued</div>
                </div>
                <div className="bg-white border border-slate-200 rounded p-3">
                  <div className="text-slate-500 font-semibold">Cashier Invoice {resultBundle.invoiceNumber}</div>
                  <div className="text-lg font-bold text-navy mt-1 tabular-nums">
                    {resultBundle.patientDue.toLocaleString()} XAF due
                  </div>
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* NEWS2 Quick Early Warning Check (Collapsible) */}
              <div className="border border-slate-200 rounded-md p-3.5 bg-slate-50 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-navy">
                    <Activity className="w-4 h-4 text-slate-700" />
                    <span>Bedside Vital Signs &amp; Automatic NEWS2 Escalation</span>
                    {news2.parametersScored > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                          news2.riskLevel === 'HIGH'
                            ? 'bg-rose-50 border-rose-300 text-rose-800'
                            : news2.requiresUrgentEscalation
                              ? 'bg-amber-50 border-amber-300 text-amber-900'
                              : 'bg-white border-slate-300 text-navy'
                        }`}
                      >
                        NEWS2: {news2.totalScore} ({news2.riskLevel})
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNews2((v) => !v)}
                    className="text-xs font-semibold text-navy underline cursor-pointer"
                  >
                    {showNews2 ? 'Hide Vitals' : 'Check NEWS2 Vitals'}
                  </button>
                </div>
                {showNews2 && (
                  <div className="space-y-2.5 pt-1">
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
                      <input type="number" placeholder="RR (/min)" value={rr} onChange={(e) => setRr(e.target.value)} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                      <input type="number" placeholder="SpO2 (%)" value={spo2} onChange={(e) => setSpo2(e.target.value)} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                      <input type="number" placeholder="Sys BP" value={sbp} onChange={(e) => setSbp(e.target.value)} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                      <input type="number" placeholder="HR (bpm)" value={hr} onChange={(e) => setHr(e.target.value)} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                      <input type="number" step="0.1" placeholder="Temp (°C)" value={temp} onChange={(e) => setTemp(e.target.value)} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                      <select value={acvpu} onChange={(e) => setAcvpu(e.target.value as 'A' | 'C' | 'V' | 'P' | 'U')} className="h-8 px-2 rounded border border-slate-300 bg-white">
                        <option value="A">Alert (A)</option>
                        <option value="C">Confusion (C)</option>
                        <option value="V">Voice (V)</option>
                        <option value="P">Pain (P)</option>
                        <option value="U">Unresponsive (U)</option>
                      </select>
                      <label className="inline-flex items-center gap-1.5 px-2 text-xs text-slate-700">
                        <input type="checkbox" checked={suppO2} onChange={(e) => setSuppO2(e.target.checked)} />
                        <span>On O2</span>
                      </label>
                    </div>
                    {news2.parametersScored > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-slate-200 pt-2">
                        <span className="text-slate-700 font-medium">{news2.escalationProtocol}</span>
                        {news2.requiresUrgentEscalation && (
                          <button
                            type="button"
                            disabled={escalatingNews2}
                            onClick={() => void handleEscalateNews2()}
                            className="h-7 px-3 rounded bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-60"
                          >
                            {escalatingNews2 ? 'Escalating…' : 'Trigger Ward SBAR Escalation'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Clinical Safety Alerts Banner (Allergy + Interaction + Pediatric Dose) */}
              {(liveSafety.allergyAlerts.length > 0 ||
                liveSafety.interactionAlerts.length > 0 ||
                liveSafety.pediatricAlerts.length > 0) && (
                <div className="border border-rose-300 bg-rose-50 rounded-md p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-rose-900">
                    <ShieldAlert className="w-4 h-4 text-rose-800 shrink-0" />
                    <span>Clinical Safety Guardrail Alerts</span>
                  </div>
                  {liveSafety.allergyAlerts.map((a, idx) => (
                    <div key={`alg-${idx}`} className="text-xs text-rose-900 font-semibold">
                      [{a.severity} ALLERGY] {a.medication}: {a.reason}
                    </div>
                  ))}
                  {liveSafety.interactionAlerts.map((ix, idx) => (
                    <div key={`int-${idx}`} className="text-xs text-rose-900 font-semibold">
                      [{ix.severity} INTERACTION] {ix.drugA} + {ix.drugB}: {ix.mechanism} — {ix.recommendation}
                    </div>
                  ))}
                  {liveSafety.pediatricAlerts.map((p, idx) => (
                    <div key={`ped-${idx}`} className="text-xs text-amber-950 font-semibold">
                      [{p.severity} PEDIATRIC DOSE] {p.message} ({p.recommendedRange})
                    </div>
                  ))}
                  {liveSafety.hasHigh && (
                    <div className="pt-1">
                      <input
                        type="text"
                        value={safetyOverrideReason}
                        onChange={(e) => setSafetyOverrideReason(e.target.value)}
                        placeholder="Mandatory clinician override rationale (required only if proceeding despite HIGH alert)..."
                        className="w-full h-8 px-2.5 text-xs rounded border border-rose-300 bg-white text-slate-900"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Two-column Lab + Pharmacy pickers */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Lab / Imaging section */}
                <div className="border border-slate-200 rounded-md p-3.5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-navy">
                    <FlaskConical className="w-4 h-4 text-slate-700" />
                    <span>1. Laboratory &amp; Imaging Orders ({labTests.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {LAB_CATALOG_PRESETS.map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => addLabPreset(p)}
                        className="px-2 py-1 text-[11px] font-medium border border-slate-200 rounded bg-slate-50 hover:border-navy text-slate-800 cursor-pointer"
                      >
                        + {p.name}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={customLab}
                      onChange={(e) => setCustomLab(e.target.value)}
                      placeholder="Custom lab/imaging test..."
                      className="flex-1 h-8 px-2.5 text-xs rounded border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={addCustomLab}
                      className="h-8 px-2.5 rounded border border-slate-300 text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                  {labTests.length > 0 && (
                    <div className="space-y-1.5">
                      {labTests.map((l, idx) => (
                        <div key={`${l.testName}-${idx}`} className="flex items-center gap-2 text-xs border border-slate-200 rounded px-2.5 py-1.5">
                          <span className="flex-1 font-medium text-navy truncate">{l.testName}</span>
                          <select
                            value={l.priority}
                            onChange={(e) =>
                              setLabTests((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? {...row, priority: e.target.value as LabItem['priority']} : row,
                                ),
                              )
                            }
                            className="h-7 px-1.5 rounded border border-slate-200 text-[11px] bg-white"
                          >
                            <option value="ROUTINE">Routine</option>
                            <option value="URGENT">Urgent</option>
                            <option value="STAT">STAT</option>
                          </select>
                          <input
                            type="number"
                            value={l.price}
                            onChange={(e) =>
                              setLabTests((prev) =>
                                prev.map((row, i) => (i === idx ? {...row, price: Number(e.target.value) || 0} : row)),
                              )
                            }
                            className="w-20 h-7 px-1.5 rounded border border-slate-200 text-[11px] font-mono text-right"
                          />
                          <button
                            type="button"
                            onClick={() => setLabTests((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-slate-500 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Pharmacy section */}
                <div className="border border-slate-200 rounded-md p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-navy">
                      <Pill className="w-4 h-4 text-slate-700" />
                      <span>2. Pharmacy Prescriptions ({medications.length})</span>
                    </div>
                    <input
                      type="number"
                      step="0.1"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      placeholder="Weight (kg)"
                      className="w-24 h-7 px-2 text-[11px] rounded border border-slate-300"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {MED_CATALOG_PRESETS.map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => addMedPreset(p)}
                        className="px-2 py-1 text-[11px] font-medium border border-slate-200 rounded bg-slate-50 hover:border-navy text-slate-800 cursor-pointer"
                      >
                        + {p.name}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-12 gap-1.5">
                    <input
                      type="text"
                      value={customMed}
                      onChange={(e) => setCustomMed(e.target.value)}
                      placeholder="Medication name..."
                      className="col-span-6 h-8 px-2.5 text-xs rounded border border-slate-300"
                    />
                    <input
                      type="text"
                      value={customDose}
                      onChange={(e) => setCustomDose(e.target.value)}
                      placeholder="Dose (e.g. 500 mg)"
                      className="col-span-4 h-8 px-2.5 text-xs rounded border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={addCustomMed}
                      className="col-span-2 h-8 rounded border border-slate-300 text-xs font-semibold text-navy hover:border-navy cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                  {medications.length > 0 && (
                    <div className="space-y-1.5">
                      {medications.map((m, idx) => (
                        <div key={`${m.medication}-${idx}`} className="flex items-center gap-1.5 text-xs border border-slate-200 rounded px-2 py-1.5">
                          <span className="flex-1 font-medium text-navy truncate">{m.medication}</span>
                          <input
                            type="text"
                            value={m.dose}
                            onChange={(e) =>
                              setMedications((prev) =>
                                prev.map((row, i) => (i === idx ? {...row, dose: e.target.value} : row)),
                              )
                            }
                            className="w-20 h-7 px-1.5 rounded border border-slate-200 text-[11px]"
                          />
                          <input
                            type="number"
                            min={1}
                            value={m.qty}
                            onChange={(e) =>
                              setMedications((prev) =>
                                prev.map((row, i) => (i === idx ? {...row, qty: Math.max(1, Number(e.target.value) || 1)} : row)),
                              )
                            }
                            className="w-14 h-7 px-1.5 rounded border border-slate-200 text-[11px] font-mono text-right"
                            title="Quantity"
                          />
                          <button
                            type="button"
                            onClick={() => setMedications((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-slate-500 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Cashier Invoice & Insurance Co-Pay Strip */}
              <div className="border border-slate-200 rounded-md p-3.5 bg-slate-50 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-navy">
                  <Receipt className="w-4 h-4 text-slate-700" />
                  <span>3. Automatic Cashier Invoice &amp; Payer Split</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-600">Consultation Fee (XAF)</span>
                    <input
                      type="number"
                      min={0}
                      value={consultationFee}
                      onChange={(e) => setConsultationFee(Number(e.target.value) || 0)}
                      className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-600">Payer Channel</span>
                    <select
                      value={payerType}
                      onChange={(e) => {
                        const v = e.target.value as typeof payerType;
                        setPayerType(v);
                        if (v === 'CASH') {
                          setPayerName('Self-Pay');
                          setCoveragePct(0);
                        } else if (v === 'MTN_MOMO') {
                          setPayerName('MTN Mobile Money');
                          setCoveragePct(0);
                        } else if (v === 'ORANGE_MONEY') {
                          setPayerName('Orange Money');
                          setCoveragePct(0);
                        } else {
                          setPayerName(v);
                          if (coveragePct === 0) setCoveragePct(80);
                        }
                      }}
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                    >
                      <option value="CASH">Cash (Self-Pay)</option>
                      <option value="MTN_MOMO">MTN Mobile Money</option>
                      <option value="ORANGE_MONEY">Orange Money</option>
                      <option value="CNPS">CNPS</option>
                      <option value="NHIS">NHIS</option>
                      <option value="MUTUELLE">Mutuelle de Santé</option>
                      <option value="PRIVATE_INSURANCE">Private Insurance / HMO</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-600">Payer / Insurer Name</span>
                    <input
                      type="text"
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                      className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-600">Insurance Coverage %</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={coveragePct}
                      onChange={(e) => setCoveragePct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                      className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white font-mono"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs">
                  <div className="flex flex-wrap items-center gap-4 tabular-nums">
                    <span className="text-slate-600">
                      Subtotal: <strong className="text-navy">{subtotal.toLocaleString()} XAF</strong>
                    </span>
                    <span className="text-slate-600">
                      Insurer Share: <strong className="text-navy">{insuranceCovered.toLocaleString()} XAF</strong>
                    </span>
                    <span className="text-slate-600">
                      Patient Due: <strong className="text-navy">{patientDue.toLocaleString()} XAF</strong>
                    </span>
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {!resultBundle && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-600">
              Creates Lab orders, Pharmacy dispensing queue entries, and Cashier invoice in one step.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDispatchBundle()}
                className="h-9 px-4 rounded-md bg-navy hover:bg-navy-hover text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Dispatching Bundle…' : 'Dispatch Lab + Rx + Invoice'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
