import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Archive,
  Box,
  Building2,
  Camera,
  CheckCircle2,
  Download,
  FileSignature,
  GitFork,
  KeyRound,
  Lock,
  Merge,
  Network,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Undo2,
  Users,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {canApproveDisposition, isAdminRole} from '../shared/permissions.ts';
import type {UserProfile} from '../shared/types.ts';

export type SuiteTabId = 'identity' | 'physical' | 'workflows' | 'legal' | 'empi' | 'portals';

interface EnterpriseSuiteViewProps {
  currentUser: UserProfile | null;
  onToast: (msg: string) => void;
  onOpenVault?: () => void;
}

const DEFAULT_WORKFLOW_NODES = [
  {id: 'start', type: 'START', label: 'Scan Received', x: 20, y: 50},
  {id: 'review', type: 'APPROVAL', label: 'HIM Indexing Check', assigneeRole: 'ADMIN', slaHours: 12, x: 190, y: 50},
  {id: 'cond', type: 'CONDITION', label: 'High Risk / Legal?', x: 380, y: 50},
  {id: 'notify', type: 'NOTIFY', label: 'Alert Dept Head', assigneeRole: 'DEPT_HEAD', slaHours: 24, x: 560, y: 50},
  {id: 'end', type: 'END', label: 'Archive to Vault', x: 740, y: 50},
];

const DEFAULT_WORKFLOW_EDGES = [
  {from: 'start', to: 'review'},
  {from: 'review', to: 'cond'},
  {from: 'cond', to: 'notify'},
  {from: 'notify', to: 'end'},
];

