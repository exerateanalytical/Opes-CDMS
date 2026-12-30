'use strict';

/**
 * Automated pre-packaging verification for OPES CDMS Desktop.
 * Runs locally and inside GitHub Actions (Windows, macOS, Linux) before
 * building the installable .exe / .dmg / .AppImage.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {LocalOpesDatabase} = require('../electron/db.cjs');

const ROOT = path.resolve(__dirname, '..');

function mustExist(rel) {
  const full = path.join(ROOT, rel);
  assert.ok(fs.existsSync(full), `Missing required bundled file: ${rel}`);
  const stat = fs.statSync(full);
  assert.ok(stat.size > 0, `Bundled file is empty: ${rel}`);
  return full;
}

// 1. Required assets, keys, seed, and renderer files
[
  'package.json',
  'config.json',
  'assets/icon.ico',
  'assets/icon.png',
  'assets/opes-logo-mark.png',
  'keys/license-public-key.pem',
  'seed/templates-catalog.json',
  'electron/main.cjs',
  'electron/preload.js',
  'electron/db.cjs',
  'electron/license.cjs',
  'electron/sync.cjs',
  'electron/lan-peer.cjs',
  'electron/updater.cjs',
  'electron/splash.html',
  'renderer/index.html',
  'renderer/styles.css',
  'renderer/app.js',
].forEach(mustExist);

// 2. Verify renderer HTML IDs vs app.js references, CSP, and IPC bridge parity
const html = fs.readFileSync(path.join(ROOT, 'renderer/index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(ROOT, 'renderer/app.js'), 'utf8');
const preloadJs = fs.readFileSync(path.join(ROOT, 'electron/preload.js'), 'utf8');
const mainJs = fs.readFileSync(path.join(ROOT, 'electron/main.cjs'), 'utf8');

assert.ok(!html.includes('unsafe-inline'), 'CSP in index.html must not contain unsafe-inline');
assert.ok(!html.includes('className='), 'index.html must not contain JSX className= attribute');
assert.ok(mainJs.includes("preload.js"), 'main.cjs must reference electron/preload.js');

const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
const jsIds = [...new Set([...appJs.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]))];
const missingIds = jsIds.filter((id) => !htmlIds.has(id));
assert.deepEqual(missingIds, [], `DOM IDs referenced in app.js missing from index.html: ${missingIds.join(', ')}`);

const preloadMethods = new Set([...preloadJs.matchAll(/^\s{2}([a-zA-Z0-9_]+):/gm)].map((m) => m[1]));
const appCalls = [...new Set([...appJs.matchAll(/window\.opesDesktop\.([a-zA-Z0-9_]+)/g)].map((m) => m[1]))];
const missingMethods = appCalls.filter((m) => !preloadMethods.has(m));
assert.deepEqual(missingMethods, [], `app.js calls missing from preload.js: ${missingMethods.join(', ')}`);

const ipcHandlers = new Set([...mainJs.matchAll(/ipcMain\.handle\('([^']+)'/g)].map((m) => m[1]));
const preloadInvokes = [...new Set([...preloadJs.matchAll(/ipcRenderer\.invoke\('([^']+)'/g)].map((m) => m[1]))];
const missingHandlers = preloadInvokes.filter((ch) => !ipcHandlers.has(ch));
assert.deepEqual(missingHandlers, [], `preload.js invokes missing ipcMain.handle: ${missingHandlers.join(', ')}`);

// 3. End-to-end local database seeding + preview/edit/save/delete lifecycle test
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opes-desktop-verify-'));
try {
  const db = new LocalOpesDatabase(tmpDir, ROOT);
  const stats = db.getStats();
  assert.ok(stats.departments >= 31, `Expected >= 31 departments, got ${stats.departments}`);
  assert.ok(stats.templates >= 1400, `Expected >= 1400 templates, got ${stats.templates}`);

  const depts = db.listDepartments();
  assert.equal(depts.length, stats.departments);
  assert.ok(
    depts.some((d) => Number(d.template_count) > 0),
    'Departments must include live template_count values',
  );

  // Paginated template search
  const page1 = db.searchTemplates('', '', 25, 0);
  assert.equal(page1.items.length, 25);
  assert.equal(page1.total, stats.templates);
  assert.equal(page1.offset, 0);

  const page2 = db.searchTemplates('', '', 25, 25);
  assert.equal(page2.items.length, 25);
  assert.equal(page2.offset, 25);
  assert.notEqual(page1.items[0].code, page2.items[0].code, 'Second page must return distinct templates');

  // Dashboard quick-view summary
  const summary = db.getDashboardSummary();
  assert.equal(summary.quickForms.length, 6, 'Dashboard must return 6 quick-launch forms');
  assert.ok(summary.topDepartments.length >= 6, 'Dashboard must return top departments');

  // Offline Staff PIN (scrypt hashed)
  const createdStaff = db.upsertLocalStaff({
    staffId: 'dr.verify',
    fullName: 'Dr. Offline Verify',
    role: 'Clinician',
    pin: '4829',
  });
  assert.equal(createdStaff.staffId, 'dr.verify');
  const verifiedStaff = db.verifyLocalStaffPin({staffId: 'dr.verify', pin: '4829'});
  assert.ok(verifiedStaff && verifiedStaff.fullName === 'Dr. Offline Verify');
  const rejectedStaff = db.verifyLocalStaffPin({staffId: 'dr.verify', pin: '0000'});
  assert.equal(rejectedStaff, null, 'Wrong PIN must be rejected');

  const sampleTpl = db.getTemplate(page1.items[0].code);
  assert.ok(sampleTpl && sampleTpl.code === page1.items[0].code, 'getTemplate must return template details');
  assert.ok(sampleTpl.schemaJson && typeof sampleTpl.schemaJson === 'object', 'Template must include schemaJson');

  const savedV1 = db.saveLocalDocument({
    templateCode: sampleTpl.code,
    title: sampleTpl.title,
    departmentCode: sampleTpl.department_code,
    patientName: 'Offline Test Record',
    patientMrn: 'MRN-TEST-01',
    patientDob: '1990-05-12',
    encounterNumber: 'ENC-001',
    status: 'DRAFT',
    formData: {clinical_summary: 'Offline verification entry'},
  });
  assert.ok(savedV1.uid && savedV1.versionNumber === 1);

  const fetched = db.getLocalDocument(savedV1.uid);
  assert.ok(fetched && fetched.patient_name === 'Offline Test Record');
  assert.equal(fetched.formData.clinical_summary, 'Offline verification entry');

  const savedV2 = db.saveLocalDocument({
    uid: savedV1.uid,
    templateCode: sampleTpl.code,
    title: sampleTpl.title,
    departmentCode: sampleTpl.department_code,
    patientName: 'Offline Test Record Updated',
    patientMrn: 'MRN-TEST-01',
    status: 'FINALIZED',
    formData: {clinical_summary: 'Updated entry'},
  });
  assert.equal(savedV2.versionNumber, 2);

  const docs = db.listLocalDocuments(20);
  assert.equal(docs.length, 1);

  // Offline SHA-256 backup export, tamper detection, and restore
  const backup = db.exportOfflineBackup();
  assert.equal(backup.standard, 'OPES-CDMS-OFFLINE-BACKUP-V1');
  assert.equal(backup.documentCount, 1);
  assert.ok(typeof backup.documentsSha256 === 'string' && backup.documentsSha256.length === 64);

  const tampered = {
    ...backup,
    documents: [{...backup.documents[0], patientName: 'Tampered Record'}],
  };
  assert.throws(
    () => db.importOfflineBackup(tampered, 'dr.verify'),
    /checksum/i,
    'Tampered backup must fail SHA-256 verification',
  );

  const del = db.deleteLocalDocument(savedV1.uid);
  assert.equal(del.deleted, true);
  assert.equal(db.listLocalDocuments(20).length, 0);

  const restored = db.importOfflineBackup(backup, 'dr.verify');
  assert.equal(restored.accepted.length, 1);
  assert.equal(db.listLocalDocuments(20).length, 1);

  // Tamper-evident SHA-256 audit chain integrity
  const chain = db.verifyAuditChain();
  assert.equal(chain.valid, true, 'Audit SHA-256 hash chain must verify cleanly');
  assert.ok(chain.checked >= 4, `Expected >= 4 audit events, got ${chain.checked}`);

  db.close();
  console.log(
    `[OPES-VERIFY] PASS · Engine=${stats.storageEngine} · Departments=${stats.departments} · Forms=${stats.templates} · AuditChain=${chain.checked} · IPC=${preloadInvokes.length} channels · DOM IDs=${jsIds.length} verified`,
  );
} finally {
  fs.rmSync(tmpDir, {recursive: true, force: true});
}
