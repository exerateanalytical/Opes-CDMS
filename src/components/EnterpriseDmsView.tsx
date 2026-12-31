import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileKey2,
  FileUp,
  FolderSearch,
  GitBranch,
  HardDrive,
  Keyboard,
  Link2,
  Loader2,
  Lock,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Scale,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {
  downloadBarcodeSeparatorSheetPdf,
  downloadBase64Pdf,
  downloadCertificateOfDestructionPdf,
} from '../lib/dms-certificates-pdf.ts';
import {
  canApproveDisposition,
  canManageDeficiencies,
  canManageDeficiencyRules,
  canManageResourceAcls,
  canManageRoutingRules,
  canSignPki,
} from '../shared/permissions.ts';
import {
  VAULT_CATEGORY_LABELS,
  type CaptureBatch,
  type CaptureQueueItem,
  type ChartDeficiencyRecord,
  type ChartDeficiencyRule,
  type Department,
  type DispositionRequest,
  type DmsBinder,
  type DocumentAclRecord,
  type DocumentInstance,
  type DocumentLinkRecord,
  type HospitalBranding,
  type PkiCertificateHistoryItem,
  type PkiCertificateInfo,
  type RoutingRule,
  type RoutingTask,
  type SavedMetadataView,
  type VaultFileRecord,
} from '../shared/types.ts';

export type EnterpriseDmsTab =
  | 'deficiencies'
  | 'capture'
  | 'disposition'
  | 'routing'
  | 'views-acl-links'
  | 'pki';

interface EnterpriseDmsViewProps {
  departments: Department[];
  documents: DocumentInstance[];
  branding: HospitalBranding;
  userEmail: string;
  userName: string;
  userRole: string;
  initialTab?: EnterpriseDmsTab;
  onOpenDocument: (docId: number) => void;
  onToast: (msg: string) => void;
}

interface StorageStatus {
  driver: string;
  location: string;
  locationLabel?: string;
  watchDir: string;
  s3Configured: boolean;
  totalVaultFiles?: number;
  objectStorageCount?: number;
  legacyBase64Count?: number;
  totalBytes?: number;
  ftsGinIndexesActive?: number;
}

interface SavedViewRunResult {
  view: SavedMetadataView;
  results: Array<{
    sourceType: 'DOCUMENT' | 'VAULT_FILE' | 'POLICY';
    id: number;
    uidOrCode: string;
    title: string;
    departmentCode: string;
    status: string;
    patientName?: string;
    patientMrn?: string;
    updatedAt: string;
  }>;
}

