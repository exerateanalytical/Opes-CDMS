import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Archive,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  FilePlus2,
  FileStack,
  FileText,
  FolderKanban,
  Loader2,
  QrCode,
  ScanLine,
  ScanText,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {STANDARD_HOSPITAL_WARDS} from '../shared/ocr-ward-types.ts';
import {ClosedLoopOrderBundleModal} from './ClosedLoopOrderBundleModal.tsx';
import {CsvImportModal} from './CsvImportModal.tsx';
import {PatientChartLauncherModal} from './PatientChartLauncherModal.tsx';
import {PatientTrendsPanel} from './PatientTrendsPanel.tsx';
import {ThermalLabelModal} from './ThermalLabelModal.tsx';
import type {DuplicatePatientCandidate} from '../shared/clinical-safety.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {authFetch} from '../lib/firebase.ts';
import {exportPatientBedsideCardPdf, exportPatientWristbandPdf} from '../lib/patient-qr-card.ts';
import {canManageDeficiencies, canVoidDocument} from '../shared/permissions.ts';
import type {
  ChartDeficiencyRecord,
  DocumentInstance,
  HospitalBranding,
  PatientChartDossier,
  PatientDossierEntryKind,
  PatientRecord,
  UserProfile,
} from '../shared/types.ts';
import {STATUS_LABELS} from '../shared/types.ts';
import {DocumentStatusBadge} from './DocumentStatusBadge.tsx';

interface PatientsViewProps {
  currentUser: UserProfile | null;
  documents: DocumentInstance[];
  branding?: HospitalBranding;
  initialSelectedMrn?: string | null;
  onClearInitialSelectedMrn?: () => void;
  onStartFormForPatient: (patient: PatientRecord) => void;
  onLaunchTemplateForPatient?: (templateCode: string, patient: PatientRecord) => void;
  onFilterRecordsByMrn: (mrn: string) => void;
  onOpenDocument?: (docId: number) => void;
  onBuildPacketForPatient?: (patient: PatientRecord) => void;
  onOpenVault?: () => void;
  onOpenCaptureQueue?: () => void;
  onOpenOcrScannerForPatient?: (patient?: PatientRecord) => void;
  onOpenWardOps?: () => void;
  onToast: (message: string) => void;
  language?: 'en' | 'fr';
}

const EMPTY_FORM = {
  mrn: '',
  fullName: '',
  dateOfBirth: '',
  sex: '',
  phone: '',
  address: '',
  bloodGroup: '',
  allergies: '',
  wardUnit: 'General Ward',
  bedLabel: '',
  maritalStatus: '',
  occupation: '',
  emergencyContact: '',
  motherInitial: '',
  indigenceStatus: '',
  notes: '',
  opesHealthId: '',
  healthIdConsent: false,
};

