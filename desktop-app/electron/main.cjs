const {app, BrowserWindow, Menu, dialog, ipcMain, safeStorage, session, shell} = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {LocalOpesDatabase, HOSPITAL_ROLES} = require('./db.cjs');
const {generateQrDataUrl, WorkstationTrustAuthority} = require('./doc-security.cjs');
const {FleetGovernanceService} = require('./fleet.cjs');
const {LanPeerService, resolveConfinedPath} = require('./lan-peer.cjs');
const {getDeviceFingerprint, verifyOfflineLicense} = require('./license.cjs');
const {performAccountSync} = require('./sync.cjs');
const {DesktopUpdateService, isAllowedUpdateUrl} = require('./updater.cjs');
const {buildXlsxBuffer} = require('./xlsx-export.cjs');

const APP_ROOT = path.resolve(__dirname, '..');
const MAX_SHARED_FILE_BYTES = 25 * 1024 * 1024;
const ALLOWED_SHARED_EXTS = new Set([
  '.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt', '.csv', '.json',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.rtf',
]);

let splashWindow = null;
let mainWindow = null;
let localDb = null;
let trustAuthority = null;
let fleetService = null;
let lanPeer = null;
let updater = null;
let sharedFolderDir = '';
let runtimeConfig = {
  syncEndpoint: 'https://opescdms.com',
  version: '1.1.0',
};
let sessionBearerToken = '';
let sessionUserEmail = '';
let sessionUserRole = '';
let activeLocalStaff = null; // { staffId, username, fullName, role, departmentCode, title, signatureDataUrl }
let pendingMfaChallengeToken = '';

if (process.platform === 'win32') {
  app.setAppUserModelId('com.opescdms.desktop');
}

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function getWindowIconPath() {
  const candidates =
    process.platform === 'win32'
      ? [path.join(APP_ROOT, 'assets', 'icon.ico'), path.join(APP_ROOT, 'assets', 'icon.png')]
      : [path.join(APP_ROOT, 'assets', 'icon.png')];
  return candidates.find((p) => fs.existsSync(p));
}

function loadConfig() {
  try {
    const cfgPath = path.join(APP_ROOT, 'config.json');
    if (fs.existsSync(cfgPath)) {
      runtimeConfig = {...runtimeConfig, ...JSON.parse(fs.readFileSync(cfgPath, 'utf8'))};
    }
  } catch {
    // Keep defaults
  }
}

function getEffectiveSyncEndpoint() {
  const saved = localDb ? localDb.getMeta('custom_sync_endpoint') : null;
  if (saved && isAllowedUpdateUrl(saved)) {
    return saved.replace(/\/+$/, '');
  }
  return String(runtimeConfig.syncEndpoint || 'https://opescdms.com').replace(/\/+$/, '');
}

function getLicenseSummary() {
  const row = localDb.getLicenseRecord();
  const cert = row ? JSON.parse(row.certificate_json) : null;
  const verdict = verifyOfflineLicense(cert, APP_ROOT, row ? row.last_seen_utc : null);
  if (row && verdict.status !== 'CLOCK_ROLLBACK') {
    localDb.updateLastSeenUtc(new Date().toISOString());
  }
  return verdict;
}

function hardenWebContents(wc) {
  wc.setWindowOpenHandler(() => ({action: 'deny'}));
  wc.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith('file://')) {
      event.preventDefault();
    }
  });
}

function buildAppMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Save & Sign Current Document',
          accelerator: 'CmdOrCtrl+S',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('opes:trigger-save');
            }
          },
        },
        {
          label: 'Print Current Document / View',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('opes:trigger-print');
            }
          },
        },
        {type: 'separator'},
        {role: 'quit'},
      ],
    },
    {
      label: 'Edit',
      submenu: [
        {role: 'undo'},
        {role: 'redo'},
        {type: 'separator'},
        {role: 'cut'},
        {role: 'copy'},
        {role: 'paste'},
        {role: 'selectAll'},
      ],
    },
    {
      label: 'View',
      submenu: [
        {role: 'resetZoom'},
        {role: 'zoomIn'},
        {role: 'zoomOut'},
        {type: 'separator'},
        {role: 'togglefullscreen'},
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Check for Updates',
          click: async () => {
            if (!updater) return;
            try {
              const res = await updater.checkForUpdates(getEffectiveSyncEndpoint());
              if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('opes:update-status', res.state);
                dialog.showMessageBox(mainWindow, {
                  type: 'info',
                  title: 'OPES CDMS Auto-Update Check',
                  message: res.updateAvailable
                    ? `Update v${res.latestVersion} is available (Ed25519 verified).`
                    : `OPES CDMS Desktop v${res.currentVersion} is up to date.`,
                  detail: res.updateAvailable
                    ? 'Open Sync & License (or click the Update banner) to download & restart.'
                    : `Clinical form catalog: ${res.localTemplateCount} local / ${res.serverTemplateCount} server.`,
                });
              }
            } catch (err) {
              if (mainWindow && !mainWindow.isDestroyed()) {
                dialog.showMessageBox(mainWindow, {
                  type: 'warning',
                  title: 'Update Check Offline',
                  message: 'Unable to reach update server right now.',
                  detail: (err && err.message) || 'Offline workspace continues normally.',
                });
              }
            }
          },
        },
        {
          label: 'About OPES CDMS',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About OPES CDMS Desktop',
              message: `OPES CDMS Desktop v${runtimeConfig.version || '1.1.0'}`,
              detail:
                'Powered by Opes Health Systems\n' +
                'Lead Developer: Jude Nshome\n' +
                `Workstation Trust Key: ${trustAuthority ? trustAuthority.keyId : 'Ed25519'}\n` +
                'Website: https://www.opeshealthsystems.com\n' +
                'Sync Portal: https://opescdms.com\n' +
                'Email: contact@opeshealthsystems.com\n' +
                'Phone / WhatsApp: +237 670 41 62 38\n' +
                'Location: Bonamousadi, Douala, Cameroon',
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 480,
    height: 380,
    useContentSize: true,
    frame: false,
    resizable: false,
    center: true,
    icon: getWindowIconPath(),
    backgroundColor: '#ffffff',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  hardenWebContents(splashWindow.webContents);
  splashWindow.loadFile(path.join(__dirname, 'splash.html'));
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 820,
    minHeight: 620,
    show: false,
    icon: getWindowIconPath(),
    backgroundColor: '#f5f7f9',
    title: 'OPES CDMS Desktop',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: !app.isPackaged,
    },
  });
  hardenWebContents(mainWindow.webContents);

  let revealed = false;
  const revealMain = () => {
    if (revealed) return;
    revealed = true;
    if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
    splashWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  };

  mainWindow.once('ready-to-show', () => {
    setTimeout(revealMain, 600);
  });
  setTimeout(revealMain, 4500);

  mainWindow.loadFile(path.join(APP_ROOT, 'renderer', 'index.html'));
}

function startLanIfEnabled() {
  const ob = localDb.getOnboardingState();
  if (ob.lanEnabled && !lanPeer.running) {
    lanPeer.start();
  } else if (!ob.lanEnabled && lanPeer.running) {
    lanPeer.stop();
  }
}

function getActiveActorId() {
  if (activeLocalStaff && (activeLocalStaff.username || activeLocalStaff.staffId)) {
    return activeLocalStaff.username || activeLocalStaff.staffId;
  }
  if (sessionUserEmail) return sessionUserEmail;
  return localDb.getOnboardingState().adminEmail || 'offline@local';
}

function resolvePdfPageSize(paperSize, contentHeightMm = 0) {
  const key = String(paperSize || 'A4').toUpperCase();
  if (key === 'A5') return 'A5';
  if (key === 'LETTER') return 'Letter';
  // Electron printToPDF accepts custom micron dimensions (1 mm = 1000 microns)
  if (key === 'A6') return {width: 105000, height: 148000};
  const thermalH =
    Number(contentHeightMm) > 0
      ? Math.round(Math.min(Math.max(Number(contentHeightMm) + 12, 80), 1200) * 1000)
      : 220000;
  if (key === 'THERMAL_80') return {width: 80000, height: thermalH};
  if (key === 'THERMAL_58') return {width: 58000, height: thermalH};
  return 'A4';
}

