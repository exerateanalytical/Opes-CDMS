import {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Link2,
  Loader2,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {apiFetch} from '../lib/api.ts';

interface HealthNetworkConfig {
  enabled: boolean;
  baseUrl: string;
  pushPath: string;
  hasApiKey: boolean;
  apiKeyLast4: string;
  autoPushOnFinalize: boolean;
  environment: 'SANDBOX' | 'PRODUCTION';
  facilityNetworkId: string;
  lastTestedAt: string | null;
  lastStatus: string;
  lastError: string;
  updatedByEmail: string;
  updatedAt: string | null;
}

interface SyncQueueItem {
  id: number;
  syncUid: string;
  documentId: number | null;
  documentUid: string;
  patientMrn: string;
  patientName: string;
  opesHealthId: string;
  resourceType: string;
  status: string;
  attempts: number;
  httpStatus: number | null;
  lastError: string;
  remoteRef: string;
  sentAt: string | null;
  createdAt: string;
}

export function HealthNetworkAdminSection() {
  const {t} = useLanguage();
  const [config, setConfig] = useState<HealthNetworkConfig>({
    enabled: false,
    baseUrl: 'https://opeshealthnetwork.com',
    pushPath: '/api/v1/fhir/bundle',
    hasApiKey: false,
    apiKeyLast4: '',
    autoPushOnFinalize: true,
    environment: 'SANDBOX',
    facilityNetworkId: '',
    lastTestedAt: null,
    lastStatus: 'UNCONFIGURED',
    lastError: '',
    updatedByEmail: '',
    updatedAt: null,
  });
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [queue, setQueue] = useState<SyncQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [retryingAll, setRetryingAll] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewPayload, setPreviewPayload] = useState<{uid: string; json: string} | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgData, queueData] = await Promise.all([
        apiFetch<{config: HealthNetworkConfig}>('/api/v1/health-network/config'),
        apiFetch<{items: SyncQueueItem[]}>('/api/v1/health-network/queue?limit=40'),
      ]);
      if (cfgData?.config) setConfig(cfgData.config);
      setQueue(Array.isArray(queueData?.items) ? queueData.items : []);
    } catch {
      setError(t('hn.loadError'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const data = await apiFetch<{config?: HealthNetworkConfig}>('/api/v1/health-network/config', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: config.enabled,
          baseUrl: config.baseUrl,
          pushPath: config.pushPath,
          ...(apiKeyInput.trim() ? {apiKey: apiKeyInput.trim()} : {}),
          autoPushOnFinalize: config.autoPushOnFinalize,
          environment: config.environment,
          facilityNetworkId: config.facilityNetworkId,
        }),
      });
      if (!data.config) {
        throw new Error(t('hn.saveError'));
      }
      setConfig(data.config);
      setApiKeyInput('');
      setNotice(t('hn.savedMsg'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('hn.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setError(null);
    setNotice(null);
    try {
      const data = await apiFetch<{ok?: boolean; message?: string}>('/api/v1/health-network/test', {
        method: 'POST',
      });
      if (data.ok) setNotice(data.message || t('hn.testOk'));
      else setError(data.message || 'Endpoint check returned a warning.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('hn.testError'));
    } finally {
      setTesting(false);
    }
  };

  const handleRetryAll = async () => {
    setRetryingAll(true);
    setError(null);
    setNotice(null);
    try {
      const data = await apiFetch<{
        attempted?: number;
        sent?: number;
        failed?: number;
        pending?: number;
      }>('/api/v1/health-network/retry-all', {method: 'POST'});
      setNotice(
        `Processed ${data.attempted ?? 0}: ${data.sent ?? 0} sent, ${data.pending ?? 0} pending, ${data.failed ?? 0} failed.`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('hn.flushError'));
    } finally {
      setRetryingAll(false);
    }
  };

  const handleRetryItem = async (id: number) => {
    setRetryingId(id);
    setError(null);
    try {
      const data = await apiFetch<{status?: string; lastError?: string}>(
        `/api/v1/health-network/queue/${id}/retry`,
        {method: 'POST'},
      );
      setNotice(data.lastError ? `${data.status}: ${data.lastError}` : `Delivery status: ${data.status}`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('hn.flushError'));
    } finally {
      setRetryingId(null);
    }
  };

  const handlePreview = async (id: number, uid: string) => {
    try {
      const data = await apiFetch<{item?: {payloadJson?: unknown}}>(`/api/v1/health-network/queue/${id}`);
      setPreviewPayload({uid, json: JSON.stringify(data.item?.payloadJson ?? {}, null, 2)});
    } catch {
      setError(t('hn.previewError'));
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-md p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-[#0F2942] flex items-center gap-2">
            <Link2 className="w-5 h-5 text-[#0D7A6E]" />
            <span>{t('hn.title')}</span>
          </h3>
          <p className="text-[14px] text-slate-600 mt-0.5">{t('hn.subtitle')}</p>
        </div>
        <span className="text-[13px] font-semibold text-slate-700 border border-slate-200 bg-slate-50 px-3 py-1 rounded-md self-start sm:self-center">
          {config.lastStatus}
        </span>
      </div>

      {notice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-[14px] text-[#0D7A6E] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-[14px] text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="block space-y-1">
          <span className="text-[13.5px] font-semibold text-slate-700">{t('hn.baseUrl')}</span>
          <input
            type="url"
            dir="ltr"
            value={config.baseUrl}
            onChange={(e) => setConfig((prev) => ({...prev, baseUrl: e.target.value}))}
            placeholder="https://opeshealthnetwork.com"
            className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-[14px] font-mono focus:border-[#0F2942] focus:outline-none"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[13.5px] font-semibold text-slate-700">{t('hn.pushPath')}</span>
          <input
            type="text"
            dir="ltr"
            value={config.pushPath}
            onChange={(e) => setConfig((prev) => ({...prev, pushPath: e.target.value}))}
            placeholder="/api/v1/fhir/bundle"
            className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-[14px] font-mono focus:border-[#0F2942] focus:outline-none"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[13.5px] font-semibold text-slate-700">
            {t('hn.apiKey')}{' '}
            {config.hasApiKey && (
              <span dir="ltr" className="font-mono text-[#0D7A6E] font-normal">
                (••••{config.apiKeyLast4})
              </span>
            )}
          </span>
          <input
            type="password"
            dir="ltr"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder={config.hasApiKey ? t('hn.apiKeyKeepPlaceholder') : t('hn.apiKeyPastePlaceholder')}
            className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-[14px] font-mono focus:border-[#0F2942] focus:outline-none"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-[13.5px] font-semibold text-slate-700">{t('hn.facilityId')}</span>
            <input
              type="text"
              dir="ltr"
              value={config.facilityNetworkId}
              onChange={(e) => setConfig((prev) => ({...prev, facilityNetworkId: e.target.value}))}
              placeholder="HOSP-001"
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-[14px] font-mono focus:border-[#0F2942] focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[13.5px] font-semibold text-slate-700">{t('hn.environment')}</span>
            <select
              value={config.environment}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  environment: e.target.value === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX',
                }))
              }
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-[14px]"
            >
              <option value="SANDBOX">SANDBOX</option>
              <option value="PRODUCTION">PRODUCTION</option>
            </select>
          </label>
        </div>
      </div>

      <div className="flex flex-wrap gap-6 text-[14px] text-slate-700">
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => setConfig((prev) => ({...prev, enabled: e.target.checked}))}
            className="w-4 h-4 accent-[#0D7A6E]"
          />
          <span>{t('hn.enableToggle')}</span>
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.autoPushOnFinalize}
            onChange={(e) => setConfig((prev) => ({...prev, autoPushOnFinalize: e.target.checked}))}
            className="w-4 h-4 accent-[#0D7A6E]"
          />
          <span>{t('hn.autoPushToggle')}</span>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-md bg-[#0F2942] text-white text-[14px] font-semibold hover:bg-[#173B5C] disabled:opacity-60 cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {t('hn.saveBtn')}
        </button>
        <button
          type="button"
          disabled={testing}
          onClick={() => void handleTest()}
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-md border border-slate-300 bg-white text-[14px] font-semibold text-[#0F2942] hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
        >
          {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4 text-[#0D7A6E]" />}
          {t('hn.testBtn')}
        </button>
        <button
          type="button"
          disabled={retryingAll}
          onClick={() => void handleRetryAll()}
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-md border border-teal-300 bg-teal-50 text-[14px] font-semibold text-[#0D7A6E] hover:bg-teal-100 disabled:opacity-60 cursor-pointer"
        >
          {retryingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          {t('hn.flushBtn')}
        </button>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center justify-center h-10 w-10 rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
          aria-label={t('hn.refreshQueue')}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Outbound FHIR Sync Queue */}
      <div className="border border-slate-200 rounded-md overflow-hidden">
        <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between text-[13.5px] font-semibold text-[#0F2942]">
          <span>{t('hn.queueTitle')}</span>
          <span className="tabular-nums text-slate-600">{queue.length}</span>
        </div>
        {queue.length === 0 ? (
          <div className="p-6 text-center text-[14px] text-slate-500">{t('hn.queueEmpty')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-[13.5px]">
              <thead className="bg-white border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 text-start font-semibold">{t('hn.colSyncId')}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{t('hn.colPatientHealthId')}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{t('hn.colStatus')}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{t('hn.colAttempts')}</th>
                  <th className="py-2.5 px-3 text-end font-semibold">{t('hn.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queue.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono text-[13px] text-[#0F2942]" dir="ltr">
                      {item.syncUid}
                      <div className="text-[12.5px] text-slate-500">{item.documentUid}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-800">{item.patientName}</div>
                      <div className="font-mono text-[12.5px] text-[#0D7A6E]" dir="ltr">
                        {item.opesHealthId}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`font-semibold ${
                          item.status === 'SENT'
                            ? 'text-[#0D7A6E]'
                            : item.status === 'FAILED'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {item.status}
                      </span>
                      {item.lastError && (
                        <div className="text-[12.5px] text-slate-500 max-w-xs truncate">{item.lastError}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-slate-700">{item.attempts}</td>
                    <td className="py-2.5 px-3 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handlePreview(item.id, item.syncUid)}
                          className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-[13px] text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          FHIR
                        </button>
                        {item.status !== 'SENT' && (
                          <button
                            type="button"
                            disabled={retryingId === item.id}
                            onClick={() => void handleRetryItem(item.id)}
                            className="h-8 px-2.5 rounded-md border border-teal-300 bg-teal-50 text-[13px] font-medium text-[#0D7A6E] hover:bg-teal-100 cursor-pointer disabled:opacity-60"
                          >
                            {retryingId === item.id ? '...' : t('hn.retryBtn')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* FHIR Bundle Preview Modal */}
      {previewPayload && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-md w-full max-w-3xl max-h-[85vh] flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span dir="ltr" className="font-mono font-bold text-[#0F2942] text-[14.5px]">
                FHIR R4 Bundle · {previewPayload.uid}
              </span>
              <button
                type="button"
                onClick={() => setPreviewPayload(null)}
                className="h-8 w-8 rounded-md hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer"
                aria-label={t('hn.closePreview')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre
              dir="ltr"
              className="p-4 overflow-auto text-[12.5px] font-mono bg-slate-50 text-slate-800 flex-1"
            >
              {previewPayload.json}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
