import * as FileSystem from 'expo-file-system';

const CACHE_DIR = `${FileSystem.documentDirectory || FileSystem.cacheDirectory || ''}opes-offline/`;

export interface QueuedOfflineOcrItem {
  id: string;
  createdAt: string;
  pages: Array<{fileName: string; mimeType: string; fileDataBase64: string}>;
  patientName?: string;
  patientMrn?: string;
  wardUnit?: string;
}

export interface MobilePreferences {
  language: string;
  biometricLockEnabled: boolean;
  themeMode?: 'light' | 'dark' | 'system';
  activeTenantId?: number | null;
  activeTenantName?: string;
  savedSignatureSvg?: string;
}

export const SUPPORTED_MOBILE_LANGUAGES: Array<{code: string; label: string; rtl?: boolean}> = [
  {code: 'en', label: 'English'},
  {code: 'fr', label: 'Français'},
  {code: 'es', label: 'Español'},
  {code: 'pt', label: 'Português'},
  {code: 'ar', label: 'العربية (RTL)', rtl: true},
  {code: 'de', label: 'Deutsch'},
  {code: 'it', label: 'Italiano'},
  {code: 'nl', label: 'Nederlands'},
  {code: 'zh', label: '中文'},
  {code: 'ja', label: '日本語'},
  {code: 'ko', label: '한국어'},
  {code: 'hi', label: 'हिन्दी'},
  {code: 'sw', label: 'Kiswahili'},
  {code: 'ha', label: 'Hausa'},
  {code: 'yo', label: 'Yorùbá'},
  {code: 'am', label: 'አማርኛ'},
  {code: 'ru', label: 'Русский'},
  {code: 'tr', label: 'Türkçe'},
  {code: 'vi', label: 'Tiếng Việt'},
  {code: 'id', label: 'Bahasa Indonesia'},
];

async function ensureDir(): Promise<void> {
  if (!CACHE_DIR) return;
  const info = await FileSystem.getInfoAsync(CACHE_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(CACHE_DIR, {intermediates: true});
  }
}

