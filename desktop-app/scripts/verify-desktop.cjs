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
const {DesktopUpdateService, compareSemver} = require('../electron/updater.cjs');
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

    // Auto-Updater Service verification (enabled by default, semver comparison, clean loop start/stop)
    const updSvc = new DesktopUpdateService({
      app: {isPackaged: false, getVersion: () => '1.1.0'},
      appRoot: ROOT,
      localDb: db,
      getConfig: () => ({version: '1.1.0', syncEndpoint: 'https://opescdms.com'}),
    });
    assert.equal(updSvc.isAutoCheckEnabled(), true, 'Auto-updates must be enabled by default');
    assert.equal(compareSemver('1.1.1', '1.1.0'), 1, 'Semver comparison must detect newer version');
    updSvc.setAutoCheckEnabled(false);
    assert.equal(updSvc.isAutoCheckEnabled(), false);
    updSvc.setAutoCheckEnabled(true);
    assert.equal(updSvc.isAutoCheckEnabled(), true);
    updSvc.startAutoCheckLoop(() => 'https://opescdms.com', 3_600_000);
    updSvc.stopAutoCheckLoop();

    // v1.2.0 Offline Clinical Operations Suite Verification:
    // (a) Offline Patient Directory & Longitudinal Chart Timeline
    const pat = db.upsertOfflinePatient({
      mrn: 'MRN-V120-001',
      fullName: 'Marie Ngono',
      dob: '1988-04-19',
      sex: 'F',
      phone: '+237 677 112 233',
      bloodGroup: 'O+',
      allergies: 'Penicillin',
      notes: 'Antenatal follow-up',
      actor: 'dr.nkosi',
    });
    assert.equal(pat.mrn, 'MRN-V120-001');
    assert.ok(db.listOfflinePatients('Ngono').some((p) => p.mrn === 'MRN-V120-001'));

    // (b) Offline Cashier Shift Closeout & Mobile Money Z-Report
    const shift = db.openCashierShift(
      {
        cashierName: 'Paul Cashier',
        registerName: 'OPD Counter 1',
        openingFloat: 15000,
      },
      'cash.paul',
    );
    assert.equal(shift.status, 'OPEN');
    db.recordCashierTransaction(
      shift.id,
      {
        channel: 'CASH',
        amount: 10000,
        patientName: 'Marie Ngono',
        receiptNumber: 'RCP-001',
      },
      'cash.paul',
    );
    db.recordCashierTransaction(
      shift.id,
      {
        channel: 'MTN_MOMO',
        amount: 25000,
        reference: 'MOMO-884122',
        patientName: 'Marie Ngono',
      },
      'cash.paul',
    );
    db.recordCashierTransaction(
      shift.id,
      {
        channel: 'ORANGE_MONEY',
        amount: 12000,
        reference: 'OM-441209',
        patientName: 'Marie Ngono',
      },
      'cash.paul',
    );
    const closedShift = db.closeCashierShift(
      shift.id,
      {
        countedCash: 25000,
        notes: 'Balanced shift',
      },
      'cash.paul',
    );
    assert.equal(closedShift.status, 'CLOSED');
    assert.equal(closedShift.cashTotal, 10000);
    assert.equal(closedShift.mtnMomoTotal, 25000);
    assert.equal(closedShift.orangeMoneyTotal, 12000);
    assert.equal(closedShift.expectedCash, 25000);
    assert.equal(closedShift.variance, 0);
    assert.ok(/^Z-\d{8}-\d{3}$/.test(closedShift.shiftCode), 'Closed shift must generate Z-Report code');

    // (c) Offline Pharmacy Dispensing Queue & Automatic Stock Deduction
    const stockBefore = db.listPharmacyInventory();
    assert.ok(stockBefore.length >= 10, 'Pharmacy formulary must seed >= 10 medications');
    const med0 = stockBefore[0];
    const dispensed = db.dispensePharmacyPrescription(
      {
        sku: med0.sku,
        quantity: 5,
        patientMrn: 'MRN-V120-001',
        patientName: 'Marie Ngono',
        prescriber: 'dr.nkosi',
        dosage: '1 tab twice daily',
      },
      'pharm.claire',
    );
    assert.equal(dispensed.dispensation.quantity, 5);
    const med0After = db.listPharmacyInventory().find((m) => m.sku === med0.sku);
    assert.equal(med0After.qtyOnHand, med0.qtyOnHand - 5, 'Pharmacy dispensing must atomically deduct stock');

    // (d) Offline Lab Result Entry with Automatic Reference-Range Flags
    const savedLab = db.saveLabResult(
      {
        patientMrn: 'MRN-V120-001',
        patientName: 'Marie Ngono',
        panelName: 'Full Blood Count (CBC)',
        specimenType: 'EDTA Whole Blood',
        analytes: [
          {name: 'Hemoglobin', value: '6.2', unit: 'g/dL', refLow: 12.0, refHigh: 17.5, critLow: 7.0, critHigh: 20.0},
          {name: 'WBC', value: '7.4', unit: '10^9/L', refLow: 4.0, refHigh: 11.0, critLow: 2.0, critHigh: 30.0},
          {name: 'Glucose', value: '320', unit: 'mg/dL', refLow: 70, refHigh: 110, critLow: 45, critHigh: 300},
        ],
      },
      'lab.tech',
    );
    assert.equal(savedLab.hasCritical, true, 'Critical Hemoglobin/Glucose must set hasCritical=true');
    assert.equal(savedLab.analytes[0].flag, 'CRITICAL_LOW');
    assert.equal(savedLab.analytes[1].flag, 'NORMAL');
    assert.equal(savedLab.analytes[2].flag, 'CRITICAL_HIGH');

    // Patient longitudinal timeline aggregates Lab + Pharmacy + Documents
    const timeline = db.getPatientTimeline('MRN-V120-001');
    const timelineItems = Array.isArray(timeline) ? timeline : timeline.events || [];
    assert.ok(timelineItems.some((e) => e.type === 'PHARMACY'), 'Patient timeline must include pharmacy dispensations');
    assert.ok(timelineItems.some((e) => e.type === 'LAB'), 'Patient timeline must include lab results');

    // (e) LAN Ward Messaging & Urgent STAT Alert Persistence + Acknowledge
    const wardMsg = db.saveLanMessage({
      channel: 'EMERGENCY',
      priority: 'STAT',
      senderName: 'Nurse Anna',
      senderRole: 'NURSE',
      senderComputer: 'WARD-PC-02',
      text: 'STAT: Bed 4 acute respiratory distress — physician needed immediately',
    });
    assert.equal(wardMsg.priority, 'STAT');
    const ackedMsg = db.acknowledgeLanMessage(wardMsg.id, 'dr.nkosi');
    assert.equal(ackedMsg.acknowledgedBy, 'dr.nkosi', 'Urgent ward alert must record acknowledgments');

    // (f) v1.3.0 Local Duplicate Patient Detection & Bidirectional Ops Sync Conflict Preservation
    const dupByName = db.findLocalDuplicatePatients({
      fullName: 'Mary Ngonno',
      dateOfBirth: '1988-04-19',
    });
    assert.ok(dupByName.length >= 1 && dupByName[0].mrn === 'MRN-V120-001', 'Phonetic/DOB duplicate search must flag existing patient');
    const dupByPhone = db.findLocalDuplicatePatients({phone: '+237 677 112 233'});
    assert.ok(dupByPhone.some((m) => m.mrn === 'MRN-V120-001'), 'Phone duplicate search must flag existing patient');

    const conflictItem = {
      entityType: 'PATIENT',
      key: 'MRN-V120-001',
      label: 'Patient MRN-V120-001 (Marie Ngono)',
      localSummary: 'Local phone edit',
      serverSummary: 'Server phone edit',
      localUpdatedAt: new Date().toISOString(),
      serverUpdatedAt: new Date().toISOString(),
    };
    const mergeOut = db.applyOpsSyncServerDelta(
      {
        patients: [
          {
            mrn: 'MRN-V120-001',
            fullName: 'OVERWRITTEN NAME SHOULD NOT APPLY',
            dob: '1988-04-12',
            phone: '+237 000 000 000',
            updatedAt: new Date().toISOString(),
          },
          {
            mrn: 'MRN-CLOUD-900',
            fullName: 'Jean-Paul Mbarga',
            dob: '1979-02-10',
            phone: '+237 699 445 566',
            updatedAt: new Date().toISOString(),
          },
        ],
        pharmacyInventory: [
          {
            sku: 'CLOUD-AMOX-250',
            name: 'Amoxicillin 250mg Suspension',
            form: 'Syrup',
            unit: 'Bottles',
            qtyOnHand: 42,
            reorderLevel: 10,
            batchNo: 'B-900',
            updatedAt: new Date().toISOString(),
          },
        ],
      },
      [conflictItem],
      'verify-sync@opescdms.com',
    );
    assert.equal(mergeOut.applied.patients, 1, 'Non-conflicting cloud patient must be applied');
    assert.equal(mergeOut.applied.pharmacy, 1, 'New cloud pharmacy SKU must be applied');
    assert.equal(mergeOut.conflictCount, 1, 'Conflict count must be preserved');
    assert.equal(db.getOpsSyncConflicts().length, 1, 'Conflicts must persist for user resolution');
    const keptLocalPatient = db.listOfflinePatients('MRN-V120-001').find((p) => p.mrn === 'MRN-V120-001');
    assert.equal(
      keptLocalPatient.fullName,
      'Marie Ngono',
      'Conflicting local patient must NOT be overwritten by server delta',
    );

    // (g) v1.4.0 Scheduled AES-256-GCM Encrypted Backup & One-Click Restore
    const backupsDir = path.join(tmpDir, 'encrypted-backups');
    const savedCfg = db.saveEncryptedBackupConfig({enabled: true, intervalHours: 8, maxRetained: 5}, 'admin@opescdms.com');
    assert.equal(savedCfg.intervalHours, 8);
    const snap = db.createEncryptedBackupSnapshot(backupsDir, 'admin@opescdms.com', 'MANUAL');
    assert.ok(snap.fileName.endsWith('.opesbak') && snap.sizeBytes > 100, 'Encrypted .opesbak snapshot must be written');
    const listed = db.listEncryptedBackupSnapshots(backupsDir);
    assert.equal(listed.snapshots.length, 1, 'Encrypted snapshot list must include created backup');
    // Overwrite local patient to confirm restore actually recovers original encrypted state
    db.upsertOfflinePatient({mrn: 'MRN-CLOUD-900', fullName: 'CORRUPTED TEMP NAME'}, 'test@local');
    const encRestored = db.restoreEncryptedBackupSnapshot(backupsDir, snap.fileName, 'admin@opescdms.com');
    assert.equal(encRestored.ok, true);
    const recoveredPt = db.listOfflinePatients('MRN-CLOUD-900').find((p) => p.mrn === 'MRN-CLOUD-900');
    assert.equal(recoveredPt.fullName, 'Jean-Paul Mbarga', 'One-click restore must recover original encrypted patient record');

    // (h) v1.6.0 Offline Specialty & Diagnostics Parity (OR, Blood, Radiology, Referrals)
    const savedOr = db.upsertSpecialtyRecord('OR_CASE', {patientName: 'Test Surgical', procedureName: 'Appendectomy', theatreRoom: 'OR-1'}, 'surgeon@local');
    assert.ok(savedOr && savedOr.id, 'Offline OR case must save cleanly');
    const savedRad = db.upsertSpecialtyRecord('RADIOLOGY', {patientName: 'Test Imaging', modality: 'CT', bodyPart: 'Head'}, 'rad@local');
    assert.ok(savedRad && savedRad.id, 'Offline radiology order must save cleanly');
    assert.equal(db.listSpecialtyRecords('OR_CASE').length, 1);
    assert.equal(db.listSpecialtyRecords('RADIOLOGY').length, 1);
    assert.ok(db.listSpecialtyRecords('ALL').length >= 2);

    // Tamper-evident SHA-256 audit chain integrity
    const chain = db.verifyAuditChain();
    assert.equal(chain.valid, true, 'Audit SHA-256 hash chain must verify cleanly');
    assert.ok(chain.checked >= 6, `Expected >= 6 audit events, got ${chain.checked}`);

    db.close();
    console.log(
      `[OPES-VERIFY] PASS v1.6.0 · Engine=${stats.storageEngine} · Departments=${stats.departments} · Forms=${stats.templates} · Roles=${HOSPITAL_ROLES.length} · i18n=${htmlI18nKeys.length} EN/FR keys · AuditChain=${chain.checked} · IPC=${preloadInvokes.length} channels · DOM IDs=${jsIds.length} verified`,
    );
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
}

run().catch((err) => {
  console.error('[OPES-VERIFY] FAIL:', err);
  process.exit(1);
});
