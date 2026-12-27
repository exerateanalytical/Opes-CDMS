import type {
  Department,
  DocumentInstance,
  DocumentTemplate,
  HospitalBranding,
  PatientRecord,
} from '../shared/types.ts';
import {idbDelete, idbGetAll, idbPut} from './indexeddb-store.ts';

const KEYS = {
  departments: 'meridian.offline.departments.v1',
  templates: 'meridian.offline.templates.v1',
  documents: 'meridian.offline.documents.v1',
  patients: 'opes.offline.patients.v1',
  drafts: 'meridian.offline.drafts.v1',
  branding: 'meridian.offline.branding.v1',
  summary: 'meridian.offline.summary.v1',
};

const OFFLINE_QUEUE_KEY = 'opes.offline.queue.v1';
const OFFLINE_CONFLICTS_KEY = 'opes.offline.conflicts.v1';

export interface OfflineDraft {
  key: string;
  templateCode: string;
  documentId?: number | null;
  formData: Record<string, unknown>;
  savedAt: string;
}

export interface CatalogSummaryCache {
  totalTemplates: number;
  byType: Array<{documentType: string; count: number}>;
}

export interface OfflineQueuedAction {
  id: string;
  kind: 'DOCUMENT_SAVE' | 'PATIENT_SAVE' | 'ATTACHMENT_QUEUE';
  label: string;
  url: string;
  method: 'POST' | 'PATCH' | 'PUT';
  body: Record<string, unknown>;
  expectedUpdatedAt?: string;
  createdAt: string;
}

export interface OfflineConflict {
  id: string;
  action: OfflineQueuedAction;
  serverDocument?: DocumentInstance | null;
  message: string;
  detectedAt: string;
}

function notifyOfflineQueueChanged() {
  try {
    window.dispatchEvent(new CustomEvent('opes-offline-queue-changed'));
  } catch {
    // ignore outside browser
  }
}

function putKvMirror(key: string, data: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // ignore localStorage quota; IndexedDB still stores full dataset
  }
  void idbPut('kv', {key, data, updatedAt: new Date().toISOString()});
}

function readKvSync<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function hydrateOfflineWorkspaceFromIndexedDb(): Promise<void> {
  try {
    const [kvItems, drafts, queue, conflicts] = await Promise.all([
      idbGetAll<{key: string; data: unknown}>('kv'),
      idbGetAll<OfflineDraft>('drafts'),
      idbGetAll<OfflineQueuedAction>('queue'),
      idbGetAll<OfflineConflict>('conflicts'),
    ]);

    for (const item of kvItems) {
      if (item?.key && !localStorage.getItem(item.key)) {
        try {
          localStorage.setItem(item.key, JSON.stringify(item.data));
        } catch {
          // ignore if larger than localStorage quota
        }
      }
    }

    if (drafts.length > 0 && !localStorage.getItem(KEYS.drafts)) {
      const map: Record<string, OfflineDraft> = {};
      for (const d of drafts) map[d.key] = d;
      try {
        localStorage.setItem(KEYS.drafts, JSON.stringify(map));
      } catch {
        // ignore
      }
    }

    if (queue.length > 0 && readOfflineQueue().length === 0) {
      try {
        localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
      } catch {
        // ignore
      }
    }

    if (conflicts.length > 0 && readOfflineConflicts().length === 0) {
      try {
        localStorage.setItem(OFFLINE_CONFLICTS_KEY, JSON.stringify(conflicts));
      } catch {
        // ignore
      }
    }

    notifyOfflineQueueChanged();
  } catch {
    // ignore IndexedDB errors
  }
}

export function cacheBranding(branding: HospitalBranding) {
  putKvMirror(KEYS.branding, branding);
}

export function readCachedBranding(): HospitalBranding | null {
  return readKvSync<HospitalBranding | null>(KEYS.branding, null);
}

export function cacheCatalogSummary(summary: CatalogSummaryCache) {
  putKvMirror(KEYS.summary, summary);
}

export function readCachedCatalogSummary(): CatalogSummaryCache | null {
  return readKvSync<CatalogSummaryCache | null>(KEYS.summary, null);
}

export function cacheDepartments(departments: Department[]) {
  putKvMirror(KEYS.departments, departments);
}

export function readCachedDepartments(): Department[] {
  return readKvSync<Department[]>(KEYS.departments, []);
}

export function cacheTemplates(templates: DocumentTemplate[]) {
  putKvMirror(KEYS.templates, templates);
}

export function readCachedTemplates(): DocumentTemplate[] {
  return readKvSync<DocumentTemplate[]>(KEYS.templates, []);
}

