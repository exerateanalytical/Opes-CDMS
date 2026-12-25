import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  BedDouble,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileText,
  FlaskConical,
  Link2,
  Pill,
  RefreshCw,
  Scan,
  Stethoscope,
} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {apiFetch} from '../lib/api.ts';
import type {DocumentInstance, HospitalBranding, PatientRecord, UserProfile} from '../shared/types.ts';
import {ClinicalOrdersView} from './ClinicalOrdersView.tsx';
import {DoctorConsultationFlow} from './DoctorConsultationFlow.tsx';
import {WardCensusView} from './WardCensusView.tsx';

export type DoctorTab = 'consultations' | 'prescriptions' | 'lab' | 'imaging' | 'cosigns' | 'wards';

interface WorkspaceSummary {
  pendingCosigns: number;
  draftNotes: number;
  rxOpen: number;
  labOpen: number;
  imgOpen: number;
  healthNetworkSent: number;
  healthNetworkPending: number;
  healthNetworkFailed: number;
  consentedHealthIds: number;
}

interface DoctorWorkspaceViewProps {
  currentUser: UserProfile | null;
  patients: PatientRecord[];
  documents: DocumentInstance[];
  branding?: HospitalBranding;
  activeTenantId?: number | null;
  activeTab?: DoctorTab;
  newConsultSignal?: number;
  onSelectSection?: (section: DoctorTab) => void;
  onNewConsultation?: () => void;
  onOpenDocument?: (docId: number) => void;
  onOpenPatient?: (mrn: string) => void;
  onOpenPatients?: () => void;
  onRefreshDocuments?: () => void;
}

