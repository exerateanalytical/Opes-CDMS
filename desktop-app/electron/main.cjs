const {app, BrowserWindow, Menu, dialog, ipcMain, session} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const {LocalOpesDatabase} = require('./db.cjs');
const {LanPeerService} = require('./lan-peer.cjs');
const {getDeviceFingerprint, verifyOfflineLicense} = require('./license.cjs');
const {performAccountSync} = require('./sync.cjs');
const {DesktopUpdateService, isAllowedUpdateUrl} = require('./updater.cjs');

const APP_ROOT = path.resolve(__dirname, '..');
let splashWindow = null;
let mainWindow = null;
let localDb = null;
let lanPeer = null;
let updater = null;
let runtimeConfig = {
  syncEndpoint: 'https://opescdms.com',
  version: '1.0.3',
};
let sessionBearerToken = '';
let sessionUserEmail = '';
let activeLocalStaff = null; // { staffId, fullName, role }
let pendingMfaChallengeToken = '';

// Windows 10/11 taskbar & Start Menu app identity
if (process.platform === 'win32') {
  app.setAppUserModelId('com.opescdms.desktop');
}

// Enforce single running instance so SQLite and LAN ports never collide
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
  // Block all popup windows and external navigation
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
          label: 'Print Current View',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.print({printBackground: true});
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
          click: () => {
            if (updater) {
              updater.checkForUpdates(getEffectiveSyncEndpoint()).catch(() => {});
            }
          },
        },
        {
          label: 'About OPES CDMS',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About OPES CDMS Desktop',
              message: `OPES CDMS Desktop v${runtimeConfig.version || '1.0.3'}`,
              detail:
                'Powered by OPES Health Systems\n' +
                'Website: https://opeshealthsystems.com\n' +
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
    width: 420,
    height: 310,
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
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    icon: getWindowIconPath(),
    backgroundColor: '#f5f7f9',
    title: 'OPES CDMS Desktop',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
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
    setTimeout(revealMain, 650);
  });
  // Safety net so splash can never hang if ready-to-show is delayed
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
  if (sessionUserEmail) return sessionUserEmail;
  if (activeLocalStaff && activeLocalStaff.staffId) return activeLocalStaff.staffId;
  return localDb.getOnboardingState().adminEmail || 'offline@local';
}

function registerIpc() {
  ipcMain.handle('opes:bootstrap', () => ({
    config: {...runtimeConfig, syncEndpoint: getEffectiveSyncEndpoint()},
    stats: localDb.getStats(),
    onboarding: localDb.getOnboardingState(),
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

  ipcMain.handle('opes:dashboard-summary', () => localDb.getDashboardSummary());

  ipcMain.handle('opes:list-staff', () => localDb.listLocalStaff());

  ipcMain.handle('opes:create-staff-pin', (_evt, payload = {}) => {
    const created = localDb.upsertLocalStaff({
      staffId: payload.staffId,
      fullName: payload.fullName,
      role: payload.role,
      pin: payload.pin,
    });
    activeLocalStaff = created;
    return created;
  });

  ipcMain.handle('opes:verify-staff-pin', (_evt, payload = {}) => {
    const verified = localDb.verifyLocalStaffPin({
      staffId: payload.staffId,
      pin: payload.pin,
    });
    if (!verified) {
      throw new Error('Invalid Staff ID or PIN.');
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
    ),
  );

  ipcMain.handle('opes:get-template', (_evt, code) => localDb.getTemplate(code));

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
    return localDb.saveLocalDocument({
      ...(doc || {}),
      createdByEmail: getActiveActorId(),
    });
  });

  ipcMain.handle('opes:delete-document', (_evt, uid) => {
    return localDb.deleteLocalDocument(uid, getActiveActorId());
  });

  ipcMain.handle('opes:list-documents', () => localDb.listLocalDocuments(150));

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

  // Read-only export stays unlocked even after Day 7 or license expiry
  ipcMain.handle('opes:export-document-pdf', async (_evt, payload = {}) => {
    const suggested = String(payload.filename || 'opes-clinical-document.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Clinical Document as PDF',
      defaultPath: suggested.endsWith('.pdf') ? suggested : `${suggested}.pdf`,
      filters: [{name: 'PDF Document', extensions: ['pdf']}],
    });
    if (result.canceled || !result.filePath) return {canceled: true};
    const pdfBuf = await mainWindow.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: {top: 0.4, bottom: 0.4, left: 0.4, right: 0.4},
    });
    fs.writeFileSync(result.filePath, pdfBuf);
    localDb.appendAudit('DOCUMENT_EXPORTED_PDF', sessionUserEmail || 'offline@local', {
      uid: String(payload.uid || ''),
      file: path.basename(result.filePath),
    });
    return {canceled: false, filePath: result.filePath};
  });

  ipcMain.handle('opes:export-document-json', async (_evt, uid) => {
    const doc = localDb.getLocalDocument(uid);
    if (!doc) throw new Error('Document not found in local database.');
    const suggested = `${doc.template_code || 'OPES'}-${doc.uid}.json`.replace(/[^a-zA-Z0-9._-]/g, '_');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Clinical Record (JSON)',
      defaultPath: suggested,
      filters: [{name: 'JSON Clinical Record', extensions: ['json']}],
    });
    if (result.canceled || !result.filePath) return {canceled: true};
    fs.writeFileSync(result.filePath, JSON.stringify(doc, null, 2), 'utf8');
    localDb.appendAudit('DOCUMENT_EXPORTED_JSON', sessionUserEmail || 'offline@local', {
      uid: doc.uid,
      file: path.basename(result.filePath),
    });
    return {canceled: false, filePath: result.filePath};
  });

  ipcMain.handle('opes:print-view', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.print({printBackground: true});
    }
    return {ok: true};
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
    localDb.appendAudit('LICENSE_IMPORTED', sessionUserEmail || 'desktop-admin', {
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
    }
    return {user: data.user || null};
  });

  ipcMain.handle('opes:sign-out', () => {
    sessionBearerToken = '';
    sessionUserEmail = '';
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
    // Record the 7-day account verification check-in on opescdms.com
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
}

if (gotSingleLock) {
  app.whenReady().then(() => {
    try {
      // Deny unsolicited browser permissions (camera/mic/location/notifications)
      session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => {
        callback(false);
      });

      loadConfig();
      buildAppMenu();
      localDb = new LocalOpesDatabase(app.getPath('userData'), APP_ROOT);
      lanPeer = new LanPeerService({
        localDb,
        nodeId: getDeviceFingerprint().slice(0, 12),
        getProfile: () => localDb.getOnboardingState(),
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

      // Silent background check once after startup (non-blocking, fails quietly when offline)
      setTimeout(() => {
        if (updater && updater.isAutoCheckEnabled()) {
          updater.checkForUpdates(getEffectiveSyncEndpoint()).catch(() => {});
        }
      }, 15_000).unref();
    } catch (err) {
      dialog.showErrorBox(
        'OPES CDMS Desktop Startup Error',
        `Unable to initialize local database or workstation services:\n\n${err && err.message ? err.message : String(err)}`,
      );
      app.quit();
    }
  });

  app.on('window-all-closed', () => {
    if (lanPeer) lanPeer.stop();
    if (localDb) localDb.close();
    if (process.platform !== 'darwin') app.quit();
  });
}
