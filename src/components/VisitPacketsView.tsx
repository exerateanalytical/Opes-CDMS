import {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileStack,
  Loader2,
  Paperclip,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {
  generateVisitPacketPdf,
  type AttachedPacketFile,
} from '../lib/visit-packet-pdf.ts';
import type {
  Department,
  DocumentTemplate,
  HospitalBranding,
  PaperSize,
  PatientRecord,
  UserProfile,
} from '../shared/types.ts';
import {
  COPY_LABEL_OPTIONS,
  DOCUMENT_TYPE_LABELS,
  PAPER_SIZE_LIST,
  PAPER_SIZE_SPECS,
} from '../shared/types.ts';
import {DocumentTypeIcon} from './DocumentTypeIcon.tsx';

interface VisitPacketsViewProps {
  departments: Department[];
  patients: PatientRecord[];
  branding: HospitalBranding;
  currentUser: UserProfile | null;
  initialPatientId?: string;
  onToast: (message: string) => void;
}

interface PacketPreset {
  id: string;
  label: string;
  description: string;
  title: string;
  queries: Array<{dept?: string; type?: string}>;
}

const PACKET_PRESETS: PacketPreset[] = [
  {
    id: 'admission',
    label: 'Inpatient Admission',
    description: 'Intake note, admission orders, nursing assessment, and checklist',
    title: 'Inpatient Admission Packet',
    queries: [
      {dept: 'IM', type: 'NOTE'},
      {dept: 'IM', type: 'ORDER'},
      {dept: 'NURS', type: 'ASSESSMENT'},
      {dept: 'NURS', type: 'CHECKLIST'},
    ],
  },
  {
    id: 'surgical',
    label: 'Pre-Op Surgical',
    description: 'Surgical consent, pre-op checklist, anesthesia assessment, and operative note',
    title: 'Pre-Operative Surgical Packet',
    queries: [
      {dept: 'SURG', type: 'CONSENT'},
      {dept: 'SURG', type: 'CHECKLIST'},
      {dept: 'ANES', type: 'ASSESSMENT'},
      {dept: 'SURG', type: 'NOTE'},
    ],
  },
  {
    id: 'emergency',
    label: 'Emergency Triage',
    description: 'ED triage assessment, physician note, lab order, and discharge summary',
    title: 'Emergency Care Packet',
    queries: [
      {dept: 'ER', type: 'ASSESSMENT'},
      {dept: 'ER', type: 'NOTE'},
      {dept: 'LAB', type: 'ORDER'},
      {dept: 'ER', type: 'DISCHARGE'},
    ],
  },
  {
    id: 'hr-onboard',
    label: 'HR Staff Onboarding',
    description: 'Human resources forms, onboarding checklist, and staff report',
    title: 'HR Onboarding Packet',
    queries: [
      {dept: 'HR', type: 'FORM'},
      {dept: 'HR', type: 'CHECKLIST'},
      {dept: 'HR', type: 'REPORT'},
    ],
  },
  {
    id: 'referral',
    label: 'Signed Referral Packet',
    description: 'Consultation referral, discharge transfer summary, lab order & return counter-referral slip',
    title: 'Signed Medical Referral & Counter-Referral Packet',
    queries: [
      {dept: 'IM', type: 'NOTE'},
      {dept: 'LAB', type: 'ORDER'},
      {dept: 'ER', type: 'DISCHARGE'},
    ],
  },
];

export function VisitPacketsView({
  departments,
  patients,
  branding,
  currentUser,
  initialPatientId,
  onToast,
}: VisitPacketsViewProps) {
  const [packetTitle, setPacketTitle] = useState('Patient Visit Packet');
  const [encounterNumber, setEncounterNumber] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState(initialPatientId ?? '');
  const [mode, setMode] = useState<'blank' | 'fill'>('fill');
  const [paperSize, setPaperSize] = useState<PaperSize>(branding.defaultPaperSize ?? 'A4');
  const [copyLabel, setCopyLabel] = useState('');
  const [includeCoverSheet, setIncludeCoverSheet] = useState(true);
  const [includeClinician, setIncludeClinician] = useState(true);
  const [referralMode, setReferralMode] = useState(false);
  const [receivingFacility, setReceivingFacility] = useState('');
  const [receivingDepartment, setReceivingDepartment] = useState('');
  const [referralUrgency, setReferralUrgency] = useState<'ROUTINE' | 'URGENT' | 'EMERGENCY'>('URGENT');
  const [reasonForReferral, setReasonForReferral] = useState('');
  const [includeCounterReferralSlip, setIncludeCounterReferralSlip] = useState(true);
  const [attachedFiles, setAttachedFiles] = useState<AttachedPacketFile[]>([]);

  useEffect(() => {
    if (initialPatientId) setSelectedPatientId(initialPatientId);
  }, [initialPatientId]);

  const [selectedTemplates, setSelectedTemplates] = useState<DocumentTemplate[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [catalogResults, setCatalogResults] = useState<DocumentTemplate[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [loadingPresetId, setLoadingPresetId] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState<{current: number; total: number; label: string} | null>(null);
  const [error, setError] = useState<string | null>(null);

  const catalogAbortRef = useRef<AbortController | null>(null);

  const loadTemplates = useCallback(async () => {
    catalogAbortRef.current?.abort();
    const controller = new AbortController();
    catalogAbortRef.current = controller;
    setLoadingCatalog(true);
    try {
      const params = new URLSearchParams();
      params.set('limit', '30');
      if (deptFilter !== 'ALL') params.set('department', deptFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const res = await authFetch(`/api/v1/templates?${params.toString()}`, {
        signal: controller.signal,
      });
      if (res.ok && !controller.signal.aborted) {
        const data = (await res.json()) as {templates: DocumentTemplate[]};
        setCatalogResults(data.templates ?? []);
      }
    } catch {
      // ignore abort
    } finally {
      if (!controller.signal.aborted) setLoadingCatalog(false);
    }
  }, [deptFilter, searchQuery]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadTemplates();
    }, 140);
    return () => {
      window.clearTimeout(t);
      catalogAbortRef.current?.abort();
    };
  }, [loadTemplates]);

  const addTemplate = (tpl: DocumentTemplate) => {
    setSelectedTemplates((prev) =>
      prev.some((t) => t.code === tpl.code) ? prev : [...prev, tpl],
    );
  };

  const removeTemplate = (code: string) => {
    setSelectedTemplates((prev) => prev.filter((t) => t.code !== code));
  };

  const moveTemplate = (index: number, delta: -1 | 1) => {
    setSelectedTemplates((prev) => {
      const nextIdx = index + delta;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const applyPreset = async (preset: PacketPreset) => {
    setLoadingPresetId(preset.id);
    setError(null);
    try {
      const fetched: DocumentTemplate[] = [];
      for (const q of preset.queries) {
        const params = new URLSearchParams({limit: '1'});
        if (q.dept) params.set('department', q.dept);
        if (q.type) params.set('type', q.type);
        const res = await authFetch(`/api/v1/templates?${params.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as {templates: DocumentTemplate[]};
          const first = data.templates?.[0];
          if (first && !fetched.some((f) => f.code === first.code)) {
            fetched.push(first);
          }
        }
      }
      if (fetched.length === 0) {
        setError('Could not find matching templates for this preset.');
        return;
      }
      setSelectedTemplates(fetched);
      setPacketTitle(preset.title);
      if (preset.id === 'referral') {
        setReferralMode(true);
        setIncludeCoverSheet(true);
        setCopyLabel('CONFIDENTIAL');
      }
      onToast(`Loaded ${preset.label} (${fetched.length} forms).`);
    } catch {
      setError('Failed to load preset templates.');
    } finally {
      setLoadingPresetId(null);
    }
  };

  const handleAttachFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) {
        setError(`Attachment "${file.name}" exceeds 10 MB limit.`);
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) return;
        setAttachedFiles((prev) => [
          ...prev,
          {name: file.name, mimeType: file.type || 'application/octet-stream', dataUrl: result},
        ]);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const selectedPatient = patients.find((p) => String(p.id) === selectedPatientId) ?? null;

  const handleGenerate = async () => {
    if (selectedTemplates.length === 0) {
      setError('Add at least one template to the packet before downloading.');
      return;
    }
    if (referralMode && !receivingFacility.trim()) {
      setError('Enter the Receiving Facility before exporting a Signed Referral Packet.');
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const result = await generateVisitPacketPdf({
        packetTitle: packetTitle.trim() || 'Patient Visit Packet',
        encounterNumber,
        templates: selectedTemplates,
        mode,
        paperSize,
        branding,
        includeCoverSheet,
        patient: selectedPatient,
        includeClinicianCredentials: includeClinician,
        clinicianProfile: currentUser,
        copyLabel: copyLabel || undefined,
        referralDetails: referralMode
          ? {
              receivingFacility: receivingFacility.trim(),
              receivingDepartment: receivingDepartment.trim() || undefined,
              urgency: referralUrgency,
              reasonForReferral: reasonForReferral.trim() || 'Specialist evaluation and management requested.',
              includeCounterReferralSlip,
              clinicianSignatureDataUrl: currentUser?.signatureDataUrl ?? undefined,
            }
          : undefined,
        attachedFiles,
        onProgress: setProgress,
      });
      onToast(
        referralMode
          ? `Downloaded Signed Referral ${result.fileName} · SHA-256: ${result.packetHash.slice(0, 12)}…`
          : `Downloaded ${result.fileName} (${result.docCount} forms, ${result.pageCount} pages).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate combined PDF packet.');
    } finally {
      setGenerating(false);
      setProgress(null);
    }
  };

  const selectedCodes = new Set(selectedTemplates.map((t) => t.code));
  const deptNameMap = new Map(departments.map((d) => [d.code, d.name]));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942] tracking-tight">
            Multi-Template Visit Packet Builder
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Bundle multiple hospital forms, consents, checklists, and certificates into one combined print-ready PDF with an automatic Table of Contents cover sheet.
          </p>
        </div>
        <button
          type="button"
          disabled={generating || selectedTemplates.length === 0}
          onClick={() => void handleGenerate()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
        >
          {generating ? (
            <Loader2 className="w-4 h-4 text-white animate-spin" />
          ) : (
            <Download className="w-4 h-4 text-white" />
          )}
          {generating && progress
            ? progress.label
            : `Download Combined PDF (${selectedTemplates.length})`}
        </button>
      </div>

      {/* Quick Presets */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          One-Click Hospital Packet Presets
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {PACKET_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={loadingPresetId !== null}
              onClick={() => void applyPreset(preset)}
              className="text-left p-4 bg-white border border-slate-200 rounded-md hover:border-[#0F2942] transition-colors cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center gap-2">
                {loadingPresetId === preset.id ? (
                  <Loader2 className="w-4 h-4 text-[#0F2942] animate-spin shrink-0" />
                ) : (
                  <FileStack className="w-4 h-4 text-[#0F2942] shrink-0" />
                )}
                <span className="text-sm font-bold text-[#0F2942]">{preset.label}</span>
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-snug">{preset.description}</p>
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div className="rounded-sm border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Template Picker */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#0F2942] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && searchQuery) {
                    setSearchQuery('');
                  }
                }}
                placeholder="Search templates to add (title, code, category)…"
                autoComplete="off"
                className="w-full rounded-sm border border-slate-300 bg-white pl-9 pr-14 py-2 text-xs text-slate-900 focus:border-[#0F2942] focus:outline-none"
              />
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {loadingCatalog && <Loader2 className="w-3.5 h-3.5 text-[#0F2942] animate-spin" />}
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear packet template search"
                    className="p-0.5 rounded-sm text-slate-400 hover:bg-slate-100 hover:text-[#0F2942] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-sm border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0F2942] focus:outline-none"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-200">
            {loadingCatalog ? (
              <div className="py-10 text-center text-xs text-slate-500">Loading templates…</div>
            ) : catalogResults.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No templates match your search.
              </div>
            ) : (
              catalogResults.map((tpl) => {
                const alreadyAdded = selectedCodes.has(tpl.code);
                return (
                  <div
                    key={tpl.code}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <DocumentTypeIcon
                        type={tpl.documentType}
                        className="w-4 h-4 text-[#0F2942] shrink-0 mt-0.5"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {tpl.title}
                        </div>
                        <div className="text-xs font-mono text-slate-500 mt-0.5">
                          {tpl.code} · {deptNameMap.get(tpl.departmentCode) ?? tpl.departmentCode} ·{' '}
                          {DOCUMENT_TYPE_LABELS[tpl.documentType] ?? tpl.documentType}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => addTemplate(tpl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 text-white" />
                      {alreadyAdded ? 'Added' : 'Add'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Packet Settings & Ordered Bundle */}
        <section className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#0F2942]">Packet Configuration</h2>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Packet Title
              </label>
              <input
                type="text"
                value={packetTitle}
                onChange={(e) => setPacketTitle(e.target.value)}
                placeholder="e.g., Inpatient Admission Packet"
                className="w-full rounded-sm border border-slate-300 px-3 py-2 text-xs focus:border-[#0F2942] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Output Mode
                </label>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-sm">
                  {(
                    [
                      {id: 'fill', label: 'Pre-Filled'},
                      {id: 'blank', label: 'Blank Print'},
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setMode(item.id)}
                      className={`py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                        mode === item.id ? 'bg-[#0F2942] text-white' : 'text-[#0F2942]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Printable Copy Label
                </label>
                <select
                  value={copyLabel}
                  onChange={(e) => setCopyLabel(e.target.value)}
                  className="w-full rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#0F2942] focus:outline-none"
                >
                  {COPY_LABEL_OPTIONS.map((opt) => (
                    <option key={opt.value || 'none'} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Paper Size
                </label>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-sm">
                  {PAPER_SIZE_LIST.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      title={PAPER_SIZE_SPECS[sz].label}
                      onClick={() => setPaperSize(sz)}
                      className={`py-1.5 px-1 text-xs font-semibold rounded-sm cursor-pointer whitespace-nowrap ${
                        paperSize === sz ? 'bg-[#0F2942] text-white' : 'text-[#0F2942]'
                      }`}
                    >
                      {PAPER_SIZE_SPECS[sz].shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {mode === 'fill' && (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Auto-Fill Patient Profile (optional)
                  </label>
                  <select
                    value={selectedPatientId}
                    onChange={(e) => setSelectedPatientId(e.target.value)}
                    className="w-full rounded-sm border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0F2942] focus:outline-none"
                  >
                    <option value="">No patient pre-selected</option>
                    {patients.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.fullName} ({p.mrn})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Encounter / Admission Number (optional)
                  </label>
                  <input
                    type="text"
                    value={encounterNumber}
                    onChange={(e) => setEncounterNumber(e.target.value)}
                    placeholder="e.g., ENC-2026-0419"
                    className="w-full rounded-sm border border-slate-300 px-3 py-2 text-xs font-mono focus:border-[#0F2942] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-slate-200 text-xs text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCoverSheet}
                  onChange={(e) => setIncludeCoverSheet(e.target.checked)}
                  className="w-4 h-4 accent-[#0F2942]"
                />
                <span>Include cover sheet with Table of Contents &amp; QR code</span>
              </label>
              {mode === 'fill' && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeClinician}
                    onChange={(e) => setIncludeClinician(e.target.checked)}
                    className="w-4 h-4 accent-[#0F2942]"
                  />
                  <span>Auto-fill my clinician credentials &amp; saved signature</span>
                </label>
              )}
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#0F2942]">
                <input
                  type="checkbox"
                  checked={referralMode}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setReferralMode(checked);
                    if (checked) setIncludeCoverSheet(true);
                  }}
                  className="w-4 h-4 accent-[#0D8A72]"
                />
                <ShieldCheck className="w-3.5 h-3.5 text-[#0D8A72]" />
                <span>Sign as External Referral &amp; Counter-Referral Packet</span>
              </label>
            </div>

            {referralMode && (
              <div className="mt-3 p-3.5 rounded-sm border border-[#0D8A72]/40 bg-teal-50/40 space-y-3 text-xs">
                <div className="font-bold text-[#0F2942]">
                  Referral Dispatch, SHA-256 Seal &amp; Attachments
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Receiving Facility *
                    </label>
                    <input
                      type="text"
                      value={receivingFacility}
                      onChange={(e) => setReceivingFacility(e.target.value)}
                      placeholder="e.g., Central Teaching Hospital"
                      className="w-full rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#0F2942] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Receiving Service / Dept
                    </label>
                    <input
                      type="text"
                      value={receivingDepartment}
                      onChange={(e) => setReceivingDepartment(e.target.value)}
                      placeholder="e.g., Cardiology / ICU"
                      className="w-full rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#0F2942] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Transfer Urgency
                    </label>
                    <select
                      value={referralUrgency}
                      onChange={(e) =>
                        setReferralUrgency(e.target.value as 'ROUTINE' | 'URGENT' | 'EMERGENCY')
                      }
                      className="w-full rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#0F2942] focus:outline-none"
                    >
                      <option value="ROUTINE">ROUTINE</option>
                      <option value="URGENT">URGENT</option>
                      <option value="EMERGENCY">EMERGENCY</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 pt-4 cursor-pointer text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={includeCounterReferralSlip}
                      onChange={(e) => setIncludeCounterReferralSlip(e.target.checked)}
                      className="w-4 h-4 accent-[#0D8A72]"
                    />
                    <span>Include Counter-Referral Return Slip</span>
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Clinical Summary / Reason for Transfer
                  </label>
                  <textarea
                    rows={2}
                    value={reasonForReferral}
                    onChange={(e) => setReasonForReferral(e.target.value)}
                    placeholder="Key diagnosis, vitals, stabilization treatment administered, and requested specialist workup…"
                    className="w-full rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#0F2942] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5 text-[#0F2942]" />
                  External Lab / Imaging Attachments ({attachedFiles.length})
                </span>
                <label className="px-2.5 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-50 cursor-pointer">
                  Attach PDF / Image
                  <input
                    type="file"
                    multiple
                    accept="application/pdf,image/png,image/jpeg"
                    onChange={handleAttachFiles}
                    className="hidden"
                  />
                </label>
              </div>
              {attachedFiles.length > 0 && (
                <div className="space-y-1">
                  {attachedFiles.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm border border-slate-200 bg-slate-50 text-xs"
                    >
                      <span className="truncate font-mono text-[#0F2942]">{file.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-slate-500 hover:text-rose-700 cursor-pointer"
                        aria-label={`Remove ${file.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Ordered Packet Queue */}
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F2942]">
                Selected Forms ({selectedTemplates.length})
              </span>
              {selectedTemplates.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedTemplates([])}
                  className="px-2 py-1 rounded-sm bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>

            {selectedTemplates.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-slate-500">
                Choose a preset above or click <strong>Add</strong> beside any template on the left to build your packet.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 max-h-[340px] overflow-y-auto">
                {selectedTemplates.map((tpl, idx) => (
                  <div
                    key={tpl.code}
                    className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono font-bold text-[#0F2942] w-4 text-right shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{tpl.title}</div>
                        <div className="font-mono text-xs text-slate-500">{tpl.code}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTemplate(idx, -1)}
                        aria-label={`Move ${tpl.code} up`}
                        className="p-1 rounded-sm bg-[#0F2942] text-white hover:bg-[#173A5C] disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3 text-white" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === selectedTemplates.length - 1}
                        onClick={() => moveTemplate(idx, 1)}
                        aria-label={`Move ${tpl.code} down`}
                        className="p-1 rounded-sm bg-[#0F2942] text-white hover:bg-[#173A5C] disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3 text-white" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeTemplate(tpl.code)}
                        aria-label={`Remove ${tpl.code}`}
                        className="p-1 rounded-sm bg-[#0F2942] text-white hover:bg-[#173A5C] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3 text-white" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
