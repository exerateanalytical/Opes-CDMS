import {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPlus,
  Download,
  ExternalLink,
  Loader2,
  Search,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {downloadRequisitionPacketPdf} from '../lib/requisition-packet-pdf.ts';
import type {DocumentInstance, HospitalBranding, PatientRecord, UserProfile} from '../shared/types.ts';
import {DocumentStatusBadge} from './DocumentStatusBadge.tsx';

export interface RequisitionTemplateItem {
  id: number;
  code: string;
  title: string;
  departmentCode: string;
  documentType: string;
  category: string;
  description: string;
  requiresCosign: boolean;
}

export interface BatchRequisitionResult {
  packetId: string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT';
  submittedToQueue: boolean;
  createdCount: number;
  failedCount: number;
  documents: DocumentInstance[];
  failures: Array<{templateCode: string; reason: string}>;
}

interface BatchRequisitionModalProps {
  currentUser: UserProfile | null;
  branding?: HospitalBranding;
  initialPatient?: PatientRecord | null;
  onClose: () => void;
  onCreated: (result: BatchRequisitionResult) => void;
  onOpenDocument: (docId: number) => void;
}

const QUICK_BUNDLES: Array<{label: string; codes: string[]}> = [
  {
    label: 'Admission Workup',
    codes: ['LAB-ORD-101', 'LAB-ORD-106', 'RAD-ORD-101'],
  },
  {
    label: 'Sepsis / Fever Panel',
    codes: ['LAB-ORD-101', 'LAB-ORD-106', 'LAB-ORD-111', 'RAD-ORD-101'],
  },
  {
    label: 'Chest Pain Rule-Out',
    codes: ['LAB-ORD-101', 'LAB-ORD-106', 'RAD-ORD-101', 'CARD-ORD-105'],
  },
  {
    label: 'Pre-Op / Blood Bank',
    codes: ['LAB-ORD-101', 'LAB-BLD-003', 'RAD-ORD-101'],
  },
];

export function BatchRequisitionModal({
  currentUser,
  branding,
  initialPatient,
  onClose,
  onCreated,
  onOpenDocument,
}: BatchRequisitionModalProps) {
  const [templates, setTemplates] = useState<RequisitionTemplateItem[]>([]);
  const [deptCounts, setDeptCounts] = useState<Record<string, number>>({});
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // Selected templates & per-test notes
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(() => new Set());
  const [itemNotes, setItemNotes] = useState<Record<string, string>>({});

  // Shared patient & clinical context
  const [patientQuery, setPatientQuery] = useState('');
  const [patientHits, setPatientHits] = useState<PatientRecord[]>([]);
  const [patientSearching, setPatientSearching] = useState(false);
  const [patientName, setPatientName] = useState(initialPatient?.fullName || '');
  const [patientMrn, setPatientMrn] = useState(initialPatient?.mrn || '');
  const [patientDob, setPatientDob] = useState(initialPatient?.dateOfBirth || '');
  const [patientSex, setPatientSex] = useState(initialPatient?.sex || '');
  const [patientPhone, setPatientPhone] = useState(initialPatient?.phone || '');
  const [allergies, setAllergies] = useState(initialPatient?.allergies || '');
  const [encounterNumber, setEncounterNumber] = useState('');
  const [wardRoom, setWardRoom] = useState(
    initialPatient
      ? [initialPatient.wardUnit, initialPatient.bedLabel].filter(Boolean).join(' — ')
      : '',
  );
  const [orderingDepartment, setOrderingDepartment] = useState(
    currentUser?.departmentCode || '',
  );
  const [priority, setPriority] = useState<'ROUTINE' | 'URGENT' | 'STAT'>('ROUTINE');
  const [clinicalIndication, setClinicalIndication] = useState('');
  const [submitToQueue, setSubmitToQueue] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<BatchRequisitionResult | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfStatus, setPdfStatus] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      setLoadingTemplates(true);
      try {
        const res = await authFetch('/api/v1/requisitions/templates');
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as {error?: string};
          if (active) setError(body.error || 'Failed to load diagnostic requisition templates.');
          return;
        }
        const json = (await res.json()) as {
          templates: RequisitionTemplateItem[];
          departmentCounts: Record<string, number>;
        };
        if (active) {
          setTemplates(json.templates ?? []);
          setDeptCounts(json.departmentCounts ?? {});
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to reach server.');
        }
      } finally {
        if (active) setLoadingTemplates(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Keyboard Escape close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  // Debounced patient lookup
  useEffect(() => {
    const q = patientQuery.trim();
    if (q.length < 2) {
      setPatientHits([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setPatientSearching(true);
      try {
        const res = await authFetch(`/api/v1/patients?q=${encodeURIComponent(q)}`);
        if (res.ok && active) {
          const json = (await res.json()) as {patients?: PatientRecord[]};
          setPatientHits((json.patients ?? []).slice(0, 6));
        }
      } catch {
        // non-blocking autocomplete
      } finally {
        if (active) setPatientSearching(false);
      }
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [patientQuery]);

  const applyPatient = (p: PatientRecord) => {
    setPatientName(p.fullName || '');
    setPatientMrn(p.mrn || '');
    setPatientDob(p.dateOfBirth || '');
    setPatientSex(p.sex || '');
    setPatientPhone(p.phone || '');
    setAllergies(p.allergies || '');
    if (p.wardUnit || p.bedLabel) {
      setWardRoom([p.wardUnit, p.bedLabel].filter(Boolean).join(' — '));
    }
    setPatientQuery('');
    setPatientHits([]);
  };

  const availableDepts = useMemo(() => {
    return Object.entries(deptCounts).sort(([a, ca], [b, cb]) => {
      const rank = (code: string) =>
        code === 'LAB' ? 0 : code === 'RAD' ? 1 : code === 'CARD' ? 2 : 10;
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      return cb - ca || a.localeCompare(b);
    });
  }, [deptCounts]);

  const availableCodeSet = useMemo(() => new Set(templates.map((t) => t.code)), [templates]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (deptFilter !== 'ALL' && tpl.departmentCode !== deptFilter) return false;
      if (!q) return true;
      return (
        tpl.code.toLowerCase().includes(q) ||
        tpl.title.toLowerCase().includes(q) ||
        tpl.departmentCode.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q)
      );
    });
  }, [templates, deptFilter, search]);

  const selectedTemplates = useMemo(
    () => templates.filter((t) => selectedCodes.has(t.code)),
    [templates, selectedCodes],
  );

  const selectedDeptBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const tpl of selectedTemplates) {
      map.set(tpl.departmentCode, (map.get(tpl.departmentCode) ?? 0) + 1);
    }
    return Array.from(map.entries());
  }, [selectedTemplates]);

  const toggleCode = (code: string) => {
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) {
        next.delete(code);
      } else if (next.size < 20) {
        next.add(code);
      }
      return next;
    });
  };

  const applyBundle = (codes: string[]) => {
    const matches = codes.filter((c) => availableCodeSet.has(c));
    if (matches.length === 0) return;
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      for (const code of matches) {
        if (next.size >= 20) break;
        next.add(code);
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    if (selectedCodes.size === 0) {
      setError('Select at least one diagnostic requisition template.');
      return;
    }
    if (clinicalIndication.trim().length < 2) {
      setError('Enter a brief clinical indication shared across the requisition packet.');
      return;
    }

    const filteredNotes: Record<string, string> = {};
    selectedCodes.forEach((code) => {
      const note = (itemNotes[code] ?? '').trim();
      if (note) filteredNotes[code] = note;
    });

    setSubmitting(true);
    try {
      const res = await authFetch('/api/v1/documents/batch-requisition', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          templateCodes: Array.from(selectedCodes),
          patientName: patientName.trim(),
          patientMrn: patientMrn.trim(),
          patientDob: patientDob.trim(),
          patientSex: patientSex.trim(),
          patientPhone: patientPhone.trim(),
          allergies: allergies.trim(),
          encounterNumber: encounterNumber.trim(),
          wardRoom: wardRoom.trim(),
          orderingDepartment: orderingDepartment.trim(),
          priority,
          clinicalIndication: clinicalIndication.trim(),
          itemNotes: filteredNotes,
          submitToQueue,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as Partial<BatchRequisitionResult> & {
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || `Failed to generate requisition packet (HTTP ${res.status}).`);
        return;
      }
      const created = json as BatchRequisitionResult;
      setReceipt(created);
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error creating requisition packet.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-label="New batch diagnostic requisition packet"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="mobile-sheet-enter w-full max-w-5xl max-h-[92dvh] sm:max-h-[92vh] bg-white rounded-t-3xl sm:rounded-lg border-t sm:border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-slate-50/80 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-slate-300" />
        </div>
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl sm:rounded-md bg-navy flex items-center justify-center shrink-0">
              <ClipboardPlus className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-navy leading-tight">
                {receipt
                  ? 'Requisition Packet Generated'
                  : 'New Batch Diagnostic Requisition Packet'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 line-clamp-2 sm:line-clamp-none">
                Generates linked, QR-verified requisition documents routed to the Review Queue for
                sign-off and external LIS/EMR export (HL7 v2 / FHIR R4).
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close requisition packet modal"
            className="inline-flex items-center justify-center w-11 h-11 sm:w-auto sm:h-auto -me-2 -mt-1 sm:m-0 sm:p-1.5 rounded-xl sm:rounded-md text-slate-500 hover:text-navy hover:bg-slate-200/70 disabled:opacity-40 active:scale-[0.94] transition-transform cursor-pointer shrink-0"
          >
            <X className="w-5 h-5 sm:w-4 sm:h-4" />
          </button>
        </div>

        {/* Receipt View */}
        {receipt ? (
          <>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              <div className="p-3.5 rounded-md border border-teal-200 bg-teal-50 text-teal-950 flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1 min-w-0">
                  <div className="font-bold">
                    Packet {receipt.packetId} created with {receipt.createdCount} linked requisition
                    document{receipt.createdCount === 1 ? '' : 's'}
                  </div>
                  <div className="text-teal-900/80">
                    Priority: <strong>{receipt.priority}</strong> · Status:{' '}
                    <strong>{receipt.submittedToQueue ? 'Submitted to Review Queue' : 'Saved as Draft'}</strong>
                    {receipt.failedCount > 0 ? ` · ${receipt.failedCount} skipped` : ''}
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {receipt.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{doc.title}</div>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        {doc.uid} · {doc.departmentCode} · {doc.templateCode} · QR: {doc.verificationCode}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <DocumentStatusBadge recordKey={doc.id} status={doc.status} />
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDocument(doc.id);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {receipt.failures.length > 0 && (
                <div className="p-3 rounded-md border border-amber-200 bg-amber-50 text-xs text-amber-900 space-y-1">
                  <div className="font-semibold">Some selected codes were skipped:</div>
                  {receipt.failures.map((f) => (
                    <div key={f.templateCode} className="font-mono text-[11px]">
                      {f.templateCode}: {f.reason}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="px-4 sm:px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
              <div className="text-xs text-slate-600">
                {pdfStatus && <span>{pdfStatus}</span>}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={async () => {
                    if (!receipt) return;
                    setPdfBusy(true);
                    setPdfStatus('Preparing combined PDF packet…');
                    try {
                      const out = await downloadRequisitionPacketPdf({
                        packetId: receipt.packetId,
                        branding,
                        onProgress: (msg) => setPdfStatus(msg),
                      });
                      setPdfStatus(`Downloaded ${out.fileName} (${out.pageCount} pages).`);
                    } catch (err) {
                      setPdfStatus(
                        err instanceof Error ? err.message : 'Unable to generate PDF packet.',
                      );
                    } finally {
                      setPdfBusy(false);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl sm:rounded-md bg-teal-clinical text-sm sm:text-xs font-semibold text-white hover:bg-[#0A705C] disabled:opacity-50 cursor-pointer"
                >
                  {pdfBusy ? (
                    <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  )}
                  {pdfBusy ? 'Building PDF…' : 'Download Combined PDF Packet'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl sm:rounded-md bg-navy text-sm sm:text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              {/* Left Column: Shared Patient & Clinical Context */}
              <div className="lg:col-span-5 p-4 sm:p-5 space-y-3.5 bg-slate-50/40">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <UserRound className="w-3.5 h-3.5 text-navy" />
                  Shared Patient &amp; Clinical Context
                </div>

                {/* Patient autocomplete */}
                <div className="relative">
                  <label htmlFor="req-patient-search" className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Lookup Existing Patient (MRN or Name)
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="req-patient-search"
                      type="search"
                      value={patientQuery}
                      onChange={(e) => setPatientQuery(e.target.value)}
                      placeholder="Type 2+ chars to auto-fill…"
                      className="w-full h-8 pl-8 pr-7 rounded-sm border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                    />
                    {patientSearching && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-navy absolute right-2 top-1/2 -translate-y-1/2" />
                    )}
                  </div>
                  {patientHits.length > 0 && (
                    <div className="mt-1 border border-slate-200 rounded-sm bg-white shadow-md divide-y divide-slate-100 max-h-40 overflow-y-auto absolute z-20 left-0 right-0">
                      {patientHits.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyPatient(p)}
                          className="w-full text-left px-3 py-2 hover:bg-slate-50 text-xs cursor-pointer"
                        >
                          <div className="font-semibold text-navy">{p.fullName}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            MRN: {p.mrn} {p.dateOfBirth ? `· DOB ${p.dateOfBirth}` : ''}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="req-pname" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Patient Name
                    </label>
                    <input
                      id="req-pname"
                      type="text"
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="Full name"
                      className="w-full h-8 px-2.5 rounded-sm border border-slate-300 bg-white text-xs focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-mrn" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Patient MRN
                    </label>
                    <input
                      id="req-mrn"
                      type="text"
                      value={patientMrn}
                      onChange={(e) => setPatientMrn(e.target.value)}
                      placeholder="e.g., MRN-10042"
                      className="w-full h-8 px-2.5 rounded-sm border border-slate-300 bg-white text-xs font-mono focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-dob" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Date of Birth
                    </label>
                    <input
                      id="req-dob"
                      type="date"
                      value={patientDob}
                      onChange={(e) => setPatientDob(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-sm border border-slate-300 bg-white text-xs focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-enc" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Encounter #
                    </label>
                    <input
                      id="req-enc"
                      type="text"
                      value={encounterNumber}
                      onChange={(e) => setEncounterNumber(e.target.value)}
                      placeholder="e.g., ENC-2026-081"
                      className="w-full h-8 px-2.5 rounded-sm border border-slate-300 bg-white text-xs font-mono focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-ward" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Ward / Bed
                    </label>
                    <input
                      id="req-ward"
                      type="text"
                      value={wardRoom}
                      onChange={(e) => setWardRoom(e.target.value)}
                      placeholder="e.g., Ward 3B / Bed 4"
                      className="w-full h-8 px-2.5 rounded-sm border border-slate-300 bg-white text-xs focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-dept" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Ordering Dept
                    </label>
                    <input
                      id="req-dept"
                      type="text"
                      value={orderingDepartment}
                      onChange={(e) => setOrderingDepartment(e.target.value)}
                      placeholder="e.g., ER, IM, ICU"
                      className="w-full h-8 px-2.5 rounded-sm border border-slate-300 bg-white text-xs focus:border-navy focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="req-allergies" className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Known Allergies / Contrast Alerts
                  </label>
                  <input
                    id="req-allergies"
                    type="text"
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="NKDA, or list contrast / latex / medication allergies"
                    className="w-full h-8 px-2.5 rounded-sm border border-slate-300 bg-white text-xs focus:border-navy focus:outline-none"
                  />
                </div>

                {/* Priority */}
                <div>
                  <div className="text-[11px] font-semibold text-slate-600 mb-1">Priority</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['ROUTINE', 'URGENT', 'STAT'] as const).map((level) => {
                      const active = priority === level;
                      const activeClass =
                        level === 'STAT'
                          ? 'bg-red-700 border-red-700 text-white'
                          : level === 'URGENT'
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-navy border-navy text-white';
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => setPriority(level)}
                          className={`h-8 rounded-sm border text-xs font-semibold cursor-pointer transition-colors ${
                            active
                              ? activeClass
                              : 'bg-white border-slate-300 text-navy hover:bg-slate-100'
                          }`}
                        >
                          {level === 'ROUTINE' ? 'Routine' : level === 'URGENT' ? 'Urgent' : 'STAT'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="req-indication" className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Clinical Indication <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    id="req-indication"
                    required
                    rows={3}
                    maxLength={600}
                    value={clinicalIndication}
                    onChange={(e) => setClinicalIndication(e.target.value)}
                    placeholder="Suspected diagnosis, symptoms, or clinical question shared across all selected requisitions…"
                    className="w-full px-2.5 py-2 rounded-sm border border-slate-300 bg-white text-xs focus:border-navy focus:outline-none resize-none"
                  />
                </div>

                <label className="flex items-start gap-2 p-2.5 rounded-sm border border-slate-200 bg-white cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={submitToQueue}
                    onChange={(e) => setSubmitToQueue(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-teal-clinical shrink-0 cursor-pointer"
                  />
                  <span>
                    <strong className="text-navy">Submit directly to Review Queue</strong>
                    <span className="block text-[11px] text-slate-500">
                      Creates requisitions in <strong>IN_REVIEW</strong> status so department
                      leads can preview, co-sign &amp; lock, print, or export via HL7/FHIR.
                    </span>
                  </span>
                </label>
              </div>

              {/* Right Column: Requisition Template Picker */}
              <div className="lg:col-span-7 p-4 sm:p-5 space-y-3 flex flex-col min-h-[380px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Select Diagnostic Requisition Templates ({selectedCodes.size}/20)
                  </div>
                  {selectedCodes.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedCodes(new Set())}
                      className="text-xs font-semibold text-slate-500 hover:text-navy underline cursor-pointer"
                    >
                      Clear selection
                    </button>
                  )}
                </div>

                {/* Quick Bundles */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                  {QUICK_BUNDLES.map((bundle) => {
                    const validCount = bundle.codes.filter((c) => availableCodeSet.has(c)).length;
                    if (validCount === 0) return null;
                    return (
                      <button
                        key={bundle.label}
                        type="button"
                        onClick={() => applyBundle(bundle.codes)}
                        className="px-2 py-1 rounded-sm border border-teal-200 bg-teal-50/70 text-[11px] font-semibold text-teal-900 hover:bg-teal-100 cursor-pointer whitespace-nowrap"
                      >
                        + {bundle.label} ({validCount})
                      </button>
                    );
                  })}
                </div>

                {/* Search + Department filter */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter by test, modality, code, or department…"
                      className="w-full h-8 pl-8 pr-3 rounded-sm border border-slate-300 bg-white text-xs focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDeptFilter('ALL')}
                      className={`px-2 py-1 rounded-sm border text-[11px] font-semibold cursor-pointer ${
                        deptFilter === 'ALL'
                          ? 'bg-navy border-navy text-white'
                          : 'bg-white border-slate-200 text-navy hover:bg-slate-100'
                      }`}
                    >
                      All ({templates.length})
                    </button>
                    {availableDepts.map(([code, count]) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setDeptFilter(code)}
                        className={`px-2 py-1 rounded-sm border text-[11px] font-semibold cursor-pointer ${
                          deptFilter === code
                            ? 'bg-navy border-navy text-white'
                            : 'bg-white border-slate-200 text-navy hover:bg-slate-100'
                        }`}
                      >
                        {code} <span className="opacity-75 font-mono">{count}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Template list */}
                <div className="flex-1 border border-slate-200 rounded-md overflow-y-auto divide-y divide-slate-100 bg-white max-h-[340px]">
                  {loadingTemplates ? (
                    <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-navy" />
                      Loading diagnostic requisition catalog…
                    </div>
                  ) : filteredTemplates.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500">
                      No diagnostic requisition templates match your search.
                    </div>
                  ) : (
                    filteredTemplates.map((tpl) => {
                      const checked = selectedCodes.has(tpl.code);
                      return (
                        <div
                          key={tpl.code}
                          className={`px-3 py-2.5 transition-colors ${
                            checked ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!checked && selectedCodes.size >= 20}
                              onChange={() => toggleCode(tpl.code)}
                              className="mt-0.5 w-4 h-4 accent-navy shrink-0 cursor-pointer disabled:opacity-40"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-900">
                                  {tpl.title}
                                </span>
                                {tpl.requiresCosign && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-sm bg-slate-100 text-navy">
                                    Co-sign
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                                {tpl.departmentCode} · {tpl.code} · {tpl.category}
                              </div>
                            </div>
                          </label>
                          {checked && (
                            <input
                              type="text"
                              maxLength={300}
                              value={itemNotes[tpl.code] ?? ''}
                              onChange={(e) =>
                                setItemNotes((prev) => ({...prev, [tpl.code]: e.target.value}))
                              }
                              placeholder="Optional specific test / specimen / body region note…"
                              className="mt-2 ml-6 w-[calc(100%-1.5rem)] h-7 px-2.5 rounded-sm border border-teal-200 bg-white text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-navy focus:outline-none"
                            />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {selectedDeptBreakdown.length > 0 && (
                  <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-navy">Routing across:</span>
                    {selectedDeptBreakdown.map(([dept, count]) => (
                      <span
                        key={dept}
                        className="px-2 py-0.5 rounded-sm bg-slate-100 font-mono text-navy"
                      >
                        {dept}: {count}
                      </span>
                    ))}
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 p-3 rounded-md border border-red-200 bg-red-50 text-xs text-red-800"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl sm:rounded-md border border-slate-300 bg-white text-sm sm:text-xs font-semibold text-navy hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || selectedCodes.size === 0 || clinicalIndication.trim().length < 2}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl sm:rounded-md bg-teal-clinical text-sm sm:text-xs font-semibold text-white hover:bg-[#0A705C] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" />
                ) : (
                  <ClipboardPlus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                )}
                {submitting
                  ? 'Creating Packet…'
                  : submitToQueue
                    ? `Generate & Submit Packet (${selectedCodes.size})`
                    : `Save Draft Packet (${selectedCodes.size})`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
