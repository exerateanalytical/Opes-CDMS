import React, {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  Languages,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';

type AiToolId = 'pii' | 'coach' | 'plain' | 'referral' | 'builder' | 'policy';

interface AiStatus {
  enabled: boolean;
  geminiConfigured: boolean;
  model: string;
  storeEnabled: boolean;
  humanReviewRequired: boolean;
  canManageSettings: boolean;
}

interface AiContextData {
  documents: Array<{
    id: number;
    uid: string;
    title: string;
    documentType: string;
    departmentCode: string;
    status: string;
  }>;
  referrals: Array<{
    id: number;
    packetCode: string;
    toFacilityName: string;
    urgency: string;
    status: string;
  }>;
  publishedPolicyCount: number;
  departments: Array<{code: string; name: string}>;
  regulatoryPacks: Array<{
    packCode: string;
    title: string;
    authority: string;
    previousVersion: string;
    latestVersion: string;
    highlightChanges: string[];
  }>;
}

interface PiiFinding {
  category: string;
  snippetMasked: string;
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rationale: string;
  confidence: number;
}

interface PreSignResult {
  readinessScore: number;
  verdict: 'READY' | 'REVIEW_RECOMMENDED' | 'DEFICIENCIES_FOUND';
  issues: Array<{
    severity: 'HIGH' | 'MEDIUM' | 'LOW';
    fieldOrSection: string;
    message: string;
    recommendation: string;
  }>;
  disclaimer: string;
}

interface PlainResult {
  language: string;
  readingLevel: string;
  headline: string;
  plainSummary: string;
  keyPoints: string[];
  questionsForDoctor: string[];
  disclaimer: string;
}

interface ReferralSummaryResult {
  headline: string;
  fiveBulletHandoff: string[];
  missingItemsChecklist: string[];
  disclaimer: string;
}

interface DraftedTemplate {
  code: string;
  title: string;
  documentType: string;
  category: string;
  departmentCode: string;
  description: string;
  requiresCosign: boolean;
  schemaJson: {
    sections: Array<{
      id: string;
      title: string;
      fields: Array<{
        key: string;
        label: string;
        type: string;
        required?: boolean;
        options?: string[];
        placeholder?: string;
        span?: number;
      }>;
    }>;
  };
  disclaimer: string;
}

interface PackDiffResult {
  executiveSummary: string;
  impactedTeams: string[];
  actionChecklist: string[];
  disclaimer: string;
}

interface PolicyQaResult {
  answer: string;
  citations: Array<{policyCode: string; title: string; version: string; quote: string}>;
  groundedInApprovedPolicies: boolean;
  disclaimer: string;
}

const TOOL_TABS: Array<{
  id: AiToolId;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {id: 'pii', label: 'PII Redaction Scan', icon: ShieldAlert},
  {id: 'coach', label: 'Pre-Sign Coach', icon: ClipboardCheck},
  {id: 'plain', label: 'Plain Language', icon: Languages},
  {id: 'referral', label: 'Referral Summary', icon: Send},
  {id: 'builder', label: 'Form Builder & Packs', icon: FilePlus2},
  {id: 'policy', label: 'Policy & SOP Q&A', icon: BookOpenCheck},
];

const LANGUAGES = ['English', 'Spanish', 'French', 'Arabic', 'Portuguese', 'Hindi', 'Swahili', 'Mandarin'];

function readFileAsBase64Raw(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result || '');
      const idx = s.indexOf(',');
      resolve(idx >= 0 ? s.slice(idx + 1) : s);
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function HumanReviewBanner({text}: {text?: string}) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-700" />
      <span>
        {text || 'AI Draft — Human clinician, privacy officer, or HIM review is required before taking action.'}
      </span>
    </div>
  );
}