function csvSafeCell(value) {
  let s = value === undefined || value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function getActiveActorRole() {
  if (activeLocalStaff && activeLocalStaff.role) return activeLocalStaff.role;
  if (sessionUserRole) return sessionUserRole;
  return 'STAFF';
}

function saveAndSignDocument(docInput) {
  const uid = docInput.uid || `DOC-${crypto.randomUUID()}`;
  const existing = localDb.getLocalDocument(uid);
  const nextVersion = existing ? existing.version_number + 1 : 1;
  const candidate = {
    ...docInput,
    uid,
    versionNumber: nextVersion,
    createdByEmail: docInput.createdByEmail || getActiveActorId(),
  };
  const seal = trustAuthority ? trustAuthority.signDocument(candidate) : null;
  const saved = localDb.saveLocalDocument({
    ...candidate,
    docSha256: seal ? seal.sha256 : '',
    docSignatureB64: seal ? seal.signatureB64 : '',
    signerKeyId: seal ? seal.keyId : '',
    signedAt: seal ? seal.signedAt : '',
  });
  try {
    localDb.recordDocumentVersion(
      uid,
      {
        versionNumber: nextVersion,
        title: candidate.title,
        status: candidate.status || 'DRAFT',
        patientName: candidate.patientName || '',
        patientMrn: candidate.patientMrn || '',
        docSha256: seal ? seal.sha256 : '',
        formData: candidate.formData || {},
      },
      candidate.createdByEmail,
      docInput.versionNote || (existing ? `Updated v${nextVersion}` : 'Initial draft created'),
    );
  } catch {
    // Non-fatal version snapshot write
  }
  return saved;
}

function guessMime(filename) {
  const ext = path.extname(String(filename || '')).toLowerCase();
  const map = {
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.txt': 'text/plain',
    '.csv': 'text/csv',
    '.json': 'application/json',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xls': 'application/vnd.ms-excel',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
  return map[ext] || 'application/octet-stream';
}

function ingestSharedFileBuffer({
  filename,
  buffer,
  targetDesk,
  toUsername,
  purpose,
  instructionType,
  priority,
  copies,
  paperSize,
  returnToActor,
  note,
  linkedDocUid,
}) {
  const cleanName = path.basename(String(filename || 'shared-file.bin'));
  const ext = path.extname(cleanName).toLowerCase();
  if (ext && !ALLOWED_SHARED_EXTS.has(ext)) {
    throw new Error(`File type ${ext} is blocked for workstation security. Allowed: PDF, Office, CSV, TXT, PNG, JPG, JSON.`);
  }
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Cannot share an empty file.');
  }
  if (buffer.length > MAX_SHARED_FILE_BYTES) {
    throw new Error('File exceeds the 25 MB Shared Folder safety limit.');
  }
  fs.mkdirSync(sharedFolderDir, {recursive: true});
  const id = `SHF-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
  const {safeName, resolved} = resolveConfinedPath(sharedFolderDir, `${id}-${cleanName}`);
  fs.writeFileSync(resolved, buffer);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const actor = getActiveActorId();

  const created = localDb.addSharedFolderItem({
    id,
    filename: cleanName,
    storedName: safeName,
    mimeType: guessMime(cleanName),
    sizeBytes: buffer.length,
    sha256,
    fromActor: actor,
    fromRole: getActiveActorRole(),
    targetDesk: String(targetDesk || 'PRINTING_HOUSE'),
    toUsername: String(toUsername || '').trim().toLowerCase().replace(/^@+/, ''),
    purpose: String(purpose || instructionType || 'FOR_PRINTING'),
    instructionType: String(instructionType || purpose || 'FOR_PRINTING'),
    priority: String(priority || 'NORMAL').toUpperCase(),
    copies: Math.min(Math.max(Number(copies) || 1, 1), 500),
    paperSize: String(paperSize || 'A4'),
    returnToActor: String(returnToActor || actor).trim().toLowerCase().replace(/^@+/, ''),
    status: 'OPEN',
    note: String(note || ''),
    linkedDocUid: String(linkedDocUid || ''),
  });
  localDb.setSharedOriginComputer(created.id, os.hostname());
  return created;
}

function registerIpc() {
  ipcMain.handle('opes:bootstrap', () => ({
    config: {...runtimeConfig, syncEndpoint: getEffectiveSyncEndpoint()},
    stats: localDb.getStats(),
    roles: HOSPITAL_ROLES,
    trust: trustAuthority ? trustAuthority.getInfo() : null,
    onboarding: localDb.getOnboardingState(),
    branding: localDb.getHospitalBranding(),
    fleet: fleetService ? fleetService.getState() : localDb.getFleetState(),
    hostname: os.hostname(),
    syncGrace: localDb.getSyncGraceStatus(),
    license: getLicenseSummary(),
    lan: lanPeer.getStatus(),
    updates: updater.getState(),
    signedInEmail: sessionUserEmail || '',
    activeStaff: activeLocalStaff,
    language: localDb.getMeta('ui_language') === 'fr' ? 'fr' : 'en',
    deviceFingerprint: getDeviceFingerprint(),
    lastSyncAt: localDb.getMeta('last_sync_at'),
  }));

  ipcMain.handle('opes:set-language', (_evt, lang) => {
    const clean = String(lang || '').toLowerCase() === 'fr' ? 'fr' : 'en';
    localDb.setMeta('ui_language', clean);
    return {language: clean};
  });

  ipcMain.handle('opes:dashboard-summary', () =>
    localDb.getDashboardSummary(getActiveActorRole(), getActiveActorId()),
  );
  ipcMain.handle('opes:reports-analytics', () => localDb.getReportsAnalytics());

  const STAFF_ADMIN_ROLES = new Set(['DIRECTOR', 'IT_ADMIN', 'HR_OFFICER', 'ADMIN', 'SUPER_ADMIN']);
  const TEMPLATE_DELETE_ROLES = new Set(['DIRECTOR', 'IT_ADMIN', 'QUALITY_COMPLIANCE', 'FINANCE_BILLING', 'ADMIN', 'SUPER_ADMIN']);

  function isStaffAdmin() {
    if (sessionBearerToken && STAFF_ADMIN_ROLES.has(String(sessionUserRole || '').toUpperCase())) return true;
    if (activeLocalStaff && STAFF_ADMIN_ROLES.has(String(activeLocalStaff.role || '').toUpperCase())) return true;
    return false;
  }

  function assertAdminAccess(actionLabel) {
    const existingStaff = localDb.listLocalStaff();
    if (existingStaff.length === 0) return; // allow initial onboarding setup
    if (!isStaffAdmin()) {
      throw new Error(
        `Administrator, Medical Director, or IT Admin role is required to ${actionLabel}.`,
      );
    }
  }

  ipcMain.handle('opes:list-staff', () => localDb.listLocalStaff());
  ipcMain.handle('opes:list-staff-directory', () => localDb.listCombinedStaffDirectory());

  ipcMain.handle('opes:create-staff-pin', (_evt, payload = {}) => {
    const existingStaff = localDb.listLocalStaff();
    const isBootstrap = existingStaff.length === 0;
    const targetId = String(payload.staffId || payload.username || '').trim().toLowerCase().replace(/^@+/, '');
    const existsAlready = existingStaff.some(
      (s) => String(s.staff_id || '').toLowerCase() === targetId || String(s.username || '').toLowerCase() === targetId,
    );

    if (!isBootstrap && !isStaffAdmin() && !sessionBearerToken) {
      throw new Error('Only a Director, IT Admin, or HR Officer can create or update staff accounts.');
    }
    if (existsAlready && !isBootstrap && !isStaffAdmin() && !sessionBearerToken) {
      throw new Error('Use "Change My PIN" to update your own PIN, or ask a Director / IT Admin.');
    }

    const created = localDb.upsertLocalStaff({
      staffId: payload.staffId || payload.username,
      username: payload.username || payload.staffId,
      fullName: payload.fullName,
      role: payload.role,
      pin: payload.pin,
    });
    // Never silently log out an already signed-in user when creating another staff member
    if (isBootstrap && !activeLocalStaff) {
      activeLocalStaff = created;
    }
    return created;
  });

  ipcMain.handle('opes:reset-staff-pin', (_evt, payload = {}) => {
    if (!isStaffAdmin() && !sessionBearerToken) {
      throw new Error('Only a Director, IT Admin, or HR Officer can reset another user PIN.');
    }
    return localDb.resetLocalStaffPin(payload.staffId, payload.newPin, getActiveActorId());
  });

  ipcMain.handle('opes:change-own-pin', (_evt, payload = {}) => {
    if (!activeLocalStaff) {
      throw new Error('Sign in with your Username & PIN first to change your PIN.');
    }
    return localDb.changeOwnStaffPin(activeLocalStaff.staffId, payload.oldPin, payload.newPin);
  });

  ipcMain.handle('opes:delete-staff', (_evt, staffId) => {
    if (!isStaffAdmin() && !sessionBearerToken) {
      throw new Error('Only a Director, IT Admin, or HR Officer can remove staff accounts.');
    }
    const target = String(staffId || '').trim().toLowerCase().replace(/^@+/, '');
    if (
      activeLocalStaff &&
      (String(activeLocalStaff.staffId || '').toLowerCase() === target ||
        String(activeLocalStaff.username || '').toLowerCase() === target)
    ) {
      throw new Error('You cannot delete the currently signed-in account. Switch accounts or lock first.');
    }
    return localDb.deleteLocalStaff(target, getActiveActorId());
  });

  ipcMain.handle('opes:verify-staff-pin', (_evt, payload = {}) => {
    const verified = localDb.verifyLocalStaffPin({
      staffId: payload.staffId,
      pin: payload.pin,
    });
    if (!verified) {
      throw new Error('Invalid Username, Staff ID, or PIN.');
    }
    activeLocalStaff = verified;
    return verified;
  });

  ipcMain.handle('opes:lock-workstation', () => {
    activeLocalStaff = null;
    return {locked: true};
  });

  ipcMain.handle('opes:set-sync-endpoint', (_evt, endpointUrl) => {
    const clean = String(endpointUrl || '').trim().replace(/\/+$/, '');
    if (!isAllowedUpdateUrl(clean)) {
      throw new Error('Sync server must use HTTPS (or http://localhost for local testing).');
    }
    localDb.setMeta('custom_sync_endpoint', clean);
    localDb.appendAudit('SYNC_ENDPOINT_UPDATED', getActiveActorId(), {syncEndpoint: clean});
    return {syncEndpoint: clean};
  });

  ipcMain.handle('opes:update-state', () => updater.getState());
  ipcMain.handle('opes:check-updates', (_evt, payload = {}) =>
    updater.checkForUpdates((payload && payload.syncEndpoint) || getEffectiveSyncEndpoint()),
  );
  ipcMain.handle('opes:install-update', () => updater.downloadAndInstallNativeUpdate());
  ipcMain.handle('opes:apply-catalog-update', (_evt, payload = {}) =>
    updater.applyCatalogUpdate((payload && payload.syncEndpoint) || getEffectiveSyncEndpoint()),
  );
  ipcMain.handle('opes:set-auto-update', (_evt, enabled) => updater.setAutoCheckEnabled(Boolean(enabled)));

  ipcMain.handle('opes:complete-onboarding', (_evt, payload = {}) => {
    const saved = localDb.saveOnboardingState({
      hospitalName: String(payload.hospitalName || '').trim(),
      campusName: String(payload.campusName || '').trim(),
      adminName: String(payload.adminName || '').trim(),
      adminEmail: String(payload.adminEmail || '').trim(),
      lanEnabled: Boolean(payload.lanEnabled !== false),
    });
    startLanIfEnabled();
    return {
      onboarding: saved,
      syncGrace: localDb.getSyncGraceStatus(),
      lan: lanPeer.getStatus(),
    };
  });

  ipcMain.handle('opes:lan-status', () => lanPeer.getStatus());
  ipcMain.handle('opes:lan-set-autosync', (_evt, enabled) => lanPeer.setAutoSync(Boolean(enabled)));

  ipcMain.handle('opes:lan-sync-peer', async (_evt, payload = {}) =>
    lanPeer.syncWithPeer({
      address: payload.address,
      syncPort: payload.syncPort,
      pairingCode: payload.pairingCode,
    }),
  );

  ipcMain.handle('opes:list-departments', () => localDb.listDepartments());

  ipcMain.handle('opes:search-templates', (_evt, payload = {}) =>
    localDb.searchTemplates(
      payload.query || '',
      payload.departmentCode || '',
      payload.limit || 80,
      payload.offset || 0,
      payload.documentType || '',
      payload.sortBy || '',
    ),
  );

  ipcMain.handle('opes:get-template', (_evt, code) => localDb.getTemplate(code));
  ipcMain.handle('opes:list-custom-templates', () => localDb.listCustomTemplates());
  ipcMain.handle('opes:is-bundled-template', (_evt, code) => ({
    bundled: localDb.isBundledTemplate(code),
  }));
  ipcMain.handle('opes:template-upsert', (_evt, tpl) => {
    if (localDb.listLocalStaff().length > 0 && !activeLocalStaff && !sessionBearerToken) {
      throw new Error('Sign in before creating or modifying templates.');
    }
    const code = String((tpl && tpl.code) || '').trim().toUpperCase();
    if (code && localDb.isBundledTemplate(code) && !isStaffAdmin() && !sessionBearerToken) {
      throw new Error('Only a Director, IT Admin, or HR Officer can overwrite a bundled master template. Clone it with a new code instead.');
    }
    return localDb.upsertLocalTemplate(tpl || {}, getActiveActorId());
  });
  ipcMain.handle('opes:template-delete', (_evt, code) => {
    const role = String(getActiveActorRole() || '').toUpperCase();
    if (
      localDb.listLocalStaff().length > 0 &&
      !TEMPLATE_DELETE_ROLES.has(role) &&
      !sessionBearerToken
    ) {
      throw new Error('Only a Director, IT Admin, Quality, or Finance Officer can delete custom templates.');
    }
    return localDb.deleteLocalTemplate(code, getActiveActorId());
  });
  ipcMain.handle('opes:reseed-catalog', () => localDb.reseedFromBundle());
  ipcMain.handle('opes:get-document', (_evt, uid) => localDb.getLocalDocument(uid));

  ipcMain.handle('opes:save-document', (_evt, doc) => {
    const lic = getLicenseSummary();
    const grace = localDb.getSyncGraceStatus();
    if (!lic.valid && lic.status === 'EXPIRED') {
      throw new Error('1-year license expired — read-only export mode active.');
    }
    if (grace.readOnlyEnforced) {
      throw new Error('7-day offline verification reached. Sync to opescdms.com to resume editing (read-only export remains unlocked).');
    }
    if (doc && doc.uid) {
      const existing = localDb.getLocalDocument(doc.uid);
      if (existing && Number(existing.is_shared) === 1 && existing.shared_permission === 'VIEW') {
        throw new Error('This document was shared from the web with VIEW-only access and cannot be modified.');
      }
    }
    return saveAndSignDocument(doc || {});
  });

  ipcMain.handle('opes:verify-document', (_evt, uid) => {
    const doc = localDb.getLocalDocument(uid);
    if (!doc) throw new Error('Document not found in local database.');
    if (!trustAuthority) throw new Error('Trust authority not initialized.');
    return trustAuthority.verifyDocument(doc, doc.doc_signature_b64, doc.doc_sha256);
  });

  ipcMain.handle('opes:verify-external-file', async () => {
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Select OPES CDMS Signed Clinical Record (.json) to Verify',
      properties: ['openFile'],
      filters: [{name: 'OPES Signed JSON Record', extensions: ['json']}],
    });
    if (picked.canceled || !picked.filePaths[0]) return {canceled: true};
    const raw = fs.readFileSync(picked.filePaths[0], 'utf8');
    const envelope = JSON.parse(raw);
    const verdict = trustAuthority.verifyExternalSignedRecord(envelope);
    localDb.appendAudit('EXTERNAL_SEAL_VERIFIED', getActiveActorId(), {
      file: path.basename(picked.filePaths[0]),
      valid: verdict.valid,
      uid: verdict.uid || '',
    });
    return {canceled: false, filePath: picked.filePaths[0], verdict};
  });

  ipcMain.handle('opes:verify-qr-string', (_evt, rawQr) => {
    const text = String(rawQr || '').trim();
    if (!text) return {valid: false, reason: 'Paste or scan a QR verification link or Document UID first.'};
    let uid = text;
    let shaPrefix = '';
    try {
      const parsed = new URL(text);
      uid =
        parsed.searchParams.get('uid') ||
        parsed.searchParams.get('verify') ||
        parsed.searchParams.get('code') ||
        text;
      shaPrefix = parsed.searchParams.get('sha') || '';
    } catch {
      // Treat as raw UID or web verification code
    }
    const doc =
      localDb.getLocalDocument(uid) ||
      (typeof localDb.getLocalDocumentByVerificationCode === 'function'
        ? localDb.getLocalDocumentByVerificationCode(uid)
        : null);
    if (!doc) {
      return {
        valid: false,
        reason: `No local document with UID or verification code "${uid}" found on this workstation. Import its signed .json file or sync over LAN/online first.`,
      };
    }
    const verdict = trustAuthority.verifyDocument(doc, doc.doc_signature_b64, doc.doc_sha256);
    const shaMatches = !shaPrefix || (doc.doc_sha256 && doc.doc_sha256.startsWith(shaPrefix));
    return {
      valid: verdict.valid && shaMatches,
      uid: doc.uid,
      title: doc.title,
      departmentCode: doc.department_code,
      patientName: doc.patient_name || '—',
      status: doc.status,
      versionNumber: doc.version_number || 1,
      document: {
        uid: doc.uid,
        title: doc.title,
        departmentCode: doc.department_code,
        patientName: doc.patient_name || '—',
        status: doc.status,
      },
      reason:
        verdict.valid && shaMatches
          ? `Authentic QR & Ed25519 seal verified for "${doc.title}" (${doc.uid}, v${doc.version_number}).`
          : !shaMatches
            ? 'QR code SHA-256 fingerprint does NOT match the stored document (document was modified after printing).'
            : verdict.reason,
    };
  });

  ipcMain.handle('opes:delete-document', (_evt, uid) => localDb.deleteLocalDocument(uid, getActiveActorId()));
  ipcMain.handle('opes:list-documents', () => localDb.listLocalDocuments(150));

  // QR Code generation (A4 clinical verification stamp + Mobile LAN handoff)
  ipcMain.handle('opes:generate-qr', async (_evt, payload = {}) => {
    const dataUrl = await generateQrDataUrl(payload.text || 'OPES-CDMS', payload.size || 220);
    return {dataUrl};
  });

  ipcMain.handle('opes:create-mobile-handoff', async (_evt, payload = {}) => {
    if (!lanPeer.running) lanPeer.start();
    const doc = payload.uid ? localDb.getLocalDocument(payload.uid) : null;
    if (doc && Number(doc.is_shared) === 1 && doc.shared_permission === 'VIEW') {
      throw new Error('VIEW-only shared web documents cannot be edited via mobile QR handoff.');
    }
    const tplCode = payload.templateCode || (doc && doc.template_code) || '';
    const tpl = tplCode ? localDb.getTemplate(tplCode) : null;
    const sections =
      (Array.isArray(payload.sections) && payload.sections.length ? payload.sections : null) ||
      (tpl && tpl.schemaJson && Array.isArray(tpl.schemaJson.sections) ? tpl.schemaJson.sections : []);
    const hydrated = {
      uid: payload.uid || (doc && doc.uid) || '',
      templateCode: tplCode,
      title: payload.title || (tpl && tpl.title) || (doc && doc.title) || 'Clinical Document',
      departmentCode: payload.departmentCode || (tpl && tpl.department_code) || (doc && doc.department_code) || 'GEN',
      patientName: payload.patientName !== undefined ? payload.patientName : (doc && doc.patient_name) || '',
      patientMrn: payload.patientMrn !== undefined ? payload.patientMrn : (doc && doc.patient_mrn) || '',
      patientDob: payload.patientDob !== undefined ? payload.patientDob : (doc && doc.patient_dob) || '',
      encounterNumber: payload.encounterNumber !== undefined ? payload.encounterNumber : (doc && doc.encounter_number) || '',
      status: payload.status || (doc && doc.status) || 'DRAFT',
      formData: payload.formData || (doc && doc.formData) || {},
      sections,
    };
    const handoff = lanPeer.createMobileHandoff(hydrated, getActiveActorId());
    const qrDataUrl = await generateQrDataUrl(handoff.url, 260);
    return {...handoff, qrDataUrl};
  });

  // Shared Folder (Inter-Department Drop, Printing House & Instruction Collaboration Hub)
  ipcMain.handle('opes:shared-list', (_evt, filter = {}) => {
    const items = localDb.listSharedFolderItems(
      filter.targetDesk || '',
      filter.status || '',
      filter.toUsername || '',
    );
    const lcMap = localDb.getSharedLifecycleMap();
    return items.map((item) => ({
      ...item,
      lifecycle: lcMap[item.id] || {
        fromComputer: item.from_computer || '',
        lifecycleStage:
          item.status === 'RETURNED' || item.status === 'COMPLETED'
            ? 'TREATED'
            : item.status === 'APPROVED'
              ? 'DIRECTOR_SIGNED'
              : item.status === 'IN_REVIEW'
                ? 'IN_TREATMENT'
                : 'RECEIVED',
        history: [],
      },
    }));
  });

  ipcMain.handle('opes:shared-pick-file', async (_evt, meta = {}) => {
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Select File to Drop into Hospital Shared Folder',
      properties: ['openFile'],
      filters: [
        {
          name: 'Clinical & Office Documents',
          extensions: ['pdf', 'png', 'jpg', 'jpeg', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'json'],
        },
      ],
    });
    if (picked.canceled || !picked.filePaths[0]) return {canceled: true};
    const filePath = picked.filePaths[0];
    const stat = fs.statSync(filePath);
    if (stat.size > MAX_SHARED_FILE_BYTES) {
      throw new Error('Selected file exceeds 25 MB Shared Folder limit.');
    }
    const buf = fs.readFileSync(filePath);
    const item = ingestSharedFileBuffer({
      filename: path.basename(filePath),
      buffer: buf,
      targetDesk: meta.targetDesk,
      toUsername: meta.toUsername,
      purpose: meta.purpose,
      instructionType: meta.instructionType,
      priority: meta.priority,
      copies: meta.copies,
      paperSize: meta.paperSize,
      returnToActor: meta.returnToActor,
      note: meta.note,
    });
    return {canceled: false, item};
  });

  ipcMain.handle('opes:shared-drop-buffer', (_evt, payload = {}) => {
    const buf = Buffer.from(String(payload.base64 || ''), 'base64');
    return ingestSharedFileBuffer({
      filename: payload.filename || 'dropped-file.pdf',
      buffer: buf,
      targetDesk: payload.targetDesk,
      toUsername: payload.toUsername,
      purpose: payload.purpose,
      instructionType: payload.instructionType,
      priority: payload.priority,
      copies: payload.copies,
      paperSize: payload.paperSize,
      returnToActor: payload.returnToActor,
      note: payload.note,
    });
  });

  ipcMain.handle('opes:shared-send-doc', async (_evt, payload = {}) => {
    const doc = localDb.getLocalDocument(payload.uid);
    if (!doc) throw new Error('Save the clinical document first before sending it to the Shared Folder.');
    const chosenSize = String(payload.paperSize || 'A4');
    const isThermal = chosenSize === 'THERMAL_80' || chosenSize === 'THERMAL_58';
    const pdfBuf = await mainWindow.webContents.printToPDF({
      printBackground: true,
      pageSize: resolvePdfPageSize(chosenSize, payload.contentHeightMm),
      landscape: isThermal ? false : Boolean(payload.landscape),
      margins: isThermal ? {top: 0.1, bottom: 0.1, left: 0.1, right: 0.1} : {top: 0.4, bottom: 0.4, left: 0.4, right: 0.4},
    });
    const cleanName = `${doc.template_code || 'OPES'}-${doc.patient_mrn || doc.uid}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_');
    return ingestSharedFileBuffer({
      filename: cleanName,
      buffer: pdfBuf,
      targetDesk: payload.targetDesk || 'PRINTING_HOUSE',
      toUsername: payload.toUsername,
      purpose: payload.purpose || payload.instructionType || 'FOR_PRINTING',
      instructionType: payload.instructionType || payload.purpose || 'FOR_PRINTING',
      priority: payload.priority || 'NORMAL',
      copies: payload.copies || 1,
      paperSize: chosenSize,
      returnToActor: payload.returnToActor,
      note: payload.note || `Clinical document ${doc.title} (${doc.uid})`,
      linkedDocUid: doc.uid,
    });
  });

  ipcMain.handle('opes:shared-status', (_evt, payload = {}) =>
    localDb.updateSharedFolderStatus(payload.id, payload.status, getActiveActorId()),
  );

  ipcMain.handle('opes:shared-return', (_evt, payload = {}) =>
    localDb.completeAndReturnSharedItem(payload.id, {
      actor: getActiveActorId(),
      role: getActiveActorRole(),
      returnNote: payload.returnNote || '',
      nextStatus: payload.nextStatus || undefined,
    }),
  );

  ipcMain.handle('opes:shared-comment', (_evt, payload = {}) =>
    localDb.addSharedFolderComment(payload.id, {
      actor: getActiveActorId(),
      role: getActiveActorRole(),
      text: payload.text,
    }),
  );

  ipcMain.handle('opes:shared-verify', (_evt, id) => {
    const item = localDb.getSharedFolderItem(id);
    if (!item || !item.stored_name) throw new Error('Shared file record not found.');
    const {resolved} = resolveConfinedPath(sharedFolderDir, item.stored_name);
    if (!fs.existsSync(resolved)) return {valid: false, reason: 'File binary is missing on this workstation.'};
    const actualSha = crypto.createHash('sha256').update(fs.readFileSync(resolved)).digest('hex');
    const valid = !item.sha256 || actualSha === item.sha256;
    return {
      valid,
      actualSha,
      expectedSha: item.sha256,
      reason: valid ? 'SHA-256 file integrity verified cleanly.' : 'File checksum mismatch detected!',
    };
  });

  ipcMain.handle('opes:shared-open', async (_evt, id) => {
    const item = localDb.getSharedFolderItem(id);
    if (!item || !item.stored_name) throw new Error('Shared file not found.');
    const {resolved} = resolveConfinedPath(sharedFolderDir, item.stored_name);
    const ext = path.extname(resolved).toLowerCase();
    if (ext && !ALLOWED_SHARED_EXTS.has(ext)) {
      throw new Error('This file type cannot be opened directly from the Shared Folder.');
    }
    if (!fs.existsSync(resolved)) throw new Error('File is not stored locally yet.');
    const errMsg = await shell.openPath(resolved);
    if (errMsg) throw new Error(errMsg);
    return {opened: true};
  });

  ipcMain.handle('opes:shared-print', async (_evt, id) => {
    const item = localDb.getSharedFolderItem(id);
    if (!item || !item.stored_name) throw new Error('Shared file not found.');
    const {resolved} = resolveConfinedPath(sharedFolderDir, item.stored_name);
    if (!fs.existsSync(resolved)) throw new Error('File is not stored locally yet.');
    const ext = path.extname(resolved).toLowerCase();
    const copyCount = Math.min(Math.max(Number(item.copies) || 1, 1), 500);
    if (['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt'].includes(ext)) {
      const printWin = new BrowserWindow({
        show: false,
        webPreferences: {contextIsolation: true, nodeIntegration: false, sandbox: true},
      });
      await printWin.loadFile(resolved);
      printWin.webContents.print({silent: false, printBackground: true, copies: copyCount}, () => {
        if (!printWin.isDestroyed()) printWin.close();
      });
    } else {
      await shell.openPath(resolved);
    }
    localDb.updateSharedFolderStatus(item.id, 'PRINTED', getActiveActorId());
    return {printed: true, id: item.id, copies: copyCount};
  });

  ipcMain.handle('opes:shared-save-copy', async (_evt, id) => {
    const item = localDb.getSharedFolderItem(id);
    if (!item || !item.stored_name) throw new Error('Shared file not found.');
    const {resolved} = resolveConfinedPath(sharedFolderDir, item.stored_name);
    const ext = path.extname(resolved).toLowerCase();
    if (ext && !ALLOWED_SHARED_EXTS.has(ext)) {
      throw new Error('Unsupported shared file extension.');
    }
    if (!fs.existsSync(resolved)) throw new Error('File not found on disk.');
    const out = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Copy from Shared Folder',
      defaultPath: item.filename,
    });
    if (out.canceled || !out.filePath) return {canceled: true};
    fs.copyFileSync(resolved, out.filePath);
    return {canceled: false, filePath: out.filePath};
  });

  ipcMain.handle('opes:shared-delete', (_evt, id) => {
    const res = localDb.deleteSharedFolderItem(id, getActiveActorId());
    if (res.deleted && res.storedName) {
      try {
        const {resolved} = resolveConfinedPath(sharedFolderDir, res.storedName);
        if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
      } catch {
        // Ignore cleanup errors
      }
    }
    return res;
  });

  // AI Clinical Governance Proxy (Calls opescdms.com server-side Gemini Interactions API — zero keys on desktop)
  ipcMain.handle('opes:ai-assist', async (_evt, payload = {}) => {
    const baseUrl = getEffectiveSyncEndpoint();
    if (!sessionBearerToken) {
      throw new Error(
        'Cloud AI Clinical Assistant requires an active opescdms.com online sign-in. Sign in under Hospital Setup (or Login Gate -> Online Account) while connected to Wi-Fi.',
      );
    }
    const mode = String(payload.mode || 'presign-coach');
    let endpoint = '/api/v1/ai-governance/presign-coach';
    let body = {};
    if (mode === 'presign-coach') {
      endpoint = '/api/v1/ai-governance/presign-coach';
      body = {
        title: String(payload.title || 'Draft Clinical Document'),
        documentType: String(payload.documentType || 'FORM'),
        departmentCode: String(payload.departmentCode || 'GEN'),
        formText: String(payload.text || ''),
      };
    } else if (mode === 'plain-language') {
      endpoint = '/api/v1/ai-governance/plain-language';
      body = {
        title: String(payload.title || 'Clinical Document'),
        documentType: String(payload.documentType || 'CONSENT'),
        language: String(payload.language || 'English'),
        text: String(payload.text || ''),
      };
    } else if (mode === 'pii-scan') {
      endpoint = '/api/v1/ai-governance/pii-redaction-scan';
      body = {text: String(payload.text || '')};
    } else if (mode === 'referral-summary') {
      endpoint = '/api/v1/ai-governance/referral-summary';
      body = {
        packetCode: String(payload.packetCode || 'DESKTOP-REF'),
        urgency: String(payload.urgency || 'ROUTINE'),
        toFacilityName: String(payload.title || 'Receiving Hospital'),
        clinicalSummary: String(payload.text || ''),
      };
    } else if (mode === 'policy-qa') {
      endpoint = '/api/v1/ai-governance/policy-qa';
      body = {question: String(payload.question || payload.text || '')};
    } else {
      throw new Error('Unsupported AI Assist mode.');
    }

    const res = await fetch(`${baseUrl}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionBearerToken}`,
      },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `AI service returned HTTP ${res.status}.`);
    }
    localDb.appendAudit('DESKTOP_AI_ASSIST', getActiveActorId(), {mode});
    return data;
  });

  ipcMain.handle('opes:audit-events', () => ({
    verification: localDb.verifyAuditChain(),
    events: localDb.listAuditEvents(100),
  }));

  ipcMain.handle('opes:export-backup', async () => {
    const backup = localDb.exportOfflineBackup();
    const dateSlug = new Date().toISOString().slice(0, 10);
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Offline Local Database Backup',
      defaultPath: `opes-cdms-offline-backup-${dateSlug}.json`,
      filters: [{name: 'OPES Offline Backup', extensions: ['json']}],
    });
    if (result.canceled || !result.filePath) return {canceled: true};
    fs.writeFileSync(result.filePath, JSON.stringify(backup, null, 2), 'utf8');
    localDb.appendAudit('OFFLINE_BACKUP_EXPORTED', getActiveActorId(), {
      documentCount: backup.documentCount,
      file: path.basename(result.filePath),
    });
    return {canceled: false, filePath: result.filePath, documentCount: backup.documentCount};
  });

  ipcMain.handle('opes:import-backup', async () => {
    assertAdminAccess('restore or import offline backups');
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Restore Offline Local Database Backup',
      filters: [{name: 'OPES Offline Backup', extensions: ['json']}],
      properties: ['openFile'],
    });
    if (result.canceled || !result.filePaths[0]) return {canceled: true};
    const raw = fs.readFileSync(result.filePaths[0], 'utf8');
    const parsed = JSON.parse(raw);
    const imported = localDb.importOfflineBackup(parsed, getActiveActorId());
    return {
      canceled: false,
      acceptedCount: imported.accepted.length,
      conflictCount: imported.conflicts.length,
    };
  });

  // ─── v1.3.0 Scheduled AES-256-GCM Encrypted Backups + NAS/USB Mirror Path ─
  const getEncryptedBackupsDir = () => path.join(app.getPath('userData'), 'encrypted-backups');
  const getBackupMirrorConfigPath = () => path.join(app.getPath('userData'), 'backup-mirror.json');
  const readBackupMirrorConfig = () => {
    try {
      const p = getBackupMirrorConfigPath();
      if (!fs.existsSync(p)) return {mirrorDir: '', lastMirroredAt: '', lastMirrorStatus: ''};
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      return {
        mirrorDir: String(parsed.mirrorDir || ''),
        lastMirroredAt: String(parsed.lastMirroredAt || ''),
        lastMirrorStatus: String(parsed.lastMirrorStatus || ''),
      };
    } catch {
      return {mirrorDir: '', lastMirroredAt: '', lastMirrorStatus: ''};
    }
  };
  const writeBackupMirrorConfig = (cfg) => {
    fs.writeFileSync(getBackupMirrorConfigPath(), JSON.stringify(cfg, null, 2), 'utf8');
    return cfg;
  };
  const mirrorSnapshotToExternalDir = (snapshotResult) => {
    const cfg = readBackupMirrorConfig();
    if (!cfg.mirrorDir || !snapshotResult || !snapshotResult.fileName) return {mirrored: false};
    try {
      const src = path.join(getEncryptedBackupsDir(), path.basename(snapshotResult.fileName));
      if (!fs.existsSync(src)) return {mirrored: false, error: 'Snapshot file missing'};
      if (!fs.existsSync(cfg.mirrorDir)) {
        const next = {...cfg, lastMirrorStatus: 'Mirror drive not reachable'};
        writeBackupMirrorConfig(next);
        return {mirrored: false, error: next.lastMirrorStatus};
      }
      const dest = path.join(cfg.mirrorDir, path.basename(snapshotResult.fileName));
      fs.copyFileSync(src, dest);
      const next = {
        ...cfg,
        lastMirroredAt: new Date().toISOString(),
        lastMirrorStatus: `Mirrored ${path.basename(snapshotResult.fileName)}`,
      };
      writeBackupMirrorConfig(next);
      return {mirrored: true, destPath: dest};
    } catch (err) {
      const next = {...cfg, lastMirrorStatus: `Mirror error: ${err.message || err}`};
      writeBackupMirrorConfig(next);
      return {mirrored: false, error: next.lastMirrorStatus};
    }
  };

  const runDueEncryptedBackupCheck = () => {
    try {
      if (!localDb) return;
      const cfg = localDb.getEncryptedBackupConfig();
      if (!cfg.enabled || !cfg.intervalHours || cfg.intervalHours <= 0) return;
      const lastMs = cfg.lastBackupAt ? Date.parse(cfg.lastBackupAt) : 0;
      const intervalMs = cfg.intervalHours * 3600 * 1000;
      if (!lastMs || Date.now() - lastMs >= intervalMs) {
        const snap = localDb.createEncryptedBackupSnapshot(getEncryptedBackupsDir(), 'scheduler@local', 'SCHEDULED');
        mirrorSnapshotToExternalDir(snap);
      }
    } catch {
      // Non-fatal background backup tick failure
    }
  };
  setTimeout(runDueEncryptedBackupCheck, 12_000);
  const encBackupTimer = setInterval(runDueEncryptedBackupCheck, 15 * 60 * 1000);
  if (typeof encBackupTimer.unref === 'function') encBackupTimer.unref();

  ipcMain.handle('opes:enc-backups-list', () => localDb.listEncryptedBackupSnapshots(getEncryptedBackupsDir()));
  ipcMain.handle('opes:enc-backup-config-save', (_evt, patch = {}) => {
    assertAdminAccess('change backup schedule settings');
    return localDb.saveEncryptedBackupConfig(patch || {}, getActiveActorId());
  });
  ipcMain.handle('opes:enc-backup-create-now', () => {
    const snap = localDb.createEncryptedBackupSnapshot(getEncryptedBackupsDir(), getActiveActorId(), 'MANUAL');
    const mirror = mirrorSnapshotToExternalDir(snap);
    return {...snap, mirror};
  });
  ipcMain.handle('opes:enc-backup-restore', (_evt, fileName) => {
    assertAdminAccess('restore encrypted backup snapshots');
    return localDb.restoreEncryptedBackupSnapshot(getEncryptedBackupsDir(), fileName, getActiveActorId());
  });
  ipcMain.handle('opes:get-backup-mirror-config', () => readBackupMirrorConfig());
  ipcMain.handle('opes:choose-backup-mirror-dir', async () => {
    assertAdminAccess('configure the NAS or USB backup mirror path');
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select NAS Share or USB Backup Mirror Folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return {canceled: true, config: readBackupMirrorConfig()};
    const next = writeBackupMirrorConfig({
      mirrorDir: result.filePaths[0],
      lastMirroredAt: readBackupMirrorConfig().lastMirroredAt,
      lastMirrorStatus: 'Mirror folder ready',
    });
    return {canceled: false, config: next};
  });
  ipcMain.handle('opes:clear-backup-mirror-dir', () => {
    assertAdminAccess('clear the NAS or USB backup mirror path');
    return writeBackupMirrorConfig({mirrorDir: '', lastMirroredAt: '', lastMirrorStatus: 'Mirror disabled'});
  });

  ipcMain.handle('opes:export-document-pdf', async (_evt, payload = {}) => {
    const chosenSize = String(payload.paperSize || 'A4');
    const isThermal = chosenSize === 'THERMAL_80' || chosenSize === 'THERMAL_58';
    const suggested = String(payload.filename || 'opes-clinical-document.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: `Export Document as PDF (${chosenSize})`,
      defaultPath: suggested.endsWith('.pdf') ? suggested : `${suggested}.pdf`,
      filters: [{name: 'PDF Document', extensions: ['pdf']}],
    });
    if (result.canceled || !result.filePath) return {canceled: true};
    const pdfBuf = await mainWindow.webContents.printToPDF({
      printBackground: true,
      pageSize: resolvePdfPageSize(chosenSize, payload.contentHeightMm),
      landscape: isThermal ? false : Boolean(payload.landscape),
      margins: isThermal ? {top: 0.1, bottom: 0.1, left: 0.1, right: 0.1} : {top: 0.4, bottom: 0.4, left: 0.4, right: 0.4},
    });
    fs.writeFileSync(result.filePath, pdfBuf);
    localDb.appendAudit('DOCUMENT_EXPORTED_PDF', getActiveActorId(), {
      uid: String(payload.uid || ''),
      paperSize: chosenSize,
      file: path.basename(result.filePath),
    });
    return {canceled: false, filePath: result.filePath};
  });

  ipcMain.handle('opes:export-document-csv', async (_evt, payload = {}) => {
    const doc = payload.uid ? localDb.getLocalDocument(payload.uid) : null;
    const title = String((doc && doc.title) || payload.title || 'OPES Document');
    const code = String((doc && doc.template_code) || payload.templateCode || 'OPES');
    const uid = String((doc && doc.uid) || 'DRAFT');
    const formData = (doc && doc.formData) || payload.formData || {};
    const suggested = `${code}-${uid}.csv`.replace(/[^a-zA-Z0-9._-]/g, '_');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Document to Excel-Compatible CSV',
      defaultPath: suggested,
      filters: [{name: 'Excel CSV Spreadsheet', extensions: ['csv']}],
    });
    if (result.canceled || !result.filePath) return {canceled: true};

    const rows = [
      ['Section / Field', 'Value'],
      ['Document Title', title],
      ['Template Code', code],
      ['Record UID', uid],
      ['Department', (doc && doc.department_code) || payload.departmentCode || ''],
      ['Patient / Client', (doc && doc.patient_name) || payload.patientName || ''],
      ['MRN / Reference', (doc && doc.patient_mrn) || payload.patientMrn || ''],
      ['Encounter / Order #', (doc && doc.encounter_number) || payload.encounterNumber || ''],
      ['Status', (doc && doc.status) || payload.status || 'DRAFT'],
      ['Exported At', new Date().toISOString()],
    ];
    for (const [k, v] of Object.entries(formData)) {
      if (Array.isArray(v)) {
        rows.push([`[TABLE] ${k}`, `${v.length} row(s)`]);
        if (v.length > 0 && v[0] && typeof v[0] === 'object') {
          const cols = Object.keys(v[0]);
          rows.push(cols);
          for (const item of v) {
            rows.push(cols.map((c) => (item && item[c] !== undefined ? item[c] : '')));
          }
        }
      } else if (v && typeof v === 'object') {
        rows.push([k, JSON.stringify(v)]);
      } else {
        rows.push([k, v]);
      }
    }
    const csvContent = '\uFEFF' + rows.map((r) => r.map(csvSafeCell).join(',')).join('\r\n');
    fs.writeFileSync(result.filePath, csvContent, 'utf8');
    localDb.appendAudit('DOCUMENT_EXPORTED_CSV', getActiveActorId(), {
      uid,
      file: path.basename(result.filePath),
    });
    return {canceled: false, filePath: result.filePath};
  });

  ipcMain.handle('opes:export-document-xlsx', async (_evt, payload = {}) => {
    const doc = payload.uid ? localDb.getLocalDocument(payload.uid) : null;
    const title = String((doc && doc.title) || payload.title || 'OPES Document');
    const code = String((doc && doc.template_code) || payload.templateCode || 'OPES');
    const uid = String((doc && doc.uid) || 'DRAFT');
    const formData = (doc && doc.formData) || payload.formData || {};
    const suggested = `${code}-${uid}.xlsx`.replace(/[^a-zA-Z0-9._-]/g, '_');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Document as Excel Workbook (.xlsx)',
      defaultPath: suggested,
      filters: [{name: 'Microsoft Excel Workbook', extensions: ['xlsx']}],
    });
    if (result.canceled || !result.filePath) return {canceled: true};

    const summaryRows = [
      ['Field / Section', 'Value'],
      ['Document Title', title],
      ['Template Code', code],
      ['Record UID', uid],
      ['Department', (doc && doc.department_code) || payload.departmentCode || ''],
      ['Paper Size', payload.paperSize || 'A4'],
      ['Patient / Client', (doc && doc.patient_name) || payload.patientName || ''],
      ['MRN / Reference', (doc && doc.patient_mrn) || payload.patientMrn || ''],
      ['Encounter / Order #', (doc && doc.encounter_number) || payload.encounterNumber || ''],
      ['Status', (doc && doc.status) || payload.status || 'DRAFT'],
      ['Exported At', new Date().toISOString()],
    ];
    const sheets = [{name: 'Summary', rows: summaryRows}];
    for (const [k, v] of Object.entries(formData)) {
      if (Array.isArray(v)) {
        const tableRows = [];
        if (v.length > 0 && v[0] && typeof v[0] === 'object') {
          const cols = Object.keys(v[0]);
          tableRows.push(cols);
          for (const item of v) {
            tableRows.push(
              cols.map((c) => {
                const cell = item && item[c] !== undefined ? item[c] : '';
                return typeof cell === 'number' ? cell : String(cell ?? '');
              }),
            );
          }
        } else {
          tableRows.push(['Value']);
          for (const item of v) tableRows.push([String(item ?? '')]);
        }
        sheets.push({name: k.replace(/_/g, ' '), rows: tableRows});
        summaryRows.push([k, `${v.length} row(s) — see sheet "${k.replace(/_/g, ' ')}"`]);
      } else if (v && typeof v === 'object') {
        summaryRows.push([k, JSON.stringify(v)]);
      } else {
        const str = String(v ?? '');
        const num = str.trim() !== '' && /^-?\d+(\.\d+)?$/.test(str.trim()) ? Number(str) : null;
        summaryRows.push([k, num !== null && Number.isFinite(num) ? num : str]);
      }
    }
    const xlsxBuf = buildXlsxBuffer(sheets);
    fs.writeFileSync(result.filePath, xlsxBuf);
    localDb.appendAudit('DOCUMENT_EXPORTED_XLSX', getActiveActorId(), {
      uid,
      sheets: sheets.length,
      file: path.basename(result.filePath),
    });
    return {canceled: false, filePath: result.filePath};
  });

  ipcMain.handle('opes:export-document-json', async (_evt, uid) => {
    const doc = localDb.getLocalDocument(uid);
    if (!doc) throw new Error('Document not found in local database.');
    const suggested = `${doc.template_code || 'OPES'}-${doc.uid}.json`.replace(/[^a-zA-Z0-9._-]/g, '_');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Cryptographically Signed Clinical Record (JSON)',
      defaultPath: suggested,
      filters: [{name: 'JSON Clinical Record', extensions: ['json']}],
    });
    if (result.canceled || !result.filePath) return {canceled: true};
    const exportEnvelope = {
      standard: 'OPES-CDMS-SIGNED-RECORD-V1',
      exportedAt: new Date().toISOString(),
      trustSeal: {
        algorithm: 'Ed25519-SHA256',
        keyId: doc.signer_key_id || (trustAuthority ? trustAuthority.keyId : ''),
        sha256: doc.doc_sha256 || '',
        signatureB64: doc.doc_signature_b64 || '',
        publicKeyPem: trustAuthority ? trustAuthority.publicKeyPem : '',
      },
      record: doc,
    };
    fs.writeFileSync(result.filePath, JSON.stringify(exportEnvelope, null, 2), 'utf8');
    localDb.appendAudit('DOCUMENT_EXPORTED_JSON', getActiveActorId(), {
      uid: doc.uid,
      file: path.basename(result.filePath),
    });
    return {canceled: false, filePath: result.filePath};
  });

  ipcMain.handle('opes:print-view', (_evt, opts = {}) => {
    return new Promise((resolve) => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        resolve({ok: false});
        return;
      }
      const copyCount = Math.min(Math.max(Number(opts && opts.copies) || 1, 1), 500);
      mainWindow.webContents.print(
        {
          silent: false,
          printBackground: true,
          landscape: Boolean(opts && opts.landscape),
          copies: copyCount,
        },
        (success, failureReason) => {
          resolve({ok: Boolean(success), failureReason: failureReason || '', copies: copyCount});
        },
      );
    });
  });

  ipcMain.handle('opes:import-license', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import OPES CDMS 1-Year License (.opeslic)',
      filters: [{name: 'OPES License', extensions: ['opeslic', 'json']}],
      properties: ['openFile'],
    });
    if (result.canceled || !result.filePaths[0]) return {canceled: true};
    const raw = fs.readFileSync(result.filePaths[0], 'utf8');
    const parsed = JSON.parse(raw);
    const cert = parsed.certificate || parsed;
    const verdict = verifyOfflineLicense(cert, APP_ROOT, null);
    if (!verdict.valid) {
      return {canceled: false, imported: false, verdict};
    }
    localDb.saveLicenseRecord(JSON.stringify(cert), new Date().toISOString());
    localDb.appendAudit('LICENSE_IMPORTED', getActiveActorId(), {
      licenseId: verdict.license?.licenseId,
      expiresAt: verdict.license?.expiresAt,
    });
    return {canceled: false, imported: true, verdict};
  });

  ipcMain.handle('opes:sign-in-online', async (_evt, payload = {}) => {
    const baseUrl = String(payload.syncEndpoint || getEffectiveSyncEndpoint()).replace(/\/+$/, '');
    if (!isAllowedUpdateUrl(baseUrl)) {
      throw new Error('Sync server must use HTTPS (or http://localhost).');
    }
    const res = await fetch(`${baseUrl}/api/v1/auth/staff/login`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        identifier: String(payload.identifier || '').trim(),
        password: String(payload.password || ''),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Online sign-in failed.');
    }
    if (data.mfaRequired && data.mfaToken) {
      pendingMfaChallengeToken = data.mfaToken;
      return {user: null, requiresMfa: true};
    }
    if (data.token) {
      sessionBearerToken = data.token;
      sessionUserEmail = data.user?.email || String(payload.identifier || '').trim();
      sessionUserRole = data.user?.role || '';
    }
    return {user: data.user || null, requiresMfa: false};
  });

  ipcMain.handle('opes:verify-mfa', async (_evt, payload = {}) => {
    const baseUrl = String(payload.syncEndpoint || getEffectiveSyncEndpoint()).replace(/\/+$/, '');
    if (!pendingMfaChallengeToken) {
      throw new Error('No pending MFA challenge.');
    }
    const res = await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        mfaToken: pendingMfaChallengeToken,
        code: String(payload.code || '').trim(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Invalid MFA verification code.');
    }
    pendingMfaChallengeToken = '';
    if (data.token) {
      sessionBearerToken = data.token;
      sessionUserEmail = data.user?.email || '';
      sessionUserRole = data.user?.role || '';
    }
    return {user: data.user || null};
  });

  ipcMain.handle('opes:sign-out', () => {
    sessionBearerToken = '';
    sessionUserEmail = '';
    sessionUserRole = '';
    pendingMfaChallengeToken = '';
    return {ok: true};
  });

  ipcMain.handle('opes:sync-now', async (_evt, payload = {}) => {
    const syncUrl = (payload && payload.syncEndpoint) || getEffectiveSyncEndpoint();
    const syncOut = await performAccountSync({
      syncEndpoint: syncUrl,
      bearerToken: sessionBearerToken,
      localDb,
      deviceId: getDeviceFingerprint(),
    });
    const baseUrl = String(syncUrl).replace(/\/+$/, '');
    const licRow = localDb.getLicenseRecord();
    let licId = '';
    if (licRow) {
      try {
        licId = JSON.parse(JSON.parse(licRow.certificate_json).canonicalPayload).licenseId || '';
      } catch {
        licId = '';
      }
    }
    const grace = localDb.getSyncGraceStatus();
    const verifyRes = await fetch(`${baseUrl}/api/v1/desktop/verify-sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionBearerToken}`,
      },
      body: JSON.stringify({
        licenseId: licId,
        deviceId: getDeviceFingerprint(),
        offlineDaysUsed: grace.daysElapsed,
        pendingDocumentCount: localDb.getStats().pendingSync,
      }),
    });
    if (verifyRes.ok) {
      localDb.recordVerifiedSync(sessionUserEmail);
    }
    return {
      ...syncOut,
      syncGrace: localDb.getSyncGraceStatus(),
    };
  });

  // ─── v1.1.0 Staff Sign-Up, Password Sign-In, Profiles & Director Signatures ─
  ipcMain.handle('opes:sign-up-staff', (_evt, payload = {}) => {
    const fleet = fleetService ? fleetService.getState() : localDb.getFleetState();
    if (fleet && fleet.policy && fleet.policy.allowStaffSignUp === false) {
      throw new Error('In-app staff sign-up is disabled by your hospital administrator policy.');
    }
    const created = localDb.signUpLocalStaff(payload || {});
    activeLocalStaff = {
      staffId: created.staffId || created.username,
      username: created.username || created.staffId,
      fullName: created.fullName,
      role: created.role,
      departmentCode: created.departmentCode || 'GEN',
      title: created.title || '',
      signatureDataUrl: created.signatureDataUrl || '',
    };
    return {ok: true, staff: activeLocalStaff};
  });

  ipcMain.handle('opes:sign-in-staff-password', (_evt, payload = {}) => {
    const verified = localDb.signInStaffPassword(payload || {});
    if (!verified) {
      return {ok: false, error: 'Invalid username or password / PIN.'};
    }
    activeLocalStaff = verified;
    return {ok: true, staff: verified};
  });

  ipcMain.handle('opes:get-staff-profile', (_evt, username) => {
    const target = username || (activeLocalStaff && (activeLocalStaff.username || activeLocalStaff.staffId)) || '';
    return localDb.getStaffProfile(target);
  });

  ipcMain.handle('opes:save-staff-signature', (_evt, payload = {}) => {
    const targetUser =
      (payload && payload.username) ||
      (activeLocalStaff && (activeLocalStaff.username || activeLocalStaff.staffId)) ||
      getActiveActorId();
    const updated = localDb.saveStaffSignature({
      username: targetUser,
      signatureDataUrl: payload && payload.signatureDataUrl !== undefined ? payload.signatureDataUrl : '',
      title: payload && payload.title,
      departmentCode: payload && payload.departmentCode,
      actor: getActiveActorId(),
    });
    if (activeLocalStaff && String(activeLocalStaff.username || '').toLowerCase() === String(updated.username || '').toLowerCase()) {
      activeLocalStaff = {
        ...activeLocalStaff,
        signatureDataUrl: updated.signatureDataUrl || '',
        title: updated.title || activeLocalStaff.title || '',
        departmentCode: updated.departmentCode || activeLocalStaff.departmentCode || 'GEN',
      };
    }
    return updated;
  });

  // ─── v1.1.0 Hospital Branding & Letterhead Studio + Bidirectional Web Sync ─
  ipcMain.handle('opes:get-branding', () => localDb.getHospitalBranding());

  ipcMain.handle('opes:save-branding', (_evt, patch = {}) => {
    assertAdminAccess('change hospital branding, logo, seal, or letterhead settings');
    const saved = localDb.saveHospitalBranding(patch || {}, getActiveActorId());
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('opes:branding-updated', saved);
    }
    return saved;
  });

  ipcMain.handle('opes:sync-branding', async (_evt, payload = {}) => {
    if (!fleetService) throw new Error('Fleet sync service not initialized.');
    const synced = await fleetService.syncBranding({
      syncEndpoint: (payload && payload.syncEndpoint) || getEffectiveSyncEndpoint(),
      bearerToken: sessionBearerToken,
      pushLocal: Boolean(payload && payload.pushLocal),
    });
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('opes:branding-updated', synced);
    }
    return synced;
  });

  // ─── v1.1.0 Web Fleet Command Center State & Heartbeat ─────────────────────
  ipcMain.handle('opes:get-fleet-state', () =>
    fleetService ? fleetService.getState() : localDb.getFleetState(),
  );

  ipcMain.handle('opes:refresh-fleet-heartbeat', async (_evt, payload = {}) => {
    if (!fleetService) return localDb.getFleetState();
    return fleetService.sendHeartbeat({
      syncEndpoint: (payload && payload.syncEndpoint) || getEffectiveSyncEndpoint(),
      bearerToken: sessionBearerToken,
      activeStaff: activeLocalStaff,
      signedInEmail: sessionUserEmail,
      lanStatus: lanPeer ? lanPeer.getStatus() : null,
    });
  });

  // ─── v1.1.0 Document Versions, Comments, Director Signature & Lifecycle ────
  ipcMain.handle('opes:list-document-versions', (_evt, uid) =>
    localDb.listDocumentVersions(uid),
  );

  ipcMain.handle('opes:list-document-comments', (_evt, uid) =>
    localDb.listDocumentComments(uid),
  );

  ipcMain.handle('opes:add-document-comment', (_evt, payload = {}) =>
    localDb.addDocumentComment(payload && payload.uid, {
      actor: getActiveActorId(),
      role: getActiveActorRole(),
      text: payload && payload.text,
      kind: (payload && payload.kind) || 'COMMENT',
    }),
  );

  ipcMain.handle('opes:apply-director-signature', (_evt, payload = {}) =>
    localDb.applyDirectorSignatureToDocument(payload && payload.uid, {
      actor: getActiveActorId(),
      actorName:
        (payload && payload.actorName) ||
        (activeLocalStaff && activeLocalStaff.fullName) ||
        getActiveActorId(),
      role: (payload && payload.role) || getActiveActorRole() || 'DIRECTOR',
      title: payload && payload.title,
      signatureDataUrl: payload && payload.signatureDataUrl,
      includeSeal: payload && payload.includeSeal !== false,
      note: (payload && payload.note) || '',
      finalize: payload && payload.finalize !== false,
      trustAuthority,
    }),
  );

  ipcMain.handle('opes:shared-lifecycle', (_evt, payload = {}) => {
    const updated = localDb.updateSharedLifecycle(payload && payload.id, {
      stage: payload && payload.stage,
      actor: getActiveActorId(),
      actorName: (activeLocalStaff && activeLocalStaff.fullName) || getActiveActorId(),
      role: getActiveActorRole(),
      fromComputer: os.hostname(),
      note: (payload && payload.note) || '',
      directorSigned: Boolean(payload && payload.directorSigned),
    });
    const lcMap = localDb.getSharedLifecycleMap();
    return {...updated, lifecycle: lcMap[updated.id] || null};
  });

  // Pure CDMS only — all EMR IPC handlers moved to desktop-emr-app/electron/emr-ipc-handlers.cjs (ADR-007)

  ipcMain.handle('opes:open-external', async (_evt, rawUrl) => {
    const candidate = String(rawUrl || '').trim();
    if (!candidate) return {ok: false, error: 'Empty URL.'};
    let parsed;
    try {
      parsed = new URL(candidate);
    } catch {
      return {ok: false, error: 'Invalid URL.'};
    }
    const allowedProtocols = new Set(['https:', 'http:', 'mailto:']);
    if (!allowedProtocols.has(parsed.protocol)) {
      return {ok: false, error: 'Unsupported URL protocol.'};
    }
    await shell.openExternal(parsed.toString());
    return {ok: true};
  });
}