export function PatientsView({
  currentUser,
  documents,
  branding,
  initialSelectedMrn,
  onClearInitialSelectedMrn,
  onStartFormForPatient,
  onLaunchTemplateForPatient,
  onFilterRecordsByMrn,
  onOpenDocument,
  onBuildPacketForPatient,
  onOpenVault,
  onOpenCaptureQueue,
  onOpenOcrScannerForPatient,
  onOpenWardOps,
  onToast,
  language = 'en',
}: PatientsViewProps) {
  const {t} = useLanguage();
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [viewMode, setViewMode] = useState<'directory' | 'ward-board'>('directory');
  const [wardFilter, setWardFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [selectedPatient, setSelectedPatient] = useState<PatientRecord | null>(null);
  const [chartLauncherPatient, setChartLauncherPatient] = useState<PatientRecord | null>(null);
  const [printingCard, setPrintingCard] = useState<'card' | 'band' | null>(null);
  const [thermalLabelOpen, setThermalLabelOpen] = useState(false);
  const [patientDossier, setPatientDossier] = useState<PatientChartDossier | null>(null);
  const [loadingDossier, setLoadingDossier] = useState(false);
  const [dossierFilter, setDossierFilter] = useState<'ALL' | PatientDossierEntryKind>('ALL');
  const [resolvingDefId, setResolvingDefId] = useState<number | null>(null);
  const [downloadingVaultId, setDownloadingVaultId] = useState<number | null>(null);
  const [orderBundlePatient, setOrderBundlePatient] = useState<PatientRecord | null>(null);
  const [duplicateCandidates, setDuplicateCandidates] = useState<DuplicatePatientCandidate[]>([]);

  // Live debounced front-desk duplicate patient MRN / phonetic / DOB / phone check
  useEffect(() => {
    if (!editorOpen) {
      setDuplicateCandidates([]);
      return;
    }
    const mrn = form.mrn.trim();
    const fullName = form.fullName.trim();
    const phone = form.phone.trim();
    const dob = form.dateOfBirth.trim();
    if (mrn.length < 2 && fullName.length < 3 && phone.length < 7) {
      setDuplicateCandidates([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (mrn) params.set('mrn', mrn);
        if (fullName) params.set('fullName', fullName);
        if (dob) params.set('dateOfBirth', dob);
        if (phone) params.set('phone', phone);
        const res = await authFetch(`/api/v1/patients/duplicates?${params.toString()}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as {candidates?: DuplicatePatientCandidate[]};
          setDuplicateCandidates(Array.isArray(data.candidates) ? data.candidates : []);
        }
      } catch {
        // ignore abort/network error while typing
      }
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [editorOpen, form.mrn, form.fullName, form.dateOfBirth, form.phone]);

  const loadPatientDossier = useCallback(async (mrn: string) => {
    setLoadingDossier(true);
    try {
      const res = await authFetch(`/api/v1/patients/${encodeURIComponent(mrn)}/dossier`);
      if (res.ok) {
        const data = (await res.json()) as {dossier: PatientChartDossier};
        setPatientDossier(data.dossier ?? null);
      } else {
        setPatientDossier(null);
      }
    } catch {
      setPatientDossier(null);
    } finally {
      setLoadingDossier(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedPatient) {
      setPatientDossier(null);
      setDossierFilter('ALL');
      return;
    }
    setDossierFilter('ALL');
    void loadPatientDossier(selectedPatient.mrn);
  }, [selectedPatient, loadPatientDossier]);

  const handleResolvePatientDeficiency = async (defId: number) => {
    if (!selectedPatient) return;
    setResolvingDefId(defId);
    try {
      const res = await authFetch(`/api/v1/dms/deficiencies/${defId}`, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({status: 'RESOLVED'}),
      });
      if (res.ok) {
        onToast('Chart deficiency marked resolved.');
        await loadPatientDossier(selectedPatient.mrn);
      } else {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error ?? 'Could not resolve chart deficiency.');
      }
    } finally {
      setResolvingDefId(null);
    }
  };

  const handleDownloadDossierVaultFile = async (vaultId: number, uid: string) => {
    setDownloadingVaultId(vaultId);
    try {
      const res = await authFetch(`/api/v1/dms/vault/${vaultId}/download`);
      if (!res.ok) {
        onToast('Could not download vaulted file.');
        return;
      }
      const disp = res.headers.get('content-disposition') || '';
      const dispMatch = disp.match(/filename="([^"]+)"/i);
      const mime = (res.headers.get('content-type') || '').toLowerCase();
      const ext = mime.includes('png')
        ? 'png'
        : mime.includes('jpeg') || mime.includes('jpg')
          ? 'jpg'
          : mime.includes('webp')
            ? 'webp'
            : 'pdf';
      const fileName = dispMatch?.[1]?.trim() || `${uid}.${ext}`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setDownloadingVaultId(null);
    }
  };

  useEffect(() => {
    if (!initialSelectedMrn || patients.length === 0) return;
    const match = patients.find(
      (p) => p.mrn.toUpperCase() === initialSelectedMrn.toUpperCase(),
    );
    if (match) {
      setSelectedPatient(match);
      onClearInitialSelectedMrn?.();
    }
  }, [initialSelectedMrn, patients, onClearInitialSelectedMrn]);

  const patientsAbortRef = useRef<AbortController | null>(null);

  const loadPatients = useCallback(async (q = '') => {
    patientsAbortRef.current?.abort();
    const controller = new AbortController();
    patientsAbortRef.current = controller;
    setLoading(true);
    try {
      const url = q.trim()
        ? `/api/v1/patients?q=${encodeURIComponent(q.trim())}`
        : '/api/v1/patients';
      const res = await authFetch(url, {signal: controller.signal});
      if (res.ok && !controller.signal.aborted) {
        const data = (await res.json()) as {patients: PatientRecord[]};
        setPatients(data.patients);
      }
    } catch {
      // ignore abort
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadPatients(query), query.trim() ? 140 : 0);
    return () => {
      window.clearTimeout(timer);
      patientsAbortRef.current?.abort();
    };
  }, [query, loadPatients]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.mrn.trim() || !form.fullName.trim()) {
      setError('MRN and Full Name are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch('/api/v1/patients', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(err.error ?? 'Failed to save patient profile.');
      }
      onToast(`Saved patient profile ${form.fullName.trim()} (${form.mrn.trim().toUpperCase()}).`);
      setEditorOpen(false);
      setForm(EMPTY_FORM);
      await loadPatients(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save patient.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await authFetch(`/api/v1/patients/${id}`, {method: 'DELETE'});
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(err.error ?? 'Unable to delete patient profile.');
      }
      setConfirmDeleteId(null);
      onToast('Removed patient profile.');
      await loadPatients(query);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleQuickWardDischarge = async (patient: PatientRecord) => {
    const res = await authFetch(`/api/v1/ward-ops/patients/${encodeURIComponent(patient.mrn)}/discharge`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({disposition: 'Ward Board Discharge'}),
    });
    if (res.ok) {
      onToast(`Discharged ${patient.fullName}. Bed queued for housekeeping cleaning.`);
      await loadPatients(query);
    } else {
      onToast('Could not discharge patient.');
    }
  };

  const handlePrintPatientId = async (kind: 'card' | 'band') => {
    if (!selectedPatient) return;
    setPrintingCard(kind);
    try {
      const cardData = {
        mrn: selectedPatient.mrn,
        fullName: selectedPatient.fullName,
        dateOfBirth: selectedPatient.dateOfBirth,
        sex: selectedPatient.sex,
        bloodGroup: selectedPatient.bloodGroup,
        allergies: selectedPatient.allergies,
        wardUnit: selectedPatient.wardUnit || 'General Ward',
        bedLabel: selectedPatient.bedLabel || '',
      };
      const fileName =
        kind === 'card'
          ? await exportPatientBedsideCardPdf(cardData, branding)
          : await exportPatientWristbandPdf(cardData, branding);
      onToast(`Downloaded ${fileName}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to generate PDF.');
    } finally {
      setPrintingCard(null);
    }
  };

  const canDelete = canVoidDocument(currentUser?.role);
  const isFr = language === 'fr';

  const wardGroups = useMemo(() => {
    const grouped = new Map<string, PatientRecord[]>();
    for (const p of patients) {
      const wardName = (p.wardUnit || 'General Medical Ward').trim() || 'General Medical Ward';
      const bucket = grouped.get(wardName) ?? [];
      bucket.push(p);
      grouped.set(wardName, bucket);
    }
    const orderedWards = Array.from(
      new Set([...grouped.keys(), ...STANDARD_HOSPITAL_WARDS]),
    ).filter((w) => grouped.has(w));
    return orderedWards.map((ward) => ({
      ward,
      patients: grouped.get(ward) ?? [],
    }));
  }, [patients]);

  return (
    <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-navy tracking-tight">
            {isFr ? 'Dossiers Patients & Tableau des Services' : 'Patients & Ward Bed Board'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isFr
              ? 'Fiches démographiques réutilisables, suivi des lits par service et scan OCR direct vers dossier.'
              : 'Reusable patient demographic profiles, live Ward & Bed census board, and direct OCR result scanning.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('directory')}
              className={`px-3 py-1.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'directory' ? 'bg-navy text-white' : 'text-slate-600 hover:text-navy'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Directory
            </button>
            <button
              type="button"
              onClick={() => setViewMode('ward-board')}
              className={`px-3 py-1.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'ward-board' ? 'bg-navy text-white' : 'text-slate-600 hover:text-navy'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Ward &amp; Bed Board ({wardGroups.length})
            </button>
          </div>
          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 text-navy absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setQuery('');
              }}
              placeholder={
                isFr ? 'Rechercher nom, MRN, service, allergie…' : 'Search name, MRN, ward, allergy…'
              }
              autoComplete="off"
              className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-14 py-2 text-xs text-slate-900 focus:border-navy focus:outline-none"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {loading && <Loader2 className="w-3.5 h-3.5 text-navy animate-spin" />}
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear patient search"
                  className="p-0.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-navy cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          {onOpenOcrScannerForPatient && (
            <button
              type="button"
              onClick={() => onOpenOcrScannerForPatient(undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-navy bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanText className="w-3.5 h-3.5 text-navy" />
              Scan to Ward
            </button>
          )}
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-slate-700" />
            {isFr ? 'Importer CSV' : 'Import CSV'}
          </button>
          <button
            type="button"
            onClick={() => {
              setForm(EMPTY_FORM);
              setError(null);
              setEditorOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-white" />
            {isFr ? 'Nouveau Patient' : 'Add Patient'}
          </button>
        </div>
      </div>

      {editorOpen && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-md p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-navy" />
              <h2 className="text-sm font-bold text-navy">Save Patient Profile</h2>
            </div>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="text-navy hover:opacity-70 cursor-pointer"
              aria-label="Close form"
            >
              <X className="w-4 h-4 text-navy" />
            </button>
          </div>

          {duplicateCandidates.length > 0 && (
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0" />
                <span>
                  Potential Duplicate Patient Detected ({duplicateCandidates.length} match
                  {duplicateCandidates.length > 1 ? 'es' : ''}) — verify before creating a new MRN
                </span>
              </div>
              <div className="space-y-1.5">
                {duplicateCandidates.map((cand) => (
                  <div
                    key={`${cand.mrn}-${cand.id ?? ''}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-navy">{cand.mrn}</span>{' '}
                      <span className="font-semibold text-slate-900">{cand.fullName}</span>
                      {cand.dateOfBirth ? ` · DOB ${cand.dateOfBirth}` : ''}
                      {cand.phone ? ` · ${cand.phone}` : ''}
                      <span className="ml-2 text-[11px] font-semibold text-amber-900">
                        ({cand.score}% match: {cand.reasons.join(', ')})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const existing = patients.find((p) => p.mrn.toUpperCase() === cand.mrn.toUpperCase());
                        if (existing) {
                          setSelectedPatient(existing);
                          setEditorOpen(false);
                        } else {
                          setQuery(cand.mrn);
                          setEditorOpen(false);
                        }
                      }}
                      className="h-7 px-2.5 rounded bg-navy text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Open Existing Chart
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">MRN *</span>
              <input
                type="text"
                value={form.mrn}
                onChange={(e) => setForm((p) => ({...p, mrn: e.target.value}))}
                placeholder="MRN-10042"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono uppercase focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-slate-700">Full Name *</span>
              <input
                type="text"
                value={form.fullName}
                onChange={(e) => setForm((p) => ({...p, fullName: e.target.value}))}
                placeholder="Jane Doe"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Date of Birth</span>
              <input
                type="date"
                value={form.dateOfBirth}
                onChange={(e) => setForm((p) => ({...p, dateOfBirth: e.target.value}))}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Sex</span>
              <select
                value={form.sex}
                onChange={(e) => setForm((p) => ({...p, sex: e.target.value}))}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 bg-white focus:border-navy focus:outline-none"
              >
                <option value="">Not specified</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Blood Group</span>
              <input
                type="text"
                value={form.bloodGroup}
                onChange={(e) => setForm((p) => ({...p, bloodGroup: e.target.value}))}
                placeholder="O+"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-slate-700">Phone</span>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm((p) => ({...p, phone: e.target.value}))}
                placeholder="+1 (555) 010-0099"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-slate-700">Known Allergies</span>
              <input
                type="text"
                value={form.allergies}
                onChange={(e) => setForm((p) => ({...p, allergies: e.target.value}))}
                placeholder="NKDA or list medications / reactions"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-slate-700">Address</span>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm((p) => ({...p, address: e.target.value}))}
                placeholder="Street, city"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-slate-700">Ward / Unit</span>
              <input
                type="text"
                value={form.wardUnit}
                onChange={(e) => setForm((p) => ({...p, wardUnit: e.target.value}))}
                placeholder="General Ward, ICU, Pulmonary / Step-Down"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-slate-700">Bed Label</span>
              <input
                type="text"
                value={form.bedLabel}
                onChange={(e) => setForm((p) => ({...p, bedLabel: e.target.value}))}
                placeholder="e.g. Bed 4B"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Marital Status (Col 7)</span>
              <select
                value={form.maritalStatus}
                onChange={(e) => setForm((p) => ({...p, maritalStatus: e.target.value}))}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 bg-white focus:border-navy focus:outline-none"
              >
                <option value="">Not specified</option>
                <option value="CE/S">CE/S · Single</option>
                <option value="MM">MM · Married (Monog.)</option>
                <option value="MP">MP · Married (Polyg.)</option>
                <option value="UL">UL · Free Union</option>
                <option value="DI/D">DI/D · Divorced</option>
                <option value="VE/W">VE/W · Widowed</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Mother&apos;s Initial (Col 9)</span>
              <input
                type="text"
                maxLength={2}
                value={form.motherInitial}
                onChange={(e) => setForm((p) => ({...p, motherInitial: e.target.value.toUpperCase()}))}
                placeholder="e.g. M"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono uppercase focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-slate-700">Occupation (Col 10)</span>
              <input
                type="text"
                value={form.occupation}
                onChange={(e) => setForm((p) => ({...p, occupation: e.target.value}))}
                placeholder="e.g. Farmer / Trader / Student"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-slate-700">Emergency Contact / Next of Kin (Col 12)</span>
              <input
                type="text"
                value={form.emergencyContact}
                onChange={(e) => setForm((p) => ({...p, emergencyContact: e.target.value}))}
                placeholder="Name / phone number"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-slate-700">Indigence / Receipt Status (Col 23)</span>
              <input
                type="text"
                value={form.indigenceStatus}
                onChange={(e) => setForm((p) => ({...p, indigenceStatus: e.target.value}))}
                placeholder="e.g. Indigent / Exemption / Receipt No."
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 focus:border-navy focus:outline-none"
              />
            </label>
            <label className="space-y-1 sm:col-span-1">
              <span className="font-semibold text-slate-700">{t('hn.patientHealthIdLabel')}</span>
              <input
                type="text"
                dir="ltr"
                value={form.opesHealthId}
                onChange={(e) => setForm((p) => ({...p, opesHealthId: e.target.value.toUpperCase()}))}
                placeholder="OHN-2026-XXXXXX"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono focus:border-navy focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-2 pt-5 sm:col-span-1 cursor-pointer">
              <input
                type="checkbox"
                checked={form.healthIdConsent}
                onChange={(e) => setForm((p) => ({...p, healthIdConsent: e.target.checked}))}
                className="w-4 h-4 accent-teal-clinical"
              />
              <span className="font-medium text-slate-700 text-xs">
                {t('hn.patientConsentLabel')}
              </span>
            </label>
          </div>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="px-3.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save Profile'}
            </button>
          </div>
        </form>
      )}

      {/* Visual Ward & Bed Board View */}
      {viewMode === 'ward-board' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setWardFilter('ALL')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                wardFilter === 'ALL'
                  ? 'bg-navy text-white'
                  : 'bg-white border border-slate-200 text-navy hover:bg-slate-50'
              }`}
            >
              All Wards ({patients.length} beds)
            </button>
            {wardGroups.map((g) => (
              <button
                key={g.ward}
                type="button"
                onClick={() => setWardFilter(g.ward)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  wardFilter === g.ward
                    ? 'bg-navy text-white'
                    : 'bg-white border border-slate-200 text-navy hover:bg-slate-50'
                }`}
              >
                {g.ward} ({g.patients.length})
              </button>
            ))}
          </div>

          {wardGroups.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-bold text-navy">No Active Ward Assignments Yet</div>
              <p className="text-xs text-slate-500">
                Add a patient or scan a health document to assign a patient to a hospital ward &amp; bed.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {wardGroups
                .filter((g) => wardFilter === 'ALL' || g.ward === wardFilter)
                .map((group) => (
                  <div
                    key={group.ward}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <Building2 className="w-4 h-4 text-navy shrink-0" />
                        <h2 className="text-sm font-bold text-navy truncate">{group.ward}</h2>
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-navy">
                          {group.patients.length} occupied
                        </span>
                      </div>
                      {onOpenOcrScannerForPatient && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenOcrScannerForPatient({
                              id: 0,
                              mrn: '',
                              fullName: '',
                              dateOfBirth: '',
                              sex: '',
                              phone: '',
                              address: '',
                              bloodGroup: '',
                              allergies: '',
                              wardUnit: group.ward,
                              bedLabel: '',
                              notes: '',
                              createdAt: '',
                              updatedAt: '',
                            } as PatientRecord)
                          }
                          className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-100 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <ScanText className="w-3.5 h-3.5" />
                          Scan Into Ward
                        </button>
                      )}
                    </div>
                    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                      {group.patients.map((patient) => {
                        const recCount = documents.filter(
                          (d) => d.patientMrn.toUpperCase() === patient.mrn.toUpperCase(),
                        ).length;
                        const hasAllergy =
                          Boolean(patient.allergies?.trim()) &&
                          !/^nkda$/i.test(patient.allergies.trim());
                        return (
                          <div
                            key={patient.id}
                            className="border border-slate-200 rounded-lg p-3.5 bg-white hover:border-navy transition-colors flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-navy border border-slate-200">
                                  {patient.bedLabel || 'Unassigned Bed'}
                                </span>
                                <span className="text-[11px] font-mono text-slate-500">
                                  {recCount} rec{recCount === 1 ? '' : 's'}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setSelectedPatient(patient)}
                                className="text-left block w-full cursor-pointer"
                              >
                                <div className="text-sm font-bold text-navy truncate hover:underline">
                                  {patient.fullName}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {patient.mrn}
                                  {patient.sex ? ` · ${patient.sex}` : ''}
                                  {patient.bloodGroup ? ` · ${patient.bloodGroup}` : ''}
                                </div>
                              </button>
                              {hasAllergy && (
                                <div className="text-[11px] font-semibold text-red-800 bg-red-50 border border-red-200 rounded px-2 py-1 truncate">
                                  Allergy: {patient.allergies}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => setSelectedPatient(patient)}
                                className="flex-1 min-h-[34px] px-2.5 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer"
                              >
                                Open Chart
                              </button>
                              {onOpenOcrScannerForPatient && (
                                <button
                                  type="button"
                                  onClick={() => onOpenOcrScannerForPatient(patient)}
                                  className="min-h-[34px] px-2.5 rounded-md border border-slate-300 bg-white text-navy text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                                  title="Scan lab/health result directly to this patient's bed"
                                >
                                  <ScanText className="w-3.5 h-3.5" />
                                  Scan
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleQuickWardDischarge(patient)}
                                className="min-h-[34px] px-2 rounded-md border border-slate-300 bg-white text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                                title="Discharge patient and mark bed for cleaning"
                              >
                                Discharge
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Mobile Auto-Fit Patient Cards */}
      <div className={`${viewMode === 'ward-board' ? 'hidden' : 'md:hidden'} border border-slate-200 bg-white rounded-lg overflow-hidden divide-y divide-slate-200`}>
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500">Loading patient profiles…</div>
        ) : patients.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No saved patient profiles match your search.
          </div>
        ) : (
          patients.map((patient) => {
            const recordCount = documents.filter(
              (d) => d.patientMrn.toUpperCase() === patient.mrn.toUpperCase(),
            ).length;
            return (
              <div key={patient.id} className="p-3.5 space-y-2.5 bg-white">
                <button
                  type="button"
                  onClick={() => setSelectedPatient(patient)}
                  className="w-full text-start cursor-pointer"
                >
                  <div className="text-sm font-semibold text-slate-900 leading-snug">{patient.fullName}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-navy">{patient.mrn}</span>
                    {patient.dateOfBirth && <span>· {patient.dateOfBirth}</span>}
                    {patient.bloodGroup && <span>· {patient.bloodGroup}</span>}
                    <span className="font-mono tabular-nums">· {recordCount} rec</span>
                  </div>
                  {(patient.allergies || patient.phone) && (
                    <div className="mt-0.5 text-xs text-slate-600 truncate">
                      {patient.allergies || 'No allergies'}{patient.phone ? ` · ${patient.phone}` : ''}
                    </div>
                  )}
                </button>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedPatient(patient)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                  >
                    <ClipboardList className="w-3.5 h-3.5 text-white" />
                    Chart
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartFormForPatient(patient)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5 text-navy" />
                    Start Form
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setForm({
                        mrn: patient.mrn,
                        fullName: patient.fullName,
                        dateOfBirth: patient.dateOfBirth,
                        sex: patient.sex,
                        phone: patient.phone,
                        address: patient.address,
                        bloodGroup: patient.bloodGroup,
                        allergies: patient.allergies,
                        wardUnit: patient.wardUnit ?? 'General Ward',
                        bedLabel: patient.bedLabel ?? '',
                        maritalStatus: patient.maritalStatus ?? '',
                        occupation: patient.occupation ?? '',
                        emergencyContact: patient.emergencyContact ?? '',
                        motherInitial: patient.motherInitial ?? '',
                        indigenceStatus: patient.indigenceStatus ?? '',
                        notes: patient.notes,
                        opesHealthId: patient.opesHealthId ?? '',
                        healthIdConsent: Boolean(patient.healthIdConsent),
                      });
                      setEditorOpen(true);
                    }}
                    className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop / Tablet Auto-Fitting Fluid Table */}
      <div className={`${viewMode === 'ward-board' ? 'hidden' : 'hidden md:block'} border border-slate-200 bg-white rounded-lg overflow-x-auto`}>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4">Patient / MRN</th>
              <th className="py-3 px-3 whitespace-nowrap">DOB / Blood</th>
              <th className="hidden lg:table-cell py-3 px-3">Allergies &amp; Contact</th>
              <th className="py-3 px-3 text-right whitespace-nowrap">Records</th>
              <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-slate-500">
                  Loading patient profiles…
                </td>
              </tr>
            ) : patients.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-slate-500">
                  No saved patient profiles match your search.
                </td>
              </tr>
            ) : (
              patients.map((patient) => {
                const recordCount = documents.filter(
                  (d) => d.patientMrn.toUpperCase() === patient.mrn.toUpperCase(),
                ).length;
                return (
                  <tr key={patient.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => setSelectedPatient(patient)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="text-sm font-semibold text-slate-900 group-hover:text-navy group-hover:underline">
                          {patient.fullName}
                        </div>
                        <div className="text-xs font-mono text-navy tabular-nums mt-0.5">
                          {patient.mrn}
                          {(patient.wardUnit || patient.bedLabel) && (
                            <span className="ml-2 font-sans text-slate-500">
                              · {[patient.wardUnit || 'General Ward', patient.bedLabel].filter(Boolean).join(' / ')}
                            </span>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5 px-3 text-slate-700 font-mono text-xs tabular-nums">
                      <div>{patient.dateOfBirth || '—'}</div>
                      <div className="text-slate-500">{patient.bloodGroup || '—'}</div>
                    </td>
                    <td className="hidden lg:table-cell py-3.5 px-3 text-slate-700">
                      <div>{patient.allergies || 'No allergies recorded'}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{patient.phone || '—'}</div>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {recordCount}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {confirmDeleteId === patient.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleDelete(patient.id)}
                              className="px-2.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setSelectedPatient(patient)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                            >
                              <ClipboardList className="w-3 h-3 text-white" />
                              Chart
                            </button>
                            <button
                              type="button"
                              onClick={() => onStartFormForPatient(patient)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                            >
                              <FilePlus2 className="w-3 h-3 text-white" />
                              Start Form
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setForm({
                                  mrn: patient.mrn,
                                  fullName: patient.fullName,
                                  dateOfBirth: patient.dateOfBirth,
                                  sex: patient.sex,
                                  phone: patient.phone,
                                  address: patient.address,
                                  bloodGroup: patient.bloodGroup,
                                  allergies: patient.allergies,
                                  wardUnit: patient.wardUnit ?? 'General Ward',
                                  bedLabel: patient.bedLabel ?? '',
                                  maritalStatus: patient.maritalStatus ?? '',
                                  occupation: patient.occupation ?? '',
                                  emergencyContact: patient.emergencyContact ?? '',
                                  motherInitial: patient.motherInitial ?? '',
                                  indigenceStatus: patient.indigenceStatus ?? '',
                                  notes: patient.notes,
                                  opesHealthId: patient.opesHealthId ?? '',
                                  healthIdConsent: Boolean(patient.healthIdConsent),
                                });
                                setEditorOpen(true);
                              }}
                              className="px-2.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                            >
                              Edit
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(patient.id)}
                                className="inline-flex items-center justify-center p-1.5 rounded-md bg-navy text-white hover:bg-navy-hover cursor-pointer"
                                aria-label={`Delete ${patient.fullName}`}
                              >
                                <Trash2 className="w-3.5 h-3.5 text-white" />
                              </button>
                            )}
                          </>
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

      {/* Patient Detail Slide-Over Drawer */}
      {selectedPatient && (() => {
        const targetMrn = selectedPatient.mrn.trim().toUpperCase();
        const targetName = selectedPatient.fullName.trim().toLowerCase();

        const getRegisterMatches = (d: DocumentInstance) => {
          const matches: Array<{kind: 'Admission' | 'Consultation'; date: string; dx: string; outcome: string}> = [];
          const admRows = d.formData?.['admission_register_rows'];
          if (Array.isArray(admRows)) {
            for (const item of admRows) {
              if (!item || typeof item !== 'object') continue;
              const r = item as Record<string, unknown>;
              const code = String(r['col9PatientCode'] ?? '').trim().toUpperCase();
              const nm = String(r['col4Name'] ?? '').trim().toLowerCase();
              if ((targetMrn && code === targetMrn) || (targetName && nm === targetName)) {
                matches.push({
                  kind: 'Admission',
                  date: String(r['col14EntryDate'] ?? r['col1Date'] ?? '').trim(),
                  dx: String(r['col20DischargeDiagnosis'] ?? r['col15EntryDiagnosis'] ?? '').trim(),
                  outcome: String(r['col22Future'] ?? '').trim(),
                });
              }
            }
          }
          const consRows = d.formData?.['consultation_register_rows'];
          if (Array.isArray(consRows)) {
            for (const item of consRows) {
              if (!item || typeof item !== 'object') continue;
              const r = item as Record<string, unknown>;
              const code = String(r['col7Mrn'] ?? '').trim().toUpperCase();
              const nm = String(r['col4Name'] ?? '').trim().toLowerCase();
              if ((targetMrn && code === targetMrn) || (targetName && nm === targetName)) {
                matches.push({
                  kind: 'Consultation',
                  date: String(r['col1Date'] ?? '').trim(),
                  dx: String(r['col15Diagnosis'] ?? '').trim(),
                  outcome: String(r['col17Disposition'] ?? '').trim(),
                });
              }
            }
          }
          return matches;
        };

        const linkedEntries = documents
          .map((doc) => {
            const directMatch = doc.patientMrn.toUpperCase() === targetMrn;
            const registerMatches = getRegisterMatches(doc);
            if (!directMatch && registerMatches.length === 0) return null;
            return {doc, registerMatches};
          })
          .filter((entry): entry is {doc: DocumentInstance; registerMatches: ReturnType<typeof getRegisterMatches>} => Boolean(entry))
          .sort((a, b) => new Date(b.doc.updatedAt).getTime() - new Date(a.doc.updatedAt).getTime());
        const registerMatchesByDocId = new Map(
          linkedEntries.map((entry) => [entry.doc.id, entry.registerMatches]),
        );
        const dossierCounts = patientDossier?.counts ?? {
          total: linkedEntries.length,
          documents: linkedEntries.length,
          vaultFiles: 0,
          openDeficiencies: 0,
          overdueDeficiencies: 0,
          binders: 0,
          legalHolds: 0,
        };
        const patientDeficiencies: ChartDeficiencyRecord[] = patientDossier?.deficiencies ?? [];

        return (
          <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
            <div className="flex h-full w-full max-w-2xl flex-col bg-white border-l border-slate-200">
              <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-navy">
                      {selectedPatient.mrn}
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Unified Chart Dossier
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-navy mt-0.5">{selectedPatient.fullName}</h2>
                  <p className="text-xs text-slate-500">
                    DOB: {selectedPatient.dateOfBirth || '—'} · Sex: {selectedPatient.sex || '—'} · Blood:{' '}
                    {selectedPatient.bloodGroup || '—'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setOrderBundlePatient(selectedPatient)}
                    className="h-9 px-3 rounded-md bg-navy hover:bg-navy-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Order Bundle (Lab + Rx + Invoice)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPatient(null)}
                    className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-md hover:bg-slate-100 cursor-pointer"
                    aria-label="Close patient drawer"
                  >
                    <X className="w-5 h-5 text-navy" />
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                {/* Unified Dossier Summary Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                    <div className="text-lg font-bold tabular-nums text-navy">
                      {dossierCounts.documents}
                    </div>
                    <div className="text-xs font-semibold uppercase text-slate-500">
                      Clinical Forms
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                    <div className="text-lg font-bold tabular-nums text-teal-clinical">
                      {dossierCounts.vaultFiles}
                    </div>
                    <div className="text-xs font-semibold uppercase text-slate-500">
                      Vault Scans
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                    <div
                      className={`text-lg font-bold tabular-nums ${
                        dossierCounts.openDeficiencies > 0 ? 'text-amber-700' : 'text-teal-clinical'
                      }`}
                    >
                      {dossierCounts.openDeficiencies}
                    </div>
                    <div className="text-xs font-semibold uppercase text-slate-500">
                      Open Deficiencies
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                    <div className="text-lg font-bold tabular-nums text-slate-800">
                      {dossierCounts.binders}
                      {dossierCounts.legalHolds > 0 ? (
                        <span className="text-xs font-semibold text-amber-700">
                          {' '}· {dossierCounts.legalHolds} hold
                        </span>
                      ) : null}
                    </div>
                    <div className="text-xs font-semibold uppercase text-slate-500">
                      Binders{dossierCounts.legalHolds > 0 ? ' / Holds' : ''}
                    </div>
                  </div>
                </div>

                {/* Demographics & Allergies */}
                <div className="space-y-2 rounded-lg border border-slate-200 p-3.5 text-xs">
                  <div className="flex justify-between gap-3">
                    <span className="font-semibold text-slate-500">Allergies</span>
                    <span
                      className={`text-right font-semibold ${
                        selectedPatient.allergies && !/^nkda$/i.test(selectedPatient.allergies.trim())
                          ? 'text-red-700'
                          : 'text-navy'
                      }`}
                    >
                      {selectedPatient.allergies || 'No known allergies recorded'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="font-semibold text-slate-500">Phone</span>
                    <span className="text-right text-slate-800">{selectedPatient.phone || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="font-semibold text-slate-500">Address</span>
                    <span className="text-right text-slate-800">{selectedPatient.address || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="font-semibold text-slate-500">{t('hn.patientHealthIdLabel')}</span>
                    <span dir="ltr" className="text-right font-mono text-teal-clinical font-semibold">
                      {selectedPatient.opesHealthId
                        ? `${selectedPatient.opesHealthId} (${selectedPatient.healthIdConsent ? t('hn.consented') : t('hn.pending')})`
                        : '—'}
                    </span>
                  </div>
                  {(selectedPatient.maritalStatus ||
                    selectedPatient.occupation ||
                    selectedPatient.emergencyContact ||
                    selectedPatient.motherInitial ||
                    selectedPatient.indigenceStatus) && (
                    <div className="border-t border-slate-100 pt-2 space-y-1.5">
                      <div className="text-xs font-bold uppercase tracking-wide text-navy">
                        MINSANTE Register Profile
                      </div>
                      {selectedPatient.maritalStatus && (
                        <div className="flex justify-between gap-3">
                          <span className="font-semibold text-slate-500">Marital Status</span>
                          <span className="text-right text-slate-800">{selectedPatient.maritalStatus}</span>
                        </div>
                      )}
                      {selectedPatient.occupation && (
                        <div className="flex justify-between gap-3">
                          <span className="font-semibold text-slate-500">Occupation</span>
                          <span className="text-right text-slate-800">{selectedPatient.occupation}</span>
                        </div>
                      )}
                      {selectedPatient.motherInitial && (
                        <div className="flex justify-between gap-3">
                          <span className="font-semibold text-slate-500">Mother&apos;s Initial</span>
                          <span className="text-right font-mono text-slate-800">{selectedPatient.motherInitial}</span>
                        </div>
                      )}
                      {selectedPatient.emergencyContact && (
                        <div className="flex justify-between gap-3">
                          <span className="font-semibold text-slate-500">Emergency Contact</span>
                          <span className="text-right text-slate-800">{selectedPatient.emergencyContact}</span>
                        </div>
                      )}
                      {selectedPatient.indigenceStatus && (
                        <div className="flex justify-between gap-3">
                          <span className="font-semibold text-slate-500">Indigence / Receipt</span>
                          <span className="text-right text-slate-800">{selectedPatient.indigenceStatus}</span>
                        </div>
                      )}
                    </div>
                  )}
                  {selectedPatient.notes && (
                    <div className="border-t border-slate-100 pt-2 text-slate-700">
                      <span className="font-semibold text-slate-500">Notes: </span>
                      {selectedPatient.notes}
                    </div>
                  )}
                </div>

                {/* Longitudinal Vitals, Lab Trends & NEWS2 Score */}
                <PatientTrendsPanel mrn={selectedPatient.mrn} />

                {/* Printable Patient QR IDs */}
                <div className="rounded-lg border border-slate-200 p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-navy" />
                    <h3 className="text-xs font-bold uppercase tracking-wide text-navy">
                      Patient QR Identification Cards
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={printingCard !== null}
                      onClick={() => void handlePrintPatientId('card')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 text-navy" />
                      {printingCard === 'card' ? 'Generating…' : 'Patient QR Card (PDF)'}
                    </button>
                    <button
                      type="button"
                      disabled={printingCard !== null}
                      onClick={() => void handlePrintPatientId('band')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 text-navy" />
                      {printingCard === 'band' ? 'Generating…' : 'Wristband Strip (PDF)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setThermalLabelOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-teal-600/40 bg-white px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 text-slate-700" />
                      Zebra ZPL Labels
                    </button>
                  </div>
                </div>

                {/* Quick actions */}
                <div className="flex flex-wrap gap-2">
                  {onOpenOcrScannerForPatient && (
                    <button
                      type="button"
                      onClick={() => {
                        const p = selectedPatient;
                        setSelectedPatient(null);
                        onOpenOcrScannerForPatient(p);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                    >
                      <ScanText className="w-3.5 h-3.5 text-white" />
                      Scan Result (OCR) to Chart
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const p = selectedPatient;
                      setSelectedPatient(null);
                      setChartLauncherPatient(p);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-teal-clinical px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A705C] cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 text-white" />
                    Quick Chart Launcher
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const p = selectedPatient;
                      setSelectedPatient(null);
                      onStartFormForPatient(p);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5 text-white" />
                    New Clinical Form
                  </button>
                  {onBuildPacketForPatient && (
                    <button
                      type="button"
                      onClick={() => {
                        const p = selectedPatient;
                        setSelectedPatient(null);
                        onBuildPacketForPatient(p);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                    >
                      <FileStack className="w-3.5 h-3.5 text-white" />
                      Build Visit Packet
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const mrn = selectedPatient.mrn;
                      setSelectedPatient(null);
                      onFilterRecordsByMrn(mrn);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    Filter in Records
                  </button>
                  {onOpenWardOps && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPatient(null);
                        onOpenWardOps();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                    >
                      <Building2 className="w-3.5 h-3.5 text-slate-700" />
                      Inpatient Care Hub
                    </button>
                  )}
                  {onOpenVault && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPatient(null);
                        onOpenVault();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      Open Vault
                    </button>
                  )}
                </div>

                {/* HIM Chart Deficiencies for this Patient */}
                {(() => {
                  const openDefs = patientDeficiencies.filter(
                    (d) => d.status === 'OPEN' || d.status === 'IN_PROGRESS',
                  );
                  const overdueDefs = openDefs.filter(
                    (d) => d.dueAt && new Date(d.dueAt).getTime() < Date.now(),
                  );
                  return (
                    <div className="rounded-lg border border-slate-200 p-3.5 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-navy" />
                          <h3 className="text-xs font-bold uppercase tracking-wide text-navy">
                            HIM Chart Deficiencies ({openDefs.length} Open)
                          </h3>
                        </div>
                        {overdueDefs.length > 0 && (
                          <span className="font-mono text-xs font-bold text-red-700 tabular-nums">
                            {overdueDefs.length} OVERDUE
                          </span>
                        )}
                      </div>
                      {loadingDossier ? (
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-navy" />
                          Checking chart completeness…
                        </div>
                      ) : openDefs.length === 0 ? (
                        <div className="flex items-center gap-1.5 text-xs text-teal-clinical font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          Chart is complete — no open missing documents or unsigned records.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 border-t border-slate-100">
                          {openDefs.map((def) => {
                            const isOverdue = Boolean(
                              def.dueAt && new Date(def.dueAt).getTime() < Date.now(),
                            );
                            return (
                              <div key={def.id} className="py-2 flex items-start justify-between gap-2">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono text-xs font-bold text-navy">
                                      {def.deficiencyType.replace(/_/g, ' ')}
                                    </span>
                                    {def.templateCode && (
                                      <span className="font-mono text-xs text-slate-600">
                                        {def.templateCode}
                                      </span>
                                    )}
                                    {isOverdue && (
                                      <span className="font-mono text-xs font-bold text-red-700">
                                        OVERDUE
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs font-medium text-slate-800">
                                    {def.templateTitle || def.deficiencyCode}
                                  </div>
                                  <div className="text-xs text-slate-500 tabular-nums">
                                    Assigned: {def.assignedToName || def.assignedToEmail || 'Unassigned'}
                                    {def.dueAt ? ` · Due ${new Date(def.dueAt).toLocaleDateString()}` : ''}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {def.documentId && onOpenDocument && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedPatient(null);
                                        onOpenDocument(def.documentId!);
                                      }}
                                      className="rounded-md bg-navy px-2 py-1 text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                                    >
                                      Open Doc
                                    </button>
                                  )}
                                  {canManageDeficiencies(currentUser?.role) && (
                                    <button
                                      type="button"
                                      disabled={resolvingDefId === def.id}
                                      onClick={() => void handleResolvePatientDeficiency(def.id)}
                                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                                    >
                                      {resolvingDefId === def.id ? '…' : 'Resolve'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Unified Chronological Patient Chart Dossier Timeline */}
                {(() => {
                  const fullTimeline = patientDossier?.timeline ?? [];
                  const filteredTimeline =
                    dossierFilter === 'ALL'
                      ? fullTimeline
                      : fullTimeline.filter((item) => item.kind === dossierFilter);
                  const filterTabs: Array<{
                    id: 'ALL' | PatientDossierEntryKind;
                    label: string;
                    count: number;
                  }> = [
                    {id: 'ALL', label: 'All', count: fullTimeline.length},
                    {
                      id: 'DOCUMENT',
                      label: 'Forms',
                      count: fullTimeline.filter((i) => i.kind === 'DOCUMENT').length,
                    },
                    {
                      id: 'VAULT_FILE',
                      label: 'Vault Scans',
                      count: fullTimeline.filter((i) => i.kind === 'VAULT_FILE').length,
                    },
                    {
                      id: 'DEFICIENCY',
                      label: 'Deficiencies',
                      count: fullTimeline.filter((i) => i.kind === 'DEFICIENCY').length,
                    },
                    {
                      id: 'BINDER',
                      label: 'Binders',
                      count: fullTimeline.filter((i) => i.kind === 'BINDER').length,
                    },
                  ];

                  return (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wide text-navy">
                          Chronological Patient Chart Dossier ({fullTimeline.length})
                        </h3>
                        {loadingDossier && (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Loading timeline…
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 pb-2">
                        {filterTabs.map((ft) => {
                          const active = dossierFilter === ft.id;
                          return (
                            <button
                              key={ft.id}
                              type="button"
                              onClick={() => setDossierFilter(ft.id)}
                              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                                active
                                  ? 'bg-navy text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {ft.label}{' '}
                              <span className={`font-mono tabular-nums ${active ? 'text-white/80' : 'text-slate-500'}`}>
                                {ft.count}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {!loadingDossier && filteredTimeline.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center space-y-3">
                          <div className="space-y-1">
                            <p className="text-xs font-bold text-navy">
                              {dossierFilter === 'ALL'
                                ? 'No chart artifacts filed for this patient yet'
                                : `No ${filterTabs.find((f) => f.id === dossierFilter)?.label.toLowerCase()} in this chart`}
                            </p>
                            <p className="text-xs text-slate-500 max-w-sm mx-auto">
                              Start a structured clinical form or index scanned consents &amp; diagnostic packets under MRN{' '}
                              <span className="font-mono font-semibold text-navy">{selectedPatient.mrn}</span>.
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const p = selectedPatient;
                                setSelectedPatient(null);
                                onStartFormForPatient(p);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-md bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                            >
                              <FilePlus2 className="w-3.5 h-3.5" />
                              New Clinical Form
                            </button>
                            {onOpenCaptureQueue && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPatient(null);
                                  onOpenCaptureQueue();
                                }}
                                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                              >
                                <ScanLine className="w-3.5 h-3.5" />
                                Open Scan Queue
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-200 border border-slate-200 rounded-md overflow-hidden">
                          {filteredTimeline.map((item) => {
                            const registerMatches =
                              item.kind === 'DOCUMENT'
                                ? registerMatchesByDocId.get(item.id) ?? []
                                : [];
                            const kindLabel =
                              item.kind === 'DOCUMENT'
                                ? 'Clinical Form'
                                : item.kind === 'VAULT_FILE'
                                  ? 'Vault Scan'
                                  : item.kind === 'DEFICIENCY'
                                    ? 'Deficiency'
                                    : 'Binder';
                            const KindIcon =
                              item.kind === 'DOCUMENT'
                                ? FileText
                                : item.kind === 'VAULT_FILE'
                                  ? Archive
                                  : item.kind === 'DEFICIENCY'
                                    ? AlertTriangle
                                    : FolderKanban;
                            const statusLabel =
                              item.kind === 'DOCUMENT' && item.status in STATUS_LABELS
                                ? STATUS_LABELS[item.status as keyof typeof STATUS_LABELS]
                                : item.status;

                            return (
                              <div
                                key={item.entryKey}
                                className="p-3 bg-white hover:bg-slate-50/70 transition-colors flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                    <KindIcon className="w-3.5 h-3.5 text-navy shrink-0" />
                                    <span className="font-bold uppercase tracking-wide text-navy">
                                      {kindLabel}
                                    </span>
                                    <span className="font-mono font-semibold text-slate-700">
                                      {item.uid}
                                    </span>
                                    <span className="text-slate-400">·</span>
                                    {item.kind === 'DOCUMENT' ? (
                                      <DocumentStatusBadge recordKey={item.entryKey} status={item.status} label={statusLabel} />
                                    ) : (
                                      <span className="font-semibold text-slate-600">{statusLabel}</span>
                                    )}
                                    {item.legalHold && (
                                      <>
                                        <span className="text-slate-400">·</span>
                                        <span className="font-bold text-amber-800">LEGAL HOLD</span>
                                      </>
                                    )}
                                    {item.isOverdue && (
                                      <>
                                        <span className="text-slate-400">·</span>
                                        <span className="font-bold text-red-700">OVERDUE</span>
                                      </>
                                    )}
                                  </div>
                                  <div className="text-xs font-semibold text-slate-900">
                                    {item.title}
                                  </div>
                                  <div className="text-xs text-slate-500 tabular-nums">
                                    {item.departmentCode} · {item.subtitle} ·{' '}
                                    {new Date(item.timestamp).toLocaleDateString()}
                                  </div>
                                  {item.tags && item.tags.length > 0 && (
                                    <div className="font-mono text-xs text-slate-500">
                                      #{item.tags.slice(0, 4).join(' · #')}
                                    </div>
                                  )}
                                  {registerMatches.length > 0 && (
                                    <div className="mt-1 space-y-1 border-t border-slate-100 pt-1">
                                      {registerMatches.slice(0, 3).map((m, idx) => (
                                        <div key={idx} className="text-xs text-slate-700 leading-snug">
                                          <span className="font-semibold text-navy">{m.kind}</span>
                                          {m.date ? ` · ${m.date}` : ''}
                                          {m.dx ? ` · ${m.dx}` : ''}
                                          {m.outcome ? ` · ${m.outcome}` : ''}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {item.kind === 'DOCUMENT' && onOpenDocument && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedPatient(null);
                                        onOpenDocument(item.id);
                                      }}
                                      className="rounded-md bg-navy px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                                    >
                                      Open
                                    </button>
                                  )}
                                  {item.kind === 'VAULT_FILE' && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={downloadingVaultId === item.id}
                                        onClick={() => void handleDownloadDossierVaultFile(item.id, item.uid)}
                                        className="inline-flex items-center gap-1 rounded-md bg-navy px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                                      >
                                        <Download className="w-3 h-3" />
                                        {downloadingVaultId === item.id ? '…' : 'File'}
                                      </button>
                                      {onOpenVault && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedPatient(null);
                                            onOpenVault();
                                          }}
                                          className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                                        >
                                          Vault
                                        </button>
                                      )}
                                    </>
                                  )}
                                  {item.kind === 'DEFICIENCY' &&
                                    (item.status === 'OPEN' || item.status === 'IN_PROGRESS') &&
                                    canManageDeficiencies(currentUser?.role) && (
                                      <button
                                        type="button"
                                        disabled={resolvingDefId === item.id}
                                        onClick={() => void handleResolvePatientDeficiency(item.id)}
                                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                                      >
                                        {resolvingDefId === item.id ? '…' : 'Resolve'}
                                      </button>
                                    )}
                                  {item.kind === 'BINDER' && onOpenVault && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedPatient(null);
                                        onOpenVault();
                                      }}
                                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                                    >
                                      Binder
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        );
      })()}

      {importModalOpen && (
        <CsvImportModal
          mode="patients"
          onClose={() => setImportModalOpen(false)}
          onImported={(msg) => {
            setImportModalOpen(false);
            void loadPatients(query);
            onToast(msg);
          }}
        />
      )}

      {thermalLabelOpen && selectedPatient && (
        <ThermalLabelModal
          patientName={selectedPatient.fullName}
          patientMrn={selectedPatient.mrn}
          patientDob={selectedPatient.dateOfBirth}
          patientSex={selectedPatient.sex}
          wardRoom={[selectedPatient.wardUnit, selectedPatient.bedLabel].filter(Boolean).join(' / ')}
          onClose={() => setThermalLabelOpen(false)}
          onToast={onToast}
        />
      )}

      {chartLauncherPatient && (
        <PatientChartLauncherModal
          currentUser={currentUser}
          branding={branding}
          initialPatient={chartLauncherPatient}
          onClose={() => setChartLauncherPatient(null)}
          onLaunchTemplate={(code, patient) => {
            if (onLaunchTemplateForPatient) {
              onLaunchTemplateForPatient(code, patient);
            } else {
              onStartFormForPatient(patient);
            }
          }}
          onOpenDocument={(docId) => onOpenDocument?.(docId)}
          onBrowseAllFormsForPatient={(patient) => onStartFormForPatient(patient)}
          onToast={onToast}
        />
      )}

      {orderBundlePatient && (
        <ClosedLoopOrderBundleModal
          patient={{
            mrn: orderBundlePatient.mrn,
            fullName: orderBundlePatient.fullName,
            dateOfBirth: orderBundlePatient.dateOfBirth,
            allergies: orderBundlePatient.allergies,
            wardUnit: orderBundlePatient.wardUnit,
            bedLabel: orderBundlePatient.bedLabel,
          }}
          onClose={() => setOrderBundlePatient(null)}
          onCompleted={() => {
            if (selectedPatient) {
              void loadPatientDossier(selectedPatient.mrn);
            }
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
}