export function AiGovernancePanel({
  onJumpToRoi,
  initialTool = 'pii',
  initialReferralId = '',
  initialPackCode = '',
}: {
  onJumpToRoi?: (payload?: {boxesJson?: string; pdfBase64?: string; pdfName?: string}) => void;
  initialTool?: AiToolId;
  initialReferralId?: string;
  initialPackCode?: string;
}) {
  const [tool, setTool] = useState<AiToolId>(initialTool);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [ctx, setCtx] = useState<AiContextData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Tool 1: PII Redaction
  const [piiText, setPiiText] = useState('');
  const [piiReason, setPiiReason] = useState('External insurer ROI release');
  const [piiPdfName, setPiiPdfName] = useState('');
  const [piiPdfBase64, setPiiPdfBase64] = useState('');
  const [piiResult, setPiiResult] = useState<{findings: PiiFinding[]; disclaimer: string} | null>(null);

  // Tool 2: Pre-Sign Coach
  const [coachDocId, setCoachDocId] = useState('');
  const [coachText, setCoachText] = useState('');
  const [coachResult, setCoachResult] = useState<PreSignResult | null>(null);

  // Tool 3: Plain Language
  const [plainDocId, setPlainDocId] = useState('');
  const [plainLang, setPlainLang] = useState('Spanish');
  const [plainText, setPlainText] = useState('');
  const [plainResult, setPlainResult] = useState<PlainResult | null>(null);

  // Tool 4: Referral Summary
  const [refId, setRefId] = useState(initialReferralId);
  const [refText, setRefText] = useState('');
  const [refResult, setRefResult] = useState<ReferralSummaryResult | null>(null);

  // Tool 5: Form Builder & Pack Diff
  const [builderPrompt, setBuilderPrompt] = useState(
    'Post-operative ambulatory discharge checklist with wound care verification, pain score, warning signs acknowledged, interpreter confirmation, and clinician + patient signatures.',
  );
  const [builderDept, setBuilderDept] = useState('GEN');
  const [draftTemplate, setDraftTemplate] = useState<DraftedTemplate | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [selectedPackCode, setSelectedPackCode] = useState(initialPackCode);
  const [packDiffResult, setPackDiffResult] = useState<PackDiffResult | null>(null);

  useEffect(() => {
    setTool(initialTool);
  }, [initialTool]);

  useEffect(() => {
    if (initialReferralId && initialReferralId !== refId) {
      setRefId(initialReferralId);
      setRefResult(null);
    }
  }, [initialReferralId, refId]);

  useEffect(() => {
    if (initialPackCode && initialPackCode !== selectedPackCode) {
      setSelectedPackCode(initialPackCode);
      setPackDiffResult(null);
    }
  }, [initialPackCode, selectedPackCode]);

  // Tool 6: Policy Q&A
  const [policyQuestion, setPolicyQuestion] = useState('');
  const [policyResult, setPolicyResult] = useState<PolicyQaResult | null>(null);

  const loadMeta = useCallback(async () => {
    try {
      const [statusRes, ctxRes] = await Promise.all([
        authFetch('/api/v1/ai-governance/status'),
        authFetch('/api/v1/ai-governance/context'),
      ]);
      if (statusRes.ok) {
        setStatus((await statusRes.json()) as AiStatus);
      }
      if (ctxRes.ok) {
        const data = (await ctxRes.json()) as AiContextData;
        setCtx(data);
        if (data.departments.length > 0 && !data.departments.some((d) => d.code === builderDept)) {
          setBuilderDept(data.departments[0]!.code);
        }
        if (data.regulatoryPacks.length > 0 && !selectedPackCode) {
          setSelectedPackCode(data.regulatoryPacks[0]!.packCode);
        }
      }
    } catch {
      setError('Unable to load AI governance status.');
    }
  }, [builderDept, selectedPackCode]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const callAi = async <T,>(url: string, body: Record<string, unknown>): Promise<T | null> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch(url, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as T & {error?: string};
      if (!res.ok) {
        setError(json.error || `Request failed (${res.status}).`);
        return null;
      }
      return json;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error calling AI governance service.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const toggleAiPolicy = async () => {
    if (!status) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/v1/ai-governance/settings', {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({aiAssistEnabled: !status.enabled}),
      });
      const json = (await res.json().catch(() => ({}))) as {enabled?: boolean; error?: string};
      if (!res.ok) {
        setError(json.error || 'Could not update AI policy setting.');
        return;
      }
      setStatus({...status, enabled: Boolean(json.enabled)});
      setNotice(`AI Assist is now ${json.enabled ? 'enabled' : 'disabled'} for this organization.`);
    } finally {
      setBusy(false);
    }
  };

  const saveDraftToCatalog = async () => {
    if (!draftTemplate) return;
    setSavingDraft(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/v1/ai-governance/draft-template/save', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(draftTemplate),
      });
      const json = (await res.json().catch(() => ({}))) as {
        template?: {code: string; title: string};
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || 'Failed to save drafted template.');
        return;
      }
      setNotice(`Saved custom template "${json.template?.title}" (${json.template?.code}) to the active catalog.`);
    } finally {
      setSavingDraft(false);
    }
  };

  const disabledByAdmin = status?.enabled === false;

  return (
    <div className="space-y-4">
      {/* Header & Safeguard Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Sparkles className="w-4 h-4 text-slate-700" />
            <h2 className="text-sm font-bold text-slate-900">Document-Governance AI Studio</h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
              Human Review Required
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
              Zero Retention (store: false)
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Advisory document-governance assistance only. AI never auto-signs, auto-redacts, auto-releases, diagnoses, or overwrites finalized records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {status?.canManageSettings && (
            <button
              onClick={toggleAiPolicy}
              disabled={busy}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                status.enabled
                  ? 'border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100'
                  : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              AI Policy: {status.enabled ? 'Enabled' : 'Disabled'}
            </button>
          )}
        </div>
      </div>

      {disabledByAdmin && (
        <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 text-xs text-slate-700 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-slate-600 shrink-0" />
          AI Assist is currently turned off by administrator policy. Existing clinical workflows continue normally.
        </div>
      )}

      {status && !status.geminiConfigured && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-slate-700 shrink-0" />
          Server-side AI key is not currently configured in this environment. AI calls will return a clear configuration error until provisioned by your administrator.
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-[11px] font-semibold underline">Dismiss</button>
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> {notice}
          </span>
          <button onClick={() => setNotice(null)} className="text-[11px] font-semibold underline">Dismiss</button>
        </div>
      )}

      {/* Tool Sub-Navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {TOOL_TABS.map((t) => {
          const Icon = t.icon;
          const active = tool === t.id;
          return (
            <button
              key={t.id}
              onClick={() => {
                setTool(t.id);
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                active
                  ? 'bg-teal-700 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. PII Redaction Scan */}
      {tool === 'pii' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">AI PII Detection for ROI Redaction Studio</h3>
            <p className="text-xs text-slate-500">
              Proposes masked identifier findings and normalized bounding boxes. Privacy officers must verify and burn final redactions manually.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-slate-600 block">Release Reason / Context</label>
              <input
                value={piiReason}
                onChange={(e) => setPiiReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                placeholder="External insurer ROI release"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-slate-600 block">Optional PDF Upload</label>
              <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs text-slate-700 cursor-pointer hover:bg-slate-50 w-full">
                <Upload className="w-3.5 h-3.5 text-slate-700" />
                <span className="truncate">{piiPdfName || 'Attach PDF to detect visual bounding boxes…'}</span>
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const b64 = await readFileAsBase64Raw(file);
                    setPiiPdfName(file.name);
                    setPiiPdfBase64(b64);
                  }}
                />
              </label>
            </div>
          </div>
          <textarea
            value={piiText}
            onChange={(e) => setPiiText(e.target.value)}
            rows={4}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            placeholder="Paste text excerpt to scan for patient names, MRNs, SSNs, phone numbers, addresses, emails, or insurance IDs…"
          />
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy || disabledByAdmin}
              onClick={async () => {
                const res = await callAi<{findings: PiiFinding[]; disclaimer: string}>(
                  '/api/v1/ai-governance/pii-redaction-scan',
                  {text: piiText, pdfBase64: piiPdfBase64 || undefined, reason: piiReason},
                );
                if (res) setPiiResult(res);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldAlert className="w-3.5 h-3.5" />}
              Scan for Proposed PII Boxes
            </button>
            {piiPdfBase64 && (
              <button
                onClick={() => {
                  setPiiPdfBase64('');
                  setPiiPdfName('');
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-600"
              >
                Clear PDF
              </button>
            )}
          </div>

          {piiResult && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <HumanReviewBanner text={piiResult.disclaimer} />
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  {piiResult.findings.length} proposed region{piiResult.findings.length === 1 ? '' : 's'} detected
                </span>
                {onJumpToRoi && piiResult.findings.length > 0 && (
                  <button
                    onClick={() =>
                      onJumpToRoi({
                        boxesJson: JSON.stringify(
                          piiResult.findings.map((f) => ({
                            pageIndex: f.pageIndex,
                            x: f.x,
                            y: f.y,
                            width: f.width,
                            height: f.height,
                          })),
                          null,
                          2,
                        ),
                        pdfBase64: piiPdfBase64
                          ? `data:application/pdf;base64,${piiPdfBase64}`
                          : undefined,
                        pdfName: piiPdfName || undefined,
                      })
                    }
                    className="px-3 py-1 rounded-lg border border-teal-300 bg-teal-50 text-teal-800 text-[11px] font-medium hover:bg-teal-100"
                  >
                    Send {piiPdfBase64 ? 'PDF & ' : ''}Boxes to Redaction Studio
                  </button>
                )}
              </div>
              {piiResult.findings.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-slate-500 border-b border-slate-200">
                        <th className="py-1.5 pr-3">Category</th>
                        <th className="py-1.5 pr-3">Masked Preview</th>
                        <th className="py-1.5 pr-3">Page</th>
                        <th className="py-1.5 pr-3">Box (x,y,w,h)</th>
                        <th className="py-1.5 pr-3">Rationale</th>
                      </tr>
                    </thead>
                    <tbody>
                      {piiResult.findings.map((f, idx) => (
                        <tr key={idx} className="border-b border-slate-100">
                          <td className="py-1.5 pr-3 font-medium text-rose-700">{f.category}</td>
                          <td className="py-1.5 pr-3 font-mono text-[11px] text-slate-700">{f.snippetMasked}</td>
                          <td className="py-1.5 pr-3">{f.pageIndex + 1}</td>
                          <td className="py-1.5 pr-3 font-mono text-[11px] text-slate-500">
                            {f.x}, {f.y}, {f.width}, {f.height}
                          </td>
                          <td className="py-1.5 text-slate-600">{f.rationale}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. Pre-Sign Coach */}
      {tool === 'coach' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Pre-Sign Form Quality & Deficiency Coach</h3>
            <p className="text-xs text-slate-500">
              Audits draft documents for missing attestations, inconsistent dates, vague consent text, and co-sign readiness before signing.
            </p>
          </div>
          <select
            value={coachDocId}
            onChange={(e) => setCoachDocId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="">— Or paste draft text below instead of selecting a saved record —</option>
            {ctx?.documents.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {d.uid} · {d.title} ({d.departmentCode} · {d.status})
              </option>
            ))}
          </select>
          <textarea
            value={coachText}
            onChange={(e) => setCoachText(e.target.value)}
            rows={4}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            placeholder="Optional: paste draft form content to inspect for completeness & attestations…"
          />
          <button
            disabled={busy || disabledByAdmin}
            onClick={async () => {
              const res = await callAi<PreSignResult>('/api/v1/ai-governance/presign-coach', {
                documentId: coachDocId ? Number(coachDocId) : undefined,
                formText: coachText || undefined,
              });
              if (res) setCoachResult(res);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ClipboardCheck className="w-3.5 h-3.5" />}
            Run Pre-Sign Quality Check
          </button>

          {coachResult && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <HumanReviewBanner text={coachResult.disclaimer} />
              <div className="flex items-center gap-3">
                <span className="text-lg font-bold text-slate-900">{coachResult.readinessScore}/100</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    coachResult.verdict === 'READY'
                      ? 'bg-emerald-100 text-emerald-800'
                      : coachResult.verdict === 'DEFICIENCIES_FOUND'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {coachResult.verdict.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="space-y-2">
                {coachResult.issues.map((iss, idx) => (
                  <div key={idx} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          iss.severity === 'HIGH'
                            ? 'bg-rose-100 text-rose-700'
                            : iss.severity === 'LOW'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {iss.severity}
                      </span>
                      <span className="font-semibold text-slate-800">{iss.fieldOrSection}</span>
                    </div>
                    <div className="text-slate-700">{iss.message}</div>
                    <div className="text-teal-800">Recommendation: {iss.recommendation}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Plain-Language Explainer */}
      {tool === 'plain' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Plain-Language Consent & Discharge Explainer</h3>
            <p className="text-xs text-slate-500">
              Produces a 6th-grade reading-level companion summary in the patient&apos;s preferred language alongside the locked clinical record.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-3">
            <select
              value={plainDocId}
              onChange={(e) => setPlainDocId(e.target.value)}
              className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">— Select a document or paste text below —</option>
              {ctx?.documents.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.uid} · {d.title} ({d.documentType})
                </option>
              ))}
            </select>
            <select
              value={plainLang}
              onChange={(e) => setPlainLang(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
          <textarea
            value={plainText}
            onChange={(e) => setPlainText(e.target.value)}
            rows={4}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            placeholder="Optional: paste consent or discharge instructions text to explain in plain language…"
          />
          <button
            disabled={busy || disabledByAdmin}
            onClick={async () => {
              const res = await callAi<PlainResult>('/api/v1/ai-governance/plain-language', {
                documentId: plainDocId ? Number(plainDocId) : undefined,
                language: plainLang,
                text: plainText || undefined,
              });
              if (res) setPlainResult(res);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
            Generate Plain-Language Companion
          </button>

          {plainResult && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <HumanReviewBanner text={plainResult.disclaimer} />
              <div className="text-[11px] font-medium text-teal-700">
                {plainResult.language} · {plainResult.readingLevel}
              </div>
              <h4 className="text-sm font-bold text-slate-900">{plainResult.headline}</h4>
              <p className="text-xs text-slate-700 leading-relaxed">{plainResult.plainSummary}</p>
              <div className="grid md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="font-semibold text-slate-800 mb-1.5">Key Points</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {plainResult.keyPoints.map((k, i) => <li key={i}>{k}</li>)}
                  </ul>
                </div>
                <div className="rounded-lg bg-teal-50/60 p-3">
                  <div className="font-semibold text-teal-900 mb-1.5">Questions to Ask Your Clinician</div>
                  <ul className="list-disc pl-4 space-y-1 text-teal-900">
                    {plainResult.questionsForDoctor.map((q, i) => <li key={i}>{q}</li>)}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. Referral Packet Auto-Summarizer */}
      {tool === 'referral' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Referral Packet Auto-Summarizer</h3>
            <p className="text-xs text-slate-500">
              Builds a structured 5-bullet handoff cover brief for receiving clinics without inventing missing findings.
            </p>
          </div>
          <select
            value={refId}
            onChange={(e) => {
              setRefId(e.target.value);
              setRefResult(null);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="">— Select an existing referral packet or paste notes below —</option>
            {ctx?.referrals.map((r) => (
              <option key={r.id} value={String(r.id)}>
                {r.packetCode} → {r.toFacilityName} ({r.urgency} · {r.status})
              </option>
            ))}
          </select>
          <textarea
            value={refText}
            onChange={(e) => setRefText(e.target.value)}
            rows={4}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            placeholder="Optional: paste referral clinical summary notes…"
          />
          <button
            disabled={busy || disabledByAdmin}
            onClick={async () => {
              const res = await callAi<ReferralSummaryResult>('/api/v1/ai-governance/referral-summary', {
                referralId: refId ? Number(refId) : undefined,
                clinicalSummary: refText || undefined,
              });
              if (res) setRefResult(res);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Generate 5-Bullet Handoff Brief
          </button>

          {refResult && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <HumanReviewBanner text={refResult.disclaimer} />
              <h4 className="text-sm font-bold text-slate-900">{refResult.headline}</h4>
              <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700">
                {refResult.fiveBulletHandoff.map((b, i) => <li key={i}>{b}</li>)}
              </ol>
              {refResult.missingItemsChecklist.length > 0 && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs">
                  <div className="font-semibold text-amber-900 mb-1">Missing Items to Verify</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
                    {refResult.missingItemsChecklist.map((m, i) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. AI Form Builder & Regulatory Pack Diff Explainer */}
      {tool === 'builder' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">AI Form Template Draft Builder</h3>
              <p className="text-xs text-slate-500">
                Converts plain-language descriptions into draft OPES template JSON. Nothing is saved until you click Approve &amp; Save.
              </p>
            </div>
            <select
              value={builderDept}
              onChange={(e) => setBuilderDept(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              {(ctx?.departments ?? [{code: 'GEN', name: 'General'}]).map((d) => (
                <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
              ))}
            </select>
            <textarea
              value={builderPrompt}
              onChange={(e) => setBuilderPrompt(e.target.value)}
              rows={4}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              disabled={busy || disabledByAdmin}
              onClick={async () => {
                const res = await callAi<DraftedTemplate>('/api/v1/ai-governance/draft-template', {
                  prompt: builderPrompt,
                  departmentCode: builderDept,
                });
                if (res) setDraftTemplate(res);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FilePlus2 className="w-3.5 h-3.5" />}
              Draft Template JSON
            </button>

            {draftTemplate && (
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <HumanReviewBanner text={draftTemplate.disclaimer} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <div className="font-bold text-slate-900">{draftTemplate.title}</div>
                    <div className="text-slate-500">
                      {draftTemplate.code} · {draftTemplate.departmentCode} · {draftTemplate.documentType} · {draftTemplate.schemaJson.sections.length} sections
                    </div>
                  </div>
                  <button
                    disabled={savingDraft}
                    onClick={saveDraftToCatalog}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-medium disabled:opacity-50"
                  >
                    {savingDraft ? 'Saving…' : 'Approve & Save to Catalog'}
                  </button>
                </div>
                <pre className="max-h-56 overflow-auto rounded-lg bg-slate-900 text-slate-100 p-3 text-[11px]">
                  {JSON.stringify(draftTemplate.schemaJson, null, 2)}
                </pre>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Regulatory Pack Diff Explainer</h3>
              <p className="text-xs text-slate-500">
                Translates regulatory template pack version changelogs into plain-English team impact and rollout checklists.
              </p>
            </div>
            <select
              value={selectedPackCode}
              onChange={(e) => {
                setSelectedPackCode(e.target.value);
                setPackDiffResult(null);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              {ctx?.regulatoryPacks.map((p) => (
                <option key={p.packCode} value={p.packCode}>
                  {p.title} ({p.previousVersion || '—'} → {p.latestVersion})
                </option>
              ))}
            </select>
            <button
              disabled={busy || disabledByAdmin || !selectedPackCode}
              onClick={async () => {
                const res = await callAi<PackDiffResult>('/api/v1/ai-governance/pack-diff-explain', {
                  packCode: selectedPackCode,
                });
                if (res) setPackDiffResult(res);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Explain Version Changes
            </button>

            {packDiffResult && (
              <div className="space-y-3 pt-2 border-t border-slate-100 text-xs">
                <HumanReviewBanner text={packDiffResult.disclaimer} />
                <p className="text-slate-700 leading-relaxed">{packDiffResult.executiveSummary}</p>
                <div className="flex flex-wrap gap-1.5">
                  {packDiffResult.impactedTeams.map((t, i) => (
                    <span key={i} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                      {t}
                    </span>
                  ))}
                </div>
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {packDiffResult.actionChecklist.map((c, i) => <li key={i}>{c}</li>)}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. Cited Policy & SOP Q&A */}
      {tool === 'policy' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Cited Policy &amp; SOP Q&amp;A</h3>
            <p className="text-xs text-slate-500">
              Grounded strictly in {ctx?.publishedPolicyCount ?? 0} published hospital policy documents with exact code, version, and verbatim quote citations.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={policyQuestion}
              onChange={(e) => setPolicyQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && policyQuestion.trim().length >= 4 && !busy && !disabledByAdmin) {
                  void (async () => {
                    const res = await callAi<PolicyQaResult>('/api/v1/ai-governance/policy-qa', {
                      question: policyQuestion,
                    });
                    if (res) setPolicyResult(res);
                  })();
                }
              }}
              className="flex-1 min-w-[240px] rounded-lg border border-slate-300 px-3 py-2 text-xs"
              placeholder="Ask a question about approved retention, consent, ROI, or SOP rules…"
            />
            <button
              disabled={busy || disabledByAdmin || policyQuestion.trim().length < 4}
              onClick={async () => {
                const res = await callAi<PolicyQaResult>('/api/v1/ai-governance/policy-qa', {
                  question: policyQuestion,
                });
                if (res) setPolicyResult(res);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookOpenCheck className="w-3.5 h-3.5" />}
              Search &amp; Cite Policies
            </button>
          </div>

          {policyResult && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <HumanReviewBanner text={policyResult.disclaimer} />
              <div className="flex items-center gap-2 text-[11px] font-semibold">
                {policyResult.groundedInApprovedPolicies ? (
                  <span className="text-emerald-700 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Grounded in approved policy corpus
                  </span>
                ) : (
                  <span className="text-amber-700 inline-flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> No direct policy match verified
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">{policyResult.answer}</p>
              {policyResult.citations.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-600">Citations</div>
                  {policyResult.citations.map((c, i) => (
                    <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                      <div className="font-semibold text-slate-900">
                        {c.policyCode} · v{c.version} — {c.title}
                      </div>
                      <blockquote className="text-slate-600 italic border-l-2 border-teal-500 pl-2">
                        &ldquo;{c.quote}&rdquo;
                      </blockquote>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
