import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {AppState, type AppStateStatus} from 'react-native';
import {
  createDocumentRecord,
  getAuthToken,
  updateDocumentRecord,
} from '../lib/api';
import {
  loadOfflineEditQueue,
  loadOfflineNewFormsQueue,
  loadOfflineOcrQueue,
  removeOfflineDocumentEdit,
  removeOfflineNewForm,
} from '../lib/offlineCache';

export interface OfflineSyncState {
  syncing: boolean;
  pendingEdits: number;
  pendingForms: number;
  pendingOcr: number;
  totalPending: number;
  lastSyncedAt: string | null;
  lastSyncSummary: string | null;
  refreshCounts: () => Promise<void>;
  syncNow: () => Promise<{syncedEdits: number; syncedForms: number}>;
}

const OfflineSyncContext = createContext<OfflineSyncState>({
  syncing: false,
  pendingEdits: 0,
  pendingForms: 0,
  pendingOcr: 0,
  totalPending: 0,
  lastSyncedAt: null,
  lastSyncSummary: null,
  refreshCounts: async () => {},
  syncNow: async () => ({syncedEdits: 0, syncedForms: 0}),
});

export function OfflineSyncProvider({children}: {children: ReactNode}) {
  const [syncing, setSyncing] = useState(false);
  const [pendingEdits, setPendingEdits] = useState(0);
  const [pendingForms, setPendingForms] = useState(0);
  const [pendingOcr, setPendingOcr] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncSummary, setLastSyncSummary] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const refreshCounts = useCallback(async () => {
    const [edits, forms, ocr] = await Promise.all([
      loadOfflineEditQueue(),
      loadOfflineNewFormsQueue(),
      loadOfflineOcrQueue(),
    ]);
    setPendingEdits(edits.length);
    setPendingForms(forms.length);
    setPendingOcr(ocr.length);
  }, []);

  const syncNow = useCallback(async () => {
    if (inFlightRef.current) return {syncedEdits: 0, syncedForms: 0};
    inFlightRef.current = true;
    setSyncing(true);
    let syncedEdits = 0;
    let syncedForms = 0;
    try {
      const token = await getAuthToken();
      if (!token) {
        await refreshCounts();
        return {syncedEdits: 0, syncedForms: 0};
      }

      const [edits, forms] = await Promise.all([
        loadOfflineEditQueue(),
        loadOfflineNewFormsQueue(),
      ]);

      for (const item of edits) {
        try {
          await updateDocumentRecord(item.docId, item.formData, item.changeSummary);
          await removeOfflineDocumentEdit(item.docId);
          syncedEdits += 1;
        } catch {
          // Remain queued for next automatic retry
        }
      }

      for (const form of forms) {
        try {
          await createDocumentRecord({
            templateCode: form.templateCode,
            patientName: form.patientName,
            patientMrn: form.patientMrn,
            patientDob: form.patientDob,
            encounterNumber: form.encounterNumber,
            formData: form.formData,
          });
          await removeOfflineNewForm(form.id);
          syncedForms += 1;
        } catch {
          // Remain queued for next automatic retry
        }
      }

      await refreshCounts();
      const now = new Date().toISOString();
      setLastSyncedAt(now);
      if (syncedEdits > 0 || syncedForms > 0) {
        setLastSyncSummary(
          `Synced ${syncedForms} new form${syncedForms === 1 ? '' : 's'} & ${syncedEdits} edit${syncedEdits === 1 ? '' : 's'} to opescdms.com.`,
        );
      }
      return {syncedEdits, syncedForms};
    } finally {
      setSyncing(false);
      inFlightRef.current = false;
    }
  }, [refreshCounts]);

  // Run automatic sync on mount, on AppState foreground resume, and every 60s when pending items exist
  useEffect(() => {
    void refreshCounts().then(() => void syncNow());

    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') {
        void syncNow();
      }
    });

    const interval = setInterval(() => {
      void syncNow();
    }, 60_000);

    return () => {
      sub.remove();
      clearInterval(interval);
    };
  }, [refreshCounts, syncNow]);

  const value = useMemo<OfflineSyncState>(
    () => ({
      syncing,
      pendingEdits,
      pendingForms,
      pendingOcr,
      totalPending: pendingEdits + pendingForms + pendingOcr,
      lastSyncedAt,
      lastSyncSummary,
      refreshCounts,
      syncNow,
    }),
    [
      syncing,
      pendingEdits,
      pendingForms,
      pendingOcr,
      lastSyncedAt,
      lastSyncSummary,
      refreshCounts,
      syncNow,
    ],
  );

  return createElement(OfflineSyncContext.Provider, {value}, children);
}

export function useOfflineSync(): OfflineSyncState {
  return useContext(OfflineSyncContext);
}