export function cacheDocuments(documents: DocumentInstance[]) {
  putKvMirror(KEYS.documents, documents);
}

export function readCachedDocuments(): DocumentInstance[] {
  return readKvSync<DocumentInstance[]>(KEYS.documents, []);
}

export function cachePatients(patients: PatientRecord[]) {
  putKvMirror(KEYS.patients, patients);
}

export function readCachedPatients(): PatientRecord[] {
  return readKvSync<PatientRecord[]>(KEYS.patients, []);
}


export function saveOfflineDraft(draft: OfflineDraft) {
  try {
    const map = readAllOfflineDrafts();
    map[draft.key] = draft;
    localStorage.setItem(KEYS.drafts, JSON.stringify(map));
  } catch {
    // ignore storage quota
  }
  void idbPut('drafts', draft);
  notifyOfflineQueueChanged();
}

export function readOfflineDraft(key: string): OfflineDraft | null {
  const map = readAllOfflineDrafts();
  return map[key] ?? null;
}

export function clearOfflineDraft(key: string) {
  try {
    const map = readAllOfflineDrafts();
    delete map[key];
    localStorage.setItem(KEYS.drafts, JSON.stringify(map));
  } catch {
    // ignore
  }
  void idbDelete('drafts', key);
  notifyOfflineQueueChanged();
}

export function readAllOfflineDrafts(): Record<string, OfflineDraft> {
  return readKvSync<Record<string, OfflineDraft>>(KEYS.drafts, {});
}

export function readOfflineQueue(): OfflineQueuedAction[] {
  return readKvSync<OfflineQueuedAction[]>(OFFLINE_QUEUE_KEY, []);
}

