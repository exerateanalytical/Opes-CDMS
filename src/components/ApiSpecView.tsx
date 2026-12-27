import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useEffect, useState} from 'react';
import {Download, Play} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {UserProfile} from '../shared/types.ts';
import {DeveloperPortalView} from './DeveloperPortalView.tsx';

interface OpenApiSpec {
  openapi: string;
  info: {title: string; version: string; description: string};
  paths: Record<string, Record<string, {summary?: string; tags?: string[]; security?: unknown[]}>>;
}

interface ArchitectureData {
  pattern: string;
  activeRuntime: string;
  springBootModules: Array<{module: string; responsibility: string; files: string}>;
  springBootControllerExample: string;
}

interface ApiSpecViewProps {
  currentUser?: UserProfile | null;
}

export function ApiSpecView({currentUser}: ApiSpecViewProps) {
  const {t} = useLanguage();
  const [spec, setSpec] = useState<OpenApiSpec | null>(null);
  const [arch, setArch] = useState<ArchitectureData | null>(null);
  const [testOutput, setTestOutput] = useState<{path: string; status: number; body: string} | null>(null);
  const [testingPath, setTestingPath] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'forms-api' | 'openapi' | 'springboot'>('forms-api');

  useEffect(() => {
    void Promise.all([
      fetch('/api/v1/openapi.json').then((r) => r.json() as Promise<OpenApiSpec>),
      fetch('/api/v1/architecture').then((r) => r.json() as Promise<ArchitectureData>),
    ])
      .then(([specData, archData]) => {
        setSpec(specData);
        setArch(archData);
      })
      .catch(() => {
        // leave empty offline state
      });
  }, []);

  const handleDownloadJson = () => {
    if (!spec) return;
    const blob = new Blob([JSON.stringify(spec, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'opes-health-openapi-3.1.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTryGet = async (path: string) => {
    if (path.includes('{')) return;
    setTestingPath(path);
    try {
      const res = await authFetch(path);
      const data = await res.json();
      setTestOutput({
        path,
        status: res.status,
        body: JSON.stringify(data, null, 2).slice(0, 2600),
      });
    } catch {
      setTestOutput({path, status: 0, body: 'Request failed (offline or unavailable).'});
    } finally {
      setTestingPath(null);
    }
  };

  const isApiDev = String(currentUser?.role || '').toUpperCase() === 'API_DEVELOPER';

  return (
    <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-navy tracking-tight">
            {isApiDev ? 'EMR / IHIS Clinical Forms API & Webhook Console' : t('wsx.apiTitle')}
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Embed OPES clinical forms, styling, color-coding, and FHIR R4 output into any external EMR or IHIS—plus full OpenAPI 3.1 contracts and API monetization console.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-md">
            <button
              type="button"
              onClick={() => setActiveTab('forms-api')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'forms-api' ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
              }`}
            >
              EMR Forms API &amp; Pricing
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('openapi')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'openapi' ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
              }`}
            >
              OpenAPI 3.1
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('springboot')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'springboot' ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
              }`}
            >
              Spring Boot Blueprint
            </button>
          </div>
          <button
            type="button"
            onClick={handleDownloadJson}
            disabled={!spec}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-navy text-white rounded-md hover:bg-navy-hover disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-white" />
            Export JSON
          </button>
        </div>
      </div>

      {isApiDev && (
        <div className="mt-5 bg-white border border-slate-200 rounded-md p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-800">
              EMR / IHIS Developer Integration Workspace
            </div>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-semibold text-navy">{currentUser?.displayName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{currentUser?.staffId || 'DEV-501'}</span>
              <span aria-hidden="true">·</span>
              <span>400+ Hospital CDMS Forms + 88 EDC/eTMF Trial Schemas</span>
              <span aria-hidden="true">·</span>
              <span>JSON Blueprint + Print CSS + Drop-In Embed SDK + FHIR R4 + Webhooks</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('forms-api')}
              className="h-8 px-3 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer whitespace-nowrap"
            >
              API Keys &amp; Live Tester
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('openapi')}
              className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy cursor-pointer whitespace-nowrap"
            >
              OpenAPI Endpoints
            </button>
          </div>
        </div>
      )}

      {activeTab === 'forms-api' ? (
        <div className="mt-6">
          <DeveloperPortalView isAuthenticated embeddedInWorkspace />
        </div>
      ) : activeTab === 'openapi' ? (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 border border-slate-200 bg-white rounded-md overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4 w-20">Method</th>
                  <th className="py-2.5 px-3">Endpoint</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">Access</th>
                  <th className="py-2.5 px-3 w-20 text-right">Test</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {spec ? (
                  Object.entries(spec.paths).flatMap(([path, methods]) =>
                    Object.entries(methods).map(([method, meta]) => {
                      const canTry = method === 'get' && !path.includes('{');
                      return (
                        <tr key={`${method}-${path}`} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-mono font-semibold uppercase text-navy">
                            {method}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-mono text-slate-900">{path}</div>
                            <div className="text-xs text-slate-500 mt-0.5">{meta.summary}</div>
                          </td>
                          <td className="py-2.5 px-3 hidden sm:table-cell text-xs text-slate-500">
                            {meta.security ? 'Bearer JWT' : 'Public'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {canTry ? (
                              <button
                                type="button"
                                onClick={() => void handleTryGet(path)}
                                disabled={testingPath === path}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                              >
                                <Play className="w-3 h-3 text-white" />
                                Run
                              </button>
                            ) : (
                              <span className="text-xs text-slate-300">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    }),
                  )
                ) : (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">
                      Loading OpenAPI specification…
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-5 border border-slate-200 bg-white rounded-md p-4 self-start lg:sticky lg:top-20">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h2 className="text-xs font-semibold text-navy">{t('wsx.apiInspector')}</h2>
              {testOutput && (
                <span className="font-mono text-xs font-semibold tabular-nums text-navy">
                  HTTP {testOutput.status}
                </span>
              )}
            </div>
            {testOutput ? (
              <div className="mt-3">
                <div className="font-mono text-xs text-slate-500 mb-2">GET {testOutput.path}</div>
                <pre className="bg-slate-950 text-slate-100 rounded-sm p-3 text-xs font-mono overflow-x-auto max-h-[420px] leading-relaxed">
                  {testOutput.body}
                </pre>
              </div>
            ) : (
              <p className="mt-6 text-xs text-slate-500 leading-relaxed">
                Click <strong>Run</strong> on any GET endpoint to inspect the live JSON response from the PostgreSQL-backed clinical API gateway.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <div className="bg-white border border-slate-200 rounded-md p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm pb-5 border-b border-slate-200">
              <div>
                <div className="text-xs text-slate-500">Architectural Style</div>
                <div className="font-semibold text-slate-900 mt-1">{arch?.pattern ?? 'API-First Modular Monolith'}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Live Preview Runtime</div>
                <div className="font-medium text-slate-900 mt-1">
                  {arch?.activeRuntime ?? 'Express + Cloud SQL PostgreSQL + WebSockets'}
                </div>
              </div>
            </div>

            <p className="mt-4 text-xs text-slate-600 leading-relaxed">
              This interactive preview runs on a live PostgreSQL database with identical domain boundaries and OpenAPI 3.1 contracts to the Java Spring Boot 3 modular monolith architecture below.
            </p>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4 font-semibold">Bounded Context Module</th>
                    <th className="py-2 px-4 font-semibold">Domain Responsibility</th>
                    <th className="py-2 pl-4 font-semibold hidden md:table-cell">Core Java Artifacts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {arch?.springBootModules.map((mod) => (
                    <tr key={mod.module}>
                      <td className="py-3 pr-4 font-mono text-navy align-top whitespace-nowrap">
                        {mod.module}
                      </td>
                      <td className="py-3 px-4 text-slate-700 align-top">{mod.responsibility}</td>
                      <td className="py-3 pl-4 font-mono text-xs text-slate-500 align-top hidden md:table-cell">
                        {mod.files}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {arch?.springBootControllerExample && (
            <div className="border border-slate-200 bg-white rounded-md overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                Spring Boot 3 Reference Controller (OpenAPI Parity)
              </div>
              <pre className="bg-slate-950 text-slate-100 p-4 text-xs font-mono overflow-x-auto leading-relaxed">
                {arch.springBootControllerExample}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