if (gotSingleLock) {
  app.whenReady().then(() => {
    try {
      session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => {
        callback(false);
      });
      session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
        const isLocal = String(details.url || '').startsWith('file://');
        if (!isLocal) {
          callback({responseHeaders: details.responseHeaders});
          return;
        }
        callback({
          responseHeaders: {
            ...details.responseHeaders,
            'Content-Security-Policy': [
              "default-src 'self'; font-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self';",
            ],
          },
        });
      });

      loadConfig();
      const userDataDir = app.getPath('userData');
      sharedFolderDir = path.join(userDataDir, 'shared-folder');
      fs.mkdirSync(sharedFolderDir, {recursive: true});

      localDb = new LocalOpesDatabase(userDataDir, APP_ROOT, {safeStorage});
      trustAuthority = new WorkstationTrustAuthority(userDataDir, safeStorage);
      buildAppMenu();

      fleetService = new FleetGovernanceService({
        localDb,
        deviceFingerprint: getDeviceFingerprint(),
        appVersion: runtimeConfig.version || '1.1.0',
        onFleetUpdate: (state) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('opes:fleet-state', state);
            if (state.brandingApplied) {
              mainWindow.webContents.send('opes:branding-updated', localDb.getHospitalBranding());
            }
          }
        },
        onRemoteCommand: (cmd) => {
          if (cmd === 'FORCE_LOGOUT' || cmd === 'WIPE_LOCAL_DATA') {
            sessionBearerToken = '';
            sessionUserEmail = '';
            sessionUserRole = '';
            activeLocalStaff = null;
          }
        },
      });

      lanPeer = new LanPeerService({
        localDb,
        nodeId: getDeviceFingerprint().slice(0, 12),
        getProfile: () => localDb.getOnboardingState(),
        sharedFolderDir,
        onMobileDocumentSaved: (docInput) => {
          const saved = saveAndSignDocument(docInput);
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('opes:mobile-doc-updated', saved);
          }
          return saved;
        },
        onAutoSynced: (summary) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('opes:lan-auto-synced', summary);
          }
        },
        onPeerEvent: (evt) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('opes:peer-event', evt);
          }
        },
      });
      updater = new DesktopUpdateService({
        app,
        appRoot: APP_ROOT,
        localDb,
        getConfig: () => ({...runtimeConfig, syncEndpoint: getEffectiveSyncEndpoint()}),
        onStatus: (state) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('opes:update-status', state);
          }
        },
      });
      startLanIfEnabled();
      registerIpc();
      createSplashWindow();
      createMainWindow();

      fleetService.start(() => ({
        syncEndpoint: getEffectiveSyncEndpoint(),
        bearerToken: sessionBearerToken,
        activeStaff: activeLocalStaff,
        signedInEmail: sessionUserEmail,
        lanStatus: lanPeer ? lanPeer.getStatus() : null,
      }));
      updater.startAutoCheckLoop(() => getEffectiveSyncEndpoint());
    } catch (err) {
      dialog.showErrorBox(
        'OPES CDMS Desktop Startup Error',
        `Unable to initialize local database or workstation services:\n\n${err && err.message ? err.message : String(err)}`,
      );
      app.quit();
    }
  });

  let desktopServicesClosed = false;
  function shutdownDesktopServices() {
    if (desktopServicesClosed) return;
    desktopServicesClosed = true;
    if (fleetService) fleetService.stop();
    if (updater) updater.stopAutoCheckLoop();
    if (lanPeer) lanPeer.stop();
    if (localDb) localDb.close();
  }

  app.on('before-quit', () => {
    shutdownDesktopServices();
  });

  app.on('will-quit', () => {
    shutdownDesktopServices();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      shutdownDesktopServices();
      app.quit();
    }
  });
}
