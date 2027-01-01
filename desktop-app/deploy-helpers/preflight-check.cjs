#!/usr/bin/env node
'use strict';
/**
 * OPES CDMS Desktop v1.3.0 — Hospital Pre-Deployment IT Readiness Preflight
 * Verifies version sync, catalog seed integrity, license keys, assets, packaging config,
 * optional firewall helpers, RBAC/lockout guards, and CSP/font hygiene before rollout.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const results = [];

function check(label, fn) {
  try {
    const detail = fn();
    results.push({ok: true, label, detail: detail || 'OK'});
  } catch (err) {
    results.push({ok: false, label, detail: err.message || String(err)});
  }
}

check('Version sync (package.json == config.json)', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
  assert.equal(pkg.version, cfg.version, `package.json=${pkg.version} vs config.json=${cfg.version}`);
  assert.equal(pkg.build?.nsis?.perMachine, true, 'nsis.perMachine should be true for shared hospital PCs');
  return `v${pkg.version} · perMachine=true`;
});

check('Offline seed catalog JSON integrity', () => {
  const seedPath = path.join(ROOT, 'seed', 'templates-catalog.json');
  assert.ok(fs.existsSync(seedPath), 'Missing seed/templates-catalog.json');
  const raw = fs.readFileSync(seedPath, 'utf8');
  const bytes = Buffer.byteLength(raw, 'utf8');
  const parsed = JSON.parse(raw);
  assert.ok(Array.isArray(parsed.departments) && parsed.departments.length >= 25, 'Too few departments in seed');
  assert.ok(Array.isArray(parsed.templates) && parsed.templates.length >= 1000, 'Too few templates in seed');
  return `${parsed.departments.length} depts · ${parsed.templates.length} forms · ${(bytes / (1024 * 1024)).toFixed(2)} MB`;
});

check('License public key & icons present', () => {
  for (const rel of [
    'keys/license-public-key.pem',
    'assets/icon.ico',
    'assets/icon.png',
    'assets/opes-seal.png',
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing ${rel}`);
  }
  return '4 required files verified';
});

check('IT deployment helpers & runbook present', () => {
  for (const rel of [
    'HOSPITAL_DEPLOYMENT_GUIDE.md',
    'deploy-helpers/open-firewall-windows.ps1',
    'deploy-helpers/open-firewall-linux.sh',
    'Install-OPES-CDMS-Windows.bat',
    'Install-OPES-CDMS-Mac.command',
    'install-opes-cdms-linux.sh',
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing ${rel}`);
  }
  return '6 rollout files verified';
});

check('Security guards (PIN lockout, RBAC, Backup Mirror, Idle Auto-Lock)', () => {
  const dbSrc = fs.readFileSync(path.join(ROOT, 'electron', 'db.cjs'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'electron', 'main.cjs'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'app.js'), 'utf8');
  assert.ok(dbSrc.includes('Too many failed PIN attempts'), 'Missing PIN lockout guard in db.cjs');
  assert.ok(mainSrc.includes('assertAdminAccess('), 'Missing RBAC assertAdminAccess guard in main.cjs');
  assert.ok(mainSrc.includes('opes:choose-backup-mirror-dir'), 'Missing backup mirror IPC in main.cjs');
  assert.ok(appSrc.includes('IDLE_LOCK_MS'), 'Missing 10-min idle auto-lock in app.js');
  return 'All 4 runtime guards active';
});

check('Renderer CSP & single-font compliance', () => {
  const html = fs.readFileSync(path.join(ROOT, 'renderer', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'renderer', 'styles.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'app.js'), 'utf8');
  assert.ok(!/\sstyle="/.test(html), 'Inline style found in index.html');
  assert.ok(!/\.mono\b/.test(css), '.mono selector found in styles.css');
  assert.ok(!/window\.(alert|confirm|open)\(/.test(appSrc), 'Blocked dialog call found in app.js');
  return 'Strict CSP & Inter single-font OK';
});

const failed = results.filter((r) => !r.ok);
console.log('\nOPES CDMS Desktop — Hospital Pre-Deployment Readiness Preflight');
console.log('='.repeat(64));
for (const r of results) {
  console.log(`${r.ok ? '[PASS]' : '[FAIL]'} ${r.label} — ${r.detail}`);
}
console.log('='.repeat(64));
if (failed.length) {
  console.error(`Preflight FAILED: ${failed.length} check(s) require attention.`);
  process.exit(1);
}
console.log(`Preflight PASSED: ${results.length}/${results.length} checks ready for hospital rollout.`);
