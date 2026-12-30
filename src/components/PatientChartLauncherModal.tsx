import {useEffect, useState} from 'react';
import {
  ClipboardPlus,
  Download,
  ExternalLink,
  FilePlus2,
  Loader2,
  Search,
  Star,
  UserRound,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {downloadRequisitionPacketPdf} from '../lib/requisition-packet-pdf.ts';
import type {
  DocumentInstance,
  HospitalBranding,
  PatientRecord,
  UserProfile,
} from '../shared/types.ts';
import {BatchRequisitionModal} from './BatchRequisitionModal.tsx';
import {DocumentStatusBadge} from './DocumentStatusBadge.tsx';

interface LauncherTemplateItem {
  id: number;
  code: string;
  title: string;
  departmentCode: string;
  documentType: string;
  category: string;
  source: 'PATIENT_RECENT' | 'FAVORITE' | 'SUGGESTED';
}

interface LauncherPacketItem {
  packetId: string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT';
  clinicalIndication: string;
  itemCount: number;
  departments: string[];
  createdAt: string;
  createdByName: string;
  documentIds: number[];
}

interface ChartLauncherResponse {
  patient: PatientRecord | null;
  recentDocuments: DocumentInstance[];
  recentPackets: LauncherPacketItem[];
  quickTemplates: LauncherTemplateItem[];
}

interface PatientChartLauncherModalProps {
  currentUser: UserProfile | null;
  branding?: HospitalBranding;
  initialPatient?: PatientRecord | null;
  onClose: () => void;
  onLaunchTemplate: (templateCode: string, patient: PatientRecord) => void;
  onOpenDocument: (docId: number) => void;
  onBrowseAllFormsForPatient: (patient: PatientRecord) => void;
  onToast?: (msg: string) => void;
}

export function PatientChartLauncherModal({
  currentUser,
  branding,
  initialPatient,
  onClose,
  onLaunchTemplate,
  onOpenDocument,
  onBrowseAllFormsForPatient,
  onToast,
}: PatientChartLauncherModalProps) {
  const [query, setQuery] = useState('');
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<PatientRecord | null>(
    initialPatient ?? null,
  );
  const [launcherData, setLauncherData] = useState<ChartLauncherResponse | null>(null);
  const [loadingChart, setLoadingChart] = useState(false);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [showRequisitionComposer, setShowRequisitionComposer] = useState(false);
  const [error, setError] = useState('');

  // Load initial patients list when modal opens
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
        const res = await authFetch(`/api/v1/patients${qs}`);
        if (res.ok && active) {
          const json = (await res.json()) as {patients?: PatientRecord[]};
          setPatients((json.patients ?? []).slice(0, 20));
        }
      } finally {
        if (active) setSearching(false);
      }
    }, query.trim() ? 220 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  // Fetch chart launcher data for selected patient
  useEffect(() => {
    if (!selectedPatient?.mrn) {
      setLauncherData(null);
      return;
    }
    let active = true;
    setLoadingChart(true);
    setError('');
    (async () => {
      try {
        const res = await authFetch(
          `/api/v1/patients/${encodeURIComponent(selectedPatient.mrn)}/chart-launcher`,
        );
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as {error?: string};
          if (active) setError(body.error || 'Unable to load chart launcher for this patient.');
          return;
        }
        const json = (await res.json()) as ChartLauncherResponse;
        if (active) setLauncherData(json);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Network error.');
      } finally {
        if (active) setLoadingChart(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedPatient?.mrn]);

  // Escape key closes modal
  useEffect(() => {
    if (showRequisitionComposer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, showRequisitionComposer]);

  const handleDownloadPacket = async (packetId: string) => {
    setPdfBusyId(packetId);
    try {
      const out = await downloadRequisitionPacketPdf({packetId, branding});
      onToast?.(`Downloaded ${out.fileName} (${out.pageCount} pages).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build PDF packet.');
    } finally {
      setPdfBusyId(null);
    }
  };

  if (showRequisitionComposer && selectedPatient) {
    return (
      <BatchRequisitionModal
        currentUser={currentUser}
        branding={branding}
        initialPatient={selectedPatient}
        onClose={() => setShowRequisitionComposer(false)}
        onCreated={(res) => {
          onToast?.(`Created requisition packet ${res.packetId} (${res.createdCount} docs).`);
          // Reload launcher data so the new packet appears immediately
          void (async () => {
            const r = await authFetch(
              `/api/v1/patients/${encodeURIComponent(selectedPatient.mrn)}/chart-launcher`,
            );
            if (r.ok) setLauncherData((await r.json()) as ChartLauncherResponse);
          })();
        }}
        onOpenDocument={(docId) => {
          setShowRequisitionComposer(false);
          onClose();
          onOpenDocument(docId);
        }}
      />
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-label="Patient to chart quick launcher"
      onClick={onClose}
    >
      <div
        className="mobile-sheet-enter w-full max-w-5xl max-h-[92dvh] sm:max-h-[90vh] bg-white rounded-t-3xl sm:rounded-lg border-t sm:border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-slate-50/80 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-slate-300" />
        </div>
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl sm:rounded-md bg-navy flex items-center justify-center shrink-0">
              <UserRound className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-navy leading-tight">
                Patient-to-Chart Quick Launcher
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 line-clamp-2 sm:line-clamp-none">
                Pick a patient to launch recent or favorite forms, build a requisition packet, or
                download combined PDF packets in one click.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close patient chart launcher"
            className="inline-flex items-center justify-center w-11 h-11 sm:w-auto sm:h-auto -me-2 -mt-1 sm:m-0 sm:p-1.5 rounded-xl sm:rounded-md text-slate-500 hover:text-navy hover:bg-slate-200/70 active:scale-[0.94] transition-transform cursor-pointer shrink-0"
          >
            <X className="w-5 h-5 sm:w-4 sm:h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Patient Picker Sidebar */}
          <div className="lg:col-span-4 p-4 space-y-3 bg-slate-50/40 flex flex-col min-h-[240px]">
            <div className="relative">
              <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-400 absolute left-3 sm:left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                autoFocus={!initialPatient}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search patient name or MRN…"
                className="w-full h-11 sm:h-9 pl-9 sm:pl-8 pr-8 sm:pr-7 rounded-xl sm:rounded-md border border-slate-300 bg-white text-sm sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none"
              />
              {searching && (
                <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin text-navy absolute right-3 sm:right-2.5 top-1/2 -translate-y-1/2" />
              )}
            </div>
            <div className="flex-1 border border-slate-200 rounded-xl sm:rounded-md bg-white divide-y divide-slate-100 overflow-y-auto max-h-[260px] lg:max-h-[420px]">
              {patients.length === 0 ? (
                <div className="py-10 px-3 text-center text-xs text-slate-500">
                  {searching ? 'Searching patients…' : 'No matching patients found.'}
                </div>
              ) : (
                patients.map((p) => {
                  const active = selectedPatient?.mrn === p.mrn;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPatient(p)}
                      className={`w-full min-h-[48px] text-left px-3.5 sm:px-3 py-2.5 text-sm sm:text-xs transition-colors cursor-pointer ${
                        active ? 'bg-navy text-white' : 'hover:bg-slate-50 active:bg-slate-100 text-slate-900'
                      }`}
                    >
                      <div className="font-semibold truncate">{p.fullName}</div>
                      <div
                        className={`text-[11px] font-mono mt-0.5 truncate ${
                          active ? 'text-slate-200' : 'text-slate-500'
                        }`}
                      >
                        {p.mrn}
                        {p.wardUnit ? ` · ${p.wardUnit}` : ''}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Selected Patient Launcher Panel */}
          <div className="lg:col-span-8 p-4 sm:p-5 space-y-4">
            {!selectedPatient ? (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center text-xs text-slate-500 gap-2">
                <UserRound className="w-8 h-8 text-slate-300" />
                <div className="font-semibold text-navy">Select a patient on the left</div>
                <p className="max-w-xs">
                  Jump straight into pre-filled notes, pinned templates, or diagnostic requisition
                  packets for that patient.
                </p>
              </div>
            ) : (
              <>
                {/* Patient Header & Primary Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-navy truncate">
                      {selectedPatient.fullName}
                    </h3>
                    <div className="text-xs font-mono text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span>{selectedPatient.mrn}</span>
                      {selectedPatient.dateOfBirth && <span>· DOB {selectedPatient.dateOfBirth}</span>}
                      {selectedPatient.allergies && (
                        <span className="text-red-700 font-semibold">
                          · Allergy: {selectedPatient.allergies}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowRequisitionComposer(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-clinical text-xs font-semibold text-white hover:bg-[#0A705C] cursor-pointer"
                    >
                      <ClipboardPlus className="w-3.5 h-3.5" />
                      Requisition Packet
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onBrowseAllFormsForPatient(selectedPatient);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      All Forms
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="p-2.5 rounded-md border border-red-200 bg-red-50 text-xs text-red-800">
                    {error}
                  </div>
                )}

                {loadingChart ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-navy" />
                    Loading patient chart activity…
                  </div>
                ) : launcherData ? (
                  <div className="space-y-4">
                    {/* Quick Launch Templates */}
                    <div className="space-y-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        One-Click Clinical Forms
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {launcherData.quickTemplates.map((tpl) => (
                          <button
                            key={tpl.code}
                            type="button"
                            onClick={() => {
                              onClose();
                              onLaunchTemplate(tpl.code, selectedPatient);
                            }}
                            className="p-2.5 rounded-md border border-slate-200 bg-white hover:border-navy hover:bg-slate-50 text-left transition-colors cursor-pointer flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-navy truncate">
                                {tpl.title}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                                {tpl.departmentCode} · {tpl.code}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-sm whitespace-nowrap shrink-0 inline-flex items-center gap-0.5 ${
                                tpl.source === 'FAVORITE'
                                  ? 'bg-amber-50 text-amber-800'
                                  : tpl.source === 'PATIENT_RECENT'
                                    ? 'bg-teal-50 text-teal-800'
                                    : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {tpl.source === 'FAVORITE' && <Star className="w-2.5 h-2.5" />}
                              {tpl.source === 'FAVORITE'
                                ? 'Pinned'
                                : tpl.source === 'PATIENT_RECENT'
                                  ? 'Recent'
                                  : 'Quick'}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Recent Requisition Packets with One-Click PDF */}
                    {launcherData.recentPackets.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Recent Requisition Packets
                        </div>
                        <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                          {launcherData.recentPackets.map((pkt) => (
                            <div
                              key={pkt.packetId}
                              className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono font-bold text-navy">
                                    {pkt.packetId}
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm ${
                                      pkt.priority === 'STAT'
                                        ? 'bg-red-100 text-red-800'
                                        : pkt.priority === 'URGENT'
                                          ? 'bg-amber-100 text-amber-900'
                                          : 'bg-teal-100 text-teal-900'
                                    }`}
                                  >
                                    {pkt.priority}
                                  </span>
                                  <span className="text-[11px] text-slate-500">
                                    {pkt.itemCount} docs · {pkt.departments.join(', ')}
                                  </span>
                                </div>
                                {pkt.clinicalIndication && (
                                  <div className="text-[11px] text-slate-600 truncate mt-0.5">
                                    {pkt.clinicalIndication}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={pdfBusyId === pkt.packetId}
                                onClick={() => void handleDownloadPacket(pkt.packetId)}
                                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1.5 rounded-lg sm:rounded-sm border border-teal-600/40 bg-teal-50 text-xs font-semibold text-teal-900 hover:bg-teal-100 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {pdfBusyId === pkt.packetId ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Download className="w-3 h-3" />
                                )}
                                PDF Packet
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Recent Documents */}
                    <div className="space-y-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Recent Chart Documents
                      </div>
                      {launcherData.recentDocuments.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-md">
                          No documents filed yet for {selectedPatient.fullName}.
                        </div>
                      ) : (
                        <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-52 overflow-y-auto">
                          {launcherData.recentDocuments.map((doc) => (
                            <div
                              key={doc.id}
                              className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 truncate">
                                  {doc.title}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {doc.uid} · {doc.departmentCode} · {doc.templateCode}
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
                                  className="inline-flex items-center justify-center gap-1 min-h-[40px] sm:min-h-0 px-3 sm:px-2 py-1.5 sm:py-1 rounded-lg sm:rounded-sm border border-slate-300 bg-white text-xs sm:text-[11px] font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  Open
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
