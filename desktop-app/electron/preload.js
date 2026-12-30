'use strict';

const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('opesDesktop', {
  getBootstrap: () => ipcRenderer.invoke('opes:bootstrap'),
  setLanguage: (lang) => ipcRenderer.invoke('opes:set-language', lang),
  setSyncEndpoint: (url) => ipcRenderer.invoke('opes:set-sync-endpoint', url),
  completeOnboarding: (payload) => ipcRenderer.invoke('opes:complete-onboarding', payload),
  getDashboardSummary: () => ipcRenderer.invoke('opes:dashboard-summary'),
  listLocalStaff: () => ipcRenderer.invoke('opes:list-staff'),
  createLocalStaffPin: (payload) => ipcRenderer.invoke('opes:create-staff-pin', payload),
  signInOfflinePin: (payload) => ipcRenderer.invoke('opes:verify-staff-pin', payload),
  lockWorkstation: () => ipcRenderer.invoke('opes:lock-workstation'),
  getLanStatus: () => ipcRenderer.invoke('opes:lan-status'),
  syncWithLanPeer: (payload) => ipcRenderer.invoke('opes:lan-sync-peer', payload),
  listDepartments: () => ipcRenderer.invoke('opes:list-departments'),
  searchTemplates: (payload) => ipcRenderer.invoke('opes:search-templates', payload),
  getTemplate: (code) => ipcRenderer.invoke('opes:get-template', code),
  reseedCatalog: () => ipcRenderer.invoke('opes:reseed-catalog'),
  getLocalDocument: (uid) => ipcRenderer.invoke('opes:get-document', uid),
  saveLocalDocument: (doc) => ipcRenderer.invoke('opes:save-document', doc),
  deleteLocalDocument: (uid) => ipcRenderer.invoke('opes:delete-document', uid),
  listLocalDocuments: () => ipcRenderer.invoke('opes:list-documents'),
  getAuditTrail: () => ipcRenderer.invoke('opes:audit-events'),
  exportOfflineBackup: () => ipcRenderer.invoke('opes:export-backup'),
  importOfflineBackup: () => ipcRenderer.invoke('opes:import-backup'),
  exportDocumentPdf: (payload) => ipcRenderer.invoke('opes:export-document-pdf', payload),
  exportDocumentJson: (uid) => ipcRenderer.invoke('opes:export-document-json', uid),
  printView: () => ipcRenderer.invoke('opes:print-view'),
  importLicenseFile: () => ipcRenderer.invoke('opes:import-license'),
  signInOnline: (payload) => ipcRenderer.invoke('opes:sign-in-online', payload),
  verifyMfaOnline: (payload) => ipcRenderer.invoke('opes:verify-mfa', payload),
  signOutOnline: () => ipcRenderer.invoke('opes:sign-out'),
  syncNow: (payload) => ipcRenderer.invoke('opes:sync-now', payload),
  getUpdateState: () => ipcRenderer.invoke('opes:update-state'),
  checkForUpdates: (payload) => ipcRenderer.invoke('opes:check-updates', payload),
  installUpdate: () => ipcRenderer.invoke('opes:install-update'),
  applyCatalogUpdate: (payload) => ipcRenderer.invoke('opes:apply-catalog-update', payload),
  setAutoUpdate: (enabled) => ipcRenderer.invoke('opes:set-auto-update', enabled),
  onUpdateStatus: (cb) => {
    const listener = (_evt, state) => cb(state);
    ipcRenderer.on('opes:update-status', listener);
    return () => ipcRenderer.removeListener('opes:update-status', listener);
  },
});
