'use strict';

/**
 * Automated pre-packaging verification for OPES CDMS Desktop v1.0.5.
 * Runs locally and inside GitHub Actions (Windows, macOS, Linux) before
 * building the installable .exe / .dmg / .AppImage.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {LocalOpesDatabase, HOSPITAL_ROLES} = require('../electron/db.cjs');
const {WorkstationTrustAuthority, generateQrDataUrl} = require('../electron/doc-security.cjs');
const {
  LanPeerService,
  renderMobileHandoffPage,
  encryptLanPayload,
  decryptLanPayload,
} = require('../electron/lan-peer.cjs');
const {DesktopUpdateService, compareSemver, parseReleaseVersion} = require('../electron/updater.cjs');
const {buildXlsxBuffer} = require('../electron/xlsx-export.cjs');

const ROOT = path.resolve(__dirname, '..');

function mustExist(rel) {
  const full = path.join(ROOT, rel);
  assert.ok(fs.existsSync(full), `Missing required bundled file: ${rel}`);
  const stat = fs.statSync(full);
  assert.ok(stat.size > 0, `Bundled file is empty: ${rel}`);
  return full;
}

async function run() {
  // 1. Required assets, keys, seed, and renderer files
  [
    'package.json',
    'config.json',
    'assets/icon.ico',
    'assets/icon.png',
    'assets/opes-logo-mark.png',
    'assets/opes-seal.png',
    'assets/opes-seal-white.png',
    'keys/license-public-key.pem',
    'seed/templates-catalog.json',
    'electron/main.cjs',
    'electron/preload.js',
    'electron/db.cjs',
    'electron/doc-security.cjs',
    'electron/license.cjs',
    'electron/sync.cjs',
    'electron/lan-peer.cjs',
    'electron/fleet.cjs',
    'electron/updater.cjs',
    'electron/xlsx-export.cjs',
    'electron/splash.html',
    'renderer/index.html',
    'renderer/styles.css',
    'renderer/paper-engine.js',
    'renderer/v110-modules.js',
    'renderer/v120-ops.js',
    'renderer/app.js',
  ].forEach(mustExist);

  // 2. Verify renderer HTML IDs vs app.js + v110-modules.js + v120-ops.js references, CSP, and IPC bridge parity
  const html = fs.readFileSync(path.join(ROOT, 'renderer/index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'renderer/app.js'), 'utf8');
  const v110Js = fs.readFileSync(path.join(ROOT, 'renderer/v110-modules.js'), 'utf8');
  const v120Js = fs.readFileSync(path.join(ROOT, 'renderer/v120-ops.js'), 'utf8');
  const combinedRendererJs = appJs + '\n' + v110Js + '\n' + v120Js;
  const preloadJs = fs.readFileSync(path.join(ROOT, 'electron/preload.js'), 'utf8');
  const mainJs = fs.readFileSync(path.join(ROOT, 'electron/main.cjs'), 'utf8');

  assert.ok(!html.includes('unsafe-inline'), 'CSP in index.html must not contain unsafe-inline');
  assert.ok(!html.includes('className='), 'index.html must not contain JSX className= attribute');
  assert.ok(mainJs.includes('preload.js'), 'main.cjs must reference electron/preload.js');

  const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  const jsIds = [...new Set([...combinedRendererJs.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]))];
  const missingIds = jsIds.filter((id) => !htmlIds.has(id));
  assert.deepEqual(missingIds, [], `DOM IDs referenced in renderer JS missing from index.html: ${missingIds.join(', ')}`);

  const preloadMethods = new Set([...preloadJs.matchAll(/^\s{2}([a-zA-Z0-9_]+):/gm)].map((m) => m[1]));
  const appCalls = [...new Set([...combinedRendererJs.matchAll(/window\.opesDesktop\.([a-zA-Z0-9_]+)/g)].map((m) => m[1]))];
  const missingMethods = appCalls.filter((m) => !preloadMethods.has(m));
  assert.deepEqual(missingMethods, [], `Renderer calls missing from preload.js: ${missingMethods.join(', ')}`);

  const ipcHandlers = new Set([...mainJs.matchAll(/ipcMain\.handle\('([^']+)'/g)].map((m) => m[1]));
  const preloadInvokes = [...new Set([...preloadJs.matchAll(/ipcRenderer\.invoke\('([^']+)'/g)].map((m) => m[1]))];
  const missingHandlers = preloadInvokes.filter((ch) => !ipcHandlers.has(ch));
  assert.deepEqual(missingHandlers, [], `preload.js invokes missing ipcMain.handle: ${missingHandlers.join(', ')}`);

  // Verify every data-i18n key in index.html exists in BOTH I18N.en and I18N.fr
  const i18nMatch = appJs.match(/const I18N = (\{[\s\S]*?\n\});/);
  assert.ok(i18nMatch, 'I18N dictionary must exist in app.js');
  const i18nObj = Function(`"use strict"; return (${i18nMatch[1]});`)();
  const htmlI18nKeys = [...new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]))];
  const missingEn = htmlI18nKeys.filter((k) => !i18nObj.en || !i18nObj.en[k]);
  const missingFr = htmlI18nKeys.filter((k) => !i18nObj.fr || !i18nObj.fr[k]);
  assert.deepEqual(missingEn, [], `Missing EN i18n keys: ${missingEn.join(', ')}`);
  assert.deepEqual(missingFr, [], `Missing FR i18n keys: ${missingFr.join(', ')}`);

  // 3. Verify all 18 hospital roles exist
  const roleCodes = new Set(HOSPITAL_ROLES.map((r) => r.code));
  for (const requiredRole of [
    'PHYSICIAN',
    'NURSE',
    'LABORATORY',
    'STATISTICIAN',
    'STOCK_MANAGER',
    'HR_OFFICER',
    'PRINTING_HOUSE',
    'DIRECTOR',
    'SECRETARY',
    'PHARMACIST',
    'RADIOLOGY',
    'RECORDS_OFFICER',
    'FINANCE_BILLING',
  ]) {
    assert.ok(roleCodes.has(requiredRole), `Missing required hospital role: ${requiredRole}`);
  }
  assert.ok(HOSPITAL_ROLES.length >= 18, `Expected >= 18 hospital roles, got ${HOSPITAL_ROLES.length}`);

  // 4. Verify QR Code generation returns valid data:image/ URL
  const qrUrl = await generateQrDataUrl('https://opescdms.com/verify?uid=DOC-TEST', 180);
  assert.ok(
    typeof qrUrl === 'string' && qrUrl.startsWith('data:image/'),
    'generateQrDataUrl must return a valid data:image/* URI',
  );

  // 5. End-to-end local database, Ed25519 trust, Shared Folder, Reports & Mobile QR handoff
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opes-desktop-verify-'));
  try {
    const db = new LocalOpesDatabase(tmpDir, ROOT);
    const trust = new WorkstationTrustAuthority(tmpDir, null);
    const stats = db.getStats();
    assert.ok(stats.departments >= 31, `Expected >= 31 departments, got ${stats.departments}`);
    assert.ok(stats.templates >= 1560, `Expected >= 1560 templates (incl. billing/receipt/specialties packs), got ${stats.templates}`);
    for (const billingCode of [
      'FIN-RCP-A4-001',
      'FIN-RCP-A5-002',
      'FIN-RCP-A6-003',
      'FIN-RCP-80MM-004',
      'FIN-RCP-58MM-005',
      'FIN-PHARM-80MM-006',
      'FIN-QUO-001',
      'FIN-PRO-001',
      'FIN-INV-002',
      'FIN-DN-001',
    ]) {
      assert.ok(db.getTemplate(billingCode), `Missing bundled billing/receipt template: ${billingCode}`);
    }
    assert.equal(db.getTemplate('FIN-RCP-80MM-004').page_size, 'THERMAL_80');
    assert.equal(db.getTemplate('FIN-RCP-58MM-005').page_size, 'THERMAL_58');

    // Desktop Document Studio template create/update/delete verification
    const customTpl = db.upsertLocalTemplate(
      {
        code: 'CUST-STUDIO-TEST',
        title: 'Custom Test Thermal Receipt',
        departmentCode: 'FIN',
        documentType: 'FORM',
        pageSize: 'THERMAL_80',
        schemaJson: {sections: [{id: 's1', title: 'Main', fields: [{key: 'amount', label: 'Amount', type: 'number'}]}]},
      },
      'sec.marie',
    );
    assert.equal(customTpl.page_size, 'THERMAL_80');
    assert.ok(db.getTemplate('CUST-STUDIO-TEST'));
    assert.equal(db.listCustomTemplates().some((t) => t.code === 'CUST-STUDIO-TEST'), true);
    assert.throws(
      () => db.deleteLocalTemplate('FIN-RCP-80MM-004', 'sec.marie'),
      /bundled master templates cannot be deleted/i,
      'Bundled master templates must be protected from deletion',
    );
    assert.equal(db.isBundledTemplate('FIN-RCP-80MM-004'), true);
    assert.equal(db.isBundledTemplate('CUST-STUDIO-TEST'), false);
    assert.equal(db.deleteLocalTemplate('CUST-STUDIO-TEST', 'sec.marie').deleted, true);

    // Upgrade-merge check: stale bundled timestamp refreshes bundled schema without clobbering custom templates
    db.upsertLocalTemplate(
      {
        code: 'CUST-KEEP-ON-UPGRADE',
        title: 'Custom Preserved Template',
        departmentCode: 'FIN',
        documentType: 'FORM',
        pageSize: 'A4',
        schemaJson: {sections: []},
      },
      'sec.marie',
    );
    db.setMeta('seed_exported_at', '2025-01-01T00:00:00.000Z');
    const upgraded = db.seedIfEmpty(false);
    assert.equal(upgraded.seeded, true, 'Stale seed_exported_at must trigger bundled schema refresh');
    assert.ok(upgraded.templates >= 1560, 'Upgraded DB must retain all 1,560+ templates');
    assert.ok(db.getTemplate('CUST-KEEP-ON-UPGRADE'), 'Custom templates must remain preserved across catalog upgrade');
    db.deleteLocalTemplate('CUST-KEEP-ON-UPGRADE', 'sec.marie');

    // Remote custom template merge + safe staff directory (no PINs) verification
    const mergedCustom = db.mergeRemoteCustomTemplates([
      {
        code: 'CUST-LAN-SYNC-01',
        title: 'LAN Shared Custom Receipt',
        departmentCode: 'FIN',
        pageSize: 'A6',
        is_custom: 1,
        schemaJson: {sections: []},
      },
    ]);
    assert.equal(mergedCustom.accepted, 1);
    assert.ok(db.getTemplate('CUST-LAN-SYNC-01'));
    db.deleteLocalTemplate('CUST-LAN-SYNC-01', 'admin@local');
    const dirRes = db.mergeRemoteStaffDirectory([{username: 'remote.sec', full_name: 'Remote Secretary', role: 'SECRETARY'}]);
    assert.equal(dirRes.added, 1);
    assert.ok(db.listCombinedStaffDirectory().some((s) => s.username === 'remote.sec'));

    // Zero-dependency native Excel (.xlsx) workbook verification
    const xlsxBuf = buildXlsxBuffer([
      {name: 'Summary', rows: [['Field', 'Value'], ['Total', 25000]]},
      {name: 'Items', rows: [['Item', 'Qty', 'Price'], ['Consultation', 1, 25000]]},
    ]);
    assert.ok(Buffer.isBuffer(xlsxBuf) && xlsxBuf.length > 500, 'buildXlsxBuffer must return non-empty Buffer');
    assert.equal(xlsxBuf[0], 0x50, 'XLSX buffer must start with PK ZIP signature');
    assert.equal(xlsxBuf[1], 0x4b, 'XLSX buffer must start with PK ZIP signature');
    assert.ok(xlsxBuf.includes(Buffer.from('xl/worksheets/sheet1.xml')), 'XLSX must contain sheet1.xml');
    assert.ok(xlsxBuf.includes(Buffer.from('xl/worksheets/sheet2.xml')), 'XLSX must contain sheet2.xml');

    const depts = db.listDepartments();
    assert.equal(depts.length, stats.departments);
    assert.ok(
      depts.some((d) => Number(d.template_count) > 0),
      'Departments must include live template_count values',
    );

    // Paginated template search + documentType filter
    const page1 = db.searchTemplates('', '', 25, 0, '');
    assert.equal(page1.items.length, 25);
    assert.equal(page1.total, stats.templates);

    const page2 = db.searchTemplates('', '', 25, 25, '');
    assert.equal(page2.items.length, 25);
    assert.notEqual(page1.items[0].code, page2.items[0].code, 'Second page must return distinct templates');

    const reportsOnly = db.searchTemplates('', '', 20, 0, 'REPORT');
    assert.ok(reportsOnly.total > 0, 'Document type filter REPORT must return bundled reports');
    assert.ok(reportsOnly.items.every((item) => item.document_type === 'REPORT'));

    // Reports & Analytics summary
    const analytics = db.getReportsAnalytics();
    assert.ok(Object.keys(analytics.docTypeCounts || {}).length >= 5, 'Reports analytics must return document type breakdown');
    assert.ok(analytics.totalReportTemplates > 0, 'Reports analytics must report bundled report templates');

    // Dashboard quick-view summary (role-tailored + My Desk queue count)
    const summary = db.getDashboardSummary('LABORATORY');
    assert.equal(summary.quickForms.length, 6, 'Dashboard must return 6 quick-launch forms');
    assert.equal(summary.roleCode, 'LABORATORY');
    assert.equal(typeof summary.assignedToDeskCount, 'number');
    assert.ok(summary.topDepartments.length >= 6, 'Dashboard must return top departments');

    // Offline Staff Username + Role + PIN (scrypt hashed + 5-attempt brute-force lockout)
    const createdStaff = db.upsertLocalStaff({
      staffId: 'stat.jean',
      username: 'stat.jean',
      fullName: 'Jean Mbarga',
      role: 'STATISTICIAN',
      pin: '4829',
    });
    assert.equal(createdStaff.username, 'stat.jean');
    assert.equal(createdStaff.role, 'STATISTICIAN');
    const verifiedStaff = db.verifyLocalStaffPin({staffId: 'stat.jean', pin: '4829'});
    assert.ok(verifiedStaff && verifiedStaff.fullName === 'Jean Mbarga' && verifiedStaff.role === 'STATISTICIAN');
    for (let attempt = 0; attempt < 5; attempt++) {
      const rejectedStaff = db.verifyLocalStaffPin({staffId: 'stat.jean', pin: '0000'});
      assert.equal(rejectedStaff, null, 'Wrong PIN must be rejected');
    }
    assert.throws(
      () => db.verifyLocalStaffPin({staffId: 'stat.jean', pin: '4829'}),
      /too many failed|wait \d+s/i,
      '6th attempt after 5 failures must trigger temporary lockout',
    );
    // Staff lifecycle: reset PIN, change own PIN, and delete
    db.resetLocalStaffPin('stat.jean', '7788', 'dir.paul');
    assert.ok(db.verifyLocalStaffPin({staffId: 'stat.jean', pin: '7788'}), 'Reset PIN must work and clear lockout');
    db.changeOwnStaffPin('stat.jean', '7788', '9911');
    assert.ok(db.verifyLocalStaffPin({staffId: 'stat.jean', pin: '9911'}), 'Changed own PIN must authenticate');
    assert.throws(() => db.changeOwnStaffPin('stat.jean', '0000', '2233'), /current pin is incorrect/i);
    assert.equal(db.deleteLocalStaff('stat.jean', 'dir.paul').deleted, true);
    // Re-create stat.jean for remaining checks if any
    db.upsertLocalStaff({staffId: 'stat.jean', username: 'stat.jean', fullName: 'Jean Mbarga', role: 'STATISTICIAN', pin: '4829'});

    // Workstation Trust Authority info + Ed25519 Cryptographic Seal + External Verifier
    const trustInfo = trust.getInfo();
    assert.ok(
      typeof trustInfo.keyProtection === 'string' && trustInfo.keyProtection.length > 0,
      'trust.getInfo().keyProtection must be a non-empty string',
    );

    const sampleTpl = db.getTemplate(page1.items[0].code);
    assert.ok(sampleTpl && sampleTpl.code === page1.items[0].code);
    assert.ok(sampleTpl.schemaJson && typeof sampleTpl.schemaJson === 'object');

    const docCandidate = {
      uid: 'DOC-VERIFY-001',
      templateCode: sampleTpl.code,
      title: sampleTpl.title,
      departmentCode: sampleTpl.department_code,
      patientName: 'Offline Test Record',
      patientMrn: 'MRN-TEST-01',
      patientDob: '1990-05-12',
      encounterNumber: 'ENC-001',
      status: 'FINALIZED',
      versionNumber: 1,
      formData: {clinical_summary: 'Offline verification entry'},
    };
    const seal = trust.signDocument(docCandidate);
    const savedV1 = db.saveLocalDocument({
      ...docCandidate,
      docSha256: seal.sha256,
      docSignatureB64: seal.signatureB64,
      signerKeyId: seal.keyId,
      signedAt: seal.signedAt,
    });
    assert.equal(savedV1.uid, 'DOC-VERIFY-001');
    assert.equal(savedV1.versionNumber, 1);

    const fetched = db.getLocalDocument(savedV1.uid);
    assert.ok(fetched && fetched.patient_name === 'Offline Test Record');
    const verifyOk = trust.verifyDocument(fetched, fetched.doc_signature_b64, fetched.doc_sha256);
    assert.equal(verifyOk.valid, true, 'Ed25519 document seal must verify cleanly');

    const tamperedDoc = {...fetched, patient_name: 'Tampered Patient'};
    const verifyBad = trust.verifyDocument(tamperedDoc, fetched.doc_signature_b64, fetched.doc_sha256);
    assert.equal(verifyBad.valid, false, 'Tampered document must fail Ed25519 seal verification');

    // Verify BOTH exported JSON formats ({trustSeal, record} from main.cjs AND {trust, document})
    const exportedMainEnvelope = {
      standard: 'OPES-CDMS-SIGNED-RECORD-V1',
      exportedAt: new Date().toISOString(),
      trustSeal: {
        algorithm: trustInfo.algorithm,
        keyId: trustInfo.keyId,
        sha256: fetched.doc_sha256,
        signatureB64: fetched.doc_signature_b64,
        publicKeyPem: trustInfo.publicKeyPem,
      },
      record: fetched,
    };
    const extOk = trust.verifyExternalSignedRecord(exportedMainEnvelope);
    assert.equal(extOk.valid, true, 'Valid exported signed JSON envelope ({trustSeal, record}) must verify cleanly');
    const extTampered = trust.verifyExternalSignedRecord({
      ...exportedMainEnvelope,
      record: {...fetched, patient_name: 'Forged Name'},
    });
    assert.equal(extTampered.valid, false, 'Tampered external signed JSON envelope must be rejected');

    // Shared Folder CRUD (HR -> Printing House + Review Comments + My Desk count)
    const sharedItem = db.addSharedFolderItem({
      id: 'SHF-VERIFY-01',
      filename: 'HR-Staff-Roster.pdf',
      storedName: 'SHF-VERIFY-01-HR-Staff-Roster.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2048,
      sha256: 'a'.repeat(64),
      fromActor: 'hr.paul',
      fromRole: 'HR_OFFICER',
      targetDesk: 'PRINTING_HOUSE',
      purpose: 'FOR_PRINTING',
      status: 'OPEN',
      note: 'Print 25 copies A4 duplex',
    });
    assert.equal(sharedItem.id, 'SHF-VERIFY-01');
    const printDeskDash = db.getDashboardSummary('PRINTING_HOUSE');
    assert.equal(printDeskDash.assignedToDeskCount, 1, 'Printing House dashboard must see 1 open file in My Desk queue');
    const sharedList = db.listSharedFolderItems('PRINTING_HOUSE');
    assert.equal(sharedList.length, 1);
    db.updateSharedFolderStatus('SHF-VERIFY-01', 'PRINTED', 'print.house');
    db.addSharedFolderComment('SHF-VERIFY-01', {
      actor: 'print.house',
      role: 'PRINTING_HOUSE',
      text: '25 copies printed and ready for pickup',
    });
    const updatedShared = db.getSharedFolderItem('SHF-VERIFY-01');
    assert.equal(updatedShared.status, 'PRINTED');
    assert.equal(updatedShared.comments.length, 1);
    const delShared = db.deleteSharedFolderItem('SHF-VERIFY-01', 'hr.paul');
    assert.equal(delShared.deleted, true);

    // Conflict-safe LAN Shared Folder merge (never downgrade PRINTED back to OPEN or lose comments)
    db.mergeRemoteSharedFolderItem({
      id: 'SHF-MERGE-01',
      filename: 'Ward-Schedule.pdf',
      targetDesk: 'SECRETARY',
      purpose: 'FOR_REVIEW',
      status: 'OPEN',
      comments: [{actor: 'hr.paul', role: 'HR_OFFICER', text: 'Initial upload', at: '2026-12-01T08:00:00Z'}],
    });
    db.updateSharedFolderStatus('SHF-MERGE-01', 'PRINTED', 'sec.marie');
    db.mergeRemoteSharedFolderItem({
      id: 'SHF-MERGE-01',
      filename: 'Ward-Schedule.pdf',
      targetDesk: 'SECRETARY',
      purpose: 'FOR_REVIEW',
      status: 'OPEN',
      comments: [
        {actor: 'hr.paul', role: 'HR_OFFICER', text: 'Initial upload', at: '2026-12-01T08:00:00Z'},
        {actor: 'dir.paul', role: 'DIRECTOR', text: 'Approved for posting', at: '2026-12-01T09:00:00Z'},
      ],
    });
    const mergedShared = db.getSharedFolderItem('SHF-MERGE-01');
    assert.equal(mergedShared.status, 'PRINTED', 'LAN merge must not downgrade PRINTED back to OPEN');
    assert.equal(mergedShared.comments.length, 2, 'LAN merge must preserve and deduplicate comments');
    assert.equal(mergedShared.stored_name, '', 'LAN merge must never accept untrusted storedName without verified file bytes');
    db.deleteSharedFolderItem('SHF-MERGE-01', 'hr.paul');

    // Director -> Secretary @username instruction collaboration + Print & Bring / Fill & Return loop
    const directedItem = db.addSharedFolderItem({
      id: 'SHF-DIRECT-01',
      filename: 'Memo-For-Director.pdf',
      storedName: 'SHF-DIRECT-01-Memo.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 4096,
      sha256: 'b'.repeat(64),
      fromActor: 'dir.paul',
      fromRole: 'DIRECTOR',
      targetDesk: 'SECRETARY',
      toUsername: 'sec.marie',
      purpose: 'FOR_PRINTING',
      instructionType: 'PRINT_AND_BRING',
      priority: 'URGENT',
      copies: 3,
      paperSize: 'A4',
      returnToActor: 'dir.paul',
      status: 'OPEN',
      note: 'Print 3 copies and bring physical copy to my office',
    });
    assert.equal(directedItem.to_username, 'sec.marie');
    assert.equal(directedItem.instruction_type, 'PRINT_AND_BRING');
    assert.equal(directedItem.priority, 'URGENT');
    assert.equal(directedItem.copies, 3);
    assert.equal(directedItem.paper_size, 'A4');

    const secAssigned = db.listSharedFolderItems('', '', 'sec.marie');
    assert.ok(secAssigned.some((i) => i.id === 'SHF-DIRECT-01'), 'Assigned-to-me query must return item routed to @sec.marie');
    const secDash = db.getDashboardSummary('SECRETARY', 'sec.marie');
    assert.ok(secDash.assignedToDeskCount >= 1, 'Dashboard summary must count items assigned directly to @username');

    const returned = db.completeAndReturnSharedItem('SHF-DIRECT-01', {
      actor: 'sec.marie',
      role: 'SECRETARY',
      returnNote: 'Printed 3 copies and placed on Director desk',
    });
    assert.equal(returned.status, 'PRINTED_DELIVERED', 'PRINT_AND_BRING completion must transition to PRINTED_DELIVERED');
    assert.ok(returned.completed_at, 'Completion must record completed_at timestamp');
    assert.ok(
      returned.comments.some((c) => /Printed & Delivered/i.test(c.text)),
      'Completion must append a delivery confirmation comment',
    );
    const dirSeesReturn = db.listSharedFolderItems('', '', 'dir.paul');
    assert.ok(dirSeesReturn.some((i) => i.id === 'SHF-DIRECT-01'), 'Sender must see returned item under their @username filter');

    // LAN merge must preserve instruction metadata and never downgrade RETURNED / PRINTED_DELIVERED back to OPEN
    db.mergeRemoteSharedFolderItem({
      id: 'SHF-DIRECT-01',
      filename: 'Memo-For-Director.pdf',
      targetDesk: 'SECRETARY',
      toUsername: 'sec.marie',
      instructionType: 'PRINT_AND_BRING',
      priority: 'URGENT',
      copies: 3,
      paperSize: 'A4',
      returnToActor: 'dir.paul',
      status: 'OPEN',
    });
    const afterMerge = db.getSharedFolderItem('SHF-DIRECT-01');
    assert.equal(afterMerge.status, 'PRINTED_DELIVERED', 'LAN merge must not downgrade PRINTED_DELIVERED');
    assert.equal(afterMerge.to_username, 'sec.marie');
    assert.equal(afterMerge.instruction_type, 'PRINT_AND_BRING');
    assert.equal(afterMerge.copies, 3);
    db.deleteSharedFolderItem('SHF-DIRECT-01', 'dir.paul');

    // Fill & Send Back instruction transitions to RETURNED
    db.addSharedFolderItem({
      id: 'SHF-FILL-01',
      filename: 'Clearance-Form.pdf',
      storedName: 'SHF-FILL-01.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      sha256: 'c'.repeat(64),
      fromActor: 'hr.paul',
      fromRole: 'HR_OFFICER',
      targetDesk: 'PHYSICIAN',
      toUsername: 'dr.nkosi',
      instructionType: 'FILL_AND_RETURN',
      priority: 'STAT',
      copies: 1,
      paperSize: 'THERMAL_80',
      returnToActor: 'hr.paul',
      status: 'OPEN',
      note: 'Fill section B and sign',
    });
    const fillReturned = db.completeAndReturnSharedItem('SHF-FILL-01', {
      actor: 'dr.nkosi',
      role: 'PHYSICIAN',
      returnNote: 'Signed section B',
    });
    assert.equal(fillReturned.status, 'RETURNED', 'FILL_AND_RETURN completion must transition to RETURNED');
    db.deleteSharedFolderItem('SHF-FILL-01', 'hr.paul');

    // Web-shared forms synced to Desktop: metadata preserved, verification code lookup works, VIEW-only excluded from push
    db.applyRemotePeerDocuments(
      [
        {
          uid: 'DOC-WEB-SHARED-VIEW',
          templateCode: sampleTpl.code,
          title: 'Web Shared Read-Only Form',
          departmentCode: sampleTpl.department_code,
          patientName: 'Shared Patient',
          patientMrn: 'MRN-SH-1',
          status: 'IN_REVIEW',
          versionNumber: 2,
          verificationCode: 'OPES-ABCD1234',
          isSharedWithMe: true,
          sharedByName: 'Dr. Alice',
          sharedPermission: 'VIEW',
          formData: {note: 'Shared from web'},
          updatedAt: new Date().toISOString(),
        },
      ],
      'SYNCED',
    );
    const sharedByCode = db.getLocalDocumentByVerificationCode('opes-abcd1234');
    assert.ok(sharedByCode && sharedByCode.uid === 'DOC-WEB-SHARED-VIEW', 'Web verificationCode lookup must work case-insensitively');
    assert.equal(Number(sharedByCode.is_shared), 1);
    assert.equal(sharedByCode.shared_permission, 'VIEW');
    assert.equal(sharedByCode.shared_by_name, 'Dr. Alice');
    assert.ok(
      !db.getPendingSyncDocuments().some((d) => d.uid === 'DOC-WEB-SHARED-VIEW'),
      'VIEW-only shared web document must not be queued for sync push',
    );
    db.deleteLocalDocument('DOC-WEB-SHARED-VIEW');

    // Same-Network Mobile QR Handoff Token, Hydrated Multi-Field HTML & LAN Auto-Sync
    const lan = new LanPeerService({
      localDb: db,
      nodeId: 'VERIFY-FP-001',
      getProfile: () => ({hospitalName: 'Saint Padre Pio Hospital'}),
      sharedFolderDir: path.join(tmpDir, 'shared-folder'),
    });
    const handoff = lan.createMobileHandoff(
      {
        uid: savedV1.uid,
        templateCode: sampleTpl.code,
        title: sampleTpl.title,
        patientName: fetched.patient_name,
        patientMrn: fetched.patient_mrn,
        sections: [
          {
            title: 'Full Field Coverage',
            fields: [
              {key: 'triage_lvl', label: 'Triage', type: 'radio', options: ['Red', 'Yellow', 'Green']},
              {key: 'temp_c', label: 'Temperature', type: 'number', unit: '°C', helperText: 'Axillary'},
              {key: 'labs', label: 'Lab Panel', type: 'lab_grid', tableHeaders: ['Analyte', 'Result', 'Unit']},
            ],
          },
        ],
        formData: {triage_lvl: 'Yellow', temp_c: '37.4', labs: [{Analyte: 'Hb', Result: '12.8', Unit: 'g/dL'}]},
      },
      'stat.jean',
    );
    assert.ok(handoff.token && handoff.token.length >= 48, 'Mobile handoff token must be >= 48 hex chars');
    assert.ok(handoff.url.includes('/lan/mobile/' + handoff.token), 'Mobile handoff URL must contain token');
    const mobileHtml = renderMobileHandoffPage(lan.mobileSessions.get(handoff.token), 'Saint Padre Pio Hospital');
    assert.ok(mobileHtml.includes('type="radio"'), 'Mobile handoff page must render radio controls');
    assert.ok(mobileHtml.includes('t_labs__0__0'), 'Mobile handoff page must render table inputs using tableHeaders');
    assert.ok(mobileHtml.includes('°C') && mobileHtml.includes('Axillary'), 'Mobile handoff page must render unit & helperText');
    lan.setAutoSync(false);
    assert.equal(lan.getStatus().autoSyncEnabled, false);
    lan.setAutoSync(true);
    assert.equal(lan.getStatus().autoSyncEnabled, true);
    assert.equal(lan.getStatus().encryption, 'AES-256-GCM + HMAC-SHA256');

    // Verify AES-256-GCM LAN payload encryption round-trip & tamper rejection
    const encSample = encryptLanPayload('cluster-key-verify-123', {patient: 'Alice', note: 'Private'});
    assert.equal(encSample.alg, 'aes-256-gcm');
    const decSample = decryptLanPayload('cluster-key-verify-123', encSample);
    assert.deepEqual(decSample, {patient: 'Alice', note: 'Private'});
    assert.throws(() => decryptLanPayload('wrong-key', encSample), 'Wrong cluster key must fail AES-GCM decrypt');
    assert.throws(
      () => decryptLanPayload('cluster-key-verify-123', {...encSample, ct: Buffer.from('forged').toString('base64')}),
      'Tampered LAN ciphertext must fail AES-GCM authentication tag',
    );

    // Verify zero radial-gradient / toast glow regressions
    const splashRaw = fs.readFileSync(path.join(ROOT, 'electron/splash.html'), 'utf8');
    assert.ok(!/radial-gradient/i.test(splashRaw), 'splash.html must not use radial-gradient glow');
    const cssRaw = fs.readFileSync(path.join(ROOT, 'renderer/styles.css'), 'utf8');
    assert.ok(!/box-shadow:\s*0\s+8px\s+24px/i.test(cssRaw), 'styles.css must not have glowing toast box-shadow');

    // Offline SHA-256 backup export, tamper detection, and restore
    const backup = db.exportOfflineBackup();
    assert.equal(backup.standard, 'OPES-CDMS-OFFLINE-BACKUP-V1');
    assert.equal(backup.documentCount, 1);

    const tamperedBackup = {
      ...backup,
      documents: [{...backup.documents[0], patientName: 'Tampered Record'}],
    };
    assert.throws(
      () => db.importOfflineBackup(tamperedBackup, 'stat.jean'),
      /checksum/i,
      'Tampered backup must fail SHA-256 verification',
    );

    const del = db.deleteLocalDocument(savedV1.uid);
    assert.equal(del.deleted, true);
    assert.equal(db.listLocalDocuments(20).length, 0);

    const restored = db.importOfflineBackup(backup, 'stat.jean');
    assert.equal(restored.accepted.length, 1);
    assert.equal(db.listLocalDocuments(20).length, 1);

    // v1.1.0 Feature Verification: Hospital Branding, Staff Sign-Up + Password + Signature, Director Sign-Off, Versions/Comments, Shared Lifecycle & Fleet State
    const savedBrand = db.saveHospitalBranding(
      {
        hospitalName: 'Saint Padre Pio Regional Hospital',
        primaryColor: '#0A4D68',
        accentColor: '#088395',
        headerLayout: 'CENTERED',
        mohLicenseNumber: 'MOH-CM-2026-991',
        footerDisclaimer: 'Official Sealed Medical Document',
      },
      'dir.paul',
    );
    assert.equal(savedBrand.hospitalName, 'Saint Padre Pio Regional Hospital');
    assert.equal(savedBrand.primaryColor, '#0A4D68');
    assert.equal(db.getHospitalBranding().headerLayout, 'CENTERED');

    const dummyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const signedUp = db.signUpLocalStaff({
      fullName: 'Dr. Paul Director',
      role: 'DIRECTOR',
      department: 'Administration',
      username: 'dir.paul.v110',
      password: 'SecureHospitalPassword123',
      pin: '5544',
      signatureDataUrl: dummyPng,
    });
    assert.equal(signedUp.username, 'dir.paul.v110');
    assert.equal(signedUp.role, 'DIRECTOR');
    const pwdAuth = db.signInStaffPassword({username: 'dir.paul.v110', password: 'SecureHospitalPassword123'});
    assert.ok(pwdAuth && pwdAuth.username === 'dir.paul.v110', 'Staff password sign-in must authenticate cleanly');
    const prof = db.getStaffProfile('dir.paul.v110');
    assert.equal(prof.signatureDataUrl, dummyPng, 'Director uploaded signature must persist in staff profile');

    // Document Version History, Threaded Comments & Director Signature Stamping
    db.addDocumentComment(savedV1.uid, {
      actor: 'dir.paul.v110',
      role: 'DIRECTOR',
      text: 'Reviewed clinical findings — approved for release.',
    });
    assert.ok(db.listDocumentComments(savedV1.uid).length >= 1, 'Document comments must persist');
    const dirSigned = db.applyDirectorSignatureToDocument(savedV1.uid, {
      actor: 'dir.paul.v110',
      actorName: 'Dr. Paul Director',
      role: 'DIRECTOR',
      title: 'Hospital Medical Director',
      signatureDataUrl: dummyPng,
      includeSeal: true,
      note: 'Official Director endorsement',
      finalize: true,
      trustAuthority: trust,
    });
    assert.equal(dirSigned.document.status, 'FINALIZED');
    assert.equal(dirSigned.document.formData.__directorSignoff.signatureDataUrl, dummyPng);
    assert.ok(db.listDocumentVersions(savedV1.uid).length >= 1, 'Document version history must record snapshots');

    // Shared Folder 5-Step Lifecycle Verification
    db.addSharedFolderItem({
      id: 'SHF-LC-01',
      filename: 'Proforma-Surgery.pdf',
      storedName: 'SHF-LC-01.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1200,
      sha256: 'd'.repeat(64),
      fromActor: 'fin.cashier',
      fromRole: 'FINANCE_BILLING',
      targetDesk: 'DIRECTOR',
      status: 'OPEN',
    });
    db.setSharedOriginComputer('SHF-LC-01', 'CASH-DESK-PC-01');
    db.updateSharedLifecycle('SHF-LC-01', {stage: 'ACKNOWLEDGED', actor: 'dir.paul.v110', role: 'DIRECTOR'});
    assert.equal(db.getSharedFolderItem('SHF-LC-01').lifecycle.lifecycleStage, 'ACKNOWLEDGED');
    db.updateSharedLifecycle('SHF-LC-01', {stage: 'DIRECTOR_SIGNED', actor: 'dir.paul.v110', role: 'DIRECTOR', directorSigned: true});
    assert.equal(db.getSharedFolderItem('SHF-LC-01').lifecycle.lifecycleStage, 'DIRECTOR_SIGNED');
    db.updateSharedLifecycle('SHF-LC-01', {stage: 'TREATED', actor: 'dir.paul.v110', role: 'DIRECTOR'});
    assert.equal(db.getSharedFolderItem('SHF-LC-01').lifecycle.lifecycleStage, 'TREATED');
    db.deleteSharedFolderItem('SHF-LC-01', 'dir.paul.v110');

    // Fleet Governance State Persistence
    db.saveFleetState({approvalStatus: 'LOCKED', statusReason: 'Audit hold'});
    assert.equal(db.getFleetState().approvalStatus, 'LOCKED');
    db.saveFleetState({approvalStatus: 'APPROVED', statusReason: ''});

    // Auto-Updater Service verification (GitHub Releases provider, enabled by default, semver & desktop-v tag parsing, loop start/stop)
    const updSvc = new DesktopUpdateService({
      app: {isPackaged: false, getVersion: () => '1.3.0'},
      appRoot: ROOT,
      localDb: db,
      getConfig: () => JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8')),
    });
    assert.equal(updSvc.isAutoCheckEnabled(), true, 'Auto-updates must be enabled by default');
    assert.equal(compareSemver('1.3.2', '1.3.1'), 1, 'Semver comparison must detect newer version');
    assert.equal(parseReleaseVersion('desktop-v1.4.2'), '1.4.2', 'parseReleaseVersion must extract semver from desktop-v* GitHub tags');
    assert.equal(compareSemver('desktop-v1.4.0', '1.3.0'), 1, 'compareSemver must compare desktop-v* GitHub release tags');
    const ghFeed = updSvc.getGitHubFeedConfig();
    assert.equal(ghFeed.provider, 'github', 'Auto-updater feed provider must be github');
    assert.equal(ghFeed.owner, 'exerateanalytical', 'Auto-updater GitHub owner must match repository');
    assert.equal(ghFeed.repo, 'Opes-CDMS', 'Auto-updater GitHub repo must match repository');
    assert.equal(updSvc.getState().provider, 'github', 'Updater state must report github provider');
    assert.equal(updSvc.getState().githubRepo, 'exerateanalytical/Opes-CDMS', 'Updater state must report GitHub repo slug');
    const pkgCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.equal(pkgCfg.build.publish[0].provider, 'github', 'electron-builder build.publish must use github provider');
    assert.equal(pkgCfg.build.publish[0].owner, 'exerateanalytical', 'electron-builder build.publish owner must match');
    assert.equal(pkgCfg.build.publish[0].repo, 'Opes-CDMS', 'electron-builder build.publish repo must match');
    updSvc.setAutoCheckEnabled(false);
    assert.equal(updSvc.isAutoCheckEnabled(), false);
    updSvc.setAutoCheckEnabled(true);
    assert.equal(updSvc.isAutoCheckEnabled(), true);
    updSvc.startAutoCheckLoop(() => 'https://opescdms.com', 3_600_000);
    updSvc.stopAutoCheckLoop();

    // (g) v1.4.0 Scheduled AES-256-GCM Encrypted Document Backup & One-Click Restore (Pure CDMS)
    const backupsDir = path.join(tmpDir, 'encrypted-backups');
    const savedCfg = db.saveEncryptedBackupConfig({enabled: true, intervalHours: 8, maxRetained: 5}, 'admin@opescdms.com');
    assert.equal(savedCfg.intervalHours, 8);
    const snap = db.createEncryptedBackupSnapshot(backupsDir, 'admin@opescdms.com', 'MANUAL');
    assert.ok(snap.fileName.endsWith('.opesbak') && snap.sizeBytes > 100, 'Encrypted .opesbak snapshot must be written');
    const listed = db.listEncryptedBackupSnapshots(backupsDir);
    assert.equal(listed.snapshots.length, 1, 'Encrypted snapshot list must include created backup');
    const encRestored = db.restoreEncryptedBackupSnapshot(backupsDir, snap.fileName, 'admin@opescdms.com');
    assert.equal(encRestored.ok, true);

    // (h) ADR-007 PURE CDMS ENFORCEMENT GUARD — ZERO EMR FEATURES ALLOWED IN desktop-app/
    const htmlCheck = fs.readFileSync(path.join(ROOT, 'renderer', 'index.html'), 'utf8');
    const preloadCheck = fs.readFileSync(path.join(ROOT, 'electron', 'preload.js'), 'utf8');
    const mainCheck = fs.readFileSync(path.join(ROOT, 'electron', 'main.cjs'), 'utf8');
    const dbCheck = fs.readFileSync(path.join(ROOT, 'electron', 'db.cjs'), 'utf8');
    const syncCheck = fs.readFileSync(path.join(ROOT, 'electron', 'sync.cjs'), 'utf8');
    const lanCheck = fs.readFileSync(path.join(ROOT, 'electron', 'lan-peer.cjs'), 'utf8');
    const forbiddenHtml = ['panelPatients', 'panelPharmacy', 'panelLab', 'panelLanchat', 'tabPatientsBtn', 'tabPharmacyBtn', 'tabLabBtn', 'tabLanchatBtn', 'shiftOpenForm', 'shiftTxForm', 'shiftCloseForm', 'urgentWardAlertBar', 'syncOpsCloudBtn'];
    for (const token of forbiddenHtml) {
      assert.ok(!htmlCheck.includes(token), `ADR-007 violation: EMR UI token "${token}" must NOT exist in OPES CDMS Desktop index.html`);
    }
    const forbiddenIpc = ['opes:patients-', 'opes:pharmacy-', 'opes:lab-', 'opes:cashier-', 'opes:lan-chat-', 'opes:specialty-', 'opes:sync-ops', 'opes:list-ops-conflicts'];
    for (const ch of forbiddenIpc) {
      assert.ok(!preloadCheck.includes(ch), `ADR-007 violation: EMR IPC "${ch}" must NOT exist in CDMS preload.js`);
      assert.ok(!mainCheck.includes(ch), `ADR-007 violation: EMR IPC "${ch}" must NOT exist in CDMS main.cjs`);
    }
    const forbiddenDbKeys = ['offline_patients_v1', 'offline_cashier_shifts_v1', 'offline_pharmacy_inventory_v1', 'offline_pharmacy_dispensations_v1', 'offline_lab_results_v1', 'offline_lan_messages_v1', 'offline_specialty_records_v1'];
    for (const dk of forbiddenDbKeys) {
      assert.ok(!dbCheck.includes(dk), `ADR-007 violation: EMR DB store "${dk}" must NOT exist in CDMS db.cjs`);
    }
    assert.ok(!syncCheck.includes('performOpsSync'), 'ADR-007 violation: performOpsSync must NOT exist in CDMS sync.cjs');
    assert.ok(!lanCheck.includes('/lan/chat') && !lanCheck.includes('broadcastLanMessage'), 'ADR-007 violation: LAN ward chat must NOT exist in CDMS lan-peer.cjs');
    assert.ok(fs.existsSync(path.join(ROOT, '..', 'desktop-emr-app', 'package.json')), 'Separate desktop-emr-app/ package must exist');

    // (i) v1.7.0 UI SMOKE TESTS: Zero EMR-012 label, Multi-page A4 print CSS,
    //     Preview Toolbar, Form Library Draft Recovery, Receipts Hub & LAN 3-Step Strip
    assert.ok(!htmlCheck.includes('EMR-012'), 'Login showcase must NOT contain leftover EMR-012 label');
    const cssCheck = fs.readFileSync(path.join(ROOT, 'renderer', 'styles.css'), 'utf8');
    const appJsCheck = fs.readFileSync(path.join(ROOT, 'renderer', 'app.js'), 'utf8');
    const v110Check = fs.readFileSync(path.join(ROOT, 'renderer', 'v110-modules.js'), 'utf8');
    for (const pageRule of ['@page a4-portrait', '@page a4-landscape', '@page a5-portrait', '@page a6-portrait', '@page letter-portrait', '@page thermal-80', '@page thermal-58']) {
      assert.ok(cssCheck.includes(pageRule), `Missing named @page print rule: ${pageRule}`);
    }
    assert.ok(cssCheck.includes('break-after: avoid'), 'Section headings must prevent orphan breaks via break-after: avoid');
    assert.ok(cssCheck.includes('display: table-header-group'), 'Clinical tables must repeat thead across printed pages');
    assert.ok(cssCheck.includes('.a4-sec.print-page-break'), 'Must support explicit multi-page A4 section page breaks');
    const a4SecBlock = cssCheck.match(/\.paper-section,\s*\.a4-sec\s*\{[^}]*\}/);
    assert.ok(a4SecBlock && !a4SecBlock[0].includes('break-inside: avoid'), '.a4-sec must NOT wrap entire tall sections with break-inside: avoid');

    for (const smokeId of [
      'formsClearFiltersBtn',
      'formsQuickChips',
      'formsDraftRecoveryBanner',
      'formsResumeDraftBtn',
      'formsDiscardAllDraftsBtn',
      'previewZoomOutBtn',
      'previewZoomInBtn',
      'previewZoomFitBtn',
      'previewGuidesToggleBtn',
      'previewBlankToggleBtn',
      'previewQuickPrintBtn',
      'previewZoomFrame',
      'rcpStatTotal',
      'rcpStatFinalized',
      'rcpStatDrafts',
      'rcpStatValue',
      'receiptsFilterBar',
      'lanStepHost',
      'lanStepPeers',
      'lanStepSecurity',
      'copyLanCodeBtn',
      'lanQuickQrBtn',
    ]) {
      assert.ok(htmlCheck.includes(`id="${smokeId}"`), `UI smoke test: missing element #${smokeId} in index.html`);
    }
    assert.ok(appJsCheck.includes('catalogRequestSeq'), 'Form Library search must guard against out-of-order responses');
    assert.ok(appJsCheck.includes('draft-saved-tag'), 'Form Library must render Draft Saved indicator badges');
    assert.equal((htmlCheck.match(/data-preview-receipt="/g) || []).length, 6, 'All 6 Receipt & Proforma cards must offer Preview Blank action');
    assert.ok(v110Check.includes('data-preview-receipt') && v110Check.includes('Duplicate'), 'Receipts Hub must wire Preview Blank & Duplicate actions');

    // (j) v1.8.0 UNIT & SMOKE TESTS: Saved Docs bulk/sort/duplicate, Branding presets,
    //     Document Studio pageBreakBefore & duplicate, Reports/Audit CSV exports,
    //     Confirm-before-restore backups, and synced pure-CDMS release notes
    for (const v18Id of [
      'brandingPresetsRow',
      'draftsSortSelect',
      'draftsBulkBar',
      'draftsSelectAllCb',
      'draftsSelectedCount',
      'draftsBulkExportBtn',
      'draftsBulkFinalizeBtn',
      'draftsBulkDeleteBtn',
      'draftsBulkClearBtn',
      'exportReportsCsvBtn',
      'exportAuditCsvBtn',
    ]) {
      assert.ok(htmlCheck.includes(`id="${v18Id}"`), `v1.8.0 smoke test: missing element #${v18Id}`);
    }
    assert.equal((htmlCheck.match(/data-preset-primary="/g) || []).length, 4, 'Branding Studio must offer 4 one-click hospital color presets');
    assert.ok(appJsCheck.includes('function downloadCsvFile('), 'Must provide shared CSV export helper');
    assert.ok(appJsCheck.includes('sec.pageBreakBefore = pbCb.checked'), 'Document Studio must provide per-section pageBreakBefore toggle');
    assert.ok(appJsCheck.includes('studio-a4-break'), 'Document Studio preview must visualize explicit page breaks');
    assert.ok(appJsCheck.includes('Duplicate section') && appJsCheck.includes('Duplicate field'), 'Document Studio must support duplicating sections and fields');
    assert.ok(appJsCheck.includes('Duplicated ') && appJsCheck.includes('draftsBulkFinalizeBtn'), 'Saved Documents must support Duplicate & bulk finalize');
    const v120Check = fs.readFileSync(path.join(ROOT, 'renderer', 'v120-ops.js'), 'utf8');
    assert.ok(v120Check.includes('Confirm Restore?'), 'Encrypted backup restore must require 2-click inline confirmation');
    const releaseYml = fs.readFileSync(path.join(ROOT, '..', '.github', 'workflows', 'desktop-release.yml'), 'utf8');
    assert.ok(releaseYml.includes('Pure CDMS architecture (ADR-007'), 'GitHub release notes must reflect Pure CDMS (ADR-007)');

    // Unit-test CSV escaping formula used by Reports & Audit exports
    const csvEsc = (v) => {
      const s = String(v === null || v === undefined ? '' : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    assert.equal(csvEsc('Simple'), 'Simple');
    assert.equal(csvEsc('A, "B"'), '"A, ""B"""');
    assert.equal(csvEsc('Line1\nLine2'), '"Line1\nLine2"');

    // (k) v1.9.0 UNIT & SMOKE TESTS: Shared Folder stats/search/priority, AI presets/copy/clear,
    //     Staff directory search/role filter/load UX, Sync license expiry banner & diagnostics,
    //     About keyboard shortcuts, single-font Inter enforcement & package version lock (1.2.0)
    const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.equal(pkgJson.version, '1.3.2', 'desktop-app/package.json version must be 1.3.2');

    for (const v19Id of [
      'sharedStatTotal',
      'sharedStatPrint',
      'sharedStatDirector',
      'sharedStatReturned',
      'sharedSearchInput',
      'sharedPriorityFilter',
      'aiPresetsRow',
      'aiCopyOutputBtn',
      'aiClearBtn',
      'staffSearchInput',
      'staffRoleFilter',
      'staffMatchCount',
      'syncExpiryBanner',
      'syncDiagnosticsBox',
      'copyDiagnosticsBtn',
    ]) {
      assert.ok(htmlCheck.includes(`id="${v19Id}"`), `v1.9.0 smoke test: missing element #${v19Id}`);
    }
    assert.equal((htmlCheck.match(/data-ai-preset="/g) || []).length, 4, 'AI Assist must offer 4 offline rule presets');
    assert.ok(htmlCheck.includes('shortcuts-grid') && htmlCheck.includes('kbd-key'), 'About panel must render Keyboard Shortcuts cheat sheet');

    // Enforce single-font Inter rule: zero monospace font stacks in active CSS declarations
    const cssNoComments = cssCheck.replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(!/(Consolas|Courier|Menlo|SFMono|ui-monospace|monospace)/i.test(cssNoComments), 'styles.css must contain zero monospace font stacks');

    // Verify new JS helpers exist and diagnostics contain zero secrets
    assert.ok(appJsCheck.includes('function computeLicenseExpiryInfo('), 'Missing computeLicenseExpiryInfo helper');
    assert.ok(appJsCheck.includes('function buildDiagnosticsSnapshot('), 'Missing buildDiagnosticsSnapshot helper');
    assert.ok(appJsCheck.includes('function filterSharedItems('), 'Missing filterSharedItems helper');
    assert.ok(appJsCheck.includes("loadBtn.textContent = t('actLoad')"), 'Staff directory must provide localized quick Load button for PIN/role updates');
    const diagFnMatch = appJsCheck.match(/function buildDiagnosticsSnapshot\(state\) \{[\s\S]*?\n\}/);
    assert.ok(diagFnMatch && !/(privateKey|password|accessToken|apiKey|secret)/i.test(diagFnMatch[0]), 'Diagnostics snapshot must expose zero secrets');

    // Unit-test computeLicenseExpiryInfo and filterSharedItems logic extracted from app.js
    const vm = require('vm');
    const expFnCode = appJsCheck.match(/function computeLicenseExpiryInfo\(license\) \{[\s\S]*?\n\}/)[0];
    const fltFnCode = appJsCheck.match(/function filterSharedItems\(items, query, priority\) \{[\s\S]*?\n\}/)[0];
    const sandbox = {};
    vm.runInNewContext(`${expFnCode}\n${fltFnCode}`, sandbox);

    assert.equal(sandbox.computeLicenseExpiryInfo({status: 'MISSING'}).tone, 'warn');
    assert.equal(sandbox.computeLicenseExpiryInfo({status: 'EXPIRED', daysRemaining: 0, expiresAt: '2026-01-01T00:00:00Z'}).tone, 'danger');
    assert.equal(sandbox.computeLicenseExpiryInfo({status: 'EXPIRING_SOON', daysRemaining: 12}).tone, 'warn');
    assert.equal(sandbox.computeLicenseExpiryInfo({status: 'VALID', daysRemaining: 240, expiresAt: '2027-08-01T00:00:00Z'}).tone, 'ok');

    const sampleShared = [
      {filename: 'Lab-Report.pdf', from_actor: 'dr.anne', to_username: 'lab.joe', target_desk: 'LABORATORY', priority: 'STAT', note: 'Urgent CBC'},
      {filename: 'Memo.docx', from_actor: 'dir.paul', to_username: 'sec.marie', target_desk: 'SECRETARY', priority: 'NORMAL', note: 'Print 2 copies'},
      {filename: 'Proforma.pdf', from_actor: 'fin.kofi', to_username: 'dir.paul', target_desk: 'DIRECTOR', priority: 'URGENT', note: 'Approve budget'},
    ];
    assert.equal(sandbox.filterSharedItems(sampleShared, '', 'ALL').length, 3);
    assert.equal(sandbox.filterSharedItems(sampleShared, '', 'STAT').length, 1);
    assert.equal(sandbox.filterSharedItems(sampleShared, 'sec.marie', 'ALL').length, 1);
    assert.equal(sandbox.filterSharedItems(sampleShared, 'budget', 'URGENT').length, 1);
    assert.equal(sandbox.filterSharedItems(sampleShared, 'budget', 'NORMAL').length, 0);

    // (l) v1.2.0 DAILY SPEED & UX SMOKE + UNIT TESTS: Ctrl+K Quick Palette,
    //     Ctrl+P/Ctrl+S/Esc shortcuts, Dashboard quick tiles & onboarding checklist,
    //     Editor autosave pill & required-field validation, Login first-run hint &
    //     online password toggle, and dynamic EN/FR table/toast parity
    for (const uxId of [
      'quickPaletteModal',
      'quickPaletteInput',
      'quickPaletteTabs',
      'quickPaletteList',
      'quickPaletteCloseBtn',
      'dashQuickPaletteBtn',
      'dashQuickTilesRow',
      'dashOnboardingBanner',
      'dashOnboardingDismissBtn',
      'obStepFacilityBtn',
      'obStepStaffBtn',
      'obStepBrandingBtn',
      'editorAutosavePill',
      'editorValidationBadge',
      'gateFirstRunHint',
      'gateToggleOnlinePwdBtn',
    ]) {
      assert.ok(htmlCheck.includes(`id="${uxId}"`), `UX smoke test: missing element #${uxId}`);
    }
    assert.equal((htmlCheck.match(/data-quick-panel="/g) || []).length, 4, 'Dashboard must render 4 quick-launch tiles');
    assert.equal((htmlCheck.match(/data-palette-cat="/g) || []).length, 4, 'Ctrl+K palette must render 4 category filter tabs');
    assert.ok(htmlCheck.includes('shortcutPalette'), 'About shortcuts cheat sheet must include Ctrl+K');

    // Keyboard shortcuts & Escape closing all overlays
    assert.ok(appJsCheck.includes("key === 'k'") && appJsCheck.includes('openQuickPalette()'), 'Ctrl/Cmd+K must open Quick Search Palette');
    assert.ok(appJsCheck.includes("key === 'p'") && appJsCheck.includes('triggerPrintActiveView()'), 'Ctrl/Cmd+P must print active form');
    assert.ok(
      appJsCheck.includes('closeQuickPalette()') &&
        appJsCheck.includes('studioPreviewModal') &&
        appJsCheck.includes('directorSignModal') &&
        appJsCheck.includes('peerDrawerBackdrop') &&
        appJsCheck.includes('formsAjaxDropdown'),
      'Escape must close all modals, drawers, and dropdowns',
    );
    assert.ok(appJsCheck.includes('state.stats.staffCount'), 'First-run check must read db.getStats().staffCount');
    assert.ok(appJsCheck.includes('window.opesDesktop.searchTemplates('), 'Ctrl+K palette must call searchTemplates IPC');

    // Verify dynamic EN/FR table/toast keys exist in BOTH languages
    const requiredDynKeys = [
      'colDocument', 'colPatientMrn', 'colDept', 'colSealStatus', 'colUpdated', 'colActions',
      'colUsernameCollab', 'colFullName', 'colHospitalRole', 'colLastOfflineLogin',
      'actPreview', 'actEdit', 'actPrint', 'actLoad', 'actConfirm',
      'autosaveSaved', 'autosaveDirty', 'autosaveSaving', 'autosaveRecovered',
      'validationReady', 'validationMissing', 'toastSavedTitle', 'toastMissingTitle',
    ];
    const i18nObjCheck = vm.runInNewContext(`(${appJsCheck.match(/const I18N = (\{[\s\S]*?\n\});/)[1]})`);
    for (const dk of requiredDynKeys) {
      assert.ok(i18nObjCheck.en && i18nObjCheck.en[dk], `Missing EN dynamic i18n key: ${dk}`);
      assert.ok(i18nObjCheck.fr && i18nObjCheck.fr[dk], `Missing FR dynamic i18n key: ${dk}`);
    }

    // Unit-test computeEditorValidationSummary and filterQuickPaletteItems
    const valFnCode = appJsCheck.match(/function computeEditorValidationSummary\(tpl, formData, headerVals\) \{[\s\S]*?\n\}/)[0];
    const palFnCode = appJsCheck.match(/function filterQuickPaletteItems\(items, query, category\) \{[\s\S]*?\n\}/)[0];
    const uxSandbox = {};
    vm.runInNewContext(`${valFnCode}\n${palFnCode}`, uxSandbox);

    const tplSchema = {
      sections: [
        {fields: [{key: 'dx', label: 'Diagnosis', required: true}, {key: 'notes', label: 'Notes', required: false}]},
      ],
    };
    const vEmpty = uxSandbox.computeEditorValidationSummary(tplSchema, {}, {patientName: '', patientMrn: ''});
    assert.equal(vEmpty.ready, false);
    assert.equal(vEmpty.missingCount, 3, 'Should detect missing Patient Name, MRN, and required Diagnosis');
    const vPartial = uxSandbox.computeEditorValidationSummary(tplSchema, {dx: 'Malaria'}, {patientName: 'Jane Doe', patientMrn: ''});
    assert.equal(vPartial.ready, false);
    assert.equal(vPartial.missingCount, 1);
    const vReady = uxSandbox.computeEditorValidationSummary(tplSchema, {dx: 'Malaria'}, {patientName: 'Jane Doe', patientMrn: 'MRN-10'});
    assert.equal(vReady.ready, true);
    assert.equal(vReady.missingCount, 0);

    const samplePalette = [
      {kind: 'PANEL', title: 'Dashboard', sub: 'KPIs', code: 'PANEL'},
      {kind: 'FORM', title: 'Admission Record', sub: 'ADM-001 · Inpatient', code: 'ADM-001'},
      {kind: 'DOC', title: 'Discharge Summary', sub: 'Jane Doe · MRN-10', code: 'DIS-009'},
    ];
    assert.equal(uxSandbox.filterQuickPaletteItems(samplePalette, '', 'ALL').length, 3);
    assert.equal(uxSandbox.filterQuickPaletteItems(samplePalette, '', 'FORM').length, 1);
    assert.equal(uxSandbox.filterQuickPaletteItems(samplePalette, 'jane', 'ALL').length, 1);
    assert.equal(uxSandbox.filterQuickPaletteItems(samplePalette, 'adm-001', 'FORM').length, 1);
    assert.equal(uxSandbox.filterQuickPaletteItems(samplePalette, 'adm-001', 'DOC').length, 0);

    // (m) v1.2.0 PRODUCTIVITY TOOLS SMOKE + UNIT TESTS: Pinned & Recent Forms strips,
    //     Inline missing-field jump links & Save & Print, Saved Documents status pills,
    //     Document Studio JSON import/export, Receipts currency & tax settings,
    //     and EN/FR modal & notice coverage
    for (const prodId of [
      'formsPinnedStrip',
      'formsPinnedRow',
      'formsRecentStrip',
      'formsRecentRow',
      'editorPinBtn',
      'editorMissingJumpList',
      'editorSaveAndPrintBtn',
      'rcpStatTax',
      'receiptsSettingsBar',
      'rcpCurrencySelect',
      'rcpTaxRateInput',
      'rcpSaveSettingsBtn',
      'draftsStatusSummary',
      'draftStatusAllPill',
      'draftStatusDraftPill',
      'draftStatusReviewPill',
      'draftStatusFinalPill',
      'studioImportFileInput',
      'studioImportJsonBtn',
      'studioExportJsonBtn',
    ]) {
      assert.ok(htmlCheck.includes(`id="${prodId}"`), `Productivity smoke test: missing element #${prodId}`);
    }

    assert.ok(appJsCheck.includes("let activeDraftStatusFilter = 'ALL';"), 'Missing activeDraftStatusFilter declaration in app.js');

    const requiredModalI18nKeys = [
      'mobileQrTitle',
      'peerDrawerTitle',
      'directorSignTitle',
      'fleetLockTitle',
      'saveAndPrintBtn',
      'studioImportJsonBtn',
      'studioExportJsonBtn',
      'pinnedFormsLabel',
      'recentFormsLabel',
    ];
    for (const mk of requiredModalI18nKeys) {
      assert.ok(i18nObjCheck.en && i18nObjCheck.en[mk], `Missing EN modal/productivity i18n key: ${mk}`);
      assert.ok(i18nObjCheck.fr && i18nObjCheck.fr[mk], `Missing FR modal/productivity i18n key: ${mk}`);
    }

    // Check missingKeys returned by computeEditorValidationSummary
    assert.ok(Array.isArray(vEmpty.missingKeys), 'computeEditorValidationSummary must return missingKeys array');
    assert.equal(vEmpty.missingKeys.length, 3);
    assert.equal(
      JSON.stringify(vEmpty.missingKeys.map((m) => m.key)),
      JSON.stringify(['__PATIENT_NAME__', '__PATIENT_MRN__', 'dx']),
      'missingKeys must include __PATIENT_NAME__, __PATIENT_MRN__, and required field keys',
    );
    assert.equal(vReady.missingKeys.length, 0);

    // Unit-test validateStudioTemplateJson extracted from app.js
    const importFnCode = appJsCheck.match(/function validateStudioTemplateJson\(rawObj\) \{[\s\S]*?\n\}/)[0];
    const prodSandbox = {};
    vm.runInNewContext(importFnCode, prodSandbox);
    assert.equal(prodSandbox.validateStudioTemplateJson([]).valid, false, 'Must reject array JSON root');
    assert.equal(prodSandbox.validateStudioTemplateJson({sections: [{fields: []}]}).valid, false, 'Must reject missing title');
    assert.equal(prodSandbox.validateStudioTemplateJson({title: 'T', sections: []}).valid, false, 'Must reject empty sections');
    assert.equal(prodSandbox.validateStudioTemplateJson({title: 'T', sections: [{title: 'S1'}]}).valid, false, 'Must reject section without fields array');
    const validImp = prodSandbox.validateStudioTemplateJson({
      code: 'lab-99',
      title: 'Lab Intake',
      department_code: 'lab',
      sections: [{title: 'Vitals', columns: 1, fields: [{key: 'bp/sys!', label: 'Systolic BP', required: true}]}],
    });
    assert.equal(validImp.valid, true);
    assert.equal(validImp.template.code, 'LAB-99');
    assert.equal(validImp.template.departmentCode, 'LAB');
    assert.equal(validImp.template.sections[0].columns, 1);
    assert.equal(validImp.template.sections[0].fields[0].key, 'bp_sys_');

    // Unit-test computeReceiptTaxSummary extracted from v110-modules.js
    const rcpFnMatch = v110Check.match(/function computeReceiptTaxSummary\(totalAmount, taxRate, currency\) \{[\s\S]*?\n  \}/);
    assert.ok(rcpFnMatch, 'Missing computeReceiptTaxSummary in v110-modules.js');
    vm.runInNewContext(rcpFnMatch[0], prodSandbox);

    const taxXaf = prodSandbox.computeReceiptTaxSummary(50000, 0, 'xaf');
    assert.equal(taxXaf.currency, 'XAF');
    assert.equal(taxXaf.taxAmount, 0);
    assert.ok(taxXaf.formattedTotal.endsWith('XAF'));

    const taxUsd = prodSandbox.computeReceiptTaxSummary(100, 19.25, 'USD');
    assert.equal(taxUsd.currency, 'USD');
    assert.equal(taxUsd.taxAmount, 19.25);
    assert.ok(taxUsd.formattedTax.endsWith('USD'));

    const taxClamped = prodSandbox.computeReceiptTaxSummary(200, 80, 'EUR');
    assert.equal(taxClamped.taxRate, 50, 'taxRate > 50 must clamp to 50');
    assert.equal(taxClamped.taxAmount, 100);

    // (n) v1.2.0 PRINT FIDELITY, BRANDING PREVIEW, BATCH PRINT, STUDIO UNDO/REDO,
    //     LOCAL FILL PRESETS & COMPACT MODE SMOKE + UNIT TESTS
    for (const pfId of [
      'compactModeToggleBtn',
      'editorPrintSettingsBar',
      'editorPrintDensitySelect',
      'editorPrintMarginsSelect',
      'editorShowHeaderCb',
      'editorShowWatermarkCb',
      'editorShowFooterCb',
      'editorPresetsBar',
      'editorPresetSelect',
      'editorApplyPresetBtn',
      'editorPresetNameInput',
      'editorSavePresetBtn',
      'editorDeletePresetBtn',
      'brandingPreviewStatus',
      'brandingPreviewControls',
      'brandingPreviewDensity',
      'brandingPreviewHeaderCb',
      'brandingPreviewWatermarkCb',
      'brandingPreviewFooterCb',
      'draftsBulkPrintBtn',
      'studioUndoBtn',
      'studioRedoBtn',
      'batchPrintContainer',
    ]) {
      assert.ok(htmlCheck.includes(`id="${pfId}"`), `Print/Studio smoke test: missing element #${pfId}`);
    }

    const requiredPrintI18nKeys = [
      'compactModeBtn', 'compactModeActiveBtn', 'batchPrintSelectedBtn', 'undoBtn', 'redoBtn',
      'printDensityLabel', 'printMarginsLabel', 'showHeaderLabel', 'showWatermarkLabel', 'showFooterLabel',
      'fillPresetsLabel', 'applyPresetBtn', 'savePresetBtn', 'deletePresetBtn', 'presetNamePlaceholder',
      'previewControlsLabel', 'toastBatchPrintEmpty', 'toastPresetSaved', 'toastPresetApplied', 'toastPresetDeleted',
    ];
    for (const pk of requiredPrintI18nKeys) {
      assert.ok(i18nObjCheck.en && i18nObjCheck.en[pk], `Missing EN print/studio i18n key: ${pk}`);
      assert.ok(i18nObjCheck.fr && i18nObjCheck.fr[pk], `Missing FR print/studio i18n key: ${pk}`);
    }

    // Smoke checks for CSS print/compact classes and cross-panel sync event
    assert.ok(cssCheck.includes('body.compact-ui'), 'styles.css must define compact-ui comfort mode rules');
    assert.ok(cssCheck.includes('body.is-batch-printing #batchPrintContainer'), 'styles.css must define @media print batch printing rules');
    assert.ok(cssCheck.includes('.studio-drag-handle'), 'styles.css must style Document Studio drag handles');
    assert.ok(appJsCheck.includes('opes-print-prefs-changed') && v110Check.includes('opes-print-prefs-changed'), 'Branding preview and Editor print controls must sync via opes-print-prefs-changed event');
    assert.ok(appJsCheck.includes("handle.className = 'studio-drag-handle'"), 'Document Studio must render drag-and-drop field handles');

    // Unit-test sanitizePrintPrefs, pushStudioHistorySnapshot, and buildFormFillPreset extracted from app.js
    const spFn = appJsCheck.match(/function sanitizePrintPrefs\(raw\) \{[\s\S]*?\n\}/)[0];
    const shFn = appJsCheck.match(/function pushStudioHistorySnapshot\(history, index, snapshot, maxSteps\) \{[\s\S]*?\n\}/)[0];
    const fpFn = appJsCheck.match(/function buildFormFillPreset\(name, formData\) \{[\s\S]*?\n\}/)[0];
    const pfSandbox = {};
    vm.runInNewContext(`${spFn}\n${shFn}\n${fpFn}`, pfSandbox);

    const defPrefs = pfSandbox.sanitizePrintPrefs({density: 'huge', margins: 'invalid'});
    assert.equal(defPrefs.density, 'comfortable');
    assert.equal(defPrefs.margins, 'normal');
    assert.equal(defPrefs.showHeader, true);
    assert.equal(defPrefs.showWatermark, true);
    assert.equal(defPrefs.showFooter, true);

    const custPrefs = pfSandbox.sanitizePrintPrefs({density: 'compact', margins: 'narrow', showHeader: false, showFooter: false});
    assert.equal(custPrefs.density, 'compact');
    assert.equal(custPrefs.margins, 'narrow');
    assert.equal(custPrefs.showHeader, false);
    assert.equal(custPrefs.showWatermark, true);
    assert.equal(custPrefs.showFooter, false);

    let hist = pfSandbox.pushStudioHistorySnapshot([], -1, [{id: 's1'}], 3);
    assert.equal(hist.index, 0);
    assert.equal(hist.history.length, 1);
    // Duplicate snapshot must not push a new entry
    hist = pfSandbox.pushStudioHistorySnapshot(hist.history, hist.index, [{id: 's1'}], 3);
    assert.equal(hist.history.length, 1);
    hist = pfSandbox.pushStudioHistorySnapshot(hist.history, hist.index, [{id: 's2'}], 3);
    hist = pfSandbox.pushStudioHistorySnapshot(hist.history, hist.index, [{id: 's3'}], 3);
    assert.equal(hist.history.length, 3);
    // Branching from index 1 truncates redo tail
    hist = pfSandbox.pushStudioHistorySnapshot(hist.history, 1, [{id: 's2b'}], 3);
    assert.equal(hist.history.length, 3);
    assert.equal(hist.index, 2);
    assert.equal(hist.history[2][0].id, 's2b');
    // Respect maxSteps cap
    hist = pfSandbox.pushStudioHistorySnapshot(hist.history, hist.index, [{id: 's4'}], 3);
    assert.equal(hist.history.length, 3);
    assert.equal(hist.history[0][0].id, 's2');

    // Fill presets must block patient identity / EMR-like fields and images
    assert.equal(pfSandbox.buildFormFillPreset('   ', {dept: 'Lab'}), null);
    const presetObj = pfSandbox.buildFormFillPreset('Pediatric Desk', {
      patient_name: 'Alice',
      patientMrn: 'MRN-1',
      dob: '2020-01-01',
      encounter_no: 'ENC-9',
      department: 'Pediatrics',
      attending_role: 'Nurse',
      empty_note: '   ',
      sig_img: 'data:image/png;base64,abc',
      checklist: ['Verified'],
    });
    assert.equal(presetObj.name, 'Pediatric Desk');
    assert.equal(Object.prototype.hasOwnProperty.call(presetObj.fields, 'patient_name'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(presetObj.fields, 'patientMrn'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(presetObj.fields, 'dob'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(presetObj.fields, 'encounter_no'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(presetObj.fields, 'sig_img'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(presetObj.fields, 'empty_note'), false);
    assert.equal(presetObj.fields.department, 'Pediatrics');
    assert.equal(presetObj.fields.attending_role, 'Nurse');

    // (o) v1.2.0 LAN PEER TOOLS, REPORTS DATE RANGE, RECEIPTS STATUS PILLS,
    //     COPY BUTTONS, SIDEBAR TOOLTIPS, EN/FR SUBTITLES & ZERO LEGACY MONO CLASSES
    for (const lanId of [
      'editorCopyUidBtn',
      'copyLanIpBtn',
      'copyLanCodeBtn',
      'lanPeerSummaryBadge',
      'lanPeerFilterInput',
      'mobileQrCopyUrlBtn',
      'reportsDateBar',
      'reportsFromDate',
      'reportsToDate',
      'reportsApplyDateBtn',
      'reportsClearDateBtn',
      'reportsFilteredSummary',
      'receiptsStatusPills',
      'rcpStatusAllPill',
      'rcpStatusDraftPill',
      'rcpStatusReviewPill',
      'rcpStatusFinalPill',
      'setupSyncHost',
    ]) {
      assert.ok(htmlCheck.includes(`id="${lanId}"`), `LAN/Reports/Receipts smoke test: missing element #${lanId}`);
    }

    // Enforce zero legacy "mono" class attributes in index.html
    const remainingMonoClasses = htmlCheck.match(/class="[^"]*\bmono\b[^"]*"/g) || [];
    assert.equal(remainingMonoClasses.length, 0, `Expected zero legacy mono class attributes in index.html, found ${remainingMonoClasses.length}`);

    // Verify new EN/FR subtitle and button keys exist in BOTH languages
    const requiredLanI18nKeys = [
      'copyUidBtn', 'copyLanIpBtn', 'copyLinkBtn',
      'lanSub', 'lanPairHelpSub', 'lanManualHeading', 'lanPairSyncBtn', 'lanDetectedHeading',
      'hospitalSetupSub', 'mobileQrLinkLabel', 'mobileQrExpiresSub', 'mobileQrSyncNote',
      'dateFromLabel', 'dateToLabel', 'applyDateFilterBtn', 'clearDateFilterBtn', 'toastCopied',
    ];
    for (const lk of requiredLanI18nKeys) {
      assert.ok(i18nObjCheck.en && i18nObjCheck.en[lk], `Missing EN LAN/Reports i18n key: ${lk}`);
      assert.ok(i18nObjCheck.fr && i18nObjCheck.fr[lk], `Missing FR LAN/Reports i18n key: ${lk}`);
    }

    assert.ok(cssCheck.includes('.rcp-status-badge.is-final'), 'styles.css must define Receipts Hub status badge pills');
    assert.ok(cssCheck.includes('.reports-date-bar'), 'styles.css must define Reports date-range bar');
    assert.ok(v110Check.includes('activeReceiptStatusFilter'), 'v110-modules.js must filter Receipts Hub by status pill');

    // Unit-test filterDocsByDateRange and filterLanPeers extracted from app.js
    const drFn = appJsCheck.match(/function filterDocsByDateRange\(docs, fromIso, toIso\) \{[\s\S]*?\n\}/)[0];
    const lpFn = appJsCheck.match(/function filterLanPeers\(peers, query\) \{[\s\S]*?\n\}/)[0];
    const oSandbox = {};
    vm.runInNewContext(`${drFn}\n${lpFn}`, oSandbox);

    const sampleDocs = [
      {uid: 'D1', updated_at: '2026-10-05T10:00:00Z'},
      {uid: 'D2', updated_at: '2026-11-15T12:30:00Z'},
      {uid: 'D3', updated_at: '2026-12-20T09:00:00Z'},
      {uid: 'D4'},
    ];
    assert.equal(oSandbox.filterDocsByDateRange(sampleDocs, '', '').length, 4);
    assert.equal(oSandbox.filterDocsByDateRange(sampleDocs, '2026-11-01', '2026-12-31').length, 2);
    assert.equal(oSandbox.filterDocsByDateRange(sampleDocs, '2026-12-01', '').length, 1);
    assert.equal(oSandbox.filterDocsByDateRange(sampleDocs, '', '2026-10-31').length, 1);

    const samplePeers = [
      {deviceName: 'Nurse-Station-1', hospitalName: 'Saint Padre Pio', address: '192.168.1.12', syncPort: 47821},
      {deviceName: 'Lab-Desk-2', hospitalName: 'Central Clinic', address: '10.0.0.8', syncPort: 47821},
    ];
    assert.equal(oSandbox.filterLanPeers(samplePeers, '').length, 2);
    assert.equal(oSandbox.filterLanPeers(samplePeers, 'padre').length, 1);
    assert.equal(oSandbox.filterLanPeers(samplePeers, '10.0.0').length, 1);
    assert.equal(oSandbox.filterLanPeers(samplePeers, 'pharmacy').length, 0);

    // (p) v1.2.0 AUDIT FILTER, AI OUTPUT TOOLS, ZERO JS MONO TOKENS,
    //     SLASH FOCUS-SEARCH, DASHBOARD STORAGE/BACKUP & SYNC/AI/AUDIT EN/FR
    for (const pId of [
      'dashQuickBackupBtn',
      'dashStorageFootprintBar',
      'dashStorageFootprint',
      'aiOutputStats',
      'aiDownloadTxtBtn',
      'auditMatchCount',
      'auditSearchInput',
      'auditTypePills',
    ]) {
      assert.ok(htmlCheck.includes(`id="${pId}"`), `Audit/AI/Dashboard smoke test: missing element #${pId}`);
    }

    // Enforce zero legacy mono tokens across ALL renderer JS files (in addition to HTML and CSS)
    for (const jsRel of ['app.js', 'v110-modules.js', 'v120-ops.js', 'paper-engine.js']) {
      const src = fs.readFileSync(path.join(ROOT, 'renderer', jsRel), 'utf8');
      const hits = src.match(/\bmono\b/g) || [];
      assert.equal(hits.length, 0, `Expected zero legacy mono tokens in ${jsRel}, found ${hits.length}`);
    }

    const requiredPI18nKeys = [
      'quickBackupBtn', 'aiSubtitle', 'aiCloudNote', 'downloadTxtBtn',
      'syncSubtitlePrefix', 'syncLicStatusLabel', 'syncGraceStatusLabel',
      'auditEventsHeading', 'toastAiEmptyDownload',
    ];
    for (const pk of requiredPI18nKeys) {
      assert.ok(i18nObjCheck.en && i18nObjCheck.en[pk], `Missing EN Sync/AI/Audit i18n key: ${pk}`);
      assert.ok(i18nObjCheck.fr && i18nObjCheck.fr[pk], `Missing FR Sync/AI/Audit i18n key: ${pk}`);
    }

    assert.ok(appJsCheck.includes("e.key === '/'") && appJsCheck.includes("['panelAudit', 'auditSearchInput']"), 'Slash key must focus active panel search input');
    assert.ok(appJsCheck.includes("window.opesDesktop.exportOfflineBackup()"), 'Dashboard quick backup must reuse exportOfflineBackup IPC');

    // Unit-test computeTextStats, classifyAuditAction, and filterAuditEvents
    const tsFn = appJsCheck.match(/function computeTextStats\(text\) \{[\s\S]*?\n\}/)[0];
    const caFn = appJsCheck.match(/function classifyAuditAction\(action\) \{[\s\S]*?\n\}/)[0];
    const faFn = appJsCheck.match(/function filterAuditEvents\(events, query, category\) \{[\s\S]*?\n\}/)[0];
    const pSandbox = {};
    vm.runInNewContext(`${tsFn}\n${caFn}\n${faFn}`, pSandbox);

    assert.equal(pSandbox.computeTextStats('   ').words, 0);
    assert.equal(pSandbox.computeTextStats('   ').chars, 0);
    assert.equal(pSandbox.computeTextStats('Clinical consent approved').words, 3);
    assert.equal(pSandbox.computeTextStats('Clinical consent approved').chars, 25);

    assert.equal(pSandbox.classifyAuditAction('DOC_SAVED'), 'DOC');
    assert.equal(pSandbox.classifyAuditAction('STAFF_PIN_LOGIN'), 'AUTH');
    assert.equal(pSandbox.classifyAuditAction('LAN_PEER_SYNC'), 'LAN');
    assert.equal(pSandbox.classifyAuditAction('LICENSE_IMPORTED'), 'SYNC');
    assert.equal(pSandbox.classifyAuditAction('OFFLINE_BACKUP_EXPORT'), 'BACKUP');

    const sampleAudit = [
      {id: 1, action: 'DOC_SAVED', actor_email: 'dr.anne', entry_hash: 'aaa111'},
      {id: 2, action: 'STAFF_PIN_LOGIN', actor_email: 'nurse.paul', entry_hash: 'bbb222'},
      {id: 3, action: 'LAN_PEER_SYNC', actor_email: 'system', entry_hash: 'ccc333'},
      {id: 4, action: 'OFFLINE_BACKUP_EXPORT', actor_email: 'admin', entry_hash: 'ddd444'},
    ];
    assert.equal(pSandbox.filterAuditEvents(sampleAudit, '', 'ALL').length, 4);
    assert.equal(pSandbox.filterAuditEvents(sampleAudit, '', 'AUTH').length, 1);
    assert.equal(pSandbox.filterAuditEvents(sampleAudit, 'bbb222', 'ALL').length, 1);
    assert.equal(pSandbox.filterAuditEvents(sampleAudit, 'dr.anne', 'LAN').length, 0);

    // (q) v1.2.0 ABOUT SHORTCUTS & DIAGNOSTICS, STAFF ROLE COUNTS & SAFE CSV,
    //     ZERO DEAD .MONO CSS SELECTORS, EN/FR PLACEHOLDERS & README ROLLOUT GUIDE
    for (const qId of ['exportStaffCsvBtn', 'staffRoleSummaryStrip', 'aboutCopyDiagBtn']) {
      assert.ok(htmlCheck.includes(`id="${qId}"`), `Polish smoke test: missing element #${qId}`);
    }
    assert.ok(htmlCheck.includes('shortcutSlashSearch') && htmlCheck.includes('shortcutStudioUndo') && htmlCheck.includes('shortcutStudioRedo'), 'About shortcuts must list /, Ctrl+Z, and Ctrl+Y');

    // Enforce zero dead .mono selectors in styles.css
    assert.ok(!/\.mono\b/.test(cssCheck), 'styles.css must contain zero dead .mono selectors');

    // Every data-i18n-placeholder key in index.html must exist in BOTH EN and FR
    const phKeys = Array.from(htmlCheck.matchAll(/data-i18n-placeholder="([^"]+)"/g)).map((m) => m[1]);
    assert.ok(phKeys.length >= 6, 'Expected >= 6 translated search placeholders');
    for (const pk of phKeys) {
      assert.ok(i18nObjCheck.en && i18nObjCheck.en[pk], `Missing EN placeholder i18n key: ${pk}`);
      assert.ok(i18nObjCheck.fr && i18nObjCheck.fr[pk], `Missing FR placeholder i18n key: ${pk}`);
    }
    for (const qk of ['studioSubtitle', 'exportStaffCsvBtn', 'aboutCopyDiagBtn', 'shortcutSlashSearch', 'shortcutStudioUndo', 'shortcutStudioRedo', 'toastStaffExported']) {
      assert.ok(i18nObjCheck.en && i18nObjCheck.en[qk], `Missing EN i18n key: ${qk}`);
      assert.ok(i18nObjCheck.fr && i18nObjCheck.fr[qk], `Missing FR i18n key: ${qk}`);
    }

    // Verify README rollout guide covers shortcuts, LAN firewall ports, backups, and v1.2.0
    const readmeText = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    assert.ok(readmeText.includes('v1.3.2'), 'README must reflect version v1.3.2');
    assert.ok(readmeText.includes('41234') && readmeText.includes('47821'), 'README must document UDP 41234 and TCP 47821 LAN ports');
    assert.ok(readmeText.includes('Keyboard Shortcuts') && readmeText.includes('Hospital IT Rollout Checklist'), 'README must include shortcuts table and rollout checklist');

    // Unit-test buildSafeStaffCsvRows excludes PINs, hashes, and secrets
    const staffFn = appJsCheck.match(/function buildSafeStaffCsvRows\(staffList\) \{[\s\S]*?\n\}/)[0];
    const qSandbox = {};
    vm.runInNewContext(staffFn, qSandbox);
    const safeRows = qSandbox.buildSafeStaffCsvRows([
      {username: 'dr.anne', full_name: 'Dr. Anne', role: 'PHYSICIAN', department: 'MED', last_login_at: '2026-12-30', pin_hash: 'SECRET_HASH', pin: '1234', password: 'pw'},
    ]);
    assert.equal(safeRows.length, 1);
    assert.equal(safeRows[0].length, 5);
    assert.ok(!JSON.stringify(safeRows).includes('SECRET_HASH') && !JSON.stringify(safeRows).includes('1234') && !JSON.stringify(safeRows).includes('pw'), 'Safe Staff CSV must never include PINs, hashes, or passwords');

    // (r) v1.2.0 SHARED FOLDER EN/FR, DISPATCH SLIP & BATCH CLEAR, FORMS SORT & COUNT BADGES,
    //     REMAINING PLACEHOLDERS & MODAL ESCAPE/FOCUS-TRAP POLISH
    for (const rId of [
      'formsSortSelect',
      'sharedPrintSlipBtn',
      'sharedClearCompletedBtn',
      'sharedClearConfirmBar',
      'sharedClearConfirmText',
      'sharedConfirmClearBtn',
      'sharedCancelClearBtn',
    ]) {
      assert.ok(htmlCheck.includes(`id="${rId}"`), `Shared/Forms smoke test: missing element #${rId}`);
    }

    const requiredRI18nKeys = [
      'formsSortDefault', 'formsSortTitleAsc', 'formsSortTitleDesc', 'formsSortCodeAsc', 'formsSortDeptAsc',
      'sharedSubtitle', 'sharedAllDestinations', 'sharedPrintSlipBtn', 'sharedClearCompletedBtn',
      'sharedRefreshBtn', 'sharedConfirmClearBtn', 'sharedCancelClearBtn', 'sharedDropHeading',
      'sharedDropHint', 'sharedPickFileBtn', 'sharedTabReceived', 'sharedTabSent', 'sharedTabDirector',
      'sharedTabAll', 'sharedPriorityAll', 'sharedPriorityStat', 'sharedPriorityUrgent',
      'sharedPriorityNormal', 'sharedShowingAll', 'sharedSummaryTpl', 'sharedClearConfirmMsg',
      'toastSharedCleared', 'toastSharedClearNone', 'toastDispatchSlipEmpty',
    ];
    for (const rk of requiredRI18nKeys) {
      assert.ok(i18nObjCheck.en && i18nObjCheck.en[rk], `Missing EN Shared/Forms i18n key: ${rk}`);
      assert.ok(i18nObjCheck.fr && i18nObjCheck.fr[rk], `Missing FR Shared/Forms i18n key: ${rk}`);
    }

    assert.ok(phKeys.length >= 18, `Expected >= 18 translated data-i18n-placeholder keys, got ${phKeys.length}`);
    assert.ok(cssCheck.includes('.dispatch-slip-table') && cssCheck.includes('.chip-count-badge'), 'styles.css must define dispatch slip and quick-chip count badge styles');
    assert.ok(appJsCheck.includes("e.key === 'Tab'") && appJsCheck.includes('getTopOpenModal()') && appJsCheck.includes('closeModalElement(topModal)'), 'Modal Tab focus trap and Escape restore must be wired');
    assert.ok(appJsCheck.includes('function focusModalElement(') && appJsCheck.indexOf('function focusModalElement(') > appJsCheck.indexOf('function bindEvents') === false || appJsCheck.includes('const MODAL_IDS_STACK ='), 'Modal helpers must live in top-level scope');
    assert.ok(v110Check.includes("tr('sharedSummaryTpl')"), 'v110-modules.js must translate Shared Folder summary line');

    // Unit-test sortTemplatesList and selectCompletedSharedItems extracted from app.js
    const sortFn = appJsCheck.match(/function sortTemplatesList\(rows, sortKey\) \{[\s\S]*?\n\}/)[0];
    const doneFn = appJsCheck.match(/function selectCompletedSharedItems\(items\) \{[\s\S]*?\n\}/)[0];
    const rSandbox = {};
    vm.runInNewContext(`${sortFn}\n${doneFn}`, rSandbox);

    const sampleTpls = [
      {code: 'SUR-002', title: 'Consent Form', department_code: 'SUR'},
      {code: 'ADM-001', title: 'Admission Intake', department_code: 'ADM'},
      {code: 'LAB-003', title: 'Blood Panel', department_code: 'LAB'},
    ];
    assert.equal(rSandbox.sortTemplatesList(sampleTpls, 'TITLE_ASC')[0].code, 'ADM-001');
    assert.equal(rSandbox.sortTemplatesList(sampleTpls, 'TITLE_DESC')[0].code, 'SUR-002');
    assert.equal(rSandbox.sortTemplatesList(sampleTpls, 'CODE_ASC')[0].code, 'ADM-001');
    assert.equal(rSandbox.sortTemplatesList(sampleTpls, 'DEPT_ASC')[1].department_code, 'LAB');
    assert.equal(sampleTpls[0].code, 'SUR-002', 'sortTemplatesList must not mutate input array');

    const completed = rSandbox.selectCompletedSharedItems([
      {id: '1', status: 'OPEN'},
      {id: '2', status: 'PRINTED_DELIVERED'},
      {id: '3', status: 'IN_REVIEW'},
      {id: '4', status: 'APPROVED'},
      {id: '5', status: 'RETURNED'},
      {id: '6', status: 'TREATED'},
    ]);
    assert.equal(completed.length, 4);
    assert.equal(JSON.stringify(completed.map((c) => c.id)), JSON.stringify(['2', '4', '5', '6']));

    // (s) v1.2.0 15 SECTION HEADINGS EN/FR, BRANDING JSON BACKUP/RESET,
    //     REPORTS LOCAL DEPT CSV, LOGIN/EDITOR PLACEHOLDERS & A11Y SKIP LINK + ARIA-LIVE
    for (const sId of [
      'mainContent',
      'srAnnouncer',
      'brandingExportJsonBtn',
      'brandingImportJsonBtn',
      'brandingImportFileInput',
      'brandingResetBtn',
      'exportLocalDeptCsvBtn',
    ]) {
      assert.ok(htmlCheck.includes(`id="${sId}"`), `Polish smoke test (s): missing element #${sId}`);
    }
    assert.ok(htmlCheck.includes('class="skip-link"') && htmlCheck.includes('href="#mainContent"'), 'Skip to main content link must target #mainContent');
    assert.ok(cssCheck.includes('.skip-link:focus') && cssCheck.includes('.sr-only'), 'styles.css must define .skip-link:focus and .sr-only');
    const ariaLiveCount = (htmlCheck.match(/aria-live="/g) || []).length;
    assert.ok(ariaLiveCount >= 6, `Expected >= 6 aria-live regions, got ${ariaLiveCount}`);
    assert.ok(phKeys.length >= 30, `Expected >= 30 translated data-i18n-placeholder keys, got ${phKeys.length}`);

    const requiredSI18nKeys = [
      'skipToMain', 'secCategorizedExplorer', 'secQuickIssueFinance', 'secIssuedLedger',
      'secBrandingLetterhead', 'secBrandingAssets', 'secBrandingDirSig', 'secBrandingLivePreview',
      'secReportsDocTypes', 'secReportsLocalDept', 'secReportsBundled', 'secSetupFacility',
      'secSetupOnline', 'secSetupStaff', 'secSetupMySig', 'secSyncBackups',
      'brandingExportJsonBtn', 'brandingImportJsonBtn', 'brandingResetBtn', 'exportDeptCsvBtn',
      'toastBrandingExported', 'toastBrandingImported', 'toastBrandingInvalidJson', 'toastBrandingReset',
      'toastDeptCsvExported', 'toastDeptCsvEmpty',
    ];
    for (const sk of requiredSI18nKeys) {
      assert.ok(i18nObjCheck.en && i18nObjCheck.en[sk], `Missing EN section/a11y i18n key: ${sk}`);
      assert.ok(i18nObjCheck.fr && i18nObjCheck.fr[sk], `Missing FR section/a11y i18n key: ${sk}`);
    }

    // Unit-test sanitizeBrandingImportJson and buildLocalDeptBreakdownCsvRows
    const brFnMatch = v110Check.match(/function sanitizeBrandingImportJson\(rawObj\) \{[\s\S]*?\n  \}/);
    assert.ok(brFnMatch, 'Missing sanitizeBrandingImportJson in v110-modules.js');
    const deptCsvFn = appJsCheck.match(/function buildLocalDeptBreakdownCsvRows\(docs\) \{[\s\S]*?\n\}/)[0];
    const sSandbox = {};
    vm.runInNewContext(`${brFnMatch[0]}\n${deptCsvFn}`, sSandbox);

    assert.equal(sSandbox.sanitizeBrandingImportJson([]).valid, false, 'Must reject array branding JSON');
    assert.equal(sSandbox.sanitizeBrandingImportJson({unknownKey: 'x'}).valid, false, 'Must reject JSON with zero known branding keys');
    const goodBr = sSandbox.sanitizeBrandingImportJson({
      hospitalName: 'General Clinic',
      headerLayout: 'centered',
      primaryColor: '#123456',
      accentColor: 'not-a-color',
      watermarkOpacity: 0.9,
      logoDataUrl: 'javascript:alert(1)',
      officialSealDataUrl: 'data:image/png;base64,abc123',
      extraMalicious: 'drop',
    });
    assert.equal(goodBr.valid, true);
    assert.equal(goodBr.branding.hospitalName, 'General Clinic');
    assert.equal(goodBr.branding.headerLayout, 'CENTERED');
    assert.equal(goodBr.branding.primaryColor, '#123456');
    assert.equal(Object.prototype.hasOwnProperty.call(goodBr.branding, 'accentColor'), false, 'Invalid hex color must be dropped');
    assert.equal(goodBr.branding.watermarkOpacity, 0.25, 'Opacity must clamp to 0.25');
    assert.equal(Object.prototype.hasOwnProperty.call(goodBr.branding, 'logoDataUrl'), false, 'Non-image data URLs must be rejected');
    assert.equal(goodBr.branding.officialSealDataUrl, 'data:image/png;base64,abc123');
    assert.equal(Object.prototype.hasOwnProperty.call(goodBr.branding, 'extraMalicious'), false);

    const deptRows = sSandbox.buildLocalDeptBreakdownCsvRows([
      {department_code: 'MED', status: 'DRAFT'},
      {department_code: 'med', status: 'FINALIZED'},
      {department_code: 'MED', status: 'IN_REVIEW'},
      {department_code: 'LAB', status: 'FINALIZED'},
    ]);
    assert.equal(deptRows.length, 2);
    assert.equal(JSON.stringify(deptRows[0]), JSON.stringify(['MED', 3, 1, 1, 1]));
    assert.equal(JSON.stringify(deptRows[1]), JSON.stringify(['LAB', 1, 0, 0, 1]));

    // (t) v1.2.0 KPI & COLLAB EN/FR LABELS, DRAFTS LEDGER CSV EXPORT,
    //     REMAINING PLACEHOLDERS & READ-ONLY BACKUP JSON INSPECTOR
    for (const tId of [
      'exportDraftsCsvBtn',
      'syncInspectBackupBtn',
      'syncInspectBackupInput',
      'syncBackupInspectOut',
      'editorPostCommentBtn',
    ]) {
      assert.ok(htmlCheck.includes(`id="${tId}"`), `Polish smoke test (t): missing element #${tId}`);
    }
    assert.ok(phKeys.length >= 36, `Expected >= 36 translated data-i18n-placeholder keys, got ${phKeys.length}`);

    const requiredTI18nKeys = [
      'kpiDashForms', 'kpiDashDocs', 'kpiDashShared', 'kpiDashGrace',
      'kpiRepTotal', 'kpiRepFinalized', 'kpiRepDrafts', 'kpiRepSharedQueue',
      'collabCommentsTab', 'collabVersionsTab', 'collabLogsTab', 'hidePanelBtn', 'postCommentBtn',
      'saveScheduleBtn', 'backupNowBtn',
      'draftSortNewest', 'draftSortOldest', 'draftSortTitleAsc', 'draftSortPatientAsc', 'draftSortStatus',
      'exportDraftsCsvBtn', 'toastDraftsCsvExported', 'toastDraftsCsvEmpty',
      'backupInspectorHeading', 'backupInspectorSub', 'inspectBackupBtn',
      'toastBackupInspected', 'toastBackupInvalid',
      'phStudioDesc', 'phObCampus', 'phObAdminName', 'phQrVerifyInput',
    ];
    for (const tk of requiredTI18nKeys) {
      assert.ok(i18nObjCheck.en && i18nObjCheck.en[tk], `Missing EN KPI/Drafts/Backup i18n key: ${tk}`);
      assert.ok(i18nObjCheck.fr && i18nObjCheck.fr[tk], `Missing FR KPI/Drafts/Backup i18n key: ${tk}`);
    }

    // Unit-test buildDraftsLedgerCsvRows and inspectBackupJsonSummary
    const draftCsvFn = appJsCheck.match(/function buildDraftsLedgerCsvRows\(docs\) \{[\s\S]*?\n\}/)[0];
    const inspFn = appJsCheck.match(/function inspectBackupJsonSummary\(rawObj\) \{[\s\S]*?\n\}/)[0];
    const tSandbox = {};
    vm.runInNewContext(`${draftCsvFn}\n${inspFn}`, tSandbox);

    const csvRows = tSandbox.buildDraftsLedgerCsvRows([
      {uid: 'DOC-1', template_code: 'MED-01', title: 'Admission', patient_name: 'Alice', patient_mrn: 'MRN-1', department_code: 'MED', status: 'FINALIZED', updated_at: '2026-12-30'},
    ]);
    assert.equal(csvRows.length, 1);
    assert.equal(JSON.stringify(csvRows[0]), JSON.stringify(['DOC-1', 'MED-01', 'Admission', 'Alice', 'MRN-1', 'MED', 'FINALIZED', '2026-12-30']));

    assert.equal(tSandbox.inspectBackupJsonSummary([]).valid, false, 'Must reject array root');
    assert.equal(tSandbox.inspectBackupJsonSummary(null).valid, false, 'Must reject null root');
    const backupSummary = tSandbox.inspectBackupJsonSummary({
      format: 'opes-backup-json',
      version: '1.2.0',
      exportedAt: '2026-12-31T10:00:00Z',
      sha256: 'abc123',
      data: {
        documents: [{uid: 'D1'}, {uid: 'D2'}],
        customTemplates: [{code: 'C1'}],
        staff: [{username: 'dr.anne', pin_hash: 'TOP_SECRET'}],
        auditLogs: [{id: 1}, {id: 2}, {id: 3}],
        branding: {hospitalName: 'Clinic'},
      },
    });
    assert.equal(backupSummary.valid, true);
    assert.equal(backupSummary.stats.docsCount, 2);
    assert.equal(backupSummary.stats.tplsCount, 1);
    assert.equal(backupSummary.stats.staffCount, 1);
    assert.equal(backupSummary.stats.auditCount, 3);
    assert.equal(backupSummary.stats.hasBranding, true);
    assert.equal(backupSummary.stats.hasChecksum, true);
    assert.ok(!backupSummary.lines.join('\n').includes('TOP_SECRET'), 'Backup inspector must never leak credentials or hashes');

    // (u) v1.2.0 RECEIPTS CSV & DAILY SUMMARY, DRAFTS INLINE DELETE CONFIRM,
    //     AUDIT PILLS & LAN EN/FR LABELS, AND ABOUT PRINTABLE DESK REFERENCE CARD
    for (const uId of [
      'receiptsExportCsvBtn',
      'receiptsPrintSummaryBtn',
      'draftsDeleteConfirmBar',
      'draftsDeleteConfirmText',
      'draftsConfirmDeleteBtn',
      'draftsCancelDeleteBtn',
      'aboutPrintDeskCardBtn',
    ]) {
      assert.ok(htmlCheck.includes(`id="${uId}"`), `Polish smoke test (u): missing element #${uId}`);
    }

    const requiredUI18nKeys = [
      'exportReceiptsCsvBtn', 'printDailySummaryBtn', 'toastReceiptsCsvExported', 'toastReceiptsCsvEmpty', 'toastReceiptsSummaryEmpty',
      'confirmDeleteSelectedBtn', 'draftsDeleteConfirmMsg', 'toastDraftsDeleted',
      'auditPillAll', 'auditPillDoc', 'auditPillAuth', 'auditPillLan', 'auditPillSync', 'auditPillBackup',
      'lanStepHostTitle', 'lanStepHostDesc', 'lanStepPeersTitle', 'lanStepPeersDesc',
      'lanStepSecurityTitle', 'lanStepSecurityDesc', 'lanHostHubLabel',
      'aboutPrintDeskCardBtn',
    ];
    for (const uk of requiredUI18nKeys) {
      assert.ok(i18nObjCheck.en && i18nObjCheck.en[uk], `Missing EN Receipts/Audit/LAN/About i18n key: ${uk}`);
      assert.ok(i18nObjCheck.fr && i18nObjCheck.fr[uk], `Missing FR Receipts/Audit/LAN/About i18n key: ${uk}`);
    }

    assert.ok(appJsCheck.includes('function printAboutDeskCard()') && appJsCheck.includes('UDP 41234') && appJsCheck.includes('TCP 47821'), 'About Desk Reference Card must print shortcuts and LAN ports');
    assert.ok(appJsCheck.includes('downloadCsv: (filename, headers, rows) => downloadCsvFile('), 'OpesV110 hostApi must expose downloadCsv helper');
    assert.ok(v110Check.includes('function printDailyReceiptsSummary()'), 'v110-modules.js must implement printDailyReceiptsSummary');

    // Unit-test buildReceiptsLedgerCsvRows extracted from v110-modules.js
    const rcpCsvMatch = v110Check.match(/function buildReceiptsLedgerCsvRows\(docs, currency, amountFn\) \{[\s\S]*?\n  \}/);
    assert.ok(rcpCsvMatch, 'Missing buildReceiptsLedgerCsvRows in v110-modules.js');
    const uSandbox = {};
    vm.runInNewContext(rcpCsvMatch[0], uSandbox);
    const rcpRows = uSandbox.buildReceiptsLedgerCsvRows(
      [{uid: 'RCP-1', template_code: 'FIN-RCP-80', title: 'Cash Receipt', patient_name: 'Bob', patient_mrn: 'MRN-2', status: 'FINALIZED', updated_at: '2026-12-31'}],
      'xaf',
      () => 15000,
    );
    assert.equal(rcpRows.length, 1);
    assert.equal(JSON.stringify(rcpRows[0]), JSON.stringify(['RCP-1', 'FIN-RCP-80', 'Cash Receipt', 'Bob', 'MRN-2', 'FINALIZED', 'XAF', '15000', '2026-12-31']));

    // (v) Floating quick-actions bar on selected document card (Print, QR Verify, Share)
    const qaCss = fs.readFileSync(path.join(ROOT, 'renderer', 'styles.css'), 'utf8');
    assert.ok(qaCss.includes('.doc-card-selectable.is-doc-selected'), 'Missing .doc-card-selectable.is-doc-selected CSS rule');
    assert.ok(qaCss.includes('.doc-floating-actions'), 'Missing .doc-floating-actions CSS rule');
    assert.ok(/@media print\s*\{[\s\S]*?\.doc-floating-actions\s*\{[\s\S]*?display:\s*none/i.test(qaCss), 'Missing @media print hide rule for .doc-floating-actions');

    const qaI18nKeys = [
      'quickActionBarLabel',
      'quickActionPrint',
      'quickActionVerifyQr',
      'quickActionShare',
      'quickActionClose',
      'toastQrVerifiedOk',
      'toastQrVerifiedFail',
      'toastPrintReady',
    ];
    for (const k of qaI18nKeys) {
      assert.ok(i18nObjCheck.en[k], `Missing EN i18n key: ${k}`);
      assert.ok(i18nObjCheck.fr[k], `Missing FR i18n key: ${k}`);
    }

    const qaAppJs = fs.readFileSync(path.join(ROOT, 'renderer', 'app.js'), 'utf8');
    for (const sym of [
      'function runBatchPrintForUids(',
      'function resolveSelectedCardUid(',
      'function buildDocFloatingQuickActionsBar(',
      'function syncDraftCardQuickActions(',
      'runBatchPrintForUids([doc.uid])',
      'verifyQrString(code)',
      "openFormEditor(fullDoc.template_code, fullDoc, 'preview')",
      "row.setAttribute('data-draft-uid', d.uid)",
    ]) {
      assert.ok(qaAppJs.includes(sym), `Missing floating quick-actions implementation token: ${sym}`);
    }

    const qaResolveMatch = qaAppJs.match(/function resolveSelectedCardUid\(focusedUid, selectedSet, visibleUids\) \{[\s\S]*?\n\}/);
    assert.ok(qaResolveMatch, 'Missing resolveSelectedCardUid in app.js');
    const qaSandbox = {};
    vm.runInNewContext(qaResolveMatch[0], qaSandbox);
    assert.equal(qaSandbox.resolveSelectedCardUid('DOC-2', new Set(['DOC-1']), ['DOC-1', 'DOC-2']), 'DOC-2');
    assert.equal(qaSandbox.resolveSelectedCardUid(null, new Set(['DOC-1']), ['DOC-1', 'DOC-2']), 'DOC-1');
    assert.equal(qaSandbox.resolveSelectedCardUid(null, new Set(['DOC-1', 'DOC-2']), ['DOC-1', 'DOC-2']), null);
    assert.equal(qaSandbox.resolveSelectedCardUid('DOC-9', new Set(['DOC-9']), ['DOC-1', 'DOC-2']), null);

    // (w) Saved Docs EN/FR, ? shortcuts modal, Copy UID in floating bar, Sync storage summary, Login Gate EN/FR & Pinned Forms toggle
    const wHtml = fs.readFileSync(path.join(ROOT, 'renderer', 'index.html'), 'utf8');
    const wCss = fs.readFileSync(path.join(ROOT, 'renderer', 'styles.css'), 'utf8');
    const wApp = fs.readFileSync(path.join(ROOT, 'renderer', 'app.js'), 'utf8');
    const wI18nKeys = [
      'quickActionCopyUid', 'toastUidCopied', 'toastUidCopyFailed',
      'gateSaveAccountBtn', 'gateBackToPinBtn', 'gateSigClearBtn', 'gateCreateStaffBtn', 'gateVerifyMfaBtn', 'signOutOnlineBtn',
      'quickChipPinned', 'pinFormTitle', 'unpinFormTitle', 'unpinChipAria', 'pinnedEmptyTitle', 'pinnedEmptyDesc',
      'draftCardPreview', 'draftCardOpenReadOnly', 'draftCardEdit', 'draftCardDuplicate', 'draftCardVerifySeal', 'draftCardExportJson', 'draftCardDelete', 'draftCardConfirmDelete',
      'draftSharedFromWebTag', 'draftSharedByPrefix', 'draftSelectedSuffix',
      'draftsEmptySharedTitle', 'draftsEmptySharedDesc', 'draftsEmptySearchTitle', 'draftsEmptyDefaultTitle', 'draftsEmptyDefaultDesc',
      'syncStorageHeading', 'syncStorageSub', 'syncSumTotalLabel', 'syncSumStatusLabel', 'syncSumPendingLabel', 'syncSumSizeLabel', 'syncSumLastBackupLabel', 'syncBackupFresh', 'syncBackupStale', 'syncBackupNone',
      'aboutShortcutsBtn', 'shortcutsModalTitle', 'shortcutsModalSub', 'scPalette', 'scSearch', 'scSave', 'scPrint', 'scUndo', 'scRedo', 'scHelp', 'scEsc',
    ];
    for (const k of wI18nKeys) {
      assert.ok(i18nObjCheck.en[k], `Missing EN i18n key (w): ${k}`);
      assert.ok(i18nObjCheck.fr[k], `Missing FR i18n key (w): ${k}`);
    }
    for (const id of ['shortcutsModal', 'shortcutsModalCloseBtn', 'aboutShortcutsBtn', 'formsPinnedOnlyBtn', 'syncStorageSummaryCard', 'syncSumBackupBadge']) {
      assert.ok(wHtml.includes(`id="${id}"`), `Missing DOM element id="${id}"`);
    }
    for (const cls of ['.pin-chip-wrap', '.pin-chip-unpin', '.sync-storage-summary', '.backup-freshness-badge.is-ok', '.shortcuts-modal-card', '.shortcut-kbd']) {
      assert.ok(wCss.includes(cls), `Missing CSS selector (w): ${cls}`);
    }
    assert.ok(wApp.includes("e.key === '?'"), 'Missing ? keyboard shortcut handler');
    assert.ok(wApp.includes('bar.appendChild(copyBtn)'), 'Missing Copy UID button mounted in floating quick-actions bar');

    const wSummaryMatch = wApp.match(/function computeLocalStorageSummary\(docs, lastBackupIso, nowMs\) \{[\s\S]*?\n\}/);
    assert.ok(wSummaryMatch, 'Missing computeLocalStorageSummary in app.js');
    const wSandbox = {};
    vm.runInNewContext(wSummaryMatch[0], wSandbox);
    const fixedNow = Date.parse('2027-01-10T00:00:00.000Z');
    const sFresh = wSandbox.computeLocalStorageSummary(
      [
        {uid: 'D1', status: 'DRAFT', sync_state: 'PENDING', payload: 'abc'},
        {uid: 'D2', status: 'IN_REVIEW', sync_state: 'SYNCED'},
        {uid: 'D3', status: 'FINALIZED', sync_state: 'PENDING', is_shared: 1, shared_permission: 'VIEW'},
      ],
      '2027-01-08T00:00:00.000Z',
      fixedNow,
    );
    assert.equal(sFresh.total, 3);
    assert.equal(sFresh.drafts, 1);
    assert.equal(sFresh.inReview, 1);
    assert.equal(sFresh.finalized, 1);
    assert.equal(sFresh.pending, 1);
    assert.equal(sFresh.backupStatus, 'fresh');
    assert.equal(sFresh.backupAgeDays, 2);
    const sStale = wSandbox.computeLocalStorageSummary([], '2026-12-20T00:00:00.000Z', fixedNow);
    assert.equal(sStale.backupStatus, 'stale');
    assert.equal(sStale.backupAgeDays, 21);
    const sNone = wSandbox.computeLocalStorageSummary([], '', fixedNow);
    assert.equal(sNone.backupStatus, 'none');

    // (x) Editor unsaved-changes guard, printable Audit report, Dashboard EN/FR, LAN CSV, Recent Clear & Forms CSV
    const xHtml = fs.readFileSync(path.join(ROOT, 'renderer', 'index.html'), 'utf8');
    const xCss = fs.readFileSync(path.join(ROOT, 'renderer', 'styles.css'), 'utf8');
    const xApp = fs.readFileSync(path.join(ROOT, 'renderer', 'app.js'), 'utf8');
    const xI18nKeys = [
      'soundOnLabel', 'soundMutedLabel', 'soundTestBtnLabel',
      'dashCatModeCategory', 'dashCatModeDept', 'dashCatModeType', 'dashCatCloseBtn', 'dashViewAllDraftsBtn', 'dashOpenLanBtn',
      'formsRecentClearBtn', 'toastRecentCleared', 'formsExportCsvBtn', 'toastFormsCsvExported', 'toastFormsCsvEmpty',
      'editorDirtyGuardMsg', 'editorDirtySaveLeaveBtn', 'editorDirtyDiscardLeaveBtn', 'editorDirtyStayBtn',
      'lanExportCsvBtn', 'toastLanCsvExported', 'toastLanCsvEmpty',
      'auditPrintReportBtn', 'toastAuditReportReady',
    ];
    for (const k of xI18nKeys) {
      assert.ok(i18nObjCheck.en[k], `Missing EN i18n key (x): ${k}`);
      assert.ok(i18nObjCheck.fr[k], `Missing FR i18n key (x): ${k}`);
    }
    for (const id of [
      'editorDirtyGuardBar', 'editorDirtySaveLeaveBtn', 'editorDirtyDiscardLeaveBtn', 'editorDirtyStayBtn',
      'auditPrintReportBtn', 'lanExportCsvBtn', 'formsRecentClearBtn', 'formsExportCsvBtn',
    ]) {
      assert.ok(xHtml.includes(`id="${id}"`), `Missing DOM element id="${id}"`);
    }
    for (const cls of ['.editor-dirty-guard', '.audit-report-sheet', '.audit-report-table']) {
      assert.ok(xCss.includes(cls), `Missing CSS selector (x): ${cls}`);
    }
    assert.ok(xApp.includes('beforeunload'), 'Missing beforeunload safety guard in app.js');
    assert.ok(xApp.includes('function printAuditVerificationReport('), 'Missing printAuditVerificationReport in app.js');

    const xLanMatch = xApp.match(/function buildSafeLanPeersCsvRows\(peers\) \{[\s\S]*?\n\}/);
    const xFormsMatch = xApp.match(/function buildFormsCatalogCsvRows\(templates\) \{[\s\S]*?\n\}/);
    assert.ok(xLanMatch && xFormsMatch, 'Missing LAN or Forms CSV helper in app.js');
    const xSandbox = {};
    vm.runInNewContext(xLanMatch[0] + '\n' + xFormsMatch[0], xSandbox);
    const lanCsvRows = xSandbox.buildSafeLanPeersCsvRows([
      {deviceName: 'WARD-PC1', hospitalName: 'General', ip: '192.168.1.5', port: 47821, paired: true, lastSeen: '2027-01-01'},
    ]);
    assert.equal(lanCsvRows.length, 1);
    assert.equal(lanCsvRows[0][4], 'PAIRED');
    const formsCsvRows = xSandbox.buildFormsCatalogCsvRows([
      {code: 'CLI-01', title: 'Admission Note', department_code: 'GEN', document_type: 'FORM', category: 'Intake', current_version: 2},
    ]);
    assert.equal(formsCsvRows.length, 1);
    assert.equal(formsCsvRows[0][0], 'CLI-01');
    assert.equal(formsCsvRows[0][5], '2');

    // (y) Dashboard overdue-backup reminder, printable Staff Roster, Login Gate EN/FR labels, Drafts match count, Receipts reset & Quick Duplicate
    const yHtml = fs.readFileSync(path.join(ROOT, 'renderer', 'index.html'), 'utf8');
    const yCss = fs.readFileSync(path.join(ROOT, 'renderer', 'styles.css'), 'utf8');
    const yApp = fs.readFileSync(path.join(ROOT, 'renderer', 'app.js'), 'utf8');
    const yV110 = fs.readFileSync(path.join(ROOT, 'renderer', 'v110-modules.js'), 'utf8');
    const yI18nKeys = [
      'lblNewStaffId', 'lblNewStaffName', 'lblNewStaffRole', 'lblNewStaffPin',
      'lblSignUpFullName', 'lblSignUpRole', 'lblSignUpDept', 'lblSignUpUsername', 'lblSignUpPassword', 'lblSignUpPasswordConfirm', 'lblSignUpPin', 'lblSignUpSig',
      'lblGateOnlineIdent', 'lblGateMfaCode',
      'dashOpenAuditBtn', 'reseedFormsBtn', 'loadMoreFormsBtn', 'editorDirectorSignBtn', 'editorCollabToggleBtn',
      'dashBackupNoneMsg', 'dashBackupStaleMsg', 'dashBackupNowBtn', 'dashBackupDismissBtn',
      'staffPrintRosterBtn', 'toastStaffRosterReady', 'receiptsResetFiltersBtn',
      'quickActionDuplicate', 'toastDocDuplicated',
    ];
    for (const k of yI18nKeys) {
      assert.ok(i18nObjCheck.en[k], `Missing EN i18n key (y): ${k}`);
      assert.ok(i18nObjCheck.fr[k], `Missing FR i18n key (y): ${k}`);
    }
    for (const id of [
      'dashBackupOverdueBanner', 'dashBannerBackupBtn', 'dashBannerDismissBtn',
      'staffPrintRosterBtn', 'draftsMatchCount', 'receiptsResetFiltersBtn',
    ]) {
      assert.ok(yHtml.includes(`id="${id}"`), `Missing DOM element id="${id}"`);
    }
    for (const cls of ['.dash-backup-banner', '.drafts-match-badge', '.staff-roster-sheet']) {
      assert.ok(yCss.includes(cls), `Missing CSS selector (y): ${cls}`);
    }
    assert.ok(yApp.includes('bar.appendChild(dupQaBtn)'), 'Missing Duplicate button mounted in floating quick-actions bar');
    assert.ok(yApp.includes('function printStaffDirectoryRoster('), 'Missing printStaffDirectoryRoster in app.js');
    assert.ok(yV110.includes("receiptsResetFiltersBtn"), 'Missing receiptsResetFiltersBtn handler in v110-modules.js');

    const yRemMatch = yApp.match(/function shouldShowBackupReminder\(lastBackupIso, nowMs, dismissed\) \{[\s\S]*?\n\}/);
    assert.ok(yRemMatch, 'Missing shouldShowBackupReminder in app.js');
    const ySandbox = {};
    vm.runInNewContext(yRemMatch[0], ySandbox);
    const yNow = Date.parse('2027-01-20T00:00:00.000Z');
    assert.equal(ySandbox.shouldShowBackupReminder('', yNow, false).status, 'none');
    assert.equal(ySandbox.shouldShowBackupReminder('', yNow, false).show, true);
    assert.equal(ySandbox.shouldShowBackupReminder('2027-01-18T00:00:00.000Z', yNow, false).show, false);
    assert.equal(ySandbox.shouldShowBackupReminder('2027-01-01T00:00:00.000Z', yNow, false).status, 'stale');
    assert.equal(ySandbox.shouldShowBackupReminder('2027-01-01T00:00:00.000Z', yNow, true).show, false);

    // (z) Filter resets, Sync inspector clear, Export JSON quick action & Editor/Receipts/Branding EN/FR
    const zI18nKeys = [
      'resetFiltersBtn', 'clearInspectorBtn', 'rcpIssueBtn', 'rcpPreviewBtn',
      'quickActionExportJson', 'toastDocExportedJson',
      'lblEdPatientName', 'lblEdPatientMrn', 'lblEdPatientDob', 'lblEdEncounter', 'lblEdStatus',
      'lblBrHeaderLayout', 'lblBrPrimaryHex', 'lblBrAccentHex', 'lblBrWatermarkOpacity', 'lblBrShowWatermark',
      'lblBrHospitalName', 'lblBrTagline', 'lblBrAddress1', 'lblBrAddress2', 'lblBrCityCountry',
      'lblBrPhonePrimary', 'lblBrPhoneEmergency', 'lblBrEmail', 'lblBrWebsite',
      'lblBrMohLicense', 'lblBrAuthNumber', 'lblBrRegionalDel', 'lblBrHealthDistrict',
      'lblBrFooterDisclaimer', 'lblBrDirectorName', 'lblBrDirectorTitle',
    ];
    for (const k of zI18nKeys) {
      assert.ok(i18nObjCheck.en[k], `Missing EN i18n key (z): ${k}`);
      assert.ok(i18nObjCheck.fr[k], `Missing FR i18n key (z): ${k}`);
    }
    for (const id of [
      'draftsResetFiltersBtn', 'sharedResetFiltersBtn', 'staffResetFiltersBtn',
      'auditResetFiltersBtn', 'syncBackupInspectClearBtn',
    ]) {
      assert.ok(yHtml.includes(`id="${id}"`), `Missing DOM element id="${id}"`);
    }
    const zIssueMatches = yHtml.match(/data-i18n="rcpIssueBtn"/g) || [];
    const zPreviewMatches = yHtml.match(/data-i18n="rcpPreviewBtn"/g) || [];
    assert.equal(zIssueMatches.length, 6, `Expected 6 Receipt Issue buttons with data-i18n="rcpIssueBtn", got ${zIssueMatches.length}`);
    assert.equal(zPreviewMatches.length, 6, `Expected 6 Receipt Preview buttons with data-i18n="rcpPreviewBtn", got ${zPreviewMatches.length}`);
    assert.ok(
      yHtml.includes('<span data-i18n="lblBrWatermarkOpacity">Watermark Opacity</span> (<span id="brWatermarkOpacityVal" >8%</span>)'),
      'Watermark opacity label must keep inner #brWatermarkOpacityVal span outside data-i18n',
    );
    assert.ok(yApp.includes('bar.appendChild(expQaBtn)'), 'Missing Export JSON button mounted in floating quick-actions bar');
    assert.ok(yApp.includes("$('syncBackupInspectClearBtn').addEventListener('click'"), 'Missing syncBackupInspectClearBtn handler');

    // (aa) Remaining EN/FR labels & buttons across panels + seed truncation diagnostic guard
    const aaI18nKeys = [
      'rcpFilterAll', 'rcpFilterReceipt', 'rcpFilterProforma', 'rcpFilterQuotation', 'rcpFilterInvoice',
      'rcpStatusAllLabel', 'rcpStatusDraftLabel', 'rcpStatusReviewLabel', 'rcpStatusFinalLabel',
      'brLogoClearBtn', 'brSealClearBtn', 'brWatermarkClearBtn', 'brDirSigUseBtn', 'clearPadBtn', 'brDirSigClearBtn',
      'lblStudioCode', 'lblStudioTitle', 'lblStudioDept', 'lblStudioDocType', 'lblStudioPageSize',
      'lblStudioOrientation', 'lblStudioCategory', 'lblStudioBanner', 'lblStudioFooter', 'lblStudioDesc',
      'lblObHospital', 'lblObCampus', 'lblObAdminName', 'lblObAdminEmail', 'lblObLan', 'saveFacilityBtn',
      'lblOnlineIdent', 'lblOnlinePwd', 'signInOnlineBtn', 'lblOnlineMfa',
      'lblMySigTitle', 'lblMySigDept', 'lblMySigFile', 'lblMySigDraw', 'saveMySigBtn',
      'lblLanManualIp', 'lblLanManualPort', 'lblLanManualCode', 'syncEndpointHeading', 'saveServerBtn',
      'lblDirSignName', 'lblDirSignRoleTitle', 'lblDirSignNote', 'lblDirSignPreview', 'lblDirSignIncludeSeal', 'dirSignSubmitBtn',
    ];
    for (const k of aaI18nKeys) {
      assert.ok(i18nObjCheck.en[k], `Missing EN i18n key (aa): ${k}`);
      assert.ok(i18nObjCheck.fr[k], `Missing FR i18n key (aa): ${k}`);
    }
    const dbSrc = fs.readFileSync(path.join(ROOT, 'electron', 'db.cjs'), 'utf8');
    assert.ok(dbSrc.includes('SEED_JSON_TRUNCATED'), 'Missing SEED_JSON_TRUNCATED diagnostic in db.cjs');
    assert.ok(yV110.includes("rcpLbl('rcpStatusAllLabel', 'All')"), 'Missing localized Receipts status pill in v110-modules.js');

    // (ab) Department classification count badges & saved documents sort options
    for (const id of ['deptFilterCountBadge', 'studioDeptCountBadge']) {
      assert.ok(yHtml.includes(`id="${id}"`), `Missing DOM element id="${id}"`);
    }
    for (const val of ['TITLE_ASC', 'TITLE_DESC', 'CREATED_NEWEST', 'CREATED_OLDEST', 'DEPT_ASC', 'DEPT_DESC']) {
      assert.ok(yHtml.includes(`<option value="${val}"`), `Missing draftsSortSelect option value="${val}"`);
    }
    for (const k of [
      'draftSortTitleDesc', 'draftSortCreatedNewest', 'draftSortCreatedOldest',
      'draftSortDeptAsc', 'draftSortDeptDesc', 'deptAllCountLabel', 'deptFormsBadgeCount',
    ]) {
      assert.ok(i18nObjCheck.en[k], `Missing EN i18n key (ab): ${k}`);
      assert.ok(i18nObjCheck.fr[k], `Missing FR i18n key (ab): ${k}`);
    }
    assert.ok(yCss.includes('.dept-count-badge'), 'Missing .dept-count-badge CSS class');
    assert.ok(yCss.includes('.dept-label-row'), 'Missing .dept-label-row CSS class');
    const abSortMatch = yApp.match(/function sortDraftDocuments\(docs, sortBy\) \{[\s\S]*?\n\}/);
    assert.ok(abSortMatch, 'Missing sortDraftDocuments helper in app.js');
    const abSb = {};
    vm.runInNewContext(abSortMatch[0], abSb);
    const abSample = [
      {title: 'Zeta Note', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-03-01T00:00:00Z', department_code: 'PED'},
      {title: 'Alpha Consent', created_at: '2026-03-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', department_code: 'ADM'},
      {title: 'Beta Receipt', created_at: '2026-02-01T00:00:00Z', updated_at: '2026-02-01T00:00:00Z', template_code: 'FIN-RCP-01'},
    ];
    assert.equal(abSb.sortDraftDocuments(abSample, 'TITLE_ASC')[0].title, 'Alpha Consent');
    assert.equal(abSb.sortDraftDocuments(abSample, 'TITLE_DESC')[0].title, 'Zeta Note');
    assert.equal(abSb.sortDraftDocuments(abSample, 'CREATED_NEWEST')[0].title, 'Alpha Consent');
    assert.equal(abSb.sortDraftDocuments(abSample, 'CREATED_OLDEST')[0].title, 'Zeta Note');
    assert.equal(abSb.sortDraftDocuments(abSample, 'DEPT_ASC')[0].title, 'Alpha Consent');
    assert.equal(abSb.sortDraftDocuments(abSample, 'DEPT_DESC')[0].title, 'Zeta Note');

    // (ac) Remaining dropdown options, panel subtitles EN/FR & Saved Docs department filter
    const acI18nKeys = [
      'dashCatExplorerSub', 'dashRecentDocsSub', 'dashDeptDirSub', 'dashLanAddrLabel',
      'docTypeAll', 'docTypeForm', 'docTypeReport', 'docTypeAssessment', 'docTypeChart',
      'docTypeChecklist', 'docTypeConsent', 'docTypeCertificate', 'docTypePrescription',
      'docTypeOrder', 'docTypeNote', 'docTypeDischarge',
      'stampNone', 'stampOriginal', 'stampPatientCopy', 'stampDuplicate', 'stampConfidential', 'stampDraftCopy',
      'edStatusDraft', 'edStatusInReview', 'edStatusFinalized',
      'secIssuedLedgerSub', 'brLayoutClassic', 'brLayoutCentered', 'brLayoutMinimal',
      'brAssetLogoLabel', 'brAssetSealLabel', 'brAssetWatermarkLabel', 'brDirSigDrawLabel',
      'draftsDeptFilterAll', 'aiLoadDocManualOpt', 'aiModePresignCoach', 'aiModePlainLang',
      'aiModeReferral', 'aiModePiiScan', 'aiModePolicyQa',
      'syncAutoUpdateHeading', 'syncAutoUpdateDesc', 'trustAuthorityHeading', 'trustProtectionSummary',
      'encBackupStatusDefault', 'encBackupEvery24', 'encBackupEvery8', 'encBackupEvery1', 'encBackupManualOnly',
    ];
    for (const k of acI18nKeys) {
      assert.ok(i18nObjCheck.en[k], `Missing EN i18n key (ac): ${k}`);
      assert.ok(i18nObjCheck.fr[k], `Missing FR i18n key (ac): ${k}`);
    }
    assert.ok(yHtml.includes('id="draftsDeptFilter"'), 'Missing #draftsDeptFilter in index.html');
    assert.ok(yApp.includes("$('draftsDeptFilter').addEventListener('change'"), 'Missing #draftsDeptFilter change listener');

    // (ad) v1.3.0 Hospital Deployment Readiness (RBAC, Backup Mirror, Idle Auto-Lock, Setup Checklist, Printer/VLAN Tests, Packaging)
    assert.equal(pkgJson.build.nsis.perMachine, true, 'nsis.perMachine must be true for shared hospital PCs');
    const cfgJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
    assert.equal(cfgJson.version, '1.3.2', 'config.json version must match 1.3.2');
    const mainSrcAd = fs.readFileSync(path.join(ROOT, 'electron', 'main.cjs'), 'utf8');
    assert.ok(mainSrcAd.includes('function assertAdminAccess('), 'Missing assertAdminAccess RBAC guard in main.cjs');
    assert.ok(mainSrcAd.includes('opes:choose-backup-mirror-dir'), 'Missing backup mirror IPC in main.cjs');
    assert.ok(yApp.includes('const IDLE_LOCK_MS = 10 * 60 * 1000;'), 'Missing 10-min idle auto-lock in app.js');
    for (const id of [
      'setupChecklistCard', 'setupChecklistGrid', 'setupChecklistProgress', 'setupIdleTimeoutSelect',
      'setupPrintTestA4Btn', 'setupPrintTest80Btn', 'setupPrintVlanChecklistBtn',
      'backupMirrorBar', 'backupMirrorChooseBtn', 'backupMirrorClearBtn', 'dashBackupMirrorBadge',
      'editorQuickStampBtn', 'editorTopSavePrintBtn', 'editorMoreToolsBtn', 'editorMoreToolsDrawer', 'editorFillProgressPill',
    ]) {
      assert.ok(yHtml.includes(`id="${id}"`), `Missing v1.3.x DOM id="${id}"`);
    }
    for (const rel of [
      'HOSPITAL_DEPLOYMENT_GUIDE.md',
      'deploy-helpers/open-firewall-windows.ps1',
      'deploy-helpers/open-firewall-linux.sh',
      'deploy-helpers/install-silent-windows.ps1',
      'deploy-helpers/preflight-check.cjs',
    ]) {
      assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing hospital deployment file: ${rel}`);
    }
    for (const k of [
      'paperOptA4', 'paperOptA5', 'paperOptA6', 'paperOptLetter', 'paperOptThermal80', 'paperOptThermal58',
      'staffAllRolesOpt', 'setupChecklistHeading', 'setupPrintTestA4Btn', 'setupPrintTest80Btn',
      'setupPrintVlanChecklistBtn', 'backupMirrorLabel', 'backupMirrorChooseBtn', 'toastIdleLocked',
      'allDepartmentsOpt', 'densityCompactOpt', 'marginNarrowOpt', 'selectPresetOpt',
      'orientPortraitOpt', 'setupIdleLockLabel', 'dashMirrorActive', 'dashMirrorUnset',
    ]) {
      assert.ok(i18nObjCheck.en[k], `Missing EN i18n key (ad): ${k}`);
      assert.ok(i18nObjCheck.fr[k], `Missing FR i18n key (ad): ${k}`);
    }

    // (ae) Crisp Architectural UI Overhaul, Centered Light Login Card, Sidebar Categories & Departments Dropdown, SmartScreen Signing Helper
    assert.ok(!/backdrop-filter\s*:/i.test(yCss), 'styles.css must contain zero backdrop-filter blur rules');
    assert.ok(!/#38bdf8/i.test(yCss), 'styles.css must contain zero #38bdf8 cyan focus glow');
    assert.ok(yCss.includes('.login-card-header'), 'styles.css must define centered .login-card-header');
    assert.ok(yCss.includes('select option') && yCss.includes('color-scheme: light'), 'styles.css must enforce light-scheme select/option contrast');
    assert.ok(yHtml.includes('class="login-card-header"'), 'index.html must wrap login crest and heading in .login-card-header');
    assert.ok(yHtml.includes('class="login-panel-crest" src="../assets/opes-seal.png"'), 'Login light card must use dark hospital crest ../assets/opes-seal.png');
    for (const id of [
      'sideCatalogDropdown', 'tabFormsChevron', 'sideCatTabTypes', 'sideCatTabDepts',
      'sideCatResetBtn', 'sideCatSortSelect', 'sideCatSearchWrap', 'sideCatDeptSearch', 'sideCatList',
    ]) {
      assert.ok(yHtml.includes(`id="${id}"`), `Missing sidebar catalog dropdown DOM id="${id}"`);
    }
    for (const k of [
      'sideCatTypesTab', 'sideCatDeptsTab', 'sideCatReset', 'sideCatPinned',
      'sideCatAllTypes', 'sideCatAllDepts', 'sideCatSearchDeptsPh', 'sideCatNoMatch',
      'sideCatSortLabel', 'formsSortCreatedDesc', 'formsSortCreatedAsc',
      'lanConnectBtn', 'lanSyncNowBtn', 'lanPairConnectBtn', 'lanEnterCodePh', 'lanShareYourCode',
    ]) {
      assert.ok(i18nObjCheck.en[k], `Missing EN i18n key (ae): ${k}`);
      assert.ok(i18nObjCheck.fr[k], `Missing FR i18n key (ae): ${k}`);
    }
    assert.ok(yApp.includes('function renderSideCatalogDropdown('), 'Missing renderSideCatalogDropdown in app.js');
    assert.ok(yApp.includes('function setSideCatalogOpen('), 'Missing setSideCatalogOpen in app.js');
    assert.ok(yApp.includes("sortKey === 'CREATED_DESC'") && yApp.includes("sortKey === 'CREATED_ASC'"), 'sortTemplatesList must support Creation Date sorting');
    assert.ok(yCss.includes('.side-cat-sort-select') && yCss.includes('.lan-peer-pair-box'), 'styles.css must define sidebar sort & LAN click-to-connect pairing styles');
    const sortedNewest = db.searchTemplates('', '', 10, 0, '', 'CREATED_DESC');
    const sortedTitle = db.searchTemplates('', '', 10, 0, '', 'TITLE_ASC');
    assert.ok(sortedNewest.items.length > 0 && sortedTitle.items.length > 0, 'searchTemplates with sortBy must return ordered items');
    assert.ok(fs.existsSync(path.join(ROOT, 'deploy-helpers/sign-windows.ps1')), 'Missing deploy-helpers/sign-windows.ps1');

    // Tamper-evident SHA-256 audit chain integrity
    const chain = db.verifyAuditChain();
    assert.equal(chain.valid, true, 'Audit SHA-256 hash chain must verify cleanly');
    assert.ok(chain.checked >= 6, `Expected >= 6 audit events, got ${chain.checked}`);

    db.close();
    console.log(
      `[OPES-VERIFY] PASS PURE-CDMS (ADR-007) · v${pkgJson.version} Smoke+Unit OK · Engine=${stats.storageEngine} · Departments=${stats.departments} · Forms=${stats.templates} · Roles=${HOSPITAL_ROLES.length} · i18n=${htmlI18nKeys.length} HTML / ${Object.keys(i18nObjCheck.en).length} EN/FR keys · AuditChain=${chain.checked} · IPC=${preloadInvokes.length} channels · DOM IDs=${jsIds.length} verified · Zero EMR tokens · Zero monospace`,
    );
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
}

run().catch((err) => {
  console.error('[OPES-VERIFY] FAIL:', err);
  process.exit(1);
});