interface PkiVerifyReport {
  valid: boolean;
  signatureValid: boolean;
  contentIntegrityValid?: boolean;
  certificateValid: boolean;
  trustedByHospitalCa: boolean;
  reason: string;
  details: {
    documentUid?: string;
    signerName?: string;
    signerEmail?: string;
    signerRole?: string;
    signReason?: string;
    reason?: string;
    signedAt?: string;
    certificateCommonName?: string;
    certificateSerial?: string;
    certificateFingerprint?: string;
    algorithm?: string;
    protocolVersion?: string;
    payloadSha256?: string;
    pagesContentSha256?: string;
  } | null;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result || '');
      const i = s.indexOf(',');
      resolve(i >= 0 ? s.slice(i + 1) : s);
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function csvSafeCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function EnterpriseDmsView({
  departments,
  documents,
  branding,
  userEmail,
  userName,
  userRole,
  initialTab,
  onOpenDocument,
  onToast,
}: EnterpriseDmsViewProps) {
  const {t} = useLanguage();
  const [tab, setTab] = useState<EnterpriseDmsTab>(initialTab ?? 'deficiencies');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  // Vault files & Binders for selectors (Capture Indexing, Disposition, ACLs, Links)
  const [vaultFiles, setVaultFiles] = useState<VaultFileRecord[]>([]);
  const [binders, setBinders] = useState<DmsBinder[]>([]);
  const [storageStatus, setStorageStatus] = useState<StorageStatus | null>(null);
  const [migratingStorage, setMigratingStorage] = useState(false);

  // Pillar 1: Chart Deficiencies
  const [deficiencies, setDeficiencies] = useState<ChartDeficiencyRecord[]>([]);
  const [defRules, setDefRules] = useState<ChartDeficiencyRule[]>([]);
  const [defFilter, setDefFilter] = useState<'ALL' | 'OPEN' | 'RESOLVED'>('OPEN');
  const [scanningDef, setScanningDef] = useState(false);
  const [showNewDefRule, setShowNewDefRule] = useState(false);
  const [ruleName, setRuleName] = useState('');
  const [ruleEncounter, setRuleEncounter] = useState('INPATIENT');
  const [ruleDept, setRuleDept] = useState('ALL');
  const [ruleCodes, setRuleCodes] = useState('ADM-001, CON-001, DIS-001');
  const [ruleSla, setRuleSla] = useState(48);
  const [showManualDef, setShowManualDef] = useState(false);
  const [manMrn, setManMrn] = useState('');
  const [manPatient, setManPatient] = useState('');
  const [manDept, setManDept] = useState('ER');
  const [manType, setManType] = useState<'MISSING_DOCUMENT' | 'MISSING_SIGNATURE' | 'MISSING_COSIGN' | 'INCOMPLETE_FIELDS'>('MISSING_SIGNATURE');
  const [manTemplateCode, setManTemplateCode] = useState('');
  const [manTemplateTitle, setManTemplateTitle] = useState('');
  const [manAssigneeEmail, setManAssigneeEmail] = useState('');
  const [manAssigneeName, setManAssigneeName] = useState('');
  const [manPriority, setManPriority] = useState<'ROUTINE' | 'URGENT' | 'STAT'>('URGENT');

  // Pillar 2: Batch Capture & Split-Screen Indexing Station
  const [batches, setBatches] = useState<CaptureBatch[]>([]);
  const [queueItems, setQueueItems] = useState<CaptureQueueItem[]>([]);
  const [batchFile, setBatchFile] = useState<File | null>(null);
  const [batchSplitMode, setBatchSplitMode] = useState<'SEPARATOR_AUTO' | 'PER_PAGE' | 'RANGES'>('SEPARATOR_AUTO');
  const [batchRanges, setBatchRanges] = useState('1-2, 3-4');
  const [batchPagesPerDoc, setBatchPagesPerDoc] = useState(1);
  const [batchRunOcr, setBatchRunOcr] = useState(false);
  const [batchUploading, setBatchUploading] = useState(false);
  const [watchScanning, setWatchScanning] = useState(false);
  const [simulatingInbound, setSimulatingInbound] = useState(false);
  const [selectedCaptureItemId, setSelectedCaptureItemId] = useState<number | null>(null);
  const [capturePreviewUrl, setCapturePreviewUrl] = useState<string | null>(null);
  const [capturePreviewMime, setCapturePreviewMime] = useState<string>('application/pdf');
  const [loadingCapturePreview, setLoadingCapturePreview] = useState(false);
  const [sepDept, setSepDept] = useState('ER');
  const [sepCategory, setSepCategory] = useState('SCANNED_CONSENT');
  const [sepMrn, setSepMrn] = useState('');
  const [sepLabel, setSepLabel] = useState('');
  const [indexDrafts, setIndexDrafts] = useState<
    Record<
      number,
      {
        title: string;
        departmentCode: string;
        category: string;
        patientMrn: string;
        patientName: string;
        binderId: string;
        tags: string;
      }
    >
  >({});
  const [indexingId, setIndexingId] = useState<number | null>(null);
  const [captureQueueFilter, setCaptureQueueFilter] = useState<'PENDING' | 'ALL'>('PENDING');
  const [capturePreviewPaneTab, setCapturePreviewPaneTab] = useState<'VISUAL' | 'OCR'>('VISUAL');
  const [showCaptureShortcuts, setShowCaptureShortcuts] = useState(false);
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const captureTitleInputRef = useRef<HTMLInputElement | null>(null);

  // Pillar 5: Disposition & Certificates of Destruction
  const [dispositions, setDispositions] = useState<DispositionRequest[]>([]);
  const [dispTargetType, setDispTargetType] = useState<'DOCUMENT' | 'VAULT_FILE'>('VAULT_FILE');
  const [dispTargetId, setDispTargetId] = useState('');
  const [dispReason, setDispReason] = useState('Retention period elapsed per institutional schedule');
  const [dispScanning, setDispScanning] = useState(false);
  const [dispBusyId, setDispBusyId] = useState<number | null>(null);

  // Pillar 6: Event-Driven Routing Rules & SLA Escalations
  const [routingRules, setRoutingRules] = useState<RoutingRule[]>([]);
  const [routingTasks, setRoutingTasks] = useState<RoutingTask[]>([]);
  const [evalBusy, setEvalBusy] = useState(false);
  const [showNewRoute, setShowNewRoute] = useState(false);
  const [rtName, setRtName] = useState('');
  const [rtTrigger, setRtTrigger] = useState<'VAULT_UPLOAD' | 'DOCUMENT_CREATED' | 'DOCUMENT_SUBMITTED' | 'CONTRACT_EXPIRING' | 'CAPTURE_UNINDEXED'>('VAULT_UPLOAD');
  const [rtDept, setRtDept] = useState('ALL');
  const [rtCategory, setRtCategory] = useState('ALL');
  const [rtTag, setRtTag] = useState('');
  const [rtMissingMrn, setRtMissingMrn] = useState(false);
  const [rtSla, setRtSla] = useState(24);
  const [rtActionType, setRtActionType] = useState<'ROUTE_TO_QUEUE' | 'AUTO_TAG' | 'AUTO_RESTRICT' | 'CREATE_ESCALATION_TASK' | 'NOTIFY_ROLE'>('CREATE_ESCALATION_TASK');
  const [rtActionTarget, setRtActionTarget] = useState('HIM_OFFICER');

  // Pillar 7: Saved Metadata Views, Per-Resource ACLs & Cross-Document Links
  const [savedViews, setSavedViews] = useState<SavedMetadataView[]>([]);
  const [activeViewResult, setActiveViewResult] = useState<SavedViewRunResult | null>(null);
  const [runningViewId, setRunningViewId] = useState<number | null>(null);
  const [showNewView, setShowNewView] = useState(false);
  const [vwName, setVwName] = useState('');
  const [vwDesc, setVwDesc] = useState('');
  const [vwEntity, setVwEntity] = useState<'ALL' | 'DOCUMENTS' | 'VAULT_FILES' | 'POLICIES'>('ALL');
  const [vwDept, setVwDept] = useState('');
  const [vwStatus, setVwStatus] = useState('');
  const [vwQuery, setVwQuery] = useState('');
  const [vwTag, setVwTag] = useState('');
  const [vwExpiringDays, setVwExpiringDays] = useState('');
  const [vwLegalHold, setVwLegalHold] = useState(false);
  const [vwCosign, setVwCosign] = useState(false);

  const [acls, setAcls] = useState<DocumentAclRecord[]>([]);
  const [aclResType, setAclResType] = useState<'DOCUMENT' | 'VAULT_FILE' | 'BINDER'>('DOCUMENT');
  const [aclResId, setAclResId] = useState('');
  const [aclGranteeType, setAclGranteeType] = useState<'USER_EMAIL' | 'ROLE'>('USER_EMAIL');
  const [aclGranteeVal, setAclGranteeVal] = useState('');
  const [aclPerm, setAclPerm] = useState<'VIEW' | 'EDIT' | 'ADMIN' | 'DENY'>('DENY');
  const [aclVip, setAclVip] = useState(false);
  const [aclExpiryDays, setAclExpiryDays] = useState('');
  const [aclReason, setAclReason] = useState('');

  const [links, setLinks] = useState<DocumentLinkRecord[]>([]);
  const [lnkSrcType, setLnkSrcType] = useState<'DOCUMENT' | 'VAULT_FILE'>('DOCUMENT');
  const [lnkSrcId, setLnkSrcId] = useState('');
  const [lnkTgtType, setLnkTgtType] = useState<'DOCUMENT' | 'VAULT_FILE'>('VAULT_FILE');
  const [lnkTgtId, setLnkTgtId] = useState('');
  const [lnkRel, setLnkRel] = useState<'REFERS_TO' | 'SUPPORTS' | 'SUPERSEDES' | 'CONSENT_FOR' | 'ATTACHMENT_OF' | 'COUNTER_REFERRAL'>('CONSENT_FOR');
  const [lnkNotes, setLnkNotes] = useState('');

  // Pillar 8: X.509 PKI Signing, CA Rotation, History & Verifier
  const [pkiCert, setPkiCert] = useState<PkiCertificateInfo | null>(null);
  const [pkiCertHistory, setPkiCertHistory] = useState<PkiCertificateHistoryItem[]>([]);
  const [pkiDocId, setPkiDocId] = useState('');
  const [pkiReason, setPkiReason] = useState('Official Hospital Medical Records Attestation');
  const [pkiSigning, setPkiSigning] = useState(false);
  const [pkiRotating, setPkiRotating] = useState(false);
  const [exportingAuditPack, setExportingAuditPack] = useState<'json' | 'csv' | null>(null);
  const [pkiVerifyReport, setPkiVerifyReport] = useState<PkiVerifyReport | null>(null);
  const [pkiVerifying, setPkiVerifying] = useState(false);
  const verifyInputRef = useRef<HTMLInputElement | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [
        vaultRes,
        bindersRes,
        storageRes,
        defRes,
        defRulesRes,
        capRes,
        dispRes,
        rtRulesRes,
        rtTasksRes,
        viewsRes,
        aclsRes,
        linksRes,
        pkiRes,
        pkiHistoryRes,
      ] = await Promise.all([
        authFetch('/api/v1/dms/vault'),
        authFetch('/api/v1/dms/binders'),
        authFetch('/api/v1/dms/storage/status'),
        authFetch('/api/v1/dms/deficiencies'),
        authFetch('/api/v1/dms/deficiency-rules'),
        authFetch('/api/v1/dms/capture/batches'),
        authFetch('/api/v1/dms/disposition'),
        authFetch('/api/v1/dms/routing/rules'),
        authFetch('/api/v1/dms/routing/tasks'),
        authFetch('/api/v1/dms/saved-views'),
        authFetch('/api/v1/dms/acls'),
        authFetch('/api/v1/dms/links'),
        authFetch('/api/v1/dms/pki/certificate'),
        authFetch('/api/v1/dms/pki/certificates'),
      ]);

      if (vaultRes.ok) {
        const d = (await vaultRes.json()) as {files: VaultFileRecord[]};
        setVaultFiles(d.files ?? []);
      }
      if (bindersRes.ok) {
        const d = (await bindersRes.json()) as {binders: DmsBinder[]};
        setBinders(d.binders ?? []);
      }
      if (storageRes.ok) {
        const d = (await storageRes.json()) as {storage: StorageStatus};
        setStorageStatus(d.storage ?? null);
      }
      if (defRes.ok) {
        const d = (await defRes.json()) as {deficiencies: ChartDeficiencyRecord[]};
        setDeficiencies(d.deficiencies ?? []);
      }
      if (defRulesRes.ok) {
        const d = (await defRulesRes.json()) as {rules: ChartDeficiencyRule[]};
        setDefRules(d.rules ?? []);
      }
      if (capRes.ok) {
        const d = (await capRes.json()) as {batches: CaptureBatch[]; queueItems: CaptureQueueItem[]};
        setBatches(d.batches ?? []);
        const items = d.queueItems ?? [];
        setQueueItems(items);
        setIndexDrafts((prev) => {
          const next = {...prev};
          for (const it of items) {
            if (!next[it.id]) {
              next[it.id] = {
                title: it.suggestedTitle || `Scanned Document ${it.itemUid}`,
                departmentCode: it.suggestedDepartment || 'ADMIN',
                category: it.suggestedCategory || 'SCANNED_CONSENT',
                patientMrn: it.extractedMrn || '',
                patientName: it.extractedPatientName || '',
                binderId: '',
                tags: '',
              };
            }
          }
          return next;
        });
      }
      if (dispRes.ok) {
        const d = (await dispRes.json()) as {requests: DispositionRequest[]};
        setDispositions(d.requests ?? []);
      }
      if (rtRulesRes.ok) {
        const d = (await rtRulesRes.json()) as {rules: RoutingRule[]};
        setRoutingRules(d.rules ?? []);
      }
      if (rtTasksRes.ok) {
        const d = (await rtTasksRes.json()) as {tasks: RoutingTask[]};
        setRoutingTasks(d.tasks ?? []);
      }
      if (viewsRes.ok) {
        const d = (await viewsRes.json()) as {views: SavedMetadataView[]};
        setSavedViews(d.views ?? []);
      }
      if (aclsRes.ok) {
        const d = (await aclsRes.json()) as {acls: DocumentAclRecord[]};
        setAcls(d.acls ?? []);
      }
      if (linksRes.ok) {
        const d = (await linksRes.json()) as {links: DocumentLinkRecord[]};
        setLinks(d.links ?? []);
      }
      if (pkiRes.ok) {
        const d = (await pkiRes.json()) as {certificate: PkiCertificateInfo};
        setPkiCert(d.certificate ?? null);
      }
      if (pkiHistoryRes.ok) {
        const d = (await pkiHistoryRes.json()) as {certificates: PkiCertificateHistoryItem[]};
        setPkiCertHistory(d.certificates ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Load inline PDF/image preview blob whenever clerk selects a capture queue item
  useEffect(() => {
    if (!selectedCaptureItemId) {
      setCapturePreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }
    let cancelled = false;
    setLoadingCapturePreview(true);
    void (async () => {
      try {
        const res = await authFetch(`/api/v1/dms/capture/items/${selectedCaptureItemId}/preview`);
        if (!res.ok || cancelled) return;
        const mime = res.headers.get('content-type') || 'application/pdf';
        const blob = await res.blob();
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        setCapturePreviewMime(mime);
        setCapturePreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      } finally {
        if (!cancelled) setLoadingCapturePreview(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedCaptureItemId]);

  // Computed KPIs
  const openDefCount = useMemo(
    () => deficiencies.filter((d) => d.status === 'OPEN' || d.status === 'IN_PROGRESS').length,
    [deficiencies],
  );
  const overdueDefCount = useMemo(
    () => deficiencies.filter((d) => (d.status === 'OPEN' || d.status === 'IN_PROGRESS') && d.isOverdue).length,
    [deficiencies],
  );
  const pendingIndexCount = useMemo(
    () => queueItems.filter((i) => i.status === 'NEEDS_INDEXING').length,
    [queueItems],
  );
  const pendingDispCount = useMemo(
    () => dispositions.filter((d) => d.status === 'QUEUED' || d.status === 'FIRST_APPROVED').length,
    [dispositions],
  );
  const openTasksCount = useMemo(
    () => routingTasks.filter((t) => t.status !== 'COMPLETED').length,
    [routingTasks],
  );

  const visibleDeficiencies = useMemo(() => {
    if (defFilter === 'ALL') return deficiencies;
    if (defFilter === 'OPEN') return deficiencies.filter((d) => d.status === 'OPEN' || d.status === 'IN_PROGRESS');
    return deficiencies.filter((d) => d.status === 'RESOLVED' || d.status === 'WAIVED');
  }, [deficiencies, defFilter]);

  const visibleCaptureItems = useMemo(
    () =>
      captureQueueFilter === 'PENDING'
        ? queueItems.filter((i) => i.status === 'NEEDS_INDEXING')
        : queueItems,
    [queueItems, captureQueueFilter],
  );

  const activeCaptureItem = useMemo(
    () =>
      visibleCaptureItems.find((i) => i.id === selectedCaptureItemId) ??
      visibleCaptureItems[0] ??
      null,
    [visibleCaptureItems, selectedCaptureItemId],
  );

  // Auto-select first pending scan when entering Capture & Indexing so split-screen viewer is immediately open
  useEffect(() => {
    if (tab !== 'capture') return;
    if (visibleCaptureItems.length === 0) {
      if (selectedCaptureItemId !== null) setSelectedCaptureItemId(null);
      return;
    }
    if (!visibleCaptureItems.some((i) => i.id === selectedCaptureItemId)) {
      setSelectedCaptureItemId(visibleCaptureItems[0]!.id);
    }
  }, [tab, visibleCaptureItems, selectedCaptureItemId]);

  // ---- Handlers: Pillar 1 ----
  const handleScanDeficiencies = async () => {
    setScanningDef(true);
    try {
      const res = await authFetch('/api/v1/dms/deficiencies/scan', {method: 'POST'});
      const data = (await res.json().catch(() => ({}))) as {
        summary?: {createdCount: number; autoResolvedCount: number; totalOpen: number};
        error?: string;
      };
      if (!res.ok) {
        onToast(data.error || 'Deficiency scan failed.');
        return;
      }
      onToast(
        `Chart scan complete: ${data.summary?.createdCount ?? 0} new deficiencies, ${data.summary?.autoResolvedCount ?? 0} auto-resolved (${data.summary?.totalOpen ?? 0} open).`,
      );
      await loadAll();
    } finally {
      setScanningDef(false);
    }
  };

  const handleCreateDefRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const codes = ruleCodes
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (!ruleName.trim() || codes.length === 0) {
      onToast('Provide a rule name and at least one required template code.');
      return;
    }
    const res = await authFetch('/api/v1/dms/deficiency-rules', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        name: ruleName.trim(),
        encounterType: ruleEncounter,
        departmentCode: ruleDept,
        requiredTemplateCodes: codes,
        requireFinalized: true,
        requireCosign: false,
        slaHours: ruleSla,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {error?: string};
    if (!res.ok) {
      onToast(data.error || 'Could not create rule.');
      return;
    }
    setShowNewDefRule(false);
    setRuleName('');
    onToast('Chart completeness rule created.');
    await loadAll();
  };

  const handleToggleDefRule = async (rule: ChartDeficiencyRule) => {
    const res = await authFetch(`/api/v1/dms/deficiency-rules/${rule.id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({isActive: !rule.isActive}),
    });
    if (res.ok) {
      onToast(`Rule ${rule.code} ${rule.isActive ? 'disabled' : 'enabled'}.`);
      await loadAll();
    } else {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Failed to toggle rule.');
    }
  };

  const handleManualDeficiency = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/v1/dms/deficiencies', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        patientMrn: manMrn.trim(),
        patientName: manPatient.trim(),
        departmentCode: manDept,
        deficiencyType: manType,
        templateCode: manTemplateCode.trim(),
        templateTitle: manTemplateTitle.trim(),
        assignedToEmail: manAssigneeEmail.trim(),
        assignedToName: manAssigneeName.trim(),
        priority: manPriority,
        dueHours: manPriority === 'STAT' ? 12 : manPriority === 'URGENT' ? 24 : 72,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {error?: string};
    if (!res.ok) {
      onToast(data.error || 'Unable to assign deficiency.');
      return;
    }
    setShowManualDef(false);
    setManMrn('');
    setManPatient('');
    setManTemplateCode('');
    setManTemplateTitle('');
    onToast('Chart deficiency logged to physician worklist.');
    await loadAll();
  };

  const handleUpdateDefStatus = async (id: number, status: 'RESOLVED' | 'WAIVED') => {
    const res = await authFetch(`/api/v1/dms/deficiencies/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        status,
        resolutionNote: status === 'RESOLVED' ? `Completed & verified by ${userName}` : `Waived by HIM officer ${userName}`,
      }),
    });
    if (res.ok) {
      onToast(`Deficiency marked ${status}.`);
      await loadAll();
    } else {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Could not update deficiency.');
    }
  };

  // ---- Handlers: Pillar 2 ----
  const handleBatchUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchFile) {
      onToast('Select a multi-page PDF or scan image to split.');
      return;
    }
    setBatchUploading(true);
    try {
      const b64 = await readFileAsBase64(batchFile);
      const ranges =
        batchSplitMode === 'RANGES'
          ? batchRanges
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined;
      const res = await authFetch('/api/v1/dms/capture/batches', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          sourceType: 'SCANNER_BATCH',
          sourceLabel: 'Desktop / Network Scanner Upload',
          fileName: batchFile.name,
          mimeType: batchFile.type || 'application/pdf',
          fileDataBase64: b64,
          splitMode: batchSplitMode,
          pageRanges: ranges,
          pagesPerDoc: batchSplitMode === 'PER_PAGE' ? batchPagesPerDoc : undefined,
          runOcr: batchRunOcr,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        batch?: CaptureBatch;
        items?: CaptureQueueItem[];
        error?: string;
      };
      if (!res.ok) {
        onToast(data.error || 'Batch split failed.');
        return;
      }
      setBatchFile(null);
      if (batchInputRef.current) batchInputRef.current.value = '';
      onToast(
        `Batch ${data.batch?.batchUid ?? ''} split into ${data.items?.length ?? 0} indexing queue item(s).`,
      );
      await loadAll();
    } finally {
      setBatchUploading(false);
    }
  };

  const handleWatchScan = async () => {
    setWatchScanning(true);
    try {
      const res = await authFetch('/api/v1/dms/capture/watch-scan', {method: 'POST'});
      const data = (await res.json().catch(() => ({}))) as {
        filesIngested?: number;
        error?: string;
      };
      if (!res.ok) {
        onToast(data.error || 'Watched folder scan failed.');
        return;
      }
      onToast(`Scanned watched folder: ${data.filesIngested ?? 0} file(s) ingested into indexing queue.`);
      await loadAll();
    } finally {
      setWatchScanning(false);
    }
  };

  const handleSimulateInboundBundle = async () => {
    setSimulatingInbound(true);
    try {
      const res = await authFetch('/api/v1/dms/capture/simulate-inbound', {method: 'POST'});
      const data = (await res.json().catch(() => ({}))) as {
        batch?: CaptureBatch;
        items?: CaptureQueueItem[];
        error?: string;
      };
      if (!res.ok) {
        onToast(data.error || 'Inbound email/fax test failed.');
        return;
      }
      onToast(
        `Inbound eFax/Email bundle ${data.batch?.batchUid ?? ''} auto-split on QR cover sheets into ${data.items?.length ?? 0} queue item(s).`,
      );
      await loadAll();
      if (data.items?.[0]) setSelectedCaptureItemId(data.items[0].id);
    } finally {
      setSimulatingInbound(false);
    }
  };

  const handleMigrateLegacyStorage = async () => {
    setMigratingStorage(true);
    try {
      const res = await authFetch('/api/v1/dms/storage/migrate-legacy', {method: 'POST'});
      const data = (await res.json().catch(() => ({}))) as {
        summary?: {migratedCount: number; freedBytes: number};
        error?: string;
      };
      if (!res.ok) {
        onToast(data.error || 'Storage migration failed.');
        return;
      }
      onToast(
        `Migrated ${data.summary?.migratedCount ?? 0} legacy Base64 Vault file(s) into Object Storage.`,
      );
      await loadAll();
    } finally {
      setMigratingStorage(false);
    }
  };

  const advanceCaptureSelectionAfter = useCallback(
    (currentId: number) => {
      const remaining = queueItems.filter(
        (q) => q.id !== currentId && q.status === 'NEEDS_INDEXING',
      );
      if (remaining.length > 0) {
        setSelectedCaptureItemId(remaining[0]!.id);
        window.setTimeout(() => captureTitleInputRef.current?.focus(), 120);
      } else {
        setSelectedCaptureItemId(null);
      }
    },
    [queueItems],
  );

  const handleIndexCaptureItem = useCallback(
    async (item: CaptureQueueItem) => {
      const draft = indexDrafts[item.id] ?? {
        title: item.suggestedTitle || item.itemUid,
        departmentCode: item.suggestedDepartment || 'ADMIN',
        category: item.suggestedCategory || 'SCANNED_CONSENT',
        patientMrn: item.extractedMrn || '',
        patientName: item.extractedPatientName || '',
        binderId: '',
        tags: '',
      };
      if (!draft.title.trim()) {
        onToast('Enter a document title before indexing to Vault.');
        return;
      }
      setIndexingId(item.id);
      try {
        const res = await authFetch(`/api/v1/dms/capture/items/${item.id}/index`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            title: draft.title.trim(),
            departmentCode: draft.departmentCode,
            category: draft.category,
            patientMrn: draft.patientMrn.trim(),
            patientName: draft.patientName.trim(),
            binderId: draft.binderId ? Number(draft.binderId) : null,
            tags: draft.tags
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean),
            retentionYears: 7,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {vaultUid?: string; error?: string};
        if (!res.ok) {
          onToast(data.error || 'Indexing failed.');
          return;
        }
        onToast(`Indexed ${item.itemUid} into Vault as ${data.vaultUid ?? 'new file'}.`);
        advanceCaptureSelectionAfter(item.id);
        await loadAll();
      } finally {
        setIndexingId(null);
      }
    },
    [advanceCaptureSelectionAfter, indexDrafts, loadAll, onToast],
  );

  const handleRejectCaptureItem = useCallback(
    async (item: CaptureQueueItem) => {
      const res = await authFetch(`/api/v1/dms/capture/items/${item.id}/reject`, {method: 'POST'});
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Could not reject capture item.');
        return;
      }
      onToast(`Rejected ${item.itemUid}.`);
      advanceCaptureSelectionAfter(item.id);
      await loadAll();
    },
    [advanceCaptureSelectionAfter, loadAll, onToast],
  );

  // Keyboard-first rapid indexing shortcuts when working in Capture & Indexing tab
  useEffect(() => {
    if (tab !== 'capture') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      );

      // Ctrl/Cmd + Enter works inside form fields to rapidly index and advance
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && activeCaptureItem?.status === 'NEEDS_INDEXING') {
        e.preventDefault();
        if (indexingId === null) {
          void handleIndexCaptureItem(activeCaptureItem);
        }
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'r' && activeCaptureItem?.status === 'NEEDS_INDEXING') {
        e.preventDefault();
        void handleRejectCaptureItem(activeCaptureItem);
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        captureTitleInputRef.current?.focus();
        captureTitleInputRef.current?.select();
        return;
      }

      if (inEditable) return;

      if (e.key === '?') {
        e.preventDefault();
        setShowCaptureShortcuts((v) => !v);
      } else if ((e.key === 'j' || e.key === 'ArrowDown') && visibleCaptureItems.length > 0) {
        e.preventDefault();
        const curIdx = visibleCaptureItems.findIndex((i) => i.id === activeCaptureItem?.id);
        const nextIdx = (curIdx + 1) % visibleCaptureItems.length;
        setSelectedCaptureItemId(visibleCaptureItems[nextIdx]!.id);
      } else if ((e.key === 'k' || e.key === 'ArrowUp') && visibleCaptureItems.length > 0) {
        e.preventDefault();
        const curIdx = visibleCaptureItems.findIndex((i) => i.id === activeCaptureItem?.id);
        const prevIdx = curIdx <= 0 ? visibleCaptureItems.length - 1 : curIdx - 1;
        setSelectedCaptureItemId(visibleCaptureItems[prevIdx]!.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    tab,
    activeCaptureItem,
    visibleCaptureItems,
    indexingId,
    handleIndexCaptureItem,
    handleRejectCaptureItem,
  ]);

  const handlePreviewCaptureItem = async (item: CaptureQueueItem) => {
    const res = await authFetch(`/api/v1/dms/capture/items/${item.id}/preview`);
    if (!res.ok) {
      onToast('Unable to load preview binary.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${item.itemUid}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  // ---- Handlers: Pillar 5 (Disposition) ----
  const handleDispositionScan = async () => {
    setDispScanning(true);
    try {
      const res = await authFetch('/api/v1/dms/disposition/scan', {method: 'POST'});
      const data = (await res.json().catch(() => ({}))) as {
        summary?: {queuedCount: number; blockedByLegalHoldCount: number};
        error?: string;
      };
      if (!res.ok) {
        onToast(data.error || 'Retention disposition scan failed.');
        return;
      }
      onToast(
        `Queued ${data.summary?.queuedCount ?? 0} expired record(s). Skipped ${data.summary?.blockedByLegalHoldCount ?? 0} under Legal Hold.`,
      );
      await loadAll();
    } finally {
      setDispScanning(false);
    }
  };

  const handleQueueManualDisposition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispTargetId) {
      onToast('Select a record to queue for retention disposition.');
      return;
    }
    const res = await authFetch('/api/v1/dms/disposition', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        targetType: dispTargetType,
        targetId: Number(dispTargetId),
        reason: dispReason.trim() || 'Authorized retention disposition',
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {error?: string};
    if (!res.ok) {
      onToast(data.error || 'Could not queue disposition.');
      return;
    }
    setDispTargetId('');
    onToast('Record queued for 4-eyes dual-officer disposition approval.');
    await loadAll();
  };

  const handleApproveDisposition = async (req: DispositionRequest) => {
    setDispBusyId(req.id);
    try {
      const res = await authFetch(`/api/v1/dms/disposition/${req.id}/approve`, {method: 'POST'});
      const data = (await res.json().catch(() => ({}))) as {request?: DispositionRequest; error?: string};
      if (!res.ok) {
        onToast(data.error || 'Disposition approval failed.');
        return;
      }
      if (data.request?.status === 'DESTROYED') {
        onToast(`Record permanently purged. Certificate ${data.request.certificateCode} issued.`);
      } else {
        onToast('Step 1 approval recorded. A second distinct officer must confirm final purge.');
      }
      await loadAll();
    } finally {
      setDispBusyId(null);
    }
  };

  const handleCancelDisposition = async (req: DispositionRequest) => {
    setDispBusyId(req.id);
    try {
      const res = await authFetch(`/api/v1/dms/disposition/${req.id}/cancel`, {method: 'POST'});
      if (res.ok) {
        onToast(`Disposition ${req.dispositionCode} cancelled.`);
        await loadAll();
      } else {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Could not cancel disposition.');
      }
    } finally {
      setDispBusyId(null);
    }
  };

  // ---- Handlers: Pillar 6 (Routing & SLA) ----
  const handleEvaluateSla = async () => {
    setEvalBusy(true);
    try {
      const res = await authFetch('/api/v1/dms/routing/evaluate', {method: 'POST'});
      const data = (await res.json().catch(() => ({}))) as {
        summary?: {escalatedCount: number; contractTasksCreated: number; reviewTasksCreated: number};
        error?: string;
      };
      if (!res.ok) {
        onToast(data.error || 'SLA evaluation failed.');
        return;
      }
      const created = (data.summary?.contractTasksCreated ?? 0) + (data.summary?.reviewTasksCreated ?? 0);
      onToast(
        `SLA evaluator complete: ${data.summary?.escalatedCount ?? 0} escalated, ${created} new task(s).`,
      );
      await loadAll();
    } finally {
      setEvalBusy(false);
    }
  };

  const handleCreateRoutingRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rtName.trim()) return;
    const res = await authFetch('/api/v1/dms/routing/rules', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        name: rtName.trim(),
        triggerEvent: rtTrigger,
        conditionDept: rtDept,
        conditionCategory: rtCategory,
        conditionTag: rtTag.trim(),
        conditionMissingMrn: rtMissingMrn,
        slaHours: rtSla,
        actionType: rtActionType,
        actionTarget: rtActionTarget.trim() || 'ADMIN',
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {error?: string};
    if (!res.ok) {
      onToast(data.error || 'Failed to create routing rule.');
      return;
    }
    setShowNewRoute(false);
    setRtName('');
    setRtTag('');
    onToast('Event-driven routing rule added.');
    await loadAll();
  };

  const handleToggleRoutingRule = async (rule: RoutingRule) => {
    const res = await authFetch(`/api/v1/dms/routing/rules/${rule.id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({isActive: !rule.isActive}),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Could not update routing rule.');
      return;
    }
    onToast(`Routing rule ${rule.code} ${rule.isActive ? 'paused' : 'activated'}.`);
    await loadAll();
  };

  const handleCompleteTask = async (taskId: number) => {
    const res = await authFetch(`/api/v1/dms/routing/tasks/${taskId}/complete`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({notes: `Completed by ${userName}`}),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Could not complete escalation task.');
      return;
    }
    onToast('Escalation task completed.');
    await loadAll();
  };

  // ---- Handlers: Pillar 7 (Saved Views, ACLs, Links) ----
  const handleRunSavedView = async (viewId: number) => {
    setRunningViewId(viewId);
    try {
      const res = await authFetch(`/api/v1/dms/saved-views/${viewId}/run`);
      if (!res.ok) {
        onToast('Unable to run saved metadata view.');
        return;
      }
      const data = (await res.json()) as SavedViewRunResult;
      setActiveViewResult(data);
    } finally {
      setRunningViewId(null);
    }
  };

  const handleCreateSavedView = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vwName.trim()) return;
    const res = await authFetch('/api/v1/dms/saved-views', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        name: vwName.trim(),
        description: vwDesc.trim(),
        entityType: vwEntity,
        filtersJson: {
          departmentCode: vwDept || undefined,
          status: vwStatus || undefined,
          query: vwQuery.trim() || undefined,
          tag: vwTag.trim() || undefined,
          expiringWithinDays: vwExpiringDays ? Number(vwExpiringDays) : undefined,
          legalHoldOnly: vwLegalHold || undefined,
          requiresCosignOnly: vwCosign || undefined,
        },
        isShared: true,
      }),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Could not save dynamic view.');
      return;
    }
    setShowNewView(false);
    setVwName('');
    setVwDesc('');
    setVwQuery('');
    setVwTag('');
    setVwExpiringDays('');
    onToast('Dynamic metadata view saved.');
    await loadAll();
  };

  const handleDeleteSavedView = async (id: number) => {
    const res = await authFetch(`/api/v1/dms/saved-views/${id}`, {method: 'DELETE'});
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Could not delete saved view.');
      return;
    }
    if (activeViewResult?.view.id === id) setActiveViewResult(null);
    onToast('Saved view deleted.');
    await loadAll();
  };

  const handleGrantAcl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aclResId || !aclGranteeVal.trim()) {
      onToast('Select a resource and enter a user email or role.');
      return;
    }
    const res = await authFetch('/api/v1/dms/acls', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        resourceType: aclResType,
        resourceId: Number(aclResId),
        granteeType: aclGranteeType,
        granteeValue: aclGranteeVal.trim(),
        permission: aclPerm,
        isRestrictedMode: aclVip,
        expiresInDays: aclExpiryDays ? Number(aclExpiryDays) : null,
        reason: aclReason.trim() || 'Granular record access policy',
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {error?: string};
    if (!res.ok) {
      onToast(data.error || 'Could not save ACL rule.');
      return;
    }
    setAclGranteeVal('');
    setAclReason('');
    onToast('Per-resource ACL policy saved and enforced.');
    await loadAll();
  };

  const handleRevokeAcl = async (id: number) => {
    const res = await authFetch(`/api/v1/dms/acls/${id}`, {method: 'DELETE'});
    if (res.ok) {
      onToast('ACL rule revoked.');
      await loadAll();
    } else {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Could not revoke ACL.');
    }
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lnkSrcId || !lnkTgtId) {
      onToast('Choose both source and target records.');
      return;
    }
    const res = await authFetch('/api/v1/dms/links', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        sourceType: lnkSrcType,
        sourceId: Number(lnkSrcId),
        targetType: lnkTgtType,
        targetId: Number(lnkTgtId),
        relationType: lnkRel,
        notes: lnkNotes.trim(),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {error?: string};
    if (!res.ok) {
      onToast(data.error || 'Could not link records.');
      return;
    }
    setLnkNotes('');
    onToast('Cross-document relationship created.');
    await loadAll();
  };

  const handleDeleteLink = async (id: number) => {
    const res = await authFetch(`/api/v1/dms/links/${id}`, {method: 'DELETE'});
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Could not remove link.');
      return;
    }
    onToast('Relationship removed.');
    await loadAll();
  };

  // ---- Handlers: Pillar 8 (X.509 PKI) ----
  const handleDownloadCaPem = () => {
    if (!pkiCert) return;
    const blob = new Blob([pkiCert.certificatePem], {type: 'application/x-pem-file'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `opes-hospital-ca-${pkiCert.serialNumber.slice(0, 12)}.pem`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleRotateHospitalCa = async () => {
    setPkiRotating(true);
    try {
      const res = await authFetch('/api/v1/dms/pki/rotate', {method: 'POST'});
      const data = (await res.json().catch(() => ({}))) as {certificate?: PkiCertificateInfo; error?: string};
      if (!res.ok || !data.certificate) {
        onToast(data.error || 'CA certificate rotation failed.');
        return;
      }
      setPkiCert(data.certificate);
      onToast(`Hospital X.509 CA rotated. New Serial: ${data.certificate.serialNumber.slice(0, 14)}. Historical signatures remain trusted.`);
    } finally {
      setPkiRotating(false);
    }
  };

  const handlePkiSignDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkiDocId) {
      onToast('Select a document record to cryptographically sign.');
      return;
    }
    setPkiSigning(true);
    try {
      const res = await authFetch(`/api/v1/dms/pki/sign-document/${pkiDocId}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({reason: pkiReason.trim() || 'Official Hospital PKI Attestation'}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        signedPdfBase64?: string;
        fileName?: string;
        pkiMeta?: {certificateSerial: string};
        error?: string;
      };
      if (!res.ok || !data.signedPdfBase64) {
        onToast(data.error || 'X.509 PKI signing failed.');
        return;
      }
      downloadBase64Pdf(data.signedPdfBase64, data.fileName || `signed-doc-${pkiDocId}.pdf`);
      onToast(`Signed with Hospital X.509 CA (Serial ${data.pkiMeta?.certificateSerial.slice(0, 12) ?? ''}). PDF downloaded.`);
    } finally {
      setPkiSigning(false);
    }
  };

  const handleVerifyUploadedPdf = async (file: File | null) => {
    if (!file) return;
    setPkiVerifying(true);
    setPkiVerifyReport(null);
    try {
      const b64 = await readFileAsBase64(file);
      const res = await authFetch('/api/v1/dms/pki/verify', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({pdfBase64: b64}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        verification?: PkiVerifyReport;
        error?: string;
      };
      if (!res.ok || !data.verification) {
        onToast(data.error || 'PDF cryptographic verification failed.');
        return;
      }
      setPkiVerifyReport(data.verification);
    } finally {
      setPkiVerifying(false);
      if (verifyInputRef.current) verifyInputRef.current.value = '';
    }
  };

  const handleExportSavedViewCsv = () => {
    if (!activeViewResult) return;
    const header = ['Source Type', 'UID / Code', 'Title', 'Department', 'Status', 'Patient Name', 'Patient MRN', 'Updated At']
      .map(csvSafeCell)
      .join(',');
    const rows = activeViewResult.results.map((r) =>
      [
        r.sourceType,
        r.uidOrCode,
        r.title,
        r.departmentCode,
        r.status,
        r.patientName ?? '',
        r.patientMrn ?? '',
        r.updatedAt,
      ]
        .map(csvSafeCell)
        .join(','),
    );
    const blob = new Blob([[header, ...rows].join('\r\n')], {type: 'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = activeViewResult.view.name.replace(/[^\w\-]+/g, '_').slice(0, 48);
    a.download = `opes-view-${safeName}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast(`Exported ${activeViewResult.results.length} row(s) from "${activeViewResult.view.name}" to CSV.`);
  };

  const handleDownloadSpecificCaPem = (cert: PkiCertificateHistoryItem) => {
    const blob = new Blob([cert.certificatePem], {type: 'application/x-pem-file'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `opes-hospital-ca-${cert.serialNumber.slice(0, 12)}.pem`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportAuditPack = async (format: 'json' | 'csv') => {
    setExportingAuditPack(format);
    try {
      const res = await authFetch(`/api/v1/dms/audit-chain/export?format=${format}`);
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(err.error || 'Failed to export Audit Compliance Pack.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `opes-dms-audit-pack-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onToast(`Downloaded Tamper-Evident Audit Compliance Pack (${format.toUpperCase()}).`);
    } finally {
      setExportingAuditPack(null);
    }
  };

  const tabs: Array<{
    id: EnterpriseDmsTab;
    label: string;
    count?: number;
    icon: React.ComponentType<{className?: string}>;
  }> = [
    {id: 'deficiencies', label: 'Chart Deficiencies', count: openDefCount, icon: ClipboardCheck},
    {id: 'capture', label: 'Batch Capture & Indexing', count: pendingIndexCount, icon: ScanLine},
    {id: 'disposition', label: 'Disposition & Destruction', count: pendingDispCount, icon: Scale},
    {id: 'routing', label: 'Routing Rules & SLA', count: openTasksCount, icon: GitBranch},
    {id: 'views-acl-links', label: 'Views, ACLs & Links', count: savedViews.length, icon: BookmarkCheck},
    {id: 'pki', label: 'X.509 PKI Signing', icon: FileKey2},
  ];

  return (
    <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-clinical">
            OPES CDMS · Enterprise Records Governance
          </p>
          <h1 className="text-2xl font-bold text-navy tracking-tight mt-0.5">
            {t('wsx.edmsTitle')}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            HIM chart deficiency tracking, batch scanning &amp; indexing, 4-eyes retention destruction, automated routing, dynamic metadata views, per-record ACLs, and X.509 PKI PDF signing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {storageStatus && (
            <div className="flex items-center gap-2 text-xs font-mono text-slate-600 border border-slate-200 bg-white px-2.5 py-1.5 rounded-md">
              <HardDrive className="w-3.5 h-3.5 text-navy" />
              <span>
                {storageStatus.driver.toUpperCase()} ({storageStatus.objectStorageCount ?? 0}/{storageStatus.totalVaultFiles ?? 0} objects · FTS GIN {storageStatus.ftsGinIndexesActive ?? 0}/3)
              </span>
              {(storageStatus.legacyBase64Count ?? 0) > 0 && (
                <button
                  type="button"
                  disabled={migratingStorage}
                  onClick={() => void handleMigrateLegacyStorage()}
                  className="ml-1 px-2 py-0.5 bg-navy text-white text-xs font-semibold rounded-md hover:bg-navy-hover cursor-pointer"
                >
                  {migratingStorage ? 'Migrating…' : `Migrate ${storageStatus.legacyBase64Count} Legacy`}
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-navy ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Segmented Navigation Bar */}
      <div className="tab-strip flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors ${
                active
                  ? 'border-navy text-navy bg-slate-50'
                  : 'border-transparent text-slate-600 hover:text-navy hover:bg-slate-50/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {t.count !== undefined && t.count > 0 && (
                <span className="font-mono tabular-nums text-xs text-teal-clinical font-bold">
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ═══════════════════ TAB 1: CHART DEFICIENCIES ═══════════════════ */}
      {tab === 'deficiencies' && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-md p-4 min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 truncate">Open Deficiencies</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-navy mt-1">{openDefCount}</div>
              <div className="text-xs text-slate-500 mt-0.5 truncate">Pending physician completion</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-md p-4 min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 truncate">Overdue SLA</div>
              <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${overdueDefCount > 0 ? 'text-red-700' : 'text-teal-clinical'}`}>
                {overdueDefCount}
              </div>
              <div className="text-xs text-slate-500 mt-0.5 truncate">Past institutional deadline</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-md p-4 min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 truncate">Resolved / Waived</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-teal-clinical mt-1">
                {deficiencies.filter((d) => d.status === 'RESOLVED' || d.status === 'WAIVED').length}
              </div>
              <div className="text-xs text-slate-500 mt-0.5 truncate">Charts brought into compliance</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-md p-4 min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 truncate">Completeness Rules</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-navy mt-1">
                {defRules.filter((r) => r.isActive).length}
                <span className="text-xs font-normal text-slate-400"> / {defRules.length}</span>
              </div>
              <div className="text-xs text-slate-500 mt-0.5 truncate">Active HIM audit rules</div>
            </div>
          </div>

          {/* Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-md p-3">
            <div className="flex items-center gap-2">
              {(['OPEN', 'RESOLVED', 'ALL'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setDefFilter(f)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    defFilter === f
                      ? 'bg-navy text-white'
                      : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {f === 'OPEN' ? 'Open Worklist' : f === 'RESOLVED' ? 'Resolved / Waived' : 'All Records'}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={scanningDef}
                onClick={() => void handleScanDeficiencies()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
              >
                {scanningDef ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                Scan All Patient Charts
              </button>
              {canManageDeficiencies(userRole) && (
                <button
                  type="button"
                  onClick={() => setShowManualDef((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-navy bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Assign Deficiency
                </button>
              )}
              {canManageDeficiencyRules(userRole) && (
                <button
                  type="button"
                  onClick={() => setShowNewDefRule((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Completeness Rule
                </button>
              )}
            </div>
          </div>

          {showManualDef && (
            <form onSubmit={handleManualDeficiency} className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
              <div className="text-xs font-bold text-navy">Assign Chart Deficiency to Clinician</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <input required value={manMrn} onChange={(e) => setManMrn(e.target.value)} placeholder="Patient MRN *" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
                <input required value={manPatient} onChange={(e) => setManPatient(e.target.value)} placeholder="Patient Full Name *" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
                <select value={manDept} onChange={(e) => setManDept(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                  ))}
                </select>
                <select value={manType} onChange={(e) => setManType(e.target.value as typeof manType)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  <option value="MISSING_DOCUMENT">Missing Required Document</option>
                  <option value="MISSING_SIGNATURE">Missing Attending Signature</option>
                  <option value="MISSING_COSIGN">Missing Co-Signature</option>
                  <option value="INCOMPLETE_FIELDS">Incomplete Mandatory Fields</option>
                </select>
                <input value={manTemplateCode} onChange={(e) => setManTemplateCode(e.target.value)} placeholder="Form Code (e.g., CON-001)" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
                <input value={manTemplateTitle} onChange={(e) => setManTemplateTitle(e.target.value)} placeholder="Document Title" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
                <input value={manAssigneeEmail} onChange={(e) => setManAssigneeEmail(e.target.value)} placeholder="Assignee Email" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
                <div className="flex gap-2">
                  <select value={manPriority} onChange={(e) => setManPriority(e.target.value as typeof manPriority)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                    <option value="ROUTINE">Routine</option>
                    <option value="URGENT">Urgent</option>
                    <option value="STAT">STAT</option>
                  </select>
                  <button type="submit" className="flex-1 bg-navy text-white font-semibold rounded-md px-3 py-1.5 cursor-pointer">
                    Log
                  </button>
                </div>
              </div>
            </form>
          )}

          {showNewDefRule && (
            <form onSubmit={handleCreateDefRule} className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
              <div className="text-xs font-bold text-navy">Create HIM Chart Completeness Rule</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                <input required value={ruleName} onChange={(e) => setRuleName(e.target.value)} placeholder="Rule Name (e.g., Surgical Packet)" className="sm:col-span-2 border border-slate-300 rounded-md px-2.5 py-1.5" />
                <select value={ruleEncounter} onChange={(e) => setRuleEncounter(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  <option value="INPATIENT">Inpatient</option>
                  <option value="SURGERY">Surgery / OR</option>
                  <option value="EMERGENCY">Emergency</option>
                  <option value="MATERNITY">Maternity</option>
                  <option value="OUTPATIENT">Outpatient</option>
                </select>
                <select value={ruleDept} onChange={(e) => setRuleDept(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  <option value="ALL">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>{d.code}</option>
                  ))}
                </select>
                <input type="number" min={1} max={720} value={ruleSla} onChange={(e) => setRuleSla(Number(e.target.value))} placeholder="SLA Hours" className="border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input required value={ruleCodes} onChange={(e) => setRuleCodes(e.target.value)} placeholder="Required Template Codes (comma-separated)" className="w-full sm:flex-1 sm:min-w-[220px] min-w-0 border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
                <button type="submit" className="px-4 py-1.5 bg-navy text-white font-semibold rounded-md cursor-pointer">
                  Save Rule
                </button>
              </div>
            </form>
          )}

          {/* Physician Deficiency Worklist Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Code / Patient</th>
                  <th className="py-2.5 px-3">Deficiency</th>
                  <th className="py-2.5 px-3">Assigned Physician</th>
                  <th className="py-2.5 px-3">SLA &amp; Aging</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {visibleDeficiencies.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No chart deficiencies in this filter. Click <strong>Scan All Patient Charts</strong> to evaluate active HIM rules.
                    </td>
                  </tr>
                ) : (
                  visibleDeficiencies.map((def) => (
                    <tr key={def.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-mono text-xs font-semibold text-navy">{def.deficiencyCode}</div>
                        <div className="font-semibold text-slate-900">{def.patientName}</div>
                        <div className="text-xs font-mono text-slate-500">
                          MRN {def.patientMrn} · {def.departmentCode}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800">{def.deficiencyType.replaceAll('_', ' ')}</div>
                        <div className="text-xs text-slate-600">
                          {def.templateCode ? <span className="font-mono">{def.templateCode} · </span> : null}
                          {def.templateTitle || 'Required chart element'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-slate-800 font-medium">{def.assignedToName || 'Unassigned'}</div>
                        <div className="text-xs font-mono text-slate-500">{def.assignedToEmail || '—'}</div>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-xs">
                        <div className={def.isOverdue ? 'text-red-700 font-bold' : 'text-slate-700'}>
                          {def.priority} · {def.agingHours ?? 0}h elapsed
                        </div>
                        <div className="text-slate-500">
                          Due {def.dueAt ? new Date(def.dueAt).toLocaleDateString() : '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`text-xs font-bold ${
                            def.status === 'RESOLVED'
                              ? 'text-teal-clinical'
                              : def.status === 'WAIVED'
                                ? 'text-slate-500'
                                : def.isOverdue
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                          }`}
                        >
                          {def.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        {def.documentId && (
                          <button
                            type="button"
                            onClick={() => onOpenDocument(def.documentId!)}
                            className="text-xs font-semibold text-navy hover:underline cursor-pointer"
                          >
                            Open Doc
                          </button>
                        )}
                        {(def.status === 'OPEN' || def.status === 'IN_PROGRESS') && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleUpdateDefStatus(def.id, 'RESOLVED')}
                              className="text-xs font-semibold text-teal-clinical hover:underline cursor-pointer"
                            >
                              Resolve
                            </button>
                            {canManageDeficiencies(userRole) && (
                              <button
                                type="button"
                                onClick={() => void handleUpdateDefStatus(def.id, 'WAIVED')}
                                className="text-xs font-semibold text-slate-500 hover:underline cursor-pointer"
                              >
                                Waive
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Completeness Rules List */}
          <div className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
            <div className="text-xs font-bold text-navy">HIM Chart Completeness Rules</div>
            <div className="divide-y divide-slate-200">
              {defRules.map((r) => (
                <div key={r.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono font-semibold text-navy">{r.code}</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="font-semibold text-slate-900">{r.name}</span>
                    <div className="text-xs text-slate-500 font-mono mt-0.5">
                      {r.encounterType} · Dept {r.departmentCode} · SLA {r.slaHours}h · Required: {r.requiredTemplateCodes.join(', ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canManageDeficiencyRules(userRole)}
                    onClick={() => void handleToggleDefRule(r)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer disabled:opacity-40 ${
                      r.isActive
                        ? 'border-teal-clinical text-teal-clinical hover:bg-emerald-50'
                        : 'border-slate-300 text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    {r.isActive ? 'Active' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════ TAB 2: BATCH CAPTURE & INDEXING ═══════════════════ */}
      {tab === 'capture' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Batch PDF Upload & Split */}
            <form onSubmit={handleBatchUpload} className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-navy">{t('wsx.edmsBatch')}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Upload a bulk scanned PDF stack; automatically split on OPES-SEP QR separator cover sheets, fixed pages, or custom page ranges.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="sm:col-span-3">
                  <input
                    ref={batchInputRef}
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    onChange={(e) => setBatchFile(e.target.files?.[0] ?? null)}
                    className="w-full text-xs border border-slate-300 rounded-md p-2 bg-slate-50"
                  />
                </div>
                <select
                  value={batchSplitMode}
                  onChange={(e) => setBatchSplitMode(e.target.value as typeof batchSplitMode)}
                  className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
                >
                  <option value="SEPARATOR_AUTO">Auto-Split on QR Separator</option>
                  <option value="PER_PAGE">Split Every N Pages</option>
                  <option value="RANGES">Custom Page Ranges</option>
                </select>
                {batchSplitMode === 'RANGES' && (
                  <input
                    value={batchRanges}
                    onChange={(e) => setBatchRanges(e.target.value)}
                    placeholder="e.g., 1-2, 3-5, 6"
                    className="border border-slate-300 rounded-md px-2.5 py-1.5 font-mono"
                  />
                )}
                {batchSplitMode === 'PER_PAGE' && (
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={batchPagesPerDoc}
                    onChange={(e) => setBatchPagesPerDoc(Number(e.target.value))}
                    className="border border-slate-300 rounded-md px-2.5 py-1.5 font-mono"
                  />
                )}
                <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchRunOcr}
                    onChange={(e) => setBatchRunOcr(e.target.checked)}
                  />
                  <span>Run Gemini OCR on split items</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={batchUploading || !batchFile}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-45 cursor-pointer"
                  >
                    {batchUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
                    Upload &amp; Split Batch
                  </button>
                  <button
                    type="button"
                    disabled={watchScanning}
                    onClick={() => void handleWatchScan()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-navy bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    {watchScanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderSearch className="w-3.5 h-3.5" />}
                    Scan Watched Folder
                  </button>
                  <button
                    type="button"
                    disabled={simulatingInbound}
                    onClick={() => void handleSimulateInboundBundle()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-teal-clinical bg-white text-xs font-semibold text-teal-clinical hover:bg-emerald-50 cursor-pointer"
                  >
                    {simulatingInbound ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanLine className="w-3.5 h-3.5" />}
                    Test eFax/Email Separator Stack
                  </button>
                </div>
                <span className="text-xs font-mono text-slate-500">
                  Webhook: POST /api/v1/dms/capture/ingest-webhook
                </span>
              </div>
            </form>

            {/* Printable Barcode / QR Separator Sheet Generator */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0">
              <div>
                <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-navy" />
                  Printable QR Separator Cover Sheet
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Print and insert between paper stacks so batch scans automatically split on exact page boundaries, strip cover sheets, and pre-fill MRN, Department, and Category.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <select value={sepDept} onChange={(e) => setSepDept(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                  ))}
                </select>
                <select value={sepCategory} onChange={(e) => setSepCategory(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  {Object.entries(VAULT_CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>{lbl}</option>
                  ))}
                </select>
                <input value={sepMrn} onChange={(e) => setSepMrn(e.target.value)} placeholder="Optional Patient MRN" className="border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
                <input value={sepLabel} onChange={(e) => setSepLabel(e.target.value)} placeholder="Optional Stack Label" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
              </div>
              <button
                type="button"
                onClick={() =>
                  void downloadBarcodeSeparatorSheetPdf({
                    departmentCode: sepDept,
                    category: sepCategory,
                    patientMrn: sepMrn,
                    label: sepLabel,
                    branding,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-teal-clinical text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Printable QR Cover Sheet (PDF)
              </button>
            </div>
          </div>

          {/* True Side-by-Side Split-Screen Clerk Indexing Workbench */}
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            {/* Workbench Toolbar */}
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-sm font-semibold text-navy">
                  {t('wsx.edmsIndexing')}
                </h2>
                <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
                  <button
                    type="button"
                    onClick={() => setCaptureQueueFilter('PENDING')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      captureQueueFilter === 'PENDING'
                        ? 'bg-white text-navy'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Pending ({pendingIndexCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCaptureQueueFilter('ALL')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      captureQueueFilter === 'ALL'
                        ? 'bg-white text-navy'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All Slices ({queueItems.length})
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {visibleCaptureItems.length > 1 && activeCaptureItem && (
                  <div className="inline-flex items-center gap-1 text-xs text-slate-600">
                    <button
                      type="button"
                      onClick={() => {
                        const idx = visibleCaptureItems.findIndex((i) => i.id === activeCaptureItem.id);
                        const prev = idx <= 0 ? visibleCaptureItems.length - 1 : idx - 1;
                        setSelectedCaptureItemId(visibleCaptureItems[prev]!.id);
                      }}
                      className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
                      title="Previous item (K)"
                      aria-label="Previous scan slice"
                    >
                      <ChevronLeft className="w-3.5 h-3.5 text-navy" />
                    </button>
                    <span className="font-mono text-xs tabular-nums px-1.5">
                      {visibleCaptureItems.findIndex((i) => i.id === activeCaptureItem.id) + 1} / {visibleCaptureItems.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const idx = visibleCaptureItems.findIndex((i) => i.id === activeCaptureItem.id);
                        const next = (idx + 1) % visibleCaptureItems.length;
                        setSelectedCaptureItemId(visibleCaptureItems[next]!.id);
                      }}
                      className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
                      title="Next item (J)"
                      aria-label="Next scan slice"
                    >
                      <ChevronRight className="w-3.5 h-3.5 text-navy" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setShowCaptureShortcuts((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer whitespace-nowrap ${
                    showCaptureShortcuts
                      ? 'border-navy bg-navy text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  Shortcuts
                </button>
              </div>
            </div>

            {showCaptureShortcuts && (
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
                <span><kbd className="px-1.5 py-0.5 rounded border border-slate-300 bg-white font-mono text-xs text-navy">Ctrl+Enter</kbd> Index &amp; advance</span>
                <span><kbd className="px-1.5 py-0.5 rounded border border-slate-300 bg-white font-mono text-xs text-navy">J</kbd> / <kbd className="px-1.5 py-0.5 rounded border border-slate-300 bg-white font-mono text-xs text-navy">K</kbd> Next / Previous scan</span>
                <span><kbd className="px-1.5 py-0.5 rounded border border-slate-300 bg-white font-mono text-xs text-navy">Alt+F</kbd> Focus title</span>
                <span><kbd className="px-1.5 py-0.5 rounded border border-slate-300 bg-white font-mono text-xs text-navy">Alt+R</kbd> Reject blank/duplicate</span>
                <span><kbd className="px-1.5 py-0.5 rounded border border-slate-300 bg-white font-mono text-xs text-navy">?</kbd> Toggle legend</span>
              </div>
            )}

            {visibleCaptureItems.length === 0 ? (
              /* Guided Empty State */
              <div className="py-12 px-6 text-center max-w-lg mx-auto space-y-3">
                <CheckCircle2 className="w-7 h-7 text-slate-700 mx-auto" />
                <div className="text-sm font-semibold text-navy">
                  {captureQueueFilter === 'PENDING' && queueItems.length > 0
                    ? 'All scanned documents are indexed'
                    : 'No captured scan slices in the queue'}
                </div>
                <p className="text-xs text-slate-500">
                  {captureQueueFilter === 'PENDING' && queueItems.length > 0
                    ? 'Your indexing desk is clear. Switch to All Slices to review previously filed batches, or ingest a new scan stack.'
                    : 'Upload a multi-page scanner PDF, scan the hospital watched folder, or ingest a sample eFax separator bundle to begin rapid split-screen indexing.'}
                </p>
                <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => batchInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Choose Batch PDF
                  </button>
                  <button
                    type="button"
                    disabled={watchScanning}
                    onClick={() => void handleWatchScan()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    <FolderSearch className="w-3.5 h-3.5" />
                    Scan Watched Folder
                  </button>
                  <button
                    type="button"
                    disabled={simulatingInbound}
                    onClick={() => void handleSimulateInboundBundle()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-teal-clinical hover:bg-slate-50 cursor-pointer"
                  >
                    <ScanLine className="w-3.5 h-3.5" />
                    Run Sample eFax Stack
                  </button>
                  {captureQueueFilter === 'PENDING' && queueItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCaptureQueueFilter('ALL')}
                      className="text-xs font-semibold text-navy hover:underline px-2 py-2 cursor-pointer"
                    >
                      View All ({queueItems.length})
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                {/* LEFT PANE: Live PDF / Image Preview & OCR Toggle */}
                <div className="lg:col-span-6 flex flex-col bg-slate-50/40 min-w-0">
                  {activeCaptureItem && (
                    <>
                      <div className="px-4 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-navy">{activeCaptureItem.itemUid}</span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="font-mono text-xs text-slate-600 tabular-nums">
                            Pages {activeCaptureItem.pageRange} ({activeCaptureItem.pageCount}p · {formatBytes(activeCaptureItem.fileSizeBytes)})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
                            <button
                              type="button"
                              onClick={() => setCapturePreviewPaneTab('VISUAL')}
                              className={`px-2 py-0.5 text-xs font-medium rounded-xs cursor-pointer ${
                                capturePreviewPaneTab === 'VISUAL'
                                  ? 'bg-white text-navy'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Document
                            </button>
                            <button
                              type="button"
                              onClick={() => setCapturePreviewPaneTab('OCR')}
                              className={`px-2 py-0.5 text-xs font-medium rounded-xs cursor-pointer ${
                                capturePreviewPaneTab === 'OCR'
                                  ? 'bg-white text-navy'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              OCR Text
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handlePreviewCaptureItem(activeCaptureItem)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-navy hover:underline cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            Save
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 bg-white flex items-center justify-center min-h-[300px] sm:min-h-[420px] lg:min-h-[540px]">
                        {capturePreviewPaneTab === 'OCR' ? (
                          <div className="w-full h-full p-4 overflow-y-auto bg-white self-stretch">
                            <div className="text-xs font-semibold text-navy mb-2">
                              Extracted Scan Text
                            </div>
                            <pre className="text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed">
                              {activeCaptureItem.ocrText || 'No OCR text extracted for this slice. Enable Gemini OCR on upload or run OCR after indexing to Vault.'}
                            </pre>
                          </div>
                        ) : loadingCapturePreview ? (
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <Loader2 className="w-4 h-4 animate-spin text-navy" />
                            Loading scan preview…
                          </div>
                        ) : capturePreviewUrl ? (
                          capturePreviewMime.startsWith('image/') ? (
                            <img
                              src={capturePreviewUrl}
                              alt={`Scan slice ${activeCaptureItem.itemUid}`}
                              className="max-h-[360px] sm:max-h-[480px] lg:max-h-[540px] w-full object-contain bg-white"
                            />
                          ) : (
                            <iframe
                              src={capturePreviewUrl}
                              title={`PDF Preview ${activeCaptureItem.itemUid}`}
                              className="w-full h-[340px] sm:h-[460px] lg:h-[540px] border-0 bg-white"
                            />
                          )
                        ) : (
                          <span className="text-xs text-slate-500">Preview unavailable for this file.</span>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* RIGHT PANE: Focused Rapid Indexing Form + Queue List */}
                <div className="lg:col-span-6 flex flex-col min-w-0">
                  {activeCaptureItem && (() => {
                    const draft = indexDrafts[activeCaptureItem.id] ?? {
                      title: activeCaptureItem.suggestedTitle || activeCaptureItem.itemUid,
                      departmentCode: activeCaptureItem.suggestedDepartment || 'ADMIN',
                      category: activeCaptureItem.suggestedCategory || 'SCANNED_CONSENT',
                      patientMrn: activeCaptureItem.extractedMrn || '',
                      patientName: activeCaptureItem.extractedPatientName || '',
                      binderId: '',
                      tags: '',
                    };
                    const pending = activeCaptureItem.status === 'NEEDS_INDEXING';
                    return (
                      <div className="p-4 sm:p-5 border-b border-slate-200 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-mono font-bold text-navy">{activeCaptureItem.itemUid}</span>
                              <span className="text-slate-300" aria-hidden="true">·</span>
                              <span
                                className={`font-semibold ${
                                  activeCaptureItem.status === 'INDEXED'
                                    ? 'text-teal-clinical'
                                    : activeCaptureItem.status === 'REJECTED'
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                }`}
                              >
                                {activeCaptureItem.status.replace(/_/g, ' ')}
                              </span>
                            </div>
                            {activeCaptureItem.detectedSeparatorCode && (
                              <div className="mt-0.5 font-mono text-xs text-teal-clinical">
                                Separator matched: {activeCaptureItem.detectedSeparatorCode}
                              </div>
                            )}
                          </div>
                          {pending && (
                            <span className="hidden sm:inline text-xs text-slate-500">
                              Press <kbd className="px-1 py-0.5 rounded border border-slate-200 bg-slate-50 font-mono text-xs">Ctrl+Enter</kbd> to file &amp; advance
                            </span>
                          )}
                        </div>

                        {pending ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <label className="sm:col-span-2 space-y-1">
                              <span className="font-semibold text-slate-700">Document Title *</span>
                              <input
                                ref={captureTitleInputRef}
                                value={draft.title}
                                onChange={(e) =>
                                  setIndexDrafts((prev) => ({
                                    ...prev,
                                    [activeCaptureItem.id]: {...draft, title: e.target.value},
                                  }))
                                }
                                placeholder="e.g. Signed Surgical Consent — Ward 2"
                                className="w-full border border-slate-300 rounded-md px-3 py-2 bg-white focus:border-navy focus:outline-none"
                              />
                            </label>

                            <label className="space-y-1">
                              <span className="font-semibold text-slate-700">Patient MRN</span>
                              <input
                                value={draft.patientMrn}
                                onChange={(e) =>
                                  setIndexDrafts((prev) => ({
                                    ...prev,
                                    [activeCaptureItem.id]: {...draft, patientMrn: e.target.value},
                                  }))
                                }
                                placeholder="MRN-10042"
                                className="w-full border border-slate-300 rounded-md px-3 py-2 font-mono uppercase bg-white focus:border-navy focus:outline-none"
                              />
                            </label>

                            <label className="space-y-1">
                              <span className="font-semibold text-slate-700">Patient Name</span>
                              <input
                                value={draft.patientName}
                                onChange={(e) =>
                                  setIndexDrafts((prev) => ({
                                    ...prev,
                                    [activeCaptureItem.id]: {...draft, patientName: e.target.value},
                                  }))
                                }
                                placeholder="Full patient name"
                                className="w-full border border-slate-300 rounded-md px-3 py-2 bg-white focus:border-navy focus:outline-none"
                              />
                            </label>

                            <label className="space-y-1">
                              <span className="font-semibold text-slate-700">Department</span>
                              <select
                                value={draft.departmentCode}
                                onChange={(e) =>
                                  setIndexDrafts((prev) => ({
                                    ...prev,
                                    [activeCaptureItem.id]: {...draft, departmentCode: e.target.value},
                                  }))
                                }
                                className="w-full border border-slate-300 rounded-md px-2.5 py-2 bg-white focus:border-navy focus:outline-none"
                              >
                                {departments.map((d) => (
                                  <option key={d.code} value={d.code}>
                                    {d.code} — {d.name}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label className="space-y-1">
                              <span className="font-semibold text-slate-700">Document Category</span>
                              <select
                                value={draft.category}
                                onChange={(e) =>
                                  setIndexDrafts((prev) => ({
                                    ...prev,
                                    [activeCaptureItem.id]: {...draft, category: e.target.value},
                                  }))
                                }
                                className="w-full border border-slate-300 rounded-md px-2.5 py-2 bg-white focus:border-navy focus:outline-none"
                              >
                                {Object.entries(VAULT_CATEGORY_LABELS).map(([k, lbl]) => (
                                  <option key={k} value={k}>
                                    {lbl}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label className="space-y-1">
                              <span className="font-semibold text-slate-700">Target Binder (Optional)</span>
                              <select
                                value={draft.binderId}
                                onChange={(e) =>
                                  setIndexDrafts((prev) => ({
                                    ...prev,
                                    [activeCaptureItem.id]: {...draft, binderId: e.target.value},
                                  }))
                                }
                                className="w-full border border-slate-300 rounded-md px-2.5 py-2 bg-white focus:border-navy focus:outline-none"
                              >
                                <option value="">No binder</option>
                                {binders.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.code} — {b.name}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label className="space-y-1">
                              <span className="font-semibold text-slate-700">Tags</span>
                              <input
                                value={draft.tags}
                                onChange={(e) =>
                                  setIndexDrafts((prev) => ({
                                    ...prev,
                                    [activeCaptureItem.id]: {...draft, tags: e.target.value},
                                  }))
                                }
                                placeholder="consent, urgent, ward-2"
                                className="w-full border border-slate-300 rounded-md px-3 py-2 bg-white focus:border-navy focus:outline-none"
                              />
                            </label>

                            <div className="sm:col-span-2 pt-1 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={indexingId === activeCaptureItem.id}
                                onClick={() => void handleIndexCaptureItem(activeCaptureItem)}
                                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 bg-navy text-white font-semibold rounded-md px-4 py-2 hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                              >
                                {indexingId === activeCaptureItem.id ? (
                                  <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    Indexing to Vault…
                                  </>
                                ) : (
                                  'Index to Vault & Advance'
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRejectCaptureItem(activeCaptureItem)}
                                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-red-200 bg-white text-red-700 font-semibold hover:bg-red-50 cursor-pointer"
                                title="Reject blank or duplicate scan (Alt+R)"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
                            This scan slice has already been processed ({activeCaptureItem.status.toLowerCase()}). Select a pending slice below to continue indexing.
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Compact Queue Selector Strip */}
                  <div className="flex-1 max-h-64 overflow-y-auto divide-y divide-slate-100">
                    <div className="px-4 py-2 bg-slate-50 text-xs font-semibold text-slate-500 sticky top-0">
                      Queue Items ({visibleCaptureItems.length})
                    </div>
                    {visibleCaptureItems.map((item) => {
                      const isSelected = activeCaptureItem?.id === item.id;
                      const draft = indexDrafts[item.id];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedCaptureItemId(item.id)}
                          className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left text-xs transition-colors cursor-pointer ${
                            isSelected ? 'bg-navy/[0.06]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-slate-900 truncate">
                              {draft?.title || item.suggestedTitle || item.itemUid}
                            </div>
                            <div className="text-xs text-slate-500 truncate tabular-nums">
                              <span className="font-mono text-navy">{item.itemUid}</span>
                              <span aria-hidden="true"> · </span>
                              <span>p.{item.pageRange}</span>
                              {item.extractedMrn && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span className="font-mono">{item.extractedMrn}</span>
                                </>
                              )}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                              item.status === 'INDEXED'
                                ? 'text-teal-clinical'
                                : item.status === 'REJECTED'
                                  ? 'text-red-700'
                                  : isSelected
                                    ? 'text-navy'
                                    : 'text-amber-700'
                            }`}
                          >
                            {item.status === 'NEEDS_INDEXING' ? (isSelected ? 'Active' : 'Pending') : item.status}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Recent Capture Batches History */}
          {batches.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 text-xs font-bold text-navy">
                Recent Capture Batches ({batches.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/70 border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-2 px-4">Batch UID</th>
                      <th className="py-2 px-3">Source &amp; File</th>
                      <th className="py-2 px-3">Split Mode</th>
                      <th className="py-2 px-3">Progress</th>
                      <th className="py-2 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {batches.slice(0, 12).map((b) => (
                      <tr key={b.id}>
                        <td className="py-2 px-4 font-mono font-semibold text-navy">{b.batchUid}</td>
                        <td className="py-2 px-3">
                          <div className="font-medium text-slate-900">{b.originalFileName}</div>
                          <div className="text-xs text-slate-500">{b.sourceType} · {b.sourceLabel}</div>
                        </td>
                        <td className="py-2 px-3 font-mono text-xs text-slate-700">{b.splitCount} docs ({b.totalPages}p)</td>
                        <td className="py-2 px-3 font-mono tabular-nums text-xs text-slate-800">
                          {b.indexedCount} / {b.splitCount} indexed
                        </td>
                        <td className="py-2 px-4 text-right font-semibold text-xs text-teal-clinical">
                          {b.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════ TAB 3: RETENTION DISPOSITION & CERTIFICATES ═══════════════════ */}
      {tab === 'disposition' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-navy">{t('wsx.edmsDisposition')}</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Records under Legal Hold are strictly blocked. Permanent binary purge &amp; PHI scrubbing requires two distinct authorized officers and automatically issues an immutable SHA-256 Certificate of Destruction.
              </p>
            </div>
            <button
              type="button"
              disabled={dispScanning || !canApproveDisposition(userRole)}
              onClick={() => void handleDispositionScan()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {dispScanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              Scan Expired Retention Schedules
            </button>
          </div>

          {canApproveDisposition(userRole) && (
            <form onSubmit={handleQueueManualDisposition} className="bg-white border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs items-end">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Record Type</label>
                <select
                  value={dispTargetType}
                  onChange={(e) => {
                    setDispTargetType(e.target.value as 'DOCUMENT' | 'VAULT_FILE');
                    setDispTargetId('');
                  }}
                  className="w-full border border-slate-300 rounded-md px-2 py-1.5 bg-white"
                >
                  <option value="VAULT_FILE">Vault File</option>
                  <option value="DOCUMENT">Structured Record</option>
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Target Record</label>
                <select
                  value={dispTargetId}
                  onChange={(e) => setDispTargetId(e.target.value)}
                  className="w-full border border-slate-300 rounded-md px-2 py-1.5 bg-white"
                >
                  <option value="">Select record…</option>
                  {dispTargetType === 'VAULT_FILE'
                    ? vaultFiles.map((v) => (
                        <option key={v.id} value={v.id} disabled={v.legalHold}>
                          {v.uid} — {v.title} {v.legalHold ? '[LEGAL HOLD]' : ''}
                        </option>
                      ))
                    : documents.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.uid} — {d.title}
                        </option>
                      ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Disposition Basis</label>
                <input
                  value={dispReason}
                  onChange={(e) => setDispReason(e.target.value)}
                  className="w-full border border-slate-300 rounded-md px-2.5 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full px-3 py-1.5 rounded-md bg-navy text-white font-semibold hover:bg-navy-hover cursor-pointer"
                >
                  Queue for 4-Eyes
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Disposition Batch</th>
                  <th className="py-2.5 px-3">Record</th>
                  <th className="py-2.5 px-3">1st Approver</th>
                  <th className="py-2.5 px-3">2nd Approver (Final)</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {dispositions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No disposition requests queued yet.
                    </td>
                  </tr>
                ) : (
                  dispositions.map((req) => {
                    const sameAsFirst =
                      req.status === 'FIRST_APPROVED' &&
                      req.firstApproverEmail.toLowerCase() === userEmail.toLowerCase();
                    return (
                      <tr key={req.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono">
                          <div className="font-bold text-navy">{req.dispositionCode}</div>
                          <div className="text-xs text-slate-500">{req.targetType}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{req.targetTitle}</div>
                          <div className="text-xs font-mono text-slate-500">
                            {req.targetUid} · {req.departmentCode}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs">
                          {req.firstApproverName ? (
                            <>
                              <div className="font-semibold text-slate-800">{req.firstApproverName}</div>
                              <div className="font-mono text-slate-500">{req.firstApprovedAt?.slice(0, 10)}</div>
                            </>
                          ) : (
                            <span className="text-slate-400">Awaiting 1st sign-off</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs">
                          {req.secondApproverName ? (
                            <>
                              <div className="font-semibold text-slate-800">{req.secondApproverName}</div>
                              <div className="font-mono text-slate-500">{req.secondApprovedAt?.slice(0, 10)}</div>
                            </>
                          ) : (
                            <span className="text-slate-400">Awaiting 2nd officer</span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-bold text-xs">
                          <span
                            className={
                              req.status === 'DESTROYED'
                                ? 'text-red-700'
                                : req.status === 'FIRST_APPROVED'
                                  ? 'text-amber-700'
                                  : req.status === 'CANCELLED'
                                    ? 'text-slate-400'
                                    : 'text-navy'
                            }
                          >
                            {req.status.replaceAll('_', ' ')}
                          </span>
                          {req.certificateCode && (
                            <div className="font-mono text-xs font-normal text-slate-500">{req.certificateCode}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          {req.status === 'DESTROYED' ? (
                            <button
                              type="button"
                              onClick={() => void downloadCertificateOfDestructionPdf(req, branding)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              Certificate PDF
                            </button>
                          ) : req.status !== 'CANCELLED' && canApproveDisposition(userRole) ? (
                            <>
                              <button
                                type="button"
                                disabled={dispBusyId === req.id || sameAsFirst}
                                title={sameAsFirst ? '4-Eyes policy requires a different second officer' : undefined}
                                onClick={() => void handleApproveDisposition(req)}
                                className="px-2.5 py-1 rounded-md bg-navy text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                              >
                                {req.status === 'QUEUED' ? 'Approve Step 1' : 'Final Destroy (Step 2)'}
                              </button>
                              <button
                                type="button"
                                disabled={dispBusyId === req.id}
                                onClick={() => void handleCancelDisposition(req)}
                                className="text-xs font-semibold text-slate-500 hover:underline cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : null}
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

      {/* ═══════════════════ TAB 4: ROUTING RULES & SLA ESCALATIONS ═══════════════════ */}
      {tab === 'routing' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-md p-4">
            <div>
              <h2 className="text-sm font-bold text-navy">Event-Driven Document Routing &amp; SLA Escalations</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Automatically route uploads, restrict VIP/tagged charts, flag missing MRNs, and escalate overdue review or contract renewals.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={evalBusy}
                onClick={() => void handleEvaluateSla()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                {evalBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                Run SLA Evaluator
              </button>
              {canManageRoutingRules(userRole) && (
                <button
                  type="button"
                  onClick={() => setShowNewRoute((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-navy bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Routing Rule
                </button>
              )}
            </div>
          </div>

          {showNewRoute && (
            <form onSubmit={handleCreateRoutingRule} className="bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs">
              <div className="font-bold text-navy">Define Automated Document Routing Rule</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input required value={rtName} onChange={(e) => setRtName(e.target.value)} placeholder="Rule Name *" className="sm:col-span-2 border border-slate-300 rounded-md px-2.5 py-1.5" />
                <select value={rtTrigger} onChange={(e) => setRtTrigger(e.target.value as typeof rtTrigger)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  <option value="VAULT_UPLOAD">On Vault Upload</option>
                  <option value="DOCUMENT_CREATED">On Document Created</option>
                  <option value="DOCUMENT_SUBMITTED">On Submitted for Review</option>
                  <option value="CONTRACT_EXPIRING">Contract Expiring</option>
                  <option value="CAPTURE_UNINDEXED">Capture Queue Aging</option>
                </select>
                <select value={rtDept} onChange={(e) => setRtDept(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  <option value="ALL">Any Department</option>
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>{d.code}</option>
                  ))}
                </select>
                <select value={rtCategory} onChange={(e) => setRtCategory(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  <option value="ALL">Any Category</option>
                  {Object.entries(VAULT_CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>{lbl}</option>
                  ))}
                </select>
                <input value={rtTag} onChange={(e) => setRtTag(e.target.value)} placeholder="Match Tag (e.g., VIP)" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
                <select value={rtActionType} onChange={(e) => setRtActionType(e.target.value as typeof rtActionType)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  <option value="CREATE_ESCALATION_TASK">Create Escalation Task</option>
                  <option value="AUTO_RESTRICT">Auto-Restrict VIP ACL</option>
                  <option value="ROUTE_TO_QUEUE">Route to Role Queue</option>
                  <option value="NOTIFY_ROLE">Notify Role</option>
                  <option value="AUTO_TAG">Auto-Tag</option>
                </select>
                <input value={rtActionTarget} onChange={(e) => setRtActionTarget(e.target.value)} placeholder="Target Role (e.g., HIM_OFFICER)" className="border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={rtMissingMrn} onChange={(e) => setRtMissingMrn(e.target.checked)} />
                    <span>Trigger only when MRN is missing</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span>SLA Hours:</span>
                    <input type="number" min={1} max={720} value={rtSla} onChange={(e) => setRtSla(Number(e.target.value))} className="w-20 border border-slate-300 rounded-md px-2 py-1 font-mono" />
                  </label>
                </div>
                <button type="submit" className="px-4 py-1.5 bg-navy text-white font-semibold rounded-md cursor-pointer">
                  Create Rule
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-4 space-y-2.5 min-w-0">
              <div className="text-xs font-bold text-navy">Active Routing Rules ({routingRules.length})</div>
              <div className="divide-y divide-slate-200">
                {routingRules.map((r) => (
                  <div key={r.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">{r.name}</div>
                      <div className="text-xs font-mono text-slate-500 mt-0.5 break-words">
                        {r.triggerEvent} → {r.actionType} ({r.actionTarget}) · SLA {r.slaHours}h
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canManageRoutingRules(userRole)}
                      onClick={() => void handleToggleRoutingRule(r)}
                      className={`px-2 py-0.5 rounded-md border text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-40 ${
                        r.isActive ? 'border-teal-clinical text-teal-clinical' : 'border-slate-300 text-slate-500'
                      }`}
                    >
                      {r.isActive ? 'On' : 'Off'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md overflow-x-auto min-w-0">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-bold text-navy">
                Escalation &amp; Routing Task Queue ({openTasksCount} open)
              </div>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2 px-4">Task / Rule</th>
                    <th className="py-2 px-3">Target</th>
                    <th className="py-2 px-3">Assigned</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {routingTasks.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">
                        No routing tasks yet. Upload a document or click <strong>Run SLA Evaluator</strong>.
                      </td>
                    </tr>
                  ) : (
                    routingTasks.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4">
                          <div className="font-mono text-xs font-bold text-navy">{t.taskCode}</div>
                          <div className="text-xs text-slate-600">{t.ruleName}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-900">{t.targetLabel}</div>
                          <div className="font-mono text-xs text-slate-500">{t.targetType} #{t.targetId}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-700">{t.assignedRole}</td>
                        <td className="py-2.5 px-3 font-bold text-xs">
                          <span
                            className={
                              t.status === 'COMPLETED'
                                ? 'text-teal-clinical'
                                : t.status === 'ESCALATED' || t.isOverdue
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {t.status !== 'COMPLETED' && (
                            <button
                              type="button"
                              onClick={() => void handleCompleteTask(t.id)}
                              className="text-xs font-semibold text-teal-clinical hover:underline cursor-pointer"
                            >
                              Complete
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════ TAB 5: SAVED VIEWS, PER-RESOURCE ACLs & LINKS ═══════════════════ */}
      {tab === 'views-acl-links' && (
        <div className="space-y-6">
          {/* Section A: M-Files Dynamic Saved Metadata Views */}
          <div className="bg-white border border-slate-200 rounded-md p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-navy">Dynamic Saved Metadata Views (M-Files Style)</h2>
                <p className="text-xs text-slate-500">
                  Save live cross-repository metadata queries instead of duplicating files into rigid folder trees.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewView((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Save New View
              </button>
            </div>

            {showNewView && (
              <form onSubmit={handleCreateSavedView} className="border border-slate-200 rounded-md p-3 bg-slate-50/60 space-y-2.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <input required value={vwName} onChange={(e) => setVwName(e.target.value)} placeholder="View Name *" className="border border-slate-300 bg-white rounded-md px-2.5 py-1.5" />
                  <select value={vwEntity} onChange={(e) => setVwEntity(e.target.value as typeof vwEntity)} className="border border-slate-300 bg-white rounded-md px-2 py-1.5">
                    <option value="ALL">All Entities</option>
                    <option value="DOCUMENTS">Clinical/Ops Documents</option>
                    <option value="VAULT_FILES">Vault Binary Files</option>
                    <option value="POLICIES">Policies &amp; SOPs</option>
                  </select>
                  <select value={vwDept} onChange={(e) => setVwDept(e.target.value)} className="border border-slate-300 bg-white rounded-md px-2 py-1.5">
                    <option value="">Any Department</option>
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>{d.code}</option>
                    ))}
                  </select>
                  <input value={vwStatus} onChange={(e) => setVwStatus(e.target.value)} placeholder="Status (e.g., FINALIZED)" className="border border-slate-300 bg-white rounded-md px-2.5 py-1.5 font-mono" />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input value={vwQuery} onChange={(e) => setVwQuery(e.target.value)} placeholder="Keyword filter" className="flex-1 min-w-[160px] border border-slate-300 bg-white rounded-md px-2.5 py-1.5" />
                  <input value={vwTag} onChange={(e) => setVwTag(e.target.value)} placeholder="Tag (e.g., vip)" className="w-32 border border-slate-300 bg-white rounded-md px-2.5 py-1.5 font-mono" />
                  <input type="number" min={1} max={365} value={vwExpiringDays} onChange={(e) => setVwExpiringDays(e.target.value)} placeholder="Expiring ≤ days" className="w-36 border border-slate-300 bg-white rounded-md px-2.5 py-1.5 font-mono" />
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={vwLegalHold} onChange={(e) => setVwLegalHold(e.target.checked)} />
                    <span>Legal Hold Only</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={vwCosign} onChange={(e) => setVwCosign(e.target.checked)} />
                    <span>Pending Co-Sign</span>
                  </label>
                  <button type="submit" className="px-3.5 py-1.5 bg-navy text-white font-semibold rounded-md cursor-pointer">
                    Save View
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {savedViews.map((v) => (
                <div key={v.id} className="border border-slate-200 rounded-md p-3 flex flex-col justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-navy">{v.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{v.description || `${v.entityType} dynamic filter`}</div>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={runningViewId === v.id}
                      onClick={() => void handleRunSavedView(v.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-teal-clinical hover:underline cursor-pointer"
                    >
                      {runningViewId === v.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                      Run Live Query
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSavedView(v.id)}
                      className="text-xs text-slate-400 hover:text-red-700 cursor-pointer"
                      title="Delete saved view"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {activeViewResult && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-bold text-navy flex items-center justify-between gap-2">
                  <span>
                    View Results: {activeViewResult.view.name} ({activeViewResult.results.length} matching records)
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleExportSavedViewCsv}
                      disabled={activeViewResult.results.length === 0}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-teal-clinical hover:underline disabled:opacity-40 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      Export CSV
                    </button>
                    <button type="button" onClick={() => setActiveViewResult(null)} className="text-xs text-slate-500 hover:underline cursor-pointer">
                      Close
                    </button>
                  </div>
                </div>
                <div className="divide-y divide-slate-200 max-h-60 overflow-y-auto text-xs">
                  {activeViewResult.results.length === 0 ? (
                    <div className="py-6 text-center text-slate-500">No records match this dynamic view right now.</div>
                  ) : (
                    activeViewResult.results.map((item) => (
                      <div key={`${item.sourceType}-${item.id}`} className="px-3 py-2 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs text-navy font-semibold">{item.uidOrCode}</span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="font-medium text-slate-900">{item.title}</span>
                          <span className="ml-2 text-xs text-slate-500">
                            {item.sourceType} · {item.departmentCode} · {item.status}
                          </span>
                        </div>
                        {item.sourceType === 'DOCUMENT' && (
                          <button
                            type="button"
                            onClick={() => onOpenDocument(item.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-navy hover:underline cursor-pointer"
                          >
                            Open <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Section B & C: Per-Resource ACLs & Cross-Document Links */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Per-Resource ACL Manager */}
            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0">
              <div>
                <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-navy shrink-0" />
                  Per-Document &amp; VIP Break-Glass ACLs
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Override role defaults on specific records with explicit DENY, time-limited grants, or VIP restricted mode.
                </p>
              </div>

              {canManageResourceAcls(userRole) && (
                <form onSubmit={handleGrantAcl} className="space-y-2 text-xs border-b border-slate-200 pb-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={aclResType}
                      onChange={(e) => {
                        setAclResType(e.target.value as typeof aclResType);
                        setAclResId('');
                      }}
                      className="border border-slate-300 rounded-md px-2 py-1.5 bg-white"
                    >
                      <option value="DOCUMENT">Structured Document</option>
                      <option value="VAULT_FILE">Vault File</option>
                      <option value="BINDER">DMS Binder</option>
                    </select>
                    <select value={aclResId} onChange={(e) => setAclResId(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                      <option value="">Choose record…</option>
                      {aclResType === 'DOCUMENT'
                        ? documents.map((d) => (
                            <option key={d.id} value={d.id}>{d.uid} — {d.title}</option>
                          ))
                        : aclResType === 'VAULT_FILE'
                          ? vaultFiles.map((v) => (
                              <option key={v.id} value={v.id}>{v.uid} — {v.title}</option>
                            ))
                          : binders.map((b) => (
                              <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                            ))}
                    </select>
                    <select value={aclGranteeType} onChange={(e) => setAclGranteeType(e.target.value as typeof aclGranteeType)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                      <option value="USER_EMAIL">Specific User Email</option>
                      <option value="ROLE">Staff Role</option>
                    </select>
                    <input value={aclGranteeVal} onChange={(e) => setAclGranteeVal(e.target.value)} placeholder={aclGranteeType === 'ROLE' ? 'e.g., NURSE' : 'user@hospital.org'} className="border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
                    <select value={aclPerm} onChange={(e) => setAclPerm(e.target.value as typeof aclPerm)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                      <option value="DENY">DENY (Block Access)</option>
                      <option value="VIEW">VIEW (Allow Read)</option>
                      <option value="EDIT">EDIT (Allow Modify)</option>
                      <option value="ADMIN">ADMIN (Full Control)</option>
                    </select>
                    <input type="number" min={1} max={365} value={aclExpiryDays} onChange={(e) => setAclExpiryDays(e.target.value)} placeholder="Expires in days (optional)" className="border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-amber-800">
                      <input type="checkbox" checked={aclVip} onChange={(e) => setAclVip(e.target.checked)} />
                      <span>VIP Restricted Mode (allowlist only)</span>
                    </label>
                    <button type="submit" className="px-3 py-1.5 bg-navy text-white font-semibold rounded-md cursor-pointer">
                      Apply ACL
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-200 max-h-64 overflow-y-auto text-xs">
                {acls.length === 0 ? (
                  <div className="py-6 text-center text-slate-500">No custom per-record ACL rules active.</div>
                ) : (
                  acls.map((a) => (
                    <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-mono text-xs font-bold text-navy">
                          {a.resourceType} #{a.resourceId} ·{' '}
                          <span className={a.permission === 'DENY' ? 'text-red-700' : 'text-teal-clinical'}>
                            {a.permission}
                          </span>
                          {a.isRestrictedMode ? ' · VIP' : ''}
                        </div>
                        <div className="text-xs text-slate-600">
                          {a.granteeType}: <span className="font-mono">{a.granteeValue}</span>
                          {a.expiresAt ? ` · Exp ${a.expiresAt.slice(0, 10)}` : ''}
                        </div>
                      </div>
                      {canManageResourceAcls(userRole) && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeAcl(a.id)}
                          className="text-xs text-red-700 hover:underline cursor-pointer"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Cross-Document Relationship Graph */}
            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0">
              <div>
                <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-navy shrink-0" />
                  Cross-Document Relationship Links
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Explicitly link surgical consents to operative notes, external lab scans to clinical charts, or superseded policies.
                </p>
              </div>

              <form onSubmit={handleCreateLink} className="space-y-2 text-xs border-b border-slate-200 pb-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select value={lnkSrcType} onChange={(e) => {setLnkSrcType(e.target.value as 'DOCUMENT' | 'VAULT_FILE'); setLnkSrcId('');}} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                    <option value="DOCUMENT">Source: Document</option>
                    <option value="VAULT_FILE">Source: Vault File</option>
                  </select>
                  <select value={lnkSrcId} onChange={(e) => setLnkSrcId(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                    <option value="">Select source…</option>
                    {lnkSrcType === 'DOCUMENT'
                      ? documents.map((d) => <option key={d.id} value={d.id}>{d.uid} — {d.title}</option>)
                      : vaultFiles.map((v) => <option key={v.id} value={v.id}>{v.uid} — {v.title}</option>)}
                  </select>
                  <select value={lnkRel} onChange={(e) => setLnkRel(e.target.value as typeof lnkRel)} className="sm:col-span-2 border border-slate-300 rounded-md px-2 py-1.5 bg-white font-semibold text-navy">
                    <option value="CONSENT_FOR">CONSENT FOR</option>
                    <option value="SUPPORTS">SUPPORTS</option>
                    <option value="REFERS_TO">REFERS TO</option>
                    <option value="SUPERSEDES">SUPERSEDES</option>
                    <option value="ATTACHMENT_OF">ATTACHMENT OF</option>
                    <option value="COUNTER_REFERRAL">COUNTER REFERRAL</option>
                  </select>
                  <select value={lnkTgtType} onChange={(e) => {setLnkTgtType(e.target.value as 'DOCUMENT' | 'VAULT_FILE'); setLnkTgtId('');}} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                    <option value="VAULT_FILE">Target: Vault File</option>
                    <option value="DOCUMENT">Target: Document</option>
                  </select>
                  <select value={lnkTgtId} onChange={(e) => setLnkTgtId(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                    <option value="">Select target…</option>
                    {lnkTgtType === 'DOCUMENT'
                      ? documents.map((d) => <option key={d.id} value={d.id}>{d.uid} — {d.title}</option>)
                      : vaultFiles.map((v) => <option key={v.id} value={v.id}>{v.uid} — {v.title}</option>)}
                  </select>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input value={lnkNotes} onChange={(e) => setLnkNotes(e.target.value)} placeholder="Relationship note (optional)" className="flex-1 min-w-[160px] border border-slate-300 rounded-md px-2.5 py-1.5" />
                  <button type="submit" className="px-3 py-1.5 bg-navy text-white font-semibold rounded-md cursor-pointer">
                    Link
                  </button>
                </div>
              </form>

              <div className="divide-y divide-slate-200 max-h-64 overflow-y-auto text-xs">
                {links.length === 0 ? (
                  <div className="py-6 text-center text-slate-500">No cross-document links defined yet.</div>
                ) : (
                  links.map((l) => (
                    <div key={l.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          <span className="font-mono text-navy">{l.sourceUid || `#${l.sourceId}`}</span>
                          <span className="mx-1.5 text-teal-clinical font-bold">→ {l.relationType.replaceAll('_', ' ')} →</span>
                          <span className="font-mono text-navy">{l.targetUid || `#${l.targetId}`}</span>
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {l.sourceTitle || l.sourceType} / {l.targetTitle || l.targetType}
                          {l.notes ? ` · ${l.notes}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteLink(l.id)}
                        className="text-xs text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════ TAB 6: X.509 PKI SIGNING & VERIFIER ═══════════════════ */}
      {tab === 'pki' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Hospital X.509 CA Certificate Info */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-slate-700" />
                  Hospital X.509 Root CA
                </h2>
                <p className="text-xs text-slate-500">RSA-2048 · SHA-256 Cryptographic PDF Signing</p>
              </div>
              {pkiCert && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDownloadCaPem}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-navy text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    .PEM
                  </button>
                  {(userRole.toUpperCase() === 'ADMIN' || userRole.toUpperCase() === 'EXECUTIVE') && (
                    <button
                      type="button"
                      disabled={pkiRotating}
                      onClick={() => void handleRotateHospitalCa()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-amber-300 text-xs font-semibold text-amber-800 hover:bg-amber-50 cursor-pointer"
                      title="Rotate Hospital X.509 CA Key (historical certs remain trusted for verification)"
                    >
                      <RefreshCw className={`w-3 h-3 ${pkiRotating ? 'animate-spin' : ''}`} />
                      Rotate CA
                    </button>
                  )}
                </div>
              )}
            </div>

            {pkiCert ? (
              <dl className="text-xs space-y-2">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Common Name</dt>
                  <dd className="font-semibold text-slate-900">{pkiCert.commonName}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Serial Number</dt>
                  <dd className="font-mono text-xs text-slate-800 break-all">{pkiCert.serialNumber}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">SHA-256 Fingerprint</dt>
                  <dd className="font-mono text-xs text-slate-700 break-all">{pkiCert.fingerprintSha256}</dd>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-slate-500">Valid From</dt>
                    <dd className="font-mono text-xs text-slate-800">{(pkiCert.validFrom || '').slice(0, 10)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-slate-500">Valid Until</dt>
                    <dd className="font-mono text-xs text-slate-800">{(pkiCert.validUntil || '').slice(0, 10)}</dd>
                  </div>
                </div>
              </dl>
            ) : (
              <div className="py-6 text-xs text-slate-500">Loading Hospital X.509 CA certificate…</div>
            )}

            {/* Sign Structured Document */}
            <form onSubmit={handlePkiSignDocument} className="border-t border-slate-200 pt-3 space-y-2.5 text-xs">
              <div className="font-bold text-navy">Cryptographically Sign Clinical/Ops Record</div>
              <select
                value={pkiDocId}
                onChange={(e) => setPkiDocId(e.target.value)}
                className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
              >
                <option value="">Choose document to X.509 sign…</option>
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.uid} — {d.title} ({d.status})
                  </option>
                ))}
              </select>
              <input
                value={pkiReason}
                onChange={(e) => setPkiReason(e.target.value)}
                placeholder="Attestation reason"
                className="w-full border border-slate-300 rounded-md px-2.5 py-1.5"
              />
              <button
                type="submit"
                disabled={pkiSigning || !pkiDocId || !canSignPki(userRole)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-white font-semibold hover:bg-navy-hover disabled:opacity-45 cursor-pointer"
              >
                {pkiSigning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileKey2 className="w-3.5 h-3.5" />}
                Sign &amp; Download X.509 Sealed PDF
              </button>
              <p className="text-xs text-slate-500">
                To X.509 sign external Vault PDFs, open any Vault file in <strong>PDF Studio → Versions &amp; PKI</strong>.
              </p>
            </form>
          </div>

          {/* Cryptographic PDF Verifier */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-4 space-y-4 min-w-0">
            <div className="border-b border-slate-200 pb-3">
              <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-navy shrink-0" />
                Verify Signed PDF Signature &amp; Tamper Check
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload any PDF issued by OPES CDMS to cryptographically validate the embedded RSA-2048-SHA256 signature and confirm the bytes have not been altered since signing.
              </p>
            </div>

            <div className="border border-dashed border-slate-300 rounded-md p-4 sm:p-6 text-center bg-slate-50/70 space-y-2">
              <Upload className="w-6 h-6 text-navy mx-auto" />
              <div className="text-xs font-semibold text-slate-800">
                Upload a PKI-Signed PDF to Verify Cryptographic Integrity
              </div>
              <input
                ref={verifyInputRef}
                type="file"
                accept="application/pdf"
                disabled={pkiVerifying}
                onChange={(e) => void handleVerifyUploadedPdf(e.target.files?.[0] ?? null)}
                className="text-xs mx-auto block w-full max-w-xs"
              />
              {pkiVerifying && (
                <div className="inline-flex items-center gap-1.5 text-xs text-navy font-semibold">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Verifying RSA-2048-SHA256 signature &amp; X.509 certificate chain…
                </div>
              )}
            </div>

            {pkiVerifyReport && (
              <div
                className={`border rounded-md p-4 space-y-2.5 text-xs ${
                  pkiVerifyReport.valid && pkiVerifyReport.trustedByHospitalCa
                    ? 'border-emerald-300 bg-emerald-50/50'
                    : 'border-red-300 bg-red-50/50'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {pkiVerifyReport.valid && pkiVerifyReport.trustedByHospitalCa ? (
                    <CheckCircle2 className="w-4 h-4 text-slate-700" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-slate-700" />
                  )}
                  <span
                    className={
                      pkiVerifyReport.valid && pkiVerifyReport.trustedByHospitalCa
                        ? 'text-teal-clinical'
                        : 'text-red-700'
                    }
                  >
                    {pkiVerifyReport.valid && pkiVerifyReport.trustedByHospitalCa
                      ? 'VALID CRYPTOGRAPHIC SIGNATURE — TRUSTED HOSPITAL CA'
                      : 'VERIFICATION FAILED OR UNSIGNED DOCUMENT'}
                  </span>
                </div>
                <p className="text-slate-700">{pkiVerifyReport.reason}</p>
                {pkiVerifyReport.details && (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/80 text-xs">
                    <div>
                      <dt className="text-slate-500">Signed By</dt>
                      <dd className="font-semibold text-slate-900">
                        {pkiVerifyReport.details.signerName ?? '—'} ({pkiVerifyReport.details.signerEmail ?? '—'})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Signed Timestamp</dt>
                      <dd className="font-mono text-slate-800">{pkiVerifyReport.details.signedAt ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Protocol &amp; Content Integrity</dt>
                      <dd className="font-mono text-slate-800">
                        {pkiVerifyReport.details.protocolVersion ?? 'OPES-PKI-V2'} ·{' '}
                        <span className={pkiVerifyReport.contentIntegrityValid === false ? 'text-red-700 font-bold' : 'text-teal-clinical font-bold'}>
                          {pkiVerifyReport.contentIntegrityValid === false ? 'TAMPERED' : 'INTACT'}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Certificate Serial</dt>
                      <dd className="font-mono text-slate-800 break-all">{pkiVerifyReport.details.certificateSerial ?? '—'}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-slate-500">Attestation Reason</dt>
                      <dd className="text-slate-800">{pkiVerifyReport.details.signReason ?? pkiVerifyReport.details.reason ?? '—'}</dd>
                    </div>
                  </dl>
                )}
              </div>
            )}

            {/* Hospital X.509 CA Certificate Rotation History */}
            <div className="border-t border-slate-200 pt-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-navy">
                    Hospital X.509 CA Trust Chain ({pkiCertHistory.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Active signing authority plus archived historical CAs retained so previously signed records verify indefinitely.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={exportingAuditPack !== null}
                    onClick={() => void handleExportAuditPack('json')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-navy text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    {exportingAuditPack === 'json' ? 'Exporting…' : 'Audit Pack (JSON)'}
                  </button>
                  <button
                    type="button"
                    disabled={exportingAuditPack !== null}
                    onClick={() => void handleExportAuditPack('csv')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    {exportingAuditPack === 'csv' ? 'Exporting…' : 'Audit Pack (CSV)'}
                  </button>
                </div>
              </div>

              {pkiCertHistory.length > 0 && (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-md text-xs max-h-52 overflow-y-auto">
                  {pkiCertHistory.map((cert) => (
                    <div key={cert.id} className="px-3 py-2 flex items-center justify-between gap-2 bg-white">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 truncate">{cert.commonName}</span>
                          <span
                            className={`text-xs font-bold ${
                              cert.isActive ? 'text-teal-clinical' : 'text-slate-500'
                            }`}
                          >
                            {cert.isActive ? 'ACTIVE CA' : 'ARCHIVED TRUST'}
                          </span>
                        </div>
                        <div className="font-mono text-xs text-slate-500 truncate">
                          Serial {cert.serialNumber.slice(0, 18)} · Valid {cert.validFrom.slice(0, 10)} → {cert.validUntil.slice(0, 10)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadSpecificCaPem(cert)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 text-xs font-semibold text-navy hover:bg-slate-50 shrink-0 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        .PEM
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
