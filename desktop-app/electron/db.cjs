/**
 * Local SQLite database bootstrap for OPES CDMS Desktop (v1.0.5).
 *
 * - Primary engine: `better-sqlite3` (WAL mode) at `<userData>/opes-cdms-local.db`.
 * - Pre-seeds all 31 departments and 1,560+ clinical form templates from
 *   `seed/templates-catalog.json` so the app works 100% offline.
 * - Includes offline Staff PIN authentication (scrypt + timing-safe compare),
 *   paginated form search, dashboard summaries, SHA-256 tamper-evident audit
 *   chain verification, and offline JSON backup/restore.
 * - Automatically falls back to an atomic local JSON database if a workstation
 *   cannot load native `.node` binaries, guaranteeing zero empty launches.
 */
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

let BetterSqlite3 = null;
let sqliteLoadError = null;
try {
  BetterSqlite3 = require('better-sqlite3');
} catch (err) {
  sqliteLoadError = err && err.message ? err.message : String(err);
}

const GENESIS_HASH = '0'.repeat(64);

const HOSPITAL_ROLES = [
  {code: 'PHYSICIAN', label: 'Attending Physician / Doctor', labelFr: 'Médecin Traitant', departmentHint: 'IM'},
  {code: 'SURGEON', label: 'Surgeon / Operating Theatre', labelFr: 'Chirurgien / Bloc Opératoire', departmentHint: 'SURG'},
  {code: 'NURSE', label: 'Ward / Triage Nurse', labelFr: 'Infirmier(ère) de Service', departmentHint: 'NURS'},
  {code: 'MIDWIFE', label: 'Midwife / Maternity', labelFr: 'Sage-Femme / Maternité', departmentHint: 'OBGYN'},
  {code: 'LABORATORY', label: 'Laboratory Scientist / Tech', labelFr: 'Technicien / Biologiste Labo', departmentHint: 'LAB'},
  {code: 'RADIOLOGY', label: 'Radiographer / Imaging', labelFr: 'Radiologue / Imagerie', departmentHint: 'RAD'},
  {code: 'PHARMACIST', label: 'Pharmacist / Dispensary', labelFr: 'Pharmacien / Dispensaire', departmentHint: 'PHARM'},
  {code: 'STATISTICIAN', label: 'Medical Statistician / M&E', labelFr: 'Statisticien Médical / S&E', departmentHint: 'ADMIN'},
  {code: 'STOCK_MANAGER', label: 'Stock / Stores & Inventory', labelFr: 'Gestionnaire de Stock / Magasin', departmentHint: 'FAC'},
  {code: 'HR_OFFICER', label: 'Human Resources (HR)', labelFr: 'Ressources Humaines (RH)', departmentHint: 'HR'},
  {code: 'PRINTING_HOUSE', label: 'Printing House / Production', labelFr: 'Imprimerie / Reproduction', departmentHint: 'ADMIN'},
  {code: 'DIRECTOR', label: 'Hospital / Medical Director', labelFr: 'Directeur Médical / Hôpital', departmentHint: 'ADMIN'},
  {code: 'SECRETARY', label: 'Executive / Dept Secretary', labelFr: 'Secrétaire de Direction', departmentHint: 'ADMIN'},
  {code: 'RECORDS_OFFICER', label: 'Health Records / Archives', labelFr: 'Archiviste / Dossiers Médicaux', departmentHint: 'HIM'},
  {code: 'FINANCE_BILLING', label: 'Finance / Billing / Cashier', labelFr: 'Finance / Facturation / Caisse', departmentHint: 'FIN'},
  {code: 'QUALITY_COMPLIANCE', label: 'Quality & Compliance Auditor', labelFr: 'Qualité & Conformité', departmentHint: 'QA'},
  {code: 'IT_ADMIN', label: 'IT / Systems Administrator', labelFr: 'Administrateur Informatique', departmentHint: 'IT'},
  {code: 'CLINICAL_RESEARCH', label: 'Clinical Researcher', labelFr: 'Chercheur Clinique', departmentHint: 'RES'},
];

function sanitizeStoredFilename(name) {
  const base = path.basename(String(name || 'file.bin')).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'file.bin';
}

function computeEntryHash(prevHash, action, actorEmail, detailsJson) {
  return crypto
    .createHash('sha256')
    .update(`${prevHash}|${action}|${actorEmail}|${detailsJson}`)
    .digest('hex');
}

function hashPinSecret(secret, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(secret), salt, 32).toString('hex');
  return {salt, hash};
}

