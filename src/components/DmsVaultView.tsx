import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {jsPDF} from 'jspdf';
import {
  Archive,
  BookOpenCheck,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileKey2,
  FileSearch,
  FileText,
  FolderKanban,
  FolderPlus,
  HardDriveUpload,
  Layers,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  Scissors,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ScanText,
  Tag,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {PdfStudioModal} from './PdfStudioModal.tsx';
import {DynamicWatermark} from './DynamicWatermark.tsx';
import {authFetch} from '../lib/firebase.ts';
import {downloadBase64Pdf} from '../lib/dms-certificates-pdf.ts';
import {HighlightText} from '../lib/search-utils.tsx';
import type {
  BulkVaultActionResult,
  BulkVaultActionType,
  Department,
  DmsBinder,
  DmsBinderItem,
  DmsSearchHit,
  DocumentAclRecord,
  DocumentInstance,
  DocumentLinkRecord,
  HospitalBranding,
  PolicyDocument,
  RetentionLedgerItem,
  RoiReleaseRecord,
  VaultFileRecord,
} from '../shared/types.ts';
import {
  BINDER_TYPE_LABELS,
  POLICY_CATEGORY_LABELS,
  VAULT_CATEGORY_LABELS,
} from '../shared/types.ts';
import {
  canApproveDisposition,
  canForceCheckIn,
  canManageLegalHold,
  canManagePolicies,
  canManageRoiRelease,
  canSignPki,
} from '../shared/permissions.ts';

export type DmsTabId = 'vault' | 'binders' | 'policies' | 'retention' | 'search-roi';

interface DmsVaultViewProps {
  initialTab?: DmsTabId;
  departments: Department[];
  documents: DocumentInstance[];
  branding: HospitalBranding;
  userEmail: string;
  userName?: string;
  userRole: string;
  onOpenDocument: (docId: number) => void;
  onOpenOcrScanner?: () => void;
  onToast: (msg: string) => void;
  onNotificationsChanged?: () => void;
}

const PHI_REDACT_OPTIONS = [
  {key: 'patient_name', label: 'Patient Name'},
  {key: 'patient_mrn', label: 'MRN / Encounter ID'},
  {key: 'patient_dob', label: 'Date of Birth'},
  {key: 'phone', label: 'Phone Numbers'},
  {key: 'email', label: 'Email Addresses'},
  {key: 'address', label: 'Home Address'},
  {key: 'id_number', label: 'SSN / National / Insurance ID'},
  {key: 'signatures', label: 'Signatures'},
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

export function DmsVaultView({
  initialTab = 'vault',
  departments,
  documents,
  branding,
  userEmail,
  userName,
  userRole,
  onOpenDocument,
  onOpenOcrScanner,
  onToast,
  onNotificationsChanged,
}: DmsVaultViewProps) {
  const {t} = useLanguage();
  const [tab, setTab] = useState<DmsTabId>(initialTab);
  const [loading, setLoading] = useState(false);

  // 1. Vault Files & OCR
  const [vaultFiles, setVaultFiles] = useState<VaultFileRecord[]>([]);
  const [vaultQuery, setVaultQuery] = useState('');
  const [vaultCatFilter, setVaultCatFilter] = useState('ALL');
  const [selectedVaultFile, setSelectedVaultFile] = useState<VaultFileRecord | null>(null);
  const [studioFile, setStudioFile] = useState<VaultFileRecord | null>(null);
  const [selectedVaultIds, setSelectedVaultIds] = useState<number[]>([]);
  const [bulkPanel, setBulkPanel] = useState<'NONE' | 'TAG' | 'HOLD' | 'ROUTE'>('NONE');
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [bulkHoldReason, setBulkHoldReason] = useState('');
  const [bulkRouteRole, setBulkRouteRole] = useState('ADMIN');
  const [bulkRouteSla, setBulkRouteSla] = useState(24);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [mergingPdfs, setMergingPdfs] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);

  const selectedPdfIds = useMemo(() => {
    const pdfSet = new Set(
      vaultFiles.filter((vf) => vf.mimeType === 'application/pdf').map((vf) => vf.id),
    );
    return selectedVaultIds.filter((id) => pdfSet.has(id));
  }, [vaultFiles, selectedVaultIds]);

  const handleRunBulkVaultAction = async (action: BulkVaultActionType) => {
    if (selectedVaultIds.length === 0) return;
    if (action === 'ADD_TAGS') {
      const parsedTags = bulkTagInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      if (parsedTags.length === 0) {
        onToast('Enter at least one comma-separated tag to apply.');
        return;
      }
    }
    setBulkBusy(true);
    try {
      const res = await authFetch('/api/v1/dms/vault/bulk', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          vaultFileIds: selectedVaultIds,
          action,
          tags:
            action === 'ADD_TAGS'
              ? bulkTagInput
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean)
              : undefined,
          reason:
            action === 'SET_LEGAL_HOLD' || action === 'RELEASE_LEGAL_HOLD'
              ? bulkHoldReason.trim() || undefined
              : undefined,
          targetRole: action === 'ROUTE_TO_ROLE' ? bulkRouteRole : undefined,
          slaHours: action === 'ROUTE_TO_ROLE' ? bulkRouteSla : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        result?: BulkVaultActionResult;
        error?: string;
      };
      if (!res.ok || !data.result) {
        onToast(data.error || 'Bulk Vault action failed.');
        return;
      }
      const r = data.result;
      const skippedNote =
        r.skippedIds.length > 0 ? ` (${r.skippedIds.length} skipped by ACL/department policy)` : '';
      if (action === 'ADD_TAGS') {
        onToast(`Applied tags to ${r.updatedIds.length} Vault file(s)${skippedNote}.`);
        setBulkTagInput('');
      } else if (action === 'SET_LEGAL_HOLD') {
        onToast(`Placed Legal Hold on ${r.updatedIds.length} Vault file(s)${skippedNote}.`);
        setBulkHoldReason('');
      } else if (action === 'RELEASE_LEGAL_HOLD') {
        onToast(`Released Legal Hold on ${r.updatedIds.length} Vault file(s)${skippedNote}.`);
        setBulkHoldReason('');
      } else if (action === 'ROUTE_TO_ROLE') {
        onToast(
          `Routed ${r.createdTaskCount} Vault file(s) to ${bulkRouteRole} (${bulkRouteSla}h SLA)${skippedNote}.`,
        );
      }
      setBulkPanel('NONE');
      setSelectedVaultIds([]);
      await Promise.all([loadVault(), loadRetention()]);
      onNotificationsChanged?.();
    } finally {
      setBulkBusy(false);
    }
  };
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState('AUTO');
  const [uploadDept, setUploadDept] = useState('ADMIN');
  const [uploadMrn, setUploadMrn] = useState('');
  const [uploadPatientName, setUploadPatientName] = useState('');
  const [uploadVendor, setUploadVendor] = useState('');
  const [uploadTags, setUploadTags] = useState('');
  const [uploadRetention, setUploadRetention] = useState(7);
  const [uploadRunOcr, setUploadRunOcr] = useState(true);
  const [uploadBinderId, setUploadBinderId] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [ocrBusyId, setOcrBusyId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Inline Vault Inspector preview + Enterprise DMS context
  const [showInlinePreview, setShowInlinePreview] = useState(false);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [vaultPkiBusy, setVaultPkiBusy] = useState(false);
  const [vaultDispBusy, setVaultDispBusy] = useState(false);
  const [vaultFileLinks, setVaultFileLinks] = useState<DocumentLinkRecord[]>([]);
  const [vaultFileAcls, setVaultFileAcls] = useState<DocumentAclRecord[]>([]);

  useEffect(() => {
    setShowInlinePreview(false);
    setPreviewBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (!selectedVaultFile) {
      setVaultFileLinks([]);
      setVaultFileAcls([]);
      return;
    }
    let cancelled = false;
    void Promise.all([
      authFetch(`/api/v1/dms/links?sourceType=VAULT_FILE&sourceId=${selectedVaultFile.id}`),
      authFetch(`/api/v1/dms/acls?resourceType=VAULT_FILE&resourceId=${selectedVaultFile.id}`),
    ])
      .then(async ([lRes, aRes]) => {
        if (cancelled) return;
        if (lRes.ok) {
          const d = (await lRes.json()) as {links?: DocumentLinkRecord[]};
          setVaultFileLinks(d.links ?? []);
        }
        if (aRes.ok) {
          const d = (await aRes.json()) as {acls?: DocumentAclRecord[]};
          setVaultFileAcls(d.acls ?? []);
        }
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, [selectedVaultFile?.id]);

  useEffect(() => {
    return () => {
      if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    };
  }, [previewBlobUrl]);

  const handleToggleInlinePreview = async (vf: VaultFileRecord) => {
    if (showInlinePreview) {
      setShowInlinePreview(false);
      return;
    }
    setShowInlinePreview(true);
    if (previewBlobUrl) return;
    setPreviewLoading(true);
    try {
      const res = await authFetch(`/api/v1/dms/vault/${vf.id}/download?inline=1`);
      if (!res.ok) {
        onToast('Unable to render inline file preview.');
        setShowInlinePreview(false);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setPreviewBlobUrl(url);
    } catch {
      onToast('Could not load file preview.');
      setShowInlinePreview(false);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleQuickPkiSignVault = async (vf: VaultFileRecord) => {
    setVaultPkiBusy(true);
    try {
      const res = await authFetch(`/api/v1/dms/pki/sign-vault/${vf.id}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({reason: `Hospital Vault Seal — ${vf.uid}`}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        signedPdfBase64?: string;
        pkiMeta?: {certificateSerial: string};
        error?: string;
      };
      if (!res.ok || !data.signedPdfBase64) {
        onToast(data.error ?? 'X.509 PKI signing failed.');
        return;
      }
      downloadBase64Pdf(data.signedPdfBase64, `${vf.uid}-PKI-SIGNED.pdf`);
      onToast(`Signed ${vf.uid} with X.509 Hospital PKI (new PDF version saved).`);
      void loadVault();
    } finally {
      setVaultPkiBusy(false);
    }
  };

  const handleQuickDispositionVault = async (vf: VaultFileRecord) => {
    setVaultDispBusy(true);
    try {
      const res = await authFetch('/api/v1/dms/disposition', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          targetType: 'VAULT_FILE',
          targetId: vf.id,
          reason: `Scheduled retention disposition for ${vf.uid}`,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {error?: string};
      if (!res.ok) {
        onToast(data.error ?? 'Unable to queue 4-Eyes disposition.');
        return;
      }
      onToast(`${vf.uid} queued for 4-Eyes Disposition approval.`);
    } finally {
      setVaultDispBusy(false);
    }
  };

  // 2. Binders
  const [binders, setBinders] = useState<DmsBinder[]>([]);
  const [activeBinderId, setActiveBinderId] = useState<number | null>(null);
  const [binderItems, setBinderItems] = useState<DmsBinderItem[]>([]);
  const [showCreateBinder, setShowCreateBinder] = useState(false);
  const [newBinderName, setNewBinderName] = useState('');
  const [newBinderType, setNewBinderType] = useState('ACCREDITATION');
  const [newBinderDept, setNewBinderDept] = useState('ADMIN');
  const [newBinderMrn, setNewBinderMrn] = useState('');
  const [newBinderDesc, setNewBinderDesc] = useState('');
  const [linkItemType, setLinkItemType] = useState<'DOCUMENT' | 'VAULT_FILE' | 'POLICY'>('DOCUMENT');
  const [linkItemId, setLinkItemId] = useState('');

  // 3. Policies & SOPs
  const [policies, setPolicies] = useState<PolicyDocument[]>([]);
  const [activePolicy, setActivePolicy] = useState<PolicyDocument | null>(null);
  const [attestNote, setAttestNote] = useState('');
  const [attesting, setAttesting] = useState(false);
  const [showCreatePolicy, setShowCreatePolicy] = useState(false);
  const [polCode, setPolCode] = useState('');
  const [polTitle, setPolTitle] = useState('');
  const [polCategory, setPolCategory] = useState('CLINICAL_SOP');
  const [polDept, setPolDept] = useState('ADMIN');
  const [polVersion, setPolVersion] = useState('1.0');
  const [polReviewDate, setPolReviewDate] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [polSummary, setPolSummary] = useState('');
  const [polBody, setPolBody] = useState('');
  const [polMandatory, setPolMandatory] = useState(true);

  // 4. Retention & Legal Holds
  const [retentionItems, setRetentionItems] = useState<RetentionLedgerItem[]>([]);
  const [retentionFilter, setRetentionFilter] = useState<
    'ALL' | 'LEGAL_HOLD' | 'DUE_SOON' | 'EXPIRED' | 'ARCHIVED'
  >('ALL');
  const [holdTarget, setHoldTarget] = useState<RetentionLedgerItem | null>(null);
  const [holdReason, setHoldReason] = useState('');
  const [holdBusy, setHoldBusy] = useState(false);

  // 5. Deep Search & ROI PHI Redaction
  const [deepQuery, setDeepQuery] = useState('');
  const [deepHits, setDeepHits] = useState<DmsSearchHit[]>([]);
  const [searchingDeep, setSearchingDeep] = useState(false);

  const [roiSourceType, setRoiSourceType] = useState<'DOCUMENT' | 'VAULT_FILE'>('DOCUMENT');
  const [roiSourceId, setRoiSourceId] = useState('');
  const [roiRecipientName, setRoiRecipientName] = useState('');
  const [roiRecipientOrg, setRoiRecipientOrg] = useState('');
  const [roiPurpose, setRoiPurpose] = useState('LEGAL');
  const [roiFields, setRoiFields] = useState<string[]>([
    'patient_name',
    'patient_mrn',
    'patient_dob',
    'phone',
    'signatures',
  ]);
  const [roiCustomKeywords, setRoiCustomKeywords] = useState('');
  const [roiPreview, setRoiPreview] = useState<{
    sourceUid: string;
    sourceTitle: string;
    redactionCount: number;
    redactedText: string;
    contentHash: string;
  } | null>(null);
  const [roiBusy, setRoiBusy] = useState(false);
  const [roiReleases, setRoiReleases] = useState<RoiReleaseRecord[]>([]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const vaultAbortRef = useRef<AbortController | null>(null);
  const deepAbortRef = useRef<AbortController | null>(null);
  const [searchingVault, setSearchingVault] = useState(false);
  const [deepTookMs, setDeepTookMs] = useState<number | null>(null);
  const [deepEngine, setDeepEngine] = useState<string | null>(null);

  const loadVault = useCallback(async () => {
    vaultAbortRef.current?.abort();
    const controller = new AbortController();
    vaultAbortRef.current = controller;
    setSearchingVault(true);
    try {
      const params = new URLSearchParams();
      if (vaultCatFilter !== 'ALL') params.set('category', vaultCatFilter);
      if (vaultQuery.trim()) params.set('q', vaultQuery.trim());
      const res = await authFetch(`/api/v1/dms/vault?${params.toString()}`, {
        signal: controller.signal,
      });
      if (res.ok && !controller.signal.aborted) {
        const data = (await res.json()) as {files: VaultFileRecord[]};
        setVaultFiles(data.files ?? []);
      }
    } catch {
      // ignore abort
    } finally {
      if (!controller.signal.aborted) setSearchingVault(false);
    }
  }, [vaultCatFilter, vaultQuery]);

  const loadBinders = useCallback(async () => {
    const res = await authFetch('/api/v1/dms/binders');
    if (res.ok) {
      const data = (await res.json()) as {binders: DmsBinder[]};
      const list = data.binders ?? [];
      setBinders(list);
      if (list.length > 0 && activeBinderId === null) {
        setActiveBinderId(list[0].id);
      }
    }
  }, [activeBinderId]);

  const loadBinderItems = useCallback(async (binderId: number) => {
    const res = await authFetch(`/api/v1/dms/binders/${binderId}/items`);
    if (res.ok) {
      const data = (await res.json()) as {items: DmsBinderItem[]};
      setBinderItems(data.items ?? []);
    }
  }, []);

  const loadPolicies = useCallback(async () => {
    const res = await authFetch('/api/v1/dms/policies');
    if (res.ok) {
      const data = (await res.json()) as {policies: PolicyDocument[]};
      const list = data.policies ?? [];
      setPolicies(list);
      setActivePolicy((prev) => (prev ? list.find((p) => p.id === prev.id) ?? list[0] ?? null : list[0] ?? null));
    }
  }, []);

  const loadRetention = useCallback(async () => {
    const res = await authFetch('/api/v1/dms/retention');
    if (res.ok) {
      const data = (await res.json()) as {items: RetentionLedgerItem[]};
      setRetentionItems(data.items ?? []);
    }
  }, []);

  const loadRoiReleases = useCallback(async () => {
    const res = await authFetch('/api/v1/dms/roi');
    if (res.ok) {
      const data = (await res.json()) as {releases: RoiReleaseRecord[]};
      setRoiReleases(data.releases ?? []);
    }
  }, []);

  const refreshActiveTab = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadBinders(), loadPolicies(), loadRetention(), loadRoiReleases()]);
    } finally {
      setLoading(false);
    }
  }, [loadBinders, loadPolicies, loadRetention, loadRoiReleases]);

  useEffect(() => {
    void refreshActiveTab();
  }, [refreshActiveTab]);

  // Live debounced abortable AJAX for File Vault search & category filter
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadVault();
    }, vaultQuery.trim() ? 150 : 0);
    return () => {
      window.clearTimeout(timer);
      vaultAbortRef.current?.abort();
    };
  }, [loadVault, vaultQuery]);

  useEffect(() => {
    if (activeBinderId) {
      void loadBinderItems(activeBinderId);
    }
  }, [activeBinderId, loadBinderItems]);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      onToast('Choose a PDF, PNG, JPEG, or WebP file first.');
      return;
    }
    if (uploadFile.size > 8 * 1024 * 1024) {
      onToast('File exceeds the 8 MB upload limit.');
      return;
    }
    setUploading(true);
    try {
      const base64 = await readFileAsBase64(uploadFile);
      const res = await authFetch('/api/v1/dms/vault', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          title: uploadTitle.trim() || uploadFile.name,
          fileName: uploadFile.name,
          mimeType: uploadFile.type || 'application/pdf',
          fileDataBase64: base64,
          category: uploadCategory,
          departmentCode: uploadDept,
          patientMrn: uploadMrn.trim(),
          patientName: uploadPatientName.trim(),
          vendorName: uploadVendor.trim(),
          tags: uploadTags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          retentionYears: uploadRetention,
          runOcr: uploadRunOcr,
          binderId: uploadBinderId ? Number(uploadBinderId) : null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        file?: VaultFileRecord;
        ocrError?: string;
        error?: string;
      };
      if (!res.ok) {
        onToast(data.error || 'Upload failed.');
        return;
      }
      setShowUploadModal(false);
      setUploadFile(null);
      setUploadTitle('');
      setUploadMrn('');
      setUploadPatientName('');
      setUploadVendor('');
      setUploadTags('');
      await Promise.all([loadVault(), loadBinders(), loadRetention()]);
      if (data.file) setSelectedVaultFile(data.file);
      onToast(
        data.ocrError
          ? `File vaulted (${data.file?.uid}), but Gemini OCR returned: ${data.ocrError}`
          : `Vaulted ${data.file?.uid} with SHA-256 seal${uploadRunOcr ? ' & Gemini OCR index' : ''}.`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to upload file.');
    } finally {
      setUploading(false);
    }
  };

  const handleRunOcr = async (vf: VaultFileRecord) => {
    setOcrBusyId(vf.id);
    try {
      const res = await authFetch(`/api/v1/dms/vault/${vf.id}/ocr`, {method: 'POST'});
      const data = (await res.json().catch(() => ({}))) as {file?: VaultFileRecord; error?: string};
      if (!res.ok) {
        onToast(data.error || 'Gemini OCR failed.');
        return;
      }
      if (data.file) {
        setSelectedVaultFile(data.file);
        setVaultFiles((prev) => prev.map((f) => (f.id === data.file!.id ? data.file! : f)));
        onToast(`OCR completed for ${data.file.uid} (${data.file.ocrText.length} chars indexed).`);
      }
    } finally {
      setOcrBusyId(null);
    }
  };

  const handleDownloadVaultFile = async (vf: VaultFileRecord) => {
    const res = await authFetch(`/api/v1/dms/vault/${vf.id}/download`);
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(err.error || 'Download failed.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = vf.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleVaultCheckOutToggle = async (vf: VaultFileRecord) => {
    const isCheckedOut = Boolean(vf.checkedOutByEmail);
    const isMine = vf.checkedOutByEmail.toLowerCase() === userEmail.toLowerCase();
    const endpoint = isCheckedOut ? '/api/v1/dms/checkin' : '/api/v1/dms/checkout';
    const res = await authFetch(endpoint, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        itemType: 'VAULT_FILE',
        id: vf.id,
        force: isCheckedOut && !isMine && canForceCheckIn(userRole),
        note: isCheckedOut ? undefined : 'Metadata / compliance review',
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {error?: string};
    if (!res.ok) {
      onToast(data.error || 'Check-out action failed.');
      return;
    }
    await loadVault();
    onToast(isCheckedOut ? `Checked in ${vf.uid}.` : `Checked out ${vf.uid} for exclusive review.`);
  };

  const handleDeleteVaultFile = async (vf: VaultFileRecord) => {
    const res = await authFetch(`/api/v1/dms/vault/${vf.id}`, {method: 'DELETE'});
    const data = (await res.json().catch(() => ({}))) as {error?: string};
    if (!res.ok) {
      onToast(data.error || 'Delete blocked.');
      return;
    }
    if (selectedVaultFile?.id === vf.id) setSelectedVaultFile(null);
    await Promise.all([loadVault(), loadRetention()]);
    onToast(`Removed ${vf.uid} from File Vault.`);
  };

  const handleCreateBinder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBinderName.trim()) return;
    const res = await authFetch('/api/v1/dms/binders', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        name: newBinderName.trim(),
        binderType: newBinderType,
        departmentCode: newBinderDept,
        patientMrn: newBinderMrn.trim(),
        description: newBinderDesc.trim(),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {binder?: DmsBinder; error?: string};
    if (!res.ok) {
      onToast(data.error || 'Unable to create binder.');
      return;
    }
    setShowCreateBinder(false);
    setNewBinderName('');
    setNewBinderMrn('');
    setNewBinderDesc('');
    await loadBinders();
    if (data.binder) setActiveBinderId(data.binder.id);
    onToast(`Created binder ${data.binder?.code}.`);
  };

  const handleLinkToBinder = async () => {
    if (!activeBinderId || !linkItemId) return;
    const res = await authFetch(`/api/v1/dms/binders/${activeBinderId}/items`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({itemType: linkItemType, itemId: Number(linkItemId)}),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Could not link item into binder.');
      return;
    }
    const data = (await res.json()) as {items: DmsBinderItem[]};
    setBinderItems(data.items ?? []);
    setLinkItemId('');
    await loadBinders();
    onToast('Linked item into binder.');
  };

  const handleRemoveBinderItem = async (linkId: number) => {
    if (!activeBinderId) return;
    const res = await authFetch(`/api/v1/dms/binders/${activeBinderId}/items/${linkId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Could not remove binder item.');
      return;
    }
    const data = (await res.json()) as {items: DmsBinderItem[]};
    setBinderItems(data.items ?? []);
    await loadBinders();
  };

  const handleAttestPolicy = async (policyId: number) => {
    setAttesting(true);
    try {
      const res = await authFetch(`/api/v1/dms/policies/${policyId}/acknowledge`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({attestationNote: attestNote.trim() || undefined}),
      });
      const data = (await res.json().catch(() => ({}))) as {policy?: PolicyDocument; error?: string};
      if (!res.ok) {
        onToast(data.error || 'Unable to record attestation.');
        return;
      }
      setAttestNote('');
      await loadPolicies();
      onNotificationsChanged?.();
      onToast(`Signed compliance attestation for ${data.policy?.policyCode} v${data.policy?.version}.`);
    } finally {
      setAttesting(false);
    }
  };

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!polTitle.trim() || !polBody.trim()) return;
    const res = await authFetch('/api/v1/dms/policies', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        policyCode: polCode.trim() || undefined,
        title: polTitle.trim(),
        category: polCategory,
        departmentCode: polDept,
        version: polVersion.trim() || '1.0',
        summary: polSummary.trim(),
        bodyMarkdown: polBody.trim(),
        nextReviewDate: polReviewDate,
        mandatoryAck: polMandatory,
        status: 'PUBLISHED',
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {policy?: PolicyDocument; error?: string};
    if (!res.ok) {
      onToast(data.error || 'Unable to publish policy.');
      return;
    }
    setShowCreatePolicy(false);
    setPolCode('');
    setPolTitle('');
    setPolSummary('');
    setPolBody('');
    await loadPolicies();
    if (data.policy) setActivePolicy(data.policy);
    onNotificationsChanged?.();
    onToast(`Published ${data.policy?.policyCode} to all staff.`);
  };

  const handleToggleLegalHold = async (item: RetentionLedgerItem, hold: boolean, reason: string) => {
    setHoldBusy(true);
    try {
      const res = await authFetch('/api/v1/dms/legal-hold', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          itemType: item.itemType,
          id: item.id,
          hold,
          reason,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {error?: string};
      if (!res.ok) {
        onToast(data.error || 'Legal hold update failed.');
        return;
      }
      setHoldTarget(null);
      setHoldReason('');
      await Promise.all([loadRetention(), loadVault()]);
      onToast(hold ? `Legal Hold placed on ${item.uid}.` : `Legal Hold released on ${item.uid}.`);
    } finally {
      setHoldBusy(false);
    }
  };

  const handleArchiveToggle = async (item: RetentionLedgerItem, unarchive: boolean) => {
    const res = await authFetch('/api/v1/dms/archive', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        itemType: item.itemType,
        id: item.id,
        unarchive,
        reason: unarchive ? 'Restored to active repository' : 'Retention archival disposition',
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {error?: string};
    if (!res.ok) {
      onToast(data.error || 'Archive action failed.');
      return;
    }
    await Promise.all([loadRetention(), loadVault()]);
    onToast(unarchive ? `Restored ${item.uid} to active DMS.` : `Archived ${item.uid}.`);
  };

  const runDeepSearch = useCallback(async (q: string) => {
    const trimmed = q.trim();
    deepAbortRef.current?.abort();
    if (trimmed.length < 2) {
      setDeepHits([]);
      setDeepTookMs(null);
      setDeepEngine(null);
      setSearchingDeep(false);
      return;
    }
    const controller = new AbortController();
    deepAbortRef.current = controller;
    setSearchingDeep(true);
    try {
      const res = await authFetch(`/api/v1/dms/search?q=${encodeURIComponent(trimmed)}`, {
        signal: controller.signal,
      });
      if (res.ok && !controller.signal.aborted) {
        const data = (await res.json()) as {
          hits: DmsSearchHit[];
          tookMs?: number;
          engine?: string;
        };
        setDeepHits(data.hits ?? []);
        setDeepTookMs(typeof data.tookMs === 'number' ? data.tookMs : null);
        setDeepEngine(data.engine ?? null);
      }
    } catch {
      // ignore abort
    } finally {
      if (!controller.signal.aborted) setSearchingDeep(false);
    }
  }, []);

  // Live debounced AJAX for Deep Repository Full-Text Search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runDeepSearch(deepQuery);
    }, deepQuery.trim().length >= 2 ? 180 : 0);
    return () => {
      window.clearTimeout(timer);
      deepAbortRef.current?.abort();
    };
  }, [deepQuery, runDeepSearch]);

  const handleDeepSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runDeepSearch(deepQuery);
  };

  const runRoiRedaction = async (commitRelease: boolean) => {
    if (!roiSourceId) {
      onToast('Select a source Document or Vault File to redact.');
      return;
    }
    if (commitRelease && !roiRecipientName.trim()) {
      onToast('Enter the recipient name before issuing a formal ROI release.');
      return;
    }
    setRoiBusy(true);
    try {
      const keywords = roiCustomKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      const res = await authFetch('/api/v1/dms/roi', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          sourceType: roiSourceType,
          sourceId: Number(roiSourceId),
          recipientName: roiRecipientName.trim(),
          recipientOrg: roiRecipientOrg.trim(),
          purpose: roiPurpose,
          redactedFields: roiFields,
          customKeywords: keywords,
          commitRelease,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        release?: RoiReleaseRecord;
        sourceUid?: string;
        sourceTitle?: string;
        redactionCount?: number;
        redactedText?: string;
        contentHash?: string;
        error?: string;
      };
      if (!res.ok) {
        onToast(data.error || 'ROI redaction failed.');
        return;
      }
      setRoiPreview({
        sourceUid: data.sourceUid || '',
        sourceTitle: data.sourceTitle || '',
        redactionCount: data.redactionCount || 0,
        redactedText: data.redactedText || '',
        contentHash: data.contentHash || '',
      });

      if (commitRelease && data.release && data.redactedText) {
        // Export clean redacted PDF via jsPDF
        const pdf = new jsPDF({orientation: 'portrait', unit: 'pt', format: 'a4'});
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(14);
        pdf.setTextColor(15, 41, 66);
        pdf.text(`${branding.hospitalName} — Redacted Release of Information (ROI)`, 42, 46);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(9);
        pdf.setTextColor(71, 85, 105);
        pdf.text(
          `Release Code: ${data.release.releaseCode}  |  Purpose: ${data.release.purpose}  |  Redactions Applied: ${data.release.redactionCount}`,
          42,
          64,
        );
        pdf.text(
          `Recipient: ${data.release.recipientName}${data.release.recipientOrg ? ` (${data.release.recipientOrg})` : ''}  |  Issued: ${new Date(data.release.releasedAt).toLocaleString()}`,
          42,
          78,
        );
        pdf.text(`SHA-256 Digest: ${data.release.contentHash}`, 42, 92);
        pdf.setDrawColor(15, 41, 66);
        pdf.line(42, 102, 553, 102);

        pdf.setFont('courier', 'normal');
        pdf.setFontSize(9.5);
        pdf.setTextColor(15, 23, 42);
        const wrapped = pdf.splitTextToSize(data.redactedText, 510);
        let y = 122;
        for (const line of wrapped) {
          if (y > 785) {
            pdf.addPage();
            y = 48;
          }
          pdf.text(String(line), 42, y);
          y += 13;
        }
        pdf.save(`${data.release.releaseCode}-${data.sourceUid}-REDACTED.pdf`);
        await loadRoiReleases();
        onToast(
          `Issued ${data.release.releaseCode} (${data.release.redactionCount} PHI redactions logged & PDF downloaded).`,
        );
      }
    } finally {
      setRoiBusy(false);
    }
  };

  const filteredRetention = useMemo(() => {
    if (retentionFilter === 'ALL') return retentionItems;
    return retentionItems.filter((item) => item.retentionState === retentionFilter);
  }, [retentionItems, retentionFilter]);

  const unattestedCount = useMemo(
    () => policies.filter((p) => p.status === 'PUBLISHED' && p.mandatoryAck && !p.acknowledgedByMe).length,
    [policies],
  );
  const legalHoldCount = useMemo(
    () => retentionItems.filter((r) => r.legalHold).length,
    [retentionItems],
  );

  const tabs: Array<{
    id: DmsTabId;
    label: string;
    badge?: number;
    icon: React.ComponentType<{className?: string}>;
  }> = [
    {id: 'vault', label: 'File Vault & OCR', badge: vaultFiles.length, icon: HardDriveUpload},
    {id: 'binders', label: 'Binders & Folders', badge: binders.length, icon: FolderKanban},
    {id: 'policies', label: 'Policies & SOPs', badge: unattestedCount > 0 ? unattestedCount : undefined, icon: BookOpenCheck},
    {id: 'retention', label: 'Retention & Legal Hold', badge: legalHoldCount > 0 ? legalHoldCount : undefined, icon: Scale},
    {id: 'search-roi', label: 'Deep Search & ROI Redaction', icon: FileSearch},
  ];

  const activeBinder = binders.find((b) => b.id === activeBinderId) ?? null;

  return (
    <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-clinical">
            OPES CDMS · Enterprise Governance
          </p>
          <h2 className="font-display text-2xl font-bold text-navy mt-0.5">
            {t('wsx.vaultTitle')}
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Ingest scanned consents &amp; external PDFs with Gemini OCR, enforce SOP read-receipts, place legal holds, organize accreditation binders, and redact PHI for Release of Information.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshActiveTab()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-navy ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {onOpenOcrScanner && (
            <button
              type="button"
              onClick={onOpenOcrScanner}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-navy bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
            >
              <ScanText className="w-3.5 h-3.5 text-navy" />
              Scan Results → Ward
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setTab('vault');
              setShowUploadModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
          >
            <HardDriveUpload className="w-3.5 h-3.5 text-white" />
            Upload &amp; OCR Scan
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="tab-strip flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-navy text-white'
                  : 'bg-white border border-slate-200 text-navy hover:bg-slate-50'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-navy'}`} />
              <span>{t.label}</span>
              {t.badge !== undefined && (
                <span
                  className={`font-mono text-xs px-1.5 py-0.5 rounded-md ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-navy'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ═══ TAB 1: FILE VAULT & GEMINI OCR ═══ */}
      {tab === 'vault' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between bg-white border border-slate-200 rounded-md p-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-navy absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={vaultQuery}
                onChange={(e) => setVaultQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setVaultQuery('');
                }}
                placeholder="Live search vaulted PDFs, scanned consents, MRN, vendor, tags, or OCR text…"
                autoComplete="off"
                className="w-full pl-9 pr-16 py-1.5 text-xs border border-slate-300 rounded-md focus:border-navy focus:outline-none"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {searchingVault && <Loader2 className="w-3.5 h-3.5 text-navy animate-spin" />}
                {vaultQuery && (
                  <button
                    type="button"
                    onClick={() => setVaultQuery('')}
                    aria-label="Clear vault search"
                    className="p-0.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-navy cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {vaultFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const allVisibleIds = vaultFiles.map((vf) => vf.id);
                    const allSelected =
                      allVisibleIds.length > 0 &&
                      allVisibleIds.every((id) => selectedVaultIds.includes(id));
                    if (allSelected) {
                      setSelectedVaultIds([]);
                      setBulkPanel('NONE');
                    } else {
                      setSelectedVaultIds(allVisibleIds);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  {vaultFiles.length > 0 &&
                  vaultFiles.every((vf) => selectedVaultIds.includes(vf.id))
                    ? 'Clear All'
                    : 'Select All'}
                </button>
              )}
              <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                {vaultFiles.length} file{vaultFiles.length === 1 ? '' : 's'}
              </span>
              <select
                value={vaultCatFilter}
                onChange={(e) => setVaultCatFilter(e.target.value)}
                className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5 min-h-[36px] bg-white text-slate-700"
              >
                <option value="ALL">All Categories</option>
                {Object.entries(VAULT_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Bulk Actions Bar */}
          {selectedVaultIds.length > 0 && (
            <div className="bg-slate-50 border border-navy/30 rounded-md p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-navy tabular-nums">
                    {selectedVaultIds.length} Vault file{selectedVaultIds.length === 1 ? '' : 's'} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVaultIds([]);
                      setBulkPanel('NONE');
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-navy cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBulkPanel((p) => (p === 'TAG' ? 'NONE' : 'TAG'))}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-md text-xs font-semibold border cursor-pointer ${
                      bulkPanel === 'TAG'
                        ? 'bg-navy text-white border-navy'
                        : 'bg-white text-navy border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5" />
                    Bulk Tag
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkPanel((p) => (p === 'ROUTE' ? 'NONE' : 'ROUTE'))}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-md text-xs font-semibold border cursor-pointer ${
                      bulkPanel === 'ROUTE'
                        ? 'bg-navy text-white border-navy'
                        : 'bg-white text-navy border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    Route to Role
                  </button>
                  {canApproveDisposition(userRole) && (
                    <button
                      type="button"
                      onClick={() => setBulkPanel((p) => (p === 'HOLD' ? 'NONE' : 'HOLD'))}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-md text-xs font-semibold border cursor-pointer ${
                        bulkPanel === 'HOLD'
                          ? 'bg-amber-700 text-white border-amber-700'
                          : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-50'
                      }`}
                    >
                      <Scale className="w-3.5 h-3.5" />
                      Legal Hold
                    </button>
                  )}
                  {selectedPdfIds.length >= 2 && (
                    <button
                      type="button"
                      disabled={mergingPdfs}
                      onClick={async () => {
                        setMergingPdfs(true);
                        try {
                          const first = vaultFiles.find((v) => v.id === selectedPdfIds[0]);
                          const res = await authFetch('/api/v1/dms/vault/merge', {
                            method: 'POST',
                            headers: {'Content-Type': 'application/json'},
                            body: JSON.stringify({
                              vaultFileIds: selectedPdfIds,
                              title: `Merged Packet (${selectedPdfIds.length} PDFs) — ${new Date().toISOString().slice(0, 10)}`,
                              departmentCode: first?.departmentCode || 'ADMIN',
                              patientMrn: first?.patientMrn || '',
                              patientName: first?.patientName || '',
                            }),
                          });
                          const data = (await res.json().catch(() => ({}))) as {uid?: string; error?: string};
                          if (!res.ok) {
                            onToast(data.error || 'PDF merge failed.');
                            return;
                          }
                          setSelectedVaultIds([]);
                          setBulkPanel('NONE');
                          onToast(`Merged ${selectedPdfIds.length} PDFs into ${data.uid || 'new Vault packet'}.`);
                          await loadVault();
                        } finally {
                          setMergingPdfs(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-md bg-teal-clinical text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {mergingPdfs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
                      Merge PDFs ({selectedPdfIds.length})
                    </button>
                  )}
                </div>
              </div>

              {bulkPanel === 'TAG' && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-200">
                  <input
                    type="text"
                    value={bulkTagInput}
                    onChange={(e) => setBulkTagInput(e.target.value)}
                    placeholder="Comma-separated tags (e.g. audit-2026, roi-ready, consent)"
                    className="flex-1 text-xs border border-slate-300 rounded-md px-2.5 py-2 bg-white focus:border-navy focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={bulkBusy || !bulkTagInput.trim()}
                    onClick={() => void handleRunBulkVaultAction('ADD_TAGS')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                  >
                    {bulkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Tag className="w-3.5 h-3.5" />}
                    Apply Tags
                  </button>
                </div>
              )}

              {bulkPanel === 'HOLD' && canApproveDisposition(userRole) && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-200">
                  <input
                    type="text"
                    value={bulkHoldReason}
                    onChange={(e) => setBulkHoldReason(e.target.value)}
                    placeholder="Litigation hold docket / compliance audit reason…"
                    className="flex-1 text-xs border border-slate-300 rounded-md px-2.5 py-2 bg-white focus:border-navy focus:outline-none"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => void handleRunBulkVaultAction('SET_LEGAL_HOLD')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] rounded-md bg-amber-700 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
                    >
                      {bulkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                      Place Hold
                    </button>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => void handleRunBulkVaultAction('RELEASE_LEGAL_HOLD')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Release Hold
                    </button>
                  </div>
                </div>
              )}

              {bulkPanel === 'ROUTE' && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-200">
                  <select
                    value={bulkRouteRole}
                    onChange={(e) => setBulkRouteRole(e.target.value)}
                    className="text-xs border border-slate-300 rounded-md px-2.5 py-2 bg-white text-slate-700"
                  >
                    <option value="ADMIN">Medical Records / HIM Admin</option>
                    <option value="DEPT_HEAD">Department Head</option>
                    <option value="DOCTOR">Attending Physician</option>
                    <option value="NURSE">Clinical Nursing</option>
                    <option value="EXECUTIVE">Hospital Executive</option>
                  </select>
                  <select
                    value={bulkRouteSla}
                    onChange={(e) => setBulkRouteSla(Number(e.target.value))}
                    className="text-xs border border-slate-300 rounded-md px-2.5 py-2 bg-white text-slate-700"
                  >
                    <option value={4}>4h STAT SLA</option>
                    <option value={12}>12h Urgent SLA</option>
                    <option value={24}>24h Standard SLA</option>
                    <option value={48}>48h Routine SLA</option>
                    <option value={72}>72h Review SLA</option>
                  </select>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleRunBulkVaultAction('ROUTE_TO_ROLE')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] rounded-md bg-teal-clinical text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    {bulkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    Create {selectedVaultIds.length} Routing Task{selectedVaultIds.length === 1 ? '' : 's'}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md overflow-hidden min-w-0">
              {vaultFiles.length === 0 ? (
                <div className="py-12 px-6 text-center space-y-3">
                  <Archive className="w-8 h-8 text-slate-700 mx-auto" />
                  <div className="space-y-1 max-w-md mx-auto">
                    <h3 className="text-sm font-bold text-navy">
                      {vaultQuery || vaultCatFilter !== 'ALL'
                        ? 'No Vault files match this filter'
                        : 'Your Hospital File Vault is ready'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {vaultQuery || vaultCatFilter !== 'ALL'
                        ? 'Clear your search or category filter to view all archived consents, lab reports, and scanned packets.'
                        : 'Upload signed paper consents, referral faxes, or diagnostic PDFs to run OCR, index by MRN, and enforce retention schedules.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {(vaultQuery || vaultCatFilter !== 'ALL') && (
                      <button
                        type="button"
                        onClick={() => {
                          setVaultQuery('');
                          setVaultCatFilter('ALL');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowUploadModal(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                    >
                      <HardDriveUpload className="w-3.5 h-3.5" />
                      Upload &amp; OCR Scan
                    </button>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {vaultFiles.map((vf) => {
                    const selected = selectedVaultFile?.id === vf.id;
                    const checked = selectedVaultIds.includes(vf.id);
                    return (
                      <div
                        key={vf.id}
                        onClick={() => setSelectedVaultFile(vf)}
                        className={`p-4 cursor-pointer transition-colors ${
                          selected ? 'bg-slate-50 border-l-2 border-l-[#0F2942]' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <input
                                type="checkbox"
                                checked={checked}
                                aria-label={`Select ${vf.uid}`}
                                title="Select for bulk tagging, legal hold, routing, or PDF merge"
                                className="w-4 h-4 accent-navy cursor-pointer"
                                onClick={(e) => e.stopPropagation()}
                                onChange={() =>
                                  setSelectedVaultIds((prev) =>
                                    checked ? prev.filter((id) => id !== vf.id) : [...prev, vf.id],
                                  )
                                }
                              />
                              <span className="font-mono text-xs font-semibold text-navy">
                                {vf.uid}
                              </span>
                              <span className="text-xs font-semibold text-slate-700">
                                {VAULT_CATEGORY_LABELS[vf.category as keyof typeof VAULT_CATEGORY_LABELS] || vf.category}
                              </span>
                              <span className="text-xs font-mono tabular-nums text-slate-500">
                                {vf.departmentCode} · v{vf.currentVersion || 1} · {vf.pageCount ? `${vf.pageCount}p · ` : ''}{formatBytes(vf.fileSizeBytes)}
                              </span>
                              {vf.pkiSignature && (
                                <span className="text-xs font-semibold text-teal-clinical">
                                  PKI Signed
                                </span>
                              )}
                              {vf.legalHold && (
                                <span className="text-xs font-bold text-amber-800">
                                  LEGAL HOLD
                                </span>
                              )}
                              {vf.checkedOutByEmail && (
                                <span className="text-xs font-semibold text-blue-800">
                                  Checked Out: {vf.checkedOutByName}
                                </span>
                              )}
                            </div>
                            <h4 className="text-sm font-semibold text-slate-900 mt-1">
                              <HighlightText text={vf.title} query={vaultQuery} />
                            </h4>
                            <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                              <HighlightText text={vf.ocrSummary || vf.fileName} query={vaultQuery} />
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              {vf.patientMrn && (
                                <span className="font-mono text-navy">
                                  MRN: {vf.patientMrn} {vf.patientName ? `(${vf.patientName})` : ''}
                                </span>
                              )}
                              {vf.vendorName && <span>Vendor: {vf.vendorName}</span>}
                              {vf.tags && vf.tags.length > 0 && (
                                <span className="font-mono text-xs text-slate-500">
                                  #{vf.tags.slice(0, 4).join(' · #')}
                                </span>
                              )}
                              <span
                                className={
                                  vf.ocrStatus === 'COMPLETED'
                                    ? 'text-teal-clinical font-semibold'
                                    : vf.ocrStatus === 'FAILED'
                                      ? 'text-red-700 font-semibold'
                                      : 'text-slate-400'
                                }
                              >
                                OCR: {vf.ocrStatus}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Vault File Inspector */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-4 space-y-4 min-w-0">
              {!selectedVaultFile ? (
                <div className="py-12 px-4 text-center space-y-3">
                  <FileSearch className="w-8 h-8 text-slate-700 mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-navy">{t('wsx.vaultInspect')}</h3>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto">
                      Click any file on the left to preview the PDF, verify SHA-256 integrity, review OCR text, apply PKI seals, or check out for editing.
                    </p>
                  </div>
                  <div className="text-left bg-slate-50 border border-slate-200 rounded-md p-3 text-xs text-slate-600 space-y-1.5 max-w-xs mx-auto">
                    <p className="font-semibold text-navy">Quick HIM Tips</p>
                    <p>· Check boxes beside multiple files to bulk tag, place Legal Holds, route to a role, or merge PDFs.</p>
                    <p>· Use <strong>PDF Studio / Redact</strong> to burn permanent HIPAA PHI redactions before ROI release.</p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="border-b border-slate-200 pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-navy">
                        {selectedVaultFile.uid}
                      </span>
                      <span className="text-xs text-slate-500">
                        Retain {selectedVaultFile.retentionYears} yrs
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1">
                      {selectedVaultFile.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">{selectedVaultFile.fileName}</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleInlinePreview(selectedVaultFile)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                        showInlinePreview
                          ? 'bg-navy border-navy text-white'
                          : 'border-navy bg-white text-navy hover:bg-slate-50'
                      }`}
                    >
                      <Eye className={`w-3.5 h-3.5 ${showInlinePreview ? 'text-white' : 'text-navy'}`} />
                      {showInlinePreview ? 'Hide Preview' : 'Preview'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadVaultFile(selectedVaultFile)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-white" />
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudioFile(selectedVaultFile)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-clinical text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
                    >
                      <Scissors className="w-3.5 h-3.5 text-white" />
                      PDF Studio / Redact
                    </button>
                    <button
                      type="button"
                      disabled={ocrBusyId === selectedVaultFile.id}
                      onClick={() => void handleRunOcr(selectedVaultFile)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-navy bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      <ScanText className="w-3.5 h-3.5 text-navy" />
                      {ocrBusyId === selectedVaultFile.id ? 'Extracting OCR…' : 'Run OCR'}
                    </button>
                    {canSignPki(userRole) && (
                      <button
                        type="button"
                        disabled={vaultPkiBusy}
                        onClick={() => void handleQuickPkiSignVault(selectedVaultFile)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-navy bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        <FileKey2 className="w-3.5 h-3.5 text-navy" />
                        {vaultPkiBusy ? 'Signing…' : 'PKI Sign'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleVaultCheckOutToggle(selectedVaultFile)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                    >
                      {selectedVaultFile.checkedOutByEmail ? (
                        <>
                          <Unlock className="w-3.5 h-3.5 text-navy" />
                          Check In
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5 text-navy" />
                          Check Out
                        </>
                      )}
                    </button>
                    {canApproveDisposition(userRole) && (
                      <button
                        type="button"
                        disabled={vaultDispBusy || selectedVaultFile.legalHold}
                        onClick={() => void handleQuickDispositionVault(selectedVaultFile)}
                        title={selectedVaultFile.legalHold ? 'Protected by Legal Hold' : 'Queue for 4-Eyes Disposition'}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        <Scale className="w-3.5 h-3.5 text-navy" />
                        {vaultDispBusy ? 'Queueing…' : 'Disposition'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteVaultFile(selectedVaultFile)}
                      disabled={selectedVaultFile.legalHold}
                      title={
                        selectedVaultFile.legalHold
                          ? 'Protected by Legal Hold'
                          : 'Delete file from vault'
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>

                  {showInlinePreview && (
                    <div className="rounded-md border border-slate-200 bg-slate-50 overflow-hidden">
                      {previewLoading ? (
                        <div className="py-12 flex items-center justify-center gap-2 text-xs text-navy">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Loading inline preview…
                        </div>
                      ) : previewBlobUrl ? (
                        <div className="relative">
                          {selectedVaultFile.mimeType.startsWith('image/') ? (
                            <img
                              src={previewBlobUrl}
                              alt={selectedVaultFile.title}
                              className="w-full max-h-80 object-contain bg-white"
                            />
                          ) : (
                            <iframe
                              src={previewBlobUrl}
                              title={selectedVaultFile.title}
                              className="w-full h-80 bg-white border-0"
                            />
                          )}
                          <DynamicWatermark
                            viewerName={userName}
                            viewerEmail={userEmail}
                            viewerRole={userRole}
                            resourceUid={selectedVaultFile.uid}
                          />
                        </div>
                      ) : null}
                    </div>
                  )}

                  {(vaultFileLinks.length > 0 || vaultFileAcls.length > 0) && (
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 space-y-1.5 text-xs">
                      {vaultFileLinks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link2 className="w-3 h-3 text-navy" />
                          <span className="font-semibold text-navy">Linked:</span>
                          {vaultFileLinks.map((lk) => (
                            <span key={lk.id} className="font-mono text-xs text-slate-700">
                              {lk.relationType} → {lk.targetType} #{lk.targetId}
                            </span>
                          ))}
                        </div>
                      )}
                      {vaultFileAcls.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Lock className="w-3 h-3 text-navy" />
                          <span className="font-semibold text-navy">ACLs:</span>
                          {vaultFileAcls.map((a) => (
                            <span key={a.id} className="font-mono text-xs text-slate-700">
                              {a.permission} ({a.granteeValue})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {selectedVaultFile.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedVaultFile.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-xs font-mono px-2 py-0.5 rounded-md bg-slate-100 text-slate-700"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div>
                    <div className="text-xs font-bold uppercase tracking-wide text-navy mb-1">
                      Extracted Searchable OCR Text
                    </div>
                    <pre className="text-xs font-mono bg-slate-50 border border-slate-200 rounded-md p-3 max-h-60 overflow-y-auto whitespace-pre-wrap text-slate-800">
                      {selectedVaultFile.ocrText || 'No OCR text yet. Click "Run Gemini OCR" to extract text.'}
                    </pre>
                  </div>

                  <dl className="text-xs space-y-1 border-t border-slate-200 pt-3">
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Version &amp; Storage</dt>
                      <dd className="font-mono text-slate-800">
                        v{selectedVaultFile.currentVersion || 1} · {selectedVaultFile.storageDriver || 'LOCAL_FS'}
                        {selectedVaultFile.pageCount ? ` · ${selectedVaultFile.pageCount} pages` : ''}
                      </dd>
                    </div>
                    {selectedVaultFile.pkiSignature && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">X.509 PKI Seal</dt>
                        <dd className="font-semibold text-teal-clinical">
                          Signed by {selectedVaultFile.pkiSignature.signerName}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">SHA-256 Digest</dt>
                      <dd className="font-mono text-xs text-slate-700 truncate max-w-[240px]">
                        {selectedVaultFile.sha256Hash}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Retention Until</dt>
                      <dd className="font-mono text-slate-800">
                        {selectedVaultFile.retentionUntil
                          ? new Date(selectedVaultFile.retentionUntil).toLocaleDateString()
                          : '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Uploaded By</dt>
                      <dd className="text-slate-800">{selectedVaultFile.uploadedByName}</dd>
                    </div>
                  </dl>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ TAB 2: BINDERS & FOLDERS ═══ */}
      {tab === 'binders' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-3 min-w-0">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-navy">{t('wsx.vaultBinders')}</h3>
              <button
                type="button"
                onClick={() => setShowCreateBinder((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5 text-white" />
                New Binder
              </button>
            </div>

            {showCreateBinder && (
              <form
                onSubmit={handleCreateBinder}
                className="bg-white border border-slate-200 rounded-md p-3.5 space-y-2.5"
              >
                <input
                  required
                  value={newBinderName}
                  onChange={(e) => setNewBinderName(e.target.value)}
                  placeholder="Binder name (e.g., ICU Patient Chart MRN-1042)"
                  className="w-full text-xs border border-slate-300 rounded-md px-2.5 py-1.5"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newBinderType}
                    onChange={(e) => setNewBinderType(e.target.value)}
                    className="text-xs border border-slate-300 rounded-md px-2 py-1.5 bg-white"
                  >
                    {Object.entries(BINDER_TYPE_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newBinderDept}
                    onChange={(e) => setNewBinderDept(e.target.value)}
                    className="text-xs border border-slate-300 rounded-md px-2 py-1.5 bg-white"
                  >
                    <option value="ADMIN">ADMIN</option>
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  value={newBinderMrn}
                  onChange={(e) => setNewBinderMrn(e.target.value)}
                  placeholder="Linked Patient MRN (optional)"
                  className="w-full text-xs border border-slate-300 rounded-md px-2.5 py-1.5"
                />
                <textarea
                  rows={2}
                  value={newBinderDesc}
                  onChange={(e) => setNewBinderDesc(e.target.value)}
                  placeholder="Purpose / inspection scope"
                  className="w-full text-xs border border-slate-300 rounded-md px-2.5 py-1.5"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateBinder(false)}
                    className="px-2.5 py-1 text-xs text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white cursor-pointer"
                  >
                    Create Binder
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              {binders.map((b) => {
                const active = b.id === activeBinderId;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setActiveBinderId(b.id)}
                    className={`w-full text-left p-3.5 rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'bg-navy text-white border-navy'
                        : 'bg-white border-slate-200 text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-mono text-xs ${active ? 'text-white/80' : 'text-slate-500'}`}>
                        {b.code} · {b.departmentCode}
                      </span>
                      <span
                        className={`font-mono text-xs px-1.5 py-0.5 rounded-md ${
                          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-navy'
                        }`}
                      >
                        {b.itemCount ?? 0} items
                      </span>
                    </div>
                    <div className="text-sm font-bold mt-1">{b.name}</div>
                    <div className={`text-xs mt-0.5 ${active ? 'text-white/80' : 'text-slate-500'}`}>
                      {BINDER_TYPE_LABELS[b.binderType as keyof typeof BINDER_TYPE_LABELS] || b.binderType}
                      {b.patientMrn ? ` · ${b.patientMrn}` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Binder Contents */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-md p-5 space-y-4 min-w-0">
            {!activeBinder ? (
              <div className="py-16 text-center text-xs text-slate-500">
                Select or create a binder to organize structured clinical forms, uploaded scans, and hospital SOPs.
              </div>
            ) : (
              <>
                <div className="border-b border-slate-200 pb-3">
                  <span className="font-mono text-xs text-teal-clinical font-semibold">
                    {activeBinder.code}
                  </span>
                  <h3 className="text-lg font-bold text-navy">{activeBinder.name}</h3>
                  {activeBinder.description && (
                    <p className="text-xs text-slate-600 mt-0.5">{activeBinder.description}</p>
                  )}
                </div>

                {/* Add item to binder */}
                <div className="flex flex-col sm:flex-row gap-2 bg-slate-50 border border-slate-200 rounded-md p-3">
                  <select
                    value={linkItemType}
                    onChange={(e) => {
                      setLinkItemType(e.target.value as 'DOCUMENT' | 'VAULT_FILE' | 'POLICY');
                      setLinkItemId('');
                    }}
                    className="text-xs border border-slate-300 rounded-md px-2 py-1.5 bg-white"
                  >
                    <option value="DOCUMENT">Structured Record</option>
                    <option value="VAULT_FILE">Vault File / Scan</option>
                    <option value="POLICY">Hospital Policy / SOP</option>
                  </select>
                  <select
                    value={linkItemId}
                    onChange={(e) => setLinkItemId(e.target.value)}
                    className="flex-1 text-xs border border-slate-300 rounded-md px-2 py-1.5 bg-white"
                  >
                    <option value="">Select item to file into this binder…</option>
                    {linkItemType === 'DOCUMENT' &&
                      documents.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.uid} — {d.title} {d.patientName ? `(${d.patientName})` : ''}
                        </option>
                      ))}
                    {linkItemType === 'VAULT_FILE' &&
                      vaultFiles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.uid} — {v.title}
                        </option>
                      ))}
                    {linkItemType === 'POLICY' &&
                      policies.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.policyCode} v{p.version} — {p.title}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!linkItemId}
                    onClick={() => void handleLinkToBinder()}
                    className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-white" />
                    File Into Binder
                  </button>
                </div>

                {binderItems.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    This binder has no items yet. File any clinical record, scanned PDF, or SOP above.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                    {binderItems.map((it) => (
                      <div key={it.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 text-navy">
                              {it.itemType}
                            </span>
                            <span className="font-mono text-xs text-slate-600">{it.codeOrUid}</span>
                            <span className="text-xs text-slate-400">· {it.departmentCode}</span>
                          </div>
                          <div className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
                            {it.title}
                          </div>
                          <div className="text-xs text-slate-500">
                            Filed by {it.addedByName} on {new Date(it.addedAt).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {it.itemType === 'DOCUMENT' && (
                            <button
                              type="button"
                              onClick={() => onOpenDocument(it.itemId)}
                              className="px-2.5 py-1 rounded-md bg-navy text-xs font-semibold text-white cursor-pointer"
                            >
                              Open
                            </button>
                          )}
                          {it.itemType === 'VAULT_FILE' && (
                            <button
                              type="button"
                              onClick={() => {
                                const found = vaultFiles.find((v) => v.id === it.itemId);
                                if (found) setSelectedVaultFile(found);
                                setTab('vault');
                              }}
                              className="px-2.5 py-1 rounded-md border border-slate-300 text-xs font-semibold text-navy cursor-pointer"
                            >
                              Inspect
                            </button>
                          )}
                          {it.itemType === 'POLICY' && (
                            <button
                              type="button"
                              onClick={() => {
                                const found = policies.find((p) => p.id === it.itemId);
                                if (found) setActivePolicy(found);
                                setTab('policies');
                              }}
                              className="px-2.5 py-1 rounded-md border border-slate-300 text-xs font-semibold text-navy cursor-pointer"
                            >
                              Read SOP
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleRemoveBinderItem(it.id)}
                            className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                            title="Remove from binder"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ═══ TAB 3: POLICIES, SOPS & READ-AND-ACKNOWLEDGE ═══ */}
      {tab === 'policies' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-600">
              {unattestedCount > 0
                ? `${unattestedCount} mandatory hospital SOP${unattestedCount === 1 ? '' : 's'} require your Read-and-Acknowledge attestation.`
                : 'You have attested all mandatory hospital policies and SOPs.'}
            </p>
            {canManagePolicies(userRole) && (
              <button
                type="button"
                onClick={() => setShowCreatePolicy(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-white" />
                Publish New SOP / Policy
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 space-y-2.5 min-w-0">
              {policies.map((p) => {
                const active = activePolicy?.id === p.id;
                const pct = Math.min(
                  100,
                  Math.round(((p.ackCount || 0) / Math.max(p.totalStaffCount || 1, 1)) * 100),
                );
                const reviewDays = p.nextReviewDate
                  ? Math.ceil(
                      (new Date(`${p.nextReviewDate}T00:00:00`).getTime() - Date.now()) /
                        (1000 * 60 * 60 * 24),
                    )
                  : null;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActivePolicy(p)}
                    className={`w-full text-left p-4 rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'bg-navy/5 border-navy'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-navy">
                        {p.policyCode} v{p.version}
                      </span>
                      {p.acknowledgedByMe ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-clinical">
                          <CheckCircle2 className="w-3 h-3" />
                          Attested
                        </span>
                      ) : p.mandatoryAck ? (
                        <span className="text-xs font-semibold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900">
                          Action Required
                        </span>
                      ) : null}
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-1">{p.title}</div>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                      <span>
                        {POLICY_CATEGORY_LABELS[p.category as keyof typeof POLICY_CATEGORY_LABELS] || p.category}
                      </span>
                      {reviewDays !== null && reviewDays <= 30 && (
                        <span className="text-amber-700 font-semibold">
                          Review due in {reviewDays}d
                        </span>
                      )}
                    </div>
                    <div className="mt-2">
                      <div className="flex justify-between text-xs text-slate-500 mb-1">
                        <span>Staff Attestation Compliance</span>
                        <span className="font-mono font-semibold text-navy">
                          {p.ackCount || 0}/{p.totalStaffCount || 1} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-teal-clinical" style={{width: `${pct}%`}} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 space-y-4 min-w-0">
              {!activePolicy ? (
                <div className="py-16 text-center text-xs text-slate-500">
                  Select a policy or SOP on the left to review and attest.
                </div>
              ) : (
                <>
                  <div className="border-b border-slate-200 pb-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-navy">
                        {activePolicy.policyCode}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-xs font-mono">
                        Version {activePolicy.version}
                      </span>
                      <span className="text-slate-500">
                        Effective: {activePolicy.effectiveDate || '—'} · Next Review:{' '}
                        <strong>{activePolicy.nextReviewDate || '—'}</strong>
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-navy mt-1">{activePolicy.title}</h3>
                    {activePolicy.summary && (
                      <p className="text-xs text-slate-600 mt-1">{activePolicy.summary}</p>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-md p-4 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">
                    {activePolicy.bodyMarkdown}
                  </div>

                  {/* Read & Attest Box */}
                  {activePolicy.acknowledgedByMe ? (
                    <div className="rounded-md border border-teal-clinical/40 bg-teal-clinical/5 p-3.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-teal-clinical">
                        <FileCheck2 className="w-4 h-4" />
                        Compliance Attestation Recorded
                      </div>
                      <p className="text-xs text-slate-700">
                        Attested on{' '}
                        {activePolicy.myAckAt ? new Date(activePolicy.myAckAt).toLocaleString() : ''}
                      </p>
                      <p className="font-mono text-xs text-slate-500 break-all">
                        SHA-256 Receipt: {activePolicy.myAckHash}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-md border border-navy/30 bg-slate-50 p-3.5 space-y-2.5">
                      <div className="text-xs font-bold text-navy">
                        Mandatory Read-and-Acknowledge Attestation
                      </div>
                      <input
                        type="text"
                        value={attestNote}
                        onChange={(e) => setAttestNote(e.target.value)}
                        placeholder="Optional attestation note (default: I have read, understood, and agree to comply)"
                        className="w-full text-xs border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
                      />
                      <button
                        type="button"
                        disabled={attesting}
                        onClick={() => void handleAttestPolicy(activePolicy.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-white" />
                        {attesting ? 'Signing Receipt…' : 'I Have Read & Attest Compliance'}
                      </button>
                    </div>
                  )}

                  {/* Attestation Roster */}
                  {activePolicy.acknowledgements && activePolicy.acknowledgements.length > 0 && (
                    <div className="border-t border-slate-200 pt-3">
                      <div className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                        Recorded Staff Attestations ({activePolicy.acknowledgements.length})
                      </div>
                      <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                        {activePolicy.acknowledgements.map((ack) => (
                          <div
                            key={ack.id}
                            className="py-1.5 flex items-center justify-between text-xs"
                          >
                            <div>
                              <span className="font-semibold text-slate-800">{ack.userName}</span>{' '}
                              <span className="text-slate-500">({ack.userRole})</span>
                            </div>
                            <span className="font-mono text-xs text-slate-500">
                              {new Date(ack.acknowledgedAt).toLocaleDateString()} ·{' '}
                              {ack.signatureHash.slice(0, 10)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ TAB 4: RETENTION ENFORCEMENT & LEGAL HOLDS ═══ */}
      {tab === 'retention' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'LEGAL_HOLD', 'DUE_SOON', 'EXPIRED', 'ARCHIVED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setRetentionFilter(st)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    retentionFilter === st
                      ? 'bg-navy text-white'
                      : 'bg-white border border-slate-200 text-navy hover:bg-slate-50'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Records under active <strong>Legal Hold</strong> are cryptographically shielded from deletion, disposal, or archival.
            </p>
          </div>

          {holdTarget && (
            <div className="bg-amber-50 border border-amber-300 rounded-md p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-slate-700" />
                  Place Legal / Litigation Hold on {holdTarget.uid} ({holdTarget.title})
                </div>
                <button
                  type="button"
                  onClick={() => setHoldTarget(null)}
                  className="text-amber-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                placeholder="Required legal/compliance justification (e.g., Malpractice inquiry #2026-88 / MOH audit preservation)"
                className="w-full text-xs border border-amber-300 rounded-md px-3 py-2 bg-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setHoldTarget(null)}
                  className="px-3 py-1.5 text-xs text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={holdBusy || holdReason.trim().length < 4}
                  onClick={() => void handleToggleLegalHold(holdTarget, true, holdReason.trim())}
                  className="px-3.5 py-1.5 rounded-md bg-navy text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  Confirm Legal Hold
                </button>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Record / File</th>
                  <th className="py-2.5 px-3">Source</th>
                  <th className="py-2.5 px-3">Dept</th>
                  <th className="py-2.5 px-3">Retention Schedule</th>
                  <th className="py-2.5 px-3">Governance State</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredRetention.slice(0, 80).map((item) => (
                  <tr key={`${item.itemType}-${item.id}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-semibold text-navy">
                        {item.uid}
                      </div>
                      <div className="font-semibold text-slate-900">{item.title}</div>
                      {item.legalHold && item.legalHoldReason && (
                        <div className="text-xs text-amber-800 mt-0.5">
                          Hold: {item.legalHoldReason} (by {item.legalHoldByName})
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-600">
                      {item.itemType === 'DOCUMENT' ? 'Structured Form' : 'Vault File'}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-600">
                      {item.departmentCode}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-700">
                      {item.retentionYears} yrs · Until{' '}
                      {new Date(item.retentionUntil).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                          item.retentionState === 'LEGAL_HOLD'
                            ? 'bg-amber-100 text-amber-900'
                            : item.retentionState === 'ARCHIVED'
                              ? 'bg-slate-200 text-slate-700'
                              : item.retentionState === 'EXPIRED'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-emerald-50 text-teal-clinical'
                        }`}
                      >
                        {item.retentionState.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {canManageLegalHold(userRole) ? (
                          <>
                            {item.legalHold ? (
                              <button
                                type="button"
                                onClick={() => void handleToggleLegalHold(item, false, 'Released by admin')}
                                className="px-2.5 py-1 rounded-md border border-amber-300 bg-white text-xs font-semibold text-amber-900 hover:bg-amber-50 cursor-pointer"
                              >
                                Release Hold
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setHoldTarget(item);
                                  setHoldReason('');
                                }}
                                className="px-2.5 py-1 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                              >
                                Place Hold
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!item.archivedAt && item.legalHold}
                              onClick={() => void handleArchiveToggle(item, Boolean(item.archivedAt))}
                              title={
                                item.legalHold
                                  ? 'Blocked while under Legal Hold'
                                  : item.archivedAt
                                    ? 'Restore record'
                                    : 'Archive record'
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                            >
                              <Archive className="w-3 h-3" />
                              {item.archivedAt ? 'Restore' : 'Archive'}
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">Admin / Exec only</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══ TAB 5: DEEP FULL-TEXT SEARCH & ROI PHI REDACTION ═══ */}
      {tab === 'search-roi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Deep Search Panel */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0">
            <div>
              <h3 className="text-sm font-bold text-navy flex items-center gap-1.5">
                <FileSearch className="w-4 h-4 text-navy" />
                Deep Repository Full-Text Search
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ranked PostgreSQL full-text search across every clinical form field, scanned file Gemini OCR text, and hospital SOP. Supports boolean queries: <span className="font-mono text-navy">&quot;informed consent&quot; OR sepsis -void</span>.
              </p>
            </div>
            <form onSubmit={handleDeepSearch} className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-navy absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={deepQuery}
                  onChange={(e) => setDeepQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setDeepQuery('');
                  }}
                  placeholder="Live search diagnoses, drugs, vendors, clauses, or OCR text…"
                  autoComplete="off"
                  className="w-full text-xs border border-slate-300 rounded-md pl-9 pr-14 py-2 focus:border-navy focus:outline-none"
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {searchingDeep && <Loader2 className="w-3.5 h-3.5 text-navy animate-spin" />}
                  {deepQuery && (
                    <button
                      type="button"
                      onClick={() => setDeepQuery('')}
                      aria-label="Clear deep search"
                      className="p-0.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-navy cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {deepQuery.trim().length >= 2 && (
                <div className="text-xs font-mono tabular-nums text-slate-500 flex items-center justify-between">
                  <span>
                    {searchingDeep
                      ? 'Searching full text & OCR…'
                      : `${deepHits.length} hit${deepHits.length === 1 ? '' : 's'}${deepTookMs !== null ? ` · ${deepTookMs} ms` : ''}`}
                  </span>
                  <span>
                    {deepEngine === 'POSTGRES_GIN_FTS'
                      ? 'PostgreSQL GIN FTS'
                      : deepEngine === 'SUBSTRING_FALLBACK'
                        ? 'Substring Match'
                        : 'PostgreSQL GIN FTS'}
                  </span>
                </div>
              )}
            </form>

            <div className="divide-y divide-slate-200 max-h-[460px] overflow-y-auto">
              {deepHits.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  {searchingDeep
                    ? 'Searching across form fields, OCR scans, and SOPs…'
                    : deepQuery.trim().length >= 2
                      ? `No full-text matches found for "${deepQuery.trim()}".`
                      : 'Type 2+ characters to live-search diagnoses, drug names, vendors, clauses, or scanned OCR text.'}
                </div>
              ) : (
                deepHits.map((h) => (
                  <div key={`${h.sourceType}-${h.id}`} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-navy">
                          {h.sourceType}
                        </span>
                        <span className="font-mono text-xs text-slate-600">{h.uidOrCode}</span>
                      </div>
                      <span className="text-xs text-teal-clinical font-semibold font-mono tabular-nums">
                        {h.matchedIn}
                        {typeof h.rankScore === 'number' && h.rankScore > 0 ? ` · rank ${h.rankScore.toFixed(2)}` : ''}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-900">
                      <HighlightText text={h.title} query={deepQuery} />
                    </div>
                    <p className="text-xs text-slate-600 bg-slate-50 px-2 py-1 rounded-md font-mono break-words">
                      {h.snippet.includes('[[') ? (
                        h.snippet.split(/(\[\[[^\]]+\]\])/g).map((part, idx) =>
                          part.startsWith('[[') && part.endsWith(']]') ? (
                            <mark
                              key={idx}
                              className="bg-amber-200/80 text-navy font-semibold px-0.5 rounded-[2px]"
                            >
                              {part.slice(2, -2)}
                            </mark>
                          ) : (
                            <span key={idx}>{part}</span>
                          ),
                        )
                      ) : (
                        <HighlightText text={h.snippet} query={deepQuery} />
                      )}
                    </p>
                    <div className="flex gap-2 pt-0.5">
                      {h.sourceType === 'DOCUMENT' && (
                        <button
                          type="button"
                          onClick={() => onOpenDocument(h.id)}
                          className="text-xs font-semibold text-navy hover:underline cursor-pointer"
                        >
                          Open Document
                        </button>
                      )}
                      {(h.sourceType === 'DOCUMENT' || h.sourceType === 'VAULT_FILE') && (
                        <button
                          type="button"
                          onClick={() => {
                            setRoiSourceType(h.sourceType as 'DOCUMENT' | 'VAULT_FILE');
                            setRoiSourceId(String(h.id));
                          }}
                          className="text-xs font-semibold text-teal-clinical hover:underline cursor-pointer"
                        >
                          Load into ROI Redactor →
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* ROI PHI Redaction Studio */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-4 space-y-4 min-w-0">
            <div className="border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-navy flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-navy" />
                Release of Information (ROI) &amp; PHI Redaction Studio
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Automatically scrub selected PHI identifiers and custom terms before generating a certified redacted PDF release packet.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={roiSourceType}
                onChange={(e) => {
                  setRoiSourceType(e.target.value as 'DOCUMENT' | 'VAULT_FILE');
                  setRoiSourceId('');
                  setRoiPreview(null);
                }}
                className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
              >
                <option value="DOCUMENT">Structured Record</option>
                <option value="VAULT_FILE">Vault File (OCR)</option>
              </select>
              <select
                value={roiSourceId}
                onChange={(e) => {
                  setRoiSourceId(e.target.value);
                  setRoiPreview(null);
                }}
                className="sm:col-span-2 text-xs border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
              >
                <option value="">Choose record to redact…</option>
                {roiSourceType === 'DOCUMENT'
                  ? documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.uid} — {d.title} {d.patientName ? `(${d.patientName})` : ''}
                      </option>
                    ))
                  : vaultFiles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.uid} — {v.title}
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <div className="text-xs font-bold text-navy mb-1.5">
                Select PHI Categories to Redact
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PHI_REDACT_OPTIONS.map((opt) => {
                  const checked = roiFields.includes(opt.key);
                  return (
                    <label
                      key={opt.key}
                      className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setRoiFields((prev) =>
                            checked ? prev.filter((k) => k !== opt.key) : [...prev, opt.key],
                          )
                        }
                      />
                      <span>{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <input
              type="text"
              value={roiCustomKeywords}
              onChange={(e) => setRoiCustomKeywords(e.target.value)}
              placeholder="Custom words/names/IDs to redact (comma-separated, e.g., Vance, Sarah Lin)"
              className="w-full text-xs border border-slate-300 rounded-md px-3 py-1.5"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={roiRecipientName}
                onChange={(e) => setRoiRecipientName(e.target.value)}
                placeholder="Recipient Full Name *"
                className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5"
              />
              <input
                type="text"
                value={roiRecipientOrg}
                onChange={(e) => setRoiRecipientOrg(e.target.value)}
                placeholder="Law Firm / Insurer / Auditor"
                className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5"
              />
              <select
                value={roiPurpose}
                onChange={(e) => setRoiPurpose(e.target.value)}
                className="text-xs border border-slate-300 rounded-md px-2.5 py-1.5 bg-white"
              >
                <option value="LEGAL">Legal / Subpoena</option>
                <option value="INSURANCE">Insurance Claim</option>
                <option value="PATIENT_REQUEST">Patient Request</option>
                <option value="AUDIT">Accreditation / MOH Audit</option>
                <option value="REFERRAL">External Specialist Referral</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={roiBusy || !roiSourceId}
                onClick={() => void runRoiRedaction(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-navy bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-navy" />
                Preview Redacted Output
              </button>
              <button
                type="button"
                disabled={roiBusy || !roiSourceId || !canManageRoiRelease(userRole)}
                onClick={() => void runRoiRedaction(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-white" />
                Issue Redacted ROI PDF &amp; Log Disclosure
              </button>
            </div>

            {roiPreview && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-teal-clinical">
                    Preview Ready · {roiPreview.redactionCount} redactions applied
                  </span>
                  <span className="font-mono text-slate-500">
                    SHA-256: {roiPreview.contentHash.slice(0, 16)}…
                  </span>
                </div>
                <pre className="text-xs font-mono bg-slate-950 text-emerald-200 rounded-md p-3 max-h-52 overflow-y-auto whitespace-pre-wrap">
                  {roiPreview.redactedText}
                </pre>
              </div>
            )}

            {/* ROI Release Audit Ledger */}
            <div className="border-t border-slate-200 pt-3">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                Recent ROI Disclosure Ledger ({roiReleases.length})
              </div>
              {roiReleases.length === 0 ? (
                <p className="text-xs text-slate-400">No formal ROI disclosures logged yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                  {roiReleases.map((r) => (
                    <div
                      key={r.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-navy">{r.releaseCode}</span>{' '}
                        → <span className="font-semibold text-slate-900">{r.recipientName}</span>
                        {r.recipientOrg ? ` (${r.recipientOrg})` : ''} · {r.sourceUid} ·{' '}
                        <span className="text-teal-clinical font-semibold">
                          {r.redactionCount} redacted
                        </span>
                      </div>
                      <span className="font-mono text-xs text-slate-400 shrink-0">
                        {new Date(r.releasedAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ MODAL: UPLOAD EXTERNAL FILE + GEMINI OCR ═══ */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleUploadSubmit}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-md border border-slate-200 flex flex-col"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <h3 className="text-sm font-bold text-navy flex items-center gap-2">
                <FileText className="w-4 h-4 text-navy" />
                Ingest External Scan / PDF into DMS Vault
              </h3>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Select File (PDF, PNG, JPEG, WebP — max 8 MB) *
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setUploadFile(f);
                    if (f && !uploadTitle) setUploadTitle(f.name.replace(/\.[^.]+$/, ''));
                  }}
                  className="w-full border border-slate-300 rounded-md p-2 bg-slate-50"
                />
              </div>
              <input
                required
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Document title (e.g., Signed Anesthesia Consent — Ward 4)"
                className="w-full border border-slate-300 rounded-md px-3 py-2"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value)}
                  className="border border-slate-300 rounded-md px-2.5 py-2 bg-white"
                >
                  <option value="AUTO">Auto-Detect Category (OCR)</option>
                  {Object.entries(VAULT_CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <select
                  value={uploadDept}
                  onChange={(e) => setUploadDept(e.target.value)}
                  className="border border-slate-300 rounded-md px-2.5 py-2 bg-white"
                >
                  <option value="ADMIN">ADMIN</option>
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  value={uploadMrn}
                  onChange={(e) => setUploadMrn(e.target.value)}
                  placeholder="Patient MRN (optional — OCR auto-fills)"
                  className="border border-slate-300 rounded-md px-3 py-2"
                />
                <input
                  value={uploadPatientName}
                  onChange={(e) => setUploadPatientName(e.target.value)}
                  placeholder="Patient Name (optional)"
                  className="border border-slate-300 rounded-md px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  value={uploadVendor}
                  onChange={(e) => setUploadVendor(e.target.value)}
                  placeholder="Vendor / Lab Name (optional)"
                  className="border border-slate-300 rounded-md px-3 py-2"
                />
                <select
                  value={uploadBinderId}
                  onChange={(e) => setUploadBinderId(e.target.value)}
                  className="border border-slate-300 rounded-md px-2.5 py-2 bg-white"
                >
                  <option value="">Attach to Binder (optional)</option>
                  {binders.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={uploadTags}
                  onChange={(e) => setUploadTags(e.target.value)}
                  placeholder="Tags (comma-separated)"
                  className="sm:col-span-2 border border-slate-300 rounded-md px-3 py-2"
                />
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={uploadRetention}
                  onChange={(e) => setUploadRetention(Number(e.target.value) || 7)}
                  placeholder="Retention yrs"
                  className="border border-slate-300 rounded-md px-3 py-2"
                />
              </div>
              <label className="flex items-center gap-2 pt-1 font-semibold text-navy cursor-pointer">
                <input
                  type="checkbox"
                  checked={uploadRunOcr}
                  onChange={(e) => setUploadRunOcr(e.target.checked)}
                />
                <ScanText className="w-3.5 h-3.5 text-slate-700" />
                <span>Run Gemini Multimodal OCR &amp; Auto-Index on Upload</span>
              </label>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading || !uploadFile}
                className="px-4 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-40 cursor-pointer"
              >
                {uploading ? 'Uploading & Indexing…' : 'Vault File'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ═══ MODAL: PUBLISH NEW SOP / POLICY ═══ */}
      {showCreatePolicy && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePolicy}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-md border border-slate-200 flex flex-col"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <h3 className="text-sm font-bold text-navy">
                Publish Controlled Hospital Policy / SOP
              </h3>
              <button
                type="button"
                onClick={() => setShowCreatePolicy(false)}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={polCode}
                  onChange={(e) => setPolCode(e.target.value)}
                  placeholder="Code (auto if blank)"
                  className="border border-slate-300 rounded-md px-2.5 py-2 font-mono"
                />
                <input
                  required
                  value={polTitle}
                  onChange={(e) => setPolTitle(e.target.value)}
                  placeholder="Policy / SOP Title *"
                  className="sm:col-span-2 border border-slate-300 rounded-md px-2.5 py-2"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={polCategory}
                  onChange={(e) => setPolCategory(e.target.value)}
                  className="border border-slate-300 rounded-md px-2 py-2 bg-white"
                >
                  {Object.entries(POLICY_CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <input
                  value={polVersion}
                  onChange={(e) => setPolVersion(e.target.value)}
                  placeholder="Version (e.g., 1.0)"
                  className="border border-slate-300 rounded-md px-2.5 py-2"
                />
                <input
                  type="date"
                  value={polReviewDate}
                  onChange={(e) => setPolReviewDate(e.target.value)}
                  className="border border-slate-300 rounded-md px-2.5 py-2"
                />
              </div>
              <input
                value={polSummary}
                onChange={(e) => setPolSummary(e.target.value)}
                placeholder="Executive summary (1-2 sentences)"
                className="w-full border border-slate-300 rounded-md px-3 py-2"
              />
              <textarea
                required
                rows={7}
                value={polBody}
                onChange={(e) => setPolBody(e.target.value)}
                placeholder="Full controlled SOP / Policy text…"
                className="w-full border border-slate-300 rounded-md px-3 py-2 font-mono"
              />
              <label className="flex items-center gap-2 font-semibold text-navy cursor-pointer">
                <input
                  type="checkbox"
                  checked={polMandatory}
                  onChange={(e) => setPolMandatory(e.target.checked)}
                />
                <span>Require mandatory Read-and-Acknowledge attestation from all staff</span>
              </label>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowCreatePolicy(false)}
                className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-md bg-navy text-xs font-semibold text-white cursor-pointer"
              >
                Publish Policy
              </button>
            </div>
          </form>
        </div>
      )}

      {studioFile && (
        <PdfStudioModal
          file={studioFile}
          userName={userName || userEmail}
          userRole={userRole}
          onClose={() => setStudioFile(null)}
          onChanged={() => {
            void loadVault();
            void loadRoiReleases();
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
}
