import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Check,
  Code2,
  Copy,
  CreditCard,
  Eye,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sliders,
  TrendingUp,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {
  API_MONETIZATION_PLAYBOOK,
  DEVELOPER_API_PLANS,
  calculateDeveloperApiEstimate,
  type DeveloperPlanCode,
} from '../shared/developer-api-plans.ts';
import {FORM_LANGUAGES} from '../shared/form-languages.ts';

interface DeveloperKeyRecord {
  id: number;
  keyPrefix: string;
  organizationName: string;
  productName: string;
  contactEmail: string;
  planCode: DeveloperPlanCode;
  planName: string;
  environment: string;
  monthlyCallLimit: number;
  monthlyRenderLimit: number;
  callsThisMonth: number;
  rendersThisMonth: number;
  whiteLabelEnabled: boolean;
  webhookUrl: string;
  status: string;
  baseMonthlyUsd: number;
  estimatedOverageUsd: number;
  estimatedTotalUsd: number;
  lastUsedAt: string | null;
  createdAt: string;
}

interface DeveloperUsageLog {
  id: number;
  keyPrefix: string;
  organizationName: string;
  endpoint: string;
  method: string;
  templateCode: string;
  actionType: string;
  statusCode: number;
  latencyMs: number;
  billableUnits: number;
  createdAt: string;
}

interface ConsoleSummary {
  totalKeys: number;
  activeKeys: number;
  totalCallsThisMonth: number;
  totalRendersThisMonth: number;
  estimatedMrrUsd: number;
  estimatedMrrXaf: number;
}

interface TemplateOption {
  code: string;
  title: string;
  departmentCode: string;
  category: string;
}

interface DeveloperPortalViewProps {
  isAuthenticated?: boolean;
  onRequireLogin?: () => void;
  embeddedInWorkspace?: boolean;
}

const FEATURED_CODES = [
  {code: 'ER-TRI-001', label: 'Emergency Triage & Resuscitation'},
  {code: 'LAB-HEM-001', label: 'Complete Blood Count (CBC) Lab Report'},
  {code: 'MAT-ANC-001', label: 'Antenatal Care & Obstetric Chart'},
  {code: 'SURG-CON-001', label: 'Informed Surgical Consent'},
  {code: 'PHAR-RX-001', label: 'Clinical Prescription Order'},
];

type PortalTab = 'playground' | 'keys' | 'pricing' | 'monetization';
type PreviewSubTab = 'iframe' | 'blueprint' | 'css' | 'jsonSchema' | 'snippets';

