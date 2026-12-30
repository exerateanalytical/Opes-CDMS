const {app, BrowserWindow, dialog, ipcMain} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const {LocalOpesDatabase} = require('./db.cjs');
const {LanPeerService} = require('./lan-peer.cjs');
const {getDeviceFingerprint, verifyOfflineLicense} = require('./license.cjs');
const {performAccountSync} = require('./sync.cjs');
const {DesktopUpdateService} = require('./updater.cjs');

const APP_ROOT = path.resolve(__dirname, '..');
let splashWindow = null;
let mainWindow = null;
let localDb = null;
let lanPeer = null;
let updater = null;
let runtimeConfig = {
  syncEndpoint: 'https://opescdms.com',
  version: '1.0.0',
};
let sessionBearerToken = '';
let sessionUserEmail = '';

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

function getLicenseSummary() {
  const row = localDb.getLicenseRecord();
  const cert = row ? JSON.parse(row.certificate_json) : null;
  const verdict = verifyOfflineLicense(cert, APP_ROOT, row ? row.last_seen_utc : null);
  if (row && verdict.status !== 'CLOCK_ROLLBACK') {
    localDb.updateLastSeenUtc(new Date().toISOString());
  }
  return verdict;
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 420,
    height: 310,
    frame: false,
    resizable: false,
    center: true,
    backgroundColor: '#ffffff',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  splashWindow.loadFile(path.join(__dirname, 'splash.html'));
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: '#ffffff',
    title: 'OPES CDMS Desktop',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.loadFile(path.join(APP_ROOT, 'renderer', 'index.html'));
  mainWindow.once('ready-to-show', () => {
    setTimeout(() => {
      if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
      splashWindow = null;
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
    }, 850);
  });
}

function startLanIfEnabled() {
  const ob = localDb.getOnboardingState();
  if (ob.lanEnabled && !lanPeer.running) {
    lanPeer.start();
  } else if (!ob.lanEnabled && lanPeer.running) {
    lanPeer.stop();
  }
}

function registerIpc() {
  ipcMain.handle('opes:bootstrap', () => ({
    config: runtimeConfig,
    stats: localDb.getStats(),
    onboarding: localDb.getOnboardingState(),
    syncGrace: localDb.getSyncGraceStatus(),
    license: getLicenseSummary(),
    lan: lanPeer.getStatus(),
    updates: updater.getState(),
    deviceFingerprint: getDeviceFingerprint(),
    lastSyncAt: localDb.getMeta('last_sync_at'),
  }));

  ipcMain.handle('opes:update-state', () => updater.getState());
  ipcMain.handle('opes:check-updates', (_evt, payload = {}) =>
    updater.checkForUpdates(payload && payload.syncEndpoint ? payload.syncEndpoint : undefined),
  );
  ipcMain.handle('opes:install-update', () => updater.downloadAndInstallNativeUpdate());
  ipcMain.handle('opes:apply-catalog-update', (_evt, payload = {}) =>
    updater.applyCatalogUpdate(payload && payload.syncEndpoint ? payload.syncEndpoint : undefined),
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
    localDb.searchTemplates(payload.query || '', payload.departmentCode || '', payload.limit || 80),
  );

  ipcMain.handle('opes:get-template', (_evt, code) => localDb.getTemplate(code));

  ipcMain.handle('opes:save-document', (_evt, doc) => {
    const lic = getLicenseSummary();
    const grace = localDb.getSyncGraceStatus();
    if (!lic.valid && lic.status === 'EXPIRED') {
      throw new Error('1-year license expired — read-only export mode active.');
    }
    if (grace.readOnlyEnforced) {
      throw new Error('7-day offline verification reached. Sync to opescdms.com to resume editing (read-only export remains unlocked).');
    }
    return localDb.saveLocalDocument(doc || {});
  });

  ipcMain.handle('opes:list-documents', () => localDb.listLocalDocuments(100));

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
    localDb.appendAudit('LICENSE_IMPORTED', 'desktop-admin', {
      licenseId: verdict.license?.licenseId,
      expiresAt: verdict.license?.expiresAt,
    });
    return {canceled: false, imported: true, verdict};
  });

  ipcMain.handle('opes:sign-in-online', async (_evt, payload = {}) => {
    const baseUrl = String(payload.syncEndpoint || runtimeConfig.syncEndpoint).replace(/\/+$/, '');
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
    if (data.token) {
      sessionBearerToken = data.token;
      sessionUserEmail = data.user?.email || String(payload.identifier || '').trim();
    }
    return {user: data.user || null, requiresMfa: Boolean(data.mfaRequired)};
  });

  ipcMain.handle('opes:sync-now', async (_evt, payload = {}) => {
    const syncOut = await performAccountSync({
      syncEndpoint: payload.syncEndpoint || runtimeConfig.syncEndpoint,
      bearerToken: sessionBearerToken,
      localDb,
    });
    // Also record the 7-day account verification check-in on opescdms.com
    const baseUrl = String(payload.syncEndpoint || runtimeConfig.syncEndpoint).replace(/\/+$/, '');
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

app.whenReady().then(() => {
  loadConfig();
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
    getConfig: () => runtimeConfig,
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
      updater.checkForUpdates().catch(() => {});
    }
  }, 15_000).unref();
});

app.on('window-all-closed', () => {
  if (lanPeer) lanPeer.stop();
  if (localDb) localDb.close();
  if (process.platform !== 'darwin') app.quit();
});