export function DoctorWorkspaceView({
  currentUser,
  patients,
  documents,
  branding,
  activeTenantId,
  activeTab = 'consultations',
  newConsultSignal = 0,
  onSelectSection,
  onNewConsultation,
  onOpenDocument,
  onOpenPatient,
  onOpenPatients,
  onRefreshDocuments,
}: DoctorWorkspaceViewProps) {
  const {t} = useLanguage();
  const tab = activeTab;
  const [showFlow, setShowFlow] = useState(true);

  useEffect(() => {
    if (newConsultSignal > 0) {
      setShowFlow(true);
    }
  }, [newConsultSignal]);
  const [summary, setSummary] = useState<WorkspaceSummary>({
    pendingCosigns: 0,
    draftNotes: 0,
    rxOpen: 0,
    labOpen: 0,
    imgOpen: 0,
    healthNetworkSent: 0,
    healthNetworkPending: 0,
    healthNetworkFailed: 0,
    consentedHealthIds: 0,
  });
  const [loadingSummary, setLoadingSummary] = useState(false);

  const loadSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const headers: Record<string, string> = {};
      if (activeTenantId && activeTenantId > 0) {
        headers['X-OPES-Tenant-Id'] = String(activeTenantId);
      }
      const data = await apiFetch<WorkspaceSummary>('/api/v1/doctor/workspace-summary', {headers});
      setSummary(data);
    } catch {
      // Non-fatal
    } finally {
      setLoadingSummary(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const recentConsultations = useMemo(
    () =>
      documents
        .filter((d) => d.documentType === 'NOTE' || d.documentType === 'ASSESSMENT' || /SOAP|CONSULT/i.test(d.templateCode))
        .slice(0, 12),
    [documents],
  );

  const pendingCosignDocs = useMemo(
    () => documents.filter((d) => d.status === 'IN_REVIEW').slice(0, 30),
    [documents],
  );

  const sectionMeta: Record<DoctorTab, {title: string; icon: typeof Stethoscope}> = {
    consultations: {title: t('docws.tabConsultations'), icon: Stethoscope},
    prescriptions: {title: t('docws.tabPrescriptions'), icon: Pill},
    lab: {title: t('docws.tabLab'), icon: FlaskConical},
    imaging: {title: t('docws.tabImaging'), icon: Scan},
    cosigns: {title: t('docws.tabCosigns'), icon: ClipboardCheck},
    wards: {title: t('docws.tabWards'), icon: BedDouble},
  };
  const ActiveSectionIcon = sectionMeta[tab].icon;

  return (
    <div className="space-y-5">
      {/* Header + Compact KPI Strip (Sidebar-controlled navigation, no inner tab bar) */}
      <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2942] tracking-tight flex items-center gap-2.5">
              <ActiveSectionIcon className="w-6 h-6 text-[#0D7A6E] shrink-0" />
              <span>{sectionMeta[tab].title}</span>
            </h1>
            <p className="text-[14.5px] text-slate-600 mt-0.5">{t('docws.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowFlow(true);
                if (onNewConsultation) {
                  onNewConsultation();
                } else if (onSelectSection) {
                  onSelectSection('consultations');
                }
              }}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-md bg-[#0D7A6E] text-white text-[14px] font-semibold hover:bg-[#0B665C] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4 shrink-0" />
              <span>{t('docws.newConsultBtn')}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadSummary()}
              className="inline-flex items-center justify-center h-10 w-10 rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
              aria-label={t('docws.refreshSummary')}
            >
              <RefreshCw className={`w-4 h-4 ${loadingSummary ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-1">
          {[
            {label: t('docws.kpiCosigns'), value: summary.pendingCosigns, target: 'cosigns' as DoctorTab},
            {label: t('docws.kpiRx'), value: summary.rxOpen, target: 'prescriptions' as DoctorTab},
            {label: t('docws.kpiLab'), value: summary.labOpen, target: 'lab' as DoctorTab},
            {label: t('docws.kpiImaging'), value: summary.imgOpen, target: 'imaging' as DoctorTab},
            {label: t('docws.kpiHealthId'), value: summary.healthNetworkSent, icon: Link2},
          ].map((k) => {
            const isTargetActive = k.target && tab === k.target;
            const clickable = Boolean(k.target && onSelectSection);
            return clickable ? (
              <button
                key={k.label}
                type="button"
                onClick={() => k.target && onSelectSection?.(k.target)}
                className={`text-start border rounded-md p-3 transition-colors cursor-pointer ${
                  isTargetActive
                    ? 'border-[#0F2942] bg-slate-50'
                    : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-300 hover:bg-white'
                }`}
              >
                <div className="text-[13px] font-medium text-slate-600 truncate flex items-center gap-1.5">
                  {k.icon && <k.icon className="w-3.5 h-3.5 text-[#0D7A6E] shrink-0" />}
                  <span>{k.label}</span>
                </div>
                <div className="text-2xl font-bold text-[#0F2942] tabular-nums mt-1">{k.value}</div>
              </button>
            ) : (
              <div key={k.label} className="border border-slate-200 rounded-md p-3 bg-[#F8FAFC]">
                <div className="text-[13px] font-medium text-slate-600 truncate flex items-center gap-1.5">
                  {k.icon && <k.icon className="w-3.5 h-3.5 text-[#0D7A6E] shrink-0" />}
                  <span>{k.label}</span>
                </div>
                <div className="text-2xl font-bold text-[#0F2942] tabular-nums mt-1">{k.value}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Tab Content */}
      {tab === 'consultations' && (
        <div className="space-y-5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFlow(true)}
              className={`h-9 px-3.5 rounded-md text-[13.5px] font-semibold border cursor-pointer ${
                showFlow
                  ? 'bg-[#0D7A6E] text-white border-[#0D7A6E]'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {t('docflow.title')}
            </button>
            <button
              type="button"
              onClick={() => setShowFlow(false)}
              className={`h-9 px-3.5 rounded-md text-[13.5px] font-semibold border cursor-pointer ${
                !showFlow
                  ? 'bg-[#0D7A6E] text-white border-[#0D7A6E]'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {t('docws.recentConsults')} ({recentConsultations.length})
            </button>
          </div>

          {showFlow ? (
            <DoctorConsultationFlow
              currentUser={currentUser}
              patients={patients}
              branding={branding}
              activeTenantId={activeTenantId}
              onSaved={() => {
                void loadSummary();
                if (onRefreshDocuments) onRefreshDocuments();
              }}
              onOpenPatients={onOpenPatients}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-100">
              {recentConsultations.length === 0 ? (
                <div className="p-8 text-center text-[14.5px] text-slate-500">
                  {t('docws.noConsultsYet')}
                </div>
              ) : (
                recentConsultations.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-[#0F2942] truncate flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#0D7A6E] shrink-0" />
                        <span>{doc.patientName || doc.title}</span>
                      </div>
                      <div className="text-[13px] text-slate-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span dir="ltr" className="font-mono">{doc.uid}</span>
                        {doc.patientMrn && <span dir="ltr" className="font-mono">{doc.patientMrn}</span>}
                        <span>{doc.status}</span>
                        <span>{new Date(doc.updatedAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                    {onOpenDocument && (
                      <button
                        type="button"
                        onClick={() => onOpenDocument(doc.id)}
                        className="h-9 px-3.5 rounded-md border border-slate-300 bg-white text-[13.5px] font-semibold text-[#0F2942] hover:bg-slate-100 cursor-pointer shrink-0 self-start sm:self-center"
                      >
                        {t('docws.openChart')}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'prescriptions' && (
        <ClinicalOrdersView
          patients={patients}
          activeTenantId={activeTenantId}
          initialTypeFilter="PHARMACY"
          onOpenDocument={onOpenDocument}
          onOpenPatient={onOpenPatient}
        />
      )}

      {tab === 'lab' && (
        <ClinicalOrdersView
          patients={patients}
          activeTenantId={activeTenantId}
          initialTypeFilter="LAB"
          onOpenDocument={onOpenDocument}
          onOpenPatient={onOpenPatient}
        />
      )}

      {tab === 'imaging' && (
        <ClinicalOrdersView
          patients={patients}
          activeTenantId={activeTenantId}
          initialTypeFilter="IMAGING"
          onOpenDocument={onOpenDocument}
          onOpenPatient={onOpenPatient}
        />
      )}

      {tab === 'cosigns' && (
        <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-100">
          <div className="p-4 flex items-center justify-between">
            <h2 className="font-bold text-[#0F2942] text-base">{t('docws.tabCosigns')}</h2>
            <span className="text-[13.5px] text-slate-600 tabular-nums">{pendingCosignDocs.length}</span>
          </div>
          {pendingCosignDocs.length === 0 ? (
            <div className="p-8 text-center text-[14.5px] text-slate-500 flex flex-col items-center gap-2">
              <CheckCircle2 className="w-6 h-6 text-[#0D7A6E]" />
              <span>{t('docws.noCosigns')}</span>
            </div>
          ) : (
            pendingCosignDocs.map((doc) => (
              <div
                key={doc.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[15px] text-[#0F2942] truncate">{doc.title}</div>
                  <div className="text-[13px] text-slate-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>{doc.patientName || '—'}</span>
                    <span dir="ltr" className="font-mono">{doc.uid}</span>
                    <span>{doc.status}</span>
                    <span>{doc.authorName}</span>
                  </div>
                </div>
                {onOpenDocument && (
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc.id)}
                    className="h-9 px-3.5 rounded-md bg-[#0F2942] text-white text-[13.5px] font-semibold hover:bg-[#173B5C] cursor-pointer shrink-0 self-start sm:self-center"
                  >
                    {t('docws.reviewSign')}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'wards' && (
        <WardCensusView
          patients={patients}
          activeTenantId={activeTenantId}
          onOpenPatient={onOpenPatient}
        />
      )}
    </div>
  );
}
