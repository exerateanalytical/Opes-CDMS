import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  Eye,
  FileCheck2,
  FileText,
  FlaskConical,
  FolderArchive,
  Lock,
  MessageSquareWarning,
  Plus,
  Search,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {
  getDefaultResearchTabForRole,
  isReadOnlyInspectorRole,
  normalizeRole,
} from '../shared/permissions.ts';
import {
  DIA_TMF_ZONES,
  PART_11_SIGNATURE_MEANINGS,
  type StudyVisitScheduleItem,
} from '../shared/research-suite.ts';
import type {TemplateSchema, UserProfile} from '../shared/types.ts';

interface StudySummary {
  id: number;
  protocolId: string;
  title: string;
  shortTitle: string;
  phase: string;
  therapeuticArea: string;
  sponsorName: string;
  regulatoryFramework: string;
  registryId: string;
  status: string;
  targetEnrollment: number;
  armsJson: string[];
  visitScheduleJson: StudyVisitScheduleItem[];
  databaseLockedAt: string | null;
  databaseLockedBy: string;
  databaseLockHash: string;
  metrics: {
    sitesCount: number;
    enrolledCount: number;
    crfsCount: number;
    sdvVerifiedCount: number;
    openQueries: number;
    answeredQueries: number;
    etmfTotal: number;
    etmfFiled: number;
    etmfApproved: number;
    etmfCompletenessPct: number;
  };
}

interface StudySite {
  id: number;
  siteNumber: string;
  siteName: string;
  country: string;
  principalInvestigator: string;
  irbApprovalNumber: string;
  irbExpiryDate: string;
  status: string;
  enrollmentTarget: number;
}

interface StudySubject {
  id: number;
  siteId: number;
  subjectCode: string;
  linkedPatientMrn: string;
  initials: string;
  armName: string;
  randomizationCode: string;
  screeningDate: string;
  consentVersion: string;
  status: string;
  lockedAt: string | null;
}

interface EdcCrfRecord {
  id: number;
  studyId: number;
  siteId: number;
  subjectId: number;
  visitCode: string;
  visitLabel: string;
  templateCode: string;
  formDataJson: Record<string, unknown>;
  status: string;
  sdvVerifiedBy: string;
  sdvVerifiedAt: string | null;
  piSignedBy: string;
  piSignatureMeaning: string;
  piSignedAt: string | null;
  contentHash: string;
  lockedAt: string | null;
}

interface EdcQuery {
  id: number;
  crfRecordId: number | null;
  subjectCode: string;
  visitCode: string;
  templateCode: string;
  fieldKey: string;
  queryType: string;
  severity: string;
  status: string;
  questionText: string;
  responseText: string;
  openedBy: string;
  answeredBy: string;
  closedBy: string;
  openedAt: string;
}

interface EtmfArtifact {
  id: number;
  siteId: number | null;
  zoneCode: string;
  sectionCode: string;
  artifactCode: string;
  artifactName: string;
  level: string;
  templateCode: string;
  versionLabel: string;
  status: string;
  effectiveDate: string;
  expiryDate: string;
  fileReference: string;
  notes: string;
  contentHash: string;
  qcReviewerName: string;
  signedByName: string;
  signatureMeaning: string;
  inspectionCritical: boolean;
}

interface ResearchTemplateLite {
  code: string;
  title: string;
  departmentCode: string;
  category: string;
  description: string;
  schemaJson: TemplateSchema;
}

interface StudyDetailPayload {
  study: StudySummary;
  sites: StudySite[];
  subjects: StudySubject[];
  crfs: EdcCrfRecord[];
  queries: EdcQuery[];
  artifacts: EtmfArtifact[];
  researchTemplates: ResearchTemplateLite[];
  readiness: {
    etmfCompletenessPct: number;
    criticalCompletenessPct: number;
    expiringCount: number;
    expiringArtifacts: Array<{id: number; artifactCode: string; artifactName: string; expiryDate: string}>;
    sdvPct: number;
    piSignedPct: number;
    openQueries: number;
    openCriticalQueries: number;
    readyForDatabaseLock: boolean;
    zoneSummary: Array<{
      zoneCode: string;
      zoneName: string;
      shortName: string;
      total: number;
      approved: number;
      inQc: number;
      expected: number;
      completenessPct: number;
    }>;
  };
}

interface GapScanPayload {
  studyId: number;
  protocolId: string;
  studyTitle: string;
  scannedAt: string;
  summary: {
    overallReadinessPct: number;
    etmfCompletenessPct: number;
    crfCoveragePct: number;
    avgFieldCompletenessPct: number;
    totalGaps: number;
    criticalGaps: number;
    warningGaps: number;
    missingEtmfDocsCount: number;
    missingScheduledCrfsCount: number;
    crfsWithMissingFieldsCount: number;
    totalMissingFieldsCount: number;
    expiringDocumentsCount: number;
    openQueriesCount: number;
    catalogGapsCount: number;
  };
  missingEtmfDocs: Array<{
    id: string;
    zoneCode: string;
    zoneName: string;
    artifactCode: string;
    artifactName: string;
    level: 'TRIAL' | 'COUNTRY' | 'SITE';
    siteId: number | null;
    siteLabel: string;
    templateCode: string;
    inspectionCritical: boolean;
    gapType: 'MISSING_ARTIFACT' | 'PENDING_QC_APPROVAL' | 'MISSING_PART11_SIGNATURE';
    severity: 'CRITICAL' | 'WARNING';
    reason: string;
    existingArtifactId?: number;
  }>;
  missingScheduledCrfs: Array<{
    id: string;
    subjectId: number;
    subjectCode: string;
    siteId: number | null;
    siteNumber: string;
    visitCode: string;
    visitLabel: string;
    templateCode: string;
    templateTitle: string;
    severity: 'CRITICAL' | 'WARNING';
    reason: string;
  }>;
  missingFieldGaps: Array<{
    crfId: number;
    subjectId: number;
    subjectCode: string;
    visitCode: string;
    visitLabel: string;
    templateCode: string;
    templateTitle: string;
    status: string;
    requiredFieldsTotal: number;
    requiredFieldsCompleted: number;
    completenessPct: number;
    missingWorkflowSteps: string[];
    missingFields: Array<{key: string; label: string; sectionTitle: string; type: string}>;
    severity: 'CRITICAL' | 'WARNING';
  }>;
  expiringDocuments: Array<{
    artifactId: number;
    zoneCode: string;
    artifactCode: string;
    artifactName: string;
    expiryDate: string;
    daysRemaining: number;
    severity: 'CRITICAL' | 'WARNING';
  }>;
  catalogAudit: {
    scannedAt: string;
    totalTemplates: number;
    edcTemplatesCount: number;
    etmfTemplatesCount: number;
    diaZonesCovered: number;
    totalFieldsAudited: number;
    totalRequiredFieldsAudited: number;
    gapsCount: number;
    status: string;
    findings: Array<{templateCode: string; severity: string; category: string; message: string}>;
  };
}

export type ResearchTab = 'overview' | 'edc' | 'queries' | 'etmf' | 'gaps' | 'forms';

interface ResearchSuiteViewProps {
  currentUser: UserProfile | null;
  initialTab?: ResearchTab;
  initialTabNonce?: number;
  onToast: (msg: string) => void;
  onOpenTemplateCode?: (templateCode: string) => void;
}

