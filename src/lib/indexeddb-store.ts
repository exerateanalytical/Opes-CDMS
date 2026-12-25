const DB_NAME = 'opes_health_offline_v2';
const DB_VERSION = 1;

export type IdbStoreName = 'kv' | 'drafts' | 'queue' | 'conflicts';

let openPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (openPromise) return openPromise;
  openPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv', {keyPath: 'key'});
        }
        if (!db.objectStoreNames.contains('drafts')) {
          db.createObjectStore('drafts', {keyPath: 'key'});
        }
        if (!db.objectStoreNames.contains('queue')) {
          db.createObjectStore('queue', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('conflicts')) {
          db.createObjectStore('conflicts', {keyPath: 'id'});
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return openPromise;
}

export async function idbPut(store: IdbStoreName, value: unknown): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbGet<T = unknown>(store: IdbStoreName, key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbGetAll<T = unknown>(store: IdbStoreName): Promise<T[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbDelete(store: IdbStoreName, key: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbClear(store: IdbStoreName): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getIndexedDbWorkspaceStats(): Promise<{
  available: boolean;
  cachedCollections: number;
  drafts: number;
  queuedMutations: number;
  conflicts: number;
}> {
  const db = await openDb();
  if (!db) {
    return {available: false, cachedCollections: 0, drafts: 0, queuedMutations: 0, conflicts: 0};
  }
  const [kvRows, drafts, queue, conflicts] = await Promise.all([
    idbGetAll('kv'),
    idbGetAll('drafts'),
    idbGetAll('queue'),
    idbGetAll('conflicts'),
  ]);
  return {
    available: true,
    cachedCollections: kvRows.length,
    drafts: drafts.length,
    queuedMutations: queue.length,
    conflicts: conflicts.length,
  };
}
