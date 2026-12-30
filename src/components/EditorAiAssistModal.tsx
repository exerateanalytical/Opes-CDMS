import {useEffect, useState} from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardCheck,
  Copy,
  Languages,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {DocumentInstance, DocumentTemplate} from '../shared/types.ts';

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

const LANGUAGES = ['English', 'Spanish', 'French', 'Arabic', 'Portuguese', 'Hindi', 'Swahili', 'Mandarin'];

export function EditorAiAssistModal({
  open,
  mode,
  onClose,
  onSwitchMode,
  activeTemplate,
  activeDocument,
  formData,
}: {
  open: boolean;
  mode: 'coach' | 'plain';
  onClose: () => void;
  onSwitchMode: (mode: 'coach' | 'plain') => void;
  activeTemplate: DocumentTemplate;
  activeDocument: DocumentInstance | null;
  formData: Record<string, unknown>;
}) {
  const [language, setLanguage] = useState('Spanish');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [coachResult, setCoachResult] = useState<PreSignResult | null>(null);
  const [plainResult, setPlainResult] = useState<PlainResult | null>(null);

  useEffect(() => {
    setCoachResult(null);
    setPlainResult(null);
    setError(null);
  }, [activeDocument?.id, activeTemplate.code]);

  if (!open) return null;

  const serializedDraft = JSON.stringify(formData ?? {});

  const runCoach = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch('/api/v1/ai-governance/presign-coach', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          title: activeDocument?.title || activeTemplate.title,
          documentType: activeTemplate.documentType,
          departmentCode: activeTemplate.departmentCode,
          formText: serializedDraft.slice(0, 14000),
          // Pass documentId when saved AND unmodified metadata context is desired
          ...(activeDocument?.id && serializedDraft.length <= 2 ? {documentId: activeDocument.id} : {}),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as PreSignResult & {error?: string};
      if (!res.ok) {
        setError(json.error || `Request failed (${res.status}).`);
        return;
      }
      setCoachResult(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run pre-sign quality check.');
    } finally {
      setBusy(false);
    }
  };

  const runPlain = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch('/api/v1/ai-governance/plain-language', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          title: activeDocument?.title || activeTemplate.title,
          documentType: activeTemplate.documentType,
          language,
          text: serializedDraft.slice(0, 16000),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as PlainResult & {error?: string};
      if (!res.ok) {
        setError(json.error || `Request failed (${res.status}).`);
        return;
      }
      setPlainResult(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate plain-language summary.');
    } finally {
      setBusy(false);
    }
  };

  const copyPlainSummary = async () => {
    if (!plainResult) return;
    const text = [
      plainResult.headline,
      `(${plainResult.language} · ${plainResult.readingLevel})`,
      '',
      plainResult.plainSummary,
      '',
      'Key Points:',
      ...plainResult.keyPoints.map((k) => `• ${k}`),
      '',
      'Questions to Ask Your Clinician:',
      ...plainResult.questionsForDoctor.map((q) => `• ${q}`),
      '',
      plainResult.disclaimer,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard unavailable in this browser.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-bold text-slate-900">AI Document Assistant</h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
              Human Review Required
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-1.5 px-4 pt-3 border-b border-slate-100 pb-2">
          <button
            type="button"
            onClick={() => {
              onSwitchMode('coach');
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              mode === 'coach'
                ? 'bg-teal-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" /> Pre-Sign Quality Coach
          </button>
          <button
            type="button"
            onClick={() => {
              onSwitchMode('plain');
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              mode === 'plain'
                ? 'bg-teal-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Languages className="w-3.5 h-3.5" /> Plain-Language Explainer
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs">
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
            <span>
              Advisory draft only. Uses zero server-side prompt retention and never modifies or signs this document automatically.
            </span>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
              {error}
            </div>
          )}

          {mode === 'coach' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-slate-600">
                  Reviewing live draft of <span className="font-semibold text-slate-900">{activeDocument?.title || activeTemplate.title}</span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runCoach()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-700 text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ClipboardCheck className="w-3.5 h-3.5" />}
                  Run Quality Check
                </button>
              </div>
              {coachResult && (
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-3">
                    <span className="text-lg font-bold text-slate-900">{coachResult.readinessScore}/100</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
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
                  {coachResult.issues.map((iss, idx) => (
                    <div key={idx} className="rounded-lg border border-slate-200 p-2.5 space-y-1">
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
                        <span className="font-semibold text-slate-900">{iss.fieldOrSection}</span>
                      </div>
                      <div className="text-slate-700">{iss.message}</div>
                      <div className="text-teal-800">Fix: {iss.recommendation}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {mode === 'plain' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runPlain()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-700 text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
                  Explain This Document
                </button>
                {plainResult && (
                  <button
                    type="button"
                    onClick={() => void copyPlainSummary()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy Summary'}
                  </button>
                )}
              </div>
              {plainResult && (
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-medium text-teal-700">
                    {plainResult.language} · {plainResult.readingLevel}
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">{plainResult.headline}</h4>
                  <p className="text-slate-700 leading-relaxed">{plainResult.plainSummary}</p>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <div className="rounded-lg bg-slate-50 p-2.5">
                      <div className="font-semibold text-slate-900 mb-1">Key Points</div>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                        {plainResult.keyPoints.map((k, i) => <li key={i}>{k}</li>)}
                      </ul>
                    </div>
                    <div className="rounded-lg bg-teal-50/70 p-2.5">
                      <div className="font-semibold text-teal-900 mb-1">Questions for Clinician</div>
                      <ul className="list-disc pl-4 space-y-0.5 text-teal-900">
                        {plainResult.questionsForDoctor.map((q, i) => <li key={i}>{q}</li>)}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