export function EnterpriseSuiteView({currentUser, onToast}: EnterpriseSuiteViewProps) {
  const {t} = useLanguage();
  const userRole = currentUser?.role || 'CLINICIAN';
  const admin = isAdminRole(userRole);
  const canGovern = canApproveDisposition(userRole);

  const [tab, setTab] = useState<SuiteTabId>('identity');
  const [loading, setLoading] = useState(false);

  // 1. Identity, MFA, SSO/SCIM, Break-the-Glass & TSA/WORM
  const [mfaStatus, setMfaStatus] = useState<{enabled: boolean; hasPendingSetup: boolean; recoveryCodesRemaining: number} | null>(null);
  const [mfaEnrollData, setMfaEnrollData] = useState<{secret: string; otpauthUri: string; recoveryCodes: string[]} | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [ssoProviders, setSsoProviders] = useState<Array<{id: number; code: string; name: string; protocol: string; issuerUrl: string; scimEnabled: boolean; hasScimToken: boolean}>>([]);
  const [ssoName, setSsoName] = useState('');
  const [ssoProtocol, setSsoProtocol] = useState<'OIDC' | 'SAML2' | 'LDAP' | 'SCIM2'>('OIDC');
  const [ssoIssuer, setSsoIssuer] = useState('');
  const [ssoScim, setSsoScim] = useState(true);
  const [newScimToken, setNewScimToken] = useState<string | null>(null);
  const [btgGrants, setBtgGrants] = useState<Array<{id: number; grantCode: string; userName: string; targetType: string; targetRef: string; justification: string; status: string; expiresAt: string}>>([]);
  const [btgTargetType, setBtgTargetType] = useState<'PATIENT_MRN' | 'DOCUMENT' | 'VAULT_FILE'>('PATIENT_MRN');
  const [btgTargetRef, setBtgTargetRef] = useState('');
  const [btgReason, setBtgReason] = useState('');
  const [diagnostics, setDiagnostics] = useState<{rfc3161Configured: boolean; tsaMode: string; s3ObjectLockMode: string; smtpConfigured: boolean} | null>(null);
  const [kmsDiag, setKmsDiag] = useState<{
    masterKeyConfigured: boolean;
    masterKeySource: string;
    algorithm: string;
    activeKeysCount: number;
    rlsEnabledTables: string[];
    rlsPolicyCount: number;
    keys: Array<{id: number; keyId: string; tenantId: number; keyVersion: number; algorithm: string; status: string; createdAt: string}>;
  } | null>(null);
  const [rotatingDek, setRotatingDek] = useState(false);
  const [dhis2Report, setDhis2Report] = useState<{
    dataSet: string;
    period: string;
    orgUnit: string;
    facilityName: string;
    dhis2Configured: boolean;
    dataValues: Array<{dataElement: string; icd10Code: string; label: string; value: string}>;
  } | null>(null);
  const [dhis2Period, setDhis2Period] = useState('');

  // 2. Physical Records
  const [locations, setLocations] = useState<Array<{id: number; code: string; facility: string; room: string; aisle: string; rackShelf: string; storageType: string; capacity: number; usedCount: number}>>([]);
  const [physRecords, setPhysRecords] = useState<Array<{id: number; barcode: string; title: string; recordType: string; patientMrn: string; departmentCode: string; status: string; locationLabel: string; checkedOutToName: string; legalHold: boolean}>>([]);
  const [locCode, setLocCode] = useState('');
  const [locFacility, setLocFacility] = useState('Main Hospital');
  const [locRoom, setLocRoom] = useState('');
  const [locType, setLocType] = useState<'ONSITE_ARCHIVE' | 'OFFSITE_WAREHOUSE' | 'CLINIC_FILING' | 'COLD_STORAGE'>('ONSITE_ARCHIVE');
  const [physTitle, setPhysTitle] = useState('');
  const [physType, setPhysType] = useState<'CHART' | 'BOX' | 'MICROFILM' | 'MEDIA' | 'LEDGER'>('BOX');
  const [physMrn, setPhysMrn] = useState('');
  const [physDept, setPhysDept] = useState('HIM');
  const [physLocId, setPhysLocId] = useState('');

  // 3. Visual Workflows, Capture Channels, Mobile Scanner & Zonal OCR
  const [wfDefs, setWfDefs] = useState<Array<{id: number; code: string; name: string; triggerEvent: string; runCount: number; nodesJson: typeof DEFAULT_WORKFLOW_NODES; edgesJson: typeof DEFAULT_WORKFLOW_EDGES}>>([]);
  const [wfInsts, setWfInsts] = useState<Array<{id: number; instanceCode: string; targetLabel: string; currentNodeId: string; status: string}>>([]);
  const [wfName, setWfName] = useState('');
  const [wfNodes, setWfNodes] = useState(DEFAULT_WORKFLOW_NODES);
  const [wfEdges, setWfEdges] = useState(DEFAULT_WORKFLOW_EDGES);
  const [channels, setChannels] = useState<Array<{id: number; code: string; name: string; channelType: string; endpoint: string; lastStatus: string; lastPolledAt: string | null}>>([]);
  const [zonalTpls, setZonalTpls] = useState<Array<{id: number; code: string; name: string; minConfidence: number; documentCategory: string}>>([]);
  const [chanName, setChanName] = useState('');
  const [chanType, setChanType] = useState<'EMAIL_IMAP' | 'EFAX' | 'GRAPH_API' | 'WATCHED_FOLDER' | 'TWAIN_BRIDGE' | 'MOBILE_SCAN'>('EMAIL_IMAP');
  const [chanEndpoint, setChanEndpoint] = useState('');
  const [zocrName, setZocrName] = useState('');
  const [zocrMinConf, setZocrMinConf] = useState(85);
  const [scanFilter, setScanFilter] = useState<'NONE' | 'GRAY' | 'BW'>('BW');
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scanPreviewReady, setScanPreviewReady] = useState(false);

  // 4. Legal Matters & Event-Based Retention
  const [matters, setMatters] = useState<Array<{id: number; matterCode: string; docketNumber: string; title: string; leadCounsel: string; status: string; items: Array<{id: number; targetType: string; targetUid: string; targetTitle: string}>}>>([]);
  const [matterTitle, setMatterTitle] = useState('');
  const [matterDocket, setMatterDocket] = useState('');
  const [matterCounsel, setMatterCounsel] = useState('');
  const [retRules, setRetRules] = useState<Array<{id: number; code: string; name: string; triggerEvent: string; yearsAfterEvent: number; dispositionAction: string; authorityCitation: string}>>([]);
  const [retName, setRetName] = useState('');
  const [retTrigger, setRetTrigger] = useState<'DISCHARGE_DATE' | 'AGE_21' | 'EMPLOYMENT_END' | 'CONTRACT_EXPIRY' | 'CASE_CLOSED'>('DISCHARGE_DATE');
  const [retYears, setRetYears] = useState(7);
  const [calcDate, setCalcDate] = useState(new Date().toISOString().slice(0, 10));
  const [calcResult, setCalcResult] = useState<{eligibleForDispositionAt: string; isEligibleNow: boolean} | null>(null);

  // 5. EMPI & HL7 Interop
  const [empiCandidates, setEmpiCandidates] = useState<Array<{score: number; reasons: string[]; primary: {mrn: string; fullName: string; dateOfBirth: string}; duplicate: {mrn: string; fullName: string; dateOfBirth: string}}>>([]);
  const [empiMerges, setEmpiMerges] = useState<Array<{id: number; mergeCode: string; survivingMrn: string; retiredMrn: string; status: string; createdAt: string}>>([]);
  const [hl7Input, setHl7Input] = useState('MSH|^~\\&|HIS|HOSP|OPES|DMS|202612241000||ADT^A01|MSG1001|P|2.5\nPID|1||MRN-HL7-900||DOE^JANE||19900412|F\nPV1|1|I|ER^01^A');
  const [interopMsgs, setInteropMsgs] = useState<Array<{id: number; messageCode: string; messageType: string; patientMrn: string; status: string; createdAt: string}>>([]);

  // 6. Envelopes, ROI Requests, Tenants & Compliance Snapshot
  const [envelopes, setEnvelopes] = useState<Array<{id: number; envelopeCode: string; title: string; status: string; requireOtp: boolean; signers: Array<{id: number; signerName: string; signerEmail: string; accessToken: string; status: string}>}>>([]);
  const [outbound, setOutbound] = useState<Array<{id: number; messageCode: string; recipient: string; subject: string; status: string; provider: string}>>([]);
  const [envTitle, setEnvTitle] = useState('');
  const [envTargetId, setEnvTargetId] = useState('1');
  const [envSignerName, setEnvSignerName] = useState('');
  const [envSignerEmail, setEnvSignerEmail] = useState('');
  const [envRequireOtp, setEnvRequireOtp] = useState(true);
  const [roiReqs, setRoiReqs] = useState<Array<{id: number; requestCode: string; requesterName: string; requesterEmail: string; patientMrn: string; status: string; fulfilledReleaseCode: string}>>([]);
  const [tenantsList, setTenantsList] = useState<Array<{id: number; slug: string; name: string; region: string; kmsKeyFingerprint: string; complianceProfile: string; isPrimary: boolean}>>([]);
  const [tenantSlug, setTenantSlug] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [lastOtpInfo, setLastOtpInfo] = useState<string | null>(null);

  const loadTabData = useCallback(async (activeTab: SuiteTabId) => {
    setLoading(true);
    try {
      if (activeTab === 'identity') {
        const [mRes, bRes, dRes, sRes, kRes] = await Promise.all([
          authFetch('/api/v1/enterprise/mfa/status'),
          authFetch('/api/v1/enterprise/break-the-glass'),
          authFetch('/api/v1/enterprise/diagnostics'),
          admin ? authFetch('/api/v1/enterprise/sso/providers') : Promise.resolve(null),
          admin ? authFetch('/api/v1/enterprise/kms/diagnostics') : Promise.resolve(null),
        ]);
        if (mRes.ok) setMfaStatus(((await mRes.json()) as {mfa: typeof mfaStatus}).mfa);
        if (bRes.ok) setBtgGrants(((await bRes.json()) as {grants: typeof btgGrants}).grants);
        if (dRes.ok) setDiagnostics(((await dRes.json()) as {diagnostics: typeof diagnostics}).diagnostics);
        if (sRes && sRes.ok) setSsoProviders(((await sRes.json()) as {providers: typeof ssoProviders}).providers);
        if (kRes && kRes.ok) setKmsDiag((await kRes.json()) as typeof kmsDiag);
      } else if (activeTab === 'physical') {
        const [lRes, rRes] = await Promise.all([
          authFetch('/api/v1/enterprise/physical/locations'),
          authFetch('/api/v1/enterprise/physical/records'),
        ]);
        if (lRes.ok) setLocations(((await lRes.json()) as {locations: typeof locations}).locations);
        if (rRes.ok) setPhysRecords(((await rRes.json()) as {records: typeof physRecords}).records);
      } else if (activeTab === 'workflows') {
        const [wRes, cRes] = await Promise.all([
          authFetch('/api/v1/enterprise/workflows'),
          authFetch('/api/v1/enterprise/capture/channels'),
        ]);
        if (wRes.ok) {
          const d = (await wRes.json()) as {definitions: typeof wfDefs; instances: typeof wfInsts};
          setWfDefs(d.definitions);
          setWfInsts(d.instances);
        }
        if (cRes.ok) {
          const d = (await cRes.json()) as {channels: typeof channels; zonalTemplates: typeof zonalTpls};
          setChannels(d.channels);
          setZonalTpls(d.zonalTemplates);
        }
      } else if (activeTab === 'legal') {
        const [mRes, rRes] = await Promise.all([
          authFetch('/api/v1/enterprise/legal-matters'),
          authFetch('/api/v1/enterprise/retention-events'),
        ]);
        if (mRes.ok) setMatters(((await mRes.json()) as {matters: typeof matters}).matters);
        if (rRes.ok) setRetRules(((await rRes.json()) as {rules: typeof retRules}).rules);
      } else if (activeTab === 'empi') {
        const [eRes, iRes, idsrRes] = await Promise.all([
          authFetch('/api/v1/enterprise/empi/duplicates'),
          authFetch('/api/v1/enterprise/interop/messages'),
          authFetch('/api/v1/idsr/dhis2-aggregate'),
        ]);
        if (eRes.ok) {
          const d = (await eRes.json()) as {candidates: typeof empiCandidates; merges: typeof empiMerges};
          setEmpiCandidates(d.candidates);
          setEmpiMerges(d.merges);
        }
        if (iRes.ok) setInteropMsgs(((await iRes.json()) as {messages: typeof interopMsgs}).messages);
        if (idsrRes.ok) {
          const rep = (await idsrRes.json()) as NonNullable<typeof dhis2Report>;
          setDhis2Report(rep);
          if (!dhis2Period) setDhis2Period(rep.period);
        }
      } else if (activeTab === 'portals') {
        const [eRes, rRes, tRes] = await Promise.all([
          authFetch('/api/v1/enterprise/envelopes'),
          authFetch('/api/v1/enterprise/roi-requests'),
          authFetch('/api/v1/enterprise/tenants'),
        ]);
        if (eRes.ok) {
          const d = (await eRes.json()) as {envelopes: typeof envelopes; outbound: typeof outbound};
          setEnvelopes(d.envelopes);
          setOutbound(d.outbound);
        }
        if (rRes.ok) setRoiReqs(((await rRes.json()) as {requests: typeof roiReqs}).requests);
        if (tRes.ok) setTenantsList(((await tRes.json()) as {tenants: typeof tenantsList}).tenants);
      }
    } finally {
      setLoading(false);
    }
  }, [admin]);

  useEffect(() => {
    void loadTabData(tab);
  }, [tab, loadTabData]);

  const handleMobileScanFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = scanCanvasRef.current;
        if (!canvas) return;
        const maxW = 480;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        if (scanFilter !== 'NONE') {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const lum = 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
            const val = scanFilter === 'BW' ? (lum > 145 ? 255 : 0) : lum;
            d[i] = val;
            d[i + 1] = val;
            d[i + 2] = val;
          }
          ctx.putImageData(imgData, 0, 0);
        }
        setScanPreviewReady(true);
        onToast('Document image enhanced for high-contrast OCR.');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadSnapshot = async () => {
    const res = await authFetch('/api/v1/enterprise/compliance-snapshot');
    if (!res.ok) {
      onToast('Compliance snapshot requires Admin or Executive access.');
      return;
    }
    const json = await res.json();
    const blob = new Blob([JSON.stringify(json, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `opes-compliance-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('Downloaded Compliance Readiness Snapshot.');
  };

  const tabs: Array<{id: SuiteTabId; label: string; icon: typeof KeyRound}> = [
    {id: 'identity', label: 'Identity & Access', icon: KeyRound},
    {id: 'physical', label: 'Physical Archive', icon: Box},
    {id: 'workflows', label: 'Workflows & Capture', icon: GitFork},
    {id: 'legal', label: 'Legal & Retention', icon: Scale},
    {id: 'empi', label: 'EMPI & HL7 Interop', icon: Merge},
    {id: 'portals', label: 'Envelopes, ROI & Tenants', icon: FileSignature},
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy font-['Manrope',sans-serif]">
            {t('wsx.esuiteTitle')}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            MFA, SSO/SCIM 2.0, Break-the-Glass, Physical Records, Visual Workflows, eDiscovery Matters, EMPI, HL7 v2, E-Sign Envelopes &amp; Patient ROI Portal.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadTabData(tab)}
          className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Tab strip */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                active ? 'bg-navy text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ═══ TAB 1: IDENTITY, MFA, SSO/SCIM, BREAK-THE-GLASS, TSA/WORM ═══ */}
      {tab === 'identity' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0" />
                TOTP Multi-Factor Auth (RFC 6238)
              </h2>
              <span className={`text-xs font-bold ${mfaStatus?.enabled ? 'text-teal-clinical' : 'text-slate-500'}`}>
                {mfaStatus?.enabled ? 'ENABLED' : 'NOT ENABLED'}
              </span>
            </div>
            {mfaStatus?.enabled ? (
              <div className="space-y-2 text-xs text-slate-600">
                <p>Recovery codes remaining: <strong className="tabular-nums">{mfaStatus.recoveryCodesRemaining}</strong></p>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await authFetch('/api/v1/enterprise/mfa/disable', {method: 'POST'});
                    const d = (await res.json().catch(() => ({}))) as {error?: string};
                    if (!res.ok) {
                      onToast(d.error || 'Unable to disable TOTP MFA.');
                      return;
                    }
                    onToast('TOTP MFA disabled.');
                    void loadTabData('identity');
                  }}
                  className="px-3 py-1.5 rounded-md border border-red-300 text-red-700 font-semibold cursor-pointer"
                >
                  Disable MFA
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs">
                {!mfaEnrollData ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await authFetch('/api/v1/enterprise/mfa/enroll', {method: 'POST'});
                      const d = (await res.json().catch(() => ({}))) as {
                        secret?: string;
                        otpauthUri?: string;
                        recoveryCodes?: string[];
                        error?: string;
                      };
                      if (!res.ok || !d.secret || !d.otpauthUri) {
                        onToast(d.error || 'Could not start MFA enrollment.');
                        return;
                      }
                      setMfaEnrollData({
                        secret: d.secret,
                        otpauthUri: d.otpauthUri,
                        recoveryCodes: Array.isArray(d.recoveryCodes) ? d.recoveryCodes : [],
                      });
                    }}
                    className="px-3 py-2 rounded-md bg-navy text-white font-semibold cursor-pointer"
                  >
                    Enroll Authenticator App
                  </button>
                ) : (
                  <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-md p-3">
                    <div>Secret Key: <span className="font-mono font-bold text-navy break-all">{mfaEnrollData.secret}</span></div>
                    <div className="text-xs text-slate-500 break-words">Recovery Codes: <span className="font-mono">{mfaEnrollData.recoveryCodes.join(' · ')}</span></div>
                    <div className="flex flex-wrap gap-2">
                      <input value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} placeholder="6-digit code" className="flex-1 min-w-[140px] border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await authFetch('/api/v1/enterprise/mfa/enable', {
                            method: 'POST',
                            headers: {'Content-Type': 'application/json'},
                            body: JSON.stringify({code: mfaCode}),
                          });
                          const d = (await res.json().catch(() => ({}))) as {error?: string};
                          if (!res.ok) {
                            onToast(d.error || 'Invalid MFA code.');
                            return;
                          }
                          setMfaEnrollData(null);
                          setMfaCode('');
                          onToast('TOTP MFA enabled and audit-logged.');
                          void loadTabData('identity');
                        }}
                        className="px-3 py-1.5 rounded-md bg-teal-clinical text-white font-semibold cursor-pointer"
                      >
                        Activate
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="pt-2 border-t border-slate-200 text-xs text-slate-600 space-y-1">
              <div>Timestamping: <strong className="font-mono">{diagnostics?.tsaMode || 'LOCAL_CA_TIMESTAMP_TOKEN'}</strong></div>
              <div>Storage Lock: <strong className="font-mono">{diagnostics?.s3ObjectLockMode || 'LOCAL_APPEND_ONLY'}</strong></div>
              <div>Outbound SMTP: <strong>{diagnostics?.smtpConfigured ? 'Configured' : 'Audit Log Mode (set DMS_SMTP_HOST)'}</strong></div>
            </div>
          </div>

          {/* Break-the-Glass Emergency Access */}
          <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0">
            <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-slate-700" />
              Break-the-Glass Emergency Access
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <select value={btgTargetType} onChange={(e) => setBtgTargetType(e.target.value as typeof btgTargetType)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                <option value="PATIENT_MRN">Patient MRN</option>
                <option value="DOCUMENT">Document UID</option>
                <option value="VAULT_FILE">Vault File UID</option>
              </select>
              <input value={btgTargetRef} onChange={(e) => setBtgTargetRef(e.target.value)} placeholder="MRN / UID" className="border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
              <input value={btgReason} onChange={(e) => setBtgReason(e.target.value)} placeholder="Clinical emergency reason…" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await authFetch('/api/v1/enterprise/break-the-glass', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({targetType: btgTargetType, targetRef: btgTargetRef, justification: btgReason}),
                });
                const d = (await res.json().catch(() => ({}))) as {error?: string};
                if (!res.ok) {
                  onToast(d.error || 'Could not invoke Break-the-Glass.');
                  return;
                }
                setBtgTargetRef('');
                setBtgReason('');
                onToast('Break-the-Glass override logged (60 min expiry).');
                void loadTabData('identity');
              }}
              className="px-3 py-1.5 rounded-md bg-amber-700 text-white text-xs font-semibold cursor-pointer"
            >
              Invoke Logged Emergency Override
            </button>
            <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto text-xs">
              {btgGrants.map((g) => (
                <div key={g.id} className="py-1.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-navy">{g.grantCode}</span> · {g.targetRef} · {g.status}
                    <div className="text-slate-500">{g.justification}</div>
                  </div>
                  {g.status === 'ACTIVE' && canGovern && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await authFetch(`/api/v1/enterprise/break-the-glass/${g.id}/revoke`, {method: 'POST'});
                        const d = (await res.json().catch(() => ({}))) as {error?: string};
                        if (!res.ok) {
                          onToast(d.error || 'Unable to revoke emergency override.');
                          return;
                        }
                        onToast(`Revoked ${g.grantCode}.`);
                        void loadTabData('identity');
                      }}
                      className="text-red-700 font-semibold cursor-pointer"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* SSO / OIDC / SAML 2.0 / SCIM 2.0 */}
          {admin && (
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0">
              <h2 className="text-sm font-bold text-navy">{t('wsx.esuiteSso')}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                <input value={ssoName} onChange={(e) => setSsoName(e.target.value)} placeholder="Provider (e.g. Entra ID)" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
                <select value={ssoProtocol} onChange={(e) => setSsoProtocol(e.target.value as typeof ssoProtocol)} className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white">
                  <option value="OIDC">OIDC</option>
                  <option value="SAML2">SAML 2.0</option>
                  <option value="LDAP">LDAP / AD</option>
                  <option value="SCIM2">SCIM 2.0 Only</option>
                </select>
                <input value={ssoIssuer} onChange={(e) => setSsoIssuer(e.target.value)} placeholder="Issuer URL" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await authFetch('/api/v1/enterprise/sso/providers', {
                      method: 'POST',
                      headers: {'Content-Type': 'application/json'},
                      body: JSON.stringify({name: ssoName, protocol: ssoProtocol, issuerUrl: ssoIssuer, scimEnabled: ssoScim}),
                    });
                    const d = (await res.json().catch(() => ({}))) as {scimBearerTokenOnce?: string; error?: string};
                    if (!res.ok) {
                      onToast(d.error || 'Failed to add provider.');
                      return;
                    }
                    setNewScimToken(d.scimBearerTokenOnce || null);
                    setSsoName('');
                    setSsoIssuer('');
                    onToast('Identity provider registered.');
                    void loadTabData('identity');
                  }}
                  className="bg-navy text-white font-semibold rounded-md px-3 py-1.5 cursor-pointer"
                >
                  Add Provider
                </button>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" checked={ssoScim} onChange={(e) => setSsoScim(e.target.checked)} />
                Generate SCIM 2.0 Bearer Token for <span className="font-mono">/api/scim/v2/Users</span>
              </label>
              {newScimToken && (
                <div className="bg-amber-50 border border-amber-200 rounded-md p-2.5 text-xs">
                  Copy your SCIM 2.0 bearer token (shown once): <span className="font-mono font-bold break-all">{newScimToken}</span>
                </div>
              )}
              <div className="divide-y divide-slate-100 text-xs">
                {ssoProviders.map((p) => (
                  <div key={p.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div><span className="font-mono font-bold text-navy">{p.code}</span> · {p.name} · {p.protocol}</div>
                    <div className="text-xs text-slate-500">{p.scimEnabled ? 'SCIM 2.0 Active' : 'SSO Config'} · {p.issuerUrl || '—'}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PHI Envelope Encryption (AES-256-GCM KMS) & PostgreSQL RLS */}
          {admin && (
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-slate-700 shrink-0" />
                  Tenant PHI Envelope Encryption (AES-256-GCM KMS) &amp; PostgreSQL RLS
                </h2>
                <button
                  type="button"
                  disabled={rotatingDek}
                  onClick={async () => {
                    setRotatingDek(true);
                    try {
                      const res = await authFetch('/api/v1/enterprise/kms/rotate', {method: 'POST'});
                      if (res.ok) {
                        const d = (await res.json()) as {rotated?: {keyId: string; keyVersion: number}};
                        onToast(`Rotated active DEK to ${d.rotated?.keyId || 'new version'} (v${d.rotated?.keyVersion ?? ''}).`);
                        void loadTabData('identity');
                      } else {
                        onToast('DEK rotation failed.');
                      }
                    } finally {
                      setRotatingDek(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                >
                  {rotatingDek ? 'Rotating Key…' : 'Rotate Tenant DEK'}
                </button>
              </div>
              {kmsDiag && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2">
                      <div className="text-slate-500">Master Key (KEK)</div>
                      <div className="font-mono font-bold text-navy mt-0.5">
                        {kmsDiag.masterKeyConfigured ? 'PHI_ENCRYPTION_MASTER_KEY (Env)' : `Fallback (${kmsDiag.masterKeySource})`}
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2">
                      <div className="text-slate-500">Cipher &amp; Active DEKs</div>
                      <div className="font-mono font-bold text-teal-clinical mt-0.5 tabular-nums">
                        {kmsDiag.algorithm} · {kmsDiag.activeKeysCount} active
                      </div>
                    </div>
                    <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2">
                      <div className="text-slate-500">PostgreSQL Row-Level Security</div>
                      <div className="font-mono font-bold text-navy mt-0.5 tabular-nums">
                        {kmsDiag.rlsPolicyCount} RLS-enforced tables
                      </div>
                    </div>
                  </div>
                  {kmsDiag.keys.length > 0 && (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-md px-3">
                      {kmsDiag.keys.slice(0, 6).map((k) => (
                        <div key={k.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-navy">{k.keyId}</span>
                          <span className="text-slate-500 tabular-nums">
                            Tenant #{k.tenantId} · v{k.keyVersion} ·{' '}
                            <strong className={k.status === 'ACTIVE' ? 'text-teal-clinical' : 'text-slate-500'}>
                              {k.status}
                            </strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ═══ TAB 2: PHYSICAL RECORDS MANAGEMENT ═══ */}
      {tab === 'physical' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0">
            <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
              <Archive className="w-4 h-4" />
              Storage Locations &amp; Warehouses
            </h2>
            {canGovern && (
              <div className="space-y-2 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={locCode} onChange={(e) => setLocCode(e.target.value)} placeholder="Code (e.g. WH-A1)" className="border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
                  <input value={locRoom} onChange={(e) => setLocRoom(e.target.value)} placeholder="Room / Shelf" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={locFacility} onChange={(e) => setLocFacility(e.target.value)} placeholder="Facility" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
                  <select value={locType} onChange={(e) => setLocType(e.target.value as typeof locType)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                    <option value="ONSITE_ARCHIVE">Onsite Archive</option>
                    <option value="OFFSITE_WAREHOUSE">Offsite Warehouse</option>
                    <option value="CLINIC_FILING">Clinic Filing</option>
                    <option value="COLD_STORAGE">Cold Storage</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await authFetch('/api/v1/enterprise/physical/locations', {
                      method: 'POST',
                      headers: {'Content-Type': 'application/json'},
                      body: JSON.stringify({code: locCode, facility: locFacility, room: locRoom, storageType: locType}),
                    });
                    if (!res.ok) return onToast('Could not add location.');
                    setLocCode('');
                    setLocRoom('');
                    onToast('Physical storage location added.');
                    void loadTabData('physical');
                  }}
                  className="px-3 py-1.5 rounded-md bg-navy text-white font-semibold cursor-pointer"
                >
                  Add Location
                </button>
              </div>
            )}
            <div className="divide-y divide-slate-100 text-xs">
              {locations.map((l) => (
                <div key={l.id} className="py-2 flex justify-between">
                  <div><span className="font-mono font-bold text-navy">{l.code}</span> · {l.facility} / {l.room}</div>
                  <div className="font-mono text-slate-500 tabular-nums">{l.usedCount}/{l.capacity}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-4 space-y-3 min-w-0">
            <h2 className="text-sm font-bold text-navy">{t('wsx.esuitePhysical')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              <input value={physTitle} onChange={(e) => setPhysTitle(e.target.value)} placeholder="Chart / Box Title" className="sm:col-span-2 border border-slate-300 rounded-md px-2.5 py-1.5" />
              <select value={physType} onChange={(e) => setPhysType(e.target.value as typeof physType)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                <option value="BOX">Archival Box</option>
                <option value="CHART">Paper Chart</option>
                <option value="MICROFILM">Microfilm</option>
                <option value="MEDIA">Diagnostic Media</option>
                <option value="LEDGER">Register Ledger</option>
              </select>
              <input value={physMrn} onChange={(e) => setPhysMrn(e.target.value)} placeholder="MRN (optional)" className="border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
              <input value={physDept} onChange={(e) => setPhysDept(e.target.value)} placeholder="Dept" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
              <select value={physLocId} onChange={(e) => setPhysLocId(e.target.value)} className="sm:col-span-2 border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                <option value="">Assign Location…</option>
                {locations.map((l) => <option key={l.id} value={l.id}>{l.code} — {l.facility} / {l.room}</option>)}
              </select>
              <button
                type="button"
                onClick={async () => {
                  const res = await authFetch('/api/v1/enterprise/physical/records', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({title: physTitle, recordType: physType, patientMrn: physMrn, departmentCode: physDept, locationId: physLocId ? Number(physLocId) : null}),
                  });
                  if (!res.ok) return onToast('Could not register physical record.');
                  setPhysTitle('');
                  setPhysMrn('');
                  onToast('Barcoded physical record registered.');
                  void loadTabData('physical');
                }}
                className="bg-navy text-white font-semibold rounded-md px-3 py-1.5 cursor-pointer"
              >
                Register Barcode
              </button>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {physRecords.map((r) => (
                <div key={r.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-navy">{r.barcode}</span> · {r.recordType} · {r.status}
                    {r.legalHold && <span className="ml-1.5 font-bold text-amber-800">LEGAL HOLD</span>}
                    <div className="font-semibold text-slate-800">{r.title}</div>
                    <div className="text-xs text-slate-500">{r.locationLabel}{r.checkedOutToName ? ` · Custodian: ${r.checkedOutToName}` : ''}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const action = r.status === 'CHECKED_OUT' ? 'CHECK_IN' : 'CHECK_OUT';
                        const res = await authFetch(`/api/v1/enterprise/physical/records/${r.id}/custody`, {
                          method: 'POST',
                          headers: {'Content-Type': 'application/json'},
                          body: JSON.stringify({action}),
                        });
                        const d = (await res.json().catch(() => ({}))) as {error?: string};
                        if (!res.ok) {
                          onToast(d.error || 'Unable to update physical record custody.');
                          return;
                        }
                        onToast(`${r.barcode} ${action === 'CHECK_OUT' ? 'checked out' : 'returned'}.`);
                        void loadTabData('physical');
                      }}
                      className="px-2.5 py-1 rounded-md border border-slate-300 text-xs font-semibold text-navy cursor-pointer"
                    >
                      {r.status === 'CHECKED_OUT' ? 'Check In' : 'Check Out'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await authFetch(`/api/v1/enterprise/physical/records/${r.id}/custody`, {
                          method: 'POST',
                          headers: {'Content-Type': 'application/json'},
                          body: JSON.stringify({action: 'TOGGLE_HOLD'}),
                        });
                        const d = (await res.json().catch(() => ({}))) as {error?: string};
                        if (!res.ok) {
                          onToast(d.error || 'Unable to toggle legal hold.');
                          return;
                        }
                        onToast(`Updated legal hold for ${r.barcode}.`);
                        void loadTabData('physical');
                      }}
                      className="px-2 py-1 rounded-md border border-amber-300 text-xs font-semibold text-amber-800 cursor-pointer"
                    >
                      <Lock className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ═══ TAB 3: VISUAL WORKFLOW DESIGNER, CHANNELS, ZONAL OCR & MOBILE SCANNER ═══ */}
      {tab === 'workflows' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-navy">{t('wsx.esuiteWorkflow')}</h2>
              <div className="flex flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
                <input value={wfName} onChange={(e) => setWfName(e.target.value)} placeholder="Workflow Name" className="w-full sm:w-auto min-w-0 flex-1 border border-slate-300 rounded-md px-2.5 py-1.5" />
                <button
                  type="button"
                  onClick={() => {
                    const id = `step_${wfNodes.length + 1}`;
                    const prev = wfNodes[wfNodes.length - 1]!;
                    setWfNodes([...wfNodes, {id, type: 'APPROVAL', label: `Review Step ${wfNodes.length}`, assigneeRole: 'DEPT_HEAD', slaHours: 12, x: prev.x + 170, y: 50}]);
                    setWfEdges([...wfEdges, {from: prev.id, to: id}]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 text-navy font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Node
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!wfName.trim()) return onToast('Enter a workflow name.');
                    const res = await authFetch('/api/v1/enterprise/workflows', {
                      method: 'POST',
                      headers: {'Content-Type': 'application/json'},
                      body: JSON.stringify({name: wfName, nodes: wfNodes, edges: wfEdges}),
                    });
                    if (!res.ok) return onToast('Could not save workflow.');
                    setWfName('');
                    onToast('Visual workflow saved.');
                    void loadTabData('workflows');
                  }}
                  className="px-3 py-1.5 rounded-md bg-navy text-white font-semibold cursor-pointer"
                >
                  Save Workflow
                </button>
              </div>
            </div>
            {/* SVG Node Canvas */}
            <div className="overflow-x-auto bg-slate-50 border border-slate-200 rounded-md p-3">
              <svg width={Math.max(920, wfNodes.length * 185)} height={140} className="block">
                {wfEdges.map((edge, i) => {
                  const from = wfNodes.find((n) => n.id === edge.from);
                  const to = wfNodes.find((n) => n.id === edge.to);
                  if (!from || !to) return null;
                  return (
                    <line key={i} x1={from.x + 140} y1={from.y + 24} x2={to.x} y2={to.y + 24} stroke="#0F2942" strokeWidth={2} markerEnd="url(#wfArrow)" />
                  );
                })}
                <defs>
                  <marker id="wfArrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
                    <path d="M0,0 L0,6 L7,3 z" fill="#0F2942" />
                  </marker>
                </defs>
                {wfNodes.map((n) => (
                  <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
                    <rect width="140" height="48" rx="6" fill={n.type === 'START' || n.type === 'END' ? '#0F2942' : '#FFFFFF'} stroke="#0F2942" strokeWidth={1.5} />
                    <text x="70" y="20" textAnchor="middle" fontSize="9" fontWeight="700" fill={n.type === 'START' || n.type === 'END' ? '#CBD5E1' : '#64748B'}>{n.type}</text>
                    <text x="70" y="35" textAnchor="middle" fontSize="10" fontWeight="700" fill={n.type === 'START' || n.type === 'END' ? '#FFFFFF' : '#0F2942'}>{n.label}</text>
                  </g>
                ))}
              </svg>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="divide-y divide-slate-100">
                <div className="font-bold text-navy pb-1">Saved Workflows ({wfDefs.length})</div>
                {wfDefs.map((w) => (
                  <div key={w.id} className="py-2 flex items-center justify-between gap-2">
                    <div><span className="font-mono font-bold text-navy">{w.code}</span> · {w.name} ({w.runCount} runs)</div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await authFetch(`/api/v1/enterprise/workflows/${w.id}/run`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({targetLabel: w.name})});
                        const d = (await res.json().catch(() => ({}))) as {error?: string};
                        if (!res.ok) {
                          onToast(d.error || 'Unable to run workflow.');
                          return;
                        }
                        onToast(`Started workflow ${w.code}.`);
                        void loadTabData('workflows');
                      }}
                      className="px-2.5 py-1 rounded-md bg-teal-clinical text-white font-semibold cursor-pointer"
                    >
                      Run
                    </button>
                  </div>
                ))}
              </div>
              <div className="divide-y divide-slate-100">
                <div className="font-bold text-navy pb-1">Active Runs ({wfInsts.length})</div>
                {wfInsts.map((i) => (
                  <div key={i.id} className="py-2 flex items-center justify-between gap-2">
                    <div><span className="font-mono font-bold text-navy">{i.instanceCode}</span> · {i.status} · Node: {i.currentNodeId}</div>
                    {i.status === 'RUNNING' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await authFetch(`/api/v1/enterprise/workflows/instances/${i.id}/advance`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({note: 'Approved'})});
                          const d = (await res.json().catch(() => ({}))) as {error?: string};
                          if (!res.ok) {
                            onToast(d.error || 'Unable to advance workflow.');
                            return;
                          }
                          onToast(`Advanced ${i.instanceCode}.`);
                          void loadTabData('workflows');
                        }}
                        className="px-2.5 py-1 rounded-md border border-navy text-navy font-semibold cursor-pointer"
                      >
                        Advance
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs min-w-0">
              <h3 className="text-sm font-bold text-navy">Omnichannel Capture &amp; Zonal OCR</h3>
              <div className="flex flex-wrap gap-2">
                <input value={chanName} onChange={(e) => setChanName(e.target.value)} placeholder="Channel name" className="flex-1 min-w-[140px] border border-slate-300 rounded-md px-2.5 py-1.5" />
                <select value={chanType} onChange={(e) => setChanType(e.target.value as typeof chanType)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  <option value="EMAIL_IMAP">Email IMAP</option>
                  <option value="EFAX">eFax Gateway</option>
                  <option value="GRAPH_API">MS Graph Inbox</option>
                  <option value="TWAIN_BRIDGE">TWAIN Bridge</option>
                  <option value="MOBILE_SCAN">Mobile Scanner</option>
                </select>
                <input value={chanEndpoint} onChange={(e) => setChanEndpoint(e.target.value)} placeholder="Mailbox / URL" className="flex-1 min-w-[140px] border border-slate-300 rounded-md px-2.5 py-1.5" />
                <button type="button" onClick={async () => {
                  const res = await authFetch('/api/v1/enterprise/capture/channels', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name: chanName, channelType: chanType, endpoint: chanEndpoint})});
                  if (!res.ok) { const d = (await res.json().catch(() => ({}))) as {error?: string}; onToast(d.error || 'Could not save capture channel.'); return; }
                  setChanName(''); setChanEndpoint(''); onToast('Capture channel saved.'); void loadTabData('workflows');
                }} className="px-3 py-1.5 bg-navy text-white font-semibold rounded-md cursor-pointer">Add</button>
              </div>
              <div className="divide-y divide-slate-100">
                {channels.map((c) => (
                  <div key={c.id} className="py-1.5 flex justify-between items-center gap-2">
                    <span className="min-w-0 truncate"><strong className="font-mono">{c.code}</strong> · {c.name} ({c.channelType})</span>
                    <button type="button" onClick={async () => {
                      const res = await authFetch(`/api/v1/enterprise/capture/channels/${c.id}/test`, {method: 'POST'});
                      const d = (await res.json().catch(() => ({}))) as {error?: string};
                      if (!res.ok) {
                        onToast(d.error || 'Channel verification failed.');
                        return;
                      }
                      onToast('Channel verified.');
                      void loadTabData('workflows');
                    }} className="text-teal-clinical font-semibold cursor-pointer shrink-0">Test</button>
                  </div>
                ))}
              </div>
              <div className="pt-2 border-t border-slate-200 flex flex-wrap gap-2">
                <input value={zocrName} onChange={(e) => setZocrName(e.target.value)} placeholder="Zonal OCR Template name" className="flex-1 min-w-[140px] border border-slate-300 rounded-md px-2.5 py-1.5" />
                <input type="number" value={zocrMinConf} onChange={(e) => setZocrMinConf(Number(e.target.value))} className="w-20 border border-slate-300 rounded-md px-2 py-1.5 tabular-nums" />
                <button type="button" onClick={async () => {
                  const res = await authFetch('/api/v1/enterprise/capture/zonal-templates', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({name: zocrName, minConfidence: zocrMinConf, zones: [{fieldKey: 'mrn', label: 'Patient MRN', pageIndex: 0, xPct: 60, yPct: 5, widthPct: 30, heightPct: 8}]}),
                  });
                  if (!res.ok) { const d = (await res.json().catch(() => ({}))) as {error?: string}; onToast(d.error || 'Could not save zonal OCR template.'); return; }
                  setZocrName(''); onToast('Zonal OCR template added.'); void loadTabData('workflows');
                }} className="px-3 py-1.5 bg-navy text-white font-semibold rounded-md cursor-pointer">Add Zonal</button>
              </div>
              <div className="text-xs text-slate-500">Active Zonal Templates: {zonalTpls.map((z) => `${z.name} (>=${z.minConfidence}%)`).join(' · ') || 'None yet'}</div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs min-w-0">
              <h3 className="text-sm font-bold text-navy flex items-center gap-1.5">
                <Camera className="w-4 h-4" />
                Mobile Camera Document Enhancer
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select value={scanFilter} onChange={(e) => setScanFilter(e.target.value as typeof scanFilter)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  <option value="BW">High-Contrast B&amp;W (OCR)</option>
                  <option value="GRAY">Grayscale Enhance</option>
                  <option value="NONE">Original Color</option>
                </select>
                <label className="px-3 py-1.5 rounded-md bg-navy text-white font-semibold cursor-pointer">
                  Capture / Upload Photo
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handleMobileScanFile(e.target.files?.[0])} />
                </label>
              </div>
              <canvas ref={scanCanvasRef} className={`w-full max-h-56 object-contain border border-slate-200 rounded-md bg-slate-50 ${scanPreviewReady ? 'block' : 'hidden'}`} />
              {!scanPreviewReady && <div className="py-8 text-center text-slate-400 border border-dashed border-slate-200 rounded-md">Snap a paper chart or consent page to enhance contrast before OCR indexing.</div>}
            </div>
          </div>
        </div>
      )}

      {/* ═══ TAB 4: LEGAL MATTERS / eDISCOVERY & EVENT-BASED RETENTION ═══ */}
      {tab === 'legal' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs min-w-0">
            <h2 className="text-sm font-bold text-navy">Legal Matters &amp; eDiscovery Bundles</h2>
            {canGovern && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input value={matterTitle} onChange={(e) => setMatterTitle(e.target.value)} placeholder="Matter Title" className="sm:col-span-2 border border-slate-300 rounded-md px-2.5 py-1.5" />
                <input value={matterDocket} onChange={(e) => setMatterDocket(e.target.value)} placeholder="Docket #" className="border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
                <input value={matterCounsel} onChange={(e) => setMatterCounsel(e.target.value)} placeholder="Lead Counsel" className="sm:col-span-2 border border-slate-300 rounded-md px-2.5 py-1.5" />
                <button type="button" onClick={async () => {
                  const res = await authFetch('/api/v1/enterprise/legal-matters', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({title: matterTitle, docketNumber: matterDocket, leadCounsel: matterCounsel})});
                  if (!res.ok) return onToast('Could not open matter.');
                  setMatterTitle(''); setMatterDocket(''); setMatterCounsel(''); onToast('Legal matter hold opened.'); void loadTabData('legal');
                }} className="bg-navy text-white font-semibold rounded-md px-3 py-1.5 cursor-pointer">Open Matter</button>
              </div>
            )}
            <div className="divide-y divide-slate-100">
              {matters.map((m) => (
                <div key={m.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-navy">{m.matterCode}</span> · {m.status} · {m.items.length} held item(s)
                    <div className="font-semibold text-slate-900">{m.title}</div>
                  </div>
                  {canGovern && (
                    <div className="flex gap-1.5">
                      <button type="button" onClick={async () => {
                        const res = await authFetch(`/api/v1/enterprise/legal-matters/${m.id}/export`);
                        if (!res.ok) return onToast('Export failed.');
                        const blob = await res.blob();
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${m.matterCode}_eDiscovery_LoadFile.zip`;
                        a.click();
                        setTimeout(() => URL.revokeObjectURL(url), 1000);
                        onToast(`Exported ${m.matterCode} Load-File ZIP.`);
                      }} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-clinical text-white font-semibold cursor-pointer">
                        <Download className="w-3 h-3" />
                        Load-File ZIP
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs min-w-0">
            <h2 className="text-sm font-bold text-navy">Event-Based Retention Schedules</h2>
            {canGovern && (
              <div className="flex flex-wrap gap-2">
                <input value={retName} onChange={(e) => setRetName(e.target.value)} placeholder="Rule name" className="flex-1 min-w-[140px] border border-slate-300 rounded-md px-2.5 py-1.5" />
                <select value={retTrigger} onChange={(e) => setRetTrigger(e.target.value as typeof retTrigger)} className="border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                  <option value="DISCHARGE_DATE">Discharge Date</option>
                  <option value="AGE_21">Patient Age 21</option>
                  <option value="EMPLOYMENT_END">Employment End</option>
                  <option value="CONTRACT_EXPIRY">Contract Expiry</option>
                  <option value="CASE_CLOSED">Case Closed</option>
                </select>
                <input type="number" value={retYears} onChange={(e) => setRetYears(Number(e.target.value))} className="w-16 border border-slate-300 rounded-md px-2 py-1.5 tabular-nums" />
                <button type="button" onClick={async () => {
                  const res = await authFetch('/api/v1/enterprise/retention-events', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name: retName, triggerEvent: retTrigger, yearsAfterEvent: retYears})});
                  if (!res.ok) { const d = (await res.json().catch(() => ({}))) as {error?: string}; onToast(d.error || 'Could not save retention rule.'); return; }
                  setRetName(''); onToast('Event-based retention rule saved.'); void loadTabData('legal');
                }} className="bg-navy text-white font-semibold rounded-md px-3 py-1.5 cursor-pointer">Add Rule</button>
              </div>
            )}
            <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5 flex flex-wrap items-center gap-2">
              <span className="font-semibold text-navy">Calculator:</span>
              <input type="date" value={calcDate} onChange={(e) => setCalcDate(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1 bg-white" />
              <button type="button" onClick={async () => {
                const res = await authFetch('/api/v1/enterprise/retention-events/calculate', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({eventDate: calcDate, yearsAfterEvent: retYears})});
                const d = (await res.json().catch(() => ({}))) as {calculation?: typeof calcResult; error?: string};
                if (!res.ok) { onToast(d.error || 'Retention calculation failed.'); return; }
                setCalcResult(d.calculation ?? null);
              }} className="px-2.5 py-1 bg-navy text-white font-semibold rounded-md cursor-pointer">Compute +{retYears}y</button>
              {calcResult && <span className="font-mono font-bold text-teal-clinical">Eligible: {calcResult.eligibleForDispositionAt}</span>}
            </div>
            <div className="divide-y divide-slate-100">
              {retRules.map((r) => (
                <div key={r.id} className="py-2"><span className="font-mono font-bold text-navy">{r.code}</span> · {r.name} · {r.triggerEvent} +{r.yearsAfterEvent} yrs</div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ═══ TAB 5: EMPI DUPLICATES & HL7 v2 INBOUND INTEROP ═══ */}
      {tab === 'empi' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs min-w-0">
            <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
              <Users className="w-4 h-4 shrink-0" />
              EMPI Fuzzy Duplicate Matching ({empiCandidates.length})
            </h2>
            <div className="divide-y divide-slate-100">
              {empiCandidates.length === 0 ? (
                <div className="py-6 text-center text-slate-400">No probable duplicate patients detected across the registry.</div>
              ) : (
                empiCandidates.map((c, idx) => (
                  <div key={idx} className="py-2.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-navy">
                      <span>{c.score}% match · {c.reasons.join(' · ')}</span>
                      {canGovern && (
                        <button type="button" onClick={async () => {
                          const res = await authFetch('/api/v1/enterprise/empi/merge', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({survivingMrn: c.primary.mrn, retiredMrn: c.duplicate.mrn})});
                          if (!res.ok) { const d = (await res.json().catch(() => ({}))) as {error?: string}; onToast(d.error || 'Could not merge duplicate records.'); return; }
                          onToast(`Merged ${c.duplicate.mrn} into ${c.primary.mrn}.`); void loadTabData('empi');
                        }} className="text-teal-clinical font-semibold cursor-pointer">Merge into {c.primary.mrn}</button>
                      )}
                    </div>
                    <div className="text-slate-600">{c.primary.mrn} ({c.primary.fullName}) ↔ {c.duplicate.mrn} ({c.duplicate.fullName})</div>
                  </div>
                ))
              )}
            </div>
            {empiMerges.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-1.5">
                <div className="font-bold text-navy">Merge Provenance History</div>
                {empiMerges.map((m) => (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono break-all">{m.mergeCode}: {m.retiredMrn} → {m.survivingMrn} ({m.status})</span>
                    {m.status === 'MERGED' && canGovern && (
                      <button type="button" onClick={async () => {
                        const res = await authFetch(`/api/v1/enterprise/empi/merges/${m.id}/unmerge`, {method: 'POST'});
                        const d = (await res.json().catch(() => ({}))) as {error?: string};
                        if (!res.ok) {
                          onToast(d.error || 'Unable to unmerge EMPI record.');
                          return;
                        }
                        onToast(`Unmerged ${m.mergeCode}.`);
                        void loadTabData('empi');
                      }} className="inline-flex items-center gap-1 text-amber-800 font-semibold cursor-pointer shrink-0"><Undo2 className="w-3 h-3" />Unmerge</button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs min-w-0">
            <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
              <Network className="w-4 h-4 shrink-0" />
              Live HL7 v2 Inbound Parser (ADT / MDM)
            </h2>
            <textarea value={hl7Input} onChange={(e) => setHl7Input(e.target.value)} rows={4} className="w-full font-mono text-xs border border-slate-300 rounded-md p-2.5" />
            <button type="button" onClick={async () => {
              const res = await authFetch('/api/v1/enterprise/interop/hl7/ingest', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({rawHl7: hl7Input})});
              if (!res.ok) { const d = (await res.json().catch(() => ({}))) as {error?: string}; onToast(d.error || 'Could not ingest HL7 v2 message.'); return; }
              onToast('HL7 v2 message parsed and acknowledged (MSA|AA).'); void loadTabData('empi');
            }} className="px-3 py-1.5 rounded-md bg-navy text-white font-semibold cursor-pointer">Ingest HL7 Message</button>
            <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
              {interopMsgs.map((m) => (
                <div key={m.id} className="py-1.5 flex flex-wrap justify-between gap-2 font-mono text-xs">
                  <span className="truncate">{m.messageCode} · {m.messageType} · {m.patientMrn || '—'}</span>
                  <span className="text-teal-clinical font-bold shrink-0">{m.status}</span>
                </div>
              ))}
            </div>
          </div>

          {/* DHIS2 / WHO IDSR Surveillance Weekly Aggregate Export */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-navy">
                  WHO IDSR &amp; DHIS2 Weekly Epidemiological Surveillance Aggregate
                </h2>
                <p className="text-slate-500 mt-0.5">
                  Aggregates notifiable cases (Malaria, Ebola/VHF, Mpox, Yellow Fever, Cholera, Viral Hepatitis, Meningitis, Lassa) into DHIS2 dataValueSets JSON.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={dhis2Period}
                  onChange={(e) => setDhis2Period(e.target.value)}
                  placeholder="2026W52"
                  className="w-24 border border-slate-300 rounded-md px-2.5 py-1.5 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const qs = dhis2Period.trim() ? `?period=${encodeURIComponent(dhis2Period.trim())}` : '';
                    const res = await authFetch(`/api/v1/idsr/dhis2-aggregate${qs}`);
                    const d = (await res.json().catch(() => null)) as (typeof dhis2Report & {error?: string}) | null;
                    if (!res.ok || !d) {
                      onToast(d?.error || 'Could not refresh DHIS2 IDSR surveillance counts.');
                      return;
                    }
                    setDhis2Report(d);
                    onToast('Refreshed DHIS2 IDSR surveillance counts.');
                  }}
                  className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-navy font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Refresh Period
                </button>
                {dhis2Report && (
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([JSON.stringify(dhis2Report, null, 2)], {type: 'application/json'});
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `dhis2-idsr-${dhis2Report.period}.json`;
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(url), 1000);
                      onToast(`Exported DHIS2 payload (${dhis2Report.period}).`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-white font-semibold hover:bg-navy-hover cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export DHIS2 JSON
                  </button>
                )}
              </div>
            </div>
            {dhis2Report && (
              <div className="space-y-2">
                <div className="text-slate-600 font-mono">
                  OrgUnit: <strong>{dhis2Report.orgUnit}</strong> · Period: <strong>{dhis2Report.period}</strong> · Target:{' '}
                  <span>{dhis2Report.dhis2Configured ? 'Live DHIS2 Endpoint' : 'Local Export Mode'}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {dhis2Report.dataValues.map((dv) => (
                    <div key={dv.dataElement} className="border border-slate-200 rounded-md px-3 py-2 bg-slate-50 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-navy truncate">{dv.label}</div>
                        <div className="font-mono text-[11px] text-slate-500">{dv.icd10Code} · {dv.dataElement}</div>
                      </div>
                      <span className="font-mono text-base font-bold text-navy tabular-nums shrink-0">{dv.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══ TAB 6: E-SIGN ENVELOPES, ROI PORTAL, MULTI-TENANCY & COMPLIANCE SNAPSHOT ═══ */}
      {tab === 'portals' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs min-w-0">
              <h2 className="text-sm font-bold text-navy">External E-Signature Envelopes</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input value={envTitle} onChange={(e) => setEnvTitle(e.target.value)} placeholder="Envelope Title" className="sm:col-span-2 border border-slate-300 rounded-md px-2.5 py-1.5" />
                <input value={envSignerName} onChange={(e) => setEnvSignerName(e.target.value)} placeholder="Signer Name" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
                <input value={envSignerEmail} onChange={(e) => setEnvSignerEmail(e.target.value)} placeholder="Signer Email" className="border border-slate-300 rounded-md px-2.5 py-1.5" />
                <input value={envTargetId} onChange={(e) => setEnvTargetId(e.target.value)} placeholder="Vault File ID" className="border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={envRequireOtp} onChange={(e) => setEnvRequireOtp(e.target.checked)} />Require 6-Digit OTP</label>
              </div>
              <button type="button" onClick={async () => {
                const res = await authFetch('/api/v1/enterprise/envelopes', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({title: envTitle, targetType: 'VAULT_FILE', targetId: Number(envTargetId) || 1, requireOtp: envRequireOtp, signers: [{signerName: envSignerName, signerEmail: envSignerEmail}]}),
                });
                const d = (await res.json().catch(() => ({}))) as {signers?: Array<{accessToken: string; otpCodeOnce?: string}>; error?: string};
                if (!res.ok) return onToast(d.error || 'Could not send envelope.');
                const s = d.signers?.[0];
                if (s) setLastOtpInfo(`Link: /sign/${s.accessToken}${s.otpCodeOnce ? ` · OTP: ${s.otpCodeOnce}` : ''}`);
                setEnvTitle(''); setEnvSignerName(''); setEnvSignerEmail('');
                onToast('External signing envelope created.');
                void loadTabData('portals');
              }} className="px-3 py-1.5 bg-navy text-white font-semibold rounded-md cursor-pointer">Send Signing Envelope</button>
              {lastOtpInfo && <div className="bg-teal-50 border border-teal-200 p-2 rounded-md font-mono text-xs break-all">{lastOtpInfo}</div>}
              <div className="divide-y divide-slate-100">
                {envelopes.map((e) => (
                  <div key={e.id} className="py-2">
                    <div className="font-bold text-navy">{e.envelopeCode} · {e.title} · {e.status}</div>
                    {e.signers.map((s) => (
                      <div key={s.id} className="text-xs text-slate-600 flex justify-between gap-2">
                        <span>{s.signerName} ({s.status})</span>
                        <a href={`/sign/${s.accessToken}`} target="_blank" rel="noreferrer" className="text-teal-clinical underline">Open /sign</a>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-navy">Patient ROI Portal Queue</h2>
                <a href="/roi-portal" target="_blank" rel="noreferrer" className="text-xs font-semibold text-teal-clinical underline">Open Public Portal</a>
              </div>
              <div className="divide-y divide-slate-100">
                {roiReqs.length === 0 ? <div className="py-6 text-center text-slate-400">No external ROI requests submitted yet.</div> : roiReqs.map((r) => (
                  <div key={r.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-navy">{r.requestCode}</span> · {r.patientMrn} · {r.status}
                      <div className="text-slate-500">{r.requesterName} ({r.requesterEmail})</div>
                    </div>
                    {r.status !== 'APPROVED_READY' && (
                      <button type="button" onClick={async () => {
                        const res = await authFetch(`/api/v1/enterprise/roi-requests/${r.id}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({status: 'APPROVED_READY', fulfilledReleaseCode: `ROI-${Date.now().toString().slice(-5)}`})});
                        const d = (await res.json().catch(() => ({}))) as {error?: string};
                        if (!res.ok) {
                          onToast(d.error || 'Unable to approve ROI request.');
                          return;
                        }
                        onToast(`Approved ${r.requestCode}.`);
                        void loadTabData('portals');
                      }} className="px-2.5 py-1 rounded-md bg-teal-clinical text-white font-semibold cursor-pointer">Mark Ready</button>
                    )}
                  </div>
                ))}
              </div>
              {outbound.length > 0 && (
                <div className="pt-2 border-t border-slate-200">
                  <div className="font-bold text-navy mb-1">Outbound Dispatch Log ({outbound.length})</div>
                  <div className="max-h-28 overflow-y-auto text-xs text-slate-500 space-y-1">
                    {outbound.slice(0, 6).map((m) => <div key={m.id}>{m.messageCode} → {m.recipient} ({m.provider})</div>)}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
                <Building2 className="w-4 h-4" />
                Multi-Hospital Tenants &amp; Compliance Readiness
              </h2>
              {canGovern && (
                <button type="button" onClick={() => void handleDownloadSnapshot()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-white font-semibold cursor-pointer">
                  <Download className="w-3.5 h-3.5" />
                  Export Compliance Snapshot
                </button>
              )}
            </div>
            {admin && (
              <div className="flex flex-wrap gap-2">
                <input value={tenantSlug} onChange={(e) => setTenantSlug(e.target.value)} placeholder="slug (e.g. north-clinic)" className="w-full sm:w-auto border border-slate-300 rounded-md px-2.5 py-1.5 font-mono" />
                <input value={tenantName} onChange={(e) => setTenantName(e.target.value)} placeholder="Hospital / Campus Name" className="flex-1 min-w-[160px] border border-slate-300 rounded-md px-2.5 py-1.5" />
                <button type="button" onClick={async () => {
                  const res = await authFetch('/api/v1/enterprise/tenants', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({slug: tenantSlug, name: tenantName})});
                  if (!res.ok) { const d = (await res.json().catch(() => ({}))) as {error?: string}; onToast(d.error || 'Could not provision tenant.'); return; }
                  setTenantSlug(''); setTenantName(''); onToast('Tenant provisioned.'); void loadTabData('portals');
                }} className="px-3 py-1.5 bg-teal-clinical text-white font-semibold rounded-md cursor-pointer">Provision Tenant</button>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {tenantsList.map((t) => (
                <div key={t.id} className="border border-slate-200 rounded-md p-3 bg-slate-50 space-y-1 min-w-0">
                  <div className="flex justify-between gap-2 font-bold text-navy">
                    <span className="truncate">{t.name}</span>
                    {t.isPrimary && <CheckCircle2 className="w-4 h-4 text-slate-700 shrink-0" />}
                  </div>
                  <div className="font-mono text-xs text-slate-500 break-all">Slug: {t.slug} · KMS: {t.kmsKeyFingerprint}</div>
                  <div className="text-xs text-slate-500">Profile: {t.complianceProfile}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