export function enqueueOfflineAction(
  action: Omit<OfflineQueuedAction, 'id' | 'createdAt'>,
): OfflineQueuedAction {
  const item: OfflineQueuedAction = {
    ...action,
    id: `oq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  try {
    const queue = readOfflineQueue();
    queue.push(item);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore storage quota
  }
  void idbPut('queue', item);
  notifyOfflineQueueChanged();
  return item;
}

export function removeOfflineAction(id: string) {
  try {
    const next = readOfflineQueue().filter((item) => item.id !== id);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  void idbDelete('queue', id);
  notifyOfflineQueueChanged();
}

export function readOfflineConflicts(): OfflineConflict[] {
  return readKvSync<OfflineConflict[]>(OFFLINE_CONFLICTS_KEY, []);
}

export function addOfflineConflict(conflict: Omit<OfflineConflict, 'id' | 'detectedAt'>): OfflineConflict {
  const record: OfflineConflict = {
    ...conflict,
    id: `cf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    detectedAt: new Date().toISOString(),
  };
  try {
    const list = readOfflineConflicts();
    list.unshift(record);
    localStorage.setItem(OFFLINE_CONFLICTS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  void idbPut('conflicts', record);
  notifyOfflineQueueChanged();
  return record;
}

export function removeOfflineConflict(id: string) {
  try {
    const next = readOfflineConflicts().filter((c) => c.id !== id);
    localStorage.setItem(OFFLINE_CONFLICTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  void idbDelete('conflicts', id);
  notifyOfflineQueueChanged();
}

export function getOfflinePendingSummary(): {
  queueCount: number;
  draftCount: number;
  conflictCount: number;
  total: number;
} {
  const queueCount = readOfflineQueue().length;
  const draftCount = Object.keys(readAllOfflineDrafts()).length;
  const conflictCount = readOfflineConflicts().length;
  return {queueCount, draftCount, conflictCount, total: queueCount + draftCount + conflictCount};
}

export async function flushOfflineQueue(
  sendRequest: (url: string, init: RequestInit) => Promise<Response>,
): Promise<{synced: number; failed: number; conflicts: number; remaining: number}> {
  const queue = readOfflineQueue();
  if (queue.length === 0) {
    return {synced: 0, failed: 0, conflicts: readOfflineConflicts().length, remaining: 0};
  }

  let synced = 0;
  let failed = 0;
  let conflicts = 0;
  for (const item of queue) {
    try {
      const payload = item.expectedUpdatedAt
        ? {...item.body, expectedUpdatedAt: item.expectedUpdatedAt}
        : item.body;
      const res = await sendRequest(item.url, {
        method: item.method,
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        removeOfflineAction(item.id);
        synced += 1;
      } else if (res.status === 409) {
        const errBody = (await res.json().catch(() => ({}))) as {
          message?: string;
          error?: string;
          serverDocument?: DocumentInstance | null;
        };
        removeOfflineAction(item.id);
        addOfflineConflict({
          action: item,
          serverDocument: errBody.serverDocument ?? null,
          message:
            errBody.message ||
            errBody.error ||
            'Server version was updated by another clinician while offline.',
        });
        conflicts += 1;
      } else if (res.status === 404) {
        removeOfflineAction(item.id);
        failed += 1;
      } else {
        failed += 1;
        if (res.status >= 500 || res.status === 401) break;
      }
    } catch {
      failed += 1;
      break;
    }
  }
  return {
    synced,
    failed,
    conflicts,
    remaining: readOfflineQueue().length,
  };
}

export interface OfflineFieldDiff {
  key: string;
  localValue: unknown;
  serverValue: unknown;
  localDisplay: string;
  serverDisplay: string;
}

function formatDiffVal(v: unknown): string {
  if (v === undefined || v === null || v === '') return '—';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

export function computeOfflineFieldDiffs(
  localFormData: Record<string, unknown> = {},
  serverFormData: Record<string, unknown> = {},
): OfflineFieldDiff[] {
  const allKeys = Array.from(
    new Set([...Object.keys(localFormData), ...Object.keys(serverFormData)]),
  ).filter((k) => !k.startsWith('_'));

  const diffs: OfflineFieldDiff[] = [];
  for (const key of allKeys) {
    const lv = localFormData[key];
    const sv = serverFormData[key];
    const lDisp = formatDiffVal(lv);
    const sDisp = formatDiffVal(sv);
    if (lDisp !== sDisp) {
      diffs.push({
        key,
        localValue: lv,
        serverValue: sv,
        localDisplay: lDisp,
        serverDisplay: sDisp,
      });
    }
  }
  return diffs;
}

export function mergeFormDataBySelections(
  localFormData: Record<string, unknown> = {},
  serverFormData: Record<string, unknown> = {},
  selections: Record<string, 'local' | 'server'>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = {...serverFormData, ...localFormData};
  const diffs = computeOfflineFieldDiffs(localFormData, serverFormData);
  for (const diff of diffs) {
    const choice = selections[diff.key] ?? 'local';
    if (choice === 'server') {
      if (diff.serverValue === undefined) {
        delete merged[diff.key];
      } else {
        merged[diff.key] = diff.serverValue;
      }
    } else if (diff.localValue === undefined) {
      delete merged[diff.key];
    } else {
      merged[diff.key] = diff.localValue;
    }
  }
  return merged;
}

export async function resolveOfflineConflictKeepMine(
  conflictId: string,
  sendRequest: (url: string, init: RequestInit) => Promise<Response>,
): Promise<{ok: boolean; error?: string}> {
  const conflict = readOfflineConflicts().find((c) => c.id === conflictId);
  if (!conflict) return {ok: false, error: 'Conflict entry not found.'};
  const bodyWithoutTimestamp = {...conflict.action.body};
  delete bodyWithoutTimestamp['expectedUpdatedAt'];
  const res = await sendRequest(conflict.action.url, {
    method: conflict.action.method,
    body: JSON.stringify(bodyWithoutTimestamp),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as {error?: string};
    return {ok: false, error: err.error || `Server rejected forced save (HTTP ${res.status})`};
  }
  removeOfflineConflict(conflictId);
  return {ok: true};
}

export async function resolveOfflineConflictWithFieldMerge(
  conflictId: string,
  selections: Record<string, 'local' | 'server'>,
  sendRequest: (url: string, init: RequestInit) => Promise<Response>,
): Promise<{ok: boolean; error?: string}> {
  const conflict = readOfflineConflicts().find((c) => c.id === conflictId);
  if (!conflict) return {ok: false, error: 'Conflict entry not found.'};
  const localForm =
    typeof conflict.action.body['formData'] === 'object' && conflict.action.body['formData'] !== null
      ? (conflict.action.body['formData'] as Record<string, unknown>)
      : {};
  const serverForm = conflict.serverDocument?.formData ?? {};
  const mergedFormData = mergeFormDataBySelections(localForm, serverForm, selections);

  const nextBody: Record<string, unknown> = {
    ...conflict.action.body,
    formData: mergedFormData,
  };
  delete nextBody['expectedUpdatedAt'];

  const res = await sendRequest(conflict.action.url, {
    method: conflict.action.method,
    body: JSON.stringify(nextBody),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as {error?: string};
    return {ok: false, error: err.error || `Server rejected merged save (HTTP ${res.status})`};
  }
  removeOfflineConflict(conflictId);
  return {ok: true};
}