export function DeveloperPortalView({
  isAuthenticated = false,
  onRequireLogin,
  embeddedInWorkspace = false,
}: DeveloperPortalViewProps) {
  const [activeTab, setActiveTab] = useState<PortalTab>('playground');
  const [previewSubTab, setPreviewSubTab] = useState<PreviewSubTab>('iframe');

  // Playground state
  const [catalogOptions, setCatalogOptions] = useState<TemplateOption[]>([]);
  const [templateSearch, setTemplateSearch] = useState('');
  const [selectedCode, setSelectedCode] = useState('ER-TRI-001');
  const [primaryLang, setPrimaryLang] = useState('en');
  const [secondaryLang, setSecondaryLang] = useState('');
  const [emrHospitalName, setEmrHospitalName] = useState('Medicuria Reference EMR');
  const [emrPrimaryColor, setEmrPrimaryColor] = useState('#0F2942');
  const [emrAccentColor, setEmrAccentColor] = useState('#0F6B66');
  const [whiteLabelMode, setWhiteLabelMode] = useState(true);
  const [blueprintLoading, setBlueprintLoading] = useState(false);
  const [blueprintData, setBlueprintData] = useState<Record<string, unknown> | null>(null);
  const [standaloneHtml, setStandaloneHtml] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // API Key Console state (authenticated)
  const [consoleLoading, setConsoleLoading] = useState(false);
  const [summary, setSummary] = useState<ConsoleSummary | null>(null);
  const [keys, setKeys] = useState<DeveloperKeyRecord[]>([]);
  const [recentLogs, setRecentLogs] = useState<DeveloperUsageLog[]>([]);
  const [orgName, setOrgName] = useState('');
  const [productName, setProductName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [newPlanCode, setNewPlanCode] = useState<DeveloperPlanCode>('STARTER');
  const [newEnv, setNewEnv] = useState<'LIVE' | 'TEST'>('LIVE');
  const [newWebhookUrl, setNewWebhookUrl] = useState('');
  const [creatingKey, setCreatingKey] = useState(false);
  const [newlyMintedSecret, setNewlyMintedSecret] = useState<{
    rawSecret: string;
    keyPrefix: string;
    organizationName: string;
    webhookSecret?: string;
  } | null>(null);
  const [consoleError, setConsoleError] = useState<string | null>(null);

  // Interactive API Cost Calculator state
  const [calcFacilities, setCalcFacilities] = useState(10);
  const [calcFormsPerFacility, setCalcFormsPerFacility] = useState(600);
  const [calcWhiteLabel, setCalcWhiteLabel] = useState(true);
  const [calcMultilingual, setCalcMultilingual] = useState(true);
  const [calcCycle, setCalcCycle] = useState<'monthly' | 'annual'>('monthly');
  const [currency, setCurrency] = useState<'USD' | 'XAF'>('USD');

  // Revenue Projection Simulator (Monetization Tab)
  const [simStarterCount, setSimStarterCount] = useState(25);
  const [simGrowthCount, setSimGrowthCount] = useState(12);
  const [simOemCount, setSimOemCount] = useState(3);
  const [simQrSealsPerMonth, setSimQrSealsPerMonth] = useState(40_000);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://opeshealthsystems.org';

  // Fetch sample templates for selector
  useEffect(() => {
    const qs = templateSearch.trim()
      ? `/api/v1/templates?q=${encodeURIComponent(templateSearch.trim())}&limit=25`
      : '/api/v1/templates?limit=30';
    fetch(qs)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.templates)) {
          setCatalogOptions(
            data.templates.map((t: TemplateOption) => ({
              code: t.code,
              title: t.title,
              departmentCode: t.departmentCode,
              category: t.category,
            })),
          );
          if (!selectedCode && data.templates[0]?.code) {
            setSelectedCode(data.templates[0].code);
          }
        }
      })
      .catch(() => {});
  }, [templateSearch]);

  // Load live compiled blueprint when playground config changes
  useEffect(() => {
    if (!selectedCode) return;
    let active = true;
    setBlueprintLoading(true);
    const qs = new URLSearchParams({
      lang: primaryLang,
      primary: emrPrimaryColor,
      accent: emrAccentColor,
      hospital: emrHospitalName,
      whiteLabel: String(whiteLabelMode),
    });
    if (secondaryLang) qs.set('secondaryLang', secondaryLang);

    fetch(`/api/v1/developer/sandbox/blueprint/${encodeURIComponent(selectedCode)}?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setBlueprintData(data.blueprint ?? null);
        setStandaloneHtml(data.standaloneHtml ?? '');
      })
      .catch(() => {})
      .finally(() => {
        if (active) setBlueprintLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCode, primaryLang, secondaryLang, emrPrimaryColor, emrAccentColor, emrHospitalName, whiteLabelMode]);

  const loadConsole = useCallback(async () => {
    if (!isAuthenticated) return;
    setConsoleLoading(true);
    setConsoleError(null);
    try {
      const res = await authFetch('/api/v1/developer/console');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load API console.');
      setSummary(data.summary ?? null);
      setKeys(Array.isArray(data.keys) ? data.keys : []);
      setRecentLogs(Array.isArray(data.recentLogs) ? data.recentLogs : []);
    } catch (err) {
      setConsoleError(err instanceof Error ? err.message : 'Unable to load console.');
    } finally {
      setConsoleLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated && activeTab === 'keys') {
      void loadConsole();
    }
  }, [isAuthenticated, activeTab, loadConsole]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleMintKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim() || !contactEmail.trim()) return;
    setCreatingKey(true);
    setConsoleError(null);
    try {
      const res = await authFetch('/api/v1/developer/keys', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          organizationName: orgName.trim(),
          productName: productName.trim() || undefined,
          contactEmail: contactEmail.trim(),
          planCode: newPlanCode,
          environment: newEnv,
          webhookUrl: newWebhookUrl.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate API key.');
      setNewlyMintedSecret({
        rawSecret: data.rawSecret,
        keyPrefix: data.key.keyPrefix,
        organizationName: data.key.organizationName,
        webhookSecret: data.webhookSecret,
      });
      setOrgName('');
      setProductName('');
      setContactEmail('');
      setNewWebhookUrl('');
      await loadConsole();
    } catch (err) {
      setConsoleError(err instanceof Error ? err.message : 'Unable to create key.');
    } finally {
      setCreatingKey(false);
    }
  };

  const handleUpdateKeyStatus = async (id: number, status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED') => {
    try {
      const res = await authFetch(`/api/v1/developer/keys/${id}`, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({status}),
      });
      if (res.ok) {
        await loadConsole();
      }
    } catch {
      // ignore
    }
  };

  const embedPreviewUrl = useMemo(() => {
    const qs = new URLSearchParams({
      preview: '1',
      code: selectedCode,
      lang: primaryLang,
      primary: emrPrimaryColor,
      accent: emrAccentColor,
      hospital: emrHospitalName,
      whiteLabel: String(whiteLabelMode),
    });
    if (secondaryLang) qs.set('secondaryLang', secondaryLang);
    return `/embed/form/preview?${qs.toString()}`;
  }, [selectedCode, primaryLang, secondaryLang, emrPrimaryColor, emrAccentColor, emrHospitalName, whiteLabelMode]);

  const costEstimate = useMemo(
    () =>
      calculateDeveloperApiEstimate({
        facilitiesCount: calcFacilities,
        formsPerFacilityPerMonth: calcFormsPerFacility,
        needsWhiteLabel: calcWhiteLabel,
        needsMultilingual20: calcMultilingual,
        billingCycle: calcCycle,
      }),
    [calcFacilities, calcFormsPerFacility, calcWhiteLabel, calcMultilingual, calcCycle],
  );

  const revenueProjection = useMemo(() => {
    const starterMrr = simStarterCount * 99;
    const growthMrr = simGrowthCount * 349;
    const oemMrr = simOemCount * 1250;
    const qrMrr = Math.round(simQrSealsPerMonth * 0.08);
    const totalMrrUsd = starterMrr + growthMrr + oemMrr + qrMrr;
    return {
      starterMrr,
      growthMrr,
      oemMrr,
      qrMrr,
      totalMrrUsd,
      totalArrUsd: totalMrrUsd * 12,
      totalMrrXaf: totalMrrUsd * 600,
    };
  }, [simStarterCount, simGrowthCount, simOemCount, simQrSealsPerMonth]);

  const formatMoney = (usd: number) =>
    currency === 'USD'
      ? `$${usd.toLocaleString(undefined, {maximumFractionDigits: 2})}`
      : `${Math.round(usd * 600).toLocaleString()} XAF`;

  const snippets = useMemo(() => {
    const codeEnc = encodeURIComponent(selectedCode);
    return {
      curl: `curl -X GET "${origin}/api/v1/forms-api/v1/templates/${codeEnc}/blueprint?lang=${primaryLang}&primaryColor=${encodeURIComponent(emrPrimaryColor)}" \\\n  -H "X-API-Key: opes_live_YOUR_SECRET_KEY"`,
      embedBackend: `// 1. Your EMR backend creates a short-lived embed session (API key stays secret on server)\nconst res = await fetch("${origin}/api/v1/forms-api/v1/embed-sessions", {\n  method: "POST",\n  headers: { "Content-Type": "application/json", "X-API-Key": process.env.OPES_API_KEY },\n  body: JSON.stringify({\n    templateCode: "${selectedCode}",\n    externalPatientRef: patient.mrn,\n    externalPatientName: patient.fullName,\n    primaryLang: "${primaryLang}",\n    theme: { hospitalName: "${emrHospitalName}", primaryColor: "${emrPrimaryColor}", accentColor: "${emrAccentColor}", hidePoweredBy: ${whiteLabelMode} },\n    callbackOrigin: "https://your-emr.com"\n  })\n});\nconst { session } = await res.json(); // -> session.embedUrl & session.sessionToken`,
      jsSdk: `<!-- 2. Drop OPES Form Engine into your EMR / IHIS screen in 4 lines -->\n<div id="clinical-form-slot"></div>\n<script src="${origin}/api/v1/developer/sdk.js"></script>\n<script>\n  OpesForms.mount("#clinical-form-slot", {\n    embedToken: session.sessionToken,\n    height: "840px",\n    onSubmit: ({ documentUid, verificationCode, fhirBundle, cdsEvaluation }) => {\n      saveToEmrChart({ documentUid, verificationCode, fhirBundle, alerts: cdsEvaluation.criticalValues });\n    }\n  });\n</script>`,
      headlessSubmit: `// Or render the Blueprint JSON natively in React/Vue/Angular/Flutter & submit headlessly:\nawait fetch("${origin}/api/v1/forms-api/v1/submissions", {\n  method: "POST",\n  headers: { "Content-Type": "application/json", "X-API-Key": process.env.OPES_API_KEY },\n  body: JSON.stringify({\n    templateCode: "${selectedCode}",\n    patientMrn: "MRN-8821",\n    patientName: "Amara Ndiaye",\n    finalize: true,\n    formData: { chief_complaint: "Acute fever", vitals: { bp: "120/78", temp: "39.1", spo2: "97" } }\n  })\n});`,
    };
  }, [origin, selectedCode, primaryLang, emrPrimaryColor, emrAccentColor, emrHospitalName, whiteLabelMode]);

  const blueprintJsonText = useMemo(
    () => (blueprintData ? JSON.stringify(blueprintData, null, 2) : ''),
    [blueprintData],
  );
  const blueprintCssText = String((blueprintData as {stylesheetCss?: string} | null)?.stylesheetCss ?? '');
  const blueprintSchemaText = useMemo(() => {
    const js = (blueprintData as {jsonSchema?: unknown} | null)?.jsonSchema;
    return js ? JSON.stringify(js, null, 2) : '';
  }, [blueprintData]);

  return (
    <div className={embeddedInWorkspace ? 'space-y-6' : 'max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10 space-y-8'}>
      {/* Hero Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="max-w-3xl">
          <div className="text-xs font-semibold text-teal-800 tracking-wide">
            Clinical Forms-as-a-Service · EMR &amp; IHIS Platform API
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-navy tracking-tight mt-1">
            Import 1,358+ Clinical Forms, Styling &amp; Safety Rules into Any EMR
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Stop spending 12+ months designing hospital forms from scratch. Pull complete clinical form blueprints—fields, validation, semantic color-coding, standalone CSS, 20-language translations, LOINC/ICD-10 coding, FHIR R4 output, and interactive iframe embeds—through a single metered REST API.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-md shrink-0 self-start lg:self-end">
          {(
            [
              {id: 'playground', label: 'Live Blueprint & Embed', icon: Code2},
              {id: 'keys', label: 'API Keys & Metering', icon: KeyRound},
              {id: 'pricing', label: 'API Cost & Plans', icon: CreditCard},
              {id: 'monetization', label: 'Monetization Strategy', icon: TrendingUp},
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'bg-navy text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: LIVE FORM BLUEPRINT & EMBED PLAYGROUND */}
      {activeTab === 'playground' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Configuration Column */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-md p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-navy">Configure Imported Form</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize template, language, and white-label EMR colors to inspect live API output.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Quick Clinical Presets</label>
              <div className="flex flex-wrap gap-1.5">
                {FEATURED_CODES.map((preset) => (
                  <button
                    key={preset.code}
                    type="button"
                    onClick={() => setSelectedCode(preset.code)}
                    className={`px-2 py-1 rounded-sm text-xs font-mono border transition-colors cursor-pointer ${
                      selectedCode === preset.code
                        ? 'bg-navy text-white border-navy'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-navy'
                    }`}
                  >
                    {preset.code}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Search Any of 1,358+ Templates</label>
              <input
                type="text"
                value={templateSearch}
                onChange={(e) => setTemplateSearch(e.target.value)}
                placeholder="Search malaria, lab, maternity, ICU, dental…"
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
              />
              <select
                value={selectedCode}
                onChange={(e) => setSelectedCode(e.target.value)}
                className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
              >
                {catalogOptions.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.code} — {opt.title} ({opt.departmentCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Primary Language</label>
                <select
                  value={primaryLang}
                  onChange={(e) => setPrimaryLang(e.target.value)}
                  className="w-full h-9 px-2 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
                >
                  {FORM_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeName} ({l.code.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Bilingual Overlay</label>
                <select
                  value={secondaryLang}
                  onChange={(e) => setSecondaryLang(e.target.value)}
                  className="w-full h-9 px-2 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
                >
                  <option value="">None (Single Language)</option>
                  {FORM_LANGUAGES.filter((l) => l.code !== primaryLang).map((l) => (
                    <option key={l.code} value={l.code}>
                      + {l.nativeName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Host EMR / Hospital Name</label>
              <input
                type="text"
                value={emrHospitalName}
                onChange={(e) => setEmrHospitalName(e.target.value)}
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">EMR Primary Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={emrPrimaryColor}
                    onChange={(e) => setEmrPrimaryColor(e.target.value)}
                    className="h-8 w-10 border border-slate-300 rounded cursor-pointer"
                  />
                  <span className="font-mono text-xs text-slate-700">{emrPrimaryColor}</span>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">EMR Accent Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={emrAccentColor}
                    onChange={(e) => setEmrAccentColor(e.target.value)}
                    className="h-8 w-10 border border-slate-300 rounded cursor-pointer"
                  />
                  <span className="font-mono text-xs text-slate-700">{emrAccentColor}</span>
                </div>
              </div>
            </div>

            <label className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs text-slate-700 cursor-pointer">
              <span className="font-semibold">White-Label Mode (Hide OPES Footer)</span>
              <input
                type="checkbox"
                checked={whiteLabelMode}
                onChange={(e) => setWhiteLabelMode(e.target.checked)}
                className="rounded border-slate-300"
              />
            </label>

            <div className="pt-2 border-t border-slate-200 text-xs text-slate-600 space-y-1">
              <div className="font-semibold text-navy">Included in Every Blueprint Call</div>
              <div>· Complete section &amp; field JSON schema + grid colSpan</div>
              <div>· Semantic clinical color tokens (Red critical, Cyan lab, Emerald Rx)</div>
              <div>· Standalone CSS stylesheet + print @page mm layout</div>
              <div>· LOINC / ICD-10 mappings &amp; 20-language labels</div>
            </div>
          </div>

          {/* Right Inspector & Live Embed Column */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    {id: 'iframe', label: 'Live Embedded Form', icon: Eye},
                    {id: 'blueprint', label: 'Blueprint JSON', icon: Layers},
                    {id: 'css', label: 'Styling CSS', icon: Sliders},
                    {id: 'jsonSchema', label: 'JSON Schema', icon: ShieldCheck},
                    {id: 'snippets', label: 'EMR Code Snippets', icon: Code2},
                  ] as const
                ).map((sub) => {
                  const Icon = sub.icon;
                  const active = previewSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setPreviewSubTab(sub.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        active ? 'bg-navy text-white' : 'text-slate-700 hover:bg-slate-200/70'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>
              {previewSubTab !== 'iframe' && previewSubTab !== 'snippets' && (
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      previewSubTab,
                      previewSubTab === 'blueprint'
                        ? blueprintJsonText
                        : previewSubTab === 'css'
                          ? blueprintCssText
                          : blueprintSchemaText,
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:border-navy cursor-pointer"
                >
                  {copiedId === previewSubTab ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === previewSubTab ? 'Copied' : 'Copy'}</span>
                </button>
              )}
            </div>

            {previewSubTab === 'iframe' && (
              <div className="p-3 bg-slate-100">
                <iframe
                  key={embedPreviewUrl}
                  src={embedPreviewUrl}
                  title={`Live Embed Preview ${selectedCode}`}
                  className="w-full h-[680px] bg-white border border-slate-300 rounded-md"
                />
              </div>
            )}

            {previewSubTab === 'blueprint' && (
              <div className="p-4">
                {blueprintLoading ? (
                  <div className="py-12 text-center text-xs text-slate-500">Compiling blueprint &amp; clinical styling tokens…</div>
                ) : (
                  <pre className="bg-slate-950 text-slate-100 rounded-md p-4 text-xs font-mono overflow-x-auto max-h-[640px] leading-relaxed">
                    {blueprintJsonText}
                  </pre>
                )}
              </div>
            )}

            {previewSubTab === 'css' && (
              <div className="p-4 space-y-3">
                <p className="text-xs text-slate-600">
                  Drop this generated CSS into any non-Tailwind EMR (Angular, Vue, PHP/Laravel, Java, Django, Flutter WebView) to reproduce exact OPES clinical color-coding and A4/A5 print dimensions.
                </p>
                <pre className="bg-slate-950 text-slate-100 rounded-md p-4 text-xs font-mono overflow-x-auto max-h-[420px] leading-relaxed">
                  {blueprintCssText}
                </pre>
                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs font-semibold text-navy">Standalone HTML5 Export Preview ({standaloneHtml.length.toLocaleString()} bytes)</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('standalone-html', standaloneHtml)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-slate-300 text-xs font-semibold text-slate-700 hover:border-navy cursor-pointer"
                  >
                    {copiedId === 'standalone-html' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Copy Full HTML5</span>
                  </button>
                </div>
              </div>
            )}

            {previewSubTab === 'jsonSchema' && (
              <div className="p-4 space-y-2">
                <p className="text-xs text-slate-600">
                  Standard JSON Schema Draft 2020-12 generated automatically for your EMR backend validator (Ajv, Zod, Pydantic, Jakarta Validation).
                </p>
                <pre className="bg-slate-950 text-slate-100 rounded-md p-4 text-xs font-mono overflow-x-auto max-h-[600px] leading-relaxed">
                  {blueprintSchemaText}
                </pre>
              </div>
            )}

            {previewSubTab === 'snippets' && (
              <div className="p-4 space-y-4">
                {(
                  [
                    {id: 'curl', title: '1. Pull Form Blueprint, Fields & Styling (cURL)', code: snippets.curl},
                    {id: 'embedBackend', title: '2. Mint Secure Embed Session (EMR Backend — Node/Python/Java)', code: snippets.embedBackend},
                    {id: 'jsSdk', title: '3. Embed Live Form in Any EMR Screen (Zero-Dependency JS SDK)', code: snippets.jsSdk},
                    {id: 'headlessSubmit', title: '4. Headless Submission -> Verified QR + CDS Safety + HL7 FHIR R4', code: snippets.headlessSubmit},
                  ] as const
                ).map((block) => (
                  <div key={block.id} className="border border-slate-200 rounded-md overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-navy">{block.title}</span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(block.id, block.code)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:text-navy cursor-pointer"
                      >
                        {copiedId === block.id ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId === block.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <pre className="bg-slate-950 text-slate-100 p-3 text-xs font-mono overflow-x-auto leading-relaxed">
                      {block.code}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: API KEYS & LIVE METERING */}
      {activeTab === 'keys' && (
        <div className="space-y-6">
          {!isAuthenticated ? (
            <div className="bg-white border border-slate-200 rounded-md p-8 text-center space-y-3">
              <KeyRound className="w-8 h-8 text-navy mx-auto" />
              <h2 className="text-lg font-bold text-navy">Sign In to Mint &amp; Meter EMR API Keys</h2>
              <p className="text-sm text-slate-600 max-w-lg mx-auto">
                Sign in to your OPES workspace to generate SHA-256 hashed <code className="font-mono">opes_live_</code> and <code className="font-mono">opes_test_</code> API keys, inspect live EMR call metering, and manage partner quotas.
              </p>
              {onRequireLogin && (
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="px-4 py-2 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer"
                >
                  Sign In to Developer Console
                </button>
              )}
            </div>
          ) : (
            <>
              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-md p-4">
                  <div className="text-xs text-slate-500">Active EMR / IHIS Keys</div>
                  <div className="text-2xl font-bold text-navy font-mono tabular-nums mt-1">
                    {summary?.activeKeys ?? 0}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-md p-4">
                  <div className="text-xs text-slate-500">Metered API Calls (MTD)</div>
                  <div className="text-2xl font-bold text-navy font-mono tabular-nums mt-1">
                    {(summary?.totalCallsThisMonth ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-md p-4">
                  <div className="text-xs text-slate-500">Billable Renders / Submits</div>
                  <div className="text-2xl font-bold text-teal-800 font-mono tabular-nums mt-1">
                    {(summary?.totalRendersThisMonth ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-md p-4">
                  <div className="text-xs text-slate-500">Projected API MRR</div>
                  <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
                    ${(summary?.estimatedMrrUsd ?? 0).toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {(summary?.estimatedMrrXaf ?? 0).toLocaleString()} XAF / mo
                  </div>
                </div>
              </div>

              {newlyMintedSecret && (
                <div className="bg-emerald-50 border border-emerald-300 rounded-md p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-950">
                      New API Secret Minted for {newlyMintedSecret.organizationName} — Copy Now (Shown Once)
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewlyMintedSecret(null)}
                      className="text-xs text-emerald-800 hover:underline cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="flex-1 bg-white border border-emerald-200 rounded px-3 py-2 font-mono text-xs text-slate-900 break-all">
                      {newlyMintedSecret.rawSecret}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopy('new-secret', newlyMintedSecret.rawSecret)}
                      className="px-3 py-2 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === 'new-secret' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedId === 'new-secret' ? 'Copied' : 'Copy Secret'}</span>
                    </button>
                  </div>
                </div>
              )}

              {consoleError && (
                <div className="bg-red-50 border border-red-200 rounded-md px-4 py-2.5 text-xs text-red-800">
                  {consoleError}
                </div>
              )}

              {/* Create Key Form */}
              <form onSubmit={handleMintKey} className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-navy">Provision New EMR / IHIS Partner API Key</h2>
                    <p className="text-xs text-slate-500">
                      Only SHA-256 hashes are stored in PostgreSQL. Enforces plan quotas and per-call usage logs.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadConsole()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-slate-700 hover:border-navy cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${consoleLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="EMR / IHIS Organization (e.g. Medicuria Health)"
                    className="h-9 px-3 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
                  />
                  <input
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="Software Product (e.g. Medicuria IHIS v5)"
                    className="h-9 px-3 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
                  />
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="Engineering Contact Email"
                    className="h-9 px-3 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
                  />
                  <select
                    value={newPlanCode}
                    onChange={(e) => setNewPlanCode(e.target.value as DeveloperPlanCode)}
                    className="h-9 px-3 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
                  >
                    {DEVELOPER_API_PLANS.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name} (${p.monthlyUsd}/mo · {p.monthlyCallLimit.toLocaleString()} calls)
                      </option>
                    ))}
                  </select>
                  <select
                    value={newEnv}
                    onChange={(e) => setNewEnv(e.target.value as 'LIVE' | 'TEST')}
                    className="h-9 px-3 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
                  >
                    <option value="LIVE">LIVE Production Key (opes_live_)</option>
                    <option value="TEST">TEST Sandbox Key (opes_test_)</option>
                  </select>
                  <input
                    type="url"
                    value={newWebhookUrl}
                    onChange={(e) => setNewWebhookUrl(e.target.value)}
                    placeholder="Optional Submission Webhook (https://...)"
                    className="h-9 px-3 text-xs border border-slate-300 rounded-md bg-white text-slate-900"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={creatingKey}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{creatingKey ? 'Minting Key…' : 'Generate API Key'}</span>
                  </button>
                </div>
              </form>

              {/* Issued Keys Table */}
              <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-4">Partner &amp; Key Prefix</th>
                      <th className="py-2.5 px-3">Plan</th>
                      <th className="py-2.5 px-3 text-right">Calls / Limit</th>
                      <th className="py-2.5 px-3 text-right">Renders</th>
                      <th className="py-2.5 px-3 text-right">Est. Bill (USD)</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {keys.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          No EMR partner API keys provisioned yet. Create your first key above.
                        </td>
                      </tr>
                    ) : (
                      keys.map((k) => (
                        <tr key={k.id} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{k.organizationName}</div>
                            <div className="font-mono text-slate-500">
                              {k.keyPrefix}_••• · {k.contactEmail}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-navy">{k.planName}</div>
                            <div className="text-slate-500">
                              {k.whiteLabelEnabled ? 'White-label enabled' : 'OPES attribution'}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                            {k.callsThisMonth.toLocaleString()} / {k.monthlyCallLimit.toLocaleString()}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                            {k.rendersThisMonth.toLocaleString()} / {k.monthlyRenderLimit.toLocaleString()}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                            ${k.estimatedTotalUsd.toFixed(2)}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`font-semibold ${
                                k.status === 'ACTIVE'
                                  ? 'text-emerald-700'
                                  : k.status === 'SUSPENDED'
                                    ? 'text-amber-700'
                                    : 'text-red-700'
                              }`}
                            >
                              {k.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            {k.status === 'ACTIVE' ? (
                              <button
                                type="button"
                                onClick={() => void handleUpdateKeyStatus(k.id, 'SUSPENDED')}
                                className="text-amber-700 hover:underline font-semibold cursor-pointer"
                              >
                                Suspend
                              </button>
                            ) : k.status === 'SUSPENDED' ? (
                              <button
                                type="button"
                                onClick={() => void handleUpdateKeyStatus(k.id, 'ACTIVE')}
                                className="text-emerald-700 hover:underline font-semibold cursor-pointer"
                              >
                                Reactivate
                              </button>
                            ) : null}
                            {k.status !== 'REVOKED' && (
                              <button
                                type="button"
                                onClick={() => void handleUpdateKeyStatus(k.id, 'REVOKED')}
                                className="text-red-700 hover:underline font-semibold cursor-pointer"
                              >
                                Revoke
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Recent Metered Calls */}
              {recentLogs.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-navy">
                    Recent Metered EMR API Requests
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 px-4">Partner</th>
                        <th className="py-2 px-3">Action &amp; Endpoint</th>
                        <th className="py-2 px-3">Template</th>
                        <th className="py-2 px-3 text-right">Status</th>
                        <th className="py-2 px-4 text-right">Latency</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {recentLogs.slice(0, 15).map((log) => (
                        <tr key={log.id}>
                          <td className="py-2 px-4 font-sans text-slate-800">{log.organizationName}</td>
                          <td className="py-2 px-3 text-slate-700">
                            {log.method} {log.endpoint}
                          </td>
                          <td className="py-2 px-3 text-navy">{log.templateCode || '—'}</td>
                          <td className="py-2 px-3 text-right tabular-nums text-emerald-700">{log.statusCode}</td>
                          <td className="py-2 px-4 text-right tabular-nums text-slate-500">{log.latencyMs}ms</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: API PRICING & COST CALCULATOR */}
      {activeTab === 'pricing' && (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-navy">Transparent EMR &amp; IHIS API Pricing — 2× Cheaper Than Comparable Vendors</h2>
              <p className="text-xs text-slate-600">
                Priced at half the cost of comparable embeddable form and FHIR platforms (Form.io, Aidbox, legacy eForms)—available in both USD and XAF with zero setup fees.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-md">
                {(['monthly', 'annual'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCalcCycle(c)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-sm cursor-pointer ${
                      calcCycle === c ? 'bg-navy text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {c === 'monthly' ? 'Monthly' : 'Annual (-20%)'}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-md">
                {(['USD', 'XAF'] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-sm cursor-pointer ${
                      currency === cur ? 'bg-navy text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4 Commercial Tier Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {DEVELOPER_API_PLANS.map((plan) => {
              const disc = calcCycle === 'annual' ? 1 - plan.annualDiscountPct / 100 : 1;
              const priceUsd = Math.round(plan.monthlyUsd * disc);
              const isRecommended = costEstimate.recommendedPlan.code === plan.code;
              return (
                <div
                  key={plan.code}
                  className={`bg-white rounded-md p-5 flex flex-col justify-between space-y-5 border ${
                    isRecommended ? 'border-navy ring-1 ring-navy' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 font-medium">{plan.audience}</span>
                      {isRecommended && <span className="font-bold text-teal-800">Best Fit</span>}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-navy">{plan.name}</h3>
                      <div className="mt-2 flex items-baseline gap-1 font-mono tabular-nums">
                        <span className="text-2xl font-bold text-slate-900">
                          {plan.monthlyUsd === 0 ? 'Free' : formatMoney(priceUsd)}
                        </span>
                        {plan.monthlyUsd > 0 && <span className="text-xs text-slate-500">/ mo</span>}
                      </div>
                      <div className="mt-1 text-[11px] font-mono tabular-nums text-emerald-800">
                        {plan.competitorTypicalMonthlyUsd > 0 ? (
                          <>
                            <span className="line-through text-slate-400 me-1.5">
                              {formatMoney(plan.competitorTypicalMonthlyUsd)}/mo
                            </span>
                            <span className="font-semibold">{plan.savingsLabel}</span>
                          </>
                        ) : (
                          <span className="font-semibold">{plan.savingsLabel}</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-2 leading-relaxed">{plan.tagline}</p>
                    </div>

                    <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs text-slate-700">
                      <div className="flex justify-between">
                        <span className="text-slate-500">API Calls / mo</span>
                        <span className="font-mono font-semibold tabular-nums">{plan.monthlyCallLimit.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Form Submits / mo</span>
                        <span className="font-mono font-semibold tabular-nums">{plan.monthlyRenderLimit.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Templates</span>
                        <span className="font-semibold">{plan.templateAccessLimit === 'ALL' ? 'All 1,358+' : `${plan.templateAccessLimit} curated`}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">White-Label</span>
                        <span className="font-semibold">{plan.whiteLabel ? 'Included' : 'OPES Badge'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Overage Rate</span>
                        <span className="font-mono tabular-nums">
                          {plan.overagePer1kCallsUsd > 0 ? `$${plan.overagePer1kCallsUsd}/1k` : 'Hard cap'}
                        </span>
                      </div>
                    </div>

                    <ul className="pt-3 border-t border-slate-200 space-y-1.5 text-xs text-slate-600">
                      {plan.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setNewPlanCode(plan.code);
                      setActiveTab('keys');
                    }}
                    className={`w-full py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      isRecommended
                        ? 'bg-navy text-white hover:bg-navy-hover'
                        : 'border border-slate-300 text-navy hover:border-navy'
                    }`}
                  >
                    Provision {plan.name} Key
                  </button>
                </div>
              );
            })}
          </div>

          {/* Interactive API Cost & Build-vs-Buy Calculator */}
          <div className="bg-white border border-slate-200 rounded-md p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 space-y-4">
              <div>
                <h3 className="text-base font-bold text-navy">Interactive API Cost &amp; Build-vs-Buy Estimator</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Model your exact monthly API cost across clinics or hospitals vs building and maintaining 1,358 clinical forms in-house.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span>Deployed Clinics / Hospitals</span>
                    <span className="font-mono tabular-nums text-navy">{calcFacilities}</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={150}
                    value={calcFacilities}
                    onChange={(e) => setCalcFacilities(Number(e.target.value))}
                    className="w-full accent-navy cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span>Submitted Clinical Forms / Facility / Month</span>
                    <span className="font-mono tabular-nums text-navy">{calcFormsPerFacility.toLocaleString()}</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={5000}
                    step={50}
                    value={calcFormsPerFacility}
                    onChange={(e) => setCalcFormsPerFacility(Number(e.target.value))}
                    className="w-full accent-navy cursor-pointer"
                  />
                </div>
                <div className="flex flex-wrap gap-5 pt-1 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calcWhiteLabel}
                      onChange={(e) => setCalcWhiteLabel(e.target.checked)}
                    />
                    <span>100% White-Label EMR Branding</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calcMultilingual}
                      onChange={(e) => setCalcMultilingual(e.target.checked)}
                    />
                    <span>All 20 Clinical Languages</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-md p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-xs text-slate-500">Recommended Tier</div>
                  <div className="text-base font-bold text-navy">{costEstimate.recommendedPlan.name}</div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-2xl font-bold text-emerald-700">{formatMoney(costEstimate.totalMonthlyUsd)}</div>
                  <div className="text-xs text-slate-500">per month ({calcCycle})</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-500">Monthly Clinical Forms</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900">
                    {costEstimate.estimatedMonthlyForms.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Effective Cost / Form</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900">
                    ${costEstimate.effectiveCostPerFormUsd.toFixed(4)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Base + Metered Overage</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatMoney(costEstimate.baseMonthlyUsd)} + {formatMoney(costEstimate.overageCallsUsd + costEstimate.overageRendersUsd)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Est. Annual Build Savings</div>
                  <div className="font-mono font-semibold tabular-nums text-teal-800">
                    {formatMoney(costEstimate.annualEngineeringSavingsUsd)} / yr
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MONETIZATION STRATEGY & REVENUE SIMULATOR */}
      {activeTab === 'monetization' && (
        <div className="space-y-8">
          <div>
            <h2 className="text-lg font-bold text-navy">6 High-Margin Ways to Monetize the OPES Clinical Forms API</h2>
            <p className="text-sm text-slate-600 mt-1 max-w-3xl">
              Because every hospital EMR, LIMS, telemedicine startup, and Ministry of Health struggles to build and maintain legally compliant multilingual clinical documents, OPES CDMS can monetize like Stripe + Twilio for healthcare documentation.
            </p>
          </div>

          {/* 6-Stream Playbook Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {API_MONETIZATION_PLAYBOOK.map((item) => (
              <div key={item.id} className="bg-white border border-slate-200 rounded-md p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-teal-800">{item.modelType}</span>
                  <span className="font-mono text-slate-500">{item.marginProfile}</span>
                </div>
                <h3 className="text-sm font-bold text-navy">{item.title}</h3>
                <div className="text-xs font-mono font-semibold text-emerald-700">{item.pricingRange}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{item.howItWorks}</p>
                <div className="pt-2 border-t border-slate-100 text-xs text-slate-500">
                  <strong className="text-slate-700">Target Buyers:</strong> {item.targetBuyers}
                </div>
              </div>
            ))}
          </div>

          {/* Interactive Revenue Projection Simulator */}
          <div className="bg-white border border-slate-200 rounded-md p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <div>
                <h3 className="text-base font-bold text-navy">OPES Platform API Revenue Simulator</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Model monthly and annual recurring revenue from partner EMRs, IHIS vendors, and cryptographic QR verification seals.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="flex justify-between font-semibold text-slate-700 mb-1">
                    <span>Clinic EMR Starter ($99/mo)</span>
                    <span className="font-mono tabular-nums text-navy">{simStarterCount} partners</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    value={simStarterCount}
                    onChange={(e) => setSimStarterCount(Number(e.target.value))}
                    className="w-full accent-navy cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between font-semibold text-slate-700 mb-1">
                    <span>IHIS Growth SaaS ($349/mo)</span>
                    <span className="font-mono tabular-nums text-navy">{simGrowthCount} partners</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={simGrowthCount}
                    onChange={(e) => setSimGrowthCount(Number(e.target.value))}
                    className="w-full accent-navy cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between font-semibold text-slate-700 mb-1">
                    <span>Enterprise OEM Licenses ($1,250/mo)</span>
                    <span className="font-mono tabular-nums text-navy">{simOemCount} vendors</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={simOemCount}
                    onChange={(e) => setSimOemCount(Number(e.target.value))}
                    className="w-full accent-navy cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between font-semibold text-slate-700 mb-1">
                    <span>QR Verified Certificates ($0.08/seal)</span>
                    <span className="font-mono tabular-nums text-navy">{simQrSealsPerMonth.toLocaleString()}/mo</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={250000}
                    step={5000}
                    value={simQrSealsPerMonth}
                    onChange={(e) => setSimQrSealsPerMonth(Number(e.target.value))}
                    className="w-full accent-navy cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-md p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="text-xs text-slate-500">Projected Monthly Recurring Revenue (MRR)</div>
                <div className="text-3xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                  ${revenueProjection.totalMrrUsd.toLocaleString()} / mo
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
                  {revenueProjection.totalMrrXaf.toLocaleString()} XAF / mo · ARR ${revenueProjection.totalArrUsd.toLocaleString()}
                </div>
              </div>
              <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Starter EMR Subscriptions</span>
                  <span className="font-mono tabular-nums font-semibold">${revenueProjection.starterMrr.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">IHIS Growth Subscriptions</span>
                  <span className="font-mono tabular-nums font-semibold">${revenueProjection.growthMrr.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Enterprise OEM Wholesale</span>
                  <span className="font-mono tabular-nums font-semibold">${revenueProjection.oemMrr.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">QR Trust Seal Micro-Fees</span>
                  <span className="font-mono tabular-nums font-semibold">${revenueProjection.qrMrr.toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
