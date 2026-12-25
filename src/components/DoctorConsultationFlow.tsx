import {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Download,
  FileCheck2,
  FlaskConical,
  HeartPulse,
  Link2,
  Loader2,
  Pill,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Scan,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {apiFetch} from '../lib/api.ts';
import {canFinalizeDocument} from '../shared/permissions.ts';
import type {HospitalBranding, PatientRecord, UserProfile} from '../shared/types.ts';
import {BedsideVoiceBar} from './BedsideVoiceBar.tsx';

export interface ConsultationDraftOrder {
  id: string;
  orderType: 'PHARMACY' | 'LAB' | 'IMAGING';
  itemName: string;
  dosageOrSpecimen: string;
  clinicalIndication: string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT';
}

interface ConsultationDraftState {
  patientMrn: string;
  patientName: string;
  patientDob: string;
  departmentCode: string;
  encounterNumber: string;
  chiefComplaint: string;
  subjective: string;
  objective: string;
  assessment: string;
  diagnosisCode: string;
  plan: string;
  followUp: string;
  vitals: {
    bp: string;
    hr: string;
    rr: string;
    temp: string;
    spo2: string;
    weight: string;
    height: string;
    pain: string;
  };
  orders: ConsultationDraftOrder[];
}

const DRAFT_STORAGE_KEY = 'opes_doctor_consult_draft_v1';

const EMPTY_DRAFT: ConsultationDraftState = {
  patientMrn: '',
  patientName: '',
  patientDob: '',
  departmentCode: 'IM',
  encounterNumber: '',
  chiefComplaint: '',
  subjective: '',
  objective: '',
  assessment: '',
  diagnosisCode: '',
  plan: '',
  followUp: '',
  vitals: {bp: '', hr: '', rr: '', temp: '', spo2: '', weight: '', height: '', pain: ''},
  orders: [],
};

interface DoctorConsultationFlowProps {
  currentUser: UserProfile | null;
  patients: PatientRecord[];
  branding?: HospitalBranding;
  activeTenantId?: number | null;
  initialPatient?: PatientRecord | null;
  onSaved?: (docId: number) => void;
  onOpenPatients?: () => void;
}

export function DoctorConsultationFlow({
  currentUser,
  patients,
  branding,
  activeTenantId,
  initialPatient,
  onSaved,
  onOpenPatients,
}: DoctorConsultationFlowProps) {
  const {t, primaryLang} = useLanguage();
  const [step, setStep] = useState<number>(0);
  const [draft, setDraft] = useState<ConsultationDraftState>(() => {
    try {
      const saved = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<ConsultationDraftState>;
        return {
          ...EMPTY_DRAFT,
          ...parsed,
          vitals: {...EMPTY_DRAFT.vitals, ...(parsed.vitals ?? {})},
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        };
      }
    } catch {
      // Ignore corrupt local draft
    }
    return EMPTY_DRAFT;
  });
  const [patientQuery, setPatientQuery] = useState('');
  const [activeSoapField, setActiveSoapField] = useState<
    'chiefComplaint' | 'subjective' | 'objective' | 'assessment' | 'plan' | 'followUp'
  >('subjective');
  const [bedsideMode, setBedsideMode] = useState(false);

  // Order inline creator state
  const [orderType, setOrderType] = useState<'PHARMACY' | 'LAB' | 'IMAGING'>('PHARMACY');
  const [orderItem, setOrderItem] = useState('');
  const [orderDose, setOrderDose] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [orderPriority, setOrderPriority] = useState<'ROUTINE' | 'URGENT' | 'STAT'>('ROUTINE');

  // Step 5 save/download controls
  const [saveToPlatform, setSaveToPlatform] = useState(true);
  const [finalizeOnSave, setFinalizeOnSave] = useState(true);
  const [pushToHealthId, setPushToHealthId] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<{
    docId: number;
    uid: string;
    status: string;
    ordersCount: number;
    healthNetwork?: {queued: boolean; reason?: string; syncUid?: string; status?: string};
  } | null>(null);

  const canFinalize = canFinalizeDocument(currentUser?.role);

  useEffect(() => {
    if (initialPatient) {
      setDraft((prev) => ({
        ...prev,
        patientMrn: initialPatient.mrn,
        patientName: initialPatient.fullName,
        patientDob: initialPatient.dateOfBirth || '',
      }));
    }
  }, [initialPatient]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage quota errors
    }
  }, [draft]);

  const selectedPatient = useMemo(
    () =>
      draft.patientMrn
        ? patients.find((p) => p.mrn.toUpperCase() === draft.patientMrn.toUpperCase()) ?? null
        : null,
    [patients, draft.patientMrn],
  );

  const matchingPatients = useMemo(() => {
    const q = patientQuery.trim().toLowerCase();
    if (!q) return patients.slice(0, 8);
    return patients
      .filter(
        (p) =>
          p.fullName.toLowerCase().includes(q) ||
          p.mrn.toLowerCase().includes(q) ||
          (p.opesHealthId && p.opesHealthId.toLowerCase().includes(q)),
      )
      .slice(0, 8);
  }, [patients, patientQuery]);

  const abnormalVitals = useMemo(() => {
    const flags: string[] = [];
    const spo2 = Number(draft.vitals.spo2);
    if (draft.vitals.spo2 && !Number.isNaN(spo2) && spo2 < 94) flags.push(`SpO2 ${spo2}%`);
    const temp = Number(draft.vitals.temp);
    if (draft.vitals.temp && !Number.isNaN(temp) && (temp >= 38 || temp < 35.5)) flags.push(`Temp ${temp}°C`);
    const hr = Number(draft.vitals.hr);
    if (draft.vitals.hr && !Number.isNaN(hr) && (hr > 100 || hr < 50)) flags.push(`HR ${hr} bpm`);
    const rr = Number(draft.vitals.rr);
    if (draft.vitals.rr && !Number.isNaN(rr) && (rr > 22 || rr < 10)) flags.push(`RR ${rr}/min`);
    return flags;
  }, [draft.vitals]);

  const steps = [
    {id: 'patient', label: t('docflow.stepPatient'), icon: UserCheck},
    {id: 'vitals', label: t('docflow.stepVitals'), icon: HeartPulse},
    {id: 'soap', label: t('docflow.stepSoap'), icon: Stethoscope},
    {id: 'orders', label: t('docflow.stepOrders'), icon: ClipboardList},
    {id: 'review', label: t('docflow.stepReview'), icon: FileCheck2},
  ];

  const handleSelectPatient = (p: PatientRecord) => {
    setDraft((prev) => ({
      ...prev,
      patientMrn: p.mrn,
      patientName: p.fullName,
      patientDob: p.dateOfBirth || '',
    }));
    setPatientQuery('');
    setSavedResult(null);
  };

  const handleVoiceAppend = (transcript: string) => {
    const clean = transcript.trim();
    if (!clean) return;
    setDraft((prev) => {
      const current = prev[activeSoapField];
      return {
        ...prev,
        [activeSoapField]: current ? `${current}\n${clean}` : clean,
      };
    });
  };

  const handleAddOrder = () => {
    const name = orderItem.trim();
    if (!name) return;
    setDraft((prev) => ({
      ...prev,
      orders: [
        ...prev.orders,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          orderType,
          itemName: name,
          dosageOrSpecimen: orderDose.trim(),
          clinicalIndication: orderNote.trim() || prev.assessment || prev.chiefComplaint,
          priority: orderPriority,
        },
      ],
    }));
    setOrderItem('');
    setOrderDose('');
    setOrderNote('');
  };

  const handleRemoveOrder = (id: string) => {
    setDraft((prev) => ({...prev, orders: prev.orders.filter((o) => o.id !== id)}));
  };

  const handleClearDraft = () => {
    setDraft(EMPTY_DRAFT);
    setStep(0);
    setError(null);
    setNotice(null);
    setSavedResult(null);
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleDownloadPdf = async () => {
    setExportingPdf(true);
    setError(null);
    try {
      const {jsPDF} = await import('jspdf');
      const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
      const margin = 16;
      const pageW = 210;
      const contentW = pageW - margin * 2;
      let y = 18;

      const hospitalTitle = branding?.hospitalName || 'OPES CDMS';
      doc.setFillColor(15, 41, 66);
      doc.rect(0, 0, pageW, 24, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(hospitalTitle, margin, 11);
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'normal');
      doc.text('CLINICAL CONSULTATION & DOCTOR NOTE', margin, 17);
      if (branding?.phone || branding?.email) {
        doc.text([branding?.phone, branding?.email].filter(Boolean).join('  |  '), pageW - margin, 17, {
          align: 'right',
        });
      }

      y = 32;
      doc.setTextColor(15, 41, 66);
      doc.setFontSize(10.5);
      doc.setFont('helvetica', 'bold');
      doc.text(`Patient: ${draft.patientName || 'Walk-in Patient'}`, margin, y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text(
        `MRN: ${draft.patientMrn || 'N/A'}   |   DOB: ${draft.patientDob || 'N/A'}   |   Date: ${new Date().toLocaleDateString()}`,
        margin,
        y + 5.5,
      );
      if (selectedPatient?.opesHealthId) {
        doc.text(`OPES Health ID: ${selectedPatient.opesHealthId}`, margin, y + 10.5);
        y += 5;
      }
      if (selectedPatient?.allergies) {
        doc.setTextColor(153, 27, 27);
        doc.setFont('helvetica', 'bold');
        doc.text(`Allergies: ${selectedPatient.allergies}`, margin, y + 10.5);
        doc.setTextColor(15, 41, 66);
        y += 5;
      }
      y += 12;
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y, pageW - margin, y);
      y += 7;

      const vitalsLine = [
        draft.vitals.bp ? `BP: ${draft.vitals.bp}` : '',
        draft.vitals.hr ? `HR: ${draft.vitals.hr} bpm` : '',
        draft.vitals.rr ? `RR: ${draft.vitals.rr}/min` : '',
        draft.vitals.temp ? `Temp: ${draft.vitals.temp} C` : '',
        draft.vitals.spo2 ? `SpO2: ${draft.vitals.spo2}%` : '',
        draft.vitals.weight ? `Wt: ${draft.vitals.weight} kg` : '',
        draft.vitals.height ? `Ht: ${draft.vitals.height} cm` : '',
        draft.vitals.pain ? `Pain: ${draft.vitals.pain}/10` : '',
      ]
        .filter(Boolean)
        .join('   |   ');

      const writeSection = (heading: string, body: string) => {
        if (!body.trim()) return;
        if (y > 265) {
          doc.addPage();
          y = 18;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(13, 122, 110);
        doc.text(heading.toUpperCase(), margin, y);
        y += 4.5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(30, 41, 59);
        const lines = doc.splitTextToSize(body.trim(), contentW) as string[];
        doc.text(lines, margin, y);
        y += lines.length * 4.6 + 4.5;
      };

      writeSection('Vital Signs', vitalsLine);
      writeSection('Chief Complaint', draft.chiefComplaint);
      writeSection('Subjective / History', draft.subjective);
      writeSection('Objective / Examination', draft.objective);
      writeSection(
        'Assessment / Diagnosis',
        [draft.diagnosisCode ? `[${draft.diagnosisCode}]` : '', draft.assessment].filter(Boolean).join(' '),
      );
      writeSection('Care Plan', draft.plan);
      writeSection('Follow-up Instructions', draft.followUp);

      if (draft.orders.length > 0) {
        const orderLines = draft.orders.map(
          (o, idx) =>
            `${idx + 1}. [${o.orderType} · ${o.priority}] ${o.itemName}${o.dosageOrSpecimen ? ` — ${o.dosageOrSpecimen}` : ''}${o.clinicalIndication ? ` (${o.clinicalIndication})` : ''}`,
        );
        writeSection('Prescriptions & Clinical Orders', orderLines.join('\n'));
      }

      y = Math.max(y + 8, 255);
      if (y > 272) {
        doc.addPage();
        y = 250;
      }
      doc.setDrawColor(203, 213, 225);
      doc.line(margin, y, margin + 75, y);
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Signed by: ${currentUser?.displayName || 'Attending Clinician'}`,
        margin,
        y + 5,
      );
      doc.text(`Generated: ${new Date().toLocaleString()}`, pageW - margin, y + 5, {align: 'right'});

      const safeName = (draft.patientName || 'consultation')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 32);
      doc.save(`doctor-note-${safeName}.pdf`);
      setNotice(
        saveToPlatform
          ? t('docflow.downloadedReadySave')
          : t('docflow.downloadedLocalOnly'),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSaveToPlatform = async () => {
    if (!draft.patientName.trim()) {
      setError(t('docflow.patientRequired'));
      setStep(0);
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const headers: Record<string, string> = {};
      if (activeTenantId && activeTenantId > 0) {
        headers['X-OPES-Tenant-Id'] = String(activeTenantId);
      }
      const data = await apiFetch<{
        error?: string;
        document?: {id: number; uid: string; status: string};
        orders?: unknown[];
        healthNetwork?: {queued: boolean; reason?: string; syncUid?: string; status?: string};
      }>('/api/v1/doctor/consultations', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          patientMrn: draft.patientMrn,
          patientName: draft.patientName,
          patientDob: draft.patientDob,
          departmentCode: draft.departmentCode,
          encounterNumber: draft.encounterNumber,
          chiefComplaint: draft.chiefComplaint,
          subjective: draft.subjective,
          objective: draft.objective,
          assessment: draft.assessment,
          diagnosisCode: draft.diagnosisCode,
          plan: draft.plan,
          followUp: draft.followUp,
          vitals: draft.vitals,
          orders: draft.orders.map(({orderType: ot, itemName, dosageOrSpecimen, clinicalIndication, priority}) => ({
            orderType: ot,
            itemName,
            dosageOrSpecimen,
            clinicalIndication,
            priority,
          })),
          finalize: Boolean(finalizeOnSave && canFinalize),
          pushToHealthId: Boolean(pushToHealthId),
        }),
      });
      if (!data.document) {
        throw new Error(data.error || 'Failed to save consultation.');
      }
      setSavedResult({
        docId: data.document.id,
        uid: data.document.uid,
        status: data.document.status,
        ordersCount: Array.isArray(data.orders) ? data.orders.length : 0,
        healthNetwork: data.healthNetwork,
      });
      try {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Ignore
      }
      setNotice(
        data.healthNetwork?.queued
          ? t('docflow.savedAndPushed')
          : t('docflow.savedSuccess'),
      );
      if (onSaved) onSaved(data.document.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save consultation.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadThenOptionallySave = async () => {
    await handleDownloadPdf();
    if (saveToPlatform) {
      await handleSaveToPlatform();
    }
  };

  const hasHealthIdConsent = Boolean(selectedPatient?.opesHealthId && selectedPatient?.healthIdConsent);

  return (
    <div className={`space-y-5 ${bedsideMode ? 'text-[16px]' : ''}`}>
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F2942] tracking-tight">{t('docflow.title')}</h2>
          <p className="text-[14.5px] text-slate-600 mt-1">{t('docflow.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleClearDraft}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md border border-slate-300 bg-white text-[14px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {t('docflow.newConsult')}
          </button>
        </div>
      </div>

      {/* Patient Safety Banner (always visible once a patient name is set) */}
      {(selectedPatient || draft.patientName) && (
        <div className="bg-white border border-slate-200 rounded-md px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[14px]">
            <span className="font-bold text-[#0F2942]">{draft.patientName}</span>
            {draft.patientMrn && (
              <span dir="ltr" className="font-mono text-slate-600 tabular-nums">
                {draft.patientMrn}
              </span>
            )}
            {selectedPatient?.bloodGroup && (
              <span className="font-semibold text-slate-700">
                {t('docflow.bloodGroup')}: <span dir="ltr">{selectedPatient.bloodGroup}</span>
              </span>
            )}
            {selectedPatient?.allergies ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {t('docflow.allergies')}: {selectedPatient.allergies}
              </span>
            ) : (
              <span className="text-slate-500">{t('docflow.noKnownAllergies')}</span>
            )}
          </div>
          <div className="flex items-center gap-2 text-[13px]">
            {hasHealthIdConsent ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0D7A6E]">
                <Link2 className="w-3.5 h-3.5" />
                <span dir="ltr">{selectedPatient?.opesHealthId}</span>
              </span>
            ) : selectedPatient?.opesHealthId ? (
              <span className="text-amber-700 font-medium">{t('docflow.consentPending')}</span>
            ) : (
              <span className="text-slate-500">{t('docflow.noHealthId')}</span>
            )}
          </div>
        </div>
      )}

      {/* Flat Step Progress Bar */}
      <div className="bg-white border border-slate-200 rounded-md p-2 grid grid-cols-2 sm:grid-cols-5 gap-1.5">
        {steps.map((s, idx) => {
          const Icon = s.icon;
          const active = idx === step;
          const done = idx < step;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(idx)}
              className={`flex items-center gap-2 px-3 py-2.5 rounded-md text-start text-[13.5px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F2942] text-white'
                  : done
                    ? 'bg-[#F0FDFA] text-[#0D7A6E] hover:bg-[#CCFBF1]'
                    : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="tabular-nums font-bold shrink-0">{idx + 1}.</span>
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{s.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-3 text-[14px] text-[#0D7A6E] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Step Content */}
      <div className="bg-white border border-slate-200 rounded-md p-5 sm:p-6 space-y-5">
        {step === 0 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-base font-bold text-[#0F2942]">{t('docflow.selectPatientTitle')}</h3>
              <p className="text-[14px] text-slate-600 mt-0.5">{t('docflow.selectPatientHint')}</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-[13.5px] font-semibold text-slate-700">{t('docflow.searchRegistry')}</span>
                  <input
                    type="text"
                    value={patientQuery}
                    onChange={(e) => setPatientQuery(e.target.value)}
                    placeholder={t('docflow.searchPlaceholder')}
                    className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-[14.5px] text-slate-900 focus:border-[#0F2942] focus:outline-none"
                  />
                </label>
                <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {matchingPatients.length === 0 ? (
                    <div className="p-4 text-[14px] text-slate-500 flex items-center justify-between gap-2">
                      <span>{t('docflow.noMatchingPatient')}</span>
                      {onOpenPatients && (
                        <button
                          type="button"
                          onClick={onOpenPatients}
                          className="text-[#0D7A6E] font-semibold hover:underline cursor-pointer"
                        >
                          {t('docflow.managePatients')}
                        </button>
                      )}
                    </div>
                  ) : (
                    matchingPatients.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectPatient(p)}
                        className={`w-full text-start px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer ${
                          draft.patientMrn.toUpperCase() === p.mrn.toUpperCase() ? 'bg-[#F0FDFA]' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[14.5px] text-[#0F2942] truncate">{p.fullName}</div>
                          <div className="text-[13px] text-slate-500 flex flex-wrap items-center gap-2">
                            <span dir="ltr" className="font-mono tabular-nums">
                              {p.mrn}
                            </span>
                            {p.allergies && <span className="text-red-700 font-medium">{p.allergies}</span>}
                          </div>
                        </div>
                        {p.opesHealthId && (
                          <span dir="ltr" className="text-[12.5px] font-mono text-[#0D7A6E] shrink-0">
                            {p.opesHealthId}
                          </span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 content-start">
                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="text-[13.5px] font-semibold text-slate-700">{t('docflow.patientName')} *</span>
                  <input
                    type="text"
                    value={draft.patientName}
                    onChange={(e) => setDraft((prev) => ({...prev, patientName: e.target.value}))}
                    className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-[14.5px] focus:border-[#0F2942] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[13.5px] font-semibold text-slate-700">MRN</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.patientMrn}
                    onChange={(e) => setDraft((prev) => ({...prev, patientMrn: e.target.value.toUpperCase()}))}
                    className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 font-mono text-[14.5px] focus:border-[#0F2942] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[13.5px] font-semibold text-slate-700">{t('docflow.dob')}</span>
                  <input
                    type="date"
                    dir="ltr"
                    value={draft.patientDob}
                    onChange={(e) => setDraft((prev) => ({...prev, patientDob: e.target.value}))}
                    className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-[14.5px] focus:border-[#0F2942] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[13.5px] font-semibold text-slate-700">{t('docflow.department')}</span>
                  <select
                    value={draft.departmentCode}
                    onChange={(e) => setDraft((prev) => ({...prev, departmentCode: e.target.value}))}
                    className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-[14.5px] focus:border-[#0F2942] focus:outline-none"
                  >
                    <option value="IM">Internal Medicine (IM)</option>
                    <option value="ER">Emergency (ER)</option>
                    <option value="PED">Pediatrics (PED)</option>
                    <option value="OB">OB/GYN (OB)</option>
                    <option value="SURG">Surgery (SURG)</option>
                    <option value="CARD">Cardiology (CARD)</option>
                    <option value="OPD">Outpatient (OPD)</option>
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[13.5px] font-semibold text-slate-700">{t('docflow.encounterNo')}</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.encounterNumber}
                    onChange={(e) => setDraft((prev) => ({...prev, encounterNumber: e.target.value}))}
                    placeholder="OPD-2026-001"
                    className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 font-mono text-[14.5px] focus:border-[#0F2942] focus:outline-none"
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#0F2942]">{t('docflow.stepVitals')}</h3>
                <p className="text-[14px] text-slate-600 mt-0.5">{t('docflow.vitalsHint')}</p>
              </div>
              {abnormalVitals.length > 0 && (
                <div className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span dir="ltr">{abnormalVitals.join(' · ')}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                {key: 'bp', label: 'BP (mmHg)', placeholder: '120/80'},
                {key: 'hr', label: 'HR (bpm)', placeholder: '72'},
                {key: 'rr', label: 'RR (/min)', placeholder: '16'},
                {key: 'temp', label: 'Temp (°C)', placeholder: '36.8'},
                {key: 'spo2', label: 'SpO2 (%)', placeholder: '98'},
                {key: 'pain', label: 'Pain (0-10)', placeholder: '0'},
                {key: 'weight', label: 'Weight (kg)', placeholder: '70'},
                {key: 'height', label: 'Height (cm)', placeholder: '172'},
              ].map((vf) => (
                <label key={vf.key} className="block space-y-1.5">
                  <span className="text-[13.5px] font-semibold text-slate-700">{vf.label}</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.vitals[vf.key as keyof typeof draft.vitals]}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        vitals: {...prev.vitals, [vf.key]: e.target.value},
                      }))
                    }
                    placeholder={vf.placeholder}
                    className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-[15px] tabular-nums focus:border-[#0F2942] focus:outline-none"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0F2942]">{t('docflow.stepSoap')}</h3>
                <p className="text-[14px] text-slate-600 mt-0.5">{t('docflow.soapHint')}</p>
              </div>
              <BedsideVoiceBar
                primaryLang={primaryLang}
                bedsideMode={bedsideMode}
                onToggleBedsideMode={() => setBedsideMode((v) => !v)}
                onTranscriptCommit={handleVoiceAppend}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block space-y-1.5 md:col-span-2">
                <span className="text-[13.5px] font-semibold text-slate-700">{t('docflow.chiefComplaint')}</span>
                <input
                  type="text"
                  value={draft.chiefComplaint}
                  onFocus={() => setActiveSoapField('chiefComplaint')}
                  onChange={(e) => setDraft((prev) => ({...prev, chiefComplaint: e.target.value}))}
                  placeholder={t('docflow.chiefComplaintPlaceholder')}
                  className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-[14.5px] focus:border-[#0F2942] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[13.5px] font-semibold text-slate-700">{t('docflow.subjective')}</span>
                <textarea
                  rows={4}
                  value={draft.subjective}
                  onFocus={() => setActiveSoapField('subjective')}
                  onChange={(e) => setDraft((prev) => ({...prev, subjective: e.target.value}))}
                  className="w-full rounded-md border border-slate-300 bg-white p-3 text-[14.5px] focus:border-[#0F2942] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[13.5px] font-semibold text-slate-700">{t('docflow.objective')}</span>
                <textarea
                  rows={4}
                  value={draft.objective}
                  onFocus={() => setActiveSoapField('objective')}
                  onChange={(e) => setDraft((prev) => ({...prev, objective: e.target.value}))}
                  className="w-full rounded-md border border-slate-300 bg-white p-3 text-[14.5px] focus:border-[#0F2942] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[13.5px] font-semibold text-slate-700">{t('docflow.assessment')}</span>
                <textarea
                  rows={3}
                  value={draft.assessment}
                  onFocus={() => setActiveSoapField('assessment')}
                  onChange={(e) => setDraft((prev) => ({...prev, assessment: e.target.value}))}
                  className="w-full rounded-md border border-slate-300 bg-white p-3 text-[14.5px] focus:border-[#0F2942] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[13.5px] font-semibold text-slate-700">ICD-10 / Code</span>
                <input
                  type="text"
                  dir="ltr"
                  value={draft.diagnosisCode}
                  onChange={(e) => setDraft((prev) => ({...prev, diagnosisCode: e.target.value.toUpperCase()}))}
                  placeholder="J06.9"
                  className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 font-mono text-[14.5px] focus:border-[#0F2942] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5 md:col-span-2">
                <span className="text-[13.5px] font-semibold text-slate-700">{t('docflow.plan')}</span>
                <textarea
                  rows={4}
                  value={draft.plan}
                  onFocus={() => setActiveSoapField('plan')}
                  onChange={(e) => setDraft((prev) => ({...prev, plan: e.target.value}))}
                  className="w-full rounded-md border border-slate-300 bg-white p-3 text-[14.5px] focus:border-[#0F2942] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5 md:col-span-2">
                <span className="text-[13.5px] font-semibold text-slate-700">{t('docflow.followUp')}</span>
                <input
                  type="text"
                  value={draft.followUp}
                  onFocus={() => setActiveSoapField('followUp')}
                  onChange={(e) => setDraft((prev) => ({...prev, followUp: e.target.value}))}
                  className="w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-[14.5px] focus:border-[#0F2942] focus:outline-none"
                />
              </label>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#0F2942]">{t('docflow.stepOrders')}</h3>
              <p className="text-[14px] text-slate-600 mt-0.5">{t('docflow.ordersHint')}</p>
            </div>

            <div className="border border-slate-200 rounded-md p-4 bg-slate-50 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <label className="block space-y-1 md:col-span-2">
                <span className="text-[13px] font-semibold text-slate-700">{t('docflow.orderType')}</span>
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as 'PHARMACY' | 'LAB' | 'IMAGING')}
                  className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-[14px]"
                >
                  <option value="PHARMACY">{t('ord.pharmacy')}</option>
                  <option value="LAB">{t('ord.lab')}</option>
                  <option value="IMAGING">{t('ord.imaging')}</option>
                </select>
              </label>
              <label className="block space-y-1 md:col-span-4">
                <span className="text-[13px] font-semibold text-slate-700">{t('docflow.orderItem')}</span>
                <input
                  type="text"
                  value={orderItem}
                  onChange={(e) => setOrderItem(e.target.value)}
                  placeholder={orderType === 'PHARMACY' ? 'Amoxicillin 500mg' : orderType === 'LAB' ? 'CBC / Malaria RDT' : 'Chest X-Ray PA'}
                  className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-[14px]"
                />
              </label>
              <label className="block space-y-1 md:col-span-2">
                <span className="text-[13px] font-semibold text-slate-700">{t('docflow.dosageSpecimen')}</span>
                <input
                  type="text"
                  value={orderDose}
                  onChange={(e) => setOrderDose(e.target.value)}
                  placeholder={orderType === 'PHARMACY' ? 'TID x 7d' : 'Blood / PA'}
                  className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-[14px]"
                />
              </label>
              <label className="block space-y-1 md:col-span-2">
                <span className="text-[13px] font-semibold text-slate-700">{t('docflow.priority')}</span>
                <select
                  value={orderPriority}
                  onChange={(e) => setOrderPriority(e.target.value as 'ROUTINE' | 'URGENT' | 'STAT')}
                  className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-[14px]"
                >
                  <option value="ROUTINE">{t('ord.priorityRoutine')}</option>
                  <option value="URGENT">{t('ord.priorityUrgent')}</option>
                  <option value="STAT">{t('ord.priorityStat')}</option>
                </select>
              </label>
              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={handleAddOrder}
                  className="w-full inline-flex items-center justify-center gap-1.5 h-10 rounded-md bg-[#0D7A6E] text-white text-[14px] font-semibold hover:bg-[#0B665C] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {t('docflow.addOrder')}
                </button>
              </div>
            </div>

            <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
              {draft.orders.length === 0 ? (
                <div className="p-6 text-center text-[14px] text-slate-500">{t('docflow.noOrdersYet')}</div>
              ) : (
                draft.orders.map((ord) => {
                  const Icon = ord.orderType === 'PHARMACY' ? Pill : ord.orderType === 'LAB' ? FlaskConical : Scan;
                  return (
                    <div key={ord.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <Icon className="w-4 h-4 text-[#0D7A6E] mt-1 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-[14.5px] text-[#0F2942]">
                            {ord.itemName}{' '}
                            {ord.dosageOrSpecimen && (
                              <span className="font-normal text-slate-600">— {ord.dosageOrSpecimen}</span>
                            )}
                          </div>
                          <div className="text-[13px] text-slate-500">
                            {ord.orderType === 'PHARMACY'
                              ? t('ord.pharmacy')
                              : ord.orderType === 'LAB'
                                ? t('ord.lab')
                                : t('ord.imaging')}{' '}
                            · {ord.priority}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveOrder(ord.id)}
                        className="h-9 px-2.5 rounded-md border border-slate-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        aria-label={t('docflow.removeOrder')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-base font-bold text-[#0F2942]">{t('docflow.reviewTitle')}</h3>
              <p className="text-[14px] text-slate-600 mt-0.5">{t('docflow.reviewHint')}</p>
            </div>

            {/* Printable Summary Card */}
            <div className="border border-slate-200 rounded-md p-5 bg-[#F8FAFC] space-y-3 text-[14.5px]">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <div className="font-bold text-[#0F2942] text-base">{draft.patientName || '—'}</div>
                  <div className="text-[13.5px] text-slate-600">
                    MRN: <span dir="ltr" className="font-mono">{draft.patientMrn || 'N/A'}</span> · Dept: {draft.departmentCode}
                  </div>
                </div>
                {draft.diagnosisCode && (
                  <span dir="ltr" className="font-mono font-semibold text-[#0D7A6E]">
                    ICD-10: {draft.diagnosisCode}
                  </span>
                )}
              </div>
              {Object.values(draft.vitals).some(Boolean) && (
                <div>
                  <strong className="text-[#0F2942]">{t('docflow.stepVitals')}:</strong>{' '}
                  <span dir="ltr" className="tabular-nums text-slate-700">
                    {Object.entries(draft.vitals)
                      .filter(([, v]) => v.trim())
                      .map(([k, v]) => `${k.toUpperCase()}: ${v}`)
                      .join(' · ')}
                  </span>
                </div>
              )}
              {draft.chiefComplaint && (
                <div>
                  <strong className="text-[#0F2942]">{t('docflow.chiefComplaint')}:</strong> {draft.chiefComplaint}
                </div>
              )}
              {draft.subjective && (
                <div>
                  <strong className="text-[#0F2942]">{t('docflow.subjective')}:</strong> {draft.subjective}
                </div>
              )}
              {draft.objective && (
                <div>
                  <strong className="text-[#0F2942]">{t('docflow.objective')}:</strong> {draft.objective}
                </div>
              )}
              {draft.assessment && (
                <div>
                  <strong className="text-[#0F2942]">{t('docflow.assessment')}:</strong> {draft.assessment}
                </div>
              )}
              {draft.plan && (
                <div>
                  <strong className="text-[#0F2942]">{t('docflow.plan')}:</strong> {draft.plan}
                </div>
              )}
              {draft.orders.length > 0 && (
                <div>
                  <strong className="text-[#0F2942]">{t('docflow.stepOrders')} ({draft.orders.length}):</strong>
                  <ul className="mt-1 space-y-1 ps-5 list-disc text-[14px] text-slate-700">
                    {draft.orders.map((o) => (
                      <li key={o.id}>
                        [{o.orderType} · {o.priority}] {o.itemName}
                        {o.dosageOrSpecimen ? ` — ${o.dosageOrSpecimen}` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Explicit Save Choice */}
            <div className="border border-slate-200 rounded-md p-4 space-y-3 bg-white">
              <div className="font-semibold text-[14.5px] text-[#0F2942]">{t('docflow.saveChoiceHeading')}</div>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveToPlatform}
                  onChange={(e) => setSaveToPlatform(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#0D7A6E]"
                />
                <span className="text-[14px] text-slate-700">{t('docflow.saveToChartToggle')}</span>
              </label>

              {saveToPlatform && canFinalize && (
                <label className="flex items-start gap-3 cursor-pointer ps-7">
                  <input
                    type="checkbox"
                    checked={finalizeOnSave}
                    onChange={(e) => setFinalizeOnSave(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-[#0F2942]"
                  />
                  <span className="text-[14px] text-slate-700">{t('docflow.finalizeToggle')}</span>
                </label>
              )}

              {saveToPlatform && canFinalize && finalizeOnSave && (
                <label className="flex items-start gap-3 cursor-pointer ps-7">
                  <input
                    type="checkbox"
                    checked={pushToHealthId}
                    disabled={!hasHealthIdConsent}
                    onChange={(e) => setPushToHealthId(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-[#0D7A6E]"
                  />
                  <span className="text-[14px] text-slate-700 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#0D7A6E] shrink-0" />
                    <span>
                      {hasHealthIdConsent
                        ? t('docflow.pushHealthIdReady')
                        : t('docflow.pushHealthIdDisabled')}
                    </span>
                  </span>
                </label>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={exportingPdf || saving}
                onClick={() => void handleDownloadThenOptionallySave()}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-md bg-[#0F2942] text-white text-[14.5px] font-semibold hover:bg-[#173B5C] disabled:opacity-60 cursor-pointer"
              >
                {exportingPdf || saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                {saveToPlatform ? t('docflow.downloadAndSave') : t('docflow.downloadOnly')}
              </button>

              {saveToPlatform && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveToPlatform()}
                  className="inline-flex items-center gap-2 h-11 px-4 rounded-md bg-[#0D7A6E] text-white text-[14.5px] font-semibold hover:bg-[#0B665C] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {t('docflow.saveOnlyBtn')}
                </button>
              )}

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 h-11 px-4 rounded-md border border-slate-300 bg-white text-[14.5px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                {t('docflow.printBtn')}
              </button>
            </div>

            {savedResult && (
              <div className="rounded-md border border-teal-200 bg-[#F0FDFA] p-4 text-[14px] text-[#0F2942] space-y-1">
                <div className="font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0D7A6E]" />
                  <span>
                    {savedResult.uid} · {savedResult.status} · {savedResult.ordersCount} {t('docflow.ordersCreated')}
                  </span>
                </div>
                {savedResult.healthNetwork?.queued && (
                  <div className="text-[13.5px] text-[#0D7A6E]">
                    OPES Health Network: {savedResult.healthNetwork.syncUid} ({savedResult.healthNetwork.status})
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Navigation Footer */}
        <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-md border border-slate-300 bg-white text-[14px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('docflow.back')}
          </button>
          {step < steps.length - 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
              className="inline-flex items-center gap-1.5 h-10 px-5 rounded-md bg-[#0F2942] text-white text-[14px] font-semibold hover:bg-[#173B5C] cursor-pointer"
            >
              {t('docflow.next')}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
