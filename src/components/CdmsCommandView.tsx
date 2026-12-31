import React, {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  Archive,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  FileKey2,
  FileSearch,
  GitBranch,
  KeyRound,
  Layers,
  Lock,
  Mail,
  Plus,
  Printer,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {authFetch} from '../lib/firebase.ts';
import {
  ACCREDITATION_FRAMEWORKS,
  BRIDGE_STATUS_LABELS,
  REFERRAL_STATUS_LABELS,
  summarizeRedactionChecklist,
  type AccreditationFrameworkCode,
  type RedactionCheckItem,
} from '../shared/cdms-leadership.ts';
import {ClinicalQrCode} from './ClinicalQrCode.tsx';
import {AiGovernancePanel} from './AiGovernancePanel.tsx';

export type CommandTabId =
  | 'overview'
  | 'binders'
  | 'roi'
  | 'envelopes'
  | 'referrals'
  | 'routing'
  | 'bridge'
  | 'packs'
  | 'outbox'
  | 'ai'
  | 'whitepaper';

interface IntelligenceData {
  generatedAt: string;
  kpis: Record<string, number>;
  impact: {paperPagesSaved: number; adminHoursSaved: number; estimatedCostSavedUsd: number};
  weeklyTrends: Array<{week: string; created: number; finalized: number; unsignedConsents: number}>;
  departments: Array<{
    departmentCode: string;
    total: number;
    finalized: number;
    pendingCosign: number;
    breached: number;
    completionRatePct: number;
    avgTurnaroundHours: number;
  }>;
}

interface PickerDoc {
  id: number;
  uid: string;
  title: string;
  templateCode: string;
  departmentCode: string;
  patientName: string;
  patientMrn: string;
  status: string;
}

interface BinderRow {
  id: number;
  binderCode: string;
  framework: AccreditationFrameworkCode;
  title: string;
  departmentCode: string;
  documentCount: number;
  auditEventCount: number;
  legalHoldCount: number;
  manifestHash: string;
  createdAt: string;
}

interface RoiRow {
  id: number;
  requestCode: string;
  requesterName: string;
  requesterEmail: string;
  relationship: string;
  patientMrn: string;
  patientName: string;
  purpose: string;
  status: string;
  redactionChecklistJson: RedactionCheckItem[];
  feeAmountCents: number;
  feeCurrency: string;
  feeStatus: string;
  hasPasscode: boolean;
  deliveryUrl: string;
  receiptConfirmedAt: string | null;
}

interface RedactionRow {
  id: number;
  redactionCode: string;
  title: string;
  sourceRef: string;
  reason: string;
  originalHash: string;
  redactedHash: string;
  tsaSerialNumber: string;
  createdAt: string;
}

interface EnvelopeRow {
  id: number;
  envelopeCode: string;
  title: string;
  status: string;
  requireOtp: boolean;
  signers: Array<{id: number; signOrder: number; signerName: string; signerEmail: string; signerRole: string; status: string; hasOtp: boolean}>;
}

interface ReferralRow {
  id: number;
  packetCode: string;
  patientName: string;
  toFacilityName: string;
  urgency: string;
  status: string;
  viewCount: number;
  hasPasscode: boolean;
  shareUrl: string;
  expiresAt: string;
  documentIdsJson: number[];
}

interface RoutingRuleRow {
  id: number;
  name: string;
  departmentCode: string;
  documentType: string;
  requiredExtraRole: string;
  slaHours: number;
  escalationEmail: string;
}

interface DelegationRow {
  id: number;
  delegatorEmail: string;
  delegateEmail: string;
  departmentCode: string;
  reason: string;
  endsAt: string;
  isActive: boolean;
}

interface BridgeTokenRow {
  id: number;
  tokenPrefix: string;
  label: string;
  sourceEmrName: string;
  callbackUrl: string;
  ingestCount: number;
  status: string;
}

interface BridgeItemRow {
  id: number;
  ingestCode: string;
  sourceEmrName: string;
  patientMrn: string;
  departmentCode: string;
  documentTitle: string;
  fileName: string;
  qrSealCode: string;
  status: string;
  hasFile: boolean;
  pushBackStatusCode: number | null;
  pushBackError: string;
}

interface TemplatePackRow {
  packCode: string;
  title: string;
  authority: string;
  latestVersion: string;
  previousVersion: string;
  summary: string;
  departmentCodes: string[];
  formCount: number;
  highlightChanges: string[];
  installedVersion: string | null;
  updateAvailable: boolean;
}

interface OutboxRow {
  id: number;
  messageCode: string;
  channel: string;
  category: string;
  recipient: string;
  subject: string;
  body: string;
  status: string;
  createdAt: string;
}

interface TsaTokenRow {
  serialNumber: string;
  subjectType: string;
  subjectRef: string;
  algorithm: string;
  issuedAt: string;
}

const TABS: Array<{id: CommandTabId; label: string; icon: React.ComponentType<{className?: string}>}> = [
  {id: 'overview', label: 'KPIs & Trends', icon: Activity},
  {id: 'binders', label: 'Audit Binders', icon: Archive},
  {id: 'roi', label: 'ROI & Redaction', icon: ClipboardCheck},
  {id: 'envelopes', label: 'Multi-Sign', icon: FileKey2},
  {id: 'referrals', label: 'Referrals', icon: Send},
  {id: 'routing', label: 'Routing & SLA', icon: GitBranch},
  {id: 'bridge', label: 'EMR Bridge', icon: Printer},
  {id: 'packs', label: 'Template Packs', icon: Layers},
  {id: 'outbox', label: 'TSA & Outbox', icon: Mail},
  {id: 'ai', label: 'AI Studio', icon: Sparkles},
  {id: 'whitepaper', label: 'White Paper', icon: BookOpen},
];

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

export function CdmsCommandView({
  initialTab = 'overview',
  initialTabNonce = 0,
}: {
  initialTab?: CommandTabId;
  initialTabNonce?: number;
}) {
  const [tab, setTab] = useState<CommandTabId>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, initialTabNonce]);
  const [toast, setToast] = useState<{tone: 'ok' | 'err'; text: string} | null>(null);
  const [loading, setLoading] = useState(false);

  const [intel, setIntel] = useState<IntelligenceData | null>(null);
  const [binders, setBinders] = useState<BinderRow[]>([]);
  const [roiList, setRoiList] = useState<RoiRow[]>([]);
  const [redactions, setRedactions] = useState<RedactionRow[]>([]);
  const [envelopes, setEnvelopes] = useState<EnvelopeRow[]>([]);
  const [referrals, setReferrals] = useState<ReferralRow[]>([]);
  const [pickerDocs, setPickerDocs] = useState<PickerDoc[]>([]);
  const [pickerQuery, setPickerQuery] = useState('');
  const [selectedRefDocIds, setSelectedRefDocIds] = useState<number[]>([]);
  const [rules, setRules] = useState<RoutingRuleRow[]>([]);
  const [delegations, setDelegations] = useState<DelegationRow[]>([]);
  const [bridgeTokens, setBridgeTokens] = useState<BridgeTokenRow[]>([]);
  const [bridgeItems, setBridgeItems] = useState<BridgeItemRow[]>([]);
  const [packs, setPacks] = useState<TemplatePackRow[]>([]);
  const [outbox, setOutbox] = useState<OutboxRow[]>([]);
  const [tsaTokens, setTsaTokens] = useState<TsaTokenRow[]>([]);
  const [tsaInfo, setTsaInfo] = useState<{keyId: string; algorithm: string; authority: string} | null>(null);
  const [tsaVerifyResult, setTsaVerifyResult] = useState<{serialNumber: string; valid: boolean; algorithm: string} | null>(null);
  const [whitePaperMd, setWhitePaperMd] = useState('');

  // Forms
  const [binderForm, setBinderForm] = useState({framework: 'JCI' as AccreditationFrameworkCode, title: 'JCI Accreditation Readiness Bundle', departmentCode: 'ALL', dateFrom: '', dateTo: ''});
  const [aiProposedRegions, setAiProposedRegions] = useState<Array<{pageIndex: number; x: number; y: number; width: number; height: number; label: string}>>([]);
  const [aiJump, setAiJump] = useState<{tool: 'pii' | 'coach' | 'plain' | 'referral' | 'builder' | 'policy'; referralId?: string; packCode?: string}>({tool: 'pii'});
  const [redactForm, setRedactForm] = useState({title: 'Privacy-Redacted Release Copy', sourceRef: '', reason: 'Third-party PII removal', x: 8, y: 18, width: 42, height: 6, fileBase64: ''});
  const [roiEditCode, setRoiEditCode] = useState<Record<number, {passcode: string; expiryDays: number; feeAmountCents: number; feeStatus: string}>>({});
  const [envForm, setEnvForm] = useState({title: '', requireOtp: true, signerName: '', signerEmail: '', signerRole: 'PATIENT', witnessName: '', witnessEmail: ''});
  const [refForm, setRefForm] = useState({patientName: '', patientMrn: '', fromDepartmentCode: 'GEN', toFacilityName: '', toClinicianName: '', toClinicianEmail: '', urgency: 'ROUTINE' as 'ROUTINE' | 'URGENT' | 'STAT', clinicalSummary: '', passcode: '', expiryDays: 14});
  const [ruleForm, setRuleForm] = useState({name: '', departmentCode: 'SURG', documentType: 'CONSENT', riskLevel: 'HIGH', requiredExtraRole: 'ATTENDING', slaHours: 2, escalationEmail: ''});
  const [delForm, setDelForm] = useState({delegateEmail: '', delegateName: '', departmentCode: 'ALL', reason: 'Shift Handover', startsAt: new Date().toISOString().slice(0, 16), endsAt: new Date(Date.now() + 86_400_000 * 3).toISOString().slice(0, 16)});
  const [bridgeTokenForm, setBridgeTokenForm] = useState({label: 'Clinic Virtual Printer Agent', sourceEmrName: 'OpenMRS / Local EMR', defaultDepartmentCode: 'HIM', callbackUrl: ''});
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadMrn, setUploadMrn] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [packetCheckIds, setPacketCheckIds] = useState<number[]>([]);
  const [packetCheckResult, setPacketCheckResult] = useState<{valid: boolean; issues: Array<{severity: string; documentUid: string; message: string}>} | null>(null);
  const [slaScanResult, setSlaScanResult] = useState<Array<{documentUid: string; title: string; departmentCode: string; elapsedHours: number; slaHours: number}> | null>(null);
  const [activeCertificate, setActiveCertificate] = useState<{certificateCode: string; sealHash: string; tsaSerialNumber?: string; timestampAuthority: string; keyId?: string} | null>(null);
  const [expandedPack, setExpandedPack] = useState<string | null>(null);
  const [digests, setDigests] = useState<Array<{digestCode: string; periodLabel: string; generatedAt: string; totalDocuments: number; finalizedDocuments: number; unsignedConsents: number; tsaSerialNumber: string}>>([]);
  const [retentionResult, setRetentionResult] = useState<{dryRun: boolean; eligibleCount: number; archivedCount: number; protectedByLegalHoldCount: number; tsaSerialNumber: string | null} | null>(null);
  const [bridgeFormat, setBridgeFormat] = useState<'JSON' | 'HL7_MDM' | 'FHIR_DOCREF'>('JSON');
  const [dispatchedPreview, setDispatchedPreview] = useState<{format: string; body: string} | null>(null);
  const [packForm, setPackForm] = useState({packCode: '', title: '', authority: '', latestVersion: '1.0.0', summary: '', departmentCodes: 'GEN,HIM', keyForms: '', highlightChanges: ''});

  const notify = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({tone, text});
    setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4500);
  }, []);

  const copyText = useCallback(async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(`${label} copied.`);
    } catch {
      notify('Unable to copy automatically.', 'err');
    }
  }, [notify]);

  const loadPickerDocs = useCallback(async (q: string) => {
    const res = await authFetch(`/api/v1/leadership/documents/picker?q=${encodeURIComponent(q)}`);
    if (res.ok) setPickerDocs((await res.json()).documents ?? []);
  }, []);

  const loadTab = useCallback(async (target: CommandTabId) => {
    setLoading(true);
    try {
      if (target === 'overview') {
        const [iRes, dRes] = await Promise.all([
          authFetch('/api/v1/leadership/intelligence'),
          authFetch('/api/v1/leadership/digests'),
        ]);
        if (iRes.ok) setIntel((await iRes.json()) as IntelligenceData);
        if (dRes.ok) setDigests((await dRes.json()).digests ?? []);
      } else if (target === 'binders') {
        const res = await authFetch('/api/v1/leadership/binders');
        if (res.ok) setBinders((await res.json()).binders ?? []);
      } else if (target === 'roi') {
        const [rRes, redRes] = await Promise.all([
          authFetch('/api/v1/leadership/roi'),
          authFetch('/api/v1/leadership/redactions'),
        ]);
        if (rRes.ok) setRoiList((await rRes.json()).requests ?? []);
        if (redRes.ok) setRedactions((await redRes.json()).records ?? []);
      } else if (target === 'envelopes') {
        const res = await authFetch('/api/v1/leadership/envelopes');
        if (res.ok) setEnvelopes((await res.json()).envelopes ?? []);
      } else if (target === 'referrals') {
        const res = await authFetch('/api/v1/leadership/referrals');
        if (res.ok) setReferrals((await res.json()).referrals ?? []);
        void loadPickerDocs(pickerQuery);
      } else if (target === 'routing') {
        const res = await authFetch('/api/v1/leadership/routing-rules');
        if (res.ok) {
          const d = await res.json();
          setRules(d.rules ?? []);
          setDelegations(d.delegations ?? []);
        }
        void loadPickerDocs('');
      } else if (target === 'bridge') {
        const [tRes, iRes] = await Promise.all([
          authFetch('/api/v1/leadership/bridge/tokens'),
          authFetch('/api/v1/leadership/bridge/items'),
        ]);
        if (tRes.ok) setBridgeTokens((await tRes.json()).tokens ?? []);
        if (iRes.ok) setBridgeItems((await iRes.json()).items ?? []);
      } else if (target === 'packs') {
        const res = await authFetch('/api/v1/leadership/template-packs');
        if (res.ok) setPacks((await res.json()).packs ?? []);
      } else if (target === 'outbox') {
        const [oRes, tRes] = await Promise.all([
          authFetch('/api/v1/leadership/outbox'),
          authFetch('/api/v1/leadership/tsa/tokens'),
        ]);
        if (oRes.ok) setOutbox((await oRes.json()).messages ?? []);
        if (tRes.ok) {
          const td = await tRes.json();
          setTsaInfo(td.authority ?? null);
          setTsaTokens(td.tokens ?? []);
        }
      } else if (target === 'whitepaper') {
        const res = await fetch('/api/v1/public/white-paper');
        if (res.ok) setWhitePaperMd((await res.json()).markdown ?? '');
      }
    } catch {
      notify('Could not refresh section data.', 'err');
    } finally {
      setLoading(false);
    }
  }, [loadPickerDocs, notify, pickerQuery]);

  useEffect(() => {
    void loadTab(tab);
  }, [tab, loadTab]);

  // Helper to download authenticated binary endpoints cleanly
  const downloadAuthedFile = async (url: string, filename: string) => {
    const res = await authFetch(url);
    if (!res.ok) {
      notify('Download failed.', 'err');
      return;
    }
    downloadBlob(filename, await res.blob());
    notify(`Downloaded ${filename}.`);
  };

  const handleCreateBinder = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/v1/leadership/binders', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(binderForm),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { notify(d.error || 'Failed to build binder.', 'err'); return; }
    notify(`Binder ${d.binder?.binderCode} sealed (TSA ${d.tsa?.serialNumber}).`);
    void loadTab('binders');
  };

  const handleCreateRedaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/v1/leadership/redactions', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        sourceType: redactForm.fileBase64 ? 'UPLOAD' : 'ROI_REQUEST',
        sourceRef: redactForm.sourceRef,
        title: redactForm.title,
        reason: redactForm.reason,
        sourcePdfBase64: redactForm.fileBase64 || undefined,
        normalizedPercent: true,
        regions:
          aiProposedRegions.length > 0
            ? aiProposedRegions
            : [{pageIndex: 0, x: redactForm.x, y: redactForm.y, width: redactForm.width, height: redactForm.height, label: 'REDACTED'}],
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { notify(d.error || 'Redaction failed.', 'err'); return; }
    notify(`Redacted PDF ${d.record?.redactionCode} sealed with TSA ${d.record?.tsaSerialNumber}.`);
    setRedactForm({...redactForm, fileBase64: ''});
    setAiProposedRegions([]);
    void loadTab('roi');
  };

  const handleRoiSaveControls = async (row: RoiRow) => {
    const edits = roiEditCode[row.id];
    if (!edits) return;
    const res = await authFetch(`/api/v1/leadership/roi/${row.id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        passcode: edits.passcode.trim() || undefined,
        expiryDays: edits.expiryDays,
        feeAmountCents: edits.feeAmountCents,
        feeStatus: edits.feeStatus,
      }),
    });
    if (!res.ok) { notify('Failed to update ROI delivery settings.', 'err'); return; }
    notify(`Delivery settings updated for ${row.requestCode}.`);
    void loadTab('roi');
  };

  const handleCreateEnvelope = async (e: React.FormEvent) => {
    e.preventDefault();
    const signers = [{signerName: envForm.signerName, signerEmail: envForm.signerEmail, signerRole: envForm.signerRole}];
    if (envForm.witnessName.trim() && envForm.witnessEmail.trim()) {
      signers.push({signerName: envForm.witnessName, signerEmail: envForm.witnessEmail, signerRole: 'WITNESS'});
    }
    const res = await authFetch('/api/v1/leadership/envelopes', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({title: envForm.title, requireOtp: envForm.requireOtp, signers}),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { notify(d.error || 'Could not create envelope.', 'err'); return; }
    notify(`Envelope ${d.envelope?.envelopeCode} sent & OTP dispatched to native outbox.`);
    setEnvForm({title: '', requireOtp: true, signerName: '', signerEmail: '', signerRole: 'PATIENT', witnessName: '', witnessEmail: ''});
    void loadTab('envelopes');
  };

  const handleCreateReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/v1/leadership/referrals', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        ...refForm,
        documentIds: selectedRefDocIds,
        passcode: refForm.passcode.trim() || undefined,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { notify(d.error || 'Could not create referral packet.', 'err'); return; }
    notify(`Referral ${d.referral?.packetCode} sealed (${selectedRefDocIds.length} doc(s)) & queued in outbox.`);
    setSelectedRefDocIds([]);
    setRefForm({patientName: '', patientMrn: '', fromDepartmentCode: 'GEN', toFacilityName: '', toClinicianName: '', toClinicianEmail: '', urgency: 'ROUTINE', clinicalSummary: '', passcode: '', expiryDays: 14});
    void loadTab('referrals');
  };

  const handleBridgeUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTitle.trim()) return;
    const fileBase64 = uploadFile ? await readFileAsBase64(uploadFile) : '';
    const res = await authFetch('/api/v1/leadership/bridge/test-drop', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        documentTitle: uploadTitle.trim(),
        patientMrn: uploadMrn.trim(),
        fileName: uploadFile?.name || 'manual-print.pdf',
        fileBase64,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { notify(d.error || 'Upload failed.', 'err'); return; }
    notify(`Sealed & queued ${d.item?.ingestCode} (TSA ${d.tsaSerialNumber}).`);
    setUploadTitle('');
    setUploadMrn('');
    setUploadFile(null);
    void loadTab('bridge');
  };

  const handleValidatePacket = async () => {
    if (packetCheckIds.length === 0) { notify('Select at least one document to validate.', 'err'); return; }
    const res = await authFetch('/api/v1/leadership/packets/validate', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({documentIds: packetCheckIds}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { notify((data as {error?: string}).error || 'Packet validation failed.', 'err'); return; }
    setPacketCheckResult(data);
  };

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-teal-700">
            <ShieldCheck className="w-3.5 h-3.5" />
            Self-Hosted Sovereign Stack · Zero 3rd-Party Lock-In
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">Compliance & Portability Command Center</h1>
          <p className="text-xs text-slate-500">
            Ed25519 TSA, native notification/OTP dispatcher, real PDF/ZIP binders, PDF redaction, EMR bridge & platform white paper.
          </p>
        </div>
        <button onClick={() => void loadTab(tab)} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 self-start">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {toast && (
        <div className={`text-xs font-medium rounded-lg px-3.5 py-2.5 border ${toast.tone === 'ok' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'}`}>
          {toast.text}
        </div>
      )}

      <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button key={t.id} onClick={() => setTab(t.id)} className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* ── OVERVIEW + RECHARTS TREND CHART ── */}
      {tab === 'overview' && intel && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard label="Unsigned Consents" value={intel.kpis['unsignedConsents'] ?? 0} tone={(intel.kpis['unsignedConsents'] ?? 0) > 0 ? 'amber' : 'teal'} sub="Exposure requiring final sign" />
            <KpiCard label="SLA Breaches" value={intel.kpis['slaBreaches'] ?? 0} tone={(intel.kpis['slaBreaches'] ?? 0) > 0 ? 'rose' : 'emerald'} sub={`${intel.kpis['pendingCosigns'] ?? 0} pending co-signs`} />
            <KpiCard label="TSA Seals Issued" value={intel.kpis['tsaTokensIssued'] ?? 0} tone="teal" sub="Native Ed25519 timestamps" />
            <KpiCard label="Native Outbox Sent" value={intel.kpis['outboxDelivered'] ?? 0} tone="slate" sub="OTP, referrals & SLA alerts" />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">6-Week Document Compliance Trend</h2>
              <span className="text-[11px] text-slate-500">Created vs Finalized vs Unsigned Consents</span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={intel.weeklyTrends ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="week" tick={{fontSize: 11}} />
                  <YAxis tick={{fontSize: 11}} allowDecimals={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="created" stroke="#0f172a" fill="#cbd5e1" name="Created" />
                  <Area type="monotone" dataKey="finalized" stroke="#0f766e" fill="#99f6e4" name="Finalized" />
                  <Area type="monotone" dataKey="unsignedConsents" stroke="#d97706" fill="#fde68a" name="Unsigned Consents" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-gradient-to-br from-teal-700 to-slate-900 text-white rounded-xl p-4">
              <div className="text-[11px] uppercase tracking-wide text-teal-200 font-semibold">Paper Eliminated</div>
              <div className="text-2xl font-bold mt-1">{intel.impact.paperPagesSaved.toLocaleString()} pages</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Admin Time Saved</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{intel.impact.adminHoursSaved.toLocaleString()} hrs</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Estimated Savings</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1">${intel.impact.estimatedCostSavedUsd.toLocaleString()}</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Executive Compliance Digests (Scheduled Daily + On-Demand)</h2>
                <p className="text-[11px] text-slate-500">Ed25519 TSA-sealed PDF snapshots dispatched directly into your native outbox.</p>
              </div>
              <button
                onClick={async () => {
                  const res = await authFetch('/api/v1/leadership/digests/generate', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({})});
                  const d = await res.json().catch(() => ({}));
                  if (res.ok) {
                    notify(`Executive digest ${d.snapshot?.digestCode} sealed & dispatched.`);
                    void loadTab('overview');
                  } else {
                    notify(d.error || 'Could not generate digest.', 'err');
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium shrink-0"
              >
                Generate Digest PDF
              </button>
            </div>
            {digests.length > 0 && (
              <div className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
                {digests.slice(0, 5).map((dg) => (
                  <div key={dg.digestCode} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono font-semibold text-teal-800">{dg.digestCode}</span>{' '}
                      <span className="text-slate-700">{dg.periodLabel}</span>
                      <div className="text-[11px] text-slate-500">
                        {dg.finalizedDocuments}/{dg.totalDocuments} finalized · {dg.unsignedConsents} unsigned consents · TSA {dg.tsaSerialNumber}
                      </div>
                    </div>
                    <button
                      onClick={() => void downloadAuthedFile(`/api/v1/leadership/digests/${encodeURIComponent(dg.digestCode)}/pdf`, `${dg.digestCode}.pdf`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-50 shrink-0"
                    >
                      <Download className="w-3 h-3" /> PDF
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── AUDIT BINDERS (REAL BINARY ZIP + PDF + VERSION DIFFS + SHARE LOGS + TSA) ── */}
      {tab === 'binders' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form onSubmit={handleCreateBinder} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 h-fit">
              <h2 className="text-sm font-semibold text-slate-900">Build Accredited Audit Binder</h2>
              <select value={binderForm.framework} onChange={(e) => setBinderForm({...binderForm, framework: e.target.value as AccreditationFrameworkCode})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300">
                {ACCREDITATION_FRAMEWORKS.map((f) => <option key={f.code} value={f.code}>{f.label}</option>)}
              </select>
              <input required value={binderForm.title} onChange={(e) => setBinderForm({...binderForm, title: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
              <div className="grid grid-cols-2 gap-2">
                <input value={binderForm.departmentCode} onChange={(e) => setBinderForm({...binderForm, departmentCode: e.target.value})} placeholder="ALL or SURG" className="px-3 py-2 text-xs rounded-lg border border-slate-300" />
                <input type="date" value={binderForm.dateFrom} onChange={(e) => setBinderForm({...binderForm, dateFrom: e.target.value})} className="px-3 py-2 text-xs rounded-lg border border-slate-300" />
              </div>
              <button type="submit" className="w-full py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium">Seal Binder with Ed25519 TSA</button>
            </form>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              <div className="px-4 py-3 text-sm font-semibold text-slate-900">Sealed Accreditation Binders ({binders.length})</div>
              {binders.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 text-center">No binders yet. Each bundle exports a real `.zip` with PDFs, version diffs, share/view logs, audit CSV &amp; TSA proof.</div>
              ) : binders.map((b) => (
                <div key={b.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-teal-800">{b.binderCode}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">{b.framework}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{b.title}</div>
                    <div className="text-[11px] text-slate-500">{b.documentCount} docs · {b.auditEventCount} audits · {b.legalHoldCount} holds · includes diffs &amp; share logs</div>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button onClick={() => void downloadAuthedFile(`/api/v1/leadership/binders/${b.id}/zip`, `${b.binderCode}.zip`)} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800">
                      <Download className="w-3.5 h-3.5" /> ZIP + PDFs
                    </button>
                    <button onClick={() => void downloadAuthedFile(`/api/v1/leadership/binders/${b.id}/export`, `${b.binderCode}.json`)} className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 hover:bg-slate-50">
                      JSON
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Automated Retention Cold-Archive Scheduler</h2>
                <p className="text-[11px] text-slate-500">Runs daily automatically. Records under active Legal Hold are strictly skipped and never archived.</p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={async () => {
                    const res = await authFetch('/api/v1/leadership/retention/scan', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({dryRun: true})});
                    const d = await res.json().catch(() => ({}));
                    if (res.ok) { setRetentionResult(d); notify(`Dry-run: ${d.eligibleCount} eligible, ${d.protectedByLegalHoldCount} protected by legal hold.`); }
                    else notify(d.error || 'Retention preview failed.', 'err');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium"
                >
                  Dry-Run Preview
                </button>
                <button
                  onClick={async () => {
                    const res = await authFetch('/api/v1/leadership/retention/scan', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({dryRun: false})});
                    const d = await res.json().catch(() => ({}));
                    if (res.ok) { setRetentionResult(d); notify(`Archived ${d.archivedCount} record(s); skipped ${d.protectedByLegalHoldCount} on legal hold.`); }
                    else notify(d.error || 'Archive execution requires authorized role.', 'err');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
                >
                  Run Cold-Archive Now
                </button>
              </div>
            </div>
            {retentionResult && (
              <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-700">
                <span className="font-semibold">{retentionResult.dryRun ? 'Preview' : 'Executed'}:</span>{' '}
                {retentionResult.eligibleCount} eligible · {retentionResult.archivedCount} transitioned to COLD_ARCHIVED ·{' '}
                {retentionResult.protectedByLegalHoldCount} skipped (Legal Hold)
                {retentionResult.tsaSerialNumber ? ` · TSA ${retentionResult.tsaSerialNumber}` : ''}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── ROI CONTROLS + TRUE SERVER-SIDE PDF REDACTION STUDIO ── */}
      {tab === 'roi' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form onSubmit={handleCreateRedaction} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 h-fit">
              <div className="flex items-center gap-2">
                <FileSearch className="w-4 h-4 text-slate-700" />
                <h2 className="text-sm font-semibold text-slate-900">Permanent PDF Redaction Studio</h2>
              </div>
              <input required placeholder="Document title" value={redactForm.title} onChange={(e) => setRedactForm({...redactForm, title: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
              <input placeholder="ROI / Doc reference" value={redactForm.sourceRef} onChange={(e) => setRedactForm({...redactForm, sourceRef: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
              <input placeholder="Reason" value={redactForm.reason} onChange={(e) => setRedactForm({...redactForm, reason: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
              <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                <input type="number" value={redactForm.x} onChange={(e) => setRedactForm({...redactForm, x: Number(e.target.value)})} className="px-2 py-1.5 rounded border border-slate-300" title="X %" />
                <input type="number" value={redactForm.y} onChange={(e) => setRedactForm({...redactForm, y: Number(e.target.value)})} className="px-2 py-1.5 rounded border border-slate-300" title="Y %" />
                <input type="number" value={redactForm.width} onChange={(e) => setRedactForm({...redactForm, width: Number(e.target.value)})} className="px-2 py-1.5 rounded border border-slate-300" title="Width %" />
                <input type="number" value={redactForm.height} onChange={(e) => setRedactForm({...redactForm, height: Number(e.target.value)})} className="px-2 py-1.5 rounded border border-slate-300" title="Height %" />
              </div>
              <input
                type="file"
                accept="application/pdf"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setRedactForm({...redactForm, fileBase64: await readFileAsBase64(file), title: file.name});
                }}
                className="text-[11px] w-full"
              />
              {aiProposedRegions.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 flex items-center justify-between gap-2">
                  <span>{aiProposedRegions.length} AI-proposed box{aiProposedRegions.length === 1 ? '' : 'es'} queued for manual review.</span>
                  <button
                    type="button"
                    onClick={() => setAiProposedRegions([])}
                    className="font-semibold underline shrink-0"
                  >
                    Clear
                  </button>
                </div>
              )}
              <button type="submit" className="w-full py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800">
                Burn Black Masks & Seal PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiJump({tool: 'pii'});
                  setTab('ai');
                }}
                className="w-full py-1.5 rounded-lg border border-teal-300 bg-teal-50 text-teal-800 text-[11px] font-medium inline-flex items-center justify-center gap-1.5 hover:bg-teal-100"
              >
                <Sparkles className="w-3.5 h-3.5" /> AI Scan for Proposed PII Boxes
              </button>
            </form>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              <div className="px-4 py-3 text-sm font-semibold text-slate-900">Sealed Redacted PDFs ({redactions.length})</div>
              {redactions.length === 0 ? (
                <div className="p-5 text-xs text-slate-500 text-center">No redacted PDFs generated yet. Metadata is stripped and SHA-256 pre/post hashes are TSA-stamped.</div>
              ) : redactions.map((rec) => (
                <div key={rec.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-teal-800">{rec.redactionCode} · <span className="text-slate-500 font-normal">TSA {rec.tsaSerialNumber}</span></div>
                    <div className="font-medium text-slate-900 truncate">{rec.title}</div>
                  </div>
                  <button onClick={() => void downloadAuthedFile(`/api/v1/leadership/redactions/${rec.id}/pdf`, `${rec.redactionCode}.pdf`)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 shrink-0">
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <div className="px-4 py-3 text-sm font-semibold text-slate-900">ROI Queue & Delivery Controls ({roiList.length})</div>
            {roiList.map((r) => {
              const summary = summarizeRedactionChecklist(r.redactionChecklistJson);
              const edit = roiEditCode[r.id] ?? {passcode: '', expiryDays: 14, feeAmountCents: r.feeAmountCents, feeStatus: r.feeStatus};
              return (
                <div key={r.id} className="p-4 space-y-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono font-semibold text-slate-800">{r.requestCode} · {r.status} {r.hasPasscode ? '· 🔒' : ''}</div>
                      <div className="text-sm font-semibold text-slate-900">{r.patientName} ({r.patientMrn})</div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button onClick={() => void copyText(r.deliveryUrl, 'ROI delivery link')} className="px-2.5 py-1 text-[11px] rounded border border-slate-300 hover:bg-slate-50">Copy Link</button>
                      <button
                        onClick={async () => {
                          const res = await authFetch(`/api/v1/leadership/roi/${r.id}`, {
                            method: 'PATCH',
                            headers: {'Content-Type': 'application/json'},
                            body: JSON.stringify({status: 'APPROVED_READY', redactionChecklist: r.redactionChecklistJson}),
                          });
                          const d = await res.json().catch(() => ({}));
                          if (!res.ok) notify(d.error || 'Blocked.', 'err');
                          else { notify(`Approved ${r.requestCode}.`); void loadTab('roi'); }
                        }}
                        className="px-2.5 py-1 text-[11px] rounded bg-teal-700 text-white"
                      >
                        Approve ({summary.done}/{summary.total})
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    {r.redactionChecklistJson.map((item) => (
                      <label key={item.key} className="flex items-start gap-2 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={async () => {
                            const updated = r.redactionChecklistJson.map((i) => i.key === item.key ? {...i, checked: !i.checked} : i);
                            const res = await authFetch(`/api/v1/leadership/roi/${r.id}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({redactionChecklist: updated})});
                            if (!res.ok) {
                              const d = await res.json().catch(() => ({}));
                              notify((d as {error?: string}).error || 'Could not update checklist.', 'err');
                              return;
                            }
                            setRoiList((prev) => prev.map((x) => x.id === r.id ? {...x, redactionChecklistJson: updated} : x));
                          }}
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <input type="password" placeholder="Set passcode" value={edit.passcode} onChange={(e) => setRoiEditCode({...roiEditCode, [r.id]: {...edit, passcode: e.target.value}})} className="px-2 py-1 rounded border border-slate-300 w-32" />
                    <input type="number" min={1} max={90} value={edit.expiryDays} onChange={(e) => setRoiEditCode({...roiEditCode, [r.id]: {...edit, expiryDays: Number(e.target.value) || 14}})} className="px-2 py-1 rounded border border-slate-300 w-20" title="Expiry days" />
                    <select value={edit.feeStatus} onChange={(e) => setRoiEditCode({...roiEditCode, [r.id]: {...edit, feeStatus: e.target.value}})} className="px-2 py-1 rounded border border-slate-300">
                      <option value="WAIVED">Fee Waived</option><option value="PENDING">Fee Pending</option><option value="PAID">Fee Paid</option>
                    </select>
                    <button onClick={() => void handleRoiSaveControls(r)} className="px-2.5 py-1 rounded bg-slate-900 text-white">Save Controls</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── MULTI-SIGN ENVELOPES (CREATE + NATIVE OTP + ED25519 TSA CERT) ── */}
      {tab === 'envelopes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={handleCreateEnvelope} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 h-fit">
            <h2 className="text-sm font-semibold text-slate-900">Create Multi-Party Envelope</h2>
            <input required placeholder="Envelope title (e.g. Surgical Consent)" value={envForm.title} onChange={(e) => setEnvForm({...envForm, title: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <input required placeholder="Signer #1 name" value={envForm.signerName} onChange={(e) => setEnvForm({...envForm, signerName: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <input required type="email" placeholder="Signer #1 email" value={envForm.signerEmail} onChange={(e) => setEnvForm({...envForm, signerEmail: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <select value={envForm.signerRole} onChange={(e) => setEnvForm({...envForm, signerRole: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300">
              <option value="PATIENT">Patient</option><option value="GUARDIAN">Guardian</option><option value="PHYSICIAN">Attending Physician</option><option value="DEPT_HEAD">Department Head</option>
            </select>
            <input placeholder="Signer #2 / Witness name (optional)" value={envForm.witnessName} onChange={(e) => setEnvForm({...envForm, witnessName: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <input type="email" placeholder="Signer #2 / Witness email (optional)" value={envForm.witnessEmail} onChange={(e) => setEnvForm({...envForm, witnessEmail: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={envForm.requireOtp} onChange={(e) => setEnvForm({...envForm, requireOtp: e.target.checked})} />
              Require Native OTP (dispatched to Outbox)
            </label>
            <button type="submit" className="w-full py-2 rounded-lg bg-teal-700 text-white text-xs font-medium">Send Sequential Envelope</button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            {activeCertificate && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs space-y-1.5">
                <div className="font-semibold text-emerald-900 flex justify-between">
                  <span>{activeCertificate.certificateCode} · {activeCertificate.timestampAuthority}</span>
                  <button onClick={() => setActiveCertificate(null)} className="underline">Close</button>
                </div>
                <div className="font-mono text-[11px] break-all text-emerald-800">TSA Serial: {activeCertificate.tsaSerialNumber} · Key: {activeCertificate.keyId}</div>
                <div className="font-mono text-[11px] break-all text-emerald-800">Seal: {activeCertificate.sealHash}</div>
              </div>
            )}
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              <div className="px-4 py-3 text-sm font-semibold text-slate-900">Envelopes ({envelopes.length})</div>
              {envelopes.map((env) => (
                <div key={env.id} className="p-4 space-y-2">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono font-semibold text-slate-800">{env.envelopeCode} · {env.status}</div>
                      <div className="text-sm font-semibold text-slate-900">{env.title}</div>
                    </div>
                    <button
                      onClick={async () => {
                        const res = await authFetch(`/api/v1/leadership/envelopes/${env.id}/certificate`);
                        const d = await res.json().catch(() => ({}));
                        if (res.ok) setActiveCertificate(d);
                        else notify((d as {error?: string}).error || 'Unable to load TSA certificate.', 'err');
                      }}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 hover:bg-slate-50"
                    >
                      Issue TSA Certificate
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {env.signers.map((s) => (
                      <span key={s.id} className="text-[11px] px-2 py-0.5 rounded bg-slate-50 border border-slate-200">#{s.signOrder} {s.signerName} ({s.signerRole}) · {s.status}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── REFERRAL EXCHANGE WITH DOCUMENT PICKER ── */}
      {tab === 'referrals' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={handleCreateReferral} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 h-fit">
            <h2 className="text-sm font-semibold text-slate-900">Send Verified Referral</h2>
            <input required placeholder="Patient name" value={refForm.patientName} onChange={(e) => setRefForm({...refForm, patientName: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="MRN" value={refForm.patientMrn} onChange={(e) => setRefForm({...refForm, patientMrn: e.target.value})} className="px-3 py-2 text-xs rounded-lg border border-slate-300" />
              <select value={refForm.urgency} onChange={(e) => setRefForm({...refForm, urgency: e.target.value as 'ROUTINE' | 'URGENT' | 'STAT'})} className="px-3 py-2 text-xs rounded-lg border border-slate-300">
                <option value="ROUTINE">Routine</option><option value="URGENT">Urgent</option><option value="STAT">STAT</option>
              </select>
            </div>
            <input required placeholder="Receiving facility" value={refForm.toFacilityName} onChange={(e) => setRefForm({...refForm, toFacilityName: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <input type="email" placeholder="Receiving email (outbox log)" value={refForm.toClinicianEmail} onChange={(e) => setRefForm({...refForm, toClinicianEmail: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <textarea required rows={2} placeholder="Clinical referral summary…" value={refForm.clinicalSummary} onChange={(e) => setRefForm({...refForm, clinicalSummary: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <div className="border border-slate-200 rounded-lg p-2 space-y-1.5">
              <div className="text-[11px] font-medium text-slate-700">Attach Patient Records ({selectedRefDocIds.length})</div>
              <input placeholder="Search records…" value={pickerQuery} onChange={(e) => { setPickerQuery(e.target.value); void loadPickerDocs(e.target.value); }} className="w-full px-2 py-1 text-[11px] rounded border border-slate-200" />
              <div className="max-h-28 overflow-y-auto space-y-1">
                {pickerDocs.slice(0, 12).map((d) => (
                  <label key={d.id} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                    <input type="checkbox" checked={selectedRefDocIds.includes(d.id)} onChange={() => setSelectedRefDocIds((prev) => prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id])} />
                    <span className="truncate">{d.uid} · {d.title}</span>
                  </label>
                ))}
              </div>
            </div>
            <input type="password" placeholder="Optional passcode" value={refForm.passcode} onChange={(e) => setRefForm({...refForm, passcode: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
            <button type="submit" className="w-full py-2 rounded-lg bg-teal-700 text-white text-xs font-medium">Seal & Dispatch Referral</button>
          </form>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <div className="px-4 py-3 text-sm font-semibold text-slate-900">Outgoing Referral Packets ({referrals.length})</div>
            {referrals.map((r) => (
              <div key={r.id} className="p-4 flex justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-semibold text-teal-800">{r.packetCode}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100">{REFERRAL_STATUS_LABELS[r.status] || r.status}</span>
                    {r.hasPasscode && <Lock className="w-3 h-3 text-slate-500" />}
                  </div>
                  <div className="text-sm font-semibold text-slate-900">{r.patientName} → {r.toFacilityName}</div>
                  <div className="text-[11px] text-slate-500">{(r.documentIdsJson ?? []).length} attached doc(s) · Views: {r.viewCount}</div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button onClick={() => void copyText(r.shareUrl, 'Referral link')} className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-300"><Copy className="w-3 h-3" /> Copy Link</button>
                    <a href={r.shareUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-300"><ExternalLink className="w-3 h-3" /> Open</a>
                    <button
                      onClick={() => {
                        setAiJump({tool: 'referral', referralId: String(r.id)});
                        setTab('ai');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-teal-300 bg-teal-50 text-teal-800 font-medium hover:bg-teal-100"
                    >
                      <Sparkles className="w-3 h-3" /> AI Brief
                    </button>
                  </div>
                </div>
                <div className="hidden sm:block shrink-0"><ClinicalQrCode value={r.shareUrl} size={68} /></div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── ROUTING, SLA SCAN, DELEGATION & PACKET VALIDATOR ── */}
      {tab === 'routing' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={async (e) => {
              e.preventDefault();
              const res = await authFetch('/api/v1/leadership/routing-rules', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(ruleForm)});
              if (res.ok) { notify('Rule saved.'); setRuleForm({...ruleForm, name: ''}); void loadTab('routing'); }
              else { const d = await res.json().catch(() => ({})); notify((d as {error?: string}).error || 'Failed to save routing rule.', 'err'); }
            }} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex justify-between items-center">
                <h2 className="text-sm font-semibold text-slate-900">Conditional SLA Rule (Auto-Cron Every 5 min)</h2>
                <button type="button" onClick={async () => {
                  const res = await authFetch('/api/v1/leadership/routing-rules/scan-sla', {method: 'POST'});
                  const d = await res.json().catch(() => ({}));
                  if (res.ok) { setSlaScanResult(d.escalations ?? []); notify(`Scan complete: ${d.breachesFound} alert(s) dispatched to outbox.`); }
                  else notify((d as {error?: string}).error || 'SLA scan failed.', 'err');
                }} className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded bg-amber-100 text-amber-800 font-medium"><ShieldAlert className="w-3 h-3" /> Scan Now</button>
              </div>
              <input required placeholder="Rule name" value={ruleForm.name} onChange={(e) => setRuleForm({...ruleForm, name: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
              <div className="grid grid-cols-3 gap-2">
                <input value={ruleForm.departmentCode} onChange={(e) => setRuleForm({...ruleForm, departmentCode: e.target.value})} className="px-2 py-1.5 text-xs rounded border border-slate-300" />
                <input value={ruleForm.documentType} onChange={(e) => setRuleForm({...ruleForm, documentType: e.target.value})} className="px-2 py-1.5 text-xs rounded border border-slate-300" />
                <input type="number" value={ruleForm.slaHours} onChange={(e) => setRuleForm({...ruleForm, slaHours: Number(e.target.value) || 24})} className="px-2 py-1.5 text-xs rounded border border-slate-300" />
              </div>
              <input type="email" placeholder="Escalation email" value={ruleForm.escalationEmail} onChange={(e) => setRuleForm({...ruleForm, escalationEmail: e.target.value})} className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300" />
              <button type="submit" className="w-full py-2 rounded-lg bg-slate-900 text-white text-xs font-medium">Save Rule</button>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Cross-Form Visit Packet Validator</h2>
                <button onClick={() => void handleValidatePacket()} className="px-3 py-1 text-[11px] rounded bg-teal-700 text-white font-medium">Validate Selected</button>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1 border border-slate-200 rounded p-2">
                {pickerDocs.slice(0, 15).map((d) => (
                  <label key={d.id} className="flex items-center gap-1.5 text-[11px]">
                    <input type="checkbox" checked={packetCheckIds.includes(d.id)} onChange={() => setPacketCheckIds((p) => p.includes(d.id) ? p.filter((x) => x !== d.id) : [...p, d.id])} />
                    <span className="truncate">{d.uid} · {d.patientMrn || 'no MRN'} · {d.title}</span>
                  </label>
                ))}
              </div>
              {packetCheckResult && (
                <div className={`text-[11px] p-2.5 rounded border ${packetCheckResult.valid ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
                  {packetCheckResult.valid ? 'Packet IDs & signatures consistent.' : `${packetCheckResult.issues.length} issue(s) found:`}
                  {packetCheckResult.issues.map((i, idx) => <div key={idx}>• [{i.severity}] {i.message}</div>)}
                </div>
              )}
            </div>
          </div>

          {slaScanResult && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs">
              <strong>SLA Escalations ({slaScanResult.length}):</strong> {slaScanResult.length === 0 ? 'All co-signs within SLA.' : slaScanResult.map((e) => `${e.documentUid} (${e.elapsedHours}h/${e.slaHours}h)`).join(', ')}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              <div className="px-4 py-2 text-xs font-semibold bg-slate-50">Active Rules ({rules.length})</div>
              {rules.map((r) => (
                <div key={r.id} className="p-3 flex justify-between text-xs">
                  <span><strong>{r.name}</strong> ({r.departmentCode} · {r.documentType} · {r.slaHours}h)</span>
                  <button aria-label="Delete routing rule" onClick={async () => {
                    const res = await authFetch(`/api/v1/leadership/routing-rules/${r.id}`, {method: 'DELETE'});
                    if (!res.ok) { notify('Failed to remove rule.', 'err'); return; }
                    notify('Routing rule removed.');
                    void loadTab('routing');
                  }}><Trash2 className="w-3.5 h-3.5 text-slate-400 hover:text-slate-700" /></button>
                </div>
              ))}
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              const res = await authFetch('/api/v1/leadership/delegations', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(delForm)});
              if (res.ok) { notify('Delegation saved.'); void loadTab('routing'); }
              else { const d = await res.json().catch(() => ({})); notify((d as {error?: string}).error || 'Could not save delegation.', 'err'); }
            }} className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 text-xs">
              <div className="font-semibold text-slate-800 flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-slate-700" /> Shift-Handover Delegation ({delegations.filter((d) => d.isActive).length})</div>
              <div className="grid grid-cols-2 gap-2">
                <input required type="email" placeholder="Covering clinician email" value={delForm.delegateEmail} onChange={(e) => setDelForm({...delForm, delegateEmail: e.target.value})} className="px-2 py-1.5 rounded border border-slate-300" />
                <button type="submit" className="rounded bg-teal-700 text-white font-medium">Add Cover</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── EMR BRIDGE (BINARY UPLOAD + CALLBACK PUSH-BACK + WATCHER AGENT) ── */}
      {tab === 'bridge' && (
        <div className="space-y-4">
          {revealedToken && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs space-y-1.5">
              <div className="font-semibold text-amber-900">Copy Bridge Token Now (Shown Once):</div>
              <div className="flex gap-2">
                <code className="flex-1 bg-white px-2.5 py-1.5 rounded border border-amber-200 font-mono break-all">{revealedToken}</code>
                <button onClick={() => void copyText(revealedToken, 'Bridge token')} className="px-3 py-1 rounded bg-amber-700 text-white">Copy</button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="space-y-4">
              <form onSubmit={async (e) => {
                e.preventDefault();
                const res = await authFetch('/api/v1/leadership/bridge/tokens', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(bridgeTokenForm)});
                const d = await res.json().catch(() => ({}));
                if (res.ok) { setRevealedToken(d.plainTextTokenOnce); notify('Bridge token created.'); void loadTab('bridge'); }
                else notify((d as {error?: string}).error || 'Could not generate bridge token.', 'err');
              }} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center gap-2 font-semibold text-sm text-slate-900"><KeyRound className="w-4 h-4 text-slate-700" /> Bridge Token & Callback</div>
                <input required placeholder="Agent label" value={bridgeTokenForm.label} onChange={(e) => setBridgeTokenForm({...bridgeTokenForm, label: e.target.value})} className="w-full px-3 py-1.5 text-xs rounded border border-slate-300" />
                <input placeholder="Source EMR" value={bridgeTokenForm.sourceEmrName} onChange={(e) => setBridgeTokenForm({...bridgeTokenForm, sourceEmrName: e.target.value})} className="w-full px-3 py-1.5 text-xs rounded border border-slate-300" />
                <input placeholder="Signed callback URL (optional)" value={bridgeTokenForm.callbackUrl} onChange={(e) => setBridgeTokenForm({...bridgeTokenForm, callbackUrl: e.target.value})} className="w-full px-3 py-1.5 text-xs rounded border border-slate-300" />
                <button type="submit" className="w-full py-2 rounded-lg bg-teal-700 text-white text-xs font-medium">Generate Token</button>
                <button type="button" onClick={() => void downloadAuthedFile('/api/v1/leadership/bridge/agent-script', 'opes-print-bridge.mjs')} className="w-full py-1.5 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50">
                  Download Print-Watcher Agent (.mjs)
                </button>
              </form>

              <form onSubmit={handleBridgeUpload} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center gap-2 font-semibold text-sm text-slate-900"><Upload className="w-4 h-4 text-slate-700" /> Direct PDF Drop (TSA Sealed)</div>
                <input required placeholder="Document title" value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} className="w-full px-3 py-1.5 text-xs rounded border border-slate-300" />
                <input placeholder="MRN" value={uploadMrn} onChange={(e) => setUploadMrn(e.target.value)} className="w-full px-3 py-1.5 text-xs rounded border border-slate-300" />
                <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)} className="text-[11px] w-full" />
                <button type="submit" className="w-full py-2 rounded-lg bg-slate-900 text-white text-xs font-medium">Upload & Seal</button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">Bridge Inbox ({bridgeItems.length}) · Active Tokens: {bridgeTokens.filter((t) => t.status === 'ACTIVE').length}</span>
                <select value={bridgeFormat} onChange={(e) => setBridgeFormat(e.target.value as 'JSON' | 'HL7_MDM' | 'FHIR_DOCREF')} className="px-2.5 py-1 text-xs rounded border border-slate-300">
                  <option value="JSON">Push Format: Signed JSON</option>
                  <option value="HL7_MDM">Push Format: HL7 v2 MDM^T02</option>
                  <option value="FHIR_DOCREF">Push Format: FHIR R4 DocumentReference</option>
                </select>
              </div>
              {bridgeItems.map((item) => (
                <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-mono font-semibold text-teal-800">{item.ingestCode} · {item.qrSealCode} · {BRIDGE_STATUS_LABELS[item.status] || item.status}</div>
                    <div className="font-semibold text-slate-900">{item.documentTitle}</div>
                    <div className="text-slate-500">{item.sourceEmrName} · {item.patientMrn || 'No MRN'} {item.pushBackStatusCode ? `· Webhook HTTP ${item.pushBackStatusCode}` : ''} {item.pushBackError ? `· ${item.pushBackError}` : ''}</div>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    {item.hasFile && <button onClick={() => void downloadAuthedFile(`/api/v1/leadership/bridge/items/${item.id}/download`, item.fileName)} className="px-2 py-1 rounded border border-slate-300">File</button>}
                    <button onClick={async () => {
                      const res = await authFetch(`/api/v1/leadership/bridge/items/${item.id}/action`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'SEAL'})});
                      const d = await res.json().catch(() => ({}));
                      if (!res.ok) notify((d as {error?: string}).error || 'Could not seal bridge item.', 'err');
                      else { notify('Bridge item sealed.'); void loadTab('bridge'); }
                    }} className="px-2 py-1 rounded border border-teal-300 text-teal-800">Seal</button>
                    <button
                      onClick={async () => {
                        const res = await authFetch(`/api/v1/leadership/bridge/items/${item.id}/action`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'PUSH_BACK', format: bridgeFormat})});
                        const d = await res.json().catch(() => ({}));
                        if (res.ok && d.dispatchedPayload) {
                          setDispatchedPreview({format: d.format || bridgeFormat, body: typeof d.dispatchedPayload === 'string' ? d.dispatchedPayload : JSON.stringify(d.dispatchedPayload, null, 2)});
                          notify(`Pushed back as ${d.format || bridgeFormat}.`);
                        } else if (!res.ok) {
                          notify((d as {error?: string}).error || 'Push back failed.', 'err');
                        }
                        void loadTab('bridge');
                      }}
                      className="px-2 py-1 rounded bg-slate-900 text-white"
                    >
                      Push Back
                    </button>
                  </div>
                </div>
              ))}
              {dispatchedPreview && (
                <div className="p-4 bg-slate-50 space-y-1.5">
                  <div className="flex justify-between items-center text-[11px] font-semibold text-slate-700">
                    <span>Last Dispatched Payload ({dispatchedPreview.format})</span>
                    <button onClick={() => setDispatchedPreview(null)} className="text-slate-500 hover:text-slate-900">Close</button>
                  </div>
                  <pre className="text-[10px] font-mono bg-slate-900 text-teal-200 p-3 rounded-lg overflow-x-auto whitespace-pre-wrap break-all">{dispatchedPreview.body}</pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── REGULATORY TEMPLATE PACKS & PARTNER PUBLISHING PORTAL ── */}
      {tab === 'packs' && (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await authFetch('/api/v1/leadership/template-packs/publish', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({
                  packCode: packForm.packCode,
                  title: packForm.title,
                  authority: packForm.authority,
                  latestVersion: packForm.latestVersion,
                  summary: packForm.summary,
                  departmentCodes: packForm.departmentCodes.split(',').map((s) => s.trim()).filter(Boolean),
                  keyForms: packForm.keyForms.split(',').map((s) => s.trim()).filter(Boolean),
                  highlightChanges: packForm.highlightChanges.split('\n').map((s) => s.trim()).filter(Boolean),
                  autoInstall: true,
                }),
              });
              const d = await res.json().catch(() => ({}));
              if (res.ok) {
                notify(`Published ${d.pack?.packCode} v${d.pack?.latestVersion} & provisioned ${d.provisioned?.insertedCount ?? 0} live form(s).`);
                setPackForm({packCode: '', title: '', authority: '', latestVersion: '1.0.0', summary: '', departmentCodes: 'GEN,HIM', keyForms: '', highlightChanges: ''});
                void loadTab('packs');
              } else {
                notify(d.error || 'Could not publish template pack.', 'err');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
          >
            <div className="text-sm font-semibold text-slate-900">Partner &amp; Ministry Template Pack Publisher</div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <input required placeholder="Pack Code (e.g. MOH-2026-ICU)" value={packForm.packCode} onChange={(e) => setPackForm({...packForm, packCode: e.target.value})} className="px-3 py-1.5 text-xs rounded border border-slate-300" />
              <input required placeholder="Pack Title" value={packForm.title} onChange={(e) => setPackForm({...packForm, title: e.target.value})} className="px-3 py-1.5 text-xs rounded border border-slate-300 md:col-span-2" />
              <input required placeholder="Version (e.g. 2026.1)" value={packForm.latestVersion} onChange={(e) => setPackForm({...packForm, latestVersion: e.target.value})} className="px-3 py-1.5 text-xs rounded border border-slate-300" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <input required placeholder="Issuing Authority / Partner" value={packForm.authority} onChange={(e) => setPackForm({...packForm, authority: e.target.value})} className="px-3 py-1.5 text-xs rounded border border-slate-300" />
              <input required placeholder="Depts (comma-separated, e.g. ICU,GEN)" value={packForm.departmentCodes} onChange={(e) => setPackForm({...packForm, departmentCodes: e.target.value})} className="px-3 py-1.5 text-xs rounded border border-slate-300" />
              <input required placeholder="Form titles (comma-separated)" value={packForm.keyForms} onChange={(e) => setPackForm({...packForm, keyForms: e.target.value})} className="px-3 py-1.5 text-xs rounded border border-slate-300" />
            </div>
            <input required placeholder="Short summary of regulatory scope" value={packForm.summary} onChange={(e) => setPackForm({...packForm, summary: e.target.value})} className="w-full px-3 py-1.5 text-xs rounded border border-slate-300" />
            <div className="flex justify-end">
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium">Publish Pack &amp; Provision Templates</button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {packs.map((pack) => {
              const exp = expandedPack === pack.packCode;
              return (
                <div key={pack.packCode} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold text-teal-700 uppercase">{pack.authority}</span>
                      <span className="font-mono bg-slate-100 px-2 py-0.5 rounded">v{pack.latestVersion}</span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">{pack.title}</div>
                    <p className="text-xs text-slate-600">{pack.summary}</p>
                    {exp && (
                      <ul className="list-disc pl-4 text-[11px] text-slate-600 pt-1 space-y-1">
                        {pack.highlightChanges.map((c, idx) => <li key={idx}>{c}</li>)}
                      </ul>
                    )}
                  </div>
                  <div className="flex justify-between items-center gap-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-3">
                      <button onClick={() => setExpandedPack(exp ? null : pack.packCode)} className="text-xs text-slate-600 hover:text-slate-900">{exp ? 'Hide Diff' : 'Preview Diff'}</button>
                      <button
                        onClick={() => {
                          setAiJump({tool: 'builder', packCode: pack.packCode});
                          setTab('ai');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900"
                      >
                        <Sparkles className="w-3 h-3" /> AI Explain Diff
                      </button>
                    </div>
                    <button
                      onClick={async () => {
                        const res = await authFetch(`/api/v1/leadership/template-packs/${encodeURIComponent(pack.packCode)}/install`, {method: 'POST'});
                        const d = await res.json().catch(() => ({}));
                        if (res.ok) { notify(`Synced ${d.provisioned?.insertedCount ?? 0} new / ${d.provisioned?.updatedCount ?? 0} updated live templates.`); void loadTab('packs'); }
                        else notify((d as {error?: string}).error || 'Could not install template pack.', 'err');
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg ${pack.installedVersion === pack.latestVersion ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-teal-700 text-white'}`}
                    >
                      <Plus className="w-3 h-3" />
                      {pack.installedVersion === pack.latestVersion ? `Installed v${pack.installedVersion}` : 'Provision Live Forms'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── NATIVE TSA & NOTIFICATION OUTBOX ── */}
      {tab === 'outbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <div className="px-4 py-3 text-sm font-semibold text-slate-900">Native Dispatch Outbox ({outbox.length})</div>
            {outbox.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">No notifications dispatched yet. OTPs, referrals, ROI alerts & SLA escalations appear here immediately.</div>
            ) : outbox.map((m) => (
              <div key={m.id} className="p-3 text-xs space-y-0.5">
                <div className="flex justify-between">
                  <span className="font-mono font-semibold text-teal-800">{m.category} · {m.channel}</span>
                  <span className="text-[11px] text-slate-500">{new Date(m.createdAt).toLocaleString()}</span>
                </div>
                <div className="font-medium text-slate-900">{m.subject} → {m.recipient}</div>
                <div className="text-slate-600">{m.body}</div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <div className="px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">Ed25519 Timestamp Authority ({tsaTokens.length})</span>
              {tsaInfo && <span className="text-[10px] font-mono bg-slate-100 px-2 py-0.5 rounded">{tsaInfo.keyId}</span>}
            </div>
            {tsaVerifyResult && (
              <div className={`px-4 py-2 text-xs font-medium ${tsaVerifyResult.valid ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
                {tsaVerifyResult.serialNumber}: {tsaVerifyResult.valid ? 'Cryptographic Ed25519 signature VALID.' : 'INVALID signature.'}
              </div>
            )}
            {tsaTokens.map((t) => (
              <div key={t.serialNumber} className="p-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-mono font-semibold text-slate-900">{t.serialNumber}</div>
                  <div className="text-slate-500">{t.subjectType} · {t.subjectRef} · {new Date(t.issuedAt).toLocaleString()}</div>
                </div>
                <button
                  onClick={async () => {
                    const res = await fetch(`/api/v1/leadership/tsa/verify/${encodeURIComponent(t.serialNumber)}`);
                    const d = await res.json().catch(() => ({}));
                    if (res.ok) setTsaVerifyResult(d);
                    else notify((d as {error?: string}).error || 'Unable to verify TSA token.', 'err');
                  }}
                  className="px-2.5 py-1 rounded border border-teal-300 text-teal-800 text-[11px] font-medium"
                >
                  Verify
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── DOCUMENT-GOVERNANCE AI STUDIO ── */}
      {tab === 'ai' && (
        <AiGovernancePanel
          initialTool={aiJump.tool}
          initialReferralId={aiJump.referralId}
          initialPackCode={aiJump.packCode}
          onJumpToRoi={(payload) => {
            if (payload?.boxesJson) {
              try {
                const parsed = JSON.parse(payload.boxesJson) as Array<{pageIndex?: number; x: number; y: number; width: number; height: number}>;
                if (Array.isArray(parsed) && parsed.length > 0) {
                  const pctBoxes = parsed.map((b) => ({
                    pageIndex: Math.max(0, Math.floor(Number(b.pageIndex) || 0)),
                    x: Math.round(b.x * 100),
                    y: Math.round(b.y * 100),
                    width: Math.max(2, Math.round(b.width * 100)),
                    height: Math.max(2, Math.round(b.height * 100)),
                    label: 'REDACTED',
                  }));
                  setAiProposedRegions(pctBoxes);
                  const first = pctBoxes[0]!;
                  setRedactForm((prev) => ({
                    ...prev,
                    x: first.x,
                    y: first.y,
                    width: first.width,
                    height: first.height,
                    ...(payload.pdfBase64 ? {fileBase64: payload.pdfBase64} : {}),
                    ...(payload.pdfName ? {title: payload.pdfName} : {}),
                  }));
                  notify(
                    `Loaded ${payload.pdfBase64 ? 'PDF and ' : ''}${pctBoxes.length} AI-proposed PII box${pctBoxes.length === 1 ? '' : 'es'} for manual review before redacting.`,
                  );
                }
              } catch {
                notify('Could not parse AI-proposed bounding boxes.', 'err');
              }
            }
            setTab('roi');
          }}
        />
      )}

      {/* ── PLATFORM WHITE PAPER READER & DOWNLOAD ── */}
      {tab === 'whitepaper' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">OPES CDMS Platform White Paper</h2>
              <p className="text-xs text-slate-500">Complete architecture, security model & full module catalog.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => downloadBlob('OPES_CDMS_WHITE_PAPER.md', new Blob([whitePaperMd], {type: 'text/markdown'}))} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-700 text-white">
                <Download className="w-3.5 h-3.5" /> Download .md
              </button>
              <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 hover:bg-slate-50">
                <Printer className="w-3.5 h-3.5" /> Print / PDF
              </button>
            </div>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800 max-h-[65vh] overflow-y-auto pr-2">
            {whitePaperMd || 'Loading white paper…'}
          </pre>
        </div>
      )}
    </div>
  );
}

function KpiCard({label, value, sub, tone}: {label: string; value: number | string; sub: string; tone: 'teal' | 'amber' | 'rose' | 'emerald' | 'slate'}) {
  const toneCls: Record<string, string> = {teal: 'text-teal-800', amber: 'text-amber-700', rose: 'text-rose-700', emerald: 'text-emerald-700', slate: 'text-slate-900'};
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className={`text-2xl font-bold mt-1 ${toneCls[tone]}`}>{value}</div>
      <div className="text-[11px] text-slate-500 mt-1">{sub}</div>
    </div>
  );
}
