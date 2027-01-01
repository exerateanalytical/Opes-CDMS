'use strict';

/**
 * OPES EMR Desktop — Standalone Electron Entry Point (com.opeshealth.emr.desktop)
 * Isolated database: opes-emr.sqlite (separate from OPES CDMS Desktop).
 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const {app, BrowserWindow, ipcMain} = require('electron');
const {attachEmrMethods} = require('./emr-db-methods.cjs');
const {registerEmrIpcHandlers} = require('./emr-ipc-handlers.cjs');

class EmrLocalStore {
  constructor(userDataDir) {
    this.storePath = path.join(userDataDir, 'opes-emr-store.json');
    fs.mkdirSync(userDataDir, {recursive: true});
    this._meta = this._load();
    this.audit = [];
  }
  _load() {
    try {
      return fs.existsSync(this.storePath) ? JSON.parse(fs.readFileSync(this.storePath, 'utf8')) : {};
    } catch {
      return {};
    }
  }
  _persist() {
    fs.writeFileSync(this.storePath, JSON.stringify(this._meta, null, 2), 'utf8');
  }
  getMeta(key) {
    return this._meta[key] ?? null;
  }
  setMeta(key, value) {
    this._meta[key] = value;
    this._persist();
  }
  _readJsonMeta(key, fallback) {
    try {
      const raw = this.getMeta(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  _writeJsonMeta(key, value) {
    this.setMeta(key, JSON.stringify(value));
  }
  appendAudit(action, actor, details) {
    this.audit.unshift({action, actor, details, ts: new Date().toISOString()});
  }
}

attachEmrMethods(EmrLocalStore.prototype);

let mainWindow = null;

app.whenReady().then(() => {
  const emrDb = new EmrLocalStore(app.getPath('userData'));
  registerEmrIpcHandlers({
    ipcMain,
    emrDb,
    os,
    getActiveActorId: () => 'emr@local',
    getActiveActorRole: () => 'CLINICIAN',
    getActiveFullName: () => 'EMR Workstation User',
    lanPeer: null,
  });

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'OPES EMR Desktop',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'emr-panels.html'));
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
