/**
 * Local SQLite database bootstrap for OPES CDMS Desktop (v1.0.3).
 *
 * - Primary engine: `better-sqlite3` (WAL mode) at `<userData>/opes-cdms-local.db`.
 * - Pre-seeds all 31 departments and 1,446+ clinical form templates from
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

const QUICK_LAUNCH_KEYWORDS = [
  'outpatient consultation',
  'inpatient admission',
  'triage',
  'laboratory',
  'prescription',
  'discharge summary',
];

function pickQuickLaunchTemplates(allRows) {
  const chosen = [];
  const used = new Set();
  for (const kw of QUICK_LAUNCH_KEYWORDS) {
    const match = allRows.find(
      (t) => !used.has(t.code) && `${t.title} ${t.category || ''}`.toLowerCase().includes(kw),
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
  constructor(userDataDir, appRoot) {
    fs.mkdirSync(userDataDir, {recursive: true});
    this.dbPath = path.join(userDataDir, 'opes-cdms-local.json');
    this.appRoot = appRoot;
    this.storageEngine = 'Local File Database (Fallback)';
    this.state = {
      meta: {},
      departments: [],
      templates: {},
      localDocuments: {},
      localStaff: {},
      auditEvents: [],
      licenseState: null,
    };
    this.load();
    this.seedIfEmpty();
  }

  load() {
    if (!fs.existsSync(this.dbPath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.dbPath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        this.state = {
          meta: parsed.meta || {},
          departments: Array.isArray(parsed.departments) ? parsed.departments : [],
          templates: parsed.templates || {},
          localDocuments: parsed.localDocuments || {},
          localStaff: parsed.localStaff || {},
          auditEvents: Array.isArray(parsed.auditEvents) ? parsed.auditEvents : [],
          licenseState: parsed.licenseState || null,
        };
      }
    } catch {
      // Preserve fresh state
    }
  }

  persist() {
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state), 'utf8');
    fs.renameSync(tmpPath, this.dbPath);
  }

  seedIfEmpty(force = false) {
    const existingCount = Object.keys(this.state.templates).length;
    if (!force && existingCount >= 100 && this.state.departments.length > 0) {
      return {seeded: false, templates: existingCount, departments: this.state.departments.length};
    }
    const loaded = readSeedPayload(this.appRoot);
    if (!loaded) {
      return {seeded: false, templates: existingCount, departments: this.state.departments.length};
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
    return {
      templates: Object.keys(this.state.templates).length,
      departments: this.state.departments.length,
      documents: docs.length,
      pendingSync: docs.filter((d) => d.sync_state === 'PENDING').length,
      staffCount: Object.keys(this.state.localStaff).length,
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

  searchTemplates(query = '', departmentCode = '', limit = 100, offset = 0) {
    const cleanLimit = Math.min(Math.max(Number(limit) || 100, 1), 300);
    const cleanOffset = Math.max(Number(offset) || 0, 0);
    const q = String(query || '').trim().toLowerCase();
    const dept = String(departmentCode || '').trim();
    const matches = Object.values(this.state.templates).filter((t) => {
      if (dept && t.department_code !== dept) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        (t.category || '').toLowerCase().includes(q) ||
        t.department_code.toLowerCase().includes(q)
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
      description: t.description,
    }));
    return {items, total: matches.length, offset: cleanOffset, limit: cleanLimit};
  }

  getQuickLaunchTemplates() {
    const all = Object.values(this.state.templates).map((t) => ({
      code: t.code,
      title: t.title,
      department_code: t.department_code,
      document_type: t.document_type,
      category: t.category,
      current_version: t.current_version,
      description: t.description,
    }));
    return pickQuickLaunchTemplates(all);
  }

  getTemplate(code) {
    const row = this.state.templates[String(code || '')];
    if (!row) return null;
    return {...row, schemaJson: JSON.parse(row.schema_json || '{}')};
  }

  listLocalStaff() {
    return Object.values(this.state.localStaff).map((s) => ({
      staff_id: s.staff_id,
      full_name: s.full_name,
      role: s.role,
      created_at: s.created_at,
      last_login_at: s.last_login_at,
    }));
  }

  upsertLocalStaff({staffId, fullName, role, pin}) {
    const id = String(staffId || '').trim().toLowerCase();
    if (!id || id.length < 2) throw new Error('Staff ID or email must be at least 2 characters.');
    const cleanPin = String(pin || '').trim();
    if (cleanPin.length < 4) throw new Error('Local PIN must be at least 4 characters.');
    const now = new Date().toISOString();
    const {salt, hash} = hashPinSecret(cleanPin);
    const existing = this.state.localStaff[id];
    this.state.localStaff[id] = {
      staff_id: id,
      full_name: String(fullName || staffId).trim(),
      role: String(role || 'Clinician').trim(),
      pin_hash: hash,
      pin_salt: salt,
      created_at: existing ? existing.created_at : now,
      last_login_at: existing ? existing.last_login_at : null,
    };
    this.appendAudit('LOCAL_STAFF_PIN_SET', id, {fullName: this.state.localStaff[id].full_name});
    this.persist();
    return {staffId: id, fullName: this.state.localStaff[id].full_name, role: this.state.localStaff[id].role};
  }

  verifyLocalStaffPin({staffId, pin}) {
    const id = String(staffId || '').trim().toLowerCase();
    const rec = this.state.localStaff[id];
    if (!rec || !verifyPinSecret(pin, rec.pin_salt, rec.pin_hash)) {
      return null;
    }
    rec.last_login_at = new Date().toISOString();
    this.appendAudit('LOCAL_STAFF_SIGNED_IN', id, {role: rec.role});
    this.persist();
    return {staffId: rec.staff_id, fullName: rec.full_name, role: rec.role};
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
      created_by_email: doc.createdByEmail || 'offline@local',
      created_at: existing ? existing.created_at : now,
      updated_at: now,
    };
    this.appendAudit('LOCAL_DOCUMENT_SAVED', doc.createdByEmail || 'offline@local', {
      uid,
      templateCode: doc.templateCode,
      versionNumber: nextVersion,
    });
    this.persist();
    return {uid, versionNumber: nextVersion, syncState: 'PENDING', updatedAt: now};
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

  getPendingSyncDocuments() {
    return Object.values(this.state.localDocuments)
      .filter((r) => r.sync_state === 'PENDING')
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
        row.server_version_number = item.versionNumber;
        row.updated_at = now;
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
        created_by_email: existing ? existing.created_by_email : sourceAuthor,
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
  constructor(userDataDir, appRoot) {
    fs.mkdirSync(userDataDir, {recursive: true});
    this.userDataDir = userDataDir;
    this.appRoot = appRoot;
    this.fallback = null;

    if (BetterSqlite3) {
      try {
        this.dbPath = path.join(userDataDir, 'opes-cdms-local.db');
        this.db = new BetterSqlite3(this.dbPath);
        this.db.pragma('journal_mode = WAL');
        this.db.pragma('foreign_keys = ON');
        this.storageEngine = 'SQLite (WAL)';
        this.initSchema();
        this.seedIfEmpty(false);
        this.ensureInstallTimestamp();
        return;
      } catch (err) {
        sqliteLoadError = err && err.message ? err.message : String(err);
        this.db = null;
      }
    }

    this.fallback = new JsonFallbackStore(userDataDir, appRoot);
    this.dbPath = this.fallback.dbPath;
    this.storageEngine = this.fallback.storageEngine;
    this.ensureInstallTimestamp();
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
        created_by_email TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_docs_sync ON local_documents(sync_state);

      CREATE TABLE IF NOT EXISTS local_staff (
        staff_id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'Clinician',
        pin_hash TEXT NOT NULL,
        pin_salt TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_login_at TEXT
      );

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
  }

  seedIfEmpty(force = false) {
    if (this.fallback) return this.fallback.seedIfEmpty(force);

    const countRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM templates').get();
    const deptRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM departments').get();
    if (!force && countRow && countRow.cnt >= 100 && deptRow && deptRow.cnt > 0) {
      return {seeded: false, templates: countRow.cnt, departments: deptRow.cnt};
    }

    const loaded = readSeedPayload(this.appRoot);
    if (!loaded) {
      return {seeded: false, templates: countRow ? countRow.cnt : 0, departments: deptRow ? deptRow.cnt : 0};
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
    const auditCount = this.db.prepare('SELECT COUNT(*) AS cnt FROM audit_events').get().cnt;
    return {
      templates,
      departments,
      documents,
      pendingSync,
      staffCount,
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

  searchTemplates(query = '', departmentCode = '', limit = 100, offset = 0) {
    if (this.fallback) return this.fallback.searchTemplates(query, departmentCode, limit, offset);
    const cleanLimit = Math.min(Math.max(Number(limit) || 100, 1), 300);
    const cleanOffset = Math.max(Number(offset) || 0, 0);
    const qText = String(query || '').trim();
    const q = `%${qText}%`;

    let total = 0;
    let items = [];
    if (departmentCode && qText) {
      total = this.db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM templates WHERE department_code = ? AND (title LIKE ? OR code LIKE ? OR category LIKE ?)',
        )
        .get(departmentCode, q, q, q).cnt;
      items = this.db
        .prepare(
          'SELECT code, title, department_code, document_type, category, current_version, page_size, description FROM templates WHERE department_code = ? AND (title LIKE ? OR code LIKE ? OR category LIKE ?) ORDER BY title LIMIT ? OFFSET ?',
        )
        .all(departmentCode, q, q, q, cleanLimit, cleanOffset);
    } else if (departmentCode) {
      total = this.db
        .prepare('SELECT COUNT(*) AS cnt FROM templates WHERE department_code = ?')
        .get(departmentCode).cnt;
      items = this.db
        .prepare(
          'SELECT code, title, department_code, document_type, category, current_version, page_size, description FROM templates WHERE department_code = ? ORDER BY title LIMIT ? OFFSET ?',
        )
        .all(departmentCode, cleanLimit, cleanOffset);
    } else if (qText) {
      total = this.db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM templates WHERE title LIKE ? OR code LIKE ? OR category LIKE ? OR department_code LIKE ?',
        )
        .get(q, q, q, q).cnt;
      items = this.db
        .prepare(
          'SELECT code, title, department_code, document_type, category, current_version, page_size, description FROM templates WHERE title LIKE ? OR code LIKE ? OR category LIKE ? OR department_code LIKE ? ORDER BY title LIMIT ? OFFSET ?',
        )
        .all(q, q, q, q, cleanLimit, cleanOffset);
    } else {
      total = this.db.prepare('SELECT COUNT(*) AS cnt FROM templates').get().cnt;
      items = this.db
        .prepare(
          'SELECT code, title, department_code, document_type, category, current_version, page_size, description FROM templates ORDER BY department_code, title LIMIT ? OFFSET ?',
        )
        .all(cleanLimit, cleanOffset);
    }

    return {items, total, offset: cleanOffset, limit: cleanLimit};
  }

  getQuickLaunchTemplates() {
    if (this.fallback) return this.fallback.getQuickLaunchTemplates();
    const all = this.db
      .prepare(
        'SELECT code, title, department_code, document_type, category, current_version, description FROM templates ORDER BY department_code, title',
      )
      .all();
    return pickQuickLaunchTemplates(all);
  }

  getDashboardSummary() {
    const stats = this.getStats();
    const depts = this.listDepartments();
    const topDepartments = [...depts]
      .sort((a, b) => (b.template_count || 0) - (a.template_count || 0))
      .slice(0, 8);
    const quickForms = this.getQuickLaunchTemplates();
    const recentDocuments = this.listLocalDocuments(8);
    return {
      stats,
      topDepartments,
      quickForms,
      recentDocuments,
    };
  }

  getTemplate(code) {
    if (this.fallback) return this.fallback.getTemplate(code);
    const row = this.db.prepare('SELECT * FROM templates WHERE code = ?').get(String(code || ''));
    if (!row) return null;
    return {...row, schemaJson: JSON.parse(row.schema_json || '{}')};
  }

  listLocalStaff() {
    if (this.fallback) return this.fallback.listLocalStaff();
    return this.db
      .prepare('SELECT staff_id, full_name, role, created_at, last_login_at FROM local_staff ORDER BY staff_id')
      .all();
  }

  upsertLocalStaff({staffId, fullName, role, pin}) {
    if (this.fallback) return this.fallback.upsertLocalStaff({staffId, fullName, role, pin});
    const id = String(staffId || '').trim().toLowerCase();
    if (!id || id.length < 2) throw new Error('Staff ID or email must be at least 2 characters.');
    const cleanPin = String(pin || '').trim();
    if (cleanPin.length < 4) throw new Error('Local PIN must be at least 4 characters.');
    const now = new Date().toISOString();
    const {salt, hash} = hashPinSecret(cleanPin);
    const cleanName = String(fullName || staffId).trim();
    const cleanRole = String(role || 'Clinician').trim();
    this.db
      .prepare(
        `INSERT INTO local_staff (staff_id, full_name, role, pin_hash, pin_salt, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(staff_id) DO UPDATE SET
           full_name = excluded.full_name,
           role = excluded.role,
           pin_hash = excluded.pin_hash,
           pin_salt = excluded.pin_salt`,
      )
      .run(id, cleanName, cleanRole, hash, salt, now);
    this.appendAudit('LOCAL_STAFF_PIN_SET', id, {fullName: cleanName});
    return {staffId: id, fullName: cleanName, role: cleanRole};
  }

  verifyLocalStaffPin({staffId, pin}) {
    if (this.fallback) return this.fallback.verifyLocalStaffPin({staffId, pin});
    const id = String(staffId || '').trim().toLowerCase();
    const row = this.db.prepare('SELECT * FROM local_staff WHERE staff_id = ?').get(id);
    if (!row || !verifyPinSecret(pin, row.pin_salt, row.pin_hash)) {
      return null;
    }
    const now = new Date().toISOString();
    this.db.prepare('UPDATE local_staff SET last_login_at = ? WHERE staff_id = ?').run(now, id);
    this.appendAudit('LOCAL_STAFF_SIGNED_IN', id, {role: row.role});
    return {staffId: row.staff_id, fullName: row.full_name, role: row.role};
  }

  saveLocalDocument(doc) {
    if (this.fallback) return this.fallback.saveLocalDocument(doc);
    const now = new Date().toISOString();
    const uid = doc.uid || `DOC-${crypto.randomUUID()}`;
    const existing = this.db.prepare('SELECT * FROM local_documents WHERE uid = ?').get(uid);
    const nextVersion = existing ? existing.version_number + 1 : 1;

    this.db
      .prepare(
        `INSERT INTO local_documents (
          uid, template_code, title, department_code, patient_name, patient_mrn,
          patient_dob, encounter_number, status, form_data_json, version_number,
          server_version_number, sync_state, created_by_email, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?)
        ON CONFLICT(uid) DO UPDATE SET
          patient_name = excluded.patient_name,
          patient_mrn = excluded.patient_mrn,
          patient_dob = excluded.patient_dob,
          encounter_number = excluded.encounter_number,
          status = excluded.status,
          form_data_json = excluded.form_data_json,
          version_number = excluded.version_number,
          sync_state = 'PENDING',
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
        existing ? existing.created_at : now,
        now,
      );

    this.appendAudit('LOCAL_DOCUMENT_SAVED', doc.createdByEmail || 'offline@local', {
      uid,
      templateCode: doc.templateCode,
      versionNumber: nextVersion,
    });

    return {uid, versionNumber: nextVersion, syncState: 'PENDING', updatedAt: now};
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

  getPendingSyncDocuments() {
    if (this.fallback) return this.fallback.getPendingSyncDocuments();
    return this.db
      .prepare("SELECT * FROM local_documents WHERE sync_state = 'PENDING' ORDER BY updated_at ASC LIMIT 50")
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
      "UPDATE local_documents SET sync_state = 'SYNCED', server_version_number = ?, updated_at = ? WHERE uid = ?",
    );
    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      for (const item of acceptedList) {
        stmt.run(item.versionNumber, now, item.uid);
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
              server_version_number, sync_state, created_by_email, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(uid) DO UPDATE SET
              title = excluded.title,
              patient_name = excluded.patient_name,
              patient_mrn = excluded.patient_mrn,
              status = excluded.status,
              form_data_json = excluded.form_data_json,
              version_number = excluded.version_number,
              server_version_number = CASE WHEN excluded.sync_state = 'SYNCED' THEN excluded.server_version_number ELSE local_documents.server_version_number END,
              sync_state = excluded.sync_state,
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
            sourceAuthor,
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

  close() {
    if (this.fallback) {
      this.fallback.close();
      return;
    }
    if (this.db) {
      this.db.close();
    }
  }
}

module.exports = {LocalOpesDatabase, resolveSeedPath};
