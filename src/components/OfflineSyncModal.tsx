import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useEffect, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  Trash2,
  UploadCloud,
  WifiOff,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {getIndexedDbWorkspaceStats} from '../lib/indexeddb-store.ts';
import {
  clearOfflineDraft,
  computeOfflineFieldDiffs,
  flushOfflineQueue,
  readAllOfflineDrafts,
  readOfflineConflicts,
  readOfflineQueue,
  removeOfflineAction,
  removeOfflineConflict,
  resolveOfflineConflictKeepMine,
  resolveOfflineConflictWithFieldMerge,
  type OfflineConflict,
  type OfflineDraft,
  type OfflineQueuedAction,
} from '../lib/offline-store.ts';

interface OfflineSyncModalProps {
  language: 'en' | 'fr';
  isOnline: boolean;
  onClose: () => void;
  onSyncCompleted?: () => void;
}

export function OfflineSyncModal({
  language,
  isOnline,
  onClose,
  onSyncCompleted,
}: OfflineSyncModalProps) {
  const {t} = useLanguage();
  const isFr = language === 'fr';
  const [queue, setQueue] = useState<OfflineQueuedAction[]>(() => readOfflineQueue());
  const [conflicts, setConflicts] = useState<OfflineConflict[]>(() => readOfflineConflicts());
  const [drafts, setDrafts] = useState<OfflineDraft[]>(() => Object.values(readAllOfflineDrafts()));
  const [idbStats, setIdbStats] = useState<{
    available: boolean;
    cachedCollections: number;
    drafts: number;
    queuedMutations: number;
    conflicts: number;
  }>({available: true, cachedCollections: 0, drafts: 0, queuedMutations: 0, conflicts: 0});
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [fieldChoices, setFieldChoices] = useState<Record<string, Record<string, 'local' | 'server'>>>({});

  const reload = () => {
    setQueue(readOfflineQueue());
    setConflicts(readOfflineConflicts());
    setDrafts(Object.values(readAllOfflineDrafts()));
    void getIndexedDbWorkspaceStats().then(setIdbStats);
  };

  useEffect(() => {
    reload();
    const onChange = () => reload();
    window.addEventListener('opes-offline-queue-changed', onChange);
    return () => window.removeEventListener('opes-offline-queue-changed', onChange);
  }, []);

  const handleSyncAll = async () => {
    if (!isOnline) {
      setStatusMsg(
        isFr
          ? 'Réseau hors ligne. La synchronisation démarrera dès la reconnexion.'
          : 'Currently offline. Sync will run as soon as connectivity returns.',
      );
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await flushOfflineQueue(authFetch);
      reload();
      onSyncCompleted?.();
      setStatusMsg(
        isFr
          ? `Synchronisés : ${res.synced} · Conflits : ${res.conflicts} · Restants : ${res.remaining}`
          : `Synced: ${res.synced} · Conflicts: ${res.conflicts} · Remaining: ${res.remaining}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleKeepOffline = async (conflictId: string) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await resolveOfflineConflictKeepMine(conflictId, authFetch);
      if (!res.ok) {
        setStatusMsg(res.error ?? 'Failed to force-save offline version.');
      } else {
        setStatusMsg(
          isFr
            ? 'Votre version hors ligne a été enregistrée sur le serveur.'
            : 'Your offline version overwrote the server record cleanly.',
        );
        onSyncCompleted?.();
      }
      reload();
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptServer = (conflictId: string) => {
    removeOfflineConflict(conflictId);
    reload();
    onSyncCompleted?.();
    setStatusMsg(
      isFr
        ? 'Version serveur conservée et conflit fermé.'
        : 'Server record retained and conflict dismissed.',
    );
  };

  const handleFieldMerge = async (conflictId: string) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await resolveOfflineConflictWithFieldMerge(
        conflictId,
        fieldChoices[conflictId] ?? {},
        authFetch,
      );
      if (!res.ok) {
        setStatusMsg(res.error ?? 'Field-level merge failed.');
      } else {
        setStatusMsg(
          isFr
            ? 'Fusion champ par champ enregistrée sur le serveur.'
            : 'Field-level merge committed to hospital server.',
        );
        onSyncCompleted?.();
      }
      reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-white border border-slate-300 rounded-sm overflow-hidden">
        <div className="px-5 py-3.5 bg-navy text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[#14B8A6]" />
            <div>
              <h2 className="text-sm font-bold tracking-wide">
                {isFr
                  ? 'Espace Hors-Ligne IndexedDB & Résolution des Conflits'
                  : t('wsx.offlineSyncTitle')}
              </h2>
              <p className="text-xs text-slate-300">
                {isFr
                  ? 'File d’attente sécurisée avec détection de version serveur (HTTP 409)'
                  : 'Resilient browser IndexedDB cache with server version conflict detection'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-sm"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-sm">
          {/* Storage & Network KPI Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="border border-slate-200 bg-slate-50 px-3 py-2.5 rounded-sm">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {isFr ? 'Statut Réseau' : 'Connectivity'}
              </div>
              <div className="mt-1 flex items-center gap-1.5 font-bold text-xs">
                {isOnline ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">{isFr ? 'En ligne' : 'Online'}</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                    <span className="text-amber-700">{isFr ? 'Hors ligne' : 'Offline Mode'}</span>
                  </>
                )}
              </div>
            </div>

            <div className="border border-slate-200 bg-slate-50 px-3 py-2.5 rounded-sm">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                IndexedDB
              </div>
              <div className="mt-1 text-xs font-bold text-navy">
                {idbStats.available
                  ? `${idbStats.cachedCollections} ${isFr ? 'collections' : 'cached datasets'}`
                  : isFr
                    ? 'Repli LocalStorage'
                    : 'Local Fallback'}
              </div>
            </div>

            <div className="border border-slate-200 bg-slate-50 px-3 py-2.5 rounded-sm">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {isFr ? 'En attente' : 'Pending Queue'}
              </div>
              <div className="mt-1 text-xs font-bold text-navy">
                {queue.length} {isFr ? 'actions' : 'mutations'} · {drafts.length}{' '}
                {isFr ? 'brouillons' : 'drafts'}
              </div>
            </div>

            <div className="border border-slate-200 bg-slate-50 px-3 py-2.5 rounded-sm">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {isFr ? 'Conflits (409)' : 'Sync Conflicts'}
              </div>
              <div
                className={`mt-1 text-xs font-bold ${conflicts.length > 0 ? 'text-rose-700' : 'text-slate-700'}`}
              >
                {conflicts.length} {isFr ? 'à résoudre' : 'pending review'}
              </div>
            </div>
          </div>

          {statusMsg && (
            <div className="border border-teal-300 bg-teal-50 text-teal-900 px-3.5 py-2.5 text-xs font-medium rounded-sm">
              {statusMsg}
            </div>
          )}

          {/* Sync Conflicts Section */}
          {conflicts.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-rose-700 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                {isFr
                  ? 'Conflits de Version Serveur Détectés'
                  : 'Version Conflicts Detected'}
              </h3>
              <div className="space-y-3">
                {conflicts.map((cf) => {
                  const localForm =
                    typeof cf.action.body['formData'] === 'object' && cf.action.body['formData'] !== null
                      ? (cf.action.body['formData'] as Record<string, unknown>)
                      : {};
                  const serverForm = cf.serverDocument?.formData ?? {};
                  const diffs = computeOfflineFieldDiffs(localForm, serverForm);
                  const currentChoices = fieldChoices[cf.id] ?? {};

                  return (
                    <div
                      key={cf.id}
                      className="border border-rose-300 bg-rose-50/60 p-3.5 rounded-sm space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-navy">{cf.action.label}</div>
                          <div className="text-xs text-rose-800 mt-0.5">{cf.message}</div>
                          {cf.serverDocument && (
                            <div className="text-xs text-slate-600 mt-1">
                              {isFr ? 'Version serveur :' : 'Server snapshot:'}{' '}
                              <span className="font-mono font-semibold">
                                v{cf.serverDocument.versionNumber}
                              </span>{' '}
                              · {cf.serverDocument.patientName || cf.serverDocument.uid} (
                              {new Date(cf.serverDocument.updatedAt).toLocaleString()})
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {diffs.length > 0 && (
                            <button
                              type="button"
                              disabled={busy || !isOnline}
                              onClick={() => void handleFieldMerge(cf.id)}
                              className="px-2.5 py-1.5 text-xs font-bold bg-teal-clinical text-white hover:bg-[#0b7560] disabled:opacity-50 rounded-sm cursor-pointer"
                            >
                              {isFr ? 'Fusionner les champs' : 'Merge Selected Fields'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy || !isOnline}
                            onClick={() => void handleKeepOffline(cf.id)}
                            className="px-2.5 py-1.5 text-xs font-bold bg-navy text-white hover:bg-navy-hover disabled:opacity-50 rounded-sm cursor-pointer"
                          >
                            {isFr ? 'Forcer ma version' : 'Keep All Local'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAcceptServer(cf.id)}
                            className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer"
                          >
                            {isFr ? 'Garder serveur' : 'Keep All Server'}
                          </button>
                        </div>
                      </div>

                      {diffs.length > 0 && (
                        <div className="border border-slate-200 bg-white rounded-sm overflow-x-auto">
                          <table className="w-full text-xs text-left">
                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                              <tr>
                                <th className="px-3 py-2 font-semibold">Field</th>
                                <th className="px-3 py-2 font-semibold">Offline Local Value</th>
                                <th className="px-3 py-2 font-semibold">Server Value</th>
                                <th className="px-3 py-2 font-semibold text-right">Resolution</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {diffs.slice(0, 20).map((diff) => {
                                const choice = currentChoices[diff.key] ?? 'local';
                                return (
                                  <tr key={diff.key}>
                                    <td className="px-3 py-2 font-mono font-semibold text-navy whitespace-nowrap">
                                      {diff.key}
                                    </td>
                                    <td className={`px-3 py-2 max-w-[200px] truncate ${choice === 'local' ? 'bg-emerald-50 text-emerald-950 font-medium' : 'text-slate-500'}`}>
                                      {diff.localDisplay}
                                    </td>
                                    <td className={`px-3 py-2 max-w-[200px] truncate ${choice === 'server' ? 'bg-blue-50 text-blue-950 font-medium' : 'text-slate-500'}`}>
                                      {diff.serverDisplay}
                                    </td>
                                    <td className="px-3 py-2 text-right whitespace-nowrap">
                                      <div className="inline-flex border border-slate-200 rounded overflow-hidden">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setFieldChoices((prev) => ({
                                              ...prev,
                                              [cf.id]: {...(prev[cf.id] ?? {}), [diff.key]: 'local'},
                                            }))
                                          }
                                          className={`px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                                            choice === 'local' ? 'bg-navy text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                                          }`}
                                        >
                                          Local
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setFieldChoices((prev) => ({
                                              ...prev,
                                              [cf.id]: {...(prev[cf.id] ?? {}), [diff.key]: 'server'},
                                            }))
                                          }
                                          className={`px-2 py-1 text-[11px] font-semibold border-l border-slate-200 cursor-pointer ${
                                            choice === 'server' ? 'bg-navy text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                                          }`}
                                        >
                                          Server
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Pending Mutation Queue */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {isFr ? 'File de Synchronisation Hors-Ligne' : 'Queued Offline Mutations'}
              </h3>
              <button
                type="button"
                disabled={busy || queue.length === 0 || !isOnline}
                onClick={() => void handleSyncAll()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-teal-clinical text-white hover:bg-[#0b7560] disabled:opacity-45 rounded-sm"
              >
                {busy ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UploadCloud className="w-3.5 h-3.5" />
                )}
                {isFr ? 'Synchroniser maintenant' : 'Sync All Now'}
              </button>
            </div>

            {queue.length === 0 ? (
              <div className="border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500 text-center rounded-sm">
                {isFr
                  ? 'Aucune modification en attente dans la file.'
                  : 'All queued changes have been synced with the hospital server.'}
              </div>
            ) : (
              <div className="border border-slate-200 divide-y divide-slate-200 rounded-sm">
                {queue.map((item) => (
                  <div
                    key={item.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-navy">{item.label}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {item.kind} · {item.method} {item.url} ·{' '}
                        {new Date(item.createdAt).toLocaleTimeString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        removeOfflineAction(item.id);
                        reload();
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-sm"
                      title={isFr ? 'Supprimer de la file' : 'Remove queued item'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Saved Offline Drafts */}
          {drafts.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {isFr ? 'Brouillons Locaux IndexedDB' : 'Local IndexedDB Form Drafts'}
              </h3>
              <div className="border border-slate-200 divide-y divide-slate-200 rounded-sm">
                {drafts.map((d) => (
                  <div
                    key={d.key}
                    className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-navy">{d.templateCode}</span>
                      <span className="text-slate-500 ml-2">
                        {isFr ? 'Sauvegardé' : 'Saved'} {new Date(d.savedAt).toLocaleString()}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        clearOfflineDraft(d.key);
                        reload();
                      }}
                      className="text-xs text-rose-600 hover:underline font-medium"
                    >
                      {isFr ? 'Effacer' : 'Discard'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
