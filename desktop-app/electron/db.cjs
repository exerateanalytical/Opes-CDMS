/**
 * Local SQLite database bootstrap for OPES CDMS Desktop.
 * Pre-seeds all bundled departments and clinical form templates from
 * `seed/templates-catalog.json` on first launch so the app works 100% offline.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const GENESIS_HASH = '0'.repeat(64);

function computeEntryHash(prevHash, action, actorEmail, detailsJson) {
  return crypto
    .createHash('sha256')
    .update(`${prevHash}|${action}|${actorEmail}|${detailsJson}`)
    .digest('hex');
}

function resolveSeedPath(appRoot) {
  const candidates = [
    path.join(process.resourcesPath || '', 'seed', 'templates-catalog.json'),
    path.join(appRoot, 'seed', 'templates-catalog.json'),
  ];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

class LocalOpesDatabase {
  constructor(userDataDir, appRoot) {
    fs.mkdirSync(userDataDir, {recursive: true});
    this.dbPath = path.join(userDataDir, 'opes-cdms-local.db');
    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.appRoot = appRoot;
    this.initSchema();
    this.seedIfEmpty();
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

  seedIfEmpty() {
    const countRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM templates').get();
    if (countRow && countRow.cnt > 0) {
      return {seeded: false, templates: countRow.cnt};
    }

    const seedPath = resolveSeedPath(this.appRoot);
    if (!seedPath) {
      return {seeded: false, templates: 0};
    }

    const payload = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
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
      });
    });

    tx();
    return {
      seeded: true,
      templates: (payload.templates || []).length,
      departments: (payload.departments || []).length,
    };
  }

  getMeta(key) {
    const row = this.db.prepare('SELECT value FROM app_meta WHERE key = ?').get(key);
    return row ? row.value : null;
  }

  setMeta(key, value) {
    this.db
      .prepare(
        'INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
      )
      .run(key, String(value), new Date().toISOString());
  }

  getStats() {
    const templates = this.db.prepare('SELECT COUNT(*) AS cnt FROM templates').get().cnt;
    const departments = this.db.prepare('SELECT COUNT(*) AS cnt FROM departments').get().cnt;
    const documents = this.db.prepare('SELECT COUNT(*) AS cnt FROM local_documents').get().cnt;
    const pendingSync = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM local_documents WHERE sync_state = 'PENDING'")
      .get().cnt;
    return {templates, departments, documents, pendingSync, dbPath: this.dbPath};
  }

  listDepartments() {
    return this.db.prepare('SELECT * FROM departments ORDER BY sort_order, code').all();
  }

  searchTemplates(query = '', departmentCode = '', limit = 60) {
    const cleanLimit = Math.min(Math.max(Number(limit) || 60, 1), 200);
    const q = `%${String(query || '').trim()}%`;
    if (departmentCode && query.trim()) {
      return this.db
        .prepare(
          'SELECT code, title, department_code, document_type, category, current_version, page_size, description FROM templates WHERE department_code = ? AND (title LIKE ? OR code LIKE ? OR category LIKE ?) ORDER BY title LIMIT ?',
        )
        .all(departmentCode, q, q, q, cleanLimit);
    }
    if (departmentCode) {
      return this.db
        .prepare(
          'SELECT code, title, department_code, document_type, category, current_version, page_size, description FROM templates WHERE department_code = ? ORDER BY title LIMIT ?',
        )
        .all(departmentCode, cleanLimit);
    }
    if (query.trim()) {
      return this.db
        .prepare(
          'SELECT code, title, department_code, document_type, category, current_version, page_size, description FROM templates WHERE title LIKE ? OR code LIKE ? OR category LIKE ? OR department_code LIKE ? ORDER BY title LIMIT ?',
        )
        .all(q, q, q, q, cleanLimit);
    }
    return this.db
      .prepare(
        'SELECT code, title, department_code, document_type, category, current_version, page_size, description FROM templates ORDER BY department_code, title LIMIT ?',
      )
      .all(cleanLimit);
  }

  getTemplate(code) {
    const row = this.db.prepare('SELECT * FROM templates WHERE code = ?').get(String(code || ''));
    if (!row) return null;
    return {...row, schemaJson: JSON.parse(row.schema_json || '{}')};
  }

  saveLocalDocument(doc) {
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

  listLocalDocuments(limit = 100) {
    return this.db
      .prepare('SELECT * FROM local_documents ORDER BY updated_at DESC LIMIT ?')
      .all(Math.min(Math.max(Number(limit) || 100, 1), 500));
  }

  getPendingSyncDocuments() {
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

  getLicenseRecord() {
    return this.db.prepare('SELECT * FROM license_state WHERE id = 1').get() || null;
  }

  saveLicenseRecord(certificateJson, lastSeenUtc) {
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
        message: 'Complete offline onboarding to start your 7-day setup window.',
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
          : `Unverified offline trial · verify & sync to opescdms.com within ${daysRemaining} day${daysRemaining === 1 ? '' : 's'}.`,
    };
  }

  listDocumentsUpdatedSince(sinceIso, limit = 100) {
    const cleanLimit = Math.min(Math.max(Number(limit) || 100, 1), 200);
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

  applyRemotePeerDocuments(docs) {
    const accepted = [];
    const conflicts = [];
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
        this.db
          .prepare(
            `INSERT INTO local_documents (
              uid, template_code, title, department_code, patient_name, patient_mrn,
              patient_dob, encounter_number, status, form_data_json, version_number,
              server_version_number, sync_state, created_by_email, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'PENDING', 'lan-peer@local', ?, ?)
            ON CONFLICT(uid) DO UPDATE SET
              title = excluded.title,
              patient_name = excluded.patient_name,
              patient_mrn = excluded.patient_mrn,
              status = excluded.status,
              form_data_json = excluded.form_data_json,
              version_number = excluded.version_number,
              sync_state = 'PENDING',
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
            Number(d.versionNumber) || 1,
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
    this.db.close();
  }
}

module.exports = {LocalOpesDatabase};
