const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('opesDesktop', {
  getBootstrap: () => ipcRenderer.invoke('opes:bootstrap'),
  completeOnboarding: (payload) => ipcRenderer.invoke('opes:complete-onboarding', payload),
  getLanStatus: () => ipcRenderer.invoke('opes:lan-status'),
  syncWithLanPeer: (payload) => ipcRenderer.invoke('opes:lan-sync-peer', payload),
  listDepartments: () => ipcRenderer.invoke('opes:list-departments'),
  searchTemplates: (payload) => ipcRenderer.invoke('opes:search-templates', payload),
  getTemplate: (code) => ipcRenderer.invoke('opes:get-template', code),
  saveLocalDocument: (doc) => ipcRenderer.invoke('opes:save-document', doc),
  listLocalDocuments: () => ipcRenderer.invoke('opes:list-documents'),
  importLicenseFile: () => ipcRenderer.invoke('opes:import-license'),
  signInOnline: (payload) => ipcRenderer.invoke('opes:sign-in-online', payload),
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