export function ResearchSuiteView({
  currentUser,
  initialTab,
  initialTabNonce,
  onToast,
  onOpenTemplateCode,
}: ResearchSuiteViewProps) {
  const roleCode = normalizeRole(currentUser?.role);
  const forcedInspector = isReadOnlyInspectorRole(currentUser?.role);
  const initialRoleTab = (): ResearchTab => {
    if (initialTab) return initialTab;
    const t = getDefaultResearchTabForRole(currentUser?.role);
    return t === 'templates' ? 'forms' : t;
  };
  const [tab, setTab] = useState<ResearchTab>(initialRoleTab);
  const [studies, setStudies] = useState<StudySummary[]>([]);
  const [selectedStudyId, setSelectedStudyId] = useState<number | null>(null);
  const [detail, setDetail] = useState<StudyDetailPayload | null>(null);
  const [gapScan, setGapScan] = useState<GapScanPayload | null>(null);
  const [scanningGaps, setScanningGaps] = useState(false);
  const [autoFillingEtmf, setAutoFillingEtmf] = useState(false);
  const [gapSubFilter, setGapSubFilter] = useState<'ALL' | 'ETMF' | 'CRFS' | 'FIELDS' | 'EXPIRY' | 'CATALOG'>('ALL');
  const [loading, setLoading] = useState(true);
  const [inspectorToggle, setInspectorToggle] = useState(forcedInspector);
  const inspectorMode = forcedInspector || inspectorToggle;

  useEffect(() => {
    if (initialTab && initialTabNonce) {
      setTab(initialTab);
      return;
    }
    const nextTab = getDefaultResearchTabForRole(currentUser?.role);
    setTab(nextTab === 'templates' ? 'forms' : nextTab);
    if (isReadOnlyInspectorRole(currentUser?.role)) {
      setInspectorToggle(true);
    }
  }, [currentUser?.role, initialTab, initialTabNonce]);

  // Filters
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [etmfSearch, setEtmfSearch] = useState('');
  const [queryStatusFilter, setQueryStatusFilter] = useState<'ALL' | 'OPEN' | 'ANSWERED' | 'CLOSED'>('ALL');
  const [formsFilter, setFormsFilter] = useState<'ALL' | 'EDC' | 'ETMF'>('ALL');
  const [formsSearch, setFormsSearch] = useState('');

  // Modals
  const [showCreateStudy, setShowCreateStudy] = useState(false);
  const [showAddSite, setShowAddSite] = useState(false);
  const [showEnrollSubject, setShowEnrollSubject] = useState(false);
  const [showNewQuery, setShowNewQuery] = useState(false);
  const [showNewEtmf, setShowNewEtmf] = useState(false);

  // Inline eCRF editor state
  const [activeCrfCell, setActiveCrfCell] = useState<{
    subject: StudySubject;
    visit: StudyVisitScheduleItem;
    templateCode: string;
    existing: EdcCrfRecord | null;
  } | null>(null);
  const [crfDraftValues, setCrfDraftValues] = useState<Record<string, unknown>>({});
  const [part11Meaning, setPart11Meaning] = useState<string>(PART_11_SIGNATURE_MEANINGS[1].code);
  const [saving, setSaving] = useState(false);

  // Query inline answer state
  const [answeringQueryId, setAnsweringQueryId] = useState<number | null>(null);
  const [answerText, setAnswerText] = useState('');

  // Form states for creation modals
  const [studyForm, setStudyForm] = useState({
    protocolId: '',
    title: '',
    phase: 'PHASE_III',
    therapeuticArea: 'Infectious Disease',
    sponsorName: '',
    registryId: '',
    targetEnrollment: 150,
    initialSiteName: '',
    initialSiteCountry: 'Cameroon',
    initialPiName: currentUser?.displayName || '',
  });
  const [siteForm, setSiteForm] = useState({
    siteNumber: 'SITE-003',
    siteName: '',
    country: 'Cameroon',
    principalInvestigator: '',
    irbApprovalNumber: '',
    irbExpiryDate: '2027-08-31',
    enrollmentTarget: 60,
  });
  const [enrollForm, setEnrollForm] = useState({
    siteId: 0,
    subjectCode: '',
    linkedPatientMrn: '',
    initials: '',
    armName: '',
    consentVersion: 'ICF v2.1 EN/FR',
  });
  const [queryForm, setQueryForm] = useState({
    subjectCode: '',
    visitCode: 'V2_BASE',
    templateCode: 'EDC-CRF-007',
    fieldKey: '',
    severity: 'WARNING',
    questionText: '',
  });
  const [etmfForm, setEtmfForm] = useState({
    zoneCode: '05',
    artifactCode: '05.04.03',
    artifactName: '',
    level: 'SITE' as 'TRIAL' | 'COUNTRY' | 'SITE',
    templateCode: 'ETMF-Z05-006',
    versionLabel: 'v1.0',
    effectiveDate: new Date().toISOString().slice(0, 10),
    expiryDate: '',
    fileReference: '',
    notes: '',
    inspectionCritical: true,
  });

  const loadStudies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/v1/research/studies');
      if (!res.ok) throw new Error('Unable to load clinical studies');
      const data = await res.json();
      const list: StudySummary[] = data.studies || [];
      setStudies(list);
      setSelectedStudyId((prev) => {
        if (prev && list.some((s) => s.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to load Research Suite');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  const loadGapScan = useCallback(async (id: number) => {
    setScanningGaps(true);
    try {
      const res = await authFetch(`/api/v1/research/studies/${id}/gap-scan`);
      if (!res.ok) return;
      const payload: GapScanPayload = await res.json();
      setGapScan(payload);
    } catch {
      // handled gracefully
    } finally {
      setScanningGaps(false);
    }
  }, []);

  const loadStudyDetail = useCallback(async (id: number) => {
    try {
      const res = await authFetch(`/api/v1/research/studies/${id}`);
      if (!res.ok) return;
      const data: StudyDetailPayload = await res.json();
      setDetail(data);
      if (data.sites[0] && enrollForm.siteId === 0) {
        setEnrollForm((prev) => ({
          ...prev,
          siteId: data.sites[0]!.id,
          armName: prev.armName || data.study.armsJson[0] || 'Arm A',
        }));
      }
    } catch {
      // handled gracefully
    }
  }, [enrollForm.siteId]);

  useEffect(() => {
    void loadStudies();
  }, [loadStudies]);

  useEffect(() => {
    if (selectedStudyId) {
      void loadStudyDetail(selectedStudyId);
      void loadGapScan(selectedStudyId);
    }
  }, [selectedStudyId, loadStudyDetail, loadGapScan]);

  const refreshAll = async () => {
    await loadStudies();
    if (selectedStudyId) {
      await Promise.all([loadStudyDetail(selectedStudyId), loadGapScan(selectedStudyId)]);
    }
  };

  const handleCreateStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/research/studies', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(studyForm),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to create study');
      onToast(`Study ${body.study.protocolId} created with DIA Zones 01–11 eTMF checklist.`);
      setShowCreateStudy(false);
      setSelectedStudyId(body.study.id);
      await loadStudies();
      await loadStudyDetail(body.study.id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error creating study');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudyId) return;
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/research/studies/${selectedStudyId}/sites`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(siteForm),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to add site');
      onToast(`Site ${body.site.siteNumber} added to study.`);
      setShowAddSite(false);
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error adding site');
    } finally {
      setSaving(false);
    }
  };

  const handleEnrollSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudyId) return;
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/research/studies/${selectedStudyId}/subjects`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          ...enrollForm,
          siteId: Number(enrollForm.siteId || detail?.sites[0]?.id || 0),
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to enroll subject');
      onToast(
        `Enrolled ${body.subject.subjectCode} (${body.subject.randomizationCode})${
          enrollForm.linkedPatientMrn ? ' with eSource Hospital MRN pre-fill' : ''
        }.`,
      );
      setShowEnrollSubject(false);
      setEnrollForm((p) => ({...p, subjectCode: '', linkedPatientMrn: '', initials: ''}));
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error enrolling subject');
    } finally {
      setSaving(false);
    }
  };

  const openCrfEditor = (
    subject: StudySubject,
    visit: StudyVisitScheduleItem,
    templateCode: string,
  ) => {
    const existing =
      detail?.crfs.find(
        (c) =>
          c.subjectId === subject.id &&
          c.visitCode === visit.visitCode &&
          c.templateCode === templateCode,
      ) ?? null;
    setActiveCrfCell({subject, visit, templateCode, existing});
    setCrfDraftValues(
      existing?.formDataJson ?? {
        protocol_id: detail?.study.protocolId || '',
        subject_id: subject.subjectCode,
        patient_mrn: subject.linkedPatientMrn || '',
        visit_name: visit.visitLabel,
        visit_date: new Date().toISOString().slice(0, 10),
        study_arm: subject.armName,
      },
    );
  };

  const handleSaveCrf = async (status: 'IN_PROGRESS' | 'COMPLETED') => {
    if (!activeCrfCell || !selectedStudyId) return;
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/research/studies/${selectedStudyId}/crfs`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          siteId: activeCrfCell.subject.siteId,
          subjectId: activeCrfCell.subject.id,
          visitCode: activeCrfCell.visit.visitCode,
          visitLabel: activeCrfCell.visit.visitLabel,
          templateCode: activeCrfCell.templateCode,
          formData: crfDraftValues,
          status,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to save eCRF');
      const autoMsg =
        Array.isArray(body.autoQueriesRaised) && body.autoQueriesRaised.length > 0
          ? ` Auto-Edit Check raised ${body.autoQueriesRaised.length} query (${body.autoQueriesRaised.join(', ')}).`
          : '';
      onToast(`eCRF ${activeCrfCell.templateCode} saved (${status}).${autoMsg}`);
      setActiveCrfCell((prev) => (prev ? {...prev, existing: body.record} : null));
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleCrfTransition = async (action: 'SDV_VERIFY' | 'PI_SIGN' | 'LOCK') => {
    if (!activeCrfCell?.existing) return;
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/research/crfs/${activeCrfCell.existing.id}/transition`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action, signatureMeaning: part11Meaning}),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Workflow action failed');
      onToast(`eCRF updated: ${body.record.status} (21 CFR Part 11 audit recorded).`);
      setActiveCrfCell((prev) => (prev ? {...prev, existing: body.record} : null));
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Transition failed');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudyId) return;
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/research/studies/${selectedStudyId}/queries`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(queryForm),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to open query');
      onToast(`Data query opened for ${queryForm.subjectCode}.`);
      setShowNewQuery(false);
      setQueryForm((p) => ({...p, questionText: '', fieldKey: ''}));
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to open query');
    } finally {
      setSaving(false);
    }
  };

  const handleQueryAction = async (queryId: number, action: 'ANSWER' | 'CLOSE' | 'REOPEN', responseText?: string) => {
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/research/queries/${queryId}`, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action, responseText}),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Query update failed');
      onToast(`Query #${queryId} marked ${body.query.status}.`);
      setAnsweringQueryId(null);
      setAnswerText('');
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error updating query');
    } finally {
      setSaving(false);
    }
  };

  const handleFileEtmf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudyId) return;
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/research/studies/${selectedStudyId}/etmf`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          ...etmfForm,
          sectionCode: etmfForm.artifactCode.slice(0, 5),
          siteId: etmfForm.level === 'SITE' ? detail?.sites[0]?.id ?? null : null,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to file artifact');
      onToast(`Filed eTMF artifact ${body.artifact.artifactCode} into DIA Zone ${body.artifact.zoneCode}.`);
      setShowNewEtmf(false);
      setEtmfForm((p) => ({...p, artifactName: '', fileReference: '', notes: ''}));
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Filing failed');
    } finally {
      setSaving(false);
    }
  };

  const handleApproveEtmf = async (artifactId: number) => {
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/research/etmf/${artifactId}`, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          qcApprove: true,
          signatureMeaning: 'QUALITY_REVIEW',
          effectiveDate: new Date().toISOString().slice(0, 10),
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'QC approval failed');
      onToast(`eTMF artifact ${body.artifact.artifactCode} QC-approved & 21 CFR Part 11 signed.`);
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Approval failed');
    } finally {
      setSaving(false);
    }
  };

  const handleLockDatabase = async () => {
    if (!selectedStudyId) return;
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/research/studies/${selectedStudyId}/lock-database`, {
        method: 'POST',
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Database lock blocked');
      onToast(`Study ${body.study.protocolId} Database Hard-Locked (SHA-256 sealed).`);
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lock failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadExport = async (format: 'SDTM_CSV' | 'ODM_XML') => {
    if (!selectedStudyId) return;
    try {
      const res = await authFetch(`/api/v1/research/studies/${selectedStudyId}/export?format=${format}`);
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${detail?.study.protocolId || 'STUDY'}_${format === 'ODM_XML' ? 'CDISC_ODM_1.3.2.xml' : 'SDTM_Export.csv'}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast(`Downloaded ${format === 'ODM_XML' ? 'CDISC ODM 1.3.2 XML' : 'CDISC SDTM CSV'} snapshot.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to export dataset');
    }
  };

  const handleDownloadGapReport = async () => {
    if (!selectedStudyId) return;
    try {
      const res = await authFetch(`/api/v1/research/studies/${selectedStudyId}/gap-scan/export`);
      if (!res.ok) throw new Error('Gap report export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${detail?.study.protocolId || 'STUDY'}_Inspection_Gap_Audit.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast('Downloaded Inspection Gap Audit CSV report.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to export gap audit');
    }
  };

  const handleAutoProvisionEtmf = async () => {
    if (!selectedStudyId || readOnly) return;
    setAutoFillingEtmf(true);
    try {
      const res = await authFetch(`/api/v1/research/studies/${selectedStudyId}/gap-scan/auto-fill-etmf`, {
        method: 'POST',
      });
      const body = (await res.json()) as {
        createdCount?: number;
        approvedCount?: number;
        totalResolved?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Auto-provision failed');
      onToast(
        `Resolved ${body.totalResolved ?? 0} eTMF gaps (${body.createdCount ?? 0} filed, ${body.approvedCount ?? 0} QC-approved & signed).`,
      );
      await refreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to auto-provision eTMF');
    } finally {
      setAutoFillingEtmf(false);
    }
  };

  const activeTemplateDef = useMemo(() => {
    if (!activeCrfCell || !detail) return null;
    return detail.researchTemplates.find((t) => t.code === activeCrfCell.templateCode) ?? null;
  }, [activeCrfCell, detail]);

  const filteredArtifacts = useMemo(() => {
    const list = detail?.artifacts || [];
    const q = etmfSearch.trim().toLowerCase();
    return list.filter((a) => {
      if (zoneFilter !== 'ALL' && a.zoneCode !== zoneFilter) return false;
      if (q && !`${a.artifactCode} ${a.artifactName} ${a.templateCode} ${a.status}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [detail?.artifacts, zoneFilter, etmfSearch]);

  const filteredQueries = useMemo(() => {
    const list = detail?.queries || [];
    if (queryStatusFilter === 'ALL') return list;
    return list.filter((q) => q.status === queryStatusFilter);
  }, [detail?.queries, queryStatusFilter]);

  const filteredResearchForms = useMemo(() => {
    const list = detail?.researchTemplates || [];
    const q = formsSearch.trim().toLowerCase();
    return list.filter((t) => {
      if (formsFilter !== 'ALL' && t.departmentCode !== formsFilter) return false;
      if (q && !`${t.code} ${t.title} ${t.category} ${t.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [detail?.researchTemplates, formsFilter, formsSearch]);

  const isLockedStudy = detail?.study.status === 'DATABASE_LOCKED';
  const readOnly = inspectorMode || isLockedStudy;

  return (
    <div className="space-y-6">
      {/* Top Study Control Bar */}
      <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              OPES Research &amp; Trials Suite · Clinical Data Management (EDC) &amp; electronic Trial Master File (eTMF)
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-navy">
                {detail ? `${detail.study.protocolId} — ${detail.study.shortTitle}` : 'Clinical Research & Trials Console'}
              </h1>
            </div>
            {detail && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                <span>{detail.study.phase.replace('_', ' ')}</span>
                <span aria-hidden="true">·</span>
                <span>{detail.study.therapeuticArea}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{detail.study.registryId || 'Unregistered'}</span>
                <span aria-hidden="true">·</span>
                <span className={isLockedStudy ? 'font-semibold text-red-700' : 'font-semibold text-emerald-700'}>
                  {detail.study.status.replace('_', ' ')}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Select Clinical Study"
              value={selectedStudyId ?? ''}
              onChange={(e) => setSelectedStudyId(Number(e.target.value))}
              className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-navy"
            >
              {studies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.protocolId} · {s.shortTitle}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={forcedInspector}
              onClick={() => !forcedInspector && setInspectorToggle((v) => !v)}
              className={`h-9 px-3 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                forcedInspector
                  ? 'border-amber-600 bg-amber-50 text-amber-900 cursor-not-allowed'
                  : inspectorMode
                    ? 'border-amber-600 bg-amber-50 text-amber-900 cursor-pointer'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-navy cursor-pointer'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>
                {forcedInspector
                  ? 'Inspector Role: Enforced Read-Only'
                  : inspectorMode
                    ? 'Inspector Mode: ON (Read-Only)'
                    : 'Inspector Mode'}
              </span>
            </button>

            {!inspectorMode && (
              <button
                type="button"
                onClick={() => setShowCreateStudy(true)}
                className="h-9 px-3.5 rounded-md bg-navy text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-navy-hover cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Clinical Study</span>
              </button>
            )}
          </div>
        </div>

        {/* Navigation Segmented Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(
              [
                {id: 'overview', label: 'Inspection Readiness', icon: ShieldCheck},
                {id: 'edc', label: 'EDC · eCRF Matrix', icon: Database},
                {
                  id: 'queries',
                  label: `Data Queries (${detail?.readiness.openQueries ?? 0} Open)`,
                  icon: MessageSquareWarning,
                },
                {id: 'etmf', label: 'eTMF · DIA Zones 01–11', icon: FolderArchive},
                {
                  id: 'gaps',
                  label: `Gap Scanner (${gapScan?.summary.totalGaps ?? 0})`,
                  icon: AlertTriangle,
                },
                {
                  id: 'forms',
                  label: `Trial Forms (${detail?.researchTemplates.length ?? 88})`,
                  icon: FileText,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-3 py-1.5 rounded-sm text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    tab === item.id ? 'bg-white text-navy' : 'text-slate-600 hover:text-navy'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {detail && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadExport('SDTM_CSV')}
                className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-slate-700" />
                <span>SDTM CSV</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadExport('ODM_XML')}
                className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-slate-700" />
                <span>CDISC ODM XML</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Role-Specific Command Dashboard Strip for Research Service Roles */}
      {detail &&
        (roleCode === 'PRINCIPAL_INVESTIGATOR' ||
          roleCode === 'CRA_MONITOR' ||
          roleCode === 'DATA_MANAGER' ||
          roleCode === 'REGULATORY_INSPECTOR') && (
          <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-800">
                {roleCode === 'PRINCIPAL_INVESTIGATOR'
                  ? 'Principal Investigator Trial Command Dashboard'
                  : roleCode === 'CRA_MONITOR'
                    ? 'CRA Monitoring & eTMF Inspection Audit Dashboard'
                    : roleCode === 'DATA_MANAGER'
                      ? 'Clinical Data Management (EDC) & CDISC Lock Dashboard'
                      : 'FDA / EMA / WHO Read-Only Regulatory Inspection Console'}
              </div>
              <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="font-semibold text-navy">{currentUser?.displayName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{currentUser?.staffId || roleCode}</span>
                <span aria-hidden="true">·</span>
                {roleCode === 'PRINCIPAL_INVESTIGATOR' && (
                  <span>
                    <strong className="font-mono text-navy">
                      {detail.crfs.filter((c) => !c.piSignedBy).length}
                    </strong>{' '}
                    eCRF awaiting PI 21 CFR Part 11 signature ·{' '}
                    <strong className="font-mono text-navy">
                      {detail.subjects.filter((s) => Boolean(s.linkedPatientMrn)).length}
                    </strong>{' '}
                    Hospital MRN eSource subjects
                  </span>
                )}
                {roleCode === 'CRA_MONITOR' && (
                  <span>
                    <strong className="font-mono text-navy">
                      {detail.crfs.filter((c) => !c.sdvVerifiedBy).length}
                    </strong>{' '}
                    eCRF awaiting SDV ·{' '}
                    <strong className="font-mono text-navy">
                      {gapScan?.summary.missingEtmfDocsCount ?? 0}
                    </strong>{' '}
                    eTMF doc gaps ·{' '}
                    <strong className="font-mono text-navy">
                      {gapScan?.summary.overallReadinessPct ?? detail.readiness.etmfCompletenessPct}%
                    </strong>{' '}
                    composite readiness
                  </span>
                )}
                {roleCode === 'DATA_MANAGER' && (
                  <span>
                    <strong className="font-mono text-navy">
                      {detail.readiness.openQueries}
                    </strong>{' '}
                    open edit-check queries ·{' '}
                    <strong className="font-mono text-navy">
                      {gapScan?.summary.avgFieldCompletenessPct ?? 100}%
                    </strong>{' '}
                    required-field completeness ·{' '}
                    <strong className={detail.readiness.readyForDatabaseLock ? 'text-emerald-700' : 'text-amber-700'}>
                      {detail.readiness.readyForDatabaseLock ? 'Ready for Hard-Lock' : 'Queries Blocking Lock'}
                    </strong>
                  </span>
                )}
                {roleCode === 'REGULATORY_INSPECTOR' && (
                  <span>
                    Read-only inspection enforced server-side (HTTP 403 on writes) ·{' '}
                    <strong className="font-mono text-navy">
                      {detail.readiness.etmfCompletenessPct}%
                    </strong>{' '}
                    DIA Zones 01–11 approved ·{' '}
                    <strong className="font-mono text-navy">
                      {gapScan?.catalogAudit.totalTemplates ?? 88}
                    </strong>{' '}
                    audited trial templates
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {roleCode === 'PRINCIPAL_INVESTIGATOR' && (
                <>
                  <button
                    type="button"
                    onClick={() => setTab('edc')}
                    className="h-8 px-3 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer whitespace-nowrap"
                  >
                    Sign Pending eCRFs
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEnrollSubject(true)}
                    className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer whitespace-nowrap"
                  >
                    Enroll via Hospital MRN
                  </button>
                </>
              )}
              {roleCode === 'CRA_MONITOR' && (
                <>
                  <button
                    type="button"
                    onClick={() => setTab('gaps')}
                    className="h-8 px-3 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer whitespace-nowrap"
                  >
                    Open Gap Scanner
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadGapReport()}
                    className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer whitespace-nowrap"
                  >
                    Download Audit CSV
                  </button>
                </>
              )}
              {roleCode === 'DATA_MANAGER' && (
                <>
                  <button
                    type="button"
                    onClick={() => setTab('queries')}
                    className="h-8 px-3 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer whitespace-nowrap"
                  >
                    Resolve Edit Queries
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadExport('ODM_XML')}
                    className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer whitespace-nowrap"
                  >
                    Export CDISC ODM
                  </button>
                </>
              )}
              {roleCode === 'REGULATORY_INSPECTOR' && (
                <>
                  <button
                    type="button"
                    onClick={() => setTab('etmf')}
                    className="h-8 px-3 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer whitespace-nowrap"
                  >
                    Inspect DIA Zones 01–11
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('gaps')}
                    className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer whitespace-nowrap"
                  >
                    Verify 0-Gap Readiness
                  </button>
                </>
              )}
            </div>
          </div>
        )}

      {inspectorMode && (
        <div className="bg-amber-50 border border-amber-200 rounded-md px-4 py-3 text-xs text-amber-950 flex items-center justify-between gap-3">
          <span>
            <strong>
              {forcedInspector
                ? 'Regulatory Inspector Account (Enforced Read-Only):'
                : 'Regulatory Inspector Read-Only View Active:'}
            </strong>{' '}
            All eCRF edits, query modifications, and eTMF uploads are disabled. Auditors can inspect DIA Zones 01–11 completeness, SHA-256 content hashes, 21 CFR Part 11 signatures, and export CDISC ODM/SDTM snapshots.
          </span>
          {!forcedInspector && (
            <button
              type="button"
              onClick={() => setInspectorToggle(false)}
              className="font-semibold underline cursor-pointer whitespace-nowrap"
            >
              Exit Inspector Mode
            </button>
          )}
        </div>
      )}

      {loading && !detail ? (
        <div className="bg-white border border-slate-200 rounded-md p-8 text-sm text-slate-500">
          Loading clinical study workspace, eCRF visit matrix, and DIA eTMF binder...
        </div>
      ) : !detail ? (
        <div className="bg-white border border-slate-200 rounded-md p-8 text-center space-y-3">
          <p className="text-sm text-slate-600">No clinical trials created yet.</p>
          <button
            type="button"
            onClick={() => setShowCreateStudy(true)}
            className="px-4 py-2 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer"
          >
            Create First Clinical Study
          </button>
        </div>
      ) : (
        <>
          {/* ── TAB 1: OVERVIEW & INSPECTION READINESS ─────────────────────── */}
          {tab === 'overview' && (
            <div className="space-y-6">
              {/* 4 KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-md p-4 space-y-1">
                  <div className="text-xs text-slate-500">Enrolled / Target</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-navy">
                    {detail.subjects.length} / {detail.study.targetEnrollment}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Across {detail.sites.length} active trial {detail.sites.length === 1 ? 'site' : 'sites'}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-md p-4 space-y-1">
                  <div className="text-xs text-slate-500">eTMF Inspection Readiness</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-emerald-800">
                    {detail.readiness.etmfCompletenessPct}%
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Critical artifacts: {detail.readiness.criticalCompletenessPct}% QC-approved
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-md p-4 space-y-1">
                  <div className="text-xs text-slate-500">EDC Source Verification (SDV)</div>
                  <div className="font-mono tabular-nums text-2xl font-bold text-teal-800">
                    {detail.readiness.sdvPct}%
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {detail.crfs.length} eCRFs · {detail.readiness.piSignedPct}% PI Part 11 signed
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-md p-4 space-y-1">
                  <div className="text-xs text-slate-500">Open Data Queries</div>
                  <div className={`font-mono tabular-nums text-2xl font-bold ${detail.readiness.openQueries > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {detail.readiness.openQueries}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {detail.readiness.openCriticalQueries} critical · {detail.readiness.expiringCount} expiring eTMF doc(s)
                  </div>
                </div>
              </div>

              {/* DIA 11-Zone Completeness Matrix */}
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-navy">
                      DIA TMF Reference Model v3.3.1 — 11-Zone Completeness
                    </h2>
                    <p className="text-xs text-slate-500">
                      Click any regulatory zone to inspect artifacts, run QC approval, or launch its official eTMF form.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('etmf')}
                    className="text-xs font-semibold text-teal-800 hover:text-navy cursor-pointer"
                  >
                    Open Full eTMF Binder →
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {detail.readiness.zoneSummary.map((z) => (
                    <button
                      key={z.zoneCode}
                      type="button"
                      onClick={() => {
                        setZoneFilter(z.zoneCode);
                        setTab('etmf');
                      }}
                      className="text-start border border-slate-200 rounded-md p-3.5 hover:border-navy transition-colors cursor-pointer space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-navy">
                          Zone {z.zoneCode} · {z.shortName}
                        </span>
                        <span className="font-mono tabular-nums text-xs font-bold text-teal-800">
                          {z.completenessPct}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${z.completenessPct === 100 ? 'bg-emerald-600' : z.completenessPct >= 50 ? 'bg-teal-600' : 'bg-amber-500'}`}
                          style={{width: `${z.completenessPct}%`}}
                        />
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        {z.approved}/{z.total} approved · {z.inQc} QC · {z.expected} expected
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Clinical Sites + Database Lock Panel */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-md p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-navy">
                      Participating Clinical Trial Sites ({detail.sites.length})
                    </h2>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => setShowAddSite(true)}
                        className="h-8 px-3 rounded-md border border-slate-300 text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Site</span>
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-start border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pe-3 text-start font-semibold">Site</th>
                          <th className="py-2 px-3 text-start font-semibold">Principal Investigator</th>
                          <th className="py-2 px-3 text-start font-semibold">IRB Approval / Expiry</th>
                          <th className="py-2 ps-3 text-end font-semibold">Subjects</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.sites.map((site) => {
                          const count = detail.subjects.filter((s) => s.siteId === site.id).length;
                          return (
                            <tr key={site.id}>
                              <td className="py-2.5 pe-3 align-top">
                                <div className="font-mono font-semibold text-navy">{site.siteNumber}</div>
                                <div className="text-slate-600">{site.siteName} ({site.country})</div>
                              </td>
                              <td className="py-2.5 px-3 align-top text-slate-700">{site.principalInvestigator}</td>
                              <td className="py-2.5 px-3 align-top font-mono tabular-nums text-slate-600">
                                <div>{site.irbApprovalNumber || 'Pending'}</div>
                                <div className="text-[11px] text-slate-500">Exp: {site.irbExpiryDate || '—'}</div>
                              </td>
                              <td className="py-2.5 ps-3 align-top text-end font-mono tabular-nums font-semibold text-navy">
                                {count} / {site.enrollmentTarget}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Database Lock & Expiring Alerts */}
                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4 flex flex-col justify-between">
                  <div className="space-y-3">
                    <h2 className="font-display text-base font-bold text-navy">
                      Database Lock &amp; Expiry Watch
                    </h2>
                    {detail.readiness.expiringArtifacts.length > 0 ? (
                      <div className="border border-amber-200 bg-amber-50/70 rounded-md p-3 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Expiring Within 60 Days ({detail.readiness.expiringArtifacts.length})</span>
                        </div>
                        {detail.readiness.expiringArtifacts.map((ex) => (
                          <div key={ex.id} className="text-[11px] text-amber-950 font-mono">
                            {ex.artifactCode} · {ex.artifactName} (Exp: {ex.expiryDate})
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-emerald-800">No eTMF artifacts expiring within 60 days.</div>
                    )}

                    <div className="text-xs text-slate-600 leading-relaxed pt-2 border-t border-slate-100">
                      Hard-locking freezes all subject eCRFs, seals a study-level SHA-256 dataset digest, and prepares final CDISC ODM/SDTM statistical release. Requires <strong>0 open queries</strong>.
                    </div>
                  </div>

                  {isLockedStudy ? (
                    <div className="border border-emerald-200 bg-emerald-50 rounded-md p-3 text-xs text-emerald-950 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Study Database Hard-Locked</span>
                      </div>
                      <div className="font-mono text-[11px] break-all">
                        By {detail.study.databaseLockedBy} · Hash: {detail.study.databaseLockHash.slice(0, 18)}…
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={readOnly || saving || detail.readiness.openQueries > 0}
                      onClick={() => void handleLockDatabase()}
                      className="w-full min-h-[40px] px-4 py-2 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        {detail.readiness.openQueries > 0
                          ? `Resolve ${detail.readiness.openQueries} Open Query to Lock`
                          : 'Execute Study Database Hard-Lock'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 2: EDC · eCRF SUBJECT VISIT MATRIX ─────────────────────── */}
          {tab === 'edc' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-navy">
                      Electronic Case Report Form (eCRF) Subject × Visit Matrix
                    </h2>
                    <p className="text-xs text-slate-500">
                      Click any visit form button to enter clinical trial data, trigger automated range checks, run CRA SDV, or apply 21 CFR Part 11 Investigator sign-off.
                    </p>
                  </div>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => setShowEnrollSubject(true)}
                      className="h-9 px-3.5 rounded-md bg-navy text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-navy-hover cursor-pointer whitespace-nowrap"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Enroll &amp; Randomize Subject</span>
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-start border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                        <th className="py-3 px-3 text-start font-semibold min-w-[180px]">Subject / eSource MRN</th>
                        {(detail.study.visitScheduleJson || []).map((v) => (
                          <th key={v.visitCode} className="py-3 px-3 text-start font-semibold min-w-[155px]">
                            <div>{v.visitLabel}</div>
                            <div className="font-mono text-[10px] text-slate-400">
                              Day {v.targetDay} (±{v.windowDays}d)
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.subjects.map((subj) => (
                        <tr key={subj.id} className="hover:bg-slate-50/40">
                          <td className="py-3 px-3 align-top">
                            <div className="font-mono font-bold text-navy">{subj.subjectCode}</div>
                            <div className="text-[11px] text-slate-600">
                              {subj.initials} · {subj.randomizationCode} · {subj.status}
                            </div>
                            {subj.linkedPatientMrn && (
                              <div className="text-[10px] font-mono text-teal-800">
                                eSource MRN: {subj.linkedPatientMrn}
                              </div>
                            )}
                          </td>
                          {(detail.study.visitScheduleJson || []).map((visit) => (
                            <td key={visit.visitCode} className="py-2.5 px-3 align-top space-y-1.5">
                              {visit.crfTemplateCodes.map((tplCode) => {
                                const rec = detail.crfs.find(
                                  (c) =>
                                    c.subjectId === subj.id &&
                                    c.visitCode === visit.visitCode &&
                                    c.templateCode === tplCode,
                                );
                                const status = rec?.status ?? 'NOT_STARTED';
                                const colorCls =
                                  status === 'LOCKED'
                                    ? 'border-slate-400 bg-slate-100 text-slate-800'
                                    : status === 'PI_SIGNED'
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                      : status === 'SDV_VERIFIED'
                                        ? 'border-teal-300 bg-teal-50 text-teal-900'
                                        : status === 'COMPLETED'
                                          ? 'border-blue-300 bg-blue-50 text-blue-900'
                                          : status === 'IN_PROGRESS'
                                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                                            : 'border-slate-200 bg-white text-slate-600 hover:border-navy';
                                return (
                                  <button
                                    key={tplCode}
                                    type="button"
                                    onClick={() => openCrfEditor(subj, visit, tplCode)}
                                    className={`w-full text-start px-2 py-1.5 rounded-sm border text-[11px] font-mono transition-colors cursor-pointer flex items-center justify-between gap-1 ${colorCls}`}
                                  >
                                    <span className="truncate font-semibold">{tplCode}</span>
                                    <span className="text-[10px] shrink-0">
                                      {status === 'NOT_STARTED'
                                        ? 'Start'
                                        : status === 'IN_PROGRESS'
                                          ? 'Draft'
                                          : status === 'COMPLETED'
                                            ? 'Done'
                                            : status === 'SDV_VERIFIED'
                                              ? 'SDV ✓'
                                              : status === 'PI_SIGNED'
                                                ? 'PI ✓'
                                                : 'Locked'}
                                    </span>
                                  </button>
                                );
                              })}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Inline Active eCRF Form Drawer */}
              {activeCrfCell && (
                <div className="bg-white border border-navy rounded-md p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200">
                    <div className="space-y-1">
                      <div className="text-xs font-mono text-teal-800 font-semibold">
                        {activeCrfCell.subject.subjectCode} · {activeCrfCell.visit.visitLabel} · {activeCrfCell.templateCode}
                      </div>
                      <h3 className="font-display text-lg font-bold text-navy">
                        {activeTemplateDef?.title || activeCrfCell.templateCode}
                      </h3>
                      <div className="text-xs text-slate-500">
                        Status: <strong className="text-navy">{activeCrfCell.existing?.status || 'NOT_STARTED'}</strong>
                        {activeCrfCell.existing?.sdvVerifiedBy && (
                          <> · SDV by {activeCrfCell.existing.sdvVerifiedBy}</>
                        )}
                        {activeCrfCell.existing?.piSignedBy && (
                          <> · Part 11 Signed by {activeCrfCell.existing.piSignedBy}</>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {onOpenTemplateCode && (
                        <button
                          type="button"
                          onClick={() => onOpenTemplateCode(activeCrfCell.templateCode)}
                          className="h-8 px-3 rounded-md border border-slate-300 text-xs font-semibold text-navy hover:border-navy cursor-pointer whitespace-nowrap"
                        >
                          Open Printable / QR Form
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveCrfCell(null)}
                        className="w-8 h-8 rounded-md border border-slate-200 inline-flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
                        aria-label="Close eCRF Editor"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Render real sections & fields from the seeded EDC template */}
                  <div className="space-y-5">
                    {(activeTemplateDef?.schemaJson.sections || [])
                      .filter((s) => s.id !== 'edc-part11-signoff')
                      .map((section) => (
                        <div key={section.id} className="space-y-3">
                          <div className="text-xs font-bold text-navy border-b border-slate-100 pb-1.5">
                            {section.title}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                            {section.fields
                              .filter((fld) => fld.type !== 'signature')
                              .map((fld) => {
                                const val = crfDraftValues[fld.key];
                                const spanCls =
                                  fld.span === 4
                                    ? 'lg:col-span-4 md:col-span-2'
                                    : fld.span === 2
                                      ? 'lg:col-span-2'
                                      : '';
                                const disabled = readOnly || activeCrfCell.existing?.status === 'LOCKED';
                                return (
                                  <label key={fld.key} className={`block space-y-1 ${spanCls}`}>
                                    <span className="text-[11px] font-semibold text-slate-700">
                                      {fld.label}
                                      {fld.unit ? ` (${fld.unit})` : ''}
                                      {fld.required ? ' *' : ''}
                                    </span>
                                    {fld.type === 'select' ? (
                                      <select
                                        disabled={disabled}
                                        value={String(val ?? '')}
                                        onChange={(e) =>
                                          setCrfDraftValues((p) => ({...p, [fld.key]: e.target.value}))
                                        }
                                        className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs disabled:bg-slate-50"
                                      >
                                        <option value="">Select…</option>
                                        {(fld.options || []).map((opt) => (
                                          <option key={opt} value={opt}>
                                            {opt}
                                          </option>
                                        ))}
                                      </select>
                                    ) : fld.type === 'textarea' ? (
                                      <textarea
                                        disabled={disabled}
                                        rows={fld.rows || 3}
                                        value={String(val ?? '')}
                                        placeholder={fld.placeholder}
                                        onChange={(e) =>
                                          setCrfDraftValues((p) => ({...p, [fld.key]: e.target.value}))
                                        }
                                        className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs disabled:bg-slate-50"
                                      />
                                    ) : fld.type === 'checkbox' ? (
                                      <div className="flex items-center gap-2 pt-1">
                                        <input
                                          type="checkbox"
                                          disabled={disabled}
                                          checked={Boolean(val)}
                                          onChange={(e) =>
                                            setCrfDraftValues((p) => ({...p, [fld.key]: e.target.checked}))
                                          }
                                          className="w-4 h-4 accent-navy"
                                        />
                                        <span className="text-xs text-slate-600">Confirmed</span>
                                      </div>
                                    ) : (
                                      <input
                                        type={fld.type === 'number' ? 'number' : fld.type === 'date' ? 'date' : 'text'}
                                        step={fld.type === 'number' ? 'any' : undefined}
                                        disabled={disabled}
                                        value={String(val ?? '')}
                                        placeholder={fld.placeholder}
                                        onChange={(e) =>
                                          setCrfDraftValues((p) => ({
                                            ...p,
                                            [fld.key]: fld.type === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value,
                                          }))
                                        }
                                        className="w-full h-9 rounded-md border border-slate-300 px-2.5 text-xs font-mono disabled:bg-slate-50"
                                      />
                                    )}
                                  </label>
                                );
                              })}
                          </div>
                        </div>
                      ))}
                  </div>

                  {/* Save, SDV, 21 CFR Part 11 Electronic Signature & Lock Bar */}
                  {!readOnly && activeCrfCell.existing?.status !== 'LOCKED' && (
                    <div className="pt-4 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveCrf('IN_PROGRESS')}
                          className="h-9 px-3.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer"
                        >
                          Save Draft
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveCrf('COMPLETED')}
                          className="h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer"
                        >
                          Save &amp; Run Edit Checks
                        </button>
                      </div>

                      {activeCrfCell.existing && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleCrfTransition('SDV_VERIFY')}
                            className="h-9 px-3 rounded-md border border-teal-300 bg-teal-50 text-xs font-semibold text-teal-900 hover:bg-teal-100 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            <span>CRA SDV Verify</span>
                          </button>

                          <select
                            aria-label="21 CFR Part 11 Signature Meaning"
                            value={part11Meaning}
                            onChange={(e) => setPart11Meaning(e.target.value)}
                            className="h-9 rounded-md border border-slate-300 bg-white px-2 text-xs max-w-[220px]"
                          >
                            {PART_11_SIGNATURE_MEANINGS.map((m) => (
                              <option key={m.code} value={m.code}>
                                {m.code.replace(/_/g, ' ')}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleCrfTransition('PI_SIGN')}
                            className="h-9 px-3 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>Part 11 Sign</span>
                          </button>

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleCrfTransition('LOCK')}
                            className="h-9 px-3 rounded-md border border-slate-400 bg-slate-100 text-xs font-semibold text-slate-800 hover:bg-slate-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Lock eCRF</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── TAB 3: DATA QUERIES & DISCREPANCY MANAGEMENT ───────────────── */}
          {tab === 'queries' && (
            <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                  {(['ALL', 'OPEN', 'ANSWERED', 'CLOSED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setQueryStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-sm text-xs font-semibold cursor-pointer ${
                        queryStatusFilter === st ? 'bg-white text-navy' : 'text-slate-600 hover:text-navy'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setQueryForm((p) => ({
                        ...p,
                        subjectCode: p.subjectCode || detail.subjects[0]?.subjectCode || 'SUBJ-001-001',
                      }));
                      setShowNewQuery(true);
                    }}
                    className="h-9 px-3.5 rounded-md bg-navy text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Raise Data Query</span>
                  </button>
                )}
              </div>

              {filteredQueries.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  No data queries match this filter.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredQueries.map((q) => (
                    <div key={q.id} className="border border-slate-200 rounded-md p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2 font-mono">
                          <span className="font-bold text-navy">QRY-{q.id}</span>
                          <span>·</span>
                          <span className="font-semibold text-teal-800">{q.subjectCode}</span>
                          {q.visitCode && (
                            <>
                              <span>·</span>
                              <span>{q.visitCode}</span>
                            </>
                          )}
                          {q.templateCode && (
                            <>
                              <span>·</span>
                              <span>{q.templateCode}</span>
                            </>
                          )}
                          {q.fieldKey && (
                            <>
                              <span>·</span>
                              <span>Field: {q.fieldKey}</span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-2 font-semibold">
                          <span
                            className={
                              q.severity === 'CRITICAL'
                                ? 'text-red-700'
                                : q.severity === 'WARNING'
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                            }
                          >
                            {q.severity}
                          </span>
                          <span>·</span>
                          <span
                            className={
                              q.status === 'OPEN'
                                ? 'text-red-700'
                                : q.status === 'ANSWERED'
                                  ? 'text-blue-700'
                                  : 'text-emerald-700'
                            }
                          >
                            {q.status}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">{q.questionText}</p>
                      <div className="text-[11px] text-slate-500">Opened by {q.openedBy}</div>

                      {q.responseText && (
                        <div className="bg-slate-50 border border-slate-200 rounded-sm p-3 text-xs text-slate-700 space-y-1">
                          <div className="font-semibold text-navy">Site Response ({q.answeredBy}):</div>
                          <p>{q.responseText}</p>
                        </div>
                      )}

                      {!readOnly && q.status !== 'CLOSED' && (
                        <div className="pt-2 flex flex-wrap items-center gap-2">
                          {answeringQueryId === q.id ? (
                            <div className="w-full flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={answerText}
                                onChange={(e) => setAnswerText(e.target.value)}
                                placeholder="Enter site coordinator explanation & source citation..."
                                className="flex-1 h-9 rounded-md border border-slate-300 px-3 text-xs"
                              />
                              <button
                                type="button"
                                disabled={saving || !answerText.trim()}
                                onClick={() => void handleQueryAction(q.id, 'ANSWER', answerText)}
                                className="h-9 px-3 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer"
                              >
                                Submit Answer
                              </button>
                              <button
                                type="button"
                                onClick={() => setAnsweringQueryId(null)}
                                className="h-9 px-3 rounded-md border border-slate-300 text-xs cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              {q.status === 'OPEN' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAnsweringQueryId(q.id);
                                    setAnswerText(q.responseText || '');
                                  }}
                                  className="h-8 px-3 rounded-md border border-slate-300 text-xs font-semibold text-navy hover:border-navy cursor-pointer"
                                >
                                  Answer Query
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleQueryAction(q.id, 'CLOSE')}
                                className="h-8 px-3 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                              >
                                Verify &amp; Close Query
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── TAB 4: eTMF · DIA ZONES 01–11 BINDER ───────────────────────── */}
          {tab === 'etmf' && (
            <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-5 items-start">
              {/* Left 11-Zone Filter Sidebar */}
              <aside className="bg-white border border-slate-200 rounded-md p-3 space-y-1">
                <div className="px-2 py-1 text-xs font-semibold text-slate-500">DIA TMF Zones 01–11</div>
                <button
                  type="button"
                  onClick={() => setZoneFilter('ALL')}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs cursor-pointer ${
                    zoneFilter === 'ALL' ? 'bg-navy text-white font-semibold' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>All 11 Zones</span>
                  <span className="font-mono tabular-nums">{detail.artifacts.length}</span>
                </button>
                {DIA_TMF_ZONES.map((z) => {
                  const cnt = detail.artifacts.filter((a) => a.zoneCode === z.code).length;
                  return (
                    <button
                      key={z.code}
                      type="button"
                      onClick={() => setZoneFilter(z.code)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs text-start cursor-pointer ${
                        zoneFilter === z.code ? 'bg-navy text-white font-semibold' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate">
                        {z.code} · {z.shortName}
                      </span>
                      <span className="font-mono tabular-nums opacity-75 shrink-0">{cnt}</span>
                    </button>
                  );
                })}
              </aside>

              {/* Right Artifact Binder Table */}
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute start-3 top-2.5" />
                    <input
                      type="text"
                      value={etmfSearch}
                      onChange={(e) => setEtmfSearch(e.target.value)}
                      placeholder="Filter DIA artifact code, name, or status..."
                      className="w-full h-9 ps-9 pe-3 rounded-md border border-slate-300 text-xs"
                    />
                  </div>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => setShowNewEtmf(true)}
                      className="h-9 px-3.5 rounded-md bg-navy text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>File eTMF Artifact</span>
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-start border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                        <th className="py-2.5 px-3 text-start font-semibold">DIA Code &amp; Artifact</th>
                        <th className="py-2.5 px-3 text-start font-semibold">Level / Ver</th>
                        <th className="py-2.5 px-3 text-start font-semibold">Status &amp; Expiry</th>
                        <th className="py-2.5 px-3 text-end font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredArtifacts.map((art) => (
                        <tr key={art.id} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-3 align-top">
                            <div className="font-mono font-bold text-navy">
                              {art.artifactCode} · {art.artifactName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {art.fileReference || 'Not yet filed'}
                              {art.signedByName ? ` · Part 11 Signed: ${art.signedByName}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-top font-mono text-slate-600">
                            <div>{art.level}</div>
                            <div className="text-[11px]">{art.versionLabel}</div>
                          </td>
                          <td className="py-2.5 px-3 align-top">
                            <div
                              className={`font-semibold ${
                                art.status === 'APPROVED'
                                  ? 'text-emerald-700'
                                  : art.status === 'IN_QC'
                                    ? 'text-blue-700'
                                    : art.status === 'EXPECTED'
                                      ? 'text-amber-700'
                                      : 'text-slate-700'
                              }`}
                            >
                              {art.status.replace('_', ' ')}
                            </div>
                            {art.expiryDate && (
                              <div className="font-mono text-[11px] text-slate-500">Exp: {art.expiryDate}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 align-top text-end space-x-2 whitespace-nowrap">
                            {art.templateCode && onOpenTemplateCode && (
                              <button
                                type="button"
                                onClick={() => onOpenTemplateCode(art.templateCode)}
                                className="text-xs font-semibold text-teal-800 hover:text-navy cursor-pointer"
                              >
                                Fill Form
                              </button>
                            )}
                            {!readOnly && art.status !== 'APPROVED' && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleApproveEtmf(art.id)}
                                className="px-2.5 py-1 rounded-sm bg-emerald-700 text-white text-[11px] font-semibold hover:bg-emerald-800 cursor-pointer"
                              >
                                QC Approve &amp; Sign
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 5: LIVE GAP, MISSING DOCUMENT & MISSING FIELD SCANNER ──── */}
          {tab === 'gaps' && (
            <div className="space-y-5">
              {/* Scanner Header & Actions */}
              <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-teal-800">
                    Continuous ICH-GCP &amp; DIA v3.3.1 Inspection Readiness Audit
                  </div>
                  <h2 className="text-lg font-bold text-navy">
                    Missing Forms, eTMF Documents &amp; Required Field Gap Scanner
                  </h2>
                  <p className="text-xs text-slate-600 max-w-3xl">
                    Scans every DIA Zone (01–11), every enrolled subject’s visit schedule, every required field inside saved eCRFs, expiring IRB/license certificates, and all {gapScan?.catalogAudit.totalTemplates ?? 88} Research Suite schemas.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!readOnly && (gapScan?.summary.missingEtmfDocsCount ?? 0) > 0 && (
                    <button
                      type="button"
                      disabled={autoFillingEtmf}
                      onClick={() => void handleAutoProvisionEtmf()}
                      className="h-9 px-3.5 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {autoFillingEtmf
                          ? 'Provisioning…'
                          : `Auto-Provision ${gapScan?.summary.missingEtmfDocsCount} eTMF Gaps`}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={scanningGaps}
                    onClick={() => selectedStudyId && void loadGapScan(selectedStudyId)}
                    className="h-9 px-3.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-slate-700" />
                    <span>{scanningGaps ? 'Scanning…' : 'Re-Run Full Scan'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadGapReport()}
                    className="h-9 px-3.5 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Gap Audit CSV</span>
                  </button>
                </div>
              </div>

              {gapScan && (
                <>
                  {/* 4 KPI Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-md p-4 space-y-1">
                      <div className="text-xs text-slate-500">Composite Readiness Score</div>
                      <div className="font-mono tabular-nums text-2xl font-bold text-navy">
                        {gapScan.summary.overallReadinessPct}%
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        eTMF {gapScan.summary.etmfCompletenessPct}% · eCRF {gapScan.summary.crfCoveragePct}% · Fields {gapScan.summary.avgFieldCompletenessPct}%
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-md p-4 space-y-1">
                      <div className="text-xs text-slate-500">Missing / Unapproved eTMF Docs</div>
                      <div className="font-mono tabular-nums text-2xl font-bold text-amber-800">
                        {gapScan.summary.missingEtmfDocsCount}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {gapScan.summary.expiringDocumentsCount} expiring/expired certificates
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-md p-4 space-y-1">
                      <div className="text-xs text-slate-500">Missing Scheduled eCRF Forms</div>
                      <div className="font-mono tabular-nums text-2xl font-bold text-red-700">
                        {gapScan.summary.missingScheduledCrfsCount}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Subject × Protocol visit matrix gaps
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-md p-4 space-y-1">
                      <div className="text-xs text-slate-500">Blank Required Fields Inside eCRFs</div>
                      <div className="font-mono tabular-nums text-2xl font-bold text-red-700">
                        {gapScan.summary.totalMissingFieldsCount}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Across {gapScan.summary.crfsWithMissingFieldsCount} incomplete eCRFs
                      </div>
                    </div>
                  </div>

                  {/* Interactive Filter Bar */}
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
                    {(
                      [
                        {id: 'ALL', label: `All Findings (${gapScan.summary.totalGaps})`},
                        {id: 'ETMF', label: `Missing eTMF Docs (${gapScan.missingEtmfDocs.length})`},
                        {id: 'CRFS', label: `Missing eCRFs (${gapScan.missingScheduledCrfs.length})`},
                        {id: 'FIELDS', label: `Missing eCRF Fields (${gapScan.missingFieldGaps.length})`},
                        {id: 'EXPIRY', label: `Expiring Certs (${gapScan.expiringDocuments.length})`},
                        {id: 'CATALOG', label: `Catalog Audit (${gapScan.catalogAudit.totalTemplates} Forms)`},
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => setGapSubFilter(btn.id)}
                        className={`px-3 py-1.5 rounded-sm text-xs font-semibold cursor-pointer whitespace-nowrap ${
                          gapSubFilter === btn.id ? 'bg-white text-navy' : 'text-slate-600 hover:text-navy'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>

                  {/* Section A: Missing / Pending eTMF Regulatory Documents */}
                  {(gapSubFilter === 'ALL' || gapSubFilter === 'ETMF') && (
                    <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-navy">
                          1. eTMF Regulatory Document Gaps (DIA Zones 01–11)
                        </h3>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {gapScan.missingEtmfDocs.length} items
                        </span>
                      </div>
                      {gapScan.missingEtmfDocs.length === 0 ? (
                        <p className="text-xs text-emerald-800 font-medium">
                          All DIA Zones 01–11 core artifacts are filed, QC-approved, and signed.
                        </p>
                      ) : (
                        <div className="overflow-x-auto border border-slate-200 rounded-md">
                          <table className="w-full text-xs text-start border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                <th className="py-2.5 px-3 text-start font-semibold">Zone / Code</th>
                                <th className="py-2.5 px-3 text-start font-semibold">Artifact &amp; Scope</th>
                                <th className="py-2.5 px-3 text-start font-semibold">Gap Detail</th>
                                <th className="py-2.5 px-3 text-end font-semibold">Fix Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {gapScan.missingEtmfDocs.slice(0, 25).map((item) => (
                                <tr key={item.id}>
                                  <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                                    <span className={item.severity === 'CRITICAL' ? 'text-red-700 font-bold' : 'text-amber-800 font-semibold'}>
                                      {item.severity}
                                    </span>
                                    <div className="text-navy font-semibold">{item.artifactCode}</div>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="font-semibold text-navy">{item.artifactName}</div>
                                    <div className="text-[11px] text-slate-500">
                                      Zone {item.zoneCode} · {item.siteLabel} · {item.templateCode}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-700">{item.reason}</td>
                                  <td className="py-2.5 px-3 text-end whitespace-nowrap">
                                    {!readOnly && item.gapType === 'MISSING_ARTIFACT' && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEtmfForm((prev) => ({
                                            ...prev,
                                            zoneCode: item.zoneCode,
                                            artifactCode: item.artifactCode,
                                            artifactName: item.artifactName,
                                            level: item.level,
                                            templateCode: item.templateCode,
                                            inspectionCritical: item.inspectionCritical,
                                          }));
                                          setShowNewEtmf(true);
                                        }}
                                        className="px-2.5 py-1.5 rounded-sm bg-navy text-white text-[11px] font-semibold hover:bg-navy-hover cursor-pointer"
                                      >
                                        File Missing Doc
                                      </button>
                                    )}
                                    {!readOnly && item.existingArtifactId && item.gapType !== 'MISSING_ARTIFACT' && (
                                      <button
                                        type="button"
                                        onClick={() => void handleApproveEtmf(item.existingArtifactId!)}
                                        className="px-2.5 py-1.5 rounded-sm bg-emerald-700 text-white text-[11px] font-semibold hover:bg-emerald-800 cursor-pointer"
                                      >
                                        QC Approve &amp; Sign
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Section B: Missing Scheduled EDC eCRF Forms */}
                  {(gapSubFilter === 'ALL' || gapSubFilter === 'CRFS') && (
                    <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-navy">
                          2. Missing Scheduled Subject × Visit eCRF Forms
                        </h3>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {gapScan.missingScheduledCrfs.length} missing forms
                        </span>
                      </div>
                      {gapScan.missingScheduledCrfs.length === 0 ? (
                        <p className="text-xs text-emerald-800 font-medium">
                          Every enrolled subject has all scheduled visit eCRFs created.
                        </p>
                      ) : (
                        <div className="overflow-x-auto border border-slate-200 rounded-md">
                          <table className="w-full text-xs text-start border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                <th className="py-2.5 px-3 text-start font-semibold">Subject / Visit</th>
                                <th className="py-2.5 px-3 text-start font-semibold">Missing eCRF Form</th>
                                <th className="py-2.5 px-3 text-start font-semibold">Priority</th>
                                <th className="py-2.5 px-3 text-end font-semibold">Fix Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {gapScan.missingScheduledCrfs.slice(0, 25).map((item) => (
                                <tr key={item.id}>
                                  <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                                    <div className="font-bold text-navy">{item.subjectCode}</div>
                                    <div className="text-[11px] text-slate-500">{item.visitLabel}</div>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="font-semibold text-navy">{item.templateTitle}</div>
                                    <div className="text-[11px] font-mono text-teal-800">{item.templateCode}</div>
                                  </td>
                                  <td className="py-2.5 px-3 font-mono">
                                    <span className={item.severity === 'CRITICAL' ? 'text-red-700 font-bold' : 'text-amber-800 font-semibold'}>
                                      {item.severity}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-end whitespace-nowrap">
                                    {!readOnly && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const subj = detail.subjects.find((s) => s.id === item.subjectId);
                                          const visit = detail.study.visitScheduleJson.find((v) => v.visitCode === item.visitCode);
                                          if (subj && visit) {
                                            openCrfEditor(subj, visit, item.templateCode);
                                            setTab('edc');
                                          }
                                        }}
                                        className="px-2.5 py-1.5 rounded-sm bg-navy text-white text-[11px] font-semibold hover:bg-navy-hover cursor-pointer"
                                      >
                                        Create &amp; Fill eCRF
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Section C: Missing Required Fields Inside Existing eCRFs */}
                  {(gapSubFilter === 'ALL' || gapSubFilter === 'FIELDS') && (
                    <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-navy">
                          3. Missing Required Fields &amp; Pending Sign-Offs Inside Saved eCRFs
                        </h3>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {gapScan.missingFieldGaps.length} eCRFs flagged
                        </span>
                      </div>
                      {gapScan.missingFieldGaps.length === 0 ? (
                        <p className="text-xs text-emerald-800 font-medium">
                          All saved eCRFs have 100% required fields completed, SDV verified, and PI signed.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {gapScan.missingFieldGaps.map((gap) => (
                            <div key={gap.crfId} className="border border-slate-200 rounded-md p-4 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="space-y-0.5">
                                  <div className="text-xs font-mono text-slate-600">
                                    <span className="font-bold text-navy">{gap.subjectCode}</span> · {gap.visitLabel} ·{' '}
                                    <span className="text-teal-800 font-semibold">{gap.templateCode}</span> · Completeness:{' '}
                                    <strong className={gap.completenessPct < 100 ? 'text-red-700' : 'text-emerald-700'}>
                                      {gap.completenessPct}% ({gap.requiredFieldsCompleted}/{gap.requiredFieldsTotal})
                                    </strong>
                                  </div>
                                  <div className="text-sm font-bold text-navy">{gap.templateTitle}</div>
                                </div>
                                {!readOnly && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const subj = detail.subjects.find((s) => s.id === gap.subjectId);
                                      const visit =
                                        detail.study.visitScheduleJson.find((v) => v.visitCode === gap.visitCode) || {
                                          visitCode: gap.visitCode,
                                          visitLabel: gap.visitLabel,
                                          targetDay: 0,
                                          windowDays: 0,
                                          crfTemplateCodes: [gap.templateCode],
                                        };
                                      if (subj) {
                                        openCrfEditor(subj, visit, gap.templateCode);
                                        setTab('edc');
                                      }
                                    }}
                                    className="px-3 py-1.5 rounded-sm bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer whitespace-nowrap"
                                  >
                                    Open eCRF &amp; Fix Fields
                                  </button>
                                )}
                              </div>
                              {gap.missingFields.length > 0 && (
                                <div className="text-xs text-red-800 bg-red-50/70 border border-red-200 rounded-sm px-3 py-2">
                                  <strong>Missing required fields ({gap.missingFields.length}):</strong>{' '}
                                  {gap.missingFields.map((mf) => `${mf.label} [${mf.key}]`).join(' · ')}
                                </div>
                              )}
                              {gap.missingWorkflowSteps.length > 0 && (
                                <div className="text-xs text-amber-900">
                                  <strong>Pending sign-offs:</strong> {gap.missingWorkflowSteps.join(' · ')}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Section D: Expiring Regulatory Certificates */}
                  {(gapSubFilter === 'ALL' || gapSubFilter === 'EXPIRY') && gapScan.expiringDocuments.length > 0 && (
                    <div className="bg-white border border-amber-200 rounded-md p-5 space-y-3">
                      <h3 className="text-sm font-bold text-amber-950">
                        4. Expiring &amp; Expired Regulatory Certificates (IRB / Medical License / GCP / Insurance)
                      </h3>
                      <div className="space-y-2 text-xs">
                        {gapScan.expiringDocuments.map((exp) => (
                          <div key={exp.artifactId} className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-slate-100 last:border-0">
                            <div>
                              <span className="font-mono font-bold text-navy me-2">Zone {exp.zoneCode} · {exp.artifactCode}</span>
                              <span className="font-semibold text-slate-900">{exp.artifactName}</span>
                            </div>
                            <span className={`font-mono font-bold tabular-nums ${exp.daysRemaining <= 30 ? 'text-red-700' : 'text-amber-800'}`}>
                              {exp.daysRemaining <= 0
                                ? `EXPIRED (${exp.expiryDate})`
                                : `Expires ${exp.expiryDate} (${exp.daysRemaining}d left)`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Section E: 72-Form Catalog & Schema Completeness Integrity Check */}
                  {(gapSubFilter === 'ALL' || gapSubFilter === 'CATALOG') && (
                    <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-navy">
                            5. Platform Template Catalog &amp; Schema Integrity Audit
                          </h3>
                          <p className="text-xs text-slate-600">
                            Verifies all DIA Zones 01–11 mappings, study visit schedules, required identification headers, 21 CFR Part 11 sign-off blocks, and field key uniqueness across the entire Research Suite catalog.
                          </p>
                        </div>
                        <span className={`font-mono text-xs font-bold ${gapScan.catalogAudit.gapsCount === 0 ? 'text-emerald-800' : 'text-red-700'}`}>
                          {gapScan.catalogAudit.gapsCount === 0 ? 'VERIFIED · 0 SCHEMA GAPS' : `${gapScan.catalogAudit.gapsCount} SCHEMA GAPS`}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1 font-mono text-xs tabular-nums">
                        <div className="border border-slate-200 rounded-sm p-3">
                          <div className="text-slate-500 font-sans">Total Trial Forms</div>
                          <div className="text-lg font-bold text-navy">{gapScan.catalogAudit.totalTemplates}</div>
                        </div>
                        <div className="border border-slate-200 rounded-sm p-3">
                          <div className="text-slate-500 font-sans">EDC eCRFs</div>
                          <div className="text-lg font-bold text-teal-800">{gapScan.catalogAudit.edcTemplatesCount}</div>
                        </div>
                        <div className="border border-slate-200 rounded-sm p-3">
                          <div className="text-slate-500 font-sans">DIA eTMF Forms</div>
                          <div className="text-lg font-bold text-indigo-800">{gapScan.catalogAudit.etmfTemplatesCount}</div>
                        </div>
                        <div className="border border-slate-200 rounded-sm p-3">
                          <div className="text-slate-500 font-sans">Fields Audited</div>
                          <div className="text-lg font-bold text-navy">{gapScan.catalogAudit.totalFieldsAudited}</div>
                        </div>
                        <div className="border border-slate-200 rounded-sm p-3">
                          <div className="text-slate-500 font-sans">DIA Zones</div>
                          <div className="text-lg font-bold text-emerald-800">{gapScan.catalogAudit.diaZonesCovered} / 11</div>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ── TAB 6: ALL 88 CLINICAL RESEARCH FORMS (EDC + eTMF) ─────────── */}
          {tab === 'forms' && (
            <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
                  {(
                    [
                      {id: 'ALL', label: `All Research Forms (${detail.researchTemplates.length})`},
                      {id: 'EDC', label: `EDC eCRFs (${detail.researchTemplates.filter((t) => t.departmentCode === 'EDC').length})`},
                      {id: 'ETMF', label: `eTMF DIA Zones 01–11 (${detail.researchTemplates.filter((t) => t.departmentCode === 'ETMF').length})`},
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => setFormsFilter(btn.id)}
                      className={`px-3 py-1.5 rounded-sm text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        formsFilter === btn.id ? 'bg-white text-navy' : 'text-slate-600 hover:text-navy'
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full md:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute start-3 top-2.5" />
                  <input
                    type="text"
                    value={formsSearch}
                    onChange={(e) => setFormsSearch(e.target.value)}
                    placeholder="Search eCRF or DIA Zone form..."
                    className="w-full h-9 ps-9 pe-3 rounded-md border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredResearchForms.map((tpl) => (
                  <div
                    key={tpl.code}
                    className="border border-slate-200 rounded-md p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                        <span className="font-bold text-teal-800">{tpl.code}</span>
                        <span>{tpl.category}</span>
                      </div>
                      <h3 className="text-sm font-bold text-navy leading-snug">{tpl.title}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">{tpl.description}</p>
                    </div>
                    {onOpenTemplateCode && (
                      <button
                        type="button"
                        onClick={() => onOpenTemplateCode(tpl.code)}
                        className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FlaskConical className="w-3.5 h-3.5 text-slate-700" />
                        <span>Open &amp; Fill Governed Form</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* ── MODAL: CREATE CLINICAL STUDY ────────────────────────────────────── */}
      {showCreateStudy && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateStudy}
            className="bg-white border border-slate-200 rounded-md max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-navy">Create New Clinical Trial Study</h3>
              <button type="button" onClick={() => setShowCreateStudy(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Protocol ID *</span>
                <input
                  required
                  value={studyForm.protocolId}
                  onChange={(e) => setStudyForm((p) => ({...p, protocolId: e.target.value}))}
                  placeholder="e.g. OPES-VAC-2026-02"
                  className="w-full h-9 rounded-md border border-slate-300 px-2.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Phase *</span>
                <select
                  value={studyForm.phase}
                  onChange={(e) => setStudyForm((p) => ({...p, phase: e.target.value}))}
                  className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5"
                >
                  <option value="PHASE_I">Phase I</option>
                  <option value="PHASE_II">Phase II</option>
                  <option value="PHASE_III">Phase III</option>
                  <option value="PHASE_IV">Phase IV</option>
                  <option value="OBSERVATIONAL">Observational Cohort</option>
                  <option value="OUTBREAK_COHORT">Outbreak Surveillance Study</option>
                </select>
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="font-semibold text-slate-700">Full Protocol Title *</span>
                <input
                  required
                  value={studyForm.title}
                  onChange={(e) => setStudyForm((p) => ({...p, title: e.target.value}))}
                  placeholder="Randomized Multi-Center Study..."
                  className="w-full h-9 rounded-md border border-slate-300 px-2.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Sponsor / Institution *</span>
                <input
                  required
                  value={studyForm.sponsorName}
                  onChange={(e) => setStudyForm((p) => ({...p, sponsorName: e.target.value}))}
                  className="w-full h-9 rounded-md border border-slate-300 px-2.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Target Enrollment (N)</span>
                <input
                  type="number"
                  min={5}
                  value={studyForm.targetEnrollment}
                  onChange={(e) => setStudyForm((p) => ({...p, targetEnrollment: Number(e.target.value)}))}
                  className="w-full h-9 rounded-md border border-slate-300 px-2.5 font-mono"
                />
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="font-semibold text-slate-700">Primary Clinical Site Name</span>
                <input
                  value={studyForm.initialSiteName}
                  onChange={(e) => setStudyForm((p) => ({...p, initialSiteName: e.target.value}))}
                  placeholder="e.g. University Teaching Hospital CRU"
                  className="w-full h-9 rounded-md border border-slate-300 px-2.5"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateStudy(false)}
                className="h-9 px-3 rounded-md border border-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-4 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer"
              >
                Create Study &amp; DIA eTMF
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL: ADD TRIAL SITE ───────────────────────────────────────────── */}
      {showAddSite && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddSite} className="bg-white border border-slate-200 rounded-md max-w-md w-full p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-navy">Add Clinical Trial Site</h3>
              <button type="button" onClick={() => setShowAddSite(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="font-semibold">Site Number *</span>
              <input required value={siteForm.siteNumber} onChange={(e) => setSiteForm((p) => ({...p, siteNumber: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 px-2.5 font-mono" />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">Hospital / Research Center Name *</span>
              <input required value={siteForm.siteName} onChange={(e) => setSiteForm((p) => ({...p, siteName: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 px-2.5" />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">Principal Investigator *</span>
              <input required value={siteForm.principalInvestigator} onChange={(e) => setSiteForm((p) => ({...p, principalInvestigator: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 px-2.5" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="font-semibold">IRB Approval No.</span>
                <input value={siteForm.irbApprovalNumber} onChange={(e) => setSiteForm((p) => ({...p, irbApprovalNumber: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 px-2.5 font-mono" />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">IRB Expiry Date</span>
                <input type="date" value={siteForm.irbExpiryDate} onChange={(e) => setSiteForm((p) => ({...p, irbExpiryDate: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 px-2.5" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddSite(false)} className="h-9 px-3 rounded-md border border-slate-300 cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="h-9 px-4 rounded-md bg-navy text-white font-semibold cursor-pointer">Save Site</button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL: ENROLL & RANDOMIZE SUBJECT (WITH eSOURCE MRN BRIDGE) ─────── */}
      {showEnrollSubject && detail && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleEnrollSubject} className="bg-white border border-slate-200 rounded-md max-w-md w-full p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-navy">Enroll &amp; Randomize Subject</h3>
              <button type="button" onClick={() => setShowEnrollSubject(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="font-semibold">Trial Site *</span>
              <select
                value={enrollForm.siteId || detail.sites[0]?.id || ''}
                onChange={(e) => setEnrollForm((p) => ({...p, siteId: Number(e.target.value)}))}
                className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5"
              >
                {detail.sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.siteNumber} · {s.siteName}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="font-semibold">Subject ID *</span>
                <input required placeholder="SUBJ-001-003" value={enrollForm.subjectCode} onChange={(e) => setEnrollForm((p) => ({...p, subjectCode: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 px-2.5 font-mono" />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Initials *</span>
                <input required placeholder="M.B." value={enrollForm.initials} onChange={(e) => setEnrollForm((p) => ({...p, initials: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 px-2.5 font-mono" />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-semibold">Optional Hospital Patient MRN (eSource Auto-Fill)</span>
              <input placeholder="e.g. MRN-847291 (pulls DOB, sex, allergies)" value={enrollForm.linkedPatientMrn} onChange={(e) => setEnrollForm((p) => ({...p, linkedPatientMrn: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 px-2.5 font-mono" />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">Assigned Study Arm *</span>
              <select
                value={enrollForm.armName || detail.study.armsJson[0] || ''}
                onChange={(e) => setEnrollForm((p) => ({...p, armName: e.target.value}))}
                className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5"
              >
                {(detail.study.armsJson || ['Arm A', 'Arm B']).map((arm) => (
                  <option key={arm} value={arm}>{arm}</option>
                ))}
              </select>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowEnrollSubject(false)} className="h-9 px-3 rounded-md border border-slate-300 cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="h-9 px-4 rounded-md bg-navy text-white font-semibold cursor-pointer">Enroll Subject</button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL: RAISE MANUAL DATA QUERY ──────────────────────────────────── */}
      {showNewQuery && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateQuery} className="bg-white border border-slate-200 rounded-md max-w-md w-full p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-navy">Raise Data Query (Discrepancy)</h3>
              <button type="button" onClick={() => setShowNewQuery(false)} className="cursor-pointer"><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="font-semibold">Subject ID *</span>
                <input required value={queryForm.subjectCode} onChange={(e) => setQueryForm((p) => ({...p, subjectCode: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 px-2.5 font-mono" />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Severity</span>
                <select value={queryForm.severity} onChange={(e) => setQueryForm((p) => ({...p, severity: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5">
                  <option value="INFO">INFO</option>
                  <option value="WARNING">WARNING</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-semibold">Discrepancy Question *</span>
              <textarea required rows={3} value={queryForm.questionText} onChange={(e) => setQueryForm((p) => ({...p, questionText: e.target.value}))} placeholder="Describe the data discrepancy requiring site clarification..." className="w-full rounded-md border border-slate-300 px-2.5 py-2" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewQuery(false)} className="h-9 px-3 rounded-md border border-slate-300 cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="h-9 px-4 rounded-md bg-navy text-white font-semibold cursor-pointer">Open Query</button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL: FILE NEW eTMF ARTIFACT ───────────────────────────────────── */}
      {showNewEtmf && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleFileEtmf} className="bg-white border border-slate-200 rounded-md max-w-md w-full p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-navy">File eTMF Artifact (DIA v3.3.1)</h3>
              <button type="button" onClick={() => setShowNewEtmf(false)} className="cursor-pointer"><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="font-semibold">DIA Zone *</span>
                <select value={etmfForm.zoneCode} onChange={(e) => setEtmfForm((p) => ({...p, zoneCode: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5">
                  {DIA_TMF_ZONES.map((z) => (
                    <option key={z.code} value={z.code}>Zone {z.code} · {z.shortName}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">DIA Artifact Code *</span>
                <input required value={etmfForm.artifactCode} onChange={(e) => setEtmfForm((p) => ({...p, artifactCode: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 px-2.5 font-mono" />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-semibold">Artifact Title *</span>
              <input required value={etmfForm.artifactName} onChange={(e) => setEtmfForm((p) => ({...p, artifactName: e.target.value}))} placeholder="e.g. Interim Monitoring Visit #03 Report" className="w-full h-9 rounded-md border border-slate-300 px-2.5" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="font-semibold">Hierarchy Level</span>
                <select value={etmfForm.level} onChange={(e) => setEtmfForm((p) => ({...p, level: e.target.value as 'TRIAL' | 'COUNTRY' | 'SITE'}))} className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5">
                  <option value="TRIAL">TRIAL</option>
                  <option value="COUNTRY">COUNTRY</option>
                  <option value="SITE">SITE</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Expiry Date (Optional)</span>
                <input type="date" value={etmfForm.expiryDate} onChange={(e) => setEtmfForm((p) => ({...p, expiryDate: e.target.value}))} className="w-full h-9 rounded-md border border-slate-300 px-2.5" />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-semibold">File Reference / Document UID</span>
              <input value={etmfForm.fileReference} onChange={(e) => setEtmfForm((p) => ({...p, fileReference: e.target.value}))} placeholder="e.g. OPES-MAL-2026-01/IMV03_signed.pdf" className="w-full h-9 rounded-md border border-slate-300 px-2.5 font-mono" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewEtmf(false)} className="h-9 px-3 rounded-md border border-slate-300 cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="h-9 px-4 rounded-md bg-navy text-white font-semibold cursor-pointer">File Artifact</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