function verifyPinSecret(secret, salt, expectedHash) {
  if (!salt || !expectedHash) return false;
  const computed = crypto.scryptSync(String(secret), salt, 32);
  const expected = Buffer.from(expectedHash, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

const VALID_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/i;

function sanitizeHexColor(val, fallback) {
  const s = String(val || '').trim();
  return VALID_HEX_COLOR_RE.test(s) ? s.toUpperCase() : fallback;
}

function validateSafeImageDataUrl(val, maxBytes = 2 * 1024 * 1024) {
  if (val === undefined || val === null || val === '') return '';
  const s = String(val).trim();
  if (!s) return '';
  if (!SAFE_IMAGE_DATA_URL_RE.test(s)) {
    throw new Error('Image must be a valid PNG, JPEG, WebP, or SVG data URL.');
  }
  const approxBytes = Math.ceil((s.length * 3) / 4);
  if (approxBytes > maxBytes) {
    throw new Error(`Image exceeds the ${Math.round(maxBytes / 1024)} KB size limit.`);
  }
  return s;
}

const DEFAULT_HOSPITAL_BRANDING = {
  hospitalName: 'OPES Medical Center',
  hospitalTagline: 'Clinical Excellence · Accredited Health Facility',
  addressLine1: '',
  addressLine2: '',
  cityCountry: '',
  phonePrimary: '',
  phoneEmergency: '',
  email: '',
  website: '',
  mohLicenseNumber: '',
  authorizationNumber: '',
  regionalDelegation: '',
  healthDistrict: '',
  primaryColor: '#073656',
  accentColor: '#0F8B9D',
  headerLayout: 'CLASSIC',
  logoDataUrl: '',
  officialSealDataUrl: '',
  watermarkDataUrl: '',
  directorSignatureDataUrl: '',
  directorName: '',
  directorTitle: 'Hospital / Medical Director',
  showWatermark: true,
  watermarkOpacity: 0.08,
  footerDisclaimer: 'CONFIDENTIAL CLINICAL RECORD — Property of the Hospital. Verify authenticity via the OPES CDMS QR seal.',
  updatedAt: '',
};

const DEFAULT_FLEET_POLICY = {
  allowedDepartments: [],
  allowPrint: true,
  allowPdfExport: true,
  allowTemplateStudio: true,
  allowLanCollab: true,
  allowLocalSignUp: true,
  offlineMaxDays: 7,
};

const DEFAULT_FLEET_STATE = {
  approvalStatus: 'APPROVED',
  statusReason: '',
  policy: DEFAULT_FLEET_POLICY,
  lastCommandAckNonce: '',
  lastHeartbeatAt: '',
  brandingVersionApplied: '',
  managedByCloud: false,
};

function resolveSeedPath(appRoot) {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'seed', 'templates-catalog.json') : '',
    appRoot ? path.join(appRoot, 'seed', 'templates-catalog.json') : '',
    path.join(__dirname, '..', 'seed', 'templates-catalog.json'),
    process.execPath ? path.join(path.dirname(process.execPath), 'resources', 'seed', 'templates-catalog.json') : '',
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function readSeedPayload(appRoot) {
  const seedPath = resolveSeedPath(appRoot);
  if (!seedPath) return null;
  const raw = fs.readFileSync(seedPath, 'utf8');
  return {seedPath, payload: JSON.parse(raw)};
}

function verifyChainRows(rows) {
  let prev = GENESIS_HASH;
  for (const row of rows) {
    if (row.prev_hash !== prev) {
      return {valid: false, checked: rows.length, brokenAtId: row.id};
    }
    const expected = computeEntryHash(prev, row.action, row.actor_email, row.details_json);
    if (row.entry_hash !== expected) {
      return {valid: false, checked: rows.length, brokenAtId: row.id};
    }
    prev = row.entry_hash;
  }
  return {valid: true, checked: rows.length, headHash: prev};
}

function resolveOrCreateSealKey(userDataDir, safeStorage) {
  try {
    fs.mkdirSync(userDataDir, {recursive: true});
    const canEncrypt = Boolean(
      safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable(),
    );
    const encKeyPath = path.join(userDataDir, 'opes-db-seal.key.enc');
    if (canEncrypt) {
      if (fs.existsSync(encKeyPath)) {
        const dec = safeStorage.decryptString(fs.readFileSync(encKeyPath));
        const key = Buffer.from(dec, 'hex');
        if (key.length === 32) return key;
      }
      const key = crypto.randomBytes(32);
      const sealed = safeStorage.encryptString(key.toString('hex'));
      fs.writeFileSync(encKeyPath, sealed, {mode: 0o600});
      return key;
    }
    const rawKeyPath = path.join(userDataDir, 'opes-db-seal.key');
    if (fs.existsSync(rawKeyPath)) {
      const key = Buffer.from(fs.readFileSync(rawKeyPath, 'utf8').trim(), 'hex');
      if (key.length === 32) return key;
    }
    const key = crypto.randomBytes(32);
    fs.writeFileSync(rawKeyPath, key.toString('hex'), {mode: 0o600});
    return key;
  } catch {
    return crypto.createHash('sha256').update(`opes-local-seal:${userDataDir}`).digest();
  }
}

function writeSealedSnapshot(sourcePath, bakPath, sealKey) {
  const buf = fs.readFileSync(sourcePath);
  const tmpBak = `${bakPath}.tmp`;
  fs.writeFileSync(tmpBak, buf, {mode: 0o600});
  fs.renameSync(tmpBak, bakPath);
  if (sealKey) {
    const mac = crypto.createHmac('sha256', sealKey).update(buf).digest('hex');
    fs.writeFileSync(`${bakPath}.hmac`, mac, {encoding: 'utf8', mode: 0o600});
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', sealKey, iv);
    const ct = Buffer.concat([cipher.update(buf), cipher.final()]);
    const tag = cipher.getAuthTag();
    const encPayload = JSON.stringify({
      v: 1,
      alg: 'aes-256-gcm',
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ct: ct.toString('base64'),
    });
    const tmpEnc = `${bakPath}.enc.tmp`;
    fs.writeFileSync(tmpEnc, encPayload, {encoding: 'utf8', mode: 0o600});
    fs.renameSync(tmpEnc, `${bakPath}.enc`);
  }
}

function verifyBackupHmac(bakPath, sealKey) {
  const hmacPath = `${bakPath}.hmac`;
  if (!sealKey || !fs.existsSync(hmacPath)) return true;
  try {
    const buf = fs.readFileSync(bakPath);
    const expectedHex = fs.readFileSync(hmacPath, 'utf8').trim();
    const actualHex = crypto.createHmac('sha256', sealKey).update(buf).digest('hex');
    const a = Buffer.from(actualHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    return a.length === 32 && a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function readEncryptedBackup(bakPath, sealKey) {
  const encPath = `${bakPath}.enc`;
  if (!sealKey || !fs.existsSync(encPath)) return null;
  try {
    const env = JSON.parse(fs.readFileSync(encPath, 'utf8'));
    if (!env || env.alg !== 'aes-256-gcm' || !env.iv || !env.tag || !env.ct) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', sealKey, Buffer.from(env.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(env.tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(env.ct, 'base64')), decipher.final()]);
  } catch {
    return null;
  }
}

const ROLE_QUICK_KEYWORDS = {
  LABORATORY: ['laboratory', 'lab ', 'hematology', 'biochemistry', 'microbiology', 'specimen'],
  RADIOLOGY: ['radiology', 'imaging', 'x-ray', 'ultrasound', 'ct ', 'mri'],
  PHARMACIST: ['prescription', 'pharmacy', 'medication', 'dispensing', 'drug', 'formulary'],
  STATISTICIAN: ['register', 'report', 'statistic', 'mortality', 'surveillance', 'audit'],
  STOCK_MANAGER: ['stock', 'inventory', 'supply', 'requisition', 'procurement', 'asset'],
  HR_OFFICER: ['staff', 'leave', 'incident', 'credential', 'training', 'hr'],
  PRINTING_HOUSE: ['certificate', 'discharge', 'consent', 'admission', 'prescription', 'report'],
  DIRECTOR: ['report', 'mortality', 'incident', 'certificate', 'audit', 'discharge'],
  SECRETARY: ['referral', 'certificate', 'appointment', 'admission', 'consent', 'memo'],
  MIDWIFE: ['maternity', 'antenatal', 'delivery', 'partograph', 'postnatal', 'obstetric'],
  SURGEON: ['surgical', 'operative', 'anesthesia', 'consent', 'checklist', 'post-op'],
  NURSE: ['nursing', 'vitals', 'triage', 'medication', 'shift', 'care plan'],
  FINANCE_BILLING: ['billing', 'invoice', 'claim', 'insurance', 'discharge', 'fee'],
  RECORDS_OFFICER: ['admission', 'discharge', 'release of information', 'consent', 'register', 'certificate'],
  QUALITY_COMPLIANCE: ['audit', 'incident', 'checklist', 'infection', 'safety', 'quality'],
};

const QUICK_LAUNCH_KEYWORDS = [
  'outpatient consultation',
  'inpatient admission',
  'triage',
  'laboratory',
  'prescription',
  'discharge summary',
];

function pickQuickLaunchTemplates(allRows, roleCode) {
  const chosen = [];
  const used = new Set();
  const roleKws = ROLE_QUICK_KEYWORDS[String(roleCode || '').toUpperCase()] || QUICK_LAUNCH_KEYWORDS;
  for (const kw of [...roleKws, ...QUICK_LAUNCH_KEYWORDS]) {
    if (chosen.length >= 6) break;
    const match = allRows.find(
      (t) =>
        !used.has(t.code) &&
        `${t.title} ${t.category || ''} ${t.document_type || ''} ${t.department_code || ''}`
          .toLowerCase()
          .includes(kw),
    );
    if (match) {
      chosen.push(match);
      used.add(match.code);
    }
  }
  for (const t of allRows) {
    if (chosen.length >= 6) break;
    if (!used.has(t.code)) {
      chosen.push(t);
      used.add(t.code);
    }
  }
  return chosen;
}

/**
 * Pure-JS atomic JSON fallback store (only activated if native better-sqlite3 fails).
 */
class JsonFallbackStore {
  constructor(userDataDir, appRoot, options = {}) {
    fs.mkdirSync(userDataDir, {recursive: true});
    this.dbPath = path.join(userDataDir, 'opes-cdms-local.json');
    this.appRoot = appRoot;
    this.sealKey = resolveOrCreateSealKey(userDataDir, options.safeStorage || null);
    this.storageEngine = 'Local File Database (Fallback)';
    this.bundledCodes = new Set();
    this.state = {
      meta: {},
      departments: [],
      templates: {},
      localDocuments: {},
      localStaff: {},
      sharedFolder: {},
      auditEvents: [],
      licenseState: null,
    };
    this.load();
    this.seedIfEmpty();
  }

  load() {
    const candidates = [this.dbPath, `${this.dbPath}.bak`];
    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      if (candidate.endsWith('.bak') && !verifyBackupHmac(candidate, this.sealKey)) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this.state = {
            meta: parsed.meta || {},
            departments: Array.isArray(parsed.departments) ? parsed.departments : [],
            templates: parsed.templates || {},
            localDocuments: parsed.localDocuments || {},
            localStaff: parsed.localStaff || {},
            sharedFolder: parsed.sharedFolder || {},
            auditEvents: Array.isArray(parsed.auditEvents) ? parsed.auditEvents : [],
            licenseState: parsed.licenseState || null,
          };
          if (candidate !== this.dbPath) this.persist();
          return;
        }
      } catch {
        // Try next recovery source
      }
    }
    const decBuf = readEncryptedBackup(`${this.dbPath}.bak`, this.sealKey);
    if (decBuf) {
      try {
        const parsed = JSON.parse(decBuf.toString('utf8'));
        if (parsed && typeof parsed === 'object') {
          this.state = {
            meta: parsed.meta || {},
            departments: Array.isArray(parsed.departments) ? parsed.departments : [],
            templates: parsed.templates || {},
            localDocuments: parsed.localDocuments || {},
            localStaff: parsed.localStaff || {},
            sharedFolder: parsed.sharedFolder || {},
            auditEvents: Array.isArray(parsed.auditEvents) ? parsed.auditEvents : [],
            licenseState: parsed.licenseState || null,
          };
          this.persist();
        }
      } catch {
        // Preserve empty state if encrypted snapshot unreadable
      }
    }
  }

  persist() {
    const tmpPath = `${this.dbPath}.tmp`;
    const bakPath = `${this.dbPath}.bak`;
    const payload = JSON.stringify(this.state);
    fs.writeFileSync(tmpPath, payload, 'utf8');
    if (process.platform !== 'win32') {
      try {
        fs.chmodSync(tmpPath, 0o600);
      } catch {
        // Ignore on filesystems without POSIX mode bits
      }
    }
    if (fs.existsSync(this.dbPath)) {
      try {
        writeSealedSnapshot(this.dbPath, bakPath, this.sealKey);
      } catch {
        // Non-fatal rolling backup failure
      }
    }
    fs.renameSync(tmpPath, this.dbPath);
  }

  seedIfEmpty(force = false) {
    const existingCount = Object.keys(this.state.templates).length;
    const loaded = readSeedPayload(this.appRoot);
    if (!loaded) {
      return {seeded: false, templates: existingCount, departments: this.state.departments.length};
    }
    this.bundledCodes = new Set((loaded.payload.templates || []).map((t) => String(t.code || '').toUpperCase()));
    if (!force && existingCount >= 100 && this.state.departments.length > 0) {
      // Merge newly bundled templates and refresh updated bundled schemas when bundle exportedAt changes (never overwrite custom templates)
      const nowMerge = new Date().toISOString();
      const targetExportedAt = String(loaded.payload.exportedAt || '');
      const currentExportedAt = String(
        (this.state.meta.seed_exported_at && this.state.meta.seed_exported_at.value) || '',
      );
      const shouldSyncSchemas = Boolean(targetExportedAt && currentExportedAt !== targetExportedAt);
      let added = 0;
      let updated = 0;
      if (shouldSyncSchemas && Array.isArray(loaded.payload.departments) && loaded.payload.departments.length > 0) {
        this.state.departments = loaded.payload.departments.map((d) => ({
          code: d.code,
          name: d.name,
          description: d.description || '',
          floor_wing: d.floorWing || '',
          sort_order: d.sortOrder || 0,
        }));
      }
      for (const t of loaded.payload.templates || []) {
        const existing = this.state.templates[t.code];
        if (!existing) {
          this.state.templates[t.code] = {
            code: t.code,
            title: t.title,
            department_code: t.departmentCode,
            document_type: t.documentType || 'FORM',
            category: t.category || '',
            current_version: t.currentVersion || '1.0',
            status: t.status || 'ACTIVE',
            page_size: t.pageSize || 'A4',
            orientation: t.orientation || 'PORTRAIT',
            description: t.description || '',
            retention_years: t.retentionYears || 7,
            requires_cosign: t.requiresCosign ? 1 : 0,
            is_custom: 0,
            schema_json: JSON.stringify(t.schemaJson || {}),
            updated_at: nowMerge,
          };
          added++;
        } else if (shouldSyncSchemas && !existing.is_custom) {
          this.state.templates[t.code] = {
            ...existing,
            title: t.title,
            department_code: t.departmentCode,
            document_type: t.documentType || 'FORM',
            category: t.category || '',
            current_version: t.currentVersion || '1.0',
            status: t.status || 'ACTIVE',
            page_size: t.pageSize || 'A4',
            orientation: t.orientation || 'PORTRAIT',
            description: t.description || '',
            retention_years: t.retentionYears || 7,
            requires_cosign: t.requiresCosign ? 1 : 0,
            is_custom: 0,
            schema_json: JSON.stringify(t.schemaJson || {}),
            updated_at: nowMerge,
          };
          updated++;
        }
      }
      if (added > 0 || updated > 0 || shouldSyncSchemas) {
        this.state.meta.seed_exported_at = {value: targetExportedAt || nowMerge, updated_at: nowMerge};
        this.appendAudit('LOCAL_DB_SEED_MERGED', 'system@local', {added, updated, exportedAt: targetExportedAt});
        this.persist();
      }
      return {
        seeded: added > 0 || updated > 0,
        templates: Object.keys(this.state.templates).length,
        departments: this.state.departments.length,
      };
    }
    const {payload} = loaded;
    const now = new Date().toISOString();
    this.state.departments = (payload.departments || []).map((d) => ({
      code: d.code,
      name: d.name,
      description: d.description || '',
      floor_wing: d.floorWing || '',
      sort_order: d.sortOrder || 0,
    }));
    const tplMap = {};
    for (const t of payload.templates || []) {
      tplMap[t.code] = {
        code: t.code,
        title: t.title,
        department_code: t.departmentCode,
        document_type: t.documentType || 'FORM',
        category: t.category || '',
        current_version: t.currentVersion || '1.0',
        status: t.status || 'ACTIVE',
        page_size: t.pageSize || 'A4',
        orientation: t.orientation || 'PORTRAIT',
        description: t.description || '',
        retention_years: t.retentionYears || 7,
        requires_cosign: t.requiresCosign ? 1 : 0,
        is_custom: 0,
        schema_json: JSON.stringify(t.schemaJson || {}),
        updated_at: now,
      };
    }
    this.state.templates = tplMap;
    this.state.meta.seed_exported_at = {value: payload.exportedAt || now, updated_at: now};
    this.appendAudit('LOCAL_DB_SEEDED', 'system@local', {
      templates: Object.keys(tplMap).length,
      departments: this.state.departments.length,
      engine: this.storageEngine,
    });
    this.persist();
    return {
      seeded: true,
      templates: Object.keys(tplMap).length,
      departments: this.state.departments.length,
    };
  }

  getMeta(key) {
    const entry = this.state.meta[key];
    return entry ? entry.value : null;
  }

  setMeta(key, value) {
    this.state.meta[key] = {value: String(value), updated_at: new Date().toISOString()};
    this.persist();
  }

  getStats() {
    const docs = Object.values(this.state.localDocuments);
    const shared = Object.values(this.state.sharedFolder || {});
    return {
      templates: Object.keys(this.state.templates).length,
      departments: this.state.departments.length,
      documents: docs.length,
      pendingSync: docs.filter((d) => d.sync_state === 'PENDING').length,
      staffCount: Object.keys(this.state.localStaff).length,
      sharedCount: shared.length,
      sharedPendingPrint: shared.filter((s) => s.purpose === 'FOR_PRINTING' && s.status !== 'PRINTED').length,
      auditCount: this.state.auditEvents.length,
      dbPath: this.dbPath,
      storageEngine: this.storageEngine,
      sqliteFallbackReason: sqliteLoadError || '',
    };
  }

  listDepartments() {
    const counts = {};
    for (const t of Object.values(this.state.templates)) {
      counts[t.department_code] = (counts[t.department_code] || 0) + 1;
    }
    return [...this.state.departments]
      .sort((a, b) => (a.sort_order - b.sort_order) || a.code.localeCompare(b.code))
      .map((d) => ({...d, template_count: counts[d.code] || 0}));
  }

  searchTemplates(query = '', departmentCode = '', limit = 100, offset = 0, documentType = '') {
    const cleanLimit = Math.min(Math.max(Number(limit) || 100, 1), 300);
    const cleanOffset = Math.max(Number(offset) || 0, 0);
    const q = String(query || '').trim().toLowerCase();
    const dept = String(departmentCode || '').trim();
    const dType = String(documentType || '').trim().toUpperCase();
    const matches = Object.values(this.state.templates).filter((t) => {
      if (dept && t.department_code !== dept) return false;
      if (dType && String(t.document_type || '').toUpperCase() !== dType) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        (t.category || '').toLowerCase().includes(q) ||
        t.department_code.toLowerCase().includes(q) ||
        String(t.document_type || '').toLowerCase().includes(q)
      );
    });
    matches.sort((a, b) =>
      q
        ? a.title.localeCompare(b.title)
        : a.department_code.localeCompare(b.department_code) || a.title.localeCompare(b.title),
    );
    const items = matches.slice(cleanOffset, cleanOffset + cleanLimit).map((t) => ({
      code: t.code,
      title: t.title,
      department_code: t.department_code,
      document_type: t.document_type,
      category: t.category,
      current_version: t.current_version,
      page_size: t.page_size,
      orientation: t.orientation || 'PORTRAIT',
      description: t.description,
    }));
    return {items, total: matches.length, offset: cleanOffset, limit: cleanLimit};
  }

  getReportsAnalytics() {
    const docTypeCounts = {};
    const reportTemplates = [];
    for (const t of Object.values(this.state.templates)) {
      const dt = String(t.document_type || 'FORM').toUpperCase();
      docTypeCounts[dt] = (docTypeCounts[dt] || 0) + 1;
      if (['REPORT', 'CHART', 'CERTIFICATE', 'DISCHARGE'].includes(dt)) {
        reportTemplates.push({
          code: t.code,
          title: t.title,
          department_code: t.department_code,
          document_type: dt,
          current_version: t.current_version,
          category: t.category,
        });
      }
    }
    reportTemplates.sort((a, b) => a.title.localeCompare(b.title));

    const localByStatus = {DRAFT: 0, IN_REVIEW: 0, FINALIZED: 0};
    const localByDepartment = {};
    for (const d of Object.values(this.state.localDocuments)) {
      const st = String(d.status || 'DRAFT').toUpperCase();
      localByStatus[st] = (localByStatus[st] || 0) + 1;
      const dc = d.department_code || 'GEN';
      localByDepartment[dc] = (localByDepartment[dc] || 0) + 1;
    }

    const shared = Object.values(this.state.sharedFolder || {});
    return {
      docTypeCounts,
      localByStatus,
      localByDepartment,
      sharedFolderStats: {
        total: shared.length,
        forPrinting: shared.filter((s) => s.purpose === 'FOR_PRINTING' && s.status !== 'PRINTED').length,
        forReview: shared.filter((s) => s.purpose === 'FOR_REVIEW' && s.status !== 'APPROVED').length,
        printed: shared.filter((s) => s.status === 'PRINTED').length,
      },
      reportTemplates: reportTemplates.slice(0, 60),
      totalReportTemplates: reportTemplates.length,
    };
  }

  getQuickLaunchTemplates(roleCode) {
    const all = Object.values(this.state.templates).map((t) => ({
      code: t.code,
      title: t.title,
      department_code: t.department_code,
      document_type: t.document_type,
      category: t.category,
      current_version: t.current_version,
      description: t.description,
    }));
    return pickQuickLaunchTemplates(all, roleCode);
  }

  getTemplate(code) {
    const row = this.state.templates[String(code || '')];
    if (!row) return null;
    return {...row, schemaJson: JSON.parse(row.schema_json || '{}')};
  }

  isBundledTemplate(code) {
    return this.bundledCodes.has(String(code || '').trim().toUpperCase());
  }

  listCustomTemplates() {
    return Object.values(this.state.templates)
      .filter((t) => Number(t.is_custom) === 1 || !this.bundledCodes.has(String(t.code || '').toUpperCase()))
      .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')))
      .map((t) => ({...t, schemaJson: JSON.parse(t.schema_json || '{}')}));
  }

  upsertLocalTemplate(tpl, actor = 'offline@local') {
    const cleanCode = String(tpl.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-');
    if (!cleanCode || cleanCode.length < 3) throw new Error('Template code must be at least 3 characters (letters, numbers, hyphen).');
    const cleanTitle = String(tpl.title || '').trim();
    if (!cleanTitle) throw new Error('Template title is required.');
    const now = new Date().toISOString();
    const record = {
      code: cleanCode,
      title: cleanTitle,
      department_code: String(tpl.departmentCode || 'FIN').toUpperCase(),
      document_type: String(tpl.documentType || 'FORM').toUpperCase(),
      category: String(tpl.category || 'Custom Studio').trim(),
      current_version: String(tpl.currentVersion || '1.0').trim(),
      status: String(tpl.status || 'ACTIVE').toUpperCase(),
      page_size: String(tpl.pageSize || 'A4'),
      orientation: String(tpl.orientation || 'PORTRAIT').toUpperCase() === 'LANDSCAPE' ? 'LANDSCAPE' : 'PORTRAIT',
      description: String(tpl.description || '').trim(),
      retention_years: Math.max(1, Math.min(100, Number(tpl.retentionYears) || 7)),
      requires_cosign: tpl.requiresCosign ? 1 : 0,
      is_custom: 1,
      schema_json: JSON.stringify(tpl.schemaJson || {sections: []}),
      updated_at: tpl.updatedAt || now,
    };
    this.state.templates[cleanCode] = record;
    this.appendAudit('TEMPLATE_SAVED_STUDIO', String(actor || 'offline@local'), {
      code: cleanCode,
      title: cleanTitle,
      pageSize: record.page_size,
    });
    this.persist();
    return {...record, schemaJson: JSON.parse(record.schema_json)};
  }

  deleteLocalTemplate(code, actor = 'offline@local') {
    const key = String(code || '').trim().toUpperCase();
    const existing = this.state.templates[key];
    if (!existing) return {deleted: false};
    if (this.bundledCodes.has(key) && Number(existing.is_custom) !== 1) {
      throw new Error('Bundled master templates cannot be deleted. Clone it to create a custom template instead.');
    }
    delete this.state.templates[key];
    this.appendAudit('TEMPLATE_DELETED_STUDIO', String(actor || 'offline@local'), {code: key});
    this.persist();
    return {deleted: true};
  }

  mergeRemoteCustomTemplates(templates) {
    let accepted = 0;
    for (const t of templates || []) {
      if (!t || !t.code || !t.title) continue;
      const key = String(t.code).trim().toUpperCase();
      if (this.bundledCodes.has(key) && Number(t.is_custom) !== 1) continue;
      const existing = this.state.templates[key];
      const inTs = Date.parse(t.updated_at || t.updatedAt || '');
      const exTs = existing ? Date.parse(existing.updated_at || '') : 0;
      if (existing && Number.isFinite(exTs) && Number.isFinite(inTs) && exTs >= inTs) continue;
      this.state.templates[key] = {
        code: key,
        title: String(t.title),
        department_code: String(t.department_code || t.departmentCode || 'FIN').toUpperCase(),
        document_type: String(t.document_type || t.documentType || 'FORM').toUpperCase(),
        category: String(t.category || 'Custom Studio'),
        current_version: String(t.current_version || t.currentVersion || '1.0'),
        status: String(t.status || 'ACTIVE').toUpperCase(),
        page_size: String(t.page_size || t.pageSize || 'A4'),
        orientation: String(t.orientation || 'PORTRAIT').toUpperCase() === 'LANDSCAPE' ? 'LANDSCAPE' : 'PORTRAIT',
        description: String(t.description || ''),
        retention_years: Math.max(1, Math.min(100, Number(t.retention_years || t.retentionYears) || 7)),
        requires_cosign: t.requires_cosign || t.requiresCosign ? 1 : 0,
        is_custom: 1,
        schema_json: typeof t.schema_json === 'string' ? t.schema_json : JSON.stringify(t.schemaJson || {sections: []}),
        updated_at: t.updated_at || t.updatedAt || new Date().toISOString(),
      };
      accepted++;
    }
    if (accepted > 0) this.persist();
    return {accepted};
  }

  listLocalStaff() {
    return Object.values(this.state.localStaff).map((s) => ({
      staff_id: s.staff_id,
      username: s.username || s.staff_id,
      full_name: s.full_name,
      role: s.role,
      created_at: s.created_at,
      last_login_at: s.last_login_at,
    }));
  }

  upsertLocalStaff({staffId, username, fullName, role, pin}) {
    const id = String(staffId || username || '').trim().toLowerCase().replace(/^@+/, '');
    if (!id || id.length < 2) throw new Error('Username, Staff ID, or email must be at least 2 characters.');
    const cleanUser = String(username || id).trim().toLowerCase().replace(/^@+/, '');
    const cleanPin = String(pin || '').trim();
    if (cleanPin.length < 4) throw new Error('Local PIN must be at least 4 characters.');
    const now = new Date().toISOString();
    const {salt, hash} = hashPinSecret(cleanPin);
    const existing = this.state.localStaff[id];
    this.state.localStaff[id] = {
      staff_id: id,
      username: cleanUser,
      full_name: String(fullName || staffId || username).trim(),
      role: String(role || 'PHYSICIAN').trim(),
      pin_hash: hash,
      pin_salt: salt,
      created_at: existing ? existing.created_at : now,
      last_login_at: existing ? existing.last_login_at : null,
    };
    this.appendAudit('LOCAL_STAFF_PIN_SET', id, {
      fullName: this.state.localStaff[id].full_name,
      role: this.state.localStaff[id].role,
    });
    this.persist();
    return {
      staffId: id,
      username: cleanUser,
      fullName: this.state.localStaff[id].full_name,
      role: this.state.localStaff[id].role,
    };
  }

  resetLocalStaffPin(staffId, newPin, actor = 'admin@local') {
    const id = String(staffId || '').trim().toLowerCase().replace(/^@+/, '');
    const rec =
      this.state.localStaff[id] ||
      Object.values(this.state.localStaff).find((s) => String(s.username || '').toLowerCase() === id);
    if (!rec) throw new Error('Staff account not found.');
    const cleanPin = String(newPin || '').trim();
    if (cleanPin.length < 4) throw new Error('New PIN must be at least 4 characters.');
    const {salt, hash} = hashPinSecret(cleanPin);
    rec.pin_hash = hash;
    rec.pin_salt = salt;
    if (this._pinFailures) this._pinFailures.delete(rec.staff_id);
    this.appendAudit('LOCAL_STAFF_PIN_RESET', String(actor || 'admin@local'), {target: rec.staff_id});
    this.persist();
    return {staffId: rec.staff_id, username: rec.username || rec.staff_id, updated: true};
  }

  changeOwnStaffPin(staffId, oldPin, newPin) {
    const id = String(staffId || '').trim().toLowerCase().replace(/^@+/, '');
    const rec =
      this.state.localStaff[id] ||
      Object.values(this.state.localStaff).find((s) => String(s.username || '').toLowerCase() === id);
    if (!rec) throw new Error('Staff account not found.');
    if (!verifyPinSecret(oldPin, rec.pin_salt, rec.pin_hash)) {
      throw new Error('Current PIN is incorrect.');
    }
    const cleanPin = String(newPin || '').trim();
    if (cleanPin.length < 4) throw new Error('New PIN must be at least 4 characters.');
    const {salt, hash} = hashPinSecret(cleanPin);
    rec.pin_hash = hash;
    rec.pin_salt = salt;
    this.appendAudit('LOCAL_STAFF_PIN_CHANGED', rec.staff_id, {});
    this.persist();
    return {staffId: rec.staff_id, updated: true};
  }

  deleteLocalStaff(staffId, actor = 'admin@local') {
    const id = String(staffId || '').trim().toLowerCase().replace(/^@+/, '');
    const rec =
      this.state.localStaff[id] ||
      Object.values(this.state.localStaff).find((s) => String(s.username || '').toLowerCase() === id);
    if (!rec) return {deleted: false};
    delete this.state.localStaff[rec.staff_id];
    this.appendAudit('LOCAL_STAFF_DELETED', String(actor || 'admin@local'), {target: rec.staff_id});
    this.persist();
    return {deleted: true, staffId: rec.staff_id};
  }

  verifyLocalStaffPin({staffId, pin}) {
    const ident = String(staffId || '').trim().toLowerCase();
    if (!this._pinFailures) this._pinFailures = new Map();
    const fail = this._pinFailures.get(ident);
    if (fail && fail.count >= 5 && Date.now() - fail.lastAt < 60_000) {
      const waitSec = Math.max(1, Math.ceil((60_000 - (Date.now() - fail.lastAt)) / 1000));
      throw new Error(`Too many failed PIN attempts for this account. Please wait ${waitSec}s and try again.`);
    }
    const rec =
      this.state.localStaff[ident] ||
      Object.values(this.state.localStaff).find((s) => String(s.username || '').toLowerCase() === ident);
    if (!rec || !verifyPinSecret(pin, rec.pin_salt, rec.pin_hash)) {
      const prev = fail && Date.now() - fail.lastAt < 60_000 ? fail.count : 0;
      this._pinFailures.set(ident, {count: prev + 1, lastAt: Date.now()});
      this.appendAudit('LOCAL_STAFF_PIN_FAILED', ident || 'unknown', {attempts: prev + 1});
      this.persist();
      return null;
    }
    this._pinFailures.delete(ident);
    rec.last_login_at = new Date().toISOString();
    this.appendAudit('LOCAL_STAFF_SIGNED_IN', rec.staff_id, {role: rec.role});
    this.persist();
    return {staffId: rec.staff_id, username: rec.username || rec.staff_id, fullName: rec.full_name, role: rec.role};
  }

  saveLocalDocument(doc) {
    const now = new Date().toISOString();
    const uid = doc.uid || `DOC-${crypto.randomUUID()}`;
    const existing = this.state.localDocuments[uid];
    const nextVersion = existing ? existing.version_number + 1 : 1;
    this.state.localDocuments[uid] = {
      uid,
      template_code: doc.templateCode,
      title: doc.title || doc.templateCode,
      department_code: doc.departmentCode || 'GEN',
      patient_name: doc.patientName || '',
      patient_mrn: doc.patientMrn || '',
      patient_dob: doc.patientDob || '',
      encounter_number: doc.encounterNumber || '',
      status: doc.status || 'DRAFT',
      form_data_json: JSON.stringify(doc.formData || {}),
      version_number: nextVersion,
      server_version_number: existing ? existing.server_version_number : 0,
      sync_state: 'PENDING',
      sync_conflict_reason: '',
      created_by_email: doc.createdByEmail || 'offline@local',
      doc_sha256: doc.docSha256 || (existing ? existing.doc_sha256 : '') || '',
      doc_signature_b64: doc.docSignatureB64 || (existing ? existing.doc_signature_b64 : '') || '',
      signer_key_id: doc.signerKeyId || (existing ? existing.signer_key_id : '') || '',
      signed_at: doc.signedAt || (existing ? existing.signed_at : '') || '',
      is_shared: existing ? Number(existing.is_shared || 0) : Number(doc.isShared ? 1 : 0),
      shared_by_name: existing ? existing.shared_by_name || '' : String(doc.sharedByName || ''),
      shared_permission: existing ? existing.shared_permission || '' : String(doc.sharedPermission || ''),
      verification_code: doc.verificationCode || (existing ? existing.verification_code || '' : ''),
      created_at: existing ? existing.created_at : now,
      updated_at: now,
    };
    this.appendAudit('LOCAL_DOCUMENT_SAVED', doc.createdByEmail || 'offline@local', {
      uid,
      templateCode: doc.templateCode,
      versionNumber: nextVersion,
      sha256: doc.docSha256 ? String(doc.docSha256).slice(0, 16) : '',
    });
    this.persist();
    return {
      uid,
      versionNumber: nextVersion,
      syncState: 'PENDING',
      updatedAt: now,
      docSha256: this.state.localDocuments[uid].doc_sha256,
      signerKeyId: this.state.localDocuments[uid].signer_key_id,
    };
  }

  addSharedFolderItem(item) {
    const now = new Date().toISOString();
    const id = item.id || `SHF-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
    const record = {
      id,
      filename: String(item.filename || 'document.pdf').slice(0, 180),
      stored_name: String(item.storedName || ''),
      mime_type: String(item.mimeType || 'application/octet-stream'),
      size_bytes: Number(item.sizeBytes || 0),
      sha256: String(item.sha256 || ''),
      from_actor: String(item.fromActor || 'offline@local'),
      from_role: String(item.fromRole || 'STAFF'),
      target_desk: String(item.targetDesk || 'PRINTING_HOUSE'),
      to_username: String(item.toUsername || '').trim().toLowerCase().replace(/^@+/, ''),
      purpose: String(item.purpose || 'FOR_PRINTING'),
      instruction_type: String(item.instructionType || item.purpose || 'FOR_PRINTING'),
      priority: String(item.priority || 'NORMAL').toUpperCase(),
      copies: Math.min(Math.max(Number(item.copies) || 1, 1), 500),
      paper_size: String(item.paperSize || 'A4'),
      return_to_actor: String(item.returnToActor || item.fromActor || '').trim().toLowerCase().replace(/^@+/, ''),
      status: String(item.status || 'OPEN'),
      note: String(item.note || '').slice(0, 600),
      linked_doc_uid: String(item.linkedDocUid || ''),
      comments_json: JSON.stringify(Array.isArray(item.comments) ? item.comments : []),
      completed_at: String(item.completedAt || ''),
      created_at: item.createdAt || now,
      updated_at: now,
    };
    this.state.sharedFolder[id] = record;
    this.appendAudit('SHARED_FOLDER_ADDED', record.from_actor, {
      id,
      filename: record.filename,
      targetDesk: record.target_desk,
      toUsername: record.to_username,
      instructionType: record.instruction_type,
      purpose: record.purpose,
    });
    this.persist();
    return {...record, comments: JSON.parse(record.comments_json)};
  }

  mergeRemoteSharedFolderItem(item) {
    if (!item || !item.id || !item.filename) return null;
    const existing = (this.state.sharedFolder || {})[String(item.id)];
    const STATUS_RANK = {OPEN: 1, IN_REVIEW: 2, APPROVED: 3, PRINTED: 4, RETURNED: 5, PRINTED_DELIVERED: 5, ARCHIVED: 6};
    const now = new Date().toISOString();
    if (!existing) {
      return this.addSharedFolderItem({
        ...item,
        storedName: item.verifiedStoredName || '',
      });
    }
    const existingComments = JSON.parse(existing.comments_json || '[]');
    const incomingComments = Array.isArray(item.comments) ? item.comments : [];
    const seen = new Set(existingComments.map((c) => `${c.at}|${c.actor}|${c.text}`));
    const mergedComments = [...existingComments];
    for (const c of incomingComments) {
      const k = `${c.at}|${c.actor}|${c.text}`;
      if (!seen.has(k)) {
        seen.add(k);
        mergedComments.push(c);
      }
    }
    mergedComments.sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
    const exRank = STATUS_RANK[existing.status] || 0;
    const inRank = STATUS_RANK[item.status] || 0;
    const mergedStatus = inRank > exRank ? item.status : existing.status;
    existing.status = mergedStatus;
    existing.comments_json = JSON.stringify(mergedComments);
    if (item.verifiedStoredName) {
      existing.stored_name = String(item.verifiedStoredName);
      if (item.sha256) existing.sha256 = String(item.sha256);
      if (item.sizeBytes) existing.size_bytes = Number(item.sizeBytes);
    }
    if (!existing.note && item.note) existing.note = String(item.note).slice(0, 600);
    if (!existing.to_username && item.toUsername) existing.to_username = String(item.toUsername).trim().toLowerCase().replace(/^@+/, '');
    if (!existing.instruction_type && item.instructionType) existing.instruction_type = String(item.instructionType);
    if (!existing.priority && item.priority) existing.priority = String(item.priority).toUpperCase();
    if (!existing.paper_size && item.paperSize) existing.paper_size = String(item.paperSize);
    if (!existing.return_to_actor && item.returnToActor) existing.return_to_actor = String(item.returnToActor);
    if (!existing.completed_at && item.completedAt) existing.completed_at = String(item.completedAt);
    existing.updated_at = now;
    this.persist();
    return {...existing, comments: mergedComments};
  }

  completeAndReturnSharedItem(id, {actor, role, returnNote, nextStatus}) {
    const row = (this.state.sharedFolder || {})[String(id || '')];
    if (!row) throw new Error('Shared item not found.');
    const now = new Date().toISOString();
    const isPrintTask = ['PRINT_AND_BRING', 'FOR_PRINTING', 'PRINT_AND_ARCHIVE'].includes(row.instruction_type || row.purpose);
    const resolvedStatus = nextStatus || (isPrintTask ? 'PRINTED_DELIVERED' : 'RETURNED');
    const recipient = row.return_to_actor || row.from_actor || '';
    const comments = JSON.parse(row.comments_json || '[]');
    const cleanNote = String(returnNote || '').trim().slice(0, 500);
    comments.push({
      actor: String(actor || 'offline@local'),
      role: String(role || 'STAFF'),
      text:
        (isPrintTask ? '[Printed & Delivered' : '[Completed & Sent Back') +
        (recipient ? ' to @' + recipient : '') +
        '] ' +
        (cleanNote || 'Task completed.'),
      at: now,
    });
    row.status = resolvedStatus;
    row.completed_at = now;
    row.comments_json = JSON.stringify(comments);
    row.updated_at = now;
    this.appendAudit('SHARED_FOLDER_RETURNED', String(actor || 'offline@local'), {
      id: row.id,
      status: resolvedStatus,
      returnTo: recipient,
    });
    this.persist();
    return {...row, comments};
  }

  listSharedFolderItems(targetDesk = '', status = '', toUsername = '') {
    const td = String(targetDesk || '').trim();
    const st = String(status || '').trim();
    const tu = String(toUsername || '').trim().toLowerCase().replace(/^@+/, '');
    return Object.values(this.state.sharedFolder || {})
      .filter((item) => {
        if (td && item.target_desk !== td) return false;
        if (st && item.status !== st) return false;
        if (tu) {
          const matchTo = String(item.to_username || '').toLowerCase() === tu;
          const matchRet =
            ['RETURNED', 'PRINTED_DELIVERED'].includes(item.status) &&
            String(item.return_to_actor || item.from_actor || '').toLowerCase() === tu;
          if (!matchTo && !matchRet) return false;
        }
        return true;
      })
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
      .map((item) => ({...item, comments: JSON.parse(item.comments_json || '[]')}));
  }

  getSharedFolderItem(id) {
    const row = (this.state.sharedFolder || {})[String(id || '')];
    if (!row) return null;
    return {...row, comments: JSON.parse(row.comments_json || '[]')};
  }

  updateSharedFolderStatus(id, status, actor = 'offline@local') {
    const row = (this.state.sharedFolder || {})[String(id || '')];
    if (!row) throw new Error('Shared item not found.');
    row.status = String(status || 'OPEN');
    row.updated_at = new Date().toISOString();
    this.appendAudit('SHARED_FOLDER_STATUS', actor, {id: row.id, status: row.status});
    this.persist();
    return {...row, comments: JSON.parse(row.comments_json || '[]')};
  }

  addSharedFolderComment(id, {actor, role, text}) {
    const row = (this.state.sharedFolder || {})[String(id || '')];
    if (!row) throw new Error('Shared item not found.');
    const cleanText = String(text || '').trim().slice(0, 500);
    if (!cleanText) throw new Error('Comment cannot be empty.');
    const comments = JSON.parse(row.comments_json || '[]');
    comments.push({
      actor: String(actor || 'offline@local'),
      role: String(role || 'STAFF'),
      text: cleanText,
      at: new Date().toISOString(),
    });
    row.comments_json = JSON.stringify(comments);
    row.updated_at = new Date().toISOString();
    this.appendAudit('SHARED_FOLDER_COMMENT', String(actor || 'offline@local'), {id: row.id});
    this.persist();
    return {...row, comments};
  }

  deleteSharedFolderItem(id, actor = 'offline@local') {
    const key = String(id || '');
    const row = (this.state.sharedFolder || {})[key];
    if (!row) return {deleted: false};
    delete this.state.sharedFolder[key];
    this.appendAudit('SHARED_FOLDER_DELETED', actor, {id: key, filename: row.filename});
    this.persist();
    return {deleted: true, storedName: row.stored_name};
  }

  deleteLocalDocument(uid, actorEmail = 'offline@local') {
    const key = String(uid || '');
    if (!this.state.localDocuments[key]) return {deleted: false};
    delete this.state.localDocuments[key];
    this.appendAudit('LOCAL_DOCUMENT_DELETED', actorEmail, {uid: key});
    this.persist();
    return {deleted: true, uid: key};
  }

  listLocalDocuments(limit = 150) {
    const cleanLimit = Math.min(Math.max(Number(limit) || 150, 1), 500);
    return Object.values(this.state.localDocuments)
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
      .slice(0, cleanLimit);
  }

  getLocalDocument(uid) {
    const row = this.state.localDocuments[String(uid || '')];
    if (!row) return null;
    return {...row, formData: JSON.parse(row.form_data_json || '{}')};
  }

  getLocalDocumentByVerificationCode(code) {
    const target = String(code || '').trim().toUpperCase();
    if (!target) return null;
    const row = Object.values(this.state.localDocuments).find(
      (r) => String(r.verification_code || '').trim().toUpperCase() === target,
    );
    if (!row) return null;
    return {...row, formData: JSON.parse(row.form_data_json || '{}')};
  }

  getPendingSyncDocuments() {
    return Object.values(this.state.localDocuments)
      .filter((r) => r.sync_state === 'PENDING' && !(Number(r.is_shared) === 1 && r.shared_permission === 'VIEW'))
      .sort((a, b) => String(a.updated_at).localeCompare(String(b.updated_at)))
      .slice(0, 50)
      .map((row) => ({
        uid: row.uid,
        templateCode: row.template_code,
        title: row.title,
        patientName: row.patient_name,
        patientMrn: row.patient_mrn,
        patientDob: row.patient_dob,
        encounterNumber: row.encounter_number,
        status: row.status,
        formData: JSON.parse(row.form_data_json || '{}'),
        clientUpdatedAt: row.updated_at,
        baseVersionNumber: row.server_version_number || undefined,
      }));
  }

  markDocumentsSynced(acceptedList) {
    const now = new Date().toISOString();
    for (const item of acceptedList || []) {
      const row = this.state.localDocuments[item.uid];
      if (row) {
        row.sync_state = 'SYNCED';
        row.sync_conflict_reason = '';
        row.server_version_number = item.versionNumber;
        if (item.verificationCode) row.verification_code = String(item.verificationCode);
        row.updated_at = now;
      }
    }
    this.persist();
  }

  markDocumentsConflict(conflictList) {
    for (const item of conflictList || []) {
      const row = this.state.localDocuments[item && item.uid];
      if (row) {
        row.sync_state = 'CONFLICT';
        row.sync_conflict_reason = String(item.reason || 'Sync conflict requires clinician review.');
      }
    }
    this.persist();
  }

  appendAudit(action, actorEmail, detailsObj) {
    const last = this.state.auditEvents[this.state.auditEvents.length - 1];
    const prevHash = last ? last.entry_hash : GENESIS_HASH;
    const detailsJson = JSON.stringify(detailsObj || {});
    const entryHash = computeEntryHash(prevHash, action, actorEmail, detailsJson);
    this.state.auditEvents.push({
      id: this.state.auditEvents.length + 1,
      action,
      actor_email: actorEmail,
      details_json: detailsJson,
      prev_hash: prevHash,
      entry_hash: entryHash,
      created_at: new Date().toISOString(),
    });
  }

  listAuditEvents(limit = 80) {
    const cleanLimit = Math.min(Math.max(Number(limit) || 80, 1), 300);
    return [...this.state.auditEvents].reverse().slice(0, cleanLimit);
  }

  verifyAuditChain() {
    return verifyChainRows(this.state.auditEvents);
  }

  getLicenseRecord() {
    return this.state.licenseState;
  }

  saveLicenseRecord(certificateJson, lastSeenUtc) {
    const now = new Date().toISOString();
    this.state.licenseState = {
      id: 1,
      certificate_json: certificateJson,
      last_seen_utc: lastSeenUtc || now,
      updated_at: now,
    };
    this.persist();
  }

  updateLastSeenUtc(nowIso) {
    if (this.state.licenseState) {
      this.state.licenseState.last_seen_utc = nowIso;
      this.state.licenseState.updated_at = nowIso;
      this.persist();
    }
  }

  listDocumentsUpdatedSince(sinceIso, limit = 100) {
    const cleanLimit = Math.min(Math.max(Number(limit) || 100, 1), 200);
    return Object.values(this.state.localDocuments)
      .filter((r) => !sinceIso || String(r.updated_at) > String(sinceIso))
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
      .slice(0, cleanLimit)
      .map((row) => ({
        uid: row.uid,
        templateCode: row.template_code,
        title: row.title,
        departmentCode: row.department_code,
        patientName: row.patient_name,
        patientMrn: row.patient_mrn,
        patientDob: row.patient_dob,
        encounterNumber: row.encounter_number,
        status: row.status,
        formData: JSON.parse(row.form_data_json || '{}'),
        versionNumber: row.version_number,
        updatedAt: row.updated_at,
      }));
  }

  applyRemotePeerDocuments(docs, targetSyncState = 'PENDING') {
    const accepted = [];
    const conflicts = [];
    const cleanSyncState = targetSyncState === 'SYNCED' ? 'SYNCED' : 'PENDING';
    const sourceAuthor = cleanSyncState === 'SYNCED' ? 'cloud-sync@opescdms.com' : 'lan-peer@local';
    for (const d of docs || []) {
      if (!d || !d.uid || !d.templateCode) continue;
      const existing = this.state.localDocuments[d.uid];
      if (existing && existing.status === 'FINALIZED' && cleanSyncState !== 'SYNCED') {
        conflicts.push({
          uid: d.uid,
          reason: 'Local record is finalized/locked and cannot be overwritten by a LAN peer.',
        });
        continue;
      }
      if (
        existing &&
        cleanSyncState === 'SYNCED' &&
        (existing.sync_state === 'PENDING' || existing.sync_state === 'CONFLICT')
      ) {
        const reason = 'Local offline edits conflict with newer cloud revision on opescdms.com.';
        existing.sync_state = 'CONFLICT';
        existing.sync_conflict_reason = reason;
        conflicts.push({uid: d.uid, reason});
        continue;
      }
      const incomingTs = Date.parse(d.updatedAt || '');
      const existingTs = existing ? Date.parse(existing.updated_at || '') : 0;
      if (existing && Number.isFinite(existingTs) && Number.isFinite(incomingTs) && existingTs > incomingTs) {
        conflicts.push({uid: d.uid, reason: 'Local copy is newer.'});
        continue;
      }
      const now = d.updatedAt || new Date().toISOString();
      const ver = Number(d.versionNumber) || 1;
      this.state.localDocuments[d.uid] = {
        uid: d.uid,
        template_code: d.templateCode,
        title: d.title || d.templateCode,
        department_code: d.departmentCode || 'GEN',
        patient_name: d.patientName || '',
        patient_mrn: d.patientMrn || '',
        patient_dob: d.patientDob || '',
        encounter_number: d.encounterNumber || '',
        status: d.status || 'DRAFT',
        form_data_json: JSON.stringify(d.formData || {}),
        version_number: ver,
        server_version_number: cleanSyncState === 'SYNCED' ? ver : (existing ? existing.server_version_number : 0),
        sync_state: cleanSyncState,
        sync_conflict_reason: '',
        created_by_email: d.authorEmail || (existing ? existing.created_by_email : sourceAuthor),
        is_shared: d.isSharedWithMe ? 1 : (existing ? Number(existing.is_shared || 0) : 0),
        shared_by_name: d.isSharedWithMe
          ? String(d.sharedByName || '')
          : (existing ? existing.shared_by_name || '' : ''),
        shared_permission: d.isSharedWithMe
          ? String(d.sharedPermission || 'VIEW')
          : (existing ? existing.shared_permission || '' : ''),
        verification_code: String(d.verificationCode || (existing ? existing.verification_code || '' : '')),
        created_at: existing ? existing.created_at : now,
        updated_at: now,
      };
      accepted.push({uid: d.uid});
    }
    this.persist();
    return {accepted, conflicts};
  }

  upsertCatalogDelta(depts, templates) {
    const now = new Date().toISOString();
    const deptMap = new Map(this.state.departments.map((d) => [d.code, d]));
    let deptCount = 0;
    let tplCount = 0;
    for (const d of depts || []) {
      if (!d || !d.code) continue;
      deptMap.set(d.code, {
        code: d.code,
        name: d.name || d.code,
        description: d.description || '',
        floor_wing: d.floorWing || '',
        sort_order: d.sortOrder || 0,
      });
      deptCount += 1;
    }
    this.state.departments = Array.from(deptMap.values());
    for (const t of templates || []) {
      if (!t || !t.code) continue;
      this.state.templates[t.code] = {
        code: t.code,
        title: t.title || t.code,
        department_code: t.departmentCode || 'GEN',
        document_type: t.documentType || 'FORM',
        category: t.category || '',
        current_version: t.currentVersion || '1.0',
        status: t.status || 'ACTIVE',
        page_size: t.pageSize || 'A4',
        orientation: t.orientation || 'PORTRAIT',
        description: t.description || '',
        retention_years: t.retentionYears || 7,
        requires_cosign: t.requiresCosign ? 1 : 0,
        schema_json: JSON.stringify(t.schemaJson || {}),
        updated_at: t.updatedAt || now,
      };
      tplCount += 1;
    }
    this.persist();
    return {departments: deptCount, templates: tplCount};
  }

  close() {
    try {
      this.persist();
    } catch {
      // ignore on exit
    }
  }
}

class LocalOpesDatabase {
  constructor(userDataDir, appRoot, options = {}) {
    fs.mkdirSync(userDataDir, {recursive: true});
    this.userDataDir = userDataDir;
    this.appRoot = appRoot;
    this.sealKey = resolveOrCreateSealKey(userDataDir, options.safeStorage || null);
    this.fallback = null;
    this.bundledCodes = new Set();

    if (BetterSqlite3) {
      try {
        this.dbPath = path.join(userDataDir, 'opes-cdms-local.db');
        this.db = this.openVerifiedSqlite(this.dbPath);
        this.storageEngine = 'SQLite (WAL)';
        this.initSchema();
        this.seedIfEmpty(false);
        this.ensureInstallTimestamp();
        return;
      } catch (err) {
        sqliteLoadError = err && err.message ? err.message : String(err);
        if (this.db) {
          try {
            this.db.close();
          } catch {
            // ignore cleanup errors
          }
          this.db = null;
        }
      }
    }

    this.fallback = new JsonFallbackStore(userDataDir, appRoot, options);
    this.dbPath = this.fallback.dbPath;
    this.storageEngine = this.fallback.storageEngine;
    this.ensureInstallTimestamp();
  }

  applySqlitePragmas(conn) {
    conn.pragma('journal_mode = WAL');
    conn.pragma('synchronous = FULL');
    conn.pragma('busy_timeout = 5000');
    conn.pragma('foreign_keys = ON');
  }

  hardenFilePermissions(filePath) {
    if (process.platform === 'win32' || !filePath || !fs.existsSync(filePath)) return;
    try {
      fs.chmodSync(filePath, 0o600);
    } catch {
      // Ignore on filesystems without POSIX permissions
    }
  }

  openVerifiedSqlite(dbPath) {
    const bakPath = `${dbPath}.bak`;
    let conn = null;
    try {
      conn = new BetterSqlite3(dbPath);
      this.applySqlitePragmas(conn);
      const check = String(conn.pragma('quick_check(1)', {simple: true}) || '').toLowerCase();
      if (check === 'ok') {
        this.hardenFilePermissions(dbPath);
        return conn;
      }
      conn.close();
      conn = null;
      throw new Error(`SQLite quick_check returned: ${check || 'empty'}`);
    } catch (primaryErr) {
      if (conn) {
        try {
          conn.close();
        } catch {
          // ignore
        }
      }
      const restoreFromBuffer = (buf) => {
        if (fs.existsSync(dbPath)) {
          try {
            fs.renameSync(dbPath, `${dbPath}.corrupt-${Date.now()}`);
          } catch {
            // Ignore quarantine rename error
          }
        }
        for (const suffix of ['-wal', '-shm']) {
          try {
            if (fs.existsSync(`${dbPath}${suffix}`)) fs.unlinkSync(`${dbPath}${suffix}`);
          } catch {
            // ignore stale journal cleanup
          }
        }
        fs.writeFileSync(dbPath, buf, {mode: 0o600});
        this.hardenFilePermissions(dbPath);
        const recovered = new BetterSqlite3(dbPath);
        this.applySqlitePragmas(recovered);
        return recovered;
      };

      if (fs.existsSync(bakPath) && verifyBackupHmac(bakPath, this.sealKey)) {
        let bakConn = null;
        try {
          bakConn = new BetterSqlite3(bakPath, {readonly: true});
          const bakCheck = String(bakConn.pragma('quick_check(1)', {simple: true}) || '').toLowerCase();
          bakConn.close();
          bakConn = null;
          if (bakCheck === 'ok') {
            return restoreFromBuffer(fs.readFileSync(bakPath));
          }
        } catch {
          if (bakConn) {
            try {
              bakConn.close();
            } catch {
              // ignore
            }
          }
        }
      }

      const decBuf = readEncryptedBackup(bakPath, this.sealKey);
      if (decBuf) {
        let tmpConn = null;
        const tmpVerifyPath = `${dbPath}.recover-verify`;
        try {
          fs.writeFileSync(tmpVerifyPath, decBuf, {mode: 0o600});
          tmpConn = new BetterSqlite3(tmpVerifyPath, {readonly: true});
          const encCheck = String(tmpConn.pragma('quick_check(1)', {simple: true}) || '').toLowerCase();
          tmpConn.close();
          tmpConn = null;
          if (encCheck === 'ok') {
            const recovered = restoreFromBuffer(decBuf);
            try {
              fs.unlinkSync(tmpVerifyPath);
            } catch {
              // ignore
            }
            return recovered;
          }
        } catch {
          if (tmpConn) {
            try {
              tmpConn.close();
            } catch {
              // ignore
            }
          }
          try {
            if (fs.existsSync(tmpVerifyPath)) fs.unlinkSync(tmpVerifyPath);
          } catch {
            // ignore
          }
        }
      }
      throw primaryErr;
    }
  }

  ensureInstallTimestamp() {
    const ob = this.getOnboardingState();
    if (!ob.installedAt) {
      const next = {
        ...ob,
        installedAt: new Date().toISOString(),
        lanPairingCode: ob.lanPairingCode || String(crypto.randomInt(100000, 999999)),
        lanClusterKey: ob.lanClusterKey || crypto.randomBytes(16).toString('hex').toUpperCase(),
      };
      this.setMeta('onboarding_state', JSON.stringify(next));
    }
  }

  initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS departments (
        code TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        floor_wing TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS templates (
        code TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        department_code TEXT NOT NULL,
        document_type TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT '',
        current_version TEXT NOT NULL DEFAULT '1.0',
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        page_size TEXT NOT NULL DEFAULT 'A4',
        orientation TEXT NOT NULL DEFAULT 'PORTRAIT',
        description TEXT NOT NULL DEFAULT '',
        retention_years INTEGER NOT NULL DEFAULT 7,
        requires_cosign INTEGER NOT NULL DEFAULT 0,
        is_custom INTEGER NOT NULL DEFAULT 0,
        schema_json TEXT NOT NULL DEFAULT '{}',
        updated_at TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX IF NOT EXISTS idx_tpl_dept ON templates(department_code);
      CREATE INDEX IF NOT EXISTS idx_tpl_title ON templates(title);

      CREATE TABLE IF NOT EXISTS local_documents (
        uid TEXT PRIMARY KEY,
        template_code TEXT NOT NULL,
        title TEXT NOT NULL,
        department_code TEXT NOT NULL,
        patient_name TEXT NOT NULL DEFAULT '',
        patient_mrn TEXT NOT NULL DEFAULT '',
        patient_dob TEXT NOT NULL DEFAULT '',
        encounter_number TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'DRAFT',
        form_data_json TEXT NOT NULL DEFAULT '{}',
        version_number INTEGER NOT NULL DEFAULT 1,
        server_version_number INTEGER NOT NULL DEFAULT 0,
        sync_state TEXT NOT NULL DEFAULT 'PENDING',
        sync_conflict_reason TEXT NOT NULL DEFAULT '',
        created_by_email TEXT NOT NULL DEFAULT '',
        doc_sha256 TEXT NOT NULL DEFAULT '',
        doc_signature_b64 TEXT NOT NULL DEFAULT '',
        signer_key_id TEXT NOT NULL DEFAULT '',
        signed_at TEXT NOT NULL DEFAULT '',
        is_shared INTEGER NOT NULL DEFAULT 0,
        shared_by_name TEXT NOT NULL DEFAULT '',
        shared_permission TEXT NOT NULL DEFAULT '',
        verification_code TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_docs_sync ON local_documents(sync_state);

      CREATE TABLE IF NOT EXISTS local_staff (
        staff_id TEXT PRIMARY KEY,
        username TEXT NOT NULL DEFAULT '',
        full_name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'PHYSICIAN',
        pin_hash TEXT NOT NULL,
        pin_salt TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_login_at TEXT
      );

      CREATE TABLE IF NOT EXISTS shared_folder_items (
        id TEXT PRIMARY KEY,
        filename TEXT NOT NULL,
        stored_name TEXT NOT NULL DEFAULT '',
        mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
        size_bytes INTEGER NOT NULL DEFAULT 0,
        sha256 TEXT NOT NULL DEFAULT '',
        from_actor TEXT NOT NULL DEFAULT '',
        from_role TEXT NOT NULL DEFAULT '',
        target_desk TEXT NOT NULL DEFAULT 'PRINTING_HOUSE',
        to_username TEXT NOT NULL DEFAULT '',
        purpose TEXT NOT NULL DEFAULT 'FOR_PRINTING',
        instruction_type TEXT NOT NULL DEFAULT 'FOR_PRINTING',
        priority TEXT NOT NULL DEFAULT 'NORMAL',
        copies INTEGER NOT NULL DEFAULT 1,
        paper_size TEXT NOT NULL DEFAULT 'A4',
        return_to_actor TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'OPEN',
        note TEXT NOT NULL DEFAULT '',
        linked_doc_uid TEXT NOT NULL DEFAULT '',
        comments_json TEXT NOT NULL DEFAULT '[]',
        completed_at TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_shared_desk ON shared_folder_items(target_desk);

      CREATE TABLE IF NOT EXISTS audit_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action TEXT NOT NULL,
        actor_email TEXT NOT NULL,
        details_json TEXT NOT NULL DEFAULT '{}',
        prev_hash TEXT NOT NULL,
        entry_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS license_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        certificate_json TEXT NOT NULL,
        last_seen_utc TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    // Safe forward migrations for existing v1.0.1-v1.0.4 SQLite installs
    const safeAlter = (sqlStmt) => {
      try {
        this.db.exec(sqlStmt);
      } catch {
        // Column already exists
      }
    };
    safeAlter("ALTER TABLE templates ADD COLUMN is_custom INTEGER NOT NULL DEFAULT 0");
    safeAlter("ALTER TABLE local_documents ADD COLUMN sync_conflict_reason TEXT NOT NULL DEFAULT ''");
    safeAlter("ALTER TABLE local_documents ADD COLUMN doc_sha256 TEXT NOT NULL DEFAULT ''");
    safeAlter("ALTER TABLE local_documents ADD COLUMN doc_signature_b64 TEXT NOT NULL DEFAULT ''");
    safeAlter("ALTER TABLE local_documents ADD COLUMN signer_key_id TEXT NOT NULL DEFAULT ''");
    safeAlter("ALTER TABLE local_documents ADD COLUMN signed_at TEXT NOT NULL DEFAULT ''");
    safeAlter("ALTER TABLE local_documents ADD COLUMN is_shared INTEGER NOT NULL DEFAULT 0");
    safeAlter("ALTER TABLE local_documents ADD COLUMN shared_by_name TEXT NOT NULL DEFAULT ''");
    safeAlter("ALTER TABLE local_documents ADD COLUMN shared_permission TEXT NOT NULL DEFAULT ''");
    safeAlter("ALTER TABLE local_documents ADD COLUMN verification_code TEXT NOT NULL DEFAULT ''");
    safeAlter("ALTER TABLE local_staff ADD COLUMN username TEXT NOT NULL DEFAULT ''");
    safeAlter("ALTER TABLE shared_folder_items ADD COLUMN to_username TEXT NOT NULL DEFAULT ''");
    safeAlter("ALTER TABLE shared_folder_items ADD COLUMN instruction_type TEXT NOT NULL DEFAULT 'FOR_PRINTING'");
    safeAlter("ALTER TABLE shared_folder_items ADD COLUMN priority TEXT NOT NULL DEFAULT 'NORMAL'");
    safeAlter("ALTER TABLE shared_folder_items ADD COLUMN copies INTEGER NOT NULL DEFAULT 1");
    safeAlter("ALTER TABLE shared_folder_items ADD COLUMN paper_size TEXT NOT NULL DEFAULT 'A4'");
    safeAlter("ALTER TABLE shared_folder_items ADD COLUMN return_to_actor TEXT NOT NULL DEFAULT ''");
    safeAlter("ALTER TABLE shared_folder_items ADD COLUMN completed_at TEXT NOT NULL DEFAULT ''");
  }

  seedIfEmpty(force = false) {
    if (this.fallback) return this.fallback.seedIfEmpty(force);

    const countRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM templates').get();
    const deptRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM departments').get();
    const loaded = readSeedPayload(this.appRoot);
    if (!loaded) {
      return {seeded: false, templates: countRow ? countRow.cnt : 0, departments: deptRow ? deptRow.cnt : 0};
    }
    this.bundledCodes = new Set((loaded.payload.templates || []).map((t) => String(t.code || '').toUpperCase()));

    if (!force && countRow && countRow.cnt >= 100 && deptRow && deptRow.cnt > 0) {
      const targetExportedAt = String(loaded.payload.exportedAt || '');
      const currentExportedAt = String(this.getMeta('seed_exported_at') || '');
      const shouldSyncSchemas = Boolean(targetExportedAt && currentExportedAt !== targetExportedAt);

      const upsertDept = this.db.prepare(`
        INSERT OR REPLACE INTO departments (code, name, description, floor_wing, sort_order)
        VALUES (?, ?, ?, ?, ?)
      `);
      const insertMissing = this.db.prepare(`
        INSERT OR IGNORE INTO templates (
          code, title, department_code, document_type, category, current_version,
          status, page_size, orientation, description, retention_years, requires_cosign,
          is_custom, schema_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `);
      const updateBundled = this.db.prepare(`
        UPDATE templates SET
          title = ?, department_code = ?, document_type = ?, category = ?, current_version = ?,
          status = ?, page_size = ?, orientation = ?, description = ?, retention_years = ?,
          requires_cosign = ?, schema_json = ?, updated_at = ?
        WHERE code = ? AND COALESCE(is_custom, 0) = 0
      `);
      const nowMerge = new Date().toISOString();
      let added = 0;
      let updated = 0;
      const mergeTx = this.db.transaction(() => {
        if (shouldSyncSchemas && Array.isArray(loaded.payload.departments)) {
          for (const d of loaded.payload.departments) {
            upsertDept.run(d.code, d.name, d.description || '', d.floorWing || '', d.sortOrder || 0);
          }
        }
        for (const t of loaded.payload.templates || []) {
          const schemaStr = JSON.stringify(t.schemaJson || {});
          const info = insertMissing.run(
            t.code,
            t.title,
            t.departmentCode,
            t.documentType || 'FORM',
            t.category || '',
            t.currentVersion || '1.0',
            t.status || 'ACTIVE',
            t.pageSize || 'A4',
            t.orientation || 'PORTRAIT',
            t.description || '',
            t.retentionYears || 7,
            t.requiresCosign ? 1 : 0,
            schemaStr,
            nowMerge,
          );
          if (info && info.changes > 0) {
            added++;
          } else if (shouldSyncSchemas) {
            const upInfo = updateBundled.run(
              t.title,
              t.departmentCode,
              t.documentType || 'FORM',
              t.category || '',
              t.currentVersion || '1.0',
              t.status || 'ACTIVE',
              t.pageSize || 'A4',
              t.orientation || 'PORTRAIT',
              t.description || '',
              t.retentionYears || 7,
              t.requiresCosign ? 1 : 0,
              schemaStr,
              nowMerge,
              t.code,
            );
            if (upInfo && upInfo.changes > 0) updated++;
          }
        }
        if (added > 0 || updated > 0 || shouldSyncSchemas) {
          this.setMeta('seed_exported_at', targetExportedAt || nowMerge);
          this.appendAudit('LOCAL_DB_SEED_MERGED', 'system@local', {added, updated, exportedAt: targetExportedAt});
        }
      });
      mergeTx();
      const updatedCnt = this.db.prepare('SELECT COUNT(*) AS cnt FROM templates').get().cnt;
      const updatedDepts = this.db.prepare('SELECT COUNT(*) AS cnt FROM departments').get().cnt;
      return {seeded: added > 0 || updated > 0, templates: updatedCnt, departments: updatedDepts};
    }

    const {payload} = loaded;
    const now = new Date().toISOString();

    const insertDept = this.db.prepare(`
      INSERT OR REPLACE INTO departments (code, name, description, floor_wing, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertTpl = this.db.prepare(`
      INSERT OR REPLACE INTO templates (
        code, title, department_code, document_type, category, current_version,
        status, page_size, orientation, description, retention_years, requires_cosign,
        schema_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const tx = this.db.transaction(() => {
      for (const d of payload.departments || []) {
        insertDept.run(d.code, d.name, d.description || '', d.floorWing || '', d.sortOrder || 0);
      }
      for (const t of payload.templates || []) {
        insertTpl.run(
          t.code,
          t.title,
          t.departmentCode,
          t.documentType || 'FORM',
          t.category || '',
          t.currentVersion || '1.0',
          t.status || 'ACTIVE',
          t.pageSize || 'A4',
          t.orientation || 'PORTRAIT',
          t.description || '',
          t.retentionYears || 7,
          t.requiresCosign ? 1 : 0,
          JSON.stringify(t.schemaJson || {}),
          now,
        );
      }
      this.setMeta('seed_exported_at', payload.exportedAt || now);
      this.appendAudit('LOCAL_DB_SEEDED', 'system@local', {
        templates: (payload.templates || []).length,
        departments: (payload.departments || []).length,
        engine: this.storageEngine,
      });
    });

    tx();
    return {
      seeded: true,
      templates: (payload.templates || []).length,
      departments: (payload.departments || []).length,
    };
  }

  reseedFromBundle() {
    return this.seedIfEmpty(true);
  }

  getMeta(key) {
    if (this.fallback) return this.fallback.getMeta(key);
    const row = this.db.prepare('SELECT value FROM app_meta WHERE key = ?').get(key);
    return row ? row.value : null;
  }

  setMeta(key, value) {
    if (this.fallback) return this.fallback.setMeta(key, value);
    this.db
      .prepare(
        'INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
      )
      .run(key, String(value), new Date().toISOString());
  }

  getTrustedPeerKeys() {
    try {
      const raw = this.getMeta('lan_trusted_peers');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  setTrustedPeerKey(peerKey, clusterKey) {
    const map = this.getTrustedPeerKeys();
    map[String(peerKey)] = String(clusterKey);
    this.setMeta('lan_trusted_peers', JSON.stringify(map));
  }

  getStats() {
    if (this.fallback) return this.fallback.getStats();
    const templates = this.db.prepare('SELECT COUNT(*) AS cnt FROM templates').get().cnt;
    const departments = this.db.prepare('SELECT COUNT(*) AS cnt FROM departments').get().cnt;
    const documents = this.db.prepare('SELECT COUNT(*) AS cnt FROM local_documents').get().cnt;
    const pendingSync = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM local_documents WHERE sync_state = 'PENDING'")
      .get().cnt;
    const staffCount = this.db.prepare('SELECT COUNT(*) AS cnt FROM local_staff').get().cnt;
    const sharedCount = this.db.prepare('SELECT COUNT(*) AS cnt FROM shared_folder_items').get().cnt;
    const sharedPendingPrint = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM shared_folder_items WHERE purpose = 'FOR_PRINTING' AND status != 'PRINTED'")
      .get().cnt;
    const auditCount = this.db.prepare('SELECT COUNT(*) AS cnt FROM audit_events').get().cnt;
    return {
      templates,
      departments,
      documents,
      pendingSync,
      staffCount,
      sharedCount,
      sharedPendingPrint,
      auditCount,
      dbPath: this.dbPath,
      storageEngine: this.storageEngine,
    };
  }

  listDepartments() {
    if (this.fallback) return this.fallback.listDepartments();
    return this.db
      .prepare(`
        SELECT d.*, COALESCE(t.cnt, 0) AS template_count
        FROM departments d
        LEFT JOIN (
          SELECT department_code, COUNT(*) AS cnt FROM templates GROUP BY department_code
        ) t ON t.department_code = d.code
        ORDER BY d.sort_order, d.code
      `)
      .all();
  }

  searchTemplates(query = '', departmentCode = '', limit = 100, offset = 0, documentType = '') {
    if (this.fallback) return this.fallback.searchTemplates(query, departmentCode, limit, offset, documentType);
    const cleanLimit = Math.min(Math.max(Number(limit) || 100, 1), 300);
    const cleanOffset = Math.max(Number(offset) || 0, 0);
    const qText = String(query || '').trim();
    const dType = String(documentType || '').trim().toUpperCase();
    const q = `%${qText}%`;

    const where = [];
    const params = [];
    if (departmentCode) {
      where.push('department_code = ?');
      params.push(departmentCode);
    }
    if (dType) {
      where.push('UPPER(document_type) = ?');
      params.push(dType);
    }
    if (qText) {
      where.push('(title LIKE ? OR code LIKE ? OR category LIKE ? OR department_code LIKE ? OR document_type LIKE ?)');
      params.push(q, q, q, q, q);
    }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const orderSql = qText ? 'ORDER BY title' : 'ORDER BY department_code, title';

    const total = this.db.prepare(`SELECT COUNT(*) AS cnt FROM templates ${whereSql}`).get(...params).cnt;
    const items = this.db
      .prepare(
        `SELECT code, title, department_code, document_type, category, current_version, page_size, orientation, description FROM templates ${whereSql} ${orderSql} LIMIT ? OFFSET ?`,
      )
      .all(...params, cleanLimit, cleanOffset);

    return {items, total, offset: cleanOffset, limit: cleanLimit};
  }

  getReportsAnalytics() {
    if (this.fallback) return this.fallback.getReportsAnalytics();
    const typeRows = this.db
      .prepare('SELECT UPPER(document_type) AS dt, COUNT(*) AS cnt FROM templates GROUP BY UPPER(document_type)')
      .all();
    const docTypeCounts = {};
    for (const r of typeRows) docTypeCounts[r.dt || 'FORM'] = r.cnt;

    const statusRows = this.db
      .prepare('SELECT UPPER(status) AS st, COUNT(*) AS cnt FROM local_documents GROUP BY UPPER(status)')
      .all();
    const localByStatus = {DRAFT: 0, IN_REVIEW: 0, FINALIZED: 0};
    for (const r of statusRows) localByStatus[r.st || 'DRAFT'] = r.cnt;

    const deptRows = this.db
      .prepare('SELECT department_code AS dc, COUNT(*) AS cnt FROM local_documents GROUP BY department_code')
      .all();
    const localByDepartment = {};
    for (const r of deptRows) localByDepartment[r.dc || 'GEN'] = r.cnt;

    const sharedTotal = this.db.prepare('SELECT COUNT(*) AS cnt FROM shared_folder_items').get().cnt;
    const forPrinting = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM shared_folder_items WHERE purpose = 'FOR_PRINTING' AND status != 'PRINTED'")
      .get().cnt;
    const forReview = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM shared_folder_items WHERE purpose = 'FOR_REVIEW' AND status != 'APPROVED'")
      .get().cnt;
    const printed = this.db.prepare("SELECT COUNT(*) AS cnt FROM shared_folder_items WHERE status = 'PRINTED'").get().cnt;

    const totalReportTemplates = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM templates WHERE UPPER(document_type) IN ('REPORT','CHART','CERTIFICATE','DISCHARGE')")
      .get().cnt;
    const reportTemplates = this.db
      .prepare(
        "SELECT code, title, department_code, UPPER(document_type) AS document_type, current_version, category FROM templates WHERE UPPER(document_type) IN ('REPORT','CHART','CERTIFICATE','DISCHARGE') ORDER BY title LIMIT 60",
      )
      .all();

    return {
      docTypeCounts,
      localByStatus,
      localByDepartment,
      sharedFolderStats: {total: sharedTotal, forPrinting, forReview, printed},
      reportTemplates,
      totalReportTemplates,
    };
  }

  getQuickLaunchTemplates(roleCode) {
    if (this.fallback) return this.fallback.getQuickLaunchTemplates(roleCode);
    const all = this.db
      .prepare(
        'SELECT code, title, department_code, document_type, category, current_version, description FROM templates ORDER BY department_code, title',
      )
      .all();
    return pickQuickLaunchTemplates(all, roleCode);
  }

  getDashboardSummary(roleCode, username = '') {
    const stats = this.getStats();
    const depts = this.listDepartments();
    const topDepartments = [...depts]
      .sort((a, b) => (b.template_count || 0) - (a.template_count || 0))
      .slice(0, 8);
    const quickForms = this.getQuickLaunchTemplates(roleCode);
    const recentDocuments = this.listLocalDocuments(8);
    const allShared = this.listSharedFolderItems();
    const recentShared = allShared.slice(0, 5);
    const roleUp = String(roleCode || '').toUpperCase();
    const userLow = String(username || '').trim().toLowerCase().replace(/^@+/, '');
    const doneStatuses = new Set(['PRINTED', 'PRINTED_DELIVERED', 'RETURNED', 'APPROVED', 'ARCHIVED']);
    const assignedToDesk = allShared.filter((item) => {
      if (doneStatuses.has(item.status)) return false;
      const toUser = String(item.to_username || '').toLowerCase();
      if (userLow && toUser === userLow) return true;
      if (roleUp && (item.target_desk === roleUp || item.target_desk === 'ALL_DEPARTMENTS')) return true;
      return false;
    });
    return {
      stats,
      roleCode: roleUp,
      topDepartments,
      quickForms,
      recentDocuments,
      recentShared,
      assignedToDeskCount: assignedToDesk.length,
    };
  }

  getTemplate(code) {
    if (this.fallback) return this.fallback.getTemplate(code);
    const row = this.db.prepare('SELECT * FROM templates WHERE code = ?').get(String(code || ''));
    if (!row) return null;
    return {...row, schemaJson: JSON.parse(row.schema_json || '{}')};
  }

  isBundledTemplate(code) {
    if (this.fallback) return this.fallback.isBundledTemplate(code);
    return this.bundledCodes.has(String(code || '').trim().toUpperCase());
  }

  listCustomTemplates() {
    if (this.fallback) return this.fallback.listCustomTemplates();
    return this.db
      .prepare('SELECT * FROM templates WHERE is_custom = 1 ORDER BY updated_at DESC LIMIT 200')
      .all()
      .map((row) => ({...row, schemaJson: JSON.parse(row.schema_json || '{}')}));
  }

  mergeRemoteCustomTemplates(templates) {
    if (this.fallback) return this.fallback.mergeRemoteCustomTemplates(templates);
    let accepted = 0;
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO templates (
        code, title, department_code, document_type, category, current_version,
        status, page_size, orientation, description, retention_years, requires_cosign,
        is_custom, schema_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    const tx = this.db.transaction(() => {
      for (const t of templates || []) {
        if (!t || !t.code || !t.title) continue;
        const key = String(t.code).trim().toUpperCase();
        if (this.bundledCodes.has(key) && Number(t.is_custom) !== 1) continue;
        const existing = this.db.prepare('SELECT updated_at FROM templates WHERE code = ?').get(key);
        const inTs = Date.parse(t.updated_at || t.updatedAt || '');
        const exTs = existing ? Date.parse(existing.updated_at || '') : 0;
        if (existing && Number.isFinite(exTs) && Number.isFinite(inTs) && exTs >= inTs) continue;
        stmt.run(
          key,
          String(t.title),
          String(t.department_code || t.departmentCode || 'FIN').toUpperCase(),
          String(t.document_type || t.documentType || 'FORM').toUpperCase(),
          String(t.category || 'Custom Studio'),
          String(t.current_version || t.currentVersion || '1.0'),
          String(t.status || 'ACTIVE').toUpperCase(),
          String(t.page_size || t.pageSize || 'A4'),
          String(t.orientation || 'PORTRAIT').toUpperCase() === 'LANDSCAPE' ? 'LANDSCAPE' : 'PORTRAIT',
          String(t.description || ''),
          Math.max(1, Math.min(100, Number(t.retention_years || t.retentionYears) || 7)),
          t.requires_cosign || t.requiresCosign ? 1 : 0,
          typeof t.schema_json === 'string' ? t.schema_json : JSON.stringify(t.schemaJson || {sections: []}),
          t.updated_at || t.updatedAt || new Date().toISOString(),
        );
        accepted++;
      }
    });
    tx();
    return {accepted};
  }

  upsertLocalTemplate(tpl, actor = 'offline@local') {
    if (this.fallback) return this.fallback.upsertLocalTemplate(tpl, actor);
    const cleanCode = String(tpl.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-');
    if (!cleanCode || cleanCode.length < 3) throw new Error('Template code must be at least 3 characters (letters, numbers, hyphen).');
    const cleanTitle = String(tpl.title || '').trim();
    if (!cleanTitle) throw new Error('Template title is required.');
    const now = new Date().toISOString();
    const pageSize = String(tpl.pageSize || 'A4');
    const orientation = String(tpl.orientation || 'PORTRAIT').toUpperCase() === 'LANDSCAPE' ? 'LANDSCAPE' : 'PORTRAIT';
    const schemaJson = JSON.stringify(tpl.schemaJson || {sections: []});
    this.db
      .prepare(`
        INSERT OR REPLACE INTO templates (
          code, title, department_code, document_type, category, current_version,
          status, page_size, orientation, description, retention_years, requires_cosign,
          is_custom, schema_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `)
      .run(
        cleanCode,
        cleanTitle,
        String(tpl.departmentCode || 'FIN').toUpperCase(),
        String(tpl.documentType || 'FORM').toUpperCase(),
        String(tpl.category || 'Custom Studio').trim(),
        String(tpl.currentVersion || '1.0').trim(),
        String(tpl.status || 'ACTIVE').toUpperCase(),
        pageSize,
        orientation,
        String(tpl.description || '').trim(),
        Math.max(1, Math.min(100, Number(tpl.retentionYears) || 7)),
        tpl.requiresCosign ? 1 : 0,
        schemaJson,
        now,
      );
    this.appendAudit('TEMPLATE_SAVED_STUDIO', String(actor || 'offline@local'), {
      code: cleanCode,
      title: cleanTitle,
      pageSize,
    });
    return this.getTemplate(cleanCode);
  }

  deleteLocalTemplate(code, actor = 'offline@local') {
    if (this.fallback) return this.fallback.deleteLocalTemplate(code, actor);
    const key = String(code || '').trim().toUpperCase();
    const row = this.db.prepare('SELECT is_custom FROM templates WHERE code = ?').get(key);
    if (!row) return {deleted: false};
    if (this.bundledCodes.has(key) && Number(row.is_custom) !== 1) {
      throw new Error('Bundled master templates cannot be deleted. Clone it to create a custom template instead.');
    }
    const info = this.db.prepare('DELETE FROM templates WHERE code = ?').run(key);
    if (info.changes > 0) {
      this.appendAudit('TEMPLATE_DELETED_STUDIO', String(actor || 'offline@local'), {code: key});
      return {deleted: true};
    }
    return {deleted: false};
  }

  listLocalStaff() {
    if (this.fallback) return this.fallback.listLocalStaff();
    return this.db
      .prepare('SELECT staff_id, username, full_name, role, created_at, last_login_at FROM local_staff ORDER BY staff_id')
      .all();
  }

  listRemoteStaffDirectory() {
    try {
      const raw = this.getMeta('lan_staff_directory');
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  mergeRemoteStaffDirectory(list) {
    const map = new Map();
    for (const s of this.listRemoteStaffDirectory()) {
      if (s && s.username) map.set(String(s.username).toLowerCase(), s);
    }
    let added = 0;
    for (const s of list || []) {
      const u = String((s && (s.username || s.staff_id)) || '').trim().toLowerCase().replace(/^@+/, '');
      if (!u) continue;
      if (!map.has(u)) added++;
      map.set(u, {
        username: u,
        full_name: String(s.full_name || s.fullName || u).slice(0, 100),
        role: String(s.role || 'STAFF').slice(0, 40),
        remote: true,
      });
    }
    this.setMeta('lan_staff_directory', JSON.stringify(Array.from(map.values()).slice(0, 200)));
    return {added, total: map.size};
  }

  listCombinedStaffDirectory() {
    const local = this.listLocalStaff().map((s) => ({
      username: s.username || s.staff_id,
      full_name: s.full_name,
      role: s.role,
      remote: false,
    }));
    const seen = new Set(local.map((s) => String(s.username).toLowerCase()));
    const remote = this.listRemoteStaffDirectory().filter((s) => !seen.has(String(s.username).toLowerCase()));
    return [...local, ...remote];
  }

  upsertLocalStaff({staffId, username, fullName, role, pin}) {
    if (this.fallback) return this.fallback.upsertLocalStaff({staffId, username, fullName, role, pin});
    const id = String(staffId || username || '').trim().toLowerCase().replace(/^@+/, '');
    if (!id || id.length < 2) throw new Error('Username, Staff ID, or email must be at least 2 characters.');
    const cleanUser = String(username || id).trim().toLowerCase().replace(/^@+/, '');
    const cleanPin = String(pin || '').trim();
    if (cleanPin.length < 4) throw new Error('Local PIN must be at least 4 characters.');
    const now = new Date().toISOString();
    const {salt, hash} = hashPinSecret(cleanPin);
    const cleanName = String(fullName || staffId || username).trim();
    const cleanRole = String(role || 'PHYSICIAN').trim();
    this.db
      .prepare(
        `INSERT INTO local_staff (staff_id, username, full_name, role, pin_hash, pin_salt, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(staff_id) DO UPDATE SET
           username = excluded.username,
           full_name = excluded.full_name,
           role = excluded.role,
           pin_hash = excluded.pin_hash,
           pin_salt = excluded.pin_salt`,
      )
      .run(id, cleanUser, cleanName, cleanRole, hash, salt, now);
    this.appendAudit('LOCAL_STAFF_PIN_SET', id, {fullName: cleanName, role: cleanRole});
    return {staffId: id, username: cleanUser, fullName: cleanName, role: cleanRole};
  }

  resetLocalStaffPin(staffId, newPin, actor = 'admin@local') {
    if (this.fallback) return this.fallback.resetLocalStaffPin(staffId, newPin, actor);
    const id = String(staffId || '').trim().toLowerCase().replace(/^@+/, '');
    const row = this.db
      .prepare('SELECT staff_id, username FROM local_staff WHERE staff_id = ? OR LOWER(username) = ? LIMIT 1')
      .get(id, id);
    if (!row) throw new Error('Staff account not found.');
    const cleanPin = String(newPin || '').trim();
    if (cleanPin.length < 4) throw new Error('New PIN must be at least 4 characters.');
    const {salt, hash} = hashPinSecret(cleanPin);
    this.db.prepare('UPDATE local_staff SET pin_hash = ?, pin_salt = ? WHERE staff_id = ?').run(hash, salt, row.staff_id);
    if (this._pinFailures) this._pinFailures.delete(row.staff_id);
    this.appendAudit('LOCAL_STAFF_PIN_RESET', String(actor || 'admin@local'), {target: row.staff_id});
    return {staffId: row.staff_id, username: row.username || row.staff_id, updated: true};
  }

  changeOwnStaffPin(staffId, oldPin, newPin) {
    if (this.fallback) return this.fallback.changeOwnStaffPin(staffId, oldPin, newPin);
    const id = String(staffId || '').trim().toLowerCase().replace(/^@+/, '');
    const row = this.db
      .prepare('SELECT * FROM local_staff WHERE staff_id = ? OR LOWER(username) = ? LIMIT 1')
      .get(id, id);
    if (!row) throw new Error('Staff account not found.');
    if (!verifyPinSecret(oldPin, row.pin_salt, row.pin_hash)) {
      throw new Error('Current PIN is incorrect.');
    }
    const cleanPin = String(newPin || '').trim();
    if (cleanPin.length < 4) throw new Error('New PIN must be at least 4 characters.');
    const {salt, hash} = hashPinSecret(cleanPin);
    this.db.prepare('UPDATE local_staff SET pin_hash = ?, pin_salt = ? WHERE staff_id = ?').run(hash, salt, row.staff_id);
    this.appendAudit('LOCAL_STAFF_PIN_CHANGED', row.staff_id, {});
    return {staffId: row.staff_id, updated: true};
  }

  deleteLocalStaff(staffId, actor = 'admin@local') {
    if (this.fallback) return this.fallback.deleteLocalStaff(staffId, actor);
    const id = String(staffId || '').trim().toLowerCase().replace(/^@+/, '');
    const row = this.db
      .prepare('SELECT staff_id FROM local_staff WHERE staff_id = ? OR LOWER(username) = ? LIMIT 1')
      .get(id, id);
    if (!row) return {deleted: false};
    this.db.prepare('DELETE FROM local_staff WHERE staff_id = ?').run(row.staff_id);
    this.appendAudit('LOCAL_STAFF_DELETED', String(actor || 'admin@local'), {target: row.staff_id});
    return {deleted: true, staffId: row.staff_id};
  }

  verifyLocalStaffPin({staffId, pin}) {
    if (this.fallback) return this.fallback.verifyLocalStaffPin({staffId, pin});
    const id = String(staffId || '').trim().toLowerCase();
    if (!this._pinFailures) this._pinFailures = new Map();
    const fail = this._pinFailures.get(id);
    if (fail && fail.count >= 5 && Date.now() - fail.lastAt < 60_000) {
      const waitSec = Math.max(1, Math.ceil((60_000 - (Date.now() - fail.lastAt)) / 1000));
      throw new Error(`Too many failed PIN attempts for this account. Please wait ${waitSec}s and try again.`);
    }
    const row = this.db
      .prepare('SELECT * FROM local_staff WHERE staff_id = ? OR LOWER(username) = ? LIMIT 1')
      .get(id, id);
    if (!row || !verifyPinSecret(pin, row.pin_salt, row.pin_hash)) {
      const prev = fail && Date.now() - fail.lastAt < 60_000 ? fail.count : 0;
      this._pinFailures.set(id, {count: prev + 1, lastAt: Date.now()});
      this.appendAudit('LOCAL_STAFF_PIN_FAILED', id || 'unknown', {attempts: prev + 1});
      return null;
    }
    this._pinFailures.delete(id);
    const now = new Date().toISOString();
    this.db.prepare('UPDATE local_staff SET last_login_at = ? WHERE staff_id = ?').run(now, row.staff_id);
    this.appendAudit('LOCAL_STAFF_SIGNED_IN', row.staff_id, {role: row.role});
    return {
      staffId: row.staff_id,
      username: row.username || row.staff_id,
      fullName: row.full_name,
      role: row.role,
    };
  }

  saveLocalDocument(doc) {
    let result;
    if (this.fallback) {
      result = this.fallback.saveLocalDocument(doc);
    } else {
      const now = new Date().toISOString();
      const uid = doc.uid || `DOC-${crypto.randomUUID()}`;
      const existing = this.db.prepare('SELECT * FROM local_documents WHERE uid = ?').get(uid);
      const nextVersion = existing ? existing.version_number + 1 : 1;
      const sha = doc.docSha256 || (existing ? existing.doc_sha256 : '') || '';
      const sig = doc.docSignatureB64 || (existing ? existing.doc_signature_b64 : '') || '';
      const keyId = doc.signerKeyId || (existing ? existing.signer_key_id : '') || '';
      const signedAt = doc.signedAt || (existing ? existing.signed_at : '') || '';
      const verificationCode = doc.verificationCode || (existing ? existing.verification_code || '' : '');

      this.db
        .prepare(
          `INSERT INTO local_documents (
            uid, template_code, title, department_code, patient_name, patient_mrn,
            patient_dob, encounter_number, status, form_data_json, version_number,
            server_version_number, sync_state, created_by_email,
            doc_sha256, doc_signature_b64, signer_key_id, signed_at,
            verification_code, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(uid) DO UPDATE SET
            patient_name = excluded.patient_name,
            patient_mrn = excluded.patient_mrn,
            patient_dob = excluded.patient_dob,
            encounter_number = excluded.encounter_number,
            status = excluded.status,
            form_data_json = excluded.form_data_json,
            version_number = excluded.version_number,
            sync_state = 'PENDING',
            sync_conflict_reason = '',
            doc_sha256 = excluded.doc_sha256,
            doc_signature_b64 = excluded.doc_signature_b64,
            signer_key_id = excluded.signer_key_id,
            signed_at = excluded.signed_at,
            verification_code = CASE WHEN excluded.verification_code != '' THEN excluded.verification_code ELSE local_documents.verification_code END,
            updated_at = excluded.updated_at`,
        )
        .run(
          uid,
          doc.templateCode,
          doc.title || doc.templateCode,
          doc.departmentCode || 'GEN',
          doc.patientName || '',
          doc.patientMrn || '',
          doc.patientDob || '',
          doc.encounterNumber || '',
          doc.status || 'DRAFT',
          JSON.stringify(doc.formData || {}),
          nextVersion,
          existing ? existing.server_version_number : 0,
          doc.createdByEmail || 'offline@local',
          sha,
          sig,
          keyId,
          signedAt,
          verificationCode,
          existing ? existing.created_at : now,
          now,
        );

      this.appendAudit('LOCAL_DOCUMENT_SAVED', doc.createdByEmail || 'offline@local', {
        uid,
        templateCode: doc.templateCode,
        versionNumber: nextVersion,
        sha256: sha ? sha.slice(0, 16) : '',
      });

      result = {uid, versionNumber: nextVersion, syncState: 'PENDING', updatedAt: now, docSha256: sha, signerKeyId: keyId};
    }

    try {
      this.recordDocumentVersion(
        result.uid,
        {
          versionNumber: result.versionNumber,
          title: doc.title || doc.templateCode,
          status: doc.status || 'DRAFT',
          patientName: doc.patientName || '',
          patientMrn: doc.patientMrn || '',
          formData: doc.formData || {},
          docSha256: result.docSha256 || '',
        },
        doc.createdByEmail || 'offline@local',
        doc.versionNote || (result.versionNumber === 1 ? 'Initial clinical record created' : `Saved revision v${result.versionNumber}`),
      );
    } catch {
      // Non-fatal version history snapshot
    }
    return result;
  }

  deleteLocalDocument(uid, actorEmail = 'offline@local') {
    if (this.fallback) return this.fallback.deleteLocalDocument(uid, actorEmail);
    const info = this.db.prepare('DELETE FROM local_documents WHERE uid = ?').run(String(uid || ''));
    if (info.changes > 0) {
      this.appendAudit('LOCAL_DOCUMENT_DELETED', actorEmail, {uid: String(uid || '')});
      return {deleted: true, uid: String(uid || '')};
    }
    return {deleted: false};
  }

  addSharedFolderItem(item) {
    if (this.fallback) return this.fallback.addSharedFolderItem(item);
    const now = new Date().toISOString();
    const id = item.id || `SHF-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
    const commentsJson = JSON.stringify(Array.isArray(item.comments) ? item.comments : []);
    const toUsername = String(item.toUsername || '').trim().toLowerCase().replace(/^@+/, '');
    const instructionType = String(item.instructionType || item.purpose || 'FOR_PRINTING');
    const priority = String(item.priority || 'NORMAL').toUpperCase();
    const copies = Math.min(Math.max(Number(item.copies) || 1, 1), 500);
    const paperSize = String(item.paperSize || 'A4');
    const returnToActor = String(item.returnToActor || item.fromActor || '').trim().toLowerCase().replace(/^@+/, '');
    const completedAt = String(item.completedAt || '');
    this.db
      .prepare(
        `INSERT OR REPLACE INTO shared_folder_items (
          id, filename, stored_name, mime_type, size_bytes, sha256,
          from_actor, from_role, target_desk, to_username, purpose,
          instruction_type, priority, copies, paper_size, return_to_actor,
          status, note, linked_doc_uid, comments_json, completed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        String(item.filename || 'document.pdf').slice(0, 180),
        String(item.storedName || ''),
        String(item.mimeType || 'application/octet-stream'),
        Number(item.sizeBytes || 0),
        String(item.sha256 || ''),
        String(item.fromActor || 'offline@local'),
        String(item.fromRole || 'STAFF'),
        String(item.targetDesk || 'PRINTING_HOUSE'),
        toUsername,
        String(item.purpose || 'FOR_PRINTING'),
        instructionType,
        priority,
        copies,
        paperSize,
        returnToActor,
        String(item.status || 'OPEN'),
        String(item.note || '').slice(0, 600),
        String(item.linkedDocUid || ''),
        commentsJson,
        completedAt,
        item.createdAt || now,
        now,
      );
    this.appendAudit('SHARED_FOLDER_ADDED', String(item.fromActor || 'offline@local'), {
      id,
      filename: String(item.filename || ''),
      targetDesk: String(item.targetDesk || 'PRINTING_HOUSE'),
      toUsername,
      instructionType,
      purpose: String(item.purpose || 'FOR_PRINTING'),
    });
    return this.getSharedFolderItem(id);
  }

  mergeRemoteSharedFolderItem(item) {
    if (this.fallback) return this.fallback.mergeRemoteSharedFolderItem(item);
    if (!item || !item.id || !item.filename) return null;
    const existing = this.getSharedFolderItem(item.id);
    if (!existing) {
      return this.addSharedFolderItem({
        ...item,
        storedName: item.verifiedStoredName || '',
      });
    }
    const STATUS_RANK = {OPEN: 1, IN_REVIEW: 2, APPROVED: 3, PRINTED: 4, RETURNED: 5, PRINTED_DELIVERED: 5, ARCHIVED: 6};
    const existingComments = Array.isArray(existing.comments) ? existing.comments : [];
    const incomingComments = Array.isArray(item.comments) ? item.comments : [];
    const seen = new Set(existingComments.map((c) => `${c.at}|${c.actor}|${c.text}`));
    const mergedComments = [...existingComments];
    for (const c of incomingComments) {
      const k = `${c.at}|${c.actor}|${c.text}`;
      if (!seen.has(k)) {
        seen.add(k);
        mergedComments.push(c);
      }
    }
    mergedComments.sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
    const exRank = STATUS_RANK[existing.status] || 0;
    const inRank = STATUS_RANK[item.status] || 0;
    const mergedStatus = inRank > exRank ? item.status : existing.status;
    const storedName = item.verifiedStoredName ? String(item.verifiedStoredName) : existing.stored_name;
    const sha256 = item.verifiedStoredName && item.sha256 ? String(item.sha256) : existing.sha256;
    const sizeBytes = item.verifiedStoredName && item.sizeBytes ? Number(item.sizeBytes) : existing.size_bytes;
    const note = existing.note || String(item.note || '').slice(0, 600);
    const toUsername = existing.to_username || String(item.toUsername || '').trim().toLowerCase().replace(/^@+/, '');
    const instructionType = existing.instruction_type || String(item.instructionType || 'FOR_PRINTING');
    const priority = existing.priority || String(item.priority || 'NORMAL').toUpperCase();
    const paperSize = existing.paper_size || String(item.paperSize || 'A4');
    const returnToActor = existing.return_to_actor || String(item.returnToActor || '');
    const completedAt = existing.completed_at || String(item.completedAt || '');
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE shared_folder_items
         SET status = ?, comments_json = ?, stored_name = ?, sha256 = ?, size_bytes = ?, note = ?,
             to_username = ?, instruction_type = ?, priority = ?, paper_size = ?, return_to_actor = ?,
             completed_at = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        mergedStatus,
        JSON.stringify(mergedComments),
        storedName,
        sha256,
        sizeBytes,
        note,
        toUsername,
        instructionType,
        priority,
        paperSize,
        returnToActor,
        completedAt,
        now,
        existing.id,
      );
    return this.getSharedFolderItem(existing.id);
  }

  completeAndReturnSharedItem(id, {actor, role, returnNote, nextStatus}) {
    if (this.fallback) return this.fallback.completeAndReturnSharedItem(id, {actor, role, returnNote, nextStatus});
    const existing = this.getSharedFolderItem(id);
    if (!existing) throw new Error('Shared item not found.');
    const now = new Date().toISOString();
    const isPrintTask = ['PRINT_AND_BRING', 'FOR_PRINTING', 'PRINT_AND_ARCHIVE'].includes(
      existing.instruction_type || existing.purpose,
    );
    const resolvedStatus = nextStatus || (isPrintTask ? 'PRINTED_DELIVERED' : 'RETURNED');
    const recipient = existing.return_to_actor || existing.from_actor || '';
    const comments = Array.isArray(existing.comments) ? existing.comments : [];
    const cleanNote = String(returnNote || '').trim().slice(0, 500);
    comments.push({
      actor: String(actor || 'offline@local'),
      role: String(role || 'STAFF'),
      text:
        (isPrintTask ? '[Printed & Delivered' : '[Completed & Sent Back') +
        (recipient ? ' to @' + recipient : '') +
        '] ' +
        (cleanNote || 'Task completed.'),
      at: now,
    });
    this.db
      .prepare('UPDATE shared_folder_items SET status = ?, completed_at = ?, comments_json = ?, updated_at = ? WHERE id = ?')
      .run(resolvedStatus, now, JSON.stringify(comments), now, existing.id);
    this.appendAudit('SHARED_FOLDER_RETURNED', String(actor || 'offline@local'), {
      id: existing.id,
      status: resolvedStatus,
      returnTo: recipient,
    });
    return this.getSharedFolderItem(existing.id);
  }

  listSharedFolderItems(targetDesk = '', status = '', toUsername = '') {
    const lifecycleMap = this.getSharedLifecycleMap();
    const attachLifecycle = (item) => ({
      ...item,
      lifecycle: lifecycleMap[item.id] || {
        fromComputer: '',
        lifecycleStage: item.status === 'RETURNED' || item.status === 'PRINTED_DELIVERED' ? 'TREATED' : item.status === 'APPROVED' ? 'DIRECTOR_SIGNED' : item.status === 'IN_REVIEW' ? 'IN_TREATMENT' : 'RECEIVED',
        history: [],
      },
    });
    if (this.fallback) {
      return this.fallback.listSharedFolderItems(targetDesk, status, toUsername).map(attachLifecycle);
    }
    const where = [];
    const params = [];
    if (targetDesk) {
      where.push('target_desk = ?');
      params.push(targetDesk);
    }
    if (status) {
      where.push('status = ?');
      params.push(status);
    }
    if (toUsername) {
      const tu = String(toUsername).trim().toLowerCase().replace(/^@+/, '');
      where.push("(LOWER(to_username) = ? OR (status IN ('RETURNED','PRINTED_DELIVERED') AND LOWER(return_to_actor) = ?))");
      params.push(tu, tu);
    }
    const sqlWhere = where.length ? 'WHERE ' + where.join(' AND ') : '';
    return this.db
      .prepare(`SELECT * FROM shared_folder_items ${sqlWhere} ORDER BY updated_at DESC LIMIT 200`)
      .all(...params)
      .map((r) => attachLifecycle({...r, comments: JSON.parse(r.comments_json || '[]')}));
  }

  getSharedFolderItem(id) {
    const lifecycleMap = this.getSharedLifecycleMap();
    const attachLifecycle = (item) =>
      item
        ? {
            ...item,
            lifecycle: lifecycleMap[item.id] || {
              fromComputer: '',
              lifecycleStage:
                item.status === 'RETURNED' || item.status === 'PRINTED_DELIVERED'
                  ? 'TREATED'
                  : item.status === 'APPROVED'
                    ? 'DIRECTOR_SIGNED'
                    : item.status === 'IN_REVIEW'
                      ? 'IN_TREATMENT'
                      : 'RECEIVED',
              history: [],
            },
          }
        : null;
    if (this.fallback) return attachLifecycle(this.fallback.getSharedFolderItem(id));
    const row = this.db.prepare('SELECT * FROM shared_folder_items WHERE id = ?').get(String(id || ''));
    if (!row) return null;
    return attachLifecycle({...row, comments: JSON.parse(row.comments_json || '[]')});
  }

  updateSharedFolderStatus(id, status, actor = 'offline@local') {
    if (this.fallback) return this.fallback.updateSharedFolderStatus(id, status, actor);
    const existing = this.getSharedFolderItem(id);
    if (!existing) throw new Error('Shared item not found.');
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE shared_folder_items SET status = ?, updated_at = ? WHERE id = ?')
      .run(String(status || 'OPEN'), now, existing.id);
    this.appendAudit('SHARED_FOLDER_STATUS', actor, {id: existing.id, status: String(status || 'OPEN')});
    return this.getSharedFolderItem(existing.id);
  }

  addSharedFolderComment(id, {actor, role, text}) {
    if (this.fallback) return this.fallback.addSharedFolderComment(id, {actor, role, text});
    const existing = this.getSharedFolderItem(id);
    if (!existing) throw new Error('Shared item not found.');
    const cleanText = String(text || '').trim().slice(0, 500);
    if (!cleanText) throw new Error('Comment cannot be empty.');
    const comments = Array.isArray(existing.comments) ? existing.comments : [];
    comments.push({
      actor: String(actor || 'offline@local'),
      role: String(role || 'STAFF'),
      text: cleanText,
      at: new Date().toISOString(),
    });
    this.db
      .prepare('UPDATE shared_folder_items SET comments_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(comments), new Date().toISOString(), existing.id);
    this.appendAudit('SHARED_FOLDER_COMMENT', String(actor || 'offline@local'), {id: existing.id});
    return this.getSharedFolderItem(existing.id);
  }

  deleteSharedFolderItem(id, actor = 'offline@local') {
    if (this.fallback) return this.fallback.deleteSharedFolderItem(id, actor);
    const existing = this.getSharedFolderItem(id);
    if (!existing) return {deleted: false};
    this.db.prepare('DELETE FROM shared_folder_items WHERE id = ?').run(existing.id);
    this.appendAudit('SHARED_FOLDER_DELETED', actor, {id: existing.id, filename: existing.filename});
    return {deleted: true, storedName: existing.stored_name};
  }

  listLocalDocuments(limit = 150) {
    if (this.fallback) return this.fallback.listLocalDocuments(limit);
    return this.db
      .prepare('SELECT * FROM local_documents ORDER BY updated_at DESC LIMIT ?')
      .all(Math.min(Math.max(Number(limit) || 150, 1), 500));
  }

  getLocalDocument(uid) {
    if (this.fallback) return this.fallback.getLocalDocument(uid);
    const row = this.db.prepare('SELECT * FROM local_documents WHERE uid = ?').get(String(uid || ''));
    if (!row) return null;
    return {
      ...row,
      formData: JSON.parse(row.form_data_json || '{}'),
    };
  }

  getLocalDocumentByVerificationCode(code) {
    if (this.fallback) return this.fallback.getLocalDocumentByVerificationCode(code);
    const target = String(code || '').trim().toUpperCase();
    if (!target) return null;
    const row = this.db
      .prepare('SELECT * FROM local_documents WHERE UPPER(verification_code) = ? LIMIT 1')
      .get(target);
    if (!row) return null;
    return {...row, formData: JSON.parse(row.form_data_json || '{}')};
  }

  getPendingSyncDocuments() {
    if (this.fallback) return this.fallback.getPendingSyncDocuments();
    return this.db
      .prepare(
        "SELECT * FROM local_documents WHERE sync_state = 'PENDING' AND NOT (is_shared = 1 AND shared_permission = 'VIEW') ORDER BY updated_at ASC LIMIT 50",
      )
      .all()
      .map((row) => ({
        uid: row.uid,
        templateCode: row.template_code,
        title: row.title,
        patientName: row.patient_name,
        patientMrn: row.patient_mrn,
        patientDob: row.patient_dob,
        encounterNumber: row.encounter_number,
        status: row.status,
        formData: JSON.parse(row.form_data_json || '{}'),
        clientUpdatedAt: row.updated_at,
        baseVersionNumber: row.server_version_number || undefined,
      }));
  }

  markDocumentsSynced(acceptedList) {
    if (this.fallback) return this.fallback.markDocumentsSynced(acceptedList);
    const stmt = this.db.prepare(
      "UPDATE local_documents SET sync_state = 'SYNCED', sync_conflict_reason = '', server_version_number = ?, verification_code = CASE WHEN ? != '' THEN ? ELSE verification_code END, updated_at = ? WHERE uid = ?",
    );
    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      for (const item of acceptedList) {
        const vCode = item.verificationCode ? String(item.verificationCode) : '';
        stmt.run(item.versionNumber, vCode, vCode, now, item.uid);
      }
    });
    tx();
  }

  markDocumentsConflict(conflictList) {
    if (this.fallback) return this.fallback.markDocumentsConflict(conflictList);
    const stmt = this.db.prepare(
      "UPDATE local_documents SET sync_state = 'CONFLICT', sync_conflict_reason = ? WHERE uid = ?",
    );
    const tx = this.db.transaction(() => {
      for (const item of conflictList || []) {
        if (!item || !item.uid) continue;
        stmt.run(String(item.reason || 'Sync conflict requires clinician review.'), item.uid);
      }
    });
    tx();
  }

  appendAudit(action, actorEmail, detailsObj) {
    if (this.fallback) return this.fallback.appendAudit(action, actorEmail, detailsObj);
    const last = this.db.prepare('SELECT entry_hash FROM audit_events ORDER BY id DESC LIMIT 1').get();
    const prevHash = last ? last.entry_hash : GENESIS_HASH;
    const detailsJson = JSON.stringify(detailsObj || {});
    const entryHash = computeEntryHash(prevHash, action, actorEmail, detailsJson);
    this.db
      .prepare(
        'INSERT INTO audit_events (action, actor_email, details_json, prev_hash, entry_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(action, actorEmail, detailsJson, prevHash, entryHash, new Date().toISOString());
  }

  listAuditEvents(limit = 80) {
    if (this.fallback) return this.fallback.listAuditEvents(limit);
    const cleanLimit = Math.min(Math.max(Number(limit) || 80, 1), 300);
    return this.db.prepare('SELECT * FROM audit_events ORDER BY id DESC LIMIT ?').all(cleanLimit);
  }

  verifyAuditChain() {
    if (this.fallback) return this.fallback.verifyAuditChain();
    const rows = this.db.prepare('SELECT * FROM audit_events ORDER BY id ASC').all();
    return verifyChainRows(rows);
  }

  exportOfflineBackup() {
    const documents = this.listDocumentsUpdatedSince('', 500);
    const onboarding = this.getOnboardingState();
    const auditVerification = this.verifyAuditChain();
    const payload = {
      standard: 'OPES-CDMS-OFFLINE-BACKUP-V1',
      exportedAt: new Date().toISOString(),
      hospitalName: onboarding.hospitalName || '',
      campusName: onboarding.campusName || '',
      documentCount: documents.length,
      auditHeadHash: auditVerification.headHash || GENESIS_HASH,
      documents,
    };
    const sha256 = crypto.createHash('sha256').update(JSON.stringify(payload.documents), 'utf8').digest('hex');
    return {...payload, documentsSha256: sha256};
  }

  importOfflineBackup(backupObj, actorEmail = 'offline@local') {
    if (!backupObj || backupObj.standard !== 'OPES-CDMS-OFFLINE-BACKUP-V1' || !Array.isArray(backupObj.documents)) {
      throw new Error('Selected file is not a valid OPES CDMS offline backup.');
    }
    if (backupObj.documentsSha256) {
      const actual = crypto
        .createHash('sha256')
        .update(JSON.stringify(backupObj.documents), 'utf8')
        .digest('hex');
      if (actual !== String(backupObj.documentsSha256)) {
        throw new Error('Backup checksum (SHA-256) mismatch. Import cancelled to protect records.');
      }
    }
    const result = this.applyRemotePeerDocuments(backupObj.documents, 'PENDING');
    this.appendAudit('OFFLINE_BACKUP_IMPORTED', actorEmail, {
      accepted: result.accepted.length,
      conflicts: result.conflicts.length,
    });
    return result;
  }

  // ─── v1.4.0 Scheduled AES-256-GCM Encrypted Backups & One-Click Restore ────
  getEncryptedBackupConfig() {
    const cfg = this._readJsonMeta('encrypted_backup_config_v1', {});
    const intervalHours = Number(cfg.intervalHours);
    return {
      enabled: cfg.enabled !== false,
      intervalHours: [0, 1, 8, 24].includes(intervalHours) ? intervalHours : 24,
      maxRetained: Math.min(30, Math.max(3, Number(cfg.maxRetained) || 14)),
      lastBackupAt: String(cfg.lastBackupAt || ''),
      lastBackupFile: String(cfg.lastBackupFile || ''),
    };
  }

  saveEncryptedBackupConfig(patch = {}, actor = 'offline@local') {
    const cur = this.getEncryptedBackupConfig();
    const rawHours = patch.intervalHours !== undefined ? Number(patch.intervalHours) : cur.intervalHours;
    const next = {
      enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
      intervalHours: [0, 1, 8, 24].includes(rawHours) ? rawHours : cur.intervalHours,
      maxRetained:
        patch.maxRetained !== undefined
          ? Math.min(30, Math.max(3, Math.round(Number(patch.maxRetained) || 14)))
          : cur.maxRetained,
      lastBackupAt: patch.lastBackupAt !== undefined ? String(patch.lastBackupAt) : cur.lastBackupAt,
      lastBackupFile: patch.lastBackupFile !== undefined ? String(patch.lastBackupFile) : cur.lastBackupFile,
    };
    this._writeJsonMeta('encrypted_backup_config_v1', next);
    this.appendAudit('ENCRYPTED_BACKUP_CONFIG_UPDATED', String(actor || 'offline@local'), {
      enabled: next.enabled,
      intervalHours: next.intervalHours,
      maxRetained: next.maxRetained,
    });
    return next;
  }

  createEncryptedBackupSnapshot(backupsDir, actor = 'scheduler@local', reason = 'SCHEDULED') {
    if (!backupsDir) throw new Error('Backup directory is required.');
    fs.mkdirSync(backupsDir, {recursive: true});

    const documents = this.listDocumentsUpdatedSince('', 500);
    const patientsMap = this._readJsonMeta('offline_patients_v1', {});
    const cashierShifts = this._readJsonMeta('offline_cashier_shifts_v1', []);
    const pharmacyInventory = this._readJsonMeta('offline_pharmacy_inventory_v1', []);
    const pharmacyDispensations = this._readJsonMeta('offline_pharmacy_dispensations_v1', []);
    const labResults = this._readJsonMeta('offline_lab_results_v1', []);
    const lanMessages = this._readJsonMeta('offline_lan_messages_v1', []);

    const plainObj = {
      standard: 'OPES-CDMS-FULL-BACKUP-V14',
      createdAt: new Date().toISOString(),
      reason: String(reason || 'SCHEDULED'),
      documents,
      patientsMap,
      cashierShifts,
      pharmacyInventory,
      pharmacyDispensations,
      labResults,
      lanMessages,
    };
    const plainBuf = Buffer.from(JSON.stringify(plainObj), 'utf8');
    const plainSha256 = crypto.createHash('sha256').update(plainBuf).digest('hex');

    const key = this.sealKey || crypto.createHash('sha256').update(String(this.userDataDir || 'opes-local')).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
    const tag = cipher.getAuthTag();

    const stamp = plainObj.createdAt.replace(/[:.]/g, '-');
    const fileName = `opes-backup-${stamp}.opesbak`;
    const filePath = path.join(backupsDir, fileName);
    const envelope = {
      standard: 'OPES-CDMS-ENC-BACKUP-V1',
      algorithm: 'aes-256-gcm',
      createdAt: plainObj.createdAt,
      reason: plainObj.reason,
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      plainSha256,
      counts: {
        documents: documents.length,
        patients: Object.keys(patientsMap || {}).length,
        shifts: Array.isArray(cashierShifts) ? cashierShifts.length : 0,
        pharmacy: Array.isArray(pharmacyInventory) ? pharmacyInventory.length : 0,
        labs: Array.isArray(labResults) ? labResults.length : 0,
      },
      ciphertext: ciphertext.toString('base64'),
    };
    fs.writeFileSync(filePath, JSON.stringify(envelope), 'utf8');

    const cfg = this.getEncryptedBackupConfig();
    const history = this._readJsonMeta('encrypted_backup_history_v1', []);
    const entry = {
      fileName,
      createdAt: plainObj.createdAt,
      reason: plainObj.reason,
      sizeBytes: fs.statSync(filePath).size,
      plainSha256,
      counts: envelope.counts,
    };
    const nextHistory = [entry, ...(Array.isArray(history) ? history : []).filter((h) => h && h.fileName !== fileName)];

    // Prune older snapshots beyond maxRetained
    while (nextHistory.length > cfg.maxRetained) {
      const removed = nextHistory.pop();
      if (removed && removed.fileName) {
        try {
          const oldPath = path.join(backupsDir, path.basename(removed.fileName));
          if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        } catch {
          // Non-fatal cleanup error
        }
      }
    }
    this._writeJsonMeta('encrypted_backup_history_v1', nextHistory);
    this.saveEncryptedBackupConfig(
      {lastBackupAt: plainObj.createdAt, lastBackupFile: fileName},
      actor,
    );
    this.appendAudit('ENCRYPTED_BACKUP_CREATED', String(actor || 'scheduler@local'), {
      fileName,
      reason: plainObj.reason,
      sizeBytes: entry.sizeBytes,
      counts: entry.counts,
    });
    return entry;
  }

  listEncryptedBackupSnapshots(backupsDir) {
    const history = this._readJsonMeta('encrypted_backup_history_v1', []);
    const list = (Array.isArray(history) ? history : []).filter((h) => {
      if (!h || !h.fileName) return false;
      if (!backupsDir) return true;
      return fs.existsSync(path.join(backupsDir, path.basename(h.fileName)));
    });
    return {config: this.getEncryptedBackupConfig(), snapshots: list};
  }

  restoreEncryptedBackupSnapshot(backupsDir, fileName, actor = 'offline@local') {
    const safeName = path.basename(String(fileName || ''));
    if (!safeName || !safeName.endsWith('.opesbak')) {
      throw new Error('Invalid encrypted backup snapshot filename.');
    }
    const filePath = path.join(backupsDir, safeName);
    if (!fs.existsSync(filePath)) {
      throw new Error('Selected encrypted backup file could not be found on disk.');
    }
    const envelope = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!envelope || envelope.standard !== 'OPES-CDMS-ENC-BACKUP-V1' || !envelope.ciphertext) {
      throw new Error('Backup file header is invalid or corrupted.');
    }
    const key = this.sealKey || crypto.createHash('sha256').update(String(this.userDataDir || 'opes-local')).digest();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
    const plainBuf = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
      decipher.final(),
    ]);
    const actualSha256 = crypto.createHash('sha256').update(plainBuf).digest('hex');
    if (envelope.plainSha256 && actualSha256 !== envelope.plainSha256) {
      throw new Error('Encrypted backup checksum mismatch. Restore aborted to protect data.');
    }

    const payload = JSON.parse(plainBuf.toString('utf8'));
    let docAccepted = 0;
    if (Array.isArray(payload.documents) && payload.documents.length > 0) {
      const mergedDocs = this.applyRemotePeerDocuments(payload.documents, 'PENDING');
      docAccepted = mergedDocs.accepted.length;
    }
    if (payload.patientsMap && typeof payload.patientsMap === 'object') {
      this._writeJsonMeta('offline_patients_v1', payload.patientsMap);
    }
    if (Array.isArray(payload.cashierShifts)) {
      this._writeJsonMeta('offline_cashier_shifts_v1', payload.cashierShifts);
    }
    if (Array.isArray(payload.pharmacyInventory)) {
      this._writeJsonMeta('offline_pharmacy_inventory_v1', payload.pharmacyInventory);
    }
    if (Array.isArray(payload.pharmacyDispensations)) {
      this._writeJsonMeta('offline_pharmacy_dispensations_v1', payload.pharmacyDispensations);
    }
    if (Array.isArray(payload.labResults)) {
      this._writeJsonMeta('offline_lab_results_v1', payload.labResults);
    }
    if (Array.isArray(payload.lanMessages)) {
      this._writeJsonMeta('offline_lan_messages_v1', payload.lanMessages);
    }

    const restoredCounts = {
      documents: docAccepted,
      patients: payload.patientsMap ? Object.keys(payload.patientsMap).length : 0,
      shifts: Array.isArray(payload.cashierShifts) ? payload.cashierShifts.length : 0,
      pharmacy: Array.isArray(payload.pharmacyInventory) ? payload.pharmacyInventory.length : 0,
      labs: Array.isArray(payload.labResults) ? payload.labResults.length : 0,
    };
    this.appendAudit('ENCRYPTED_BACKUP_RESTORED', String(actor || 'offline@local'), {
      fileName: safeName,
      restoredCounts,
    });
    return {ok: true, fileName: safeName, restoredCounts};
  }

  getLicenseRecord() {
    if (this.fallback) return this.fallback.getLicenseRecord();
    return this.db.prepare('SELECT * FROM license_state WHERE id = 1').get() || null;
  }

  saveLicenseRecord(certificateJson, lastSeenUtc) {
    if (this.fallback) return this.fallback.saveLicenseRecord(certificateJson, lastSeenUtc);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO license_state (id, certificate_json, last_seen_utc, updated_at)
         VALUES (1, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           certificate_json = excluded.certificate_json,
           last_seen_utc = excluded.last_seen_utc,
           updated_at = excluded.updated_at`,
      )
      .run(certificateJson, lastSeenUtc || now, now);
  }

  updateLastSeenUtc(nowIso) {
    if (this.fallback) return this.fallback.updateLastSeenUtc(nowIso);
    this.db.prepare('UPDATE license_state SET last_seen_utc = ?, updated_at = ? WHERE id = 1').run(nowIso, nowIso);
  }

  getOnboardingState() {
    const raw = this.getMeta('onboarding_state');
    if (!raw) {
      return {
        completed: false,
        hospitalName: '',
        campusName: '',
        adminName: '',
        adminEmail: '',
        lanEnabled: true,
        lanPairingCode: '',
        lanClusterKey: '',
        installedAt: null,
        accountVerified: false,
        lastVerifiedSyncAt: null,
      };
    }
    try {
      return JSON.parse(raw);
    } catch {
      return {completed: false, lanEnabled: true, accountVerified: false};
    }
  }

  saveOnboardingState(input) {
    const existing = this.getOnboardingState();
    const now = new Date().toISOString();
    const pairingCode =
      input.lanPairingCode || existing.lanPairingCode || String(crypto.randomInt(100000, 999999));
    const clusterKey =
      input.lanClusterKey ||
      existing.lanClusterKey ||
      crypto.randomBytes(16).toString('hex').toUpperCase();
    const next = {
      ...existing,
      ...input,
      completed: true,
      lanPairingCode: pairingCode,
      lanClusterKey: clusterKey,
      installedAt: existing.installedAt || now,
    };
    this.setMeta('onboarding_state', JSON.stringify(next));
    this.appendAudit('OFFLINE_ONBOARDING_COMPLETED', next.adminEmail || 'offline@local', {
      hospitalName: next.hospitalName,
      lanEnabled: Boolean(next.lanEnabled),
    });
    return next;
  }

  recordVerifiedSync(accountEmail) {
    const existing = this.getOnboardingState();
    const now = new Date().toISOString();
    const next = {
      ...existing,
      accountVerified: true,
      verifiedAccountEmail: accountEmail || existing.adminEmail || '',
      lastVerifiedSyncAt: now,
    };
    this.setMeta('onboarding_state', JSON.stringify(next));
    this.appendAudit('ACCOUNT_VERIFIED_SYNC', accountEmail || 'online@opescdms.com', {verifiedAt: now});
    return next;
  }

  getSyncGraceStatus() {
    const ob = this.getOnboardingState();
    const referenceIso = ob.lastVerifiedSyncAt || ob.installedAt;
    if (!referenceIso) {
      return {
        requiredWithinDays: 7,
        daysElapsed: 0,
        daysRemaining: 7,
        overdue: false,
        readOnlyEnforced: false,
        accountVerified: Boolean(ob.accountVerified),
        message: '7-day offline window active · verify online at opescdms.com within 7 days.',
      };
    }
    const elapsedMs = Math.max(0, Date.now() - Date.parse(referenceIso));
    const daysElapsed = Math.floor(elapsedMs / 86_400_000);
    const daysRemaining = Math.max(0, 7 - daysElapsed);
    const overdue = daysElapsed >= 7;
    return {
      requiredWithinDays: 7,
      daysElapsed,
      daysRemaining,
      overdue,
      readOnlyEnforced: overdue && !ob.accountVerified,
      accountVerified: Boolean(ob.accountVerified),
      referenceAt: referenceIso,
      message: overdue
        ? ob.accountVerified
          ? 'Offline for 7+ days — please sync to opescdms.com to back up recent records.'
          : '7-day offline verification reached — connect to opescdms.com to verify your account and back up data. Read-only export stays unlocked.'
        : ob.accountVerified
          ? `Verified · next backup check-in in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'}.`
          : `Offline ready · verify & sync to opescdms.com within ${daysRemaining} day${daysRemaining === 1 ? '' : 's'}.`,
    };
  }

  listDocumentsUpdatedSince(sinceIso, limit = 100) {
    if (this.fallback) return this.fallback.listDocumentsUpdatedSince(sinceIso, limit);
    const cleanLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
    const rows = sinceIso
      ? this.db
          .prepare('SELECT * FROM local_documents WHERE updated_at > ? ORDER BY updated_at DESC LIMIT ?')
          .all(sinceIso, cleanLimit)
      : this.db.prepare('SELECT * FROM local_documents ORDER BY updated_at DESC LIMIT ?').all(cleanLimit);
    return rows.map((row) => ({
      uid: row.uid,
      templateCode: row.template_code,
      title: row.title,
      departmentCode: row.department_code,
      patientName: row.patient_name,
      patientMrn: row.patient_mrn,
      patientDob: row.patient_dob,
      encounterNumber: row.encounter_number,
      status: row.status,
      formData: JSON.parse(row.form_data_json || '{}'),
      versionNumber: row.version_number,
      updatedAt: row.updated_at,
    }));
  }

  applyRemotePeerDocuments(docs, targetSyncState = 'PENDING') {
    if (this.fallback) return this.fallback.applyRemotePeerDocuments(docs, targetSyncState);
    const accepted = [];
    const conflicts = [];
    const cleanSyncState = targetSyncState === 'SYNCED' ? 'SYNCED' : 'PENDING';
    const sourceAuthor = cleanSyncState === 'SYNCED' ? 'cloud-sync@opescdms.com' : 'lan-peer@local';
    const tx = this.db.transaction(() => {
      for (const d of docs || []) {
        if (!d || !d.uid || !d.templateCode) continue;
        const existing = this.db.prepare('SELECT * FROM local_documents WHERE uid = ?').get(d.uid);
        if (existing && existing.status === 'FINALIZED' && cleanSyncState !== 'SYNCED') {
          conflicts.push({
            uid: d.uid,
            reason: 'Local record is finalized/locked and cannot be overwritten by a LAN peer.',
          });
          continue;
        }
        if (
          existing &&
          cleanSyncState === 'SYNCED' &&
          (existing.sync_state === 'PENDING' || existing.sync_state === 'CONFLICT')
        ) {
          const reason = 'Local offline edits conflict with newer cloud revision on opescdms.com.';
          this.db
            .prepare("UPDATE local_documents SET sync_state = 'CONFLICT', sync_conflict_reason = ? WHERE uid = ?")
            .run(reason, d.uid);
          conflicts.push({uid: d.uid, reason});
          continue;
        }
        const incomingTs = Date.parse(d.updatedAt || '');
        const existingTs = existing ? Date.parse(existing.updated_at || '') : 0;
        if (existing && Number.isFinite(existingTs) && Number.isFinite(incomingTs) && existingTs > incomingTs) {
          conflicts.push({uid: d.uid, reason: 'Local copy is newer.'});
          continue;
        }
        const now = d.updatedAt || new Date().toISOString();
        const ver = Number(d.versionNumber) || 1;
        this.db
          .prepare(
            `INSERT INTO local_documents (
              uid, template_code, title, department_code, patient_name, patient_mrn,
              patient_dob, encounter_number, status, form_data_json, version_number,
              server_version_number, sync_state, sync_conflict_reason, created_by_email,
              is_shared, shared_by_name, shared_permission, verification_code,
              created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(uid) DO UPDATE SET
              title = excluded.title,
              department_code = excluded.department_code,
              patient_name = excluded.patient_name,
              patient_mrn = excluded.patient_mrn,
              patient_dob = excluded.patient_dob,
              encounter_number = excluded.encounter_number,
              status = excluded.status,
              form_data_json = excluded.form_data_json,
              version_number = excluded.version_number,
              server_version_number = CASE WHEN excluded.sync_state = 'SYNCED' THEN excluded.server_version_number ELSE local_documents.server_version_number END,
              sync_state = excluded.sync_state,
              sync_conflict_reason = '',
              created_by_email = CASE WHEN excluded.created_by_email != '' THEN excluded.created_by_email ELSE local_documents.created_by_email END,
              is_shared = excluded.is_shared,
              shared_by_name = excluded.shared_by_name,
              shared_permission = excluded.shared_permission,
              verification_code = CASE WHEN excluded.verification_code != '' THEN excluded.verification_code ELSE local_documents.verification_code END,
              updated_at = excluded.updated_at`,
          )
          .run(
            d.uid,
            d.templateCode,
            d.title || d.templateCode,
            d.departmentCode || 'GEN',
            d.patientName || '',
            d.patientMrn || '',
            d.patientDob || '',
            d.encounterNumber || '',
            d.status || 'DRAFT',
            JSON.stringify(d.formData || {}),
            ver,
            cleanSyncState === 'SYNCED' ? ver : 0,
            cleanSyncState,
            String(d.authorEmail || sourceAuthor),
            d.isSharedWithMe ? 1 : (existing ? Number(existing.is_shared || 0) : 0),
            d.isSharedWithMe ? String(d.sharedByName || '') : (existing ? existing.shared_by_name || '' : ''),
            d.isSharedWithMe ? String(d.sharedPermission || 'VIEW') : (existing ? existing.shared_permission || '' : ''),
            String(d.verificationCode || (existing ? existing.verification_code || '' : '')),
            now,
            now,
          );
        accepted.push({uid: d.uid});
      }
    });
    tx();
    return {accepted, conflicts};
  }

  upsertCatalogDelta(depts, templates) {
    if (this.fallback) return this.fallback.upsertCatalogDelta(depts, templates);
    const now = new Date().toISOString();
    const insertDept = this.db.prepare(`
      INSERT OR REPLACE INTO departments (code, name, description, floor_wing, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertTpl = this.db.prepare(`
      INSERT OR REPLACE INTO templates (
        code, title, department_code, document_type, category, current_version,
        status, page_size, orientation, description, retention_years, requires_cosign,
        schema_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    let deptCount = 0;
    let tplCount = 0;
    const tx = this.db.transaction(() => {
      for (const d of depts || []) {
        if (!d || !d.code) continue;
        insertDept.run(d.code, d.name || d.code, d.description || '', d.floorWing || '', d.sortOrder || 0);
        deptCount += 1;
      }
      for (const t of templates || []) {
        if (!t || !t.code) continue;
        insertTpl.run(
          t.code,
          t.title || t.code,
          t.departmentCode || 'GEN',
          t.documentType || 'FORM',
          t.category || '',
          t.currentVersion || '1.0',
          t.status || 'ACTIVE',
          t.pageSize || 'A4',
          t.orientation || 'PORTRAIT',
          t.description || '',
          t.retentionYears || 7,
          t.requiresCosign ? 1 : 0,
          JSON.stringify(t.schemaJson || {}),
          t.updatedAt || now,
        );
        tplCount += 1;
      }
    });
    tx();
    return {departments: deptCount, templates: tplCount};
  }

  // ─── v1.1.0 Hospital Branding & Letterhead Studio ───────────────────────────
  getHospitalBranding() {
    const ob = this.getOnboardingState();
    let stored = {};
    try {
      const raw = this.getMeta('hospital_branding_v1');
      if (raw) stored = JSON.parse(raw);
    } catch {
      stored = {};
    }
    return {
      ...DEFAULT_HOSPITAL_BRANDING,
      hospitalName: stored.hospitalName || ob.hospitalName || DEFAULT_HOSPITAL_BRANDING.hospitalName,
      ...stored,
      primaryColor: sanitizeHexColor(stored.primaryColor, DEFAULT_HOSPITAL_BRANDING.primaryColor),
      accentColor: sanitizeHexColor(stored.accentColor, DEFAULT_HOSPITAL_BRANDING.accentColor),
      headerLayout: ['CLASSIC', 'CENTERED', 'MINIMAL'].includes(String(stored.headerLayout || '').toUpperCase())
        ? String(stored.headerLayout).toUpperCase()
        : 'CLASSIC',
    };
  }

  saveHospitalBranding(patch = {}, actor = 'offline@local') {
    const current = this.getHospitalBranding();
    const next = {
      ...current,
      hospitalName: patch.hospitalName !== undefined ? String(patch.hospitalName || '').trim().slice(0, 180) || current.hospitalName : current.hospitalName,
      hospitalTagline: patch.hospitalTagline !== undefined ? String(patch.hospitalTagline || '').trim().slice(0, 220) : current.hospitalTagline,
      addressLine1: patch.addressLine1 !== undefined ? String(patch.addressLine1 || '').trim().slice(0, 200) : current.addressLine1,
      addressLine2: patch.addressLine2 !== undefined ? String(patch.addressLine2 || '').trim().slice(0, 200) : current.addressLine2,
      cityCountry: patch.cityCountry !== undefined ? String(patch.cityCountry || '').trim().slice(0, 140) : current.cityCountry,
      phonePrimary: patch.phonePrimary !== undefined ? String(patch.phonePrimary || '').trim().slice(0, 60) : current.phonePrimary,
      phoneEmergency: patch.phoneEmergency !== undefined ? String(patch.phoneEmergency || '').trim().slice(0, 60) : current.phoneEmergency,
      email: patch.email !== undefined ? String(patch.email || '').trim().slice(0, 160) : current.email,
      website: patch.website !== undefined ? String(patch.website || '').trim().slice(0, 180) : current.website,
      mohLicenseNumber: patch.mohLicenseNumber !== undefined ? String(patch.mohLicenseNumber || '').trim().slice(0, 100) : current.mohLicenseNumber,
      authorizationNumber: patch.authorizationNumber !== undefined ? String(patch.authorizationNumber || '').trim().slice(0, 100) : current.authorizationNumber,
      regionalDelegation: patch.regionalDelegation !== undefined ? String(patch.regionalDelegation || '').trim().slice(0, 160) : current.regionalDelegation,
      healthDistrict: patch.healthDistrict !== undefined ? String(patch.healthDistrict || '').trim().slice(0, 160) : current.healthDistrict,
      primaryColor: patch.primaryColor !== undefined ? sanitizeHexColor(patch.primaryColor, current.primaryColor) : current.primaryColor,
      accentColor: patch.accentColor !== undefined ? sanitizeHexColor(patch.accentColor, current.accentColor) : current.accentColor,
      headerLayout:
        patch.headerLayout !== undefined && ['CLASSIC', 'CENTERED', 'MINIMAL'].includes(String(patch.headerLayout).toUpperCase())
          ? String(patch.headerLayout).toUpperCase()
          : current.headerLayout,
      logoDataUrl: patch.logoDataUrl !== undefined ? validateSafeImageDataUrl(patch.logoDataUrl, 2 * 1024 * 1024) : current.logoDataUrl,
      officialSealDataUrl:
        patch.officialSealDataUrl !== undefined
          ? validateSafeImageDataUrl(patch.officialSealDataUrl, 2 * 1024 * 1024)
          : current.officialSealDataUrl,
      watermarkDataUrl:
        patch.watermarkDataUrl !== undefined
          ? validateSafeImageDataUrl(patch.watermarkDataUrl, 2 * 1024 * 1024)
          : current.watermarkDataUrl,
      directorSignatureDataUrl:
        patch.directorSignatureDataUrl !== undefined
          ? validateSafeImageDataUrl(patch.directorSignatureDataUrl, 1 * 1024 * 1024)
          : current.directorSignatureDataUrl,
      directorName: patch.directorName !== undefined ? String(patch.directorName || '').trim().slice(0, 140) : current.directorName,
      directorTitle: patch.directorTitle !== undefined ? String(patch.directorTitle || '').trim().slice(0, 140) : current.directorTitle,
      showWatermark: patch.showWatermark !== undefined ? Boolean(patch.showWatermark) : current.showWatermark,
      watermarkOpacity:
        patch.watermarkOpacity !== undefined
          ? Math.min(0.25, Math.max(0.02, Number(patch.watermarkOpacity) || 0.08))
          : current.watermarkOpacity,
      footerDisclaimer:
        patch.footerDisclaimer !== undefined
          ? String(patch.footerDisclaimer || '').trim().slice(0, 400)
          : current.footerDisclaimer,
      updatedAt: patch.updatedAt || new Date().toISOString(),
    };
    this.setMeta('hospital_branding_v1', JSON.stringify(next));
    if (next.hospitalName) {
      const ob = this.getOnboardingState();
      if (ob.hospitalName !== next.hospitalName) {
        this.setMeta('hospital_name', next.hospitalName);
      }
    }
    this.appendAudit('HOSPITAL_BRANDING_UPDATED', String(actor || 'offline@local'), {
      hospitalName: next.hospitalName,
      primaryColor: next.primaryColor,
      accentColor: next.accentColor,
      headerLayout: next.headerLayout,
      hasLogo: Boolean(next.logoDataUrl),
      hasSeal: Boolean(next.officialSealDataUrl),
      hasDirectorSig: Boolean(next.directorSignatureDataUrl),
    });
    return next;
  }

  // ─── v1.1.0 Web Fleet Governance & Remote Wipe ─────────────────────────────
  getFleetState() {
    let stored = {};
    try {
      const raw = this.getMeta('fleet_governance_state_v1');
      if (raw) stored = JSON.parse(raw);
    } catch {
      stored = {};
    }
    return {
      ...DEFAULT_FLEET_STATE,
      ...stored,
      policy: {
        ...DEFAULT_FLEET_POLICY,
        ...(stored.policy && typeof stored.policy === 'object' ? stored.policy : {}),
      },
    };
  }

  saveFleetState(patch = {}) {
    const cur = this.getFleetState();
    const next = {
      ...cur,
      ...patch,
      policy: {
        ...cur.policy,
        ...(patch.policy && typeof patch.policy === 'object' ? patch.policy : {}),
      },
    };
    this.setMeta('fleet_governance_state_v1', JSON.stringify(next));
    return next;
  }

  wipeAllLocalClinicalData(actor = 'cloud-fleet-admin') {
    if (this.fallback) {
      this.fallback.state.localDocuments = {};
      this.fallback.state.sharedFolder = {};
      this.fallback.persist();
    } else if (this.db) {
      this.db.prepare('DELETE FROM local_documents').run();
      this.db.prepare('DELETE FROM shared_folder_items').run();
    }
    this.setMeta('doc_versions_map_v1', '{}');
    this.setMeta('doc_comments_map_v1', '{}');
    this.setMeta('shared_lifecycle_map_v1', '{}');
    this.appendAudit('REMOTE_FLEET_WIPE_EXECUTED', String(actor || 'cloud-fleet-admin'), {
      at: new Date().toISOString(),
    });
    return {wiped: true, at: new Date().toISOString()};
  }

  // ─── v1.1.0 Staff Sign-Up, Salted Password Auth & Per-User Signatures ──────
  _getStaffProfilesMap() {
    try {
      const raw = this.getMeta('staff_auth_profiles_v1');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  _saveStaffProfilesMap(map) {
    this.setMeta('staff_auth_profiles_v1', JSON.stringify(map || {}));
  }

  signUpLocalStaff({username, fullName, role, departmentCode, password, pin, signatureDataUrl, title}) {
    const cleanUser = String(username || '')
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/[^a-z0-9._-]/g, '');
    if (!cleanUser || cleanUser.length < 3 || cleanUser.length > 48) {
      throw new Error('Username must be 3–48 characters (letters, numbers, dots, underscores, or hyphens).');
    }
    const cleanName = String(fullName || '').trim();
    if (cleanName.length < 2) {
      throw new Error('Full Name is required.');
    }
    const validRoles = new Set(HOSPITAL_ROLES.map((r) => r.code));
    const cleanRole = String(role || 'PHYSICIAN').trim().toUpperCase();
    if (!validRoles.has(cleanRole)) {
      throw new Error('Please choose a valid hospital role.');
    }
    const cleanPassword = String(password || '');
    if (cleanPassword.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    const existingList = this.listLocalStaff();
    if (
      existingList.some(
        (s) =>
          String(s.staff_id || '').toLowerCase() === cleanUser ||
          String(s.username || '').toLowerCase() === cleanUser,
      )
    ) {
      throw new Error(`Username @${cleanUser} is already registered on this workstation.`);
    }

    const safeSig = signatureDataUrl ? validateSafeImageDataUrl(signatureDataUrl, 1 * 1024 * 1024) : '';
    const cleanPin = String(pin || '').trim() || cleanPassword.slice(0, 8);
    const created = this.upsertLocalStaff({
      staffId: cleanUser,
      username: cleanUser,
      fullName: cleanName,
      role: cleanRole,
      pin: cleanPin.length >= 4 ? cleanPin : `${cleanPin}0000`.slice(0, 4),
    });

    const pwHashed = hashPinSecret(cleanPassword);
    const profiles = this._getStaffProfilesMap();
    profiles[cleanUser] = {
      username: cleanUser,
      fullName: cleanName,
      role: cleanRole,
      departmentCode: String(departmentCode || 'GEN').trim().toUpperCase().slice(0, 20),
      title: String(title || '').trim().slice(0, 120),
      passwordHash: pwHashed.hash,
      passwordSalt: pwHashed.salt,
      signatureDataUrl: safeSig,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this._saveStaffProfilesMap(profiles);
    this.appendAudit('LOCAL_STAFF_SIGNED_UP', cleanUser, {
      fullName: cleanName,
      role: cleanRole,
      departmentCode: profiles[cleanUser].departmentCode,
      hasSignature: Boolean(safeSig),
    });
    return {
      ...created,
      departmentCode: profiles[cleanUser].departmentCode,
      title: profiles[cleanUser].title,
      signatureDataUrl: safeSig,
    };
  }

  signInStaffPassword({username, password}) {
    const ident = String(username || '').trim().toLowerCase().replace(/^@+/, '');
    const secret = String(password || '');
    if (!ident || !secret) throw new Error('Enter both your username and password.');
    if (!this._pwFailures) this._pwFailures = new Map();
    const fail = this._pwFailures.get(ident);
    if (fail && fail.count >= 5 && Date.now() - fail.lastAt < 60_000) {
      const waitSec = Math.max(1, Math.ceil((60_000 - (Date.now() - fail.lastAt)) / 1000));
      throw new Error(`Too many failed sign-in attempts. Please wait ${waitSec}s.`);
    }

    const profiles = this._getStaffProfilesMap();
    const prof = profiles[ident];
    if (prof && prof.passwordHash && prof.passwordSalt) {
      if (!verifyPinSecret(secret, prof.passwordSalt, prof.passwordHash)) {
        const prev = fail && Date.now() - fail.lastAt < 60_000 ? fail.count : 0;
        this._pwFailures.set(ident, {count: prev + 1, lastAt: Date.now()});
        this.appendAudit('LOCAL_STAFF_PASSWORD_FAILED', ident, {attempts: prev + 1});
        return null;
      }
      this._pwFailures.delete(ident);
      const staffRow = this.listLocalStaff().find(
        (s) => String(s.username || s.staff_id).toLowerCase() === ident,
      );
      this.appendAudit('LOCAL_STAFF_SIGNED_IN_PASSWORD', ident, {role: prof.role});
      return {
        staffId: staffRow ? staffRow.staff_id : ident,
        username: ident,
        fullName: (staffRow && staffRow.full_name) || prof.fullName || ident,
        role: (staffRow && staffRow.role) || prof.role || 'PHYSICIAN',
        departmentCode: prof.departmentCode || 'GEN',
        title: prof.title || '',
        signatureDataUrl: prof.signatureDataUrl || '',
      };
    }

    // Fallback to PIN verification for legacy accounts created before v1.1.0
    const pinVerified = this.verifyLocalStaffPin({staffId: ident, pin: secret});
    if (!pinVerified) return null;
    const extras = this.getStaffProfile(pinVerified.username || pinVerified.staffId);
    return {
      ...pinVerified,
      departmentCode: extras.departmentCode || 'GEN',
      title: extras.title || '',
      signatureDataUrl: extras.signatureDataUrl || '',
    };
  }

  getStaffProfile(username) {
    const key = String(username || '').trim().toLowerCase().replace(/^@+/, '');
    const profiles = this._getStaffProfilesMap();
    const prof = profiles[key] || {};
    const staffRow = this.listLocalStaff().find(
      (s) => String(s.username || s.staff_id).toLowerCase() === key,
    );
    return {
      username: key,
      fullName: (staffRow && staffRow.full_name) || prof.fullName || key,
      role: (staffRow && staffRow.role) || prof.role || 'STAFF',
      departmentCode: prof.departmentCode || 'GEN',
      title: prof.title || '',
      signatureDataUrl: prof.signatureDataUrl || '',
      hasPassword: Boolean(prof.passwordHash),
      updatedAt: prof.updatedAt || '',
    };
  }

  saveStaffSignature({username, signatureDataUrl, title, departmentCode, actor}) {
    const key = String(username || '').trim().toLowerCase().replace(/^@+/, '');
    if (!key) throw new Error('Username is required to save a signature.');
    const safeSig = validateSafeImageDataUrl(signatureDataUrl, 1 * 1024 * 1024);
    const profiles = this._getStaffProfilesMap();
    const existing = profiles[key] || {username: key};
    profiles[key] = {
      ...existing,
      username: key,
      signatureDataUrl: safeSig,
      title: title !== undefined ? String(title || '').trim().slice(0, 120) : existing.title || '',
      departmentCode:
        departmentCode !== undefined
          ? String(departmentCode || 'GEN').trim().toUpperCase().slice(0, 20)
          : existing.departmentCode || 'GEN',
      updatedAt: new Date().toISOString(),
    };
    this._saveStaffProfilesMap(profiles);
    this.appendAudit('STAFF_SIGNATURE_UPDATED', String(actor || key), {
      username: key,
      hasSignature: Boolean(safeSig),
    });
    return this.getStaffProfile(key);
  }

  // ─── v1.1.0 Document Version History, Comments & Director Sign-Off ─────────
  recordDocumentVersion(uid, snapshot, actor = 'offline@local', note = '') {
    if (!uid) return [];
    let map = {};
    try {
      map = JSON.parse(this.getMeta('doc_versions_map_v1') || '{}') || {};
    } catch {
      map = {};
    }
    const list = Array.isArray(map[uid]) ? map[uid] : [];
    list.unshift({
      versionNumber: Number(snapshot.versionNumber) || list.length + 1,
      title: String(snapshot.title || ''),
      status: String(snapshot.status || 'DRAFT'),
      patientName: String(snapshot.patientName || ''),
      patientMrn: String(snapshot.patientMrn || ''),
      docSha256: String(snapshot.docSha256 || ''),
      actor: String(actor || 'offline@local'),
      note: String(note || '').slice(0, 300),
      at: new Date().toISOString(),
      formData: snapshot.formData || {},
    });
    map[uid] = list.slice(0, 20);
    const keys = Object.keys(map);
    if (keys.length > 250) {
      for (const k of keys.slice(0, keys.length - 250)) delete map[k];
    }
    this.setMeta('doc_versions_map_v1', JSON.stringify(map));
    return map[uid];
  }

  listDocumentVersions(uid) {
    try {
      const map = JSON.parse(this.getMeta('doc_versions_map_v1') || '{}') || {};
      return Array.isArray(map[String(uid || '')]) ? map[String(uid || '')] : [];
    } catch {
      return [];
    }
  }

  listDocumentComments(uid) {
    try {
      const map = JSON.parse(this.getMeta('doc_comments_map_v1') || '{}') || {};
      return Array.isArray(map[String(uid || '')]) ? map[String(uid || '')] : [];
    } catch {
      return [];
    }
  }

  addDocumentComment(uid, {actor, role, text, kind = 'COMMENT'}) {
    const cleanUid = String(uid || '').trim();
    const cleanText = String(text || '').trim().slice(0, 800);
    if (!cleanUid || !cleanText) throw new Error('Comment text is required.');
    let map = {};
    try {
      map = JSON.parse(this.getMeta('doc_comments_map_v1') || '{}') || {};
    } catch {
      map = {};
    }
    const list = Array.isArray(map[cleanUid]) ? map[cleanUid] : [];
    const entry = {
      id: `CMT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      actor: String(actor || 'offline@local'),
      role: String(role || 'STAFF'),
      kind: String(kind || 'COMMENT'),
      text: cleanText,
      at: new Date().toISOString(),
    };
    list.push(entry);
    map[cleanUid] = list.slice(-100);
    this.setMeta('doc_comments_map_v1', JSON.stringify(map));
    this.appendAudit('DOCUMENT_COMMENT_ADDED', entry.actor, {uid: cleanUid, kind: entry.kind});
    return map[cleanUid];
  }

  applyDirectorSignatureToDocument(
    uid,
    {actor, actorName, role, title, signatureDataUrl, includeSeal = true, note = '', finalize = true, trustAuthority = null},
  ) {
    const doc = this.getLocalDocument(uid);
    if (!doc) throw new Error('Save the document first before applying Director signature.');
    const branding = this.getHospitalBranding();
    const prof = this.getStaffProfile(actor);
    const sigImg = signatureDataUrl
      ? validateSafeImageDataUrl(signatureDataUrl, 1 * 1024 * 1024)
      : prof.signatureDataUrl || branding.directorSignatureDataUrl || '';
    const now = new Date().toISOString();
    const signoff = {
      signedBy: String(actorName || prof.fullName || branding.directorName || actor || 'Medical Director'),
      signedByUsername: String(actor || ''),
      role: String(role || 'DIRECTOR'),
      title: String(title || prof.title || branding.directorTitle || 'Hospital / Medical Director'),
      signatureDataUrl: sigImg,
      officialSealDataUrl: includeSeal ? branding.officialSealDataUrl || '' : '',
      hospitalName: branding.hospitalName,
      note: String(note || 'Approved & Officially Signed').slice(0, 300),
      signedAt: now,
    };
    const nextFormData = {
      ...(doc.formData || {}),
      __directorSignoff: signoff,
    };
    const nextStatus = finalize ? 'FINALIZED' : doc.status || 'IN_REVIEW';
    const candidate = {
      uid: doc.uid,
      templateCode: doc.template_code,
      title: doc.title,
      departmentCode: doc.department_code,
      patientName: doc.patient_name,
      patientMrn: doc.patient_mrn,
      patientDob: doc.patient_dob,
      encounterNumber: doc.encounter_number,
      status: nextStatus,
      formData: nextFormData,
      createdByEmail: actor || doc.created_by_email,
      versionNote: `Director signed by ${signoff.signedBy}${includeSeal && signoff.officialSealDataUrl ? ' + Official Seal' : ''}`,
    };
    const seal = trustAuthority ? trustAuthority.signDocument({...candidate, versionNumber: doc.version_number + 1}) : null;
    const saved = this.saveLocalDocument({
      ...candidate,
      docSha256: seal ? seal.sha256 : doc.doc_sha256,
      docSignatureB64: seal ? seal.signatureB64 : doc.doc_signature_b64,
      signerKeyId: seal ? seal.keyId : doc.signer_key_id,
      signedAt: seal ? seal.signedAt : now,
    });
    this.addDocumentComment(doc.uid, {
      actor: actor || 'director',
      role: signoff.role,
      kind: 'DIRECTOR_SIGNED',
      text: `Officially signed by ${signoff.signedBy} (${signoff.title})${note ? `: ${note}` : ''}`,
    });
    this.appendAudit('DIRECTOR_SIGNATURE_APPLIED', String(actor || 'director'), {
      uid: doc.uid,
      signedBy: signoff.signedBy,
      includeSeal: Boolean(includeSeal),
    });
    return {saved, signoff, document: this.getLocalDocument(doc.uid)};
  }

  // ─── v1.1.0 Shared Document Receiving & Treatment Lifecycle ────────────────
  getSharedLifecycleMap() {
    try {
      const raw = this.getMeta('shared_lifecycle_map_v1');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  setSharedOriginComputer(id, fromComputer) {
    if (!id || !fromComputer) return;
    const map = this.getSharedLifecycleMap();
    const cur = map[id] || {lifecycleStage: 'RECEIVED', history: []};
    if (!cur.fromComputer) {
      cur.fromComputer = String(fromComputer).slice(0, 120);
      map[id] = cur;
      this.setMeta('shared_lifecycle_map_v1', JSON.stringify(map));
    }
  }

  updateSharedLifecycle(id, {stage, actor, actorName, role, fromComputer, note, directorSigned = false}) {
    const item = this.getSharedFolderItem(id);
    if (!item) throw new Error('Shared document not found.');
    const allowedStages = new Set([
      'RECEIVED',
      'ACKNOWLEDGED',
      'IN_TREATMENT',
      'DIRECTOR_SIGNED',
      'TREATED',
      'REVISION_REQUESTED',
    ]);
    const cleanStage = String(stage || 'ACKNOWLEDGED').toUpperCase();
    if (!allowedStages.has(cleanStage)) {
      throw new Error('Invalid document lifecycle stage.');
    }
    const now = new Date().toISOString();
    const cleanActor = String(actor || 'offline@local');
    const cleanName = String(actorName || cleanActor);
    const cleanRole = String(role || 'STAFF');
    const cleanNote = String(note || '').trim().slice(0, 400);

    const map = this.getSharedLifecycleMap();
    const cur = map[item.id] || {
      fromComputer: String(fromComputer || '').slice(0, 120),
      lifecycleStage: 'RECEIVED',
      history: [],
    };
    if (fromComputer && !cur.fromComputer) cur.fromComputer = String(fromComputer).slice(0, 120);
    cur.lifecycleStage = cleanStage;
    cur.updatedAt = now;
    if (cleanStage === 'ACKNOWLEDGED') {
      cur.acknowledgedBy = cleanName;
      cur.acknowledgedAt = now;
    } else if (cleanStage === 'IN_TREATMENT') {
      if (!cur.acknowledgedAt) {
        cur.acknowledgedBy = cleanName;
        cur.acknowledgedAt = now;
      }
      cur.treatingBy = cleanName;
      cur.treatingAt = now;
    } else if (cleanStage === 'DIRECTOR_SIGNED' || directorSigned) {
      cur.directorSignedBy = cleanName;
      cur.directorSignedAt = now;
    } else if (cleanStage === 'TREATED') {
      cur.treatedBy = cleanName;
      cur.treatedAt = now;
    } else if (cleanStage === 'REVISION_REQUESTED') {
      cur.revisionRequestedBy = cleanName;
      cur.revisionRequestedAt = now;
    }
    cur.history = Array.isArray(cur.history) ? cur.history : [];
    cur.history.push({
      stage: cleanStage,
      actor: cleanActor,
      actorName: cleanName,
      role: cleanRole,
      note: cleanNote,
      at: now,
    });
    map[item.id] = cur;
    this.setMeta('shared_lifecycle_map_v1', JSON.stringify(map));

    const statusMap = {
      RECEIVED: 'OPEN',
      ACKNOWLEDGED: 'OPEN',
      IN_TREATMENT: 'IN_REVIEW',
      DIRECTOR_SIGNED: 'APPROVED',
      TREATED: 'RETURNED',
      REVISION_REQUESTED: 'IN_REVIEW',
    };
    const nextStatus = statusMap[cleanStage] || item.status;
    this.updateSharedFolderStatus(item.id, nextStatus, cleanActor);
    const labelMap = {
      ACKNOWLEDGED: 'Acknowledged receipt of document',
      IN_TREATMENT: 'Started treating / processing document',
      DIRECTOR_SIGNED: 'Director signed & officially approved document',
      TREATED: 'Marked document as Treated & Returned',
      REVISION_REQUESTED: 'Requested revision on document',
      RECEIVED: 'Document received on workstation',
    };
    this.addSharedFolderComment(item.id, {
      actor: cleanActor,
      role: cleanRole,
      text: `[${labelMap[cleanStage] || cleanStage}]${cleanNote ? ' ' + cleanNote : ''}`,
    });
    this.appendAudit('SHARED_DOCUMENT_LIFECYCLE', cleanActor, {
      id: item.id,
      stage: cleanStage,
      role: cleanRole,
    });
    return this.getSharedFolderItem(item.id);
  }

  // ─── v1.2.0 Offline Clinical Operations Suite ──────────────────────────────
  _readJsonMeta(key, fallback) {
    try {
      const raw = this.getMeta(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  _writeJsonMeta(key, value) {
    this.setMeta(key, JSON.stringify(value));
  }

  // 1. Offline Patient Directory & Longitudinal Chart Timeline
  listOfflinePatients(query = '') {
    const map = this._readJsonMeta('offline_patients_v1', {});
    const q = String(query || '').trim().toLowerCase();
    return Object.values(map)
      .filter((p) => {
        if (!q) return true;
        return (
          String(p.mrn || '').toLowerCase().includes(q) ||
          String(p.fullName || '').toLowerCase().includes(q) ||
          String(p.phone || '').toLowerCase().includes(q) ||
          String(p.bloodGroup || '').toLowerCase().includes(q) ||
          String(p.wardUnit || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  }

  upsertOfflinePatient(input = {}, actor = 'offline@local') {
    const fullName = String(input.fullName || '').trim();
    if (!fullName || fullName.length < 2) throw new Error('Patient full name is required.');
    const now = new Date().toISOString();
    const rawMrn = String(input.mrn || '').trim().toUpperCase();
    const mrn = rawMrn || `MRN-${String(Date.now()).slice(-6)}`;
    const map = this._readJsonMeta('offline_patients_v1', {});
    const existing = map[mrn];
    const record = {
      mrn,
      fullName: fullName.slice(0, 140),
      dateOfBirth: String(input.dateOfBirth || input.dob || '').trim().slice(0, 24),
      sex: String(input.sex || 'Unknown').trim().slice(0, 20),
      phone: String(input.phone || '').trim().slice(0, 40),
      bloodGroup: String(input.bloodGroup || '').trim().toUpperCase().slice(0, 12),
      allergies: String(input.allergies || '').trim().slice(0, 300),
      emergencyContact: String(input.emergencyContact || '').trim().slice(0, 160),
      wardUnit: String(input.wardUnit || '').trim().slice(0, 80),
      notes: String(input.notes || '').trim().slice(0, 500),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };
    map[mrn] = record;
    this._writeJsonMeta('offline_patients_v1', map);
    this.appendAudit('OFFLINE_PATIENT_UPSERTED', String(actor || 'offline@local'), {mrn, fullName: record.fullName});
    return record;
  }

  getPatientTimeline(mrn) {
    const cleanMrn = String(mrn || '').trim().toUpperCase();
    if (!cleanMrn) return {patient: null, events: []};
    const map = this._readJsonMeta('offline_patients_v1', {});
    const patient = map[cleanMrn] || null;
    const events = [];

    // Clinical forms & saved records
    const docs = this.listLocalDocuments(300) || [];
    for (const d of docs) {
      if (String(d.patient_mrn || '').trim().toUpperCase() === cleanMrn) {
        events.push({
          type: 'DOCUMENT',
          id: d.uid,
          title: d.title || d.template_code,
          subtitle: `${d.template_code} · ${d.department_code || 'GEN'} · ${d.status || 'DRAFT'} (v${d.version_number || 1})`,
          at: d.updated_at || d.created_at || '',
          uid: d.uid,
        });
      }
    }

    // Lab results
    const labs = this.listLabResults('');
    for (const l of labs) {
      if (String(l.patientMrn || '').trim().toUpperCase() === cleanMrn) {
        events.push({
          type: 'LAB',
          id: l.id,
          title: `Lab: ${l.panelName}`,
          subtitle: `${l.orderCode} · ${l.hasCritical ? 'CRITICAL FLAG' : l.hasAbnormal ? 'Abnormal' : 'Normal'} · ${(l.analytes || []).length} analyte(s)`,
          at: l.updatedAt || l.createdAt || '',
        });
      }
    }

    // Pharmacy dispensations
    const disps = this.listPharmacyDispensations(300);
    for (const rx of disps) {
      if (String(rx.patientMrn || '').trim().toUpperCase() === cleanMrn) {
        events.push({
          type: 'PHARMACY',
          id: rx.id,
          title: `Dispensed: ${rx.drugName} × ${rx.quantity}`,
          subtitle: `${rx.dispenseCode} · ${rx.dosage || 'As directed'} · By ${rx.dispensedBy}`,
          at: rx.dispensedAt || '',
        });
      }
    }

    // Cashier receipts / shift transactions
    const {shifts} = this.listCashierShifts();
    for (const sh of shifts) {
      for (const tx of sh.transactions || []) {
        if (String(tx.patientMrn || '').trim().toUpperCase() === cleanMrn) {
          events.push({
            type: 'BILLING',
            id: tx.id,
            title: `Payment (${tx.channel}): ${Number(tx.amount || 0).toLocaleString()} ${sh.currency}`,
            subtitle: `Shift ${sh.shiftCode}${tx.receiptNumber ? ` · Receipt ${tx.receiptNumber}` : ''}${tx.reference ? ` · Ref ${tx.reference}` : ''}`,
            at: tx.recordedAt || '',
          });
        }
      }
    }

    events.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    return {patient, events};
  }

  // 2. Offline Cashier Shift Closeout, Mobile Money & Daily Z-Report
  _recalcShiftRow(shift) {
    let cashTotal = 0;
    let mtnMomoTotal = 0;
    let mtnMomoCount = 0;
    let orangeMoneyTotal = 0;
    let orangeMoneyCount = 0;
    let cardBankTotal = 0;
    let insuranceTotal = 0;
    let refundsTotal = 0;
    for (const tx of shift.transactions || []) {
      const amt = Math.max(0, Math.round(Number(tx.amount) || 0));
      if (tx.channel === 'CASH') cashTotal += amt;
      else if (tx.channel === 'MTN_MOMO') {
        mtnMomoTotal += amt;
        mtnMomoCount += 1;
      } else if (tx.channel === 'ORANGE_MONEY') {
        orangeMoneyTotal += amt;
        orangeMoneyCount += 1;
      } else if (tx.channel === 'CARD_BANK') cardBankTotal += amt;
      else if (tx.channel === 'INSURANCE') insuranceTotal += amt;
      else if (tx.channel === 'REFUND') refundsTotal += amt;
    }
    const openingFloat = Math.max(0, Math.round(Number(shift.openingFloat) || 0));
    const expectedCash = Math.max(0, openingFloat + cashTotal - refundsTotal);
    return {
      ...shift,
      openingFloat,
      cashTotal,
      mtnMomoTotal,
      mtnMomoCount,
      orangeMoneyTotal,
      orangeMoneyCount,
      cardBankTotal,
      insuranceTotal,
      refundsTotal,
      expectedCash,
    };
  }

  listCashierShifts() {
    const rawList = this._readJsonMeta('offline_cashier_shifts_v1', []);
    const shifts = (Array.isArray(rawList) ? rawList : [])
      .map((s) => this._recalcShiftRow(s))
      .sort((a, b) => String(b.openedAt || '').localeCompare(String(a.openedAt || '')));
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const dailySummary = {
      dateIso: todayPrefix,
      currency: (shifts[0] && shifts[0].currency) || 'XAF',
      totalCash: 0,
      totalMtnMomo: 0,
      mtnMomoCount: 0,
      totalOrangeMoney: 0,
      orangeMoneyCount: 0,
      totalCardBank: 0,
      totalInsurance: 0,
      totalRefunds: 0,
      netCollected: 0,
      totalVariance: 0,
      openShiftsCount: 0,
      closedShiftsCount: 0,
    };
    for (const s of shifts) {
      const openedDay = String(s.openedAt || '').slice(0, 10);
      const closedDay = String(s.closedAt || '').slice(0, 10);
      if (openedDay !== todayPrefix && closedDay !== todayPrefix && s.status !== 'OPEN') continue;
      dailySummary.totalCash += s.cashTotal;
      dailySummary.totalMtnMomo += s.mtnMomoTotal;
      dailySummary.mtnMomoCount += s.mtnMomoCount;
      dailySummary.totalOrangeMoney += s.orangeMoneyTotal;
      dailySummary.orangeMoneyCount += s.orangeMoneyCount;
      dailySummary.totalCardBank += s.cardBankTotal;
      dailySummary.totalInsurance += s.insuranceTotal;
      dailySummary.totalRefunds += s.refundsTotal;
      if (s.status === 'OPEN') dailySummary.openShiftsCount += 1;
      else {
        dailySummary.closedShiftsCount += 1;
        dailySummary.totalVariance += Number(s.variance || 0);
      }
    }
    dailySummary.netCollected =
      dailySummary.totalCash +
      dailySummary.totalMtnMomo +
      dailySummary.totalOrangeMoney +
      dailySummary.totalCardBank +
      dailySummary.totalInsurance -
      dailySummary.totalRefunds;
    return {shifts, dailySummary};
  }

  openCashierShift(input = {}, actor = 'offline@local') {
    const list = this._readJsonMeta('offline_cashier_shifts_v1', []);
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    const shiftCode = `Z-${y}${m}${d}-${crypto.randomInt(100, 999)}`;
    const shift = this._recalcShiftRow({
      id: `SHF-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      shiftCode,
      shiftPeriod: String(input.shiftPeriod || 'MORNING').toUpperCase(),
      registerName: String(input.registerName || 'Main Cashier Desk').trim().slice(0, 100),
      cashierName: String(input.cashierName || actor || 'Cashier').trim().slice(0, 100),
      currency: String(input.currency || 'XAF').trim().toUpperCase().slice(0, 8),
      openingFloat: Math.max(0, Math.round(Number(input.openingFloat) || 0)),
      countedCash: null,
      variance: 0,
      transactions: [],
      notes: String(input.notes || '').trim().slice(0, 400),
      status: 'OPEN',
      openedAt: now.toISOString(),
      closedAt: '',
      closedBy: '',
    });
    list.unshift(shift);
    this._writeJsonMeta('offline_cashier_shifts_v1', list.slice(0, 100));
    this.appendAudit('OFFLINE_CASHIER_SHIFT_OPENED', String(actor || 'offline@local'), {
      shiftCode,
      registerName: shift.registerName,
      openingFloat: shift.openingFloat,
    });
    return shift;
  }

  recordCashierTransaction(shiftId, txInput = {}, actor = 'offline@local') {
    const list = this._readJsonMeta('offline_cashier_shifts_v1', []);
    const idx = list.findIndex((s) => s.id === shiftId);
    if (idx === -1) throw new Error('Cashier shift not found.');
    if (list[idx].status !== 'OPEN') throw new Error('Cannot post transactions to a closed shift.');
    const allowed = new Set(['CASH', 'MTN_MOMO', 'ORANGE_MONEY', 'CARD_BANK', 'INSURANCE', 'REFUND']);
    const channel = String(txInput.channel || 'CASH').toUpperCase();
    if (!allowed.has(channel)) throw new Error('Invalid payment channel.');
    const amount = Math.round(Number(txInput.amount) || 0);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Transaction amount must be positive.');
    const tx = {
      id: `TX-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      channel,
      amount,
      reference: String(txInput.reference || '').trim().slice(0, 80),
      patientName: String(txInput.patientName || '').trim().slice(0, 120),
      patientMrn: String(txInput.patientMrn || '').trim().toUpperCase().slice(0, 48),
      receiptNumber: String(txInput.receiptNumber || '').trim().slice(0, 48),
      note: String(txInput.note || '').trim().slice(0, 200),
      recordedBy: String(actor || 'offline@local'),
      recordedAt: new Date().toISOString(),
    };
    list[idx].transactions = Array.isArray(list[idx].transactions) ? list[idx].transactions : [];
    list[idx].transactions.push(tx);
    list[idx] = this._recalcShiftRow(list[idx]);
    this._writeJsonMeta('offline_cashier_shifts_v1', list);
    this.appendAudit('OFFLINE_CASHIER_TX_RECORDED', String(actor || 'offline@local'), {
      shiftCode: list[idx].shiftCode,
      channel,
      amount,
      reference: tx.reference,
    });
    return list[idx];
  }

  closeCashierShift(shiftId, {countedCash, notes = ''} = {}, actor = 'offline@local') {
    const list = this._readJsonMeta('offline_cashier_shifts_v1', []);
    const idx = list.findIndex((s) => s.id === shiftId);
    if (idx === -1) throw new Error('Cashier shift not found.');
    if (list[idx].status !== 'OPEN') throw new Error('Shift is already closed.');
    const recalc = this._recalcShiftRow(list[idx]);
    const counted = Math.max(0, Math.round(Number(countedCash ?? recalc.expectedCash) || 0));
    recalc.countedCash = counted;
    recalc.variance = counted - recalc.expectedCash;
    recalc.notes = String(notes || recalc.notes || '').trim().slice(0, 500);
    recalc.status = 'CLOSED';
    recalc.closedAt = new Date().toISOString();
    recalc.closedBy = String(actor || 'offline@local');
    list[idx] = recalc;
    this._writeJsonMeta('offline_cashier_shifts_v1', list);
    this.appendAudit('OFFLINE_CASHIER_SHIFT_CLOSED', String(actor || 'offline@local'), {
      shiftCode: recalc.shiftCode,
      expectedCash: recalc.expectedCash,
      countedCash: counted,
      variance: recalc.variance,
    });
    return recalc;
  }

  // 3. Offline Pharmacy Dispensing Queue & Automatic Stock Deduction
  _ensureSeededPharmacyInventory() {
    let items = this._readJsonMeta('offline_pharmacy_inventory_v1', null);
    if (Array.isArray(items) && items.length > 0) return items;
    const now = new Date().toISOString();
    items = [
      {sku: 'AMOX-500', name: 'Amoxicillin 500mg Capsules', form: 'Capsule', unit: 'Caps', qtyOnHand: 240, reorderLevel: 50, unitPrice: 150, batchNo: 'AMX-26A', updatedAt: now},
      {sku: 'ARTEM-80', name: 'Artemether/Lumefantrine 80/480mg', form: 'Tablet', unit: 'Packs', qtyOnHand: 85, reorderLevel: 20, unitPrice: 1800, batchNo: 'ACT-26B', updatedAt: now},
      {sku: 'PARA-500', name: 'Paracetamol 500mg Tablets', form: 'Tablet', unit: 'Tabs', qtyOnHand: 500, reorderLevel: 100, unitPrice: 50, batchNo: 'PCM-26C', updatedAt: now},
      {sku: 'CEFT-1G', name: 'Ceftriaxone 1g IV/IM Vial', form: 'Injection', unit: 'Vials', qtyOnHand: 42, reorderLevel: 15, unitPrice: 2500, batchNo: 'CFT-26A', updatedAt: now},
      {sku: 'METF-500', name: 'Metformin 500mg Tablets', form: 'Tablet', unit: 'Tabs', qtyOnHand: 180, reorderLevel: 40, unitPrice: 100, batchNo: 'MTF-26D', updatedAt: now},
      {sku: 'AMLO-5', name: 'Amlodipine 5mg Tablets', form: 'Tablet', unit: 'Tabs', qtyOnHand: 150, reorderLevel: 30, unitPrice: 120, batchNo: 'AML-26B', updatedAt: now},
      {sku: 'ORS-SACH', name: 'Oral Rehydration Salts (WHO)', form: 'Sachet', unit: 'Sachets', qtyOnHand: 110, reorderLevel: 30, unitPrice: 300, batchNo: 'ORS-26A', updatedAt: now},
      {sku: 'IBUP-400', name: 'Ibuprofen 400mg Tablets', form: 'Tablet', unit: 'Tabs', qtyOnHand: 220, reorderLevel: 50, unitPrice: 75, batchNo: 'IBU-26C', updatedAt: now},
      {sku: 'OMEP-20', name: 'Omeprazole 20mg Capsules', form: 'Capsule', unit: 'Caps', qtyOnHand: 130, reorderLevel: 30, unitPrice: 150, batchNo: 'OMP-26A', updatedAt: now},
      {sku: 'SALB-INH', name: 'Salbutamol 100mcg Inhaler', form: 'Inhaler', unit: 'Units', qtyOnHand: 18, reorderLevel: 8, unitPrice: 3200, batchNo: 'SLB-26A', updatedAt: now},
    ];
    this._writeJsonMeta('offline_pharmacy_inventory_v1', items);
    return items;
  }

  listPharmacyInventory(query = '') {
    const items = this._ensureSeededPharmacyInventory();
    const q = String(query || '').trim().toLowerCase();
    return items
      .filter((it) => {
        if (!q) return true;
        return (
          String(it.sku || '').toLowerCase().includes(q) ||
          String(it.name || '').toLowerCase().includes(q) ||
          String(it.form || '').toLowerCase().includes(q)
        );
      })
      .map((it) => ({
        ...it,
        lowStock: Number(it.qtyOnHand || 0) <= Number(it.reorderLevel || 0),
      }))
      .sort((a, b) => Number(b.lowStock) - Number(a.lowStock) || String(a.name).localeCompare(String(b.name)));
  }

  upsertPharmacyItem(input = {}, actor = 'offline@local') {
    const items = this._ensureSeededPharmacyInventory();
    const name = String(input.name || '').trim();
    if (!name) throw new Error('Medication name is required.');
    const sku = String(input.sku || name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)).toUpperCase();
    const now = new Date().toISOString();
    const idx = items.findIndex((it) => it.sku === sku);
    const next = {
      sku,
      name: name.slice(0, 140),
      form: String(input.form || 'Tablet').trim().slice(0, 40),
      unit: String(input.unit || 'Units').trim().slice(0, 24),
      qtyOnHand: Math.max(0, Math.round(Number(input.qtyOnHand) || 0)),
      reorderLevel: Math.max(0, Math.round(Number(input.reorderLevel) || 10)),
      unitPrice: Math.max(0, Math.round(Number(input.unitPrice) || 0)),
      batchNo: String(input.batchNo || '').trim().slice(0, 40),
      updatedAt: now,
    };
    if (idx >= 0) {
      if (input.addStock) {
        next.qtyOnHand = Math.max(0, Number(items[idx].qtyOnHand || 0) + Math.round(Number(input.addStock) || 0));
      }
      items[idx] = {...items[idx], ...next};
    } else {
      items.push(next);
    }
    this._writeJsonMeta('offline_pharmacy_inventory_v1', items);
    this.appendAudit('OFFLINE_PHARMACY_STOCK_UPDATED', String(actor || 'offline@local'), {
      sku,
      qtyOnHand: next.qtyOnHand,
    });
    return {...next, lowStock: next.qtyOnHand <= next.reorderLevel};
  }

  listPharmacyDispensations(limit = 80) {
    const list = this._readJsonMeta('offline_pharmacy_dispensations_v1', []);
    return (Array.isArray(list) ? list : []).slice(0, limit);
  }

  dispensePharmacyPrescription(input = {}, actor = 'offline@local') {
    const items = this._ensureSeededPharmacyInventory();
    const sku = String(input.sku || '').trim().toUpperCase();
    const idx = items.findIndex((it) => it.sku === sku);
    if (idx === -1) throw new Error('Selected medication not found in local formulary.');
    const qty = Math.round(Number(input.quantity) || 0);
    if (!Number.isFinite(qty) || qty <= 0) throw new Error('Dispense quantity must be greater than zero.');
    const currentQty = Number(items[idx].qtyOnHand || 0);
    if (qty > currentQty) {
      throw new Error(`Insufficient stock for ${items[idx].name} (only ${currentQty} ${items[idx].unit} on hand).`);
    }
    const patientName = String(input.patientName || '').trim();
    if (!patientName) throw new Error('Patient name is required to dispense.');
    const now = new Date().toISOString();
    items[idx].qtyOnHand = currentQty - qty;
    items[idx].updatedAt = now;
    this._writeJsonMeta('offline_pharmacy_inventory_v1', items);

    const lowStockTriggered = items[idx].qtyOnHand <= Number(items[idx].reorderLevel || 0);
    const disp = {
      id: `DSP-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
      dispenseCode: `RX-${String(Date.now()).slice(-6)}`,
      sku: items[idx].sku,
      drugName: items[idx].name,
      unit: items[idx].unit,
      quantity: qty,
      totalCost: qty * Number(items[idx].unitPrice || 0),
      remainingStock: items[idx].qtyOnHand,
      lowStockTriggered,
      patientName: patientName.slice(0, 120),
      patientMrn: String(input.patientMrn || '').trim().toUpperCase().slice(0, 48),
      dosage: String(input.dosage || '1 tab twice daily').trim().slice(0, 160),
      prescriber: String(input.prescriber || '').trim().slice(0, 100),
      dispensedBy: String(actor || 'offline@local'),
      dispensedAt: now,
    };
    const log = this._readJsonMeta('offline_pharmacy_dispensations_v1', []);
    log.unshift(disp);
    this._writeJsonMeta('offline_pharmacy_dispensations_v1', log.slice(0, 300));
    this.appendAudit('OFFLINE_PHARMACY_DISPENSED', String(actor || 'offline@local'), {
      dispenseCode: disp.dispenseCode,
      sku: disp.sku,
      quantity: qty,
      remainingStock: disp.remainingStock,
    });
    return {dispensation: disp, item: {...items[idx], lowStock: lowStockTriggered}};
  }

  // 4. Offline Lab Result Entry with Automatic Reference-Range Flags
  evaluateLabAnalyteFlag(rawValue, refLow, refHigh, critLow, critHigh) {
    const str = String(rawValue ?? '').trim();
    if (!str) return 'PENDING';
    const num = Number(str.replace(/,/g, ''));
    if (!Number.isFinite(num)) {
      if (/\b(positive|reactive|detected|abnormal|critical)\b/i.test(str) && !/\b(non[\s-]?reactive|negative|not\s+detected)\b/i.test(str)) {
        return 'ABNORMAL';
      }
      return 'NORMAL';
    }
    const cLow = critLow !== '' && critLow !== null && critLow !== undefined ? Number(critLow) : NaN;
    const cHigh = critHigh !== '' && critHigh !== null && critHigh !== undefined ? Number(critHigh) : NaN;
    const rLow = refLow !== '' && refLow !== null && refLow !== undefined ? Number(refLow) : NaN;
    const rHigh = refHigh !== '' && refHigh !== null && refHigh !== undefined ? Number(refHigh) : NaN;
    if (Number.isFinite(cLow) && num <= cLow) return 'CRITICAL_LOW';
    if (Number.isFinite(cHigh) && num >= cHigh) return 'CRITICAL_HIGH';
    if (Number.isFinite(rLow) && num < rLow) return 'LOW';
    if (Number.isFinite(rHigh) && num > rHigh) return 'HIGH';
    return 'NORMAL';
  }

  listLabResults(query = '') {
    const list = this._readJsonMeta('offline_lab_results_v1', []);
    const q = String(query || '').trim().toLowerCase();
    return (Array.isArray(list) ? list : [])
      .filter((r) => {
        if (!q) return true;
        return (
          String(r.orderCode || '').toLowerCase().includes(q) ||
          String(r.patientName || '').toLowerCase().includes(q) ||
          String(r.patientMrn || '').toLowerCase().includes(q) ||
          String(r.panelName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  }

  saveLabResult(input = {}, actor = 'offline@local') {
    const patientName = String(input.patientName || '').trim();
    const panelName = String(input.panelName || '').trim();
    if (!patientName || !panelName) throw new Error('Patient name and Lab Panel name are required.');
    const list = this._readJsonMeta('offline_lab_results_v1', []);
    const now = new Date().toISOString();
    const id = input.id || `LAB-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const rawAnalytes = Array.isArray(input.analytes) ? input.analytes : [];
    const analytes = rawAnalytes
      .filter((a) => a && String(a.name || '').trim())
      .map((a) => {
        const flag = this.evaluateLabAnalyteFlag(a.value, a.refLow, a.refHigh, a.critLow, a.critHigh);
        return {
          name: String(a.name).trim().slice(0, 100),
          value: String(a.value ?? '').trim().slice(0, 48),
          unit: String(a.unit || '').trim().slice(0, 32),
          refLow: a.refLow !== undefined && a.refLow !== null ? String(a.refLow).trim() : '',
          refHigh: a.refHigh !== undefined && a.refHigh !== null ? String(a.refHigh).trim() : '',
          critLow: a.critLow !== undefined && a.critLow !== null ? String(a.critLow).trim() : '',
          critHigh: a.critHigh !== undefined && a.critHigh !== null ? String(a.critHigh).trim() : '',
          flag,
        };
      });
    const hasCritical = analytes.some((a) => a.flag === 'CRITICAL_LOW' || a.flag === 'CRITICAL_HIGH');
    const hasAbnormal = hasCritical || analytes.some((a) => a.flag === 'LOW' || a.flag === 'HIGH' || a.flag === 'ABNORMAL');

    const idx = list.findIndex((r) => r.id === id);
    const record = {
      id,
      orderCode: (idx >= 0 && list[idx].orderCode) || String(input.orderCode || `LAB-${String(Date.now()).slice(-6)}`),
      patientName: patientName.slice(0, 140),
      patientMrn: String(input.patientMrn || '').trim().toUpperCase().slice(0, 48),
      panelName: panelName.slice(0, 140),
      specimenType: String(input.specimenType || 'Whole Blood').trim().slice(0, 60),
      orderedBy: String(input.orderedBy || '').trim().slice(0, 100),
      verifiedBy: String(input.verifiedBy || actor || 'Lab Scientist').trim().slice(0, 100),
      status: String(input.status || (analytes.length ? 'VERIFIED' : 'PENDING')).toUpperCase(),
      notes: String(input.notes || '').trim().slice(0, 500),
      analytes,
      hasCritical,
      hasAbnormal,
      createdAt: idx >= 0 ? list[idx].createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) list[idx] = record;
    else list.unshift(record);
    this._writeJsonMeta('offline_lab_results_v1', list.slice(0, 250));
    this.appendAudit('OFFLINE_LAB_RESULT_SAVED', String(actor || 'offline@local'), {
      orderCode: record.orderCode,
      panelName: record.panelName,
      hasCritical,
      hasAbnormal,
    });
    return record;
  }

  // 5. LAN Real-Time Instant Messaging & Urgent Ward Alerts
  listLanMessages(channel = 'ALL', limit = 120) {
    const list = this._readJsonMeta('offline_lan_messages_v1', []);
    const cleanCh = String(channel || 'ALL').toUpperCase();
    return (Array.isArray(list) ? list : [])
      .filter((m) => cleanCh === 'ALL' || String(m.channel || 'ALL_WARDS').toUpperCase() === cleanCh)
      .slice(0, limit);
  }

  saveLanMessage(input = {}) {
    const text = String(input.text || '').trim();
    if (!text) throw new Error('Message text is required.');
    const list = this._readJsonMeta('offline_lan_messages_v1', []);
    const id = String(input.id || `MSG-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`);
    const existing = list.find((m) => m.id === id);
    if (existing) return existing;
    const priority = ['NORMAL', 'URGENT', 'STAT'].includes(String(input.priority || 'NORMAL').toUpperCase())
      ? String(input.priority).toUpperCase()
      : 'NORMAL';
    const msg = {
      id,
      channel: String(input.channel || 'ALL_WARDS').toUpperCase().slice(0, 40),
      priority,
      text: text.slice(0, 800),
      senderName: String(input.senderName || 'Staff').slice(0, 100),
      senderRole: String(input.senderRole || 'STAFF').slice(0, 40),
      senderComputer: String(input.senderComputer || '').slice(0, 100),
      patientMrn: String(input.patientMrn || '').trim().toUpperCase().slice(0, 48),
      acknowledgedBy: String(input.acknowledgedBy || ''),
      acknowledgedAt: String(input.acknowledgedAt || ''),
      createdAt: String(input.createdAt || new Date().toISOString()),
    };
    list.unshift(msg);
    this._writeJsonMeta('offline_lan_messages_v1', list.slice(0, 300));
    this.appendAudit(priority === 'NORMAL' ? 'LAN_CHAT_MESSAGE' : 'LAN_URGENT_WARD_ALERT', msg.senderName, {
      id: msg.id,
      channel: msg.channel,
      priority: msg.priority,
    });
    return msg;
  }

  acknowledgeLanMessage(id, actor = 'offline@local') {
    const list = this._readJsonMeta('offline_lan_messages_v1', []);
    const idx = list.findIndex((m) => m.id === id);
    if (idx === -1) throw new Error('Message not found.');
    list[idx].acknowledgedBy = String(actor || 'Staff');
    list[idx].acknowledgedAt = new Date().toISOString();
    this._writeJsonMeta('offline_lan_messages_v1', list);
    return list[idx];
  }

  // ─── v1.3.0 Local Duplicate Patient Detection & Bidirectional Ops Sync ─────
  _phoneticSoundex(raw) {
    const clean = String(raw || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (!clean) return '';
    const map = {
      B: '1', F: '1', P: '1', V: '1',
      C: '2', G: '2', J: '2', K: '2', Q: '2', S: '2', X: '2', Z: '2',
      D: '3', T: '3',
      L: '4',
      M: '5', N: '5',
      R: '6',
    };
    let out = clean[0];
    let prev = map[clean[0]] || '';
    for (let i = 1; i < clean.length && out.length < 4; i += 1) {
      const code = map[clean[i]] || '';
      if (code && code !== prev) out += code;
      prev = code;
    }
    return out.padEnd(4, '0');
  }

  findLocalDuplicatePatients(input = {}) {
    const mrn = String(input.mrn || '').trim().toUpperCase();
    const fullName = String(input.fullName || '').trim().toLowerCase();
    const nameTokens = fullName.split(/\s+/).filter((t) => t.length >= 2);
    const firstSdx = nameTokens[0] ? this._phoneticSoundex(nameTokens[0]) : '';
    const lastSdx = nameTokens.length > 1 ? this._phoneticSoundex(nameTokens[nameTokens.length - 1]) : firstSdx;
    const dob = String(input.dateOfBirth || input.dob || '').trim();
    const phoneDigits = String(input.phone || '').replace(/\D+/g, '');

    if (!mrn && nameTokens.length === 0 && phoneDigits.length < 7) return [];

    const map = this._readJsonMeta('offline_patients_v1', {});
    const matches = [];
    for (const p of Object.values(map)) {
      let score = 0;
      const reasons = [];

      const pMrn = String(p.mrn || '').trim().toUpperCase();
      if (mrn && pMrn === mrn) {
        score += 100;
        reasons.push('Exact MRN match');
      }

      const pPhoneDigits = String(p.phone || '').replace(/\D+/g, '');
      if (phoneDigits.length >= 7 && pPhoneDigits.length >= 7) {
        if (phoneDigits === pPhoneDigits || pPhoneDigits.endsWith(phoneDigits.slice(-8))) {
          score += 50;
          reasons.push('Matching phone number');
        }
      }

      const pName = String(p.fullName || '').trim().toLowerCase();
      if (fullName && pName === fullName) {
        score += 65;
        reasons.push('Exact name match');
      } else if (nameTokens.length > 0 && pName) {
        const pTokens = pName.split(/\s+/).filter((t) => t.length >= 2);
        const pFirstSdx = pTokens[0] ? this._phoneticSoundex(pTokens[0]) : '';
        const pLastSdx = pTokens.length > 1 ? this._phoneticSoundex(pTokens[pTokens.length - 1]) : pFirstSdx;
        if (
          (firstSdx && firstSdx === pFirstSdx && lastSdx && lastSdx === pLastSdx) ||
          (firstSdx && firstSdx === pLastSdx && lastSdx && lastSdx === pFirstSdx)
        ) {
          score += 40;
          reasons.push('Similar phonetic name');
        }
      }

      const pDob = String(p.dateOfBirth || '').trim();
      if (dob && pDob && dob === pDob) {
        score += 30;
        reasons.push('Same date of birth');
      }

      if (score >= 45) {
        matches.push({
          mrn: p.mrn,
          fullName: p.fullName,
          dateOfBirth: p.dateOfBirth || '',
          phone: p.phone || '',
          score: Math.min(100, score),
          reasons,
        });
      }
    }

    return matches
      .sort((a, b) => b.score - a.score || String(a.fullName).localeCompare(String(b.fullName)))
      .slice(0, 5);
  }

  getOpsSyncConflicts() {
    const list = this._readJsonMeta('ops_sync_conflicts_v1', []);
    return Array.isArray(list) ? list : [];
  }

  applyOpsSyncServerDelta(serverDelta = {}, conflicts = [], actor = 'cloud-sync@opescdms.com') {
    const safeConflicts = Array.isArray(conflicts) ? conflicts : [];
    const conflictKeys = new Set(
      safeConflicts
        .filter((c) => c && c.entityType && c.key)
        .map((c) => `${String(c.entityType).toUpperCase()}:${String(c.key).toUpperCase()}`),
    );
    const applied = {patients: 0, shifts: 0, pharmacy: 0, labs: 0};
    const now = new Date().toISOString();

    // Patients
    if (Array.isArray(serverDelta.patients) && serverDelta.patients.length > 0) {
      const map = this._readJsonMeta('offline_patients_v1', {});
      for (const sp of serverDelta.patients) {
        const mrn = String(sp && sp.mrn || '').trim().toUpperCase();
        if (!mrn || conflictKeys.has(`PATIENT:${mrn}`)) continue;
        const existing = map[mrn];
        map[mrn] = {
          mrn,
          fullName: String(sp.fullName || (existing && existing.fullName) || mrn).trim().slice(0, 140),
          dateOfBirth: String(sp.dateOfBirth || sp.dob || (existing && existing.dateOfBirth) || '').trim().slice(0, 24),
          sex: String(sp.sex || (existing && existing.sex) || 'Unknown').trim().slice(0, 20),
          phone: String(sp.phone !== undefined ? sp.phone : (existing && existing.phone) || '').trim().slice(0, 40),
          bloodGroup: String(sp.bloodGroup !== undefined ? sp.bloodGroup : (existing && existing.bloodGroup) || '')
            .trim()
            .toUpperCase()
            .slice(0, 12),
          allergies: String(sp.allergies !== undefined ? sp.allergies : (existing && existing.allergies) || '')
            .trim()
            .slice(0, 300),
          emergencyContact: String(
            sp.emergencyContact !== undefined ? sp.emergencyContact : (existing && existing.emergencyContact) || '',
          )
            .trim()
            .slice(0, 160),
          wardUnit: String(sp.wardUnit !== undefined ? sp.wardUnit : (existing && existing.wardUnit) || '')
            .trim()
            .slice(0, 80),
          notes: String(sp.notes !== undefined ? sp.notes : (existing && existing.notes) || '').trim().slice(0, 500),
          createdAt: (existing && existing.createdAt) || sp.createdAt || now,
          updatedAt: String(sp.updatedAt || now),
        };
        applied.patients += 1;
      }
      this._writeJsonMeta('offline_patients_v1', map);
    }

    // Pharmacy Inventory
    if (Array.isArray(serverDelta.pharmacyInventory) && serverDelta.pharmacyInventory.length > 0) {
      const items = this._ensureSeededPharmacyInventory();
      for (const si of serverDelta.pharmacyInventory) {
        const sku = String(si && si.sku || '').trim().toUpperCase();
        if (!sku || conflictKeys.has(`PHARMACY:${sku}`)) continue;
        const idx = items.findIndex((it) => String(it.sku || '').toUpperCase() === sku);
        const existing = idx >= 0 ? items[idx] : null;
        const nextItem = {
          sku,
          name: String(si.name || (existing && existing.name) || sku).trim().slice(0, 140),
          form: String(si.form || (existing && existing.form) || 'Tablet').trim().slice(0, 40),
          unit: String(si.unit || (existing && existing.unit) || 'Units').trim().slice(0, 24),
          qtyOnHand: Math.max(0, Math.round(Number(si.qtyOnHand !== undefined ? si.qtyOnHand : (existing && existing.qtyOnHand) || 0))),
          reorderLevel: Math.max(
            0,
            Math.round(Number(si.reorderLevel !== undefined ? si.reorderLevel : (existing && existing.reorderLevel) || 10)),
          ),
          unitPrice: Math.max(
            0,
            Math.round(Number(si.unitPrice !== undefined ? si.unitPrice : (existing && existing.unitPrice) || 0)),
          ),
          batchNo: String(si.batchNo !== undefined ? si.batchNo : (existing && existing.batchNo) || '').trim().slice(0, 40),
          updatedAt: String(si.updatedAt || now),
        };
        if (idx >= 0) items[idx] = {...existing, ...nextItem};
        else items.push(nextItem);
        applied.pharmacy += 1;
      }
      this._writeJsonMeta('offline_pharmacy_inventory_v1', items);
    }

    // Lab Results
    if (Array.isArray(serverDelta.labResults) && serverDelta.labResults.length > 0) {
      const list = this._readJsonMeta('offline_lab_results_v1', []);
      for (const sl of serverDelta.labResults) {
        const orderCode = String(sl && sl.orderCode || '').trim().toUpperCase();
        if (!orderCode) continue;
        const idx = list.findIndex((l) => String(l.orderCode || '').toUpperCase() === orderCode);
        const existing = idx >= 0 ? list[idx] : null;
        const record = {
          id: (existing && existing.id) || `LAB-${orderCode}`,
          orderCode,
          patientName: String(sl.patientName || (existing && existing.patientName) || 'Patient').trim().slice(0, 140),
          patientMrn: String(sl.patientMrn || (existing && existing.patientMrn) || '').trim().toUpperCase().slice(0, 48),
          panelName: String(sl.panelName || (existing && existing.panelName) || 'Lab Panel').trim().slice(0, 140),
          specimenType: String(sl.specimenType || (existing && existing.specimenType) || 'Whole Blood').trim().slice(0, 60),
          orderedBy: String(sl.orderedBy || (existing && existing.orderedBy) || '').trim().slice(0, 100),
          verifiedBy: String(sl.verifiedBy || (existing && existing.verifiedBy) || 'Web Server').trim().slice(0, 100),
          status: String(sl.status || (existing && existing.status) || 'VERIFIED').toUpperCase(),
          notes: String(sl.summary || sl.notes || (existing && existing.notes) || '').trim().slice(0, 500),
          analytes: Array.isArray(existing && existing.analytes) ? existing.analytes : [],
          hasCritical: Boolean(sl.hasCritical || (existing && existing.hasCritical)),
          hasAbnormal: Boolean(sl.hasAbnormal || (existing && existing.hasAbnormal)),
          createdAt: (existing && existing.createdAt) || sl.createdAt || now,
          updatedAt: String(sl.updatedAt || now),
        };
        if (idx >= 0) list[idx] = record;
        else list.unshift(record);
        applied.labs += 1;
      }
      this._writeJsonMeta('offline_lab_results_v1', list.slice(0, 250));
    }

    // Cashier Shifts
    if (Array.isArray(serverDelta.cashierShifts) && serverDelta.cashierShifts.length > 0) {
      const list = this._readJsonMeta('offline_cashier_shifts_v1', []);
      for (const ss of serverDelta.cashierShifts) {
        const shiftCode = String(ss && ss.shiftCode || '').trim();
        if (!shiftCode) continue;
        const idx = list.findIndex((s) => String(s.shiftCode || '') === shiftCode);
        const existing = idx >= 0 ? list[idx] : null;
        const txs = Array.isArray(ss.transactions)
          ? ss.transactions
          : existing && Array.isArray(existing.transactions)
            ? existing.transactions
            : [];
        const merged = this._recalcShiftRow({
          id: (existing && existing.id) || `SHF-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
          shiftCode,
          shiftPeriod: String(ss.shiftPeriod || (existing && existing.shiftPeriod) || 'MORNING').toUpperCase(),
          registerName: String(ss.registerName || (existing && existing.registerName) || 'Main Cashier Desk').trim().slice(0, 100),
          cashierName: String(ss.cashierName || (existing && existing.cashierName) || 'Cashier').trim().slice(0, 100),
          currency: String(ss.currency || (existing && existing.currency) || 'XAF').trim().toUpperCase().slice(0, 8),
          openingFloat: Math.max(0, Math.round(Number(ss.openingFloat !== undefined ? ss.openingFloat : (existing && existing.openingFloat) || 0))),
          countedCash:
            ss.countedCash !== null && ss.countedCash !== undefined
              ? Math.round(Number(ss.countedCash))
              : existing
                ? existing.countedCash
                : null,
          variance: Math.round(Number(ss.variance !== undefined ? ss.variance : (existing && existing.variance) || 0)),
          transactions: txs,
          notes: String(ss.notes !== undefined ? ss.notes : (existing && existing.notes) || '').trim().slice(0, 400),
          status: String(ss.status || (existing && existing.status) || 'OPEN').toUpperCase() === 'CLOSED' ? 'CLOSED' : 'OPEN',
          openedAt: String(ss.openedAt || (existing && existing.openedAt) || now),
          closedAt: String(ss.closedAt || (existing && existing.closedAt) || ''),
          closedBy: String(ss.closedBy || (existing && existing.closedBy) || ''),
        });
        if (idx >= 0) list[idx] = merged;
        else list.unshift(merged);
        applied.shifts += 1;
      }
      this._writeJsonMeta('offline_cashier_shifts_v1', list.slice(0, 100));
    }

    this._writeJsonMeta('ops_sync_conflicts_v1', safeConflicts);
    this.appendAudit('DESKTOP_OPS_CLOUD_SYNC_MERGED', String(actor || 'cloud-sync@opescdms.com'), {
      applied,
      conflictCount: safeConflicts.length,
    });
    return {applied, conflictCount: safeConflicts.length, conflicts: safeConflicts};
  }

  // v1.6.0 Offline Specialty & Diagnostics Parity (OR, Blood, Maternity, Peds, Biomed, Roster, Civil Registry, RIS, Referrals)
  listSpecialtyRecords(domain = 'ALL') {
    const allowed = new Set([
      'OR_CASE',
      'BLOOD_UNIT',
      'PARTOGRAPH',
      'PEDIATRICS',
      'BIOMED_ASSET',
      'ROSTER_SHIFT',
      'CREDENTIAL',
      'CIVIL_CERT',
      'RADIOLOGY',
      'REFERRAL',
      'MORTUARY',
    ]);
    const all = this._readJsonMeta('offline_specialty_records_v1', []);
    const safe = Array.isArray(all) ? all : [];
    const key = String(domain || 'ALL').toUpperCase();
    if (key === 'ALL' || !allowed.has(key)) return safe;
    return safe.filter((r) => String(r.domain || '').toUpperCase() === key);
  }

  upsertSpecialtyRecord(domain, payload = {}, actor = 'offline@local') {
    const key = String(domain || 'OR_CASE').toUpperCase();
    const list = this._readJsonMeta('offline_specialty_records_v1', []);
    const safe = Array.isArray(list) ? list : [];
    const now = new Date().toISOString();
    const id = String(payload.id || `${key}-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`);
    const idx = safe.findIndex((r) => r.id === id);
    const next = {
      ...(idx >= 0 ? safe[idx] : {}),
      ...payload,
      id,
      domain: key,
      updatedBy: String(actor || 'offline@local'),
      updatedAt: now,
      createdAt: idx >= 0 ? safe[idx].createdAt : now,
    };
    if (idx >= 0) safe[idx] = next;
    else safe.unshift(next);
    this._writeJsonMeta('offline_specialty_records_v1', safe.slice(0, 600));
    this.appendAudit('OFFLINE_SPECIALTY_SAVED', String(actor || 'offline@local'), {domain: key, id});
    return next;
  }

  close() {
    if (this.fallback) {
      this.fallback.close();
      return;
    }
    if (this.db) {
      try {
        this.db.pragma('wal_checkpoint(TRUNCATE)');
      } catch {
        // Ignore checkpoint errors if already closing
      }
      try {
        this.db.close();
      } finally {
        this.db = null;
      }
      if (this.dbPath && fs.existsSync(this.dbPath)) {
        try {
          writeSealedSnapshot(this.dbPath, `${this.dbPath}.bak`, this.sealKey);
          this.hardenFilePermissions(this.dbPath);
        } catch {
          // Non-fatal snapshot failure on shutdown
        }
      }
    }
  }
}

module.exports = {
  LocalOpesDatabase,
  resolveSeedPath,
  HOSPITAL_ROLES,
  sanitizeStoredFilename,
  DEFAULT_HOSPITAL_BRANDING,
  DEFAULT_FLEET_POLICY,
};