async function readJson<T>(fileName: string, fallback: T): Promise<T> {
  try {
    const uri = `${CACHE_DIR}${fileName}`;
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return fallback;
    const text = await FileSystem.readAsStringAsync(uri, {encoding: FileSystem.EncodingType.UTF8});
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(fileName: string, data: unknown): Promise<void> {
  try {
    await ensureDir();
    await FileSystem.writeAsStringAsync(`${CACHE_DIR}${fileName}`, JSON.stringify(data), {
      encoding: FileSystem.EncodingType.UTF8,
    });
  } catch {
    // Non-fatal cache write failure
  }
}

export async function saveCachedRecords<T>(records: T[]): Promise<void> {
  await writeJson('records-cache.json', {savedAt: new Date().toISOString(), records});
}

export async function loadCachedRecords<T>(): Promise<{savedAt: string | null; records: T[]}> {
  return readJson<{savedAt: string | null; records: T[]}>('records-cache.json', {
    savedAt: null,
    records: [],
  });
}

export async function saveCachedPatients<T>(patients: T[]): Promise<void> {
  await writeJson('patients-cache.json', {savedAt: new Date().toISOString(), patients});
}

export async function loadCachedPatients<T>(): Promise<{savedAt: string | null; patients: T[]}> {
  return readJson<{savedAt: string | null; patients: T[]}>('patients-cache.json', {
    savedAt: null,
    patients: [],
  });
}

export async function loadOfflineOcrQueue(): Promise<QueuedOfflineOcrItem[]> {
  return readJson<QueuedOfflineOcrItem[]>('offline-ocr-queue.json', []);
}

export async function enqueueOfflineOcrScan(item: QueuedOfflineOcrItem): Promise<QueuedOfflineOcrItem[]> {
  const existing = await loadOfflineOcrQueue();
  const next = [item, ...existing].slice(0, 15);
  await writeJson('offline-ocr-queue.json', next);
  return next;
}

export async function removeOfflineOcrScan(id: string): Promise<QueuedOfflineOcrItem[]> {
  const existing = await loadOfflineOcrQueue();
  const next = existing.filter((i) => i.id !== id);
  await writeJson('offline-ocr-queue.json', next);
  return next;
}

export async function loadMobilePreferences(): Promise<MobilePreferences> {
  const prefs = await readJson<Partial<MobilePreferences>>('preferences.json', {});
  return {
    language: prefs.language || 'en',
    biometricLockEnabled: Boolean(prefs.biometricLockEnabled),
    themeMode: prefs.themeMode || 'light',
    activeTenantId: typeof prefs.activeTenantId === 'number' ? prefs.activeTenantId : null,
    activeTenantName: prefs.activeTenantName || '',
    savedSignatureSvg: prefs.savedSignatureSvg || '',
  };
}

export async function saveMobilePreferences(prefs: MobilePreferences): Promise<void> {
  await writeJson('preferences.json', prefs);
}

export interface QueuedOfflineDocEdit {
  id: string;
  docId: string;
  formData: Record<string, unknown>;
  changeSummary: string;
  queuedAt: string;
}

export async function loadOfflineEditQueue(): Promise<QueuedOfflineDocEdit[]> {
  return readJson<QueuedOfflineDocEdit[]>('offline-doc-edits.json', []);
}

export async function enqueueOfflineDocumentEdit(
  edit: Omit<QueuedOfflineDocEdit, 'id' | 'queuedAt'>,
): Promise<QueuedOfflineDocEdit[]> {
  const existing = await loadOfflineEditQueue();
  const next: QueuedOfflineDocEdit[] = [
    {
      ...edit,
      id: `edit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      queuedAt: new Date().toISOString(),
    },
    ...existing.filter((e) => e.docId !== edit.docId),
  ].slice(0, 30);
  await writeJson('offline-doc-edits.json', next);
  return next;
}

export async function removeOfflineDocumentEdit(docId: string): Promise<QueuedOfflineDocEdit[]> {
  const existing = await loadOfflineEditQueue();
  const next = existing.filter((e) => e.docId !== docId);
  await writeJson('offline-doc-edits.json', next);
  return next;
}

// ── Offline Clinical Form Template Schema Cache ──────────────────────────────
export async function saveCachedTemplateSchema<T>(code: string, template: T): Promise<void> {
  const map = await readJson<Record<string, {savedAt: string; template: T}>>(
    'template-schemas-cache.json',
    {},
  );
  map[code.toUpperCase()] = {savedAt: new Date().toISOString(), template};
  // Keep up to 40 most recently used form templates cached on-device
  const keys = Object.keys(map);
  if (keys.length > 40) {
    keys
      .sort((a, b) => (map[a]?.savedAt || '').localeCompare(map[b]?.savedAt || ''))
      .slice(0, keys.length - 40)
      .forEach((oldKey) => {
        delete map[oldKey];
      });
  }
  await writeJson('template-schemas-cache.json', map);
}

export async function loadCachedTemplateSchema<T>(
  code: string,
): Promise<{savedAt: string; template: T} | null> {
  const map = await readJson<Record<string, {savedAt: string; template: T}>>(
    'template-schemas-cache.json',
    {},
  );
  return map[code.toUpperCase()] ?? null;
}

export async function listCachedTemplateCodes(): Promise<string[]> {
  const map = await readJson<Record<string, unknown>>('template-schemas-cache.json', {});
  return Object.keys(map);
}

// ── Offline New Form Submission Queue ────────────────────────────────────────
export interface QueuedOfflineNewForm {
  id: string;
  templateCode: string;
  templateTitle: string;
  patientName: string;
  patientMrn: string;
  patientDob: string;
  encounterNumber: string;
  formData: Record<string, unknown>;
  queuedAt: string;
}

export async function loadOfflineNewFormsQueue(): Promise<QueuedOfflineNewForm[]> {
  return readJson<QueuedOfflineNewForm[]>('offline-new-forms.json', []);
}

export async function enqueueOfflineNewForm(
  item: Omit<QueuedOfflineNewForm, 'id' | 'queuedAt'>,
): Promise<QueuedOfflineNewForm[]> {
  const existing = await loadOfflineNewFormsQueue();
  const next: QueuedOfflineNewForm[] = [
    {
      ...item,
      id: `form-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      queuedAt: new Date().toISOString(),
    },
    ...existing,
  ].slice(0, 40);
  await writeJson('offline-new-forms.json', next);
  return next;
}

export async function removeOfflineNewForm(id: string): Promise<QueuedOfflineNewForm[]> {
  const existing = await loadOfflineNewFormsQueue();
  const next = existing.filter((i) => i.id !== id);
  await writeJson('offline-new-forms.json', next);
  return next;
}
