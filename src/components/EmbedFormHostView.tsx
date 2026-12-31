import {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, ExternalLink, Printer, Send, ShieldCheck} from 'lucide-react';
import {ClinicalFormRenderer} from './ClinicalFormRenderer.tsx';
import {
  DEFAULT_BRANDING,
  type DocumentTemplate,
  type HospitalBranding,
} from '../shared/types.ts';
import {isValidFormLanguage, type FormLanguageCode} from '../shared/form-languages.ts';

interface EmbedSessionMeta {
  sessionToken: string;
  organizationName: string;
  templateCode: string;
  externalPatientRef: string;
  externalPatientName: string;
  externalEncounterRef: string;
  primaryLang: string;
  secondaryLang: string;
  theme: {
    hospitalName?: string;
    primaryColor?: string;
    accentColor?: string;
    logoUrl?: string;
    hidePoweredBy?: boolean;
  };
  prefillData: Record<string, unknown>;
  callbackOrigin: string;
  status: string;
  submittedDocumentUid: string;
}

interface EmbedFormHostViewProps {
  sessionToken: string;
}

export function EmbedFormHostView({sessionToken}: EmbedFormHostViewProps) {
  const [template, setTemplate] = useState<DocumentTemplate | null>(null);
  const [branding, setBranding] = useState<HospitalBranding>(DEFAULT_BRANDING);
  const [sessionMeta, setSessionMeta] = useState<EmbedSessionMeta | null>(null);
  const [formData, setFormData] = useState<Record<string, unknown>>({});
  const [authorName, setAuthorName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    documentUid: string;
    verificationCode: string;
    verifyUrl: string;
    criticalCount: number;
  } | null>(null);

  const queryParams = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search);
    } catch {
      return new URLSearchParams();
    }
  }, []);

  const isPreview = sessionToken === 'preview' || queryParams.get('preview') === '1';

  const primaryLang: FormLanguageCode = useMemo(() => {
    const raw = sessionMeta?.primaryLang || queryParams.get('lang') || 'en';
    return isValidFormLanguage(raw) ? raw : 'en';
  }, [sessionMeta?.primaryLang, queryParams]);

  const secondaryLang: FormLanguageCode | null = useMemo(() => {
    const raw = sessionMeta?.secondaryLang || queryParams.get('secondaryLang') || '';
    return raw && isValidFormLanguage(raw) && raw !== primaryLang ? raw : null;
  }, [sessionMeta?.secondaryLang, queryParams, primaryLang]);

  const hidePoweredBy = Boolean(
    sessionMeta?.theme?.hidePoweredBy || queryParams.get('whiteLabel') === 'true',
  );

  const postToParent = (type: string, payload: Record<string, unknown>) => {
    try {
      if (window.parent && window.parent !== window) {
        const targetOrigin =
          sessionMeta?.callbackOrigin && /^https?:\/\//i.test(sessionMeta.callbackOrigin)
            ? sessionMeta.callbackOrigin
            : window.location.origin;
        window.parent.postMessage({type, payload}, targetOrigin);
      }
    } catch {
      // ignore cross-origin postMessage restriction
    }
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    if (isPreview) {
      const code = queryParams.get('code') || 'ER-TRI-001';
      fetch(`/api/v1/public/forms/${encodeURIComponent(code)}`)
        .then(async (r) => {
          const data = await r.json();
          if (!r.ok) throw new Error(data.error || 'Template not found.');
          return data;
        })
        .then((data) => {
          if (!active) return;
          const tpl = (data.form ?? data.template ?? data) as DocumentTemplate;
          setTemplate(tpl);
          const customPrimary = queryParams.get('primary');
          const customAccent = queryParams.get('accent');
          const customHospital = queryParams.get('hospital');
          setBranding({
            ...DEFAULT_BRANDING,
            hospitalName: customHospital || 'Medicuria Partner EMR',
            primaryColor: customPrimary && /^#[0-9a-f]{3,8}$/i.test(customPrimary) ? customPrimary : '#0F2942',
            accentColor: customAccent && /^#[0-9a-f]{3,8}$/i.test(customAccent) ? customAccent : '#0F6B66',
          });
          setFormData({
            patient_name: 'Amara Ndiaye (EMR Prefill)',
            patient_mrn: 'EMR-2026-4412',
          });
          postToParent('opes:form:ready', {templateCode: tpl.code, mode: 'preview'});
        })
        .catch((err) => {
          if (active) setError(err instanceof Error ? err.message : 'Unable to load preview form.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }

    fetch(`/api/v1/forms-api/v1/embed/${encodeURIComponent(sessionToken)}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Embed session expired or invalid.');
        return data;
      })
      .then((data) => {
        if (!active) return;
        const meta = data.session as EmbedSessionMeta;
        setSessionMeta(meta);
        setTemplate(data.template as DocumentTemplate);
        const baseBrand = (data.branding as HospitalBranding) ?? DEFAULT_BRANDING;
        setBranding({
          ...baseBrand,
          hospitalName: meta.theme?.hospitalName || meta.organizationName || baseBrand.hospitalName,
          primaryColor: meta.theme?.primaryColor || baseBrand.primaryColor,
          accentColor: meta.theme?.accentColor || baseBrand.accentColor,
          logoDataUrl: meta.theme?.logoUrl || baseBrand.logoDataUrl,
        });
        setFormData({
          ...(meta.externalPatientName ? {patient_name: meta.externalPatientName} : {}),
          ...(meta.externalPatientRef ? {patient_mrn: meta.externalPatientRef} : {}),
          ...(meta.prefillData || {}),
        });
        postToParent('opes:form:ready', {
          sessionToken: meta.sessionToken,
          templateCode: meta.templateCode,
        });
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load embedded form.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sessionToken, isPreview, queryParams]);

  const handleFieldChange = (key: string, value: unknown) => {
    setFormData((prev) => {
      const next = {...prev, [key]: value};
      postToParent('opes:form:change', {key, value, templateCode: template?.code});
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!template) return;
    if (isPreview) {
      const mockUid = `DOC-PREVIEW-${Math.floor(1000 + Math.random() * 9000)}`;
      const result = {
        documentUid: mockUid,
        verificationCode: 'MCV-SANDBOX01',
        verifyUrl: `${window.location.origin}/verify`,
        criticalCount: 0,
      };
      setSubmittedResult(result);
      postToParent('opes:form:submitted', {
        ...result,
        templateCode: template.code,
        formData,
        mode: 'preview',
      });
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/forms-api/v1/embed/${encodeURIComponent(sessionToken)}/submit`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          formData,
          authorName: authorName.trim() || undefined,
          finalize: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed.');
      const sub = data.submission;
      const result = {
        documentUid: sub.documentUid,
        verificationCode: sub.verificationCode,
        verifyUrl: sub.verifyUrl,
        criticalCount: sub.cdsEvaluation?.criticalValues?.length ?? 0,
      };
      setSubmittedResult(result);
      postToParent('opes:form:submitted', sub);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission error.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-600">
        Loading embedded clinical form…
      </div>
    );
  }

  if (error || !template) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-md p-6 text-center space-y-2">
          <div className="text-sm font-semibold text-red-800">Embedded Form Unavailable</div>
          <p className="text-xs text-slate-600">{error || 'Template not found.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-3 sm:p-5">
      {/* Compact EMR Host Action Bar */}
      <div className="no-print max-w-[920px] mx-auto mb-3 bg-white border border-slate-200 rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 truncate">
            {branding.hospitalName} · <span className="font-mono text-slate-600">{template.code}</span>
          </div>
          <div className="text-xs text-slate-500">
            {isPreview ? 'Interactive Sandbox Embed Preview' : `Live EMR Session · ${sessionMeta?.externalPatientRef || 'Unlinked Patient'}`}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isPreview && (
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Clinician name"
              className="h-8 px-2.5 text-xs border border-slate-300 rounded-md bg-white text-slate-900 w-36"
            />
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            style={{backgroundColor: branding.primaryColor}}
            className="h-8 px-3.5 rounded-md text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            {submitting ? 'Submitting…' : isPreview ? 'Test Submit' : 'Submit to EMR'}
          </button>
        </div>
      </div>

      {submittedResult && (
        <div className="no-print max-w-[920px] mx-auto mb-3 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-emerald-950">
            <CheckCircle2 className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                Structured Record Captured · <span className="font-mono">{submittedResult.documentUid}</span>
              </div>
              <div className="text-emerald-800 mt-0.5">
                Verification Code: <span className="font-mono font-semibold">{submittedResult.verificationCode}</span>
                {' · '}Dispatched via <code className="font-mono">postMessage(opes:form:submitted)</code> to host EMR.
              </div>
            </div>
          </div>
          <a
            href={submittedResult.verifyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-emerald-900 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            Verify QR
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      <div className="max-w-[920px] mx-auto">
        <ClinicalFormRenderer
          template={template}
          formData={formData}
          mode="fill"
          branding={branding}
          onFieldChange={handleFieldChange}
          primaryLang={primaryLang}
          secondaryLang={secondaryLang}
        />
      </div>

      {!hidePoweredBy && (
        <div className="no-print max-w-[920px] mx-auto mt-3 flex items-center justify-end gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-slate-700" />
          <span>Clinical Form Engine powered by OPES CDMS API</span>
        </div>
      )}
    </div>
  );
}
